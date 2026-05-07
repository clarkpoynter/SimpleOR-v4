// app/(app)/admin/templates/page.tsx
import Link from 'next/link'
import { requirePermission } from '@/lib/auth/session'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { FlaskConical, ShoppingCart, GitBranch, ChevronRight, CheckCircle2, Clock, AlertCircle, Plus } from 'lucide-react'

export const metadata = { title: 'Templates — SimpleOR' }

export default async function AdminTemplatesPage() {
  const user     = await requirePermission('canEditDraftTemplates')
  const supabase = createSupabaseServerClient()

  const [traysRes, cartsRes, workflowsRes, promotedCountRes] = await Promise.all([
    supabase
      .from('trays')
      .select('id, name, description, tray_versions ( version_number, is_current, published_at )')
      .eq('facility_id', user.facilityId)
      .eq('is_archived', false)
      .order('name'),

    supabase
      .from('case_cart_templates')
      .select('id, name, description, case_cart_template_versions ( version_number, is_current, published_at )')
      .eq('facility_id', user.facilityId)
      .eq('is_archived', false)
      .order('name'),

    supabase
      .from('workflow_templates')
      .select('id, name, description, workflow_template_versions ( version_number, is_current, published_at )')
      .eq('facility_id', user.facilityId)
      .eq('is_archived', false)
      .order('name'),

    // Items promoted but not yet incorporated — show as callout
    supabase
      .from('approval_queue')
      .select('id', { count: 'exact', head: true })
      .eq('facility_id', user.facilityId)
      .eq('status', 'approved')
      .not('promotion_target', 'is', null)
      .or('promoted_to_tray_version_id.is.null,promoted_to_case_cart_version_id.is.null,promoted_to_workflow_version_id.is.null'),
  ])

  const trays     = traysRes.data ?? []
  const carts     = cartsRes.data ?? []
  const workflows = workflowsRes.data ?? []
  const pendingIncorporation = promotedCountRes.count ?? 0

  return (
    <div className="pb-8">
      {/* Header */}
      <div className="px-4 lg:px-6 pt-5 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Templates</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Versioned standards for trays, case carts, and operative workflows.
            </p>
          </div>
        </div>
      </div>

      {/* Promoted items callout */}
      {pendingIncorporation > 0 && (
        <div className="px-4 lg:px-6 pb-4">
          <Link href="/admin/suggested-items"
                className="flex items-center gap-3 px-4 py-3 rounded-xl border hover:bg-muted/20 transition-colors"
                style={{ borderColor: 'hsl(var(--primary) / 0.3)', background: 'hsl(var(--primary) / 0.04)' }}>
            <AlertCircle className="w-4 h-4 shrink-0" style={{ color: 'hsl(var(--primary))' }} />
            <p className="text-sm flex-1">
              <span className="font-semibold" style={{ color: 'hsl(var(--primary))' }}>
                {pendingIncorporation} promoted suggestion{pendingIncorporation !== 1 ? 's' : ''}
              </span>
              {' '}
              <span className="text-muted-foreground">
                awaiting incorporation — open a template to include them in the next version.
              </span>
            </p>
            <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
          </Link>
        </div>
      )}

      {/* Version model note */}
      <div className="px-4 lg:px-6 pb-5">
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-muted/40 border border-border text-xs text-muted-foreground">
          <GitBranch className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <p>
            Templates are <strong className="text-foreground">version-controlled and immutable once published.</strong>
            {' '}Editing creates a new version. Past execution records always reference their original version — they are never changed.
          </p>
        </div>
      </div>

      <div className="px-4 lg:px-6 space-y-5">
        <TemplateSection
          title="Tray templates"
          subtitle="SPD instrument and supply trays"
          type="tray"
          icon={<FlaskConical className="w-4 h-4" />}
          accentClass="text-teal-600 bg-teal-50"
          items={trays.map(t => {
            const versions = t.tray_versions as Array<{ version_number: number; is_current: boolean; published_at: string }>
            const cur = versions.find(v => v.is_current)
            return { id: t.id, name: t.name, description: t.description, currentVersion: cur ?? null, allVersions: versions }
          })}
        />

        <TemplateSection
          title="Case cart templates"
          subtitle="Supply carts by procedure type"
          type="cart"
          icon={<ShoppingCart className="w-4 h-4" />}
          accentClass="text-blue-600 bg-blue-50"
          items={carts.map(c => {
            const versions = c.case_cart_template_versions as Array<{ version_number: number; is_current: boolean; published_at: string }>
            const cur = versions.find(v => v.is_current)
            return { id: c.id, name: c.name, description: c.description, currentVersion: cur ?? null, allVersions: versions }
          })}
        />

        <TemplateSection
          title="Workflow templates"
          subtitle="In-room step-by-step operative workflows"
          type="workflow"
          icon={<GitBranch className="w-4 h-4" />}
          accentClass="text-purple-600 bg-purple-50"
          items={workflows.map(w => {
            const versions = w.workflow_template_versions as Array<{ version_number: number; is_current: boolean; published_at: string }>
            const cur = versions.find(v => v.is_current)
            return { id: w.id, name: w.name, description: w.description, currentVersion: cur ?? null, allVersions: versions }
          })}
        />
      </div>
    </div>
  )
}

function TemplateSection({
  title, subtitle, type, icon, accentClass, items,
}: {
  title:       string
  subtitle:    string
  type:        'tray' | 'cart' | 'workflow'
  icon:        React.ReactNode
  accentClass: string
  items:       Array<{
    id:             string
    name:           string
    description:    string | null
    currentVersion: { version_number: number; published_at: string } | null
    allVersions:    Array<{ version_number: number; is_current: boolean; published_at: string }>
  }>
}) {
  return (
    <div className="bg-card rounded-xl border border-border overflow-hidden">
      {/* Section header */}
      <div className="flex items-center gap-3 px-4 py-3.5"
           style={{ borderBottom: '1px solid hsl(var(--border))' }}>
        <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${accentClass}`}>
          {icon}
        </div>
        <div className="flex-1">
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">{items.length}</span>
      </div>

      {items.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-sm text-muted-foreground">No {title.toLowerCase()} yet</p>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {items.map(item => {
            const versionCount = item.allVersions.length
            return (
              <li key={item.id}>
                <Link
                  href={`/admin/templates/${type}/${item.id}`}
                  className="flex items-center gap-3 px-4 py-3.5 hover:bg-muted/40 transition-colors tap-target group"
                >
                  {/* Version indicator */}
                  <div className="shrink-0 flex items-center justify-center w-8 h-8 rounded-lg bg-muted">
                    {item.currentVersion
                      ? <CheckCircle2 className="w-4 h-4" style={{ color: 'hsl(var(--success))' }} />
                      : <Clock className="w-4 h-4 text-muted-foreground" />
                    }
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{item.name}</p>
                    <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground flex-wrap">
                      {item.description && <span className="truncate max-w-[200px]">{item.description}</span>}
                      {item.description && item.currentVersion && <span>·</span>}
                      {item.currentVersion && (
                        <span>
                          v{item.currentVersion.version_number} · {formatDate(item.currentVersion.published_at)}
                        </span>
                      )}
                      {!item.currentVersion && <span className="text-amber-600">No published version</span>}
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {versionCount > 1 && (
                      <span className="text-[10px] text-muted-foreground hidden sm:block">
                        {versionCount} versions
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
