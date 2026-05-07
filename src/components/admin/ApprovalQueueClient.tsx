'use client'
// components/admin/ApprovalQueueClient.tsx
// Central review interface for the approval queue.
//
// Layout:
//   Top: tab bar (Pending / Approved / Rejected) with counts — client state, no reload
//   List: one row per queue item, tap to open detail drawer
//   Drawer: full context + Approve/Reject/comment form or Promote button
//
// Two-step governance flow enforced here:
//   Step 1: Clinical review (approve/reject) — leads and admins
//   Step 2: Standardization decision (promote to template) — admins only
//   These are shown as sequential stages in the drawer UI

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  CheckCircle2, X, ChevronRight, Clock, ArrowUpCircle,
  Loader2, AlertTriangle, FlaskConical, ShoppingCart,
  Stethoscope, MessageSquare, Info,
} from 'lucide-react'
import { reviewSuggestion } from '@/actions/auth/serverActions'
import { PromoteToTemplateModal } from './PromoteToTemplateModal'
import type { TemplateOption } from './PromoteToTemplateModal'
import { cn } from '@/lib/utils'

export type QueueItem = {
  id:              string
  status:          string
  promotionTarget: string | null
  reviewerNotes:   string | null
  reviewedAt:      string | null
  reviewedByName:  string | null
  createdAt:       string
  // Suggestion detail
  itemName:        string
  itemCategory:    string
  quantityUsed:    number
  reasonNotes:     string | null
  notedAtStage:    string
  suggestedByName: string | null
  suggestedByRole: string | null
  suggestedAt:     string
  // Case context
  procedureName:   string | null
  orRoom:          string | null
  surgeonName:     string | null
  scheduledAt:     string | null
  // Destination (if promoted)
  destinationName: string | null
}

type Props = {
  items:       QueueItem[]
  canReview:   boolean
  canPromote:  boolean
  templates:   { trays: TemplateOption[]; carts: TemplateOption[]; workflows: TemplateOption[] }
}

type Tab = 'pending' | 'approved' | 'rejected'

const STAGE_LABELS: Record<string, string> = {
  tray_prep:         'Tray prep',
  case_cart:         'Case cart',
  in_room_workflow:  'In-room workflow',
}
const STAGE_ICONS: Record<string, React.ReactNode> = {
  tray_prep:         <FlaskConical className="w-3 h-3" />,
  case_cart:         <ShoppingCart className="w-3 h-3" />,
  in_room_workflow:  <Stethoscope className="w-3 h-3" />,
}

export function ApprovalQueueClient({ items, canReview, canPromote, templates }: Props) {
  const [activeTab,    setActiveTab]    = useState<Tab>('pending')
  const [selectedItem, setSelectedItem] = useState<QueueItem | null>(null)
  const [promoteModal, setPromoteModal] = useState<QueueItem | null>(null)
  // Track optimistic status updates so reviewed items move tabs immediately
  const [localUpdates, setLocalUpdates] = useState<Record<string, string>>({})

  const router = useRouter()

  function effectiveStatus(item: QueueItem): string {
    return localUpdates[item.id] ?? item.status
  }

  const tabItems: Record<Tab, QueueItem[]> = {
    pending:  items.filter(i => effectiveStatus(i) === 'pending'),
    approved: items.filter(i => effectiveStatus(i) === 'approved'),
    rejected: items.filter(i => effectiveStatus(i) === 'rejected'),
  }

  function handleReviewed(id: string, decision: string) {
    setLocalUpdates(prev => ({ ...prev, [id]: decision }))
    setSelectedItem(prev => prev?.id === id ? { ...prev, status: decision } : prev)
    if (decision === 'approved') setActiveTab('approved')
    if (decision === 'rejected') setActiveTab('rejected')
    router.refresh()
  }

  const tabConfig: { key: Tab; label: string }[] = [
    { key: 'pending',  label: 'Pending'  },
    { key: 'approved', label: 'Approved' },
    { key: 'rejected', label: 'Rejected' },
  ]

  return (
    <>
      <div className="flex flex-col pb-8">
        {/* Tab bar */}
        <div className="px-4 lg:px-6 pt-5 pb-4">
          <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-xl w-fit">
            {tabConfig.map(tab => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all tap-target',
                  activeTab === tab.key
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {tab.label}
                {tabItems[tab.key].length > 0 && (
                  <span className={cn(
                    'text-[10px] font-semibold px-1.5 py-0.5 rounded-full min-w-[18px] text-center tabular-nums',
                    activeTab === tab.key && tab.key === 'pending'
                      ? 'bg-amber-100 text-amber-700'
                      : activeTab === tab.key
                        ? 'bg-muted text-muted-foreground'
                        : 'bg-muted/60 text-muted-foreground'
                  )}>
                    {tabItems[tab.key].length}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Item list */}
        <div className="px-4 lg:px-6">
          {tabItems[activeTab].length === 0 ? (
            <EmptyTabState tab={activeTab} />
          ) : (
            <div className="bg-card rounded-xl border border-border overflow-hidden">
              <ul className="divide-y divide-border">
                {tabItems[activeTab].map(item => (
                  <QueueRow
                    key={item.id}
                    item={item}
                    effectiveStatus={effectiveStatus(item)}
                    canReview={canReview}
                    canPromote={canPromote}
                    isSelected={selectedItem?.id === item.id}
                    onClick={() => setSelectedItem(selectedItem?.id === item.id ? null : item)}
                    onPromote={() => setPromoteModal(item)}
                  />
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Review drawer */}
      {selectedItem && (
        <ReviewDrawer
          item={{ ...selectedItem, status: effectiveStatus(selectedItem) }}
          canReview={canReview}
          canPromote={canPromote}
          onClose={() => setSelectedItem(null)}
          onReviewed={handleReviewed}
          onPromote={() => { setPromoteModal(selectedItem); setSelectedItem(null) }}
        />
      )}

      {/* Promote modal */}
      {promoteModal && (
        <PromoteToTemplateModal
          open={true}
          onClose={() => setPromoteModal(null)}
          onSaved={() => { setPromoteModal(null); router.refresh() }}
          queueId={promoteModal.id}
          itemName={promoteModal.itemName}
          templates={templates}
        />
      )}
    </>
  )
}

// ── Queue row ────────────────────────────────────────────────────────────────

function QueueRow({
  item, effectiveStatus, canReview, canPromote,
  isSelected, onClick, onPromote,
}: {
  item:            QueueItem
  effectiveStatus: string
  canReview:       boolean
  canPromote:      boolean
  isSelected:      boolean
  onClick:         () => void
  onPromote:       () => void
}) {
  const isApprovedReadyToPromote = effectiveStatus === 'approved' && !item.promotionTarget && canPromote

  return (
    <li
      className={cn(
        'flex items-center gap-3 px-4 py-3.5 cursor-pointer transition-colors tap-target',
        isSelected ? 'bg-muted/50' : 'hover:bg-muted/30',
      )}
      onClick={onClick}
    >
      {/* Status icon */}
      <div className="shrink-0">
        {effectiveStatus === 'approved'
          ? <CheckCircle2 className="w-5 h-5" style={{ color: 'hsl(var(--success))' }} />
          : effectiveStatus === 'rejected'
            ? <X className="w-5 h-5 text-muted-foreground" />
            : <Clock className="w-5 h-5 text-amber-500" />
        }
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium truncate">{item.itemName}</span>
          <span className="text-[10px] capitalize text-muted-foreground border border-border px-1.5 py-0.5 rounded">
            {item.itemCategory}
          </span>
          {item.promotionTarget && (
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded capitalize"
                  style={{ background: 'hsl(var(--primary) / 0.08)', color: 'hsl(var(--primary))' }}>
              {item.promotionTarget} · {item.destinationName ?? 'template'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground flex-wrap">
          {item.procedureName && <span className="truncate">{item.procedureName}</span>}
          {item.suggestedByName && <><span>·</span><span>{item.suggestedByName}</span></>}
          <span>·</span>
          <span>{formatRelative(item.createdAt)}</span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isApprovedReadyToPromote && (
          <button
            onClick={e => { e.stopPropagation(); onPromote() }}
            className="hidden sm:flex items-center gap-1 text-[11px] font-medium px-2.5 py-1.5 rounded-lg tap-target"
            style={{ background: 'hsl(var(--primary) / 0.08)', color: 'hsl(var(--primary))' }}
          >
            <ArrowUpCircle className="w-3 h-3" />
            Promote
          </button>
        )}
        <ChevronRight className={cn(
          'w-4 h-4 text-muted-foreground transition-transform',
          isSelected && 'rotate-90'
        )} />
      </div>
    </li>
  )
}

// ── Review drawer ────────────────────────────────────────────────────────────

function ReviewDrawer({
  item, canReview, canPromote, onClose, onReviewed, onPromote,
}: {
  item:        QueueItem
  canReview:   boolean
  canPromote:  boolean
  onClose:     () => void
  onReviewed:  (id: string, decision: string) => void
  onPromote:   () => void
}) {
  const [decision,   setDecision]   = useState<'approved' | 'rejected' | null>(null)
  const [notes,      setNotes]      = useState('')
  const [error,      setError]      = useState<string | null>(null)
  const [isPending,  startTransition] = useTransition()

  const isPending_item = item.status === 'pending'
  const isApprovedReadyToPromote = item.status === 'approved' && !item.promotionTarget

  function handleSubmit() {
    if (!decision || !isPending_item || isPending) return
    setError(null)
    startTransition(async () => {
      const result = await reviewSuggestion({
        queueId:       item.id,
        decision,
        reviewerNotes: notes.trim() || undefined,
      })
      if (!result.success) { setError(result.error); return }
      onReviewed(item.id, decision)
    })
  }

  return (
    <>
      {/* Backdrop — desktop only */}
      <div
        className="hidden lg:block fixed inset-0 z-30 bg-black/10"
        onClick={onClose}
      />

      {/* Drawer panel */}
      <div className={cn(
        'fixed z-40 bg-card border-border shadow-2xl flex flex-col',
        // Mobile: bottom sheet
        'inset-x-0 bottom-0 rounded-t-2xl border-t lg:border-t-0',
        // Desktop: right panel
        'lg:inset-y-0 lg:right-0 lg:w-[420px] lg:rounded-none lg:border-l',
      )}
           style={{ maxHeight: '90dvh' }}>

        {/* Handle — mobile only */}
        <div className="lg:hidden flex justify-center pt-3 pb-1 shrink-0">
          <div className="w-8 h-1 rounded-full bg-muted-foreground/25" />
        </div>

        {/* Drawer header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 shrink-0"
             style={{ borderBottom: '1px solid hsl(var(--border))' }}>
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{item.itemName}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Submitted {formatRelative(item.createdAt)}
            </p>
          </div>
          <button onClick={onClose}
                  className="shrink-0 tap-target flex items-center justify-center text-muted-foreground hover:text-foreground ml-3">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer body — scrollable */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">

          {/* Item detail card */}
          <div className="bg-muted/40 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Item</span>
              <span className="text-xs capitalize text-muted-foreground border border-border px-2 py-0.5 rounded">
                {item.itemCategory}
              </span>
            </div>
            <p className="text-sm font-semibold">{item.itemName}</p>

            <div className="grid grid-cols-2 gap-y-2 text-xs">
              <div>
                <p className="text-muted-foreground">Quantity used</p>
                <p className="font-medium tabular-nums">{item.quantityUsed}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Stage</p>
                <p className="font-medium flex items-center gap-1">
                  {STAGE_ICONS[item.notedAtStage]}
                  {STAGE_LABELS[item.notedAtStage] ?? item.notedAtStage}
                </p>
              </div>
              {item.procedureName && (
                <div className="col-span-2">
                  <p className="text-muted-foreground">Procedure</p>
                  <p className="font-medium">{item.procedureName}</p>
                </div>
              )}
              {item.surgeonName && (
                <div>
                  <p className="text-muted-foreground">Surgeon</p>
                  <p className="font-medium truncate">{item.surgeonName}</p>
                </div>
              )}
              {item.orRoom && (
                <div>
                  <p className="text-muted-foreground">OR</p>
                  <p className="font-medium">{item.orRoom}</p>
                </div>
              )}
            </div>

            {item.reasonNotes && (
              <div>
                <p className="text-xs text-muted-foreground">Reason logged</p>
                <p className="text-xs mt-0.5 italic">"{item.reasonNotes}"</p>
              </div>
            )}
          </div>

          {/* Submitter */}
          {item.suggestedByName && (
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">
                Submitted by
              </p>
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-[10px] font-semibold">
                  {item.suggestedByName.split(' ').map(n => n[0]).slice(0, 2).join('')}
                </div>
                <div>
                  <p className="text-sm font-medium">{item.suggestedByName}</p>
                  <p className="text-xs text-muted-foreground capitalize">
                    {item.suggestedByRole?.replace(/_/g, ' ')}
                    {item.suggestedAt ? ` · ${formatRelative(item.suggestedAt)}` : ''}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Governance flow indicator */}
          <div>
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-2">
              Governance steps
            </p>
            <div className="space-y-2">
              <GovernanceStep
                step={1}
                label="Clinical review"
                detail="Is this item clinically valid and worth considering?"
                status={item.status === 'pending' ? 'current' : 'done'}
                actor={item.reviewedByName}
                completedAt={item.reviewedAt}
                notes={item.reviewerNotes}
              />
              <GovernanceStep
                step={2}
                label="Standardization"
                detail="Should this become part of the standard template?"
                status={
                  item.status !== 'approved' ? 'locked' :
                  item.promotionTarget ? 'done' : 'current'
                }
                destination={item.destinationName}
                target={item.promotionTarget}
              />
            </div>
          </div>

          {/* ── Review form (pending items only) ────────────────────── */}
          {isPending_item && canReview && (
            <div className="space-y-3">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                Your decision
              </p>

              {/* Decision selector */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setDecision('rejected')}
                  className={cn(
                    'flex flex-col items-center justify-center py-3 rounded-xl border-2 transition-all tap-target',
                    decision === 'rejected'
                      ? 'border-destructive/60 bg-destructive/10'
                      : 'border-border hover:bg-muted/40'
                  )}
                >
                  <X className={cn('w-5 h-5 mb-1', decision === 'rejected' ? 'text-destructive' : 'text-muted-foreground')} />
                  <span className={cn('text-sm font-semibold', decision === 'rejected' ? 'text-destructive' : 'text-foreground')}>
                    Reject
                  </span>
                  <span className="text-[10px] text-muted-foreground mt-0.5">Not clinically valid</span>
                </button>
                <button
                  onClick={() => setDecision('approved')}
                  className={cn(
                    'flex flex-col items-center justify-center py-3 rounded-xl border-2 transition-all tap-target',
                    decision === 'approved'
                      ? 'border-emerald-400/60 bg-emerald-50'
                      : 'border-border hover:bg-muted/40'
                  )}
                >
                  <CheckCircle2 className={cn('w-5 h-5 mb-1', decision === 'approved' ? 'text-emerald-600' : 'text-muted-foreground')} />
                  <span className={cn('text-sm font-semibold', decision === 'approved' ? 'text-emerald-700' : 'text-foreground')}>
                    Approve
                  </span>
                  <span className="text-[10px] text-muted-foreground mt-0.5">Move to Step 2</span>
                </button>
              </div>

              {/* Comment field */}
              <div>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <MessageSquare className="w-3 h-3 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">
                    Note <span className="text-muted-foreground/60">(optional)</span>
                  </span>
                </div>
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Clinical rationale, conditions, or context for this decision…"
                  rows={2}
                  maxLength={500}
                  className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-border bg-background resize-none outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              {error && (
                <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl text-sm"
                     style={{ background: 'hsl(var(--destructive-bg))', color: 'hsl(var(--destructive))' }}>
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </div>
          )}

          {/* ── Already reviewed — show the decision ───────────────── */}
          {!isPending_item && item.reviewerNotes && (
            <div className="px-3.5 py-3 rounded-xl bg-muted/50">
              <p className="text-xs text-muted-foreground mb-1">Reviewer note</p>
              <p className="text-sm italic">"{item.reviewerNotes}"</p>
            </div>
          )}

          {/* ── Approved + awaiting promotion ─────────────────────── */}
          {isApprovedReadyToPromote && canPromote && (
            <div className="px-3.5 py-3 rounded-xl border"
                 style={{ borderColor: 'hsl(var(--primary) / 0.2)', background: 'hsl(var(--primary) / 0.04)' }}>
              <div className="flex items-start gap-2 mb-3">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'hsl(var(--primary))' }} />
                <p className="text-xs text-muted-foreground">
                  Clinically approved. Specify which template should include this item and at what level.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-5 pb-6 pt-3 shrink-0 space-y-2"
             style={{ borderTop: '1px solid hsl(var(--border))' }}>
          {isPending_item && canReview && (
            <button
              onClick={handleSubmit}
              disabled={!decision || isPending}
              className="w-full py-3 rounded-xl text-sm font-semibold tap-target flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: 'hsl(var(--primary))', color: 'white' }}
            >
              {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              {isPending ? 'Saving…' : decision === 'approved' ? 'Approve suggestion' : decision === 'rejected' ? 'Reject suggestion' : 'Select a decision'}
            </button>
          )}
          {isApprovedReadyToPromote && canPromote && (
            <button
              onClick={onPromote}
              className="w-full py-3 rounded-xl text-sm font-semibold tap-target flex items-center justify-center gap-2"
              style={{ background: 'hsl(var(--primary))', color: 'white' }}
            >
              <ArrowUpCircle className="w-4 h-4" />
              Mark for template promotion
            </button>
          )}
          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-xl text-sm font-medium tap-target border border-border hover:bg-muted/30 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </>
  )
}

// ── Governance step indicator ─────────────────────────────────────────────────

function GovernanceStep({
  step, label, detail, status, actor, completedAt, notes, destination, target,
}: {
  step:        number
  label:       string
  detail:      string
  status:      'current' | 'done' | 'locked'
  actor?:      string | null
  completedAt?:string | null
  notes?:      string | null
  destination?: string | null
  target?:     string | null
}) {
  return (
    <div className={cn(
      'flex items-start gap-3 px-3 py-3 rounded-lg',
      status === 'current' ? 'bg-amber-50 border border-amber-200/60' :
      status === 'done'    ? 'bg-emerald-50 border border-emerald-200/60' :
      'bg-muted/30 border border-border opacity-50'
    )}>
      <div className={cn(
        'w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[10px] font-bold mt-0.5',
        status === 'done'    ? 'bg-emerald-500 text-white' :
        status === 'current' ? 'bg-amber-400 text-white' :
        'bg-muted text-muted-foreground'
      )}>
        {status === 'done' ? '✓' : step}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold">{label}</p>
        <p className="text-[11px] text-muted-foreground">{detail}</p>
        {status === 'done' && actor && (
          <p className="text-[11px] text-muted-foreground mt-1">
            {actor}{completedAt ? ` · ${formatRelative(completedAt)}` : ''}
          </p>
        )}
        {status === 'done' && notes && (
          <p className="text-[11px] italic mt-0.5">"{notes}"</p>
        )}
        {status === 'done' && destination && target && (
          <p className="text-[11px] font-medium mt-0.5" style={{ color: 'hsl(var(--primary))' }}>
            → {destination} ({target})
          </p>
        )}
      </div>
    </div>
  )
}

// ── Empty states ───────────────────────────────────────────────────────────────

function EmptyTabState({ tab }: { tab: Tab }) {
  const config = {
    pending:  { icon: <Clock className="w-6 h-6" />,         title: 'No pending items',  desc: 'All caught up. Suggestions logged during cases will appear here.' },
    approved: { icon: <CheckCircle2 className="w-6 h-6" />,  title: 'No approved items', desc: 'Approved suggestions move to Step 2 for standardization.' },
    rejected: { icon: <X className="w-6 h-6" />,             title: 'No rejected items', desc: 'Rejected suggestions are retained for the record.' },
  }[tab]

  return (
    <div className="flex flex-col items-center justify-center py-20 text-center bg-card rounded-xl border border-border">
      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4 text-muted-foreground">
        {config.icon}
      </div>
      <p className="text-sm font-medium">{config.title}</p>
      <p className="text-xs text-muted-foreground mt-1 max-w-xs">{config.desc}</p>
    </div>
  )
}

// ── Helpers ───────────────────────────────────────────────────────────────────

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
