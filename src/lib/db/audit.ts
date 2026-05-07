// =============================================================================
// lib/db/audit.ts
// Append-only audit log writer — two variants:
//
// writeAuditLog()       — fail-soft. Logs the error but lets the main
//                         operation succeed. Use for high-volume operational
//                         events (item checked, step completed) where an audit
//                         failure should not block the frontline user.
//
// writeAuditLogStrict() — fail-hard. If the audit write fails, this function
//                         throws, which causes the calling Server Action to
//                         return a failure result. Use for critical accountability
//                         events where an un-audited action is worse than
//                         a blocked action:
//                           - checklist completion (tray, cart)
//                           - workflow run completion
//                           - approval decisions (approve/reject/promote)
//                           - template version publication
//
// The audit_logs table has an INSERT-only RLS policy.
// There is no UPDATE policy. There is no DELETE policy.
// Absence of a policy = DENY in Postgres RLS. This is enforced at the DB level,
// not just application convention.
// =============================================================================
import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import type { Role } from '@/types/roles'

type AuditAction = Database['public']['Enums']['audit_action']

type WriteAuditLogParams = {
  supabase:     SupabaseClient<Database>
  facilityId:   string
  actorId:      string
  actorRole:    Role
  action:       AuditAction
  entityType:   string
  entityId:     string
  beforeState?: Record<string, unknown>
  afterState?:  Record<string, unknown>
  metadata?:    Record<string, unknown>
}

// ---------------------------------------------------------------------------
// writeAuditLog — fail-soft
// Operational events. A failure here should not stop a scrub tech from
// checking off an item in the middle of a case.
// ---------------------------------------------------------------------------
export async function writeAuditLog(params: WriteAuditLogParams): Promise<void> {
  const { error } = await params.supabase.from('audit_logs').insert({
    facility_id:  params.facilityId,
    actor_id:     params.actorId,
    actor_role:   params.actorRole,
    action:       params.action,
    entity_type:  params.entityType,
    entity_id:    params.entityId,
    before_state: params.beforeState ?? null,
    after_state:  params.afterState ?? null,
    metadata:     params.metadata ?? null,
    created_at:   new Date().toISOString(),
  })

  if (error) {
    // Never silently swallow audit failures. Always surface to monitoring.
    console.error('[AUDIT WRITE FAILED — fail-soft]', {
      action:     params.action,
      entityType: params.entityType,
      entityId:   params.entityId,
      actorId:    params.actorId,
      error:      error.message,
    })
    // Does NOT throw — the calling action continues.
  }
}

// ---------------------------------------------------------------------------
// writeAuditLogStrict — fail-hard
// Critical accountability events. If this write fails, we throw so the
// calling Server Action returns { success: false } and the mutation is
// treated as failed from the user's perspective.
//
// This means: template publications, checklist completions, approval decisions
// are only considered successful if they are audited. An un-audited
// template publication does not exist as far as the system is concerned.
// ---------------------------------------------------------------------------
export async function writeAuditLogStrict(params: WriteAuditLogParams): Promise<void> {
  const { error } = await params.supabase.from('audit_logs').insert({
    facility_id:  params.facilityId,
    actor_id:     params.actorId,
    actor_role:   params.actorRole,
    action:       params.action,
    entity_type:  params.entityType,
    entity_id:    params.entityId,
    before_state: params.beforeState ?? null,
    after_state:  params.afterState ?? null,
    metadata:     params.metadata ?? null,
    created_at:   new Date().toISOString(),
  })

  if (error) {
    console.error('[AUDIT WRITE FAILED — fail-hard]', {
      action:     params.action,
      entityType: params.entityType,
      entityId:   params.entityId,
      actorId:    params.actorId,
      error:      error.message,
    })
    // Throws — causes the calling Server Action to surface a failure result.
    throw new Error(
      `Audit write failed for ${params.action} on ${params.entityType}/${params.entityId}. ` +
      `The operation has been blocked to preserve audit integrity.`
    )
  }
}
