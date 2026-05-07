'use client'
// components/admin/SuggestedItemsClient.tsx
// The full admin UI for reviewing and standardizing extra item suggestions.
//
// Three-tier design:
//   TIER 1 — Signal cards (high: 3+ cases) shown large at top — "this is a pattern"
//   TIER 2 — Medium cards (2 cases) — "this might be a pattern"
//   TIER 3 — Single-instance rows (1 case) — "noise, but logged for the record"
//
// Each card is expandable to show all individual suggestions with their context.
// Actions: Approve (clinical review) / Reject / Promote to template / Ignore
// The page is role-aware: leads see Approve/Reject, admins also see Promote.

import { useState, useTransition, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  ChevronDown, ChevronUp, CheckCircle2, X, ArrowUpCircle,
  TrendingUp, Minus, AlertTriangle, Loader2, Search,
  SlidersHorizontal, FlaskConical, ShoppingCart, Stethoscope,
} from 'lucide-react'
import { reviewSuggestion } from '@/actions/auth/serverActions'
import { PromoteToTemplateModal, type TemplateOption } from './PromoteToTemplateModal'
import type { GroupedSuggestion, RawQueueItem } from '@/lib/db/suggestedItems'
import { cn } from '@/lib/utils'

type Props = {
  grouped:         GroupedSuggestion[]
  total:           number
  canPromote:      boolean   // facility_admin / system_admin
  canReview:       boolean   // or_lead, spd_lead + admins
  templates: {
    trays:     TemplateOption[]
    carts:     TemplateOption[]
    workflows: TemplateOption[]
  }
}

const CATEGORY_LABELS: Record<string, string> = {
  instrument: 'Instrument', implant: 'Implant', supply: 'Supply',
  suture: 'Suture', medication: 'Medication', equipment: 'Equipment', other: 'Other',
}

const STAGE_LABELS: Record<string, string> = {
  tray_prep: 'Tray prep', case_cart: 'Case cart', in_room_workflow: 'In-room',
}

const STAGE_ICONS: Record<string, React.ReactNode> = {
  tray_prep:         <FlaskConical className="w-3 h-3" />,
  case_cart:         <ShoppingCart className="w-3 h-3" />,
  in_room_workflow:  <Stethoscope className="w-3 h-3" />,
}

export function SuggestedItemsClient({ grouped, total, canPromote, canReview, templates }: Props) {
  const [query,         setQuery]         = useState('')
  const [statusFilter,  setStatusFilter]  = useState<string>('all')
  const [categoryFilter,setCategoryFilter]= useState<string>('all')
  const [signalFilter,  setSignalFilter]  = useState<string>('all')
  const [showFilters,   setShowFilters]   = useState(false)

  // Promotion modal state
  const [promoteModal,  setPromoteModal]  = useState<{ queueId: string; itemName: string } | null>(null)

  const router = useRouter()

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim()
    return grouped.filter(g => {
      if (statusFilter !== 'all') {
        // Status filter: show groups where at least one item matches
        const hasMatch =
          statusFilter === 'pending'  ? g.pendingCount > 0 :
          statusFilter === 'approved' ? g.approvedCount > 0 :
          statusFilter === 'rejected' ? g.rejectedCount > 0 : true
        if (!hasMatch) return false
      }
      if (categoryFilter !== 'all' && g.itemCategory !== categoryFilter) return false
      if (signalFilter !== 'all' && g.signal !== signalFilter) return false
      if (q && !g.itemName.toLowerCase().includes(q) && !g.distinctProcedures.some(p => p.toLowerCase().includes(q))) return false
      return true
    })
  }, [grouped, query, statusFilter, categoryFilter, signalFilter])

  const categories = [...new Set(grouped.map(g => g.itemCategory))].sort()
  const pendingTotal = grouped.reduce((sum, g) => sum + g.pendingCount, 0)
  const hasActiveFilters = statusFilter !== 'all' || categoryFilter !== 'all' || signalFilter !== 'all'

  return (
    <div>
      {/* Page header */}
      <div className="px-4 lg:px-6 pt-5 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Suggested Items</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Extra items logged during cases. Review patterns and standardize where appropriate.
            </p>
          </div>
          {pendingTotal > 0 && (
            <div className="shrink-0">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full"
                    style={{ background: 'hsl(var(--warning-bg))', color: 'hsl(var(--warning))' }}>
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                {pendingTotal} pending review
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Product rule banner */}
      <div className="px-4 lg:px-6 pb-4">
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-muted/50 border border-border text-xs text-muted-foreground">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-500" />
          <span>
            <strong className="text-foreground">Anyone can suggest. Not everyone can standardize.</strong>
            {' '}Promotion marks an item for inclusion in the next published template version. Historical records are never modified.
          </span>
        </div>
      </div>

      {/* Search + filter bar */}
      <div className="px-4 lg:px-6 pb-4 space-y-2.5">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search by item name or procedure…"
              className="w-full pl-9 pr-4 py-2.5 text-sm bg-card border border-border rounded-xl tap-target outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <button
            onClick={() => setShowFilters(v => !v)}
            className={cn(
              'flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-sm font-medium tap-target transition-colors',
              hasActiveFilters
                ? 'border-primary bg-primary/5 text-primary'
                : 'border-border bg-card text-muted-foreground hover:text-foreground'
            )}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">Filter</span>
            {hasActiveFilters && <span className="w-1.5 h-1.5 rounded-full bg-primary" />}
          </button>
        </div>

        {showFilters && (
          <div className="p-3 rounded-xl bg-muted/40 border border-border space-y-2.5">
            <FilterRow label="Status" value={statusFilter} onChange={setStatusFilter}
              options={[
                { id: 'all', label: 'All' },
                { id: 'pending', label: `Pending (${grouped.reduce((s,g) => s+g.pendingCount,0)})` },
                { id: 'approved', label: 'Approved' },
                { id: 'rejected', label: 'Rejected' },
              ]} />
            <FilterRow label="Signal" value={signalFilter} onChange={setSignalFilter}
              options={[
                { id: 'all', label: 'All' },
                { id: 'high',   label: 'High (3+ cases)' },
                { id: 'medium', label: 'Medium (2 cases)' },
                { id: 'low',    label: 'Low (1 case)' },
              ]} />
            {categories.length > 1 && (
              <FilterRow label="Category" value={categoryFilter} onChange={setCategoryFilter}
                options={[{ id: 'all', label: 'All' }, ...categories.map(c => ({ id: c, label: CATEGORY_LABELS[c] ?? c }))]} />
            )}
            {hasActiveFilters && (
              <button
                onClick={() => { setStatusFilter('all'); setCategoryFilter('all'); setSignalFilter('all') }}
                className="text-xs text-muted-foreground underline tap-target"
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Results summary */}
      <div className="px-4 lg:px-6 pb-3">
        <p className="text-xs text-muted-foreground">
          {filtered.length} item group{filtered.length !== 1 ? 's' : ''} · {total} total suggestions
        </p>
      </div>

      {/* Item groups */}
      <div className="px-4 lg:px-6 pb-8 space-y-3">
        {filtered.length === 0 ? (
          <EmptyState query={query} hasFilters={hasActiveFilters} />
        ) : (
          filtered.map(group => (
            <SuggestionCard
              key={group.itemName.toLowerCase()}
              group={group}
              canPromote={canPromote}
              canReview={canReview}
              onPromote={(queueId) => setPromoteModal({ queueId, itemName: group.itemName })}
              onRefresh={() => router.refresh()}
            />
          ))
        )}
      </div>

      {/* Promotion modal */}
      {promoteModal && (
        <PromoteToTemplateModal
          open={true}
          onClose={() => setPromoteModal(null)}
          onSaved={() => { setPromoteModal(null); router.refresh() }}
          queueId={promoteModal.queueId}
          itemName={promoteModal.itemName}
          templates={templates}
        />
      )}
    </div>
  )
}

// ── Suggestion group card ────────────────────────────────────────────────────

function SuggestionCard({
  group, canPromote, canReview, onPromote, onRefresh,
}: {
  group:      GroupedSuggestion
  canPromote: boolean
  canReview:  boolean
  onPromote:  (queueId: string) => void
  onRefresh:  () => void
}) {
  const [expanded, setExpanded] = useState(false)

  const signalConfig = {
    high:   { label: 'High signal',   dot: 'bg-orange-400', badge: 'text-orange-700 bg-orange-50 border-orange-200', icon: <TrendingUp className="w-3 h-3" /> },
    medium: { label: 'Medium signal', dot: 'bg-amber-400',  badge: 'text-amber-700 bg-amber-50 border-amber-200',   icon: <Minus className="w-3 h-3" /> },
    low:    { label: 'Low signal',    dot: 'bg-muted-foreground/30', badge: 'text-muted-foreground bg-muted border-border', icon: <Minus className="w-3 h-3" /> },
  }[group.signal]

  // Approved item available for promotion
  const approvableItem = group.items.find(i => i.queueStatus === 'approved' && !i.promotionTarget)
  const hasPending     = group.pendingCount > 0
  const allRejected    = group.rejectedCount === group.totalCount

  return (
    <div className={cn(
      'bg-card rounded-xl border overflow-hidden transition-shadow',
      group.signal === 'high' && hasPending
        ? 'border-amber-300/60 dark:border-amber-700/40'
        : 'border-border',
    )}>
      {/* Signal stripe */}
      {group.signal === 'high' && (
        <div className="h-0.5 w-full" style={{ background: 'hsl(38 92% 45%)' }} />
      )}

      {/* Card header */}
      <div
        className="flex items-start gap-3 px-4 py-4 cursor-pointer hover:bg-muted/20 transition-colors"
        onClick={() => setExpanded(v => !v)}
      >
        {/* Signal dot */}
        <div className="flex flex-col items-center gap-1.5 pt-0.5 shrink-0">
          <div className={cn('w-2.5 h-2.5 rounded-full shrink-0', signalConfig.dot)} />
          {group.totalCount > 1 && (
            <span className="text-[10px] font-bold tabular-nums text-muted-foreground leading-none">
              ×{group.totalCount}
            </span>
          )}
        </div>

        {/* Main content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold">{group.itemName}</span>
            <span className={cn('inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border', signalConfig.badge)}>
              {signalConfig.icon}
              {signalConfig.label}
            </span>
            <span className="text-[10px] text-muted-foreground border border-border px-1.5 py-0.5 rounded capitalize">
              {CATEGORY_LABELS[group.itemCategory] ?? group.itemCategory}
            </span>
            {allRejected && <span className="badge-cancelled">All rejected</span>}
          </div>

          {/* Frequency data row */}
          <div className="flex items-center gap-3 mt-2 flex-wrap">
            {/* Case count */}
            <div className="flex items-center gap-1 text-xs">
              <span className="font-semibold tabular-nums">{group.distinctCases}</span>
              <span className="text-muted-foreground">case{group.distinctCases !== 1 ? 's' : ''}</span>
            </div>

            {/* Procedure spread */}
            {group.distinctProcedures.length > 0 && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <span>·</span>
                <span className="truncate max-w-[180px]">
                  {group.distinctProcedures.length === 1
                    ? group.distinctProcedures[0]
                    : `${group.distinctProcedures.length} procedures`}
                </span>
              </div>
            )}

            {/* Surgeon */}
            {group.distinctSurgeons.length === 1 && (
              <div className="text-xs text-muted-foreground">
                · {group.distinctSurgeons[0]}
              </div>
            )}

            {/* Stage breakdown */}
            <div className="flex items-center gap-1 text-xs text-muted-foreground ml-auto">
              {Object.entries(group.stageBreakdown).map(([stage, count]) => (
                <span key={stage} className="flex items-center gap-0.5">
                  {STAGE_ICONS[stage]}
                  {count > 1 && <span className="text-[10px]">{count}</span>}
                </span>
              ))}
            </div>
          </div>

          {/* Status counts */}
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            {group.pendingCount > 0 && (
              <span className="badge-in-progress">{group.pendingCount} pending</span>
            )}
            {group.approvedCount > 0 && (
              <span className="badge-completed">{group.approvedCount} approved</span>
            )}
            {group.rejectedCount > 0 && (
              <span className="badge-cancelled">{group.rejectedCount} rejected</span>
            )}
            {approvableItem && canPromote && (
              <span className="text-[10px] text-primary font-medium">· Ready to promote</span>
            )}
          </div>
        </div>

        {/* Expand toggle */}
        <div className="shrink-0">
          {expanded
            ? <ChevronUp className="w-4 h-4 text-muted-foreground" />
            : <ChevronDown className="w-4 h-4 text-muted-foreground" />
          }
        </div>
      </div>

      {/* Top-level actions (shown collapsed) */}
      {!expanded && !allRejected && (approvableItem || hasPending) && (
        <div className="flex items-center gap-2 px-4 pb-4" style={{ marginTop: '-8px' }}>
          {/* Promote — admin only, for approved items */}
          {approvableItem && canPromote && (
            <button
              onClick={(e) => { e.stopPropagation(); onPromote(approvableItem.queueId) }}
              className="flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg tap-target"
              style={{ background: 'hsl(var(--primary) / 0.08)', color: 'hsl(var(--primary))' }}
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              Promote to template
            </button>
          )}
        </div>
      )}

      {/* Expanded detail */}
      {expanded && (
        <div style={{ borderTop: '1px solid hsl(var(--border))' }}>
          {/* Reason notes */}
          {group.reasonNotes.length > 0 && (
            <div className="px-4 pt-3 pb-2">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">
                Noted reasons
              </p>
              <div className="space-y-1">
                {group.reasonNotes.slice(0, 3).map((note, i) => (
                  <p key={i} className="text-xs text-muted-foreground italic">"{note}"</p>
                ))}
              </div>
            </div>
          )}

          {/* Individual suggestion list */}
          <div style={{ borderTop: '1px solid hsl(var(--border))' }}>
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide px-4 pt-3 pb-1.5">
              Individual suggestions ({group.items.length})
            </p>
            <ul>
              {group.items.map(item => (
                <SuggestionItemRow
                  key={item.queueId}
                  item={item}
                  canReview={canReview}
                  canPromote={canPromote}
                  onPromote={() => onPromote(item.queueId)}
                  onRefresh={onRefresh}
                />
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Individual suggestion row ────────────────────────────────────────────────

function SuggestionItemRow({
  item, canReview, canPromote, onPromote, onRefresh,
}: {
  item:       RawQueueItem
  canReview:  boolean
  canPromote: boolean
  onPromote:  () => void
  onRefresh:  () => void
}) {
  const [isPending,   startTransition] = useTransition()
  const [localStatus, setLocalStatus]  = useState<string | null>(null)
  const [error,       setError]        = useState<string | null>(null)

  const status = localStatus ?? item.queueStatus

  function handleReview(decision: 'approved' | 'rejected') {
    if (status !== 'pending' || isPending) return
    setError(null)
    setLocalStatus(decision) // optimistic

    startTransition(async () => {
      const result = await reviewSuggestion({ queueId: item.queueId, decision })
      if (!result.success) {
        setLocalStatus(null) // roll back
        setError(result.error)
        return
      }
      onRefresh()
    })
  }

  return (
    <li className="flex items-start gap-3 px-4 py-3 border-t border-border first:border-t-0">
      {/* Status dot */}
      <div className="shrink-0 mt-0.5">
        {status === 'approved'
          ? <CheckCircle2 className="w-4 h-4" style={{ color: 'hsl(var(--success))' }} />
          : status === 'rejected'
            ? <X className="w-4 h-4" style={{ color: 'hsl(var(--destructive))' }} />
            : <div className="w-4 h-4 rounded-full border-2 border-muted-foreground/40" />
        }
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Context */}
          {item.procedureName && (
            <span className="text-xs font-medium">{item.procedureName}</span>
          )}
          {item.orRoom && <span className="text-xs text-muted-foreground">· {item.orRoom}</span>}
          {item.surgeonName && <span className="text-xs text-muted-foreground">· {item.surgeonName}</span>}
        </div>
        <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground flex-wrap">
          {item.suggestedByName && (
            <span>{item.suggestedByName} ({item.suggestedByRole?.replace(/_/g, ' ')})</span>
          )}
          <span>·</span>
          <span className="flex items-center gap-0.5">
            {STAGE_ICONS[item.notedAtStage]}
            {STAGE_LABELS[item.notedAtStage] ?? item.notedAtStage}
          </span>
          <span>·</span>
          <span>{formatRelative(item.createdAt)}</span>
        </div>
        {item.reasonNotes && (
          <p className="text-xs text-muted-foreground mt-0.5 italic">"{item.reasonNotes}"</p>
        )}
        {item.reviewerNotes && (
          <p className="text-xs text-muted-foreground mt-0.5">Note: {item.reviewerNotes}</p>
        )}
        {item.promotionTarget && (
          <p className="text-xs font-medium mt-0.5" style={{ color: 'hsl(var(--primary))' }}>
            Marked for promotion as {item.promotionTarget}
          </p>
        )}
        {error && <p className="text-xs text-destructive mt-0.5">{error}</p>}
      </div>

      {/* Action buttons */}
      {status === 'pending' && canReview && !isPending && (
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => handleReview('rejected')}
            className="h-7 px-2.5 flex items-center text-[11px] font-medium rounded-md tap-target transition-colors"
            style={{ background: 'hsl(var(--destructive-bg))', color: 'hsl(var(--destructive))' }}
          >
            Reject
          </button>
          <button
            onClick={() => handleReview('approved')}
            className="h-7 px-2.5 flex items-center text-[11px] font-medium rounded-md tap-target transition-colors"
            style={{ background: 'hsl(var(--success-bg))', color: 'hsl(var(--success))' }}
          >
            Approve
          </button>
        </div>
      )}
      {status === 'pending' && isPending && (
        <Loader2 className="w-4 h-4 animate-spin text-muted-foreground shrink-0" />
      )}
      {status === 'approved' && !item.promotionTarget && canPromote && (
        <button
          onClick={onPromote}
          className="flex items-center gap-1 h-7 px-2.5 text-[11px] font-medium rounded-md tap-target shrink-0"
          style={{ background: 'hsl(var(--primary) / 0.08)', color: 'hsl(var(--primary))' }}
        >
          <ArrowUpCircle className="w-3 h-3" />
          Promote
        </button>
      )}
    </li>
  )
}

// ── Filter row ───────────────────────────────────────────────────────────────

function FilterRow({
  label, value, onChange, options,
}: {
  label:   string
  value:   string
  onChange:(v: string) => void
  options: { id: string; label: string }[]
}) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs font-medium text-muted-foreground w-16 shrink-0">{label}</span>
      {options.map(opt => (
        <button
          key={opt.id}
          onClick={() => onChange(opt.id)}
          className={cn(
            'px-2.5 py-1 rounded-md text-xs font-medium tap-target transition-colors',
            value === opt.id
              ? 'bg-foreground text-background'
              : 'bg-card border border-border text-muted-foreground hover:text-foreground'
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

// ── Empty state ──────────────────────────────────────────────────────────────

function EmptyState({ query, hasFilters }: { query: string; hasFilters: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center bg-card rounded-xl border border-border">
      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
        <CheckCircle2 className="w-6 h-6 text-muted-foreground" />
      </div>
      <p className="text-sm font-medium">
        {query || hasFilters ? 'No matching suggestions' : 'No suggestions yet'}
      </p>
      <p className="text-xs text-muted-foreground mt-1 max-w-xs">
        {query || hasFilters
          ? 'Try adjusting your search or filters.'
          : 'Extra items logged during cases will appear here for review.'}
      </p>
    </div>
  )
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1)  return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24)  return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7)  return `${days}d ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
