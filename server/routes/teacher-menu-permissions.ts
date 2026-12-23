/**
 * 账号级界面权限（方案 A 2.0：权限分组 + 教师 / 学生通用）
 *
 * - 管理员在「权限管理」页按「教师 / 学生」分组管理账号；
 * - 分组自带默认权限模板，成员默认继承；个人可单独保存覆盖，重置后回到继承；
 * - 无个人记录且无分组 = 默认全部开放（保持旧行为）；
 * - 管理员账号固定拥有全部模块，不可受限，也不属于任何分组；
 * - `/api/teacher-menu-permissions/me` 供前端（教师端侧边栏 / 学生端）读取生效权限；
 * - 后端对可明确归属的模块接口（课程中心 / 测评 / 课堂）做兜底拦截。
 */
import type { NextFunction, Request, Response } from 'express';
import type { ServerContext } from '../context.js';
import { getCookieToken, getValidSession, requireAuth } from '../middleware/auth.js';
import { resolveSessionRole } from '../services/session-role.js';
import { kernelContainer } from '../../packages/core/kernel/index.js';
import { hashPassword } from '../../packages/core/db/index.js';
import { randomId } from '../utils/id.js';
import { sendSafeError } from '../utils/error-handler.js';
import {
  ALL_KEYS,
  MENU_DEFS,
  SUBJECT_TYPES,
  TEACHER_MENU_KEYS,
  TEMPLATES,
  getAccountRow,
  getEffectivePermission,
  getGroupRow,
  getMembership,
  getPersonalRow,
  isAdminRole,
  isSubjectType,
  listAdminAccounts,
  listStudentAccounts,
  listTeacherAccounts,
  normalizeKeys,
  parseGroupAllowed,
  resolveStudentIdFromSession,
  templateByKey,
  templateKeyForAllowed,
  templateNameForKeys,
  type AccountRow,
  type GroupRow,
  type SubjectType,
} from '../services/account-menu-permissions.js';

export const MENU_KEYS = TEACHER_MENU_KEYS as readonly string[];
export type MenuKey = string;

function db() {
  return kernelContainer.db;
}

function sessionOf(req: Request): { userId?: string; studentId?: string; role?: string } | undefined {
  return (req as unknown as { session?: { userId?: string; studentId?: string; role?: string } }).session;
}

function operatorIdOf(req: Request): string | null {
  const s = sessionOf(req);
  return s?.userId ? String(s.userId) : null;
}

function nowIso(): string {
  return new Date().toISOString();
}

function accountJson(type: SubjectType, row: AccountRow) {
  const eff = getEffectivePermission(type, row.id);
  let templateName: string;
  if (eff.hasOverride) {
    templateName =
      templateByKey(type, eff.personalTemplateKey ?? '')?.name || templateNameForKeys(type, eff.allowed);
  } else if (eff.source === 'group') {
    templateName =
      templateByKey(type, eff.groupTemplateKey ?? '')?.name || templateNameForKeys(type, eff.allowed);
  } else {
    templateName = templateNameForKeys(type, eff.allowed);
  }
  return {
    subjectType: type,
    id: row.id,
    name: row.name || row.username,
    username: row.username,
    status: row.status ?? null,
    groupId: eff.groupId,
    groupName: eff.groupName,
    hasOverride: eff.hasOverride,
    overrideKeys: eff.hasOverride ? eff.allowed : null,
    overrideTemplateKey: eff.personalTemplateKey,
    allowed: eff.allowed,
    source: eff.source,
    templateKey: eff.source === 'group' ? eff.groupTemplateKey : eff.personalTemplateKey,
    templateName,
  };
}

function countOfKeys(type: SubjectType): number {
  return ALL_KEYS[type].length;
}

function groupJson(row: {
  id: string;
  name: string;
  subject_type: SubjectType;
  default_allowed: string;
  template_key: string | null;
  created_at?: string;
  updated_at?: string;
}) {
  const keys = parseGroupAllowed(row as GroupRow);
  const tpl = templateByKey(row.subject_type, row.template_key ?? '');
  return {
    id: row.id,
    name: row.name,
    subjectType: row.subject_type,
    templateKey: row.template_key,
    templateName: tpl?.name || templateNameForKeys(row.subject_type, keys),
    defaultAllowed: keys,
    total: countOfKeys(row.subject_type),
  };
}

function validateNewAccount(body: Record<string, unknown>): { ok: true; value: {
  subjectType: SubjectType;
  name: string;
  username: string;
  password: string;
  groupId: string | null;
  templateKey: string | null;
} } | { ok: false; error: string } {
  const subjectType = body.subjectType;
  if (!isSubjectType(subjectType)) return { ok: false, error: '身份只能是教师或学生' };

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) return { ok: false, error: '请输入姓名' };
  if (name.length > 40) return { ok: false, error: '姓名不能超过 40 个字符' };

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const userRe = subjectType === 'teacher' ? /^[a-zA-Z0-9_.-]{3,32}$/ : /^[a-zA-Z0-9_.-]{2,32}$/;
  if (!userRe.test(username)) {
    return {
      ok: false,
      error:
        subjectType === 'teacher'
          ? '登录账号需为 3–32 位字母、数字、下划线、点或短横线'
          : '学号/登录账号需为 2–32 位字母、数字、下划线、点或短横线',
    };
  }

  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length < 6 || password.length > 64) {
    return { ok: false, error: '初始密码长度需为 6–64 位' };
  }

  let groupId: string | null = null;
  if (typeof body.groupId === 'string' && body.groupId.trim()) {
    const group = getGroupRow(body.groupId.trim());
    if (!group) return { ok: false, error: '所选分组不存在' };
    if (group.subject_type !== subjectType) {
      return { ok: false, error: subjectType === 'teacher' ? '教师账号只能加入教师分组' : '学生账号只能加入学生分组' };
    }
    groupId = group.id;
  }

  let templateKey: string | null = null;
  if (typeof body.templateKey === 'string' && body.templateKey.trim() && body.templateKey !== 'inherit') {
    const tpl = templateByKey(subjectType, body.templateKey.trim());
    if (!tpl) return { ok: false, error: '初始权限模板不存在' };
    templateKey = tpl.key;
  }

  return { ok: true, value: { subjectType, name, username, password, groupId, templateKey } };
}

export function registerTeacherMenuPermissionsRoutes(ctx: ServerContext) {
  const { app } = ctx;

  // ── 当前登录账号的生效权限（教师 / 管理员 / 学生） ──────────────
  app.get('/api/teacher-menu-permissions/me', requireAuth(), (req, res) => {
    try {
      const session = sessionOf(req);
      const role = resolveSessionRole(session);
      if (role === 'administrator') {
        return res.json({
          success: true,
          role: 'administrator',
          subjectType: 'teacher',
          isAdmin: true,
          applicable: true,
          allowed: [...TEACHER_MENU_KEYS],
          source: 'default',
          hasOverride: false,
          groupId: null,
        });
      }
      if (role === 'teacher' && session?.userId) {
        const eff = getEffectivePermission('teacher', String(session.userId));
        return res.json({
          success: true,
          role: 'teacher',
          subjectType: 'teacher',
          isAdmin: false,
          applicable: true,
          ...eff,
        });
      }
      if (role === 'student') {
        const studentId = resolveStudentIdFromSession(session);
        if (!studentId) {
          return res.json({
            success: true,
            role: 'student',
            subjectType: 'student',
            isAdmin: false,
            applicable: false,
            allowed: [...ALL_KEYS.student],
            source: 'default',
            hasOverride: false,
            groupId: null,
          });
        }
        const eff = getEffectivePermission('student', studentId);
        return res.json({
          success: true,
          role: 'student',
          subjectType: 'student',
          studentId,
          isAdmin: false,
          applicable: true,
          ...eff,
        });
      }
      return res.json({
        success: true,
        role: role || 'unknown',
        isAdmin: false,
        applicable: false,
        allowed: [...TEACHER_MENU_KEYS],
        source: 'default',
        hasOverride: false,
        groupId: null,
      });
    } catch (error) {
      return sendSafeError(res, error, 500, '读取菜单权限失败');
    }
  });

  // ── 管理员总览：分组、账号、未分组、模板 ────────────────────────
  app.get('/api/teacher-menu-permissions/overview', requireAuth('administrator'), (_req, res) => {
    try {
      const groups = db()
        .prepare('SELECT * FROM menu_permission_groups ORDER BY subject_type ASC, created_at ASC, name ASC')
        .all() as Array<{
        id: string;
        name: string;
        subject_type: SubjectType;
        default_allowed: string;
        template_key: string | null;
        created_at: string;
        updated_at: string;
      }>;

      const teacherAccounts = listTeacherAccounts();
      const studentAccounts = listStudentAccounts();

      const memberIds = new Set<string>();
      const membersByGroup = new Map<string, ReturnType<typeof accountJson>[]>();
      for (const type of SUBJECT_TYPES) {
        const rows = type === 'teacher' ? teacherAccounts : studentAccounts;
        for (const row of rows) {
          const m = getMembership(type, row.id);
          if (!m) continue;
          memberIds.add(`${type}:${row.id}`);
          const list = membersByGroup.get(m.group_id) || [];
          list.push(accountJson(type, row));
          membersByGroup.set(m.group_id, list);
        }
      }

      const groupsOut = groups.map((g) => ({
        ...groupJson(g),
        members: (membersByGroup.get(g.id) || []).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN')),
      }));

      const ungrouped = {
        teacher: teacherAccounts.filter((r) => !memberIds.has(`teacher:${r.id}`)).map((r) => accountJson('teacher', r)),
        student: studentAccounts.filter((r) => !memberIds.has(`student:${r.id}`)).map((r) => accountJson('student', r)),
      };

      return res.json({
        success: true,
        templates: TEMPLATES,
        menuDefs: MENU_DEFS,
        allKeys: ALL_KEYS,
        admins: listAdminAccounts().map((a) => ({ id: a.id, name: a.name || a.username, username: a.username })),
        groups: groupsOut,
        ungrouped,
      });
    } catch (error) {
      return sendSafeError(res, error, 500, '读取权限管理总览失败');
    }
  });

  // ── 旧接口兼容：列出教师账号及生效权限 ─────────────────────────
  app.get('/api/teacher-menu-permissions/accounts', requireAuth('administrator'), (_req, res) => {
    try {
      const rows = db()
        .prepare(
          `SELECT id, username, name, role, status FROM users
           WHERE role IN ('teacher', 'administrator') ORDER BY created_at ASC, username ASC`,
        )
        .all() as Array<{ id: string; username: string; name: string; role: string; status: string }>;
      const accounts = rows.map((u) => {
        const isAdmin = isAdminRole(u.role);
        return {
          userId: u.id,
          username: u.username,
          name: u.name || u.username,
          role: u.role,
          status: u.status,
          isAdmin,
          restricted: !isAdmin && getEffectivePermission('teacher', u.id).allowed.length < TEACHER_MENU_KEYS.length,
          allowed: isAdmin ? [...TEACHER_MENU_KEYS] : getEffectivePermission('teacher', u.id).allowed,
        };
      });
      return res.json({ success: true, accounts });
    } catch (error) {
      return sendSafeError(res, error, 500, '读取账号权限列表失败');
    }
  });

  // ── 分组：新建 ────────────────────────────────────────────────
  app.post('/api/teacher-menu-permissions/groups', requireAuth('administrator'), (req, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const subjectType = body.subjectType;
      if (!isSubjectType(subjectType)) return res.status(400).json({ success: false, error: '成员身份只能是教师或学生' });
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name) return res.status(400).json({ success: false, error: '请输入分组名称' });
      if (name.length > 30) return res.status(400).json({ success: false, error: '分组名称不能超过 30 个字符' });

      // 默认权限：优先接受逐项勾选的 defaultAllowed 数组；兼容旧 templateKey
      let allowedKeys: string[];
      let templateKey: string | null;
      if (Array.isArray(body.defaultAllowed)) {
        allowedKeys = normalizeKeys(subjectType, body.defaultAllowed);
        templateKey = templateKeyForAllowed(subjectType, allowedKeys);
      } else {
        const tpl = templateByKey(subjectType, body.templateKey ?? 'all');
        if (!tpl) return res.status(400).json({ success: false, error: '默认权限模板不存在' });
        allowedKeys = [...tpl.keys];
        templateKey = tpl.key;
      }

      const dup = db()
        .prepare(
          'SELECT id FROM menu_permission_groups WHERE subject_type = ? AND LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1',
        )
        .get(subjectType, name) as { id: string } | undefined;
      if (dup) return res.status(409).json({ success: false, error: '同身份下已存在同名分组' });

      const id = randomId('mpg_');
      const now = nowIso();
      db()
        .prepare(
          `INSERT INTO menu_permission_groups (id, name, subject_type, default_allowed, template_key, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(id, name, subjectType, JSON.stringify(allowedKeys), templateKey, operatorIdOf(req), now, now);

      const row = getGroupRow(id)!;
      return res.json({ success: true, group: { ...groupJson(row), members: [] } });
    } catch (error) {
      return sendSafeError(res, error, 500, '新建分组失败');
    }
  });

  // ── 分组：修改名称 / 默认模板 ──────────────────────────────────
  app.put('/api/teacher-menu-permissions/groups/:id', requireAuth('administrator'), (req, res) => {
    try {
      const group = getGroupRow(String(req.params.id || ''));
      if (!group) return res.status(404).json({ success: false, error: '分组不存在' });

      const body = (req.body || {}) as Record<string, unknown>;
      let name = group.name;
      if (typeof body.name === 'string' && body.name.trim()) {
        name = body.name.trim();
        if (name.length > 30) return res.status(400).json({ success: false, error: '分组名称不能超过 30 个字符' });
        const dup = db()
          .prepare(
            `SELECT id FROM menu_permission_groups
              WHERE subject_type = ? AND LOWER(TRIM(name)) = LOWER(TRIM(?)) AND id <> ? LIMIT 1`,
          )
          .get(group.subject_type, name, group.id) as { id: string } | undefined;
        if (dup) return res.status(409).json({ success: false, error: '同身份下已存在同名分组' });
      }

      let defaultAllowed = group.default_allowed;
      let templateKey = group.template_key;
      if (Array.isArray(body.defaultAllowed)) {
        const keys = normalizeKeys(group.subject_type, body.defaultAllowed);
        defaultAllowed = JSON.stringify(keys);
        templateKey = templateKeyForAllowed(group.subject_type, keys);
      } else if (body.templateKey !== undefined && body.templateKey !== null && body.templateKey !== '') {
        const tpl = templateByKey(group.subject_type, body.templateKey);
        if (!tpl) return res.status(400).json({ success: false, error: '默认权限模板不存在' });
        defaultAllowed = JSON.stringify(tpl.keys);
        templateKey = tpl.key;
      }

      db()
        .prepare(
          'UPDATE menu_permission_groups SET name = ?, default_allowed = ?, template_key = ?, updated_at = ? WHERE id = ?',
        )
        .run(name, defaultAllowed, templateKey, nowIso(), group.id);

      return res.json({ success: true, group: groupJson(getGroupRow(group.id)!) });
    } catch (error) {
      return sendSafeError(res, error, 500, '保存分组设置失败');
    }
  });

  // ── 分组：删除（成员回到未分组，不删除账号） ────────────────────
  app.delete('/api/teacher-menu-permissions/groups/:id', requireAuth('administrator'), (req, res) => {
    try {
      const group = getGroupRow(String(req.params.id || ''));
      if (!group) return res.status(404).json({ success: false, error: '分组不存在' });
      const tx = db().transaction(() => {
        db().prepare('DELETE FROM account_group_members WHERE group_id = ?').run(group.id);
        db().prepare('DELETE FROM menu_permission_groups WHERE id = ?').run(group.id);
      });
      tx();
      return res.json({ success: true, removedGroupId: group.id });
    } catch (error) {
      return sendSafeError(res, error, 500, '删除分组失败');
    }
  });

  // ── 分组：加入成员（已有账号；一个账号只属于一个分组） ──────────
  app.post('/api/teacher-menu-permissions/groups/:id/members', requireAuth('administrator'), (req, res) => {
    try {
      const group = getGroupRow(String(req.params.id || ''));
      if (!group) return res.status(404).json({ success: false, error: '分组不存在' });

      const body = (req.body || {}) as Record<string, unknown>;
      const subjectType = body.subjectType;
      if (!isSubjectType(subjectType) || subjectType !== group.subject_type) {
        return res
          .status(400)
          .json({ success: false, error: group.subject_type === 'teacher' ? '该分组只能加入教师账号' : '该分组只能加入学生账号' });
      }
      const subjectId = typeof body.subjectId === 'string' ? body.subjectId.trim() : '';
      if (!subjectId) return res.status(400).json({ success: false, error: '请选择要加入的账号' });

      const account = getAccountRow(subjectType, subjectId);
      if (!account) return res.status(404).json({ success: false, error: '账号不存在' });
      if (subjectType === 'teacher' && isAdminRole(account.role)) {
        return res.status(400).json({ success: false, error: '管理员账号固定拥有全部模块，无需加入分组' });
      }

      db()
        .prepare(
          `INSERT INTO account_group_members (subject_type, subject_id, group_id, created_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(subject_type, subject_id) DO UPDATE SET group_id = excluded.group_id`,
        )
        .run(subjectType, subjectId, group.id, nowIso());

      return res.json({ success: true, groupId: group.id, account: accountJson(subjectType, account) });
    } catch (error) {
      return sendSafeError(res, error, 500, '加入分组失败');
    }
  });

  // ── 分组：移出成员 ────────────────────────────────────────────
  app.delete(
    '/api/teacher-menu-permissions/groups/:id/members/:subjectType/:subjectId',
    requireAuth('administrator'),
    (req, res) => {
      try {
        const group = getGroupRow(String(req.params.id || ''));
        if (!group) return res.status(404).json({ success: false, error: '分组不存在' });
        const subjectType = String(req.params.subjectType || '');
        if (!isSubjectType(subjectType)) return res.status(400).json({ success: false, error: '身份参数错误' });
        db()
          .prepare('DELETE FROM account_group_members WHERE subject_type = ? AND subject_id = ? AND group_id = ?')
          .run(subjectType, String(req.params.subjectId || ''), group.id);
        return res.json({ success: true });
      } catch (error) {
        return sendSafeError(res, error, 500, '移出分组失败');
      }
    },
  );

  // ── 手动添加教师 / 学生账号 ───────────────────────────────────
  app.post('/api/teacher-menu-permissions/accounts', requireAuth('administrator'), (req, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const parsed = validateNewAccount(body);
      if (!parsed.ok) return res.status(400).json({ success: false, error: parsed.error });
      const { subjectType, name, username, password, groupId, templateKey } = parsed.value;

      const operatorId = operatorIdOf(req);
      const now = nowIso();
      const passwordHash = hashPassword(password);

      let newId = '';
      if (subjectType === 'teacher') {
        const existing = db()
          .prepare('SELECT id FROM users WHERE lower(username) = lower(?) LIMIT 1')
          .get(username) as { id: string } | undefined;
        if (existing) return res.status(409).json({ success: false, error: '登录账号已存在，请换一个用户名' });
        newId = randomId('usr_');
        db()
          .prepare(
            `INSERT INTO users (id, username, password_hash, role, name, status, created_at, must_change_password, email)
             VALUES (?, ?, ?, 'teacher', ?, 'active', ?, 0, NULL)`,
          )
          .run(newId, username, passwordHash, name, Date.now());
      } else {
        const existing = db()
          .prepare('SELECT id FROM students WHERE lower(student_number) = lower(?) LIMIT 1')
          .get(username) as { id: string } | undefined;
        if (existing) return res.status(409).json({ success: false, error: '学号/登录账号已存在，请换一个' });
        newId = randomId('stu_');
        db()
          .prepare(
            'INSERT INTO students (id, student_number, name, email, password, gender, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          )
          .run(newId, username, name, '', passwordHash, null, Date.now());
      }

      if (groupId) {
        db()
          .prepare(
            `INSERT INTO account_group_members (subject_type, subject_id, group_id, created_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(subject_type, subject_id) DO UPDATE SET group_id = excluded.group_id`,
          )
          .run(subjectType, newId, groupId, now);
      }

      if (templateKey) {
        const tpl = templateByKey(subjectType, templateKey)!;
        db()
          .prepare(
            `INSERT INTO account_menu_permissions (subject_type, subject_id, menu_keys, template_key, updated_by, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(subject_type, subject_id) DO UPDATE SET
               menu_keys = excluded.menu_keys,
               template_key = excluded.template_key,
               updated_by = excluded.updated_by,
               updated_at = excluded.updated_at`,
          )
          .run(subjectType, newId, JSON.stringify(tpl.keys), tpl.key, operatorId, now);
      }

      const row = getAccountRow(subjectType, newId)!;
      return res.json({
        success: true,
        account: accountJson(subjectType, { ...row, name, username }),
      });
    } catch (error) {
      return sendSafeError(res, error, 500, '添加账号失败');
    }
  });

  // ── 保存 / 重置某账号的个人权限（覆盖分组模板） ────────────────
  app.put('/api/teacher-menu-permissions/accounts/:subjectType/:subjectId', requireAuth('administrator'), (req, res) => {
    try {
      const subjectTypeParam = String(req.params.subjectType || '');
      if (!isSubjectType(subjectTypeParam)) return res.status(400).json({ success: false, error: '身份参数错误' });
      const subjectType: SubjectType = subjectTypeParam;
      const subjectId = String(req.params.subjectId || '').trim();
      const account = getAccountRow(subjectType, subjectId);
      if (!account) return res.status(404).json({ success: false, error: '账号不存在' });
      if (subjectType === 'teacher' && isAdminRole(account.role)) {
        return res.status(400).json({ success: false, error: '管理员账号固定拥有全部模块，无需限制' });
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const operatorId = operatorIdOf(req);

      const reset = body.reset === true || body.templateKey === 'inherit';
      if (reset) {
        db()
          .prepare('DELETE FROM account_menu_permissions WHERE subject_type = ? AND subject_id = ?')
          .run(subjectType, subjectId);
        const eff = getEffectivePermission(subjectType, subjectId);
        return res.json({
          success: true,
          reset: true,
          allowed: eff.allowed,
          source: eff.source,
          hasOverride: false,
          templateKey: eff.groupTemplateKey,
          templateName:
            (eff.groupTemplateKey ? templateByKey(subjectType, eff.groupTemplateKey)?.name : '') ||
            templateNameForKeys(subjectType, eff.allowed),
        });
      }

      let allowed: string[];
      let templateKey: string | null = null;
      let templateName: string;
      if (typeof body.templateKey === 'string' && body.templateKey.trim()) {
        const tpl = templateByKey(subjectType, body.templateKey.trim());
        if (!tpl) return res.status(400).json({ success: false, error: '权限模板不存在' });
        allowed = [...tpl.keys];
        templateKey = tpl.key;
        templateName = tpl.name;
      } else if (Array.isArray(body.allowed)) {
        allowed = normalizeKeys(subjectType, body.allowed);
        templateName = templateNameForKeys(subjectType, allowed);
      } else {
        return res.status(400).json({ success: false, error: '缺少要保存的权限模块' });
      }

      const now = nowIso();
      db()
        .prepare(
          `INSERT INTO account_menu_permissions (subject_type, subject_id, menu_keys, template_key, updated_by, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(subject_type, subject_id) DO UPDATE SET
             menu_keys = excluded.menu_keys,
             template_key = excluded.template_key,
             updated_by = excluded.updated_by,
             updated_at = excluded.updated_at`,
        )
        .run(subjectType, subjectId, JSON.stringify(allowed), templateKey, operatorId, now);

      return res.json({
        success: true,
        allowed,
        source: 'personal',
        hasOverride: true,
        templateKey,
        templateName,
      });
    } catch (error) {
      return sendSafeError(res, error, 500, '保存账号权限失败');
    }
  });

  // ── 旧接口兼容：PUT /:userId（仅教师） ─────────────────────────
  app.put('/api/teacher-menu-permissions/:userId', requireAuth('administrator'), (req, res) => {
    try {
      const targetId = String(req.params.userId || '').trim();
      const target = db()
        .prepare('SELECT id, username, role FROM users WHERE id = ?')
        .get(targetId) as { id: string; username: string; role: string } | undefined;
      if (!target) return res.status(404).json({ success: false, error: '账号不存在' });
      if (isAdminRole(target.role)) {
        return res.status(400).json({ success: false, error: '管理员账号固定拥有全部模块，无需授权限制' });
      }

      const body = (req.body || {}) as Record<string, unknown>;
      if (body.reset === true) {
        db()
          .prepare("DELETE FROM account_menu_permissions WHERE subject_type = 'teacher' AND subject_id = ?")
          .run(targetId);
        return res.json({ success: true, allowed: getEffectivePermission('teacher', targetId).allowed });
      }
      const allowed = normalizeKeys('teacher', body.allowed);
      db()
        .prepare(
          `INSERT INTO account_menu_permissions (subject_type, subject_id, menu_keys, template_key, updated_by, updated_at)
           VALUES ('teacher', ?, ?, NULL, ?, ?)
           ON CONFLICT(subject_type, subject_id) DO UPDATE SET
             menu_keys = excluded.menu_keys,
             template_key = NULL,
             updated_by = excluded.updated_by,
             updated_at = excluded.updated_at`,
        )
        .run(targetId, JSON.stringify(allowed), operatorIdOf(req), nowIso());
      return res.json({ success: true, allowed });
    } catch (error) {
      return sendSafeError(res, error, 500, '保存账号权限失败');
    }
  });
}

/** 兼容旧导出：某教师账号当前生效的模块（含分组继承与个人覆盖） */
export function getAllowedMenuKeys(userId: string): string[] {
  return getEffectivePermission('teacher', userId).allowed;
}

/**
 * 后端模块接口兜底守卫：
 * - 教师：未开通「课程资源」/「测评中心」等归属模块时 403；
 * - 学生：未开通「学习中心 / 我的测评 / 课堂互动」时拦截对应接口；
 * - 管理员不受限制；无法判定归属的共用接口不拦截，避免误伤其他模块。
 */
export function teacherMenuPermissionGuard(req: Request, res: Response, next: NextFunction) {
  const urlPath = (req.path || req.url || '').split('?')[0];

  const token = getCookieToken(req);
  if (!token) return next(); // 交给后续认证中间件返回 401
  const session = getValidSession(token);
  if (!session) return next();
  const role = resolveSessionRole(session);

  if (role === 'student') {
    let requiredStudentKeys: string[] | undefined;
    if (urlPath.startsWith('/api/course-center')) requiredStudentKeys = ['learn'];
    else if (urlPath.startsWith('/api/assessments') || urlPath === '/api/me/assessments') {
      requiredStudentKeys = ['assessments'];
    } else if (urlPath.startsWith('/api/classroom')) requiredStudentKeys = ['classroom'];
    if (!requiredStudentKeys) return next();

    const studentId = resolveStudentIdFromSession(session);
    if (!studentId) return next();
    const allowed = getEffectivePermission('student', studentId).allowed;
    if (requiredStudentKeys.some((k) => allowed.includes(k))) return next();
    return res.status(403).json({
      success: false,
      code: 'MENU_PERMISSION_DENIED',
      error: '当前账号未开通该功能模块（请联系管理员在「权限管理」中授权）',
    });
  }

  if (role !== 'teacher') return next(); // 管理员不拦截

  const userId = (session as { userId?: string }).userId;
  if (!userId) return next();

  const isAssignmentApi = /^\/api\/course-center\/teacher\/assignments(?:\/[^/]+)?$/.test(urlPath);
  let requiredMenuKeys: string[] | undefined;
  if (urlPath.startsWith('/api/course-center')) {
    requiredMenuKeys = isAssignmentApi ? ['resource', 'teach', 'prepare'] : ['resource'];
  } else if (urlPath.startsWith('/api/assessments')) {
    requiredMenuKeys = ['assessment'];
  }
  if (!requiredMenuKeys) return next();

  const allowedKeys = getEffectivePermission('teacher', userId).allowed;
  if (requiredMenuKeys.some((key) => allowedKeys.includes(key))) return next();

  return res.status(403).json({
    success: false,
    code: 'MENU_PERMISSION_DENIED',
    error: '当前账号未开通该功能模块（请联系管理员在「权限管理」中授权）',
  });
}
