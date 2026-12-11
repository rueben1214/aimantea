import React, { useMemo, useState } from 'react';
import { Plus, Search, Users, Inbox, ArrowRight } from 'lucide-react';
import { useAppData } from '../../../../context/AppDataContext';

export function AiupClassesPage() {
  const { classes, addToast, setTeacherTab } = useAppData();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter((c) => c.name.toLowerCase().includes(q));
  }, [classes, query]);

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">我的班级</h1>
          <button
            type="button"
            className="aiup-btn aiup-btn-secondary"
            onClick={() => addToast('新建教学班', '建班向导尚未接入，请从「更多 / 系统 → 课程管理」管理班级。', 'info')}
          >
            <Plus size={15} />
            新建教学班
          </button>
        </div>

        <div className="aiup-search-wrap">
          <span className="aiup-search-icon">
            <Search size={16} />
          </span>
          <input
            className="aiup-input"
            placeholder="搜索教学班"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="搜索教学班"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="aiup-card aiup-empty">
            <Inbox size={40} />
            <span className="aiup-empty-text">{query ? '未找到匹配的班级' : '暂无班级'}</span>
          </div>
        ) : (
          <div className="aiup-cgrid">
            {filtered.map((cls) => (
              <article key={cls.id} className="aiup-card" style={{ padding: '20px 22px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Users size={20} color="#8a94a6" />
                  <span className="aiup-badge aiup-badge-blue">行政班</span>
                </div>
                <h3 style={{ fontSize: 20, fontWeight: 800, color: 'var(--aiup-ink)', margin: '14px 0 8px' }}>
                  {cls.name}
                </h3>
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  2026 秋季 · {cls.student_count ?? 0} 名已登记学生 · {cls.course_count ?? 0} 门在教课
                </div>
                <div style={{ marginTop: 18 }}>
                  <button
                    type="button"
                    className="aiup-btn aiup-btn-secondary"
                    onClick={() => setTeacherTab('classes_detail')}
                  >
                    查看班级
                    <ArrowRight size={14} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
