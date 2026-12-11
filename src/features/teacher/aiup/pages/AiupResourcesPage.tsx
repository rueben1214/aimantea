import React, { useState } from 'react';
import { BookMarked, ArrowRight } from 'lucide-react';
import { useAppData } from '../../../../context/AppDataContext';

function setText(mode?: string | null): string {
  if (mode === 'xuean') return '学案学习';
  if (mode === 'whiteboard' || !mode) return '白板';
  return String(mode);
}

export function AiupResourcesPage() {
  const { lessons, onViewCourse, addToast } = useAppData();
  const [tab, setTab] = useState('AIGC');

  const cats = [
    { key: 'AIGC', value: lessons.length },
    { key: '提示词', value: 0 },
    { key: '本校自建', value: 0 },
    { key: '项目案例', value: 0 },
  ];

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">课程资源</h1>
        </div>

        <div className="aiup-statgrid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
          {cats.map((c) => (
            <div
              key={c.key}
              className="aiup-statcard"
              style={{
                cursor: 'pointer',
                borderColor: tab === c.key ? '#bcd4ff' : undefined,
                boxShadow: tab === c.key ? '0 0 0 3px rgba(22,100,255,0.08)' : undefined,
              }}
              onClick={() => setTab(c.key)}
            >
              <span className="aiup-statcard-label">{c.key}</span>
              <span className="aiup-statcard-num">{c.value}</span>
            </div>
          ))}
        </div>

        <div className="aiup-card" style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: 20 }}>
          {(tab === 'AIGC' ? lessons : []).length === 0 ? (
            <div className="aiup-empty">
              <BookMarked size={40} />
              <span className="aiup-empty-text">该分类暂无课程资源</span>
            </div>
          ) : (
            lessons.map((lesson) => (
              <div
                key={lesson.id}
                className="aiup-card-flat"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 18,
                  padding: '16px 18px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
                  <div
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 10,
                      background: 'linear-gradient(135deg,#eaf2fe,#d7e7ff)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#1664ff',
                      flexShrink: 0,
                    }}
                  >
                    <BookMarked size={20} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div className="aiup-ccard-meta">
                      <span className="aiup-badge aiup-badge-blue" style={{ marginRight: 8 }}>
                        {setText(lesson.delivery_mode)}
                      </span>
                      专业制作 · 暂无时长
                    </div>
                    <div className="aiup-ccard-title" style={{ fontSize: 15, marginTop: 4 }} title={lesson.title}>
                      {lesson.title}
                    </div>
                    <div className="aiup-ccard-sub" style={{ marginTop: 4 }}>
                      {setText(lesson.delivery_mode)}课程
                    </div>
                    <div className="aiup-ccard-class" style={{ marginTop: 2 }}>
                      8 课时 · {setText(lesson.delivery_mode)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="aiup-btn aiup-btn-secondary"
                  style={{ flexShrink: 0 }}
                  onClick={() => onViewCourse(lesson.id)}
                >
                  查看课程
                  <ArrowRight size={14} />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="aiup-sync-note" style={{ textAlign: 'left' }}>
          <button
            type="button"
            className="aiup-btn aiup-btn-link"
            onClick={() => addToast('课程资源库', '资源库导入尚未接入，当前为静态占位。', 'info')}
          >
            导入更多课程资源
          </button>
        </div>
      </div>
    </div>
  );
}
