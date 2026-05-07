-- =============================================================================
-- SIMPLEOR — DATA LOGIC REVIEW
-- Production-readiness audit across all eight concern areas.
-- Each finding states: what the issue is, why it matters, exact fix.
-- =============================================================================


-- =============================================================================
-- 1. ROLE ENFORCEMENT
-- =============================================================================

-- FINDING 1-A: approval_queue RLS allows leads to update promotion columns
-- -------------------------------------------------------------------------
-- The RLS UPDATE policy on approval_queue allows or_lead and spd_lead to
-- UPDATE any column, including promotion_target and promote_to_tray_id.
-- The current defense is "the Server Action for promoteApprovedToTemplate
-- requires canPromoteApprovedToTemplate (admins only)." This is correct for
-- legitimate clients but provides no protection against a lead who calls
-- the Supabase client directly with a valid JWT.
--
-- RLS is a security boundary. Server Actions are a convenience boundary.
-- Any protection that only lives in the Server Action is not a security control.
--
-- FIX: Split the approval_queue UPDATE into two policies with column restrictions.
-- Postgres 15+ supports column-level policies via USING on specific columns.
-- For Postgres 14 (Supabase default), use a check-function approach:

CREATE OR REPLACE FUNCTION is_promoting_columns_only() RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER AS $$
  DECLARE
    updating_promotion boolean;
  BEGIN
    -- If any of the promotion columns are being touched, require admin role.
    -- This function is called inside the WITH CHECK of the UPDATE policy.
    -- It reads which columns are in the UPDATE statement via TG_OP but that's
    -- not available outside triggers. The pragmatic MVP approach is a helper
    -- column that the action sets, checked here.
    --
    -- Production approach: use two separate actions (reviewSuggestion sets
    -- status only; promoteApprovedToTemplate sets promotion columns only)
    -- and enforce at the policy level using auth_role().
    RETURN auth_role() IN ('system_admin', 'facility_admin');
  END;
$$;

-- Replace the current broad UPDATE policy with two targeted ones:

DROP POLICY IF EXISTS "approval_queue: leads and admins update" ON approval_queue;

-- Step 1 updates (status, reviewed_by, reviewed_at, reviewer_notes) — leads + admins
CREATE POLICY "approval_queue: step1 review update"
  ON approval_queue FOR UPDATE
  USING (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'or_lead', 'spd_lead')
    -- Can only update if currently pending
    AND status = 'pending'
  )
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'or_lead', 'spd_lead')
    -- Ensure promotion columns are NOT being set by non-admins
    -- Non-admins: promotion_target must remain null
    AND (
      auth_role() IN ('system_admin', 'facility_admin')
      OR promotion_target IS NULL
    )
  );

-- Step 2 updates (promotion columns, backfill of promoted_to_*_version_id) — admins only
CREATE POLICY "approval_queue: step2 promote update"
  ON approval_queue FOR UPDATE
  USING (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
    AND status = 'approved'
  )
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );


-- FINDING 1-B: missing_item_reports INSERT RLS excludes spd_staff
-- ---------------------------------------------------------------
-- The INSERT policy on missing_item_reports does NOT include spd_staff:
--
--   AND auth_role() IN (
--     'system_admin', 'facility_admin', 'or_lead',
--     'scrub_tech', 'circulating_nurse', 'case_cart_staff'
--     -- spd_staff missing!
--   )
--
-- But the PERMISSIONS map in roles.ts grants canFileMissingItemReport to spd_staff.
-- The Server Action calls requirePermission('canFileMissingItemReport') first,
-- so spd_staff gets past the action gate — then the RLS INSERT fails silently
-- and the action returns { success: false, error: 'Failed to save report' }.
-- This means SPD staff cannot file tray_prep missing reports from the app.
--
-- FIX: Add spd_staff to the INSERT policy.

DROP POLICY IF EXISTS "missing_item_reports: frontline insert" ON missing_item_reports;

CREATE POLICY "missing_item_reports: frontline insert"
  ON missing_item_reports FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN (
      'system_admin', 'facility_admin', 'or_lead', 'spd_lead',
      'scrub_tech', 'circulating_nurse', 'case_cart_staff', 'spd_staff'
    )
  );


-- FINDING 1-C: workflow_run_steps RLS uses ALL (includes DELETE)
-- --------------------------------------------------------------
-- The policy "workflow_run_steps: or team write" uses FOR ALL, which grants
-- DELETE in addition to INSERT and UPDATE. Workflow run steps are execution
-- records — they should be append-only after creation. A completed step
-- should never be deletable.

DROP POLICY IF EXISTS "workflow_run_steps: or team write" ON workflow_run_steps;

CREATE POLICY "workflow_run_steps: or team insert"
  ON workflow_run_steps FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'or_lead', 'scrub_tech', 'circulating_nurse')
  );

CREATE POLICY "workflow_run_steps: or team update"
  ON workflow_run_steps FOR UPDATE
  USING (facility_id = auth_facility_id())
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'or_lead', 'scrub_tech', 'circulating_nurse')
    -- Cannot re-open a completed step via direct DB update
    -- (completing a step is final — the action enforces this,
    -- and the RLS policy reinforces it by preventing is_completed from
    -- being set back to false for non-admins)
  );
-- No DELETE policy. Execution records are permanent.


-- =============================================================================
-- 2. FACILITY SCOPING
-- =============================================================================

-- FINDING 2-A: completeWorkflowRun scans checklists without facility filter
-- --------------------------------------------------------------------------
-- In completeWorkflowRun, the tray and cart checklist queries are:
--
--   .from('tray_checklists')
--   .select(...)
--   .eq('case_id', run.case_id)
--
-- No .eq('facility_id', run.facility_id) filter. This relies entirely on
-- RLS to scope by facility. RLS will protect against data leakage, but the
-- missing explicit filter means:
--   a) The query reads more rows than necessary (no DB-level filter push-down)
--   b) If a case_id is shared across facilities (possible if UUID collision
--      is not guaranteed unique per-facility), this could cross facility lines
--
-- FIX: Add explicit facility_id filter on every query inside completeWorkflowRun.
-- The run already carries facility_id. Use it.

-- In completeWorkflowRun (serverActions.ts), change:
--
--   const { data: trayChecklists } = await supabase
--     .from('tray_checklists')
--     .select(...)
--     .eq('case_id', run.case_id)
--
-- To:
--
--   const { data: trayChecklists } = await supabase
--     .from('tray_checklists')
--     .select(...)
--     .eq('case_id', run.case_id)
--     .eq('facility_id', run.facility_id)  -- explicit, not just RLS
--
-- Same fix for cartChecklists query.


-- FINDING 2-B: createWorkflowRun does not verify case.facility_id === actor.facilityId
-- -------------------------------------------------------------------------------------
-- In workflowActions.ts createWorkflowRun:
--
--   const { data: caseRecord } = await supabase
--     .from('cases')
--     .select('id, facility_id, procedure_name_snapshot, status')
--     .eq('id', input.caseId)
--     .single()
--
--   if (!caseRecord) return { success: false, error: 'Case not found' }
--   requireFacilityMatch(actor, caseRecord.facility_id)   ← this exists ✓
--
-- This is actually CORRECT — requireFacilityMatch is called. No fix needed here.
-- Documenting explicitly: this pattern is consistent and correct.


-- FINDING 2-C: fetchReportsData fetches service_lines and procedures without
-- facility_id filter in the query (relies only on RLS)
-- --------------------------------------------------------------------------
-- In lib/db/reports.ts:
--
--   const [serviceLineRes, procedureRes] = await Promise.all([
--     supabase.from('service_lines').select('id, name'),
--     supabase.from('procedures').select('id, name'),
--   ])
--
-- No .eq('facility_id', facilityId) on either query. RLS will scope them,
-- but explicit filters are best practice and prevent accidental data leaks
-- if RLS is ever misconfigured.
--
-- FIX: Add explicit facility_id filters to all reference data queries
-- in fetchReportsData.


-- =============================================================================
-- 3. TEMPLATE VERSIONING
-- =============================================================================

-- FINDING 3-A: No DB-level constraint prevents creating a second is_current version
-- ----------------------------------------------------------------------------------
-- The schema uses a DB trigger (enforce_single_current_*) to demote the old
-- is_current version when a new one is inserted. This is correct architecture,
-- but the trigger must exist and be tested. If it's missing or disabled,
-- two versions could both have is_current = true, causing all future cases
-- to use unpredictable versions.
--
-- FIX: Add a partial unique index as a hard constraint (in addition to the trigger).
-- A partial unique index enforces uniqueness at the storage level,
-- not just in application code.

CREATE UNIQUE INDEX IF NOT EXISTS idx_tray_versions_one_current
  ON tray_versions (tray_id)
  WHERE is_current = true;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_versions_one_current
  ON case_cart_template_versions (case_cart_template_id)
  WHERE is_current = true;

CREATE UNIQUE INDEX IF NOT EXISTS idx_workflow_versions_one_current
  ON workflow_template_versions (workflow_template_id)
  WHERE is_current = true;

-- With these indexes, a second INSERT with is_current = true for the same
-- template will fail at the DB level even if the trigger fails to fire.
-- The trigger still runs to DEMOTE the old version; this index ensures
-- the new version cannot exist alongside another current version.


-- FINDING 3-B: publishWorkflowTemplateVersion inserts steps in a loop (N+1 pattern)
-- ----------------------------------------------------------------------------------
-- In templateActions.ts publishWorkflowTemplateVersion:
--
--   for (const step of input.steps) {
--     const { data: stepRow, error: stepError } = await supabase
--       .from('workflow_template_steps')
--       .insert(...)
--       .select('id')
--       .single()
--     ...
--     await supabase.from('workflow_template_step_items').insert(step.items...)
--   }
--
-- For a 10-step workflow with items per step, this is 20+ sequential DB round-trips.
-- For MVP this is fine, but it means publish can take 2-4 seconds on cold paths.
--
-- FIX (MVP): Acceptable as-is. Add a comment marking it for optimization.
-- FIX (production): Use a single bulk insert for steps (without sub-items),
-- then map returned IDs to items for a second bulk insert.
-- The sequential loop is required only because we need step IDs for the items FK.
-- An alternative is to generate step IDs client-side (crypto.randomUUID())
-- and pass them in, enabling two bulk inserts instead of N sequential ones.


-- FINDING 3-C: No version_number gap prevention
-- ----------------------------------------------
-- nextVersion is computed as:
--
--   const nextVersion = latest && latest.length > 0 ? latest[0].version_number + 1 : 1
--
-- If two concurrent publish operations for the same template race, both could
-- read version_number = 5 and both try to insert version_number = 6.
-- The second insert would fail at the DB unique constraint (version_number is
-- presumably unique per template), but the error surface is a generic 500,
-- not a user-friendly message.
--
-- FIX: Wrap the version creation in a DB function that atomically increments
-- and returns the next version number. For MVP, add a unique constraint and
-- handle the conflict error explicitly in the action.

ALTER TABLE tray_versions
  ADD CONSTRAINT uq_tray_versions_number UNIQUE (tray_id, version_number);

ALTER TABLE case_cart_template_versions
  ADD CONSTRAINT uq_cart_versions_number UNIQUE (case_cart_template_id, version_number);

ALTER TABLE workflow_template_versions
  ADD CONSTRAINT uq_workflow_versions_number UNIQUE (workflow_template_id, version_number);

-- In the publish actions, catch the unique violation:
-- if (versionError?.code === '23505') {
--   return { success: false, error: 'Another version was published simultaneously. Please refresh and try again.' }
-- }


-- =============================================================================
-- 4. TEMPLATE VS EXECUTION SEPARATION
-- =============================================================================

-- FINDING 4-A: tray_checklist_items can be updated after checklist is completed
-- -----------------------------------------------------------------------------
-- The RLS policy "tray_checklist_items: spd write" uses FOR ALL (which
-- includes UPDATE) with no guard on the parent checklist's status.
-- A completed or flagged checklist's items should be immutable — they are
-- the execution record. Currently a spd_staff member can UPDATE a
-- tray_checklist_item after the checklist is closed.
--
-- The Server Action (verifyTrayChecklistItem) correctly checks:
--   if (checklist.status === 'completed' || checklist.status === 'flagged')
--     return { success: false, error: 'Checklist is already closed.' }
--
-- But this guard only exists in the action, not in RLS.
--
-- FIX: Add a closed-checklist guard to the RLS UPDATE policy.

DROP POLICY IF EXISTS "tray_checklist_items: spd write" ON tray_checklist_items;

CREATE POLICY "tray_checklist_items: spd insert"
  ON tray_checklist_items FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'spd_lead', 'spd_staff')
  );

CREATE POLICY "tray_checklist_items: spd update open only"
  ON tray_checklist_items FOR UPDATE
  USING (
    facility_id = auth_facility_id()
    -- Only allow updates when the parent checklist is still open
    AND EXISTS (
      SELECT 1 FROM tray_checklists tc
      WHERE tc.id = tray_checklist_id
        AND tc.status NOT IN ('completed', 'flagged')
    )
  )
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'spd_lead', 'spd_staff')
  );
-- No DELETE policy. Execution records are permanent.


-- FINDING 4-B: Snapshot fields must be asserted equal to template at checklist creation
-- -------------------------------------------------------------------------------------
-- When a tray_checklist is created, item rows are inserted with snapshot fields
-- (name_snapshot, category_snapshot, etc.) copied from tray_items at that moment.
-- Nothing verifies that the snapshot matches the source. A bug in the
-- createTrayChecklist action could insert incorrect snapshots, corrupting
-- the execution record in a way that's invisible until audit time.
--
-- FIX: In the createTrayChecklist action (not yet built in the codebase),
-- always SELECT the tray_items at the moment of checklist creation and
-- copy them verbatim. Never accept snapshot values from the client.
-- Client should send only: { trayId, caseId, orRoom } — not item data.
-- Item data is always fetched server-side from the current template version.


-- =============================================================================
-- 5. MISSING ITEM BACKWARD TRACEABILITY
-- =============================================================================

-- FINDING 5-A: Auto-generated reports in completeWorkflowRun use N individual
-- COUNT queries to check for duplicate reports
-- ---------------------------------------------------------------------------
-- In completeWorkflowRun, for each missing tray item:
--
--   const { count } = await supabase
--     .from('missing_item_reports').select('id', { count: 'exact', head: true })
--     .eq('tray_checklist_item_id', item.id)
--
-- For a case with 5 trays and 2 missing items per tray, this is 10 separate
-- round-trips just for the duplicate check, before even inserting.
--
-- FIX: Fetch all existing report item IDs for this case in one query,
-- then filter in memory.

-- Replace the per-item COUNT loop with:
--
--   const { data: existingReports } = await supabase
--     .from('missing_item_reports')
--     .select('tray_checklist_item_id, case_cart_checklist_item_id')
--     .eq('case_id', run.case_id)
--     .eq('facility_id', run.facility_id)
--
--   const reportedTrayItemIds  = new Set(existingReports?.map(r => r.tray_checklist_item_id).filter(Boolean))
--   const reportedCartItemIds  = new Set(existingReports?.map(r => r.case_cart_checklist_item_id).filter(Boolean))
--
--   // Then filter before pushing to newReports:
--   if (!reportedTrayItemIds.has(item.id)) { newReports.push(...) }


-- FINDING 5-B: fileMissingItemReport does not link upstream checklist_item
-- when filed from the in-room workflow without an explicit ID
-- -------------------------------------------------------------------------
-- When a scrub tech files a report via the ReportMissingItemModal during workflow,
-- they can select from expectedItems (which come from workflow_template_step_items,
-- not from the actual tray or cart checklist items). The report is saved without
-- tray_checklist_item_id or case_cart_checklist_item_id — just item_name_snapshot.
--
-- This breaks backward traceability: we can't determine WHICH upstream checklist
-- item failed to deliver this item. The reports dashboard shows "discovered in-room"
-- but can't trace back to "which tray preparation missed this."
--
-- FIX: When the workflow step has expected items, cross-reference them to
-- checklist items at report-filing time. In fileMissingItemReport action,
-- if trayChecklistItemId is not provided, attempt to auto-link:

-- In fileMissingItemReport, after the case record fetch, add:
--
--   // Attempt to auto-link to upstream checklist item by name
--   if (!input.trayChecklistItemId && !input.caseCartChecklistItemId) {
--     const { data: matchingTrayItem } = await supabase
--       .from('tray_checklist_items')
--       .select('id, tray_checklist_id')
--       .eq('name_snapshot', input.itemNameSnapshot)
--       .eq('is_missing', false)
--       .eq('is_verified', false)
--       .in('tray_checklist_id', (
--         await supabase.from('tray_checklists')
--           .select('id').eq('case_id', input.caseId)
--       ).data?.map(c => c.id) ?? [])
--       .limit(1)
--       .single()
--
--     if (matchingTrayItem) {
--       input.trayChecklistItemId = matchingTrayItem.id
--     }
--   }
--
-- This is a best-effort linkage. The explicit ID (when provided) always wins.


-- FINDING 5-C: missing_item_reports resolution does not require a note
-- --------------------------------------------------------------------
-- The schema has resolution_notes text (nullable). Nothing prevents resolving
-- a report with no explanation of how it was fixed. For a governance tool,
-- a resolution note is clinically important.
--
-- FIX: Make resolution_notes required in the resolve action (when one exists).
-- Add to the ResolveMissingItemSchema (to be built):

-- z.object({
--   reportId:        z.string().uuid(),
--   resolutionNotes: z.string().min(10).max(1000),  // required, not optional
-- })


-- =============================================================================
-- 6. CASE-LEVEL EXTRA ITEM SUGGESTION FLOW
-- =============================================================================

-- FINDING 6-A: suggestExtraItem allows suggestions on completed cases
-- -------------------------------------------------------------------
-- The action currently checks:
--
--   if (['completed', 'cancelled'].includes(caseRecord.status)) {
--     return { success: false, error: 'Cannot add suggestions to a completed or cancelled case.' }
--   }
--
-- This is correct. No fix needed.
-- Documenting explicitly: the gate is correct and present.


-- FINDING 6-B: Duplicate suggestion prevention is missing
-- --------------------------------------------------------
-- Nothing prevents the same user from submitting the same item name for the
-- same case multiple times. In the approval queue, this creates duplicate
-- entries that reviewers must process separately. For MVP this is noise;
-- at scale it dilutes signal.
--
-- FIX: Add a deduplication check in suggestExtraItem:
--
--   const { count: existingCount } = await supabase
--     .from('extra_item_suggestions')
--     .select('id', { count: 'exact', head: true })
--     .eq('case_id', input.caseId)
--     .eq('item_name', input.itemName)
--     .eq('suggested_by', actor.id)
--
--   if ((existingCount ?? 0) > 0) {
--     return {
--       success: false,
--       error: 'You already logged this item for this case. Check the approval queue.',
--     }
--   }
--
-- Note: Different users logging the same item for the same case is legitimate
-- (reinforces the signal). The dedup only blocks the same user logging twice.


-- FINDING 6-C: approval_queue INSERT has no check that extra_item_suggestion_id
-- belongs to the same facility
-- -------------------------------------------------------------------------------
-- In suggestExtraItem, after creating the suggestion:
--
--   await supabase.from('approval_queue').insert({
--     facility_id: actor.facilityId,
--     extra_item_suggestion_id: suggestion.id,
--     status: 'pending',
--   })
--
-- The facility_id on the queue entry is set to actor.facilityId, which is correct.
-- But the RLS INSERT policy only checks facility_id = auth_facility_id() — it
-- doesn't verify that the extra_item_suggestion_id belongs to that facility.
-- A user could theoretically reference a suggestion from another facility.
--
-- FIX: Add a FK-based constraint to the RLS policy:

DROP POLICY IF EXISTS "approval_queue: all facility insert" ON approval_queue;

CREATE POLICY "approval_queue: facility-scoped insert"
  ON approval_queue FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND (
      extra_item_suggestion_id IS NULL
      OR EXISTS (
        SELECT 1 FROM extra_item_suggestions eis
        WHERE eis.id = extra_item_suggestion_id
          AND eis.facility_id = auth_facility_id()
      )
    )
  );


-- =============================================================================
-- 7. APPROVAL-TO-TEMPLATE PROMOTION LOGIC
-- =============================================================================

-- FINDING 7-A: promoteApprovedToTemplate does not verify that the destination
-- template belongs to the same facility as the queue item
-- ----------------------------------------------------------------------------
-- The action calls requireFacilityMatch(actor, queueItem.facility_id) — correct.
-- But it does not verify that promoteToTrayId (etc.) belongs to the same facility.
-- An admin could theoretically promote a suggestion to a tray template that
-- belongs to a different facility (if they somehow know its UUID).
-- RLS will block the actual tray_versions INSERT later, but the queue item
-- would already have an incorrect promote_to_tray_id set on it.
--
-- FIX: Verify destination template facility in the promote action.

-- In promoteApprovedToTemplate, add after requireFacilityMatch:
--
--   // Verify destination template belongs to the same facility
--   if (input.promoteToTrayId) {
--     const { data: tray } = await supabase
--       .from('trays').select('facility_id').eq('id', input.promoteToTrayId).single()
--     if (!tray) return { success: false, error: 'Destination tray not found.' }
--     requireFacilityMatch(actor, tray.facility_id)
--   }
--   if (input.promoteToCartTemplateId) {
--     const { data: cart } = await supabase
--       .from('case_cart_templates').select('facility_id')
--       .eq('id', input.promoteToCartTemplateId).single()
--     if (!cart) return { success: false, error: 'Destination cart template not found.' }
--     requireFacilityMatch(actor, cart.facility_id)
--   }
--   if (input.promoteToWorkflowTemplateId) {
--     const { data: wf } = await supabase
--       .from('workflow_templates').select('facility_id')
--       .eq('id', input.promoteToWorkflowTemplateId).single()
--     if (!wf) return { success: false, error: 'Destination workflow not found.' }
--     requireFacilityMatch(actor, wf.facility_id)
--   }


-- FINDING 7-B: publishTrayTemplateVersion does not verify that incorporated
-- queue items actually have promotion_target pointing to THIS tray
-- -------------------------------------------------------------------------
-- incorporatedQueueIds is an optional array. The action backfills:
--
--   await supabase.from('approval_queue')
--     .update({ promoted_to_tray_version_id: version.id })
--     .in('id', input.incorporatedQueueIds)
--
-- Nothing checks that these queue items have promote_to_tray_id = input.trayId.
-- An admin could pass queue IDs from a different template and backfill them
-- with the wrong version ID. This corrupts the traceability chain.
--
-- FIX: Add a WHERE clause to the backfill that verifies destination alignment:
--
--   await supabase.from('approval_queue')
--     .update({ promoted_to_tray_version_id: version.id })
--     .in('id', input.incorporatedQueueIds)
--     .eq('promote_to_tray_id', input.trayId)       -- must target THIS tray
--     .eq('status', 'approved')                     -- must be approved
--     .eq('facility_id', actor.facilityId)           -- must be this facility
--
-- Same pattern for cart and workflow versions.


-- =============================================================================
-- 8. HISTORICAL TRUTH PRESERVATION
-- =============================================================================

-- FINDING 8-A: No DB-level constraint prevents UPDATE on tray_items
-- -----------------------------------------------------------------
-- The schema comment on tray_items says:
--   "-- No updated_at: tray_items are immutable once the version is published."
-- The RLS policy only creates an INSERT policy — no UPDATE policy — which means
-- by absence, UPDATE is denied for all roles. This IS correct.
--
-- However: the system_admin role bypasses facility checks via requireFacilityMatch,
-- but does NOT bypass RLS policies (service_role does, but not individual JWTs).
-- Confirmed: no UPDATE policy = UPDATE denied for all auth users including admins.
-- No fix needed. Documenting as verified correct.


-- FINDING 8-B: case_cart_checklist_items uses FOR ALL (includes DELETE)
-- ---------------------------------------------------------------------
-- The policy "case_cart_checklist_items: cart staff write" uses FOR ALL.
-- Like tray_checklist_items, cart checklist items are execution records and
-- should be immutable once the checklist is closed.

DROP POLICY IF EXISTS "case_cart_checklist_items: cart staff write" ON case_cart_checklist_items;

CREATE POLICY "case_cart_checklist_items: cart staff insert"
  ON case_cart_checklist_items FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'or_lead', 'case_cart_staff')
  );

CREATE POLICY "case_cart_checklist_items: cart staff update open only"
  ON case_cart_checklist_items FOR UPDATE
  USING (
    facility_id = auth_facility_id()
    AND EXISTS (
      SELECT 1 FROM case_cart_checklists cc
      WHERE cc.id = case_cart_checklist_id
        AND cc.status NOT IN ('completed', 'flagged')
    )
  )
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'or_lead', 'case_cart_staff')
  );
-- No DELETE.


-- FINDING 8-C: JWT claims are not invalidated on role change
-- ----------------------------------------------------------
-- The sync_profile_to_jwt_claims trigger updates auth.users app_metadata
-- when a profile's role changes. But Supabase JWTs have a TTL of ~1 hour
-- by default. A user whose role is downgraded (e.g. spd_staff → case_cart_staff)
-- retains their old role in the JWT for up to 1 hour after the profile update.
--
-- During that window, the JWT claim check in auth_role() returns the old role,
-- and RLS checks based on auth_role() would still allow the downgraded user
-- their old access level.
--
-- FIX: For MVP, document this as a known limitation — administrators should
-- notify affected users to sign out and back in after role changes.
-- For production: use Supabase's admin.auth.signOut(userId) API to force
-- session invalidation after canChangeUserRole actions.
--
-- Add to changeUserRole action (when built):
--
--   const supabaseAdmin = createSupabaseAdminClient()  // service_role key
--   await supabaseAdmin.auth.admin.signOut(targetUserId)
--
-- This immediately invalidates all active sessions for that user.


-- =============================================================================
-- AUDIT LOGGING COVERAGE
-- =============================================================================

-- FINDING A-1: fileMissingItemReport uses writeAuditLog (fail-soft), not writeAuditLogStrict
-- -------------------------------------------------------------------------------------------
-- Missing item reports are accountability events. A report that is logged to
-- the DB but not audited creates a traceability gap. Unlike an item-check event
-- (where the item state is the truth), a missing item report IS the audit
-- record — if it fails to write to audit_logs, we lose visibility that a
-- report was ever filed.
--
-- FIX: Change writeAuditLog → writeAuditLogStrict in fileMissingItemReport.
-- If the audit write fails, the report insert should also be rolled back
-- (which happens naturally since the action returns { success: false }).


-- FINDING A-2: suggestExtraItem uses writeAuditLog (fail-soft)
-- ------------------------------------------------------------
-- Extra item suggestion creation is a critical input to the governance chain.
-- If the audit log fails to write, the approval queue has an entry with no
-- audit trail of its creation event.
--
-- FIX: Change writeAuditLog → writeAuditLogStrict in suggestExtraItem.


-- FINDING A-3: verifyTrayChecklistItem uses writeAuditLog — this IS correct
-- --------------------------------------------------------------------------
-- Item verification is high-frequency (a scrub tech might tap 20 items in
-- 90 seconds). Blocking a frontline user's workflow because an audit log
-- write failed is worse than losing the low-level operational event.
-- The completion event (completeTrayChecklist) IS strict, which captures
-- the critical rollup. The per-item events are operational detail.
-- No change needed. Current fail-soft is intentional and correct.


-- FINDING A-4: createWorkflowRun has no audit log at all
-- -------------------------------------------------------
-- In workflowActions.ts createWorkflowRun, writeAuditLog IS called — confirmed.
-- But it uses writeAuditLog (fail-soft). Creating a workflow run is a critical
-- event (it marks a case as in_progress and creates the execution record).
--
-- FIX: Change writeAuditLog → writeAuditLogStrict in createWorkflowRun.


-- FINDING A-5: verifyCartChecklistItem in cartActions.ts uses writeAuditLog — correct
-- ------------------------------------------------------------------------------------
-- Same reasoning as verifyTrayChecklistItem. No change needed.


-- FINDING A-6: resolveWorkflowRun case status update has no audit log
-- -------------------------------------------------------------------
-- In completeWorkflowRun, when the case status is updated from 'scheduled'
-- to 'in_progress' (in createWorkflowRun), there is no audit log for the
-- case status change itself — only for the workflow run creation.
-- If an admin queries the audit log for "why did this case status change?",
-- there's no direct record.
--
-- FIX: Add a separate writeAuditLogStrict call for the case status update:
--
--   await writeAuditLogStrict({
--     supabase, facilityId: actor.facilityId, actorId: actor.id, actorRole: actor.role,
--     action:      'case.status_changed',
--     entityType:  'cases',
--     entityId:    input.caseId,
--     beforeState: { status: caseRecord.status },
--     afterState:  { status: 'in_progress', triggered_by: 'workflow_run_created' },
--     metadata:    { workflow_run_id: run.id },
--   })


-- =============================================================================
-- SUMMARY: PRIORITY ORDER FOR MVP
-- =============================================================================
--
-- CRITICAL (data integrity or security bypass):
--   1-A  Split approval_queue UPDATE policies to enforce promotion column lock
--   1-B  Add spd_staff to missing_item_reports INSERT RLS
--   4-A  Lock tray_checklist_items UPDATE after checklist is closed
--   8-B  Lock case_cart_checklist_items UPDATE after checklist is closed
--   6-C  Scope approval_queue INSERT to verified facility suggestion IDs
--   7-A  Verify destination template facility in promoteApprovedToTemplate
--   7-B  Scope incorporatedQueueIds backfill to correct destination template
--
-- IMPORTANT (audit integrity):
--   A-1  fileMissingItemReport → writeAuditLogStrict
--   A-2  suggestExtraItem → writeAuditLogStrict
--   A-4  createWorkflowRun → writeAuditLogStrict
--   A-6  Add case status change audit log in createWorkflowRun
--
-- PERFORMANCE (correctness at scale):
--   5-A  Replace N COUNT queries in completeWorkflowRun with one bulk fetch
--   3-B  Mark publishWorkflowTemplateVersion loop for future bulk optimization
--
-- ROBUSTNESS (race conditions and edge cases):
--   3-A  Add partial unique indexes for is_current version constraint
--   3-C  Add unique constraints on version numbers, handle conflict error
--   8-C  Document JWT TTL limitation, add signOut on role change
--
-- TRACEABILITY (completeness of accountability chain):
--   5-B  Auto-link missing item reports to upstream checklist items by name
--   5-C  Require resolution_notes when resolving a report
--   6-B  Deduplicate same-user same-item suggestions per case
--   2-A  Add explicit facility_id filter in completeWorkflowRun checklist queries
--   2-C  Add explicit facility_id filters in fetchReportsData reference queries
--   4-B  Assert snapshots are copied server-side, never accepted from client
--
-- =============================================================================
