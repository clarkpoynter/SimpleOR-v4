'use client'
// components/cases/AddExtraItemModal.tsx
// Cart staff and OR team can log extra items used during a case.
// This creates an extra_item_suggestion record + an approval_queue entry.
// It does NOT modify any template. The frequency field captures how
// often the user thinks this item should be included — this is the
// data the approval queue uses when admins decide whether to standardize.
//
// UX contract:
//   - Name field is mandatory, everything else is optional
//   - Autosuggest shows recent items from this facility (server-fetched, passed as prop)
//   - Frequency selection is tappable cards — no dropdown
//   - Category is optional because frontline staff often don't know the official category
//   - Three taps minimum to submit: name → frequency → confirm

import { useState, useTransition, useRef, useEffect } from 'react'
import { X, Plus, Loader2, ChevronDown } from 'lucide-react'
import { suggestExtraItem } from '@/actions/auth/serverActions'
import { cn } from '@/lib/utils'

export type RecentItem = {
  name:     string
  category: string
}

type Props = {
  open:                boolean
  onClose:             () => void
  onSaved:             (itemName: string) => void
  caseId:              string
  cartChecklistId?:    string
  workflowRunId?:      string   // set when logging extra item from the in-room workflow
  recentItems:         RecentItem[]
}

const CATEGORIES = [
  { id: 'supply',     label: 'Supply' },
  { id: 'suture',     label: 'Suture' },
  { id: 'implant',    label: 'Implant' },
  { id: 'instrument', label: 'Instrument' },
  { id: 'medication', label: 'Medication' },
  { id: 'equipment',  label: 'Equipment' },
  { id: 'other',      label: 'Other' },
] as const

type Category = (typeof CATEGORIES)[number]['id']

const FREQUENCY_OPTIONS = [
  {
    id:     'one_time' as const,
    label:  'One-time only',
    detail: 'Specific to this patient or situation',
  },
  {
    id:     'sometimes' as const,
    label:  'Happens sometimes',
    detail: 'Surgeon or case type dependent',
  },
  {
    id:     'always' as const,
    label:  'Should always be included',
    detail: 'Missing from the standard — suggest adding',
  },
]
type Frequency = (typeof FREQUENCY_OPTIONS)[number]['id']

export function AddExtraItemModal({ open, onClose, onSaved, caseId, cartChecklistId, workflowRunId, recentItems }: Props) {
  const nameRef = useRef<HTMLInputElement>(null)

  const [name,        setName]        = useState('')
  const [category,    setCategory]    = useState<Category | null>(null)
  const [quantity,    setQuantity]    = useState(1)
  const [frequency,   setFrequency]   = useState<Frequency | null>(null)
  const [note,        setNote]        = useState('')
  const [showCat,     setShowCat]     = useState(false)
  const [showSuggest, setShowSuggest] = useState(false)
  const [error,       setError]       = useState<string | null>(null)
  const [isPending,   startTransition] = useTransition()

  // Autosuggest filtering
  const suggestions = name.length > 1
    ? recentItems.filter(r =>
        r.name.toLowerCase().includes(name.toLowerCase()) &&
        r.name.toLowerCase() !== name.toLowerCase()
      ).slice(0, 5)
    : []

  useEffect(() => {
    if (open) setTimeout(() => nameRef.current?.focus(), 100)
  }, [open])

  function reset() {
    setName(''); setCategory(null); setQuantity(1)
    setFrequency(null); setNote(''); setShowCat(false)
    setShowSuggest(false); setError(null)
  }

  function handleClose() {
    if (isPending) return
    reset(); onClose()
  }

  function selectSuggestion(item: RecentItem) {
    setName(item.name)
    setCategory(item.category as Category)
    setShowSuggest(false)
    nameRef.current?.blur()
  }

  // Map frequency to reason_notes so the approval queue has context
  function frequencyNote(f: Frequency): string {
    const map: Record<Frequency, string> = {
      one_time:  'One-time use — specific to this patient/case.',
      sometimes: 'Used sometimes — surgeon or case dependent.',
      always:    'Should always be included — currently missing from standard.',
    }
    return map[f]
  }

  function handleSubmit() {
    if (!name.trim() || !frequency || isPending) return
    setError(null)

    startTransition(async () => {
      const result = await suggestExtraItem({
        caseId,
        notedAtStage:        workflowRunId ? 'in_room_workflow' : 'case_cart',
        itemName:            name.trim(),
        itemCategory:        category ?? 'other',
        quantityUsed:        quantity,
        reasonNotes:         [frequencyNote(frequency), note.trim()].filter(Boolean).join(' '),
        caseCartChecklistId: cartChecklistId,
        workflowRunId:       workflowRunId,
      })

      if (!result.success) {
        setError(result.error)
        return
      }

      onSaved(name.trim())
      reset()
      onClose()
    })
  }

  if (!open) return null

  const canSubmit = name.trim().length > 0 && frequency !== null && !isPending

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm" onClick={handleClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add extra item"
        className="fixed z-50 inset-x-0 bottom-0 lg:inset-0 lg:flex lg:items-center lg:justify-center"
      >
        <div className="bg-card w-full lg:w-[480px] lg:rounded-xl rounded-t-2xl border border-border shadow-xl"
             style={{ maxHeight: '92dvh', overflowY: 'auto' }}>

          {/* Handle */}
          <div className="lg:hidden flex justify-center pt-3 pb-1">
            <div className="w-8 h-1 rounded-full bg-muted-foreground/25" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between px-5 pt-4 pb-3"
               style={{ borderBottom: '1px solid hsl(var(--border))' }}>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                   style={{ background: 'hsl(var(--primary) / 0.1)' }}>
                <Plus className="w-4 h-4" style={{ color: 'hsl(var(--primary))' }} />
              </div>
              <p className="text-sm font-semibold">Add extra item</p>
            </div>
            <button onClick={handleClose} disabled={isPending}
                    className="tap-target flex items-center justify-center text-muted-foreground hover:text-foreground">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-5 py-4 space-y-5">
            {/* ITEM NAME — with autosuggest */}
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-2">
                Item name <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </label>
              <div className="relative">
                <input
                  ref={nameRef}
                  type="text"
                  value={name}
                  onChange={e => { setName(e.target.value); setShowSuggest(true) }}
                  onFocus={() => setShowSuggest(true)}
                  onBlur={() => setTimeout(() => setShowSuggest(false), 150)}
                  placeholder="e.g. Hemovac 400cc drain, Antibiotic spacer…"
                  maxLength={200}
                  className="w-full px-3.5 py-3 text-sm rounded-lg border border-border bg-background outline-none focus:ring-2 focus:ring-ring tap-target"
                />
                {/* Autosuggest dropdown */}
                {showSuggest && suggestions.length > 0 && (
                  <div className="absolute top-full left-0 right-0 z-10 mt-1 bg-card border border-border rounded-lg shadow-lg overflow-hidden">
                    {suggestions.map(s => (
                      <button
                        key={s.name}
                        onMouseDown={() => selectSuggestion(s)}
                        className="w-full flex items-center justify-between px-3.5 py-2.5 text-left hover:bg-muted/50 transition-colors tap-target"
                      >
                        <span className="text-sm truncate">{s.name}</span>
                        <span className="text-[10px] text-muted-foreground capitalize ml-2 shrink-0">{s.category}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* QUANTITY + CATEGORY row */}
            <div className="flex gap-3">
              {/* Quantity */}
              <div className="w-24">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-2">Qty</label>
                <div className="flex items-center border border-border rounded-lg overflow-hidden">
                  <button
                    onClick={() => setQuantity(q => Math.max(1, q - 1))}
                    className="w-9 h-10 flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors tap-target"
                  >
                    −
                  </button>
                  <span className="flex-1 text-center text-sm font-medium tabular-nums">{quantity}</span>
                  <button
                    onClick={() => setQuantity(q => q + 1)}
                    className="w-9 h-10 flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors tap-target"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Category */}
              <div className="flex-1">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-2">
                  Category <span className="font-normal normal-case text-muted-foreground">(optional)</span>
                </label>
                <div className="relative">
                  <button
                    onClick={() => setShowCat(v => !v)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-sm rounded-lg border border-border bg-background tap-target"
                  >
                    <span className={category ? 'text-foreground capitalize' : 'text-muted-foreground'}>
                      {category ?? 'Select category'}
                    </span>
                    <ChevronDown className={cn('w-4 h-4 text-muted-foreground transition-transform', showCat && 'rotate-180')} />
                  </button>
                  {showCat && (
                    <div className="absolute top-full left-0 right-0 z-10 mt-1 bg-card border border-border rounded-lg shadow-lg overflow-hidden">
                      {CATEGORIES.map(cat => (
                        <button
                          key={cat.id}
                          onClick={() => { setCategory(cat.id); setShowCat(false) }}
                          className={cn(
                            'w-full text-left px-3.5 py-2.5 text-sm tap-target hover:bg-muted/50 transition-colors',
                            category === cat.id ? 'text-primary font-medium' : 'text-foreground'
                          )}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* FREQUENCY — the key field for the approval queue */}
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-2">
                How often should this be included? <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </label>
              <div className="space-y-2">
                {FREQUENCY_OPTIONS.map(opt => (
                  <button
                    key={opt.id}
                    onClick={() => setFrequency(opt.id)}
                    className={cn(
                      'w-full flex items-start justify-between px-4 py-3 rounded-lg border text-left tap-target transition-all',
                      frequency === opt.id
                        ? 'border-primary bg-primary/5'
                        : 'border-border bg-card hover:bg-muted/40'
                    )}
                  >
                    <div>
                      <p className={cn('text-sm font-medium', frequency === opt.id ? 'text-primary' : 'text-foreground')}>
                        {opt.label}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">{opt.detail}</p>
                    </div>
                    <div className={cn(
                      'w-4 h-4 rounded-full border-2 shrink-0 mt-0.5 flex items-center justify-center transition-colors',
                      frequency === opt.id ? 'border-primary' : 'border-muted-foreground/40'
                    )}>
                      {frequency === opt.id && <div className="w-2 h-2 rounded-full bg-primary" />}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Note — optional, last */}
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-2">
                Note <span className="font-normal normal-case text-muted-foreground">(optional)</span>
              </label>
              <textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="Why was this needed? Any relevant context for review…"
                rows={2}
                maxLength={500}
                className="w-full text-sm px-3.5 py-2.5 rounded-lg border border-border bg-background resize-none outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            {/* Disclaimer */}
            <p className="text-[11px] text-muted-foreground leading-relaxed px-0.5">
              This item will be logged as a case-level suggestion and sent to your leads for review. It will not change any existing template.
            </p>

            {error && (
              <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg text-sm"
                   style={{ background: 'hsl(var(--destructive-bg))', color: 'hsl(var(--destructive))' }}>
                {error}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 pb-6 pt-2 flex gap-3" style={{ borderTop: '1px solid hsl(var(--border))' }}>
            <button
              onClick={handleClose}
              disabled={isPending}
              className="flex-none px-4 py-3 rounded-lg border border-border text-sm font-medium tap-target disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="flex-1 py-3 rounded-lg text-sm font-semibold tap-target flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: 'hsl(var(--primary))', color: 'white' }}
            >
              {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              {isPending ? 'Saving…' : 'Log extra item'}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
