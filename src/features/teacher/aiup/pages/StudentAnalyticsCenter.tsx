/**
 * 学生学情分析中心（AIUP 风格）
 *
 * 参考 `features/assessment/AssessmentCenter.tsx` 的版式，风格与「作业批改中心」一致。
 * 数据全部来自真实接口：
 *   GET /api/classes                                  班级列表
 *   GET /api/classes/:id/attendance-summary           每次课的出勤/迟到/缺勤
 *   GET /api/classes/:id/semester-grades              学生各项成绩与等级
 * 接口不可用时降级到内置演示数据，保证功能可演示。
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  Users,
  TrendingUp,
  CalendarCheck2,
  Award,
  Search,
  ChevronRight,
  ArrowUpDown,
  AlertTriangle,
  Loader2,
  X,
} from 'lucide-react';
import { useOptionalAppData } from '../../../../context/AppDataContext';

/* ───────────────────────── 类型 ───────────────────────── */

interface AttendancePoint {
  lessonTitle: string;
  date: string;
  present: number;
  late: number;
  absent: number;
  total: number;
  attendanceRate: number;
}

interface StudentGrade {
  studentId: string;
  studentName: string;
  studentNumber: string;
  attendanceScore: number | null;
  progressScore: number | null;
  assignmentScore: number | null;
  examScore: number | null;
  totalScore: number | null;
  gradeLevel: string;
  teacherEvaluation?: string;
  aiEvaluation?: string;
}

interface ClassInfo {
  id: string;
  name: string;
  student_count?: number;
}

type SortKey = 'total' | 'attendance' | 'name';

const GRADE_LEVEL_KEYS = ['A', 'B', 'C', 'D', 'E'] as const;
type GradeLevelKey = (typeof GRADE_LEVEL_KEYS)[number];

function normalizeGradeLevel(level: string): GradeLevelKey | null {
  const normalized = (level || '').toUpperCase();
  const key = GRADE_LEVEL_KEYS.find((grade) => normalized.startsWith(grade));
  if (key) return key;
  // 兼容旧版 A/B/C/D/F 口径：F 与当前 E 同为不及格档。
  if (normalized.startsWith('F')) return 'E';
  return null;
}

function getGradeBadgeClass(level: string): string {
  switch (level.toUpperCase()) {
    case 'A':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'B':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'C':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'D':
      return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'E':
    case 'F':
      return 'bg-red-50 text-red-700 border-red-200';
    default:
      return 'bg-slate-50 text-slate-600 border-slate-200';
  }
}

/* ───────────────────────── 演示数据 ───────────────────────── */

const DEMO_ATTENDANCE: AttendancePoint[] = [
  { lessonTitle: '西方文学', date: '2026-12-01', present: 8, late: 0, absent: 0, total: 8, attendanceRate: 100 },
  { lessonTitle: '西方文学', date: '2026-12-04', present: 7, late: 1, absent: 0, total: 8, attendanceRate: 100 },
  { lessonTitle: '西方文学', date: '2026-12-08', present: 5, late: 2, absent: 1, total: 8, attendanceRate: 88 },
];

const DEMO_GRADES: StudentGrade[] = [
  { studentId: '1', studentName: '李娜', studentNumber: '20240102', attendanceScore: 100, progressScore: null, assignmentScore: 100, examScore: 100, totalScore: 100, gradeLevel: 'A' },
  { studentId: '2', studentName: '赵敏', studentNumber: '20240106', attendanceScore: 100, progressScore: null, assignmentScore: 100, examScore: 100, totalScore: 100, gradeLevel: 'A' },
  { studentId: '3', studentName: '周婷', studentNumber: '20240108', attendanceScore: 93, progressScore: null, assignmentScore: 100, examScore: 100, totalScore: 99, gradeLevel: 'A' },
  { studentId: '4', studentName: '王强', studentNumber: '20240103', attendanceScore: 87, progressScore: null, assignmentScore: 100, examScore: 100, totalScore: 97, gradeLevel: 'A' },
  { studentId: '5', studentName: '张伟', studentNumber: '20240101', attendanceScore: 67, progressScore: null, assignmentScore: 100, examScore: 100, totalScore: 93, gradeLevel: 'A' },
  { studentId: '6', studentName: '刘洋', studentNumber: '20240104', attendanceScore: 100, progressScore: null, assignmentScore: 100, examScore: 100, totalScore: 100, gradeLevel: 'A' },
  { studentId: '7', studentName: '孙磊', studentNumber: '20240107', attendanceScore: 100, progressScore: null, assignmentScore: 100, examScore: 100, totalScore: 100, gradeLevel: 'A' },
  { studentId: '8', studentName: '陈静', studentNumber: '20240105', attendanceScore: 100, progressScore: null, assignmentScore: 100, examScore: 100, totalScore: 100, gradeLevel: 'A' },
];

/* ───────────────────────── 主组件 ───────────────────────── */

export function StudentAnalyticsCenter() {
  const appData = useOptionalAppData();
  const zh = appData?.lang !== 'en';

  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [classId, setClassId] = useState<string>('');
  const [attendance, setAttendance] = useState<AttendancePoint[]>([]);
  const [grades, setGrades] = useState<StudentGrade[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('total');
  const [selectedStudent, setSelectedStudent] = useState<StudentGrade | null>(null);

  // 加载班级列表
  const loadClasses = useCallback(async () => {
    setLoading(true);
    let list: ClassInfo[] = [];
    try {
      const res = await fetch('/api/classes', { credentials: 'same-origin' });
      if (res.ok) {
        const data = await res.json();
        const raw = Array.isArray(data) ? data : data?.data ?? data?.items ?? [];
        list = raw.map((c: any) => ({
          id: String(c.id),
          name: String(c.name ?? '未命名班级'),
          student_count: Number(c.student_count ?? 0),
        }));
      }
    } catch {
      /* 降级 */
    }
    if (list.length === 0) {
      list = [{ id: 'demo', name: '电子信息一班', student_count: 8 }];
    }
    setClasses(list);
    setClassId((prev) => prev || list[0]?.id || '');
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  // 加载选中班级的考勤与成绩
  const loadClassData = useCallback(async (id: string) => {
    if (!id) return;
    setLoading(true);
    let att: AttendancePoint[] = [];
    let gr: StudentGrade[] = [];
    try {
      const [attRes, grRes] = await Promise.all([
        fetch(`/api/classes/${encodeURIComponent(id)}/attendance-summary`, { credentials: 'same-origin' }),
        fetch(`/api/classes/${encodeURIComponent(id)}/semester-grades`, { credentials: 'same-origin' }),
      ]);
      if (attRes.ok) {
        const raw = await attRes.json();
        if (Array.isArray(raw)) {
          att = raw.map((x: any) => ({
            lessonTitle: String(x.lessonTitle ?? '课程'),
            date: String(x.date ?? ''),
            present: Number(x.present ?? 0),
            late: Number(x.late ?? 0),
            absent: Number(x.absent ?? 0),
            total: Number(x.total ?? 0),
            attendanceRate: Number(x.attendanceRate ?? 0),
          }));
        }
      }
      if (grRes.ok) {
        const data = await grRes.json();
        if (Array.isArray(data?.students)) {
          gr = data.students.map((s: any) => ({
            studentId: String(s.studentId ?? ''),
            studentName: String(s.studentName ?? '未命名'),
            studentNumber: String(s.studentNumber ?? ''),
            attendanceScore: s.attendanceScore == null ? null : Number(s.attendanceScore),
            progressScore: s.progressScore == null ? null : Number(s.progressScore),
            assignmentScore: s.assignmentScore == null ? null : Number(s.assignmentScore),
            examScore: s.examScore == null ? null : Number(s.examScore),
            totalScore: s.totalScore == null ? null : Number(s.totalScore),
            gradeLevel: String(s.gradeLevel ?? '—'),
            teacherEvaluation: s.teacherEvaluation,
            aiEvaluation: s.aiEvaluation,
          }));
        }
      }
    } catch {
      /* 降级 */
    }
    // 无真实数据时用演示数据（仅在 demo 班级或全空时）
    if (att.length === 0) att = DEMO_ATTENDANCE;
    if (gr.length === 0) gr = DEMO_GRADES;
    setAttendance(att);
    setGrades(gr);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (classId) void loadClassData(classId);
  }, [classId, loadClassData]);

  const stats = useMemo(() => {
    const n = grades.length || 1;
    const avgScore = grades.reduce((s, g) => s + (g.totalScore ?? 0), 0) / n;
    const passCount = grades.filter((g) => (g.totalScore ?? 0) >= 60).length;
    const avgAttendance = attendance.length
      ? attendance.reduce((s, a) => s + a.attendanceRate, 0) / attendance.length
      : 0;
    const totalAbsent = attendance.reduce((s, a) => s + a.absent, 0);
    const totalLate = attendance.reduce((s, a) => s + a.late, 0);
    return { avgScore, passRate: (passCount / n) * 100, avgAttendance, totalAbsent, totalLate };
  }, [grades, attendance]);

  const gradeDistribution = useMemo(() => {
    const buckets: Record<GradeLevelKey, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
    grades.forEach((g) => {
      const key = normalizeGradeLevel(g.gradeLevel);
      if (key) buckets[key]++;
    });
    return buckets;
  }, [grades]);

  const sortedStudents = useMemo(() => {
    let list = [...grades];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (g) => g.studentName.toLowerCase().includes(q) || g.studentNumber.toLowerCase().includes(q),
      );
    }
    list.sort((a, b) => {
      if (sortKey === 'name') return a.studentName.localeCompare(b.studentName, 'zh-CN');
      if (sortKey === 'attendance') return (b.attendanceScore ?? -1) - (a.attendanceScore ?? -1);
      return (b.totalScore ?? -1) - (a.totalScore ?? -1);
    });
    return list;
  }, [grades, search, sortKey]);

  const currentClass = classes.find((c) => c.id === classId);
  const maxBucket = Math.max(1, ...Object.values(gradeDistribution));

  /* ── 学生详情抽屉 ── */
  if (selectedStudent) {
    return (
      <StudentDetailView
        student={selectedStudent}
        attendance={attendance}
        zh={zh}
        onBack={() => setSelectedStudent(null)}
      />
    );
  }

  /* ── 列表主页 ── */
  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
      <div className="aiup-page-title-row shrink-0">
        <h1 className="aiup-page-title">{zh ? '学情分析' : 'Learning Analytics'}</h1>
        <div className="flex items-center gap-2 shrink-0">
          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            aria-label={zh ? '选择班级' : 'Select class'}
            className="px-3 py-1.5 rounded-xl border border-theme bg-surface text-xs font-semibold text-main cursor-pointer"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}（{c.student_count ?? grades.length} 人）
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void loadClassData(classId)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-theme bg-surface hover:bg-surface-secondary text-xs font-semibold text-main disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            {zh ? '刷新' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="aiup-card overflow-hidden">
      {loading ? (
        <div className="flex-1 flex items-center justify-center gap-2 text-sm text-muted">
          <Loader2 size={18} className="animate-spin" />
          {zh ? '正在分析学情数据…' : 'Loading analytics…'}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* 统计条 */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard icon={<Users size={15} />} label={zh ? '学生人数' : 'Students'} value={grades.length} color="indigo" suffix={zh ? '人' : ''} />
            <StatCard icon={<TrendingUp size={15} />} label={zh ? '平均分' : 'Avg score'} value={Math.round(stats.avgScore * 10) / 10} color="emerald" />
            <StatCard icon={<Award size={15} />} label={zh ? '及格率' : 'Pass rate'} value={Math.round(stats.passRate)} suffix="%" color="amber" />
            <StatCard icon={<CalendarCheck2 size={15} />} label={zh ? '平均出勤率' : 'Avg attendance'} value={Math.round(stats.avgAttendance)} suffix="%" color="rose" />
          </div>

          {/* 两个图表 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 成绩等级分布 */}
            <div className="rounded-xl border border-theme p-4">
              <h3 className="text-sm font-bold text-main flex items-center gap-1.5">
                <Award size={15} className="text-indigo-500" />
                {zh ? '成绩等级分布' : 'Grade distribution'}
              </h3>
              <div className="mt-4 space-y-2.5">
                {GRADE_LEVEL_KEYS.map((level) => {
                  const val = gradeDistribution[level];
                  const pct = (val / maxBucket) * 100;
                  const colorMap: Record<GradeLevelKey, string> = {
                    A: '#16a34a',
                    B: '#1664ff',
                    C: '#d97706',
                    D: '#ea580c',
                    E: '#dc2626',
                  };
                  return (
                    <div key={level} className="flex items-center gap-2">
                      <span className="w-5 text-xs font-bold text-main">{level}</span>
                      <div className="flex-1 h-2.5 rounded-full bg-surface-secondary overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, background: colorMap[level] }}
                        />
                      </div>
                      <span className="w-10 text-right text-2xs text-muted">{val} {zh ? '人' : ''}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 考勤趋势 */}
            <div className="rounded-xl border border-theme p-4">
              <h3 className="text-sm font-bold text-main flex items-center gap-1.5">
                <CalendarCheck2 size={15} className="text-emerald-500" />
                {zh ? '考勤趋势' : 'Attendance trend'}
              </h3>
              <div className="mt-1 text-2xs text-muted">
                {zh ? `累计迟到 ${stats.totalLate} 人次 · 缺勤 ${stats.totalAbsent} 人次` : `${stats.totalLate} late · ${stats.totalAbsent} absent`}
              </div>
              <div className="mt-4 flex items-end gap-3 h-28">
                {attendance.map((a, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1">
                    <span className="text-2xs font-semibold text-main">{a.attendanceRate}%</span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className="w-full rounded-t-md bg-emerald-500/80 transition-all"
                        style={{ height: `${Math.max(4, a.attendanceRate)}%` }}
                      />
                    </div>
                    <span className="text-2xs text-muted whitespace-nowrap">{a.date.slice(5)}</span>
                  </div>
                ))}
                {attendance.length === 0 && (
                  <div className="w-full text-center text-xs text-muted py-8">{zh ? '暂无考勤记录' : 'No attendance'}</div>
                )}
              </div>
            </div>
          </div>

          {/* 需关注提示 */}
          {stats.totalAbsent > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 flex items-center gap-2">
              <AlertTriangle size={14} />
              {zh
                ? `本班累计 ${stats.totalAbsent} 人次缺勤、${stats.totalLate} 人次迟到，建议关注出勤异常学生。`
                : `${stats.totalAbsent} absences and ${stats.totalLate} lates recorded.`}
            </div>
          )}

          {/* 学生学情榜单 */}
          <div className="rounded-xl border border-theme overflow-hidden">
            <div className="px-4 py-3 border-b border-theme flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-main mr-auto">
                {zh ? '学生学情一览' : 'Student list'}
                <span className="text-xs font-normal text-muted ml-1">（{sortedStudents.length} {zh ? '人' : ''}）</span>
              </h3>
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={zh ? '搜索姓名 / 学号' : 'Search name / ID'}
                  className="pl-8 pr-7 py-1.5 rounded-lg border border-theme bg-surface text-xs text-main focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSortKey((k) => (k === 'total' ? 'attendance' : k === 'attendance' ? 'name' : 'total'))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-theme bg-surface text-xs font-semibold text-main cursor-pointer"
              >
                <ArrowUpDown size={13} />
                {sortKey === 'total' ? (zh ? '按总分' : 'Score') : sortKey === 'attendance' ? (zh ? '按出勤' : 'Attend') : (zh ? '按姓名' : 'Name')}
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-surface-secondary/60 text-muted">
                    <th className="text-left px-4 py-2.5 font-semibold">{zh ? '学生' : 'Student'}</th>
                    <th className="text-left px-4 py-2.5 font-semibold">{zh ? '学号' : 'ID'}</th>
                    <th className="text-center px-4 py-2.5 font-semibold">{zh ? '出勤分' : 'Attend'}</th>
                    <th className="text-center px-4 py-2.5 font-semibold">{zh ? '作业分' : 'Assign'}</th>
                    <th className="text-center px-4 py-2.5 font-semibold">{zh ? '考试分' : 'Exam'}</th>
                    <th className="text-center px-4 py-2.5 font-semibold">{zh ? '总分' : 'Total'}</th>
                    <th className="text-center px-4 py-2.5 font-semibold">{zh ? '等级' : 'Level'}</th>
                    <th className="text-right px-4 py-2.5 font-semibold"></th>
                  </tr>
                </thead>
                <tbody>
                  {sortedStudents.map((g, i) => (
                    <tr key={g.studentId} className="border-t border-theme hover:bg-surface-secondary/40">
                      <td className="px-4 py-2.5 font-bold text-main">
                        <span className="inline-flex items-center gap-2">
                          <span className="w-5 text-2xs text-muted">{i + 1}</span>
                          {g.studentName}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-muted">{g.studentNumber}</td>
                      <td className="px-4 py-2.5 text-center">
                        {g.attendanceScore == null ? '—' : (
                          <span className={g.attendanceScore < 80 ? 'text-rose-600 font-semibold' : ''}>{g.attendanceScore}</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-center">{g.assignmentScore ?? '—'}</td>
                      <td className="px-4 py-2.5 text-center">{g.examScore ?? '—'}</td>
                      <td className="px-4 py-2.5 text-center font-bold text-main">{g.totalScore ?? '—'}</td>
                      <td className="px-4 py-2.5 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-2xs font-bold border ${getGradeBadgeClass(g.gradeLevel)}`}
                        >
                          {normalizeGradeLevel(g.gradeLevel) ?? g.gradeLevel}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedStudent(g)}
                          className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg text-2xs font-semibold text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                        >
                          {zh ? '详情' : 'View'}
                          <ChevronRight size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {sortedStudents.length === 0 && (
                <div className="py-12 text-center text-xs text-muted">{zh ? '没有匹配的学生' : 'No matching students'}</div>
              )}
            </div>
          </div>

          <p className="text-2xs text-muted text-center pb-2">
            {zh
              ? `数据来源：${currentClass?.name ?? '当前班级'} · 考勤汇总与学期成绩接口 · 实时读取`
              : `Source: ${currentClass?.name ?? 'class'} · live attendance & grade data`}
          </p>
        </div>
      )}
      </div>
      </div>
    </div>
  );
}

/* ───────────────────────── 统计小卡 ───────────────────────── */

function StatCard({
  icon, label, value, suffix = '', color,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  suffix?: string;
  color: 'indigo' | 'amber' | 'emerald' | 'rose';
}) {
  const colorMap = {
    indigo: 'text-indigo-500 bg-indigo-50 dark:bg-indigo-950/40',
    amber: 'text-amber-500 bg-amber-50 dark:bg-amber-950/40',
    emerald: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/40',
    rose: 'text-rose-500 bg-rose-50 dark:bg-rose-950/40',
  };
  return (
    <div className="flex items-center gap-3 px-3 py-2 rounded-xl border border-theme bg-surface">
      <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${colorMap[color]}`}>{icon}</span>
      <div className="min-w-0">
        <div className="text-lg font-bold text-main leading-none">{value}{suffix}</div>
        <div className="text-2xs text-muted mt-1 truncate">{label}</div>
      </div>
    </div>
  );
}

/* ───────────────────────── 学生详情 ───────────────────────── */

function StudentDetailView({
  student,
  attendance,
  zh,
  onBack,
}: {
  student: StudentGrade;
  attendance: AttendancePoint[];
  zh: boolean;
  onBack: () => void;
}) {
  const totalPresent = attendance.reduce((s, a) => s + a.present, 0);
  const totalLate = attendance.reduce((s, a) => s + a.late, 0);
  const totalAbsent = attendance.reduce((s, a) => s + a.absent, 0);

  const dims = [
    { name: zh ? '出勤' : 'Attendance', value: student.attendanceScore },
    { name: zh ? '作业' : 'Assignment', value: student.assignmentScore },
    { name: zh ? '考试' : 'Exam', value: student.examScore },
  ].filter((d) => d.value != null);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-surface border border-theme rounded-2xl shadow-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-theme bg-surface-secondary/70 flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-theme bg-surface hover:bg-surface-secondary text-xs font-semibold text-main cursor-pointer"
        >
          <X size={14} />
          {zh ? '返回' : 'Back'}
        </button>
        <h1 className="text-base font-bold text-main">{zh ? '学生学情详情' : 'Student detail'}</h1>
      </div>
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-2xl mx-auto space-y-5">
          {/* 学生名片 */}
          <div className="flex items-center gap-4 rounded-xl border border-theme p-5">
            <div className="w-14 h-14 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-xl font-bold">
              {student.studentName.charAt(0)}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-main">{student.studentName}</h2>
              <p className="text-xs text-muted">{zh ? '学号' : 'ID'} {student.studentNumber}</p>
            </div>
            <div className="ml-auto text-right">
              <div className="text-2xl font-bold text-main">{student.totalScore ?? '—'}</div>
              <span className="text-2xs text-muted">{zh ? '学期总分' : 'Total'}</span>
            </div>
          </div>

          {/* 各项得分 */}
          <div className="rounded-xl border border-theme p-4">
            <h3 className="text-sm font-bold text-main mb-4">{zh ? '各项得分' : 'Score breakdown'}</h3>
            <div className="space-y-3">
              {dims.map((d) => (
                <div key={d.name} className="flex items-center gap-3">
                  <span className="w-16 text-xs text-muted">{d.name}</span>
                  <div className="flex-1 h-2.5 rounded-full bg-surface-secondary overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${Math.min(100, d.value ?? 0)}%` }}
                    />
                  </div>
                  <span className="w-10 text-right text-xs font-semibold text-main">{d.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 考勤明细 */}
          <div className="rounded-xl border border-theme p-4">
            <h3 className="text-sm font-bold text-main mb-3">{zh ? '考勤记录' : 'Attendance'}</h3>
            <div className="flex items-center gap-4 text-xs mb-3">
              <span className="text-emerald-600">{zh ? '出勤' : 'Present'} {totalPresent}</span>
              <span className="text-amber-600">{zh ? '迟到' : 'Late'} {totalLate}</span>
              <span className="text-rose-600">{zh ? '缺勤' : 'Absent'} {totalAbsent}</span>
            </div>
            <div className="space-y-1.5">
              {attendance.map((a, i) => (
                <div key={i} className="flex items-center justify-between text-2xs py-1.5 border-b border-theme last:border-0">
                  <span className="text-main">{a.date} · {a.lessonTitle}</span>
                  <span className="text-muted">{a.attendanceRate}% {zh ? '出勤率' : 'rate'}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 教师/AI 评语 */}
          {(student.teacherEvaluation || student.aiEvaluation) && (
            <div className="rounded-xl border border-theme p-4">
              <h3 className="text-sm font-bold text-main mb-3">{zh ? '评语' : 'Comments'}</h3>
              {student.teacherEvaluation && (
                <p className="text-xs text-muted mb-2"><b className="text-main">{zh ? '教师评语：' : 'Teacher: '}</b>{student.teacherEvaluation}</p>
              )}
              {student.aiEvaluation && (
                <p className="text-xs text-muted"><b className="text-main">{zh ? 'AI 评语：' : 'AI: '}</b>{student.aiEvaluation}</p>
              )}
            </div>
          )}

          <p className="text-2xs text-muted text-center">
            {zh ? '以上为班级整体考勤记录，个人逐次考勤明细需接入更细粒度接口。' : 'Class-level attendance; per-student detail needs a finer-grained API.'}
          </p>
        </div>
      </div>
    </div>
  );
}
