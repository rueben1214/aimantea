/**
 * 教师按班授课领域服务。
 *
 * 授课进度按「班级 × 课程/案例」保存，每次开课另写一条课堂记录。
 * 与课程推送关系解耦：移除推送不会删除教师授课历史。
 */
import crypto from 'node:crypto';
import type Database from 'better-sqlite3';

export type TeachingResourceType = 'course' | 'case';

export interface TeachingAssignmentRow {
  id: string;
  resource_type: TeachingResourceType;
  resource_id: string;
  class_id: string;
  class_name?: string | null;
  student_count?: number;
  resource_title?: string | null;
  resource_status?: string | null;
  item_count?: number;
}

export interface TeachingItem {
  id: string;
  order: number;
  title: string;
  kind: 'lesson' | 'step';
}

export interface TeachingStateRow {
  id: string;
  assignment_id: string | null;
  class_id: string;
  resource_type: TeachingResourceType;
  resource_id: string;
  current_order: number;
  completed_orders_json: string;
  status: 'not_started' | 'in_progress' | 'in_session' | 'completed';
  active_session_id: string | null;
  last_started_at: string | null;
  last_taught_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TeachingSessionRow {
  id: string;
  state_id: string;
  assignment_id: string | null;
  class_id: string;
  resource_type: TeachingResourceType;
  resource_id: string;
  teacher_id: string | null;
  start_order: number;
  current_order: number;
  end_order: number | null;
  completed_orders_json: string;
  note: string | null;
  started_at: string;
  ended_at: string | null;
  duration_sec: number | null;
  status: 'active' | 'ended' | 'interrupted';
  created_at: string;
  updated_at: string;
}

export class TeachingError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'TeachingError';
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${crypto.randomBytes(5).toString('hex')}`;
}

export function parseOrderArray(value: unknown): number[] {
  let raw: unknown = value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      raw = [];
    }
  }
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .map((item) => Number(item))
        .filter((n) => Number.isInteger(n) && n > 0),
    ),
  ).sort((a, b) => a - b);
}

function clampOrder(order: number, total: number, fallback = 1): number {
  if (!Number.isFinite(order)) return Math.min(fallback, Math.max(total, 1));
  return Math.min(Math.max(Math.trunc(order), 1), Math.max(total, 1));
}

export function getTeachingItems(
  db: Database.Database,
  resourceType: TeachingResourceType,
  resourceId: string,
): TeachingItem[] {
  if (resourceType === 'course') {
    const rows = db
      .prepare(
        `SELECT id, title
           FROM library_lessons
          WHERE course_id = ?
          ORDER BY sort_order ASC, rowid ASC`,
      )
      .all(resourceId) as Array<{ id: string; title: string }>;
    return rows.map((row, index) => ({
      id: row.id,
      order: index + 1,
      title: row.title || `第 ${index + 1} 课时`,
      kind: 'lesson' as const,
    }));
  }

  const rows = db
    .prepare(
      `SELECT id, title, step_no
         FROM case_steps
        WHERE case_id = ?
        ORDER BY step_no ASC, rowid ASC`,
    )
    .all(resourceId) as Array<{ id: string; title: string; step_no: number }>;
  return rows.map((row, index) => ({
    id: row.id,
    order: index + 1,
    title: row.title || `步骤 ${row.step_no || index + 1}`,
    kind: 'step' as const,
  }));
}

export function getAssignment(
  db: Database.Database,
  assignmentId: string,
): TeachingAssignmentRow | undefined {
  return db
    .prepare(
      `SELECT a.id, a.resource_type, a.resource_id, a.class_id,
              cl.name AS class_name,
              (SELECT COUNT(*) FROM class_students cs WHERE cs.class_id = a.class_id) AS student_count,
              CASE a.resource_type
                WHEN 'course' THEN c.title
                WHEN 'case' THEN tc.title
              END AS resource_title,
              CASE a.resource_type
                WHEN 'course' THEN c.status
                WHEN 'case' THEN tc.status
              END AS resource_status,
              CASE a.resource_type
                WHEN 'course' THEN (SELECT COUNT(*) FROM library_lessons l WHERE l.course_id = a.resource_id)
                WHEN 'case' THEN (SELECT COUNT(*) FROM case_steps s WHERE s.case_id = a.resource_id)
              END AS item_count
         FROM course_class_assignments a
         LEFT JOIN classes cl ON cl.id = a.class_id
         LEFT JOIN library_courses c ON a.resource_type = 'course' AND c.id = a.resource_id
         LEFT JOIN teaching_cases tc ON a.resource_type = 'case' AND tc.id = a.resource_id
        WHERE a.id = ?`,
    )
    .get(assignmentId) as TeachingAssignmentRow | undefined;
}

export function getState(
  db: Database.Database,
  classId: string,
  resourceType: TeachingResourceType,
  resourceId: string,
): TeachingStateRow | undefined {
  return db
    .prepare(
      `SELECT * FROM course_teaching_state
        WHERE class_id = ? AND resource_type = ? AND resource_id = ?`,
    )
    .get(classId, resourceType, resourceId) as TeachingStateRow | undefined;
}

function ensureState(
  db: Database.Database,
  assignment: TeachingAssignmentRow,
  total: number,
): TeachingStateRow {
  const ts = nowIso();
  db.prepare(
    `INSERT INTO course_teaching_state
       (id, assignment_id, class_id, resource_type, resource_id,
        current_order, completed_orders_json, status, active_session_id,
        last_started_at, last_taught_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, '[]', 'not_started', NULL, NULL, NULL, ?, ?)
     ON CONFLICT(class_id, resource_type, resource_id) DO UPDATE SET
       assignment_id = COALESCE(excluded.assignment_id, assignment_id),
       updated_at = excluded.updated_at`,
  ).run(
    newId('cts'),
    assignment.id,
    assignment.class_id,
    assignment.resource_type,
    assignment.resource_id,
    ts,
    ts,
  );

  const state = getState(db, assignment.class_id, assignment.resource_type, assignment.resource_id);
  if (!state) throw new TeachingError(500, '授课状态初始化失败');

  // 内容被删空或课时减少后，避免保留越界指针。
  const safeOrder = clampOrder(Number(state.current_order || 1), total);
  if (safeOrder !== state.current_order) {
    db.prepare('UPDATE course_teaching_state SET current_order=?, updated_at=? WHERE id=?').run(
      safeOrder,
      ts,
      state.id,
    );
    state.current_order = safeOrder;
  }
  return state;
}

function mapSession(row: TeachingSessionRow) {
  return {
    ...row,
    startOrder: row.start_order,
    currentOrder: row.current_order,
    endOrder: row.end_order,
    completedOrders: parseOrderArray(row.completed_orders_json),
    startedAt: row.started_at,
    endedAt: row.ended_at,
    durationSec: row.duration_sec,
    teacherId: row.teacher_id,
    classId: row.class_id,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    stateId: row.state_id,
    assignmentId: row.assignment_id,
  };
}

function mapState(row: TeachingStateRow, total: number) {
  const completedOrders = parseOrderArray(row.completed_orders_json).filter((n) => n <= total);
  const currentOrder = clampOrder(Number(row.current_order || 1), total);
  const allCompleted = total > 0 && completedOrders.length >= total;
  return {
    id: row.id,
    assignmentId: row.assignment_id,
    classId: row.class_id,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    currentOrder,
    completedOrders,
    completedCount: completedOrders.length,
    totalCount: total,
    status: allCompleted && row.status !== 'in_session' ? 'completed' : row.status,
    activeSessionId: row.active_session_id,
    lastStartedAt: row.last_started_at,
    lastTaughtAt: row.last_taught_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getTeachingDetail(db: Database.Database, assignmentId: string) {
  const assignment = getAssignment(db, assignmentId);
  if (!assignment) throw new TeachingError(404, '推送记录不存在');

  const items = getTeachingItems(db, assignment.resource_type, assignment.resource_id);
  const rawState = getState(
    db,
    assignment.class_id,
    assignment.resource_type,
    assignment.resource_id,
  );
  const state = rawState ? mapState(rawState, items.length) : null;
  const sessions = db
    .prepare(
      `SELECT * FROM course_teaching_sessions
        WHERE assignment_id = ? OR (class_id = ? AND resource_type = ? AND resource_id = ?)
        ORDER BY started_at DESC, rowid DESC
        LIMIT 50`,
    )
    .all(assignmentId, assignment.class_id, assignment.resource_type, assignment.resource_id)
    .map((row) => mapSession(row as TeachingSessionRow));

  return { assignment, items, state, sessions };
}

export interface StartSessionInput {
  assignmentId: string;
  teacherId: string;
  startOrder?: number;
  note?: string;
}

export function startTeachingSession(db: Database.Database, input: StartSessionInput) {
  const assignment = getAssignment(db, input.assignmentId);
  if (!assignment) throw new TeachingError(404, '推送记录不存在');

  const items = getTeachingItems(db, assignment.resource_type, assignment.resource_id);
  if (items.length === 0) {
    throw new TeachingError(400, '该课程还没有课时或案例步骤，请先完善内容');
  }

  const ts = nowIso();

  return db.transaction(() => {
    const state = ensureState(db, assignment, items.length);

    if (state.active_session_id) {
      const active = db
        .prepare("SELECT * FROM course_teaching_sessions WHERE id=? AND status='active'")
        .get(state.active_session_id) as TeachingSessionRow | undefined;
      if (active) {
        return { session: mapSession(active), state: mapState(state, items.length), duplicated: true };
      }
      db.prepare(
        `UPDATE course_teaching_state
            SET active_session_id=NULL,
                status=CASE WHEN completed_orders_json='[]' THEN 'not_started' ELSE 'in_progress' END,
                updated_at=?
          WHERE id=?`,
      ).run(ts, state.id);
    }

    const startOrder = clampOrder(
      input.startOrder === undefined ? state.current_order : Number(input.startOrder),
      items.length,
    );
    const completedOrders = parseOrderArray(state.completed_orders_json);
    const sessionId = newId('ctsn');
    const note = typeof input.note === 'string' ? input.note.trim().slice(0, 1000) || null : null;

    db.prepare(
      `INSERT INTO course_teaching_sessions
         (id, state_id, assignment_id, class_id, resource_type, resource_id, teacher_id,
          start_order, current_order, end_order, completed_orders_json, note,
          started_at, ended_at, duration_sec, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, NULL, NULL, 'active', ?, ?)`,
    ).run(
      sessionId,
      state.id,
      assignment.id,
      assignment.class_id,
      assignment.resource_type,
      assignment.resource_id,
      input.teacherId || null,
      startOrder,
      startOrder,
      JSON.stringify(completedOrders),
      note,
      ts,
      ts,
      ts,
    );

    db.prepare(
      `UPDATE course_teaching_state
          SET assignment_id=?, current_order=?, status='in_session', active_session_id=?,
              last_started_at=?, updated_at=?
        WHERE id=?`,
    ).run(assignment.id, startOrder, sessionId, ts, ts, state.id);

    const session = db
      .prepare('SELECT * FROM course_teaching_sessions WHERE id=?')
      .get(sessionId) as TeachingSessionRow;
    const refreshed = getState(db, assignment.class_id, assignment.resource_type, assignment.resource_id)!;
    return { session: mapSession(session), state: mapState(refreshed, items.length), duplicated: false };
  })();
}

function getActiveSessionForUpdate(
  db: Database.Database,
  sessionId: string,
): { session: TeachingSessionRow; state: TeachingStateRow; total: number } {
  const session = db
    .prepare('SELECT * FROM course_teaching_sessions WHERE id=?')
    .get(sessionId) as TeachingSessionRow | undefined;
  if (!session) throw new TeachingError(404, '上课记录不存在');
  if (session.status !== 'active') throw new TeachingError(409, '本节课已结束，不能继续推进课时');

  const state = db.prepare('SELECT * FROM course_teaching_state WHERE id=?').get(session.state_id) as
    | TeachingStateRow
    | undefined;
  if (!state) throw new TeachingError(404, '授课状态不存在');

  const total = getTeachingItems(db, session.resource_type, session.resource_id).length;
  if (total === 0) throw new TeachingError(400, '课程课时已被删除，无法推进');
  return { session, state, total };
}

export interface ProgressInput {
  currentOrder?: number;
  completedOrders?: number[];
  completeCurrent?: boolean;
  goNext?: boolean;
}

export function updateTeachingProgress(
  db: Database.Database,
  sessionId: string,
  input: ProgressInput,
) {
  const ts = nowIso();
  return db.transaction(() => {
    const { session, state, total } = getActiveSessionForUpdate(db, sessionId);

    let currentOrder = clampOrder(
      input.currentOrder === undefined ? session.current_order : Number(input.currentOrder),
      total,
    );
    const completed = new Set(
      input.completedOrders === undefined
        ? parseOrderArray(session.completed_orders_json)
        : input.completedOrders.map(Number),
    );

    if (input.completeCurrent) completed.add(currentOrder);
    if (input.goNext) {
      completed.add(currentOrder);
      if (currentOrder < total) currentOrder += 1;
    }

    const completedOrders = Array.from(completed)
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= total)
      .sort((a, b) => a - b);
    const json = JSON.stringify(completedOrders);

    db.prepare(
      `UPDATE course_teaching_sessions
          SET current_order=?, completed_orders_json=?, updated_at=?
        WHERE id=?`,
    ).run(currentOrder, json, ts, sessionId);

    db.prepare(
      `UPDATE course_teaching_state
          SET current_order=?, completed_orders_json=?, updated_at=?
        WHERE id=?`,
    ).run(currentOrder, json, ts, state.id);

    const updatedSession = db
      .prepare('SELECT * FROM course_teaching_sessions WHERE id=?')
      .get(sessionId) as TeachingSessionRow;
    const updatedState = db.prepare('SELECT * FROM course_teaching_state WHERE id=?').get(state.id) as TeachingStateRow;
    return {
      session: mapSession(updatedSession),
      state: mapState(updatedState, total),
    };
  })();
}

export function endTeachingSession(db: Database.Database, sessionId: string, note?: string) {
  const ts = nowIso();
  return db.transaction(() => {
    const { session, state, total } = getActiveSessionForUpdate(db, sessionId);
    const completedOrders = parseOrderArray(session.completed_orders_json);
    const allCompleted = total > 0 && completedOrders.length >= total;
    const finalNote = note === undefined ? session.note : note.trim().slice(0, 1000) || null;
    const startedMs = new Date(session.started_at).getTime();
    const durationSec = Number.isFinite(startedMs)
      ? Math.max(0, Math.round((new Date(ts).getTime() - startedMs) / 1000))
      : null;

    db.prepare(
      `UPDATE course_teaching_sessions
          SET end_order=?, ended_at=?, duration_sec=?, note=COALESCE(?, note),
              status='ended', updated_at=?
        WHERE id=?`,
    ).run(session.current_order, ts, durationSec, finalNote, ts, sessionId);

    db.prepare(
      `UPDATE course_teaching_state
          SET active_session_id=NULL,
              last_taught_at=?,
              status=?,
              updated_at=?
        WHERE id=?`,
    ).run(ts, allCompleted ? 'completed' : 'in_progress', ts, state.id);

    const ended = db.prepare('SELECT * FROM course_teaching_sessions WHERE id=?').get(sessionId) as TeachingSessionRow;
    const updatedState = db.prepare('SELECT * FROM course_teaching_state WHERE id=?').get(state.id) as TeachingStateRow;
    return { session: mapSession(ended), state: mapState(updatedState, total) };
  })();
}

export interface ManualStateInput {
  assignmentId: string;
  currentOrder?: number;
  completedOrders?: number[];
}

export function updateTeachingStateManually(db: Database.Database, input: ManualStateInput) {
  const assignment = getAssignment(db, input.assignmentId);
  if (!assignment) throw new TeachingError(404, '推送记录不存在');
  const total = getTeachingItems(db, assignment.resource_type, assignment.resource_id).length;
  if (total === 0) throw new TeachingError(400, '课程还没有课时或步骤');

  const ts = nowIso();
  return db.transaction(() => {
    const state = ensureState(db, assignment, total);
    const currentOrder = clampOrder(
      input.currentOrder === undefined ? state.current_order : Number(input.currentOrder),
      total,
    );
    const completedOrders = Array.from(
      new Set(
        (input.completedOrders ?? parseOrderArray(state.completed_orders_json))
          .map(Number)
          .filter((n) => Number.isInteger(n) && n >= 1 && n <= total),
      ),
    ).sort((a, b) => a - b);
    const allCompleted = completedOrders.length >= total;
    const hasProgress = completedOrders.length > 0 || state.last_taught_at;
    const status = state.active_session_id
      ? 'in_session'
      : allCompleted
        ? 'completed'
        : hasProgress
          ? 'in_progress'
          : 'not_started';

    db.prepare(
      `UPDATE course_teaching_state
          SET current_order=?, completed_orders_json=?, status=?, updated_at=?
        WHERE id=?`,
    ).run(currentOrder, JSON.stringify(completedOrders), status, ts, state.id);

    if (state.active_session_id) {
      db.prepare(
        `UPDATE course_teaching_sessions
            SET current_order=?, completed_orders_json=?, updated_at=?
          WHERE id=? AND status='active'`,
      ).run(currentOrder, JSON.stringify(completedOrders), ts, state.active_session_id);
    }

    const refreshed = db.prepare('SELECT * FROM course_teaching_state WHERE id=?').get(state.id) as TeachingStateRow;
    return mapState(refreshed, total);
  })();
}
