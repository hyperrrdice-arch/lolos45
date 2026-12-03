-- Migrasi 004 (Brief Upgrade SKB F1): domain SKB terpisah dari SKD.
-- Aditif murni: tidak menyentuh tabel SKD. Brief mencontohkan 002_skb.sql
-- dari basis 994afcf; 002/003 sudah terpakai sehingga nomor kosong = 004.
-- Target milik akun; versi track terbit menunjuk bukti; opsi terikat revisi;
-- maksimal satu revisi aktif approved per soal ditegakkan di service
-- (questions.current_revision + status), famili tidak melintasi split.

CREATE TABLE IF NOT EXISTS skb_tracks (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS skb_track_revisions (
  id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL REFERENCES skb_tracks(id),
  version INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified','verified_fixture','verified')),
  question_count INTEGER,
  duration_seconds INTEGER,
  dominant_calc INTEGER NOT NULL DEFAULT 0,
  profile_label TEXT NOT NULL DEFAULT '',
  evidence_json TEXT NOT NULL DEFAULT '[]',
  published_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (track_id, version)
);
CREATE INDEX IF NOT EXISTS idx_skb_track_rev_status ON skb_track_revisions(status);

CREATE TABLE IF NOT EXISTS skb_topics (
  id TEXT PRIMARY KEY,
  track_revision_id TEXT NOT NULL REFERENCES skb_track_revisions(id),
  slug TEXT NOT NULL,
  label TEXT NOT NULL,
  coverage_label TEXT NOT NULL DEFAULT 'Pengayaan' CHECK (coverage_label IN ('Kisi-kisi resmi','Rujukan teknis','Referensi historis','Pengayaan')),
  competency TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (track_revision_id, slug)
);
CREATE INDEX IF NOT EXISTS idx_skb_topics_rev ON skb_topics(track_revision_id);

CREATE TABLE IF NOT EXISTS skb_indicators (
  id TEXT PRIMARY KEY,
  topic_id TEXT NOT NULL REFERENCES skb_topics(id),
  label TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_skb_indicators_topic ON skb_indicators(topic_id);

CREATE TABLE IF NOT EXISTS skb_targets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  track_revision_id TEXT REFERENCES skb_track_revisions(id),
  procurement_year INTEGER,
  agency TEXT,
  position_name TEXT,
  level TEXT,
  differentiator TEXT,
  announcement_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified','verified_fixture','verified')),
  is_current INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_skb_targets_user ON skb_targets(user_id, is_current);

CREATE TABLE IF NOT EXISTS skb_sources (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  publisher TEXT,
  doc_number TEXT,
  url TEXT,
  kind TEXT NOT NULL DEFAULT 'reference',
  accessed_at TEXT,
  version TEXT,
  locator TEXT,
  claim_scope TEXT,
  license_status TEXT NOT NULL DEFAULT 'unknown' CHECK (license_status IN ('reference_only','private_import','redistributable','unknown','rejected')),
  license_evidence TEXT,
  attribution TEXT,
  reviewer TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS skb_lessons (
  id TEXT PRIMARY KEY,
  track_revision_id TEXT NOT NULL REFERENCES skb_track_revisions(id),
  topic_id TEXT NOT NULL REFERENCES skb_topics(id),
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published',
  current_revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE (track_revision_id, slug)
);

CREATE TABLE IF NOT EXISTS skb_lesson_revisions (
  lesson_id TEXT NOT NULL REFERENCES skb_lessons(id),
  revision INTEGER NOT NULL,
  goal TEXT NOT NULL,
  competency TEXT NOT NULL,
  explanation TEXT NOT NULL,
  example TEXT NOT NULL,
  mistakes TEXT NOT NULL,
  summary TEXT NOT NULL,
  source_refs_json TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (lesson_id, revision)
);

CREATE TABLE IF NOT EXISTS skb_question_families (
  id TEXT PRIMARY KEY,
  track_revision_id TEXT NOT NULL REFERENCES skb_track_revisions(id),
  split TEXT NOT NULL CHECK (split IN ('learning','simulation')),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_skb_families_rev_split ON skb_question_families(track_revision_id, split);

CREATE TABLE IF NOT EXISTS skb_questions (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES skb_question_families(id),
  track_revision_id TEXT NOT NULL REFERENCES skb_track_revisions(id),
  topic_id TEXT NOT NULL REFERENCES skb_topics(id),
  indicator_id TEXT REFERENCES skb_indicators(id),
  current_revision INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','needs_review','approved','quarantined','rejected')),
  origin TEXT NOT NULL DEFAULT 'original',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_skb_questions_rev_topic ON skb_questions(track_revision_id, topic_id, status);

CREATE TABLE IF NOT EXISTS skb_question_revisions (
  question_id TEXT NOT NULL REFERENCES skb_questions(id),
  revision INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'single_choice',
  stem TEXT NOT NULL,
  explanation TEXT NOT NULL,
  answer_option_id TEXT NOT NULL,
  option_order TEXT NOT NULL DEFAULT 'shuffle',
  difficulty TEXT NOT NULL DEFAULT 'medium',
  rationales_json TEXT NOT NULL DEFAULT '{}',
  source_refs_json TEXT NOT NULL DEFAULT '[]',
  content_hash TEXT NOT NULL,
  PRIMARY KEY (question_id, revision)
);

CREATE TABLE IF NOT EXISTS skb_question_options (
  question_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  option_id TEXT NOT NULL,
  text TEXT NOT NULL,
  PRIMARY KEY (question_id, revision, option_id),
  FOREIGN KEY (question_id, revision) REFERENCES skb_question_revisions(question_id, revision)
);

CREATE TABLE IF NOT EXISTS skb_reviews (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES skb_questions(id),
  revision INTEGER NOT NULL,
  reviewer TEXT NOT NULL,
  method TEXT NOT NULL,
  verdict TEXT NOT NULL CHECK (verdict IN ('approved','rejected','quarantined')),
  reason TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_skb_reviews_q ON skb_reviews(question_id);

CREATE TABLE IF NOT EXISTS skb_import_runs (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  manifest_hash TEXT NOT NULL,
  schema_version TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'preview' CHECK (stage IN ('preview','committed','rejected')),
  counts_json TEXT NOT NULL DEFAULT '{}',
  reasons_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  committed_at TEXT
);

CREATE TABLE IF NOT EXISTS skb_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  target_id TEXT REFERENCES skb_targets(id),
  track_revision_id TEXT NOT NULL REFERENCES skb_track_revisions(id),
  mode TEXT NOT NULL CHECK (mode IN ('practice','timed_practice','simulation')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','submitted','expired')),
  rules_snapshot_json TEXT NOT NULL,
  started_at TEXT NOT NULL,
  deadline_at TEXT,
  submitted_at TEXT,
  score_snapshot_json TEXT,
  quality_flag TEXT,
  repeat_package INTEGER NOT NULL DEFAULT 0,
  selection_seed INTEGER NOT NULL DEFAULT 0,
  create_request_id TEXT,
  create_payload_hash TEXT
);
CREATE INDEX IF NOT EXISTS idx_skb_attempts_user ON skb_attempts(user_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_skb_attempts_create_req ON skb_attempts(user_id, create_request_id) WHERE create_request_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS skb_attempt_items (
  attempt_id TEXT NOT NULL REFERENCES skb_attempts(id),
  position INTEGER NOT NULL,
  question_id TEXT NOT NULL REFERENCES skb_questions(id),
  revision INTEGER NOT NULL,
  family_id TEXT NOT NULL REFERENCES skb_question_families(id),
  topic_id TEXT NOT NULL REFERENCES skb_topics(id),
  option_order_json TEXT NOT NULL,
  answer_option_id TEXT NOT NULL,
  PRIMARY KEY (attempt_id, position)
);

CREATE TABLE IF NOT EXISTS skb_responses (
  attempt_id TEXT NOT NULL REFERENCES skb_attempts(id),
  position INTEGER NOT NULL,
  selected_option_id TEXT,
  flagged INTEGER NOT NULL DEFAULT 0,
  response_revision INTEGER NOT NULL DEFAULT 0,
  earned_points INTEGER,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (attempt_id, position)
);

CREATE TABLE IF NOT EXISTS skb_response_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  attempt_id TEXT NOT NULL REFERENCES skb_attempts(id),
  position INTEGER NOT NULL,
  request_id TEXT NOT NULL,
  payload_hash TEXT,
  event_type TEXT NOT NULL DEFAULT 'save',
  created_at TEXT NOT NULL,
  UNIQUE (user_id, request_id)
);

CREATE TABLE IF NOT EXISTS skb_exposures (
  user_id TEXT NOT NULL REFERENCES users(id),
  family_id TEXT NOT NULL REFERENCES skb_question_families(id),
  first_attempt_id TEXT NOT NULL,
  exposed_at TEXT NOT NULL,
  PRIMARY KEY (user_id, family_id)
);
