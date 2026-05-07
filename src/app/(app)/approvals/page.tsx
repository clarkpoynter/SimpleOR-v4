// app/(app)/approvals/page.tsx
// Lead-facing approval queue — Step 1: clinical review.
// or_lead + spd_lead use this. Admins are redirected to /admin/approval-queue
// which includes Step 2 (promotion controls).
import { requirePermission } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { hasPermission } from '@/types/roles'
import { redirect } from 'next/navigation'
import { ApprovalsClient } from './ApprovalsClient'

export const metadata = { title: 'Approval Queue — SimpleOR' }

export default async function ApprovalsPage() {
  const user = await requirePermission('canReviewApprovalQueue')

  // Admins get the fuller admin page with promotion controls
  if (hasPermission(user.role, 'canPromoteApprovedToTemplate')) {
    redirect('/admin/approval-queue')
  }

  const supabase = createSupabaseServerClient()

  const { data: queue } = await supabase
    .from('approval_queue')
    .select(`
      id, status, created_at, reviewer_notes, promotion_target,
      extra_item_suggestions (
        id, item_name, item_category, quantity_used, reason_notes,
        noted_at_stage, suggested_at,
        cases ( procedure_name_snapshot, or_room ),
        profiles!extra_item_suggestions_suggested_by_fkey ( display_name, role )
      )
    `)
    .eq('facility_id', user.facilityId)
    .order('created_at', { ascending: false })
    .limit(100)

  return <ApprovalsClient items={queue ?? []} />
}
