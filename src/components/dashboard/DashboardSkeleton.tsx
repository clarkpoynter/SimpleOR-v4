'use client'
// components/dashboard/DashboardSkeleton.tsx
// Shown via React Suspense while the server fetches dashboard data.
// Mirrors the exact layout of the real dashboard to prevent layout shift.

export function DashboardSkeleton() {
  return (
    <div className="animate-pulse px-4 lg:px-6 pt-5 pb-6 space-y-5">
      {/* Header */}
      <div className="space-y-1.5">
        <div className="h-6 bg-muted rounded-md w-48" />
        <div className="h-4 bg-muted rounded-md w-64" />
      </div>

      {/* Alert placeholder */}
      <div className="h-12 bg-muted/60 rounded-lg" />

      {/* Stats row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="bg-card border border-border rounded-xl p-4">
            <div className="w-8 h-8 bg-muted rounded-lg mb-3" />
            <div className="h-7 bg-muted rounded-md w-12 mb-1.5" />
            <div className="h-3 bg-muted rounded-md w-20" />
          </div>
        ))}
      </div>

      {/* Module cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="bg-card border border-border rounded-xl p-4">
            <div className="w-11 h-11 bg-muted rounded-xl mb-3" />
            <div className="h-4 bg-muted rounded-md w-32 mb-1.5" />
            <div className="h-3 bg-muted rounded-md w-24 mb-3" />
            <div className="h-px bg-border mb-3" />
            <div className="h-3 bg-muted rounded-md w-16" />
          </div>
        ))}
      </div>

      {/* Bottom two-col */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-3 bg-card border border-border rounded-xl overflow-hidden">
          <div className="h-11 border-b border-border px-4 flex items-center">
            <div className="h-4 bg-muted rounded w-24" />
          </div>
          {[...Array(4)].map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3.5 border-b border-border last:border-b-0">
              <div className="w-10 h-10 bg-muted rounded-lg shrink-0" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 bg-muted rounded w-2/3" />
                <div className="h-3 bg-muted rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
        <div className="lg:col-span-2 bg-card border border-border rounded-xl overflow-hidden">
          <div className="h-11 border-b border-border px-4 flex items-center">
            <div className="h-4 bg-muted rounded w-24" />
          </div>
          {[...Array(5)].map((_, i) => (
            <div key={i} className="flex items-start gap-3 px-4 py-2.5 border-b border-border last:border-b-0">
              <div className="w-6 h-6 bg-muted rounded-full shrink-0 mt-0.5" />
              <div className="flex-1 space-y-1">
                <div className="h-3 bg-muted rounded w-3/4" />
                <div className="h-2.5 bg-muted rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
