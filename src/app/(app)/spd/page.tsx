// app/(app)/spd/page.tsx
// SPD tray preparation list.
// Server component: fetches all checklists + service lines for this facility.
// Client component (SPDListClient) handles search + filter without a round-trip.
import { requirePermission } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { SPDListClient } from '@/components/spd/SPDListClient'

export const metadata = { title: 'SPD / Tray Prep — SimpleOR' }

export type TrayChecklistRow = {
  id:                  string
  tray_name_snapshot:  string
  status:              string
  or_room:             string | null
  started_at:          string | null
  completed_at:        string | null
  created_at:          string
  // joined from tray → tray_versions → service_lines
  service_line_name:   string | null
  version_number:      number | null
  // joined from cases
  procedure_name:      string | null
  scheduled_at:        string | null
  // joined from profiles
  prepared_by_name:    string | null
}

export default async function SPDPage() {
  const user    = await requirePermission('canCreateTrayChecklist')
  const supabase = createSupabaseServerClient()

  // Fetch checklists with tray version + service line info + case + preparer
  // Uses a multi-level join: tray_checklists → trays → tray_versions → service_lines
  const { data: raw } = await supabase
    .from('tray_checklists')
    .select(`
      id,
      tray_name_snapshot,
      status,
      or_room,
      started_at,
      completed_at,
      created_at,
      trays (
        service_line_id,
        service_lines ( name )
      ),
      tray_versions ( version_number ),
      cases ( procedure_name_snapshot, scheduled_at ),
      profiles!tray_checklists_prepared_by_fkey ( display_name )
    `)
    .eq('facility_id', user.facilityId)
    .order('created_at', { ascending: false })
    .limit(100)

  const checklists: TrayChecklistRow[] = (raw ?? []).map(r => ({
    id:                 r.id,
    tray_name_snapshot: r.tray_name_snapshot,
    status:             r.status,
    or_room:            r.or_room,
    started_at:         r.started_at,
    completed_at:       r.completed_at,
    created_at:         r.created_at,
    service_line_name:  (r.trays as any)?.service_lines?.name ?? null,
    version_number:     (r.tray_versions as any)?.version_number ?? null,
    procedure_name:     (r.cases as any)?.procedure_name_snapshot ?? null,
    scheduled_at:       (r.cases as any)?.scheduled_at ?? null,
    prepared_by_name:   (r.profiles as any)?.display_name ?? null,
  }))

  // All distinct service lines for filter dropdown
  const serviceLines = Array.from(
    new Set(checklists.map(c => c.service_line_name).filter(Boolean))
  ) as string[]

  return (
    <SPDListClient
      checklists={checklists}
      serviceLines={serviceLines}
      userRole={user.role}
    />
  )
}
