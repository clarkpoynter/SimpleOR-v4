'use client'
// components/audit-log/AuditTable.tsx
// The interactive audit log list.
//
// Design:
//   - Desktop: compact table-like rows with 6 fixed columns
//   - Mobile: stacked card rows (no horizontal scroll)
//   - Expandable: tap any row to reveal before/after state + metadata JSON
//   - Pagination: "Load more" cursor-based (not page numbers — log is append-only)
//
// The detail expansion shows raw JSON but formatted — not raw string output.
// This is a governance tool; admins need to see the actual state changes.

import { useState } from 'react'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { useTransition } from 'react'
import { ChevronDown, ChevronUp, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export type AuditEntry = {
  id:           string
  created_at:   string
  actor_name:   string | null
  actor_role:   string
  action:       string
  action_label: string
  action_color: 'neutral' | 'success' | 'warning' | 'danger' | 'info'
  entity_type:  string
  entity_id:    string
  detail:       string | null      // human-readable summary extracted from state
  before_state: Record<string, unknown> | null
  after_state:  Record<string, unknown> | null
  metadata:     Record<string, unknown> | null
}

type Props = {
  entries:    AuditEntry[]
  totalCount: number
  hasMore:    boolean
  nextCursor: string | null
}

const COLOR_CLASSES: Record<AuditEntry['action_color'], string> = {
  neutral: 'bg-muted text-muted-foreground',
  success: 'bg-emerald-50 text-emerald-700',
  warning: 'bg-amber-50 text-amber-700',
  danger:  'bg-red-50 text-red-700',
  info:    'bg-blue-50 text-blue-700',
}

export function AuditTable({ entries, totalCount, hasMore, nextCursor }: Props) {
  const [expandedId,  setExpandedId]  = useState<string | null>(null)
  const router     = useRouter()
  const pathname   = usePathname()
  const params     = useSearchParams()
  const [isLoading, startTransition] = useTransition()

  function loadMore() {
    if (!nextCursor) return
    const next = new URLSearchParams(params.toString())
    next.set('cursor', nextCursor)
    startTransition(() => router.push(`${pathname}?${next.toString()}`, { scroll: false }))
  }

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center bg-card rounded-xl border border-border">
        <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
          <svg className="w-6 h-6 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <p className="text-sm font-medium">No audit events match your filters</p>
        <p className="text-xs text-muted-foreground mt-1">Try adjusting the date range or action type.</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {/* Table — desktop header, hidden on mobile */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        {/* Column headers — desktop only */}
        <div className="hidden lg:grid grid-cols-[160px_1fr_140px_120px_100px_32px] gap-0
                        px-4 py-2.5 border-b border-border bg-muted/30">
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Timestamp</span>
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide pl-4">Action · Detail</span>
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">User</span>
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Role</span>
          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Object</span>
          <span />
        </div>

        {/* Rows */}
        <ul className="divide-y divide-border">
          {entries.map(entry => (
            <AuditRow
              key={entry.id}
              entry={entry}
              isExpanded={expandedId === entry.id}
              onToggle={() => setExpandedId(v => v === entry.id ? null : entry.id)}
            />
          ))}
        </ul>
      </div>

      {/* Footer: count + load more */}
      <div className="flex items-center justify-between px-1">
        <p className="text-xs text-muted-foreground">
          Showing {entries.length} of {totalCount} events
        </p>
        {hasMore && (
          <button
            onClick={loadMore}
            disabled={isLoading}
            className="flex items-center gap-2 text-sm font-medium px-4 py-2 rounded-lg border border-border bg-card hover:bg-muted/30 transition-colors tap-target disabled:opacity-50"
          >
            {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {isLoading ? 'Loading…' : 'Load more'}
          </button>
        )}
      </div>
    </div>
  )
}

// ── Single audit row ─────────────────────────────────────────────────────────

function AuditRow({
  entry, isExpanded, onToggle,
}: {
  entry:      AuditEntry
  isExpanded: boolean
  onToggle:   () => void
}) {
  const colorClass = COLOR_CLASSES[entry.action_color]
  const hasDetail  = entry.before_state || entry.after_state || entry.metadata

  return (
    <li>
      {/* Main row — two layouts: desktop grid / mobile stack */}
      <button
        onClick={hasDetail ? onToggle : undefined}
        className={cn(
          'w-full text-left transition-colors',
          hasDetail ? 'cursor-pointer hover:bg-muted/30' : 'cursor-default',
          isExpanded && 'bg-muted/20',
        )}
      >
        {/* ── Desktop row (grid) ── */}
        <div className="hidden lg:grid grid-cols-[160px_1fr_140px_120px_100px_32px] gap-0 px-4 py-3 items-start">
          {/* Timestamp */}
          <div className="text-xs text-muted-foreground tabular-nums pt-0.5">
            <span className="block">{formatDate(entry.created_at)}</span>
            <span className="block text-[10px]">{formatTime(entry.created_at)}</span>
          </div>

          {/* Action + detail */}
          <div className="pl-4 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={cn('text-[10px] font-semibold px-1.5 py-0.5 rounded-md', colorClass)}>
                {entry.action_label}
              </span>
              <span className="text-[10px] text-muted-foreground border border-border px-1.5 py-0.5 rounded">
                {entry.entity_type}
              </span>
            </div>
            {entry.detail && (
              <p className="text-xs text-muted-foreground mt-1 truncate">{entry.detail}</p>
            )}
          </div>

          {/* User */}
          <div className="min-w-0">
            <p className="text-xs font-medium truncate">{entry.actor_name ?? '—'}</p>
          </div>

          {/* Role */}
          <div>
            <p className="text-xs text-muted-foreground capitalize">
              {entry.actor_role.replace(/_/g, ' ')}
            </p>
          </div>

          {/* Object ID — truncated UUID */}
          <div>
            <p className="text-[10px] text-muted-foreground font-mono truncate">
              {entry.entity_id.slice(0, 8)}…
            </p>
          </div>

          {/* Expand chevron */}
          <div className="flex items-center justify-center pt-0.5">
            {hasDetail && (
              isExpanded
                ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" />
                : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
            )}
          </div>
        </div>

        {/* ── Mobile row (stacked) ── */}
        <div className="lg:hidden px-4 py-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className={cn('text-[10px] font-semibold px-1.5 py-0.5 rounded-md', colorClass)}>
                  {entry.action_label}
                </span>
                <span className="text-[10px] text-muted-foreground border border-border px-1.5 py-0.5 rounded">
                  {entry.entity_type}
                </span>
              </div>
              {entry.detail && (
                <p className="text-sm font-medium truncate">{entry.detail}</p>
              )}
              <div className="flex items-center gap-2 mt-1.5 text-xs text-muted-foreground flex-wrap">
                <span>{entry.actor_name ?? 'System'}</span>
                <span>·</span>
                <span className="capitalize">{entry.actor_role.replace(/_/g, ' ')}</span>
                <span>·</span>
                <span className="tabular-nums">{formatDateTime(entry.created_at)}</span>
              </div>
            </div>
            {hasDetail && (
              <div className="shrink-0 mt-0.5">
                {isExpanded
                  ? <ChevronUp className="w-4 h-4 text-muted-foreground" />
                  : <ChevronDown className="w-4 h-4 text-muted-foreground" />
                }
              </div>
            )}
          </div>
        </div>
      </button>

      {/* Expanded detail panel */}
      {isExpanded && hasDetail && (
        <div className="border-t border-border bg-muted/20 px-4 py-3 space-y-3">
          {/* Entity ID */}
          <div>
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-1">
              Entity ID
            </p>
            <p className="text-xs font-mono text-muted-foreground">{entry.entity_id}</p>
          </div>

          {/* State changes — side by side on desktop */}
          {(entry.before_state || entry.after_state) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {entry.before_state && (
                <StateBlock label="Before" state={entry.before_state} />
              )}
              {entry.after_state && (
                <StateBlock label="After" state={entry.after_state} />
              )}
            </div>
          )}

          {/* Metadata */}
          {entry.metadata && Object.keys(entry.metadata).length > 0 && (
            <StateBlock label="Context" state={entry.metadata} />
          )}
        </div>
      )}
    </li>
  )
}

// ── State block — formatted JSON key-value pairs ─────────────────────────────

function StateBlock({
  label, state,
}: {
  label: string
  state: Record<string, unknown>
}) {
  return (
    <div>
      <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">
        {label}
      </p>
      <div className="bg-card rounded-lg border border-border overflow-hidden">
        <table className="w-full text-xs">
          <tbody>
            {Object.entries(state).map(([key, value]) => (
              <tr key={key} className="border-b border-border last:border-b-0">
                <td className="px-2.5 py-1.5 font-mono text-muted-foreground align-top whitespace-nowrap">
                  {key}
                </td>
                <td className="px-2.5 py-1.5 text-foreground break-all">
                  {formatValue(value)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatValue(v: unknown): string {
  if (v === null || v === undefined) return '—'
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  if (typeof v === 'number') return String(v)
  if (typeof v === 'string') return v
  return JSON.stringify(v)
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true })
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  })
}
