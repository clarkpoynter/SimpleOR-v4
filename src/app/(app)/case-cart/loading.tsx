// app/(app)/case-cart/loading.tsx
export default function CaseCartLoading() {
  return (
    <div className="animate-pulse px-4 lg:px-6 pt-5 pb-8 space-y-4">
      <div className="space-y-1.5">
        <div className="h-6 bg-muted rounded-md w-28" />
        <div className="h-4 bg-muted rounded-md w-48" />
      </div>
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-4 border-b border-border last:border-b-0">
            <div className="w-11 h-11 rounded-lg bg-muted shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="h-4 bg-muted rounded w-44" />
                <div className="h-5 bg-muted rounded-md w-20" />
              </div>
              <div className="h-3 bg-muted rounded w-32" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
