// app/(app)/cases/[caseId]/workflow/loading.tsx
export default function WorkflowLoading() {
  return (
    <div className="animate-pulse px-4 lg:px-6 pt-4 pb-8 space-y-4">
      {/* Back link */}
      <div className="h-5 bg-muted rounded w-16" />

      {/* Case header card */}
      <div className="bg-card rounded-xl border border-border p-4 space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2 flex-1">
            <div className="h-5 bg-muted rounded w-20" />
            <div className="h-6 bg-muted rounded w-2/3" />
            <div className="h-4 bg-muted rounded w-1/2" />
          </div>
          <div className="space-y-1.5">
            <div className="h-4 bg-muted rounded w-24" />
            <div className="h-4 bg-muted rounded w-20" />
          </div>
        </div>
      </div>

      {/* Progress card */}
      <div className="bg-card rounded-xl border border-border p-4 space-y-3">
        <div className="flex justify-between">
          <div className="space-y-1.5">
            <div className="h-4 bg-muted rounded w-32" />
            <div className="h-3 bg-muted rounded w-24" />
          </div>
          <div className="h-4 bg-muted rounded w-10" />
        </div>
        <div className="h-2.5 bg-muted rounded-full" />
      </div>

      {/* Steps */}
      {[...Array(5)].map((_, i) => (
        <div key={i} className="bg-card rounded-xl border border-border overflow-hidden">
          <div className="flex items-center gap-3 px-4 py-3.5">
            <div className={`w-5 h-5 rounded-full shrink-0 ${i === 0 ? 'bg-primary/20' : 'bg-muted'}`} />
            <div className="flex-1 space-y-1.5">
              <div className="h-3.5 bg-muted rounded w-1/2" />
              <div className="h-3 bg-muted rounded w-1/3" />
            </div>
            <div className="w-4 h-4 bg-muted rounded shrink-0" />
          </div>
          {/* Expanded first step */}
          {i === 0 && (
            <div className="border-t border-border px-4 pb-4 pt-3 space-y-3">
              <div className="h-3 bg-muted rounded w-32" />
              <div className="space-y-1.5">
                {[...Array(3)].map((_, j) => (
                  <div key={j} className="h-8 bg-muted/50 rounded-lg" />
                ))}
              </div>
              <div className="flex gap-2 pt-1">
                <div className="flex-1 h-11 bg-muted rounded-xl" />
                <div className="w-11 h-11 bg-muted rounded-xl" />
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
