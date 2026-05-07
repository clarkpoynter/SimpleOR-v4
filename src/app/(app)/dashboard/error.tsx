'use client'
// app/(app)/dashboard/error.tsx
// Next.js route-level error boundary for the dashboard.
// Catches errors thrown during server rendering of DashboardContent.

import { AlertTriangle, RefreshCcw } from 'lucide-react'

export default function DashboardErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="px-4 lg:px-6 pt-5">
      <div className="flex flex-col items-center justify-center py-16 text-center rounded-xl border border-border bg-card">
        <div className="w-12 h-12 rounded-full flex items-center justify-center mb-4"
             style={{ background: 'hsl(var(--destructive-bg))' }}>
          <AlertTriangle className="w-6 h-6" style={{ color: 'hsl(var(--destructive))' }} />
        </div>
        <h2 className="text-sm font-semibold">Dashboard failed to load</h2>
        <p className="text-xs text-muted-foreground mt-1 max-w-xs">
          There was a problem fetching today's data. Your session is still active — try refreshing.
        </p>
        {process.env.NODE_ENV === 'development' && (
          <code className="text-[10px] text-muted-foreground mt-3 px-3 py-2 rounded bg-muted block max-w-sm break-all text-left">
            {error.message}
            {error.digest && ` (${error.digest})`}
          </code>
        )}
        <button
          onClick={reset}
          className="mt-5 flex items-center gap-2 text-sm font-medium px-4 py-2.5 rounded-lg tap-target"
          style={{ background: 'hsl(var(--primary))', color: 'white' }}
        >
          <RefreshCcw className="w-3.5 h-3.5" />
          Try again
        </button>
      </div>
    </div>
  )
}
