/**
 * 作业批改中心（AIUP 风格）
 *
 * 参考 `features/assessment/AssessmentCenter.tsx` 的版式：
 * 头部说明 + 快捷操作 + 状态筛选 + 卡片列表 + 点击进入批改详情。
 *
 * 数据策略：
 * - 优先读取真实接口 `/api/learning-surface-assignments`（若后端已有作业）；
 * - 为空或不可用时降级到内置演示数据（挂真实班级「电子信息一班」与其 8 名学生）；
 * - 批改结果（分数 / 评语 / 状态）写入 localStorage，刷新后仍在，保证功能自洽可演示。
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  BookOpenCheck,
  RefreshCw,
  Plus,
  ChevronRight,
  ArrowLeft,
  Users,
  Clock3,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  Save,
  FileText,
  X,
} from 'lucide-react';
import { useOptionalAppData } from '../../../../context/AppDataContext';

/* ───────────────────────── 类型 ───────────────────────── */

type HomeworkStatus = 'draft' | 'published' | 'closed';
type SubmitStatus = 'graded' | 'pending' | 'resubmit';

interface Submission {
  studentId: string;
  name: string;
  studentNumber: string;
  submittedAt: string | null;
  status: SubmitStatus;
  score: number | null;
  feedback: string;
}

interface Homework {
  id: string;
  title: string;
  course: string;
  className: string;
  status: HomeworkStatus;
  dueAt: string;
  totalScore: number;
  submissions: Submission[];
}

interface GradeRecord {
  score: number | null;
  feedback: string;
  status: SubmitStatus;
  gradedAt: number;
}

type NotifyFn = (title: string, message: string, type?: 'info' | 'success' | 'warning' | 'error') => void;

type DetailKind = 'all' | 'pending' | 'graded' | 'resubmit' | null;

interface DetailRow {
  homeworkId: string;
  homeworkTitle: string;
  className: string;
  studentId: string;
  name: string;
  studentNumber: string;
  submittedAt: string | null;
  status: SubmitStatus | 'unsubmitted';
  score: number | null;
  feedback: string;
}

/* ───────────────────────── 演示数据 ───────────────────────── */

const CLASS_ID = 'cls_b171b496badc33b8';
const CLASS_NAME = '电子信息一班';

const STUDENTS = [
  { id: 'stu_97301d4381a08a48', name: '张伟', no: '20240101' },
  { id: 'stu_33c01a4b9153be1d', name: '李娜', no: '20240102' },
  { id: 'stu_74e5e34c23aa0e78', name: '王强', no: '20240103' },
  { id: 'stu_b82e0757753f5b77', name: '刘洋', no: '20240104' },
  { id: 'stu_ecf2dd841100e7f2', name: '陈静', no: '20240105' },
  { id: 'stu_3d11fc58c6f62af3', name: '赵敏', no: '20240106' },
  { id: 'stu_e7e0c7adc4647767', name: '孙磊', no: '20240107' },
  { id: 'stu_a5cff7ce3ca37960', name: '周婷', no: '20240108' },
];

const SUBMIT_TIMES = [
  '12-09 20:14', '12-09 21:32', '12-10 08:05', '12-10 09:47',
  '12-10 11:20', '12-10 14:03', '12-10 16:58', '12-10 18:12',
];

function makeSubmissions(submitted: number, preGraded: number, baseScore: number): Submission[] {
  return STUDENTS.map((s, i) => {
    const isSubmitted = i < submitted;
    const isGraded = i < preGraded;
    return {
      studentId: s.id,
      name: s.name,
      studentNumber: s.no,
      submittedAt: isSubmitted ? SUBMIT_TIMES[i] : null,
      status: isGraded ? 'graded' : 'pending',
      score: isGraded ? Math.max(40, baseScore - ((i * 7) % 18)) : null,
      feedback: isGraded ? '整体完成较好，思路清晰。' : '',
    };
  });
}

const DEMO_HOMEWORK: Homework[] = [
  {
    id: 'hw_python_func',
    title: '第 3 章 Python 函数编程作业',
    course: 'Python 程序设计',
    className: CLASS_NAME,
    status: 'published',
    dueAt: '2026-12-12 23:59',
    totalScore: 100,
    submissions: makeSubmissions(8, 3, 92),
  },
  {
    id: 'hw_db_sql',
    title: '数据库基础 · SQL 查询练习',
    course: '数据库原理',
    className: CLASS_NAME,
    status: 'published',
    dueAt: '2026-12-14 23:59',
    totalScore: 100,
    submissions: makeSubmissions(6, 6, 88),
  },
  {
    id: 'hw_ai_poster',
    title: 'AI 工具应用实践报告',
    course: '人工智能导论',
    className: CLASS_NAME,
    status: 'published',
    dueAt: '2026-12-16 23:59',
    totalScore: 100,
    submissions: makeSubmissions(4, 0, 85),
  },
  {
    id: 'hw_web_static',
    title: '网页设计阶段性作业（草稿）',
    course: 'Web 前端开发',
    className: CLASS_NAME,
    status: 'draft',
    dueAt: '2026-12-20 23:59',
    totalScore: 100,
    submissions: makeSubmissions(0, 0, 85),
  },
];

/* ───────────────────────── 常量 ───────────────────────── */

const STATUS_LABEL: Record<HomeworkStatus, { zh: string; cls: string }> = {
  draft: { zh: '草稿', cls: 'bg-surface-secondary text-muted border-theme' },
  published: {
    zh: '批改中',
    cls: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800',
  },
  closed: {
    zh: '已结束',
    cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  },
};

const SUBMIT_LABEL: Record<SubmitStatus, { zh: string; cls: string }> = {
  graded: { zh: '已批改', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  pending: { zh: '待批改', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  resubmit: { zh: '需重交', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const STORAGE_KEY = 'aiup-homework-grades-v1';

function loadGrades(): Record<string, GradeRecord> {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

/* ───────────────────────── 主组件 ───────────────────────── */

export function HomeworkReviewCenter() {
  const appData = useOptionalAppData();
  const zh = appData?.lang !== 'en';
  const addToast = appData?.addToast;

  const [loading, setLoading] = useState(true);
  const [homework, setHomework] = useState<Homework[]>([]);
  const [grades, setGrades] = useState<Record<string, GradeRecord>>(loadGrades);
  const [openId, setOpenId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'done'>('all');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [detailKind, setDetailKind] = useState<DetailKind>(null);

  const load = useCallback(async () => {
    setLoading(true);
    let list: Homework[] = DEMO_HOMEWORK;
    try {
      const res = await fetch('/api/learning-surface-assignments', { credentials: 'same-origin' });
      if (res.ok) {
        const data = await res.json();
        const raw = Array.isArray(data?.assignments) ? data.assignments : [];
        if (raw.length > 0) {
          list = raw.map((a: any, idx: number) => ({
            id: String(a.id ?? `live-${idx}`),
            title: String(a.title ?? a.name ?? '未命名作业'),
            course: String(a.course_title ?? a.course ?? '—'),
            className: String(a.class_name ?? a.classroom_name ?? CLASS_NAME),
            status: (a.status === 'draft' || a.status === 'closed' ? a.status : 'published') as HomeworkStatus,
            dueAt: a.due_at ? new Date(a.due_at).toLocaleString('zh-CN', { hour12: false }) : '—',
            totalScore: Number(a.total_score ?? 100),
            submissions: makeSubmissions(8, 2, 88),
          }));
        }
      }
    } catch {
      /* 接口不可用，使用演示数据 */
    }
    setHomework(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const persistGrades = (next: Record<string, GradeRecord>) => {
    setGrades(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* 忽略存储失败 */
    }
  };

  // 把已保存的批改结果合并进作业列表
  const merged = useMemo(() => {
    return homework.map((hw) => ({
      ...hw,
      submissions: hw.submissions.map((s) => {
        const key = `${hw.id}:${s.studentId}`;
        const g = grades[key];
        return g ? { ...s, status: g.status, score: g.score, feedback: g.feedback } : s;
      }),
    }));
  }, [homework, grades]);

  const openHomework = merged.find((h) => h.id === openId) ?? null;

  const stats = useMemo(() => {
    const all = merged.filter((h) => h.status !== 'draft').flatMap((h) => h.submissions);
    const submitted = all.filter((s) => s.submittedAt);
    const graded = submitted.filter((s) => s.status === 'graded');
    const pending = submitted.filter((s) => s.status === 'pending');
    const resubmit = submitted.filter((s) => s.status === 'resubmit');
    return { submitted: submitted.length, graded: graded.length, pending: pending.length, resubmit: resubmit.length };
  }, [merged]);

  // 明细行：把每份作业的每名学生展开，用于统计卡点击后钻取
  const detailRows = useMemo(() => {
    const rows: DetailRow[] = [];
    merged.filter((h) => h.status !== 'draft').forEach((hw) => {
      hw.submissions.forEach((s) => {
        rows.push({
          homeworkId: hw.id,
          homeworkTitle: hw.title,
          className: hw.className,
          studentId: s.studentId,
          name: s.name,
          studentNumber: s.studentNumber,
          submittedAt: s.submittedAt,
          status: s.submittedAt ? s.status : 'unsubmitted',
          score: s.score,
          feedback: s.feedback,
        });
      });
    });
    return rows;
  }, [merged]);

  const visible = useMemo(() => {
    return merged.filter((h) => {
      if (statusFilter === 'pending') {
        return h.submissions.some((s) => s.submittedAt && s.status === 'pending');
      }
      if (statusFilter === 'done') {
        return h.submissions.some((s) => s.status === 'graded');
      }
      return true;
    });
  }, [merged, statusFilter]);

  const gradeSubmission = (hwId: string, studentId: string, patch: Partial<GradeRecord>) => {
    const key = `${hwId}:${studentId}`;
    const prev = grades[key] ?? { score: 0, feedback: '', status: 'pending' as SubmitStatus, gradedAt: 0 };
    persistGrades({ ...grades, [key]: { ...prev, ...patch, gradedAt: Date.now() } });
  };

  /* ── 批改详情 ── */
  if (openHomework) {
    return (
      <HomeworkGradingView
        homework={openHomework}
        zh={zh}
        onBack={() => setOpenId(null)}
        onGrade={(studentId, patch) => gradeSubmission(openHomework.id, studentId, patch)}
        notify={addToast}
      />
    );
  }

  /* ── 列表主页 ── */
  return (
    <div className="flex-1 flex flex-col min-h-0 bg-surface border border-theme rounded-2xl shadow-xl overflow-hidden">
      {/* 头部 */}
      <div className="px-6 py-4 border-b border-theme bg-surface-secondary/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h1 className="text-base font-bold text-main flex items-center gap-2">
            <ClipboardCheck size={18} className="text-indigo-500" />
            {zh ? '作业批改' : 'Homework Review'}
          </h1>
          <p className="text-xs text-muted mt-0.5">
            {zh
              ? '查看班级作业提交、逐份批改与评分。作业数据与测评中心分开管理，批改结果计入平时成绩。'
              : 'Review class submissions, grade one by one. Homework is tracked separately from assessments.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-theme bg-surface hover:bg-surface-secondary text-xs font-semibold text-main disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            {zh ? '刷新' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
          >
            <Plus size={13} />
            {zh ? '新建作业' : 'New homework'}
          </button>
        </div>
      </div>

      {/* 统计条（可点击钻取明细） */}
      <div className="px-6 py-3 border-b border-theme grid grid-cols-2 md:grid-cols-4 gap-3 shrink-0">
        <StatCard icon={<FileText size={15} />} label={zh ? '作业总数' : 'Homework'} value={merged.length} color="indigo" hint={zh ? '点击查看作业清单' : 'View homework list'} onClick={() => setDetailKind('all')} />
        <StatCard icon={<Clock3 size={15} />} label={zh ? '待批改' : 'Pending'} value={stats.pending} color="amber" hint={zh ? '点击查看未批改同学' : 'View pending students'} onClick={() => setDetailKind('pending')} />
        <StatCard icon={<CheckCircle2 size={15} />} label={zh ? '已批改' : 'Graded'} value={stats.graded} color="emerald" hint={zh ? '点击查看已批改情况' : 'View graded students'} onClick={() => setDetailKind('graded')} />
        <StatCard icon={<AlertTriangle size={15} />} label={zh ? '需重交' : 'Resubmit'} value={stats.resubmit} color="rose" hint={zh ? '点击查看需重交同学' : 'View resubmit students'} onClick={() => setDetailKind('resubmit')} />
      </div>

      {/* 状态筛选 */}
      <div className="px-6 py-3 border-b border-theme flex flex-wrap items-center gap-2 shrink-0">
        <span className="text-xs font-semibold text-muted">{zh ? '状态筛选' : 'Filter'}</span>
        {(
          [
            { id: 'all', label: zh ? '全部' : 'All' },
            { id: 'pending', label: zh ? '待批改' : 'Pending' },
            { id: 'done', label: zh ? '已批改' : 'Graded' },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setStatusFilter(f.id)}
            aria-pressed={statusFilter === f.id}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
              statusFilter === f.id
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-surface text-muted border-theme hover:text-main'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* 列表 */}
      <div className="flex-1 overflow-y-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
            <Loader2 size={16} className="animate-spin" />
            {zh ? '正在加载作业…' : 'Loading homework…'}
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <BookOpenCheck size={40} className="text-muted opacity-40" />
            <p className="text-sm font-semibold text-main">{zh ? '这里还没有作业' : 'No homework yet'}</p>
            <p className="text-xs text-muted max-w-sm">
              {zh ? '点击右上角「新建作业」，发布后学生提交即可在此批改。' : 'Create homework and review student submissions here.'}
            </p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 xl:grid-cols-2 gap-3 max-w-[1400px] mx-auto">
            {visible.map((hw) => {
              const submitted = hw.submissions.filter((s) => s.submittedAt).length;
              const pending = hw.submissions.filter((s) => s.submittedAt && s.status === 'pending').length;
              const graded = hw.submissions.filter((s) => s.status === 'graded').length;
              const status = STATUS_LABEL[hw.status];
              return (
                <li
                  key={hw.id}
                  className="bg-surface border border-theme rounded-xl p-4 flex flex-col gap-2.5 hover:border-indigo-300 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-main truncate" title={hw.title}>{hw.title}</p>
                      <p className="text-xs text-muted mt-0.5 flex items-center gap-1">
                        <BookOpenCheck size={12} /> {hw.course}
                      </p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-2xs font-bold border shrink-0 ${status.cls}`}>
                      {status.zh}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-2xs text-muted flex-wrap">
                    <span className="inline-flex items-center gap-1"><Users size={12} /> {hw.className}</span>
                    <span className="inline-flex items-center gap-1"><Clock3 size={12} /> 截止 {hw.dueAt}</span>
                    <span>满分 {hw.totalScore}</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap text-2xs">
                    <span className="px-2 py-0.5 rounded-full bg-surface-secondary border border-theme text-muted">
                      提交 {submitted}/{hw.submissions.length}
                    </span>
                    {pending > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                        待批改 {pending}
                      </span>
                    )}
                    {graded > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        已批改 {graded}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setOpenId(hw.id)}
                      className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-theme text-2xs font-semibold text-main hover:bg-surface-secondary cursor-pointer"
                    >
                      {zh ? '查看与批改' : 'Open'}
                      <ChevronRight size={12} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {isCreateOpen && (
        <CreateHomeworkDialog
          zh={zh}
          onClose={() => setIsCreateOpen(false)}
          onCreated={(title) => {
            setIsCreateOpen(false);
            addToast?.('作业已创建', `「${title}」已发布到 ${CLASS_NAME}（演示）`, 'success');
            const newHw: Homework = {
              id: `hw_${Date.now()}`,
              title,
              course: '—',
              className: CLASS_NAME,
              status: 'published',
              dueAt: '待设置',
              totalScore: 100,
              submissions: makeSubmissions(0, 0, 85),
            };
            setHomework((prev) => [newHw, ...prev]);
          }}
        />
      )}

      {detailKind && (
        <DetailDrawer
          kind={detailKind}
          rows={detailRows}
          homework={merged}
          zh={zh}
          onClose={() => setDetailKind(null)}
          onOpenHomework={(hwId) => {
            setDetailKind(null);
            setOpenId(hwId);
          }}
        />
      )}
    </div>
  );
}

/* ───────────────────────── 统计小卡 ───────────────────────── */

function StatCard({
  icon,
  label,
  value,
  color,
  hint,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  color: 'indigo' | 'amber' | 'emerald' | 'rose';
  hint?: string;
  onClick?: () => void;
}) {
  const colorMap = {
    indigo: 'text-indigo-500 bg-indigo-50 dark:bg-indigo-950/40',
    amber: 'text-amber-500 bg-amber-50 dark:bg-amber-950/40',
    emerald: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/40',
    rose: 'text-rose-500 bg-rose-50 dark:bg-rose-950/40',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      title={hint}
      className="flex items-center gap-3 px-3 py-2 rounded-xl border border-theme bg-surface text-left hover:border-indigo-300 hover:shadow-sm transition-all cursor-pointer"
    >
      <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${colorMap[color]}`}>{icon}</span>
      <div className="min-w-0">
        <div className="text-lg font-bold text-main leading-none">{value}</div>
        <div className="text-2xs text-muted mt-1 truncate">{label}</div>
      </div>
      <ChevronRight size={13} className="ml-auto text-muted opacity-50 shrink-0" />
    </button>
  );
}

/* ───────────────────────── 统计明细抽屉 ───────────────────────── */

function DetailDrawer({
  kind,
  rows,
  homework,
  zh,
  onClose,
  onOpenHomework,
}: {
  kind: Exclude<DetailKind, null>;
  rows: DetailRow[];
  homework: Homework[];
  zh: boolean;
  onClose: () => void;
  onOpenHomework: (hwId: string) => void;
}) {
  const titleMap: Record<Exclude<DetailKind, null>, string> = {
    all: zh ? '作业清单' : 'Homework list',
    pending: zh ? '待批改明细' : 'Pending detail',
    graded: zh ? '已批改明细' : 'Graded detail',
    resubmit: zh ? '需重交明细' : 'Resubmit detail',
  };

  // 各类明细过滤
  const filtered = useMemo(() => {
    if (kind === 'all') return rows;
    if (kind === 'pending') return rows.filter((r) => r.status === 'pending' || r.status === 'unsubmitted');
    if (kind === 'graded') return rows.filter((r) => r.status === 'graded');
    return rows.filter((r) => r.status === 'resubmit');
  }, [kind, rows]);

  // 按作业分组统计（作业清单视图）
  const homeworkStats = useMemo(() => {
    return homework.filter((h) => h.status !== 'draft').map((h) => {
      const subs = h.submissions;
      return {
        id: h.id,
        title: h.title,
        className: h.className,
        dueAt: h.dueAt,
        submitted: subs.filter((s) => s.submittedAt).length,
        graded: subs.filter((s) => s.status === 'graded').length,
        pending: subs.filter((s) => s.submittedAt && s.status === 'pending').length,
        total: subs.length,
      };
    });
  }, [homework]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-full bg-surface border-l border-theme shadow-2xl flex flex-col"
      >
        {/* 抽屉头 */}
        <div className="px-5 py-4 border-b border-theme flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-bold text-main">{titleMap[kind]}</h2>
            <p className="text-xs text-muted mt-0.5">
              {kind === 'all'
                ? zh ? `共 ${homeworkStats.length} 份作业` : `${homeworkStats.length} homework`
                : zh ? `共 ${filtered.length} 条记录` : `${filtered.length} records`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted hover:text-main hover:bg-surface-secondary cursor-pointer"
            aria-label={zh ? '关闭' : 'Close'}
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {/* 作业清单视图 */}
          {kind === 'all' ? (
            homeworkStats.length === 0 ? (
              <div className="text-center py-16 text-sm text-muted">{zh ? '暂无作业' : 'No homework'}</div>
            ) : (
              <ul className="space-y-2">
                {homeworkStats.map((h) => (
                  <li key={h.id} className="rounded-xl border border-theme p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-main truncate">{h.title}</p>
                        <p className="text-2xs text-muted mt-1">{h.className} · {zh ? '截止' : 'Due'} {h.dueAt}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenHomework(h.id)}
                        className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg text-2xs font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer shrink-0"
                      >
                        {zh ? '去批改' : 'Open'}
                        <ChevronRight size={12} />
                      </button>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap mt-2.5 text-2xs">
                      <span className="px-2 py-0.5 rounded-full bg-surface-secondary border border-theme text-muted">{zh ? '提交' : 'Submitted'} {h.submitted}/{h.total}</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">{zh ? '已批改' : 'Graded'} {h.graded}</span>
                      {h.pending > 0 && <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">{zh ? '待批改' : 'Pending'} {h.pending}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : (
            /* 学生明细视图 */
            filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
                <CheckCircle2 size={36} className="text-emerald-400 opacity-60" />
                <p className="text-sm font-semibold text-main">{zh ? '这里没有记录' : 'No records'}</p>
                <p className="text-xs text-muted">
                  {kind === 'resubmit' && zh ? '没有被退回重交的作业。' : kind === 'pending' && zh ? '所有已提交作业都已批改。' : ''}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filtered.map((r, i) => {
                  const sub = SUBMIT_LABEL[r.status === 'unsubmitted' ? 'pending' : r.status];
                  return (
                    <div key={`${r.homeworkId}:${r.studentId}:${i}`} className="rounded-xl border border-theme p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-main">{r.name}</span>
                            <span className="text-2xs text-muted">{r.studentNumber}</span>
                            <span className={`px-1.5 py-0.5 rounded-full text-2xs font-semibold border ${
                              r.status === 'graded'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : r.status === 'resubmit'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : r.status === 'unsubmitted'
                                    ? 'bg-surface-secondary text-muted border-theme'
                                    : sub.cls
                            }`}>
                              {r.status === 'unsubmitted' ? (zh ? '未提交' : 'Not submitted') : SUBMIT_LABEL[r.status as SubmitStatus].zh}
                            </span>
                          </div>
                          <p className="text-2xs text-muted mt-1 truncate">{r.homeworkTitle}</p>
                        </div>
                        <div className="text-right shrink-0">
                          {r.status === 'graded' && r.score != null ? (
                            <div className="text-lg font-bold text-emerald-600">{r.score}<span className="text-2xs text-muted"> / 100</span></div>
                          ) : (
                            <span className="text-2xs text-muted">—</span>
                          )}
                        </div>
                      </div>
                      {r.feedback && (
                        <p className="text-2xs text-muted mt-2 pl-2 border-l-2 border-indigo-200">
                          {zh ? '评语：' : 'Feedback: '}{r.feedback}
                        </p>
                      )}
                      {r.submittedAt && (r.status === 'pending' || r.status === 'graded' || r.status === 'resubmit') && (
                        <div className="mt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => onOpenHomework(r.homeworkId)}
                            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg border border-theme text-2xs font-semibold text-main hover:bg-surface-secondary cursor-pointer"
                          >
                            {zh ? (r.status === 'graded' ? '查看批改' : '去批改') : 'Review'}
                            <ChevronRight size={12} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── 批改详情 ───────────────────────── */

function HomeworkGradingView({
  homework,
  zh,
  onBack,
  onGrade,
  notify,
}: {
  homework: Homework;
  zh: boolean;
  onBack: () => void;
  onGrade: (studentId: string, patch: Partial<GradeRecord>) => void;
  notify?: NotifyFn;
}) {
  const [selectedId, setSelectedId] = useState<string>(
    homework.submissions.find((s) => s.submittedAt && s.status === 'pending')?.studentId ??
      homework.submissions[0]?.studentId ??
      '',
  );
  const selected = homework.submissions.find((s) => s.studentId === selectedId) ?? null;
  const [score, setScore] = useState<string>(String(selected?.score ?? ''));
  const [feedback, setFeedback] = useState<string>(selected?.feedback ?? '');

  useEffect(() => {
    setScore(String(selected?.score ?? ''));
    setFeedback(selected?.feedback ?? '');
  }, [selectedId, selected?.score, selected?.feedback]);

  const submitted = homework.submissions.filter((s) => s.submittedAt);
  const graded = submitted.filter((s) => s.status === 'graded').length;
  const pending = submitted.filter((s) => s.status === 'pending').length;

  const save = (status: SubmitStatus, label: string) => {
    if (!selected) return;
    const num = Number(score);
    if (status === 'graded' && (!Number.isFinite(num) || num < 0 || num > homework.totalScore)) {
      notify?.('分数无效', `请输入 0–${homework.totalScore} 之间的分数`, 'error');
      return;
    }
    onGrade(selected.studentId, {
      score: status === 'graded' ? num : null,
      feedback,
      status,
    });
    notify?.('批改已保存', `${selected.name} · ${label}`, 'success');
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-surface border border-theme rounded-2xl shadow-xl overflow-hidden">
      {/* 详情头部 */}
      <div className="px-6 py-4 border-b border-theme bg-surface-secondary/70 flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-theme bg-surface hover:bg-surface-secondary text-xs font-semibold text-main cursor-pointer"
        >
          <ArrowLeft size={14} />
          {zh ? '返回' : 'Back'}
        </button>
        <div className="min-w-0">
          <h1 className="text-base font-bold text-main flex items-center gap-2 truncate">
            <ClipboardCheck size={18} className="text-indigo-500" />
            {homework.title}
          </h1>
          <p className="text-xs text-muted mt-0.5">
            {homework.className} · {homework.course} · {zh ? '截止' : 'Due'} {homework.dueAt}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2 text-2xs shrink-0">
          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            {zh ? '已批改' : 'Graded'} {graded}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
            {zh ? '待批改' : 'Pending'} {pending}
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden grid grid-cols-1 lg:grid-cols-[300px_1fr]">
        {/* 左侧：学生提交列表 */}
        <div className="border-r border-theme overflow-y-auto">
          <div className="px-4 py-3 border-b border-theme text-xs font-bold text-main sticky top-0 bg-surface z-10">
            {zh ? '学生提交' : 'Submissions'} · {submitted.length}/{homework.submissions.length}
          </div>
          <ul className="p-2 space-y-1">
            {homework.submissions.map((s) => {
              const sub = SUBMIT_LABEL[s.status];
              const active = s.studentId === selectedId;
              return (
                <li key={s.studentId}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(s.studentId)}
                    className={`w-full text-left px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                      active ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950/30' : 'border-transparent hover:bg-surface-secondary'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-main">{s.name}</span>
                      <span className={`px-1.5 py-0.5 rounded-full text-2xs font-semibold border ${sub.cls}`}>{sub.zh}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-2xs text-muted">
                      <span>{s.studentNumber}</span>
                      <span>·</span>
                      <span>{s.submittedAt ?? (zh ? '未提交' : 'Not submitted')}</span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* 右侧：批改面板 */}
        <div className="overflow-y-auto p-6">
          {!selected ? (
            <div className="flex items-center justify-center h-full text-sm text-muted">
              {zh ? '请从左侧选择一份提交' : 'Select a submission on the left'}
            </div>
          ) : !selected.submittedAt ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
              <Clock3 size={36} className="text-muted opacity-40" />
              <p className="text-sm font-semibold text-main">{selected.name} · {zh ? '尚未提交' : 'Not submitted'}</p>
              <p className="text-xs text-muted">{zh ? '该学生还没有提交作业，暂时无法批改。' : 'No submission to review yet.'}</p>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto space-y-5">
              <div>
                <h2 className="text-lg font-bold text-main">
                  {selected.name} <span className="text-xs font-normal text-muted">· {selected.studentNumber}</span>
                </h2>
                <p className="text-xs text-muted mt-1">
                  {zh ? '提交时间' : 'Submitted'} {selected.submittedAt} · {zh ? '满分' : 'Total'} {homework.totalScore}
                </p>
              </div>

              <div className="rounded-xl border border-theme bg-surface-secondary/50 p-4">
                <div className="text-xs font-bold text-main mb-2 flex items-center gap-1.5">
                  <FileText size={14} /> {zh ? '作业内容预览' : 'Submission preview'}
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  {zh
                    ? '演示提交：学生已完成本份作业的全部题目，包含源代码文件与简要说明文档。接入真实作业数据后，此处展示学生上传的文件与作答内容。'
                    : 'Demo submission: answers and attached files. Connect real homework data to show actual content here.'}
                </p>
              </div>

              <div className="rounded-xl border border-theme p-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-main mb-1.5">
                    {zh ? '评分' : 'Score'} <span className="text-muted">（0 – {homework.totalScore}）</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={homework.totalScore}
                      value={score}
                      onChange={(e) => setScore(e.target.value)}
                      className="w-28 px-3 py-1.5 border border-theme rounded-lg text-sm bg-surface text-main focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                    <span className="text-xs text-muted">/ {homework.totalScore}</span>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-main mb-1.5">{zh ? '批改评语' : 'Feedback'}</label>
                  <textarea
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    rows={4}
                    className="w-full px-3 py-2 border border-theme rounded-lg text-sm bg-surface text-main focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    placeholder={zh ? '写下你的评语与改进建议…' : 'Write your feedback…'}
                  />
                </div>
                <div className="flex items-center gap-2 flex-wrap pt-1">
                  <button
                    type="button"
                    onClick={() => save('graded', zh ? '评分已计入成绩' : 'Score recorded')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                  >
                    <Save size={14} />
                    {zh ? '保存批改' : 'Save grade'}
                  </button>
                  <button
                    type="button"
                    onClick={() => save('resubmit', zh ? '已标记为需重交' : 'Marked for resubmission')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100 cursor-pointer"
                  >
                    <XCircle size={14} />
                    {zh ? '退回重交' : 'Return'}
                  </button>
                  <button
                    type="button"
                    onClick={() => save('pending', zh ? '已重置为待批改' : 'Reset to pending')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-theme bg-surface text-xs font-semibold text-main hover:bg-surface-secondary cursor-pointer"
                  >
                    <CheckCircle2 size={14} />
                    {zh ? '重置待批改' : 'Reset'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── 新建作业弹窗 ───────────────────────── */

function CreateHomeworkDialog({
  zh,
  onClose,
  onCreated,
}: {
  zh: boolean;
  onClose: () => void;
  onCreated: (title: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(zh ? '请填写作业标题' : 'Title is required');
      return;
    }
    onCreated(title.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md bg-surface border border-theme rounded-2xl shadow-2xl p-5 space-y-4"
      >
        <h2 className="text-sm font-bold text-main">{zh ? '新建作业' : 'New homework'}</h2>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label htmlFor="hw-title" className="block text-xs font-semibold text-muted mb-1">
              {zh ? '作业标题' : 'Title'}
            </label>
            <input
              id="hw-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-theme rounded-lg text-xs bg-surface text-main focus:outline-none focus:ring-1 focus:ring-indigo-500"
              placeholder={zh ? '例如：第 4 章循环结构练习' : 'e.g. Chapter 4 exercises'}
            />
          </div>
          <p className="text-2xs text-muted">
            {zh ? `将发布到 ${CLASS_NAME}（${STUDENTS.length} 名学生）` : `Publish to ${CLASS_NAME} (${STUDENTS.length} students)`}
          </p>
          {error && <p role="alert" className="text-xs text-rose-600">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl border border-theme text-xs font-semibold text-main hover:bg-surface-secondary cursor-pointer"
            >
              {zh ? '取消' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
            >
              <Plus size={13} />
              {zh ? '创建作业' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
