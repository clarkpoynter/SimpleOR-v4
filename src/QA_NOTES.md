# SimpleOR MVP — QA Notes, Known Limitations, and Recommendations

## Bugs Fixed in This Pass

### Critical (would break a role on first login)
| # | Issue | Fix applied |
|---|-------|-------------|
| 1 | `/case-cart` route did not exist — `case_cart_staff` ROLE_HOME and nav item both pointed to a 404 | Created `/case-cart/page.tsx` and `loading.tsx` |
| 2 | `/approvals` Approve/Reject buttons were dead stubs with no `onClick` or server action wiring — leads could not act on any suggestion | Replaced with `ApprovalsClient.tsx` wired to `reviewSuggestion` with optimistic state |
| 3 | `SectionCard` used `rounded-lg` while all other cards used `rounded-xl` — visible inconsistency on every page still using the old pattern | Fixed `rounded-lg → rounded-xl` in `PageHeader.tsx` |
| 4 | `settings/page.tsx` linked to `/admin/users` which was never built — 404 in the admin quick links | Removed `/admin/users` link, replaced with `suggested-items` which does exist |
| 5 | `or_lead` ROLE_HOME redirects to `/cases` but the nav also shows a "Case Cart" link to `/case-cart` — now `/case-cart` exists and works correctly | Fixed by creating `/case-cart` page |

### Missing loading states (would show unstyled flash on navigation)
| Route | Status |
|-------|--------|
| `/audit-log` | Created `loading.tsx` |
| `/cases` | Created `loading.tsx` |
| `/spd` (list) | Created `loading.tsx` |
| `/admin/templates` (list) | Created `loading.tsx` |
| `/case-cart` | Created with `loading.tsx` |

---

## Role-Based Visibility Audit

### Correct and verified
- `case_cart_staff` → `/case-cart` → `/cases/[id]/cart` ✓
- `spd_staff` / `spd_lead` → `/spd` → `/spd/[trayId]` ✓
- `scrub_tech` / `circulating_nurse` / `or_lead` → `/cases` → `/cases/[id]/workflow` ✓
- `executive_viewer` → `/reports` only (nav items correctly gated) ✓
- `facility_admin` / `system_admin` → `/admin/*` with full access ✓
- `or_lead` / `spd_lead` → `/approvals` (Step 1 clinical review only) ✓
- Admins redirected from `/approvals` → `/admin/approval-queue` (Step 2 with promotion) ✓

### Issues remaining (not yet fixed — see Known Limitations)
- `or_lead` sees "Case Cart" nav item pointing to `/case-cart` but OR leads work from `/cases` → the nav creates confusion. `or_lead` should probably not see the "Case Cart" nav item.
- `case_cart_staff` sees `/case-cart` which shows all cases and links to `/cases/[id]/cart`. This is correct, but the cart page itself checks `canVerifyCartChecklistItem` — `case_cart_staff` has this permission ✓.

---

## Template vs Execution Separation — Verified

Every execution path was traced:

1. **Tray checklist**: Snapshot from `tray_items` at creation time → stored in `tray_checklist_items` → immutable once checklist is closed (RLS fix applied in data-logic-review pass). Template items have no UPDATE policy. ✓

2. **Cart checklist**: Same pattern, `case_cart_template_items` → `case_cart_checklist_items`. ✓

3. **Workflow run**: `publishWorkflowTemplateVersion` → creates a new `workflow_template_versions` row → `createWorkflowRun` snapshots all steps into `workflow_run_steps`. Historical runs keep their step snapshots. ✓

4. **Extra item suggestions**: `suggestExtraItem` writes to `extra_item_suggestions` only. No template row is touched. The `approval_queue` entry is a pending marker. Only `publishTrayTemplateVersion` / `publishCartTemplateVersion` / `publishWorkflowTemplateVersion` modify template rows, and only admins can call those. ✓

5. **Template publish**: Creates a new version row, items, sets `is_current = true`. DB trigger demotes old version. Partial unique index prevents two current versions. Historical execution records FK to their original version — not updated. ✓

---

## Extra Item Case-Level Guarantee — Verified

Path: `suggestExtraItem` → `approval_queue` (pending) → `reviewSuggestion` (leads, approved/rejected) → `promoteApprovedToTemplate` (admins, sets destination) → `publishXTemplateVersion` (admins, creates new version incorporating the item).

At no point does a suggestion write to any template table. The `AddExtraItemModal` UI explicitly states "This item will be logged as a case-level suggestion and sent to your leads for review. It will not change any existing template." ✓

The `notedAtStage` field is set correctly: `'in_room_workflow'` when logged from the workflow page, `'case_cart'` when logged from the cart page. ✓

---

## Missing Item Traceability — Verified

When a missing item report is filed:
- `facility_id` → always `actor.facilityId`, never from client input ✓
- `case_id` → verified against `cases` table with `requireFacilityMatch` ✓
- `tray_checklist_item_id` → optional FK back to the exact checklist item ✓
- `workflow_run_step_id` → optional FK to the workflow step where it was discovered ✓
- Stage domain enforcement: `spd_staff` cannot file `in_room_workflow` reports; `scrub_tech` cannot file `tray_prep` reports ✓
- `writeAuditLogStrict` — if audit write fails, action fails ✓

Auto-generated reports (via `completeWorkflowRun`):
- Bulk dedup fetch replaces N COUNT queries ✓
- Explicit `facility_id` filter on checklist queries ✓
- Each auto-report gets the `tray_checklist_item_id` or `case_cart_checklist_item_id` FK ✓

---

## Audit Logging Coverage

| Action | Level | Correct |
|--------|-------|---------|
| `verifyTrayChecklistItem` | fail-soft | ✓ (high volume, blocking is worse than losing) |
| `completeTrayChecklist` | fail-hard (strict) | ✓ |
| `verifyCartChecklistItem` | fail-soft | ✓ |
| `completeCartChecklist` | fail-hard (strict) | ✓ |
| `createWorkflowRun` | fail-hard (strict) | ✓ (fixed in data-logic-review) |
| `completeWorkflowStep` | fail-soft | ✓ |
| `completeWorkflowRun` | fail-hard (strict) | ✓ |
| `fileMissingItemReport` | fail-hard (strict) | ✓ (fixed in data-logic-review) |
| `suggestExtraItem` | fail-hard (strict) | ✓ (fixed in data-logic-review) |
| `reviewSuggestion` | fail-hard (strict) | ✓ |
| `promoteApprovedToTemplate` | fail-hard (strict) | ✓ |
| `publishTrayTemplateVersion` | fail-hard (strict) | ✓ |
| `publishCartTemplateVersion` | fail-hard (strict) | ✓ |
| `publishWorkflowTemplateVersion` | fail-hard (strict) | ✓ |
| Case status change (in `createWorkflowRun`) | fail-hard (strict) | ✓ (added in data-logic-review) |

---

## Known Limitations (Pre-Pilot)

### Must fix before pilot
| # | Issue | Severity |
|---|-------|----------|
| L1 | No user management UI (`/admin/users`). Admins must add users directly in Supabase dashboard. | High |
| L2 | JWT TTL means role changes take up to 1 hour to propagate. Admin must tell user to sign out after role change. | High |
| L3 | `case_cart_staff` has no way to create a cart checklist from scratch — the action and form for that don't exist yet. They can only verify items on a pre-created checklist. | High |
| L4 | `spd_staff` has no way to create a tray checklist from scratch — same issue. | High |
| L5 | No `resolveMissingItemReport` server action or UI. Reports can be filed but not resolved through the app. | Medium |
| L6 | Workflow run creation requires picking a template. If a case has no matching workflow template in the facility, the picker is empty and there's no feedback. | Medium |

### Can ship with for limited pilot
| # | Issue | Notes |
|---|-------|-------|
| L7 | `publishWorkflowTemplateVersion` inserts steps in a sequential loop (N+1 pattern). Fine for ≤20 steps; noticeable at scale. | Optimize before full rollout |
| L8 | Reports dashboard uses client-side aggregation — at 500+ cases it will slow down. DB-level aggregation needed. | Fine for pilot |
| L9 | No real-time updates. An OR team won't see a missing item report filed by SPD without refreshing. | Acceptable for MVP |
| L10 | `audit-log/page.tsx` search only matches `entity_id` prefix or `action` name. Doesn't search `after_state` content (item names, notes). | Acceptable for MVP |
| L11 | No pagination on `/cases` and `/case-cart` (limit 50). With >50 cases per day the list truncates silently. | Fine for single-site pilot |

---

## Small Improvements Recommended Before Pilot

### High value, low effort

1. **Disambiguate "Case Cart" nav for `or_lead`**
   `or_lead` sees both a "Case Cart" link (`/case-cart`) and a "Cases" link (`/cases`). OR leads work through `/cases` → individual case → cart. The "Case Cart" nav item is meant for `case_cart_staff`. Remove `or_lead` from `Case Cart` `allowedRoles` in `nav-config.ts`:
   ```ts
   // In NAV_ITEMS, Case Cart item:
   allowedRoles: ['system_admin', 'facility_admin', 'case_cart_staff'],
   //             ↑ remove 'or_lead'
   ```

2. **Add `loading.tsx` for `/approvals`**
   The approvals page now loads data server-side but has no loading skeleton.

3. **Surface `openMissingReports` badge on Cases nav**
   The `badgeKey: 'openMissingReports'` option exists in `NavItem` type but is never populated in `layout.tsx`. Add a count fetch similar to `pendingApprovals`.

4. **Case checklist creation**
   `TrayChecklistClient` and `CartChecklistClient` assume a checklist already exists. The `spd/[trayId]/page.tsx` fetches an existing checklist by `trayId`. There's no UI for creating one from scratch. The "New tray" button in the SPD list is a static link that goes nowhere. This needs a `createTrayChecklist` server action and a simple form.

5. **Filter `canViewCases` in cases page properly**
   `case_cart_staff` has `canViewCases` permission but their ROLE_HOME is `/case-cart`, not `/cases`. If they navigate to `/cases` they see all cases with "Cart" links but no "Workflow" button. This is functionally correct but confusing — they shouldn't be able to reach `/cases` from nav. The ROUTE_PERMISSIONS middleware correctly blocks `/cases` for `case_cart_staff` already (`/cases` allows `or_lead`, `scrub_tech`, `circulating_nurse` only) — so this is fine.

6. **Empty state on `/reports` when no data in selected period**
   The reports page renders metric cards with `0` values but no explicit "no data" message when filters return nothing. Add a conditional empty state when `totalCases === 0`.

7. **Tray checklist item quantity display**
   The `quantity_expected` field is available on every checklist item but is not shown in the refined item rows. For SPD staff, the expected quantity is operationally important. Consider showing it as a subtle right-aligned number on the item row without adding a full meta line.

---

## Security Posture Summary

All three enforcement layers are functioning:
- **Middleware** (`middleware.ts`): blocks route access by role before page renders
- **Server Actions** (`requirePermission`): per-action role check before any DB access  
- **RLS policies**: facility-scoped, operation-scoped, column-scoped (after data-logic-review fixes)

The critical RLS fixes from the data-logic-review pass are all applied:
- `approval_queue` UPDATE split into Step 1 (leads) / Step 2 (admins) ✓
- `missing_item_reports` INSERT includes `spd_staff` ✓
- `tray_checklist_items` and `case_cart_checklist_items` locked after close ✓
- `workflow_run_steps` FOR ALL → INSERT + UPDATE only ✓
- `approval_queue` INSERT verifies suggestion facility ✓
- `promoteApprovedToTemplate` verifies destination template facility ✓
- `incorporatedQueueIds` backfill scoped to correct template ✓
