// app/(app)/spd/loading.tsx
export default function SPDLoading() {
  return (
    <div className="animate-pulse px-4 lg:px-6 pt-5 pb-8 space-y-4">
      <div className="flex items-center justify-between">
        <div className="space-y-1.5">
          <div className="h-6 bg-muted rounded-md w-32" />
          <div className="h-4 bg-muted rounded-md w-48" />
        </div>
        <div className="h-9 bg-muted rounded-lg w-24" />
      </div>
      <div className="flex gap-2">
        <div className="flex-1 h-10 bg-muted rounded-xl" />
        <div className="w-20 h-10 bg-muted rounded-xl" />
      </div>
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-4 border-b border-border last:border-b-0">
            <div className="w-9 h-9 rounded-lg bg-muted shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="h-4 bg-muted rounded w-44" />
                <div className="h-5 bg-muted rounded-md w-20" />
              </div>
              <div className="h-3 bg-muted rounded w-32" />
            </div>
            <div className="h-3 bg-muted rounded w-12 shrink-0 hidden sm:block" />
          </div>
        ))}
      </div>
    </div>
  )
}
