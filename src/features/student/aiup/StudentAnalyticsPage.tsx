import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, Clock, FileBadge, MessageSquare } from 'lucide-react';
import { useAppData } from '../../../context/AppDataContext';
import { StudentPerformanceCharts } from '../StudentPerformanceCharts';

type StudentAssignmentRow = {
  id: string;
  title: string;
  class_name?: string;
  content?: string;
  submission_status?: 'submitted' | 'graded' | string | null;
  score?: number | null;
  feedback?: string | null;
  submitted_at?: number | string | null;
  graded_at?: number | string | null;
};

function toTimestamp(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return value;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatDate(value: number | string | null | undefined): string {
  const ts = toTimestamp(value);
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
}

function statusMeta(row: StudentAssignmentRow) {
  if (row.submission_status === 'graded') {
    return { label: '已批改', className: 'aiup-badge aiup-badge-green' };
  }
  if (row.submission_status === 'submitted') {
    return { label: '待批改', className: 'aiup-badge aiup-badge-gray' };
  }
  return { label: '未提交', className: 'aiup-badge aiup-badge-gray' };
}

/** 学生端学情分析：仅展示当前登录学生本人的作业、分数、反馈和既有成绩图表。 */
export function StudentAnalyticsPage() {
  const { session } = useAppData();
  const studentId = session?.studentId || session?.userId || session?.username || '';
  const [assignments, setAssignments] = useState<StudentAssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!studentId) {
      setError('未获取到学生身份，请重新登录。');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/students/${encodeURIComponent(studentId)}/dashboard`, {
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || '学情数据加载失败');
      setAssignments(Array.isArray(data?.assignments) ? data.assignments : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : '学情数据加载失败');
      setAssignments([]);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    void load();
  }, [load]);

  const graded = useMemo(
    () => assignments.filter((item) => item.submission_status === 'graded' && typeof item.score === 'number'),
    [assignments],
  );

  const averageScore = graded.length
    ? Math.round(graded.reduce((sum, item) => sum + Number(item.score || 0), 0) / graded.length)
    : null;
  const highestScore = graded.length ? Math.max(...graded.map((item) => Number(item.score || 0))) : null;
  const pendingCount = assignments.filter((item) => item.submission_status !== 'graded').length;

  if (loading) {
    return (
      <div className="aiup-page">
        <div className="aiup-card aiup-card-pad">
          <div className="text-sm text-slate-500">学情数据加载中…</div>
        </div>
      </div>
    );
  }

  return (
    <div className="aiup-page" data-testid="student-analytics-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">学情分析</h1>
        </div>

        {error && (
          <div className="aiup-card aiup-card-pad">
            <div className="text-sm text-rose-600">{error}</div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="aiup-card aiup-card-pad">
            <div className="text-xs font-bold text-slate-400">作业总数</div>
            <div className="mt-1 text-3xl font-black text-slate-900">{assignments.length}</div>
          </div>
          <div className="aiup-card aiup-card-pad">
            <div className="text-xs font-bold text-slate-400">已出分</div>
            <div className="mt-1 text-3xl font-black text-emerald-600">{graded.length}</div>
          </div>
          <div className="aiup-card aiup-card-pad">
            <div className="text-xs font-bold text-slate-400">平均分</div>
            <div className="mt-1 text-3xl font-black text-indigo-600">
              {averageScore === null ? '—' : `${averageScore}`}
            </div>
          </div>
          <div className="aiup-card aiup-card-pad">
            <div className="text-xs font-bold text-slate-400">最高分 / 待完成</div>
            <div className="mt-1 text-3xl font-black text-slate-900">
              {highestScore === null ? '—' : highestScore}
              <span className="ml-2 text-sm font-semibold text-amber-600">{pendingCount} 项未出分</span>
            </div>
          </div>
        </div>

        <StudentPerformanceCharts
          assignments={assignments as any[]}
          lang="zh"
          allowSamplePreview={false}
        />

        <div className="aiup-card aiup-card-pad">
          <h3 className="aiup-section-title flex items-center gap-2">
            <BarChart3 size={17} />
            我的作业与分数
          </h3>

          {assignments.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              老师布置作业并批改后，会在这里显示状态、分数和反馈。
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {assignments.map((item) => {
                const meta = statusMeta(item);
                return (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 transition hover:bg-slate-50"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-slate-900">{item.title}</div>
                        <div className="mt-1 text-xs text-slate-500">
                          {item.class_name || '当前班级'} · 布置时间 {formatDate(item.submitted_at)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={meta.className}>{meta.label}</span>
                        {item.submission_status === 'graded' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-black text-emerald-700">
                            <FileBadge size={13} />
                            {item.score ?? 0} 分
                          </span>
                        )}
                      </div>
                    </div>

                    {item.submission_status === 'submitted' && (
                      <div className="mt-3 flex items-center gap-1.5 text-xs text-blue-700">
                        <Clock size={13} />
                        已提交，等待老师批改。
                      </div>
                    )}

                    {item.submission_status === 'graded' && item.feedback && (
                      <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2 text-xs leading-5 text-emerald-900">
                        <div className="mb-1 flex items-center gap-1 font-bold">
                          <MessageSquare size={13} />
                          教师反馈
                        </div>
                        <div className="whitespace-pre-wrap text-slate-700">{item.feedback}</div>
                      </div>
                    )}

                    {item.submission_status !== 'graded' && !item.submission_status && (
                      <div className="mt-3 flex items-center gap-1.5 text-xs text-amber-700">
                        <CheckCircle2 size={13} />
                        作业提交入口以老师发布的具体任务为准。
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default StudentAnalyticsPage;
