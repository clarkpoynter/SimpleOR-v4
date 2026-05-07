// app/(app)/spd/[trayId]/page.tsx
// Server component: fetches the full checklist + items + related data.
// Passes everything to TrayChecklistClient for interactive execution.
//
// Why server-fetch here instead of client fetch:
//   The initial render shows the complete current state with no loading flicker.
//   After mutations, router.refresh() re-runs this server component to sync
//   the source of truth without a full page navigation.
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requirePermission } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { TrayChecklistClient, type ChecklistItem } from '@/components/spd/TrayChecklistClient'
import { ArrowLeft } from 'lucide-react'
import { hasPermission } from '@/types/roles'

export const metadata = { title: 'Tray Checklist — SimpleOR' }

export default async function TrayChecklistPage({
  params,
}: {
  params: { trayId: string }
}) {
  const user     = await requirePermission('canVerifyTrayChecklistItem')
  const supabase = createSupabaseServerClient()

  // Single query — everything needed for the page
  const { data: checklist } = await supabase
    .from('tray_checklists')
    .select(`
      id,
      tray_name_snapshot,
      status,
      or_room,
      started_at,
      completed_at,
      notes,
      trays (
        service_lines ( name )
      ),
      tray_versions ( version_number ),
      cases ( id, procedure_name_snapshot, scheduled_at, surgeon_name ),
      profiles!tray_checklists_prepared_by_fkey ( display_name ),
      tray_checklist_items (
        id,
        name_snapshot,
        category_snapshot,
        quantity_expected,
        quantity_found,
        is_required_snapshot,
        is_verified,
        is_missing,
        notes,
        position
      )
    `)
    .eq('id', params.trayId)
    .eq('facility_id', user.facilityId)
    .single()

  if (!checklist) notFound()

  // Sort items by position
  const items: ChecklistItem[] = ([...(checklist.tray_checklist_items ?? [])])
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map(item => ({
      id:                   item.id,
      name_snapshot:        item.name_snapshot,
      category_snapshot:    item.category_snapshot,
      quantity_expected:    item.quantity_expected,
      quantity_found:       item.quantity_found,
      is_required_snapshot: item.is_required_snapshot,
      is_verified:          item.is_verified,
      is_missing:           item.is_missing,
      notes:                item.notes,
      position:             item.position ?? 0,
    }))

  const caseData       = checklist.cases as { id: string; procedure_name_snapshot: string; scheduled_at: string; surgeon_name?: string } | null
  const trayData       = checklist.trays as { service_lines?: { name: string } } | null
  const versionData    = checklist.tray_versions as { version_number: number } | null
  const preparedByData = checklist.profiles  as { display_name: string } | null

  const canEdit = !['completed', 'flagged'].includes(checklist.status)
    && hasPermission(user.role, 'canVerifyTrayChecklistItem')

  // Case name for display
  const caseName = caseData
    ? `${caseData.procedure_name_snapshot}${caseData.surgeon_name ? ` · ${caseData.surgeon_name}` : ''}`
    : null

  return (
    <>
      {/* Back nav — outside the client component so it stays static */}
      <div className="px-4 lg:px-6 pt-4">
        <Link
          href="/spd"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors tap-target"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All trays
        </Link>
      </div>

      <TrayChecklistClient
        checklistId={checklist.id}
        checklistStatus={checklist.status as any}
        trayName={checklist.tray_name_snapshot}
        versionNumber={versionData?.version_number ?? null}
        serviceLineName={trayData?.service_lines?.name ?? null}
        orRoom={checklist.or_room}
        caseName={caseName}
        caseId={caseData?.id ?? null}
        preparedByName={preparedByData?.display_name ?? null}
        completedAt={checklist.completed_at}
        items={items}
        userRole={user.role}
        canEdit={canEdit}
      />
    </>
  )
}
