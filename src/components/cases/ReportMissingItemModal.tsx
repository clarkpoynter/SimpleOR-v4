'use client'
// components/cases/ReportMissingItemModal.tsx
// OR-specific missing item modal.
//
// Design priorities:
//   - Stressful environment. Controls must be large, obvious, single-tap.
//   - Pre-populate the item list from expected step items so staff don't type.
//   - Urgency is the first decision — needed now vs noted for record.
//   - Source guess is fast multi-choice — tap, not text.
//   - Typing is last resort and short.
//   - The report links back to facility + case + step + upstream checklists.

import { useState, useTransition, useRef } from 'react'
import { X, AlertTriangle, Loader2, Search } from 'lucide-react'
import { fileMissingItemReport } from '@/actions/auth/serverActions'
import { cn } from '@/lib/utils'

export type ExpectedItem = {
  name:     string
  category: string
  quantity: number
}

type Props = {
  open:            boolean
  onClose:         () => void
  onSaved:         () => void
  caseId:          string
  workflowRunStepId?: string      // links report to the specific workflow step
  expectedItems:   ExpectedItem[] // pre-loaded from the current step's template items
}

const URGENCY_OPTIONS = [
  {
    id:      'now' as const,
    label:   'Needed now',
    detail:  'Case is waiting on this item',
    color:   { bg: '#FEF2F2', border: '#FECACA', text: '#991B1B', accent: '#DC2626' },
  },
  {
    id:      'soon' as const,
    label:   'Needed soon',
    detail:  'Will need it within the next step',
    color:   { bg: '#FFFBEB', border: '#FDE68A', text: '#92400E', accent: '#D97706' },
  },
  {
    id:      'noted' as const,
    label:   'Not used, but expected',
    detail:  'Log for the record — not blocking case',
    color:   { bg: 'hsl(var(--muted))', border: 'hsl(var(--border))', text: 'hsl(var(--muted-foreground))', accent: 'hsl(var(--muted-foreground))' },
  },
] as const

type Urgency = (typeof URGENCY_OPTIONS)[number]['id']

const SOURCE_OPTIONS = [
  { id: 'not_in_tray',       label: 'Not in tray'         },
  { id: 'not_on_cart',       label: 'Not on cart'         },
  { id: 'wrong_item',        label: 'Wrong item sent'     },
  { id: 'pref_mismatch',     label: 'Preference mismatch' },
  { id: 'unknown',           label: 'Unknown'             },
] as const

type Source = (typeof SOURCE_OPTIONS)[number]['id']

// Map source guess to the upstream stage — this determines the FK used in the report
const SOURCE_TO_STAGE: Record<Source, 'tray_prep' | 'case_cart' | 'in_room_workflow'> = {
  not_in_tray:    'tray_prep',
  not_on_cart:    'case_cart',
  wrong_item:     'in_room_workflow',
  pref_mismatch:  'in_room_workflow',
  unknown:        'in_room_workflow',
}

export function ReportMissingItemModal({ open, onClose, onSaved, caseId, workflowRunStepId, expectedItems }: Props) {
  const searchRef = useRef<HTMLInputElement>(null)

  const [itemName,    setItemName]    = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [urgency,     setUrgency]     = useState<Urgency | null>(null)
  const [source,      setSource]      = useState<Source | null>(null)
  const [causedDelay, setCausedDelay] = useState(false)
  const [note,        setNote]        = useState('')
  const [error,       setError]       = useState<string | null>(null)
  const [isPending,   startTransition] = useTransition()

  // Step 0: item selection (pick from list or type custom)
  // Step 1: urgency
  // Step 2: source + submit
  const [step, setStep] = useState<0 | 1 | 2>(0)

  const filteredItems = expectedItems.filter(i =>
    !searchQuery || i.name.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const selectedItem = expectedItems.find(i => i.name === itemName) ?? null
  const canProceed0 = itemName.trim().length > 0
  const canProceed1 = urgency !== null
  const canSubmit   = canProceed0 && canProceed1 && source !== null && !isPending

  function handleClose() {
    if (isPending) return
    setItemName(''); setSearchQuery(''); setUrgency(null); setSource(null)
    setCausedDelay(false); setNote(''); setError(null); setStep(0)
    onClose()
  }

  function handleSelectItem(name: string) {
    setItemName(name)
    setSearchQuery('')
    // Auto-advance to urgency step
    setTimeout(() => setStep(1), 80)
  }

  function handleSubmit() {
    if (!canSubmit) return
    setError(null)

    const urgencyLabel = URGENCY_OPTIONS.find(u => u.id === urgency)?.label
    const sourceLabel  = SOURCE_OPTIONS.find(s => s.id === source)?.label
    const noteText     = [
      `Urgency: ${urgencyLabel}`,
      `Source: ${sourceLabel}`,
      note.trim() ? note.trim() : null,
    ].filter(Boolean).join('. ')

    startTransition(async () => {
      const result = await fileMissingItemReport({
        caseId,
        discoveredAtStage:   SOURCE_TO_STAGE[source!],
        itemNameSnapshot:    itemName.trim(),
        itemCategorySnapshot:selectedItem?.category,
        quantityExpected:    selectedItem?.quantity,
        quantityFound:       0,
        causedDelay,
        clinicalImpactNotes: noteText,
        workflowRunStepId,
      })

      if (!result.success) {
        setError(result.error)
        return
      }

      onSaved()
      handleClose()
    })
  }

  if (!open) return null

  const currentUrgency = URGENCY_OPTIONS.find(u => u.id === urgency)

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" onClick={handleClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Report missing item"
        className="fixed z-50 inset-x-0 bottom-0 lg:inset-0 lg:flex lg:items-center lg:justify-center"
      >
        <div className="bg-card w-full lg:w-[520px] lg:rounded-xl rounded-t-2xl border border-border shadow-2xl"
             style={{ maxHeight: '90dvh', display: 'flex', flexDirection: 'column' }}>

          {/* Handle */}
          <div className="lg:hidden flex justify-center pt-3 pb-0 shrink-0">
            <div className="w-8 h-1 rounded-full bg-muted-foreground/25" />
          </div>

          {/* Header — changes per step */}
          <div className="flex items-start justify-between px-5 pt-4 pb-3 shrink-0"
               style={{ borderBottom: '1px solid hsl(var(--border))' }}>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                   style={{ background: 'hsl(var(--flagged-bg))' }}>
                <AlertTriangle className="w-4 h-4" style={{ color: 'hsl(var(--flagged))' }} />
              </div>
              <div>
                <p className="text-sm font-semibold">
                  {step === 0 ? 'What item is missing?' : step === 1 ? 'How urgent?' : 'Where did it go wrong?'}
                </p>
                {step > 0 && itemName && (
                  <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-[280px]">{itemName}</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3">
              {/* Step indicator dots */}
              <div className="flex items-center gap-1.5">
                {[0, 1, 2].map(s => (
                  <div key={s} className={cn('w-1.5 h-1.5 rounded-full transition-colors', s === step ? 'bg-foreground' : 'bg-muted')} />
                ))}
              </div>
              <button onClick={handleClose} disabled={isPending}
                      className="tap-target flex items-center justify-center text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Step content — scrollable */}
          <div className="flex-1 overflow-y-auto px-5 py-4">

            {/* ── STEP 0: Item selection ─────────────────────────────── */}
            {step === 0 && (
              <div className="space-y-4">
                {/* Search / filter expected items */}
                {expectedItems.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2.5">
                      Expected items on this step
                    </p>
                    <div className="relative mb-2">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                      <input
                        ref={searchRef}
                        type="search"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder="Filter items…"
                        className="w-full pl-8 pr-3 py-2 text-sm bg-muted/50 rounded-lg border border-border outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>
                    <div className="space-y-1.5">
                      {filteredItems.map(item => (
                        <button
                          key={item.name}
                          onClick={() => handleSelectItem(item.name)}
                          className={cn(
                            'w-full flex items-center justify-between px-4 py-3 rounded-xl border text-left tap-target transition-all',
                            itemName === item.name
                              ? 'border-primary bg-primary/5'
                              : 'border-border hover:bg-muted/40'
                          )}
                        >
                          <div>
                            <p className={cn('text-sm font-medium', itemName === item.name && 'text-primary')}>
                              {item.name}
                            </p>
                            <p className="text-xs text-muted-foreground capitalize mt-0.5">
                              {item.category} · Expected: {item.quantity}
                            </p>
                          </div>
                          {itemName === item.name && (
                            <div className="w-4 h-4 rounded-full bg-primary flex items-center justify-center shrink-0">
                              <div className="w-2 h-2 rounded-full bg-white" />
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Divider */}
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-px bg-border" />
                  <span className="text-xs text-muted-foreground">or type item name</span>
                  <div className="flex-1 h-px bg-border" />
                </div>

                {/* Custom item input */}
                <div>
                  <input
                    type="text"
                    value={itemName}
                    onChange={e => setItemName(e.target.value)}
                    placeholder="Item name…"
                    maxLength={200}
                    className="w-full px-4 py-3 text-sm rounded-xl border border-border bg-background outline-none focus:ring-2 focus:ring-ring tap-target"
                  />
                </div>
              </div>
            )}

            {/* ── STEP 1: Urgency ────────────────────────────────────── */}
            {step === 1 && (
              <div className="space-y-2.5">
                {URGENCY_OPTIONS.map(opt => (
                  <button
                    key={opt.id}
                    onClick={() => setUrgency(opt.id)}
                    className="w-full flex items-center gap-4 px-5 py-4 rounded-xl border-2 text-left tap-target transition-all"
                    style={{
                      background:   urgency === opt.id ? opt.color.bg : 'var(--card)',
                      borderColor:  urgency === opt.id ? opt.color.accent : 'hsl(var(--border))',
                    }}
                  >
                    {/* Urgency level indicator */}
                    <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                         style={{ background: urgency === opt.id ? opt.color.accent : 'hsl(var(--muted))' }}>
                      {opt.id === 'now' && (
                        <AlertTriangle className="w-5 h-5" style={{ color: urgency === opt.id ? 'white' : 'hsl(var(--muted-foreground))' }} />
                      )}
                      {opt.id === 'soon' && (
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"
                             strokeWidth={2} strokeLinecap="round" style={{ color: urgency === opt.id ? 'white' : 'hsl(var(--muted-foreground))' }}>
                          <circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>
                        </svg>
                      )}
                      {opt.id === 'noted' && (
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"
                             strokeWidth={2} strokeLinecap="round" style={{ color: urgency === opt.id ? 'white' : 'hsl(var(--muted-foreground))' }}>
                          <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                        </svg>
                      )}
                    </div>
                    <div>
                      <p className="text-base font-semibold" style={{ color: urgency === opt.id ? opt.color.text : 'hsl(var(--foreground))' }}>
                        {opt.label}
                      </p>
                      <p className="text-sm text-muted-foreground mt-0.5">{opt.detail}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* ── STEP 2: Source + submit ─────────────────────────────── */}
            {step === 2 && (
              <div className="space-y-4">
                {/* Source options — 2-column grid of tappable pills */}
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2.5">
                    Where did it go wrong?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {SOURCE_OPTIONS.map(opt => (
                      <button
                        key={opt.id}
                        onClick={() => setSource(opt.id)}
                        className={cn(
                          'flex items-center justify-center px-3 py-3 rounded-xl border text-sm font-medium tap-target transition-all text-center',
                          source === opt.id
                            ? 'border-foreground bg-foreground text-background'
                            : 'border-border bg-card text-foreground hover:bg-muted/40'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Did it cause a delay? */}
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2.5">
                    Did this cause a delay?
                  </p>
                  <div className="flex gap-2">
                    {[true, false].map(val => (
                      <button
                        key={String(val)}
                        onClick={() => setCausedDelay(val)}
                        className={cn(
                          'flex-1 py-2.5 rounded-xl border text-sm font-medium tap-target transition-all',
                          causedDelay === val
                            ? val
                              ? 'border-destructive/60 bg-destructive/10 text-destructive'
                              : 'border-foreground bg-foreground text-background'
                            : 'border-border bg-card text-foreground hover:bg-muted/40'
                        )}
                      >
                        {val ? 'Yes' : 'No'}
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
                    placeholder="Any extra context for the record…"
                    rows={2}
                    maxLength={500}
                    className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-border bg-background resize-none outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                {/* Summary card */}
                <div className="rounded-xl p-3.5 space-y-1.5"
                     style={{ background: 'hsl(var(--muted))', border: '1px solid hsl(var(--border))' }}>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Item</span>
                    <span className="font-medium truncate max-w-[200px]">{itemName}</span>
                  </div>
                  {urgency && (
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">Urgency</span>
                      <span className="font-medium" style={{ color: currentUrgency?.color.accent }}>
                        {currentUrgency?.label}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Caused delay</span>
                    <span className={cn('font-medium', causedDelay && 'text-destructive')}>{causedDelay ? 'Yes' : 'No'}</span>
                  </div>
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
          </div>

          {/* Footer */}
          <div className="px-5 pb-6 pt-3 flex gap-3 shrink-0"
               style={{ borderTop: '1px solid hsl(var(--border))' }}>
            {step > 0 && (
              <button
                onClick={() => setStep(s => (s - 1) as 0 | 1)}
                disabled={isPending}
                className="flex-none px-4 py-3 rounded-xl border border-border text-sm font-medium tap-target"
              >
                Back
              </button>
            )}
            {step === 0 && (
              <button
                onClick={handleClose}
                disabled={isPending}
                className="flex-none px-4 py-3 rounded-xl border border-border text-sm font-medium tap-target"
              >
                Cancel
              </button>
            )}

            {step < 2 ? (
              <button
                onClick={() => setStep(s => (s + 1) as 1 | 2)}
                disabled={(step === 0 && !canProceed0) || (step === 1 && !canProceed1)}
                className="flex-1 py-3 rounded-xl text-sm font-semibold tap-target disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: 'hsl(var(--flagged))', color: 'white' }}
              >
                Continue
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={!canSubmit}
                className="flex-1 py-3 rounded-xl text-sm font-semibold tap-target flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: 'hsl(var(--flagged))', color: 'white' }}
              >
                {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                {isPending ? 'Saving…' : 'Report missing item'}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
