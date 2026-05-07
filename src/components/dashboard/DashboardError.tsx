'use client'
// components/dashboard/DashboardError.tsx
// Error boundary fallback for dashboard data fetch failures.
// Next.js error.tsx files use this pattern.

import { AlertTriangle, RefreshCcw } from 'lucide-react'

export function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="px-4 lg:px-6 pt-5">
      <div className="flex flex-col items-center justify-center py-16 text-center rounded-xl border border-destructive/20 bg-destructive/5">
        <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
          <AlertTriangle className="w-6 h-6 text-destructive" />
        </div>
        <h2 className="text-sm font-semibold">Dashboard failed to load</h2>
        <p className="text-xs text-muted-foreground mt-1 max-w-xs">
          There was an error fetching today's data. Your session is still active.
        </p>
        {process.env.NODE_ENV === 'development' && (
          <p className="text-[10px] text-muted-foreground mt-2 font-mono max-w-sm break-all">
            {error.message}
          </p>
        )}
        <button
          onClick={reset}
          className="mt-5 flex items-center gap-2 text-sm font-medium px-4 py-2.5 rounded-lg tap-target"
          style={{ background: 'hsl(var(--primary))', color: 'white' }}
        >
          <RefreshCcw className="w-3.5 h-3.5" />
          Retry
        </button>
      </div>
    </div>
  )
}
