export type CourseEditorRequestType = 'course' | 'case';

export interface CourseEditorRequest {
  type: CourseEditorRequestType;
  id: string;
  ts?: number;
}

const OPEN_EDITOR_KEY = 'aiup:course-center:open-editor';

/** 从其他教师页面跳转到课程资源后，请求直接打开某个资源的编辑界面。 */
export function requestCourseEditor(type: CourseEditorRequestType, id: string): void {
  if (!id) return;
  try {
    const payload: CourseEditorRequest = { type, id, ts: Date.now() };
    sessionStorage.setItem(OPEN_EDITOR_KEY, JSON.stringify(payload));
  } catch {
    // sessionStorage 不可用时仅丢失深链，不影响普通页面跳转。
  }
}

/** 读取编辑请求但不清除，供外层布局在首次渲染时判断是否应隐藏资源库标题。 */
export function peekCourseEditorRequest(): CourseEditorRequest | null {
  try {
    const raw = sessionStorage.getItem(OPEN_EDITOR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CourseEditorRequest>;
    if (!parsed.id || (parsed.type !== 'course' && parsed.type !== 'case')) return null;
    return { type: parsed.type, id: String(parsed.id) };
  } catch {
    return null;
  }
}

/** 课程资源页挂载时消费一次编辑请求，避免后续切换 Tab 仍强制打开旧资源。 */
export function consumeCourseEditorRequest(): CourseEditorRequest | null {
  const request = peekCourseEditorRequest();
  try {
    sessionStorage.removeItem(OPEN_EDITOR_KEY);
  } catch {
    // sessionStorage 不可用时仅丢失清理时机，不影响本次跳转。
  }
  return request;
}
