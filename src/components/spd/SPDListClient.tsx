'use client'
// components/spd/SPDListClient.tsx
// Receives all data from the server. Search and filter are pure client state —
// no fetch on keystroke. For the typical SPD list (20-60 trays per day) this
// is faster and simpler than server-side search.

import Link from 'next/link'
import { useState, useMemo } from 'react'
import type { TrayChecklistRow } from '@/app/(app)/spd/page'
import type { Role } from '@/types/roles'
import { hasPermission } from '@/types/roles'
import {
  Search, SlidersHorizontal, FlaskConical,
  CheckCircle2, AlertTriangle, Clock, Circle,
  Plus, ChevronRight, X,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type Props = {
  checklists:   TrayChecklistRow[]
  serviceLines: string[]
  userRole:     Role
}

const STATUS_ORDER = ['flagged', 'in_progress', 'not_started', 'completed']
const STATUS_CONFIG: Record<string, {
  label: string
  className: string
  icon: React.ReactNode
}> = {
  completed:   { label: 'Completed',   className: 'badge-completed',   icon: <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'hsl(var(--success))' }} /> },
  flagged:     { label: 'Flagged',     className: 'badge-flagged',     icon: <AlertTriangle className="w-3.5 h-3.5" style={{ color: 'hsl(var(--flagged))' }} /> },
  in_progress: { label: 'In Progress', className: 'badge-in-progress', icon: <Clock className="w-3.5 h-3.5 text-amber-500" /> },
  not_started: { label: 'Not Started', className: 'badge-not-started', icon: <Circle className="w-3.5 h-3.5 text-muted-foreground" /> },
}

export function SPDListClient({ checklists, serviceLines, userRole }: Props) {
  const [query,         setQuery]         = useState('')
  const [statusFilter,  setStatusFilter]  = useState<string>('all')
  const [serviceFilter, setServiceFilter] = useState<string>('all')
  const [showFilters,   setShowFilters]   = useState(false)

  const canStartTray = hasPermission(userRole, 'canCreateTrayChecklist')

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim()
    return checklists
      .filter(c => {
        if (statusFilter  !== 'all' && c.status !== statusFilter) return false
        if (serviceFilter !== 'all' && c.service_line_name !== serviceFilter) return false
        if (q) {
          const haystack = [
            c.tray_name_snapshot,
            c.procedure_name,
            c.or_room,
            c.prepared_by_name,
            c.service_line_name,
          ].join(' ').toLowerCase()
          if (!haystack.includes(q)) return false
        }
        return true
      })
      .sort((a, b) =>
        STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) ||
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
  }, [checklists, query, statusFilter, serviceFilter])

  const hasActiveFilters = statusFilter !== 'all' || serviceFilter !== 'all'

  // Count by status for the filter tabs
  const countByStatus = useMemo(() => {
    const counts: Record<string, number> = {}
    checklists.forEach(c => { counts[c.status] = (counts[c.status] ?? 0) + 1 })
    return counts
  }, [checklists])

  return (
    <div className="flex flex-col min-h-0">
      {/* ── Page header ─────────────────────────────────────────── */}
      <div className="px-4 lg:px-6 pt-5 pb-3 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">SPD / Tray Prep</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {checklists.length} checklist{checklists.length !== 1 ? 's' : ''} · {filtered.length} shown
          </p>
        </div>
        {canStartTray && (
          <Link
            href="/spd/new"
            className="inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg tap-target shrink-0"
            style={{ background: 'hsl(var(--primary))', color: 'white' }}
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">New tray</span>
          </Link>
        )}
      </div>

      {/* ── Search + filter bar ─────────────────────────────────── */}
      <div className="px-4 lg:px-6 pb-3 space-y-2.5">
        <div className="flex gap-2">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search trays, procedures, OR room…"
              className="w-full pl-9 pr-9 py-2.5 text-sm bg-card border border-border rounded-lg tap-target outline-none focus:ring-2 focus:ring-ring"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 tap-target flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5 text-muted-foreground" />
              </button>
            )}
          </div>

          {/* Filter toggle */}
          <button
            onClick={() => setShowFilters(v => !v)}
            className={cn(
              'flex items-center gap-1.5 px-3 py-2.5 rounded-lg border text-sm font-medium tap-target transition-colors',
              hasActiveFilters
                ? 'border-primary bg-primary/5 text-primary'
                : 'border-border bg-card text-muted-foreground hover:text-foreground'
            )}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">Filter</span>
            {hasActiveFilters && <span className="w-1.5 h-1.5 rounded-full bg-primary" />}
          </button>
        </div>

        {/* Expanded filters */}
        {showFilters && (
          <div className="flex flex-wrap gap-2 p-3 rounded-lg bg-muted/40 border border-border">
            {/* Status */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-medium text-muted-foreground mr-1">Status:</span>
              {['all', 'flagged', 'in_progress', 'not_started', 'completed'].map(s => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-medium tap-target transition-colors',
                    statusFilter === s
                      ? 'bg-foreground text-background'
                      : 'bg-card border border-border text-muted-foreground hover:text-foreground'
                  )}
                >
                  {s === 'all' ? 'All' : STATUS_CONFIG[s]?.label ?? s}
                  {s !== 'all' && countByStatus[s] > 0 && (
                    <span className="ml-1 opacity-60">({countByStatus[s]})</span>
                  )}
                </button>
              ))}
            </div>

            {/* Service line */}
            {serviceLines.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-medium text-muted-foreground mr-1">Service:</span>
                {['all', ...serviceLines].map(s => (
                  <button
                    key={s}
                    onClick={() => setServiceFilter(s)}
                    className={cn(
                      'px-2.5 py-1 rounded-md text-xs font-medium tap-target transition-colors',
                      serviceFilter === s
                        ? 'bg-foreground text-background'
                        : 'bg-card border border-border text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {s === 'all' ? 'All' : s}
                  </button>
                ))}
              </div>
            )}

            {/* Clear filters */}
            {hasActiveFilters && (
              <button
                onClick={() => { setStatusFilter('all'); setServiceFilter('all') }}
                className="text-xs text-muted-foreground underline tap-target ml-auto"
              >
                Clear
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── Tray list ───────────────────────────────────────────── */}
      <div className="px-4 lg:px-6 pb-6">
        {filtered.length === 0 ? (
          <EmptyState query={query} hasFilters={hasActiveFilters} />
        ) : (
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <ul className="divide-y divide-border">
              {filtered.map(c => <TrayRow key={c.id} checklist={c} />)}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Tray row ────────────────────────────────────────────────────────────────

function TrayRow({ checklist: c }: { checklist: TrayChecklistRow }) {
  const cfg = STATUS_CONFIG[c.status] ?? STATUS_CONFIG.not_started

  return (
    <li>
      <Link
        href={`/spd/${c.id}`}
        className="flex items-center gap-3 px-4 py-4 hover:bg-muted/30 transition-colors tap-target group"
      >
        {/* Status icon */}
        <div className="shrink-0 w-9 h-9 rounded-lg flex items-center justify-center"
             style={{
               background: c.status === 'flagged'
                 ? 'hsl(var(--flagged-bg))'
                 : c.status === 'completed'
                   ? 'hsl(var(--success-bg))'
                   : 'hsl(var(--muted))'
             }}>
          {cfg.icon}
        </div>

        {/* Main content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium truncate">{c.tray_name_snapshot}</span>
            <span className={cfg.className}>{cfg.label}</span>
          </div>

          {/* One line of context — OR room + procedure only */}
          <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
            {c.or_room && <span className="font-medium">{c.or_room}</span>}
            {c.or_room && c.procedure_name && <span>·</span>}
            {c.procedure_name && <span className="truncate">{c.procedure_name}</span>}
            {!c.procedure_name && c.service_line_name && <span>{c.service_line_name}</span>}
          </div>
        </div>

        {/* Timestamp right-aligned */}
        <div className="shrink-0 flex items-center gap-2">
          <span className="text-xs text-muted-foreground hidden sm:block tabular-nums">
            {formatRelative(c.completed_at ?? c.started_at ?? c.created_at)}
          </span>
          <ChevronRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
      </Link>
    </li>
  )
}

// ── Empty state ─────────────────────────────────────────────────────────────

function EmptyState({ query, hasFilters }: { query: string; hasFilters: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center bg-card rounded-xl border border-border">
      <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center mb-3">
        <FlaskConical className="w-5 h-5 text-muted-foreground" />
      </div>
      <p className="text-sm font-medium">
        {query || hasFilters ? 'No matching trays' : 'No tray checklists yet'}
      </p>
      <p className="text-xs text-muted-foreground mt-1 max-w-xs">
        {query || hasFilters
          ? 'Try adjusting your search or filters.'
          : 'Start a new tray checklist to begin preparation for today\'s cases.'}
      </p>
    </div>
  )
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function formatRelative(iso: string | null): string {
  if (!iso) return ''
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1)  return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24)  return `${hrs}h ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
