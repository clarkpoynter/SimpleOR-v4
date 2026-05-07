// =============================================================================
// types/roles.ts
// Single source of truth for all roles and permissions.
// Import from here everywhere — never compare role strings inline.
// =============================================================================

export const ROLES = [
  'system_admin',
  'facility_admin',
  'spd_lead',
  'or_lead',
  'spd_staff',
  'case_cart_staff',
  'scrub_tech',
  'circulating_nurse',
  'executive_viewer',
] as const

export type Role = (typeof ROLES)[number]

// ---------------------------------------------------------------------------
// Role hierarchy weight — used for "at least X level" checks.
// Higher number = more privilege.
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// INTENTIONALLY NO role hierarchy / weight map.
//
// SimpleOR roles are NOT a linear hierarchy. spd_lead and or_lead are
// lateral domain leads — neither can do what the other does. A scrub_tech
// and a case_cart_staff have completely different access scopes even though
// they're both "frontline." A weight-based "roleAtLeast()" check would create
// false cross-domain permissions and is explicitly removed.
//
// All permission checks go through the PERMISSIONS map below.
// There are no exceptions.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// PERMISSION MAP
// Every permission key maps to the explicit list of roles that have it.
// Add new permissions here. Never scatter role checks across the codebase.
// ---------------------------------------------------------------------------
export const PERMISSIONS = {

  // ---------- Template management
  //
  // Rule: Frontline users cannot directly edit templates. Leads cannot either.
  // The ONLY path for frontline or lead input into templates is:
  //   suggestExtraItem → approveOrRejectSuggestion → promoteToTemplate → publishTemplateVersion
  // Each step is a separate action with its own permission gate.
  //
  // canViewTemplates:         all authenticated roles (read the standard)
  // canEditDraftTemplates:    admins only — they author new template versions
  // canPublishTemplateVersion:admins only — they finalize and activate a version
  //
  canViewTemplates:             [...ROLES] as Role[],
  canEditDraftTemplates:        ['system_admin', 'facility_admin'] as Role[],
  canPublishTemplateVersion:    ['system_admin', 'facility_admin'] as Role[],

  // ---------- Case management
  canCreateCase:                ['system_admin', 'facility_admin', 'or_lead'] as Role[],
  canUpdateCaseStatus:          ['system_admin', 'facility_admin', 'or_lead', 'circulating_nurse'] as Role[],
  canViewCases:                 [...ROLES] as Role[],

  // ---------- SPD tray workflow (SPD domain — OR staff do not cross into this)
  canCreateTrayChecklist:       ['system_admin', 'facility_admin', 'spd_lead', 'spd_staff'] as Role[],
  canVerifyTrayChecklistItem:   ['system_admin', 'facility_admin', 'spd_lead', 'spd_staff'] as Role[],
  canCompleteTrayChecklist:     ['system_admin', 'facility_admin', 'spd_lead', 'spd_staff'] as Role[],

  // ---------- Case cart workflow (cart domain)
  canCreateCartChecklist:       ['system_admin', 'facility_admin', 'or_lead', 'case_cart_staff'] as Role[],
  canVerifyCartChecklistItem:   ['system_admin', 'facility_admin', 'or_lead', 'case_cart_staff'] as Role[],
  canCompleteCartChecklist:     ['system_admin', 'facility_admin', 'or_lead', 'case_cart_staff'] as Role[],

  // ---------- In-room workflow (OR domain — the truth layer)
  //
  // The OR workflow is the accountability surface. It does not require upstream
  // checklists to be complete before it can START (OR team may discover gaps),
  // but completeWorkflowRun requires all required steps to be complete AND
  // surfaces any upstream gaps as open missing_item_reports.
  canCreateWorkflowRun:         ['system_admin', 'facility_admin', 'or_lead', 'scrub_tech', 'circulating_nurse'] as Role[],
  canCompleteWorkflowStep:      ['system_admin', 'facility_admin', 'or_lead', 'scrub_tech', 'circulating_nurse'] as Role[],
  canCompleteWorkflowRun:       ['system_admin', 'facility_admin', 'or_lead', 'circulating_nurse'] as Role[],

  // ---------- Missing item reports
  //
  // Who can file: anyone present in the physical workflow at any stage.
  // SPD staff file during tray prep. Cart staff during cart staging.
  // OR staff during in-room workflow. Stage is captured in discovered_at_stage.
  // Who can resolve: leads and admins — not the person who filed it.
  canFileMissingItemReport:     ['system_admin', 'facility_admin', 'or_lead', 'spd_lead',
                                 'scrub_tech', 'circulating_nurse', 'case_cart_staff', 'spd_staff'] as Role[],
  canResolveMissingItemReport:  ['system_admin', 'facility_admin', 'or_lead', 'spd_lead'] as Role[],

  // ---------- Extra item suggestions
  //
  // Rule: Extra items are case-level suggestions ONLY. They do NOT change
  // any template. SPD staff are excluded because extra item suggestions are
  // about items used during live surgical cases — SPD staff are not present
  // in the OR during the case. Their equivalent action is noting a discrepancy
  // on the tray checklist (which generates a missing_item_report).
  canSuggestExtraItem:          ['system_admin', 'facility_admin', 'or_lead',
                                 'scrub_tech', 'circulating_nurse', 'case_cart_staff'] as Role[],

  // ---------- Approval queue
  //
  // Two-step process, two separate permissions:
  //   Step 1: Lead/admin reviews clinical validity → approveOrRejectSuggestion
  //   Step 2: Admin decides to standardize → promoteApprovedToTemplate (separate action)
  //
  // A lead (or_lead, spd_lead) can approve/reject but CANNOT promote.
  // Promotion into a template is an admin-only standardization decision.
  canReviewApprovalQueue:         ['system_admin', 'facility_admin', 'or_lead', 'spd_lead'] as Role[],
  canApproveOrRejectSuggestion:   ['system_admin', 'facility_admin', 'or_lead', 'spd_lead'] as Role[],
  canPromoteApprovedToTemplate:   ['system_admin', 'facility_admin'] as Role[],

  // ---------- Reporting
  canViewFacilityReports:       ['system_admin', 'facility_admin', 'or_lead', 'spd_lead', 'executive_viewer'] as Role[],
  canViewAuditLog:              ['system_admin', 'facility_admin'] as Role[],

  // ---------- User management
  canInviteUsers:               ['system_admin', 'facility_admin'] as Role[],
  canChangeUserRole:            ['system_admin', 'facility_admin'] as Role[],
  canDeactivateUser:            ['system_admin', 'facility_admin'] as Role[],

} satisfies Record<string, Role[]>

export type Permission = keyof typeof PERMISSIONS

// ---------------------------------------------------------------------------
// Helper: check if a role has a given permission
// ---------------------------------------------------------------------------
export function hasPermission(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as Role[]).includes(role)
}

// ---------------------------------------------------------------------------
// Helper: check multiple permissions (AND logic — all must pass)
// ---------------------------------------------------------------------------
export function hasAllPermissions(role: Role, permissions: Permission[]): boolean {
  return permissions.every((p) => hasPermission(role, p))
}

// ---------------------------------------------------------------------------
// Helper: check multiple permissions (OR logic — at least one must pass)
// ---------------------------------------------------------------------------
export function hasAnyPermission(role: Role, permissions: Permission[]): boolean {
  return permissions.some((p) => hasPermission(role, p))
}

// ---------------------------------------------------------------------------
// ROUTE PERMISSION MAP
// Used by middleware.ts to gate route access before the page renders.
// Path prefixes — more specific paths should come first.
// ---------------------------------------------------------------------------
export const ROUTE_PERMISSIONS: Array<{
  pattern: RegExp
  allowed: Role[]
}> = [
  // Admin: template management, user management, approval promotion
  { pattern: /^\/admin/, allowed: ['system_admin', 'facility_admin'] },

  // Reports: leads, admins, executive viewer
  { pattern: /^\/reports/, allowed: ['system_admin', 'facility_admin', 'or_lead', 'spd_lead', 'executive_viewer'] },

  // Approval queue: leads and admins can review; only admins can promote (enforced in action)
  { pattern: /^\/approvals/, allowed: ['system_admin', 'facility_admin', 'or_lead', 'spd_lead'] },

  // SPD domain: tray prep workflow
  { pattern: /^\/spd/, allowed: ['system_admin', 'facility_admin', 'spd_lead', 'spd_staff'] },

  // Case cart domain
  { pattern: /^\/case-cart/, allowed: ['system_admin', 'facility_admin', 'or_lead', 'case_cart_staff'] },

  // In-room / case workflow: the OR truth layer
  { pattern: /^\/cases/, allowed: ['system_admin', 'facility_admin', 'or_lead', 'scrub_tech', 'circulating_nurse'] },

  // Dashboard: all authenticated users see their role-scoped view
  { pattern: /^\/dashboard/, allowed: [...ROLES] },

  // Settings: all authenticated users
  { pattern: /^\/settings/, allowed: [...ROLES] },
]

// ---------------------------------------------------------------------------
// Role → default landing page after login
// ---------------------------------------------------------------------------
export const ROLE_HOME: Record<Role, string> = {
  system_admin:       '/admin',
  facility_admin:     '/admin',
  spd_lead:           '/spd',
  or_lead:            '/cases',
  spd_staff:          '/spd',
  case_cart_staff:    '/case-cart',
  scrub_tech:         '/cases',
  circulating_nurse:  '/cases',
  executive_viewer:   '/reports',
}
