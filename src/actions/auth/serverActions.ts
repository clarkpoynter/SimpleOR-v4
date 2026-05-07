// =============================================================================
// actions/index.ts — Server Action registry
//
// Every action follows this exact sequence:
//   1. requirePermission()              — throws if role lacks this permission
//   2. Zod validation                   — throws if input shape is wrong
//   3. DB fetch + requireFacilityMatch()— confirms resource is in user's facility
//   4. Business rule assertions         — domain logic that cannot live in RLS
//   5. DB write                         — the actual mutation
//   6. writeAuditLog() or writeAuditLogStrict() — audit every critical event
//   7. Return ActionResult<T>
// =============================================================================
'use server'

import { z } from 'zod'
import { redirect } from 'next/navigation'
import { requirePermission, requireFacilityMatch } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { writeAuditLog, writeAuditLogStrict } from '@/lib/db/audit'
import type { ActionResult } from '@/types/actions'


// =============================================================================
// AUTH
// =============================================================================

export async function signOut() {
  const supabase = createSupabaseServerClient()
  await supabase.auth.signOut()
  redirect('/login')
}


// =============================================================================
// SPD TRAY CHECKLIST WORKFLOW
// Actors: spd_staff, spd_lead, facility_admin, system_admin
// =============================================================================

const VerifyTrayItemSchema = z.object({
  trayChecklistItemId: z.string().uuid(),
  quantityFound:       z.number().int().min(0),
  isVerified:          z.boolean(),
  notes:               z.string().max(500).optional(),
})

export async function verifyTrayChecklistItem(
  raw: unknown
): Promise<ActionResult<void>> {
  const actor = await requirePermission('canVerifyTrayChecklistItem', { throwInsteadOfRedirect: true })
  const parsed = VerifyTrayItemSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: 'Invalid input', fieldErrors: parsed.error.flatten().fieldErrors }
  const input = parsed.data
  const supabase = createSupabaseServerClient()

  const { data: item } = await supabase
    .from('tray_checklist_items')
    .select('id, tray_checklist_id, name_snapshot, quantity_expected, tray_checklists(facility_id, status)')
    .eq('id', input.trayChecklistItemId)
    .single()

  if (!item) return { success: false, error: 'Checklist item not found' }
  const checklist = item.tray_checklists as { facility_id: string; status: string } | null
  if (!checklist) return { success: false, error: 'Checklist not found' }
  requireFacilityMatch(actor, checklist.facility_id)

  if (checklist.status === 'completed' || checklist.status === 'flagged') {
    return { success: false, error: 'Checklist is already closed and cannot be modified.' }
  }

  const isMissing = input.isVerified && input.quantityFound < (item.quantity_expected ?? 0)

  const { error } = await supabase
    .from('tray_checklist_items')
    .update({
      quantity_found: input.quantityFound,
      is_verified:    input.isVerified,
      is_missing:     isMissing,
      verified_by:    actor.id,
      verified_at:    new Date().toISOString(),
      notes:          input.notes ?? null,
    })
    .eq('id', input.trayChecklistItemId)

  if (error) return { success: false, error: 'Failed to update item' }

  await writeAuditLog({
    supabase, facilityId: actor.facilityId, actorId: actor.id, actorRole: actor.role,
    action:     input.isVerified ? 'tray_checklist.item_checked' : 'tray_checklist.item_unchecked',
    entityType: 'tray_checklist_items', entityId: input.trayChecklistItemId,
    afterState: { quantity_found: input.quantityFound, is_missing: isMissing },
  })

  return { success: true }
}

// ---------------------------------------------------------------------------
// completeTrayChecklist
// All required items must be verified. If any required item is missing,
// the checklist closes as 'flagged' — surfacing the gap to leads and the OR.
// ---------------------------------------------------------------------------
const CompleteTrayChecklistSchema = z.object({ trayChecklistId: z.string().uuid() })

export async function completeTrayChecklist(
  raw: unknown
): Promise<ActionResult<{ status: 'completed' | 'flagged' }>> {
  const actor = await requirePermission('canCompleteTrayChecklist', { throwInsteadOfRedirect: true })
  const parsed = CompleteTrayChecklistSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: 'Invalid input' }
  const { trayChecklistId } = parsed.data
  const supabase = createSupabaseServerClient()

  const { data: checklist } = await supabase
    .from('tray_checklists')
    .select('id, facility_id, status, tray_name_snapshot')
    .eq('id', trayChecklistId)
    .single()

  if (!checklist) return { success: false, error: 'Checklist not found' }
  requireFacilityMatch(actor, checklist.facility_id)
  if (checklist.status === 'completed' || checklist.status === 'flagged') {
    return { success: false, error: 'Checklist is already closed.' }
  }

  const { data: items } = await supabase
    .from('tray_checklist_items')
    .select('id, is_required_snapshot, is_verified, is_missing')
    .eq('tray_checklist_id', trayChecklistId)

  const unverifiedRequired = (items ?? []).filter(i => i.is_required_snapshot && !i.is_verified)
  if (unverifiedRequired.length > 0) {
    return { success: false, error: `${unverifiedRequired.length} required item(s) not yet verified.` }
  }

  const hasMissingRequired = (items ?? []).some(i => i.is_required_snapshot && i.is_missing)
  const finalStatus = hasMissingRequired ? 'flagged' : 'completed'

  const { error } = await supabase
    .from('tray_checklists')
    .update({ status: finalStatus, completed_at: new Date().toISOString() })
    .eq('id', trayChecklistId)

  if (error) return { success: false, error: 'Failed to complete checklist' }

  // Strict audit — checklist completion is a critical accountability event
  await writeAuditLogStrict({
    supabase, facilityId: actor.facilityId, actorId: actor.id, actorRole: actor.role,
    action:      finalStatus === 'flagged' ? 'tray_checklist.flagged' : 'tray_checklist.completed',
    entityType:  'tray_checklists', entityId: trayChecklistId,
    beforeState: { status: checklist.status },
    afterState:  { status: finalStatus, missing_required: hasMissingRequired },
  })

  return { success: true, data: { status: finalStatus } }
}


// =============================================================================
// IN-ROOM WORKFLOW — THE TRUTH LAYER
//
// The OR workflow verifies what upstream preparation actually delivered.
// It does not block on upstream completion — the OR team may discover gaps —
// but completeWorkflowRun surfaces every upstream gap as a traceable
// missing_item_report linked to the exact checklist item that failed.
// =============================================================================

const CompleteWorkflowStepSchema = z.object({
  workflowRunStepId: z.string().uuid(),
  numericValue:      z.number().optional(),
  notes:             z.string().max(1000).optional(),
})

export async function completeWorkflowStep(
  raw: unknown
): Promise<ActionResult<void>> {
  const actor = await requirePermission('canCompleteWorkflowStep', { throwInsteadOfRedirect: true })
  const parsed = CompleteWorkflowStepSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: 'Invalid input' }
  const input = parsed.data
  const supabase = createSupabaseServerClient()

  const { data: step } = await supabase
    .from('workflow_run_steps')
    .select('id, is_completed, required_role_snapshot, step_type_snapshot, name_snapshot, workflow_runs(facility_id, case_id)')
    .eq('id', input.workflowRunStepId)
    .single()

  if (!step) return { success: false, error: 'Step not found' }
  const run = step.workflow_runs as { facility_id: string; case_id: string } | null
  if (!run) return { success: false, error: 'Workflow run not found' }
  requireFacilityMatch(actor, run.facility_id)

  if (step.is_completed) return { success: false, error: 'Step is already completed.' }

  // Business rule: role-gated steps enforce the required_role from the template
  if (step.required_role_snapshot && step.required_role_snapshot !== actor.role) {
    const isAdmin = ['system_admin', 'facility_admin'].includes(actor.role)
    if (!isAdmin) {
      return {
        success: false,
        error: `This step requires a ${step.required_role_snapshot}. You are signed in as ${actor.role}.`,
      }
    }
  }

  if (step.step_type_snapshot === 'count' && input.numericValue === undefined) {
    return { success: false, error: 'A count value is required for this step.' }
  }

  const { error } = await supabase
    .from('workflow_run_steps')
    .update({
      is_completed:  true,
      completed_by:  actor.id,
      completed_at:  new Date().toISOString(),
      numeric_value: input.numericValue ?? null,
      notes:         input.notes ?? null,
    })
    .eq('id', input.workflowRunStepId)

  if (error) return { success: false, error: 'Failed to complete step' }

  await writeAuditLog({
    supabase, facilityId: actor.facilityId, actorId: actor.id, actorRole: actor.role,
    action: 'workflow_run.step_completed', entityType: 'workflow_run_steps', entityId: input.workflowRunStepId,
    afterState: { step: step.name_snapshot, numeric_value: input.numericValue, completed_by_role: actor.role },
    metadata:   { case_id: run.case_id },
  })

  return { success: true }
}

// ---------------------------------------------------------------------------
// completeWorkflowRun — the central truth-layer accountability event
//
// Before closing: verifies all required steps are complete.
// After closing: scans every upstream tray and cart checklist for flagged items.
// For each upstream gap not yet reported, auto-generates a missing_item_report
// with a FK back to the specific upstream checklist item that failed.
// Sets run status 'flagged' if any open reports exist, 'completed' otherwise.
// ---------------------------------------------------------------------------
const CompleteWorkflowRunSchema = z.object({ workflowRunId: z.string().uuid() })

export async function completeWorkflowRun(
  raw: unknown
): Promise<ActionResult<{ status: 'completed' | 'flagged'; openReports: number }>> {
  const actor = await requirePermission('canCompleteWorkflowRun', { throwInsteadOfRedirect: true })
  const parsed = CompleteWorkflowRunSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: 'Invalid input' }
  const { workflowRunId } = parsed.data
  const supabase = createSupabaseServerClient()

  const { data: run } = await supabase
    .from('workflow_runs')
    .select('id, facility_id, case_id, status')
    .eq('id', workflowRunId)
    .single()

  if (!run) return { success: false, error: 'Workflow run not found' }
  requireFacilityMatch(actor, run.facility_id)
  if (run.status === 'completed' || run.status === 'flagged') {
    return { success: false, error: 'Workflow run is already closed.' }
  }

  // Assert all required steps complete
  const { data: steps } = await supabase
    .from('workflow_run_steps')
    .select('id, is_completed, is_required_snapshot, name_snapshot')
    .eq('workflow_run_id', workflowRunId)

  const incomplete = (steps ?? []).filter(s => s.is_required_snapshot && !s.is_completed)
  if (incomplete.length > 0) {
    return {
      success: false,
      error: `Cannot close: ${incomplete.length} required step(s) incomplete: ${incomplete.map(s => s.name_snapshot).join(', ')}.`,
    }
  }

  // Scan upstream checklists — explicit facility_id filter in addition to RLS
  const { data: trayChecklists } = await supabase
    .from('tray_checklists')
    .select('id, tray_checklist_items(id, name_snapshot, category_snapshot, quantity_expected, quantity_found, is_missing, is_required_snapshot)')
    .eq('case_id', run.case_id)
    .eq('facility_id', run.facility_id)   // explicit, not just RLS

  const { data: cartChecklists } = await supabase
    .from('case_cart_checklists')
    .select('id, case_cart_checklist_items(id, name_snapshot, category_snapshot, quantity_expected, quantity_found, is_missing, is_required_snapshot)')
    .eq('case_id', run.case_id)
    .eq('facility_id', run.facility_id)   // explicit, not just RLS

  // Bulk-fetch already-reported item IDs for this case to avoid N individual COUNT queries
  const { data: existingReports } = await supabase
    .from('missing_item_reports')
    .select('tray_checklist_item_id, case_cart_checklist_item_id')
    .eq('case_id', run.case_id)
    .eq('facility_id', run.facility_id)

  const reportedTrayItemIds = new Set(
    (existingReports ?? []).map(r => r.tray_checklist_item_id).filter(Boolean) as string[]
  )
  const reportedCartItemIds = new Set(
    (existingReports ?? []).map(r => r.case_cart_checklist_item_id).filter(Boolean) as string[]
  )

  const newReports: object[] = []

  for (const tray of trayChecklists ?? []) {
    const trayItems = tray.tray_checklist_items as Array<{
      id: string; name_snapshot: string; category_snapshot: string;
      quantity_expected: number; quantity_found: number | null; is_missing: boolean;
    }> ?? []
    for (const item of trayItems.filter(i => i.is_missing)) {
      if (!reportedTrayItemIds.has(item.id)) {
        newReports.push({
          facility_id: run.facility_id, case_id: run.case_id,
          discovered_at_stage: 'tray_prep',
          tray_checklist_item_id: item.id,
          item_name_snapshot: item.name_snapshot,
          item_category_snapshot: item.category_snapshot,
          quantity_expected: item.quantity_expected,
          quantity_found: item.quantity_found ?? 0,
          caused_delay: false, was_resolved: false,
          reported_by: actor.id, reported_at: new Date().toISOString(),
        })
      }
    }
  }

  for (const cart of cartChecklists ?? []) {
    const cartItems = cart.case_cart_checklist_items as Array<{
      id: string; name_snapshot: string; category_snapshot: string;
      quantity_expected: number; quantity_found: number | null; is_missing: boolean;
    }> ?? []
    for (const item of cartItems.filter(i => i.is_missing)) {
      if (!reportedCartItemIds.has(item.id)) {
        newReports.push({
          facility_id: run.facility_id, case_id: run.case_id,
          discovered_at_stage: 'case_cart',
          case_cart_checklist_item_id: item.id,
          item_name_snapshot: item.name_snapshot,
          item_category_snapshot: item.category_snapshot,
          quantity_expected: item.quantity_expected,
          quantity_found: item.quantity_found ?? 0,
          caused_delay: false, was_resolved: false,
          reported_by: actor.id, reported_at: new Date().toISOString(),
        })
      }
    }
  }

  if (newReports.length > 0) {
    await supabase.from('missing_item_reports').insert(newReports)
  }

  const { count: openReports } = await supabase
    .from('missing_item_reports').select('id', { count: 'exact', head: true })
    .eq('case_id', run.case_id).eq('was_resolved', false)

  const finalStatus = (openReports ?? 0) > 0 ? 'flagged' : 'completed'

  const { error } = await supabase
    .from('workflow_runs')
    .update({ status: finalStatus, completed_at: new Date().toISOString() })
    .eq('id', workflowRunId)

  if (error) return { success: false, error: 'Failed to close workflow run' }

  await writeAuditLogStrict({
    supabase, facilityId: actor.facilityId, actorId: actor.id, actorRole: actor.role,
    action: 'workflow_run.completed', entityType: 'workflow_runs', entityId: workflowRunId,
    afterState: { status: finalStatus, auto_reports_generated: newReports.length, open_reports: openReports ?? 0 },
    metadata: { case_id: run.case_id },
  })

  return { success: true, data: { status: finalStatus, openReports: openReports ?? 0 } }
}


// =============================================================================
// MISSING ITEM REPORTS
// Actors: domain-appropriate — SPD staff for tray_prep, cart staff for case_cart,
//         OR team for in_room_workflow.
// =============================================================================

const FileMissingItemSchema = z.object({
  caseId:                   z.string().uuid(),
  discoveredAtStage:        z.enum(['tray_prep', 'case_cart', 'in_room_workflow']),
  itemNameSnapshot:         z.string().min(1).max(200),
  itemCategorySnapshot:     z.string().optional(),
  quantityExpected:         z.number().int().min(0).optional(),
  quantityFound:            z.number().int().min(0).default(0),
  causedDelay:              z.boolean().default(false),
  delayMinutes:             z.number().int().min(0).optional(),
  clinicalImpactNotes:      z.string().max(1000).optional(),
  trayChecklistItemId:      z.string().uuid().optional(),
  caseCartChecklistItemId:  z.string().uuid().optional(),
  workflowRunStepId:        z.string().uuid().optional(),
})

export async function fileMissingItemReport(
  raw: unknown
): Promise<ActionResult<{ reportId: string }>> {
  const actor = await requirePermission('canFileMissingItemReport', { throwInsteadOfRedirect: true })
  const parsed = FileMissingItemSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: 'Invalid input', fieldErrors: parsed.error.flatten().fieldErrors }
  const input = parsed.data

  // Business rule: actors must file in their domain stage.
  // Prevent OR staff filing tray_prep reports (they weren't there).
  // Prevent SPD staff filing in_room_workflow reports (they're not in the OR).
  const stageDomainConflicts: Record<string, string[]> = {
    tray_prep:          ['scrub_tech', 'circulating_nurse'],
    in_room_workflow:   ['spd_staff'],
    case_cart:          ['spd_staff'],
  }
  const blocked = stageDomainConflicts[input.discoveredAtStage] ?? []
  if (blocked.includes(actor.role)) {
    return {
      success: false,
      error: `A ${actor.role} cannot file a report for the '${input.discoveredAtStage}' stage.`,
    }
  }

  const supabase = createSupabaseServerClient()
  const { data: caseRecord } = await supabase
    .from('cases').select('id, facility_id').eq('id', input.caseId).single()
  if (!caseRecord) return { success: false, error: 'Case not found' }
  requireFacilityMatch(actor, caseRecord.facility_id)

  const { data: report, error } = await supabase
    .from('missing_item_reports')
    .insert({
      facility_id: actor.facilityId, case_id: input.caseId,
      discovered_at_stage: input.discoveredAtStage,
      item_name_snapshot: input.itemNameSnapshot,
      item_category_snapshot: input.itemCategorySnapshot ?? null,
      quantity_expected: input.quantityExpected ?? null,
      quantity_found: input.quantityFound,
      caused_delay: input.causedDelay,
      delay_minutes: input.delayMinutes ?? null,
      clinical_impact_notes: input.clinicalImpactNotes ?? null,
      tray_checklist_item_id: input.trayChecklistItemId ?? null,
      case_cart_checklist_item_id: input.caseCartChecklistItemId ?? null,
      workflow_run_step_id: input.workflowRunStepId ?? null,
      reported_by: actor.id, reported_at: new Date().toISOString(),
    })
    .select('id').single()

  if (error || !report) return { success: false, error: 'Failed to save report' }

  await writeAuditLogStrict({
    supabase, facilityId: actor.facilityId, actorId: actor.id, actorRole: actor.role,
    action: 'missing_item.reported', entityType: 'missing_item_reports', entityId: report.id,
    afterState: { item: input.itemNameSnapshot, stage: input.discoveredAtStage, caused_delay: input.causedDelay },
  })

  return { success: true, data: { reportId: report.id } }
}


// =============================================================================
// EXTRA ITEM SUGGESTIONS — CASE-LEVEL ONLY
//
// Creates a suggestion record. Does NOT touch any template.
// SPD staff are excluded — they are not present for live cases.
// The path to a template is: suggest → review → promote → publish (4 gates).
// =============================================================================

const SuggestExtraItemSchema = z.object({
  caseId:             z.string().uuid(),
  notedAtStage:       z.enum(['case_cart', 'in_room_workflow']),
  itemName:           z.string().min(1).max(200),
  itemCategory:       z.enum(['instrument','implant','supply','suture','medication','equipment','other']),
  quantityUsed:       z.number().int().min(1),
  reasonNotes:        z.string().max(1000).optional(),
  workflowRunId:      z.string().uuid().optional(),
  caseCartChecklistId:z.string().uuid().optional(),
})

export async function suggestExtraItem(
  raw: unknown
): Promise<ActionResult<{ suggestionId: string }>> {
  const actor = await requirePermission('canSuggestExtraItem', { throwInsteadOfRedirect: true })
  const parsed = SuggestExtraItemSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: 'Invalid input', fieldErrors: parsed.error.flatten().fieldErrors }
  const input = parsed.data
  const supabase = createSupabaseServerClient()

  const { data: caseRecord } = await supabase
    .from('cases').select('id, facility_id, status').eq('id', input.caseId).single()
  if (!caseRecord) return { success: false, error: 'Case not found' }
  requireFacilityMatch(actor, caseRecord.facility_id)

  if (['completed', 'cancelled'].includes(caseRecord.status)) {
    return { success: false, error: 'Cannot add suggestions to a completed or cancelled case.' }
  }

  // Deduplication: prevent same user logging the same item for the same case twice.
  // Different users logging the same item is legitimate — it reinforces the signal.
  const { count: existingCount } = await supabase
    .from('extra_item_suggestions')
    .select('id', { count: 'exact', head: true })
    .eq('case_id', input.caseId)
    .eq('item_name', input.itemName)
    .eq('suggested_by', actor.id)

  if ((existingCount ?? 0) > 0) {
    return {
      success: false,
      error: 'You already logged this item for this case. Check the approval queue for its review status.',
    }
  }

  const { data: suggestion, error } = await supabase
    .from('extra_item_suggestions')
    .insert({
      facility_id: actor.facilityId, case_id: input.caseId,
      noted_at_stage: input.notedAtStage,
      item_name: input.itemName, item_category: input.itemCategory,
      quantity_used: input.quantityUsed, reason_notes: input.reasonNotes ?? null,
      workflow_run_id: input.workflowRunId ?? null,
      case_cart_checklist_id: input.caseCartChecklistId ?? null,
      suggested_by: actor.id, suggested_at: new Date().toISOString(),
    })
    .select('id').single()

  if (error || !suggestion) return { success: false, error: 'Failed to save suggestion' }

  // Auto-create approval queue entry
  await supabase.from('approval_queue').insert({
    facility_id: actor.facilityId,
    extra_item_suggestion_id: suggestion.id,
    status: 'pending',
  })

  await writeAuditLogStrict({
    supabase, facilityId: actor.facilityId, actorId: actor.id, actorRole: actor.role,
    action: 'extra_item.logged', entityType: 'extra_item_suggestions', entityId: suggestion.id,
    afterState: { item: input.itemName, quantity: input.quantityUsed, stage: input.notedAtStage },
  })

  return { success: true, data: { suggestionId: suggestion.id } }
}


// =============================================================================
// APPROVAL QUEUE — STEP 1: CLINICAL REVIEW
// Actor: or_lead, spd_lead, facility_admin, system_admin
// This is a judgment about clinical validity. NOT a standardization decision.
// Does NOT set promotion_target or any template destination.
// =============================================================================

const ReviewSuggestionSchema = z.object({
  queueId:       z.string().uuid(),
  decision:      z.enum(['approved', 'rejected']),
  reviewerNotes: z.string().max(500).optional(),
})

export async function reviewSuggestion(
  raw: unknown
): Promise<ActionResult<void>> {
  const actor = await requirePermission('canApproveOrRejectSuggestion', { throwInsteadOfRedirect: true })
  const parsed = ReviewSuggestionSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: 'Invalid input' }
  const input = parsed.data
  const supabase = createSupabaseServerClient()

  const { data: queueItem } = await supabase
    .from('approval_queue').select('id, facility_id, status').eq('id', input.queueId).single()
  if (!queueItem) return { success: false, error: 'Queue item not found' }
  if (queueItem.status !== 'pending') {
    return { success: false, error: `Already reviewed (status: ${queueItem.status}).` }
  }
  requireFacilityMatch(actor, queueItem.facility_id)

  const { error } = await supabase
    .from('approval_queue')
    .update({ status: input.decision, reviewed_by: actor.id, reviewed_at: new Date().toISOString(), reviewer_notes: input.reviewerNotes ?? null })
    .eq('id', input.queueId)

  if (error) return { success: false, error: 'Failed to update review' }

  await writeAuditLogStrict({
    supabase, facilityId: actor.facilityId, actorId: actor.id, actorRole: actor.role,
    action: input.decision === 'approved' ? 'approval.approved' : 'approval.rejected',
    entityType: 'approval_queue', entityId: input.queueId,
    beforeState: { status: 'pending' }, afterState: { status: input.decision },
  })

  return { success: true }
}


// =============================================================================
// APPROVAL QUEUE — STEP 2: STANDARDIZATION DECISION
// Actor: facility_admin, system_admin ONLY
// Marks an approved suggestion for promotion. Does NOT publish a template.
// =============================================================================

const PromoteToTemplateSchema = z.object({
  queueId:                     z.string().uuid(),
  promotionTarget:             z.enum(['optional', 'required']),
  promoteToTrayId:             z.string().uuid().optional(),
  promoteToCartTemplateId:     z.string().uuid().optional(),
  promoteToWorkflowTemplateId: z.string().uuid().optional(),
  adminNotes:                  z.string().max(500).optional(),
}).refine(
  (d) => [d.promoteToTrayId, d.promoteToCartTemplateId, d.promoteToWorkflowTemplateId].filter(Boolean).length === 1,
  { message: 'Exactly one destination template must be specified.' }
)

export async function promoteApprovedToTemplate(
  raw: unknown
): Promise<ActionResult<void>> {
  const actor = await requirePermission('canPromoteApprovedToTemplate', { throwInsteadOfRedirect: true })
  const parsed = PromoteToTemplateSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: parsed.error.errors[0]?.message ?? 'Invalid input' }
  const input = parsed.data
  const supabase = createSupabaseServerClient()

  const { data: queueItem } = await supabase
    .from('approval_queue').select('id, facility_id, status, promotion_target').eq('id', input.queueId).single()
  if (!queueItem) return { success: false, error: 'Queue item not found' }
  if (queueItem.status !== 'approved') {
    return { success: false, error: `Item must be 'approved' before promotion. Current status: ${queueItem.status}. Complete clinical review first.` }
  }
  if (queueItem.promotion_target) return { success: false, error: 'Already marked for promotion.' }
  requireFacilityMatch(actor, queueItem.facility_id)

  // Verify destination template belongs to the same facility as the queue item
  // Prevents admins from accidentally (or maliciously) promoting to another facility's templates
  if (input.promoteToTrayId) {
    const { data: tray } = await supabase.from('trays').select('facility_id').eq('id', input.promoteToTrayId).single()
    if (!tray) return { success: false, error: 'Destination tray not found.' }
    requireFacilityMatch(actor, tray.facility_id)
  }
  if (input.promoteToCartTemplateId) {
    const { data: cart } = await supabase.from('case_cart_templates').select('facility_id').eq('id', input.promoteToCartTemplateId).single()
    if (!cart) return { success: false, error: 'Destination cart template not found.' }
    requireFacilityMatch(actor, cart.facility_id)
  }
  if (input.promoteToWorkflowTemplateId) {
    const { data: wf } = await supabase.from('workflow_templates').select('facility_id').eq('id', input.promoteToWorkflowTemplateId).single()
    if (!wf) return { success: false, error: 'Destination workflow template not found.' }
    requireFacilityMatch(actor, wf.facility_id)
  }

  const { error } = await supabase
    .from('approval_queue')
    .update({
      promotion_target:               input.promotionTarget,
      promote_to_tray_id:             input.promoteToTrayId ?? null,
      promote_to_case_cart_template_id: input.promoteToCartTemplateId ?? null,
      promote_to_workflow_template_id:  input.promoteToWorkflowTemplateId ?? null,
    })
    .eq('id', input.queueId)

  if (error) return { success: false, error: 'Failed to mark for promotion' }

  await writeAuditLogStrict({
    supabase, facilityId: actor.facilityId, actorId: actor.id, actorRole: actor.role,
    action: 'approval.promoted_to_template', entityType: 'approval_queue', entityId: input.queueId,
    afterState: { promotion_target: input.promotionTarget, destination_tray: input.promoteToTrayId, destination_cart: input.promoteToCartTemplateId },
  })

  return { success: true }
}


// =============================================================================
// TEMPLATE PUBLICATION — STEP 3 (THE ONLY ACTION THAT CHANGES A TEMPLATE)
// Actor: facility_admin, system_admin ONLY
// =============================================================================

const PublishTemplateVersionSchema = z.object({
  trayId:               z.string().uuid(),
  notes:                z.string().max(500).optional(),
  incorporatedQueueIds: z.array(z.string().uuid()).optional(),
  items: z.array(z.object({
    name:       z.string().min(1).max(200),
    category:   z.enum(['instrument','implant','supply','suture','medication','equipment','other']),
    quantity:   z.number().int().min(1),
    isRequired: z.boolean(),
    position:   z.number().int().min(0),
    notes:      z.string().max(500).optional(),
  })).min(1),
})

export async function publishTrayTemplateVersion(
  raw: unknown
): Promise<ActionResult<{ versionId: string; versionNumber: number }>> {
  const actor = await requirePermission('canPublishTemplateVersion', { throwInsteadOfRedirect: true })
  const parsed = PublishTemplateVersionSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: 'Invalid input' }
  const input = parsed.data
  const supabase = createSupabaseServerClient()

  const { data: tray } = await supabase
    .from('trays').select('id, facility_id, name').eq('id', input.trayId).single()
  if (!tray) return { success: false, error: 'Tray not found' }
  requireFacilityMatch(actor, tray.facility_id)

  const { data: latest } = await supabase
    .from('tray_versions').select('version_number').eq('tray_id', input.trayId)
    .order('version_number', { ascending: false }).limit(1)
  const nextVersion = latest && latest.length > 0 ? latest[0].version_number + 1 : 1

  // Create version — DB trigger demotes the previous is_current version
  const { data: version, error: versionError } = await supabase
    .from('tray_versions')
    .insert({ tray_id: input.trayId, facility_id: actor.facilityId, version_number: nextVersion, is_published: true, is_current: true, published_at: new Date().toISOString(), published_by: actor.id, notes: input.notes ?? null })
    .select('id').single()

  if (versionError || !version) return { success: false, error: 'Failed to create version' }

  const { error: itemsError } = await supabase.from('tray_items').insert(
    input.items.map(item => ({
      tray_version_id: version.id, facility_id: actor.facilityId,
      name: item.name, category: item.category, quantity: item.quantity,
      is_required: item.isRequired, position: item.position, notes: item.notes ?? null,
    }))
  )
  if (itemsError) return { success: false, error: 'Failed to insert items' }

  // Backfill queue items with the version they landed in.
  // Scoped to: this tray, approved status, this facility — prevents
  // accidentally backfilling queue items from other templates.
  if (input.incorporatedQueueIds?.length) {
    await supabase
      .from('approval_queue')
      .update({ promoted_to_tray_version_id: version.id })
      .in('id', input.incorporatedQueueIds)
      .eq('promote_to_tray_id', input.trayId)      // must target THIS tray
      .eq('status', 'approved')                    // must be in approved state
      .eq('facility_id', actor.facilityId)          // must be this facility
  }

  // Strict audit — this is the only action that changes a template standard
  await writeAuditLogStrict({
    supabase, facilityId: actor.facilityId, actorId: actor.id, actorRole: actor.role,
    action: 'template.tray_version_published', entityType: 'tray_versions', entityId: version.id,
    afterState: { tray: tray.name, version: nextVersion, item_count: input.items.length, incorporated_suggestions: input.incorporatedQueueIds?.length ?? 0 },
  })

  return { success: true, data: { versionId: version.id, versionNumber: nextVersion } }
}
