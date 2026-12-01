-- Lolos45 migration 001 — skema inti (PRD §7). SQLite, WAL diaktifkan saat koneksi.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  login TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS exam_profiles (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  counts_json TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL,
  threshold_kind TEXT NOT NULL,
  threshold_data_json TEXT NOT NULL,
  source_id TEXT NOT NULL,
  effective_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'verified'
);
CREATE TABLE IF NOT EXISTS study_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  start_date TEXT NOT NULL,
  exam_date TEXT,
  timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
  daily_minutes INTEGER NOT NULL DEFAULT 150 CHECK (daily_minutes BETWEEN 30 AND 300),
  target_total INTEGER NOT NULL DEFAULT 470 CHECK (target_total BETWEEN 0 AND 550),
  target_section_json TEXT NOT NULL DEFAULT '{"TWK":120,"TIU":150,"TKP":200}',
  exam_profile_id TEXT NOT NULL DEFAULT 'skd-2026-general',
  threshold_kind TEXT NOT NULL DEFAULT 'general',
  onboarded INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS topics (
  id TEXT PRIMARY KEY,
  section TEXT NOT NULL CHECK (section IN ('TWK','TIU','TKP')),
  label TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  rule_version TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  url TEXT,
  locator TEXT,
  license TEXT,
  rights_decision TEXT NOT NULL,
  provenance TEXT,
  checksum TEXT,
  fetched_at TEXT,
  status TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS question_families (
  id TEXT PRIMARY KEY,
  split TEXT NOT NULL CHECK (split IN ('learning','holdout')),
  origin_type TEXT NOT NULL,
  fingerprint TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES question_families(id),
  current_revision INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('draft','needs_review','approved','quarantined','rejected'))
);
CREATE TABLE IF NOT EXISTS question_revisions (
  question_id TEXT NOT NULL REFERENCES questions(id),
  revision INTEGER NOT NULL,
  section TEXT NOT NULL CHECK (section IN ('TWK','TIU','TKP')),
  topic_id TEXT NOT NULL REFERENCES topics(id),
  difficulty INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 3),
  stem TEXT NOT NULL,
  explanation TEXT NOT NULL,
  correct_option_id TEXT,
  source_refs_json TEXT NOT NULL,
  review_method TEXT NOT NULL,
  review_status TEXT NOT NULL,
  rule_version TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  PRIMARY KEY (question_id, revision)
);
CREATE TABLE IF NOT EXISTS question_options (
  question_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  option_id TEXT NOT NULL CHECK (option_id IN ('a','b','c','d','e')),
  text TEXT NOT NULL,
  score INTEGER,
  rationale TEXT NOT NULL,
  PRIMARY KEY (question_id, revision, option_id),
  FOREIGN KEY (question_id, revision) REFERENCES question_revisions(question_id, revision)
);
CREATE INDEX IF NOT EXISTS idx_qrev_topic ON question_revisions(topic_id, section);
CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  reviewer_type TEXT NOT NULL,
  verdict TEXT NOT NULL,
  evidence TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  mode TEXT NOT NULL CHECK (mode IN ('diagnostic','cat','practice','review')),
  freshness TEXT NOT NULL CHECK (freshness IN ('fresh','repeat','nonstandard')),
  profile_snapshot_json TEXT NOT NULL,
  started_at TEXT NOT NULL,
  deadline_at TEXT,
  submitted_at TEXT,
  status TEXT NOT NULL CHECK (status IN ('active','submitted','expired')),
  selection_seed INTEGER NOT NULL,
  score_snapshot_json TEXT,
  quality_flag TEXT
);
CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id, status, started_at);
CREATE TABLE IF NOT EXISTS attempt_items (
  attempt_id TEXT NOT NULL REFERENCES attempts(id),
  position INTEGER NOT NULL,
  question_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  option_order_json TEXT NOT NULL,
  scoring_snapshot_json TEXT NOT NULL, -- server-only, tidak pernah dikirim ke klien saat attempt aktif
  family_id TEXT NOT NULL,
  PRIMARY KEY (attempt_id, position),
  UNIQUE (attempt_id, family_id)
);
CREATE TABLE IF NOT EXISTS responses (
  attempt_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  selected_option_id TEXT,
  flagged INTEGER NOT NULL DEFAULT 0,
  confidence INTEGER,
  hint_used INTEGER NOT NULL DEFAULT 0,
  first_seen_at TEXT,
  elapsed_active_ms INTEGER NOT NULL DEFAULT 0,
  response_revision INTEGER NOT NULL DEFAULT 0,
  checked INTEGER NOT NULL DEFAULT 0,
  earned_points INTEGER,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (attempt_id, position),
  FOREIGN KEY (attempt_id, position) REFERENCES attempt_items(attempt_id, position)
);
CREATE TABLE IF NOT EXISTS response_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  position INTEGER,
  request_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, request_id)
);
CREATE TABLE IF NOT EXISTS exposures (
  user_id TEXT NOT NULL,
  family_id TEXT NOT NULL,
  first_revealed_at TEXT NOT NULL,
  first_answered_at TEXT,
  first_attempt_id TEXT,
  PRIMARY KEY (user_id, family_id)
);
CREATE TABLE IF NOT EXISTS review_queue (
  user_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  step INTEGER NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  last_reviewed_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, question_id)
);
CREATE INDEX IF NOT EXISTS idx_review_due ON review_queue(user_id, due_date);
CREATE TABLE IF NOT EXISTS mistake_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  reason TEXT CHECK (reason IN ('concept','calculation','carelessness','time','guessed','rubric_disagreement','other')),
  note TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS plans (
  user_id TEXT NOT NULL,
  local_date TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  allocated_minutes INTEGER NOT NULL,
  generated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, local_date)
);
CREATE TABLE IF NOT EXISTS plan_tasks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  local_date TEXT NOT NULL,
  kind TEXT NOT NULL,
  topic_ids_json TEXT NOT NULL,
  reason TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  target_count INTEGER,
  status TEXT NOT NULL DEFAULT 'pending',
  completed_at TEXT,
  attempt_id TEXT,
  FOREIGN KEY (user_id, local_date) REFERENCES plans(user_id, local_date)
);
CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY,
  topic_id TEXT NOT NULL REFERENCES topics(id),
  version INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  body_md TEXT NOT NULL,
  source_refs_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved',
  reviewed_at TEXT
);
CREATE TABLE IF NOT EXISTS knowledge_chunks (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  locator TEXT NOT NULL,
  body TEXT NOT NULL,
  topic_id TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'approved'
);
CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_fts USING fts5(body, content='knowledge_chunks', content_rowid='rowid', tokenize='unicode61');
CREATE TRIGGER IF NOT EXISTS kc_ai AFTER INSERT ON knowledge_chunks BEGIN
  INSERT INTO knowledge_fts(rowid, body) VALUES (new.rowid, new.body);
END;
CREATE TRIGGER IF NOT EXISTS kc_ad AFTER DELETE ON knowledge_chunks BEGIN
  INSERT INTO knowledge_fts(knowledge_fts, rowid, body) VALUES ('delete', old.rowid, old.body);
END;
CREATE TABLE IF NOT EXISTS tutor_threads (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  topic_id TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tutor_messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL REFERENCES tutor_threads(id),
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  evidence_refs_json TEXT,
  model TEXT,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ok'
);
CREATE TABLE IF NOT EXISTS tutor_cache (
  cache_key TEXT PRIMARY KEY,
  response_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS llm_usage (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  model TEXT,
  task TEXT NOT NULL,
  input_tokens INTEGER,
  output_tokens INTEGER,
  estimated_cost_usd REAL,
  status TEXT NOT NULL,
  latency_ms INTEGER,
  local_day TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_usage_day ON llm_usage(user_id, local_day);
CREATE TABLE IF NOT EXISTS question_reports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  resolution TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS import_runs (
  id TEXT PRIMARY KEY,
  manifest_hash TEXT,
  parser_version TEXT NOT NULL,
  counts_json TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);
