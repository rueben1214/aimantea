import React, { useMemo, useState } from 'react';
import { Search, Inbox } from 'lucide-react';
import { useAppData } from '../../../context/AppDataContext';

const COURSE_ART = '/aiup/course-planet.png';

function tagOf(mode?: string | null): string {
  if (mode === 'xuean') return '学案学习';
  if (mode === 'whiteboard' || !mode) return '白板';
  return String(mode);
}

function subOf(mode?: string | null): string {
  if (mode === 'xuean') return '学案学习课程';
  if (mode === 'whiteboard' || !mode) return '白板课程';
  return '互动课程';
}

export function AiupActiveCourses() {
  const { lessons, onViewCourse, setTeacherTab, addToast } = useAppData();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return lessons;
    return lessons.filter((l) => l.title.toLowerCase().includes(q));
  }, [lessons, query]);

  return (
    <section className="aiup-card aiup-card-pad">
      <div className="aiup-page-head" style={{ marginBottom: 18 }}>
        <h3 className="aiup-section-title">
          正在教学
          <span className="aiup-badge aiup-badge-blue" style={{ marginLeft: 8 }}>
            {lessons.length} 门课程
          </span>
        </h3>
        <div className="aiup-search-wrap">
          <span className="aiup-search-icon">
            <Search size={16} />
          </span>
          <input
            className="aiup-input"
            placeholder="搜索课程"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="搜索课程"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="aiup-empty">
          <Inbox size={40} />
          <span className="aiup-empty-text">{query ? '未找到匹配的课程' : '暂无正在教学的课程'}</span>
        </div>
      ) : (
        <div className="aiup-cgrid">
          {filtered.map((lesson) => (
            <article key={lesson.id} className="aiup-ccard">
              <div className="aiup-ccard-cover">
                <span className="aiup-ccard-pill">{tagOf(lesson.delivery_mode)}</span>
                <img src={COURSE_ART} alt="" aria-hidden="true" loading="lazy" />
              </div>
              <div className="aiup-ccard-body">
                <span className="aiup-ccard-meta">自建课程 · 暂无时长</span>
                <div className="aiup-ccard-title" title={lesson.title}>
                  {lesson.title}
                </div>
                <span className="aiup-ccard-sub">{subOf(lesson.delivery_mode)}</span>
                <span className="aiup-ccard-class">
                  {lesson.enrollment_count ?? 0} 名学生参与 · 教学进行中
                </span>
                <div className="aiup-ccard-div" />
                <div className="aiup-ccard-actions">
                  <button
                    type="button"
                    className="aiup-ccard-link"
                    onClick={() => setTeacherTab('courses')}
                  >
                    管理课程
                  </button>
                  <button
                    type="button"
                    className="aiup-ccard-link2"
                    onClick={() => addToast('开课信息与材料', '该入口尚未接入，当前为静态占位。', 'info')}
                  >
                    开课信息与材料
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
