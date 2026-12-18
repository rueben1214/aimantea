/**
 * 教师端菜单权限（方案 A）
 *
 * - 管理员在「权限管理」页给教师账号勾选可用的左侧功能模块；
 * - 无记录 = 默认拥有全部模块（默认全开，按需取消）；
 * - 管理员账号固定拥有全部模块，不可受限；
 * - `/api/teacher-menu-permissions/me` 供前端侧边栏与页面守卫读取生效权限；
 * - 后端对可明确归属的模块接口（课程中心 / 测评）做兜底拦截。
 */
import type { NextFunction, Request, Response } from 'express';
import type { ServerContext } from '../context.js';
import { getCookieToken, getValidSession, requireAuth } from '../middleware/auth.js';
import { resolveSessionRole } from '../services/session-role.js';
import { kernelContainer } from '../../packages/core/kernel/index.js';
import { sendSafeError } from '../utils/error-handler.js';

export const MENU_KEYS = [
  'teach',
  'resource',
  'my_class',
  'prepare',
  'lab',
  'assessment',
  'homework',
  'analytics',
  'points',
] as const;

export type MenuKey = (typeof MENU_KEYS)[number];

const MENU_KEY_SET = new Set<string>(MENU_KEYS);
const ALL_MENU_KEYS: MenuKey[] = [...MENU_KEYS];

interface PermissionRow {
  user_id: string;
  menu_keys: string;
}

function normalizeKeys(raw: unknown): MenuKey[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && MENU_KEY_SET.has(item)) seen.add(item);
  }
  return MENU_KEYS.filter((k) => seen.has(k));
}

function readRow(userId: string): PermissionRow | undefined {
  try {
    return kernelContainer.db
      .prepare('SELECT user_id, menu_keys FROM teacher_menu_permissions WHERE user_id = ?')
      .get(userId) as PermissionRow | undefined;
  } catch {
    return undefined;
  }
}

/** 某教师账号当前生效的模块；无记录 = 全部 */
export function getAllowedMenuKeys(userId: string): MenuKey[] {
  const row = readRow(userId);
  if (!row) return ALL_MENU_KEYS;
  try {
    return normalizeKeys(JSON.parse(row.menu_keys));
  } catch {
    return [];
  }
}

/**
 * 后端模块接口兜底守卫：
 * 普通教师（非管理员）未开通「课程资源」/「测评中心」时，直接 403；
 * 学生与管理员不受影响；其余共用接口（如 /api/classes）不在此拦截，避免影响其他模块。
 */
export function teacherMenuPermissionGuard(req: Request, res: Response, next: NextFunction) {
  const urlPath = (req.path || req.url || '').split('?')[0];
  const isAssignmentApi = /^\/api\/course-center\/teacher\/assignments(?:\/[^/]+)?$/.test(urlPath);

  // 课程推送台账同时服务于「课程资源」「课程教学」「开课备课」。
  // 其余课程中心接口仍归属课程资源，避免把内容编辑权限一并放开。
  let requiredMenuKeys: MenuKey[] | undefined;
  if (urlPath.startsWith('/api/course-center')) {
    requiredMenuKeys = isAssignmentApi ? ['resource', 'teach', 'prepare'] : ['resource'];
  } else if (urlPath.startsWith('/api/assessments')) {
    requiredMenuKeys = ['assessment'];
  }
  if (!requiredMenuKeys) return next();

  const token = getCookieToken(req);
  if (!token) return next(); // 交给后续认证中间件返回 401
  const session = getValidSession(token);
  if (!session) return next();
  if (resolveSessionRole(session) !== 'teacher') return next(); // 管理员 / 学生不拦截

  const userId = session.userId;
  if (!userId) return next();
  const allowedKeys = getAllowedMenuKeys(userId);
  if (requiredMenuKeys.some((key) => allowedKeys.includes(key))) return next();

  return res.status(403).json({
    success: false,
    code: 'MENU_PERMISSION_DENIED',
    error: '当前账号未开通该功能模块（请联系管理员在「权限管理」中授权）',
  });
}

export function registerTeacherMenuPermissionsRoutes(ctx: ServerContext) {
  const { app } = ctx;

  // 当前登录账号的生效权限（教师 / 管理员）
  app.get('/api/teacher-menu-permissions/me', requireAuth(), (req, res) => {
    try {
      const session = (req as unknown as { session?: any }).session;
      const role = resolveSessionRole(session);
      if (role === 'administrator') {
        return res.json({ success: true, isAdmin: true, applicable: true, allowed: ALL_MENU_KEYS });
      }
      if (role === 'teacher' && session?.userId) {
        return res.json({
          success: true,
          isAdmin: false,
          applicable: true,
          allowed: getAllowedMenuKeys(String(session.userId)),
        });
      }
      // 学生等：不适用该授权，返回全量但不生效
      return res.json({ success: true, isAdmin: false, applicable: false, allowed: ALL_MENU_KEYS });
    } catch (error) {
      return sendSafeError(res, error, 500, '读取菜单权限失败');
    }
  });

  // 管理员：列出所有教师 / 管理员账号及其授权
  app.get('/api/teacher-menu-permissions/accounts', requireAuth('administrator'), (_req, res) => {
    try {
      const rows = kernelContainer.db
        .prepare(
          `SELECT id, username, name, role, status FROM users
           WHERE role IN ('teacher', 'administrator') ORDER BY created_at ASC, username ASC`,
        )
        .all() as Array<{ id: string; username: string; name: string; role: string; status: string }>;
      const accounts = rows.map((u) => {
        const isAdmin = u.role === 'administrator';
        const restricted = !isAdmin && !!readRow(u.id);
        return {
          userId: u.id,
          username: u.username,
          name: u.name || u.username,
          role: u.role,
          status: u.status,
          isAdmin,
          restricted,
          allowed: isAdmin ? ALL_MENU_KEYS : getAllowedMenuKeys(u.id),
        };
      });
      return res.json({ success: true, accounts });
    } catch (error) {
      return sendSafeError(res, error, 500, '读取账号权限列表失败');
    }
  });

  // 管理员：设置某教师账号可用模块；reset=true 或传全量则恢复默认全开
  app.put('/api/teacher-menu-permissions/:userId', requireAuth('administrator'), (req, res) => {
    try {
      const targetId = String(req.params.userId || '').trim();
      const target = kernelContainer.db
        .prepare('SELECT id, username, role FROM users WHERE id = ?')
        .get(targetId) as { id: string; username: string; role: string } | undefined;
      if (!target) return res.status(404).json({ success: false, error: '账号不存在' });

      if (target.role === 'administrator') {
        return res
          .status(400)
          .json({ success: false, error: '管理员账号固定拥有全部模块，无需授权限制' });
      }

      const body = req.body || {};
      const reset = body.reset === true;
      const allowed = reset ? ALL_MENU_KEYS : normalizeKeys(body.allowed);
      const session = (req as unknown as { session?: any }).session;
      const operatorId = session?.userId ? String(session.userId) : null;
      const now = new Date().toISOString();

      if (reset || allowed.length === ALL_MENU_KEYS.length) {
        kernelContainer.db.prepare('DELETE FROM teacher_menu_permissions WHERE user_id = ?').run(targetId);
        return res.json({ success: true, allowed: ALL_MENU_KEYS });
      }

      kernelContainer.db
        .prepare(
          `INSERT INTO teacher_menu_permissions (user_id, menu_keys, updated_by, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET
             menu_keys = excluded.menu_keys,
             updated_by = excluded.updated_by,
             updated_at = excluded.updated_at`,
        )
        .run(targetId, JSON.stringify(allowed), operatorId, now);

      return res.json({ success: true, allowed });
    } catch (error) {
      return sendSafeError(res, error, 500, '保存账号权限失败');
    }
  });
}
