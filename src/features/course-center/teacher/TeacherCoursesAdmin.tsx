import React, { useCallback, useEffect, useState } from 'react';
import { ccApi, mediaUrl, formatDuration } from '../api';
import { UploadButton, useCcToast, CcToast, StatusBadge } from './shared';
import TeacherPreview from './TeacherPreview';
import AssignResourceDialog, { type AssignResourceTarget } from './AssignResourceDialog';
import CreateTitleDialog from './CreateTitleDialog';

type Course = any;
type Lesson = any;
type Manual = any;

const CATEGORIES = ['AIGC', '提示词工程', 'AI 视频', 'AI 绘画', 'AI 音频', '本校自建'];

export default function TeacherCoursesAdmin({
  initialEditingId = null,
  onEditingChange,
}: {
  initialEditingId?: string | null;
  onEditingChange?: (editing: boolean) => void;
}) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(initialEditingId);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [pushTarget, setPushTarget] = useState<AssignResourceTarget | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [toast, showToast] = useCcToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await ccApi.get('/teacher/courses');
      setCourses(d.courses || []);
    } catch (e) {
      showToast(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    onEditingChange?.(Boolean(editingId));
    return () => onEditingChange?.(false);
  }, [editingId, onEditingChange]);

  const createCourse = async (title: string) => {
    setCreating(true);
    setCreateError(null);
    try {
      const d = await ccApi.post('/teacher/courses', { title });
      await load();
      setCreateOpen(false);
      setEditingId(d.id);
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : '创建失败');
    } finally {
      setCreating(false);
    }
  };

  const removeCourse = async (c: Course) => {
    if (!window.confirm(`确定删除课程「${c.title}」及其全部课时吗？此操作不可恢复。`)) return;
    await ccApi.del(`/teacher/courses/${c.id}`);
    showToast('已删除');
    load();
  };

  if (editingId) {
    return <CourseEditor courseId={editingId} onBack={() => { setEditingId(null); load(); }} />;
  }

  return (
    <div>
      <div className="cc-toolbar">
        <div>
          <div style={{ fontSize: 18, fontWeight: 900 }}>视频课程库</div>
          <div className="cc-card-meta" style={{ marginTop: 4 }}>
            上传视频课时、实验手册与配套材料，发布后学生可在课程中心学习并记录进度。
          </div>
        </div>
        <button className="cc-btn cc-btn-primary" onClick={() => { setCreateError(null); setCreateOpen(true); }}>+ 新建课程</button>
      </div>

      {loading ? (
        <div className="cc-empty">加载中…</div>
      ) : courses.length === 0 ? (
        <div className="cc-empty">
          <div className="cc-empty-title">还没有课程</div>
          <div>点击右上角「新建课程」，开始上传第一门视频课。</div>
        </div>
      ) : (
        <div className="cc-grid">
          {courses.map((c) => (
            <div className="cc-card" key={c.id}>
              <div className="cc-cover">
                {c.cover_asset_id ? <img src={mediaUrl(c.cover_asset_id)} alt="" /> : '🎬'}
                <StatusBadge status={c.status} />
              </div>
              <div className="cc-card-body">
                <div className="cc-card-title">{c.title}</div>
                <div className="cc-card-meta">
                  {c.category} · {c.lesson_count || 0} 课时 · {c.manual_count || 0} 份手册
                </div>
                {c.subtitle && <div className="cc-card-meta" style={{ lineHeight: 1.5 }}>{c.subtitle}</div>}
                <div className="cc-card-actions">
                  <button className="cc-btn cc-btn-sm" onClick={() => setPreviewId(c.id)}>
                    查看
                  </button>
                  <button className="cc-btn cc-btn-primary cc-btn-sm" onClick={() => setEditingId(c.id)}>
                    编辑内容
                  </button>
                  <button
                    className="cc-btn cc-btn-sm"
                    disabled={c.status !== 'published'}
                    title={c.status !== 'published' ? '发布后可推送给班级' : '推送到教学班'}
                    onClick={() => setPushTarget({ type: 'course', id: c.id, title: c.title })}
                  >
                    推送
                  </button>
                  <button className="cc-btn cc-btn-sm cc-btn-danger" onClick={() => removeCourse(c)}>
                    删除
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {previewId && (
        <TeacherPreview kind="course" id={previewId} onClose={() => setPreviewId(null)} />
      )}
      <AssignResourceDialog
        open={Boolean(pushTarget)}
        fixedResource={pushTarget}
        onClose={() => setPushTarget(null)}
        onAssigned={() => showToast('已推送到班级')}
      />
      <CreateTitleDialog
        open={createOpen}
        title="新建视频课程"
        label="课程标题"
        placeholder="例如：Python 程序设计入门"
        confirmText="创建并编辑"
        busy={creating}
        error={createError}
        onClose={() => { if (!creating) setCreateOpen(false); }}
        onSubmit={createCourse}
      />
      <CcToast msg={toast} />
    </div>
  );
}

function CourseEditor({ courseId, onBack }: { courseId: string; onBack: () => void }) {
  const [course, setCourse] = useState<Course | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [manuals, setManuals] = useState<Manual[]>([]);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [summary, setSummary] = useState('');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [savingMeta, setSavingMeta] = useState(false);
  const [toast, showToast] = useCcToast();

  const load = useCallback(async () => {
    const d = await ccApi.get(`/teacher/courses/${courseId}`);
    setCourse(d.course);
    setLessons(d.lessons || []);
    setManuals(d.manuals || []);
    setTitle(d.course.title || '');
    setSubtitle(d.course.subtitle || '');
    setCategory(d.course.category || CATEGORIES[0]);
    setSummary(d.course.summary || '');
  }, [courseId]);

  useEffect(() => { load(); }, [load]);

  const saveMeta = async (patch: Record<string, unknown>) => {
    await ccApi.put(`/teacher/courses/${courseId}`, patch);
    showToast('已保存');
    load();
  };

  const saveCourse = async (status: 'draft' | 'published') => {
    if (!title.trim()) {
      showToast('请填写课程标题');
      return;
    }
    setSavingMeta(true);
    try {
      await ccApi.put(`/teacher/courses/${courseId}`, {
        title,
        subtitle,
        category,
        summary,
        status,
      });
      showToast(status === 'published' ? '已保存并发布，学生可见' : '已保存为草稿');
      await load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : '保存失败');
    } finally {
      setSavingMeta(false);
    }
  };

  const addLesson = async () => {
    const n = lessons.length + 1;
    const d = await ccApi.post(`/teacher/courses/${courseId}/lessons`, {
      title: `第 ${n} 课时`,
      lessonNo: `${Math.ceil(n / 4)}.${((n - 1) % 4) + 1}`,
      sortOrder: n,
    });
    await load();
    if (d?.id) setActiveLessonId(d.id);
  };

  const updateLessonLocal = (id: string, patch: Record<string, unknown>) => {
    setLessons((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const saveLesson = async (l: Lesson) => {
    await ccApi.put(`/teacher/lessons/${l.id}`, {
      title: l.title,
      lessonNo: l.lesson_no,
      chapterNo: l.chapter_no,
      sortOrder: l.sort_order,
      knowledgePoints: l.knowledgePoints,
    });
    showToast('课时已保存');
  };

  const removeLesson = async (id: string) => {
    if (!window.confirm('删除该课时？')) return;
    await ccApi.del(`/teacher/lessons/${id}`);
    setActiveLessonId(null);
    load();
  };

  const addManual = async (asset: { assetId: string; fileName: string }) => {
    const title = asset.fileName.replace(/\.[^.]+$/, '');
    await ccApi.post(`/teacher/courses/${courseId}/manuals`, { title, fileAssetId: asset.assetId });
    showToast('手册已上传');
    load();
  };

  if (!course) return <div className="cc-empty">加载中…</div>;

  const activeLesson = activeLessonId ? lessons.find((l) => l.id === activeLessonId) || null : null;

  return (
    <div>
      <div className="cc-toolbar">
        <div className="cc-row">
          <button className="cc-btn cc-btn-sm" onClick={onBack}>← 返回列表</button>
          <div style={{ fontSize: 17, fontWeight: 900 }}>{title || '未命名课程'}</div>
          <StatusBadge status={course.status} />
        </div>
        <div className="cc-row">
          {course.status !== 'published' ? (
            <button className="cc-btn cc-btn-primary" onClick={() => saveMeta({ status: 'published' })}>发布给学生</button>
          ) : (
            <button className="cc-btn" onClick={() => saveMeta({ status: 'draft' })}>撤回为草稿</button>
          )}
        </div>
      </div>

      <div className="cc-panel">
        <div className="cc-panel-title">基本信息</div>
        <div className="cc-field-grid">
          <div>
            <label className="cc-label">课程标题</label>
            <input className="cc-input" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <label className="cc-label">分类</label>
            <select className="cc-select" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <label className="cc-label">副标题</label>
        <input className="cc-input" value={subtitle || ''} onChange={(e) => setSubtitle(e.target.value)} placeholder="一句话介绍课程" />
        <label className="cc-label">课程简介</label>
        <textarea className="cc-textarea" value={summary || ''} onChange={(e) => setSummary(e.target.value)} />
        <div className="cc-row" style={{ marginTop: 12 }}>
          <UploadButton
            variant="sm"
            accept="image/*"
            label={course.cover_asset_id ? '更换封面' : '上传封面'}
            onUploaded={(a) => saveMeta({ coverAssetId: a.assetId })}
          />
          {course.cover_asset_id && (
            <a className="cc-link" href={mediaUrl(course.cover_asset_id)} target="_blank" rel="noreferrer">查看封面</a>
          )}
        </div>
      </div>

      <div className="cc-panel">
        <div className="cc-panel-title">实验手册 / 配套材料（{manuals.length}）</div>
        <div className="cc-row" style={{ marginBottom: 10 }}>
          <UploadButton variant="primary" accept=".pdf,.ppt,.pptx,.doc,.docx,.zip" label="+ 上传手册或课件" onUploaded={addManual} />
        </div>
        {manuals.length === 0 && (
          <div className="cc-card-meta">还没有手册或配套材料，可上传 PDF、PPT、Word 或压缩包。</div>
        )}
        {manuals.map((m) => (
          <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0' }}>
            <span className="cc-file-chip">📄 {m.title}</span>
            <a className="cc-link" href={mediaUrl(m.file_asset_id)} target="_blank" rel="noreferrer">预览/下载</a>
            <span className="cc-spacer" style={{ flex: 1 }} />
            <button className="cc-btn cc-btn-sm cc-btn-danger" onClick={async () => { await ccApi.del(`/teacher/manuals/${m.id}`); load(); }}>
              移除
            </button>
          </div>
        ))}
      </div>

      <div className="cc-panel">
        <div className="cc-chapter-head">
          <div className="cc-panel-title" style={{ margin: 0 }}>
            课程章节
            <span className="cc-count-badge">{lessons.length}</span>
          </div>
          <button className="cc-btn cc-btn-primary cc-btn-sm" onClick={addLesson}>+ 添加课时</button>
        </div>

        {lessons.length === 0 ? (
          <div className="cc-empty" style={{ padding: '30px 20px' }}>还没有课时，点击「添加课时」开始编排 1.1、1.2 等章节。</div>
        ) : (
          <div className="cc-chapter-grid">
            {lessons.map((l, idx) => {
              const kps = Array.isArray(l.knowledgePoints) ? l.knowledgePoints : [];
              const desc = kps.length
                ? kps.slice(0, 3).join('、') + (kps.length > 3 ? ' 等' : '')
                : '点击设置视频、讲义与知识点';
              return (
                <button
                  type="button"
                  key={l.id}
                  className="cc-chapter-card"
                  onClick={() => setActiveLessonId(l.id)}
                >
                  <div className="cc-chapter-card-top">
                    <span className="cc-chapter-title">
                      {l.lesson_no ? <span className="cc-chapter-no">{l.lesson_no}</span> : null}
                      {l.title || `第 ${idx + 1} 课时`}
                    </span>
                    <span className="cc-chapter-more">编辑详情 ›</span>
                  </div>
                  <div className="cc-chapter-meta">
                    <span>🕐 {l.duration_sec ? formatDuration(l.duration_sec) : '未设置时长'}</span>
                    {l.video_asset_id && <span className="cc-chapter-tag">视频</span>}
                    {l.pdf_asset_id && <span className="cc-chapter-tag">讲义</span>}
                  </div>
                  <p className="cc-chapter-desc">{desc}</p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div
        className="cc-panel"
        style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10 }}
      >
        <button
          type="button"
          className="cc-btn"
          disabled={savingMeta}
          onClick={() => void saveCourse('draft')}
        >
          {savingMeta ? '保存中…' : '保存为草稿'}
        </button>
        <button
          type="button"
          className="cc-btn cc-btn-primary"
          disabled={savingMeta}
          onClick={() => void saveCourse('published')}
        >
          {savingMeta ? '保存中…' : '保存并发布'}
        </button>
      </div>

      {activeLesson && (
        <div className="cc-modal-mask" onMouseDown={(e) => { if (e.target === e.currentTarget) setActiveLessonId(null); }}>
          <div className="cc-modal">
            <div className="cc-modal-head">
              <strong>课时详情{activeLesson.lesson_no ? ` · ${activeLesson.lesson_no}` : ''}</strong>
              <button className="cc-btn cc-btn-sm" onClick={() => setActiveLessonId(null)}>关闭</button>
            </div>
            <LessonDetailForm
              key={activeLesson.id}
              lesson={activeLesson}
              index={lessons.findIndex((x) => x.id === activeLesson.id)}
              onChange={(patch) => updateLessonLocal(activeLesson.id, patch)}
              onSave={async () => { await saveLesson(activeLesson); setActiveLessonId(null); }}
              onRemove={() => removeLesson(activeLesson.id)}
              onUploadedVideo={(a) => {
                updateLessonLocal(activeLesson.id, { video_asset_id: a.assetId, duration_sec: a.durationSec });
                ccApi.put(`/teacher/lessons/${activeLesson.id}`, {
                  videoAssetId: a.assetId,
                  durationSec: a.durationSec,
                }).then(() => showToast('视频已保存'));
              }}
              onUploadedPdf={(a) => {
                updateLessonLocal(activeLesson.id, { pdf_asset_id: a.assetId });
                ccApi.put(`/teacher/lessons/${activeLesson.id}`, { pdfAssetId: a.assetId }).then(() => showToast('讲义已上传'));
              }}
            />
          </div>
        </div>
      )}
      <CcToast msg={toast} />
    </div>
  );
}

function LessonDetailForm(props: {
  lesson: Lesson;
  index: number;
  onChange: (patch: Record<string, unknown>) => void;
  onSave: () => void;
  onRemove: () => void;
  onUploadedVideo: (a: { assetId: string; fileName: string; durationSec?: number | null }) => void;
  onUploadedPdf: (a: { assetId: string; fileName: string }) => void;
}) {
  const { lesson: l, onChange } = props;
  const kpText = Array.isArray(l.knowledgePoints) ? l.knowledgePoints.join('，') : '';

  return (
    <div className="cc-lesson-form" style={{ display: 'grid' }}>
      <div>
        <label className="cc-label">课时编号</label>
        <input className="cc-input" value={l.lesson_no || ''} placeholder="1.1"
          onChange={(e) => onChange({ lesson_no: e.target.value })} />
      </div>
      <div>
        <label className="cc-label">课时标题</label>
        <input className="cc-input" value={l.title || ''} onChange={(e) => onChange({ title: e.target.value })} />
      </div>
      <div className="cc-full">
        <label className="cc-label">知识点（用逗号或换行分隔，展示在播放器下方）</label>
        <textarea
          className="cc-textarea"
          value={kpText}
          onChange={(e) => onChange({ knowledgePoints: e.target.value.split(/[,，\n]/).map((s) => s.trim()).filter(Boolean) })}
        />
      </div>
      <div className="cc-full cc-row">
        <UploadButton
          variant="primary"
          accept="video/*"
          withDuration
          label={l.video_asset_id ? '重新上传视频' : '上传视频'}
          onUploaded={props.onUploadedVideo}
        />
        {l.video_asset_id && (
          <a className="cc-link" href={mediaUrl(l.video_asset_id)} target="_blank" rel="noreferrer">预览当前视频</a>
        )}
        <UploadButton accept=".pdf,.ppt,.pptx" label={l.pdf_asset_id ? '更换讲义(PDF/PPT)' : '上传讲义(PDF/PPT)'} onUploaded={props.onUploadedPdf} />
        {l.pdf_asset_id && <a className="cc-link" href={mediaUrl(l.pdf_asset_id)} target="_blank" rel="noreferrer">查看讲义</a>}
      </div>
      <div className="cc-full cc-row" style={{ justifyContent: 'space-between', marginTop: 6 }}>
        <button className="cc-btn cc-btn-sm cc-btn-danger" onClick={props.onRemove}>删除该课时</button>
        <button className="cc-btn cc-btn-primary cc-btn-sm" onClick={props.onSave}>保存并关闭</button>
      </div>
    </div>
  );
}
