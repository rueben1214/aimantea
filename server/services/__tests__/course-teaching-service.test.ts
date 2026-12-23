import { beforeEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import {
  endTeachingSession,
  startTeachingSession,
  updateTeachingProgress,
  updateTeachingStateManually,
} from '../course-teaching-service.js';

describe('course teaching service', () => {
  let db: Database.Database;
  const assignmentId = 'cca-test-1';
  const classId = 'class-test-1';
  const courseId = 'course-test-1';

  beforeEach(() => {
    db = new Database(':memory:');
    db.exec(`
      CREATE TABLE classes (
        id TEXT PRIMARY KEY,
        name TEXT
      );

      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        name TEXT
      );

      CREATE TABLE class_students (
        class_id TEXT NOT NULL,
        student_id TEXT NOT NULL
      );

      CREATE TABLE library_courses (
        id TEXT PRIMARY KEY,
        title TEXT,
        status TEXT,
        category TEXT,
        cover_asset_id TEXT
      );

      CREATE TABLE teaching_cases (
        id TEXT PRIMARY KEY,
        title TEXT,
        status TEXT,
        category TEXT,
        cover_asset_id TEXT
      );

      CREATE TABLE course_class_assignments (
        id TEXT PRIMARY KEY,
        resource_type TEXT NOT NULL,
        resource_id TEXT NOT NULL,
        class_id TEXT NOT NULL,
        assigned_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE library_lessons (
        id TEXT PRIMARY KEY,
        course_id TEXT NOT NULL,
        title TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE case_steps (
        id TEXT PRIMARY KEY,
        case_id TEXT NOT NULL,
        title TEXT NOT NULL,
        step_no INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE course_teaching_state (
        id TEXT PRIMARY KEY,
        assignment_id TEXT,
        class_id TEXT NOT NULL,
        resource_type TEXT NOT NULL,
        resource_id TEXT NOT NULL,
        current_order INTEGER NOT NULL DEFAULT 1,
        completed_orders_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'not_started',
        active_session_id TEXT,
        last_started_at TEXT,
        last_taught_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(class_id, resource_type, resource_id)
      );

      CREATE TABLE course_teaching_sessions (
        id TEXT PRIMARY KEY,
        state_id TEXT NOT NULL,
        assignment_id TEXT,
        class_id TEXT NOT NULL,
        resource_type TEXT NOT NULL,
        resource_id TEXT NOT NULL,
        teacher_id TEXT,
        start_order INTEGER NOT NULL DEFAULT 1,
        current_order INTEGER NOT NULL DEFAULT 1,
        end_order INTEGER,
        completed_orders_json TEXT NOT NULL DEFAULT '[]',
        note TEXT,
        started_at TEXT NOT NULL,
        ended_at TEXT,
        duration_sec INTEGER,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO course_class_assignments
        (id, resource_type, resource_id, class_id, created_at, updated_at)
       VALUES (?, 'course', ?, ?, ?, ?)`,
    ).run(assignmentId, courseId, classId, now, now);

    ['第一课时', '第二课时', '第三课时'].forEach((title, index) => {
      db.prepare(
        'INSERT INTO library_lessons (id, course_id, title, sort_order) VALUES (?, ?, ?, ?)',
      ).run(`lesson-${index + 1}`, courseId, title, index);
    });
  });

  it('starts, advances and ends a class session while keeping class progress', () => {
    const started = startTeachingSession(db, { assignmentId, teacherId: 'teacher-1' });
    expect(started.duplicated).toBe(false);
    expect(started.session.startOrder).toBe(1);
    expect(started.state.status).toBe('in_session');
    expect(started.state.currentOrder).toBe(1);

    const repeated = startTeachingSession(db, { assignmentId, teacherId: 'teacher-1' });
    expect(repeated.duplicated).toBe(true);
    expect(repeated.session.id).toBe(started.session.id);

    const advanced = updateTeachingProgress(db, started.session.id, {
      currentOrder: 1,
      completeCurrent: true,
      goNext: true,
    });
    expect(advanced.state.currentOrder).toBe(2);
    expect(advanced.state.completedOrders).toEqual([1]);

    const ended = endTeachingSession(db, started.session.id, '课堂练习完成');
    expect(ended.session.status).toBe('ended');
    expect(ended.session.endOrder).toBe(2);
    expect(ended.session.note).toBe('课堂练习完成');
    expect(ended.state.status).toBe('in_progress');
    expect(ended.state.activeSessionId).toBeNull();
    expect(ended.state.lastTaughtAt).toBeTruthy();
  });

  it('allows manual correction to mark all lessons completed', () => {
    const state = updateTeachingStateManually(db, {
      assignmentId,
      currentOrder: 3,
      completedOrders: [1, 2, 3],
    });

    expect(state.currentOrder).toBe(3);
    expect(state.completedCount).toBe(3);
    expect(state.status).toBe('completed');
  });

  it('rejects starting when the resource has no lessons', () => {
    db.prepare('DELETE FROM library_lessons WHERE course_id = ?').run(courseId);
    expect(() => startTeachingSession(db, { assignmentId, teacherId: 'teacher-1' })).toThrowError(
      /还没有课时/,
    );
  });
});
