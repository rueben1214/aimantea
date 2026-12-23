-- UP
-- 101_account_permission_groups.sql
-- 权限管理 2.0：账号级界面权限支持教师 + 学生，并支持权限分组。
-- - menu_permission_groups：教师/学生权限分组，分组自带默认权限（default_allowed）与模板标识；
-- - account_group_members：账号 -> 分组（一个账号同一时间只属于一个分组）；
-- - account_menu_permissions：账号个人权限覆盖（有记录则以个人为准，否则继承分组默认，再否则全开）；
-- - 把旧 teacher_menu_permissions 的记录迁入统一的 account_menu_permissions。
CREATE TABLE IF NOT EXISTS menu_permission_groups (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  subject_type    TEXT NOT NULL CHECK (subject_type IN ('teacher', 'student')),
  default_allowed TEXT NOT NULL DEFAULT '[]',
  template_key    TEXT,
  created_by      TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_mpg_subject_name
  ON menu_permission_groups (subject_type, LOWER(TRIM(name)));

CREATE TABLE IF NOT EXISTS account_group_members (
  subject_type TEXT NOT NULL CHECK (subject_type IN ('teacher', 'student')),
  subject_id   TEXT NOT NULL,
  group_id     TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  PRIMARY KEY (subject_type, subject_id),
  FOREIGN KEY (group_id) REFERENCES menu_permission_groups(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_agm_group ON account_group_members (group_id);

CREATE TABLE IF NOT EXISTS account_menu_permissions (
  subject_type TEXT NOT NULL CHECK (subject_type IN ('teacher', 'student')),
  subject_id   TEXT NOT NULL,
  menu_keys    TEXT NOT NULL DEFAULT '[]',
  template_key TEXT,
  updated_by   TEXT,
  updated_at   TEXT NOT NULL,
  PRIMARY KEY (subject_type, subject_id)
);

INSERT OR IGNORE INTO account_menu_permissions
  (subject_type, subject_id, menu_keys, template_key, updated_by, updated_at)
SELECT 'teacher', user_id, menu_keys, NULL, updated_by, updated_at
  FROM teacher_menu_permissions;

-- DOWN
DROP TABLE IF EXISTS account_menu_permissions;
DROP INDEX IF EXISTS idx_agm_group;
DROP TABLE IF EXISTS account_group_members;
DROP INDEX IF EXISTS idx_mpg_subject_name;
DROP TABLE IF EXISTS menu_permission_groups;
