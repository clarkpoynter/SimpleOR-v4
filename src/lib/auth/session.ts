// =============================================================================
// lib/auth/session.ts
// Server-side auth helpers.
// All functions here are server-only — they read cookies and query the DB.
// =============================================================================
import 'server-only'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { Role, Permission } from '@/types/roles'
import { hasPermission, ROLE_HOME } from '@/types/roles'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SessionUser = {
  id: string
  email: string
  facilityId: string
  role: Role
  displayName: string
}

// ---------------------------------------------------------------------------
// getSession
// Returns the raw Supabase auth session, or null if unauthenticated.
// Cached per request so multiple RSC calls don't each hit Supabase.
// ---------------------------------------------------------------------------
export const getSession = cache(async () => {
  const supabase = createSupabaseServerClient()
  const { data: { session }, error } = await supabase.auth.getSession()
  if (error || !session) return null
  return session
})

// ---------------------------------------------------------------------------
// getProfile
// Returns the enriched profile row (role + facilityId) for the current user.
// Cached per request.
// ---------------------------------------------------------------------------
export const getProfile = cache(async (): Promise<SessionUser | null> => {
  const session = await getSession()
  if (!session) return null

  const supabase = createSupabaseServerClient()
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, display_name, email, role, facility_id, is_active')
    .eq('id', session.user.id)
    .single()

  if (error || !profile) return null

  // Guard: deactivated accounts are treated as unauthenticated
  if (!profile.is_active) return null

  return {
    id: profile.id,
    email: profile.email,
    facilityId: profile.facility_id,
    role: profile.role as Role,
    displayName: profile.display_name,
  }
})

// ---------------------------------------------------------------------------
// requireSession
// Throws a redirect to /login if not authenticated.
// Use at the top of Server Components / Server Actions that need a session.
// ---------------------------------------------------------------------------
export async function requireSession(): Promise<SessionUser> {
  const profile = await getProfile()
  if (!profile) redirect('/login')
  return profile
}

// ---------------------------------------------------------------------------
// requireRole
// Throws a redirect (or 403 error in Server Actions) if the user lacks
// one of the allowed roles.
//
// Usage in a Server Action:
//   const user = await requireRole(['facility_admin', 'system_admin'])
//
// Usage in a Server Component (redirects to /unauthorized):
//   const user = await requireRole(['scrub_tech', 'or_lead'])
// ---------------------------------------------------------------------------
export async function requireRole(
  allowed: Role[],
  options?: { redirectTo?: string; throwInsteadOfRedirect?: boolean }
): Promise<SessionUser> {
  const profile = await requireSession()

  if (!allowed.includes(profile.role)) {
    if (options?.throwInsteadOfRedirect) {
      throw new Error(
        `UNAUTHORIZED: role '${profile.role}' is not in [${allowed.join(', ')}]`
      )
    }
    redirect(options?.redirectTo ?? '/unauthorized')
  }

  return profile
}

// ---------------------------------------------------------------------------
// requirePermission
// Checks the PERMISSIONS map rather than a raw role list.
// Preferred over requireRole for business-logic checks — the permission name
// is self-documenting and the map is the single place to update.
//
// Usage:
//   const user = await requirePermission('canPublishTemplates')
// ---------------------------------------------------------------------------
export async function requirePermission(
  permission: Permission,
  options?: { throwInsteadOfRedirect?: boolean }
): Promise<SessionUser> {
  const profile = await requireSession()

  if (!hasPermission(profile.role, permission)) {
    if (options?.throwInsteadOfRedirect) {
      throw new Error(
        `UNAUTHORIZED: role '${profile.role}' lacks permission '${permission}'`
      )
    }
    redirect('/unauthorized')
  }

  return profile
}

// ---------------------------------------------------------------------------
// requireFacilityMatch
// Used in resource-level operations to ensure the resource belongs to the
// user's facility before proceeding. Prevents cross-facility data access
// even if the user somehow has a valid session.
//
// Usage:
//   const user = await requireSession()
//   await requireFacilityMatch(user, case.facility_id)
// ---------------------------------------------------------------------------
export function requireFacilityMatch(
  user: SessionUser,
  resourceFacilityId: string
): void {
  if (user.role === 'system_admin') return // system_admin bypasses this check

  if (user.facilityId !== resourceFacilityId) {
    throw new Error(
      `FACILITY_MISMATCH: user facility '${user.facilityId}' ≠ resource facility '${resourceFacilityId}'`
    )
  }
}

// ---------------------------------------------------------------------------
// getRoleHomeRoute
// Returns the correct post-login landing page for a given role.
// ---------------------------------------------------------------------------
export function getRoleHomeRoute(role: Role): string {
  return ROLE_HOME[role]
}
