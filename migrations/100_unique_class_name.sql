-- 班级名称全局唯一（忽略首尾空格与大小写）。
-- 创建/重命名前服务层也会先做友好校验；唯一索引用于兜底并发写入。

CREATE UNIQUE INDEX IF NOT EXISTS idx_classes_name_unique
  ON classes (LOWER(TRIM(name)));

-- DOWN
DROP INDEX IF EXISTS idx_classes_name_unique;
