/**
 * 学生端界面模块权限（账号级，方案 A 2.0）
 *
 * - 数据来自 `GET /api/teacher-menu-permissions/me`（role=student 时返回学生 6 个模块的生效集合）；
 * - 仅当登录身份为学生且接口返回 applicable 时生效；教师预览学生视图时不应用限制；
 * - 无记录 / 无分组 / 接口失败均回退为「全部开放」，避免误伤已有功能。
 */
import { useEffect, useSyncExternalStore } from 'react';

export type StudentMenuKey =
  | 'learn'
  | 'assignments'
  | 'assessments'
  | 'classroom'
  | 'reports'
  | 'resources';

export const ALL_STUDENT_MENU_KEYS: StudentMenuKey[] = [
  'learn',
  'assignments',
  'assessments',
  'classroom',
  'reports',
  'resources',
];

export const STUDENT_MENU_LABELS: Record<StudentMenuKey, string> = {
  learn: '学习中心',
  assignments: '我的作业',
  assessments: '我的测评',
  classroom: '课堂互动',
  reports: '学情报告',
  resources: '资源库',
};

const KEY_SET = new Set<string>(ALL_STUDENT_MENU_KEYS);

export interface StudentMenuPermissionState {
  loaded: boolean;
  applicable: boolean;
  allowed: StudentMenuKey[];
}

let state: StudentMenuPermissionState = {
  loaded: false,
  applicable: false,
  allowed: [...ALL_STUDENT_MENU_KEYS],
};

const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

function setState(next: StudentMenuPermissionState) {
  state = next;
  emit();
}

export function getStudentMenuPermissionSnapshot(): StudentMenuPermissionState {
  return state;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function normalizeKeys(raw: unknown): StudentMenuKey[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && KEY_SET.has(item)) seen.add(item);
  }
  return ALL_STUDENT_MENU_KEYS.filter((k) => seen.has(k));
}

export async function loadStudentMenuPermissions(force = false): Promise<void> {
  if (state.loaded && !force) return;
  try {
    const res = await fetch('/api/teacher-menu-permissions/me', { credentials: 'same-origin' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const isStudent = data?.role === 'student';
    if (isStudent && data?.applicable !== false) {
      setState({ loaded: true, applicable: true, allowed: normalizeKeys(data?.allowed) });
    } else {
      setState({ loaded: true, applicable: false, allowed: [...ALL_STUDENT_MENU_KEYS] });
    }
  } catch {
    // 接口失败：回退全开，避免把已有功能误锁
    setState({ loaded: true, applicable: false, allowed: [...ALL_STUDENT_MENU_KEYS] });
  }
}

export function resetStudentMenuPermissions() {
  setState({ loaded: false, applicable: false, allowed: [...ALL_STUDENT_MENU_KEYS] });
}

export function useStudentMenuPermissions(): StudentMenuPermissionState {
  return useSyncExternalStore(
    subscribe,
    getStudentMenuPermissionSnapshot,
    getStudentMenuPermissionSnapshot,
  );
}

export function useEnsureStudentMenuPermissions(accountKey?: string | null) {
  useEffect(() => {
    void loadStudentMenuPermissions(true);
  }, [accountKey]);
}

/** 判断某模块是否允许：未启用限制（教师预览 / 加载前 / 接口失败）时一律允许 */
export function isStudentMenuAllowed(
  snapshot: StudentMenuPermissionState,
  key: StudentMenuKey,
): boolean {
  if (!snapshot.applicable) return true;
  return snapshot.allowed.includes(key);
}
