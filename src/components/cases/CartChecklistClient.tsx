'use client'
// components/cases/CartChecklistClient.tsx
// Interactive cart checklist for a case.
// Items are grouped by category — sutures together, implants together, etc.
// This makes the physical staging process match the logical screen layout.

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  CheckCircle2, Circle, AlertTriangle, Loader2,
  Plus, ChevronDown, ChevronUp, Info, Package,
} from 'lucide-react'
import { verifyCartChecklistItem, completeCartChecklist } from '@/actions/cases/cartActions'
import { AddExtraItemModal, type RecentItem } from './AddExtraItemModal'
import { cn } from '@/lib/utils'

export type CartItem = {
  id:                  string
  name_snapshot:       string
  category_snapshot:   string
  quantity_expected:   number
  quantity_found:      number | null
  is_required_snapshot:boolean
  is_verified:         boolean
  is_missing:          boolean
  notes:               string | null
  position:            number
}

// Category display config — maps DB enum to display label and sort order
const CATEGORY_CONFIG: Record<string, { label: string; order: number; icon: string }> = {
  implant:    { label: 'Implants',       order: 1, icon: '🔩' },
  instrument: { label: 'Instruments',    order: 2, icon: '🔧' },
  suture:     { label: 'Sutures',        order: 3, icon: '🪡' },
  supply:     { label: 'Supplies',       order: 4, icon: '📦' },
  equipment:  { label: 'Equipment',      order: 5, icon: '⚙️' },
  medication: { label: 'Medications',    order: 6, icon: '💊' },
  other:      { label: 'Other',          order: 7, icon: '📋' },
}

type ItemState = {
  is_verified:    boolean
  is_missing:     boolean
  quantity_found: number | null
  pending:        boolean
  error:          string | null
}

type Props = {
  checklistId:      string
  checklistStatus:  string
  templateName:     string
  caseId:           string
  caseName:         string
  orRoom:           string
  surgeonName:      string | null
  scheduledAt:      string
  items:            CartItem[]
  extraItems:       CartItem[]        // already-added extra items (display-only)
  recentItems:      RecentItem[]      // for autosuggest in AddExtraItemModal
  canEdit:          boolean
  canSuggestExtra:  boolean
}

export function CartChecklistClient(props: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const [itemStates, setItemStates] = useState<Record<string, ItemState>>(() => {
    const map: Record<string, ItemState> = {}
    ;[...props.items, ...props.extraItems].forEach(item => {
      map[item.id] = {
        is_verified:    item.is_verified,
        is_missing:     item.is_missing,
        quantity_found: item.quantity_found,
        pending:        false,
        error:          null,
      }
    })
    return map
  })

  const [showExtraModal,  setShowExtraModal]  = useState(false)
  const [extraAdded,      setExtraAdded]      = useState<string[]>([])   // names of just-added extras
  const [completeError,   setCompleteError]   = useState<string | null>(null)
  const [completeResult,  setCompleteResult]  = useState<'completed' | 'flagged' | null>(null)
  const [isCompleting,    setIsCompleting]    = useState(false)
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => {
    // Auto-collapse groups where every item is already verified
    // so staff can focus on what's left. They can re-open if needed.
    const autoCollapsed = new Set<string>()
    const groups = Object.entries(
      [...props.items].reduce<Record<string, typeof props.items>>((acc, item) => {
        const cat = item.category_snapshot ?? 'other'
        if (!acc[cat]) acc[cat] = []
        acc[cat].push(item)
        return acc
      }, {})
    )
    groups.forEach(([cat, items]) => {
      if (items.every(i => i.is_verified || i.is_missing)) autoCollapsed.add(cat)
    })
    return autoCollapsed
  })

  // Derived state
  const allItems       = props.items
  const verifiedCount  = allItems.filter(i => itemStates[i.id]?.is_verified).length
  const missingCount   = allItems.filter(i => itemStates[i.id]?.is_missing).length
  const requiredTotal  = allItems.filter(i => i.is_required_snapshot).length
  const requiredDone   = allItems.filter(i => i.is_required_snapshot && itemStates[i.id]?.is_verified).length
  const progressPct    = allItems.length > 0 ? Math.round((verifiedCount / allItems.length) * 100) : 0
  const allReqAddressed= requiredDone >= requiredTotal
  const finalStatus    = completeResult ?? props.checklistStatus
  const canComplete    = props.canEdit && allReqAddressed && !isCompleting

  // Group items by category, sorted by CATEGORY_CONFIG order
  const grouped = groupByCategory(allItems)

  // ── Verify item ────────────────────────────────────────────────────────────
  function handleVerify(item: CartItem) {
    if (!props.canEdit || itemStates[item.id]?.pending) return

    const newVerified   = !itemStates[item.id]?.is_verified
    const quantityFound = newVerified ? item.quantity_expected : null

    setItemStates(prev => ({
      ...prev,
      [item.id]: { ...prev[item.id], is_verified: newVerified, is_missing: false, quantity_found: quantityFound, pending: true, error: null },
    }))

    startTransition(async () => {
      const result = await verifyCartChecklistItem({
        cartChecklistItemId: item.id,
        quantityFound:       quantityFound ?? 0,
        isVerified:          newVerified,
      })

      if (!result.success) {
        setItemStates(prev => ({
          ...prev,
          [item.id]: { ...prev[item.id], is_verified: !newVerified, is_missing: item.is_missing, quantity_found: item.quantity_found, pending: false, error: result.error },
        }))
        return
      }
      setItemStates(prev => ({ ...prev, [item.id]: { ...prev[item.id], pending: false } }))
    })
  }

  // ── Complete cart ──────────────────────────────────────────────────────────
  async function handleComplete() {
    if (!canComplete) return
    setCompleteError(null)
    setIsCompleting(true)
    const result = await completeCartChecklist({ cartChecklistId: props.checklistId })
    if (!result.success) { setCompleteError(result.error); setIsCompleting(false); return }
    setCompleteResult(result.data.status)
    setTimeout(() => router.refresh(), 400)
  }

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* ── Case header ────────────────────────────────────────────── */}
      <div className="px-4 lg:px-6 pt-4">
        <div className="bg-card rounded-xl border border-border p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <StatusChip status={finalStatus} />
              <h2 className="text-base font-semibold mt-1.5 leading-tight">{props.caseName}</h2>
              <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground flex-wrap">
                <span className="font-medium">{props.orRoom}</span>
                <span>·</span>
                <span>{formatTime(props.scheduledAt)}</span>
                {props.surgeonName && <><span>·</span><span className="truncate">{props.surgeonName}</span></>}
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] text-muted-foreground">Template</p>
              <p className="text-xs font-medium">{props.templateName}</p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Progress ────────────────────────────────────────────────── */}
      <div className="px-4 lg:px-6">
        <div className="bg-card rounded-xl border border-border p-4">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-sm font-medium">Cart build progress</span>
            <span className="text-sm tabular-nums text-muted-foreground font-medium">
              {verifiedCount} / {allItems.length}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width:      `${progressPct}%`,
                background: missingCount > 0
                  ? 'hsl(var(--flagged))'
                  : finalStatus === 'completed'
                    ? 'hsl(var(--success))'
                    : 'hsl(var(--primary))',
              }}
            />
          </div>
          <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
            <span>{requiredTotal} required · {allItems.length - requiredTotal} optional</span>
            {missingCount > 0 && (
              <span className="flex items-center gap-1 font-medium" style={{ color: 'hsl(var(--flagged))' }}>
                <AlertTriangle className="w-3 h-3" />
                {missingCount} missing
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── Grouped item sections ────────────────────────────────────── */}
      <div className="px-4 lg:px-6 space-y-3">
        {grouped.map(({ category, label, items: groupItems }) => {
          const groupVerified  = groupItems.filter(i => itemStates[i.id]?.is_verified).length
          const groupMissing   = groupItems.filter(i => itemStates[i.id]?.is_missing).length
          const isCollapsed    = collapsedGroups.has(category)
          const allGroupDone   = groupVerified === groupItems.length && groupItems.length > 0

          return (
            <div key={category} className="bg-card rounded-xl border border-border overflow-hidden">
              {/* Group header — tap to collapse */}
              <button
                onClick={() => setCollapsedGroups(prev => {
                  const next = new Set(prev)
                  next.has(category) ? next.delete(category) : next.add(category)
                  return next
                })}
                className="w-full flex items-center justify-between px-4 py-3 text-left tap-target hover:bg-muted/30 transition-colors"
                style={{ borderBottom: isCollapsed ? 'none' : '1px solid hsl(var(--border))' }}
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{label}</span>
                  {groupMissing > 0 && (
                    <AlertTriangle className="w-3.5 h-3.5" style={{ color: 'hsl(var(--flagged))' }} />
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {groupVerified}/{groupItems.length}
                  </span>
                  {allGroupDone && !groupMissing && (
                    <CheckCircle2 className="w-4 h-4" style={{ color: 'hsl(var(--success))' }} />
                  )}
                  {isCollapsed
                    ? <ChevronDown className="w-4 h-4 text-muted-foreground" />
                    : <ChevronUp className="w-4 h-4 text-muted-foreground" />
                  }
                </div>
              </button>

              {!isCollapsed && (
                <ul>
                  {groupItems.map((item, idx) => (
                    <CartItemRow
                      key={item.id}
                      item={item}
                      state={itemStates[item.id]}
                      canEdit={props.canEdit}
                      isLast={idx === groupItems.length - 1}
                      onVerify={() => handleVerify(item)}
                    />
                  ))}
                </ul>
              )}
            </div>
          )
        })}

        {/* Optional / extra items section */}
        {(props.extraItems.length > 0 || extraAdded.length > 0) && (
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3"
                 style={{ borderBottom: '1px solid hsl(var(--border))' }}>
              <span className="text-sm font-semibold text-muted-foreground">Extra / one-off items</span>
              <span className="text-xs text-muted-foreground">{props.extraItems.length + extraAdded.length} added</span>
            </div>
            <ul>
              {props.extraItems.map(item => (
                <CartItemRow
                  key={item.id}
                  item={item}
                  state={itemStates[item.id]}
                  canEdit={false}
                  isLast={false}
                  onVerify={() => {}}
                  isExtra
                />
              ))}
              {/* Just-added items shown as pending confirmation */}
              {extraAdded.map((name, i) => (
                <li key={name + i} className="flex items-center gap-3 px-4 py-3 border-t border-border">
                  <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: 'hsl(var(--success))' }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{name}</p>
                    <p className="text-xs text-muted-foreground">Logged · sent to approval queue</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* ── Bottom action bar ────────────────────────────────────────── */}
      {props.canEdit && (
        <div className="px-4 lg:px-6 space-y-3">
          {completeError && (
            <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg text-sm"
                 style={{ background: 'hsl(var(--destructive-bg))', color: 'hsl(var(--destructive))' }}>
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <p>{completeError}</p>
            </div>
          )}

          {!allReqAddressed && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-muted/50">
              <Info className="w-4 h-4 shrink-0 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">
                {requiredTotal - requiredDone} required item{requiredTotal - requiredDone !== 1 ? 's' : ''} must be verified before marking cart ready.
              </p>
            </div>
          )}

          <div className="flex gap-3">
            <button
              onClick={handleComplete}
              disabled={!canComplete}
              className="flex-1 py-3.5 rounded-xl text-sm font-semibold tap-target flex items-center justify-center gap-2 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              style={{
                background: allReqAddressed
                  ? missingCount > 0 ? 'hsl(var(--flagged))' : 'hsl(var(--primary))'
                  : 'hsl(var(--muted))',
                color: allReqAddressed ? 'white' : 'hsl(var(--muted-foreground))',
              }}
            >
              {isCompleting && <Loader2 className="w-4 h-4 animate-spin" />}
              {isCompleting ? 'Saving…' : missingCount > 0 ? 'Mark ready (with flags)' : 'Mark cart ready'}
            </button>

            {props.canSuggestExtra && (
              <button
                onClick={() => setShowExtraModal(true)}
                className="flex items-center gap-2 px-4 py-3.5 rounded-xl text-sm font-medium border border-border tap-target hover:bg-muted/30 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Extra item</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Completion banner */}
      {completeResult && (
        <div className="px-4 lg:px-6">
          <div className="flex items-center gap-3 px-4 py-3.5 rounded-xl"
               style={{
                 background: completeResult === 'completed' ? 'hsl(var(--success-bg))' : 'hsl(var(--flagged-bg))',
                 border: `1px solid ${completeResult === 'completed' ? 'hsl(var(--success) / 0.3)' : 'hsl(var(--flagged) / 0.3)'}`,
               }}>
            {completeResult === 'completed'
              ? <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: 'hsl(var(--success))' }} />
              : <AlertTriangle className="w-5 h-5 shrink-0" style={{ color: 'hsl(var(--flagged))' }} />
            }
            <div>
              <p className="text-sm font-semibold" style={{ color: completeResult === 'completed' ? 'hsl(var(--success))' : 'hsl(var(--flagged))' }}>
                {completeResult === 'completed' ? 'Cart marked ready' : 'Cart flagged — missing items'}
              </p>
              <p className="text-xs mt-0.5 text-muted-foreground">
                {completeResult === 'completed' ? 'All items verified. Record saved.' : 'Missing items logged. OR lead notified.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Extra item modal */}
      <AddExtraItemModal
        open={showExtraModal}
        onClose={() => setShowExtraModal(false)}
        onSaved={name => setExtraAdded(prev => [...prev, name])}
        caseId={props.caseId}
        cartChecklistId={props.checklistId}
        recentItems={props.recentItems}
      />
    </div>
  )
}

// ── Cart item row ────────────────────────────────────────────────────────────

function CartItemRow({
  item, state, canEdit, isLast, onVerify, isExtra = false,
}: {
  item:     CartItem
  state:    ItemState
  canEdit:  boolean
  isLast:   boolean
  onVerify: () => void
  isExtra?: boolean
}) {
  const isMissing  = state?.is_missing ?? item.is_missing
  const isVerified = (state?.is_verified ?? item.is_verified) && !isMissing
  const isPending  = state?.pending ?? false

  return (
    <li className={cn('relative', !isLast && 'border-b border-border')}>
      <button
        onClick={canEdit && !isMissing ? onVerify : undefined}
        disabled={isPending || isMissing || !canEdit}
        className={cn(
          'w-full flex items-center gap-3 px-4 py-4 text-left min-h-[56px]',
          canEdit && !isMissing && 'active:bg-muted/40 cursor-pointer',
          !canEdit && 'cursor-default',
        )}
      >
        <div className="shrink-0">
          {isPending
            ? <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            : isMissing
              ? <AlertTriangle className="w-5 h-5" style={{ color: 'hsl(var(--flagged))' }} />
              : isVerified
                ? <CheckCircle2 className="w-5 h-5" style={{ color: 'hsl(var(--success))' }} />
                : <Circle className="w-5 h-5 text-muted-foreground/40" />
          }
        </div>

        <div className="flex-1 min-w-0">
          <span className={cn(
            'text-sm font-medium leading-snug',
            isMissing  && 'line-through opacity-50',
            isVerified && 'opacity-60',
          )}>
            {item.name_snapshot}
          </span>
          <div className="flex items-center gap-2 mt-0.5">
            {!item.is_required_snapshot && !isExtra && (
              <span className="text-xs text-muted-foreground">optional</span>
            )}
            {isExtra && <span className="text-xs text-muted-foreground">extra</span>}
            {isMissing && <span className="badge-flagged">Missing</span>}
            {state?.error && <span className="text-xs text-destructive">Tap to retry</span>}
          </div>
          {item.notes && !isVerified && !isMissing && (
            <p className="text-xs text-muted-foreground mt-1">{item.notes}</p>
          )}
        </div>
      </button>
    </li>
  )
}

// ── Status chip ──────────────────────────────────────────────────────────────

function StatusChip({ status }: { status: string }) {
  const cfg: Record<string, string> = {
    completed:   'badge-completed',
    flagged:     'badge-flagged',
    in_progress: 'badge-in-progress',
    not_started: 'badge-not-started',
  }
  const label: Record<string, string> = {
    completed: 'Completed', flagged: 'Flagged', in_progress: 'In Progress', not_started: 'Not Started',
  }
  return <span className={cfg[status] ?? 'badge-pending'}>{label[status] ?? status}</span>
}

// ── Grouping helper ──────────────────────────────────────────────────────────

function groupByCategory(items: CartItem[]) {
  const groups: Record<string, CartItem[]> = {}
  items.forEach(item => {
    const cat = item.category_snapshot in CATEGORY_CONFIG ? item.category_snapshot : 'other'
    if (!groups[cat]) groups[cat] = []
    groups[cat].push(item)
  })
  return Object.entries(groups)
    .sort(([a], [b]) => (CATEGORY_CONFIG[a]?.order ?? 99) - (CATEGORY_CONFIG[b]?.order ?? 99))
    .map(([category, items]) => ({
      category,
      label: CATEGORY_CONFIG[category]?.label ?? category,
      items: items.sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
    }))
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
}
