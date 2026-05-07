// app/(app)/admin/suggested-items/page.tsx
// Admin page for reviewing and standardizing extra item suggestions.
// Accessible to facility_admin, system_admin, or_lead, spd_lead
// (reviewers). Promotion is admin-only — enforced in the action.
import { requirePermission } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { hasPermission } from '@/types/roles'
import { fetchSuggestedItems, fetchTemplatesForPromotion } from '@/lib/db/suggestedItems'
import { SuggestedItemsClient } from '@/components/admin/SuggestedItemsClient'

export const metadata = { title: 'Suggested Items — SimpleOR' }

export default async function AdminSuggestedItemsPage({
  searchParams,
}: {
  searchParams: { status?: string; category?: string; since?: string }
}) {
  // Leads and admins can access this page — role determines what actions are shown
  const user     = await requirePermission('canReviewApprovalQueue')
  const supabase = createSupabaseServerClient()

  const [data, templates] = await Promise.all([
    fetchSuggestedItems(supabase, user.facilityId, {
      status:   (searchParams.status as any) ?? 'all',
      categoryId: searchParams.category,
      since:    searchParams.since,
    }),
    // Only fetch template list for admins who can actually promote
    hasPermission(user.role, 'canPromoteApprovedToTemplate')
      ? fetchTemplatesForPromotion(supabase, user.facilityId)
      : Promise.resolve({ trays: [], carts: [], workflows: [] }),
  ])

  return (
    <SuggestedItemsClient
      grouped={data.grouped}
      total={data.total}
      canPromote={hasPermission(user.role, 'canPromoteApprovedToTemplate')}
      canReview={hasPermission(user.role, 'canApproveOrRejectSuggestion')}
      templates={templates}
    />
  )
}
