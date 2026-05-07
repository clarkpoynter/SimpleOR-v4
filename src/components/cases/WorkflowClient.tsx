'use client'
// components/cases/WorkflowClient.tsx
// The in-room workflow execution surface — the truth layer.
//
// Design decisions:
//   - Current step is visually prominent — large, impossible to miss
//   - Completed steps collapse to a slim row to reduce scrolling noise
//   - Count steps show an inline numeric input — no separate modal
//   - Sign steps require the correct role (enforced by action + shown in UI)
//   - "Report missing item" and "Add extra item" are always accessible via
//     a persistent bottom bar — not buried in menus
//   - Closing the run is a deliberate multi-confirm action (not a single tap)

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  CheckCircle2, Circle, Lock, Loader2, AlertTriangle,
  Plus, Flag, ChevronDown, FlaskConical, ShoppingCart,
} from 'lucide-react'
import { completeWorkflowStep, completeWorkflowRun } from '@/actions/auth/serverActions'
import { createWorkflowRun } from '@/actions/cases/workflowActions'
import { ReportMissingItemModal, type ExpectedItem } from './ReportMissingItemModal'
import { AddExtraItemModal, type RecentItem } from './AddExtraItemModal'
import { cn } from '@/lib/utils'
import Link from 'next/link'

export type WorkflowStep = {
  id:                    string
  name_snapshot:         string
  step_type_snapshot:    string
  required_role_snapshot:string | null
  position_snapshot:     number
  is_required_snapshot:  boolean
  is_completed:          boolean
  completed_at:          string | null
  numeric_value:         number | null
  notes:                 string | null
  // Joined from the template — items expected at this step
  expectedItems:         ExpectedItem[]
}

type UpstreamChecklist = {
  id:     string
  name:   string
  status: string
}

type Props = {
  // Run info
  runId:            string | null     // null = no run started yet
  runStatus:        string
  templateName:     string
  steps:            WorkflowStep[]
  // Case info
  caseId:           string
  caseName:         string
  orRoom:           string
  surgeonName:      string | null
  scheduledAt:      string
  caseStatus:       string
  // Available workflow templates (for start-run picker)
  availableTemplates: { id: string; name: string }[]
  // Upstream state
  trayChecklists:   UpstreamChecklist[]
  cartChecklists:   UpstreamChecklist[]
  openReportCount:  number
  // User
  userRole:         string
  canCreateRun:     boolean
  canCompleteRun:   boolean
  canSuggestExtra:  boolean
  // Autosuggest
  recentItems:      RecentItem[]
}

type StepState = {
  is_completed:  boolean
  numeric_value: number | null
  pending:       boolean
  error:         string | null
}

export function WorkflowClient(props: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  // Step states — initialized from props
  const [stepStates, setStepStates] = useState<Record<string, StepState>>(() => {
    const map: Record<string, StepState> = {}
    props.steps.forEach(s => {
      map[s.id] = { is_completed: s.is_completed, numeric_value: s.numeric_value, pending: false, error: null }
    })
    return map
  })

  // Active count input (for count-type steps)
  const [countInputs, setCountInputs] = useState<Record<string, string>>({})
  // Which step is "expanded" to show full detail + CTA
  const [expandedStep, setExpandedStep] = useState<string | null>(() => {
    // Auto-expand the first incomplete required step
    return props.steps.find(s => !s.is_completed && s.is_required_snapshot)?.id ?? null
  })

  // Modal states
  const [missingModal, setMissingModal] = useState<{
    stepId?: string
    items: ExpectedItem[]
  } | null>(null)
  const [showExtraModal, setShowExtraModal] = useState(false)

  // Close run confirmation flow
  const [closeConfirm,   setCloseConfirm]   = useState(false)
  const [closeError,     setCloseError]     = useState<string | null>(null)
  const [closeResult,    setCloseResult]    = useState<{ status: string; openReports: number } | null>(null)
  const [isClosing,      setIsClosing]      = useState(false)

  // Start run state
  const [isStarting,        setIsStarting]        = useState(false)
  const [startError,        setStartError]        = useState<string | null>(null)
  const [selectedTemplateId,setSelectedTemplateId]= useState(props.availableTemplates[0]?.id ?? '')

  // Derived
  const completedCount    = Object.values(stepStates).filter(s => s.is_completed).length
  const totalSteps        = props.steps.length
  const progressPct       = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0
  const allRequiredDone   = props.steps.filter(s => s.is_required_snapshot).every(s => stepStates[s.id]?.is_completed)
  const currentStep       = props.steps.find(s => !stepStates[s.id]?.is_completed)
  const isRunActive       = props.runStatus === 'in_progress'

  // ── Start workflow run ─────────────────────────────────────────────────────
  async function handleStartRun() {
    if (!selectedTemplateId || isStarting) return
    setIsStarting(true)
    setStartError(null)
    const result = await createWorkflowRun({ caseId: props.caseId, workflowTemplateId: selectedTemplateId })
    if (!result.success) { setStartError(result.error); setIsStarting(false); return }
    router.refresh()
  }

  // ── Complete a step ────────────────────────────────────────────────────────
  function handleCompleteStep(step: WorkflowStep) {
    if (stepStates[step.id]?.pending || stepStates[step.id]?.is_completed) return

    const isCount = step.step_type_snapshot === 'count'
    const numericValue = isCount ? parseFloat(countInputs[step.id] ?? '') : undefined

    if (isCount && (isNaN(numericValue!) || numericValue! < 0)) {
      setStepStates(prev => ({ ...prev, [step.id]: { ...prev[step.id], error: 'Enter a valid count before completing.' } }))
      return
    }

    // Optimistic update
    setStepStates(prev => ({
      ...prev,
      [step.id]: { ...prev[step.id], is_completed: true, numeric_value: numericValue ?? null, pending: true, error: null },
    }))

    // Auto-advance expansion to the next incomplete step
    const nextStep = props.steps.find(s => s.id !== step.id && !stepStates[s.id]?.is_completed)
    if (nextStep) setExpandedStep(nextStep.id)

    startTransition(async () => {
      const result = await completeWorkflowStep({
        workflowRunStepId: step.id,
        numericValue,
        notes: countInputs[step.id] ? undefined : undefined,
      })

      if (!result.success) {
        setStepStates(prev => ({
          ...prev,
          [step.id]: { ...prev[step.id], is_completed: false, pending: false, error: result.error },
        }))
        setExpandedStep(step.id)
        return
      }
      setStepStates(prev => ({ ...prev, [step.id]: { ...prev[step.id], pending: false } }))
    })
  }

  // ── Close workflow run ─────────────────────────────────────────────────────
  async function handleCloseRun() {
    if (!props.runId || isClosing) return
    setCloseError(null)
    setIsClosing(true)
    const result = await completeWorkflowRun({ workflowRunId: props.runId })
    if (!result.success) { setCloseError(result.error); setIsClosing(false); setCloseConfirm(false); return }
    setCloseResult(result.data)
    setCloseConfirm(false)
    setTimeout(() => router.refresh(), 600)
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-4 pb-24">  {/* pb-24 for fixed bottom bar */}
      {/* ── Case header ───────────────────────────────────────────── */}
      <div className="px-4 lg:px-6 pt-4">
        <div className="bg-card rounded-xl border border-border p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <StatusChip status={props.caseStatus} />
                <span className="text-xs text-muted-foreground">{props.orRoom}</span>
              </div>
              <h2 className="text-base font-semibold mt-1.5 leading-tight">{props.caseName}</h2>
              <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground flex-wrap">
                <span>{formatTime(props.scheduledAt)}</span>
                {props.surgeonName && <><span>·</span><span>{props.surgeonName}</span></>}
              </div>
            </div>
            {/* Upstream status mini-indicators */}
            <div className="flex flex-col gap-1.5 shrink-0">
              <UpstreamPill label="Trays" items={props.trayChecklists} href="/spd" />
              <UpstreamPill label="Cart" items={props.cartChecklists} href={`/cases/${props.caseId}/cart`} />
            </div>
          </div>

          {/* Open reports warning */}
          {props.openReportCount > 0 && (
            <div className="flex items-center gap-2 mt-3 pt-3 text-xs font-medium"
                 style={{ borderTop: '1px solid hsl(var(--border))', color: 'hsl(var(--flagged))' }}>
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {props.openReportCount} open missing item report{props.openReportCount !== 1 ? 's' : ''} on this case
            </div>
          )}
        </div>
      </div>

      {/* ── No workflow started ────────────────────────────────────── */}
      {!props.runId && (
        <div className="px-4 lg:px-6">
          <div className="bg-card rounded-xl border border-border p-6 text-center">
            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                      d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
            <p className="text-sm font-medium">No workflow started</p>
            <p className="text-xs text-muted-foreground mt-1 mb-4 max-w-xs mx-auto">
              Start the in-room workflow to begin tracking operative steps for this case.
            </p>
            {props.canCreateRun && props.availableTemplates.length > 0 && (
              <div className="flex flex-col gap-2 max-w-xs mx-auto">
                {props.availableTemplates.length > 1 && (
                  <select
                    value={selectedTemplateId}
                    onChange={e => setSelectedTemplateId(e.target.value)}
                    className="w-full text-sm px-3 py-2 rounded-lg border border-border bg-background"
                  >
                    {props.availableTemplates.map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                )}
                <button
                  onClick={handleStartRun}
                  disabled={isStarting || !selectedTemplateId}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold tap-target disabled:opacity-40"
                  style={{ background: 'hsl(var(--primary))', color: 'white' }}
                >
                  {isStarting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isStarting ? 'Starting…' : 'Start workflow'}
                </button>
                {startError && <p className="text-xs text-destructive">{startError}</p>}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Active workflow ────────────────────────────────────────── */}
      {props.runId && (
        <>
          {/* Progress bar */}
          <div className="px-4 lg:px-6">
            <div className="bg-card rounded-xl border border-border p-4">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <p className="text-sm font-medium">{props.templateName}</p>
                  {currentStep && !closeResult && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Current: {currentStep.name_snapshot}
                    </p>
                  )}
                </div>
                <span className="text-sm tabular-nums text-muted-foreground font-medium">
                  {completedCount} / {totalSteps}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width:      `${progressPct}%`,
                    background: closeResult?.status === 'flagged'
                      ? 'hsl(var(--flagged))'
                      : closeResult?.status === 'completed'
                        ? 'hsl(var(--success))'
                        : 'hsl(var(--primary))',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Workflow steps */}
          <div className="px-4 lg:px-6 space-y-2">
            {props.steps.map((step, idx) => {
              const state        = stepStates[step.id]
              const isCompleted  = state?.is_completed
              const isPending    = state?.pending
              const isExpanded   = expandedStep === step.id && !isCompleted
              const isRoleLocked = step.required_role_snapshot
                && step.required_role_snapshot !== props.userRole
                && !['system_admin', 'facility_admin'].includes(props.userRole)
              const isCountStep  = step.step_type_snapshot === 'count'
              const isSignStep   = step.step_type_snapshot === 'sign'
              const isCurrent    = currentStep?.id === step.id

              return (
                <div
                  key={step.id}
                  className={cn(
                    'bg-card rounded-xl border overflow-hidden transition-all',
                    isCurrent && isRunActive && !isCompleted
                      ? 'border-primary/40 shadow-sm'
                      : isCompleted
                        ? 'border-border opacity-70'
                        : 'border-border'
                  )}
                >
                  {/* Step header row */}
                  <button
                    onClick={() => setExpandedStep(isExpanded ? null : step.id)}
                    className="w-full flex items-center gap-3 px-4 py-3.5 text-left tap-target hover:bg-muted/20 transition-colors"
                  >
                    {/* Status icon */}
                    <div className="shrink-0">
                      {isPending
                        ? <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                        : isCompleted
                          ? <CheckCircle2 className="w-5 h-5" style={{ color: 'hsl(var(--success))' }} />
                          : isRoleLocked
                            ? <Lock className="w-5 h-5 text-muted-foreground" />
                            : isCurrent && isRunActive
                              ? <div className="relative w-5 h-5 flex items-center justify-center">
                                  <span className="absolute w-5 h-5 rounded-full animate-ping opacity-30"
                                        style={{ background: 'hsl(var(--primary))' }} />
                                  <span className="w-3 h-3 rounded-full"
                                        style={{ background: 'hsl(var(--primary))' }} />
                                </div>
                              : <Circle className="w-5 h-5 text-muted-foreground" />
                      }
                    </div>

                    {/* Step info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={cn(
                          'text-sm font-medium',
                          isCurrent && isRunActive && !isCompleted && 'text-primary'
                        )}>
                          {step.name_snapshot}
                        </span>
                        <span className="text-[10px] border border-border px-1.5 py-0.5 rounded capitalize text-muted-foreground">
                          {step.step_type_snapshot}
                        </span>
                        {step.required_role_snapshot && (
                          <span className="text-[10px] border border-border px-1.5 py-0.5 rounded text-muted-foreground">
                            {step.required_role_snapshot.replace(/_/g, ' ')}
                          </span>
                        )}
                      </div>
                      {isCompleted && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Done{state.numeric_value != null ? ` · Count: ${state.numeric_value}` : ''}
                          {step.completed_at ? ` · ${formatTime(step.completed_at)}` : ''}
                        </p>
                      )}
                      {state?.error && (
                        <p className="text-xs text-destructive mt-0.5">{state.error}</p>
                      )}
                    </div>

                    <ChevronDown className={cn(
                      'w-4 h-4 text-muted-foreground shrink-0 transition-transform',
                      isExpanded && 'rotate-180'
                    )} />
                  </button>

                  {/* Expanded step detail */}
                  {(isExpanded || (isCurrent && isRunActive && !isCompleted)) && !isCompleted && (
                    <div style={{ borderTop: '1px solid hsl(var(--border))' }}>
                      {/* Expected items for this step */}
                      {step.expectedItems.length > 0 && (
                        <div className="px-4 py-3">
                          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                            Expected at this step
                          </p>
                          <div className="space-y-1.5">
                            {step.expectedItems.map(item => (
                              <div key={item.name}
                                   className="flex items-center justify-between text-xs py-1.5 px-3 rounded-lg bg-muted/40">
                                <span className="font-medium">{item.name}</span>
                                <div className="flex items-center gap-2 text-muted-foreground">
                                  <span className="capitalize">{item.category}</span>
                                  <span>·</span>
                                  <span>Qty: {item.quantity}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Count input */}
                      {isCountStep && !isRoleLocked && (
                        <div className="px-4 pb-3">
                          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
                            Enter count
                          </p>
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            value={countInputs[step.id] ?? ''}
                            onChange={e => setCountInputs(prev => ({ ...prev, [step.id]: e.target.value }))}
                            placeholder="0"
                            className="w-full px-4 py-3 text-2xl font-semibold tabular-nums text-center rounded-xl border border-border bg-background outline-none focus:ring-2 focus:ring-ring"
                          />
                        </div>
                      )}

                      {/* Role lock message */}
                      {isRoleLocked && (
                        <div className="px-4 pb-3 flex items-center gap-2 text-xs text-muted-foreground">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          Requires {step.required_role_snapshot?.replace(/_/g, ' ')} to complete
                        </div>
                      )}

                      {/* Step CTA buttons */}
                      {!isRoleLocked && (
                        <div className="px-4 pb-4 flex gap-2">
                          <button
                            onClick={() => handleCompleteStep(step)}
                            disabled={isPending || (isCountStep && !countInputs[step.id])}
                            className="flex-1 py-3 rounded-xl text-sm font-semibold tap-target flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                            style={{ background: 'hsl(var(--primary))', color: 'white' }}
                          >
                            {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                            {isSignStep ? 'Sign off' : isCountStep ? 'Confirm count' : 'Complete step'}
                          </button>

                          {/* Report missing — from current step context */}
                          <button
                            onClick={() => setMissingModal({ stepId: step.id, items: step.expectedItems })}
                            className="px-3.5 py-3 rounded-xl border border-border tap-target hover:bg-muted/30 transition-colors"
                            title="Report missing item"
                          >
                            <Flag className="w-4.5 h-4.5 text-muted-foreground" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Close run result banner */}
          {closeResult && (
            <div className="px-4 lg:px-6">
              <div className="flex items-center gap-3 px-4 py-4 rounded-xl"
                   style={{
                     background: closeResult.status === 'completed' ? 'hsl(var(--success-bg))' : 'hsl(var(--flagged-bg))',
                     border: `1px solid ${closeResult.status === 'completed' ? 'hsl(var(--success) / 0.3)' : 'hsl(var(--flagged) / 0.3)'}`,
                   }}>
                {closeResult.status === 'completed'
                  ? <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: 'hsl(var(--success))' }} />
                  : <AlertTriangle className="w-5 h-5 shrink-0" style={{ color: 'hsl(var(--flagged))' }} />
                }
                <div>
                  <p className="text-sm font-semibold"
                     style={{ color: closeResult.status === 'completed' ? 'hsl(var(--success))' : 'hsl(var(--flagged))' }}>
                    {closeResult.status === 'completed' ? 'Workflow closed — all clear' : `Workflow closed — ${closeResult.openReports} open report${closeResult.openReports !== 1 ? 's' : ''}`}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {closeResult.status === 'completed'
                      ? 'All steps complete. Execution record saved.'
                      : 'Missing item reports have been logged and linked to upstream records.'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ── Fixed bottom action bar ────────────────────────────────── */}
      {props.runId && isRunActive && !closeResult && (
        <div className="fixed bottom-0 inset-x-0 z-20 lg:hidden"
             style={{ background: 'hsl(var(--background))', borderTop: '1px solid hsl(var(--border))', paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <div className="flex items-center gap-2 px-4 py-3">
            {/* Report missing */}
            <button
              onClick={() => setMissingModal({ items: currentStep?.expectedItems ?? [] })}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border border-border text-sm font-medium tap-target"
              style={{ color: 'hsl(var(--flagged))' }}
            >
              <Flag className="w-4 h-4" />
              Missing item
            </button>

            {/* Add extra */}
            {props.canSuggestExtra && (
              <button
                onClick={() => setShowExtraModal(true)}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border border-border text-sm font-medium tap-target"
              >
                <Plus className="w-4 h-4" />
                Extra item
              </button>
            )}

            {/* Close run */}
            {props.canCompleteRun && (
              <button
                onClick={() => setCloseConfirm(true)}
                disabled={!allRequiredDone}
                className="flex-1 py-3 rounded-xl text-sm font-semibold tap-target disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: allRequiredDone ? 'hsl(var(--primary))' : 'hsl(var(--muted))', color: allRequiredDone ? 'white' : 'hsl(var(--muted-foreground))' }}
              >
                Close run
              </button>
            )}
          </div>
        </div>
      )}

      {/* Desktop bottom actions */}
      {props.runId && isRunActive && !closeResult && (
        <div className="hidden lg:flex px-4 lg:px-6 gap-3">
          <button
            onClick={() => setMissingModal({ items: currentStep?.expectedItems ?? [] })}
            className="flex items-center gap-2 px-4 py-3 rounded-xl border border-border text-sm font-medium tap-target"
            style={{ color: 'hsl(var(--flagged))' }}
          >
            <Flag className="w-4 h-4" />
            Report missing item
          </button>

          {props.canSuggestExtra && (
            <button
              onClick={() => setShowExtraModal(true)}
              className="flex items-center gap-2 px-4 py-3 rounded-xl border border-border text-sm font-medium tap-target"
            >
              <Plus className="w-4 h-4" />
              Add extra item
            </button>
          )}

          {props.canCompleteRun && (
            <button
              onClick={() => setCloseConfirm(true)}
              disabled={!allRequiredDone}
              className="ml-auto flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold tap-target disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: allRequiredDone ? 'hsl(var(--primary))' : 'hsl(var(--muted))', color: allRequiredDone ? 'white' : 'hsl(var(--muted-foreground))' }}
            >
              Close workflow run
            </button>
          )}
        </div>
      )}

      {/* ── Close run confirm dialog ───────────────────────────────── */}
      {closeConfirm && (
        <>
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" onClick={() => setCloseConfirm(false)} />
          <div className="fixed z-50 inset-x-4 bottom-20 lg:inset-0 lg:flex lg:items-center lg:justify-center">
            <div className="bg-card rounded-2xl border border-border shadow-2xl p-6 max-w-sm w-full mx-auto">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm font-semibold">Close workflow run?</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    This will scan upstream checklists for gaps and finalize the case record.
                  </p>
                </div>
              </div>
              {closeError && (
                <p className="text-xs text-destructive mb-3">{closeError}</p>
              )}
              <div className="flex gap-2">
                <button
                  onClick={() => { setCloseConfirm(false); setCloseError(null) }}
                  className="flex-1 py-3 rounded-xl border border-border text-sm font-medium tap-target"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCloseRun}
                  disabled={isClosing}
                  className="flex-1 py-3 rounded-xl text-sm font-semibold tap-target flex items-center justify-center gap-2"
                  style={{ background: 'hsl(var(--primary))', color: 'white' }}
                >
                  {isClosing && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isClosing ? 'Closing…' : 'Confirm close'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Report Missing Item Modal */}
      <ReportMissingItemModal
        open={missingModal !== null}
        onClose={() => setMissingModal(null)}
        onSaved={() => { setMissingModal(null); router.refresh() }}
        caseId={props.caseId}
        workflowRunStepId={missingModal?.stepId}
        expectedItems={missingModal?.items ?? []}
      />

      {/* Add Extra Item Modal */}
      <AddExtraItemModal
        open={showExtraModal}
        onClose={() => setShowExtraModal(false)}
        onSaved={() => setShowExtraModal(false)}
        caseId={props.caseId}
        workflowRunId={props.runId ?? undefined}
        recentItems={props.recentItems}
      />
    </div>
  )
}

// ── Upstream pill ────────────────────────────────────────────────────────────

function UpstreamPill({ label, items, href }: { label: string; items: UpstreamChecklist[]; href: string }) {
  const flagged   = items.filter(i => i.status === 'flagged').length
  const completed = items.filter(i => ['completed', 'flagged'].includes(i.status)).length
  const total     = items.length

  return (
    <Link href={href} className="flex items-center gap-1.5 text-xs tap-target">
      {label === 'Trays' ? <FlaskConical className="w-3.5 h-3.5 text-muted-foreground" /> : <ShoppingCart className="w-3.5 h-3.5 text-muted-foreground" />}
      <span className="text-muted-foreground">{label}</span>
      <span className={cn(
        'font-medium',
        flagged > 0 ? 'text-orange-500' : completed === total && total > 0 ? 'text-emerald-500' : 'text-muted-foreground'
      )}>
        {total === 0 ? 'Not started' : flagged > 0 ? `${flagged} flagged` : `${completed}/${total}`}
      </span>
    </Link>
  )
}

// ── Status chip ──────────────────────────────────────────────────────────────

function StatusChip({ status }: { status: string }) {
  const cfg: Record<string, string> = {
    in_progress: 'badge-in-progress', scheduled: 'badge-scheduled',
    completed: 'badge-completed', flagged: 'badge-flagged', cancelled: 'badge-cancelled',
  }
  const lbl: Record<string, string> = {
    in_progress: 'In Progress', scheduled: 'Scheduled',
    completed: 'Completed', flagged: 'Flagged', cancelled: 'Cancelled',
  }
  return <span className={cfg[status] ?? 'badge-pending'}>{lbl[status] ?? status}</span>
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
}
