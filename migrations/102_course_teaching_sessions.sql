-- UP
-- 102_course_teaching_sessions.sql
-- 教师按班授课：记录每个「班级 × 课程/案例」的当前课时，以及每一次实际上课记录。
-- 与 course_class_assignments 解耦：移出推送只移除学生访问权，不删除教师授课台账。

CREATE TABLE IF NOT EXISTS course_teaching_state (
  id                    TEXT PRIMARY KEY,
  assignment_id         TEXT,
  class_id              TEXT NOT NULL,
  resource_type         TEXT NOT NULL CHECK (resource_type IN ('course', 'case')),
  resource_id           TEXT NOT NULL,
  current_order         INTEGER NOT NULL DEFAULT 1,
  completed_orders_json TEXT NOT NULL DEFAULT '[]',
  status                TEXT NOT NULL DEFAULT 'not_started'
                        CHECK (status IN ('not_started', 'in_progress', 'in_session', 'completed')),
  active_session_id     TEXT,
  last_started_at       TEXT,
  last_taught_at        TEXT,
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL,
  FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cts_class_resource
  ON course_teaching_state(class_id, resource_type, resource_id);

CREATE INDEX IF NOT EXISTS idx_cts_assignment
  ON course_teaching_state(assignment_id);

CREATE INDEX IF NOT EXISTS idx_cts_active_session
  ON course_teaching_state(active_session_id);

CREATE TABLE IF NOT EXISTS course_teaching_sessions (
  id                    TEXT PRIMARY KEY,
  state_id              TEXT NOT NULL,
  assignment_id         TEXT,
  class_id              TEXT NOT NULL,
  resource_type         TEXT NOT NULL CHECK (resource_type IN ('course', 'case')),
  resource_id           TEXT NOT NULL,
  teacher_id            TEXT,
  start_order           INTEGER NOT NULL DEFAULT 1,
  current_order         INTEGER NOT NULL DEFAULT 1,
  end_order             INTEGER,
  completed_orders_json TEXT NOT NULL DEFAULT '[]',
  note                  TEXT,
  started_at            TEXT NOT NULL,
  ended_at              TEXT,
  duration_sec          INTEGER,
  status                TEXT NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'ended', 'interrupted')),
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL,
  FOREIGN KEY (state_id) REFERENCES course_teaching_state(id) ON DELETE CASCADE,
  FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ctsn_state_time
  ON course_teaching_sessions(state_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_ctsn_class_resource
  ON course_teaching_sessions(class_id, resource_type, resource_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_ctsn_teacher
  ON course_teaching_sessions(teacher_id, started_at DESC);

-- DOWN
DROP INDEX IF EXISTS idx_ctsn_teacher;
DROP INDEX IF EXISTS idx_ctsn_class_resource;
DROP INDEX IF EXISTS idx_ctsn_state_time;
DROP TABLE IF EXISTS course_teaching_sessions;

DROP INDEX IF EXISTS idx_cts_active_session;
DROP INDEX IF EXISTS idx_cts_assignment;
DROP INDEX IF EXISTS uq_cts_class_resource;
DROP TABLE IF EXISTS course_teaching_state;
