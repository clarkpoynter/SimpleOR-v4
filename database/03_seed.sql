-- =============================================================================
-- SimpleOR — MVP Seed Data
-- Facility: Ridgeline Orthopedic Surgery Center
-- Purpose:  Realistic demo dataset covering all major product flows
-- =============================================================================
-- UUID allocation plan (deterministic for FK consistency):
--
-- FACILITY
--   fac-001  Ridgeline Orthopedic Surgery Center
--
-- PROFILES (auth.users must be pre-created in Supabase Auth — UUIDs match)
--   usr-001  system_admin    Marcus Webb
--   usr-002  facility_admin  Sandra Okonkwo
--   usr-003  spd_lead        Dale Hurtado
--   usr-004  or_lead         Priya Nair
--   usr-005  spd_staff       Tyrone Bliss
--   usr-006  case_cart_staff Rosa Fuentes
--   usr-007  scrub_tech      Jamie Callahan
--   usr-008  circulating_nurse  Leah Tremblay
--   usr-009  scrub_tech      Ben Osei
--   usr-010  executive_viewer   Karen Zhu
--
-- SERVICE LINE
--   svc-001  Orthopedics
--
-- PROCEDURES
--   proc-001  Total Knee Arthroplasty (TKA)
--   proc-002  Total Hip Arthroplasty (THA)
--   proc-003  Lumbar Microdiscectomy
--
-- TRAYS
--   tray-001  Ortho Basic Instrument Tray
--   tray-002  TKA Cutting Block Tray
--   tray-003  THA Femoral Prep Tray
--   tray-004  Spine Basic Tray
--
-- TRAY VERSIONS (v1 = current for each tray)
--   tv-001 .. tv-004
--
-- CASE CART TEMPLATES
--   cct-001  TKA Standard Cart
--   cct-002  THA Standard Cart
--   cct-003  Lumbar Microdiscectomy Cart
--
-- CASE CART TEMPLATE VERSIONS
--   cctv-001 .. cctv-003
--
-- WORKFLOW TEMPLATES
--   wft-001  TKA Operative Workflow
--   wft-002  THA Operative Workflow
--   wft-003  Lumbar Microdiscectomy Workflow
--
-- WORKFLOW TEMPLATE VERSIONS
--   wftv-001 .. wftv-003
--
-- CASES (all scheduled today)
--   case-001  TKA  OR-1  7:30 AM   status: completed   (demo: complete chain + gap found)
--   case-002  THA  OR-2  9:00 AM   status: in_progress (demo: gap mid-case)
--   case-003  TKA  OR-3  11:30 AM  status: in_prep     (demo: cart being staged)
--   case-004  Spine OR-1 1:00 PM   status: scheduled   (demo: nothing started yet)
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- FACILITY
-- ---------------------------------------------------------------------------

INSERT INTO facilities (id, name, slug, address, timezone, is_active, created_at, updated_at)
VALUES (
  '10000000-0000-0000-0000-000000000001',
  'Ridgeline Orthopedic Surgery Center',
  'ridgeline-osc',
  '4820 Medical Park Drive, Suite 100, Denver, CO 80246',
  'America/Denver',
  true,
  now() - interval '6 months',
  now() - interval '6 months'
);


-- ---------------------------------------------------------------------------
-- AUTH USERS (placeholder — in Supabase these are created via Auth API or invite)
-- These UUIDs must match the auth.users rows. Listed here for documentation.
-- In a real migration, swap these with actual auth.users IDs.
-- ---------------------------------------------------------------------------
-- usr-001: 20000000-0000-0000-0000-000000000001  Marcus Webb
-- usr-002: 20000000-0000-0000-0000-000000000002  Sandra Okonkwo
-- usr-003: 20000000-0000-0000-0000-000000000003  Dale Hurtado
-- usr-004: 20000000-0000-0000-0000-000000000004  Priya Nair
-- usr-005: 20000000-0000-0000-0000-000000000005  Tyrone Bliss
-- usr-006: 20000000-0000-0000-0000-000000000006  Rosa Fuentes
-- usr-007: 20000000-0000-0000-0000-000000000007  Jamie Callahan
-- usr-008: 20000000-0000-0000-0000-000000000008  Leah Tremblay
-- usr-009: 20000000-0000-0000-0000-000000000009  Ben Osei
-- usr-010: 20000000-0000-0000-0000-000000000010  Karen Zhu


-- ---------------------------------------------------------------------------
-- PROFILES
-- ---------------------------------------------------------------------------

INSERT INTO profiles (id, facility_id, display_name, email, role, is_active, created_at, updated_at)
VALUES
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'Marcus Webb',     'marcus.webb@ridgeline-osc.org',     'system_admin',       true, now() - interval '6 months', now()),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
   'Sandra Okonkwo',  'sandra.okonkwo@ridgeline-osc.org',  'facility_admin',     true, now() - interval '6 months', now()),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001',
   'Dale Hurtado',    'dale.hurtado@ridgeline-osc.org',    'spd_lead',           true, now() - interval '5 months', now()),
  ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001',
   'Priya Nair',      'priya.nair@ridgeline-osc.org',      'or_lead',            true, now() - interval '5 months', now()),
  ('20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001',
   'Tyrone Bliss',    'tyrone.bliss@ridgeline-osc.org',    'spd_staff',          true, now() - interval '4 months', now()),
  ('20000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000001',
   'Rosa Fuentes',    'rosa.fuentes@ridgeline-osc.org',    'case_cart_staff',    true, now() - interval '4 months', now()),
  ('20000000-0000-0000-0000-000000000007', '10000000-0000-0000-0000-000000000001',
   'Jamie Callahan',  'jamie.callahan@ridgeline-osc.org',  'scrub_tech',         true, now() - interval '3 months', now()),
  ('20000000-0000-0000-0000-000000000008', '10000000-0000-0000-0000-000000000001',
   'Leah Tremblay',   'leah.tremblay@ridgeline-osc.org',   'circulating_nurse',  true, now() - interval '3 months', now()),
  ('20000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-000000000001',
   'Ben Osei',        'ben.osei@ridgeline-osc.org',        'scrub_tech',         true, now() - interval '2 months', now()),
  ('20000000-0000-0000-0000-000000000010', '10000000-0000-0000-0000-000000000001',
   'Karen Zhu',       'karen.zhu@ridgeline-osc.org',       'executive_viewer',   true, now() - interval '2 months', now());


-- ---------------------------------------------------------------------------
-- SERVICE LINE
-- ---------------------------------------------------------------------------

INSERT INTO service_lines (id, facility_id, name, abbreviation, is_archived, created_at, updated_at)
VALUES (
  '30000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001',
  'Orthopedics', 'ORTHO', false,
  now() - interval '6 months', now() - interval '6 months'
);


-- ---------------------------------------------------------------------------
-- PROCEDURES
-- ---------------------------------------------------------------------------

INSERT INTO procedures (id, facility_id, service_line_id, name, cpt_code, average_duration_minutes, is_archived, created_at, updated_at)
VALUES
  ('40000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-000000000001',
   'Total Knee Arthroplasty', '27447', 90, false,
   now() - interval '6 months', now() - interval '6 months'),

  ('40000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-000000000001',
   'Total Hip Arthroplasty', '27130', 75, false,
   now() - interval '6 months', now() - interval '6 months'),

  ('40000000-0000-0000-0000-000000000003',
   '10000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-000000000001',
   'Lumbar Microdiscectomy', '63030', 60, false,
   now() - interval '6 months', now() - interval '6 months');


-- =============================================================================
-- TRAY TEMPLATES
-- =============================================================================

INSERT INTO trays (id, facility_id, name, description, service_line_id, is_archived, created_by, created_at, updated_at)
VALUES
  ('50000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   'Ortho Basic Instrument Tray',
   'Standard orthopedic instruments used across knee and hip cases.',
   '30000000-0000-0000-0000-000000000001',
   false, '20000000-0000-0000-0000-000000000003',
   now() - interval '5 months', now() - interval '1 month'),

  ('50000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001',
   'TKA Cutting Block Tray',
   'Femoral and tibial cutting blocks, trials, and alignment guides for TKA.',
   '30000000-0000-0000-0000-000000000001',
   false, '20000000-0000-0000-0000-000000000003',
   now() - interval '5 months', now() - interval '1 month'),

  ('50000000-0000-0000-0000-000000000003',
   '10000000-0000-0000-0000-000000000001',
   'THA Femoral Prep Tray',
   'Reamers, broaches, and trials for total hip femoral preparation.',
   '30000000-0000-0000-0000-000000000001',
   false, '20000000-0000-0000-0000-000000000003',
   now() - interval '5 months', now() - interval '1 month'),

  ('50000000-0000-0000-0000-000000000004',
   '10000000-0000-0000-0000-000000000001',
   'Spine Basic Tray',
   'General spine instruments for microdiscectomy and decompression.',
   '30000000-0000-0000-0000-000000000001',
   false, '20000000-0000-0000-0000-000000000003',
   now() - interval '4 months', now() - interval '1 month');


-- TRAY VERSIONS (v1, current and published for all trays)

INSERT INTO tray_versions (id, tray_id, facility_id, version_number, is_published, is_current, published_at, published_by, notes, created_at)
VALUES
  ('51000000-0000-0000-0000-000000000001',
   '50000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   1, true, true,
   now() - interval '5 months',
   '20000000-0000-0000-0000-000000000003',
   'Initial publish. Reviewed and approved by SPD Lead.',
   now() - interval '5 months'),

  ('51000000-0000-0000-0000-000000000002',
   '50000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001',
   1, true, true,
   now() - interval '5 months',
   '20000000-0000-0000-0000-000000000003',
   'Initial publish.',
   now() - interval '5 months'),

  ('51000000-0000-0000-0000-000000000003',
   '50000000-0000-0000-0000-000000000003',
   '10000000-0000-0000-0000-000000000001',
   1, true, true,
   now() - interval '5 months',
   '20000000-0000-0000-0000-000000000003',
   'Initial publish.',
   now() - interval '5 months'),

  ('51000000-0000-0000-0000-000000000004',
   '50000000-0000-0000-0000-000000000004',
   '10000000-0000-0000-0000-000000000001',
   1, true, true,
   now() - interval '4 months',
   '20000000-0000-0000-0000-000000000003',
   'Initial publish.',
   now() - interval '4 months');


-- TRAY ITEMS — Ortho Basic Instrument Tray (tv-001)
-- tray_item IDs: 52000000-...-001 through 52000000-...-012

INSERT INTO tray_items (id, tray_version_id, facility_id, name, category, quantity, is_required, position, notes, created_at)
VALUES
  ('52000000-0000-0000-0000-000000000001', '51000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Adson Tissue Forceps',        'instrument', 2, true,  1,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000002', '51000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Army-Navy Retractor',         'instrument', 2, true,  2,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000003', '51000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Curved Mayo Scissors',        'instrument', 2, true,  3,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000004', '51000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Straight Mayo Scissors',      'instrument', 1, true,  4,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000005', '51000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Metzenbaum Scissors',         'instrument', 1, true,  5,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000006', '51000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Needle Driver (large)',        'instrument', 2, true,  6,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000007', '51000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Kocher Clamp',                'instrument', 4, true,  7,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000008', '51000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Bovie Pencil with Holster',   'equipment',  1, true,  8,  'Confirm cable attached', now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000009', '51000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Suction Tip (Yankauer)',      'supply',     2, true,  9,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000010', '51000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Lap Sponges (10-pack)',       'supply',     3, true,  10, 'Count before and after', now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000011', '51000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Ray-Tec Sponges (10-pack)',   'supply',     2, true,  11, 'Count before and after', now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000012', '51000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Bone Hook',                   'instrument', 2, false, 12, 'Optional per surgeon preference', now() - interval '5 months');

-- TRAY ITEMS — TKA Cutting Block Tray (tv-002)
-- tray_item IDs: 52000000-...-101 through 52000000-...-110

INSERT INTO tray_items (id, tray_version_id, facility_id, name, category, quantity, is_required, position, notes, created_at)
VALUES
  ('52000000-0000-0000-0000-000000000101', '51000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Distal Femoral Cutting Guide',  'instrument', 1, true,  1,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000102', '51000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Tibial Cutting Block',          'instrument', 1, true,  2,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000103', '51000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Femoral Sizing Guide',          'instrument', 1, true,  3,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000104', '51000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Femoral Trial Set (sizes 3–7)', 'instrument', 1, true,  4,  'Verify size range is complete', now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000105', '51000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Tibial Trial Baseplate Set',    'instrument', 1, true,  5,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000106', '51000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Tibial Stem Extension Trials',  'instrument', 1, false, 6,  'Optional — per surgeon request', now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000107', '51000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Patellar Reamer',               'instrument', 1, true,  7,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000108', '51000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Patellar Clamp',                'instrument', 1, true,  8,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000109', '51000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Alignment Rod (tibial)',        'instrument', 2, true,  9,  null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000110', '51000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Leg Holder / Boot',             'equipment',  1, true,  10, 'Confirm foam inserts included', now() - interval '5 months');

-- TRAY ITEMS — THA Femoral Prep Tray (tv-003)
-- tray_item IDs: 52000000-...-201 through 52000000-...-209

INSERT INTO tray_items (id, tray_version_id, facility_id, name, category, quantity, is_required, position, notes, created_at)
VALUES
  ('52000000-0000-0000-0000-000000000201', '51000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Acetabular Reamer Set (sizes 44–58mm)', 'instrument', 1, true,  1, 'Full size range required', now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000202', '51000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Acetabular Cup Trial Set',      'instrument', 1, true,  2, null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000203', '51000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Femoral Broach Set (sizes 1–8)','instrument', 1, true,  3, 'Verify sequential sizes present', now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000204', '51000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Femoral Stem Trial Set',        'instrument', 1, true,  4, null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000205', '51000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Femoral Head Trial (sizes S/M/L/XL)', 'instrument', 1, true, 5, null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000206', '51000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Offset Broach Handle',          'instrument', 1, true,  6, null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000207', '51000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Cup Impactor Handle',           'instrument', 1, true,  7, null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000208', '51000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Leg Positioner / Hip Bump',     'equipment',  1, true,  8, null, now() - interval '5 months'),
  ('52000000-0000-0000-0000-000000000209', '51000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Calcar Planer',                 'instrument', 1, false, 9, 'Optional per surgeon', now() - interval '5 months');

-- TRAY ITEMS — Spine Basic Tray (tv-004)
-- tray_item IDs: 52000000-...-301 through 52000000-...-308

INSERT INTO tray_items (id, tray_version_id, facility_id, name, category, quantity, is_required, position, notes, created_at)
VALUES
  ('52000000-0000-0000-0000-000000000301', '51000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'Kerrison Rongeur (2mm)',       'instrument', 1, true,  1, null, now() - interval '4 months'),
  ('52000000-0000-0000-0000-000000000302', '51000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'Kerrison Rongeur (4mm)',       'instrument', 1, true,  2, null, now() - interval '4 months'),
  ('52000000-0000-0000-0000-000000000303', '51000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'Pituitary Rongeur (up-biting)','instrument', 1, true,  3, null, now() - interval '4 months'),
  ('52000000-0000-0000-0000-000000000304', '51000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'Taylor Retractor',            'instrument', 2, true,  4, null, now() - interval '4 months'),
  ('52000000-0000-0000-0000-000000000305', '51000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'Williams Retractor',          'instrument', 2, true,  5, null, now() - interval '4 months'),
  ('52000000-0000-0000-0000-000000000306', '51000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'Curette Set (sizes 0–4)',     'instrument', 1, true,  6, null, now() - interval '4 months'),
  ('52000000-0000-0000-0000-000000000307', '51000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'Micro Bipolar Forceps',       'instrument', 1, true,  7, 'Confirm cord length', now() - interval '4 months'),
  ('52000000-0000-0000-0000-000000000308', '51000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'Gelpi Retractor',             'instrument', 2, false, 8, 'Optional', now() - interval '4 months');


-- =============================================================================
-- CASE CART TEMPLATES
-- =============================================================================

INSERT INTO case_cart_templates (id, facility_id, procedure_id, name, description, is_archived, created_by, created_at, updated_at)
VALUES
  ('60000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000001',
   'TKA Standard Cart',
   'Standard supply cart for total knee arthroplasty.',
   false, '20000000-0000-0000-0000-000000000002',
   now() - interval '5 months', now() - interval '1 month'),

  ('60000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000002',
   'THA Standard Cart',
   'Standard supply cart for total hip arthroplasty.',
   false, '20000000-0000-0000-0000-000000000002',
   now() - interval '5 months', now() - interval '1 month'),

  ('60000000-0000-0000-0000-000000000003',
   '10000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000003',
   'Lumbar Microdiscectomy Cart',
   'Standard supply cart for lumbar microdiscectomy.',
   false, '20000000-0000-0000-0000-000000000002',
   now() - interval '4 months', now() - interval '1 month');


-- CASE CART TEMPLATE VERSIONS

INSERT INTO case_cart_template_versions (id, case_cart_template_id, facility_id, version_number, is_published, is_current, published_at, published_by, notes, created_at)
VALUES
  ('61000000-0000-0000-0000-000000000001',
   '60000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   1, true, true,
   now() - interval '5 months',
   '20000000-0000-0000-0000-000000000002',
   'Initial publish.',
   now() - interval '5 months'),

  ('61000000-0000-0000-0000-000000000002',
   '60000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001',
   1, true, true,
   now() - interval '5 months',
   '20000000-0000-0000-0000-000000000002',
   'Initial publish.',
   now() - interval '5 months'),

  ('61000000-0000-0000-0000-000000000003',
   '60000000-0000-0000-0000-000000000003',
   '10000000-0000-0000-0000-000000000001',
   1, true, true,
   now() - interval '4 months',
   '20000000-0000-0000-0000-000000000002',
   'Initial publish.',
   now() - interval '4 months');


-- CASE CART TEMPLATE ITEMS — TKA Standard Cart (cctv-001)
-- IDs: 62000000-...-001 through 62000000-...-014

INSERT INTO case_cart_template_items (id, case_cart_template_version_id, facility_id, name, category, quantity, is_required, position, notes, created_at)
VALUES
  ('62000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Cement System (Simplex P)',          'supply',     1, true,  1,  'Confirm batch lot # on cart', now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Cementing Syringe',                  'supply',     1, true,  2,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000003', '61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Pulsed Lavage System',               'supply',     1, true,  3,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000004', '61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Tourniquet Cuff (thigh)',            'equipment',  1, true,  4,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000005', '61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Sterile Stockinette',               'supply',     2, true,  5,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000006', '61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Arthroscopy Irrigation Tubing',     'supply',     1, false, 6,  'Optional per surgeon', now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000007', '61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Drain (Hemovac 400cc)',             'supply',     1, true,  7,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000008', '61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Suture — Vicryl 0 (30-pack)',       'suture',     1, true,  8,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000009', '61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Suture — Vicryl 2-0 (30-pack)',     'suture',     1, true,  9,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000010', '61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Suture — Nylon 3-0 (30-pack)',      'suture',     1, true,  10, null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000011', '61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Blades — #10 (5-pack)',             'supply',     1, true,  11, null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000012', '61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Blades — #15 (5-pack)',             'supply',     1, true,  12, null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000013', '61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Sterile Gloves (assorted sizes)',   'supply',     1, true,  13, null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000014', '61000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Bone Wax',                          'supply',     2, false, 14, 'Optional', now() - interval '5 months');

-- CASE CART TEMPLATE ITEMS — THA Standard Cart (cctv-002)
-- IDs: 62000000-...-101 through 62000000-...-113

INSERT INTO case_cart_template_items (id, case_cart_template_version_id, facility_id, name, category, quantity, is_required, position, notes, created_at)
VALUES
  ('62000000-0000-0000-0000-000000000101', '61000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Cement System (Simplex P)',          'supply',     1, true,  1,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000102', '61000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Pulsed Lavage System',               'supply',     1, true,  2,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000103', '61000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Lateral Positioner Hip Bolsters',   'equipment',  1, true,  3,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000104', '61000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Drain (Hemovac 400cc)',             'supply',     1, true,  4,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000105', '61000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Suture — Vicryl #1 (30-pack)',      'suture',     1, true,  5,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000106', '61000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Suture — Vicryl 0 (30-pack)',       'suture',     1, true,  6,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000107', '61000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Suture — Nylon 3-0 (30-pack)',      'suture',     1, true,  7,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000108', '61000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Blades — #10 (5-pack)',             'supply',     1, true,  8,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000109', '61000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Blades — #22 (5-pack)',             'supply',     1, true,  9,  null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000110', '61000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Sterile Gloves (assorted sizes)',   'supply',     1, true,  10, null, now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000111', '61000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Limb Positioner Bag',               'supply',     1, false, 11, 'Optional', now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000112', '61000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Bone Wax',                          'supply',     2, false, 12, 'Optional', now() - interval '5 months'),
  ('62000000-0000-0000-0000-000000000113', '61000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Impervious Stockinette',            'supply',     1, true,  13, null, now() - interval '5 months');

-- CASE CART TEMPLATE ITEMS — Lumbar Microdiscectomy Cart (cctv-003)
-- IDs: 62000000-...-201 through 62000000-...-210

INSERT INTO case_cart_template_items (id, case_cart_template_version_id, facility_id, name, category, quantity, is_required, position, notes, created_at)
VALUES
  ('62000000-0000-0000-0000-000000000201', '61000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Wilson Frame Bolsters',             'equipment',  1, true,  1,  null, now() - interval '4 months'),
  ('62000000-0000-0000-0000-000000000202', '61000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Gelfoam (absorbable gelatin)',      'supply',     2, true,  2,  null, now() - interval '4 months'),
  ('62000000-0000-0000-0000-000000000203', '61000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Cottonoid Patties (1/2-inch)',      'supply',     1, true,  3,  'Count required', now() - interval '4 months'),
  ('62000000-0000-0000-0000-000000000204', '61000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Suture — Vicryl 0 (30-pack)',       'suture',     1, true,  4,  null, now() - interval '4 months'),
  ('62000000-0000-0000-0000-000000000205', '61000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Suture — Vicryl 2-0 (30-pack)',     'suture',     1, true,  5,  null, now() - interval '4 months'),
  ('62000000-0000-0000-0000-000000000206', '61000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Suture — Nylon 3-0 (30-pack)',      'suture',     1, true,  6,  null, now() - interval '4 months'),
  ('62000000-0000-0000-0000-000000000207', '61000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Blades — #15 (5-pack)',             'supply',     1, true,  7,  null, now() - interval '4 months'),
  ('62000000-0000-0000-0000-000000000208', '61000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Sterile Gloves (assorted sizes)',   'supply',     1, true,  8,  null, now() - interval '4 months'),
  ('62000000-0000-0000-0000-000000000209', '61000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Wound Irrigation Bulb Syringe',    'supply',     1, true,  9,  null, now() - interval '4 months'),
  ('62000000-0000-0000-0000-000000000210', '61000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Hemostatic Gauze',                  'supply',     2, false, 10, 'Optional', now() - interval '4 months');


-- =============================================================================
-- WORKFLOW TEMPLATES
-- =============================================================================

INSERT INTO workflow_templates (id, facility_id, procedure_id, name, description, is_archived, created_by, created_at, updated_at)
VALUES
  ('70000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000001',
   'TKA Operative Workflow',
   'Step-by-step in-room workflow for total knee arthroplasty.',
   false, '20000000-0000-0000-0000-000000000004',
   now() - interval '5 months', now() - interval '1 month'),

  ('70000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000002',
   'THA Operative Workflow',
   'Step-by-step in-room workflow for total hip arthroplasty.',
   false, '20000000-0000-0000-0000-000000000004',
   now() - interval '5 months', now() - interval '1 month'),

  ('70000000-0000-0000-0000-000000000003',
   '10000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000003',
   'Lumbar Microdiscectomy Workflow',
   'In-room workflow for lumbar microdiscectomy.',
   false, '20000000-0000-0000-0000-000000000004',
   now() - interval '4 months', now() - interval '1 month');


-- WORKFLOW TEMPLATE VERSIONS

INSERT INTO workflow_template_versions (id, workflow_template_id, facility_id, version_number, is_published, is_current, published_at, published_by, notes, created_at)
VALUES
  ('71000000-0000-0000-0000-000000000001',
   '70000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   1, true, true,
   now() - interval '5 months',
   '20000000-0000-0000-0000-000000000004',
   'Initial publish.',
   now() - interval '5 months'),

  ('71000000-0000-0000-0000-000000000002',
   '70000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001',
   1, true, true,
   now() - interval '5 months',
   '20000000-0000-0000-0000-000000000004',
   'Initial publish.',
   now() - interval '5 months'),

  ('71000000-0000-0000-0000-000000000003',
   '70000000-0000-0000-0000-000000000003',
   '10000000-0000-0000-0000-000000000001',
   1, true, true,
   now() - interval '4 months',
   '20000000-0000-0000-0000-000000000004',
   'Initial publish.',
   now() - interval '4 months');


-- WORKFLOW TEMPLATE STEPS — TKA (wftv-001)
-- step IDs: 72000000-...-001 through 72000000-...-007

INSERT INTO workflow_template_steps (id, workflow_template_version_id, facility_id, name, description, step_type, required_role, position, is_required, timeout_seconds, created_at)
VALUES
  ('72000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'Pre-op time-out',
   'Confirm patient identity, procedure, site, allergies, and consent.',
   'sign', 'circulating_nurse', 1, true, null, now() - interval '5 months'),

  ('72000000-0000-0000-0000-000000000002', '71000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'Tourniquet application and documentation',
   'Apply tourniquet, record cuff pressure and limb occlusion pressure.',
   'check', 'circulating_nurse', 2, true, null, now() - interval '5 months'),

  ('72000000-0000-0000-0000-000000000003', '71000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'Initial instrument and sponge count',
   'Scrub tech and circulator perform and reconcile opening counts.',
   'count', 'scrub_tech', 3, true, null, now() - interval '5 months'),

  ('72000000-0000-0000-0000-000000000004', '71000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'Implant verification',
   'Verify implant sizes match surgeon preference card and sterile implants are on field.',
   'check', 'scrub_tech', 4, true, null, now() - interval '5 months'),

  ('72000000-0000-0000-0000-000000000005', '71000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'Cement mixing and application',
   'Mix bone cement per protocol. Confirm antibiotics added if ordered.',
   'check', null, 5, true, null, now() - interval '5 months'),

  ('72000000-0000-0000-0000-000000000006', '71000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'Closing instrument and sponge count',
   'Perform and reconcile closing count. All counts must be correct before closure.',
   'count', 'scrub_tech', 6, true, null, now() - interval '5 months'),

  ('72000000-0000-0000-0000-000000000007', '71000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   'Dressing and drain confirmation',
   'Confirm drain placed if ordered. Apply dressing per protocol.',
   'check', 'circulating_nurse', 7, true, null, now() - interval '5 months');


-- WORKFLOW TEMPLATE STEP ITEMS — TKA step 3 (initial count) & step 4 (implant verification)

INSERT INTO workflow_template_step_items (id, workflow_template_step_id, facility_id, name, category, quantity, is_required, position, notes, created_at)
VALUES
  -- Step 3: initial count items
  ('73000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001',
   'Lap Sponges', 'supply', 30, true, 1, 'Total across all 10-packs on field', now() - interval '5 months'),
  ('73000000-0000-0000-0000-000000000002', '72000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001',
   'Ray-Tec Sponges', 'supply', 20, true, 2, null, now() - interval '5 months'),
  ('73000000-0000-0000-0000-000000000003', '72000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001',
   'Sharps (needles + blades)', 'supply', 0, true, 3, 'Enter actual count at time of step', now() - interval '5 months'),
  -- Step 4: implant verification items
  ('73000000-0000-0000-0000-000000000004', '72000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001',
   'Femoral Component (sterile)', 'implant', 1, true, 1, 'Confirm size matches preference card', now() - interval '5 months'),
  ('73000000-0000-0000-0000-000000000005', '72000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001',
   'Tibial Baseplate (sterile)', 'implant', 1, true, 2, null, now() - interval '5 months'),
  ('73000000-0000-0000-0000-000000000006', '72000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001',
   'Tibial Insert (sterile)', 'implant', 1, true, 3, 'Confirm thickness matches trial selection', now() - interval '5 months'),
  ('73000000-0000-0000-0000-000000000007', '72000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001',
   'Patellar Button (sterile)', 'implant', 1, false, 4, 'Optional — confirm with surgeon', now() - interval '5 months');


-- WORKFLOW TEMPLATE STEPS — THA (wftv-002)
-- step IDs: 72000000-...-101 through 72000000-...-106

INSERT INTO workflow_template_steps (id, workflow_template_version_id, facility_id, name, description, step_type, required_role, position, is_required, timeout_seconds, created_at)
VALUES
  ('72000000-0000-0000-0000-000000000101', '71000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
   'Pre-op time-out', 'Confirm patient identity, procedure, site, and consent.', 'sign', 'circulating_nurse', 1, true, null, now() - interval '5 months'),
  ('72000000-0000-0000-0000-000000000102', '71000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
   'Patient positioning verification', 'Confirm lateral decubitus positioning and bolster placement.', 'check', 'circulating_nurse', 2, true, null, now() - interval '5 months'),
  ('72000000-0000-0000-0000-000000000103', '71000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
   'Initial instrument and sponge count', 'Perform and reconcile opening counts.', 'count', 'scrub_tech', 3, true, null, now() - interval '5 months'),
  ('72000000-0000-0000-0000-000000000104', '71000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
   'Implant verification', 'Verify acetabular cup, femoral stem, and head sizes match preference card.', 'check', 'scrub_tech', 4, true, null, now() - interval '5 months'),
  ('72000000-0000-0000-0000-000000000105', '71000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
   'Closing instrument and sponge count', 'Perform and reconcile closing count.', 'count', 'scrub_tech', 5, true, null, now() - interval '5 months'),
  ('72000000-0000-0000-0000-000000000106', '71000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
   'Dressing and drain confirmation', 'Confirm drain placed if ordered. Apply wound dressing.', 'check', 'circulating_nurse', 6, true, null, now() - interval '5 months');


-- WORKFLOW TEMPLATE STEPS — Lumbar Microdiscectomy (wftv-003)
-- step IDs: 72000000-...-201 through 72000000-...-205

INSERT INTO workflow_template_steps (id, workflow_template_version_id, facility_id, name, description, step_type, required_role, position, is_required, timeout_seconds, created_at)
VALUES
  ('72000000-0000-0000-0000-000000000201', '71000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001',
   'Pre-op time-out', 'Confirm patient identity, procedure level, and consent.', 'sign', 'circulating_nurse', 1, true, null, now() - interval '4 months'),
  ('72000000-0000-0000-0000-000000000202', '71000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001',
   'Prone positioning verification', 'Confirm prone position on Wilson frame; verify pressure points protected.', 'check', 'circulating_nurse', 2, true, null, now() - interval '4 months'),
  ('72000000-0000-0000-0000-000000000203', '71000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001',
   'Initial cottonoid and sponge count', 'Count all cottonoid patties and sponges before incision.', 'count', 'scrub_tech', 3, true, null, now() - interval '4 months'),
  ('72000000-0000-0000-0000-000000000204', '71000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001',
   'Fluoroscopy level confirmation', 'Surgeon confirms correct spinal level under fluoroscopy before discectomy.', 'sign', null, 4, true, null, now() - interval '4 months'),
  ('72000000-0000-0000-0000-000000000205', '71000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001',
   'Closing cottonoid and sponge count', 'Reconcile all cottonoids and sponges. Must be correct before closure.', 'count', 'scrub_tech', 5, true, null, now() - interval '4 months');


-- =============================================================================
-- CASES — All scheduled today, at various stages of completion
-- =============================================================================

INSERT INTO cases (id, facility_id, procedure_id, service_line_id, procedure_name_snapshot, service_line_name_snapshot, or_room, scheduled_at, surgeon_name, patient_mrn, status, created_by, started_at, completed_at, cancelled_at, cancellation_reason, created_at, updated_at)
VALUES
  -- CASE 1: TKA, OR-1, 7:30 AM — COMPLETED (upstream tray was marked done but item was missing in OR)
  ('80000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-000000000001',
   'Total Knee Arthroplasty', 'Orthopedics',
   'OR-1', (current_date + time '07:30:00') AT TIME ZONE 'America/Denver',
   'Dr. Anita Sharma', 'MRN-00142',
   'completed',
   '20000000-0000-0000-0000-000000000004',
   (current_date + time '07:35:00') AT TIME ZONE 'America/Denver',
   (current_date + time '09:18:00') AT TIME ZONE 'America/Denver',
   null, null,
   now() - interval '1 day', now()),

  -- CASE 2: THA, OR-2, 9:00 AM — IN PROGRESS (case underway; extra item logged, missing report opened)
  ('80000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000002',
   '30000000-0000-0000-0000-000000000001',
   'Total Hip Arthroplasty', 'Orthopedics',
   'OR-2', (current_date + time '09:00:00') AT TIME ZONE 'America/Denver',
   'Dr. Carlos Reyes', 'MRN-00187',
   'in_progress',
   '20000000-0000-0000-0000-000000000004',
   (current_date + time '09:08:00') AT TIME ZONE 'America/Denver',
   null, null, null,
   now() - interval '1 day', now()),

  -- CASE 3: TKA, OR-3, 11:30 AM — IN PREP (cart being staged, tray not yet complete)
  ('80000000-0000-0000-0000-000000000003',
   '10000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-000000000001',
   'Total Knee Arthroplasty', 'Orthopedics',
   'OR-3', (current_date + time '11:30:00') AT TIME ZONE 'America/Denver',
   'Dr. Anita Sharma', 'MRN-00203',
   'in_prep',
   '20000000-0000-0000-0000-000000000004',
   null, null, null, null,
   now(), now()),

  -- CASE 4: Lumbar Microdiscectomy, OR-1 (PM), 1:00 PM — SCHEDULED (nothing started)
  ('80000000-0000-0000-0000-000000000004',
   '10000000-0000-0000-0000-000000000001',
   '40000000-0000-0000-0000-000000000003',
   '30000000-0000-0000-0000-000000000001',
   'Lumbar Microdiscectomy', 'Orthopedics',
   'OR-1', (current_date + time '13:00:00') AT TIME ZONE 'America/Denver',
   'Dr. James Okafor', 'MRN-00215',
   'scheduled',
   '20000000-0000-0000-0000-000000000004',
   null, null, null, null,
   now(), now());


-- =============================================================================
-- TRAY CHECKLIST EXECUTIONS
-- =============================================================================

-- CASE 1 — TKA: Both trays completed upstream by SPD (Tyrone Bliss)
-- Tray 1: Ortho Basic — COMPLETED, all items verified (one later found missing in OR)
-- Tray 2: TKA Cutting Block — COMPLETED, all items verified

INSERT INTO tray_checklists (id, facility_id, tray_id, tray_version_id, tray_name_snapshot, case_id, status, prepared_by, started_at, completed_at, or_room, notes, created_at, updated_at)
VALUES
  ('83000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   '50000000-0000-0000-0000-000000000001',
   '51000000-0000-0000-0000-000000000001',
   'Ortho Basic Instrument Tray',
   '80000000-0000-0000-0000-000000000001',
   'completed',
   '20000000-0000-0000-0000-000000000005',
   (current_date + time '06:05:00') AT TIME ZONE 'America/Denver',
   (current_date + time '06:28:00') AT TIME ZONE 'America/Denver',
   'OR-1', null,
   now() - interval '1 day', now()),

  ('83000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001',
   '50000000-0000-0000-0000-000000000002',
   '51000000-0000-0000-0000-000000000002',
   'TKA Cutting Block Tray',
   '80000000-0000-0000-0000-000000000001',
   'completed',
   '20000000-0000-0000-0000-000000000005',
   (current_date + time '06:30:00') AT TIME ZONE 'America/Denver',
   (current_date + time '06:52:00') AT TIME ZONE 'America/Denver',
   'OR-1', null,
   now() - interval '1 day', now());

-- CASE 2 — THA: Tray completed by SPD

INSERT INTO tray_checklists (id, facility_id, tray_id, tray_version_id, tray_name_snapshot, case_id, status, prepared_by, started_at, completed_at, or_room, notes, created_at, updated_at)
VALUES
  ('83000000-0000-0000-0000-000000000003',
   '10000000-0000-0000-0000-000000000001',
   '50000000-0000-0000-0000-000000000001',
   '51000000-0000-0000-0000-000000000001',
   'Ortho Basic Instrument Tray',
   '80000000-0000-0000-0000-000000000002',
   'completed',
   '20000000-0000-0000-0000-000000000005',
   (current_date + time '07:45:00') AT TIME ZONE 'America/Denver',
   (current_date + time '08:10:00') AT TIME ZONE 'America/Denver',
   'OR-2', null,
   now() - interval '1 day', now()),

  ('83000000-0000-0000-0000-000000000004',
   '10000000-0000-0000-0000-000000000001',
   '50000000-0000-0000-0000-000000000003',
   '51000000-0000-0000-0000-000000000003',
   'THA Femoral Prep Tray',
   '80000000-0000-0000-0000-000000000002',
   'completed',
   '20000000-0000-0000-0000-000000000005',
   (current_date + time '08:12:00') AT TIME ZONE 'America/Denver',
   (current_date + time '08:38:00') AT TIME ZONE 'America/Denver',
   'OR-2', null,
   now() - interval '1 day', now());

-- CASE 3 — TKA in prep: Tray 1 in_progress (not finished yet)
INSERT INTO tray_checklists (id, facility_id, tray_id, tray_version_id, tray_name_snapshot, case_id, status, prepared_by, started_at, completed_at, or_room, notes, created_at, updated_at)
VALUES
  ('83000000-0000-0000-0000-000000000005',
   '10000000-0000-0000-0000-000000000001',
   '50000000-0000-0000-0000-000000000001',
   '51000000-0000-0000-0000-000000000001',
   'Ortho Basic Instrument Tray',
   '80000000-0000-0000-0000-000000000003',
   'in_progress',
   '20000000-0000-0000-0000-000000000005',
   (current_date + time '09:50:00') AT TIME ZONE 'America/Denver',
   null,
   'OR-3', null,
   now(), now());


-- TRAY CHECKLIST ITEMS — Case 1, Tray 1 (Ortho Basic) — all verified except Bovie (was "verified" but later reported missing)
-- Item IDs: 84000000-...-001 through 84000000-...-012
-- Note: Bovie (item 008) is marked is_verified=true here — SPD said it was on the tray —
--       but the OR later filed a missing item report against this checklist item ID.

INSERT INTO tray_checklist_items (id, tray_checklist_id, tray_item_id, name_snapshot, category_snapshot, quantity_expected, quantity_found, is_required_snapshot, is_verified, is_missing, verified_by, verified_at, position, notes, created_at, updated_at)
VALUES
  ('84000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000001', 'Adson Tissue Forceps',      'instrument', 2, 2, true,  true,  false, '20000000-0000-0000-0000-000000000005', (current_date + time '06:08:00') AT TIME ZONE 'America/Denver', 1, null, now() - interval '1 day', now()),
  ('84000000-0000-0000-0000-000000000002', '83000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000002', 'Army-Navy Retractor',       'instrument', 2, 2, true,  true,  false, '20000000-0000-0000-0000-000000000005', (current_date + time '06:09:00') AT TIME ZONE 'America/Denver', 2, null, now() - interval '1 day', now()),
  ('84000000-0000-0000-0000-000000000003', '83000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000003', 'Curved Mayo Scissors',      'instrument', 2, 2, true,  true,  false, '20000000-0000-0000-0000-000000000005', (current_date + time '06:10:00') AT TIME ZONE 'America/Denver', 3, null, now() - interval '1 day', now()),
  ('84000000-0000-0000-0000-000000000004', '83000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000004', 'Straight Mayo Scissors',    'instrument', 1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000005', (current_date + time '06:11:00') AT TIME ZONE 'America/Denver', 4, null, now() - interval '1 day', now()),
  ('84000000-0000-0000-0000-000000000005', '83000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000005', 'Metzenbaum Scissors',       'instrument', 1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000005', (current_date + time '06:12:00') AT TIME ZONE 'America/Denver', 5, null, now() - interval '1 day', now()),
  ('84000000-0000-0000-0000-000000000006', '83000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000006', 'Needle Driver (large)',      'instrument', 2, 2, true,  true,  false, '20000000-0000-0000-0000-000000000005', (current_date + time '06:13:00') AT TIME ZONE 'America/Denver', 6, null, now() - interval '1 day', now()),
  ('84000000-0000-0000-0000-000000000007', '83000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000007', 'Kocher Clamp',              'instrument', 4, 4, true,  true,  false, '20000000-0000-0000-0000-000000000005', (current_date + time '06:14:00') AT TIME ZONE 'America/Denver', 7, null, now() - interval '1 day', now()),
  -- BOVIE: Marked verified at SPD — but cable was found detached/missing in OR room
  ('84000000-0000-0000-0000-000000000008', '83000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000008', 'Bovie Pencil with Holster', 'equipment',  1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000005', (current_date + time '06:15:00') AT TIME ZONE 'America/Denver', 8, null, now() - interval '1 day', now()),
  ('84000000-0000-0000-0000-000000000009', '83000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000009', 'Suction Tip (Yankauer)',    'supply',     2, 2, true,  true,  false, '20000000-0000-0000-0000-000000000005', (current_date + time '06:16:00') AT TIME ZONE 'America/Denver', 9, null, now() - interval '1 day', now()),
  ('84000000-0000-0000-0000-000000000010', '83000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000010', 'Lap Sponges (10-pack)',     'supply',     3, 3, true,  true,  false, '20000000-0000-0000-0000-000000000005', (current_date + time '06:17:00') AT TIME ZONE 'America/Denver', 10, null, now() - interval '1 day', now()),
  ('84000000-0000-0000-0000-000000000011', '83000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000011', 'Ray-Tec Sponges (10-pack)', 'supply',     2, 2, true,  true,  false, '20000000-0000-0000-0000-000000000005', (current_date + time '06:18:00') AT TIME ZONE 'America/Denver', 11, null, now() - interval '1 day', now()),
  ('84000000-0000-0000-0000-000000000012', '83000000-0000-0000-0000-000000000001', '52000000-0000-0000-0000-000000000012', 'Bone Hook',                 'instrument', 2, 2, false, true,  false, '20000000-0000-0000-0000-000000000005', (current_date + time '06:19:00') AT TIME ZONE 'America/Denver', 12, null, now() - interval '1 day', now());


-- =============================================================================
-- CASE CART CHECKLISTS
-- =============================================================================

-- CASE 1 — TKA cart: COMPLETED by Rosa Fuentes
INSERT INTO case_cart_checklists (id, facility_id, case_id, case_cart_template_id, case_cart_template_version_id, template_name_snapshot, status, prepared_by, started_at, completed_at, notes, created_at, updated_at)
VALUES
  ('85000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   '80000000-0000-0000-0000-000000000001',
   '60000000-0000-0000-0000-000000000001',
   '61000000-0000-0000-0000-000000000001',
   'TKA Standard Cart',
   'completed',
   '20000000-0000-0000-0000-000000000006',
   (current_date + time '06:00:00') AT TIME ZONE 'America/Denver',
   (current_date + time '06:55:00') AT TIME ZONE 'America/Denver',
   null,
   now() - interval '1 day', now());

-- CASE 1 — TKA cart items (all verified except the optional arthroscopy tubing which was not needed)
INSERT INTO case_cart_checklist_items (id, case_cart_checklist_id, case_cart_template_item_id, name_snapshot, category_snapshot, quantity_expected, quantity_found, is_required_snapshot, is_verified, is_missing, verified_by, verified_at, position, notes, created_at, updated_at)
VALUES
  ('86000000-0000-0000-0000-000000000001', '85000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000001', 'Cement System (Simplex P)',        'supply',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '06:10:00') AT TIME ZONE 'America/Denver', 1,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000002', '85000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000002', 'Cementing Syringe',                'supply',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '06:11:00') AT TIME ZONE 'America/Denver', 2,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000003', '85000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000003', 'Pulsed Lavage System',             'supply',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '06:12:00') AT TIME ZONE 'America/Denver', 3,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000004', '85000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000004', 'Tourniquet Cuff (thigh)',          'equipment', 1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '06:13:00') AT TIME ZONE 'America/Denver', 4,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000005', '85000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000005', 'Sterile Stockinette',             'supply',    2, 2, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '06:14:00') AT TIME ZONE 'America/Denver', 5,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000006', '85000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000006', 'Arthroscopy Irrigation Tubing',   'supply',    1, 0, false, false, false, null, null, 6, 'Not needed — surgeon did not request', now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000007', '85000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000007', 'Drain (Hemovac 400cc)',            'supply',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '06:15:00') AT TIME ZONE 'America/Denver', 7,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000008', '85000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000008', 'Suture — Vicryl 0 (30-pack)',      'suture',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '06:16:00') AT TIME ZONE 'America/Denver', 8,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000009', '85000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000009', 'Suture — Vicryl 2-0 (30-pack)',    'suture',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '06:17:00') AT TIME ZONE 'America/Denver', 9,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000010', '85000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000010', 'Suture — Nylon 3-0 (30-pack)',     'suture',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '06:18:00') AT TIME ZONE 'America/Denver', 10, null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000011', '85000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000011', 'Blades — #10 (5-pack)',            'supply',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '06:19:00') AT TIME ZONE 'America/Denver', 11, null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000012', '85000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000012', 'Blades — #15 (5-pack)',            'supply',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '06:20:00') AT TIME ZONE 'America/Denver', 12, null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000013', '85000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000013', 'Sterile Gloves (assorted sizes)', 'supply',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '06:21:00') AT TIME ZONE 'America/Denver', 13, null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000014', '85000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000014', 'Bone Wax',                         'supply',    2, 0, false, false, false, null, null, 14, 'Not requested', now() - interval '1 day', now());

-- CASE 2 — THA cart: COMPLETED
INSERT INTO case_cart_checklists (id, facility_id, case_id, case_cart_template_id, case_cart_template_version_id, template_name_snapshot, status, prepared_by, started_at, completed_at, notes, created_at, updated_at)
VALUES
  ('85000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001',
   '80000000-0000-0000-0000-000000000002',
   '60000000-0000-0000-0000-000000000002',
   '61000000-0000-0000-0000-000000000002',
   'THA Standard Cart',
   'completed',
   '20000000-0000-0000-0000-000000000006',
   (current_date + time '07:50:00') AT TIME ZONE 'America/Denver',
   (current_date + time '08:45:00') AT TIME ZONE 'America/Denver',
   null,
   now() - interval '1 day', now());

-- THA cart items — all verified; lateral bolsters cart_item marked missing (reported below)
INSERT INTO case_cart_checklist_items (id, case_cart_checklist_id, case_cart_template_item_id, name_snapshot, category_snapshot, quantity_expected, quantity_found, is_required_snapshot, is_verified, is_missing, verified_by, verified_at, position, notes, created_at, updated_at)
VALUES
  ('86000000-0000-0000-0000-000000000101', '85000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000101', 'Cement System (Simplex P)',          'supply',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '07:55:00') AT TIME ZONE 'America/Denver', 1,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000102', '85000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000102', 'Pulsed Lavage System',               'supply',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '07:56:00') AT TIME ZONE 'America/Denver', 2,  null, now() - interval '1 day', now()),
  -- Lateral bolsters: marked verified by cart staff but found missing/wrong size in OR (missing item report points here)
  ('86000000-0000-0000-0000-000000000103', '85000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000103', 'Lateral Positioner Hip Bolsters',   'equipment', 1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '07:57:00') AT TIME ZONE 'America/Denver', 3,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000104', '85000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000104', 'Drain (Hemovac 400cc)',             'supply',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '07:58:00') AT TIME ZONE 'America/Denver', 4,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000105', '85000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000105', 'Suture — Vicryl #1 (30-pack)',      'suture',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '07:59:00') AT TIME ZONE 'America/Denver', 5,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000106', '85000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000106', 'Suture — Vicryl 0 (30-pack)',       'suture',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '08:00:00') AT TIME ZONE 'America/Denver', 6,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000107', '85000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000107', 'Suture — Nylon 3-0 (30-pack)',      'suture',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '08:01:00') AT TIME ZONE 'America/Denver', 7,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000108', '85000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000108', 'Blades — #10 (5-pack)',             'supply',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '08:02:00') AT TIME ZONE 'America/Denver', 8,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000109', '85000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000109', 'Blades — #22 (5-pack)',             'supply',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '08:03:00') AT TIME ZONE 'America/Denver', 9,  null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000110', '85000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000110', 'Sterile Gloves (assorted sizes)',   'supply',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '08:04:00') AT TIME ZONE 'America/Denver', 10, null, now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000111', '85000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000111', 'Limb Positioner Bag',               'supply',    1, 0, false, false, false, null, null, 11, 'Not needed', now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000112', '85000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000112', 'Bone Wax',                          'supply',    2, 0, false, false, false, null, null, 12, 'Not requested', now() - interval '1 day', now()),
  ('86000000-0000-0000-0000-000000000113', '85000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000113', 'Impervious Stockinette',            'supply',    1, 1, true,  true,  false, '20000000-0000-0000-0000-000000000006', (current_date + time '08:05:00') AT TIME ZONE 'America/Denver', 13, null, now() - interval '1 day', now());


-- =============================================================================
-- WORKFLOW RUNS
-- =============================================================================

-- CASE 1 — TKA: workflow COMPLETED
INSERT INTO workflow_runs (id, facility_id, case_id, workflow_template_id, workflow_template_version_id, template_name_snapshot, status, started_by, started_at, completed_at, notes, created_at, updated_at)
VALUES
  ('87000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   '80000000-0000-0000-0000-000000000001',
   '70000000-0000-0000-0000-000000000001',
   '71000000-0000-0000-0000-000000000001',
   'TKA Operative Workflow',
   'completed',
   '20000000-0000-0000-0000-000000000008',
   (current_date + time '07:35:00') AT TIME ZONE 'America/Denver',
   (current_date + time '09:15:00') AT TIME ZONE 'America/Denver',
   null,
   now() - interval '1 day', now());

-- CASE 1 workflow run steps — all completed
INSERT INTO workflow_run_steps (id, workflow_run_id, workflow_template_step_id, name_snapshot, step_type_snapshot, required_role_snapshot, position_snapshot, is_required_snapshot, is_completed, completed_by, completed_at, numeric_value, notes, created_at, updated_at)
VALUES
  ('88000000-0000-0000-0000-000000000001', '87000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000001', 'Pre-op time-out',                  'sign',  'circulating_nurse', 1, true, true,  '20000000-0000-0000-0000-000000000008', (current_date + time '07:37:00') AT TIME ZONE 'America/Denver', null, null, now() - interval '1 day', now()),
  ('88000000-0000-0000-0000-000000000002', '87000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000002', 'Tourniquet application',           'check', 'circulating_nurse', 2, true, true,  '20000000-0000-0000-0000-000000000008', (current_date + time '07:42:00') AT TIME ZONE 'America/Denver', null, 'Cuff pressure 300mmHg, LOP 220mmHg', now() - interval '1 day', now()),
  ('88000000-0000-0000-0000-000000000003', '87000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000003', 'Initial instrument and sponge count','count','scrub_tech',        3, true, true,  '20000000-0000-0000-0000-000000000007', (current_date + time '07:48:00') AT TIME ZONE 'America/Denver', 30,   'Laps: 30, Ray-Tec: 20, Sharps: 4', now() - interval '1 day', now()),
  ('88000000-0000-0000-0000-000000000004', '87000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000004', 'Implant verification',             'check', 'scrub_tech',        4, true, true,  '20000000-0000-0000-0000-000000000007', (current_date + time '07:52:00') AT TIME ZONE 'America/Denver', null, 'Size 5 femoral, size 5 tibial, 9mm insert confirmed', now() - interval '1 day', now()),
  ('88000000-0000-0000-0000-000000000005', '87000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000005', 'Cement mixing and application',    'check', null,                5, true, true,  '20000000-0000-0000-0000-000000000007', (current_date + time '08:35:00') AT TIME ZONE 'America/Denver', null, 'Tobramycin added per surgeon order', now() - interval '1 day', now()),
  ('88000000-0000-0000-0000-000000000006', '87000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000006', 'Closing instrument and sponge count','count','scrub_tech',       6, true, true,  '20000000-0000-0000-0000-000000000007', (current_date + time '08:58:00') AT TIME ZONE 'America/Denver', 30,   'All counts correct', now() - interval '1 day', now()),
  ('88000000-0000-0000-0000-000000000007', '87000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000007', 'Dressing and drain confirmation',  'check', 'circulating_nurse', 7, true, true,  '20000000-0000-0000-0000-000000000008', (current_date + time '09:12:00') AT TIME ZONE 'America/Denver', null, 'Hemovac drain placed, compression dressing applied', now() - interval '1 day', now());

-- CASE 2 — THA: workflow IN PROGRESS (steps 1-3 done, step 4 in progress)
INSERT INTO workflow_runs (id, facility_id, case_id, workflow_template_id, workflow_template_version_id, template_name_snapshot, status, started_by, started_at, completed_at, notes, created_at, updated_at)
VALUES
  ('87000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001',
   '80000000-0000-0000-0000-000000000002',
   '70000000-0000-0000-0000-000000000002',
   '71000000-0000-0000-0000-000000000002',
   'THA Operative Workflow',
   'in_progress',
   '20000000-0000-0000-0000-000000000008',
   (current_date + time '09:10:00') AT TIME ZONE 'America/Denver',
   null, null,
   now() - interval '1 day', now());

INSERT INTO workflow_run_steps (id, workflow_run_id, workflow_template_step_id, name_snapshot, step_type_snapshot, required_role_snapshot, position_snapshot, is_required_snapshot, is_completed, completed_by, completed_at, numeric_value, notes, created_at, updated_at)
VALUES
  ('88000000-0000-0000-0000-000000000101', '87000000-0000-0000-0000-000000000002', '72000000-0000-0000-0000-000000000101', 'Pre-op time-out',                    'sign',  'circulating_nurse', 1, true, true,  '20000000-0000-0000-0000-000000000008', (current_date + time '09:11:00') AT TIME ZONE 'America/Denver', null, null, now() - interval '1 day', now()),
  ('88000000-0000-0000-0000-000000000102', '87000000-0000-0000-0000-000000000002', '72000000-0000-0000-0000-000000000102', 'Patient positioning verification',   'check', 'circulating_nurse', 2, true, true,  '20000000-0000-0000-0000-000000000008', (current_date + time '09:18:00') AT TIME ZONE 'America/Denver', null, 'Lateral decubitus confirmed. Bolster padding verified.', now() - interval '1 day', now()),
  ('88000000-0000-0000-0000-000000000103', '87000000-0000-0000-0000-000000000002', '72000000-0000-0000-0000-000000000103', 'Initial instrument and sponge count','count',  'scrub_tech',        3, true, true,  '20000000-0000-0000-0000-000000000009', (current_date + time '09:24:00') AT TIME ZONE 'America/Denver', 28,   'Laps: 28, Ray-Tec: 20, Sharps: 3', now() - interval '1 day', now()),
  ('88000000-0000-0000-0000-000000000104', '87000000-0000-0000-0000-000000000002', '72000000-0000-0000-0000-000000000104', 'Implant verification',               'check', 'scrub_tech',        4, true, false, null, null, null, null, now(), now()),
  ('88000000-0000-0000-0000-000000000105', '87000000-0000-0000-0000-000000000002', '72000000-0000-0000-0000-000000000105', 'Closing instrument and sponge count','count',  'scrub_tech',        5, true, false, null, null, null, null, now(), now()),
  ('88000000-0000-0000-0000-000000000106', '87000000-0000-0000-0000-000000000002', '72000000-0000-0000-0000-000000000106', 'Dressing and drain confirmation',    'check', 'circulating_nurse', 6, true, false, null, null, null, null, now(), now());


-- =============================================================================
-- MISSING ITEM REPORTS
-- =============================================================================
-- Report 1: Case 1, OR-1, TKA — Bovie cable found detached/nonfunctional in OR.
--   Upstream: tray_checklist_item 84000000-...-008 (Bovie Pencil with Holster)
--   was marked verified at SPD. This is a false-positive verification — the
--   Bovie was on the tray but the cable was not properly connected.
--   Result: 3-minute delay while replacement was fetched from supply room.
--
-- Report 2: Case 2, OR-2, THA — Lateral bolsters not correct model (wrong profile).
--   Upstream: case_cart_checklist_item 86000000-...-103 (Lateral Positioner Hip Bolsters)
--   was verified at cart staging but wrong item pulled.
--   Result: 8-minute delay. Case still in progress.

INSERT INTO missing_item_reports (id, facility_id, case_id, discovered_at_stage, tray_checklist_item_id, case_cart_checklist_item_id, workflow_run_step_id, item_name_snapshot, item_category_snapshot, quantity_expected, quantity_found, caused_delay, delay_minutes, clinical_impact_notes, was_resolved, resolved_by, resolved_at, resolution_notes, reported_by, reported_at, created_at, updated_at)
VALUES
  -- Report 1: Bovie cable missing (found in OR during setup, Case 1 — now resolved)
  ('90000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   '80000000-0000-0000-0000-000000000001',
   'tray_prep',
   '84000000-0000-0000-0000-000000000008',  -- upstream tray_checklist_item
   null,
   null,
   'Bovie Pencil with Holster', 'equipment',
   1, 0,
   true, 3,
   'Bovie was on tray but cable connector was detached. Team could not cauterize until replacement retrieved.',
   true,
   '20000000-0000-0000-0000-000000000004',
   (current_date + time '09:20:00') AT TIME ZONE 'America/Denver',
   'Replacement Bovie pencil retrieved from supply room. Root cause: holster check did not verify cable attachment.',
   '20000000-0000-0000-0000-000000000007',
   (current_date + time '07:50:00') AT TIME ZONE 'America/Denver',
   now() - interval '1 day', now()),

  -- Report 2: Wrong lateral bolsters (Case 2 — ongoing, unresolved)
  ('90000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001',
   '80000000-0000-0000-0000-000000000002',
   'case_cart',
   null,
   '86000000-0000-0000-0000-000000000103', -- upstream case_cart_checklist_item
   null,
   'Lateral Positioner Hip Bolsters', 'equipment',
   1, 1,
   true, 8,
   'Bolsters on cart were pediatric profile, not adult. Incorrect item verified during cart staging. Required repositioning and delay.',
   false,
   null, null, null,
   '20000000-0000-0000-0000-000000000008',
   (current_date + time '09:22:00') AT TIME ZONE 'America/Denver',
   now() - interval '1 day', now());


-- =============================================================================
-- EXTRA ITEM SUGGESTIONS
-- =============================================================================
-- Suggestion 1: Case 1, TKA — Jamie Callahan logged that an antibiotic-loaded
--   cement spacer was added at surgeon request. Not in any template. Surgeon
--   uses this occasionally for higher-risk patients.
--
-- Suggestion 2: Case 2, THA — Ben Osei noted that a second Hemovac drain was
--   used in addition to the one on the cart template. Surgeon requested it
--   intraoperatively for a case with unexpected blood loss.
--
-- Suggestion 3: Case 1, TKA — Jamie also noted use of a fiber-optic headlight
--   during the case, which is not on the basic instrument tray or workflow.

INSERT INTO extra_item_suggestions (id, facility_id, case_id, noted_at_stage, tray_checklist_id, case_cart_checklist_id, workflow_run_id, item_name, item_category, quantity_used, reason_notes, suggested_by, suggested_at, created_at, updated_at)
VALUES
  -- Suggestion 1: Antibiotic-loaded cement spacer (Case 1, TKA)
  ('91000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   '80000000-0000-0000-0000-000000000001',
   'in_room_workflow',
   null,
   null,
   '87000000-0000-0000-0000-000000000001',
   'Antibiotic-Loaded Cement Spacer (gentamicin)',
   'implant', 1,
   'Surgeon requested for high-risk patient due to prior contralateral revision. Not currently in TKA cart template.',
   '20000000-0000-0000-0000-000000000007',
   (current_date + time '08:40:00') AT TIME ZONE 'America/Denver',
   now() - interval '1 day', now()),

  -- Suggestion 2: Second Hemovac drain (Case 2, THA)
  ('91000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001',
   '80000000-0000-0000-0000-000000000002',
   'in_room_workflow',
   null,
   null,
   '87000000-0000-0000-0000-000000000002',
   'Drain (Hemovac 400cc) — second unit',
   'supply', 1,
   'Unexpected intraoperative blood loss. Surgeon requested a second drain for this case. THA cart template only includes one.',
   '20000000-0000-0000-0000-000000000009',
   (current_date + time '10:15:00') AT TIME ZONE 'America/Denver',
   now(), now()),

  -- Suggestion 3: Fiber-optic headlight (Case 1, TKA)
  ('91000000-0000-0000-0000-000000000003',
   '10000000-0000-0000-0000-000000000001',
   '80000000-0000-0000-0000-000000000001',
   'in_room_workflow',
   null,
   null,
   '87000000-0000-0000-0000-000000000001',
   'Fiber-Optic Headlight (surgeon-owned)',
   'equipment', 1,
   'Dr. Sharma uses her personal fiber-optic headlight for TKA cases. Should this be noted on the preference card / workflow?',
   '20000000-0000-0000-0000-000000000007',
   (current_date + time '09:19:00') AT TIME ZONE 'America/Denver',
   now() - interval '1 day', now());


-- =============================================================================
-- APPROVAL QUEUE
-- =============================================================================
-- Queue item 1: Antibiotic cement spacer — pending review (high-value suggestion)
-- Queue item 2: Second Hemovac drain — pending review (pattern question: should THA template have 2?)
-- Queue item 3: Fiber-optic headlight — approved; added to workflow as optional note

INSERT INTO approval_queue (id, facility_id, extra_item_suggestion_id, status, promotion_target, promote_to_tray_id, promote_to_case_cart_template_id, promote_to_workflow_template_id, promoted_to_tray_version_id, promoted_to_case_cart_version_id, promoted_to_workflow_version_id, reviewed_by, reviewed_at, reviewer_notes, created_at, updated_at)
VALUES
  -- Queue 1: Antibiotic spacer — pending
  ('92000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   '91000000-0000-0000-0000-000000000001',
   'pending', null,
   null, null, null,
   null, null, null,
   null, null, null,
   now() - interval '1 day', now()),

  -- Queue 2: Second Hemovac — pending
  ('92000000-0000-0000-0000-000000000002',
   '10000000-0000-0000-0000-000000000001',
   '91000000-0000-0000-0000-000000000002',
   'pending', null,
   null, null, null,
   null, null, null,
   null, null, null,
   now(), now()),

  -- Queue 3: Fiber-optic headlight — approved by Sandra (facility_admin); promoted to THA workflow as optional
  ('92000000-0000-0000-0000-000000000003',
   '10000000-0000-0000-0000-000000000001',
   '91000000-0000-0000-0000-000000000003',
   'approved', 'optional',
   null, null,
   '70000000-0000-0000-0000-000000000001',  -- TKA Operative Workflow
   null, null,
   null,  -- note: a new version would be published after this — seed keeps it null for demo
   '20000000-0000-0000-0000-000000000002',
   (current_date + time '10:30:00') AT TIME ZONE 'America/Denver',
   'Confirmed with Dr. Sharma. This is consistent across her TKA cases. Will be noted as optional item in next TKA workflow version.',
   now() - interval '1 day', now());


-- =============================================================================
-- AUDIT LOGS (representative sample)
-- =============================================================================

INSERT INTO audit_logs (id, created_at, facility_id, actor_id, actor_role, action, entity_type, entity_id, before_state, after_state, metadata)
VALUES
  -- Case 1 created yesterday
  ('99000000-0000-0000-0000-000000000001',
   now() - interval '1 day',
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000004', 'or_lead',
   'case.created', 'cases', '80000000-0000-0000-0000-000000000001',
   null,
   '{"procedure": "Total Knee Arthroplasty", "or_room": "OR-1", "status": "scheduled"}'::jsonb,
   '{"source": "schedule_import"}'::jsonb),

  -- Tray checklist created
  ('99000000-0000-0000-0000-000000000002',
   now() - interval '1 day',
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000005', 'spd_staff',
   'tray_checklist.created', 'tray_checklists', '83000000-0000-0000-0000-000000000001',
   null,
   '{"tray": "Ortho Basic Instrument Tray", "case_id": "80000000-0000-0000-0000-000000000001", "status": "not_started"}'::jsonb,
   null),

  -- Tray checklist completed
  ('99000000-0000-0000-0000-000000000003',
   (current_date + time '06:28:00') AT TIME ZONE 'America/Denver',
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000005', 'spd_staff',
   'tray_checklist.completed', 'tray_checklists', '83000000-0000-0000-0000-000000000001',
   '{"status": "in_progress"}'::jsonb,
   '{"status": "completed", "completed_at": "today 06:28"}'::jsonb,
   null),

  -- Case 1 status: scheduled → in_progress
  ('99000000-0000-0000-0000-000000000004',
   (current_date + time '07:35:00') AT TIME ZONE 'America/Denver',
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000008', 'circulating_nurse',
   'case.status_changed', 'cases', '80000000-0000-0000-0000-000000000001',
   '{"status": "scheduled"}'::jsonb,
   '{"status": "in_progress"}'::jsonb,
   '{"or_room": "OR-1"}'::jsonb),

  -- Missing item reported (Bovie)
  ('99000000-0000-0000-0000-000000000005',
   (current_date + time '07:50:00') AT TIME ZONE 'America/Denver',
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000007', 'scrub_tech',
   'missing_item.reported', 'missing_item_reports', '90000000-0000-0000-0000-000000000001',
   null,
   '{"item": "Bovie Pencil with Holster", "stage": "tray_prep", "caused_delay": true, "delay_minutes": 3}'::jsonb,
   '{"or_room": "OR-1", "case_id": "80000000-0000-0000-0000-000000000001"}'::jsonb),

  -- Extra item logged (antibiotic spacer)
  ('99000000-0000-0000-0000-000000000006',
   (current_date + time '08:40:00') AT TIME ZONE 'America/Denver',
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000007', 'scrub_tech',
   'extra_item.logged', 'extra_item_suggestions', '91000000-0000-0000-0000-000000000001',
   null,
   '{"item": "Antibiotic-Loaded Cement Spacer (gentamicin)", "quantity": 1, "stage": "in_room_workflow"}'::jsonb,
   null),

  -- Missing item resolved (Bovie)
  ('99000000-0000-0000-0000-000000000007',
   (current_date + time '09:20:00') AT TIME ZONE 'America/Denver',
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000004', 'or_lead',
   'missing_item.resolved', 'missing_item_reports', '90000000-0000-0000-0000-000000000001',
   '{"was_resolved": false}'::jsonb,
   '{"was_resolved": true, "resolution_notes": "Replacement Bovie retrieved from supply room."}'::jsonb,
   null),

  -- Case 1 completed
  ('99000000-0000-0000-0000-000000000008',
   (current_date + time '09:18:00') AT TIME ZONE 'America/Denver',
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000008', 'circulating_nurse',
   'case.completed', 'cases', '80000000-0000-0000-0000-000000000001',
   '{"status": "in_progress"}'::jsonb,
   '{"status": "completed", "completed_at": "today 09:18"}'::jsonb,
   '{"or_room": "OR-1"}'::jsonb),

  -- Approval queue item approved (headlight)
  ('99000000-0000-0000-0000-000000000009',
   (current_date + time '10:30:00') AT TIME ZONE 'America/Denver',
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000002', 'facility_admin',
   'approval.approved', 'approval_queue', '92000000-0000-0000-0000-000000000003',
   '{"status": "pending"}'::jsonb,
   '{"status": "approved", "promotion_target": "optional", "template": "TKA Operative Workflow"}'::jsonb,
   null),

  -- Tray version published (historical — initial setup)
  ('99000000-0000-0000-0000-000000000010',
   now() - interval '5 months',
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000003', 'spd_lead',
   'template.tray_version_published', 'tray_versions', '51000000-0000-0000-0000-000000000001',
   null,
   '{"tray": "Ortho Basic Instrument Tray", "version": 1, "item_count": 12}'::jsonb,
   null),

  -- User role assigned (historical — onboarding)
  ('99000000-0000-0000-0000-000000000011',
   now() - interval '3 months',
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000002', 'facility_admin',
   'user.role_assigned', 'profiles', '20000000-0000-0000-0000-000000000007',
   null,
   '{"user": "Jamie Callahan", "role": "scrub_tech"}'::jsonb,
   null),

  -- Second Hemovac extra item logged (Case 2, in progress now)
  ('99000000-0000-0000-0000-000000000012',
   (current_date + time '10:15:00') AT TIME ZONE 'America/Denver',
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000009', 'scrub_tech',
   'extra_item.logged', 'extra_item_suggestions', '91000000-0000-0000-0000-000000000002',
   null,
   '{"item": "Drain (Hemovac 400cc) — second unit", "quantity": 1, "stage": "in_room_workflow", "case": "THA OR-2"}'::jsonb,
   null);


COMMIT;

-- =============================================================================
-- Verification queries (run after seed to confirm integrity)
-- =============================================================================
-- SELECT count(*) FROM profiles;                      -- expect 10
-- SELECT count(*) FROM tray_items;                    -- expect 39
-- SELECT count(*) FROM case_cart_template_items;      -- expect 37
-- SELECT count(*) FROM cases;                         -- expect 4
-- SELECT count(*) FROM tray_checklist_items;          -- expect 12
-- SELECT count(*) FROM case_cart_checklist_items;     -- expect 27
-- SELECT count(*) FROM workflow_run_steps;            -- expect 13
-- SELECT count(*) FROM missing_item_reports;          -- expect 2
-- SELECT count(*) FROM extra_item_suggestions;        -- expect 3
-- SELECT count(*) FROM approval_queue;                -- expect 3
-- SELECT count(*) FROM audit_logs;                    -- expect 12
-- SELECT * FROM v_pending_approvals;                  -- expect 2 rows
-- SELECT * FROM v_open_missing_reports;               -- expect 1 row (Case 2, bolsters)
