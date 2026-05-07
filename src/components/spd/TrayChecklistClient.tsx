'use client'
// components/spd/TrayChecklistClient.tsx
// The interactive execution surface for a tray checklist.
// 
// Performance contract:
//   - Every tap updates the UI IMMEDIATELY (optimistic) before the server responds
//   - Server action runs in background via useTransition
//   - If server fails, UI rolls back and shows the error inline (no toast library needed)
//   - Complete button is disabled until all required items are addressed

import { useState, useTransition, useOptimistic } from 'react'
import { useRouter } from 'next/navigation'
import {
  CheckCircle2, AlertTriangle, Circle, Loader2,
  Info,
} from 'lucide-react'
import { verifyTrayChecklistItem, completeTrayChecklist } from '@/actions/auth/serverActions'
import { MissingItemModal, type MissingItemPayload } from './MissingItemModal'
import { cn } from '@/lib/utils'

export type ChecklistItem = {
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

type ChecklistStatus = 'not_started' | 'in_progress' | 'completed' | 'flagged'

type Props = {
  checklistId:      string
  checklistStatus:  ChecklistStatus
  trayName:         string
  versionNumber:    number | null
  serviceLineName:  string | null
  orRoom:           string | null
  caseName:         string | null
  caseId:           string | null
  preparedByName:   string | null
  completedAt:      string | null
  items:            ChecklistItem[]
  userRole:         string
  canEdit:          boolean   // false when status is completed/flagged
}

type ItemState = {
  is_verified:  boolean
  is_missing:   boolean
  quantity_found: number | null
  error: string | null
  pending: boolean
}

export function TrayChecklistClient(props: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  // Local item state map — mirrors server state, updated optimistically
  const [itemStates, setItemStates] = useState<Record<string, ItemState>>(() => {
    const map: Record<string, ItemState> = {}
    props.items.forEach(item => {
      map[item.id] = {
        is_verified:    item.is_verified,
        is_missing:     item.is_missing,
        quantity_found: item.quantity_found,
        error:          null,
        pending:        false,
      }
    })
    return map
  })

  // Missing item modal state
  const [missingModal, setMissingModal] = useState<MissingItemPayload | null>(null)

  // Complete tray state
  const [completeError,  setCompleteError]  = useState<string | null>(null)
  const [completeResult, setCompleteResult] = useState<'completed' | 'flagged' | null>(null)
  const [isCompleting,   setIsCompleting]   = useState(false)

  // Derived counts from current state
  const items = props.items
  const verifiedCount  = items.filter(i => itemStates[i.id]?.is_verified).length
  const missingCount   = items.filter(i => itemStates[i.id]?.is_missing).length
  const requiredTotal  = items.filter(i => i.is_required_snapshot).length
  const requiredAddressed = items.filter(i =>
    i.is_required_snapshot && itemStates[i.id]?.is_verified
  ).length
  const progressPct = items.length > 0
    ? Math.round((verifiedCount / items.length) * 100)
    : 0
  const allRequiredAddressed = requiredAddressed >= requiredTotal
  const canComplete = props.canEdit && allRequiredAddressed && !isCompleting

  // ── Item verification ──────────────────────────────────────────────────────
  function handleVerify(item: ChecklistItem) {
    if (!props.canEdit || itemStates[item.id]?.pending) return

    // If item is at expected quantity, mark verified immediately
    // If we need to flag as missing, open the modal
    const newVerified    = !itemStates[item.id]?.is_verified
    const quantityFound  = newVerified ? item.quantity_expected : null

    // Optimistic update
    setItemStates(prev => ({
      ...prev,
      [item.id]: {
        ...prev[item.id],
        is_verified:    newVerified,
        is_missing:     false,
        quantity_found: quantityFound,
        error:          null,
        pending:        true,
      },
    }))

    startTransition(async () => {
      const result = await verifyTrayChecklistItem({
        trayChecklistItemId: item.id,
        quantityFound:       quantityFound ?? 0,
        isVerified:          newVerified,
      })

      if (!result.success) {
        // Roll back
        setItemStates(prev => ({
          ...prev,
          [item.id]: {
            ...prev[item.id],
            is_verified:    !newVerified,
            is_missing:     item.is_missing,
            quantity_found: item.quantity_found,
            error:          result.error,
            pending:        false,
          },
        }))
        return
      }

      setItemStates(prev => ({
        ...prev,
        [item.id]: { ...prev[item.id], pending: false, error: null },
      }))
    })
  }

  // ── Missing item ───────────────────────────────────────────────────────────
  function handleMarkMissing(item: ChecklistItem) {
    if (!props.canEdit) return
    setMissingModal({
      itemId:           item.id,
      itemName:         item.name_snapshot,
      itemCategory:     item.category_snapshot,
      quantityExpected: item.quantity_expected,
      caseId:           props.caseId,
    })
  }

  function handleMissingSaved(itemId: string) {
    // Mark item as verified-but-missing in local state
    // Server already saved the report; just update the UI
    setItemStates(prev => ({
      ...prev,
      [itemId]: {
        ...prev[itemId],
        is_verified:    true,
        is_missing:     true,
        quantity_found: 0,
        error:          null,
        pending:        false,
      },
    }))

    // Also fire the server action to mark the checklist item as missing
    startTransition(async () => {
      await verifyTrayChecklistItem({
        trayChecklistItemId: itemId,
        quantityFound:       0,
        isVerified:          true,
        notes:               'Marked missing via report',
      })
    })
  }

  // ── Complete tray ──────────────────────────────────────────────────────────
  async function handleComplete() {
    if (!canComplete) return
    setCompleteError(null)
    setIsCompleting(true)

    const result = await completeTrayChecklist({ trayChecklistId: props.checklistId })

    if (!result.success) {
      setCompleteError(result.error)
      setIsCompleting(false)
      return
    }

    setCompleteResult(result.data.status)
    // Refresh server data after a brief moment to show the completion state
    setTimeout(() => router.refresh(), 400)
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  const finalStatus = completeResult ?? props.checklistStatus

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* ── Header info ───────────────────────────────────────────────── */}
      <div className="px-4 lg:px-6 pt-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <StatusChip status={finalStatus} />
              {props.serviceLineName && (
                <span className="text-[11px] text-muted-foreground border border-border px-1.5 py-0.5 rounded">
                  {props.serviceLineName}
                </span>
              )}
              {props.versionNumber && (
                <span className="text-[11px] text-muted-foreground">v{props.versionNumber}</span>
              )}
            </div>
            <h1 className="text-lg font-semibold tracking-tight mt-1 leading-tight">
              {props.trayName}
            </h1>
            <div className="flex items-center gap-2 mt-1 flex-wrap text-xs text-muted-foreground">
              {props.orRoom && <span className="font-medium">{props.orRoom}</span>}
              {props.orRoom && props.caseName && <span>·</span>}
              {props.caseName && <span>{props.caseName}</span>}
              {props.preparedByName && (
                <>
                  <span>·</span>
                  <span>{props.preparedByName}</span>
                </>
              )}
            </div>
          </div>
          {finalStatus === 'completed' && props.completedAt && (
            <div className="shrink-0 text-right">
              <p className="text-[10px] text-muted-foreground">Completed</p>
              <p className="text-xs font-medium">
                {new Date(props.completedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ── Progress ──────────────────────────────────────────────────── */}
      <div className="px-4 lg:px-6">
        <div className="bg-card rounded-xl border border-border p-4">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-sm font-medium">Verification progress</span>
            <span className="text-sm tabular-nums text-muted-foreground font-medium">
              {verifiedCount} / {items.length}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300 ease-out"
              style={{
                width: `${progressPct}%`,
                background: missingCount > 0
                  ? 'hsl(var(--flagged))'
                  : finalStatus === 'completed'
                    ? 'hsl(var(--success))'
                    : 'hsl(var(--primary))',
              }}
            />
          </div>
          <div className="flex items-center gap-4 mt-2.5 text-xs">
            <span className="text-muted-foreground">
              {requiredTotal} required · {items.length - requiredTotal} optional
            </span>
            {missingCount > 0 && (
              <span className="flex items-center gap-1 font-medium" style={{ color: 'hsl(var(--flagged))' }}>
                <AlertTriangle className="w-3 h-3" />
                {missingCount} missing
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── Item checklist ────────────────────────────────────────────── */}
      <div className="px-4 lg:px-6">
        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3"
               style={{ borderBottom: '1px solid hsl(var(--border))' }}>
            <h2 className="text-sm font-semibold">Items</h2>
            {requiredAddressed > 0 && requiredAddressed < requiredTotal && (
              <span className="text-xs text-muted-foreground">
                {requiredTotal - requiredAddressed} required remaining
              </span>
            )}
          </div>
          <ul>
            {items.map((item, idx) => (
              <ChecklistItemRow
                key={item.id}
                item={item}
                state={itemStates[item.id]}
                canEdit={props.canEdit}
                isLast={idx === items.length - 1}
                onVerify={() => handleVerify(item)}
                onMarkMissing={() => handleMarkMissing(item)}
              />
            ))}
          </ul>
        </div>
      </div>

      {/* ── Complete / action bar ─────────────────────────────────────── */}
      {props.canEdit && (
        <div className="px-4 lg:px-6">
          {completeError && (
            <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg mb-3"
                 style={{ background: 'hsl(var(--destructive-bg))', color: 'hsl(var(--destructive))' }}>
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="text-sm">{completeError}</p>
            </div>
          )}

          {!allRequiredAddressed && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg mb-3 bg-muted/50">
              <Info className="w-4 h-4 shrink-0 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">
                {requiredTotal - requiredAddressed} required item{requiredTotal - requiredAddressed !== 1 ? 's' : ''} must be verified or reported missing before completing.
              </p>
            </div>
          )}

          <div className="flex gap-3">
            <button
              onClick={handleComplete}
              disabled={!canComplete}
              className="flex-1 py-3.5 rounded-xl text-sm font-semibold tap-target flex items-center justify-center gap-2 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              style={{
                background: allRequiredAddressed
                  ? missingCount > 0 ? 'hsl(var(--flagged))' : 'hsl(var(--primary))'
                  : 'hsl(var(--muted))',
                color: allRequiredAddressed ? 'white' : 'hsl(var(--muted-foreground))',
              }}
            >
              {isCompleting && <Loader2 className="w-4 h-4 animate-spin" />}
              {isCompleting
                ? 'Saving…'
                : missingCount > 0
                  ? 'Complete with flags'
                  : 'Complete tray'}
            </button>
          </div>
        </div>
      )}

      {/* Completion confirmation banner */}
      {completeResult && (
        <div className="px-4 lg:px-6">
          <div className="flex items-center gap-3 px-4 py-3.5 rounded-xl"
               style={{
                 background: completeResult === 'completed'
                   ? 'hsl(var(--success-bg))'
                   : 'hsl(var(--flagged-bg))',
                 border: `1px solid ${completeResult === 'completed' ? 'hsl(var(--success) / 0.3)' : 'hsl(var(--flagged) / 0.3)'}`,
               }}>
            {completeResult === 'completed'
              ? <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: 'hsl(var(--success))' }} />
              : <AlertTriangle className="w-5 h-5 shrink-0" style={{ color: 'hsl(var(--flagged))' }} />
            }
            <div>
              <p className="text-sm font-semibold" style={{ color: completeResult === 'completed' ? 'hsl(var(--success))' : 'hsl(var(--flagged))' }}>
                {completeResult === 'completed' ? 'Tray completed' : 'Tray flagged — missing items'}
              </p>
              <p className="text-xs mt-0.5" style={{ color: completeResult === 'completed' ? 'hsl(142 71% 25%)' : 'hsl(25 90% 35%)' }}>
                {completeResult === 'completed'
                  ? 'All items verified. Record saved.'
                  : 'Missing items have been logged. OR lead has been notified.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Missing item modal */}
      <MissingItemModal
        open={missingModal !== null}
        payload={missingModal}
        onClose={() => setMissingModal(null)}
        onSaved={handleMissingSaved}
      />
    </div>
  )
}

// ── Checklist item row ───────────────────────────────────────────────────────

function ChecklistItemRow({
  item, state, canEdit, isLast, onVerify, onMarkMissing,
}: {
  item:          ChecklistItem
  state:         ItemState
  canEdit:       boolean
  isLast:        boolean
  onVerify:      () => void
  onMarkMissing: () => void
}) {
  const isMissing  = state.is_missing
  const isVerified = state.is_verified && !isMissing
  const isPending  = state.pending

  return (
    <li className={cn('relative', !isLast && 'border-b border-border')}>
      <div className="flex items-center min-h-[56px]">
        {/* Full-row verify button — maximum tap area */}
        <button
          onClick={onVerify}
          disabled={!canEdit || isPending || isMissing}
          className={cn(
            'flex-1 flex items-center gap-3 px-4 py-4 text-left min-h-[56px]',
            canEdit && !isMissing && !isPending && 'active:bg-muted/40 cursor-pointer',
            !canEdit && 'cursor-default',
          )}
          aria-label={isVerified ? `Unverify ${item.name_snapshot}` : `Verify ${item.name_snapshot}`}
        >
          {/* Status icon — larger for visibility */}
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

          {/* Item name — primary information only */}
          <div className="flex-1 min-w-0">
            <span className={cn(
              'text-sm font-medium leading-snug',
              isMissing   && 'line-through opacity-50',
              isVerified  && 'opacity-60',
            )}>
              {item.name_snapshot}
            </span>
            {/* Secondary info — only show what's useful, not everything */}
            <div className="flex items-center gap-2 mt-0.5">
              {!item.is_required_snapshot && (
                <span className="text-xs text-muted-foreground">optional</span>
              )}
              {isMissing && <span className="badge-flagged">Missing</span>}
              {state.error && (
                <span className="text-xs text-destructive">Tap to retry</span>
              )}
            </div>
          </div>
        </button>

        {/* Missing button — right side, clear destructive intent */}
        {canEdit && !isVerified && !isMissing && (
          <button
            onClick={onMarkMissing}
            disabled={isPending}
            className="shrink-0 mr-3 h-9 px-3 flex items-center text-xs font-semibold rounded-lg tap-target-sm transition-colors"
            style={{ background: 'hsl(var(--flagged-bg))', color: 'hsl(var(--flagged))' }}
          >
            Missing
          </button>
        )}
      </div>

      {/* Note — inline if present, no extra toggle needed */}
      {item.notes && !isVerified && !isMissing && (
        <div className="px-4 pb-3 -mt-1 ml-11">
          <p className="text-xs text-muted-foreground">{item.notes}</p>
        </div>
      )}
    </li>
  )
}

// ── Status chip ──────────────────────────────────────────────────────────────

function StatusChip({ status }: { status: string }) {
  const cfg: Record<string, { label: string; className: string }> = {
    completed:   { label: 'Completed',   className: 'badge-completed' },
    flagged:     { label: 'Flagged',     className: 'badge-flagged' },
    in_progress: { label: 'In Progress', className: 'badge-in-progress' },
    not_started: { label: 'Not Started', className: 'badge-not-started' },
  }
  const c = cfg[status] ?? cfg.not_started
  return <span className={c.className}>{c.label}</span>
}
