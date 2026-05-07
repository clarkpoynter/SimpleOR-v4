// app/(app)/reports/loading.tsx
// Suspense fallback — mirrors exact page layout to prevent shift.
// The ReportsContent async component is wrapped in Suspense so this
// shows while all the parallel DB queries run.
export default function ReportsLoading() {
  return (
    <div className="animate-pulse px-4 lg:px-6 pt-5 pb-8 space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="h-6 bg-muted rounded-md w-24" />
          <div className="h-4 bg-muted rounded-md w-64" />
        </div>
        <div className="h-8 bg-muted rounded-xl w-28 shrink-0" />
      </div>

      {/* Filter bar */}
      <div className="h-10 bg-muted/50 rounded-xl" />

      {/* Summary metric cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_,i) => (
          <div key={i} className="bg-card rounded-xl border border-border p-4 space-y-2">
            <div className="w-9 h-9 bg-muted rounded-xl" />
            <div className="h-7 bg-muted rounded w-12" />
            <div className="h-3 bg-muted rounded w-20" />
          </div>
        ))}
      </div>

      {/* Completion rates */}
      <div className="bg-card rounded-xl border border-border p-4 space-y-3">
        <div className="h-4 bg-muted rounded w-40 mb-1" />
        {[...Array(3)].map((_,i) => (
          <div key={i} className="space-y-1.5">
            <div className="flex justify-between">
              <div className="h-4 bg-muted rounded w-32" />
              <div className="h-4 bg-muted rounded w-10" />
            </div>
            <div className="h-2.5 bg-muted rounded-full" />
          </div>
        ))}
      </div>

      {/* Two-column charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[0,1].map(i => (
          <div key={i} className="bg-card rounded-xl border border-border p-4 space-y-3">
            <div className="h-4 bg-muted rounded w-32" />
            <div className="h-28 bg-muted/50 rounded-lg" />
          </div>
        ))}
      </div>

      {/* False completion table */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <div className="px-4 py-3 border-b border-border">
          <div className="h-4 bg-muted rounded w-48" />
        </div>
        {[...Array(3)].map((_,i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3.5 border-b border-border last:border-b-0">
            <div className="w-5 h-5 rounded-full bg-muted shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3.5 bg-muted rounded w-1/2" />
              <div className="h-3 bg-muted rounded w-1/3" />
            </div>
            <div className="h-5 bg-muted rounded-full w-16 shrink-0" />
          </div>
        ))}
      </div>

      {/* Recent reports table */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <div className="px-4 py-3 border-b border-border">
          <div className="h-4 bg-muted rounded w-40" />
        </div>
        {[...Array(4)].map((_,i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3.5 border-b border-border last:border-b-0">
            <div className="w-4 h-4 bg-muted rounded shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3.5 bg-muted rounded w-2/5" />
              <div className="h-3 bg-muted rounded w-1/2" />
            </div>
            <div className="h-5 bg-muted rounded-full w-14 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  )
}
