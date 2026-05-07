'use client'
// components/spd/MissingItemModal.tsx
// Bottom sheet for reporting a missing item during tray preparation.
// Called from TrayChecklistClient when the user marks an item as missing.
// Wired to fileMissingItemReport server action.
//
// Design: Sheet slides up from the bottom on mobile, centered dialog on desktop.
// Reason selection is large buttons — no dropdowns on a tablet/phone.

import { useState, useTransition } from 'react'
import { X, AlertTriangle, Loader2 } from 'lucide-react'
import { fileMissingItemReport } from '@/actions/auth/serverActions'
import { cn } from '@/lib/utils'

export type MissingItemPayload = {
  itemId:              string   // tray_checklist_item_id
  itemName:            string
  itemCategory:        string
  quantityExpected:    number
  caseId:              string | null   // null if tray not yet assigned to a case
}

type Props = {
  open:     boolean
  onClose:  () => void
  onSaved:  (itemId: string) => void    // called after successful save so checklist updates
  payload:  MissingItemPayload | null
}

const REASONS = [
  { id: 'not_sterilized', label: 'Not sterilized',  detail: 'Item present but not sterile' },
  { id: 'not_available',  label: 'Not available',   detail: 'Item not in SPD stock' },
  { id: 'lost',           label: 'Lost / missing',  detail: 'Cannot locate item' },
  { id: 'damaged',        label: 'Damaged',         detail: 'Item is unusable' },
  { id: 'other',          label: 'Other',           detail: 'Add a note below' },
] as const

type Reason = (typeof REASONS)[number]['id']

export function MissingItemModal({ open, onClose, onSaved, payload }: Props) {
  const [reason,    setReason]    = useState<Reason | null>(null)
  const [note,      setNote]      = useState('')
  const [error,     setError]     = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleClose() {
    if (isPending) return
    setReason(null)
    setNote('')
    setError(null)
    onClose()
  }

  function handleSubmit() {
    if (!payload || !reason) return
    setError(null)

    // If no case is assigned to this checklist, we still save the report but
    // without a case_id — the server action schema makes caseId optional.
    // For tray_prep stage, caseId may be null (tray created before case assignment).
    if (!payload.caseId) {
      // We cannot file a missing_item_report without a case_id due to the FK constraint.
      // In this case, the item is just marked missing on the checklist itself —
      // the completeTrayChecklist action will auto-generate the report at close time.
      onSaved(payload.itemId)
      handleClose()
      return
    }

    startTransition(async () => {
      const result = await fileMissingItemReport({
        caseId:               payload.caseId!,
        discoveredAtStage:    'tray_prep',
        itemNameSnapshot:     payload.itemName,
        itemCategorySnapshot: payload.itemCategory,
        quantityExpected:     payload.quantityExpected,
        quantityFound:        0,
        causedDelay:          false,
        clinicalImpactNotes:  note.trim() ? `Reason: ${REASONS.find(r => r.id === reason)?.label}. ${note.trim()}` : `Reason: ${REASONS.find(r => r.id === reason)?.label}`,
        trayChecklistItemId:  payload.itemId,
      })

      if (!result.success) {
        setError(result.error)
        return
      }

      onSaved(payload.itemId)
      handleClose()
    })
  }

  if (!open || !payload) return null

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm"
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* Sheet — slides up from bottom on mobile, centered on desktop */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Report missing item"
        className="fixed z-50 inset-x-0 bottom-0 lg:inset-0 lg:flex lg:items-center lg:justify-center"
      >
        <div className="bg-card w-full lg:w-[480px] lg:rounded-xl rounded-t-2xl border border-border shadow-xl"
             style={{ maxHeight: '92dvh', overflowY: 'auto' }}>

          {/* Handle bar — mobile only */}
          <div className="lg:hidden flex justify-center pt-3 pb-1">
            <div className="w-8 h-1 rounded-full bg-muted-foreground/25" />
          </div>

          {/* Header */}
          <div className="flex items-start justify-between px-5 pt-4 pb-3"
               style={{ borderBottom: '1px solid hsl(var(--border))' }}>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                   style={{ background: 'hsl(var(--flagged-bg))' }}>
                <AlertTriangle className="w-4 h-4" style={{ color: 'hsl(var(--flagged))' }} />
              </div>
              <div>
                <p className="text-sm font-semibold">Report missing item</p>
                <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-[240px]">
                  {payload.itemName}
                </p>
              </div>
            </div>
            <button
              onClick={handleClose}
              disabled={isPending}
              className="tap-target flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-5 py-4 space-y-4">
            {/* Reason selection — large tap targets, dominant UI */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
                Reason <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </p>
              <div className="space-y-2">
                {REASONS.map(r => (
                  <button
                    key={r.id}
                    onClick={() => setReason(r.id)}
                    className={cn(
                      'w-full flex items-center justify-between px-4 py-3 rounded-lg border text-left tap-target transition-all',
                      reason === r.id
                        ? 'border-primary bg-primary/5'
                        : 'border-border bg-card hover:bg-muted/40'
                    )}
                  >
                    <div>
                      <p className={cn(
                        'text-sm font-medium',
                        reason === r.id ? 'text-primary' : 'text-foreground'
                      )}>
                        {r.label}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">{r.detail}</p>
                    </div>
                    <div className={cn(
                      'w-4 h-4 rounded-full border-2 shrink-0 transition-colors',
                      reason === r.id
                        ? 'border-primary bg-primary'
                        : 'border-muted-foreground/40'
                    )}>
                      {reason === r.id && (
                        <div className="w-full h-full flex items-center justify-center">
                          <div className="w-1.5 h-1.5 rounded-full bg-white" />
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Optional note */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                Note <span className="font-normal normal-case text-muted-foreground">(optional)</span>
              </p>
              <textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="Additional context or location details…"
                maxLength={500}
                rows={3}
                className="w-full text-sm px-3.5 py-2.5 rounded-lg border border-border bg-card resize-none outline-none focus:ring-2 focus:ring-ring"
              />
              {note.length > 400 && (
                <p className="text-[10px] text-muted-foreground mt-1 text-right">
                  {500 - note.length} chars remaining
                </p>
              )}
            </div>

            {/* Error */}
            {error && (
              <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg bg-destructive/10 text-destructive text-sm">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 pb-6 pt-2 flex gap-3"
               style={{ borderTop: '1px solid hsl(var(--border))' }}>
            <button
              onClick={handleClose}
              disabled={isPending}
              className="flex-none px-4 py-3 rounded-lg border border-border text-sm font-medium tap-target disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={!reason || isPending}
              className="flex-1 py-3 rounded-lg text-sm font-semibold tap-target flex items-center justify-center gap-2 disabled:opacity-40"
              style={{ background: 'hsl(var(--flagged))', color: 'white' }}
            >
              {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              {isPending ? 'Saving…' : 'Report missing'}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
