-- 小清神宝（DeliriumPal）· 谵妄/急性意识改变（Delirium · CX-010）工作台 · 初始数据库契约 (M3)
-- 原则：严禁存储任何判读/分期/危险度/资格列；CAM 四要素、Nu-DESC/RASS 客观表现与双安全红线仅在展示层读时整理。

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS subjects (
  profile_key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tag TEXT NOT NULL DEFAULT '',
  meta_json TEXT NOT NULL DEFAULT '{}',
  action_plan_json TEXT NOT NULL DEFAULT '[]',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_on TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS profile_facts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  fact_key TEXT NOT NULL,
  fact_value TEXT NOT NULL,
  confirmed INTEGER NOT NULL DEFAULT 1,
  source TEXT NOT NULL DEFAULT '',
  UNIQUE(profile_key, fact_key)
);

CREATE TABLE IF NOT EXISTS metric_groups (
  group_key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS metric_defs (
  code TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  group_key TEXT NOT NULL REFERENCES metric_groups(group_key),
  kind TEXT NOT NULL DEFAULT 'numeric',
  chart_mode TEXT NOT NULL DEFAULT 'line',
  ref_range TEXT NOT NULL DEFAULT '',
  ref_rule TEXT
);

CREATE TABLE IF NOT EXISTS lab_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  code TEXT NOT NULL REFERENCES metric_defs(code),
  value REAL NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  measured_on TEXT NOT NULL,
  org TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL DEFAULT '',
  ref_range TEXT NOT NULL DEFAULT '',
  drug_note TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  is_private INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS delirium_workups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  recorded_on TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'CAM四要素与可逆诱因排查',
  title TEXT NOT NULL,
  cam_elements TEXT NOT NULL DEFAULT '',
  rass_note TEXT NOT NULL DEFAULT '',
  motor_pattern TEXT NOT NULL DEFAULT '',
  trigger_factor TEXT NOT NULL DEFAULT '',
  medication_review TEXT NOT NULL DEFAULT '',
  result_summary TEXT NOT NULL DEFAULT '',
  status_label TEXT NOT NULL DEFAULT '待确认',
  source TEXT NOT NULL DEFAULT '',
  is_private INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS treatments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'cause_correction',
  start_on TEXT NOT NULL,
  end_on TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  safety_note TEXT NOT NULL DEFAULT '',
  status_label TEXT NOT NULL DEFAULT '',
  org TEXT NOT NULL DEFAULT '',
  is_private INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  asked_on TEXT NOT NULL,
  body TEXT NOT NULL,
  status_label TEXT NOT NULL DEFAULT '待问医生',
  is_private INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS hospitals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role_label TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  title TEXT NOT NULL,
  reported_on TEXT NOT NULL,
  report_type TEXT NOT NULL DEFAULT '',
  status_label TEXT NOT NULL DEFAULT '已整理',
  source TEXT NOT NULL DEFAULT '',
  is_private INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS docs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  title TEXT NOT NULL,
  file_path TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT '',
  created_on TEXT NOT NULL,
  is_private INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS mind_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'feel',
  author_role TEXT NOT NULL DEFAULT '照护者',
  recorded_on TEXT NOT NULL,
  body TEXT NOT NULL,
  impact TEXT NOT NULL DEFAULT '',
  is_private INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS saved_trials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  trial_key TEXT NOT NULL,
  saved_on TEXT NOT NULL,
  state_label TEXT NOT NULL DEFAULT '准备问',
  UNIQUE(profile_key, trial_key)
);

CREATE TABLE IF NOT EXISTS app_setting (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS import_batches (
  batch_id TEXT PRIMARY KEY,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT '',
  byte_size INTEGER NOT NULL DEFAULT 0,
  channel TEXT NOT NULL DEFAULT 'local',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS import_candidates (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES import_batches(batch_id) ON DELETE CASCADE,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  metric_code TEXT NOT NULL,
  value_raw TEXT NOT NULL,
  unit_raw TEXT NOT NULL DEFAULT '',
  occurred_at TEXT NOT NULL DEFAULT '',
  source_locator TEXT NOT NULL DEFAULT '',
  confidence REAL NOT NULL DEFAULT 0.8,
  channel TEXT NOT NULL DEFAULT 'local',
  in_use INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS import_conflicts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id TEXT NOT NULL REFERENCES import_batches(batch_id) ON DELETE CASCADE,
  profile_key TEXT NOT NULL REFERENCES subjects(profile_key) ON DELETE CASCADE,
  metric_code TEXT NOT NULL,
  value_raw TEXT NOT NULL,
  occurred_at TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '同档案同指标同日同值重复',
  created_at TEXT NOT NULL
);
