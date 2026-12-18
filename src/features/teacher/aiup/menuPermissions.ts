/**
 * 教师端左侧菜单权限（方案 A，前端状态源）
 *
 * - 数据来自 `GET /api/teacher-menu-permissions/me`；
 * - 无授权记录 = 默认全部模块可用；
 * - 管理员账号固定 isAdmin，始终显示全部模块与「权限管理」入口；
 * - 侧边栏（AiupIconNav）与页面守卫（TeacherView）共用本模块状态。
 */
import { useEffect, useSyncExternalStore } from 'react';

export type MenuKey =
  | 'teach'
  | 'resource'
  | 'my_class'
  | 'prepare'
  | 'lab'
  | 'assessment'
  | 'homework'
  | 'analytics'
  | 'points';

export const ALL_MENU_KEYS: MenuKey[] = [
  'teach',
  'resource',
  'my_class',
  'prepare',
  'lab',
  'assessment',
  'homework',
  'analytics',
  'points',
];

/** 模块中文名（权限管理页与无权限提示复用） */
export const MENU_LABELS: Record<MenuKey, string> = {
  teach: '课程教学',
  resource: '课程资源',
  my_class: '我的班级',
  prepare: '开课备课',
  lab: '实训工具',
  assessment: '测评中心',
  homework: '作业批改',
  analytics: '学情分析',
  points: '我的积分',
};

/** 每个模块的用途说明（给管理员勾选时提示用） */
export const MENU_DESC: Record<MenuKey, string> = {
  teach: '教学工作台总览、待复核作品与快捷入口',
  resource: '课程中心：视频课程、项目案例与课程资源',
  my_class: '查看和管理自己名下的教学班',
  prepare: '开课备课：课程管理、教案与学案编辑',
  lab: '实训工具：机房与实训相关工具',
  assessment: '测评中心：试卷、考试与题库',
  homework: '作业批改中心：批改与复核学生作业',
  analytics: '学生学情分析：成绩、考勤与分布',
  points: '我的积分与奖励记录',
};

const MENU_KEY_SET = new Set<string>(ALL_MENU_KEYS);

export interface MenuPermissionState {
  loaded: boolean;
  isAdmin: boolean;
  allowed: MenuKey[];
}

let state: MenuPermissionState = {
  loaded: false,
  isAdmin: false,
  allowed: ALL_MENU_KEYS,
};

const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

export function subscribeMenuPermissions(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getMenuPermissionSnapshot(): MenuPermissionState {
  return state;
}

function setState(next: MenuPermissionState) {
  state = next;
  emit();
}

function normalizeKeys(raw: unknown): MenuKey[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && MENU_KEY_SET.has(item)) seen.add(item);
  }
  return ALL_MENU_KEYS.filter((k) => seen.has(k));
}

/** 拉取当前账号的生效权限（登录后 / 切换账号后调用） */
export async function loadMenuPermissions(force = false): Promise<void> {
  if (state.loaded && !force) return;
  try {
    const res = await fetch('/api/teacher-menu-permissions/me', { credentials: 'same-origin' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    setState({
      loaded: true,
      isAdmin: data?.isAdmin === true,
      allowed: normalizeKeys(data?.allowed),
    });
  } catch {
    // 接口不可用时按默认全开，避免误伤已有功能
    setState({ loaded: true, isAdmin: false, allowed: ALL_MENU_KEYS });
  }
}

/** 重置缓存（退出登录 / 切换账号时调用，下次挂载重新拉取） */
export function resetMenuPermissions() {
  setState({ loaded: false, isAdmin: false, allowed: ALL_MENU_KEYS });
}

export function useMenuPermissions(): MenuPermissionState {
  return useSyncExternalStore(subscribeMenuPermissions, getMenuPermissionSnapshot, getMenuPermissionSnapshot);
}

/** 登录后在教师端挂载一次拉取；账号变化时强制刷新 */
export function useEnsureMenuPermissions(accountKey?: string | null) {
  useEffect(() => {
    void loadMenuPermissions(true);
  }, [accountKey]);
}

/** 左侧 tab → 模块 key 映射；未映射的 tab（帮助、插件、管理后台等）不受模块授权限制 */
export const TAB_TO_MENU_KEY: Record<string, MenuKey> = {
  dashboard: 'teach',
  resources: 'resource',
  classes: 'my_class',
  classes_detail: 'my_class',
  prepare: 'prepare',
  courses: 'prepare',
  lesson_editor: 'prepare',
  xuean_editor: 'prepare',
  lab: 'lab',
  assessments: 'assessment',
  homework_review: 'homework',
  assign: 'homework',
  review: 'homework',
  analytics: 'analytics',
  student_analytics: 'analytics',
  points: 'points',
};

/** 模块 key → 默认首页 tab（用于被限制后自动落到第一个可用模块） */
export const MENU_KEY_TO_TAB: Record<MenuKey, string> = {
  teach: 'dashboard',
  resource: 'resources',
  my_class: 'classes',
  prepare: 'prepare',
  lab: 'lab',
  assessment: 'assessments',
  homework: 'homework_review',
  analytics: 'student_analytics',
  points: 'points',
};

/** 某 tab 对应的模块 key；无映射返回 undefined（不受限） */
export function menuKeyForTab(tab: string): MenuKey | undefined {
  return TAB_TO_MENU_KEY[tab];
}
