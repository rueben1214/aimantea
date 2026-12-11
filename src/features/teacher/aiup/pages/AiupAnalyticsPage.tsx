import React, { useMemo, useState } from 'react';
import { Download, Users2, Inbox } from 'lucide-react';
import { useAppData } from '../../../../context/AppDataContext';

const RADAR_DIMS = [
  { name: '创意策划', value: 60 },
  { name: '视觉设计', value: 78 },
  { name: '工具操作', value: 72 },
  { name: '内容生产', value: 0 },
  { name: '项目协作', value: 0 },
  { name: '技术实现', value: 0 },
];

function radarPoints(values: number[], radius: number, cx: number, cy: number) {
  return values
    .map((v, i) => {
      const angle = (-90 + i * 60) * (Math.PI / 180);
      const r = (radius * v) / 100;
      return `${cx + r * Math.cos(angle)},${cy + r * Math.sin(angle)}`;
    })
    .join(' ');
}

function gridRing(radius: number, cx: number, cy: number) {
  return Array.from({ length: 6 })
    .map((_, i) => {
      const angle = (-90 + i * 60) * (Math.PI / 180);
      return `${cx + radius * Math.cos(angle)},${cy + radius * Math.sin(angle)}`;
    })
    .join(' ');
}

export function AiupAnalyticsPage() {
  const { classes, students, addToast } = useAppData();
  const [tab, setTab] = useState('班级概览');
  const [classId, setClassId] = useState(classes[0]?.id ?? '');
  const [filterClass, setFilterClass] = useState('');

  const currentClass = classes.find((c) => c.id === classId) || classes[0];

  const buckets = [
    { k: '<60', v: 0 },
    { k: '60-69', v: 1 },
    { k: '70-79', v: 0 },
    { k: '80-89', v: 1 },
    { k: '90+', v: 0 },
    { k: '无成绩', v: Math.max(students.length - 2, 0) },
  ];

  const studentRows = useMemo(() => {
    return students.filter((s) => !filterClass || (s as any).class_id === filterClass).slice(0, 30);
  }, [students, filterClass]);

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">学情分析</h1>
        </div>

        <div className="aiup-segments">
          {['班级概览', '学生一览', '项目参与'].map((t) => (
            <button key={t} type="button" className={`aiup-seg${tab === t ? ' on' : ''}`} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>

        {tab === '班级概览' && (
          <>
            <div className="aiup-page-head">
              <div className="aiup-toolbar">
                <h3 className="aiup-section-title">班级学情</h3>
                <select
                  className="aiup-track-select"
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  aria-label="选择班级"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}（{c.student_count ?? 0} 人）
                    </option>
                  ))}
                  {classes.length === 0 && <option value="">暂无班级</option>}
                </select>
              </div>
              <button
                type="button"
                className="aiup-btn aiup-btn-secondary"
                onClick={() => addToast('导出成绩 CSV', '成绩导出尚未接入，当前为静态占位。', 'info')}
              >
                <Download size={14} />
                导出成绩 CSV
              </button>
            </div>

            <div className="aiup-statgrid" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))' }}>
              {[
                { k: '学生数', v: currentClass?.student_count ?? students.length },
                { k: '已建画像', v: students.length },
                { k: '提交作品', v: 7 },
                { k: '已评成绩', v: 6 },
              ].map((s) => (
                <div key={s.k} className="aiup-statcard">
                  <span className="aiup-statcard-num">{s.v}</span>
                  <span className="aiup-statcard-label">{s.k}</span>
                </div>
              ))}
            </div>

            <div className="aiup-statgrid" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
              <div className="aiup-card aiup-card-pad">
                <h4 className="aiup-section-title" style={{ fontSize: 14 }}>
                  批改进度
                </h4>
                <div style={{ marginTop: 14 }}>
                  <div className="aiup-progress-row">
                    <span className="aiup-progress-label">已评</span>
                    <div className="aiup-progress">
                      <i style={{ width: '86%', background: '#16a34a' }} />
                    </div>
                    <span className="aiup-progress-value">6 份 · 86%</span>
                  </div>
                  <div className="aiup-progress-row">
                    <span className="aiup-progress-label">待评</span>
                    <div className="aiup-progress">
                      <i style={{ width: '14%', background: '#1664ff' }} />
                    </div>
                    <span className="aiup-progress-value">1 份 · 14%</span>
                  </div>
                </div>
              </div>

              <div className="aiup-card aiup-card-pad">
                <h4 className="aiup-section-title" style={{ fontSize: 14 }}>
                  画像覆盖
                </h4>
                <div style={{ marginTop: 14 }}>
                  <div className="aiup-progress-row">
                    <span className="aiup-progress-label">已建画像</span>
                    <div className="aiup-progress">
                      <i style={{ width: '100%', background: '#16a34a' }} />
                    </div>
                    <span className="aiup-progress-value">{students.length} 人 · 100%</span>
                  </div>
                  <div className="aiup-progress-row">
                    <span className="aiup-progress-label">无画像</span>
                    <div className="aiup-progress">
                      <i style={{ width: '0%', background: '#cbd5e1' }} />
                    </div>
                    <span className="aiup-progress-value">0 人 · 0%</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="aiup-card aiup-card-pad">
              <h4 className="aiup-section-title" style={{ fontSize: 14 }}>
                成绩分档分布
              </h4>
              <div className="aiup-sync-note" style={{ textAlign: 'left', marginTop: 4 }}>
                按学生平均分 · 无成绩单列不计入分档
              </div>
              <div className="aiup-bargroup">
                {buckets.map((b) => {
                  const h = Math.max(b.v, 0) === 0 ? 4 : Math.min(100, 20 + b.v * 22);
                  return (
                    <div key={b.k} className="aiup-barcol">
                      <em>{b.v}</em>
                      <b style={{ height: h, background: b.k === '无成绩' ? '#e5e7eb' : undefined }} />
                      <span>{b.k}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="aiup-card aiup-card-pad">
              <h4 className="aiup-section-title" style={{ fontSize: 14 }}>
                班级能力雷达（3 维均值）
              </h4>
              <div className="aiup-sync-note" style={{ textAlign: 'left', marginTop: 4 }}>
                仅统计已建画像的学生
              </div>
              <div className="aiup-radar-wrap" style={{ marginTop: 12 }}>
                <svg width={230} height={230} viewBox="0 0 230 230" role="img" aria-label="能力雷达图">
                  {[90, 70, 50, 30].map((r) => (
                    <polygon
                      key={r}
                      points={gridRing(r, 115, 115)}
                      fill="none"
                      stroke="#e5e9f0"
                      strokeWidth={1}
                    />
                  ))}
                  {RADAR_DIMS.map((_, i) => {
                    const angle = (-90 + i * 60) * (Math.PI / 180);
                    return (
                      <line
                        key={i}
                        x1={115}
                        y1={115}
                        x2={115 + 90 * Math.cos(angle)}
                        y2={115 + 90 * Math.sin(angle)}
                        stroke="#eef1f6"
                        strokeWidth={1}
                      />
                    );
                  })}
                  <polygon
                    points={radarPoints(RADAR_DIMS.map((d) => d.value), 90, 115, 115)}
                    fill="rgba(22,100,255,0.16)"
                    stroke="#1664ff"
                    strokeWidth={1.6}
                  />
                </svg>
                <div className="aiup-radar-legend">
                  {RADAR_DIMS.map((d) => (
                    <div key={d.name}>
                      <span>{d.name}</span>
                      <b>{d.value > 0 ? d.value : '暂无数据'}</b>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="aiup-card aiup-card-pad">
              <h4 className="aiup-section-title" style={{ fontSize: 14 }}>
                高频薄弱知识点
              </h4>
              <div className="aiup-sync-note" style={{ textAlign: 'left', marginTop: 4 }}>
                自测口径 · 来自学生练习自评，综合测验成绩不计入此表
              </div>
              <div className="aiup-weak-list" style={{ marginTop: 8 }}>
                {[
                  '提示词设计的伦理边界识别方法',
                  'AI 文生图与文生视频的提示词撰写方法',
                  '短视频数据复盘：播放、完播与转化指标解读',
                ].map((t) => (
                  <div key={t} className="aiup-weak-item">
                    <span>{t}</span>
                    <span className="aiup-weak-count">1 人 / {students.length || 4}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === '学生一览' && (
          <div className="aiup-card aiup-table-wrap" style={{ padding: 0 }}>
            <div style={{ padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'center' }}>
              <Users2 size={16} color="#8a94a6" />
              <select
                className="aiup-track-select"
                value={filterClass}
                onChange={(e) => setFilterClass(e.target.value)}
                aria-label="按班级筛选"
              >
                <option value="">全部班级</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <span style={{ fontSize: 12.5, color: '#59616e' }}>共 {studentRows.length} 名学生</span>
            </div>
            {studentRows.length === 0 ? (
              <div className="aiup-empty">
                <Inbox size={36} />
                <span className="aiup-empty-text">暂无学生数据</span>
              </div>
            ) : (
              <table className="aiup-table">
                <thead>
                  <tr>
                    <th>学生</th>
                    <th>学号</th>
                    <th>画像状态</th>
                    <th>最近成绩</th>
                  </tr>
                </thead>
                <tbody>
                  {studentRows.map((s: any) => (
                    <tr key={s.id}>
                      <td style={{ fontWeight: 700 }}>{s.name}</td>
                      <td style={{ color: '#59616e' }}>{s.student_no ?? s.id?.slice(0, 8) ?? '—'}</td>
                      <td>
                        <span className="aiup-badge aiup-badge-green">已建画像</span>
                      </td>
                      <td>—</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === '项目参与' && (
          <div className="aiup-card aiup-empty" style={{ minHeight: 220 }}>
            <Inbox size={40} />
            <span className="aiup-empty-text">项目参与统计尚未接入，当前为静态占位</span>
          </div>
        )}
      </div>
    </div>
  );
}
