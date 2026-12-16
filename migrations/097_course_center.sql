-- UP
-- 097_course_center.sql
-- 课程中心：教师上传的视频课程库 + 手工录入的分步项目案例，
-- 以及学生学习进度（视频课时进度 / 案例分步进度）。
-- 媒体本体复用 file_assets / file_blobs，这里只存 asset_id 引用。

-- ── 视频课程 ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS library_courses (
  id              TEXT PRIMARY KEY,
  title           TEXT NOT NULL,
  subtitle        TEXT,
  category        TEXT NOT NULL DEFAULT '本校自建',
  summary         TEXT,
  cover_asset_id  TEXT,
  status          TEXT NOT NULL DEFAULT 'draft', -- draft | published
  creator_id      TEXT,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_library_courses_status
  ON library_courses(status, sort_order);

CREATE TABLE IF NOT EXISTS library_lessons (
  id                TEXT PRIMARY KEY,
  course_id         TEXT NOT NULL,
  chapter_no        INTEGER NOT NULL DEFAULT 1,
  lesson_no         TEXT NOT NULL DEFAULT '',  -- 如 "1.1"
  title             TEXT NOT NULL,
  sort_order        INTEGER NOT NULL DEFAULT 0,
  video_asset_id    TEXT,
  duration_sec      INTEGER,
  pdf_asset_id      TEXT,
  ppt_asset_id      TEXT,
  knowledge_points  TEXT,                     -- JSON 字符串数组
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL,
  FOREIGN KEY (course_id) REFERENCES library_courses(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_library_lessons_course
  ON library_lessons(course_id, sort_order);

CREATE TABLE IF NOT EXISTS library_manuals (
  id           TEXT PRIMARY KEY,
  course_id    TEXT NOT NULL,
  title        TEXT NOT NULL,
  file_asset_id TEXT NOT NULL,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL,
  FOREIGN KEY (course_id) REFERENCES library_courses(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_library_manuals_course
  ON library_manuals(course_id, sort_order);

-- ── 项目案例（分步互动教学） ─────────────────────────────────
CREATE TABLE IF NOT EXISTS teaching_cases (
  id              TEXT PRIMARY KEY,
  title           TEXT NOT NULL,
  category        TEXT NOT NULL DEFAULT 'AI 视频',
  summary         TEXT,
  cover_asset_id  TEXT,
  tags            TEXT,                       -- JSON 字符串数组
  status          TEXT NOT NULL DEFAULT 'draft',
  creator_id      TEXT,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_teaching_cases_status
  ON teaching_cases(status, category, sort_order);

CREATE TABLE IF NOT EXISTS case_steps (
  id               TEXT PRIMARY KEY,
  case_id          TEXT NOT NULL,
  step_no          INTEGER NOT NULL DEFAULT 1,
  title            TEXT NOT NULL,
  requirement_json TEXT,                      -- 完成条件（预留）
  blocks_json      TEXT NOT NULL DEFAULT '[]',-- 结构化内容块
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  FOREIGN KEY (case_id) REFERENCES teaching_cases(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_case_steps_case
  ON case_steps(case_id, step_no);

-- ── 学生学习进度 ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS course_lesson_progress (
  id            TEXT PRIMARY KEY,
  student_id    TEXT NOT NULL,
  lesson_id     TEXT NOT NULL,
  position_sec  REAL NOT NULL DEFAULT 0,
  completed     INTEGER NOT NULL DEFAULT 0,
  completed_at  TEXT,
  updated_at    TEXT NOT NULL,
  UNIQUE (student_id, lesson_id)
);

CREATE INDEX IF NOT EXISTS idx_clp_student
  ON course_lesson_progress(student_id);

CREATE TABLE IF NOT EXISTS case_progress (
  id               TEXT PRIMARY KEY,
  student_id       TEXT NOT NULL,
  case_id          TEXT NOT NULL,
  current_step     INTEGER NOT NULL DEFAULT 1,
  completed_steps  TEXT NOT NULL DEFAULT '[]', -- JSON 数字数组
  interactions_json TEXT NOT NULL DEFAULT '{}',
  quiz_score       TEXT,                        -- 如 "3/5"
  status           TEXT NOT NULL DEFAULT 'in_progress', -- in_progress | done
  updated_at       TEXT NOT NULL,
  UNIQUE (student_id, case_id)
);

CREATE INDEX IF NOT EXISTS idx_cp_student
  ON case_progress(student_id);

-- DOWN
DROP INDEX IF EXISTS idx_cp_student;
DROP TABLE IF EXISTS case_progress;
DROP INDEX IF EXISTS idx_clp_student;
DROP TABLE IF EXISTS course_lesson_progress;
DROP INDEX IF EXISTS idx_case_steps_case;
DROP TABLE IF EXISTS case_steps;
DROP INDEX IF EXISTS idx_teaching_cases_status;
DROP TABLE IF EXISTS teaching_cases;
DROP INDEX IF EXISTS idx_library_manuals_course;
DROP TABLE IF EXISTS library_manuals;
DROP INDEX IF EXISTS idx_library_lessons_course;
DROP TABLE IF EXISTS library_lessons;
DROP INDEX IF EXISTS idx_library_courses_status;
DROP TABLE IF EXISTS library_courses;
