// app/(app)/reports/page.tsx
// Operational reporting dashboard.
// All data fetched server-side with URL searchParam filters.
// Charts are pure SVG — no chart library dependency.
// Client component only for the filter controls.
import { Suspense } from 'react'
import { requirePermission } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { fetchReportsData } from '@/lib/db/reports'
import { ReportFilters } from '@/components/reports/ReportFilters'
import { BarChart, RateBar } from '@/components/reports/BarChart'
import {
  AlertTriangle, CheckCircle2, TrendingUp, Activity,
  FlaskConical, ShoppingCart, Stethoscope, Eye,
} from 'lucide-react'

export const metadata = { title: 'Reports — SimpleOR' }

// Revalidate every 5 minutes — reports don't need to be real-time
export const revalidate = 300

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: { serviceLineId?: string; procedureId?: string; since?: string; until?: string }
}) {
  return (
    <Suspense fallback={<ReportsLoading />}>
      <ReportsContent searchParams={searchParams} />
    </Suspense>
  )
}

async function ReportsContent({
  searchParams,
}: {
  searchParams: { serviceLineId?: string; procedureId?: string; since?: string; until?: string }
}) {
  const user     = await requirePermission('canViewFacilityReports')
  const supabase = createSupabaseServerClient()

  const filters = {
    serviceLineId: searchParams.serviceLineId,
    procedureId:   searchParams.procedureId,
    since:         searchParams.since,
    until:         searchParams.until,
  }

  const data = await fetchReportsData(supabase, user.facilityId, filters)
  const m    = data.metrics

  // Determine rate bar color
  const trayColor   = m.trayCompletionRate >= 0.9 ? 'success' as const : m.trayCompletionRate >= 0.7 ? 'warning' as const : 'danger' as const
  const cartColor   = m.cartCompletionRate >= 0.9 ? 'success' as const : m.cartCompletionRate >= 0.7 ? 'warning' as const : 'danger' as const
  const fcRateColor = m.falseCompletionRate === 0 ? 'success' as const : m.falseCompletionRate < 0.1 ? 'warning' as const : 'danger' as const

  // Build bar chart data for stage breakdown
  const maxStagePct = Math.max(...data.stageBreakdown.map(s => s.count), 1)
  const stageBars = data.stageBreakdown.map(s => ({
    label:    s.label,
    value:    s.count,
    max:      maxStagePct,
    warning:  s.withDelay > 0,
    sublabel: s.withDelay > 0 ? `${s.withDelay} delays` : undefined,
  }))

  // Build bar chart for top missing items
  const maxItemCount = Math.max(...data.topMissingItems.map(i => i.count), 1)
  const itemBars = data.topMissingItems.slice(0, 6).map(item => ({
    label:    item.itemName.split(' ')[0],  // first word only — truncated
    value:    item.count,
    max:      maxItemCount,
    warning:  item.delayCount > 0,
    sublabel: item.delayCount > 0 ? `${item.delayCount}× delay` : undefined,
  }))

  const STAGE_LABELS: Record<string, string> = {
    tray_prep: 'Tray prep', case_cart: 'Case cart', in_room_workflow: 'In-room',
  }
  const STAGE_ICONS: Record<string, React.ReactNode> = {
    tray_prep:        <FlaskConical className="w-3 h-3" />,
    case_cart:        <ShoppingCart className="w-3 h-3" />,
    in_room_workflow: <Stethoscope className="w-3 h-3" />,
  }

  const periodLabel = filters.since
    ? `${new Date(filters.since).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – now`
    : 'Last 90 days'

  return (
    <div className="pb-8">
      {/* Header */}
      <div className="px-4 lg:px-6 pt-5 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Reports</h1>
            <p className="text-sm text-muted-foreground mt-0.5">{periodLabel} · Facility accountability metrics</p>
          </div>
          <span className="badge-pending tabular-nums shrink-0">
            {m.totalCases} cases
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="px-4 lg:px-6 pb-5">
        <ReportFilters
          serviceLines={data.serviceLines}
          procedures={data.procedures}
          current={filters}
        />
      </div>

      <div className="px-4 lg:px-6 space-y-5">

        {/* ── TOP SUMMARY METRICS ─────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricCard
            label="Missing items"
            value={m.missingItemsTotal}
            sub={m.missingItemsWithDelay > 0 ? `${m.missingItemsWithDelay} caused delay` : 'no delays'}
            subColor={m.missingItemsWithDelay > 0 ? 'flagged' : 'success'}
            icon={<AlertTriangle className="w-4 h-4" />}
            iconBg="bg-amber-50 text-amber-600"
          />
          <MetricCard
            label="False completions"
            value={m.falseCompletionCount}
            sub={`${pct(m.falseCompletionRate)} of cases`}
            subColor={m.falseCompletionCount > 0 ? 'flagged' : 'success'}
            icon={<Eye className="w-4 h-4" />}
            iconBg={m.falseCompletionCount > 0 ? 'bg-orange-50 text-orange-600' : 'bg-emerald-50 text-emerald-600'}
            tooltip="Upstream marked complete, but OR issue still occurred"
          />
          <MetricCard
            label="Extra items logged"
            value={m.extraItemsLogged}
            sub="case-level suggestions"
            subColor="muted"
            icon={<TrendingUp className="w-4 h-4" />}
            iconBg="bg-purple-50 text-purple-600"
          />
          <MetricCard
            label="Open reports"
            value={m.openReports}
            sub={m.openReports === 0 ? 'all resolved' : 'need resolution'}
            subColor={m.openReports > 0 ? 'flagged' : 'success'}
            icon={<Activity className="w-4 h-4" />}
            iconBg={m.openReports > 0 ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'}
          />
        </div>

        {/* ── COMPLETION RATES ────────────────────────────────────── */}
        <Card title="Checklist completion rates" subtitle="How often upstream preparation is completed before OR">
          <div className="space-y-4">
            <RateBar
              label="Tray checklists"
              rate={m.trayCompletionRate}
              color={trayColor}
              sublabel={`${m.totalCases > 0 ? Math.round(m.trayCompletionRate * 100) : 0}% of ${data.filters.since ? '' : 'all'} trays completed`}
            />
            <RateBar
              label="Case cart checklists"
              rate={m.cartCompletionRate}
              color={cartColor}
              sublabel={`${Math.round(m.cartCompletionRate * 100)}% of carts completed`}
            />
            <RateBar
              label="False completion rate"
              rate={1 - m.falseCompletionRate}  // inverted — higher is better
              color={fcRateColor}
              sublabel={`${m.falseCompletionCount} case${m.falseCompletionCount !== 1 ? 's' : ''} with upstream OK but OR issue`}
            />
          </div>
          <div className="mt-4 pt-3 border-t border-border">
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              <strong className="text-foreground">False completion</strong> — upstream checklist was marked complete, but a missing item report was filed in-room. This is the system catching gaps that upstream processes missed.
            </p>
          </div>
        </Card>

        {/* ── TWO COLUMNS: stage breakdown + top items ────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          {/* Stage breakdown chart */}
          <Card
            title="Missing items by stage"
            subtitle="Where gaps are discovered"
          >
            {m.missingItemsTotal === 0 ? (
              <EmptyMetric message="No missing item reports in this period." />
            ) : (
              <>
                <BarChart bars={stageBars} height={140} />
                <div className="mt-4 space-y-2">
                  {data.stageBreakdown.map(s => (
                    <div key={s.stage} className="flex items-center gap-2">
                      <span className="text-muted-foreground">{STAGE_ICONS[s.stage]}</span>
                      <span className="text-xs font-medium w-20">{s.label}</span>
                      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width:      `${s.pct * 100}%`,
                            background: s.withDelay > 0 ? 'hsl(var(--flagged))' : 'hsl(var(--primary))',
                          }}
                        />
                      </div>
                      <span className="text-xs tabular-nums text-muted-foreground w-6 text-right">{s.count}</span>
                      {s.withDelay > 0 && (
                        <span className="text-[10px] font-medium" style={{ color: 'hsl(var(--flagged))' }}>
                          {s.withDelay}× delay
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </Card>

          {/* Top missing items */}
          <Card
            title="Top missing items"
            subtitle="By frequency across all cases"
          >
            {data.topMissingItems.length === 0 ? (
              <EmptyMetric message="No missing items logged in this period." />
            ) : (
              <div className="space-y-2.5">
                {data.topMissingItems.map((item, i) => (
                  <div key={item.itemName} className="flex items-center gap-2.5">
                    <span className="text-[10px] font-bold tabular-nums text-muted-foreground w-4 shrink-0">
                      {i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-medium truncate">{item.itemName}</span>
                        {item.delayCount > 0 && (
                          <span className="badge-flagged">{item.delayCount}× delay</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-xs text-muted-foreground">
                        <span className="capitalize">{item.category}</span>
                        <span>·</span>
                        <span className="flex items-center gap-0.5">
                          {STAGE_ICONS[item.stage]}
                          {STAGE_LABELS[item.stage] ?? item.stage}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width:      `${(item.count / Math.max(...data.topMissingItems.map(i => i.count), 1)) * 100}%`,
                            background: item.delayCount > 0 ? 'hsl(var(--flagged))' : 'hsl(var(--primary))',
                          }}
                        />
                      </div>
                      <span className="text-xs font-semibold tabular-nums w-6 text-right">{item.count}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* ── TOP FAILING TRAYS ───────────────────────────────────── */}
        {data.topFailingTrays.length > 0 && (
          <Card title="Tray flag rate" subtitle="Trays with the highest rate of flagged checklists">
            <div className="space-y-3">
              {data.topFailingTrays.map(tray => (
                <div key={tray.trayName} className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-lg bg-teal-50 flex items-center justify-center shrink-0">
                    <FlaskConical className="w-3.5 h-3.5 text-teal-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium truncate">{tray.trayName}</span>
                      <span className="text-xs text-muted-foreground tabular-nums ml-2 shrink-0">
                        {tray.flaggedRuns}/{tray.totalRuns} runs
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width:      `${tray.failRate * 100}%`,
                          background: tray.failRate > 0.2 ? 'hsl(var(--flagged))' : tray.failRate > 0 ? 'hsl(var(--warning))' : 'hsl(var(--success))',
                        }}
                      />
                    </div>
                  </div>
                  <span className="text-xs font-semibold tabular-nums shrink-0 w-10 text-right"
                        style={{ color: tray.failRate > 0.2 ? 'hsl(var(--flagged))' : tray.failRate > 0 ? 'hsl(var(--warning))' : 'hsl(var(--success))' }}>
                    {Math.round(tray.failRate * 100)}%
                  </span>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* ── FALSE COMPLETION CASES ──────────────────────────────── */}
        <Card
          title="False completion cases"
          subtitle="Upstream marked complete — OR issue still occurred. These are the system's most important signals."
        >
          {data.falseCompletionCases.length === 0 ? (
            <div className="flex items-center gap-3 py-4">
              <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: 'hsl(var(--success))' }} />
              <p className="text-sm font-medium" style={{ color: 'hsl(var(--success))' }}>
                No false completions in this period
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border -mx-4">
              {data.falseCompletionCases.map(c => (
                <li key={c.caseId} className="flex items-start gap-3 px-4 py-3.5">
                  <div className="shrink-0 mt-0.5">
                    {c.causedDelay
                      ? <AlertTriangle className="w-4 h-4" style={{ color: 'hsl(var(--destructive))' }} />
                      : <AlertTriangle className="w-4 h-4" style={{ color: 'hsl(var(--flagged))' }} />
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium">{c.procedureName}</span>
                      {c.causedDelay && <span className="badge-flagged">Caused delay</span>}
                      <span className={c.upstreamStatus === 'flagged_upstream' ? 'badge-in-progress' : 'badge-completed'}>
                        {c.upstreamStatus === 'flagged_upstream' ? 'Upstream flagged' : 'Upstream clean'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground flex-wrap">
                      <span>{c.orRoom}</span>
                      <span>·</span>
                      <span>{new Date(c.scheduledAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                      {c.surgeonName && <><span>·</span><span>{c.surgeonName}</span></>}
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {c.missingItems.slice(0, 3).map(item => (
                        <span key={item} className="text-[10px] border border-border px-1.5 py-0.5 rounded text-muted-foreground">
                          {item}
                        </span>
                      ))}
                      {c.missingItems.length > 3 && (
                        <span className="text-[10px] text-muted-foreground">+{c.missingItems.length - 3} more</span>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* ── RECENT REPORTS TABLE ────────────────────────────────── */}
        <Card title="Recent missing item reports" subtitle="All stages, most recent first">
          {data.recentReports.length === 0 ? (
            <EmptyMetric message="No missing item reports in this period." />
          ) : (
            <div className="overflow-x-auto -mx-4">
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ borderBottom: '1px solid hsl(var(--border))' }}>
                    {['Item', 'Stage', 'Procedure', 'Delay', 'Status', 'Reported'].map(h => (
                      <th key={h} className="px-4 py-2.5 text-left text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.recentReports.map(r => (
                    <tr key={r.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 font-medium max-w-[180px] truncate">{r.itemName}</td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          {STAGE_ICONS[r.stage]}
                          {STAGE_LABELS[r.stage] ?? r.stage}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground max-w-[140px] truncate">
                        {r.procedureName ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        {r.causedDelay
                          ? <span className="badge-flagged">Yes</span>
                          : <span className="text-xs text-muted-foreground">—</span>
                        }
                      </td>
                      <td className="px-4 py-3">
                        <span className={r.wasResolved ? 'badge-completed' : 'badge-in-progress'}>
                          {r.wasResolved ? 'Resolved' : 'Open'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(r.reportedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

      </div>
    </div>
  )
}

// ── Sub-components ────────────────────────────────────────────────────────────

function MetricCard({
  label, value, sub, subColor, icon, iconBg, tooltip,
}: {
  label:     string
  value:     number
  sub?:      string
  subColor?: string
  icon:      React.ReactNode
  iconBg:    string
  tooltip?:  string
}) {
  const subColorVal: Record<string, string> = {
    flagged: 'hsl(var(--flagged))',
    success: 'hsl(var(--success))',
    muted:   'hsl(var(--muted-foreground))',
  }

  return (
    <div className="bg-card rounded-xl border border-border p-4" title={tooltip}>
      <div className={`w-9 h-9 rounded-xl ${iconBg} flex items-center justify-center mb-3`}>
        {icon}
      </div>
      <p className="text-2xl font-semibold tabular-nums tracking-tight leading-none">{value}</p>
      <p className="text-xs text-muted-foreground mt-1">{label}</p>
      {sub && (
        <p className="text-[10px] font-medium mt-1.5" style={{ color: subColorVal[subColor ?? 'muted'] }}>
          {sub}
        </p>
      )}
    </div>
  )
}

function Card({
  title, subtitle, children,
}: {
  title:    string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      <div className="px-4 py-3.5" style={{ borderBottom: '1px solid hsl(var(--border))' }}>
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}

function EmptyMetric({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2.5 py-4">
      <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'hsl(var(--success))' }} />
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  )
}

function pct(rate: number) {
  return `${Math.round(rate * 100)}%`
}

// ── Loading skeleton ──────────────────────────────────────────────────────────

function ReportsLoading() {
  return (
    <div className="animate-pulse px-4 lg:px-6 pt-5 pb-8 space-y-5">
      <div className="flex justify-between">
        <div className="space-y-1.5">
          <div className="h-6 bg-muted rounded w-24" />
          <div className="h-4 bg-muted rounded w-48" />
        </div>
        <div className="h-6 bg-muted rounded-full w-20" />
      </div>
      <div className="flex gap-2">
        {[...Array(4)].map((_,i) => <div key={i} className="h-8 bg-muted rounded-lg w-20" />)}
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_,i) => (
          <div key={i} className="bg-card rounded-xl border border-border p-4 space-y-2">
            <div className="w-9 h-9 bg-muted rounded-xl" />
            <div className="h-7 bg-muted rounded w-12" />
            <div className="h-3 bg-muted rounded w-20" />
          </div>
        ))}
      </div>
      <div className="bg-card rounded-xl border border-border p-4 space-y-3">
        {[...Array(3)].map((_,i) => (
          <div key={i} className="space-y-1.5">
            <div className="flex justify-between">
              <div className="h-4 bg-muted rounded w-32" />
              <div className="h-4 bg-muted rounded w-10" />
            </div>
            <div className="h-2.5 bg-muted rounded-full" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[0,1].map(i => (
          <div key={i} className="bg-card rounded-xl border border-border p-4 space-y-3">
            <div className="h-4 bg-muted rounded w-32" />
            <div className="h-28 bg-muted/50 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  )
}
