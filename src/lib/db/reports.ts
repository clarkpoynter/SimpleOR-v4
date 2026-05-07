// lib/db/reports.ts
// All data for the reports dashboard.
// Every metric is defined precisely — no ambiguity about what counts.
// Queries run in parallel. Filters applied at the DB layer where possible.
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

export type ReportFilters = {
  serviceLineId?: string
  procedureId?:   string
  since?:         string   // ISO date, e.g. '2024-01-01'
  until?:         string
}

export type ReportsData = {
  filters:              ReportFilters
  // Summary metrics
  metrics: {
    totalCases:              number
    casesWithWorkflow:       number  // cases that had a workflow run started
    trayCompletionRate:      number  // % tray checklists completed (not flagged/not-started)
    cartCompletionRate:      number  // % cart checklists completed
    missingItemsTotal:       number  // total missing_item_reports in period
    missingItemsWithDelay:   number  // subset that caused OR delay
    falseCompletionRate:     number  // % cases where upstream = completed but OR issue occurred
    falseCompletionCount:    number  // raw count of false completions
    extraItemsLogged:        number
    openReports:             number  // unresolved missing item reports
  }
  // Stage breakdown — where are gaps being discovered?
  stageBreakdown: {
    stage:       string
    label:       string
    count:       number
    withDelay:   number
    pct:         number   // % of total missing reports
  }[]
  // Top missing items — by frequency
  topMissingItems: {
    itemName:    string
    category:    string
    count:       number
    delayCount:  number
    stage:       string
  }[]
  // Top failing trays — trays with the most flagged checklists
  topFailingTrays: {
    trayName:    string
    totalRuns:   number
    flaggedRuns: number
    failRate:    number  // 0–1
    missingItems:string[]
  }[]
  // False completion cases — upstream OK, downstream issue
  // Definition: case where tray OR cart checklist was 'completed' (not flagged),
  // but a missing_item_report was filed with discovered_at_stage = 'in_room_workflow'
  falseCompletionCases: {
    caseId:          string
    procedureName:   string
    orRoom:          string
    scheduledAt:     string
    surgeonName:     string | null
    upstreamStatus:  string   // 'tray_ok_cart_ok' | 'tray_ok_cart_flagged' | etc
    missingItems:    string[]
    causedDelay:     boolean
  }[]
  // Recent missing item reports (detail table)
  recentReports: {
    id:              string
    itemName:        string
    category:        string
    stage:           string
    procedureName:   string | null
    orRoom:          string | null
    causedDelay:     boolean
    wasResolved:     boolean
    reportedAt:      string
  }[]
  // Service lines and procedures for filter dropdowns
  serviceLines:  { id: string; name: string }[]
  procedures:    { id: string; name: string }[]
}

export async function fetchReportsData(
  supabase: SupabaseClient,
  facilityId: string,
  filters: ReportFilters
): Promise<ReportsData> {
  const since = filters.since ?? new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString()
  const until = filters.until ?? new Date().toISOString()

  // Build case filter predicate (used by multiple queries)
  const buildCaseFilter = (q: any) => {
    q = q.eq('facility_id', facilityId)
         .gte('scheduled_at', since)
         .lte('scheduled_at', until)
    if (filters.serviceLineId) q = q.eq('service_line_id', filters.serviceLineId)
    if (filters.procedureId)   q = q.eq('procedure_id',   filters.procedureId)
    return q
  }

  // ── Parallel fetches ──────────────────────────────────────────────────────
  const [
    casesRes,
    trayChecklistsRes,
    cartChecklistsRes,
    missingReportsRes,
    extraItemsRes,
    falseCompCasesRes,
    serviceLineRes,
    procedureRes,
  ] = await Promise.all([
    // All cases in period (filtered)
    buildCaseFilter(
      supabase.from('cases').select('id, procedure_name_snapshot, or_room, scheduled_at, surgeon_name, service_line_id, procedure_id, status')
    ).limit(500),

    // Tray checklists (joined through cases for filter support)
    supabase.from('tray_checklists')
      .select('id, status, tray_name_snapshot, case_id')
      .eq('facility_id', facilityId)
      .gte('created_at', since)
      .lte('created_at', until)
      .limit(500),

    // Cart checklists
    supabase.from('case_cart_checklists')
      .select('id, status, case_id')
      .eq('facility_id', facilityId)
      .gte('created_at', since)
      .lte('created_at', until)
      .limit(500),

    // Missing item reports — full detail for most metrics
    supabase.from('missing_item_reports')
      .select('id, item_name_snapshot, item_category_snapshot, discovered_at_stage, caused_delay, was_resolved, reported_at, case_id, tray_checklist_item_id, case_cart_checklist_item_id')
      .eq('facility_id', facilityId)
      .gte('reported_at', since)
      .lte('reported_at', until)
      .order('reported_at', { ascending: false })
      .limit(500),

    // Extra item suggestions count
    supabase.from('extra_item_suggestions')
      .select('id', { count: 'exact', head: true })
      .eq('facility_id', facilityId)
      .gte('suggested_at', since)
      .lte('suggested_at', until),

    // Cases for false completion: cases with a completed upstream but OR missing items
    // We get all cases that have missing_item_reports with in_room_workflow stage
    supabase.from('missing_item_reports')
      .select(`
        case_id,
        item_name_snapshot,
        caused_delay,
        cases (
          id,
          procedure_name_snapshot,
          or_room,
          scheduled_at,
          surgeon_name,
          tray_checklists ( status ),
          case_cart_checklists ( status )
        )
      `)
      .eq('facility_id', facilityId)
      .eq('discovered_at_stage', 'in_room_workflow')
      .gte('reported_at', since)
      .lte('reported_at', until),

    // Filter options
    supabase.from('service_lines').select('id, name').eq('facility_id', facilityId).eq('is_archived', false),
    supabase.from('procedures').select('id, name').eq('facility_id', facilityId).eq('is_archived', false),
  ])

  const cases        = casesRes.data ?? []
  const trays        = trayChecklistsRes.data ?? []
  const carts        = cartChecklistsRes.data ?? []
  const missing      = missingReportsRes.data ?? []
  const falseRaw     = falseCompCasesRes.data ?? []

  // Filter tray/cart checklists to only cases in our filtered case set
  const caseIds = new Set(cases.map(c => c.id))
  const filteredTrays  = trays.filter(t => !t.case_id || caseIds.has(t.case_id))
  const filteredCarts  = carts.filter(c => !c.case_id || caseIds.has(c.case_id))
  const filteredMissing = missing.filter(m => !m.case_id || caseIds.has(m.case_id))

  // ── Metrics ───────────────────────────────────────────────────────────────
  const trayDone  = filteredTrays.filter(t => t.status === 'completed').length
  const trayTotal = filteredTrays.length
  const cartDone  = filteredCarts.filter(c => c.status === 'completed').length
  const cartTotal = filteredCarts.length

  const trayCompletionRate = trayTotal > 0 ? trayDone / trayTotal : 1
  const cartCompletionRate = cartTotal > 0 ? cartDone / cartTotal : 1

  const casesWithWorkflow = cases.filter(c =>
    ['in_progress', 'completed', 'flagged'].includes(c.status)
  ).length

  // False completions: cases where upstream was marked 'completed' (not flagged)
  // but an in-room missing item report was filed
  const falseCompSet = new Map<string, {
    caseId: string; procedureName: string; orRoom: string;
    scheduledAt: string; surgeonName: string | null;
    upstreamStatus: string; missingItems: string[]; causedDelay: boolean
  }>()

  for (const r of falseRaw) {
    const c = r.cases as any
    if (!c) continue
    const caseId = r.case_id
    if (!caseIds.has(caseId) && caseIds.size > 0) continue

    const trayStatuses = (c.tray_checklists as Array<{ status: string }> ?? []).map((t: { status: string }) => t.status)
    const cartStatuses = (c.case_cart_checklists as Array<{ status: string }> ?? []).map((t: { status: string }) => t.status)

    // Only count as false completion if at least one upstream was 'completed' (not flagged)
    const hasCompletedTray = trayStatuses.some((s: string) => s === 'completed')
    const hasCompletedCart = cartStatuses.some((s: string) => s === 'completed')
    if (!hasCompletedTray && !hasCompletedCart) continue

    const upstreamStatus =
      trayStatuses.some((s: string) => s === 'flagged') || cartStatuses.some((s: string) => s === 'flagged')
        ? 'flagged_upstream'
        : 'clean_upstream'

    if (!falseCompSet.has(caseId)) {
      falseCompSet.set(caseId, {
        caseId,
        procedureName: c.procedure_name_snapshot,
        orRoom:        c.or_room,
        scheduledAt:   c.scheduled_at,
        surgeonName:   c.surgeon_name ?? null,
        upstreamStatus,
        missingItems:  [r.item_name_snapshot],
        causedDelay:   r.caused_delay,
      })
    } else {
      const existing = falseCompSet.get(caseId)!
      existing.missingItems.push(r.item_name_snapshot)
      if (r.caused_delay) existing.causedDelay = true
    }
  }
  const falseCompletionCases = Array.from(falseCompSet.values())

  const falseCompletionRate = casesWithWorkflow > 0
    ? falseCompletionCases.length / casesWithWorkflow
    : 0

  // ── Stage breakdown ───────────────────────────────────────────────────────
  const stageMap: Record<string, { label: string; count: number; withDelay: number }> = {
    tray_prep:        { label: 'Tray prep',   count: 0, withDelay: 0 },
    case_cart:        { label: 'Case cart',   count: 0, withDelay: 0 },
    in_room_workflow: { label: 'In-room OR',  count: 0, withDelay: 0 },
  }
  for (const r of filteredMissing) {
    const s = r.discovered_at_stage
    if (stageMap[s]) {
      stageMap[s].count++
      if (r.caused_delay) stageMap[s].withDelay++
    }
  }
  const totalMissing = filteredMissing.length
  const stageBreakdown = Object.entries(stageMap).map(([stage, d]) => ({
    stage,
    label:     d.label,
    count:     d.count,
    withDelay: d.withDelay,
    pct:       totalMissing > 0 ? d.count / totalMissing : 0,
  }))

  // ── Top missing items ────────────────────────────────────────────────────
  const itemFreq = new Map<string, { category: string; count: number; delayCount: number; stage: string }>()
  for (const r of filteredMissing) {
    const key = r.item_name_snapshot.trim().toLowerCase()
    if (!itemFreq.has(key)) {
      itemFreq.set(key, { category: r.item_category_snapshot ?? 'other', count: 0, delayCount: 0, stage: r.discovered_at_stage })
    }
    const entry = itemFreq.get(key)!
    entry.count++
    if (r.caused_delay) entry.delayCount++
  }
  const topMissingItems = Array.from(itemFreq.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 8)
    .map(([name, d]) => ({
      itemName:   name.charAt(0).toUpperCase() + name.slice(1),
      category:   d.category,
      count:      d.count,
      delayCount: d.delayCount,
      stage:      d.stage,
    }))

  // ── Top failing trays ────────────────────────────────────────────────────
  const trayStats = new Map<string, { total: number; flagged: number; missing: Set<string> }>()
  for (const t of filteredTrays) {
    const key = t.tray_name_snapshot
    if (!trayStats.has(key)) trayStats.set(key, { total: 0, flagged: 0, missing: new Set() })
    const s = trayStats.get(key)!
    s.total++
    if (t.status === 'flagged') s.flagged++
  }
  // Add missing item names per tray (from missing reports linked to tray checklist items)
  for (const r of filteredMissing) {
    if (r.discovered_at_stage === 'tray_prep' && r.tray_checklist_item_id) {
      const tray = filteredTrays.find(t => t.id)
      // We don't have tray_name from missing report directly — cross-reference via case
    }
  }
  const topFailingTrays = Array.from(trayStats.entries())
    .filter(([, s]) => s.total > 0)
    .sort((a, b) => (b[1].flagged / b[1].total) - (a[1].flagged / a[1].total))
    .slice(0, 6)
    .map(([name, s]) => ({
      trayName:    name,
      totalRuns:   s.total,
      flaggedRuns: s.flagged,
      failRate:    s.total > 0 ? s.flagged / s.total : 0,
      missingItems:[],
    }))

  // ── Recent reports (detail table) ────────────────────────────────────────
  const recentReports = filteredMissing.slice(0, 15).map(r => ({
    id:            r.id,
    itemName:      r.item_name_snapshot,
    category:      r.item_category_snapshot ?? 'other',
    stage:         r.discovered_at_stage,
    procedureName: cases.find(c => c.id === r.case_id)?.procedure_name_snapshot ?? null,
    orRoom:        cases.find(c => c.id === r.case_id)?.or_room ?? null,
    causedDelay:   r.caused_delay,
    wasResolved:   r.was_resolved,
    reportedAt:    r.reported_at,
  }))

  return {
    filters,
    metrics: {
      totalCases:            cases.length,
      casesWithWorkflow,
      trayCompletionRate,
      cartCompletionRate,
      missingItemsTotal:     totalMissing,
      missingItemsWithDelay: filteredMissing.filter(r => r.caused_delay).length,
      falseCompletionRate,
      falseCompletionCount:  falseCompletionCases.length,
      extraItemsLogged:      extraItemsRes.count ?? 0,
      openReports:           filteredMissing.filter(r => !r.was_resolved).length,
    },
    stageBreakdown,
    topMissingItems,
    topFailingTrays,
    falseCompletionCases,
    recentReports,
    serviceLines: serviceLineRes.data ?? [],
    procedures:   procedureRes.data ?? [],
  }
}
