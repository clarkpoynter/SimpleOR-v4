// =============================================================================
// types/actions.ts
// Shared return type for Server Actions.
// =============================================================================

export type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; error: string; fieldErrors?: Record<string, string[]> }


// =============================================================================
// MULTI-ROLE DESIGN NOTES
// =============================================================================
//
// SimpleOR MVP: one profile row = one role per facility.
// This is intentional — it keeps the permission model explicit and auditable.
//
// If a user genuinely needs two roles (e.g. an OR lead who also does SPD work),
// the correct MVP solution is:
//
//   Option A (recommended for MVP): Create two separate accounts.
//     - Simple to reason about. Clean audit trail per role.
//     - The user logs in with whichever role is relevant for the shift.
//     - Downside: separate email/password per role.
//
//   Option B (if needed later): Add a user_facility_roles junction table.
//     CREATE TABLE user_facility_roles (
//       id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
//       user_id     uuid NOT NULL REFERENCES auth.users(id),
//       facility_id uuid NOT NULL REFERENCES facilities(id),
//       role        user_role NOT NULL,
//       is_primary  boolean NOT NULL DEFAULT false,
//       created_at  timestamptz NOT NULL DEFAULT now(),
//       UNIQUE (user_id, facility_id, role)
//     );
//
//     At login, if a user has multiple roles, present a role-selection screen.
//     The selected role is stored in the session (e.g., via a short-lived
//     custom claim update), not permanently in the JWT.
//     The session then uses that role for all permission checks until logout.
//
//     The JWT claim would carry:
//       { facility_id, active_role, all_roles: ['or_lead', 'spd_lead'] }
//
//     requirePermission() and RLS policies would check active_role, not all_roles.
//     Switching roles requires re-authenticating or a dedicated "switch role" flow
//     that updates the session claim.
//
//   Option C (NOT recommended): Allow all roles simultaneously.
//     This breaks the audit trail ("which hat were you wearing?") and
//     makes RLS policies combinatorially complex.
//
// For the SimpleOR MVP, use Option A. Option B is the right upgrade path
// when the product finds users who genuinely need dual roles on the same shift.


// =============================================================================
// FACILITY SCOPING SUMMARY
// =============================================================================
//
// There are 4 independent layers that enforce facility scoping. All 4 must
// be in place — any single layer can theoretically be bypassed.
//
// Layer 1: JWT claim
//   - auth.jwt() -> app_metadata -> facility_id
//   - Set by sync_profile_to_jwt_claims trigger on profiles insert/update
//   - Used by RLS helper functions (auth_facility_id())
//
// Layer 2: RLS policies
//   - Every operational table has: USING (facility_id = auth_facility_id())
//   - Database enforces this even if the application code has a bug
//   - Cannot be bypassed by any authenticated client
//
// Layer 3: requireFacilityMatch() in Server Actions
//   - Explicit check before every resource-level mutation
//   - Catches cross-facility requests before they reach the DB
//   - Provides a clear error (not just an empty result set)
//
// Layer 4: UI filtering
//   - All queries in lib/db/ functions filter by facility_id from the session
//   - Executive viewer and system_admin roles have explicitly documented
//     cross-facility access paths (system_admin bypasses requireFacilityMatch)
