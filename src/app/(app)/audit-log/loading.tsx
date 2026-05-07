// app/(app)/audit-log/loading.tsx
export default function AuditLogLoading() {
  return (
    <div className="animate-pulse px-4 lg:px-6 pt-5 pb-8 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="h-6 bg-muted rounded-md w-24" />
          <div className="h-4 bg-muted rounded-md w-72" />
        </div>
        <div className="h-8 bg-muted rounded-lg w-40 shrink-0" />
      </div>
      <div className="flex gap-2">
        <div className="flex-1 h-10 bg-muted rounded-xl" />
        <div className="w-24 h-10 bg-muted rounded-xl" />
      </div>
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <div className="h-9 bg-muted/30 border-b border-border" />
        {[...Array(8)].map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-3 border-b border-border last:border-b-0">
            <div className="w-32 space-y-1 shrink-0">
              <div className="h-3 bg-muted rounded w-full" />
              <div className="h-2.5 bg-muted rounded w-3/4" />
            </div>
            <div className="flex-1 space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="h-4 bg-muted rounded-md w-28" />
                <div className="h-4 bg-muted rounded w-20" />
              </div>
              <div className="h-3 bg-muted rounded w-48" />
            </div>
            <div className="w-24 h-3 bg-muted rounded shrink-0 hidden lg:block" />
          </div>
        ))}
      </div>
    </div>
  )
}
