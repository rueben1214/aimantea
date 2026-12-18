-- UP
-- 098_course_class_assignments.sql
-- 课程中心资源（视频课程 / 项目案例）推送给教学班。
-- 学生访问权由 course_class_assignments + class_students 共同判定：
-- 入班自动获得权限，移出班级自动失去权限，无需为每个学生复制资源。

CREATE TABLE IF NOT EXISTS course_class_assignments (
  id            TEXT PRIMARY KEY,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('course', 'case')),
  resource_id   TEXT NOT NULL,
  class_id      TEXT NOT NULL,
  assigned_by   TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cca_resource_class
  ON course_class_assignments(resource_type, resource_id, class_id);

CREATE INDEX IF NOT EXISTS idx_cca_class
  ON course_class_assignments(class_id, resource_type);

CREATE INDEX IF NOT EXISTS idx_cca_resource
  ON course_class_assignments(resource_type, resource_id);

-- DOWN
DROP INDEX IF EXISTS idx_cca_resource;
DROP INDEX IF EXISTS idx_cca_class;
DROP INDEX IF EXISTS uq_cca_resource_class;
DROP TABLE IF EXISTS course_class_assignments;
