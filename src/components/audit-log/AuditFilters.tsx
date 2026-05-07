'use client'
// components/audit-log/AuditFilters.tsx
// Filter bar for the audit log. Pushes changes to URL searchParams so:
//   - Filtered views are bookmarkable / shareable
//   - The server component re-fetches with new parameters on navigation
//   - No client-side state leaking between sessions

import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { useTransition, useState } from 'react'
import { SlidersHorizontal, X, Loader2, Search } from 'lucide-react'
import { cn } from '@/lib/utils'

// All audit_action enum values grouped by domain for the filter dropdown
const ACTION_GROUPS = [
  {
    label: 'Cases',
    actions: [
      { value: 'case.created',       label: 'Created' },
      { value: 'case.status_changed',label: 'Status changed' },
      { value: 'case.completed',     label: 'Completed' },
      { value: 'case.cancelled',     label: 'Cancelled' },
    ],
  },
  {
    label: 'Tray prep',
    actions: [
      { value: 'tray_checklist.completed', label: 'Tray completed' },
      { value: 'tray_checklist.flagged',   label: 'Tray flagged' },
      { value: 'tray_checklist.item_checked',   label: 'Item verified' },
      { value: 'tray_checklist.item_unchecked', label: 'Item unverified' },
    ],
  },
  {
    label: 'Case cart',
    actions: [
      { value: 'case_cart_checklist.completed',   label: 'Cart completed' },
      { value: 'case_cart_checklist.item_checked', label: 'Item verified' },
    ],
  },
  {
    label: 'Workflow',
    actions: [
      { value: 'workflow_run.created',        label: 'Run started' },
      { value: 'workflow_run.step_completed', label: 'Step completed' },
      { value: 'workflow_run.completed',      label: 'Run closed' },
    ],
  },
  {
    label: 'Missing items',
    actions: [
      { value: 'missing_item.reported', label: 'Reported' },
      { value: 'missing_item.resolved', label: 'Resolved' },
    ],
  },
  {
    label: 'Suggestions',
    actions: [
      { value: 'extra_item.logged',              label: 'Extra item logged' },
      { value: 'approval.approved',              label: 'Approved' },
      { value: 'approval.rejected',              label: 'Rejected' },
      { value: 'approval.promoted_to_template',  label: 'Promoted to template' },
    ],
  },
  {
    label: 'Templates',
    actions: [
      { value: 'template.tray_version_published',       label: 'Tray version published' },
      { value: 'template.case_cart_version_published',  label: 'Cart version published' },
      { value: 'template.workflow_version_published',   label: 'Workflow version published' },
    ],
  },
  {
    label: 'Admin',
    actions: [
      { value: 'user.role_assigned', label: 'Role assigned' },
      { value: 'user.invited',       label: 'User invited' },
    ],
  },
]

const DATE_PRESETS = [
  { label: 'Today',   days: 1  },
  { label: '7 days',  days: 7  },
  { label: '30 days', days: 30 },
  { label: 'All',     days: 0  },
]

type Props = {
  users:   { id: string; name: string; role: string }[]
  current: {
    search?:  string
    userId?:  string
    action?:  string
    since?:   string
    until?:   string
  }
}

export function AuditFilters({ users, current }: Props) {
  const router     = useRouter()
  const pathname   = usePathname()
  const params     = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const [open, setOpen] = useState(
    !!(current.userId || current.action || current.since || current.until)
  )

  function update(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString())
    if (value === null || value === '') {
      next.delete(key)
    } else {
      next.set(key, value)
    }
    // Reset page cursor when filters change
    next.delete('cursor')
    startTransition(() => router.push(`${pathname}?${next.toString()}`))
  }

  function clearAll() {
    startTransition(() => router.push(pathname))
  }

  const hasFilters = !!(current.userId || current.action || current.since || current.until)
  const activeFilterCount = [current.userId, current.action, current.since].filter(Boolean).length

  return (
    <div className="space-y-2">
      {/* Search + filter toggle row */}
      <div className="flex gap-2">
        {/* Search box */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <input
            type="search"
            defaultValue={current.search ?? ''}
            placeholder="Search by item, entity ID, or detail…"
            onKeyDown={e => {
              if (e.key === 'Enter') update('search', (e.target as HTMLInputElement).value || null)
            }}
            onBlur={e => update('search', e.target.value || null)}
            className="w-full pl-9 pr-4 py-2.5 text-sm bg-card border border-border rounded-xl tap-target outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        {/* Filter toggle */}
        <button
          onClick={() => setOpen(v => !v)}
          className={cn(
            'flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-sm font-medium tap-target transition-colors',
            hasFilters
              ? 'border-primary bg-primary/5 text-primary'
              : 'border-border bg-card text-muted-foreground hover:text-foreground'
          )}
        >
          {isPending
            ? <Loader2 className="w-4 h-4 animate-spin" />
            : <SlidersHorizontal className="w-4 h-4" />
          }
          <span className="hidden sm:inline">Filter</span>
          {activeFilterCount > 0 && (
            <span className="w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center"
                  style={{ background: 'hsl(var(--primary))', color: 'white' }}>
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Expanded filter panel */}
      {open && (
        <div className="p-4 rounded-xl bg-muted/40 border border-border space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Date preset */}
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-2">Period</p>
              <div className="flex flex-wrap gap-1.5">
                {DATE_PRESETS.map(p => {
                  const since = p.days > 0
                    ? new Date(Date.now() - p.days * 86400000).toISOString().split('T')[0]
                    : null
                  const isActive = p.days === 0
                    ? !current.since
                    : current.since === since
                  return (
                    <button
                      key={p.label}
                      onClick={() => update('since', since)}
                      className={cn(
                        'px-2.5 py-1 rounded-md text-xs font-medium tap-target transition-colors',
                        isActive
                          ? 'bg-foreground text-background'
                          : 'bg-card border border-border text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {p.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Action type */}
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-2">Action type</p>
              <select
                value={current.action ?? ''}
                onChange={e => update('action', e.target.value || null)}
                className="w-full text-sm px-3 py-2 rounded-lg border border-border bg-card outline-none tap-target"
              >
                <option value="">All actions</option>
                {ACTION_GROUPS.map(group => (
                  <optgroup key={group.label} label={group.label}>
                    {group.actions.map(a => (
                      <option key={a.value} value={a.value}>{a.label}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            {/* User */}
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-2">User</p>
              <select
                value={current.userId ?? ''}
                onChange={e => update('userId', e.target.value || null)}
                className="w-full text-sm px-3 py-2 rounded-lg border border-border bg-card outline-none tap-target"
              >
                <option value="">All users</option>
                {users.map(u => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role.replace(/_/g, ' ')})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hasFilters && (
            <button
              onClick={clearAll}
              className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground tap-target transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              Clear all filters
            </button>
          )}
        </div>
      )}
    </div>
  )
}
