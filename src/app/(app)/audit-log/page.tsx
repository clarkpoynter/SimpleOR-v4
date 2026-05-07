// app/(app)/audit-log/page.tsx
// Append-only audit log. Admin-only.
//
// Pagination strategy: cursor-based using created_at + id (stable sort).
// The cursor encodes the last seen (created_at, id) pair so the next page
// starts after that exact row. This handles rows inserted between page loads
// without duplicates or gaps.
//
// Filter strategy: URL searchParams → server-side Supabase query filters.
// Client-side filter component pushes param changes to the URL.
// The page component reads them and builds the query.
import { Suspense } from 'react'
import { requirePermission } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { AuditFilters } from '@/components/audit-log/AuditFilters'
import { AuditTable, type AuditEntry } from '@/components/audit-log/AuditTable'
import { Shield } from 'lucide-react'

export const metadata = { title: 'Audit Log — SimpleOR' }

// Page size — small enough to render fast, large enough to be useful
const PAGE_SIZE = 50

// ── Action metadata ────────────────────────────────────────────────────────
// Maps every audit_action enum value to a label + color for display.
// Color meanings:
//   success = positive / expected outcomes
//   warning = something was flagged or missing
//   danger  = delays, rejections, critical issues
//   info    = informational changes (template publishes, approvals)
//   neutral = routine operational events (item checks, steps)

type ActionMeta = { label: string; color: AuditEntry['action_color'] }

const ACTION_META: Record<string, ActionMeta> = {
  'case.created':                         { label: 'Case created',           color: 'info'    },
  'case.status_changed':                  { label: 'Case status changed',    color: 'neutral' },
  'case.completed':                       { label: 'Case completed',         color: 'success' },
  'case.cancelled':                       { label: 'Case cancelled',         color: 'warning' },
  'tray_checklist.created':              { label: 'Tray started',           color: 'neutral' },
  'tray_checklist.item_checked':         { label: 'Item verified',          color: 'neutral' },
  'tray_checklist.item_unchecked':       { label: 'Item unverified',        color: 'neutral' },
  'tray_checklist.completed':            { label: 'Tray completed',         color: 'success' },
  'tray_checklist.flagged':              { label: 'Tray flagged',           color: 'warning' },
  'case_cart_checklist.created':         { label: 'Cart started',           color: 'neutral' },
  'case_cart_checklist.item_checked':    { label: 'Cart item verified',     color: 'neutral' },
  'case_cart_checklist.item_unchecked':  { label: 'Cart item unverified',   color: 'neutral' },
  'case_cart_checklist.completed':       { label: 'Cart completed',         color: 'success' },
  'workflow_run.created':                { label: 'Workflow started',       color: 'info'    },
  'workflow_run.step_completed':         { label: 'Step completed',         color: 'neutral' },
  'workflow_run.completed':              { label: 'Workflow closed',        color: 'success' },
  'missing_item.reported':               { label: 'Missing item reported',  color: 'warning' },
  'missing_item.resolved':               { label: 'Report resolved',        color: 'success' },
  'extra_item.logged':                   { label: 'Extra item logged',      color: 'info'    },
  'approval.submitted':                  { label: 'Submitted for review',   color: 'neutral' },
  'approval.approved':                   { label: 'Suggestion approved',    color: 'success' },
  'approval.rejected':                   { label: 'Suggestion rejected',    color: 'danger'  },
  'approval.promoted_to_template':       { label: 'Promoted to template',   color: 'info'    },
  'template.tray_version_published':     { label: 'Tray template published', color: 'info'   },
  'template.case_cart_version_published':{ label: 'Cart template published', color: 'info'   },
  'template.workflow_version_published': { label: 'Workflow published',     color: 'info'    },
  'template.item_added':                 { label: 'Item added',             color: 'info'    },
  'template.item_removed':               { label: 'Item removed',           color: 'warning' },
  'user.role_assigned':                  { label: 'Role assigned',          color: 'info'    },
  'user.role_revoked':                   { label: 'Role revoked',           color: 'danger'  },
  'user.invited':                        { label: 'User invited',           color: 'info'    },
}

// Extract the most useful detail string from after_state / metadata
function extractDetail(action: string, after: Record<string, unknown> | null, meta: Record<string, unknown> | null): string | null {
  const s = after ?? meta
  if (!s) return null
  // Ordered preference for human-readable context
  if (typeof s.item === 'string')      return s.item
  if (typeof s.tray === 'string')      return s.tray
  if (typeof s.template === 'string')  return s.template
  if (typeof s.step === 'string')      return s.step
  if (typeof s.procedure === 'string') return s.procedure
  if (typeof s.status === 'string' && action.includes('status')) return `→ ${s.status}`
  if (typeof s.version === 'number')   return `v${s.version}`
  return null
}

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: {
    search?:  string
    userId?:  string
    action?:  string
    since?:   string
    until?:   string
    cursor?:  string
  }
}) {
  return (
    <Suspense fallback={<AuditLogLoading />}>
      <AuditLogContent searchParams={searchParams} />
    </Suspense>
  )
}

async function AuditLogContent({
  searchParams,
}: {
  searchParams: {
    search?:  string
    userId?:  string
    action?:  string
    since?:   string
    until?:   string
    cursor?:  string
  }
}) {
  const user     = await requirePermission('canViewAuditLog')
  const supabase = createSupabaseServerClient()

  // ── Build query ────────────────────────────────────────────────────────────
  let query = supabase
    .from('audit_logs')
    .select(`
      id,
      created_at,
      actor_id,
      actor_role,
      action,
      entity_type,
      entity_id,
      before_state,
      after_state,
      metadata,
      profiles!audit_logs_actor_id_fkey ( display_name )
    `, { count: 'exact' })
    .eq('facility_id', user.facilityId)
    .order('created_at', { ascending: false })
    .order('id',         { ascending: false })  // tiebreaker for stable cursor
    .limit(PAGE_SIZE + 1)  // fetch one extra to detect hasMore

  // Filters
  if (searchParams.userId)  query = query.eq('actor_id', searchParams.userId)
  if (searchParams.action)  query = query.eq('action',   searchParams.action)
  if (searchParams.since)   query = query.gte('created_at', `${searchParams.since}T00:00:00Z`)
  if (searchParams.until)   query = query.lte('created_at', `${searchParams.until}T23:59:59Z`)

  // Default: last 30 days unless a date filter is set
  if (!searchParams.since && !searchParams.until && !searchParams.cursor) {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString()
    query = query.gte('created_at', thirtyDaysAgo)
  }

  // Cursor pagination — decode and apply
  if (searchParams.cursor) {
    try {
      const decoded = JSON.parse(atob(searchParams.cursor)) as { ts: string; id: string }
      // Rows after the cursor: (created_at < cursor.ts) OR (created_at = cursor.ts AND id < cursor.id)
      query = query.or(`created_at.lt.${decoded.ts},and(created_at.eq.${decoded.ts},id.lt.${decoded.id})`)
    } catch {
      // Invalid cursor — ignore and start from top
    }
  }

  // Search in after_state and metadata — text search via ilike on cast
  // (Simple approach for MVP; for production use pg full-text search)
  if (searchParams.search?.trim()) {
    const term = searchParams.search.trim()
    // Search entity_id prefix or action name
    query = query.or(
      `entity_id.ilike.${term}%,action.ilike.%${term}%`
    )
  }

  const { data: raw, count } = await query

  // ── Parse results ──────────────────────────────────────────────────────────
  const hasMore     = (raw?.length ?? 0) > PAGE_SIZE
  const rows        = raw?.slice(0, PAGE_SIZE) ?? []
  const lastRow     = rows[rows.length - 1]
  const nextCursor  = hasMore && lastRow
    ? btoa(JSON.stringify({ ts: lastRow.created_at, id: lastRow.id }))
    : null

  const entries: AuditEntry[] = rows.map(row => {
    const actor     = row.profiles as { display_name: string } | null
    const meta      = ACTION_META[row.action] ?? { label: row.action.replace(/\./g, ' '), color: 'neutral' as const }
    const after     = row.after_state  as Record<string, unknown> | null
    const before    = row.before_state as Record<string, unknown> | null
    const metadata  = row.metadata     as Record<string, unknown> | null

    return {
      id:           row.id,
      created_at:   row.created_at,
      actor_name:   actor?.display_name ?? null,
      actor_role:   row.actor_role,
      action:       row.action,
      action_label: meta.label,
      action_color: meta.color,
      entity_type:  row.entity_type,
      entity_id:    row.entity_id,
      detail:       extractDetail(row.action, after, metadata),
      before_state: before,
      after_state:  after,
      metadata:     metadata,
    }
  })

  // ── Fetch users for filter dropdown ───────────────────────────────────────
  const { data: profileRows } = await supabase
    .from('profiles')
    .select('id, display_name, role')
    .eq('facility_id', user.facilityId)
    .eq('is_active', true)
    .order('display_name')

  const users = (profileRows ?? []).map(p => ({
    id:   p.id,
    name: p.display_name,
    role: p.role,
  }))

  const totalCount = count ?? entries.length

  return (
    <div className="pb-8">
      {/* Header */}
      <div className="px-4 lg:px-6 pt-5 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Audit Log</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Append-only record of all critical system actions.
              Cannot be modified or deleted.
            </p>
          </div>
          {/* Integrity badge */}
          <div className="shrink-0 flex items-center gap-1.5 text-xs text-muted-foreground
                          bg-muted/50 border border-border px-2.5 py-1.5 rounded-lg">
            <Shield className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">INSERT-only · No UPDATE · No DELETE</span>
            <span className="sm:hidden">Immutable</span>
          </div>
        </div>
      </div>

      <div className="px-4 lg:px-6 space-y-4">
        {/* Filters */}
        <AuditFilters
          users={users}
          current={{
            search:  searchParams.search,
            userId:  searchParams.userId,
            action:  searchParams.action,
            since:   searchParams.since,
            until:   searchParams.until,
          }}
        />

        {/* Active filter summary */}
        {(searchParams.action || searchParams.userId || searchParams.since) && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="tabular-nums font-medium text-foreground">{totalCount.toLocaleString()}</span>
            <span>events matching filters</span>
            {!searchParams.since && (
              <span className="text-muted-foreground/60">· last 30 days</span>
            )}
          </div>
        )}

        {/* Table */}
        <AuditTable
          entries={entries}
          totalCount={totalCount}
          hasMore={hasMore}
          nextCursor={nextCursor}
        />
      </div>
    </div>
  )
}

// ── Loading skeleton ──────────────────────────────────────────────────────────

function AuditLogLoading() {
  return (
    <div className="animate-pulse px-4 lg:px-6 pt-5 pb-8 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="h-6 bg-muted rounded-md w-24" />
          <div className="h-4 bg-muted rounded-md w-72" />
        </div>
        <div className="h-8 bg-muted rounded-lg w-40 shrink-0" />
      </div>

      {/* Search + filter bar */}
      <div className="flex gap-2">
        <div className="flex-1 h-10 bg-muted rounded-xl" />
        <div className="w-24 h-10 bg-muted rounded-xl" />
      </div>

      {/* Table */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        {/* Header */}
        <div className="h-9 bg-muted/30 border-b border-border" />
        {/* Rows */}
        {[...Array(8)].map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-3 border-b border-border last:border-b-0">
            <div className="w-32 space-y-1 shrink-0">
              <div className="h-3 bg-muted rounded w-full" />
              <div className="h-2.5 bg-muted rounded w-3/4" />
            </div>
            <div className="flex-1 space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="h-4 bg-muted rounded-md w-28" />
                <div className="h-4 bg-muted rounded w-20" />
              </div>
              <div className="h-3 bg-muted rounded w-48" />
            </div>
            <div className="w-24 h-3 bg-muted rounded shrink-0 hidden lg:block" />
            <div className="w-20 h-3 bg-muted rounded shrink-0 hidden lg:block" />
            <div className="w-16 h-3 bg-muted rounded shrink-0 hidden lg:block" />
          </div>
        ))}
      </div>
    </div>
  )
}
