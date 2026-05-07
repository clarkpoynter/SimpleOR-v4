-- =============================================================================
-- supabase/migrations/0002_rls_policies.sql
-- Row-Level Security policies for SimpleOR.
--
-- Architecture:
--   - Auth JWT carries: sub (user id), email
--   - app_metadata carries: facility_id, role (set by a DB function on login)
--   - auth_facility_id() and auth_role() extract these from the JWT
--   - All operational tables check facility_id = auth_facility_id()
--   - Template writes check auth_role() IN ('facility_admin', 'system_admin')
--   - Audit log has INSERT only — no UPDATE or DELETE policy
-- =============================================================================


-- ---------------------------------------------------------------------------
-- JWT CLAIM HELPERS
-- These functions read from the JWT app_metadata, which is set by the
-- handle_new_user trigger (below) and kept in sync on profile updates.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION auth_facility_id() RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  AS $$
    SELECT (auth.jwt() -> 'app_metadata' ->> 'facility_id')::uuid
  $$;

CREATE OR REPLACE FUNCTION auth_role() RETURNS text
  LANGUAGE sql STABLE SECURITY DEFINER
  AS $$
    SELECT auth.jwt() -> 'app_metadata' ->> 'role'
  $$;

-- ---------------------------------------------------------------------------
-- TRIGGER: sync app_metadata on profile insert/update
-- This keeps the JWT claims in sync when a user's role changes.
-- The user must re-authenticate (or their token must expire) for the new
-- role to take effect in the JWT. For MVP, forced re-login on role change
-- is acceptable; for production, add token revocation.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION sync_profile_to_jwt_claims()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  -- Update auth.users app_metadata so the JWT carries the latest role + facility
  UPDATE auth.users
  SET raw_app_meta_data = raw_app_meta_data ||
    jsonb_build_object(
      'facility_id', NEW.facility_id::text,
      'role',        NEW.role::text
    )
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sync_profile_claims
  AFTER INSERT OR UPDATE OF role, facility_id ON profiles
  FOR EACH ROW EXECUTE FUNCTION sync_profile_to_jwt_claims();


-- =============================================================================
-- PROFILES
-- =============================================================================

CREATE POLICY "profiles: users read own facility"
  ON profiles FOR SELECT
  USING (facility_id = auth_facility_id());

CREATE POLICY "profiles: admins write"
  ON profiles FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );

CREATE POLICY "profiles: admins update"
  ON profiles FOR UPDATE
  USING (facility_id = auth_facility_id())
  WITH CHECK (auth_role() IN ('system_admin', 'facility_admin'));

-- Users can update their own display name only (not role or facility)
CREATE POLICY "profiles: self update display name"
  ON profiles FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND facility_id = auth_facility_id()
    -- Prevent self-promotion: the role column cannot be changed via this policy
    AND role = (SELECT role FROM profiles WHERE id = auth.uid())
  );


-- =============================================================================
-- REFERENCE DATA (facilities, service_lines, procedures)
-- All roles read; only admins write.
-- =============================================================================

CREATE POLICY "facilities: read own"
  ON facilities FOR SELECT
  USING (id = auth_facility_id());

CREATE POLICY "service_lines: facility read"
  ON service_lines FOR SELECT
  USING (facility_id = auth_facility_id());

CREATE POLICY "service_lines: admin write"
  ON service_lines FOR ALL
  USING (facility_id = auth_facility_id())
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );

CREATE POLICY "procedures: facility read"
  ON procedures FOR SELECT
  USING (facility_id = auth_facility_id());

CREATE POLICY "procedures: admin write"
  ON procedures FOR ALL
  USING (facility_id = auth_facility_id())
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );


-- =============================================================================
-- TRAY TEMPLATES
-- Read: all roles in facility (everyone can see the standard).
-- Write: facility_admin and system_admin ONLY.
--
-- This is the database enforcement of the product rule:
-- "Frontline users cannot directly edit templates."
-- Leads (spd_lead, or_lead) also cannot write templates — they can only
-- review the approval queue and submit recommendations. Standardization
-- is an admin-only act.
-- =============================================================================

CREATE POLICY "trays: all facility roles read"
  ON trays FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "trays: admin write only"
  ON trays FOR ALL
  USING (facility_id = auth_facility_id())
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );

CREATE POLICY "tray_versions: facility read"
  ON tray_versions FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "tray_versions: admin write"
  ON tray_versions FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );
-- No UPDATE policy on tray_versions — published versions are immutable.
-- No DELETE policy — versions are never deleted.

CREATE POLICY "tray_items: facility read"
  ON tray_items FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "tray_items: admin insert only"
  ON tray_items FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );
-- No UPDATE or DELETE — tray_items are immutable once the version is published.


-- =============================================================================
-- CASE CART TEMPLATES
-- Same pattern as tray templates.
-- =============================================================================

CREATE POLICY "case_cart_templates: facility read"
  ON case_cart_templates FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "case_cart_templates: admin write"
  ON case_cart_templates FOR ALL
  USING (facility_id = auth_facility_id())
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );

CREATE POLICY "case_cart_template_versions: facility read"
  ON case_cart_template_versions FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "case_cart_template_versions: admin insert"
  ON case_cart_template_versions FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );

CREATE POLICY "case_cart_template_items: facility read"
  ON case_cart_template_items FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "case_cart_template_items: admin insert"
  ON case_cart_template_items FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );


-- =============================================================================
-- WORKFLOW TEMPLATES — same pattern
-- =============================================================================

CREATE POLICY "workflow_templates: facility read"
  ON workflow_templates FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "workflow_templates: admin write"
  ON workflow_templates FOR ALL
  USING (facility_id = auth_facility_id())
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );

CREATE POLICY "workflow_template_versions: facility read"
  ON workflow_template_versions FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "workflow_template_versions: admin insert"
  ON workflow_template_versions FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );

CREATE POLICY "workflow_template_steps: facility read"
  ON workflow_template_steps FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "workflow_template_steps: admin insert"
  ON workflow_template_steps FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );

CREATE POLICY "workflow_template_step_items: facility read"
  ON workflow_template_step_items FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "workflow_template_step_items: admin insert"
  ON workflow_template_step_items FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );


-- =============================================================================
-- CASES
-- Read: all roles in facility.
-- Insert: or_lead, facility_admin, system_admin.
-- Update: or_lead, circulating_nurse, facility_admin, system_admin (status changes).
-- =============================================================================

CREATE POLICY "cases: facility read"
  ON cases FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "cases: leads create"
  ON cases FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'or_lead')
  );

CREATE POLICY "cases: or team update"
  ON cases FOR UPDATE
  USING (facility_id = auth_facility_id())
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'or_lead', 'circulating_nurse')
  );


-- =============================================================================
-- TRAY CHECKLISTS + ITEMS
-- SPD staff and leads execute; all OR-adjacent roles can read.
-- =============================================================================

CREATE POLICY "tray_checklists: facility read"
  ON tray_checklists FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "tray_checklists: spd create"
  ON tray_checklists FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'spd_lead', 'spd_staff')
  );

CREATE POLICY "tray_checklists: spd update"
  ON tray_checklists FOR UPDATE
  USING (facility_id = auth_facility_id())
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'spd_lead', 'spd_staff')
  );

CREATE POLICY "tray_checklist_items: facility read"
  ON tray_checklist_items FOR SELECT USING (facility_id = auth_facility_id());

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
-- No DELETE policy — execution records are permanent.


-- =============================================================================
-- CASE CART CHECKLISTS + ITEMS
-- =============================================================================

CREATE POLICY "case_cart_checklists: facility read"
  ON case_cart_checklists FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "case_cart_checklists: cart staff write"
  ON case_cart_checklists FOR ALL
  USING (facility_id = auth_facility_id())
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'or_lead', 'case_cart_staff')
  );

CREATE POLICY "case_cart_checklist_items: facility read"
  ON case_cart_checklist_items FOR SELECT USING (facility_id = auth_facility_id());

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
-- No DELETE policy — execution records are permanent.


-- =============================================================================
-- WORKFLOW RUNS + STEPS
-- =============================================================================

CREATE POLICY "workflow_runs: facility read"
  ON workflow_runs FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "workflow_runs: or team write"
  ON workflow_runs FOR ALL
  USING (facility_id = auth_facility_id())
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'or_lead', 'scrub_tech', 'circulating_nurse')
  );

CREATE POLICY "workflow_run_steps: facility read"
  ON workflow_run_steps FOR SELECT USING (facility_id = auth_facility_id());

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
  );
-- No DELETE policy — workflow run steps are permanent execution records.


-- =============================================================================
-- MISSING ITEM REPORTS
-- =============================================================================

CREATE POLICY "missing_item_reports: facility read"
  ON missing_item_reports FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "missing_item_reports: frontline insert"
  ON missing_item_reports FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN (
      'system_admin', 'facility_admin', 'or_lead', 'spd_lead',
      'scrub_tech', 'circulating_nurse', 'case_cart_staff', 'spd_staff'
      -- spd_staff must be included: they file tray_prep missing reports
      -- spd_lead must be included: they resolve and may also file
    )
  );

CREATE POLICY "missing_item_reports: leads resolve"
  ON missing_item_reports FOR UPDATE
  USING (facility_id = auth_facility_id())
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'or_lead', 'spd_lead')
  );


-- =============================================================================
-- EXTRA ITEM SUGGESTIONS
-- All operational OR-present roles can insert (case-level only).
-- SPD staff and spd_lead are excluded: they are not present for live cases.
-- Their equivalent is noting a tray discrepancy on the tray checklist,
-- which generates a missing_item_report via completeTrayChecklist.
--
-- Suggestion records are immutable once created — no UPDATE or DELETE.
-- =============================================================================

CREATE POLICY "extra_item_suggestions: facility read"
  ON extra_item_suggestions FOR SELECT USING (facility_id = auth_facility_id());

CREATE POLICY "extra_item_suggestions: or-present roles insert"
  ON extra_item_suggestions FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN (
      'system_admin', 'facility_admin', 'or_lead',
      'scrub_tech', 'circulating_nurse', 'case_cart_staff'
      -- spd_staff and spd_lead intentionally excluded
    )
  );
-- No UPDATE policy — suggestions are immutable records of what was used


-- =============================================================================
-- APPROVAL QUEUE
-- Read:   leads and admins (both can see the queue)
-- Insert: any authenticated user in facility (auto-created by suggestExtraItem)
-- Update: two-step model enforced here and in Server Actions:
--   Step 1 (status → approved/rejected): leads and admins
--   Step 2 (promotion_target + promote_to_*): admins only
--   RLS cannot enforce which specific columns are being updated in a single
--   UPDATE policy, so we rely on the Server Action layer to split these.
--   The RLS policy allows leads to UPDATE, but the Server Action for
--   promoteApprovedToTemplate requires canPromoteApprovedToTemplate (admins only).
-- =============================================================================

CREATE POLICY "approval_queue: leads and admins read"
  ON approval_queue FOR SELECT
  USING (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'or_lead', 'spd_lead')
  );

CREATE POLICY "approval_queue: facility-scoped insert"
  ON approval_queue FOR INSERT
  WITH CHECK (
    facility_id = auth_facility_id()
    -- Ensure the referenced suggestion also belongs to this facility
    AND (
      extra_item_suggestion_id IS NULL
      OR EXISTS (
        SELECT 1 FROM extra_item_suggestions eis
        WHERE eis.id = extra_item_suggestion_id
          AND eis.facility_id = auth_facility_id()
      )
    )
  );

-- Step 1 updates: clinical review (status, reviewer fields) — leads and admins
-- Can only act on pending items; non-admins cannot set promotion columns.
CREATE POLICY "approval_queue: step1 review update"
  ON approval_queue FOR UPDATE
  USING (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'or_lead', 'spd_lead')
    AND status = 'pending'
  )
  WITH CHECK (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin', 'or_lead', 'spd_lead')
    -- Non-admins: promotion_target must remain null (cannot set it)
    AND (
      auth_role() IN ('system_admin', 'facility_admin')
      OR promotion_target IS NULL
    )
  );

-- Step 2 updates: standardization (promotion columns + version backfill) — admins only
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


-- =============================================================================
-- AUDIT LOGS
-- INSERT only. No UPDATE. No DELETE. Ever.
-- Reads restricted to admins only.
-- =============================================================================

CREATE POLICY "audit_logs: admin read"
  ON audit_logs FOR SELECT
  USING (
    facility_id = auth_facility_id()
    AND auth_role() IN ('system_admin', 'facility_admin')
  );

CREATE POLICY "audit_logs: authenticated insert"
  ON audit_logs FOR INSERT
  WITH CHECK (facility_id = auth_facility_id());

-- Intentionally no UPDATE policy.
-- Intentionally no DELETE policy.
-- Postgres: absence of a policy = implicit DENY for that operation.
