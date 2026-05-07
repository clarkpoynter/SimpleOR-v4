// app/(app)/spd/[trayId]/loading.tsx
// Shown by Next.js while the server component fetches checklist data.
export default function TrayChecklistLoading() {
  return (
    <div className="animate-pulse px-4 lg:px-6 pt-4 pb-8 space-y-4">
      {/* Back link */}
      <div className="h-5 bg-muted rounded w-20" />

      {/* Header */}
      <div className="pt-4 space-y-2">
        <div className="flex items-center gap-2">
          <div className="h-5 bg-muted rounded-full w-20" />
          <div className="h-5 bg-muted rounded w-12" />
        </div>
        <div className="h-7 bg-muted rounded w-2/3" />
        <div className="h-4 bg-muted rounded w-1/2" />
      </div>

      {/* Progress card */}
      <div className="bg-card rounded-xl border border-border p-4 space-y-3">
        <div className="flex justify-between">
          <div className="h-4 bg-muted rounded w-32" />
          <div className="h-4 bg-muted rounded w-12" />
        </div>
        <div className="h-2.5 bg-muted rounded-full" />
        <div className="h-3 bg-muted rounded w-40" />
      </div>

      {/* Items card */}
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <div className="px-4 py-3 border-b border-border">
          <div className="h-4 bg-muted rounded w-16" />
        </div>
        {[...Array(8)].map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3.5 border-b border-border last:border-b-0">
            <div className="w-5 h-5 bg-muted rounded-full shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3.5 bg-muted rounded w-1/2" />
              <div className="h-3 bg-muted rounded w-1/3" />
            </div>
            <div className="h-7 bg-muted rounded w-16 shrink-0" />
          </div>
        ))}
      </div>

      {/* CTA */}
      <div className="h-12 bg-muted rounded-xl" />
    </div>
  )
}
