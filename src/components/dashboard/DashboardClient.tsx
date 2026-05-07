'use client'
// components/dashboard/DashboardClient.tsx
// All interactive and animated dashboard elements live here.
// Data is fetched server-side and passed as props — no client fetching.

import Link from 'next/link'
import { useSession } from '@/components/shared/SessionContext'
import { hasPermission } from '@/types/roles'
import type { Alert, TodayCase, ActivityItem, ModuleStatus } from '@/lib/db/dashboard'
import {
  AlertTriangle, X, ChevronRight, FlaskConical,
  ShoppingCart, Stethoscope, CheckCircle2,
  AlertCircle, Info, Circle,
} from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'

// ─────────────────────────────────────────────────────────────────────────────
// Alert Banner — dismissible, priority-sorted, stacked
// ─────────────────────────────────────────────────────────────────────────────

export function AlertBanner({ alerts }: { alerts: Alert[] }) {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())
  const visible = alerts.filter(a => !dismissed.has(a.id))

  if (visible.length === 0) return null

  return (
    <div className="space-y-2">
      {visible.map(alert => (
        <AlertRow
          key={alert.id}
          alert={alert}
          onDismiss={() => setDismissed(prev => new Set([...prev, alert.id]))}
        />
      ))}
    </div>
  )
}

function AlertRow({ alert, onDismiss }: { alert: Alert; onDismiss: () => void }) {
  const config = {
    critical: {
      bg:       'bg-red-50 dark:bg-red-950/30',
      border:   'border-red-200 dark:border-red-800/40',
      icon:     <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'hsl(0 72% 51%)' }} />,
      title:    'text-red-900 dark:text-red-200',
      detail:   'text-red-700 dark:text-red-300/80',
      link:     'text-red-800 dark:text-red-300 underline',
    },
    warning: {
      bg:       'bg-amber-50 dark:bg-amber-950/30',
      border:   'border-amber-200 dark:border-amber-800/40',
      icon:     <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'hsl(38 92% 45%)' }} />,
      title:    'text-amber-900 dark:text-amber-200',
      detail:   'text-amber-700 dark:text-amber-300/80',
      link:     'text-amber-800 dark:text-amber-300 underline',
    },
    info: {
      bg:       'bg-blue-50 dark:bg-blue-950/30',
      border:   'border-blue-200 dark:border-blue-800/40',
      icon:     <Info className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'hsl(220 90% 50%)' }} />,
      title:    'text-blue-900 dark:text-blue-200',
      detail:   'text-blue-700 dark:text-blue-300/80',
      link:     'text-blue-800 dark:text-blue-300 underline',
    },
  }[alert.level]

  return (
    <div className={cn('flex items-start gap-3 px-4 py-3 rounded-lg border', config.bg, config.border)}>
      {config.icon}
      <div className="flex-1 min-w-0">
        <p className={cn('text-sm font-semibold leading-tight', config.title)}>{alert.title}</p>
        <p className={cn('text-xs mt-0.5', config.detail)}>{alert.detail}</p>
        {alert.href && (
          <Link href={alert.href} className={cn('text-xs font-medium mt-1 inline-block', config.link)}>
            {alert.linkText ?? 'View →'}
          </Link>
        )}
      </div>
      <button
        onClick={onDismiss}
        className="shrink-0 tap-target flex items-center justify-center opacity-50 hover:opacity-100 transition-opacity"
        aria-label="Dismiss alert"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Module Cards — the three primary workflow entry points
// Role-aware: only shows the modules the current user can access
// ─────────────────────────────────────────────────────────────────────────────

type ModuleCardProps = {
  href:        string
  icon:        React.ReactNode
  label:       string
  description: string
  status:      { inProgress?: number; flagged?: number; completed?: number; active?: number }
  accent:      string  // tailwind bg class for the icon background
  accentText:  string  // tailwind text class
}

export function ModuleCards({ moduleStatus }: { moduleStatus: ModuleStatus }) {
  const { user } = useSession()

  const modules: (ModuleCardProps & { permission: string })[] = [
    {
      href:        '/spd',
      icon:        <FlaskConical className="w-6 h-6" />,
      label:       'SPD / Tray Prep',
      description: 'Instrument tray verification',
      status: {
        inProgress: moduleStatus.spd.inProgress,
        flagged:    moduleStatus.spd.flagged,
        completed:  moduleStatus.spd.completed,
      },
      accent:      'bg-teal-100 dark:bg-teal-900/40',
      accentText:  'text-teal-700 dark:text-teal-400',
      permission:  'canCreateTrayChecklist',
    },
    {
      href:        '/cases',
      icon:        <ShoppingCart className="w-6 h-6" />,
      label:       'Case Cart',
      description: 'Supply cart preparation',
      status: {
        inProgress: moduleStatus.caseCart.inProgress,
        flagged:    moduleStatus.caseCart.flagged,
        completed:  moduleStatus.caseCart.completed,
      },
      accent:      'bg-blue-100 dark:bg-blue-900/40',
      accentText:  'text-blue-700 dark:text-blue-400',
      permission:  'canCreateCartChecklist',
    },
    {
      href:        '/cases',
      icon:        <Stethoscope className="w-6 h-6" />,
      label:       'Surgical Workflow',
      description: 'In-room operative workflow',
      status: {
        active:    moduleStatus.workflow.active,
        flagged:   moduleStatus.workflow.flagged,
        completed: moduleStatus.workflow.completed,
      },
      accent:      'bg-purple-100 dark:bg-purple-900/40',
      accentText:  'text-purple-700 dark:text-purple-400',
      permission:  'canCompleteWorkflowStep',
    },
  ]

  const visible = modules.filter(m =>
    hasPermission(user.role, m.permission as Parameters<typeof hasPermission>[1])
  )

  // If a user only has access to one domain, make it full-width
  if (visible.length === 0) return null

  return (
    <div className={cn(
      'grid gap-3',
      visible.length === 1 ? 'grid-cols-1' :
      visible.length === 2 ? 'grid-cols-2' :
      'grid-cols-1 sm:grid-cols-3'
    )}>
      {visible.map(mod => <ModuleCard key={mod.href + mod.label} {...mod} />)}
    </div>
  )
}

function ModuleCard({ href, icon, label, description, status, accent, accentText }: ModuleCardProps) {
  const hasFlagged  = (status.flagged ?? 0) > 0
  const activeCount = status.inProgress ?? status.active ?? 0
  const doneCount   = status.completed ?? 0

  return (
    <Link href={href} className="group block">
      <div className={cn(
        'relative rounded-xl border bg-card transition-colors hover:bg-muted/20',
        hasFlagged ? 'border-amber-300/70' : 'border-border',
      )}>
        <div className="p-4">
          <div className="flex items-start justify-between mb-3">
            <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', accent, accentText)}>
              {icon}
            </div>
            <StatusDot flagged={status.flagged ?? 0} active={activeCount} />
          </div>

          <p className="text-sm font-semibold leading-tight">{label}</p>

          {/* One-line status summary — no icon decorations */}
          <p className="text-xs text-muted-foreground mt-1.5">
            {hasFlagged
              ? <span style={{ color: 'hsl(var(--flagged))' }}>{status.flagged} flagged</span>
              : activeCount > 0
                ? <span style={{ color: 'hsl(var(--warning))' }}>{activeCount} active</span>
                : doneCount > 0
                  ? <span style={{ color: 'hsl(var(--success))' }}>{doneCount} done</span>
                  : <span>No activity yet</span>
            }
          </p>
        </div>
      </div>
    </Link>
  )
}

function StatusDot({ flagged, active }: { flagged: number; active: number }) {
  if (flagged > 0) return (
    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: 'hsl(var(--flagged))' }} />
  )
  if (active > 0) return (
    <span className="relative flex w-2.5 h-2.5 shrink-0">
      <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-50"
            style={{ background: 'hsl(var(--warning))' }} />
      <span className="relative inline-flex rounded-full w-2.5 h-2.5"
            style={{ background: 'hsl(var(--warning))' }} />
    </span>
  )
  return <span className="w-2.5 h-2.5 rounded-full bg-muted shrink-0" />
}

// ─────────────────────────────────────────────────────────────────────────────
// Today's case list — with upstream prep status indicators
// ─────────────────────────────────────────────────────────────────────────────

export function TodayCaseList({ cases }: { cases: TodayCase[] }) {
  if (cases.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center mb-3">
          <Stethoscope className="w-5 h-5 text-muted-foreground" />
        </div>
        <p className="text-sm font-medium">No cases today</p>
        <p className="text-xs text-muted-foreground mt-1">Today's schedule is clear.</p>
      </div>
    )
  }

  return (
    <ul className="divide-y divide-border">
      {cases.map(c => <CaseRow key={c.id} case={c} />)}
    </ul>
  )
}

function CaseRow({ case: c }: { case: TodayCase }) {
  const statusConfig: Record<string, { label: string; className: string }> = {
    completed:   { label: 'Completed',   className: 'badge-completed' },
    flagged:     { label: 'Flagged',     className: 'badge-flagged' },
    in_progress: { label: 'In Progress', className: 'badge-in-progress' },
    in_prep:     { label: 'In Prep',     className: 'badge-in-progress' },
    scheduled:   { label: 'Scheduled',   className: 'badge-scheduled' },
    cancelled:   { label: 'Cancelled',   className: 'badge-cancelled' },
  }

  const caseStatus = statusConfig[c.status] ?? { label: c.status, className: 'badge-pending' }

  return (
    <li>
      <Link href={`/cases/${c.id}/workflow`}
            className="flex items-center gap-3 px-4 py-3.5 hover:bg-muted/40 transition-colors tap-target group">
        {/* OR room indicator */}
        <div className="shrink-0 w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
          <span className="text-[10px] font-semibold text-muted-foreground leading-none text-center">
            {c.or_room.replace(/[^0-9A-Z-]/gi, '').slice(0, 4)}
          </span>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium truncate">{c.procedure_name_snapshot}</span>
            <span className={caseStatus.className}>{caseStatus.label}</span>
          </div>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            <span className="text-xs text-muted-foreground">
              {formatTime(c.scheduled_at)}
            </span>
            {c.surgeon_name && (
              <>
                <span className="text-xs text-muted-foreground">·</span>
                <span className="text-xs text-muted-foreground truncate">{c.surgeon_name}</span>
              </>
            )}
            {/* Upstream status mini-indicators */}
            <span className="text-xs text-muted-foreground">·</span>
            <UpstreamDots trayStatus={c.tray_status} cartStatus={c.cart_status} />
          </div>
        </div>

        <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
      </Link>
    </li>
  )
}

function UpstreamDots({ trayStatus, cartStatus }: { trayStatus: string | null; cartStatus: string | null }) {
  const icon = (s: string | null) => {
    if (s === 'completed') return <CheckCircle2 className="w-3 h-3" style={{ color: 'hsl(var(--success))' }} />
    if (s === 'flagged')   return <AlertTriangle className="w-3 h-3" style={{ color: 'hsl(var(--flagged))' }} />
    if (s === 'in_progress') return <span className="w-2 h-2 rounded-full inline-block" style={{ background: 'hsl(var(--warning))' }} />
    return <span className="w-2 h-2 rounded-full inline-block bg-muted" />
  }

  return (
    <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground" title="Tray · Cart prep status">
      <span className="flex items-center gap-0.5">
        {icon(trayStatus)}
        <span className="hidden sm:inline">Tray</span>
      </span>
      <span className="text-border">·</span>
      <span className="flex items-center gap-0.5">
        {icon(cartStatus)}
        <span className="hidden sm:inline">Cart</span>
      </span>
    </span>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Activity Feed
// ─────────────────────────────────────────────────────────────────────────────

export function ActivityFeed({ items }: { items: ActivityItem[] }) {
  const actionIcon: Record<string, React.ReactNode> = {
    'Tray completed':       <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'hsl(var(--success))' }} />,
    'Tray flagged':         <Flag className="w-3.5 h-3.5" style={{ color: 'hsl(var(--flagged))' }} />,
    'Cart completed':       <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'hsl(var(--success))' }} />,
    'Workflow closed':      <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'hsl(var(--success))' }} />,
    'Missing item reported':<AlertTriangle className="w-3.5 h-3.5" style={{ color: 'hsl(var(--flagged))' }} />,
    'Report resolved':      <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'hsl(var(--success))' }} />,
    'Extra item logged':    <Circle className="w-3.5 h-3.5 text-muted-foreground" />,
    'Suggestion approved':  <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'hsl(var(--success))' }} />,
    'Template published':   <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'hsl(var(--primary))' }} />,
  }

  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground text-center py-6">No recent activity.</p>
  }

  return (
    <ul>
      {items.map((item) => (
        <li key={item.id} className="flex items-start gap-3 px-4 py-2.5">
          <div className="shrink-0 w-6 h-6 rounded-full bg-muted flex items-center justify-center mt-0.5">
            {actionIcon[item.action] ?? <Circle className="w-3 h-3 text-muted-foreground" />}
          </div>
          <div className="flex-1 min-w-0 pb-1">
            <p className="text-xs font-medium leading-snug">{item.action}</p>
            {item.detail && (
              <p className="text-xs text-muted-foreground truncate">{item.detail}</p>
            )}
            <p className="text-[10px] text-muted-foreground mt-0.5">
              {item.actor_role.replace(/_/g, ' ')} · {relativeTime(item.created_at)}
            </p>
          </div>
        </li>
      ))}
    </ul>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1)  return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24)  return `${hrs}h ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
