// app/(app)/dashboard/page.tsx
// Operational control center.
// Server Component — all data fetched here, passed to client components.
import { Suspense } from 'react'
import { requireSession } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { fetchDashboardData } from '@/lib/db/dashboard'
import { hasPermission } from '@/types/roles'
import { AlertBanner, ModuleCards, TodayCaseList, ActivityFeed } from '@/components/dashboard/DashboardClient'
import { DashboardSkeleton } from '@/components/dashboard/DashboardSkeleton'
import { SessionProvider } from '@/components/shared/SessionContext'

export const metadata = { title: 'Dashboard — SimpleOR' }
export const revalidate = 60

export default async function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  )
}

async function DashboardContent() {
  const user     = await requireSession()
  const supabase = createSupabaseServerClient()
  const data     = await fetchDashboardData(supabase, user.facilityId, user.role)
  const today    = new Date()
  const shift    = getShift(today)

  return (
    <div className="pb-8">

      {/* ── HEADER ─────────────────────────────────────────────────────── */}
      <div className="px-4 lg:px-6 pt-5 pb-4">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-tight truncate">
              {getGreeting(user.displayName.split(' ')[0])}
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              {formatDate(today)}
            </p>
          </div>
          <span className="shrink-0 text-xs font-medium px-2.5 py-1 rounded-md"
                style={{ background: shift.bg, color: shift.color }}>
            {shift.name}
          </span>
        </div>
      </div>

      <div className="px-4 lg:px-6 space-y-5">

        {/* ── ALERTS ─────────────────────────────────────────────────────── */}
        {data.alerts.length > 0 && (
          <SessionProvider user={user}>
            <AlertBanner alerts={data.alerts} />
          </SessionProvider>
        )}

        {/* ── QUICK STATS ────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard
            label="Trays completed"
            value={data.stats.traysCompletedToday}
            subValue={data.stats.traysFlaggedToday > 0
              ? `${data.stats.traysFlaggedToday} flagged`
              : undefined}
            subColor="flagged"
            iconBg="bg-teal-50 dark:bg-teal-900/30"
            iconColor="text-teal-600 dark:text-teal-400"
            icon={
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
                   strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>
              </svg>
            }
          />
          <StatCard
            label="Missing items"
            value={data.stats.missingItemsToday}
            subValue={data.stats.missingItemsWithDelay > 0
              ? `${data.stats.missingItemsWithDelay} caused delay`
              : 'no delays'}
            subColor={data.stats.missingItemsWithDelay > 0 ? 'flagged' : 'success'}
            iconBg={data.stats.missingItemsToday > 0
              ? 'bg-amber-50 dark:bg-amber-900/30'
              : 'bg-emerald-50 dark:bg-emerald-900/30'}
            iconColor={data.stats.missingItemsToday > 0
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-emerald-600 dark:text-emerald-400'}
            icon={
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
                   strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                <path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
              </svg>
            }
          />
          <StatCard
            label="Active cases"
            value={data.stats.activeCases}
            subValue={`${data.stats.completedCasesToday} completed today`}
            subColor="muted"
            iconBg="bg-blue-50 dark:bg-blue-900/30"
            iconColor="text-blue-600 dark:text-blue-400"
            href="/cases"
            icon={
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
                   strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
              </svg>
            }
          />
          <StatCard
            label="Extra items logged"
            value={data.stats.extraItemsToday}
            subValue={
              hasPermission(user.role, 'canReviewApprovalQueue') && data.stats.pendingApprovals > 0
                ? `${data.stats.pendingApprovals} pending review`
                : undefined
            }
            subColor="info"
            iconBg="bg-purple-50 dark:bg-purple-900/30"
            iconColor="text-purple-600 dark:text-purple-400"
            href={hasPermission(user.role, 'canReviewApprovalQueue') ? '/approvals' : undefined}
            icon={
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
                   strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                <path d="M12 5v14M5 12h14"/>
              </svg>
            }
          />
        </div>

        {/* ── MODULE CARDS ────────────────────────────────────────────────── */}
        <div>
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
            Workflow modules
          </h2>
          <SessionProvider user={user}>
            <ModuleCards moduleStatus={data.moduleStatus} />
          </SessionProvider>
        </div>

        {/* ── TODAY'S CASES + ACTIVITY ─────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          {/* Cases — 3/5 */}
          <div className="lg:col-span-3 bg-card rounded-xl border border-border overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3"
                 style={{ borderBottom: '1px solid hsl(var(--border))' }}>
              <h2 className="text-sm font-semibold">Today's cases</h2>
              <a href="/cases" className="text-xs font-medium hover:underline"
                 style={{ color: 'hsl(var(--primary))' }}>
                View all
              </a>
            </div>
            <SessionProvider user={user}>
              <TodayCaseList cases={data.todayCases} />
            </SessionProvider>
          </div>

          {/* Activity — 2/5 */}
          <div className="lg:col-span-2 bg-card rounded-xl border border-border overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3"
                 style={{ borderBottom: '1px solid hsl(var(--border))' }}>
              <h2 className="text-sm font-semibold">Recent activity</h2>
              {hasPermission(user.role, 'canViewAuditLog') && (
                <a href="/audit-log" className="text-xs font-medium hover:underline"
                   style={{ color: 'hsl(var(--primary))' }}>
                  Full log
                </a>
              )}
            </div>
            <SessionProvider user={user}>
              <ActivityFeed items={data.recentActivity} />
            </SessionProvider>
          </div>
        </div>

      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Server-renderable sub-components
// ─────────────────────────────────────────────────────────────────────────────

function StatCard({
  label, value, subValue, subColor, iconBg, iconColor, icon, href,
}: {
  label:      string
  value:      number
  subValue?:  string
  subColor?:  'flagged' | 'muted' | 'success' | 'info'
  iconBg:     string
  iconColor:  string
  icon:       React.ReactNode
  href?:      string
}) {
  const subColorVal = {
    flagged: 'hsl(var(--flagged))',
    muted:   'hsl(var(--muted-foreground))',
    success: 'hsl(var(--success))',
    info:    'hsl(220 90% 50%)',
  }[subColor ?? 'muted']

  const card = (
    <div className="bg-card rounded-xl border border-border p-4 h-full transition-all hover:shadow-sm">
      <div className={`w-9 h-9 rounded-xl ${iconBg} ${iconColor} flex items-center justify-center mb-3`}>
        {icon}
      </div>
      <p className="text-2xl font-semibold tabular-nums tracking-tight leading-none">{value}</p>
      <p className="text-xs text-muted-foreground mt-1 leading-tight">{label}</p>
      {subValue && (
        <p className="text-[10px] mt-1.5 font-medium leading-tight" style={{ color: subColorVal }}>
          {subValue}
        </p>
      )}
    </div>
  )

  return href ? <a href={href} className="block">{card}</a> : card
}

// ─────────────────────────────────────────────────────────────────────────────
// Pure helpers (no imports needed)
// ─────────────────────────────────────────────────────────────────────────────

function getGreeting(name: string) {
  const h = new Date().getHours()
  if (h < 12) return `Good morning, ${name}`
  if (h < 17) return `Good afternoon, ${name}`
  return `Good evening, ${name}`
}

function formatDate(d: Date) {
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
}

function getShift(d: Date) {
  const h = d.getHours()
  if (h >= 6 && h < 14)  return { name: 'Day shift',     label: '6 AM – 2 PM',   bg: 'hsl(50 90% 92%)',  color: 'hsl(40 90% 35%)' }
  if (h >= 14 && h < 22) return { name: 'Evening shift',  label: '2 PM – 10 PM',  bg: 'hsl(220 80% 93%)', color: 'hsl(220 70% 45%)' }
  return                         { name: 'Night shift',   label: '10 PM – 6 AM',  bg: 'hsl(260 50% 92%)', color: 'hsl(260 60% 45%)' }
}
