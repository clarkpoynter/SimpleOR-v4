// =============================================================================
// components/shared/RoleGuard.tsx
// Conditionally renders children based on the current user's permissions.
//
// IMPORTANT: This is a UI convenience — it hides UI elements. It is NOT a
// security control. Backend (Server Actions + RLS) enforces the real rules.
//
// Usage:
//   <RoleGuard permission="canPublishTemplates">
//     <PublishButton />
//   </RoleGuard>
//
//   <RoleGuard roles={['or_lead', 'facility_admin']}>
//     <ApproveButton />
//   </RoleGuard>
//
//   <RoleGuard permission="canSuggestExtraItem" fallback={<ReadOnlyBadge />}>
//     <AddExtraItemButton />
//   </RoleGuard>
// =============================================================================
'use client'

import { useSession } from './SessionContext'
import type { Permission, Role } from '@/types/roles'

type RoleGuardProps = {
  children: React.ReactNode
  fallback?: React.ReactNode
} & (
  | { permission: Permission; roles?: never }
  | { roles: Role[]; permission?: never }
)

export function RoleGuard({ children, fallback = null, permission, roles }: RoleGuardProps) {
  const { user, can } = useSession()

  const allowed = permission
    ? can(permission)
    : (roles ?? []).includes(user.role)

  return allowed ? <>{children}</> : <>{fallback}</>
}

// ---------------------------------------------------------------------------
// Shorthand guard hooks for common patterns
// ---------------------------------------------------------------------------

/** Returns true if the current user can edit templates (draft level) */
export function useCanEditTemplates(): boolean {
  const { can } = useSession()
  return can('canEditDraftTemplates')
}

/** Returns true if the current user can publish/finalize templates */
export function useCanPublishTemplates(): boolean {
  const { can } = useSession()
  return can('canPublishTemplates')
}

/** Returns true if the current user can suggest extra items at case level */
export function useCanSuggestExtraItem(): boolean {
  const { can } = useSession()
  return can('canSuggestExtraItem')
}

/** Returns true if the current user can review the approval queue */
export function useCanReviewApprovals(): boolean {
  const { can } = useSession()
  return can('canReviewApprovalQueue')
}
