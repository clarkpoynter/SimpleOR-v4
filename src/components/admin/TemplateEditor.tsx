'use client'
// components/admin/TemplateEditor.tsx
// The in-memory template editor.
//
// Version model:
//   - The published version is immutable. Nothing in the DB changes until publish.
//   - The editor loads the current version's items into local React state (the "draft").
//   - Admins add/remove/reorder items in state.
//   - Promoted suggestions appear as pre-loaded additions (visually distinct).
//   - Publish fires the server action which creates a NEW version row + items.
//   - The DB trigger demotes the old version's is_current flag.
//   - Historical execution records reference the old version ID — they are untouched.
//
// This means: the editor IS the draft. It lives entirely in client state.
// No draft rows in the DB. No optimistic saves. Publish is the only write.

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  Plus, Trash2, GripVertical, CheckCircle2, Loader2,
  AlertTriangle, Info, ChevronDown, ChevronUp, Sparkles,
} from 'lucide-react'
import { publishTrayTemplateVersion } from '@/actions/auth/serverActions'
import { publishCartTemplateVersion, publishWorkflowTemplateVersion } from '@/actions/admin/templateActions'
import { cn } from '@/lib/utils'

export type TemplateType = 'tray' | 'cart' | 'workflow'

export type DraftItem = {
  id:          string   // client-only UUID, not persisted until publish
  name:        string
  category:    string
  quantity:    number
  isRequired:  boolean
  position:    number
  notes:       string
  // Provenance — shown visually so admin knows where it came from
  source:      'existing' | 'promoted' | 'new'
  queueId?:    string   // set if source === 'promoted'
  promotionTarget?: 'optional' | 'required'
}

export type DraftStep = {
  id:          string
  name:        string
  description: string
  stepType:    'check' | 'count' | 'sign' | 'timeout'
  requiredRole:string
  position:    number
  isRequired:  boolean
  items:       DraftItem[]
}

type Props = {
  templateType:    TemplateType
  templateId:      string
  templateName:    string
  description:     string | null
  currentVersion:  number | null
  publishedAt:     string | null
  // Items for tray/cart, steps for workflow
  existingItems:   DraftItem[]      // from current version
  existingSteps:   DraftStep[]      // for workflow templates
  promotedItems:   DraftItem[]      // from approval_queue awaiting incorporation
  canEdit:         boolean
}

const CATEGORIES = [
  'instrument','implant','supply','suture','medication','equipment','other',
] as const

const STEP_TYPES = [
  { id: 'check', label: 'Check' },
  { id: 'count', label: 'Count' },
  { id: 'sign',  label: 'Sign off' },
] as const

const ROLES = [
  { id: '',                 label: 'Any role' },
  { id: 'scrub_tech',       label: 'Scrub Tech' },
  { id: 'circulating_nurse',label: 'Circulating Nurse' },
  { id: 'or_lead',          label: 'OR Lead' },
  { id: 'spd_staff',        label: 'SPD Staff' },
  { id: 'spd_lead',         label: 'SPD Lead' },
] as const

export function TemplateEditor(props: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  // Draft state — initialized from current version + promoted items
  const [draftItems, setDraftItems] = useState<DraftItem[]>(() => [
    ...props.existingItems,
    ...props.promotedItems,
  ])
  const [draftSteps, setDraftSteps] = useState<DraftStep[]>(() => props.existingSteps)

  // UI state
  const [publishNotes, setPublishNotes] = useState('')
  const [publishError, setPublishError] = useState<string | null>(null)
  const [publishResult, setPublishResult] = useState<{ version: number } | null>(null)
  const [showPublishPanel, setShowPublishPanel] = useState(false)
  const [expandedStepId, setExpandedStepId] = useState<string | null>(props.existingSteps[0]?.id ?? null)

  // Track what's changed
  const hasChanges = props.templateType === 'workflow'
    ? JSON.stringify(draftSteps) !== JSON.stringify(props.existingSteps)
    : JSON.stringify(draftItems.map(i => ({...i, id: ''})) ) !== JSON.stringify([...props.existingItems, ...props.promotedItems].map(i => ({...i, id: ''})))

  const promotedQueueIds = draftItems
    .filter(i => i.source === 'promoted' && i.queueId)
    .map(i => i.queueId!)

  // ── Item operations ────────────────────────────────────────────────────────
  function addItem() {
    const pos = draftItems.length
    setDraftItems(prev => [...prev, {
      id: crypto.randomUUID(), name: '', category: 'supply', quantity: 1,
      isRequired: true, position: pos, notes: '', source: 'new',
    }])
  }

  function updateItem(id: string, patch: Partial<DraftItem>) {
    setDraftItems(prev => prev.map(i => i.id === id ? { ...i, ...patch } : i))
  }

  function removeItem(id: string) {
    setDraftItems(prev => {
      const filtered = prev.filter(i => i.id !== id)
      return filtered.map((i, idx) => ({ ...i, position: idx }))
    })
  }

  function moveItem(id: string, direction: 'up' | 'down') {
    setDraftItems(prev => {
      const idx = prev.findIndex(i => i.id === id)
      if (idx < 0) return prev
      const next = [...prev]
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1
      if (swapIdx < 0 || swapIdx >= next.length) return prev
      ;[next[idx], next[swapIdx]] = [next[swapIdx], next[idx]]
      return next.map((i, p) => ({ ...i, position: p }))
    })
  }

  // ── Step operations (workflow) ─────────────────────────────────────────────
  function addStep() {
    const pos = draftSteps.length
    const id  = crypto.randomUUID()
    setDraftSteps(prev => [...prev, {
      id, name: '', description: '', stepType: 'check',
      requiredRole: '', position: pos, isRequired: true, items: [],
    }])
    setExpandedStepId(id)
  }

  function updateStep(id: string, patch: Partial<DraftStep>) {
    setDraftSteps(prev => prev.map(s => s.id === id ? { ...s, ...patch } : s))
  }

  function removeStep(id: string) {
    setDraftSteps(prev => prev.filter(s => s.id !== id).map((s, p) => ({ ...s, position: p })))
  }

  function addStepItem(stepId: string) {
    setDraftSteps(prev => prev.map(s => {
      if (s.id !== stepId) return s
      return { ...s, items: [...s.items, {
        id: crypto.randomUUID(), name: '', category: 'supply', quantity: 1,
        isRequired: true, position: s.items.length, notes: '', source: 'new' as const,
      }]}
    }))
  }

  function updateStepItem(stepId: string, itemId: string, patch: Partial<DraftItem>) {
    setDraftSteps(prev => prev.map(s => {
      if (s.id !== stepId) return s
      return { ...s, items: s.items.map(i => i.id === itemId ? { ...i, ...patch } : i) }
    }))
  }

  function removeStepItem(stepId: string, itemId: string) {
    setDraftSteps(prev => prev.map(s => {
      if (s.id !== stepId) return s
      return { ...s, items: s.items.filter(i => i.id !== itemId) }
    }))
  }

  // ── Publish ────────────────────────────────────────────────────────────────
  async function handlePublish() {
    setPublishError(null)

    // Validate: all items must have names
    if (props.templateType !== 'workflow') {
      const unnamed = draftItems.filter(i => !i.name.trim())
      if (unnamed.length > 0) {
        setPublishError(`${unnamed.length} item(s) have no name. All items must be named before publishing.`)
        return
      }
      if (draftItems.length === 0) {
        setPublishError('Templates must have at least one item.')
        return
      }
    } else {
      const unnamedSteps = draftSteps.filter(s => !s.name.trim())
      if (unnamedSteps.length > 0) {
        setPublishError(`${unnamedSteps.length} step(s) have no name. All steps must be named.`)
        return
      }
    }

    startTransition(async () => {
      let result: { success: boolean; data?: { versionNumber: number }; error?: string }

      if (props.templateType === 'tray') {
        result = await publishTrayTemplateVersion({
          trayId:               props.templateId,
          notes:                publishNotes.trim() || undefined,
          incorporatedQueueIds: promotedQueueIds.length ? promotedQueueIds : undefined,
          items:                draftItems.map((item, idx) => ({
            name:       item.name,
            category:   item.category as any,
            quantity:   item.quantity,
            isRequired: item.isRequired,
            position:   idx,
            notes:      item.notes || undefined,
          })),
        })
      } else if (props.templateType === 'cart') {
        result = await publishCartTemplateVersion({
          cartTemplateId:       props.templateId,
          notes:                publishNotes.trim() || undefined,
          incorporatedQueueIds: promotedQueueIds.length ? promotedQueueIds : undefined,
          items:                draftItems.map((item, idx) => ({
            name:       item.name,
            category:   item.category as any,
            quantity:   item.quantity,
            isRequired: item.isRequired,
            position:   idx,
            notes:      item.notes || undefined,
          })),
        })
      } else {
        result = await publishWorkflowTemplateVersion({
          workflowTemplateId:   props.templateId,
          notes:                publishNotes.trim() || undefined,
          incorporatedQueueIds: promotedQueueIds.length ? promotedQueueIds : undefined,
          steps:                draftSteps.map((step, sIdx) => ({
            name:        step.name,
            description: step.description || undefined,
            stepType:    step.stepType,
            requiredRole:step.requiredRole || null,
            position:    sIdx,
            isRequired:  step.isRequired,
            items:       step.items.map((item, iIdx) => ({
              name:       item.name,
              category:   item.category as any,
              quantity:   item.quantity,
              isRequired: item.isRequired,
              position:   iIdx,
              notes:      item.notes || undefined,
            })),
          })),
        })
      }

      if (!result.success) {
        setPublishError(result.error ?? 'Publish failed')
        return
      }

      setPublishResult({ version: result.data!.versionNumber })
      setShowPublishPanel(false)
      setTimeout(() => router.refresh(), 600)
    })
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  const isWorkflow = props.templateType === 'workflow'

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* Template header */}
      <div className="px-4 lg:px-6 pt-4">
        <div className="bg-card rounded-xl border border-border p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className={cn(
                  'text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded',
                  props.templateType === 'tray'     && 'bg-teal-50 text-teal-700',
                  props.templateType === 'cart'     && 'bg-blue-50 text-blue-700',
                  props.templateType === 'workflow' && 'bg-purple-50 text-purple-700',
                )}>
                  {props.templateType === 'tray' ? 'Tray' : props.templateType === 'cart' ? 'Case Cart' : 'Workflow'}
                </span>
                {props.currentVersion && (
                  <span className="text-xs text-muted-foreground">v{props.currentVersion} · current</span>
                )}
              </div>
              <h1 className="text-lg font-semibold">{props.templateName}</h1>
              {props.description && <p className="text-xs text-muted-foreground mt-0.5">{props.description}</p>}
            </div>
            {props.publishedAt && (
              <div className="text-right shrink-0">
                <p className="text-[10px] text-muted-foreground">Last published</p>
                <p className="text-xs font-medium">{formatDate(props.publishedAt)}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Version model info */}
      <div className="px-4 lg:px-6">
        <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg bg-muted/50 text-xs text-muted-foreground">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <p>
            You're editing a draft in your browser. Nothing changes in the system until you publish.
            Publishing creates <strong className="text-foreground">v{(props.currentVersion ?? 0) + 1}</strong> — 
            the new standard for all future cases. Past execution records are not affected.
          </p>
        </div>
      </div>

      {/* Promoted suggestions banner */}
      {props.promotedItems.length > 0 && (
        <div className="px-4 lg:px-6">
          <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl border"
               style={{ background: 'hsl(var(--primary) / 0.04)', borderColor: 'hsl(var(--primary) / 0.2)' }}>
            <Sparkles className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'hsl(var(--primary))' }} />
            <div>
              <p className="text-sm font-medium" style={{ color: 'hsl(var(--primary))' }}>
                {props.promotedItems.length} promoted suggestion{props.promotedItems.length !== 1 ? 's' : ''} pre-loaded
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                These items were approved and marked for this template. Review and keep or remove before publishing.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── Item editor (tray / cart) ────────────────────────────────── */}
      {!isWorkflow && (
        <div className="px-4 lg:px-6">
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3"
                 style={{ borderBottom: '1px solid hsl(var(--border))' }}>
              <h2 className="text-sm font-semibold">Items ({draftItems.length})</h2>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span>{draftItems.filter(i => i.isRequired).length} required</span>
                <span>{draftItems.filter(i => !i.isRequired).length} optional</span>
              </div>
            </div>

            {draftItems.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                No items yet. Add items below.
              </div>
            ) : (
              <ul>
                {draftItems.map((item, idx) => (
                  <ItemEditorRow
                    key={item.id}
                    item={item}
                    index={idx}
                    isFirst={idx === 0}
                    isLast={idx === draftItems.length - 1}
                    canEdit={props.canEdit}
                    onChange={patch => updateItem(item.id, patch)}
                    onRemove={() => removeItem(item.id)}
                    onMove={dir => moveItem(item.id, dir)}
                  />
                ))}
              </ul>
            )}

            {props.canEdit && (
              <div className="px-4 py-3" style={{ borderTop: '1px solid hsl(var(--border))' }}>
                <button
                  onClick={addItem}
                  className="flex items-center gap-2 text-sm font-medium tap-target"
                  style={{ color: 'hsl(var(--primary))' }}
                >
                  <Plus className="w-4 h-4" />
                  Add item
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Step editor (workflow) ───────────────────────────────────── */}
      {isWorkflow && (
        <div className="px-4 lg:px-6 space-y-2">
          {draftSteps.map((step, idx) => (
            <StepEditorCard
              key={step.id}
              step={step}
              index={idx}
              isExpanded={expandedStepId === step.id}
              canEdit={props.canEdit}
              onToggle={() => setExpandedStepId(v => v === step.id ? null : step.id)}
              onChange={patch => updateStep(step.id, patch)}
              onRemove={() => removeStep(step.id)}
              onAddItem={() => addStepItem(step.id)}
              onUpdateItem={(itemId, patch) => updateStepItem(step.id, itemId, patch)}
              onRemoveItem={itemId => removeStepItem(step.id, itemId)}
            />
          ))}

          {props.canEdit && (
            <button
              onClick={addStep}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed border-border text-sm font-medium text-muted-foreground hover:text-foreground hover:border-foreground/20 transition-colors tap-target"
            >
              <Plus className="w-4 h-4" />
              Add step
            </button>
          )}
        </div>
      )}

      {/* ── Publish panel ───────────────────────────────────────────── */}
      {props.canEdit && (
        <div className="px-4 lg:px-6">
          {publishResult && (
            <div className="flex items-center gap-3 px-4 py-3.5 rounded-xl mb-3"
                 style={{ background: 'hsl(var(--success-bg))', border: '1px solid hsl(var(--success) / 0.3)' }}>
              <CheckCircle2 className="w-5 h-5" style={{ color: 'hsl(var(--success))' }} />
              <div>
                <p className="text-sm font-semibold" style={{ color: 'hsl(var(--success))' }}>
                  Version {publishResult.version} published
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Now the active standard for all new cases. Past records unchanged.
                </p>
              </div>
            </div>
          )}

          {!publishResult && (
            <div className="bg-card rounded-xl border border-border overflow-hidden">
              <button
                onClick={() => setShowPublishPanel(v => !v)}
                className="w-full flex items-center justify-between px-4 py-3.5 text-left hover:bg-muted/20 transition-colors tap-target"
                style={{ borderBottom: showPublishPanel ? '1px solid hsl(var(--border))' : 'none' }}
              >
                <div>
                  <p className="text-sm font-semibold">
                    Publish as version {(props.currentVersion ?? 0) + 1}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {hasChanges ? 'You have unsaved changes.' : 'No changes from current version.'}
                    {' '}{promotedQueueIds.length > 0 && `Incorporates ${promotedQueueIds.length} promoted suggestion${promotedQueueIds.length !== 1 ? 's' : ''}.`}
                  </p>
                </div>
                {showPublishPanel
                  ? <ChevronUp className="w-4 h-4 text-muted-foreground" />
                  : <ChevronDown className="w-4 h-4 text-muted-foreground" />
                }
              </button>

              {showPublishPanel && (
                <div className="px-4 py-4 space-y-4">
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                      Version notes <span className="font-normal normal-case text-muted-foreground">(optional)</span>
                    </p>
                    <textarea
                      value={publishNotes}
                      onChange={e => setPublishNotes(e.target.value)}
                      placeholder="What changed? Why? Any surgeon-specific notes?"
                      rows={2}
                      maxLength={500}
                      className="w-full text-sm px-3.5 py-2.5 rounded-lg border border-border bg-background resize-none outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>

                  {publishError && (
                    <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg text-sm"
                         style={{ background: 'hsl(var(--destructive-bg))', color: 'hsl(var(--destructive))' }}>
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <p>{publishError}</p>
                    </div>
                  )}

                  <button
                    onClick={handlePublish}
                    disabled={isPending}
                    className="w-full py-3.5 rounded-xl text-sm font-semibold tap-target flex items-center justify-center gap-2 disabled:opacity-50"
                    style={{ background: 'hsl(var(--primary))', color: 'white' }}
                  >
                    {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                    {isPending ? 'Publishing…' : `Publish v${(props.currentVersion ?? 0) + 1}`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Item editor row ─────────────────────────────────────────────────────────

function ItemEditorRow({
  item, index, isFirst, isLast, canEdit, onChange, onRemove, onMove,
}: {
  item:    DraftItem
  index:   number
  isFirst: boolean
  isLast:  boolean
  canEdit: boolean
  onChange:(p: Partial<DraftItem>) => void
  onRemove:() => void
  onMove:  (d: 'up'|'down') => void
}) {
  const sourceConfig = {
    promoted: { label: 'Promoted suggestion', dot: 'bg-primary', text: 'text-primary' },
    new:      { label: 'New',                 dot: 'bg-emerald-400', text: 'text-emerald-600' },
    existing: { label: null, dot: '', text: '' },
  }[item.source]

  return (
    <li className="border-t border-border first:border-t-0">
      <div className="flex items-start gap-2 px-3 py-3.5">
        {/* Drag handle placeholder */}
        <div className="flex flex-col gap-0.5 pt-3 shrink-0">
          <button onClick={() => onMove('up')} disabled={isFirst || !canEdit}
                  className="w-5 h-5 flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-20 tap-target">
            <ChevronUp className="w-3 h-3" />
          </button>
          <button onClick={() => onMove('down')} disabled={isLast || !canEdit}
                  className="w-5 h-5 flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-20 tap-target">
            <ChevronDown className="w-3 h-3" />
          </button>
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          {/* Source provenance badge */}
          {sourceConfig.label && (
            <div className="flex items-center gap-1.5">
              <span className={cn('w-1.5 h-1.5 rounded-full', sourceConfig.dot)} />
              <span className={cn('text-[10px] font-semibold', sourceConfig.text)}>
                {sourceConfig.label}
                {item.promotionTarget && ` · Suggested as ${item.promotionTarget}`}
              </span>
            </div>
          )}

          {/* Row 1: name + category */}
          <div className="flex gap-2">
            <input
              type="text"
              value={item.name}
              onChange={e => onChange({ name: e.target.value })}
              disabled={!canEdit}
              placeholder="Item name"
              className={cn(
                'flex-1 min-w-0 text-sm px-3 py-2 rounded-lg border border-border bg-background outline-none focus:ring-2 focus:ring-ring tap-target',
                !canEdit && 'opacity-60'
              )}
            />
            <select
              value={item.category}
              onChange={e => onChange({ category: e.target.value })}
              disabled={!canEdit}
              className="text-xs px-2 py-2 rounded-lg border border-border bg-background outline-none tap-target"
            >
              {CATEGORIES.map(c => (
                <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>
              ))}
            </select>
          </div>

          {/* Row 2: qty + required toggle */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground">Qty</span>
              <div className="flex items-center border border-border rounded-lg overflow-hidden">
                <button onClick={() => onChange({ quantity: Math.max(1, item.quantity - 1) })}
                        disabled={!canEdit}
                        className="w-7 h-7 flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors disabled:opacity-40 tap-target text-sm">
                  −
                </button>
                <span className="w-8 text-center text-sm font-medium tabular-nums">{item.quantity}</span>
                <button onClick={() => onChange({ quantity: item.quantity + 1 })}
                        disabled={!canEdit}
                        className="w-7 h-7 flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors disabled:opacity-40 tap-target text-sm">
                  +
                </button>
              </div>
            </div>

            {/* Required toggle */}
            <button
              onClick={() => canEdit && onChange({ isRequired: !item.isRequired })}
              className={cn(
                'flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border tap-target transition-colors',
                item.isRequired
                  ? 'border-foreground/20 bg-foreground text-background'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              )}
            >
              {item.isRequired ? 'Required' : 'Optional'}
            </button>

            {/* Remove */}
            {canEdit && (
              <button onClick={onRemove}
                      className="ml-auto w-7 h-7 flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors tap-target">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Notes — collapsed by default */}
          {(item.notes || canEdit) && (
            <input
              type="text"
              value={item.notes}
              onChange={e => onChange({ notes: e.target.value })}
              disabled={!canEdit}
              placeholder="Notes (optional)"
              className="w-full text-xs px-3 py-1.5 rounded-md border border-border bg-background/50 outline-none focus:ring-1 focus:ring-ring text-muted-foreground"
            />
          )}
        </div>
      </div>
    </li>
  )
}

// ── Step editor card (workflow) ─────────────────────────────────────────────

function StepEditorCard({
  step, index, isExpanded, canEdit,
  onToggle, onChange, onRemove, onAddItem, onUpdateItem, onRemoveItem,
}: {
  step:          DraftStep
  index:         number
  isExpanded:    boolean
  canEdit:       boolean
  onToggle:      () => void
  onChange:      (p: Partial<DraftStep>) => void
  onRemove:      () => void
  onAddItem:     () => void
  onUpdateItem:  (id: string, p: Partial<DraftItem>) => void
  onRemoveItem:  (id: string) => void
}) {
  return (
    <div className={cn(
      'bg-card rounded-xl border border-border overflow-hidden',
      isExpanded && 'ring-1 ring-primary/30',
    )}>
      {/* Step header */}
      <div className="flex items-center gap-3 px-4 py-3.5 cursor-pointer hover:bg-muted/20 transition-colors"
           onClick={onToggle}
           style={isExpanded ? { borderBottom: '1px solid hsl(var(--border))' } : {}}>
        <div className="flex items-center justify-center w-6 h-6 rounded-full bg-muted shrink-0">
          <span className="text-[10px] font-semibold text-muted-foreground">{index + 1}</span>
        </div>
        <div className="flex-1 min-w-0">
          {isExpanded ? (
            <input
              type="text"
              value={step.name}
              onChange={e => { e.stopPropagation(); onChange({ name: e.target.value }) }}
              onClick={e => e.stopPropagation()}
              disabled={!canEdit}
              placeholder="Step name"
              className="w-full text-sm font-medium bg-transparent border-b border-border outline-none pb-0.5"
            />
          ) : (
            <p className={cn('text-sm font-medium', !step.name && 'text-muted-foreground italic')}>
              {step.name || 'Unnamed step'}
            </p>
          )}
          {!isExpanded && (
            <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
              <span className="capitalize">{step.stepType}</span>
              {step.requiredRole && <><span>·</span><span>{step.requiredRole.replace(/_/g, ' ')}</span></>}
              {step.items.length > 0 && <><span>·</span><span>{step.items.length} item{step.items.length !== 1 ? 's' : ''}</span></>}
              {!step.isRequired && <span className="text-amber-500">· Optional</span>}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          {canEdit && !isExpanded && (
            <button onClick={e => { e.stopPropagation(); onRemove() }}
                    className="w-7 h-7 flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors tap-target">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          {isExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </div>
      </div>

      {/* Step detail */}
      {isExpanded && (
        <div className="px-4 pb-4 space-y-3 pt-3">
          {/* Type + role row */}
          <div className="flex gap-2">
            <div className="flex-1">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">Type</p>
              <div className="flex gap-1.5">
                {STEP_TYPES.map(t => (
                  <button key={t.id} onClick={() => onChange({ stepType: t.id as any })}
                          disabled={!canEdit}
                          className={cn(
                            'flex-1 py-1.5 rounded-lg text-xs font-medium border tap-target transition-colors',
                            step.stepType === t.id
                              ? 'border-foreground bg-foreground text-background'
                              : 'border-border text-muted-foreground hover:text-foreground'
                          )}>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">Required role</p>
              <select value={step.requiredRole} onChange={e => onChange({ requiredRole: e.target.value })}
                      disabled={!canEdit}
                      className="w-full text-xs px-2.5 py-2 rounded-lg border border-border bg-background outline-none tap-target">
                {ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </div>
          </div>

          {/* Required toggle */}
          <div className="flex items-center gap-2">
            <button onClick={() => canEdit && onChange({ isRequired: !step.isRequired })}
                    className={cn(
                      'text-xs px-2.5 py-1.5 rounded-lg border tap-target transition-colors',
                      step.isRequired ? 'border-foreground/20 bg-foreground text-background' : 'border-border text-muted-foreground'
                    )}>
              {step.isRequired ? 'Required step' : 'Optional step'}
            </button>
            {canEdit && (
              <button onClick={onRemove}
                      className="ml-auto flex items-center gap-1.5 text-xs text-destructive hover:underline tap-target">
                <Trash2 className="w-3 h-3" />
                Remove step
              </button>
            )}
          </div>

          {/* Step items */}
          {step.items.length > 0 && (
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">
                Expected items at this step
              </p>
              <div className="space-y-1.5">
                {step.items.map(item => (
                  <div key={item.id} className="flex items-center gap-2 px-3 py-2 bg-muted/40 rounded-lg">
                    <input type="text" value={item.name} onChange={e => onUpdateItem(item.id, { name: e.target.value })}
                           disabled={!canEdit} placeholder="Item name"
                           className="flex-1 min-w-0 text-xs bg-transparent border-none outline-none" />
                    <select value={item.category} onChange={e => onUpdateItem(item.id, { category: e.target.value })}
                            disabled={!canEdit}
                            className="text-[10px] px-1.5 py-1 rounded border border-border bg-background">
                      {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <span className="text-[10px] text-muted-foreground tabular-nums">×{item.quantity}</span>
                    {canEdit && (
                      <button onClick={() => onRemoveItem(item.id)}
                              className="text-muted-foreground hover:text-destructive tap-target">
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {canEdit && (
            <button onClick={onAddItem}
                    className="flex items-center gap-1.5 text-xs font-medium tap-target"
                    style={{ color: 'hsl(var(--primary))' }}>
              <Plus className="w-3.5 h-3.5" />
              Add expected item to this step
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
