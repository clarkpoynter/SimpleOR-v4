// app/(app)/case-cart/page.tsx
// Landing page for case_cart_staff.
// Lists all today's cases and links directly into /cases/[caseId]/cart.
// Functionally identical to /cases but the default action is "Cart" not "Workflow"
// and the nav title matches what case cart staff expect to see.
import Link from 'next/link'
import { requirePermission } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { ShoppingCart, AlertTriangle, ChevronRight } from 'lucide-react'

export const metadata = { title: 'Case Cart — SimpleOR' }

const STATUS_CONFIG: Record<string, { label: string; badge: string }> = {
  in_progress: { label: 'In Progress', badge: 'badge-in-progress' },
  in_prep:     { label: 'In Prep',     badge: 'badge-in-progress'  },
  scheduled:   { label: 'Scheduled',   badge: 'badge-scheduled'    },
  completed:   { label: 'Completed',   badge: 'badge-completed'    },
  flagged:     { label: 'Flagged',     badge: 'badge-flagged'      },
  cancelled:   { label: 'Cancelled',   badge: 'badge-cancelled'    },
}

const STATUS_ORDER: Record<string, number> = {
  in_progress: 0, in_prep: 1, scheduled: 2, completed: 3, cancelled: 4,
}

export default async function CaseCartPage() {
  const user     = await requirePermission('canCreateCartChecklist')
  const supabase = createSupabaseServerClient()
  const today    = new Date().toISOString().split('T')[0]

  const [casesRes, missingRes] = await Promise.all([
    supabase
      .from('cases')
      .select('id, procedure_name_snapshot, or_room, scheduled_at, status, surgeon_name')
      .eq('facility_id', user.facilityId)
      .gte('scheduled_at', `${today}T00:00:00`)
      .lte('scheduled_at', `${today}T23:59:59`)
      .order('scheduled_at', { ascending: true })
      .limit(50),
    supabase
      .from('missing_item_reports')
      .select('case_id')
      .eq('facility_id', user.facilityId)
      .eq('was_resolved', false)
      .gte('reported_at', `${today}T00:00:00`),
  ])

  const openReportCaseIds = new Set((missingRes.data ?? []).map(r => r.case_id))
  const sorted = [...(casesRes.data ?? [])].sort(
    (a, b) => (STATUS_ORDER[a.status] ?? 99) - (STATUS_ORDER[b.status] ?? 99)
  )

  return (
    <div className="pb-8">
      <div className="px-4 lg:px-6 pt-5 pb-4">
        <h1 className="text-lg font-semibold tracking-tight">Case Cart</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          {formatDate(new Date())} · {sorted.length} case{sorted.length !== 1 ? 's' : ''} today
        </p>
      </div>

      <div className="px-4 lg:px-6">
        {sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center bg-card rounded-xl border border-border">
            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
              <ShoppingCart className="w-6 h-6 text-muted-foreground" />
            </div>
            <p className="text-sm font-medium">No cases today</p>
            <p className="text-xs text-muted-foreground mt-1">
              Cases will appear here when added to the schedule.
            </p>
          </div>
        ) : (
          <div className="bg-card rounded-xl border border-border overflow-hidden">
            <ul className="divide-y divide-border">
              {sorted.map(c => {
                const cfg           = STATUS_CONFIG[c.status] ?? STATUS_CONFIG.scheduled
                const hasOpenReport = openReportCaseIds.has(c.id)
                const isClosed      = ['completed', 'cancelled'].includes(c.status)

                return (
                  <li key={c.id} className="relative">
                    {hasOpenReport && (
                      <div className="absolute left-0 top-0 bottom-0 w-0.5 rounded-full"
                           style={{ background: 'hsl(var(--flagged))' }} />
                    )}
                    <Link
                      href={`/cases/${c.id}/cart`}
                      className="flex items-center gap-3 px-4 py-4 hover:bg-muted/30 transition-colors group tap-target"
                    >
                      {/* OR room block */}
                      <div className="shrink-0 w-11 h-11 rounded-lg bg-muted flex flex-col items-center justify-center">
                        <span className="text-[9px] font-semibold text-muted-foreground uppercase tracking-wide leading-none">OR</span>
                        <span className="text-sm font-bold text-foreground leading-tight">
                          {c.or_room?.replace(/[^0-9]/g, '') || '?'}
                        </span>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold truncate">{c.procedure_name_snapshot}</span>
                          <span className={cfg.badge}>{cfg.label}</span>
                          {hasOpenReport && (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" style={{ color: 'hsl(var(--flagged))' }} />
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
                          <span className="tabular-nums font-medium">{formatTime(c.scheduled_at)}</span>
                          {c.surgeon_name && <><span>·</span><span className="truncate">{c.surgeon_name}</span></>}
                        </div>
                      </div>

                      {/* CTA label */}
                      <div className="shrink-0 flex items-center gap-2">
                        {!isClosed && (
                          <span className="hidden sm:flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-lg"
                                style={{ background: 'hsl(var(--primary) / 0.08)', color: 'hsl(var(--primary))' }}>
                            <ShoppingCart className="w-3 h-3" />
                            Cart
                          </span>
                        )}
                        <ChevronRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

function formatDate(d: Date) {
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
}
function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
}
