// app/(app)/admin/templates/[type]/[id]/page.tsx
// Single page for editing tray, cart, or workflow templates.
// The [type] segment is 'tray', 'cart', or 'workflow'.
// Fetches: current version items, all version history, promoted suggestions.
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requirePermission } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { TemplateEditor, type DraftItem, type DraftStep, type TemplateType } from '@/components/admin/TemplateEditor'
import { ArrowLeft, History } from 'lucide-react'

export async function generateMetadata({ params }: { params: { type: string; id: string } }) {
  return { title: `Edit Template — SimpleOR` }
}

export default async function TemplateDetailPage({
  params,
}: {
  params: { type: string; id: string }
}) {
  const { type, id } = params
  if (!['tray', 'cart', 'workflow'].includes(type)) notFound()
  const templateType = type as TemplateType

  const user     = await requirePermission('canEditDraftTemplates')
  const supabase = createSupabaseServerClient()

  // ── Fetch template + current version ──────────────────────────────────────
  let templateName = ''
  let description: string | null = null
  let currentVersionId: string | null = null
  let currentVersionNum: number | null = null
  let publishedAt: string | null = null
  let versionHistory: Array<{ number: number; publishedAt: string; notes: string | null }> = []

  if (templateType === 'tray') {
    const { data } = await supabase
      .from('trays')
      .select('id, name, description, tray_versions ( id, version_number, is_current, published_at, notes )')
      .eq('id', id).eq('facility_id', user.facilityId).single()
    if (!data) notFound()

    templateName = data.name
    description  = data.description
    const versions = data.tray_versions as Array<{ id: string; version_number: number; is_current: boolean; published_at: string; notes: string | null }>
    const cur = versions.find(v => v.is_current)
    currentVersionId  = cur?.id ?? null
    currentVersionNum = cur?.version_number ?? null
    publishedAt       = cur?.published_at ?? null
    versionHistory    = versions
      .sort((a, b) => b.version_number - a.version_number)
      .map(v => ({ number: v.version_number, publishedAt: v.published_at, notes: v.notes }))

  } else if (templateType === 'cart') {
    const { data } = await supabase
      .from('case_cart_templates')
      .select('id, name, description, case_cart_template_versions ( id, version_number, is_current, published_at, notes )')
      .eq('id', id).eq('facility_id', user.facilityId).single()
    if (!data) notFound()

    templateName = data.name
    description  = data.description
    const versions = data.case_cart_template_versions as Array<{ id: string; version_number: number; is_current: boolean; published_at: string; notes: string | null }>
    const cur = versions.find(v => v.is_current)
    currentVersionId  = cur?.id ?? null
    currentVersionNum = cur?.version_number ?? null
    publishedAt       = cur?.published_at ?? null
    versionHistory    = versions
      .sort((a, b) => b.version_number - a.version_number)
      .map(v => ({ number: v.version_number, publishedAt: v.published_at, notes: v.notes }))

  } else {
    const { data } = await supabase
      .from('workflow_templates')
      .select('id, name, description, workflow_template_versions ( id, version_number, is_current, published_at, notes )')
      .eq('id', id).eq('facility_id', user.facilityId).single()
    if (!data) notFound()

    templateName = data.name
    description  = data.description
    const versions = data.workflow_template_versions as Array<{ id: string; version_number: number; is_current: boolean; published_at: string; notes: string | null }>
    const cur = versions.find(v => v.is_current)
    currentVersionId  = cur?.id ?? null
    currentVersionNum = cur?.version_number ?? null
    publishedAt       = cur?.published_at ?? null
    versionHistory    = versions
      .sort((a, b) => b.version_number - a.version_number)
      .map(v => ({ number: v.version_number, publishedAt: v.published_at, notes: v.notes }))
  }

  // ── Fetch current version items ────────────────────────────────────────────
  let existingItems: DraftItem[] = []
  let existingSteps: DraftStep[] = []

  if (currentVersionId) {
    if (templateType === 'tray') {
      const { data: items } = await supabase
        .from('tray_items')
        .select('id, name, category, quantity, is_required, position, notes')
        .eq('tray_version_id', currentVersionId)
        .order('position')
      existingItems = (items ?? []).map(i => ({
        id:          i.id,
        name:        i.name,
        category:    i.category,
        quantity:    i.quantity,
        isRequired:  i.is_required,
        position:    i.position,
        notes:       i.notes ?? '',
        source:      'existing' as const,
      }))

    } else if (templateType === 'cart') {
      const { data: items } = await supabase
        .from('case_cart_template_items')
        .select('id, name, category, quantity, is_required, position, notes')
        .eq('case_cart_template_version_id', currentVersionId)
        .order('position')
      existingItems = (items ?? []).map(i => ({
        id:          i.id,
        name:        i.name,
        category:    i.category,
        quantity:    i.quantity,
        isRequired:  i.is_required,
        position:    i.position,
        notes:       i.notes ?? '',
        source:      'existing' as const,
      }))

    } else {
      // Workflow: fetch steps with their sub-items
      const { data: steps } = await supabase
        .from('workflow_template_steps')
        .select(`
          id, name, description, step_type, required_role, position, is_required,
          workflow_template_step_items ( id, name, category, quantity, is_required, position, notes )
        `)
        .eq('workflow_template_version_id', currentVersionId)
        .order('position')

      existingSteps = (steps ?? []).map(s => ({
        id:          s.id,
        name:        s.name,
        description: s.description ?? '',
        stepType:    s.step_type as any,
        requiredRole:s.required_role ?? '',
        position:    s.position,
        isRequired:  s.is_required,
        items:       ((s.workflow_template_step_items as any[]) ?? []).map((i: any) => ({
          id:         i.id,
          name:       i.name,
          category:   i.category,
          quantity:   i.quantity,
          isRequired: i.is_required,
          position:   i.position,
          notes:      i.notes ?? '',
          source:     'existing' as const,
        })),
      }))
    }
  }

  // ── Fetch promoted suggestions for this template ───────────────────────────
  // These are approved queue items with promotion_target set to this template
  // but not yet incorporated into a version.
  let promotedItems: DraftItem[] = []

  const promotedField = templateType === 'tray'
    ? 'promote_to_tray_id'
    : templateType === 'cart'
      ? 'promote_to_case_cart_template_id'
      : 'promote_to_workflow_template_id'

  const promotedVersionField = templateType === 'tray'
    ? 'promoted_to_tray_version_id'
    : templateType === 'cart'
      ? 'promoted_to_case_cart_version_id'
      : 'promoted_to_workflow_version_id'

  const { data: promotedQueue } = await supabase
    .from('approval_queue')
    .select(`
      id,
      promotion_target,
      extra_item_suggestions ( item_name, item_category, quantity_used )
    `)
    .eq('facility_id', user.facilityId)
    .eq('status', 'approved')
    .eq(promotedField, id)
    .is(promotedVersionField, null)

  promotedItems = (promotedQueue ?? [])
    .map((q, idx) => {
      const s = q.extra_item_suggestions as { item_name: string; item_category: string; quantity_used: number } | null
      if (!s) return null
      return {
        id:              crypto.randomUUID(),
        name:            s.item_name,
        category:        s.item_category,
        quantity:        s.quantity_used,
        isRequired:      q.promotion_target === 'required',
        position:        existingItems.length + idx,
        notes:           '',
        source:          'promoted' as const,
        queueId:         q.id,
        promotionTarget: q.promotion_target as 'optional' | 'required',
      }
    })
    .filter(Boolean) as DraftItem[]

  return (
    <>
      {/* Breadcrumb */}
      <div className="px-4 lg:px-6 pt-4 flex items-center gap-3">
        <Link href="/admin/templates"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors tap-target">
          <ArrowLeft className="w-3.5 h-3.5" />
          Templates
        </Link>
      </div>

      {/* Version history sidebar (desktop only, shown as a small table below header) */}
      {versionHistory.length > 0 && (
        <div className="px-4 lg:px-6 pt-3">
          <details className="group">
            <summary className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer list-none hover:text-foreground transition-colors tap-target">
              <History className="w-3.5 h-3.5" />
              Version history ({versionHistory.length} version{versionHistory.length !== 1 ? 's' : ''})
            </summary>
            <div className="mt-2 bg-card rounded-xl border border-border overflow-hidden">
              <ul className="divide-y divide-border">
                {versionHistory.map(v => (
                  <li key={v.number} className="flex items-center gap-3 px-4 py-2.5 text-xs">
                    <span className="font-semibold tabular-nums w-8">v{v.number}</span>
                    {v.number === currentVersionNum && (
                      <span className="badge-completed">Current</span>
                    )}
                    <span className="text-muted-foreground">
                      {new Date(v.publishedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </span>
                    {v.notes && <span className="text-muted-foreground truncate flex-1">· {v.notes}</span>}
                  </li>
                ))}
              </ul>
            </div>
          </details>
        </div>
      )}

      <TemplateEditor
        templateType={templateType}
        templateId={id}
        templateName={templateName}
        description={description}
        currentVersion={currentVersionNum}
        publishedAt={publishedAt}
        existingItems={existingItems}
        existingSteps={existingSteps}
        promotedItems={promotedItems}
        canEdit={true}
      />
    </>
  )
}
