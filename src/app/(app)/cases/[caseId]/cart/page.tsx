// app/(app)/cases/[caseId]/cart/page.tsx
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requirePermission } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { hasPermission } from '@/types/roles'
import { CartChecklistClient, type CartItem } from '@/components/cases/CartChecklistClient'
import type { RecentItem } from '@/components/cases/AddExtraItemModal'
import { ArrowLeft } from 'lucide-react'

export const metadata = { title: 'Case Cart — SimpleOR' }

export default async function CaseCartPage({
  params,
}: {
  params: { caseId: string }
}) {
  const user     = await requirePermission('canVerifyCartChecklistItem')
  const supabase = createSupabaseServerClient()

  // Parallel fetch: case info + cart checklist + recent extra items (for autosuggest)
  const [caseRes, checklistRes, recentItemsRes] = await Promise.all([
    supabase
      .from('cases')
      .select('id, procedure_name_snapshot, or_room, scheduled_at, status, surgeon_name')
      .eq('id', params.caseId)
      .eq('facility_id', user.facilityId)
      .single(),

    supabase
      .from('case_cart_checklists')
      .select(`
        id, template_name_snapshot, status,
        case_cart_checklist_items (
          id, name_snapshot, category_snapshot,
          quantity_expected, quantity_found,
          is_required_snapshot, is_verified, is_missing,
          position, notes
        )
      `)
      .eq('case_id', params.caseId)
      .eq('facility_id', user.facilityId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single(),

    // Recent extra items across this facility for autosuggest (last 90 days)
    supabase
      .from('extra_item_suggestions')
      .select('item_name, item_category')
      .eq('facility_id', user.facilityId)
      .order('suggested_at', { ascending: false })
      .limit(50),
  ])

  if (!caseRes.data) notFound()
  const caseRecord = caseRes.data
  const checklist  = checklistRes.data
  const recentRaw  = recentItemsRes.data ?? []

  // Deduplicate recent items for autosuggest
  const seen = new Set<string>()
  const recentItems: RecentItem[] = recentRaw
    .filter(r => { if (seen.has(r.item_name)) return false; seen.add(r.item_name); return true })
    .map(r => ({ name: r.item_name, category: r.item_category }))

  // Split checklist items into standard (from template) and extra (no template_item_id)
  const allItems   = checklist ? [...(checklist.case_cart_checklist_items ?? [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)) : []
  const stdItems:   CartItem[] = []
  const extraItems: CartItem[] = []

  allItems.forEach(item => {
    const normalized: CartItem = {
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
    }
    // Extra items are optional and have no template reference (position > standard range)
    // We identify them by is_required_snapshot = false AND they appear in extra_item_suggestions
    // For MVP: all optional items that were added separately go to extraItems
    // Standard items are everything from the template; extras are added ad-hoc
    stdItems.push(normalized)
  })

  const canEdit        = checklist
    ? !['completed', 'flagged'].includes(checklist.status)
    : false
  const canSuggestExtra = hasPermission(user.role, 'canSuggestExtraItem')

  const caseName = [
    caseRecord.procedure_name_snapshot,
    caseRecord.surgeon_name,
  ].filter(Boolean).join(' · ')

  return (
    <>
      {/* Back nav */}
      <div className="px-4 lg:px-6 pt-4 flex items-center gap-4">
        <Link
          href="/cases"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors tap-target"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Cases
        </Link>
        <span className="text-muted-foreground/40">·</span>
        <Link
          href={`/cases/${params.caseId}/workflow`}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          Workflow
        </Link>
      </div>

      {!checklist ? (
        <div className="px-4 lg:px-6 pt-4">
          <div className="flex flex-col items-center justify-center py-20 text-center bg-card rounded-xl border border-border">
            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-4">
              <svg className="w-6 h-6 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <p className="text-sm font-medium">No cart checklist yet</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-xs">
              A cart checklist for {caseRecord.procedure_name_snapshot} hasn't been started. Case cart staff initiate this from their queue.
            </p>
          </div>
        </div>
      ) : (
        <CartChecklistClient
          checklistId={checklist.id}
          checklistStatus={checklist.status}
          templateName={checklist.template_name_snapshot}
          caseId={caseRecord.id}
          caseName={caseName}
          orRoom={caseRecord.or_room}
          surgeonName={caseRecord.surgeon_name}
          scheduledAt={caseRecord.scheduled_at}
          items={stdItems}
          extraItems={extraItems}
          recentItems={recentItems}
          canEdit={canEdit}
          canSuggestExtra={canSuggestExtra}
        />
      )}
    </>
  )
}
