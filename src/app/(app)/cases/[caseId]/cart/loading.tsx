// app/(app)/cases/[caseId]/cart/loading.tsx
export default function CartLoading() {
  return (
    <div className="animate-pulse px-4 lg:px-6 pt-4 pb-8 space-y-4">
      <div className="h-5 bg-muted rounded w-20" />
      <div className="bg-card rounded-xl border border-border p-4 space-y-2.5">
        <div className="h-5 bg-muted rounded w-16" />
        <div className="h-6 bg-muted rounded w-2/3" />
        <div className="h-4 bg-muted rounded w-1/2" />
      </div>
      <div className="bg-card rounded-xl border border-border p-4 space-y-3">
        <div className="flex justify-between">
          <div className="h-4 bg-muted rounded w-32" />
          <div className="h-4 bg-muted rounded w-10" />
        </div>
        <div className="h-2.5 bg-muted rounded-full" />
        <div className="h-3 bg-muted rounded w-40" />
      </div>
      {['Implants', 'Sutures', 'Supplies'].map(g => (
        <div key={g} className="bg-card rounded-xl border border-border overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <div className="h-4 bg-muted rounded w-20" />
            <div className="h-4 bg-muted rounded w-10" />
          </div>
          {[...Array(3)].map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3.5 border-b border-border last:border-b-0">
              <div className="w-5 h-5 bg-muted rounded-full shrink-0" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 bg-muted rounded w-1/2" />
                <div className="h-3 bg-muted rounded w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ))}
      <div className="h-12 bg-muted rounded-xl" />
    </div>
  )
}
