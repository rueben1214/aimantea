-- UP
-- 098_teacher_menu_permissions.sql
-- 教师端左侧功能模块授权（方案 A）：
-- 按教师账号限制可见/可用的左侧菜单模块。无记录 = 默认拥有全部模块；
-- 有记录时只允许 menu_keys（JSON 字符串数组）里的模块。
CREATE TABLE IF NOT EXISTS teacher_menu_permissions (
  user_id     TEXT PRIMARY KEY,
  menu_keys   TEXT NOT NULL DEFAULT '[]',
  updated_by  TEXT,
  updated_at  TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- DOWN
DROP TABLE IF EXISTS teacher_menu_permissions;
