// actions/cases/cartActions.ts
// Server actions for case cart checklist execution.
// These mirror the tray checklist actions exactly — same pattern,
// different table. Cart staff verify items; completion creates an
// execution record scoped to the case, never touching templates.
'use server'

import { z } from 'zod'
import { requirePermission, requireFacilityMatch } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { writeAuditLog, writeAuditLogStrict } from '@/lib/db/audit'
import type { ActionResult } from '@/types/actions'

// ---------------------------------------------------------------------------
// verifyCartChecklistItem
// Cart staff check off a single item. Optimistic UI calls this after updating
// local state — if it fails, the caller rolls back.
// ---------------------------------------------------------------------------
const VerifyCartItemSchema = z.object({
  cartChecklistItemId: z.string().uuid(),
  quantityFound:       z.number().int().min(0),
  isVerified:          z.boolean(),
  notes:               z.string().max(500).optional(),
})

export async function verifyCartChecklistItem(
  raw: unknown
): Promise<ActionResult<void>> {
  const actor = await requirePermission('canVerifyCartChecklistItem', { throwInsteadOfRedirect: true })

  const parsed = VerifyCartItemSchema.safeParse(raw)
  if (!parsed.success) {
    return { success: false, error: 'Invalid input', fieldErrors: parsed.error.flatten().fieldErrors }
  }
  const input = parsed.data
  const supabase = createSupabaseServerClient()

  const { data: item } = await supabase
    .from('case_cart_checklist_items')
    .select('id, case_cart_checklist_id, name_snapshot, quantity_expected, case_cart_checklists(facility_id, status)')
    .eq('id', input.cartChecklistItemId)
    .single()

  if (!item) return { success: false, error: 'Cart item not found' }
  const checklist = item.case_cart_checklists as { facility_id: string; status: string } | null
  if (!checklist) return { success: false, error: 'Cart checklist not found' }
  requireFacilityMatch(actor, checklist.facility_id)

  if (['completed', 'flagged'].includes(checklist.status)) {
    return { success: false, error: 'Cart is already closed and cannot be modified.' }
  }

  const isMissing = input.isVerified && input.quantityFound < (item.quantity_expected ?? 0)

  const { error } = await supabase
    .from('case_cart_checklist_items')
    .update({
      quantity_found: input.quantityFound,
      is_verified:    input.isVerified,
      is_missing:     isMissing,
      verified_by:    actor.id,
      verified_at:    new Date().toISOString(),
      notes:          input.notes ?? null,
    })
    .eq('id', input.cartChecklistItemId)

  if (error) return { success: false, error: 'Failed to update item' }

  await writeAuditLog({
    supabase,
    facilityId: actor.facilityId,
    actorId:    actor.id,
    actorRole:  actor.role,
    action:     input.isVerified ? 'case_cart_checklist.item_checked' : 'case_cart_checklist.item_unchecked',
    entityType: 'case_cart_checklist_items',
    entityId:   input.cartChecklistItemId,
    afterState: { quantity_found: input.quantityFound, is_missing: isMissing },
  })

  return { success: true }
}

// ---------------------------------------------------------------------------
// completeCartChecklist
// Closes the cart checklist. All required items must be verified or flagged
// missing. If any required items are missing, status becomes 'flagged' —
// which surfaces as a warning in the OR workflow truth layer.
//
// This creates NO changes to templates. The execution record is the cart
// checklist row and its items — snapshot data scoped to this case only.
// ---------------------------------------------------------------------------
const CompleteCartChecklistSchema = z.object({
  cartChecklistId: z.string().uuid(),
})

export async function completeCartChecklist(
  raw: unknown
): Promise<ActionResult<{ status: 'completed' | 'flagged' }>> {
  const actor = await requirePermission('canCompleteCartChecklist', { throwInsteadOfRedirect: true })

  const parsed = CompleteCartChecklistSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: 'Invalid input' }
  const { cartChecklistId } = parsed.data
  const supabase = createSupabaseServerClient()

  const { data: checklist } = await supabase
    .from('case_cart_checklists')
    .select('id, facility_id, status, template_name_snapshot, case_id')
    .eq('id', cartChecklistId)
    .single()

  if (!checklist) return { success: false, error: 'Cart checklist not found' }
  requireFacilityMatch(actor, checklist.facility_id)

  if (['completed', 'flagged'].includes(checklist.status)) {
    return { success: false, error: 'Cart is already closed.' }
  }

  const { data: items } = await supabase
    .from('case_cart_checklist_items')
    .select('id, is_required_snapshot, is_verified, is_missing')
    .eq('case_cart_checklist_id', cartChecklistId)

  const unverifiedRequired = (items ?? []).filter(i => i.is_required_snapshot && !i.is_verified)
  if (unverifiedRequired.length > 0) {
    return {
      success: false,
      error: `${unverifiedRequired.length} required item(s) not yet verified.`,
    }
  }

  const hasMissingRequired = (items ?? []).some(i => i.is_required_snapshot && i.is_missing)
  const finalStatus: 'completed' | 'flagged' = hasMissingRequired ? 'flagged' : 'completed'

  const { error } = await supabase
    .from('case_cart_checklists')
    .update({ status: finalStatus, completed_at: new Date().toISOString() })
    .eq('id', cartChecklistId)

  if (error) return { success: false, error: 'Failed to complete cart' }

  await writeAuditLogStrict({
    supabase,
    facilityId:  actor.facilityId,
    actorId:     actor.id,
    actorRole:   actor.role,
    action:      'case_cart_checklist.completed',
    entityType:  'case_cart_checklists',
    entityId:    cartChecklistId,
    beforeState: { status: checklist.status },
    afterState:  { status: finalStatus, missing_required: hasMissingRequired },
    metadata:    { case_id: checklist.case_id },
  })

  return { success: true, data: { status: finalStatus } }
}
