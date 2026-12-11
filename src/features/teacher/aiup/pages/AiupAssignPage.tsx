import React, { useState } from 'react';
import { Plus, Inbox, ArrowRight } from 'lucide-react';
import { useAppData } from '../../../../context/AppDataContext';

const ENDED = [
  { name: 'AIGC 短视频脚本创作', cls: '数媒2401班', date: '2026-11-28', count: '18 份' },
  { name: 'AI 系列海报设计', cls: '数媒2401班', date: '2026-11-20', count: '22 份' },
  { name: '融媒体账号内容策划案', cls: 'test', date: '2026-11-12', count: '9 份' },
];

export function AiupAssignPage() {
  const { addToast } = useAppData();
  const [tab, setTab] = useState('进行中');

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">作业下发</h1>
          <button
            type="button"
            className="aiup-btn aiup-btn-secondary"
            onClick={() => addToast('新建作业', '空白作业编辑器尚未接入，当前为静态占位。', 'info')}
          >
            <Plus size={15} />
            新建空白作业
          </button>
        </div>

        <div className="aiup-card aiup-card-pad">
          <div className="aiup-page-head">
            <h3 className="aiup-section-title">
              已下发作业
              <span className="aiup-badge aiup-badge-gray" style={{ marginLeft: 8 }}>
                共 3 份
              </span>
            </h3>
          </div>

          <div className="aiup-segments" style={{ margin: '16px 0 18px' }}>
            {[
              { k: '进行中', v: 0 },
              { k: '待批改', v: 0 },
              { k: '已结束', v: 3 },
            ].map((s) => (
              <button
                key={s.k}
                type="button"
                className={`aiup-seg${tab === s.k ? ' on' : ''}`}
                onClick={() => setTab(s.k)}
              >
                {s.k} {s.v}
              </button>
            ))}
          </div>

          {tab !== '已结束' ? (
            <div className="aiup-empty">
              <Inbox size={40} />
              <span className="aiup-empty-text">没有{tab}的作业</span>
              <button type="button" className="aiup-btn aiup-btn-link" onClick={() => setTab('已结束')}>
                看已结束的
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {ENDED.map((item) => (
                <div
                  key={item.name}
                  className="aiup-weak-item"
                  style={{ cursor: 'pointer' }}
                  onClick={() => addToast('作业详情', '作业详情页尚未接入，当前为静态占位。', 'info')}
                >
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--aiup-ink)' }}>{item.name}</div>
                    <div style={{ fontSize: 12.5, color: '#59616e', marginTop: 4 }}>
                      {item.cls} · 截止 {item.date} · 已交 {item.count}
                    </div>
                  </div>
                  <span className="aiup-badge aiup-badge-gray">已结束</span>
                </div>
              ))}
              <button
                type="button"
                className="aiup-btn aiup-btn-link"
                style={{ alignSelf: 'flex-start', marginTop: 12 }}
                onClick={() => addToast('批改', '请前往「作业批改」查看待复核作品。', 'info')}
              >
                去批改
                <ArrowRight size={13} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
