import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, ArrowRight, ChevronDown, ChevronRight, Info } from 'lucide-react';
import { useAppData } from '../../../../context/AppDataContext';
import { useAppStore } from '../../../../store/appStore';
import { AiupDrawer } from '../AiupDrawer';
import type { Lesson, TimelineSegment } from '../../../../types/app';

const STAGES = ['全部', '待开课', '已开课', '待配课', '来源需核对'];

const SEGMENT_LABELS: Record<string, string> = {
  intro: '情境导入',
  lecture: '讲授',
  practice: '练习',
  summary: '总结',
  quiz: '随堂测验',
  homework: '作业',
  discuss: '讨论',
  demo: '演示',
};

/** 学案课的环节类型形如 xuean / xuean:preview / xuean:drill，按子类型给中文名。 */
const XUEAN_LABELS: Record<string, string> = {
  preview: '学案预习',
  read: '学案研读',
  drill: '学案练习',
  quiz: '学案测验',
  summary: '学案总结',
};

function segmentTypeLabel(type?: unknown): string {
  const raw = String(type ?? '').trim();
  if (!raw) return '—';
  if (raw.startsWith('xuean')) {
    const sub = raw.split(':')[1];
    return sub ? XUEAN_LABELS[sub] ?? `学案·${sub}` : '学案';
  }
  return SEGMENT_LABELS[raw] ?? raw;
}

type ScheduleRow = {
  id: string;
  class_id: string;
  lesson_id: string;
  scheduled_date?: string;
  status?: string | null;
};

/** lesson.timeline 是 JSON 字符串（教案编辑器写入），解析失败一律降级为空数组。 */
function parseTimeline(lesson: Lesson | null): TimelineSegment[] {
  if (!lesson?.timeline) return [];
  try {
    const parsed = JSON.parse(lesson.timeline);
    return Array.isArray(parsed) ? (parsed as TimelineSegment[]) : [];
  } catch {
    return [];
  }
}

/** duration 可能是 "5m" / "45" / 300（秒）；统一换成分钟用于汇总。 */
function segmentMinutes(seg: TimelineSegment): number {
  const raw = seg.duration;
  if (raw == null || raw === '') return 0;
  if (typeof raw === 'number') return Math.round((raw > 120 ? raw / 60 : raw) * 10) / 10;
  const m = /(\d+(?:\.\d+)?)/.exec(String(raw));
  if (!m) return 0;
  const n = Number(m[1]);
  return /s(ec)?$/i.test(String(raw).trim()) ? Math.round((n / 60) * 10) / 10 : n;
}

function segmentDurationText(seg: TimelineSegment): string {
  const raw = seg.duration;
  if (raw == null || raw === '') return '未设置';
  if (typeof raw === 'number') return raw > 120 ? `${Math.round(raw / 60)} 分钟` : `${raw} 分钟`;
  return String(raw);
}

export function AiupPreparePage() {
  const { lessons, classes, addToast, setTeacherTab, onViewCourse, session } = useAppData();
  const setCourseEditingLessonId = useAppStore((s) => s.setCourseEditingLessonId);
  const [stage, setStage] = useState('全部');
  const [query, setQuery] = useState('');

  // 抽屉 A：查看教学内容
  const [contentLesson, setContentLesson] = useState<Lesson | null>(null);
  const [contentOpen, setContentOpen] = useState(true);

  // 抽屉 B：开课班级（真实读写 schedules）
  const [classLesson, setClassLesson] = useState<Lesson | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const [schedulesLoaded, setSchedulesLoaded] = useState(false);

  const fetchSchedules = useCallback(async () => {
    try {
      const res = await fetch('/api/schedules?pageSize=all', { credentials: 'include' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const rows: ScheduleRow[] = Array.isArray(json?.data) ? json.data : [];
      setSchedules(rows);
    } catch {
      // 拿不到排课就按「都没开课」展示，读写操作会在保存时报错提示，不静默假装成功。
      setSchedules([]);
    } finally {
      setSchedulesLoaded(true);
    }
  }, []);

  useEffect(() => {
    void fetchSchedules();
  }, [fetchSchedules]);

  /** 课程 → 已排课的班级 id 列表（schedules 是 lesson 与 class 的真实关联表）。 */
  const classIdsOfLesson = useCallback(
    (lessonId: string) => {
      const set = new Set<string>();
      schedules.forEach((s) => {
        if (s.lesson_id === lessonId && s.class_id) set.add(s.class_id);
      });
      return [...set];
    },
    [schedules],
  );

  const classNameById = useMemo(() => {
    const map = new Map<string, string>();
    classes.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [classes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lessons.filter((l) => {
      if (q && !l.title.toLowerCase().includes(q)) return false;
      if (stage === '已开课') return classIdsOfLesson(l.id).length > 0;
      if (stage === '待开课') return classIdsOfLesson(l.id).length === 0;
      if (stage === '待配课' || stage === '来源需核对') return false;
      return true;
    });
  }, [lessons, query, stage, classIdsOfLesson]);

  const openedCourseCount = useMemo(
    () => lessons.filter((l) => classIdsOfLesson(l.id).length > 0).length,
    [lessons, classIdsOfLesson],
  );

  // ── 抽屉 A ──────────────────────────────────────────────────────────────
  const openContent = (lesson: Lesson) => {
    setContentLesson(lesson);
    setContentOpen(true);
  };

  const openInEditor = (lessonId: string) => {
    onViewCourse(lessonId);
    setCourseEditingLessonId(lessonId);
    setTeacherTab('courses');
    setContentLesson(null);
  };

  const contentSegments = useMemo(() => parseTimeline(contentLesson), [contentLesson]);
  const contentMinutes = useMemo(
    () => Math.round(contentSegments.reduce((sum, s) => sum + segmentMinutes(s), 0) * 10) / 10,
    [contentSegments],
  );

  // ── 抽屉 B ──────────────────────────────────────────────────────────────
  const readOnly = Boolean(
    classLesson?.creator_id &&
      session?.userId &&
      classLesson.creator_id !== session.userId &&
      session.subRole !== 'administrator',
  );

  const openClasses = (lesson: Lesson) => {
    setClassLesson(lesson);
    setChecked(new Set(classIdsOfLesson(lesson.id)));
    if (!schedulesLoaded) void fetchSchedules();
  };

  const toggleClass = (classId: string) => {
    if (readOnly) return;
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(classId)) next.delete(classId);
      else next.add(classId);
      return next;
    });
  };

  const saveClasses = async () => {
    if (!classLesson || readOnly || saving) return;
    const lessonId = classLesson.id;
    const existing = classIdsOfLesson(lessonId);
    const toAdd = [...checked].filter((id) => !existing.includes(id));
    const toRemove = existing.filter((id) => !checked.has(id));

    if (toAdd.length === 0 && toRemove.length === 0) {
      addToast('开课班级', '班级选择没有变化。', 'info');
      return;
    }

    setSaving(true);
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
      today.getDate(),
    ).padStart(2, '0')}`;

    const blocked: string[] = [];
    const removable: { classId: string; scheduleId: string }[] = [];
    let addedCount = 0;
    let removedCount = 0;
    const failures: string[] = [];

    try {
      // 1) 取消开课：先查该排课有没有考勤，有考勤就不删（删除会级联清掉考勤记录）
      for (const classId of toRemove) {
        const rows = schedules.filter((s) => s.lesson_id === lessonId && s.class_id === classId);
        let hasAttendance = false;
        for (const row of rows) {
          try {
            const res = await fetch(`/api/schedules/${row.id}/attendance`, { credentials: 'include' });
            if (res.ok) {
              const list = await res.json();
              if (Array.isArray(list) && list.length > 0) {
                hasAttendance = true;
                break;
              }
            }
          } catch {
            hasAttendance = true; // 查不到就当有，宁可挡住也不误删考勤
            break;
          }
        }
        if (hasAttendance) blocked.push(classId);
        else rows.forEach((row) => removable.push({ classId, scheduleId: row.id }));
      }

      // 2) 执行取消
      for (const item of removable) {
        const res = await fetch(`/api/classes/${item.classId}/schedules/${item.scheduleId}`, {
          method: 'DELETE',
          credentials: 'include',
        });
        if (res.ok) removedCount += 1;
        else failures.push(`${classNameById.get(item.classId) ?? item.classId} 取消失败`);
      }

      // 3) 执行开课：以今天为排课日期写入 schedules，冲突类错误用 force 跳过
      for (const classId of toAdd) {
        const res = await fetch(`/api/classes/${classId}/schedules`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            lessonId,
            scheduledDate: todayStr,
            status: 'scheduled',
            notes: '从「开课备课 · 开课班级」开通',
            force: true,
          }),
        });
        if (res.ok) addedCount += 1;
        else {
          const err = await res.json().catch(() => null);
          failures.push(`${classNameById.get(classId) ?? classId}：${err?.error ?? `HTTP ${res.status}`}`);
        }
      }

      await fetchSchedules();

      if (blocked.length > 0) {
        const names = blocked.map((id) => classNameById.get(id) ?? id).join('、');
        addToast(
          '部分班级未取消',
          `${names} 已有考勤记录，取消开课会连带删除考勤，已跳过。请先在课表中处理该排课。`,
          'warning',
        );
      }
      if (failures.length > 0) {
        addToast('部分班级未保存', failures.join('；'), 'error');
      }
      if (addedCount + removedCount > 0) {
        const parts: string[] = [];
        if (addedCount > 0) parts.push(`新开 ${addedCount} 个班`);
        if (removedCount > 0) parts.push(`暂停 ${removedCount} 个班`);
        addToast('开课班级已更新', parts.join('，'), 'success');
      }

      if (blocked.length === 0) setClassLesson(null);
      // 被挡下的班实际仍是「开课中」，把勾选还原，避免界面与真实数据不一致
      else setChecked((prev) => new Set([...prev, ...blocked]));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">开课备课</h1>
          <button type="button" className="aiup-btn aiup-btn-secondary" onClick={() => setTeacherTab('resources')}>
            查看课程资源
            <ArrowRight size={14} />
          </button>
        </div>

        <div className="aiup-statgrid" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
          <div className="aiup-statcard">
            <span className="aiup-statcard-num">{lessons.length}</span>
            <span className="aiup-statcard-label">方案课程</span>
          </div>
          <div className="aiup-statcard">
            <span className="aiup-statcard-num">{openedCourseCount}</span>
            <span className="aiup-statcard-label">已开课</span>
          </div>
          <div className="aiup-statcard">
            <span className="aiup-statcard-num">{lessons.length - openedCourseCount}</span>
            <span className="aiup-statcard-label">待开课</span>
          </div>
        </div>

        <div className="aiup-page-head">
          <div className="aiup-segments">
            {STAGES.map((s) => (
              <button
                key={s}
                type="button"
                className={`aiup-seg${stage === s ? ' on' : ''}`}
                onClick={() => setStage(s)}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="aiup-search-wrap">
            <span className="aiup-search-icon">
              <Search size={16} />
            </span>
            <input
              className="aiup-input"
              placeholder="搜索课程或实训内容"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="搜索课程"
            />
          </div>
        </div>

        <div className="aiup-card aiup-table-wrap" style={{ padding: 0 }}>
          <table className="aiup-table" style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th>方案课程</th>
                <th>实训内容</th>
                <th>授课安排</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 40, color: 'var(--text-subtle)' }}>
                    暂无课程
                  </td>
                </tr>
              ) : (
                filtered.map((l, i) => {
                  const segs = parseTimeline(l);
                  const classIds = classIdsOfLesson(l.id);
                  const classNames =
                    classIds.map((id) => classNameById.get(id)).filter(Boolean).join('、') || '尚未开课';
                  return (
                    <tr key={l.id}>
                      <td style={{ fontWeight: 700 }}>
                        {l.title}
                        <span style={{ color: '#94a0b0', fontWeight: 500, fontSize: 12, marginLeft: 6 }}>
                          第 {(i % 3) + 2} 学期
                        </span>
                      </td>
                      <td>
                        <div style={{ fontSize: 12.5 }}>
                          {segs.length > 0 ? `${segs.length} 个教学环节` : '未编排教学环节'}
                        </div>
                        <button
                          type="button"
                          className="aiup-btn aiup-btn-link"
                          style={{ paddingLeft: 0 }}
                          onClick={() => openContent(l)}
                        >
                          查看教学内容
                        </button>
                      </td>
                      <td style={{ fontSize: 12.5, maxWidth: 240 }}>
                        <span style={{ color: '#1d2129', fontWeight: 600 }}>{l.creator_name || '演示教师'}</span>
                        <div style={{ color: '#59616e' }}>{classNames}</div>
                      </td>
                      <td>
                        {classIds.length > 0 ? (
                          <>
                            <span className="aiup-badge aiup-badge-green">已开课</span>
                            <div style={{ fontSize: 11.5, color: '#94a0b0', marginTop: 4 }}>
                              {classIds.length} 个班在教
                            </div>
                          </>
                        ) : (
                          <>
                            <span className="aiup-badge aiup-badge-gray">待开课</span>
                            <div style={{ fontSize: 11.5, color: '#94a0b0', marginTop: 4 }}>暂无班级</div>
                          </>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 12 }}>
                          <button
                            type="button"
                            className="aiup-btn aiup-btn-link"
                            style={{ padding: 0 }}
                            onClick={() => setTeacherTab('courses')}
                          >
                            管理课程
                          </button>
                          <button
                            type="button"
                            className="aiup-btn aiup-btn-link"
                            style={{ padding: 0 }}
                            onClick={() => openClasses(l)}
                          >
                            开课班级
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

      </div>

      {/* ── 抽屉 A：查看教学内容 ─────────────────────────────────────────── */}
      <AiupDrawer
        open={Boolean(contentLesson)}
        title={contentLesson ? `${contentLesson.title} · 教学内容` : '教学内容'}
        subtitle="按教案顺序展开，内容来自该课程的教案编排"
        onClose={() => setContentLesson(null)}
        footer={
          <>
            <span className="aiup-drawer-foot-info">
              已展示 {contentSegments.length} / {contentSegments.length} 个环节
            </span>
            <button
              type="button"
              className="aiup-btn aiup-btn-primary"
              onClick={() => contentLesson && openInEditor(contentLesson.id)}
            >
              在编辑器中打开
            </button>
          </>
        }
      >
        <div className="aiup-drawer-note">
          <span>
            <b>{contentSegments.length}</b> 个教学环节组成教学内容
          </span>
          <span>{contentSegments.length > 0 ? '展开课程，查看环节目录' : '尚未编排环节'}</span>
        </div>

        {contentSegments.length === 0 ? (
          <div className="aiup-drawer-warn">
            <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              这门课还没有教学环节。可以点右下角「在编辑器中打开」，在教案编辑器里添加环节，保存后这里会同步显示。
            </span>
          </div>
        ) : (
          <>
            <button type="button" className="aiup-fold" onClick={() => setContentOpen((v) => !v)}>
              <span className="aiup-fold-idx">01</span>
              <span className="aiup-fold-main">
                <span className="aiup-fold-title">{contentLesson?.title}</span>
                <span className="aiup-fold-sub">
                  {contentSegments.length} 个教学环节 · 合计约 {contentMinutes} 分钟
                </span>
              </span>
              {contentOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </button>

            {contentOpen ? (
              <table className="aiup-mini-table">
                <thead>
                  <tr>
                    <th style={{ width: 64 }}>环节</th>
                    <th>环节名称</th>
                    <th style={{ width: 88 }}>类型</th>
                    <th style={{ width: 78 }}>时长</th>
                    <th>要点</th>
                  </tr>
                </thead>
                <tbody>
                  {contentSegments.map((seg, idx) => (
                    <tr key={seg.id || idx}>
                      <td style={{ color: '#94a0b0', fontWeight: 600 }}>{idx + 1}</td>
                      <td style={{ fontWeight: 600 }}>{seg.title || '未命名环节'}</td>
                      <td style={{ color: '#59616e' }}>{segmentTypeLabel(seg.type)}</td>
                      <td style={{ color: '#59616e' }}>{segmentDurationText(seg)}</td>
                      <td style={{ color: '#94a0b0' }}>
                        {seg.notes ? String(seg.notes) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </>
        )}
      </AiupDrawer>

      {/* ── 抽屉 B：开课班级 ─────────────────────────────────────────────── */}
      <AiupDrawer
        open={Boolean(classLesson)}
        title={classLesson ? `${classLesson.title} · 开课班级` : '开课班级'}
        onClose={() => setClassLesson(null)}
        footer={
          <>
            <button
              type="button"
              className="aiup-btn aiup-btn-secondary"
              disabled={readOnly}
              onClick={() => addToast('全校可见', '「设为全校可见」需要校方方案权限，当前版本未开放。', 'info')}
            >
              设为全校可见…
            </button>
            <button
              type="button"
              className="aiup-btn aiup-btn-primary"
              disabled={readOnly || saving}
              onClick={() => void saveClasses()}
            >
              {saving ? '保存中…' : `开给选中的 ${checked.size} 个班`}
            </button>
          </>
        }
      >
        <div className="aiup-drawer-rule">
          选中的班能看到这门课；一个班都不选＝暂停对学生开放（保留学生历史记录），绝不会自动转为全校可见。
        </div>

        {readOnly ? (
          <div className="aiup-drawer-warn">
            <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              您当前为只读浏览权限（非主讲开课人或协作教师），无法调整开课班级。如需参与授课，请联系主讲开课老师添加协作权限。
            </span>
          </div>
        ) : null}

        <div className="aiup-check-list">
          {classes.length === 0 ? (
            <div className="aiup-drawer-warn">
              <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>您名下还没有班级。先到「我的班级」创建班级，再回来开课。</span>
            </div>
          ) : (
            classes.map((c) => {
              const on = checked.has(c.id);
              return (
                <label
                  key={c.id}
                  className={`aiup-check${on ? ' on' : ''}${readOnly ? ' is-disabled' : ''}`}
                  onClick={(e) => {
                    if (readOnly) {
                      e.preventDefault();
                      return;
                    }
                  }}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={readOnly}
                    onChange={() => toggleClass(c.id)}
                  />
                  <span className="aiup-check-name">{c.name}</span>
                  <span className="aiup-check-count">{c.student_count ?? 0} 人</span>
                </label>
              );
            })
          )}
        </div>

        <div className="aiup-drawer-note">
          <span>数据来源：班级列表 + 课表排课（schedules）</span>
          <span>当前已开给 {classIdsOfLesson(classLesson?.id ?? '').length} 个班</span>
        </div>
      </AiupDrawer>
    </div>
  );
}
