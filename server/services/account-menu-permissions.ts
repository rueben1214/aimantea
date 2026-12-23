/**
 * 账号级界面权限（方案 A 2.0：权限分组 + 教师 / 学生通用）
 *
 * 生效规则（优先级从高到低）：
 *   1. 账号个人单独保存的权限（account_menu_permissions）
 *   2. 所属分组的默认权限（menu_permission_groups.default_allowed）
 *   3. 全局默认：全部开放
 * 管理员账号固定全部模块，不参与限制，也不属于任何分组。
 */
import { kernelContainer } from '../../packages/core/kernel/index.js';

export type SubjectType = 'teacher' | 'student';

export const SUBJECT_TYPES: SubjectType[] = ['teacher', 'student'];

export interface MenuKeyDef {
  key: string;
  label: string;
  desc: string;
}

export const TEACHER_MENU_DEFS: MenuKeyDef[] = [
  { key: 'teach', label: '课程教学', desc: '教学工作台总览、待复核作品与快捷入口' },
  { key: 'resource', label: '课程资源', desc: '课程中心：视频课程、项目案例与课程资源' },
  { key: 'my_class', label: '我的班级', desc: '查看和管理自己名下的教学班' },
  { key: 'prepare', label: '开课备课', desc: '开课备课：课程管理、教案与学案编辑' },
  { key: 'lab', label: '实训工具', desc: '实训工具：机房与实训相关工具' },
  { key: 'assessment', label: '测评中心', desc: '测评中心：试卷、考试与题库' },
  { key: 'homework', label: '作业批改', desc: '作业批改中心：批改与复核学生作业' },
  { key: 'analytics', label: '学情分析', desc: '学生学情分析：成绩、考勤与分布' },
  { key: 'points', label: '我的积分', desc: '我的积分与奖励记录' },
];

export const STUDENT_MENU_DEFS: MenuKeyDef[] = [
  { key: 'learn', label: '学习中心', desc: '课程中心：视频课程与项目案例（仅本班被推送内容）' },
  { key: 'assignments', label: '我的作业', desc: '待办作业、提交与批改结果' },
  { key: 'assessments', label: '我的测评', desc: '测试 / 考试 / 问卷与成绩' },
  { key: 'classroom', label: '课堂互动', desc: '进入课节学习、课堂互动与签到' },
  { key: 'reports', label: '学情报告', desc: '成绩走势、学习进度与成长档案' },
  { key: 'resources', label: '资源库', desc: '系统资源库：课件、素材与教学资源' },
];

export const MENU_DEFS: Record<SubjectType, MenuKeyDef[]> = {
  teacher: TEACHER_MENU_DEFS,
  student: STUDENT_MENU_DEFS,
};

export const TEACHER_MENU_KEYS = TEACHER_MENU_DEFS.map((m) => m.key);
export const STUDENT_MENU_KEYS = STUDENT_MENU_DEFS.map((m) => m.key);

export const ALL_KEYS: Record<SubjectType, string[]> = {
  teacher: TEACHER_MENU_KEYS,
  student: STUDENT_MENU_KEYS,
};

export interface PermissionTemplate {
  key: string;
  name: string;
  keys: string[];
}

export const TEMPLATES: Record<SubjectType, PermissionTemplate[]> = {
  teacher: [
    { key: 'all', name: '全部开放', keys: [...TEACHER_MENU_KEYS] },
    {
      key: 'teaching_resource',
      name: '课堂与资源',
      keys: ['teach', 'resource', 'my_class', 'prepare', 'homework'],
    },
    { key: 'resource_only', name: '仅课程资源', keys: ['resource'] },
    { key: 'assessment_homework', name: '测评与作业', keys: ['assessment', 'homework', 'my_class'] },
  ],
  student: [
    { key: 'all', name: '全部开放', keys: [...STUDENT_MENU_KEYS] },
    { key: 'learn_homework', name: '学习中心与作业', keys: ['learn', 'assignments'] },
    { key: 'learn_only', name: '仅学习中心', keys: ['learn'] },
    { key: 'assessment_only', name: '仅测评', keys: ['assessments'] },
  ],
};

export function isSubjectType(value: unknown): value is SubjectType {
  return value === 'teacher' || value === 'student';
}

export function isAdminRole(role: unknown): boolean {
  return role === 'administrator' || role === 'admin';
}

export function normalizeKeys(subjectType: SubjectType, raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const allowedSet = new Set(ALL_KEYS[subjectType]);
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && allowedSet.has(item)) seen.add(item);
  }
  return ALL_KEYS[subjectType].filter((k) => seen.has(k));
}

export function templateByKey(subjectType: SubjectType, key: unknown): PermissionTemplate | undefined {
  if (typeof key !== 'string') return undefined;
  return TEMPLATES[subjectType].find((t) => t.key === key);
}

/** 由任意一组模块键反查匹配的内置模板名；没有一个完全一致时返回「自定义」 */
export function templateNameForKeys(subjectType: SubjectType, keys: string[]): string {
  const set = new Set(keys);
  const match = TEMPLATES[subjectType].find(
    (t) => t.keys.length === set.size && t.keys.every((k) => set.has(k)),
  );
  return match?.name || '自定义';
}

/** 由任意一组模块键反查匹配的内置模板 key；自定义组合返回 null */
export function templateKeyForAllowed(subjectType: SubjectType, keys: string[]): string | null {
  const set = new Set(keys);
  const match = TEMPLATES[subjectType].find(
    (t) => t.keys.length === set.size && t.keys.every((k) => set.has(k)),
  );
  return match?.key || null;
}

function db() {
  return kernelContainer.db;
}

export interface GroupRow {
  id: string;
  name: string;
  subject_type: SubjectType;
  default_allowed: string;
  template_key: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PersonalRow {
  subject_type: SubjectType;
  subject_id: string;
  menu_keys: string;
  template_key: string | null;
  updated_by: string | null;
  updated_at: string;
}

export function getGroupRow(id: string): GroupRow | undefined {
  return db()
    .prepare('SELECT * FROM menu_permission_groups WHERE id = ?')
    .get(id) as GroupRow | undefined;
}

export function getPersonalRow(subjectType: SubjectType, subjectId: string): PersonalRow | undefined {
  return db()
    .prepare('SELECT * FROM account_menu_permissions WHERE subject_type = ? AND subject_id = ?')
    .get(subjectType, subjectId) as PersonalRow | undefined;
}

export function getMembership(
  subjectType: SubjectType,
  subjectId: string,
): { group_id: string; created_at: string } | undefined {
  return db()
    .prepare('SELECT group_id, created_at FROM account_group_members WHERE subject_type = ? AND subject_id = ?')
    .get(subjectType, subjectId) as { group_id: string; created_at: string } | undefined;
}

export function parseGroupAllowed(row: GroupRow): string[] {
  try {
    return normalizeKeys(row.subject_type, JSON.parse(row.default_allowed || '[]'));
  } catch {
    return [];
  }
}

export function parsePersonalAllowed(row: PersonalRow): string[] {
  try {
    return normalizeKeys(row.subject_type, JSON.parse(row.menu_keys || '[]'));
  } catch {
    return [];
  }
}

export interface EffectivePermission {
  subjectType: SubjectType;
  allowed: string[];
  source: 'personal' | 'group' | 'default';
  hasOverride: boolean;
  personalTemplateKey: string | null;
  groupId: string | null;
  groupName: string | null;
  groupTemplateKey: string | null;
  groupDefaultAllowed: string[] | null;
}

/** 计算某账号当前生效的模块集合 */
export function getEffectivePermission(subjectType: SubjectType, subjectId: string): EffectivePermission {
  const personal = getPersonalRow(subjectType, subjectId);
  const membership = getMembership(subjectType, subjectId);
  const group = membership ? getGroupRow(membership.group_id) : undefined;
  const groupDefaultAllowed = group ? parseGroupAllowed(group) : null;

  if (personal) {
    return {
      subjectType,
      allowed: parsePersonalAllowed(personal),
      source: 'personal',
      hasOverride: true,
      personalTemplateKey: personal.template_key,
      groupId: group?.id ?? null,
      groupName: group?.name ?? null,
      groupTemplateKey: group?.template_key ?? null,
      groupDefaultAllowed,
    };
  }

  if (group && groupDefaultAllowed) {
    return {
      subjectType,
      allowed: groupDefaultAllowed,
      source: 'group',
      hasOverride: false,
      personalTemplateKey: null,
      groupId: group.id,
      groupName: group.name,
      groupTemplateKey: group.template_key,
      groupDefaultAllowed,
    };
  }

  return {
    subjectType,
    allowed: [...ALL_KEYS[subjectType]],
    source: 'default',
    hasOverride: false,
    personalTemplateKey: null,
    groupId: null,
    groupName: null,
    groupTemplateKey: null,
    groupDefaultAllowed: null,
  };
}

export interface AccountRow {
  id: string;
  username: string;
  name: string;
  role?: string;
  status?: string;
}

export function teacherExists(id: string): AccountRow | undefined {
  return db()
    .prepare('SELECT id, username, name, role, status FROM users WHERE id = ? AND role IN (\'teacher\', \'administrator\')')
    .get(id) as AccountRow | undefined;
}

export function studentExists(id: string): AccountRow | undefined {
  return db()
    .prepare('SELECT id, COALESCE(student_number, \'\') AS username, name FROM students WHERE id = ?')
    .get(id) as AccountRow | undefined;
}

export function getAccountRow(subjectType: SubjectType, id: string): AccountRow | undefined {
  return subjectType === 'teacher' ? teacherExists(id) : studentExists(id);
}

export function listAdminAccounts(): AccountRow[] {
  return db()
    .prepare(
      "SELECT id, username, name, role, status FROM users WHERE role IN ('administrator', 'admin') ORDER BY created_at ASC, username ASC",
    )
    .all() as AccountRow[];
}

export function listTeacherAccounts(): AccountRow[] {
  return db()
    .prepare(
      "SELECT id, username, name, role, status FROM users WHERE role = 'teacher' ORDER BY created_at ASC, username ASC",
    )
    .all() as AccountRow[];
}

export function listStudentAccounts(): AccountRow[] {
  return db()
    .prepare(
      "SELECT id, COALESCE(student_number, '') AS username, name FROM students ORDER BY created_at ASC, COALESCE(student_number, ''), name ASC",
    )
    .all() as AccountRow[];
}

/** 会话里的学生标识（可能是 students.id、学号或旧 session.userId）解析为 students.id */
export function resolveStudentIdFromSession(session: unknown): string {
  const s = session as { userId?: string; studentId?: string } | null | undefined;
  const raw = s?.studentId || s?.userId || '';
  if (!raw) return '';
  const row = db()
    .prepare('SELECT id FROM students WHERE id = ? OR student_number = ? LIMIT 1')
    .get(raw, raw) as { id: string } | undefined;
  return row?.id || raw;
}
