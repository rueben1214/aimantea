/**
 * 课程中心路由（097 迁移）
 *
 * 教师端：视频课程 / 课时 / 实验手册 / 项目案例与分步内容的 CRUD，媒体上传。
 * 学生端：已发布内容浏览、视频流（Range）、课时与案例学习进度。
 *
 * 媒体文件本体复用 file_assets / file_blobs，本模块只保存 asset_id 引用。
 */
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import type { Request, Response } from 'express';
import { kernelContainer } from '../../packages/core/kernel/index.js';
import { requireAuth } from '../middleware/auth.js';
import type { ServerContext } from '../context.js';
import { sendSafeError } from '../utils/error-handler.js';
import { getFileStorageService } from '../services/file-storage/index.js';
import {
  authorizeClass,
  isAdministrator,
  isTeacher,
  rejectUnless,
  studentActorId,
  type AccessSession,
} from '../services/class-access.js';
import {
  TeachingError,
  endTeachingSession,
  getTeachingDetail,
  startTeachingSession,
  updateTeachingProgress,
  updateTeachingStateManually,
} from '../services/course-teaching-service.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function db(): any {
  return kernelContainer.db;
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function sessionUserId(req: Request): string {
  const s = (req as unknown as { session?: { userId?: string; studentId?: string } }).session;
  return s?.userId || s?.studentId || '';
}

function parseJsonArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapLesson(row: Record<string, unknown>) {
  return {
    ...row,
    knowledgePoints: parseJsonArray(row.knowledge_points),
  };
}

function mapCaseStep(row: Record<string, unknown>) {
  return {
    id: row.id,
    caseId: row.case_id,
    stepNo: row.step_no,
    title: row.title,
    requirement: row.requirement_json ? JSON.parse(String(row.requirement_json)) : null,
    blocks: parseJsonArray(row.blocks_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const TEACHER_ROLES: string[] = ['teacher', 'administrator'];
type CcResourceType = 'course' | 'case';

function isCcStaff(session: AccessSession | null | undefined): boolean {
  return isAdministrator(session) || isTeacher(session);
}

/** 登录会话中的学生可能存的是 students.id 或学号，统一解析成 class_students 使用的主键。 */
function resolveStudentId(session: AccessSession | null | undefined): string {
  const raw = studentActorId(session);
  if (!raw) return '';
  const row = db()
    .prepare('SELECT id FROM students WHERE id = ? OR student_number = ? LIMIT 1')
    .get(raw, raw) as { id: string } | undefined;
  return row?.id || raw;
}

function studentCanAccessResource(
  studentId: string,
  resourceType: CcResourceType,
  resourceId: string,
): boolean {
  if (!studentId || !resourceId) return false;
  const row = db()
    .prepare(
      `SELECT 1 AS ok
         FROM course_class_assignments a
         JOIN class_students cs ON cs.class_id = a.class_id
        WHERE a.resource_type = ?
          AND a.resource_id = ?
          AND cs.student_id = ?
        LIMIT 1`,
    )
    .get(resourceType, resourceId, studentId) as { ok: number } | undefined;
  return Boolean(row?.ok);
}

function studentCanAccessCourseLesson(studentId: string, lessonId: string): boolean {
  const row = db()
    .prepare('SELECT course_id FROM library_lessons WHERE id = ?')
    .get(lessonId) as { course_id: string } | undefined;
  return Boolean(row?.course_id && studentCanAccessResource(studentId, 'course', row.course_id));
}

function jsonContainsAsset(value: unknown, assetId: string): boolean {
  if (typeof value === 'string') return value === assetId;
  if (Array.isArray(value)) return value.some((item) => jsonContainsAsset(item, assetId));
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).some((item) =>
      jsonContainsAsset(item, assetId),
    );
  }
  return false;
}

/** 判断媒体 asset 是否被该学生可访问的已推送课程/案例引用。 */
function studentCanAccessAsset(studentId: string, assetId: string): boolean {
  if (!studentId || !assetId) return false;

  const courseIds = new Set<string>();
  const addCourseIds = (rows: Array<{ course_id?: string; id?: string }>) => {
    for (const row of rows) {
      const id = row.course_id || row.id;
      if (id) courseIds.add(id);
    }
  };

  addCourseIds(
    db()
      .prepare(
        `SELECT course_id FROM library_lessons
          WHERE video_asset_id = ? OR pdf_asset_id = ? OR ppt_asset_id = ?`,
      )
      .all(assetId, assetId, assetId) as Array<{ course_id: string }>,
  );
  addCourseIds(
    db()
      .prepare('SELECT course_id FROM library_manuals WHERE file_asset_id = ?')
      .all(assetId) as Array<{ course_id: string }>,
  );
  addCourseIds(
    db()
      .prepare('SELECT id FROM library_courses WHERE cover_asset_id = ?')
      .all(assetId) as Array<{ id: string }>,
  );

  for (const courseId of courseIds) {
    if (studentCanAccessResource(studentId, 'course', courseId)) return true;
  }

  const directCases = db()
    .prepare('SELECT id FROM teaching_cases WHERE cover_asset_id = ?')
    .all(assetId) as Array<{ id: string }>;
  for (const row of directCases) {
    if (studentCanAccessResource(studentId, 'case', row.id)) return true;
  }

  // 案例步骤中的视频块把 assetId 存在 blocks_json 内。先用 LIKE 缩小范围，再递归精确匹配。
  const stepRows = db()
    .prepare('SELECT case_id, blocks_json FROM case_steps WHERE blocks_json LIKE ?')
    .all(`%${assetId}%`) as Array<{ case_id: string; blocks_json: string }>;
  for (const step of stepRows) {
    try {
      if (jsonContainsAsset(JSON.parse(step.blocks_json || '[]'), assetId)
        && studentCanAccessResource(studentId, 'case', step.case_id)) {
        return true;
      }
    } catch {
      // 忽略历史脏 JSON，继续检查其它引用。
    }
  }

  return false;
}

export function registerCourseCenterRoutes(ctx: ServerContext): void {
  const { app } = ctx;

  // ────────────────────────────────────────────────────────────
  // 媒体上传（原始二进制，避免 base64 膨胀；单文件上限 1GB）
  // 前端以 POST body 直接发送 File，文件名走 query / x-file-name。
  // ────────────────────────────────────────────────────────────
  const rawMediaParser = express.raw({
    // 视频/音频/PDF/图片/压缩包，以及 PPT/Word/Excel 等 Office 文档；
    // 不能只列常见类型，否则浏览器上报的 Office MIME 不会被解析，body 为空。
    type: (req) => {
      const ct = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!ct) return true; // 部分系统对 .ppt 上报空 Content-Type，按二进制处理
      if (ct === 'application/json') return false;
      return (
        ct.startsWith('video/') ||
        ct.startsWith('audio/') ||
        ct.startsWith('image/') ||
        ct === 'application/pdf' ||
        ct === 'application/octet-stream' ||
        ct === 'application/zip' ||
        ct.startsWith('application/vnd.ms-') ||
        ct.startsWith('application/vnd.openxmlformats-officedocument.') ||
        ct.startsWith('application/vnd.oasis.opendocument.')
      );
    },
    limit: '1024mb',
  });

  app.post(
    '/api/course-center/upload',
    requireAuth(...TEACHER_ROLES),
    rawMediaParser,
    async (req: Request, res: Response) => {
      try {
        const buffer = req.body as Buffer;
        if (!buffer || buffer.length === 0) {
          return res.status(400).json({ error: '上传内容为空' });
        }
        const rawName =
          (req.query.filename as string) ||
          (req.headers['x-file-name'] ? decodeURIComponent(String(req.headers['x-file-name'])) : '') ||
          'upload.bin';
        const filename = path.basename(rawName).slice(0, 180);
        const ext = path.extname(filename).toLowerCase();
        const mimeByExt: Record<string, string> = {
          '.mp4': 'video/mp4',
          '.webm': 'video/webm',
          '.mov': 'video/quicktime',
          '.m4v': 'video/mp4',
          '.pdf': 'application/pdf',
          '.ppt': 'application/vnd.ms-powerpoint',
          '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.webp': 'image/webp',
          '.gif': 'image/gif',
        };
        const mime =
          (req.headers['content-type'] && String(req.headers['content-type']).split(';')[0]) ||
          mimeByExt[ext] ||
          'application/octet-stream';

        const stored = await getFileStorageService().store({
          buffer,
          originalName: filename,
          mime,
          context: {
            purpose: 'course-media',
            accessScope: 'authenticated',
            authorId: sessionUserId(req) || undefined,
          },
        });

        let durationSec: number | null = null;
        if (req.query.durationSec) {
          const d = Number(req.query.durationSec);
          if (Number.isFinite(d) && d > 0) durationSec = Math.round(d);
        }

        res.json({
          success: true,
          assetId: stored.assetId,
          fileUrl: `/api/course-center/media/${stored.assetId}`,
          fileName: filename,
          mime,
          sizeBytes: buffer.length,
          durationSec,
        });
      } catch (e) {
        sendSafeError(res, e);
      }
    },
  );

  // ────────────────────────────────────────────────────────────
  // 媒体读取：登录可见 + HTTP Range（视频拖动进度）
  // ────────────────────────────────────────────────────────────
  app.get('/api/course-center/media/:assetId', requireAuth(), async (req: Request, res: Response) => {
    try {
      const assetId = String(req.params.assetId);
      const storage = getFileStorageService();
      const asset = storage.getAsset(assetId) as
        | {
            id: string;
            storageKey: string;
            originalName: string;
            mime?: string;
            sizeBytes: number;
            accessScope?: string;
          }
        | undefined;
      if (!asset) {
        return res.status(404).json({ error: '文件不存在' });
      }

      const mediaSession = (req as unknown as { session?: AccessSession }).session;
      if (!isCcStaff(mediaSession)) {
        const studentId = resolveStudentId(mediaSession);
        if (mediaSession?.role !== 'student' || !studentCanAccessAsset(studentId, assetId)) {
          return res.status(403).json({ error: '无权访问该课程文件' });
        }
      }

      let filePath: string | undefined;
      try {
        filePath = (storage as unknown as { localBackend?: { resolveLocalPath(k: string): string } })
          .localBackend?.resolveLocalPath(asset.storageKey);
      } catch {
        filePath = undefined;
      }
      if (!filePath || !fs.existsSync(filePath)) {
        // 非本地后端或文件缺失时回退到统一文件流（不支持 Range，但可下载）
        return res.redirect(302, `/api/files/${assetId}`);
      }

      const stat = fs.statSync(filePath);
      const fileSize = stat.size;
      const range = req.headers.range;
      const contentType = asset.mime || 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, max-age=3600');

      if (range) {
        const match = /bytes=(\d*)-(\d*)/.exec(range);
        let start = match && match[1] ? parseInt(match[1], 10) : 0;
        let end = match && match[2] ? parseInt(match[2], 10) : fileSize - 1;
        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
          res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
          return;
        }
        end = Math.min(end, fileSize - 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
        res.setHeader('Content-Length', String(end - start + 1));
        fs.createReadStream(filePath, { start, end }).pipe(res);
      } else {
        res.setHeader('Content-Length', String(fileSize));
        fs.createReadStream(filePath).pipe(res);
      }
    } catch (e) {
      sendSafeError(res, e);
    }
  });

  // ════════════════════════════════════════════════════════════
  // 教师端：视频课程
  // ════════════════════════════════════════════════════════════
  app.get('/api/course-center/teacher/courses', requireAuth(...TEACHER_ROLES), (_req, res) => {
    const rows = db()
      .prepare(
        `SELECT c.*,
                (SELECT COUNT(*) FROM library_lessons l WHERE l.course_id = c.id) AS lesson_count,
                (SELECT COUNT(*) FROM library_manuals m WHERE m.course_id = c.id) AS manual_count
         FROM library_courses c ORDER BY c.sort_order ASC, c.created_at DESC`,
      )
      .all();
    res.json({ courses: rows });
  });

  app.post('/api/course-center/teacher/courses', requireAuth(...TEACHER_ROLES), (req, res) => {
    const { title, subtitle, category, summary, coverAssetId, status } = req.body || {};
    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: '课程标题必填' });
    }
    const id = uid('lc');
    const ts = nowIso();
    db()
      .prepare(
        `INSERT INTO library_courses
           (id,title,subtitle,category,summary,cover_asset_id,status,creator_id,sort_order,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,0,?,?)`,
      )
      .run(
        id,
        String(title).trim(),
        subtitle || null,
        category || '本校自建',
        summary || null,
        coverAssetId || null,
        status === 'published' ? 'published' : 'draft',
        sessionUserId(req) || null,
        ts,
        ts,
      );
    res.json({ success: true, id });
  });

  app.put('/api/course-center/teacher/courses/:id', requireAuth(...TEACHER_ROLES), (req, res) => {
    const { id } = req.params;
    const exists = db().prepare('SELECT id FROM library_courses WHERE id=?').get(id);
    if (!exists) return res.status(404).json({ error: '课程不存在' });
    const fields = ['title', 'subtitle', 'category', 'summary', 'cover_asset_id', 'status'];
    const allowed: Record<string, unknown> = {
      title: req.body?.title,
      subtitle: req.body?.subtitle ?? null,
      category: req.body?.category,
      summary: req.body?.summary ?? null,
      cover_asset_id: req.body?.coverAssetId ?? null,
      status: req.body?.status,
    };
    const sets: string[] = [];
    const vals: any[] = [];
    for (const f of fields) {
      if (allowed[f] !== undefined) {
        sets.push(`${f}=?`);
        vals.push(allowed[f]);
      }
    }
    if (!sets.length) return res.json({ success: true });
    sets.push('updated_at=?');
    vals.push(nowIso(), id);
    db().prepare(`UPDATE library_courses SET ${sets.join(',')} WHERE id=?`).run(...vals);
    res.json({ success: true });
  });

  app.delete('/api/course-center/teacher/courses/:id', requireAuth(...TEACHER_ROLES), (req, res) => {
    const tx = db().transaction(() => {
      db()
        .prepare("DELETE FROM course_class_assignments WHERE resource_type='course' AND resource_id=?")
        .run(req.params.id);
      db().prepare('DELETE FROM library_courses WHERE id=?').run(req.params.id);
    });
    tx();
    res.json({ success: true });
  });

  app.get('/api/course-center/teacher/courses/:id', requireAuth(...TEACHER_ROLES), (req, res) => {
    const course = db().prepare('SELECT * FROM library_courses WHERE id=?').get(req.params.id);
    if (!course) return res.status(404).json({ error: '课程不存在' });
    const lessons = db()
      .prepare('SELECT * FROM library_lessons WHERE course_id=? ORDER BY sort_order, rowid')
      .all(req.params.id)
      .map((r: any) => mapLesson(r));
    const manuals = db()
      .prepare('SELECT * FROM library_manuals WHERE course_id=? ORDER BY sort_order, rowid')
      .all(req.params.id);
    res.json({ course, lessons, manuals });
  });

  // 课时新增 / 更新 / 删除
  app.post('/api/course-center/teacher/courses/:id/lessons', requireAuth(...TEACHER_ROLES), (req, res) => {
    const { id } = req.params;
    const course = db().prepare('SELECT id FROM library_courses WHERE id=?').get(id);
    if (!course) return res.status(404).json({ error: '课程不存在' });
    const b = req.body || {};
    if (!b.title || !String(b.title).trim()) return res.status(400).json({ error: '课时标题必填' });
    const lid = uid('ll');
    const ts = nowIso();
    const maxOrder = (db()
      .prepare('SELECT COALESCE(MAX(sort_order),0) AS m FROM library_lessons WHERE course_id=?')
      .get(id) as { m: number }).m;
    db()
      .prepare(
        `INSERT INTO library_lessons
          (id,course_id,chapter_no,lesson_no,title,sort_order,video_asset_id,duration_sec,
           pdf_asset_id,ppt_asset_id,knowledge_points,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .run(
        lid,
        id,
        Number(b.chapterNo) || 1,
        b.lessonNo || '',
        String(b.title).trim(),
        b.sortOrder ?? maxOrder + 1,
        b.videoAssetId || null,
        b.durationSec ? Number(b.durationSec) : null,
        b.pdfAssetId || null,
        b.pptAssetId || null,
        JSON.stringify(parseJsonArray(b.knowledgePoints)),
        ts,
        ts,
      );
    res.json({ success: true, id: lid });
  });

  app.put('/api/course-center/teacher/lessons/:lid', requireAuth(...TEACHER_ROLES), (req, res) => {
    const { lid } = req.params;
    const exists = db().prepare('SELECT id FROM library_lessons WHERE id=?').get(lid);
    if (!exists) return res.status(404).json({ error: '课时不存在' });
    const b = req.body || {};
    const map: Record<string, string> = {
      chapterNo: 'chapter_no',
      lessonNo: 'lesson_no',
      title: 'title',
      sortOrder: 'sort_order',
      videoAssetId: 'video_asset_id',
      durationSec: 'duration_sec',
      pdfAssetId: 'pdf_asset_id',
      pptAssetId: 'ppt_asset_id',
    };
    const sets: string[] = [];
    const vals: any[] = [];
    for (const [jk, col] of Object.entries(map)) {
      if (b[jk] !== undefined) {
        sets.push(`${col}=?`);
        vals.push(b[jk] === '' ? null : b[jk]);
      }
    }
    if (b.knowledgePoints !== undefined) {
      sets.push('knowledge_points=?');
      vals.push(JSON.stringify(parseJsonArray(b.knowledgePoints)));
    }
    if (!sets.length) return res.json({ success: true });
    sets.push('updated_at=?');
    vals.push(nowIso(), lid);
    db().prepare(`UPDATE library_lessons SET ${sets.join(',')} WHERE id=?`).run(...vals);
    res.json({ success: true });
  });

  app.delete('/api/course-center/teacher/lessons/:lid', requireAuth(...TEACHER_ROLES), (req, res) => {
    db().prepare('DELETE FROM library_lessons WHERE id=?').run(req.params.lid);
    res.json({ success: true });
  });

  // 实验手册
  app.post('/api/course-center/teacher/courses/:id/manuals', requireAuth(...TEACHER_ROLES), (req, res) => {
    const { id } = req.params;
    const { title, fileAssetId } = req.body || {};
    if (!title || !fileAssetId) return res.status(400).json({ error: '手册标题和文件必填' });
    const mid = uid('lm');
    const maxOrder = (db()
      .prepare('SELECT COALESCE(MAX(sort_order),0) AS m FROM library_manuals WHERE course_id=?')
      .get(id) as { m: number }).m;
    db()
      .prepare(
        `INSERT INTO library_manuals (id,course_id,title,file_asset_id,sort_order,created_at)
         VALUES (?,?,?,?,?,?)`,
      )
      .run(mid, id, String(title).trim(), fileAssetId, maxOrder + 1, nowIso());
    res.json({ success: true, id: mid });
  });

  app.delete('/api/course-center/teacher/manuals/:mid', requireAuth(...TEACHER_ROLES), (req, res) => {
    db().prepare('DELETE FROM library_manuals WHERE id=?').run(req.params.mid);
    res.json({ success: true });
  });

  // ════════════════════════════════════════════════════════════
  // 教师端：项目案例
  // ════════════════════════════════════════════════════════════
  app.get('/api/course-center/teacher/cases', requireAuth(...TEACHER_ROLES), (_req, res) => {
    const rows = db()
      .prepare(
        `SELECT c.*, (SELECT COUNT(*) FROM case_steps s WHERE s.case_id=c.id) AS step_count
         FROM teaching_cases c ORDER BY c.sort_order ASC, c.created_at DESC`,
      )
      .all();
    res.json({ cases: rows });
  });

  app.post('/api/course-center/teacher/cases', requireAuth(...TEACHER_ROLES), (req, res) => {
    const { title, category, summary, coverAssetId, tags, status } = req.body || {};
    if (!title || !String(title).trim()) return res.status(400).json({ error: '案例标题必填' });
    const id = uid('tc');
    const ts = nowIso();
    db()
      .prepare(
        `INSERT INTO teaching_cases
          (id,title,category,summary,cover_asset_id,tags,status,creator_id,sort_order,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?,?,0,?,?)`,
      )
      .run(
        id,
        String(title).trim(),
        category || 'AI 视频',
        summary || null,
        coverAssetId || null,
        JSON.stringify(parseJsonArray(tags)),
        status === 'published' ? 'published' : 'draft',
        sessionUserId(req) || null,
        ts,
        ts,
      );
    res.json({ success: true, id });
  });

  app.get('/api/course-center/teacher/cases/:id', requireAuth(...TEACHER_ROLES), (req, res) => {
    const row = db().prepare('SELECT * FROM teaching_cases WHERE id=?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return res.status(404).json({ error: '案例不存在' });
    const steps = db()
      .prepare('SELECT * FROM case_steps WHERE case_id=? ORDER BY step_no')
      .all(req.params.id)
      .map((s: any) => mapCaseStep(s));
    res.json({
      case: { ...row, tags: parseJsonArray(row.tags) },
      steps,
    });
  });

  app.put('/api/course-center/teacher/cases/:id', requireAuth(...TEACHER_ROLES), (req, res) => {
    const { id } = req.params;
    const exists = db().prepare('SELECT id FROM teaching_cases WHERE id=?').get(id);
    if (!exists) return res.status(404).json({ error: '案例不存在' });
    const b = req.body || {};
    const sets: string[] = [];
    const vals: any[] = [];
    const simple: Record<string, unknown> = {
      title: b.title,
      category: b.category,
      summary: b.summary ?? null,
      cover_asset_id: b.coverAssetId ?? null,
      status: b.status,
    };
    for (const [col, v] of Object.entries(simple)) {
      if (v !== undefined) {
        sets.push(`${col}=?`);
        vals.push(v);
      }
    }
    if (b.tags !== undefined) {
      sets.push('tags=?');
      vals.push(JSON.stringify(parseJsonArray(b.tags)));
    }
    sets.push('updated_at=?');
    vals.push(nowIso(), id);
    db().prepare(`UPDATE teaching_cases SET ${sets.join(',')} WHERE id=?`).run(...vals);

    // 步骤整体保存（按数组顺序重排 step_no）
    if (Array.isArray(b.steps)) {
      const tx = db().transaction((steps: Array<Record<string, unknown>>) => {
        db().prepare('DELETE FROM case_steps WHERE case_id=?').run(id);
        const ins = db().prepare(
          `INSERT INTO case_steps (id,case_id,step_no,title,requirement_json,blocks_json,created_at,updated_at)
           VALUES (?,?,?,?,?,?,?,?)`,
        );
        const ts = nowIso();
        steps.forEach((step, i) => {
          ins.run(
            typeof step.id === 'string' && step.id.startsWith('cs_') ? step.id : uid('cs'),
            id,
            i + 1,
            String(step.title || `步骤 ${i + 1}`),
            step.requirement ? JSON.stringify(step.requirement) : null,
            JSON.stringify(parseJsonArray(step.blocks)),
            ts,
            ts,
          );
        });
      });
      tx(b.steps);
    }
    res.json({ success: true });
  });

  app.delete('/api/course-center/teacher/cases/:id', requireAuth(...TEACHER_ROLES), (req, res) => {
    const tx = db().transaction(() => {
      db()
        .prepare("DELETE FROM course_class_assignments WHERE resource_type='case' AND resource_id=?")
        .run(req.params.id);
      db().prepare('DELETE FROM teaching_cases WHERE id=?').run(req.params.id);
    });
    tx();
    res.json({ success: true });
  });

  // ════════════════════════════════════════════════════════════
  // 教师端：把课程/案例推送到教学班
  // ════════════════════════════════════════════════════════════
  app.get('/api/course-center/teacher/assignments', requireAuth(...TEACHER_ROLES), (req, res) => {
    const session = (req as unknown as { session: AccessSession }).session;
    const resourceType = typeof req.query.resourceType === 'string' ? req.query.resourceType : '';
    const resourceId = typeof req.query.resourceId === 'string' ? req.query.resourceId : '';
    const classId = typeof req.query.classId === 'string' ? req.query.classId : '';

    const where: string[] = [];
    const params: unknown[] = [];

    // 管理员保留全校视图；普通教师可见自己操作的推送，以及推送到自己负责班级的记录。
    // 这样管理员替教师推送后，负责教师账号的「正在教学」和课程计数不会丢失。
    if (!isAdministrator(session)) {
      const actorId = session.userId || session.username || '';
      const username = session.username || '';
      where.push(`(
        a.assigned_by = ?
        OR EXISTS (
          SELECT 1 FROM classes owned
           WHERE owned.id = a.class_id
             AND (
               owned.owner_user_id = ?
               OR (? <> '' AND owned.owner_user_id = ?)
             )
        )
      )`);
      params.push(actorId, actorId, username, username);
    }
    if (resourceType === 'course' || resourceType === 'case') {
      where.push('a.resource_type = ?');
      params.push(resourceType);
    }
    if (resourceId) {
      where.push('a.resource_id = ?');
      params.push(resourceId);
    }
    if (classId) {
      where.push('a.class_id = ?');
      params.push(classId);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const rows = db()
      .prepare(
        `SELECT a.id, a.resource_type, a.resource_id, a.class_id, a.assigned_by,
                a.created_at, a.updated_at,
                cl.name AS class_name,
                (SELECT COUNT(*) FROM class_students cs WHERE cs.class_id = a.class_id) AS student_count,
                u.name AS assigned_by_name,
                CASE a.resource_type
                  WHEN 'course' THEN c.title
                  WHEN 'case' THEN tc.title
                END AS resource_title,
                CASE a.resource_type
                  WHEN 'course' THEN c.cover_asset_id
                  WHEN 'case' THEN tc.cover_asset_id
                END AS cover_asset_id,
                CASE a.resource_type
                  WHEN 'course' THEN c.status
                  WHEN 'case' THEN tc.status
                END AS resource_status,
                CASE a.resource_type
                  WHEN 'course' THEN c.category
                  WHEN 'case' THEN tc.category
                END AS category,
                CASE a.resource_type
                  WHEN 'course' THEN (SELECT COUNT(*) FROM library_lessons l WHERE l.course_id = a.resource_id)
                  WHEN 'case' THEN (SELECT COUNT(*) FROM case_steps s WHERE s.case_id = a.resource_id)
                END AS item_count,
                CASE a.resource_type
                  WHEN 'course' THEN (SELECT COUNT(*) FROM library_manuals m WHERE m.course_id = a.resource_id)
                  ELSE 0
                END AS manual_count,
                ts.current_order AS teaching_current_order,
                ts.completed_orders_json AS teaching_completed_orders,
                ts.status AS teaching_status,
                ts.active_session_id AS teaching_active_session_id,
                ts.last_started_at AS teaching_last_started_at,
                ts.last_taught_at AS teaching_last_taught_at
           FROM course_class_assignments a
           LEFT JOIN classes cl ON cl.id = a.class_id
           LEFT JOIN users u ON u.id = a.assigned_by
           LEFT JOIN library_courses c ON a.resource_type = 'course' AND c.id = a.resource_id
           LEFT JOIN teaching_cases tc ON a.resource_type = 'case' AND tc.id = a.resource_id
           LEFT JOIN course_teaching_state ts
             ON ts.class_id = a.class_id
            AND ts.resource_type = a.resource_type
            AND ts.resource_id = a.resource_id
           ${whereSql}
          ORDER BY a.created_at DESC, a.rowid DESC`,
      )
      .all(...params);
    res.json({ assignments: rows });
  });

  app.post('/api/course-center/teacher/assignments', requireAuth(...TEACHER_ROLES), (req, res) => {
    const session = (req as unknown as { session: AccessSession }).session;
    const resourceType: CcResourceType = req.body?.resourceType === 'case' ? 'case' : 'course';
    const resourceId = String(req.body?.resourceId || '').trim();
    const classId = String(req.body?.classId || '').trim();

    if (!resourceId || !classId) {
      return res.status(400).json({ error: '请选择课程资源和教学班' });
    }

    const resource = resourceType === 'course'
      ? db().prepare('SELECT id,title,status FROM library_courses WHERE id=?').get(resourceId)
      : db().prepare('SELECT id,title,status FROM teaching_cases WHERE id=?').get(resourceId);
    if (!resource) return res.status(404).json({ error: '课程资源不存在' });
    if ((resource as { status?: string }).status !== 'published') {
      return res.status(400).json({ error: '请先发布该内容，再推送给班级' });
    }

    const classDecision = authorizeClass(db(), session, classId, 'staff');
    if (rejectUnless(res, classDecision)) return;

    const existing = db()
      .prepare(
        `SELECT id FROM course_class_assignments
          WHERE resource_type=? AND resource_id=? AND class_id=?`,
      )
      .get(resourceType, resourceId, classId) as { id: string } | undefined;
    if (existing) {
      return res.json({ success: true, id: existing.id, duplicated: true });
    }

    const id = uid('cca');
    const ts = nowIso();
    db()
      .prepare(
        `INSERT INTO course_class_assignments
           (id,resource_type,resource_id,class_id,assigned_by,created_at,updated_at)
         VALUES (?,?,?,?,?,?,?)`,
      )
      .run(id, resourceType, resourceId, classId, session.userId || session.username || null, ts, ts);
    res.json({ success: true, id });
  });

  app.delete('/api/course-center/teacher/assignments/:id', requireAuth(...TEACHER_ROLES), (req, res) => {
    const session = (req as unknown as { session: AccessSession }).session;
    const row = db()
      .prepare('SELECT class_id FROM course_class_assignments WHERE id=?')
      .get(req.params.id) as { class_id: string } | undefined;
    if (!row) return res.status(404).json({ error: '推送记录不存在' });

    const decision = authorizeClass(db(), session, row.class_id, 'staff');
    if (rejectUnless(res, decision)) return;

    db().prepare('DELETE FROM course_class_assignments WHERE id=?').run(req.params.id);
    res.json({ success: true });
  });

  // ════════════════════════════════════════════════════════════
  // 教师端：按班授课、课时进度与上课记录
  // ════════════════════════════════════════════════════════════
  app.get(
    '/api/course-center/teacher/assignments/:id/teaching',
    requireAuth(...TEACHER_ROLES),
    (req, res) => {
      try {
        const session = (req as unknown as { session: AccessSession }).session;
        const assignment = db()
          .prepare('SELECT class_id FROM course_class_assignments WHERE id=?')
          .get(req.params.id) as { class_id: string } | undefined;
        if (!assignment) return res.status(404).json({ error: '推送记录不存在' });

        const decision = authorizeClass(db(), session, assignment.class_id, 'staff');
        if (rejectUnless(res, decision)) return;

        res.json(getTeachingDetail(db(), req.params.id));
      } catch (error) {
        if (error instanceof TeachingError) return res.status(error.status).json({ error: error.message });
        sendSafeError(res, error);
      }
    },
  );

  app.post(
    '/api/course-center/teacher/teaching-sessions/start',
    requireAuth(...TEACHER_ROLES),
    (req, res) => {
      try {
        const session = (req as unknown as { session: AccessSession }).session;
        const assignmentId = String(req.body?.assignmentId || '').trim();
        const assignment = db()
          .prepare('SELECT class_id FROM course_class_assignments WHERE id=?')
          .get(assignmentId) as { class_id: string } | undefined;
        if (!assignment) return res.status(404).json({ error: '推送记录不存在' });

        const decision = authorizeClass(db(), session, assignment.class_id, 'staff');
        if (rejectUnless(res, decision)) return;

        const result = startTeachingSession(db(), {
          assignmentId,
          teacherId: session.userId || session.username || '',
          startOrder: req.body?.startOrder,
          note: req.body?.note,
        });
        res.json({ success: true, ...result });
      } catch (error) {
        if (error instanceof TeachingError) return res.status(error.status).json({ error: error.message });
        sendSafeError(res, error);
      }
    },
  );

  app.post(
    '/api/course-center/teacher/teaching-sessions/:id/progress',
    requireAuth(...TEACHER_ROLES),
    (req, res) => {
      try {
        const session = (req as unknown as { session: AccessSession }).session;
        const record = db()
          .prepare('SELECT class_id FROM course_teaching_sessions WHERE id=?')
          .get(req.params.id) as { class_id: string } | undefined;
        if (!record) return res.status(404).json({ error: '上课记录不存在' });

        const decision = authorizeClass(db(), session, record.class_id, 'staff');
        if (rejectUnless(res, decision)) return;

        const result = updateTeachingProgress(db(), req.params.id, {
          currentOrder: req.body?.currentOrder,
          completedOrders: Array.isArray(req.body?.completedOrders) ? req.body.completedOrders : undefined,
          completeCurrent: Boolean(req.body?.completeCurrent),
          goNext: Boolean(req.body?.goNext),
        });
        res.json({ success: true, ...result });
      } catch (error) {
        if (error instanceof TeachingError) return res.status(error.status).json({ error: error.message });
        sendSafeError(res, error);
      }
    },
  );

  app.post(
    '/api/course-center/teacher/teaching-sessions/:id/end',
    requireAuth(...TEACHER_ROLES),
    (req, res) => {
      try {
        const session = (req as unknown as { session: AccessSession }).session;
        const record = db()
          .prepare('SELECT class_id FROM course_teaching_sessions WHERE id=?')
          .get(req.params.id) as { class_id: string } | undefined;
        if (!record) return res.status(404).json({ error: '上课记录不存在' });

        const decision = authorizeClass(db(), session, record.class_id, 'staff');
        if (rejectUnless(res, decision)) return;

        const result = endTeachingSession(db(), req.params.id, req.body?.note);
        res.json({ success: true, ...result });
      } catch (error) {
        if (error instanceof TeachingError) return res.status(error.status).json({ error: error.message });
        sendSafeError(res, error);
      }
    },
  );

  app.put(
    '/api/course-center/teacher/teaching-state',
    requireAuth(...TEACHER_ROLES),
    (req, res) => {
      try {
        const session = (req as unknown as { session: AccessSession }).session;
        const assignmentId = String(req.body?.assignmentId || '').trim();
        const assignment = db()
          .prepare('SELECT class_id FROM course_class_assignments WHERE id=?')
          .get(assignmentId) as { class_id: string } | undefined;
        if (!assignment) return res.status(404).json({ error: '推送记录不存在' });

        const decision = authorizeClass(db(), session, assignment.class_id, 'staff');
        if (rejectUnless(res, decision)) return;

        const state = updateTeachingStateManually(db(), {
          assignmentId,
          currentOrder: req.body?.currentOrder,
          completedOrders: Array.isArray(req.body?.completedOrders)
            ? req.body.completedOrders
            : undefined,
        });
        res.json({ success: true, state });
      } catch (error) {
        if (error instanceof TeachingError) return res.status(error.status).json({ error: error.message });
        sendSafeError(res, error);
      }
    },
  );

  // ════════════════════════════════════════════════════════════
  // 学生端：仅浏览本班被推送的已发布内容
  // ════════════════════════════════════════════════════════════
  app.get('/api/course-center/courses', requireAuth(), (req, res) => {
    const session = (req as unknown as { session: AccessSession }).session;
    const studentId = resolveStudentId(session);
    const classId = typeof req.query.classId === 'string' ? req.query.classId.trim() : '';

    if (session?.role === 'student') {
      const params: string[] = [studentId];
      const classFilter = classId ? ' AND a.class_id = ?' : '';
      if (classId) params.push(classId);
      const courses = db()
        .prepare(
          `SELECT c.id,c.title,c.subtitle,c.category,c.summary,c.cover_asset_id,c.updated_at,
                  (SELECT COUNT(*) FROM library_lessons l WHERE l.course_id=c.id) AS lesson_count,
                  GROUP_CONCAT(DISTINCT cl.name) AS class_names,
                  GROUP_CONCAT(DISTINCT a.class_id) AS class_ids,
                  MAX(a.created_at) AS assigned_at
             FROM library_courses c
             JOIN course_class_assignments a
               ON a.resource_type='course' AND a.resource_id=c.id
             JOIN classes cl ON cl.id=a.class_id
             JOIN class_students cs ON cs.class_id=a.class_id AND cs.student_id=?
            WHERE c.status='published'${classFilter}
            GROUP BY c.id
            ORDER BY assigned_at DESC, c.updated_at DESC`,
        )
        .all(...params);
      return res.json({ courses });
    }

    const courses = db()
      .prepare(
        `SELECT c.id,c.title,c.subtitle,c.category,c.summary,c.cover_asset_id,c.updated_at,
                (SELECT COUNT(*) FROM library_lessons l WHERE l.course_id=c.id) AS lesson_count
         FROM library_courses c WHERE c.status='published'
         ORDER BY c.sort_order ASC, c.updated_at DESC`,
      )
      .all();
    res.json({ courses });
  });

  app.get('/api/course-center/courses/:id', requireAuth(), (req, res) => {
    const session = (req as unknown as { session: AccessSession }).session;
    const studentId = resolveStudentId(session);
    if (
      session?.role === 'student'
      && !studentCanAccessResource(studentId, 'course', req.params.id)
    ) {
      return res.status(404).json({ error: '课程不存在或未推送到你的班级' });
    }

    const course = db()
      .prepare("SELECT * FROM library_courses WHERE id=? AND status='published'")
      .get(req.params.id);
    if (!course) return res.status(404).json({ error: '课程不存在或未发布' });
    const lessons = db()
      .prepare('SELECT * FROM library_lessons WHERE course_id=? ORDER BY sort_order, rowid')
      .all(req.params.id)
      .map((r: any) => mapLesson(r));
    const manuals = db()
      .prepare('SELECT id,title,file_asset_id,created_at FROM library_manuals WHERE course_id=? ORDER BY sort_order')
      .all(req.params.id);
    res.json({ course, lessons, manuals });
  });

  app.get('/api/course-center/cases', requireAuth(), (req, res) => {
    const session = (req as unknown as { session: AccessSession }).session;
    const studentId = resolveStudentId(session);
    const classId = typeof req.query.classId === 'string' ? req.query.classId.trim() : '';

    if (session?.role === 'student') {
      const params: string[] = [studentId];
      const classFilter = classId ? ' AND a.class_id = ?' : '';
      if (classId) params.push(classId);
      const cases = db()
        .prepare(
          `SELECT c.id,c.title,c.category,c.summary,c.cover_asset_id,c.tags,c.updated_at,
                  (SELECT COUNT(*) FROM case_steps s WHERE s.case_id=c.id) AS step_count,
                  GROUP_CONCAT(DISTINCT cl.name) AS class_names,
                  GROUP_CONCAT(DISTINCT a.class_id) AS class_ids,
                  MAX(a.created_at) AS assigned_at
             FROM teaching_cases c
             JOIN course_class_assignments a
               ON a.resource_type='case' AND a.resource_id=c.id
             JOIN classes cl ON cl.id=a.class_id
             JOIN class_students cs ON cs.class_id=a.class_id AND cs.student_id=?
            WHERE c.status='published'${classFilter}
            GROUP BY c.id
            ORDER BY assigned_at DESC, c.updated_at DESC`,
        )
        .all(...params)
        .map((r: any) => ({ ...r, tags: parseJsonArray(r.tags) }));
      return res.json({ cases });
    }

    const cases = db()
      .prepare(
        `SELECT c.id,c.title,c.category,c.summary,c.cover_asset_id,c.tags,c.updated_at,
                (SELECT COUNT(*) FROM case_steps s WHERE s.case_id=c.id) AS step_count
         FROM teaching_cases c WHERE c.status='published'
         ORDER BY c.sort_order ASC, c.updated_at DESC`,
      )
      .all()
      .map((r: any) => ({ ...r, tags: parseJsonArray(r.tags) }));
    res.json({ cases });
  });

  app.get('/api/course-center/cases/:id', requireAuth(), (req, res) => {
    const session = (req as unknown as { session: AccessSession }).session;
    const studentId = resolveStudentId(session);
    if (
      session?.role === 'student'
      && !studentCanAccessResource(studentId, 'case', req.params.id)
    ) {
      return res.status(404).json({ error: '案例不存在或未推送到你的班级' });
    }

    const row = db()
      .prepare("SELECT * FROM teaching_cases WHERE id=? AND status='published'")
      .get(req.params.id) as Record<string, unknown> | undefined;
    if (!row) return res.status(404).json({ error: '案例不存在或未发布' });
    const steps = db()
      .prepare('SELECT * FROM case_steps WHERE case_id=? ORDER BY step_no')
      .all(req.params.id)
      .map((s: any) => mapCaseStep(s));
    res.json({ case: { ...row, tags: parseJsonArray(row.tags) }, steps });
  });

  // ── 课时进度 ────────────────────────────────────────────────
  app.get('/api/course-center/progress/course/:id', requireAuth(), (req, res) => {
    const session = (req as unknown as { session?: AccessSession }).session;
    if (session?.role === 'student') {
      const studentId = resolveStudentId(session);
      if (!studentCanAccessResource(studentId, 'course', req.params.id)) {
        return res.status(404).json({ error: '课程不存在或未推送到你的班级' });
      }
    }
    const studentId = sessionUserId(req);
    const rows = db()
      .prepare(
        `SELECT p.lesson_id, p.position_sec, p.completed, p.completed_at, p.updated_at
         FROM course_lesson_progress p
         JOIN library_lessons l ON l.id = p.lesson_id
         WHERE l.course_id=? AND p.student_id=?`,
      )
      .all(req.params.id, studentId);
    const map: Record<string, unknown> = {};
    for (const r of rows as Array<Record<string, unknown>>) map[r.lesson_id as string] = r;
    res.json({ progress: map });
  });

  app.post('/api/course-center/progress/lesson', requireAuth(), (req, res) => {
    const session = (req as unknown as { session?: AccessSession }).session;
    const studentId = sessionUserId(req);
    const { lessonId, positionSec, completed } = req.body || {};
    if (!lessonId) return res.status(400).json({ error: 'lessonId 必填' });
    if (
      session?.role === 'student'
      && !studentCanAccessCourseLesson(resolveStudentId(session), String(lessonId))
    ) {
      return res.status(404).json({ error: '课时不存在或未推送到你的班级' });
    }
    const existing = db()
      .prepare('SELECT id, completed FROM course_lesson_progress WHERE student_id=? AND lesson_id=?')
      .get(studentId, lessonId) as { id: string; completed: number } | undefined;
    const ts = nowIso();
    const isDone = completed ? 1 : existing?.completed || 0;
    if (existing) {
      db()
        .prepare(
          `UPDATE course_lesson_progress
             SET position_sec=?, completed=?, completed_at=COALESCE(completed_at, ?), updated_at=?
           WHERE id=?`,
        )
        .run(Number(positionSec) || 0, isDone, isDone ? ts : null, ts, existing.id);
    } else {
      db()
        .prepare(
          `INSERT INTO course_lesson_progress
             (id,student_id,lesson_id,position_sec,completed,completed_at,updated_at)
           VALUES (?,?,?,?,?,?,?)`,
        )
        .run(uid('clp'), studentId, lessonId, Number(positionSec) || 0, isDone, isDone ? ts : null, ts);
    }
    res.json({ success: true, completed: Boolean(isDone) });
  });

  // ── 案例进度 ────────────────────────────────────────────────
  app.get('/api/course-center/cases/:id/progress', requireAuth(), (req, res) => {
    const session = (req as unknown as { session?: AccessSession }).session;
    if (
      session?.role === 'student'
      && !studentCanAccessResource(resolveStudentId(session), 'case', req.params.id)
    ) {
      return res.status(404).json({ error: '案例不存在或未推送到你的班级' });
    }
    const studentId = sessionUserId(req);
    const row = db()
      .prepare('SELECT * FROM case_progress WHERE student_id=? AND case_id=?')
      .get(studentId, req.params.id);
    if (!row) return res.json({ progress: null });
    const r = row as Record<string, unknown>;
    res.json({
      progress: {
        currentStep: r.current_step,
        completedSteps: parseJsonArray(r.completed_steps),
        interactions: parseJsonArray(r.interactions_json),
        quizScore: r.quiz_score,
        status: r.status,
        updatedAt: r.updated_at,
      },
    });
  });

  app.post('/api/course-center/cases/:id/progress', requireAuth(), (req, res) => {
    const session = (req as unknown as { session?: AccessSession }).session;
    if (
      session?.role === 'student'
      && !studentCanAccessResource(resolveStudentId(session), 'case', req.params.id)
    ) {
      return res.status(404).json({ error: '案例不存在或未推送到你的班级' });
    }
    const studentId = sessionUserId(req);
    const caseId = req.params.id;
    const b = req.body || {};
    const existing = db()
      .prepare('SELECT id FROM case_progress WHERE student_id=? AND case_id=?')
      .get(studentId, caseId) as { id: string } | undefined;
    const ts = nowIso();
    const completedSteps = JSON.stringify(parseJsonArray(b.completedSteps));
    const interactions = JSON.stringify(
      b.interactions && typeof b.interactions === 'object' ? b.interactions : {},
    );
    if (existing) {
      db()
        .prepare(
          `UPDATE case_progress SET current_step=?, completed_steps=?, interactions_json=?,
             quiz_score=COALESCE(?, quiz_score), status=?, updated_at=? WHERE id=?`,
        )
        .run(
          Number(b.currentStep) || 1,
          completedSteps,
          interactions,
          b.quizScore ?? null,
          b.status === 'done' ? 'done' : 'in_progress',
          ts,
          existing.id,
        );
    } else {
      db()
        .prepare(
          `INSERT INTO case_progress
             (id,student_id,case_id,current_step,completed_steps,interactions_json,quiz_score,status,updated_at)
           VALUES (?,?,?,?,?,?,?,?,?)`,
        )
        .run(
          uid('cp'),
          studentId,
          caseId,
          Number(b.currentStep) || 1,
          completedSteps,
          interactions,
          b.quizScore ?? null,
          b.status === 'done' ? 'done' : 'in_progress',
          ts,
        );
    }
    res.json({ success: true });
  });
}
