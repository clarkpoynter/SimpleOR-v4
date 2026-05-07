'use server'
// actions/admin/templateActions.ts
// Publish actions for all three template types.
// Pattern: every publish creates a NEW immutable version row + items.
// The DB trigger enforce_single_current_* demotes the old version atomically.
// Historical execution records snapshot the version at creation time —
// they are NEVER touched when a new version is published.
//
// publishTrayTemplateVersion already exists in serverActions.ts.
// This file adds the cart and workflow equivalents.

import { z } from 'zod'
import { requirePermission, requireFacilityMatch } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { writeAuditLogStrict } from '@/lib/db/audit'
import type { ActionResult } from '@/types/actions'

// ---------------------------------------------------------------------------
// Shared item schema (used by tray and cart — flat item lists)
// ---------------------------------------------------------------------------
const ItemSchema = z.object({
  name:       z.string().min(1).max(200),
  category:   z.enum(['instrument','implant','supply','suture','medication','equipment','other']),
  quantity:   z.number().int().min(1),
  isRequired: z.boolean(),
  position:   z.number().int().min(0),
  notes:      z.string().max(500).optional(),
})

// ---------------------------------------------------------------------------
// publishCartTemplateVersion
// ---------------------------------------------------------------------------
const PublishCartVersionSchema = z.object({
  cartTemplateId:       z.string().uuid(),
  notes:                z.string().max(500).optional(),
  incorporatedQueueIds: z.array(z.string().uuid()).optional(),
  items:                z.array(ItemSchema).min(1),
})

export async function publishCartTemplateVersion(
  raw: unknown
): Promise<ActionResult<{ versionId: string; versionNumber: number }>> {
  const actor = await requirePermission('canPublishTemplateVersion', { throwInsteadOfRedirect: true })

  const parsed = PublishCartVersionSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: 'Invalid input' }
  const input = parsed.data
  const supabase = createSupabaseServerClient()

  const { data: template } = await supabase
    .from('case_cart_templates')
    .select('id, facility_id, name')
    .eq('id', input.cartTemplateId)
    .single()

  if (!template) return { success: false, error: 'Cart template not found' }
  requireFacilityMatch(actor, template.facility_id)

  const { data: latest } = await supabase
    .from('case_cart_template_versions')
    .select('version_number')
    .eq('case_cart_template_id', input.cartTemplateId)
    .order('version_number', { ascending: false })
    .limit(1)

  const nextVersion = latest && latest.length > 0 ? latest[0].version_number + 1 : 1

  const { data: version, error: versionError } = await supabase
    .from('case_cart_template_versions')
    .insert({
      case_cart_template_id: input.cartTemplateId,
      facility_id:   actor.facilityId,
      version_number:nextVersion,
      is_published:  true,
      is_current:    true,
      published_at:  new Date().toISOString(),
      published_by:  actor.id,
      notes:         input.notes ?? null,
    })
    .select('id')
    .single()

  if (versionError || !version) return { success: false, error: 'Failed to create version' }

  const { error: itemsError } = await supabase
    .from('case_cart_template_items')
    .insert(input.items.map(item => ({
      case_cart_template_version_id: version.id,
      facility_id:  actor.facilityId,
      name:         item.name,
      category:     item.category,
      quantity:     item.quantity,
      is_required:  item.isRequired,
      position:     item.position,
      notes:        item.notes ?? null,
    })))

  if (itemsError) return { success: false, error: 'Failed to insert items' }

  if (input.incorporatedQueueIds?.length) {
    await supabase
      .from('approval_queue')
      .update({ promoted_to_case_cart_version_id: version.id })
      .in('id', input.incorporatedQueueIds)
      .eq('promote_to_case_cart_template_id', input.cartTemplateId)
      .eq('status', 'approved')
      .eq('facility_id', actor.facilityId)
  }

  await writeAuditLogStrict({
    supabase,
    facilityId:  actor.facilityId,
    actorId:     actor.id,
    actorRole:   actor.role,
    action:      'template.case_cart_version_published',
    entityType:  'case_cart_template_versions',
    entityId:    version.id,
    afterState:  {
      template:    template.name,
      version:     nextVersion,
      item_count:  input.items.length,
      incorporated_suggestions: input.incorporatedQueueIds?.length ?? 0,
    },
  })

  return { success: true, data: { versionId: version.id, versionNumber: nextVersion } }
}

// ---------------------------------------------------------------------------
// publishWorkflowTemplateVersion
// Workflow templates have steps (not flat items). Each step has a name,
// type, optional required_role, and optional sub-items.
// ---------------------------------------------------------------------------
const WorkflowStepSchema = z.object({
  name:        z.string().min(1).max(200),
  description: z.string().max(500).optional(),
  stepType:    z.enum(['check','count','sign','timeout']),
  requiredRole:z.string().nullable().optional(),
  position:    z.number().int().min(0),
  isRequired:  z.boolean(),
  items:       z.array(z.object({
    name:       z.string().min(1).max(200),
    category:   z.enum(['instrument','implant','supply','suture','medication','equipment','other']),
    quantity:   z.number().int().min(1),
    isRequired: z.boolean(),
    position:   z.number().int().min(0),
    notes:      z.string().max(500).optional(),
  })).optional(),
})

const PublishWorkflowVersionSchema = z.object({
  workflowTemplateId:   z.string().uuid(),
  notes:                z.string().max(500).optional(),
  incorporatedQueueIds: z.array(z.string().uuid()).optional(),
  steps:                z.array(WorkflowStepSchema).min(1),
})

export async function publishWorkflowTemplateVersion(
  raw: unknown
): Promise<ActionResult<{ versionId: string; versionNumber: number }>> {
  const actor = await requirePermission('canPublishTemplateVersion', { throwInsteadOfRedirect: true })

  const parsed = PublishWorkflowVersionSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: 'Invalid input' }
  const input = parsed.data
  const supabase = createSupabaseServerClient()

  const { data: template } = await supabase
    .from('workflow_templates')
    .select('id, facility_id, name')
    .eq('id', input.workflowTemplateId)
    .single()

  if (!template) return { success: false, error: 'Workflow template not found' }
  requireFacilityMatch(actor, template.facility_id)

  const { data: latest } = await supabase
    .from('workflow_template_versions')
    .select('version_number')
    .eq('workflow_template_id', input.workflowTemplateId)
    .order('version_number', { ascending: false })
    .limit(1)

  const nextVersion = latest && latest.length > 0 ? latest[0].version_number + 1 : 1

  const { data: version, error: versionError } = await supabase
    .from('workflow_template_versions')
    .insert({
      workflow_template_id: input.workflowTemplateId,
      facility_id:   actor.facilityId,
      version_number:nextVersion,
      is_published:  true,
      is_current:    true,
      published_at:  new Date().toISOString(),
      published_by:  actor.id,
      notes:         input.notes ?? null,
    })
    .select('id')
    .single()

  if (versionError || !version) return { success: false, error: 'Failed to create version' }

  // Insert steps and their sub-items in sequence
  for (const step of input.steps) {
    const { data: stepRow, error: stepError } = await supabase
      .from('workflow_template_steps')
      .insert({
        workflow_template_version_id: version.id,
        facility_id:   actor.facilityId,
        name:          step.name,
        description:   step.description ?? null,
        step_type:     step.stepType,
        required_role: step.requiredRole ?? null,
        position:      step.position,
        is_required:   step.isRequired,
      })
      .select('id')
      .single()

    if (stepError || !stepRow) return { success: false, error: `Failed to insert step "${step.name}"` }

    if (step.items && step.items.length > 0) {
      const { error: stepItemsError } = await supabase
        .from('workflow_template_step_items')
        .insert(step.items.map(item => ({
          workflow_template_step_id: stepRow.id,
          facility_id:  actor.facilityId,
          name:         item.name,
          category:     item.category,
          quantity:     item.quantity,
          is_required:  item.isRequired,
          position:     item.position,
          notes:        item.notes ?? null,
        })))
      if (stepItemsError) return { success: false, error: `Failed to insert items for step "${step.name}"` }
    }
  }

  if (input.incorporatedQueueIds?.length) {
    await supabase
      .from('approval_queue')
      .update({ promoted_to_workflow_version_id: version.id })
      .in('id', input.incorporatedQueueIds)
      .eq('promote_to_workflow_template_id', input.workflowTemplateId)
      .eq('status', 'approved')
      .eq('facility_id', actor.facilityId)
  }

  await writeAuditLogStrict({
    supabase,
    facilityId:  actor.facilityId,
    actorId:     actor.id,
    actorRole:   actor.role,
    action:      'template.workflow_version_published',
    entityType:  'workflow_template_versions',
    entityId:    version.id,
    afterState:  {
      template:  template.name,
      version:   nextVersion,
      step_count:input.steps.length,
      incorporated_suggestions: input.incorporatedQueueIds?.length ?? 0,
    },
  })

  return { success: true, data: { versionId: version.id, versionNumber: nextVersion } }
}
