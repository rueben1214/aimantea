import React, { useMemo, useState } from 'react';
import { Search, Plus, ArrowRight } from 'lucide-react';
import { useAppData } from '../../../../context/AppDataContext';

const STAGES = ['全部', '待开课', '已开课', '待配课', '来源需核对'];

export function AiupPreparePage() {
  const { lessons, classes, addToast, setTeacherTab, onViewCourse } = useAppData();
  const [stage, setStage] = useState('全部');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lessons.filter((l) => !q || l.title.toLowerCase().includes(q));
  }, [lessons, query]);

  const classNames = classes.map((c) => c.name).slice(0, 3).join('、') || '—';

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

        <div className="aiup-statgrid" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
          <div className="aiup-statcard">
            <span className="aiup-statcard-num">{lessons.length}</span>
            <span className="aiup-statcard-label">方案课程</span>
          </div>
          <div className="aiup-statcard">
            <span className="aiup-statcard-num">0</span>
            <span className="aiup-statcard-label">保留的已开课程</span>
          </div>
        </div>

        {/* 培养方案卡 */}
        <div className="aiup-card aiup-card-pad" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>校方培养方案</div>
            <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--aiup-ink)', marginTop: 4 }}>
              《数字媒体技术 2025 版》
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 6 }}>
              共 42 门 · 本平台 {lessons.length} 门
            </div>
          </div>
          <button
            type="button"
            className="aiup-btn aiup-btn-secondary"
            onClick={() => addToast('培养方案', '方案详情页尚未接入，当前为静态占位。', 'info')}
          >
            查看方案
          </button>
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
          <table className="aiup-table">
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
                filtered.map((l, i) => (
                  <tr key={l.id}>
                    <td style={{ fontWeight: 700 }}>
                      {l.title}
                      <span style={{ color: '#94a0b0', fontWeight: 500, fontSize: 12, marginLeft: 6 }}>
                        第 {(i % 3) + 2} 学期
                      </span>
                    </td>
                    <td>
                      <div style={{ fontSize: 12.5 }}>1 门实训课</div>
                      <button
                        type="button"
                        className="aiup-btn aiup-btn-link"
                        style={{ paddingLeft: 0 }}
                        onClick={() => onViewCourse(l.id)}
                      >
                        查看教学内容
                      </button>
                    </td>
                    <td style={{ fontSize: 12.5, maxWidth: 220 }}>
                      <span style={{ color: '#1d2129', fontWeight: 600 }}>演示教师</span>
                      <div style={{ color: '#59616e' }}>{classNames}</div>
                    </td>
                    <td>
                      <span className="aiup-badge aiup-badge-green">已开课</span>
                      <div style={{ fontSize: 11.5, color: '#94a0b0', marginTop: 4 }}>开课人：演示教师</div>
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
                          onClick={() => addToast('开课班级', '开课班级设置尚未接入，当前为静态占位。', 'info')}
                        >
                          开课班级
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="aiup-card aiup-card-pad">
          <h3 className="aiup-section-title">保留的已开课程 · 0 门</h3>
          <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '10px 0 16px', lineHeight: 1.8 }}>
            这里保留历史版本方案的课程、来源方案已删除的课程，以及校方导入方案前按赛道直接开的课。
          </p>
          <button
            type="button"
            className="aiup-btn aiup-btn-secondary"
            onClick={() => addToast('保留课程', '当前没有历史保留课程。', 'info')}
          >
            <Plus size={14} />
            查看历史方案
          </button>
        </div>
      </div>
    </div>
  );
}
