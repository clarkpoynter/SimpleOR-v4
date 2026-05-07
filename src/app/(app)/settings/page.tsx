// app/(app)/settings/page.tsx
import { requireSession } from '@/lib/auth/session'
import { PageHeader, SectionCard } from '@/components/shell/PageHeader'
import { hasPermission } from '@/types/roles'
import { ROLE_LABELS } from '@/components/shell/nav-config'

export const metadata = { title: 'Settings — SimpleOR' }

export default async function SettingsPage() {
  const user = await requireSession()

  return (
    <div>
      <PageHeader title="Settings" description="Account and facility configuration." />

      <div className="px-4 lg:px-6 space-y-4 pb-6">
        {/* Profile */}
        <SectionCard>
          <div className="px-4 py-3" style={{ borderBottom: '1px solid hsl(var(--border))' }}>
            <h2 className="text-sm font-semibold">Your account</h2>
          </div>
          <div className="p-4 space-y-3">
            <Row label="Name" value={user.displayName} />
            <Row label="Email" value={user.email} />
            <Row label="Role" value={ROLE_LABELS[user.role] ?? user.role} />
          </div>
        </SectionCard>

        {/* Admin-only: user management link */}
        {hasPermission(user.role, 'canInviteUsers') && (
          <SectionCard>
            <div className="px-4 py-3" style={{ borderBottom: '1px solid hsl(var(--border))' }}>
              <h2 className="text-sm font-semibold">Facility management</h2>
            </div>
            <div className="divide-y divide-border">
              {[
                { label: 'Templates', description: 'Manage tray, cart, and workflow templates', href: '/admin/templates' },
                { label: 'Suggested items', description: 'Review and standardize extra items', href: '/admin/suggested-items' },
                { label: 'Audit log', description: 'View all system events', href: '/audit-log' },
              ].map(item => (
                <a key={item.href} href={item.href}
                   className="flex items-center justify-between px-4 py-3.5 hover:bg-muted/40 transition-colors tap-target">
                  <div>
                    <p className="text-sm font-medium">{item.label}</p>
                    <p className="text-xs text-muted-foreground">{item.description}</p>
                  </div>
                  <svg className="w-4 h-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </a>
              ))}
            </div>
          </SectionCard>
        )}
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium">{value}</span>
    </div>
  )
}

// =============================================================================
// app/(app)/case-cart/page.tsx
// Case cart staff land here — lists active cases needing cart prep.
// =============================================================================
// import { requirePermission } from '@/lib/auth/session'
// import { createSupabaseServerClient } from '@/lib/supabase/server'
// export default async function CaseCartLandingPage() {
//   const user = await requirePermission('canCreateCartChecklist')
//   const supabase = createSupabaseServerClient()
//   const { data: cases } = await supabase
//     .from('cases')
//     .select('id, procedure_name_snapshot, or_room, scheduled_at, status')
//     .eq('facility_id', user.facilityId)
//     .in('status', ['scheduled', 'in_prep'])
//     .order('scheduled_at')
//   // Render case list with links to /cases/[caseId]/cart
// }
