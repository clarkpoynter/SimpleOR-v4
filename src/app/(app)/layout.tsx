// app/(app)/layout.tsx
// Server layout for all authenticated routes.
// Fetches: session, facility name, badge counts (pending approvals, active cases).
// Passes everything to AppShell which handles mobile/desktop rendering.

import { requireSession } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { SessionProvider } from '@/components/shared/SessionContext'
import { AppShell } from '@/components/shell/AppShell'
import { hasPermission } from '@/types/roles'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSession()
  const supabase = createSupabaseServerClient()

  // Fetch facility name
  const { data: facility } = await supabase
    .from('facilities')
    .select('name')
    .eq('id', user.facilityId)
    .single()

  // Fetch badge counts — scoped to user's facility
  // Pending approvals: only visible to leads/admins
  let pendingApprovals = 0
  if (hasPermission(user.role, 'canReviewApprovalQueue')) {
    const { count } = await supabase
      .from('approval_queue')
      .select('id', { count: 'exact', head: true })
      .eq('facility_id', user.facilityId)
      .eq('status', 'pending')
    pendingApprovals = count ?? 0
  }

  // Active cases — visible to OR team
  let activeCases = 0
  if (hasPermission(user.role, 'canViewCases')) {
    const { count } = await supabase
      .from('cases')
      .select('id', { count: 'exact', head: true })
      .eq('facility_id', user.facilityId)
      .in('status', ['in_prep', 'in_progress'])
    activeCases = count ?? 0
  }

  return (
    <SessionProvider user={user}>
      <AppShell
        user={user}
        facilityName={facility?.name ?? 'Unknown Facility'}
        pendingApprovals={pendingApprovals}
        activeCases={activeCases}
        // pageTitle is overridden per-page via a separate mechanism (see PageHeader below)
        pageTitle="SimpleOR"
      >
        {children}
      </AppShell>
    </SessionProvider>
  )
}
