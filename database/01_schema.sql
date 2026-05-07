-- =============================================================================
-- SimpleOR — Complete Database Schema
-- Supabase / PostgreSQL
-- =============================================================================
-- Design principles:
--   1. Templates are NEVER mutated once published — new versions are new rows
--   2. Execution records snapshot template state at creation time
--   3. Every table with user-facing data is facility-scoped
--   4. Soft deletes via is_archived on reference/template tables
--   5. Audit log is append-only (enforced by RLS — no UPDATE/DELETE policy)
--   6. Missing item reports carry backward links to the upstream record
--      that should have prevented the gap (tray_checklist_item, case_cart, etc.)
-- =============================================================================


-- ---------------------------------------------------------------------------
-- EXTENSIONS
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";


-- ---------------------------------------------------------------------------
-- ENUMS
-- ---------------------------------------------------------------------------

CREATE TYPE user_role AS ENUM (
  'system_admin',
  'facility_admin',
  'spd_lead',
  'or_lead',
  'spd_staff',
  'case_cart_staff',
  'scrub_tech',
  'circulating_nurse',
  'executive_viewer'
);

CREATE TYPE approval_status AS ENUM (
  'pending',
  'approved',
  'rejected',
  'withdrawn'
);

CREATE TYPE suggestion_type AS ENUM (
  'missing',    -- item was expected but absent
  'extra'       -- item was added ad-hoc during the case
);

CREATE TYPE promotion_target AS ENUM (
  'optional',   -- item becomes optional in template
  'required'    -- item becomes required in template
);

CREATE TYPE workflow_step_type AS ENUM (
  'check',      -- binary verified / not-verified
  'count',      -- numeric quantity confirmation
  'sign',       -- role-specific attestation
  'timeout'     -- time-gated hold step
);

CREATE TYPE checklist_status AS ENUM (
  'not_started',
  'in_progress',
  'completed',
  'flagged'     -- completed but with open missing-item reports
);

CREATE TYPE case_status AS ENUM (
  'scheduled',
  'in_prep',
  'in_progress',
  'completed',
  'cancelled'
);

CREATE TYPE item_category AS ENUM (
  'instrument',
  'implant',
  'supply',
  'suture',
  'medication',
  'equipment',
  'other'
);

CREATE TYPE audit_action AS ENUM (
  -- Case
  'case.created',
  'case.status_changed',
  'case.completed',
  'case.cancelled',
  -- Tray checklists
  'tray_checklist.created',
  'tray_checklist.item_checked',
  'tray_checklist.item_unchecked',
  'tray_checklist.completed',
  'tray_checklist.flagged',
  -- Case cart
  'case_cart_checklist.created',
  'case_cart_checklist.item_checked',
  'case_cart_checklist.item_unchecked',
  'case_cart_checklist.completed',
  -- Workflow
  'workflow_run.created',
  'workflow_run.step_completed',
  'workflow_run.completed',
  -- Suggestions & reports
  'missing_item.reported',
  'missing_item.resolved',
  'extra_item.logged',
  -- Approval queue
  'approval.submitted',
  'approval.approved',
  'approval.rejected',
  'approval.promoted_to_template',
  -- Templates
  'template.tray_version_published',
  'template.case_cart_version_published',
  'template.workflow_version_published',
  'template.item_added',
  'template.item_removed',
  -- Admin
  'user.role_assigned',
  'user.role_revoked',
  'user.invited'
);


-- ---------------------------------------------------------------------------
-- FACILITIES
-- ---------------------------------------------------------------------------

CREATE TABLE facilities (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  slug          text NOT NULL UNIQUE,          -- URL-safe identifier
  address       text,
  timezone      text NOT NULL DEFAULT 'America/Chicago',
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE facilities IS
  'Top-level organizational unit. All data is scoped to a facility.';


-- ---------------------------------------------------------------------------
-- PROFILES (extends auth.users)
-- ---------------------------------------------------------------------------

CREATE TABLE profiles (
  id              uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  facility_id     uuid NOT NULL REFERENCES facilities(id),
  display_name    text NOT NULL,
  email           text NOT NULL,
  role            user_role NOT NULL,
  is_active       boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE profiles IS
  'One profile per user per facility. Role is stored here and mirrored into JWT claims.';

CREATE INDEX idx_profiles_facility    ON profiles(facility_id);
CREATE INDEX idx_profiles_role        ON profiles(role);
CREATE INDEX idx_profiles_facility_role ON profiles(facility_id, role);


-- ---------------------------------------------------------------------------
-- SERVICE LINES
-- ---------------------------------------------------------------------------

CREATE TABLE service_lines (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id   uuid NOT NULL REFERENCES facilities(id),
  name          text NOT NULL,          -- e.g. "Orthopedics", "General Surgery"
  abbreviation  text,
  is_archived   boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (facility_id, name)
);

CREATE INDEX idx_service_lines_facility ON service_lines(facility_id);


-- ---------------------------------------------------------------------------
-- PROCEDURES
-- ---------------------------------------------------------------------------

CREATE TABLE procedures (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id     uuid NOT NULL REFERENCES facilities(id),
  service_line_id uuid REFERENCES service_lines(id),
  name            text NOT NULL,        -- e.g. "Total Knee Arthroplasty"
  cpt_code        text,                 -- optional CPT code for reporting
  average_duration_minutes int,
  is_archived     boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (facility_id, name)
);

CREATE INDEX idx_procedures_facility       ON procedures(facility_id);
CREATE INDEX idx_procedures_service_line   ON procedures(service_line_id);


-- =============================================================================
-- TRAY TEMPLATES
-- Trays are managed by SPD. Templates version; executions snapshot.
-- =============================================================================

CREATE TABLE trays (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id     uuid NOT NULL REFERENCES facilities(id),
  name            text NOT NULL,        -- e.g. "Ortho Basic Tray"
  description     text,
  service_line_id uuid REFERENCES service_lines(id),
  is_archived     boolean NOT NULL DEFAULT false,
  created_by      uuid NOT NULL REFERENCES profiles(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (facility_id, name)
);

COMMENT ON TABLE trays IS
  'The canonical tray concept. Specific item lists live in tray_versions.';

CREATE INDEX idx_trays_facility ON trays(facility_id);

-- ---------------------------------------------------------------------------

CREATE TABLE tray_versions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tray_id         uuid NOT NULL REFERENCES trays(id),
  facility_id     uuid NOT NULL REFERENCES facilities(id),
  version_number  int NOT NULL,
  is_published    boolean NOT NULL DEFAULT false,
  is_current      boolean NOT NULL DEFAULT false,  -- only one row per tray is current
  published_at    timestamptz,
  published_by    uuid REFERENCES profiles(id),
  notes           text,                            -- changelog notes
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tray_id, version_number)
);

COMMENT ON TABLE tray_versions IS
  'Immutable once published. New edits create a new version row. '
  'is_current=true marks the active template for new checklists.';

CREATE INDEX idx_tray_versions_tray        ON tray_versions(tray_id);
CREATE INDEX idx_tray_versions_current     ON tray_versions(tray_id, is_current) WHERE is_current = true;

-- ---------------------------------------------------------------------------

CREATE TABLE tray_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tray_version_id uuid NOT NULL REFERENCES tray_versions(id),
  facility_id     uuid NOT NULL REFERENCES facilities(id),
  name            text NOT NULL,
  category        item_category NOT NULL DEFAULT 'instrument',
  quantity        int NOT NULL DEFAULT 1,
  is_required     boolean NOT NULL DEFAULT true,
  position        int NOT NULL DEFAULT 0,     -- sort order
  notes           text,
  created_at      timestamptz NOT NULL DEFAULT now()
  -- No updated_at: tray_items are immutable once the version is published.
  -- To change an item, publish a new tray_version.
);

COMMENT ON TABLE tray_items IS
  'Items belonging to a specific tray version. Never mutated after version publish.';

CREATE INDEX idx_tray_items_version ON tray_items(tray_version_id);


-- =============================================================================
-- TRAY CHECKLIST EXECUTIONS
-- Created by SPD staff when physically preparing a tray for a case.
-- =============================================================================

CREATE TABLE tray_checklists (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id         uuid NOT NULL REFERENCES facilities(id),
  tray_id             uuid NOT NULL REFERENCES trays(id),
  tray_version_id     uuid NOT NULL REFERENCES tray_versions(id),
  -- Snapshot fields — captured at creation so history survives template changes
  tray_name_snapshot  text NOT NULL,
  case_id             uuid,                              -- linked after case assignment (nullable early)
  status              checklist_status NOT NULL DEFAULT 'not_started',
  prepared_by         uuid NOT NULL REFERENCES profiles(id),
  started_at          timestamptz,
  completed_at        timestamptz,
  or_room             text,
  notes               text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE tray_checklists IS
  'One execution of a tray preparation. Linked to the tray_version used, '
  'but items are snapshotted into tray_checklist_items so history is preserved.';

CREATE INDEX idx_tray_checklists_facility   ON tray_checklists(facility_id);
CREATE INDEX idx_tray_checklists_case       ON tray_checklists(case_id);
CREATE INDEX idx_tray_checklists_status     ON tray_checklists(status);
CREATE INDEX idx_tray_checklists_prepared   ON tray_checklists(prepared_by);

-- ---------------------------------------------------------------------------

CREATE TABLE tray_checklist_items (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tray_checklist_id     uuid NOT NULL REFERENCES tray_checklists(id) ON DELETE CASCADE,
  tray_item_id          uuid REFERENCES tray_items(id),   -- nullable: extra items have no source
  -- Snapshot fields
  name_snapshot         text NOT NULL,
  category_snapshot     item_category NOT NULL,
  quantity_expected     int NOT NULL,
  quantity_found        int,                              -- null = not yet verified
  is_required_snapshot  boolean NOT NULL,
  -- Verification
  is_verified           boolean NOT NULL DEFAULT false,
  is_missing            boolean NOT NULL DEFAULT false,  -- true if expected but not found
  verified_by           uuid REFERENCES profiles(id),
  verified_at           timestamptz,
  position              int NOT NULL DEFAULT 0,
  notes                 text,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE tray_checklist_items IS
  'Snapshot of each item at the time the checklist was created. '
  'tray_item_id links back to the source template item for traceability, '
  'but all display fields are copied so the record stands alone historically.';

CREATE INDEX idx_tray_checklist_items_checklist ON tray_checklist_items(tray_checklist_id);
CREATE INDEX idx_tray_checklist_items_missing   ON tray_checklist_items(tray_checklist_id) WHERE is_missing = true;


-- =============================================================================
-- CASES
-- The central execution record. Everything links to a case.
-- =============================================================================

CREATE TABLE cases (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id         uuid NOT NULL REFERENCES facilities(id),
  procedure_id        uuid REFERENCES procedures(id),
  service_line_id     uuid REFERENCES service_lines(id),
  -- Snapshot fields for historical integrity
  procedure_name_snapshot   text NOT NULL,
  service_line_name_snapshot text,
  -- Logistics
  or_room             text NOT NULL,
  scheduled_at        timestamptz NOT NULL,
  surgeon_name        text,
  patient_mrn         text,           -- masked in reporting for PHI compliance
  status              case_status NOT NULL DEFAULT 'scheduled',
  -- Tracking
  created_by          uuid NOT NULL REFERENCES profiles(id),
  started_at          timestamptz,
  completed_at        timestamptz,
  cancelled_at        timestamptz,
  cancellation_reason text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE cases IS
  'Central execution record. tray_checklists, case_cart_checklists, and '
  'workflow_runs all link here via case_id. Missing reports also root here.';

CREATE INDEX idx_cases_facility       ON cases(facility_id);
CREATE INDEX idx_cases_status         ON cases(status);
CREATE INDEX idx_cases_scheduled      ON cases(facility_id, scheduled_at);
CREATE INDEX idx_cases_procedure      ON cases(procedure_id);


-- =============================================================================
-- CASE CART TEMPLATES
-- What should be on the cart for a given procedure.
-- =============================================================================

CREATE TABLE case_cart_templates (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id     uuid NOT NULL REFERENCES facilities(id),
  procedure_id    uuid REFERENCES procedures(id),
  name            text NOT NULL,
  description     text,
  is_archived     boolean NOT NULL DEFAULT false,
  created_by      uuid NOT NULL REFERENCES profiles(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (facility_id, name)
);

CREATE INDEX idx_case_cart_templates_facility   ON case_cart_templates(facility_id);
CREATE INDEX idx_case_cart_templates_procedure  ON case_cart_templates(procedure_id);

-- ---------------------------------------------------------------------------

CREATE TABLE case_cart_template_versions (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_cart_template_id   uuid NOT NULL REFERENCES case_cart_templates(id),
  facility_id             uuid NOT NULL REFERENCES facilities(id),
  version_number          int NOT NULL,
  is_published            boolean NOT NULL DEFAULT false,
  is_current              boolean NOT NULL DEFAULT false,
  published_at            timestamptz,
  published_by            uuid REFERENCES profiles(id),
  notes                   text,
  created_at              timestamptz NOT NULL DEFAULT now(),
  UNIQUE (case_cart_template_id, version_number)
);

CREATE INDEX idx_cctemplate_versions_template  ON case_cart_template_versions(case_cart_template_id);
CREATE INDEX idx_cctemplate_versions_current   ON case_cart_template_versions(case_cart_template_id, is_current)
  WHERE is_current = true;

-- ---------------------------------------------------------------------------

CREATE TABLE case_cart_template_items (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_cart_template_version_id uuid NOT NULL REFERENCES case_cart_template_versions(id),
  facility_id                 uuid NOT NULL REFERENCES facilities(id),
  name                        text NOT NULL,
  category                    item_category NOT NULL DEFAULT 'supply',
  quantity                    int NOT NULL DEFAULT 1,
  is_required                 boolean NOT NULL DEFAULT true,
  position                    int NOT NULL DEFAULT 0,
  notes                       text,
  created_at                  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_cct_items_version ON case_cart_template_items(case_cart_template_version_id);


-- =============================================================================
-- CASE CART CHECKLIST EXECUTIONS
-- =============================================================================

CREATE TABLE case_cart_checklists (
  id                              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id                     uuid NOT NULL REFERENCES facilities(id),
  case_id                         uuid NOT NULL REFERENCES cases(id),
  case_cart_template_id           uuid REFERENCES case_cart_templates(id),
  case_cart_template_version_id   uuid REFERENCES case_cart_template_versions(id),
  -- Snapshot
  template_name_snapshot          text NOT NULL,
  status                          checklist_status NOT NULL DEFAULT 'not_started',
  prepared_by                     uuid NOT NULL REFERENCES profiles(id),
  started_at                      timestamptz,
  completed_at                    timestamptz,
  notes                           text,
  created_at                      timestamptz NOT NULL DEFAULT now(),
  updated_at                      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_case_cart_checklists_case     ON case_cart_checklists(case_id);
CREATE INDEX idx_case_cart_checklists_facility ON case_cart_checklists(facility_id);

-- ---------------------------------------------------------------------------

CREATE TABLE case_cart_checklist_items (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_cart_checklist_id      uuid NOT NULL REFERENCES case_cart_checklists(id) ON DELETE CASCADE,
  case_cart_template_item_id  uuid REFERENCES case_cart_template_items(id),
  -- Snapshot
  name_snapshot               text NOT NULL,
  category_snapshot           item_category NOT NULL,
  quantity_expected           int NOT NULL,
  quantity_found              int,
  is_required_snapshot        boolean NOT NULL,
  -- Verification
  is_verified                 boolean NOT NULL DEFAULT false,
  is_missing                  boolean NOT NULL DEFAULT false,
  verified_by                 uuid REFERENCES profiles(id),
  verified_at                 timestamptz,
  position                    int NOT NULL DEFAULT 0,
  notes                       text,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_case_cart_checklist_items_checklist ON case_cart_checklist_items(case_cart_checklist_id);
CREATE INDEX idx_case_cart_checklist_items_missing   ON case_cart_checklist_items(case_cart_checklist_id)
  WHERE is_missing = true;


-- =============================================================================
-- WORKFLOW TEMPLATES
-- Step-by-step in-room workflow (time-out, site verification, count, etc.)
-- =============================================================================

CREATE TABLE workflow_templates (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id     uuid NOT NULL REFERENCES facilities(id),
  procedure_id    uuid REFERENCES procedures(id),
  name            text NOT NULL,
  description     text,
  is_archived     boolean NOT NULL DEFAULT false,
  created_by      uuid NOT NULL REFERENCES profiles(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (facility_id, name)
);

CREATE INDEX idx_workflow_templates_facility  ON workflow_templates(facility_id);
CREATE INDEX idx_workflow_templates_procedure ON workflow_templates(procedure_id);

-- ---------------------------------------------------------------------------

CREATE TABLE workflow_template_versions (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_template_id    uuid NOT NULL REFERENCES workflow_templates(id),
  facility_id             uuid NOT NULL REFERENCES facilities(id),
  version_number          int NOT NULL,
  is_published            boolean NOT NULL DEFAULT false,
  is_current              boolean NOT NULL DEFAULT false,
  published_at            timestamptz,
  published_by            uuid REFERENCES profiles(id),
  notes                   text,
  created_at              timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workflow_template_id, version_number)
);

CREATE INDEX idx_wf_versions_template ON workflow_template_versions(workflow_template_id);
CREATE INDEX idx_wf_versions_current  ON workflow_template_versions(workflow_template_id, is_current)
  WHERE is_current = true;

-- ---------------------------------------------------------------------------

CREATE TABLE workflow_template_steps (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_template_version_id uuid NOT NULL REFERENCES workflow_template_versions(id),
  facility_id                 uuid NOT NULL REFERENCES facilities(id),
  name                        text NOT NULL,       -- e.g. "Surgical time-out"
  description                 text,
  step_type                   workflow_step_type NOT NULL DEFAULT 'check',
  required_role               user_role,           -- null = any role can complete
  position                    int NOT NULL DEFAULT 0,
  is_required                 boolean NOT NULL DEFAULT true,
  timeout_seconds             int,                 -- for step_type = 'timeout'
  created_at                  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_wf_steps_version ON workflow_template_steps(workflow_template_version_id);

-- ---------------------------------------------------------------------------

CREATE TABLE workflow_template_step_items (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_template_step_id   uuid NOT NULL REFERENCES workflow_template_steps(id) ON DELETE CASCADE,
  facility_id                 uuid NOT NULL REFERENCES facilities(id),
  name                        text NOT NULL,
  category                    item_category NOT NULL DEFAULT 'supply',
  quantity                    int NOT NULL DEFAULT 1,
  is_required                 boolean NOT NULL DEFAULT true,
  position                    int NOT NULL DEFAULT 0,
  notes                       text,
  created_at                  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE workflow_template_step_items IS
  'Items that must be present/verified at a specific workflow step. '
  'Examples: sponge count items at closing step, implant verification at implant step.';

CREATE INDEX idx_wf_step_items_step ON workflow_template_step_items(workflow_template_step_id);


-- =============================================================================
-- WORKFLOW RUN EXECUTIONS
-- =============================================================================

CREATE TABLE workflow_runs (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id                 uuid NOT NULL REFERENCES facilities(id),
  case_id                     uuid NOT NULL REFERENCES cases(id),
  workflow_template_id        uuid REFERENCES workflow_templates(id),
  workflow_template_version_id uuid REFERENCES workflow_template_versions(id),
  -- Snapshot
  template_name_snapshot      text NOT NULL,
  status                      checklist_status NOT NULL DEFAULT 'not_started',
  started_by                  uuid NOT NULL REFERENCES profiles(id),
  started_at                  timestamptz,
  completed_at                timestamptz,
  notes                       text,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_workflow_runs_case     ON workflow_runs(case_id);
CREATE INDEX idx_workflow_runs_facility ON workflow_runs(facility_id);

-- ---------------------------------------------------------------------------

CREATE TABLE workflow_run_steps (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workflow_run_id             uuid NOT NULL REFERENCES workflow_runs(id) ON DELETE CASCADE,
  workflow_template_step_id   uuid REFERENCES workflow_template_steps(id),
  -- Snapshot
  name_snapshot               text NOT NULL,
  step_type_snapshot          workflow_step_type NOT NULL,
  required_role_snapshot      user_role,
  position_snapshot           int NOT NULL,
  is_required_snapshot        boolean NOT NULL,
  -- Execution
  is_completed                boolean NOT NULL DEFAULT false,
  completed_by                uuid REFERENCES profiles(id),
  completed_at                timestamptz,
  numeric_value               numeric,           -- for step_type = 'count'
  notes                       text,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_workflow_run_steps_run ON workflow_run_steps(workflow_run_id);


-- =============================================================================
-- MISSING ITEM REPORTS
-- Reported at case level. Links back to the upstream record that failed.
-- =============================================================================

CREATE TABLE missing_item_reports (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id               uuid NOT NULL REFERENCES facilities(id),
  case_id                   uuid NOT NULL REFERENCES cases(id),

  -- WHERE was the gap discovered?
  discovered_at_stage       text NOT NULL,  -- 'tray_prep', 'case_cart', 'in_room_workflow'

  -- UPSTREAM LINK — which checklist item was the upstream point of failure?
  -- Only one of these will be non-null depending on discovery stage.
  tray_checklist_item_id    uuid REFERENCES tray_checklist_items(id),
  case_cart_checklist_item_id uuid REFERENCES case_cart_checklist_items(id),
  workflow_run_step_id      uuid REFERENCES workflow_run_steps(id),

  -- Item details (snapshot so report survives template changes)
  item_name_snapshot        text NOT NULL,
  item_category_snapshot    item_category,
  quantity_expected         int,
  quantity_found            int NOT NULL DEFAULT 0,

  -- Impact
  caused_delay              boolean NOT NULL DEFAULT false,
  delay_minutes             int,
  clinical_impact_notes     text,

  -- Resolution
  was_resolved              boolean NOT NULL DEFAULT false,
  resolved_by               uuid REFERENCES profiles(id),
  resolved_at               timestamptz,
  resolution_notes          text,

  -- Metadata
  reported_by               uuid NOT NULL REFERENCES profiles(id),
  reported_at               timestamptz NOT NULL DEFAULT now(),
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE missing_item_reports IS
  'Root cause traceability: discovered_at_stage tells you where the gap was caught. '
  'The upstream FK (tray_checklist_item_id OR case_cart_checklist_item_id OR '
  'workflow_run_step_id) tells you which upstream record should have caught it earlier. '
  'Only one FK will be non-null per report.';

CREATE INDEX idx_missing_reports_facility  ON missing_item_reports(facility_id);
CREATE INDEX idx_missing_reports_case      ON missing_item_reports(case_id);
CREATE INDEX idx_missing_reports_stage     ON missing_item_reports(discovered_at_stage);
CREATE INDEX idx_missing_reports_unresolved ON missing_item_reports(facility_id)
  WHERE was_resolved = false;


-- =============================================================================
-- EXTRA ITEM SUGGESTIONS
-- Ad-hoc items added during a case. Can be promoted into templates.
-- =============================================================================

CREATE TABLE extra_item_suggestions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id         uuid NOT NULL REFERENCES facilities(id),
  case_id             uuid NOT NULL REFERENCES cases(id),

  -- Where in the workflow was this extra item noted?
  noted_at_stage      text NOT NULL,   -- 'tray_prep', 'case_cart', 'in_room_workflow'

  -- Lightweight context link (only one non-null)
  tray_checklist_id           uuid REFERENCES tray_checklists(id),
  case_cart_checklist_id      uuid REFERENCES case_cart_checklists(id),
  workflow_run_id             uuid REFERENCES workflow_runs(id),

  -- Item details
  item_name           text NOT NULL,
  item_category       item_category NOT NULL DEFAULT 'supply',
  quantity_used       int NOT NULL DEFAULT 1,
  reason_notes        text,

  -- Metadata
  suggested_by        uuid NOT NULL REFERENCES profiles(id),
  suggested_at        timestamptz NOT NULL DEFAULT now(),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE extra_item_suggestions IS
  'Case-level first. Frontline staff log what was actually used. '
  'Approval queue decides if this should become a template item.';

CREATE INDEX idx_extra_suggestions_facility ON extra_item_suggestions(facility_id);
CREATE INDEX idx_extra_suggestions_case     ON extra_item_suggestions(case_id);


-- =============================================================================
-- APPROVAL QUEUE
-- Connects extra_item_suggestions to admin review and optional template promotion.
-- =============================================================================

CREATE TABLE approval_queue (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id                 uuid NOT NULL REFERENCES facilities(id),
  extra_item_suggestion_id    uuid NOT NULL REFERENCES extra_item_suggestions(id),

  status                      approval_status NOT NULL DEFAULT 'pending',
  promotion_target            promotion_target,       -- set if approved for promotion
  
  -- Which template should it be promoted into? (only one non-null if promoted)
  promote_to_tray_id                  uuid REFERENCES trays(id),
  promote_to_case_cart_template_id    uuid REFERENCES case_cart_templates(id),
  promote_to_workflow_template_id     uuid REFERENCES workflow_templates(id),

  -- After approval, which template version was it added to?
  promoted_to_tray_version_id             uuid REFERENCES tray_versions(id),
  promoted_to_case_cart_version_id        uuid REFERENCES case_cart_template_versions(id),
  promoted_to_workflow_version_id         uuid REFERENCES workflow_template_versions(id),

  reviewed_by                 uuid REFERENCES profiles(id),
  reviewed_at                 timestamptz,
  reviewer_notes              text,

  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE approval_queue IS
  'One queue entry per suggestion requiring review. '
  'Approved entries carry promotion target details and — once the admin publishes '
  'the new template version — the promoted_to_* FK is backfilled.';

CREATE INDEX idx_approval_queue_facility ON approval_queue(facility_id);
CREATE INDEX idx_approval_queue_status   ON approval_queue(status);
CREATE INDEX idx_approval_queue_pending  ON approval_queue(facility_id)
  WHERE status = 'pending';


-- =============================================================================
-- AUDIT LOGS
-- Append-only. RLS: INSERT allowed, no UPDATE, no DELETE.
-- =============================================================================

CREATE TABLE audit_logs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at    timestamptz NOT NULL DEFAULT now(),

  -- Who
  facility_id   uuid NOT NULL REFERENCES facilities(id),
  actor_id      uuid NOT NULL REFERENCES auth.users(id),
  actor_role    user_role NOT NULL,

  -- What
  action        audit_action NOT NULL,
  entity_type   text NOT NULL,          -- table name: 'cases', 'tray_checklists', etc.
  entity_id     uuid NOT NULL,

  -- State change
  before_state  jsonb,                  -- nullable snapshot before mutation
  after_state   jsonb,                  -- nullable snapshot after mutation

  -- Extra context
  metadata      jsonb                   -- e.g. { ip, user_agent, case_id, or_room }
);

COMMENT ON TABLE audit_logs IS
  'Immutable append-only log. RLS enforces INSERT-only — no UPDATE or DELETE policy exists. '
  'before_state/after_state carry JSONB snapshots for full reconstruction.';

CREATE INDEX idx_audit_logs_facility    ON audit_logs(facility_id);
CREATE INDEX idx_audit_logs_actor       ON audit_logs(actor_id);
CREATE INDEX idx_audit_logs_entity      ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_action      ON audit_logs(action);
CREATE INDEX idx_audit_logs_created     ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_facility_ts ON audit_logs(facility_id, created_at DESC);


-- =============================================================================
-- UPDATED_AT TRIGGERS
-- Auto-maintain updated_at on all mutable tables.
-- =============================================================================

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Apply to every table with updated_at
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'facilities', 'profiles', 'service_lines', 'procedures',
    'trays', 'tray_checklists', 'tray_checklist_items',
    'cases',
    'case_cart_templates', 'case_cart_checklists', 'case_cart_checklist_items',
    'workflow_templates', 'workflow_runs', 'workflow_run_steps',
    'missing_item_reports', 'extra_item_suggestions', 'approval_queue'
  ]
  LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON %I '
      'FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t
    );
  END LOOP;
END;
$$;


-- =============================================================================
-- VERSION INTEGRITY FUNCTION
-- Ensures only one tray_version is is_current=true per tray.
-- Same pattern applies to case_cart and workflow template versions.
-- =============================================================================

CREATE OR REPLACE FUNCTION enforce_single_current_tray_version()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.is_current = true THEN
    UPDATE tray_versions
    SET is_current = false
    WHERE tray_id = NEW.tray_id
      AND id != NEW.id
      AND is_current = true;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_single_current_tray_version
  BEFORE INSERT OR UPDATE ON tray_versions
  FOR EACH ROW EXECUTE FUNCTION enforce_single_current_tray_version();

-- Mirror for case_cart_template_versions
CREATE OR REPLACE FUNCTION enforce_single_current_cctemplate_version()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.is_current = true THEN
    UPDATE case_cart_template_versions
    SET is_current = false
    WHERE case_cart_template_id = NEW.case_cart_template_id
      AND id != NEW.id
      AND is_current = true;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_single_current_cctemplate_version
  BEFORE INSERT OR UPDATE ON case_cart_template_versions
  FOR EACH ROW EXECUTE FUNCTION enforce_single_current_cctemplate_version();

-- Mirror for workflow_template_versions
CREATE OR REPLACE FUNCTION enforce_single_current_workflow_version()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.is_current = true THEN
    UPDATE workflow_template_versions
    SET is_current = false
    WHERE workflow_template_id = NEW.workflow_template_id
      AND id != NEW.id
      AND is_current = true;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_single_current_workflow_version
  BEFORE INSERT OR UPDATE ON workflow_template_versions
  FOR EACH ROW EXECUTE FUNCTION enforce_single_current_workflow_version();


-- =============================================================================
-- ROW-LEVEL SECURITY POLICIES (notes — implement in Supabase dashboard or here)
-- =============================================================================

-- Enable RLS on all tables
ALTER TABLE facilities                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles                      ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_lines                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE procedures                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE trays                         ENABLE ROW LEVEL SECURITY;
ALTER TABLE tray_versions                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE tray_items                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE tray_checklists               ENABLE ROW LEVEL SECURITY;
ALTER TABLE tray_checklist_items          ENABLE ROW LEVEL SECURITY;
ALTER TABLE cases                         ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_cart_templates           ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_cart_template_versions   ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_cart_template_items      ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_cart_checklists          ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_cart_checklist_items     ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_templates            ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_template_versions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_template_steps       ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_template_step_items  ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_runs                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE workflow_run_steps            ENABLE ROW LEVEL SECURITY;
ALTER TABLE missing_item_reports          ENABLE ROW LEVEL SECURITY;
ALTER TABLE extra_item_suggestions        ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_queue                ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs                    ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- HELPER: extract facility_id and role from JWT
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION auth_facility_id() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT (auth.jwt() -> 'app_metadata' ->> 'facility_id')::uuid $$;

CREATE OR REPLACE FUNCTION auth_role() RETURNS user_role
  LANGUAGE sql STABLE
  AS $$ SELECT (auth.jwt() -> 'app_metadata' ->> 'role')::user_role $$;

-- ---------------------------------------------------------------------------
-- FACILITY-SCOPED READ: all operational staff in the facility can read
-- ---------------------------------------------------------------------------
CREATE POLICY facility_read ON facilities
  FOR SELECT USING (id = auth_facility_id());

CREATE POLICY facility_scoped_read ON profiles
  FOR SELECT USING (facility_id = auth_facility_id());

-- Pattern applied to all facility-scoped tables (cases, checklists, etc.):
-- FOR SELECT USING (facility_id = auth_facility_id())

-- ---------------------------------------------------------------------------
-- TEMPLATE WRITES: facility_admin and system_admin only
-- ---------------------------------------------------------------------------
-- Pattern for trays, tray_versions, tray_items, case_cart_templates, etc.:
-- FOR INSERT / UPDATE WITH CHECK (
--   facility_id = auth_facility_id()
--   AND auth_role() IN ('facility_admin', 'system_admin')
-- )

-- ---------------------------------------------------------------------------
-- AUDIT LOG: INSERT only — no UPDATE, no DELETE policy
-- ---------------------------------------------------------------------------
CREATE POLICY audit_insert ON audit_logs
  FOR INSERT WITH CHECK (facility_id = auth_facility_id());
-- Deliberately no UPDATE or DELETE policy — append-only is enforced by omission.

-- ---------------------------------------------------------------------------
-- APPROVAL QUEUE: leads+ can read/update; frontline can only insert
-- ---------------------------------------------------------------------------
-- INSERT: any authenticated user in facility can submit via extra_item_suggestions
-- UPDATE (approve/reject): or_lead, spd_lead, facility_admin, system_admin only


-- =============================================================================
-- USEFUL VIEWS
-- =============================================================================

-- Active tray templates with their current version
CREATE VIEW v_active_tray_templates AS
SELECT
  t.id,
  t.facility_id,
  t.name,
  t.description,
  t.service_line_id,
  tv.id              AS current_version_id,
  tv.version_number  AS current_version_number,
  tv.published_at    AS version_published_at
FROM trays t
JOIN tray_versions tv ON tv.tray_id = t.id AND tv.is_current = true
WHERE t.is_archived = false;

-- Open missing item reports per facility
CREATE VIEW v_open_missing_reports AS
SELECT
  r.*,
  c.procedure_name_snapshot,
  c.or_room,
  c.scheduled_at
FROM missing_item_reports r
JOIN cases c ON c.id = r.case_id
WHERE r.was_resolved = false;

-- Pending approval queue items with suggestion detail
CREATE VIEW v_pending_approvals AS
SELECT
  aq.id              AS queue_id,
  aq.facility_id,
  aq.status,
  aq.created_at      AS queued_at,
  es.item_name,
  es.item_category,
  es.quantity_used,
  es.reason_notes,
  es.noted_at_stage,
  es.case_id,
  p.display_name     AS suggested_by_name,
  c.procedure_name_snapshot,
  c.scheduled_at
FROM approval_queue aq
JOIN extra_item_suggestions es ON es.id = aq.extra_item_suggestion_id
JOIN profiles p ON p.id = es.suggested_by
JOIN cases c ON c.id = es.case_id
WHERE aq.status = 'pending';


-- =============================================================================
-- SEED: System facility (for local dev)
-- =============================================================================

-- INSERT INTO facilities (id, name, slug, timezone)
-- VALUES ('00000000-0000-0000-0000-000000000001', 'Demo Facility', 'demo', 'America/Chicago');
