// =============================================================================
// ROUTE STRUCTURE — SimpleOR App Router
// =============================================================================
// Every entry below maps to a real page.tsx file.
// The Permission column is what requirePermission() call guards that page.
// The Guard column is the middleware route pattern.
//
// app/
// ├── (auth)/
// │   └── login/
// │       ├── page.tsx          — public, redirects authenticated users to role home
// │       └── LoginForm.tsx     — 'use client' form component
// │
// └── (app)/                    — authenticated shell, requireSession() in layout
//     ├── layout.tsx            — fetches session + badge counts, wraps AppShell
//     ├── dashboard/
//     │   └── page.tsx          — all roles, content scoped by role server-side
//     │
//     ├── spd/                  — /spd route: canCreateTrayChecklist
//     │   ├── page.tsx          — tray checklist list
//     │   └── [trayId]/
//     │       └── page.tsx      — individual tray checklist execution
//     │                           requires: canVerifyTrayChecklistItem
//     │
//     ├── case-cart/            — /case-cart route: canCreateCartChecklist
//     │   └── page.tsx          — case cart list (redirect to case cart from case detail)
//     │
//     ├── cases/                — /cases route: canViewCases
//     │   ├── page.tsx          — case list (today's schedule)
//     │   └── [caseId]/
//     │       ├── cart/
//     │       │   └── page.tsx  — case cart checklist for this case
//     │       │                   requires: canVerifyCartChecklistItem
//     │       └── workflow/
//     │           └── page.tsx  — in-room workflow run for this case
//     │                           requires: canCompleteWorkflowStep
//     │
//     ├── approvals/            — /approvals route: canReviewApprovalQueue
//     │   └── page.tsx          — approval queue (clinical review by leads/admins)
//     │
//     ├── admin/                — /admin route: canEditDraftTemplates (admins only)
//     │   ├── templates/
//     │   │   └── page.tsx      — template management (tray, cart, workflow)
//     │   ├── suggested-items/
//     │   │   └── page.tsx      — suggestions ready for standardization decision
//     │   └── approval-queue/
//     │       └── page.tsx      — admin promotion queue (canPromoteApprovedToTemplate)
//     │
//     ├── reports/              — /reports route: canViewFacilityReports
//     │   └── page.tsx          — missing item trends, case accuracy metrics
//     │
//     ├── audit-log/            — /audit-log route: canViewAuditLog (admins only)
//     │   └── page.tsx          — append-only audit record
//     │
//     ├── settings/
//     │   └── page.tsx          — all roles, content scoped
//     │
//     └── unauthorized/
//         └── page.tsx          — shown when role check fails in middleware
//
// =============================================================================
//
// DATA FLOW PER PAGE:
//
// Server layout (app/(app)/layout.tsx)
//   → requireSession() → redirect to /login if unauthenticated
//   → fetch: facility name, pendingApprovals count, activeCases count
//   → wrap in SessionProvider + AppShell
//
// Individual page (e.g. app/(app)/spd/page.tsx)
//   → requirePermission('canCreateTrayChecklist') — throws/redirects if blocked
//   → fetch page-specific data scoped by user.facilityId
//   → return RSC with data
//   → client components call useSession() for role-aware interactivity
//
// Server actions (e.g. verifyTrayChecklistItem)
//   → called from client components via 'use server' actions
//   → requirePermission() called first — authoritative check
//   → business rule assertions
//   → DB write + writeAuditLog
//
// =============================================================================
//
// NEXT BUILD PHASE — in priority order:
//
// Phase 1: SPD tray checklist execution
//   - TrayChecklistView client component (checklist items, tap-to-verify)
//   - Item verification tap targets with optimistic UI
//   - Complete tray / flag tray CTA
//   - Missing item report form (drawer/sheet)
//
// Phase 2: In-room workflow execution
//   - WorkflowRunView (step list, role-gated step completion)
//   - Extra item suggestion form
//   - completeWorkflowRun — upstream gap surfacing
//   - Live case status indicator
//
// Phase 3: Approval queue UI
//   - ApprovalsPage list with suggestion detail
//   - reviewSuggestion form (approve/reject)
//   - promoteApprovedToTemplate form (admin only)
//
// Phase 4: Admin template management
//   - Template version builder
//   - publishTrayTemplateVersion flow
//   - Suggested items awaiting promotion
//
// Phase 5: Reports + Audit Log
//   - Missing item trends chart (by stage, by item, by period)
//   - Case accuracy metrics
//   - Paginated audit log table
//
// =============================================================================

export {} // module marker
