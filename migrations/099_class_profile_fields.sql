-- 班级基础档案：年级、学期、学科与班级类型。
-- 这些字段用于教师端班级详情/班级卡片展示，允许为空以兼容历史班级。

ALTER TABLE classes ADD COLUMN grade TEXT;
ALTER TABLE classes ADD COLUMN semester TEXT;
ALTER TABLE classes ADD COLUMN subject TEXT;
ALTER TABLE classes ADD COLUMN class_type TEXT;

-- DOWN
ALTER TABLE classes DROP COLUMN class_type;
ALTER TABLE classes DROP COLUMN subject;
ALTER TABLE classes DROP COLUMN semester;
ALTER TABLE classes DROP COLUMN grade;
