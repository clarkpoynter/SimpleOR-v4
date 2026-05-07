'use client'
// app/(app)/approvals/ApprovalsClient.tsx
// Lead-facing review UI. Each pending item gets Approve/Reject buttons
// wired to the reviewSuggestion server action with optimistic state.
// This is Step 1 (clinical validity) only — no promotion controls.

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, X, Clock, MessageSquare, AlertTriangle, Loader2 } from 'lucide-react'
import { reviewSuggestion } from '@/actions/auth/serverActions'
import { cn } from '@/lib/utils'

const STAGE_LABELS: Record<string, string> = {
  case_cart:        'Case cart',
  in_room_workflow: 'In-room',
  tray_prep:        'Tray prep',
}

type RawQueueItem = {
  id: string
  status: string
  created_at: string
  reviewer_notes: string | null
  promotion_target: string | null
  extra_item_suggestions: {
    item_name: string
    item_category: string
    quantity_used: number
    reason_notes: string | null
    noted_at_stage: string
    cases: { procedure_name_snapshot: string; or_room: string } | null
    profiles: { display_name: string; role: string } | null
  } | null
}

type Props = { items: RawQueueItem[] }

export function ApprovalsClient({ items }: Props) {
  const [localStatus, setLocalStatus] = useState<Record<string, string>>({})
  const router = useRouter()

  const effectiveStatus = (id: string, original: string) => localStatus[id] ?? original

  const pending  = items.filter(i => effectiveStatus(i.id, i.status) === 'pending')
  const reviewed = items.filter(i => effectiveStatus(i.id, i.status) !== 'pending')

  return (
    <div className="pb-8">
      <div className="px-4 lg:px-6 pt-5 pb-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Approval Queue</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Clinical review — approve or reject extra item suggestions.
            </p>
          </div>
          {pending.length > 0 && (
            <span className="badge-in-progress shrink-0 tabular-nums">
              {pending.length} pending
            </span>
          )}
        </div>
      </div>

      <div className="px-4 lg:px-6 space-y-4">
        {/* Pending */}
        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3"
               style={{ borderBottom: '1px solid hsl(var(--border))' }}>
            <Clock className="w-4 h-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Pending review</h2>
          </div>
          {pending.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <CheckCircle2 className="w-8 h-8 text-muted-foreground mb-3" />
              <p className="text-sm font-medium">All caught up</p>
              <p className="text-xs text-muted-foreground mt-1">
                No suggestions waiting for your review.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {pending.map(item => (
                <ReviewRow
                  key={item.id}
                  item={item}
                  onReviewed={(decision) => {
                    setLocalStatus(prev => ({ ...prev, [item.id]: decision }))
                    router.refresh()
                  }}
                />
              ))}
            </ul>
          )}
        </div>

        {/* Recently reviewed */}
        {reviewed.length > 0 && (
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <div className="px-4 py-3" style={{ borderBottom: '1px solid hsl(var(--border))' }}>
              <h2 className="text-sm font-semibold text-muted-foreground">
                Recently reviewed ({reviewed.length})
              </h2>
            </div>
            <ul className="divide-y divide-border">
              {reviewed.slice(0, 10).map(item => (
                <ReviewedRow
                  key={item.id}
                  item={item}
                  status={localStatus[item.id] ?? item.status}
                />
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Pending item row — with Approve / Reject ─────────────────────────────────

function ReviewRow({
  item,
  onReviewed,
}: {
  item:       RawQueueItem
  onReviewed: (decision: string) => void
}) {
  const s = item.extra_item_suggestions
  const [notes,     setNotes]     = useState('')
  const [showNotes, setShowNotes] = useState(false)
  const [error,     setError]     = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  if (!s) return null

  function handleDecision(decision: 'approved' | 'rejected') {
    setError(null)
    startTransition(async () => {
      const result = await reviewSuggestion({
        queueId:       item.id,
        decision,
        reviewerNotes: notes.trim() || undefined,
      })
      if (!result.success) { setError(result.error); return }
      onReviewed(decision)
    })
  }

  return (
    <li className="px-4 py-4">
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold">{s.item_name}</span>
            <span className="text-xs text-muted-foreground border border-border px-1.5 py-0.5 rounded-md capitalize">
              {s.item_category}
            </span>
          </div>

          <div className="flex items-center gap-2 mt-1 flex-wrap text-xs text-muted-foreground">
            <span>Qty: {s.quantity_used}</span>
            <span>·</span>
            <span>{STAGE_LABELS[s.noted_at_stage] ?? s.noted_at_stage}</span>
            {s.cases && (
              <><span>·</span><span>{s.cases.procedure_name_snapshot} · {s.cases.or_room}</span></>
            )}
          </div>

          {s.reason_notes && (
            <p className="text-xs text-muted-foreground mt-1.5 italic">"{s.reason_notes}"</p>
          )}

          {s.profiles && (
            <p className="text-xs text-muted-foreground mt-1">
              {s.profiles.display_name} · {s.profiles.role.replace(/_/g, ' ')}
              · {formatRelative(item.created_at)}
            </p>
          )}

          {/* Optional note field */}
          {showNotes ? (
            <div className="mt-3">
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Add a note for your decision (optional)…"
                rows={2}
                maxLength={500}
                className="w-full text-xs px-3 py-2 rounded-lg border border-border bg-background resize-none outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          ) : (
            <button
              onClick={() => setShowNotes(true)}
              className="mt-2 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground tap-target transition-colors"
            >
              <MessageSquare className="w-3 h-3" />
              Add note
            </button>
          )}

          {error && (
            <div className="flex items-center gap-1.5 mt-2 text-xs text-destructive">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              {error}
            </div>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 shrink-0 pt-0.5">
          {isPending ? (
            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          ) : (
            <>
              <button
                onClick={() => handleDecision('rejected')}
                className="h-9 px-3 flex items-center gap-1.5 text-xs font-semibold rounded-lg tap-target transition-colors"
                style={{ background: 'hsl(var(--destructive-bg))', color: 'hsl(var(--destructive))' }}
              >
                <X className="w-3.5 h-3.5" />
                Reject
              </button>
              <button
                onClick={() => handleDecision('approved')}
                className="h-9 px-3 flex items-center gap-1.5 text-xs font-semibold rounded-lg tap-target transition-colors"
                style={{ background: 'hsl(var(--success-bg))', color: 'hsl(var(--success))' }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approve
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  )
}

// ── Reviewed item row — read-only ─────────────────────────────────────────────

function ReviewedRow({ item, status }: { item: RawQueueItem; status: string }) {
  const s = item.extra_item_suggestions
  if (!s) return null

  return (
    <li className="flex items-center gap-3 px-4 py-3.5">
      <div className="shrink-0">
        {status === 'approved'
          ? <CheckCircle2 className="w-4 h-4" style={{ color: 'hsl(var(--success))' }} />
          : <X className="w-4 h-4" style={{ color: 'hsl(var(--destructive))' }} />
        }
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{s.item_name}</p>
        <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
          <span className="capitalize">{status}</span>
          {s.cases && <><span>·</span><span>{s.cases.procedure_name_snapshot}</span></>}
          <span>·</span>
          <span>{formatRelative(item.created_at)}</span>
        </div>
        {item.reviewer_notes && (
          <p className="text-xs text-muted-foreground mt-0.5 italic">"{item.reviewer_notes}"</p>
        )}
      </div>
    </li>
  )
}

function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1)   return 'just now'
  if (mins < 60)  return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24)   return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7)   return `${days}d ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
