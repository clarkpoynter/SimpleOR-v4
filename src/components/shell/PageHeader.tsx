// components/shell/PageHeader.tsx
// Used at the top of every page to provide a consistent title block
// with optional action slot, breadcrumb, and status badge.
// Renders INSIDE the page's main scroll area (not the sticky top header).
// The sticky top header shows a compact version of the title.

import { cn } from '@/lib/utils'

type PageHeaderProps = {
  title:         string
  description?:  string
  children?:     React.ReactNode     // action buttons go here
  className?:    string
}

export function PageHeader({ title, description, children, className }: PageHeaderProps) {
  return (
    <div className={cn('px-4 lg:px-6 pt-5 pb-4 flex items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        {description && (
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {children && (
        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
          {children}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// StatusBadge — canonical badge component across all pages
// Reads from the status enum values in the database schema.
// ---------------------------------------------------------------------------
type StatusBadgeProps = {
  status:   string
  className?: string
}

const STATUS_MAP: Record<string, string> = {
  completed:    'badge-completed',
  flagged:      'badge-flagged',
  in_progress:  'badge-in-progress',
  in_prep:      'badge-in-progress',
  pending:      'badge-pending',
  not_started:  'badge-not-started',
  scheduled:    'badge-scheduled',
  cancelled:    'badge-cancelled',
  approved:     'badge-completed',
  rejected:     'badge-cancelled',
  withdrawn:    'badge-pending',
}

const STATUS_LABEL: Record<string, string> = {
  completed:    'Completed',
  flagged:      'Flagged',
  in_progress:  'In Progress',
  in_prep:      'In Prep',
  pending:      'Pending',
  not_started:  'Not Started',
  scheduled:    'Scheduled',
  cancelled:    'Cancelled',
  approved:     'Approved',
  rejected:     'Rejected',
  withdrawn:    'Withdrawn',
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const cls = STATUS_MAP[status] ?? 'badge-pending'
  const label = STATUS_LABEL[status] ?? status
  return <span className={cn(cls, className)}>{label}</span>
}

// ---------------------------------------------------------------------------
// EmptyState — reusable empty/zero-data state
// ---------------------------------------------------------------------------
type EmptyStateProps = {
  icon?:        React.ReactNode
  title:        string
  description?: string
  action?:      React.ReactNode
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      {icon && (
        <div className="mb-4 w-12 h-12 rounded-full flex items-center justify-center"
             style={{ background: 'hsl(var(--muted))' }}>
          {icon}
        </div>
      )}
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description && <p className="mt-1 text-sm text-muted-foreground max-w-xs">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// SectionCard — consistent card wrapper used on all pages
// ---------------------------------------------------------------------------
export function SectionCard({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('bg-card rounded-xl border border-border', className)}>
      {children}
    </div>
  )
}

// ---------------------------------------------------------------------------
// LoadingSkeleton — pulse skeleton for data loading states
// ---------------------------------------------------------------------------
export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3 px-4 lg:px-6 py-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="animate-pulse flex items-center gap-3">
          <div className="h-10 w-10 rounded-md bg-muted shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 bg-muted rounded w-1/3" />
            <div className="h-3 bg-muted rounded w-1/2" />
          </div>
          <div className="h-6 bg-muted rounded-full w-20" />
        </div>
      ))}
    </div>
  )
}
