// app/(app)/admin/approval-queue/loading.tsx
export default function ApprovalQueueLoading() {
  return (
    <div className="animate-pulse px-4 lg:px-6 pt-5 pb-8 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="h-6 bg-muted rounded-md w-40" />
          <div className="h-4 bg-muted rounded-md w-72" />
        </div>
        <div className="h-6 bg-muted rounded-full w-24 shrink-0" />
      </div>

      {/* Tab bar */}
      <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-xl w-fit">
        {['Pending', 'Approved', 'Rejected'].map(t => (
          <div key={t} className="h-9 bg-muted rounded-lg w-24" />
        ))}
      </div>

      {/* Queue rows */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3.5 border-b border-border last:border-b-0">
            <div className="w-5 h-5 rounded-full bg-muted shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="flex items-center gap-2">
                <div className="h-4 bg-muted rounded w-44" />
                <div className="h-4 bg-muted rounded w-16" />
              </div>
              <div className="flex items-center gap-2">
                <div className="h-3 bg-muted rounded w-32" />
                <div className="h-3 bg-muted rounded w-20" />
              </div>
            </div>
            <div className="h-8 bg-muted rounded-lg w-20 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  )
}
