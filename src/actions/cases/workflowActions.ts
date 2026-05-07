'use server'
// actions/cases/workflowActions.ts
// Server actions for in-room workflow execution.
// createWorkflowRun — initializes execution from the current template version.
// completeWorkflowStep and completeWorkflowRun live in serverActions.ts.
// This file handles the run creation which requires snapshot logic.

import { z } from 'zod'
import { requirePermission, requireFacilityMatch } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { writeAuditLog, writeAuditLogStrict } from '@/lib/db/audit'
import type { ActionResult } from '@/types/actions'

const CreateWorkflowRunSchema = z.object({
  caseId:             z.string().uuid(),
  workflowTemplateId: z.string().uuid(),  // the canonical template (not a version)
})

export async function createWorkflowRun(
  raw: unknown
): Promise<ActionResult<{ runId: string }>> {
  const actor = await requirePermission('canCreateWorkflowRun', { throwInsteadOfRedirect: true })

  const parsed = CreateWorkflowRunSchema.safeParse(raw)
  if (!parsed.success) return { success: false, error: 'Invalid input' }
  const input = parsed.data
  const supabase = createSupabaseServerClient()

  // Verify case + facility
  const { data: caseRecord } = await supabase
    .from('cases')
    .select('id, facility_id, procedure_name_snapshot, status')
    .eq('id', input.caseId)
    .single()

  if (!caseRecord) return { success: false, error: 'Case not found' }
  requireFacilityMatch(actor, caseRecord.facility_id)

  if (['completed', 'cancelled'].includes(caseRecord.status)) {
    return { success: false, error: 'Cannot start a workflow for a completed or cancelled case.' }
  }

  // Check no active run already exists
  const { count: existingRuns } = await supabase
    .from('workflow_runs')
    .select('id', { count: 'exact', head: true })
    .eq('case_id', input.caseId)
    .eq('facility_id', actor.facilityId)
    .in('status', ['not_started', 'in_progress'])

  if ((existingRuns ?? 0) > 0) {
    return { success: false, error: 'An active workflow run already exists for this case.' }
  }

  // Get the current published version of this workflow template
  const { data: template } = await supabase
    .from('workflow_templates')
    .select('id, name, workflow_template_versions ( id, version_number, is_current )')
    .eq('id', input.workflowTemplateId)
    .eq('facility_id', actor.facilityId)
    .single()

  if (!template) return { success: false, error: 'Workflow template not found' }

  const versions = template.workflow_template_versions as Array<{ id: string; version_number: number; is_current: boolean }>
  const currentVersion = versions.find(v => v.is_current)
  if (!currentVersion) return { success: false, error: 'No published version found for this template' }

  // Fetch all steps for this version (with their expected items)
  const { data: templateSteps } = await supabase
    .from('workflow_template_steps')
    .select('id, name, description, step_type, required_role, position, is_required')
    .eq('workflow_template_version_id', currentVersion.id)
    .order('position', { ascending: true })

  if (!templateSteps || templateSteps.length === 0) {
    return { success: false, error: 'This template has no steps. Please contact your facility admin.' }
  }

  // Create the run
  const { data: run, error: runError } = await supabase
    .from('workflow_runs')
    .insert({
      facility_id:                  actor.facilityId,
      case_id:                      input.caseId,
      workflow_template_id:         input.workflowTemplateId,
      workflow_template_version_id: currentVersion.id,
      template_name_snapshot:       template.name,
      status:                       'in_progress',
      started_by:                   actor.id,
      started_at:                   new Date().toISOString(),
    })
    .select('id')
    .single()

  if (runError || !run) return { success: false, error: 'Failed to create workflow run' }

  // Snapshot all steps — execution record is independent of template
  const stepRows = templateSteps.map(step => ({
    workflow_run_id:          run.id,
    workflow_template_step_id:step.id,
    name_snapshot:            step.name,
    step_type_snapshot:       step.step_type,
    required_role_snapshot:   step.required_role ?? null,
    position_snapshot:        step.position,
    is_required_snapshot:     step.is_required,
    is_completed:             false,
  }))

  const { error: stepsError } = await supabase
    .from('workflow_run_steps')
    .insert(stepRows)

  if (stepsError) return { success: false, error: 'Failed to snapshot workflow steps' }

  // Update case status to in_progress if it was scheduled
  if (caseRecord.status === 'scheduled') {
    await supabase
      .from('cases')
      .update({ status: 'in_progress', started_at: new Date().toISOString() })
      .eq('id', input.caseId)

    // Audit the case status change separately — traceable reason for the transition
    await writeAuditLogStrict({
      supabase,
      facilityId:  actor.facilityId,
      actorId:     actor.id,
      actorRole:   actor.role,
      action:      'case.status_changed',
      entityType:  'cases',
      entityId:    input.caseId,
      beforeState: { status: caseRecord.status },
      afterState:  { status: 'in_progress', triggered_by: 'workflow_run_created' },
      metadata:    { workflow_run_id: run.id },
    })
  }

  await writeAuditLogStrict({
    supabase,
    facilityId:  actor.facilityId,
    actorId:     actor.id,
    actorRole:   actor.role,
    action:      'workflow_run.created',
    entityType:  'workflow_runs',
    entityId:    run.id,
    afterState:  { case_id: input.caseId, template: template.name, step_count: templateSteps.length },
  })

  return { success: true, data: { runId: run.id } }
}
