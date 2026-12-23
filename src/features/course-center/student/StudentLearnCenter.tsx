import React, { useCallback, useEffect, useRef, useState } from 'react';
import '../course-center.css';
import { ccApi, mediaUrl, formatDuration } from '../api';

type View = { name: 'home' } | { name: 'course'; id: string } | { name: 'case'; id: string };

export default function StudentLearnCenter({
  onExit,
  initialClassId = null,
  initialClassName = '',
  onBackToClasses,
  embedded = false,
}: {
  onExit?: () => void;
  initialClassId?: string | null;
  initialClassName?: string;
  onBackToClasses?: () => void;
  embedded?: boolean;
}) {
  const [view, setView] = useState<View>({ name: 'home' });

  return (
    <div
      className="cc-root"
      style={
        embedded
          ? { minHeight: '100%', background: 'transparent', padding: '24px 28px 40px' }
          : { minHeight: '100vh', background: '#f6f8fb', padding: '18px 26px 60px' }
      }
    >
      {embedded ? (
        <div
          className="aiup-page-title-row"
          style={{ maxWidth: 1280, margin: '0 auto 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            {view.name !== 'home' && (
              <button className="cc-btn cc-btn-sm" onClick={() => setView({ name: 'home' })}>← 返回课程中心</button>
            )}
            {view.name === 'home' && initialClassId && onBackToClasses && (
              <button className="cc-btn cc-btn-sm" onClick={onBackToClasses}>← 返回我的班级</button>
            )}
            <h1
              className="aiup-page-title"
              style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: '-0.6px', lineHeight: 1.25 }}
            >
              {initialClassId && initialClassName ? `${initialClassName} · 课程` : '课程资源'}
            </h1>
          </div>
          {onExit && (
            <button className="cc-btn cc-btn-sm" onClick={onExit}>退出学习中心</button>
          )}
        </div>
      ) : (
        <div className="cc-toolbar" style={{ maxWidth: 1240, margin: '0 auto 18px' }}>
          <div className="cc-row">
            {view.name !== 'home' && (
              <button className="cc-btn cc-btn-sm" onClick={() => setView({ name: 'home' })}>← 返回课程中心</button>
            )}
            {view.name === 'home' && initialClassId && onBackToClasses && (
              <button className="cc-btn cc-btn-sm" onClick={onBackToClasses}>← 返回我的班级</button>
            )}
            <div style={{ fontSize: 20, fontWeight: 900 }}>
              {initialClassId && initialClassName ? `${initialClassName} · 课程` : '课程资源'}
            </div>
          </div>
          {onExit && (
            <button className="cc-btn cc-btn-sm" onClick={onExit}>退出学习中心</button>
          )}
        </div>
      )}
      <div style={{ maxWidth: embedded ? 1280 : 1240, margin: '0 auto' }}>
        {view.name === 'home' && (
          <LearnHome
            classId={initialClassId}
            className={initialClassName}
            onOpenCourse={(id) => setView({ name: 'course', id })}
            onOpenCase={(id) => setView({ name: 'case', id })}
          />
        )}
        {view.name === 'course' && <CoursePlayer courseId={view.id} />}
        {view.name === 'case' && <CaseRunner caseId={view.id} />}
      </div>
    </div>
  );
}

/* ───────────────────────── 首页 ───────────────────────── */

function LearnHome({
  classId,
  className,
  onOpenCourse,
  onOpenCase,
}: {
  classId?: string | null;
  className?: string;
  onOpenCourse: (id: string) => void;
  onOpenCase: (id: string) => void;
}) {
  const [tab, setTab] = useState<'courses' | 'cases'>('courses');
  const [allCourses, setCourses] = useState<any[]>([]);
  const [allCases, setCases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const classQuery = classId ? `?classId=${encodeURIComponent(classId)}` : '';
        const [c, k] = await Promise.all([
          ccApi.get(`/courses${classQuery}`),
          ccApi.get(`/cases${classQuery}`),
        ]);
        if (cancelled) return;
        setCourses(c.courses || []);
        setCases(k.cases || []);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : '课程加载失败');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [classId]);

  const courses = allCourses;
  const cases = allCases;

  return (
    <div>
      <div className="cc-tabs">
        <button className={'cc-tab' + (tab === 'courses' ? ' is-active' : '')} onClick={() => setTab('courses')}>
          视频课程（{courses.length}）
        </button>
        <button className={'cc-tab' + (tab === 'cases' ? ' is-active' : '')} onClick={() => setTab('cases')}>
          项目案例（{cases.length}）
        </button>
      </div>

      {error ? (
        <div className="cc-empty"><div className="cc-empty-title">课程加载失败</div><div>{error}</div></div>
      ) : loading ? (
        <div className="cc-empty">加载中…</div>
      ) : tab === 'courses' ? (
        courses.length === 0 ? (
          <div className="cc-empty">
            <div className="cc-empty-title">{classId ? `${className || '该班级'}暂无课程` : '暂无班级课程'}</div>
            <div>{classId ? '老师把课程推送到这个班级后，会出现在这里。' : '老师把课程推送到你所在的班级后，会出现在这里。'}</div>
          </div>
        ) : (
          <div className="cc-grid">
            {courses.map((c) => (
              <div className="cc-card" key={c.id}>
                <div className="cc-cover">{c.cover_asset_id ? <img src={mediaUrl(c.cover_asset_id)} alt="" /> : '🎬'}</div>
                <div className="cc-card-body">
                  <div className="cc-card-title">{c.title}</div>
                  <div className="cc-card-meta">{c.category} · {c.lesson_count || 0} 课时</div>
                  {c.class_names && <div className="cc-card-meta">推送班级：{c.class_names}</div>}
                  {c.subtitle && <div className="cc-card-meta" style={{ lineHeight: 1.5 }}>{c.subtitle}</div>}
                  <div className="cc-card-actions">
                    <button className="cc-btn cc-btn-primary cc-btn-sm" onClick={() => onOpenCourse(c.id)}>开始学习</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : cases.length === 0 ? (
        <div className="cc-empty">
          <div className="cc-empty-title">{classId ? `${className || '该班级'}暂无项目案例` : '暂无班级项目案例'}</div>
          <div>{classId ? '老师把项目案例推送到这个班级后，会出现在这里。' : '老师把项目案例推送到你所在的班级后，会出现在这里。'}</div>
        </div>
      ) : (
        <div className="cc-grid">
          {cases.map((c) => (
            <div className="cc-card" key={c.id}>
              <div className="cc-cover">{c.cover_asset_id ? <img src={mediaUrl(c.cover_asset_id)} alt="" /> : '🧩'}</div>
              <div className="cc-card-body">
                <div className="cc-card-title">{c.title}</div>
                <div className="cc-card-meta">{c.category} · {c.step_count || 0} 个步骤</div>
                {c.class_names && <div className="cc-card-meta">推送班级：{c.class_names}</div>}
                {c.summary && <div className="cc-card-meta" style={{ lineHeight: 1.5 }}>{c.summary}</div>}
                <div className="cc-card-actions">
                  <button className="cc-btn cc-btn-primary cc-btn-sm" onClick={() => onOpenCase(c.id)}>动手做</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── 视频课程播放器 ───────────────────────── */

export function CoursePlayer({
  courseId,
  teacherPreview = false,
  order,
  completedOrders,
  onOrderChange,
  hideHeader = false,
}: {
  courseId: string;
  teacherPreview?: boolean;
  /** 授课台外部控制的课时序号（从 1 开始）；不传时保持组件内部自选。 */
  order?: number;
  /** 授课台记录的已完成课时序号；学生自学进度仍会一并显示为完成。 */
  completedOrders?: number[];
  onOrderChange?: (order: number, lessonId: string) => void;
  hideHeader?: boolean;
}) {
  const [detail, setDetail] = useState<any>(null);
  const [progress, setProgress] = useState<Record<string, any>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastSave = useRef(0);
  const resumedFor = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [d, p] = await Promise.all([
        ccApi.get(teacherPreview ? `/teacher/courses/${courseId}` : `/courses/${courseId}`),
        ccApi.get(`/progress/course/${courseId}`),
      ]);
      setDetail(d);
      setProgress(p.progress || {});
      const first = d.lessons?.[0]?.id;
      setActiveId((cur) => cur || first || null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : '课程加载失败');
    }
  }, [courseId, teacherPreview]);

  useEffect(() => { load(); }, [load]);

  const lessons: any[] = detail?.lessons || [];
  const active = lessons.find((l) => l.id === activeId) || null;
  const activeProgress = activeId ? progress[activeId] : null;

  useEffect(() => {
    if (!order || lessons.length === 0) return;
    const target = lessons[Math.min(Math.max(order, 1), lessons.length) - 1];
    if (target && target.id !== activeId) setActiveId(target.id);
  }, [order, lessons, activeId]);

  const selectLesson = (lessonId: string) => {
    setActiveId(lessonId);
    const index = lessons.findIndex((lesson) => lesson.id === lessonId);
    if (index >= 0) onOrderChange?.(index + 1, lessonId);
  };

  const saveProgress = useCallback(async (lessonId: string, positionSec: number, completed?: boolean) => {
    try {
      const r = await ccApi.post('/progress/lesson', { lessonId, positionSec, completed });
      setProgress((m) => ({
        ...m,
        [lessonId]: { ...(m[lessonId] || {}), position_sec: positionSec, completed: r.completed ? 1 : 0 },
      }));
    } catch { /* 进度保存失败不打断播放 */ }
  }, []);

  // 切换课时后恢复上次位置
  useEffect(() => {
    resumedFor.current = null;
  }, [activeId]);

  const onLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v || !activeId || resumedFor.current === activeId) return;
    resumedFor.current = activeId;
    const saved = progress[activeId]?.position_sec;
    if (saved && saved > 5 && Number.isFinite(v.duration) && saved < v.duration - 5) {
      v.currentTime = saved;
    }
  };

  const onTimeUpdate = () => {
    const v = videoRef.current;
    if (!v || !activeId) return;
    const now = Date.now();
    if (now - lastSave.current > 5000) {
      lastSave.current = now;
      saveProgress(activeId, v.currentTime);
    }
  };

  const onEnded = () => {
    if (activeId) saveProgress(activeId, videoRef.current?.duration || 0, true);
  };

  const completedCount = lessons.filter((l, index) => (
    progress[l.id]?.completed || completedOrders?.includes(index + 1)
  )).length;

  if (loadError) {
    return (
      <div className="cc-empty">
        <div className="cc-empty-title">无法打开课程</div>
        <div>{loadError}</div>
      </div>
    );
  }
  if (!detail) return <div className="cc-empty">加载中…</div>;

  return (
    <div>
      {!hideHeader && (
        <div style={{ marginBottom: 14 }}>
          <div className="cc-h1" style={{ marginTop: 0 }}>{detail.course.title}</div>
          <div className="cc-card-meta">
            {detail.course.category} · 已完成 {completedCount}/{lessons.length} 课时
          </div>
        </div>
      )}

      <div className="cc-learn">
        <aside className="cc-side">
          <div className="cc-side-title">课时目录</div>
          {lessons.map((l, i) => {
            const done = progress[l.id]?.completed || completedOrders?.includes(i + 1);
            return (
              <button key={l.id} className={'cc-lesson-item' + (l.id === activeId ? ' is-active' : '')}
                onClick={() => selectLesson(l.id)}>
                <span className={'cc-dot' + (done ? ' is-done' : '')}>{done ? '✓' : i + 1}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {l.lesson_no ? `${l.lesson_no} ` : ''}{l.title}
                  </span>
                  {l.duration_sec ? (
                    <span style={{ fontSize: 11, color: '#86909c' }}>{formatDuration(l.duration_sec)}</span>
                  ) : null}
                </span>
              </button>
            );
          })}
          {lessons.length === 0 && <div className="cc-card-meta" style={{ padding: 10 }}>暂无课时</div>}
        </aside>

        <main>
          {active?.video_asset_id ? (
            <div className="cc-player">
              <video
                key={active.id}
                ref={videoRef}
                src={mediaUrl(active.video_asset_id)}
                controls
                playsInline
                onLoadedMetadata={onLoadedMetadata}
                onTimeUpdate={onTimeUpdate}
                onEnded={onEnded}
                onPause={() => activeId && videoRef.current && saveProgress(activeId, videoRef.current.currentTime)}
              />
            </div>
          ) : (
            <div className="cc-player-empty">本课时暂无视频{active?.pdf_asset_id ? '，可查看下方讲义' : ''}</div>
          )}

          <div className="cc-panel" style={{ marginTop: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 16 }}>{active?.title}</strong>
              {activeProgress?.completed ? (
                <span className="cc-file-chip" style={{ background: '#e9fbf0', color: '#15803d' }}>已完成</span>
              ) : null}
              <span style={{ flex: 1 }} />
              {active && !activeProgress?.completed && (
                <button className="cc-btn cc-btn-primary cc-btn-sm"
                  onClick={() => saveProgress(active.id, videoRef.current?.currentTime || 0, true)}>
                  标记为已学完
                </button>
              )}
            </div>

            {Array.isArray(active?.knowledgePoints) && active.knowledgePoints.length > 0 && (
              <div className="cc-kp">
                {active.knowledgePoints.map((k: string, i: number) => <span key={i}>{k}</span>)}
              </div>
            )}

            {active?.pdf_asset_id && (
              <div style={{ marginTop: 14 }}>
                <a className="cc-file-chip" href={mediaUrl(active.pdf_asset_id)} target="_blank" rel="noreferrer">
                  📄 打开课时讲义（PDF/PPT）
                </a>
              </div>
            )}
          </div>

          {detail.manuals?.length > 0 && (
            <div className="cc-panel">
              <div className="cc-panel-title">实验手册与配套材料</div>
              {detail.manuals.map((m: any) => (
                <div key={m.id} style={{ padding: '7px 0' }}>
                  <a className="cc-link" href={mediaUrl(m.file_asset_id)} target="_blank" rel="noreferrer">📎 {m.title}</a>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

/* ───────────────────────── 项目案例分步学习 ───────────────────────── */

export function CaseRunner({
  caseId,
  teacherPreview = false,
  order,
  completedOrders,
  onOrderChange,
  hideHeader = false,
  hideLocalNav = false,
}: {
  caseId: string;
  teacherPreview?: boolean;
  order?: number;
  completedOrders?: number[];
  onOrderChange?: (order: number) => void;
  hideHeader?: boolean;
  hideLocalNav?: boolean;
}) {
  const [detail, setDetail] = useState<any>(null);
  const [stepNo, setStepNo] = useState(1);
  const [doneSteps, setDoneSteps] = useState<number[]>([]);
  const [interactions, setInteractions] = useState<Record<string, any>>({});
  const [status, setStatus] = useState('in_progress');
  const [quizMsg, setQuizMsg] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadError(null);
      try {
        const [d, p] = await Promise.all([
          ccApi.get(teacherPreview ? `/teacher/cases/${caseId}` : `/cases/${caseId}`),
          ccApi.get(`/cases/${caseId}/progress`),
        ]);
        if (cancelled) return;
        setDetail(d);
        if (p.progress) {
          setStepNo(p.progress.currentStep || 1);
          setDoneSteps(p.progress.completedSteps || []);
          setInteractions(p.progress.interactions || {});
          setStatus(p.progress.status || 'in_progress');
        }
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : '案例加载失败');
      }
    })();
    return () => { cancelled = true; };
  }, [caseId, teacherPreview]);

  const steps: any[] = detail?.steps || [];
  const step = steps.find((s) => s.stepNo === stepNo) || steps[0];

  useEffect(() => {
    if (!order || steps.length === 0) return;
    const target = Math.min(Math.max(order, 1), steps.length);
    if (target !== stepNo) setStepNo(target);
  }, [order, steps.length, stepNo]);

  const persist = useCallback(async (patch: Record<string, unknown>) => {
    try {
      await ccApi.post(`/cases/${caseId}/progress`, patch);
    } catch { /* ignore */ }
  }, [caseId]);

  const gotoStep = (n: number) => {
    setStepNo(n);
    onOrderChange?.(n);
    persist({ currentStep: n, completedSteps: doneSteps, interactions, status });
  };

  const toggleCheck = (blockId: string, idx: number) => {
    const key = `check:${blockId}`;
    const cur: number[] = interactions[key] || [];
    const next = cur.includes(idx) ? cur.filter((x) => x !== idx) : [...cur, idx];
    const ni = { ...interactions, [key]: next };
    setInteractions(ni);
    persist({ currentStep: stepNo, completedSteps: doneSteps, interactions: ni, status });
  };

  const answerQuiz = (blockId: string, choice: number, answerIndex: number) => {
    const correct = choice === answerIndex;
    const ni = { ...interactions, [`quiz:${blockId}`]: { choice, correct } };
    setInteractions(ni);
    setQuizMsg((m) => ({ ...m, [blockId]: correct ? '回答正确！' : '再想想，可重新选择。' }));
    persist({ currentStep: stepNo, completedSteps: doneSteps, interactions: ni, status });
  };

  const next = () => {
    if (!step) return;
    const newDone = Array.from(new Set([...doneSteps, step.stepNo]));
    setDoneSteps(newDone);
    if (stepNo < steps.length) {
      const n = stepNo + 1;
      setStepNo(n);
      onOrderChange?.(n);
      persist({ currentStep: n, completedSteps: newDone, interactions, status: 'in_progress' });
    } else {
      setStatus('done');
      persist({ currentStep: stepNo, completedSteps: newDone, interactions, status: 'done' });
    }
  };

  const copyPrompt = async (text: string, blockId: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setQuizMsg((m) => ({ ...m, [blockId]: '已复制到剪贴板' }));
    } catch {
      setQuizMsg((m) => ({ ...m, [blockId]: '复制失败，请手动选择文本复制' }));
    }
  };

  if (loadError) {
    return (
      <div className="cc-empty">
        <div className="cc-empty-title">无法打开案例</div>
        <div>{loadError}</div>
      </div>
    );
  }
  if (!detail) return <div className="cc-empty">加载中…</div>;

  const percent = steps.length ? Math.round((doneSteps.length / steps.length) * 100) : 0;

  return (
    <div>
      {!hideHeader && (
        <div style={{ marginBottom: 14 }}>
          <div className="cc-h1" style={{ marginTop: 0 }}>{detail.case.title}</div>
          <div className="cc-card-meta">{detail.case.category} · 已完成 {doneSteps.length}/{steps.length} 步（{percent}%）</div>
        </div>
      )}

      <div className="cc-case-layout">
        <aside className="cc-steps">
          <div className="cc-side-title">操作步骤</div>
          <div className="cc-progress-track"><div className="cc-progress-fill" style={{ width: `${percent}%` }} /></div>
          {steps.map((s, index) => {
            const done = doneSteps.includes(s.stepNo) || completedOrders?.includes(index + 1);
            return (
              <div key={s.id}
                className={'cc-step-item' + (s.stepNo === step?.stepNo ? ' is-active' : '') + (done ? ' is-done' : '')}
                onClick={() => gotoStep(s.stepNo)}>
                <span className="cc-step-num">{done ? '✓' : s.stepNo}</span>
                <span className="cc-step-name">{s.title}</span>
              </div>
            );
          })}
        </aside>

        <main className="cc-panel" style={{ padding: '26px 30px', minHeight: 420 }}>
          {status === 'done' && stepNo === steps.length && doneSteps.length === steps.length ? (
            <div style={{ textAlign: 'center', padding: '40px 10px' }}>
              <div style={{ fontSize: 44 }}>🎉</div>
              <div className="cc-h1">案例已完成</div>
              <div className="cc-card-meta" style={{ marginBottom: 20 }}>你已完成「{detail.case.title}」全部 {steps.length} 个步骤。</div>
              <button className="cc-btn" onClick={() => gotoStep(1)}>从头回顾</button>
            </div>
          ) : step ? (
            <>
              <div style={{ fontSize: 18, fontWeight: 900, marginBottom: 18 }}>
                {step.stepNo}. {step.title}
              </div>

              {(step.blocks || []).map((b: any) => (
                <BlockView
                  key={b.id}
                  block={b}
                  interactions={interactions}
                  msg={quizMsg[b.id]}
                  onCheck={(idx) => toggleCheck(b.id, idx)}
                  onQuiz={(choice) => answerQuiz(b.id, choice, Number(b.answerIndex))}
                  onCopy={() => copyPrompt(b.text || '', b.id)}
                />
              ))}

              {(!step.blocks || step.blocks.length === 0) && (
                <div className="cc-card-meta">本步骤暂无内容。</div>
              )}

              {!hideLocalNav && (
                <div className="cc-nav-row">
                  <button className="cc-btn" disabled={stepNo <= 1} onClick={() => gotoStep(stepNo - 1)}>上一步</button>
                  {stepNo < steps.length ? (
                    <button className="cc-btn cc-btn-primary" onClick={next}>完成本步，下一步 →</button>
                  ) : (
                    <button className="cc-btn cc-btn-primary" onClick={next}>完成案例 ✓</button>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="cc-empty">案例还没有步骤。</div>
          )}
        </main>
      </div>
    </div>
  );
}

function BlockView({ block, interactions, msg, onCheck, onQuiz, onCopy }: {
  block: any;
  interactions: Record<string, any>;
  msg?: string;
  onCheck: (idx: number) => void;
  onQuiz: (choice: number) => void;
  onCopy: () => void;
}) {
  if (block.type === 'text') {
    if (block.tone === 'plain' || !block.tone) {
      return <div className="cc-block cc-block-text">{block.text}</div>;
    }
    const cls = block.tone === 'warn' ? 'cc-callout-warn' : block.tone === 'tip' ? 'cc-callout-tip' : 'cc-callout-info';
    return <div className={'cc-block cc-callout ' + cls}>{block.text}</div>;
  }

  if (block.type === 'checklist') {
    const checked: number[] = interactions[`check:${block.id}`] || [];
    return (
      <div className="cc-block">
        <strong style={{ display: 'block', marginBottom: 8 }}>完成清单</strong>
        {(block.items || []).filter(Boolean).map((it: string, i: number) => {
          const on = checked.includes(i);
          return (
            <div key={i} className={'cc-check-item' + (on ? ' is-on' : '')} onClick={() => onCheck(i)}>
              <span className="cc-dot" style={{
                borderColor: on ? '#22c55e' : '#c9d2e0',
                background: on ? '#22c55e' : 'transparent',
                marginTop: 2,
              }}>{on ? '✓' : ''}</span>
              <span style={{ textDecoration: on ? 'line-through' : 'none', color: on ? '#6b7280' : undefined }}>{it}</span>
            </div>
          );
        })}
      </div>
    );
  }

  if (block.type === 'prompt') {
    return (
      <div className="cc-block">
        <div className="cc-prompt">
          <div className="cc-prompt-head">
            <span>{block.title || '提示词'}</span>
            <button className="cc-btn cc-btn-sm" style={{ padding: '3px 10px' }} onClick={onCopy}>复制</button>
          </div>
          <pre>{block.text}</pre>
        </div>
        {msg && <div className="cc-card-meta" style={{ marginTop: 6, color: '#1664ff' }}>{msg}</div>}
      </div>
    );
  }

  if (block.type === 'quiz') {
    const ans = interactions[`quiz:${block.id}`];
    return (
      <div className="cc-block">
        <div style={{ fontWeight: 700, marginBottom: 10 }}>{block.question}</div>
        {(block.options || []).filter(Boolean).map((op: string, i: number) => {
          let cls = 'cc-quiz-opt';
          if (ans) {
            if (i === Number(block.answerIndex)) cls += ' is-correct';
            else if (i === ans.choice && !ans.correct) cls += ' is-wrong';
          }
          return (
            <button key={i} className={cls} disabled={!!ans?.correct} onClick={() => onQuiz(i)}>
              {op}
            </button>
          );
        })}
        {msg && (
          <div style={{
            fontSize: 13, fontWeight: 700,
            color: ans?.correct ? '#15803d' : '#b91c1c',
          }}>{msg}</div>
        )}
      </div>
    );
  }

  if (block.type === 'video') {
    return (
      <div className="cc-block">
        {block.assetId ? (
          <div className="cc-player" style={{ aspectRatio: '16/9' }}>
            <video src={mediaUrl(block.assetId)} controls playsInline style={{ width: '100%', height: '100%' }} />
          </div>
        ) : null}
        {block.caption && <div className="cc-card-meta" style={{ marginTop: 6 }}>{block.caption}</div>}
      </div>
    );
  }

  return null;
}
