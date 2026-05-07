// =============================================================================
// app/(app)/spd/page.tsx — SPD Tray Prep list
// =============================================================================
import { requirePermission } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { PageHeader, StatusBadge, SectionCard, EmptyState, LoadingSkeleton } from '@/components/shell/PageHeader'
import { FlaskConical, Plus } from 'lucide-react'
import Link from 'next/link'

export const metadata = { title: 'SPD / Tray Prep — SimpleOR' }

export default async function SPDPage() {
  const user = await requirePermission('canCreateTrayChecklist')
  const supabase = createSupabaseServerClient()

  const { data: checklists } = await supabase
    .from('tray_checklists')
    .select('id, tray_name_snapshot, status, started_at, completed_at, or_room, cases(procedure_name_snapshot, scheduled_at, or_room)')
    .eq('facility_id', user.facilityId)
    .order('created_at', { ascending: false })
    .limit(30)

  return (
    <div>
      <PageHeader
        title="SPD / Tray Prep"
        description="Manage and verify tray preparation for today's cases."
      >
        {/* New tray checklist — wired in next phase */}
        <Link
          href="/spd/new"
          className="inline-flex items-center gap-2 text-sm font-medium px-3.5 py-2 rounded-lg tap-target"
          style={{ background: 'hsl(var(--primary))', color: 'white' }}
        >
          <Plus className="w-4 h-4" />
          New Tray
        </Link>
      </PageHeader>

      <div className="px-4 lg:px-6">
        <SectionCard>
          {!checklists || checklists.length === 0 ? (
            <EmptyState
              icon={<FlaskConical className="w-5 h-5 text-muted-foreground" />}
              title="No tray checklists yet"
              description="Start a new tray checklist to begin preparation for today's cases."
            />
          ) : (
            <ul className="divide-y divide-border">
              {checklists.map((cl) => {
                const caseData = cl.cases as { procedure_name_snapshot: string; scheduled_at: string; or_room: string } | null
                return (
                  <li key={cl.id}>
                    <Link
                      href={`/spd/${cl.id}`}
                      className="flex items-center gap-3 px-4 py-3.5 hover:bg-muted/40 transition-colors tap-target"
                    >
                      <div className="w-9 h-9 rounded-md bg-muted flex items-center justify-center shrink-0">
                        <FlaskConical className="w-4.5 h-4.5 text-muted-foreground" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium">{cl.tray_name_snapshot}</span>
                          <StatusBadge status={cl.status} />
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 truncate">
                          {caseData?.procedure_name_snapshot ?? 'Unassigned'} · {cl.or_room ?? caseData?.or_room ?? '—'}
                        </p>
                      </div>
                      <svg className="w-4 h-4 text-muted-foreground shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  )
}


// =============================================================================
// app/(app)/spd/[trayId]/page.tsx — Individual tray checklist execution
// =============================================================================
// FILE: app/(app)/spd/[trayId]/page.tsx

// import { requirePermission } from '@/lib/auth/session'
// import { createSupabaseServerClient } from '@/lib/supabase/server'
// import { PageHeader, StatusBadge } from '@/components/shell/PageHeader'
// import { TrayChecklistView } from '@/components/spd/TrayChecklistView'
// import { notFound } from 'next/navigation'

// export default async function TrayChecklistPage({ params }: { params: { trayId: string } }) {
//   const user = await requirePermission('canVerifyTrayChecklistItem')
//   const supabase = createSupabaseServerClient()
//   const { data: checklist } = await supabase
//     .from('tray_checklists')
//     .select('*, tray_checklist_items(*)')
//     .eq('id', params.trayId)
//     .eq('facility_id', user.facilityId)
//     .single()
//   if (!checklist) notFound()
//   return <TrayChecklistView checklist={checklist} user={user} />
// }
// [Full implementation in next build phase]


// =============================================================================
// app/(app)/cases/page.tsx — Case list (OR team)
// =============================================================================
import { requirePermission as requirePerm2 } from '@/lib/auth/session'
import { createSupabaseServerClient as createClient2 } from '@/lib/supabase/server'

export const casesMetadata = { title: 'Cases — SimpleOR' }

export async function CasesPage() {
  const user = await requirePerm2('canViewCases')
  const supabase = createClient2()
  const today = new Date().toISOString().split('T')[0]

  const { data: cases } = await supabase
    .from('cases')
    .select('id, procedure_name_snapshot, or_room, scheduled_at, status, surgeon_name, service_line_name_snapshot')
    .eq('facility_id', user.facilityId)
    .gte('scheduled_at', `${today}T00:00:00`)
    .order('scheduled_at', { ascending: true })
    .limit(20)

  return (
    <div>
      <PageHeader title="Cases" description="Today's surgical schedule and in-room workflows." />
      <div className="px-4 lg:px-6">
        <SectionCard>
          {!cases || cases.length === 0 ? (
            <EmptyState
              icon={null}
              title="No cases today"
              description="Cases will appear here when added to the schedule."
            />
          ) : (
            <ul className="divide-y divide-border">
              {cases.map((c) => (
                <li key={c.id}>
                  <Link href={`/cases/${c.id}/workflow`}
                        className="flex items-center gap-3 px-4 py-3.5 hover:bg-muted/40 transition-colors tap-target">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium">{c.procedure_name_snapshot}</span>
                        <StatusBadge status={c.status} />
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <span className="text-xs text-muted-foreground">{c.or_room}</span>
                        <span className="text-xs text-muted-foreground">·</span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(c.scheduled_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
                        </span>
                        {c.surgeon_name && <>
                          <span className="text-xs text-muted-foreground">·</span>
                          <span className="text-xs text-muted-foreground">{c.surgeon_name}</span>
                        </>}
                      </div>
                    </div>
                    <svg className="w-4 h-4 text-muted-foreground shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  )
}

// NOTE: Individual case pages are scaffolded below as path stubs.
// Full implementation (workflow steps, cart items, missing reports, extra item suggestions)
// is the next build phase.


// =============================================================================
// SCAFFOLD STUBS — pages that exist as routes but are built next phase
// Each exports a default async component with a consistent placeholder UI.
// =============================================================================

function ComingSoonPage({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <PageHeader title={title} description={description} />
      <div className="px-4 lg:px-6">
        <SectionCard className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
            <svg className="w-5 h-5 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
          </div>
          <p className="text-sm font-medium">Building this now</p>
          <p className="mt-1 text-sm text-muted-foreground max-w-xs">
            This page is scaffolded and ready. Full implementation is the next build phase.
          </p>
        </SectionCard>
      </div>
    </div>
  )
}

// These are the actual default exports for each page file.
// In production each lives in its own file. Consolidated here for delivery.

export async function CaseCartPage() {
  return <ComingSoonPage title="Case Cart Workflow" description="Cart preparation and item verification for the selected case." />
}
export async function CaseWorkflowPage() {
  return <ComingSoonPage title="In-Room Workflow" description="Step-by-step surgical workflow execution and item verification." />
}
export async function ApprovalsPage() {
  return <ComingSoonPage title="Approval Queue" description="Review extra item suggestions submitted by the OR team." />
}
export async function AdminTemplatesPage() {
  return <ComingSoonPage title="Templates" description="Manage tray, cart, and workflow templates for your facility." />
}
export async function AdminSuggestedItemsPage() {
  return <ComingSoonPage title="Suggested Items" description="Extra items that have been flagged for potential standardization." />
}
export async function AdminApprovalQueuePage() {
  return <ComingSoonPage title="Admin Approval Queue" description="Promote approved suggestions into template versions." />
}
export async function ReportsPage() {
  return <ComingSoonPage title="Reports" description="Facility-level missing item trends, case accuracy, and operational metrics." />
}
export async function AuditLogPage() {
  return <ComingSoonPage title="Audit Log" description="Complete append-only record of every system action." />
}
