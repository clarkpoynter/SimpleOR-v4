// app/(app)/admin/templates/[type]/[id]/loading.tsx
export default function TemplateDetailLoading() {
  return (
    <div className="animate-pulse px-4 lg:px-6 pt-4 pb-8 space-y-4">
      <div className="h-5 bg-muted rounded w-24" />
      <div className="bg-card rounded-xl border border-border p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="h-5 bg-muted rounded-full w-14" />
          <div className="h-4 bg-muted rounded w-10" />
        </div>
        <div className="h-7 bg-muted rounded w-1/2" />
        <div className="h-4 bg-muted rounded w-2/3" />
      </div>
      <div className="h-10 bg-muted/50 rounded-lg" />
      <div className="bg-card rounded-xl border border-border overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex justify-between">
          <div className="h-4 bg-muted rounded w-20" />
          <div className="h-4 bg-muted rounded w-24" />
        </div>
        {[...Array(6)].map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-4 border-b border-border last:border-b-0">
            <div className="w-8 h-8 bg-muted rounded shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-8 bg-muted rounded-lg w-1/2" />
              <div className="flex gap-2">
                <div className="h-7 bg-muted rounded-lg w-20" />
                <div className="h-7 bg-muted rounded-lg w-16" />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="h-14 bg-muted rounded-xl" />
    </div>
  )
}
