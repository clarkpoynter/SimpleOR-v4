// app/(app)/admin/approval-queue/page.tsx
// Central governance interface for the approval queue.
// Accessible to all who can review (leads + admins).
// Promote action is admin-only — enforced in server action + UI.
import { requirePermission } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { hasPermission } from '@/types/roles'
import { ApprovalQueueClient, type QueueItem } from '@/components/admin/ApprovalQueueClient'
import { fetchTemplatesForPromotion } from '@/lib/db/suggestedItems'

export const metadata = { title: 'Approval Queue — SimpleOR' }

export default async function AdminApprovalQueuePage() {
  // Leads and admins can access — canReviewApprovalQueue is the correct gate
  const user     = await requirePermission('canReviewApprovalQueue')
  const supabase = createSupabaseServerClient()

  // Fetch all queue items with full context
  const { data: raw } = await supabase
    .from('approval_queue')
    .select(`
      id,
      status,
      promotion_target,
      reviewer_notes,
      reviewed_at,
      created_at,
      reviewed_by_profile:profiles!approval_queue_reviewed_by_fkey (
        display_name
      ),
      extra_item_suggestions (
        id,
        item_name,
        item_category,
        quantity_used,
        reason_notes,
        noted_at_stage,
        suggested_at,
        suggested_by_profile:profiles!extra_item_suggestions_suggested_by_fkey (
          display_name,
          role
        ),
        cases (
          procedure_name_snapshot,
          or_room,
          surgeon_name,
          scheduled_at
        )
      ),
      promote_to_tray:trays!approval_queue_promote_to_tray_id_fkey ( name ),
      promote_to_cart:case_cart_templates!approval_queue_promote_to_case_cart_template_id_fkey ( name ),
      promote_to_workflow:workflow_templates!approval_queue_promote_to_workflow_template_id_fkey ( name )
    `)
    .eq('facility_id', user.facilityId)
    .order('created_at', { ascending: false })
    .limit(200)

  // Normalize into typed QueueItem objects
  const items: QueueItem[] = (raw ?? [])
    .map(r => {
      const s = r.extra_item_suggestions as any
      if (!s) return null
      const c        = s.cases as any
      const suggPro  = s.suggested_by_profile as any
      const revPro   = r.reviewed_by_profile as any
      const trayDest = r.promote_to_tray as any
      const cartDest = r.promote_to_cart as any
      const wfDest   = r.promote_to_workflow as any

      const destinationName = trayDest?.name ?? cartDest?.name ?? wfDest?.name ?? null

      return {
        id:              r.id,
        status:          r.status,
        promotionTarget: r.promotion_target,
        reviewerNotes:   r.reviewer_notes,
        reviewedAt:      r.reviewed_at,
        reviewedByName:  revPro?.display_name ?? null,
        createdAt:       r.created_at,
        itemName:        s.item_name,
        itemCategory:    s.item_category,
        quantityUsed:    s.quantity_used,
        reasonNotes:     s.reason_notes,
        notedAtStage:    s.noted_at_stage,
        suggestedByName: suggPro?.display_name ?? null,
        suggestedByRole: suggPro?.role ?? null,
        suggestedAt:     s.suggested_at,
        procedureName:   c?.procedure_name_snapshot ?? null,
        orRoom:          c?.or_room ?? null,
        surgeonName:     c?.surgeon_name ?? null,
        scheduledAt:     c?.scheduled_at ?? null,
        destinationName,
      } satisfies QueueItem
    })
    .filter(Boolean) as QueueItem[]

  // Templates for the PromoteToTemplateModal — only needed for admins
  const templates = hasPermission(user.role, 'canPromoteApprovedToTemplate')
    ? await fetchTemplatesForPromotion(supabase, user.facilityId)
    : { trays: [], carts: [], workflows: [] }

  const pendingCount = items.filter(i => i.status === 'pending').length

  return (
    <div>
      {/* Header */}
      <div className="px-4 lg:px-6 pt-5 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Approval Queue</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Review extra item suggestions. Step 1: clinical validity. Step 2: standardization.
            </p>
          </div>
          {pendingCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full shrink-0"
                  style={{ background: 'hsl(var(--warning-bg))', color: 'hsl(var(--warning))' }}>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              {pendingCount} pending
            </span>
          )}
        </div>
      </div>

      <ApprovalQueueClient
        items={items}
        canReview={hasPermission(user.role, 'canApproveOrRejectSuggestion')}
        canPromote={hasPermission(user.role, 'canPromoteApprovedToTemplate')}
        templates={templates}
      />
    </div>
  )
}
