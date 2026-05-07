// app/(app)/admin/templates/loading.tsx
export default function TemplatesLoading() {
  return (
    <div className="animate-pulse px-4 lg:px-6 pt-5 pb-8 space-y-5">
      <div className="space-y-1.5">
        <div className="h-6 bg-muted rounded-md w-24" />
        <div className="h-4 bg-muted rounded-md w-64" />
      </div>
      <div className="h-10 bg-muted/50 rounded-xl" />
      {[0, 1, 2].map(section => (
        <div key={section} className="bg-card rounded-xl border border-border overflow-hidden">
          <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border">
            <div className="w-7 h-7 rounded-lg bg-muted shrink-0" />
            <div className="flex-1 space-y-1">
              <div className="h-4 bg-muted rounded w-32" />
              <div className="h-3 bg-muted rounded w-24" />
            </div>
          </div>
          {[...Array(3)].map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3.5 border-b border-border last:border-b-0">
              <div className="w-8 h-8 rounded-lg bg-muted shrink-0" />
              <div className="flex-1 space-y-1.5">
                <div className="h-4 bg-muted rounded w-40" />
                <div className="h-3 bg-muted rounded w-28" />
              </div>
              <div className="h-3 bg-muted rounded w-12 shrink-0" />
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
