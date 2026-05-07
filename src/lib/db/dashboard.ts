// lib/db/dashboard.ts
// All dashboard data fetched in one place. Called by the dashboard page RSC.
// Queries are parallelized with Promise.all for performance.
// Each query is scoped by facility_id — RLS provides the second layer.
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import type { Role } from '@/types/roles'
import { hasPermission } from '@/types/roles'

export type DashboardData = {
  facility: { name: string } | null
  stats: {
    traysCompletedToday:    number
    traysFlaggedToday:      number
    activeCases:            number
    completedCasesToday:    number
    missingItemsToday:      number
    missingItemsWithDelay:  number
    extraItemsToday:        number
    pendingApprovals:       number
  }
  alerts: Alert[]
  todayCases: TodayCase[]
  recentActivity: ActivityItem[]
  moduleStatus: ModuleStatus
}

export type Alert = {
  id:       string
  level:    'critical' | 'warning' | 'info'
  title:    string
  detail:   string
  href?:    string
  linkText?: string
}

export type TodayCase = {
  id:                     string
  procedure_name_snapshot: string
  or_room:                string
  scheduled_at:           string
  status:                 string
  surgeon_name:           string | null
  tray_status:            string | null   // derived: worst tray status for this case
  cart_status:            string | null
}

export type ActivityItem = {
  id:         string
  action:     string
  entity_type:string
  actor_role: string
  created_at: string
  detail?:    string
}

export type ModuleStatus = {
  spd: {
    inProgress:   number
    flagged:      number
    completed:    number
  }
  caseCart: {
    inProgress:   number
    flagged:      number
    completed:    number
  }
  workflow: {
    active:       number
    flagged:      number
    completed:    number
  }
}

export async function fetchDashboardData(
  supabase: SupabaseClient<Database>,
  facilityId: string,
  role: Role,
): Promise<DashboardData> {
  const today      = new Date().toISOString().split('T')[0]
  const todayStart = `${today}T00:00:00Z`
  const todayEnd   = `${today}T23:59:59Z`

  // ── Parallel queries ──────────────────────────────────────────────────────

  const [
    facilityRes,
    todayCasesRes,
    trayStatsRes,
    missingTodayRes,
    extraTodayRes,
    pendingApprovalsRes,
    openMissingRes,
    recentActivityRes,
    cartStatsRes,
    workflowStatsRes,
  ] = await Promise.all([
    // Facility name
    supabase.from('facilities').select('name').eq('id', facilityId).single(),

    // Today's cases with tray + cart status aggregation
    supabase
      .from('cases')
      .select(`
        id, procedure_name_snapshot, or_room, scheduled_at, status, surgeon_name,
        tray_checklists ( status ),
        case_cart_checklists ( status )
      `)
      .eq('facility_id', facilityId)
      .gte('scheduled_at', todayStart)
      .lte('scheduled_at', todayEnd)
      .order('scheduled_at', { ascending: true })
      .limit(20),

    // Tray checklist stats today
    supabase
      .from('tray_checklists')
      .select('status')
      .eq('facility_id', facilityId)
      .gte('created_at', todayStart),

    // Missing item reports filed today
    supabase
      .from('missing_item_reports')
      .select('id, caused_delay, was_resolved, item_name_snapshot, discovered_at_stage, reported_at, cases ( procedure_name_snapshot, or_room )')
      .eq('facility_id', facilityId)
      .gte('reported_at', todayStart)
      .order('reported_at', { ascending: false })
      .limit(20),

    // Extra items logged today
    supabase
      .from('extra_item_suggestions')
      .select('id', { count: 'exact', head: true })
      .eq('facility_id', facilityId)
      .gte('suggested_at', todayStart),

    // Pending approvals (role-gated)
    hasPermission(role, 'canReviewApprovalQueue')
      ? supabase
          .from('approval_queue')
          .select('id', { count: 'exact', head: true })
          .eq('facility_id', facilityId)
          .eq('status', 'pending')
      : Promise.resolve({ count: 0, data: null, error: null }),

    // All open missing reports (not just today)
    supabase
      .from('missing_item_reports')
      .select('id, item_name_snapshot, discovered_at_stage, caused_delay, cases ( procedure_name_snapshot, or_room )')
      .eq('facility_id', facilityId)
      .eq('was_resolved', false)
      .order('reported_at', { ascending: false })
      .limit(5),

    // Recent audit log events for activity feed
    supabase
      .from('audit_logs')
      .select('id, action, entity_type, actor_role, created_at, after_state')
      .eq('facility_id', facilityId)
      .order('created_at', { ascending: false })
      .limit(12),

    // Case cart stats today
    supabase
      .from('case_cart_checklists')
      .select('status')
      .eq('facility_id', facilityId)
      .gte('created_at', todayStart),

    // Workflow run stats today
    supabase
      .from('workflow_runs')
      .select('status')
      .eq('facility_id', facilityId)
      .gte('created_at', todayStart),
  ])

  // ── Derived stats ─────────────────────────────────────────────────────────

  const trayRows     = trayStatsRes.data ?? []
  const cartRows     = cartStatsRes.data ?? []
  const workflowRows = workflowStatsRes.data ?? []
  const missingRows  = missingTodayRes.data ?? []

  const stats = {
    traysCompletedToday:   trayRows.filter(t => t.status === 'completed').length,
    traysFlaggedToday:     trayRows.filter(t => t.status === 'flagged').length,
    activeCases:           (todayCasesRes.data ?? []).filter(c => ['in_prep', 'in_progress'].includes(c.status)).length,
    completedCasesToday:   (todayCasesRes.data ?? []).filter(c => c.status === 'completed').length,
    missingItemsToday:     missingRows.length,
    missingItemsWithDelay: missingRows.filter(r => r.caused_delay).length,
    extraItemsToday:       extraTodayRes.count ?? 0,
    pendingApprovals:      pendingApprovalsRes.count ?? 0,
  }

  const moduleStatus: ModuleStatus = {
    spd: {
      inProgress: trayRows.filter(t => t.status === 'in_progress').length,
      flagged:    trayRows.filter(t => t.status === 'flagged').length,
      completed:  trayRows.filter(t => t.status === 'completed').length,
    },
    caseCart: {
      inProgress: cartRows.filter(t => t.status === 'in_progress').length,
      flagged:    cartRows.filter(t => t.status === 'flagged').length,
      completed:  cartRows.filter(t => t.status === 'completed').length,
    },
    workflow: {
      active:     workflowRows.filter(t => t.status === 'in_progress').length,
      flagged:    workflowRows.filter(t => t.status === 'flagged').length,
      completed:  workflowRows.filter(t => t.status === 'completed').length,
    },
  }

  // ── Alerts (priority-sorted) ───────────────────────────────────────────────
  const alerts: Alert[] = []

  // Critical: open missing reports that caused delays
  const delayReports = (openMissingRes.data ?? []).filter(r => r.caused_delay)
  if (delayReports.length > 0) {
    const names = delayReports.slice(0, 2).map(r => r.item_name_snapshot).join(', ')
    alerts.push({
      id:       'delay-reports',
      level:    'critical',
      title:    `${delayReports.length} unresolved item${delayReports.length > 1 ? 's' : ''} caused OR delay`,
      detail:   names + (delayReports.length > 2 ? ` +${delayReports.length - 2} more` : ''),
      href:     '/reports',
      linkText: 'View reports',
    })
  }

  // Warning: flagged tray checklists
  if (moduleStatus.spd.flagged > 0) {
    alerts.push({
      id:       'flagged-trays',
      level:    'warning',
      title:    `${moduleStatus.spd.flagged} tray checklist${moduleStatus.spd.flagged > 1 ? 's' : ''} flagged`,
      detail:   'Required items marked missing. Verify before case assignment.',
      href:     '/spd',
      linkText: 'Review trays',
    })
  }

  // Warning: flagged cart checklists
  if (moduleStatus.caseCart.flagged > 0) {
    alerts.push({
      id:       'flagged-carts',
      level:    'warning',
      title:    `${moduleStatus.caseCart.flagged} case cart${moduleStatus.caseCart.flagged > 1 ? 's' : ''} flagged`,
      detail:   'Cart items marked missing. OR team should be notified.',
      href:     '/cases',
      linkText: 'View cases',
    })
  }

  // Warning: open missing reports (non-delay)
  const openNonDelay = (openMissingRes.data ?? []).filter(r => !r.caused_delay)
  if (openNonDelay.length > 0) {
    alerts.push({
      id:       'open-reports',
      level:    'warning',
      title:    `${openNonDelay.length} open missing item report${openNonDelay.length > 1 ? 's' : ''}`,
      detail:   'Unresolved reports from today\'s cases.',
      href:     '/reports',
      linkText: 'View all',
    })
  }

  // Info: pending approvals
  if (stats.pendingApprovals > 0 && hasPermission(role, 'canReviewApprovalQueue')) {
    alerts.push({
      id:       'pending-approvals',
      level:    'info',
      title:    `${stats.pendingApprovals} suggestion${stats.pendingApprovals > 1 ? 's' : ''} awaiting review`,
      detail:   'Extra items logged during cases are pending your review.',
      href:     '/approvals',
      linkText: 'Review queue',
    })
  }

  // ── Today's cases (with upstream status derived) ───────────────────────────
  const todayCases: TodayCase[] = (todayCasesRes.data ?? []).map(c => {
    const trayStatuses = (c.tray_checklists as Array<{ status: string }> ?? []).map(t => t.status)
    const cartStatuses = (c.case_cart_checklists as Array<{ status: string }> ?? []).map(t => t.status)

    const worstStatus = (statuses: string[]) => {
      if (statuses.includes('flagged'))      return 'flagged'
      if (statuses.includes('in_progress'))  return 'in_progress'
      if (statuses.includes('not_started'))  return 'not_started'
      if (statuses.length > 0 && statuses.every(s => s === 'completed')) return 'completed'
      return null
    }

    return {
      id:                      c.id,
      procedure_name_snapshot: c.procedure_name_snapshot,
      or_room:                 c.or_room,
      scheduled_at:            c.scheduled_at,
      status:                  c.status,
      surgeon_name:            c.surgeon_name ?? null,
      tray_status:             worstStatus(trayStatuses),
      cart_status:             worstStatus(cartStatuses),
    }
  })

  // ── Activity feed ──────────────────────────────────────────────────────────
  const actionLabels: Record<string, string> = {
    'tray_checklist.completed':       'Tray completed',
    'tray_checklist.flagged':         'Tray flagged',
    'tray_checklist.item_checked':    'Item verified',
    'case_cart_checklist.completed':  'Cart completed',
    'workflow_run.step_completed':    'Step completed',
    'workflow_run.completed':         'Workflow closed',
    'missing_item.reported':          'Missing item reported',
    'missing_item.resolved':          'Report resolved',
    'extra_item.logged':              'Extra item logged',
    'approval.approved':              'Suggestion approved',
    'approval.rejected':              'Suggestion rejected',
    'approval.promoted_to_template':  'Promoted to template',
    'template.tray_version_published':'Template published',
    'case.created':                   'Case created',
    'case.completed':                 'Case completed',
  }

  const recentActivity: ActivityItem[] = (recentActivityRes.data ?? [])
    .filter(l => actionLabels[l.action]) // only show human-readable events
    .map(l => ({
      id:          l.id,
      action:      actionLabels[l.action] ?? l.action,
      entity_type: l.entity_type,
      actor_role:  l.actor_role,
      created_at:  l.created_at,
      detail:      l.after_state && typeof l.after_state === 'object'
        ? extractActivityDetail(l.action, l.after_state as Record<string, unknown>)
        : undefined,
    }))

  return {
    facility: facilityRes.data,
    stats,
    alerts,
    todayCases,
    recentActivity,
    moduleStatus,
  }
}

function extractActivityDetail(action: string, state: Record<string, unknown>): string | undefined {
  if (action.includes('tray') && state.tray)   return String(state.tray)
  if (action.includes('missing') && state.item) return String(state.item)
  if (action.includes('extra') && state.item)   return String(state.item)
  if (action.includes('template') && state.tray)return `${state.tray} v${state.version}`
  if (state.step)                                return String(state.step)
  if (state.procedure)                           return String(state.procedure)
  return undefined
}
