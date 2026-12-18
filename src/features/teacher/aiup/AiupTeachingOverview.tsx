import React, { useEffect, useState } from 'react';
import { BookOpen, Users, FileCheck2, Send, ArrowUpRight } from 'lucide-react';
import { useAppData } from '../../../context/AppDataContext';
import { ccApi } from '../../course-center/api';

type AssignmentRow = {
  resource_type: 'course' | 'case';
  resource_id: string;
};

export function AiupTeachingOverview({ refreshKey = 0 }: { refreshKey?: number }) {
  const { classes, approvals, setTeacherTab } = useAppData();
  const [pushedResourceCount, setPushedResourceCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await ccApi.get('/teacher/assignments');
        const rows: AssignmentRow[] = data.assignments || [];
        const uniqueResources = new Set(
          rows.map((item) => `${item.resource_type}:${item.resource_id}`),
        );
        if (!cancelled) setPushedResourceCount(uniqueResources.size);
      } catch {
        if (!cancelled) setPushedResourceCount(0);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const stats = [
    { label: '在教课程', value: pushedResourceCount, icon: BookOpen },
    { label: '教学班级', value: classes.length, icon: Users },
    { label: '待复核作品', value: approvals.length, icon: FileCheck2, accent: true },
  ];

  return (
    <section className="aiup-card aiup-card-pad">
      <div className="aiup-page-head" style={{ marginBottom: 6 }}>
        <h3 className="aiup-section-title">教学概况</h3>
        <span className="aiup-term-pill">本学期</span>
      </div>

      <div className="aiup-overview-grid" style={{ marginTop: 18 }}>
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div className="aiup-stat" key={s.label}>
              <span className={`aiup-stat-num${s.accent ? ' aiup-stat-accent' : ''}`}>
                {String(s.value).padStart(2, '0')}
              </span>
              <span className="aiup-stat-label">
                <Icon size={13} style={{ verticalAlign: '-2px', marginRight: 5, opacity: 0.8 }} />
                {s.label}
              </span>
            </div>
          );
        })}
      </div>

      <div
        className="aiup-task-strip"
        role="button"
        tabIndex={0}
        onClick={() => setTeacherTab('assessments')}
        onKeyDown={(e) => {
          if (e.key === 'Enter') setTeacherTab('assessments');
        }}
      >
        <span className="aiup-task-strip-icon">
          <Send size={17} />
        </span>
        <span style={{ flex: 1 }}>
          <div className="aiup-task-strip-title">
            实训作业与任务下发 <ArrowUpRight size={13} style={{ verticalAlign: '-2px' }} />
          </div>
          <div className="aiup-task-strip-sub">布置实践任务，设定截止时间与评分维度</div>
        </span>
      </div>

      <div className="aiup-sync-note">数量随教学与批改操作实时同步</div>
    </section>
  );
}
