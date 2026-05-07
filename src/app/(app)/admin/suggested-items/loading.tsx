// app/(app)/admin/suggested-items/loading.tsx
export default function SuggestedItemsLoading() {
  return (
    <div className="animate-pulse px-4 lg:px-6 pt-5 pb-8 space-y-4">
      {/* Header */}
      <div className="space-y-2">
        <div className="h-6 bg-muted rounded-md w-40" />
        <div className="h-4 bg-muted rounded-md w-80" />
      </div>

      {/* Banner */}
      <div className="h-10 bg-muted/50 rounded-xl" />

      {/* Search */}
      <div className="h-10 bg-muted rounded-xl" />

      {/* Cards */}
      {[...Array(4)].map((_, i) => (
        <div key={i} className="bg-card rounded-xl border border-border p-4 space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-2.5 h-2.5 rounded-full bg-muted mt-1 shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-2">
                <div className="h-4 bg-muted rounded w-40" />
                <div className="h-4 bg-muted rounded-full w-20" />
                <div className="h-4 bg-muted rounded w-16" />
              </div>
              <div className="flex items-center gap-3">
                <div className="h-3 bg-muted rounded w-16" />
                <div className="h-3 bg-muted rounded w-32" />
              </div>
              <div className="flex items-center gap-2">
                <div className="h-5 bg-muted rounded-full w-20" />
                <div className="h-5 bg-muted rounded-full w-16" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
