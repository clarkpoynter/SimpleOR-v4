// lib/db/suggestedItems.ts
// Data access for the suggested items admin page.
// Core value: group by normalized item name to surface frequency/patterns.
// A single item name appearing 5 times across 5 cases is a pattern.
// That same item appearing once is noise. The UI needs to show both clearly.
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

export type SuggestionStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn'

export type SuggestionFilters = {
  status?:      SuggestionStatus | 'all'
  procedureId?: string
  categoryId?:  string
  stage?:       string
  since?:       string   // ISO date string, e.g. '2024-01-01'
}

// A single raw queue item with all joined data
export type RawQueueItem = {
  queueId:         string
  queueStatus:     string
  promotionTarget: string | null
  reviewerNotes:   string | null
  reviewedAt:      string | null
  reviewedByName:  string | null
  createdAt:       string
  // Suggestion fields
  suggestionId:    string
  itemName:        string
  itemCategory:    string
  quantityUsed:    number
  reasonNotes:     string | null
  notedAtStage:    string
  suggestedAt:     string
  suggestedByName: string | null
  suggestedByRole: string | null
  // Case context
  procedureName:   string | null
  orRoom:          string | null
  surgeonName:     string | null
  scheduledAt:     string | null
}

// A grouped item — all suggestions for the same item name clustered
export type GroupedSuggestion = {
  itemName:         string
  itemCategory:     string
  totalCount:       number
  pendingCount:     number
  approvedCount:    number
  rejectedCount:    number
  // Frequency signal: how many distinct cases, distinct procedures, distinct surgeons
  distinctCases:    number
  distinctProcedures: string[]
  distinctSurgeons: string[]
  // Most common reason notes
  reasonNotes:      string[]
  // Stage distribution
  stageBreakdown:   Record<string, number>
  // Signal level for visual priority
  signal:           'high' | 'medium' | 'low'
  // Raw items for the expandable detail view
  items:            RawQueueItem[]
  // Latest activity
  latestAt:         string
}

export async function fetchSuggestedItems(
  supabase: SupabaseClient,
  facilityId: string,
  filters: SuggestionFilters = {}
): Promise<{ grouped: GroupedSuggestion[]; total: number }> {
  let query = supabase
    .from('approval_queue')
    .select(`
      id,
      status,
      promotion_target,
      reviewer_notes,
      reviewed_at,
      created_at,
      reviewed_by_profile:profiles!approval_queue_reviewed_by_fkey ( display_name ),
      extra_item_suggestions (
        id,
        item_name,
        item_category,
        quantity_used,
        reason_notes,
        noted_at_stage,
        suggested_at,
        suggested_by_profile:profiles!extra_item_suggestions_suggested_by_fkey ( display_name, role ),
        cases (
          procedure_name_snapshot,
          or_room,
          surgeon_name,
          scheduled_at
        )
      )
    `)
    .eq('facility_id', facilityId)
    .order('created_at', { ascending: false })

  // Status filter
  if (filters.status && filters.status !== 'all') {
    query = query.eq('status', filters.status)
  }

  // Date filter
  if (filters.since) {
    query = query.gte('created_at', filters.since)
  }

  const { data: raw } = await query.limit(500)
  if (!raw) return { grouped: [], total: 0 }

  // Normalize into RawQueueItem
  const items: RawQueueItem[] = raw
    .map(r => {
      const s = r.extra_item_suggestions as any
      if (!s) return null
      const c = s.cases as any
      const suggestor = s.suggested_by_profile as any
      const reviewer = r.reviewed_by_profile as any
      return {
        queueId:         r.id,
        queueStatus:     r.status,
        promotionTarget: r.promotion_target,
        reviewerNotes:   r.reviewer_notes,
        reviewedAt:      r.reviewed_at,
        reviewedByName:  reviewer?.display_name ?? null,
        createdAt:       r.created_at,
        suggestionId:    s.id,
        itemName:        s.item_name,
        itemCategory:    s.item_category,
        quantityUsed:    s.quantity_used,
        reasonNotes:     s.reason_notes,
        notedAtStage:    s.noted_at_stage,
        suggestedAt:     s.suggested_at,
        suggestedByName: suggestor?.display_name ?? null,
        suggestedByRole: suggestor?.role ?? null,
        procedureName:   c?.procedure_name_snapshot ?? null,
        orRoom:          c?.or_room ?? null,
        surgeonName:     c?.surgeon_name ?? null,
        scheduledAt:     c?.scheduled_at ?? null,
      } as RawQueueItem
    })
    .filter(Boolean) as RawQueueItem[]

  // Apply client-side filters not supported by Supabase query
  let filtered = items
  if (filters.procedureId) {
    // procedureId filter would need a join — skip for MVP, filter by name client-side
    filtered = filtered.filter(i => i.procedureName === filters.procedureId)
  }
  if (filters.categoryId) {
    filtered = filtered.filter(i => i.itemCategory === filters.categoryId)
  }
  if (filters.stage) {
    filtered = filtered.filter(i => i.notedAtStage === filters.stage)
  }

  // Group by normalized item name (case-insensitive, trimmed)
  const groups = new Map<string, RawQueueItem[]>()
  filtered.forEach(item => {
    const key = item.itemName.trim().toLowerCase()
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(item)
  })

  const grouped: GroupedSuggestion[] = Array.from(groups.entries())
    .map(([_key, groupItems]) => {
      const first = groupItems[0]

      const pendingCount  = groupItems.filter(i => i.queueStatus === 'pending').length
      const approvedCount = groupItems.filter(i => i.queueStatus === 'approved').length
      const rejectedCount = groupItems.filter(i => i.queueStatus === 'rejected').length

      const distinctCaseIds  = new Set(groupItems.map(i => i.orRoom + i.scheduledAt).filter(Boolean))
      const distinctProcedures = [...new Set(groupItems.map(i => i.procedureName).filter(Boolean) as string[])]
      const distinctSurgeons   = [...new Set(groupItems.map(i => i.surgeonName).filter(Boolean) as string[])]

      const reasonNotes = groupItems
        .map(i => i.reasonNotes)
        .filter(Boolean)
        .filter((v, i, a) => a.indexOf(v) === i) as string[]

      const stageBreakdown: Record<string, number> = {}
      groupItems.forEach(i => {
        stageBreakdown[i.notedAtStage] = (stageBreakdown[i.notedAtStage] ?? 0) + 1
      })

      // Signal: high = 3+ cases, medium = 2 cases, low = 1 case
      const signal: 'high' | 'medium' | 'low' =
        distinctCaseIds.size >= 3 ? 'high' :
        distinctCaseIds.size === 2 ? 'medium' : 'low'

      const latestAt = groupItems
        .map(i => i.createdAt)
        .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0]

      return {
        itemName:          first.itemName,
        itemCategory:      first.itemCategory,
        totalCount:        groupItems.length,
        pendingCount,
        approvedCount,
        rejectedCount,
        distinctCases:     distinctCaseIds.size,
        distinctProcedures,
        distinctSurgeons,
        reasonNotes,
        stageBreakdown,
        signal,
        items:             groupItems.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
        latestAt,
      }
    })
    // Sort: high signal first, then by count, then by latest
    .sort((a, b) => {
      const signalOrder = { high: 0, medium: 1, low: 2 }
      const sd = signalOrder[a.signal] - signalOrder[b.signal]
      if (sd !== 0) return sd
      const cd = b.totalCount - a.totalCount
      if (cd !== 0) return cd
      return new Date(b.latestAt).getTime() - new Date(a.latestAt).getTime()
    })

  return { grouped, total: filtered.length }
}

// Fetch all templates (trays, carts, workflows) for the promotion destination picker
export async function fetchTemplatesForPromotion(supabase: SupabaseClient, facilityId: string) {
  const [traysRes, cartsRes, workflowsRes] = await Promise.all([
    supabase
      .from('trays')
      .select('id, name')
      .eq('facility_id', facilityId)
      .eq('is_archived', false)
      .order('name'),
    supabase
      .from('case_cart_templates')
      .select('id, name')
      .eq('facility_id', facilityId)
      .eq('is_archived', false)
      .order('name'),
    supabase
      .from('workflow_templates')
      .select('id, name')
      .eq('facility_id', facilityId)
      .eq('is_archived', false)
      .order('name'),
  ])

  return {
    trays:     (traysRes.data ?? [])     as { id: string; name: string }[],
    carts:     (cartsRes.data ?? [])     as { id: string; name: string }[],
    workflows: (workflowsRes.data ?? []) as { id: string; name: string }[],
  }
}
