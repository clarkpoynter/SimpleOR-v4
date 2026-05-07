// app/(app)/cases/[caseId]/workflow/page.tsx
// The in-room truth layer.
// Fetches everything the WorkflowClient needs in one parallel batch:
//   - case record
//   - active workflow run + steps (with expected items joined from template)
//   - upstream tray + cart checklist statuses
//   - open missing report count
//   - available workflow templates (for start-run picker when no run exists)
//   - recent extra items (for AddExtraItemModal autosuggest)
// None of this data is fetched client-side — it's all server-rendered and
// passed as props. WorkflowClient calls server actions for mutations only.
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requirePermission } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { hasPermission } from '@/types/roles'
import { WorkflowClient, type WorkflowStep } from '@/components/cases/WorkflowClient'
import type { ExpectedItem } from '@/components/cases/ReportMissingItemModal'
import type { RecentItem } from '@/components/cases/AddExtraItemModal'
import { ArrowLeft } from 'lucide-react'

export const metadata = { title: 'Workflow — SimpleOR' }

export default async function CaseWorkflowPage({
  params,
}: {
  params: { caseId: string }
}) {
  const user     = await requirePermission('canCompleteWorkflowStep')
  const supabase = createSupabaseServerClient()

  // ── Parallel fetch everything ──────────────────────────────────────────────
  const [
    caseRes,
    runRes,
    trayRes,
    cartRes,
    openReportsRes,
    templateRes,
    recentItemsRes,
  ] = await Promise.all([
    // Case record
    supabase
      .from('cases')
      .select('id, procedure_name_snapshot, or_room, scheduled_at, status, surgeon_name')
      .eq('id', params.caseId)
      .eq('facility_id', user.facilityId)
      .single(),

    // Active workflow run + steps
    // Steps are joined with the template step to get expected items
    supabase
      .from('workflow_runs')
      .select(`
        id,
        template_name_snapshot,
        status,
        workflow_run_steps (
          id,
          name_snapshot,
          step_type_snapshot,
          required_role_snapshot,
          position_snapshot,
          is_required_snapshot,
          is_completed,
          completed_at,
          numeric_value,
          notes,
          workflow_template_step_id
        )
      `)
      .eq('case_id', params.caseId)
      .eq('facility_id', user.facilityId)
      .in('status', ['in_progress', 'not_started', 'flagged', 'completed'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),

    // Upstream tray checklists
    supabase
      .from('tray_checklists')
      .select('id, tray_name_snapshot, status')
      .eq('case_id', params.caseId)
      .eq('facility_id', user.facilityId),

    // Upstream cart checklists
    supabase
      .from('case_cart_checklists')
      .select('id, template_name_snapshot, status')
      .eq('case_id', params.caseId)
      .eq('facility_id', user.facilityId),

    // Open missing reports count
    supabase
      .from('missing_item_reports')
      .select('id', { count: 'exact', head: true })
      .eq('case_id', params.caseId)
      .eq('facility_id', user.facilityId)
      .eq('was_resolved', false),

    // Available workflow templates for this facility (for start-run picker)
    supabase
      .from('workflow_templates')
      .select(`
        id,
        name,
        procedure_id,
        workflow_template_versions ( id, is_current )
      `)
      .eq('facility_id', user.facilityId)
      .eq('is_archived', false),

    // Recent extra items for autosuggest
    supabase
      .from('extra_item_suggestions')
      .select('item_name, item_category')
      .eq('facility_id', user.facilityId)
      .order('suggested_at', { ascending: false })
      .limit(50),
  ])

  if (!caseRes.data) notFound()
  const caseRecord = caseRes.data
  const run        = runRes.data ?? null

  // ── Fetch expected items for each step (from template step items) ──────────
  // We have workflow_template_step_id on each run step — use it to pull items.
  // Single query across all step IDs for the run.
  let stepItemsByTemplateStepId: Record<string, ExpectedItem[]> = {}

  if (run && run.workflow_run_steps && run.workflow_run_steps.length > 0) {
    const stepIds = run.workflow_run_steps
      .map((s: { workflow_template_step_id: string | null }) => s.workflow_template_step_id)
      .filter(Boolean) as string[]

    if (stepIds.length > 0) {
      const { data: templateStepItems } = await supabase
        .from('workflow_template_step_items')
        .select('workflow_template_step_id, name, category, quantity, is_required, position')
        .in('workflow_template_step_id', stepIds)
        .order('position', { ascending: true })

      stepItemsByTemplateStepId = (templateStepItems ?? []).reduce<Record<string, ExpectedItem[]>>((acc, item) => {
        const key = item.workflow_template_step_id
        if (!acc[key]) acc[key] = []
        acc[key].push({ name: item.name, category: item.category, quantity: item.quantity })
        return acc
      }, {})
    }
  }

  // ── Assemble WorkflowStep objects ─────────────────────────────────────────
  const rawSteps = run
    ? [...((run.workflow_run_steps ?? []) as Array<{
        id: string
        name_snapshot: string
        step_type_snapshot: string
        required_role_snapshot: string | null
        position_snapshot: number
        is_required_snapshot: boolean
        is_completed: boolean
        completed_at: string | null
        numeric_value: number | null
        notes: string | null
        workflow_template_step_id: string | null
      }>)].sort((a, b) => (a.position_snapshot ?? 0) - (b.position_snapshot ?? 0))
    : []

  const steps: WorkflowStep[] = rawSteps.map(s => ({
    id:                    s.id,
    name_snapshot:         s.name_snapshot,
    step_type_snapshot:    s.step_type_snapshot,
    required_role_snapshot:s.required_role_snapshot,
    position_snapshot:     s.position_snapshot,
    is_required_snapshot:  s.is_required_snapshot,
    is_completed:          s.is_completed,
    completed_at:          s.completed_at,
    numeric_value:         s.numeric_value,
    notes:                 s.notes,
    expectedItems:         s.workflow_template_step_id
      ? (stepItemsByTemplateStepId[s.workflow_template_step_id] ?? [])
      : [],
  }))

  // ── Available templates (filter to those that have a current version) ────
  const availableTemplates = (templateRes.data ?? [])
    .filter(t => {
      const versions = t.workflow_template_versions as Array<{ id: string; is_current: boolean }>
      return versions.some(v => v.is_current)
    })
    .map(t => ({ id: t.id, name: t.name }))

  // ── Deduplicate recent items ──────────────────────────────────────────────
  const seen = new Set<string>()
  const recentItems: RecentItem[] = (recentItemsRes.data ?? [])
    .filter(r => { if (seen.has(r.item_name)) return false; seen.add(r.item_name); return true })
    .map(r => ({ name: r.item_name, category: r.item_category }))

  // ── Upstream statuses ────────────────────────────────────────────────────
  const trayChecklists = (trayRes.data ?? []).map(t => ({
    id:     t.id,
    name:   t.tray_name_snapshot,
    status: t.status,
  }))

  const cartChecklists = (cartRes.data ?? []).map(c => ({
    id:     c.id,
    name:   c.template_name_snapshot,
    status: c.status,
  }))

  const caseName = [
    caseRecord.procedure_name_snapshot,
    caseRecord.surgeon_name,
  ].filter(Boolean).join(' · ')

  return (
    <>
      {/* Back navigation */}
      <div className="px-4 lg:px-6 pt-4 flex items-center gap-4">
        <Link
          href="/cases"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors tap-target"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Cases
        </Link>
        {run && (
          <>
            <span className="text-muted-foreground/40">·</span>
            <Link
              href={`/cases/${params.caseId}/cart`}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Cart
            </Link>
          </>
        )}
      </div>

      <WorkflowClient
        runId={run?.id ?? null}
        runStatus={run?.status ?? 'not_started'}
        templateName={run?.template_name_snapshot ?? ''}
        steps={steps}
        caseId={caseRecord.id}
        caseName={caseName}
        orRoom={caseRecord.or_room}
        surgeonName={caseRecord.surgeon_name ?? null}
        scheduledAt={caseRecord.scheduled_at}
        caseStatus={caseRecord.status}
        availableTemplates={availableTemplates}
        trayChecklists={trayChecklists}
        cartChecklists={cartChecklists}
        openReportCount={openReportsRes.count ?? 0}
        userRole={user.role}
        canCreateRun={hasPermission(user.role, 'canCreateWorkflowRun')}
        canCompleteRun={hasPermission(user.role, 'canCompleteWorkflowRun')}
        canSuggestExtra={hasPermission(user.role, 'canSuggestExtraItem')}
        recentItems={recentItems}
      />
    </>
  )
}
