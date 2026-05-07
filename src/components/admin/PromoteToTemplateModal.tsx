'use client'
// components/admin/PromoteToTemplateModal.tsx
// The modal that completes Step 2 of the approval chain: standardization.
// Only facility_admin and system_admin can see this. It maps an approved
// suggestion to a specific template and sets optional vs required.
// It calls promoteApprovedToTemplate — it does NOT publish a new version.
// Publishing is Step 3 and happens on the Templates page.
//
// Product rule enforced here:
//   - Promotion marks the destination template and target level
//   - The actual template item list doesn't change until an admin publishes
//     a new template version (Templates page)
//   - Historical execution records are NEVER touched

import { useState, useTransition } from 'react'
import { X, Loader2, AlertTriangle, ChevronDown } from 'lucide-react'
import { promoteApprovedToTemplate } from '@/actions/auth/serverActions'
import { cn } from '@/lib/utils'

export type TemplateOption = { id: string; name: string }

type Props = {
  open:           boolean
  onClose:        () => void
  onSaved:        () => void
  queueId:        string
  itemName:       string
  templates: {
    trays:     TemplateOption[]
    carts:     TemplateOption[]
    workflows: TemplateOption[]
  }
}

type DestType = 'tray' | 'cart' | 'workflow'
type PromotionTarget = 'optional' | 'required'

const DEST_SECTIONS = [
  { type: 'tray'     as DestType, label: 'Tray templates',          key: 'trays'     },
  { type: 'cart'     as DestType, label: 'Case cart templates',     key: 'carts'     },
  { type: 'workflow' as DestType, label: 'Workflow templates',      key: 'workflows' },
]

export function PromoteToTemplateModal({ open, onClose, onSaved, queueId, itemName, templates }: Props) {
  const [destType,   setDestType]   = useState<DestType | null>(null)
  const [destId,     setDestId]     = useState<string>('')
  const [target,     setTarget]     = useState<PromotionTarget | null>(null)
  const [adminNotes, setAdminNotes] = useState('')
  const [showDest,   setShowDest]   = useState(false)
  const [error,      setError]      = useState<string | null>(null)
  const [isPending,  startTransition] = useTransition()

  function handleClose() {
    if (isPending) return
    setDestType(null); setDestId(''); setTarget(null)
    setAdminNotes(''); setShowDest(false); setError(null)
    onClose()
  }

  const availableOptions = destType
    ? templates[DEST_SECTIONS.find(s => s.type === destType)!.key as keyof typeof templates]
    : []

  const selectedName = availableOptions.find(t => t.id === destId)?.name

  const canSubmit = destType !== null && destId !== '' && target !== null && !isPending

  function handleSubmit() {
    if (!canSubmit) return
    setError(null)

    startTransition(async () => {
      const payload: Record<string, unknown> = {
        queueId,
        promotionTarget:    target,
        adminNotes:         adminNotes.trim() || undefined,
      }
      if (destType === 'tray')     payload.promoteToTrayId            = destId
      if (destType === 'cart')     payload.promoteToCartTemplateId    = destId
      if (destType === 'workflow') payload.promoteToWorkflowTemplateId = destId

      const result = await promoteApprovedToTemplate(payload)
      if (!result.success) { setError(result.error); return }
      onSaved()
      handleClose()
    })
  }

  if (!open) return null

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" onClick={handleClose} />
      <div role="dialog" aria-modal="true" aria-label="Promote to template"
           className="fixed z-50 inset-x-0 bottom-0 lg:inset-0 lg:flex lg:items-center lg:justify-center">
        <div className="bg-card w-full lg:w-[500px] lg:rounded-xl rounded-t-2xl border border-border shadow-2xl"
             style={{ maxHeight: '90dvh', overflowY: 'auto' }}>

          <div className="lg:hidden flex justify-center pt-3 pb-1">
            <div className="w-8 h-1 rounded-full bg-muted-foreground/25" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between px-5 pt-4 pb-3"
               style={{ borderBottom: '1px solid hsl(var(--border))' }}>
            <div>
              <p className="text-sm font-semibold">Promote to template</p>
              <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-[300px]">{itemName}</p>
            </div>
            <button onClick={handleClose} disabled={isPending}
                    className="tap-target flex items-center justify-center text-muted-foreground hover:text-foreground">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-5 py-4 space-y-5">
            {/* Reminder banner */}
            <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-lg bg-muted/50 text-xs text-muted-foreground">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <p>This marks the item for inclusion in the next published version of the selected template. Historical execution records are not affected.</p>
            </div>

            {/* Template type picker */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2.5">Template type</p>
              <div className="grid grid-cols-3 gap-2">
                {DEST_SECTIONS.map(s => {
                  const count = templates[s.key as keyof typeof templates].length
                  if (count === 0) return null
                  return (
                    <button
                      key={s.type}
                      onClick={() => { setDestType(s.type); setDestId(''); setShowDest(false) }}
                      className={cn(
                        'flex flex-col items-center justify-center py-3 px-2 rounded-xl border text-center tap-target transition-all',
                        destType === s.type
                          ? 'border-primary bg-primary/5'
                          : 'border-border bg-card hover:bg-muted/40'
                      )}
                    >
                      <p className={cn('text-xs font-medium', destType === s.type ? 'text-primary' : 'text-foreground')}>
                        {s.label.replace(' templates', '')}
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{count} available</p>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Specific template picker */}
            {destType && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                  Select template <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                </p>
                <div className="relative">
                  <button
                    onClick={() => setShowDest(v => !v)}
                    className="w-full flex items-center justify-between px-3.5 py-3 text-sm rounded-xl border border-border bg-background tap-target"
                  >
                    <span className={destId ? 'text-foreground' : 'text-muted-foreground'}>
                      {selectedName ?? 'Choose a template…'}
                    </span>
                    <ChevronDown className={cn('w-4 h-4 text-muted-foreground transition-transform', showDest && 'rotate-180')} />
                  </button>
                  {showDest && (
                    <div className="absolute top-full left-0 right-0 z-10 mt-1 bg-card border border-border rounded-xl shadow-lg overflow-hidden max-h-48 overflow-y-auto">
                      {availableOptions.map(opt => (
                        <button
                          key={opt.id}
                          onClick={() => { setDestId(opt.id); setShowDest(false) }}
                          className={cn(
                            'w-full text-left px-4 py-3 text-sm tap-target hover:bg-muted/50 transition-colors',
                            destId === opt.id ? 'text-primary font-medium bg-primary/5' : 'text-foreground'
                          )}
                        >
                          {opt.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Promotion level */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2.5">
                Add as <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'optional' as const, label: 'Optional', detail: 'Available but not required' },
                  { id: 'required' as const, label: 'Required',  detail: 'Must be present for every case' },
                ]).map(opt => (
                  <button
                    key={opt.id}
                    onClick={() => setTarget(opt.id)}
                    className={cn(
                      'flex flex-col items-start px-4 py-3.5 rounded-xl border text-left tap-target transition-all',
                      target === opt.id ? 'border-primary bg-primary/5' : 'border-border bg-card hover:bg-muted/40'
                    )}
                  >
                    <p className={cn('text-sm font-semibold', target === opt.id ? 'text-primary' : 'text-foreground')}>
                      {opt.label}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">{opt.detail}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Admin notes */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                Standardization note <span className="font-normal normal-case text-muted-foreground">(optional)</span>
              </p>
              <textarea
                value={adminNotes}
                onChange={e => setAdminNotes(e.target.value)}
                placeholder="Why is this being standardized? Any conditions or exceptions?"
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

          {/* Footer */}
          <div className="px-5 pb-6 pt-2 flex gap-3" style={{ borderTop: '1px solid hsl(var(--border))' }}>
            <button onClick={handleClose} disabled={isPending}
                    className="flex-none px-4 py-3 rounded-xl border border-border text-sm font-medium tap-target disabled:opacity-50">
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="flex-1 py-3 rounded-xl text-sm font-semibold tap-target flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: 'hsl(var(--primary))', color: 'white' }}
            >
              {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              {isPending ? 'Saving…' : 'Mark for promotion'}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
