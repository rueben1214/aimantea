import React, { useState } from 'react';
import { ShieldCheck, AlertTriangle, Check, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useAppData } from '../../../../context/AppDataContext';

interface SampleItem {
  key: string;
  title: string;
  student: string;
  desc: string;
  level: string;
  score: number;
  confidence: number;
  dims: { name: string; value: number }[];
  reason: string;
}

const SAMPLE: SampleItem[] = [
  {
    key: 's1',
    title: '《晨间通勤》60 秒竖屏短片',
    student: '李同学',
    desc: '以早高峰通勤为题的竖屏短片，共 12 个镜头。AI 智能分镜完成粗剪后手动校正 4 处节奏点。',
    level: 'B+',
    score: 78,
    confidence: 39,
    dims: [
      { name: '美术审美', value: 78 },
      { name: 'AI工具运用', value: 88 },
      { name: '漫剧制作', value: 70 },
      { name: '资管合规', value: 80 },
      { name: '协作交付', value: 65 },
    ],
    reason: '画面构图与色彩可强化早高峰氛围；可拓展 AI 在音效与特效环节的应用；建议补充素材授权与交付记录。',
  },
  {
    key: 's2',
    title: 'AI 系列海报《城市二十四节气》',
    student: '李同学',
    desc: '用文生图完成 6 张节气主题海报，统一暖灰色系与网格版式，输出印刷与社媒两套规格。',
    level: 'B+',
    score: 80,
    confidence: 18,
    dims: [
      { name: '美术审美', value: 85 },
      { name: 'AI工具运用', value: 82 },
      { name: '漫剧制作', value: 0 },
      { name: '资管合规', value: 75 },
      { name: '协作交付', value: 78 },
    ],
    reason: '风格统一化与文生图工具使用表现较好；建议补充素材授权、合规校验与过程迭代记录。',
  },
  {
    key: 's3',
    title: '校园融媒体账号月度内容策划案',
    student: '李同学',
    desc: '面向校园账号的 4 周内容排期：选题矩阵、拍摄分工与审核流转，附两条爆款选题复盘。',
    level: 'B',
    score: 60,
    confidence: 12,
    dims: [
      { name: '美术审美', value: 0 },
      { name: 'AI工具运用', value: 0 },
      { name: '漫剧制作', value: 0 },
      { name: '资管合规', value: 60 },
      { name: '协作交付', value: 80 },
    ],
    reason: '可补充排期视觉设计与 AI 工具在选题策划中的运用说明，完善审核流转合规标准。',
  },
];

export function AiupReviewPage() {
  const { approvals, handleApprove, handleReject, addToast } = useAppData();
  const [filter, setFilter] = useState('全部');

  const pending = approvals.length;
  const useReal = pending > 0;

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">作业批改</h1>
          <button
            type="button"
            className="aiup-btn aiup-btn-link"
            onClick={() => addToast('视频批改与上传说明', '说明文档尚未接入，当前为静态占位。', 'info')}
          >
            视频批改与上传说明
          </button>
        </div>

        <div className="aiup-statgrid" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
          <div className="aiup-statcard">
            <span className="aiup-statcard-num">{String(useReal ? pending : 3).padStart(2, '0')}</span>
            <span className="aiup-statcard-label">待复核</span>
          </div>
          <div className="aiup-statcard">
            <span className="aiup-statcard-num">{String(useReal ? 0 : 3).padStart(2, '0')}</span>
            <span className="aiup-statcard-label">已复核</span>
          </div>
          <div className="aiup-statcard">
            <span className="aiup-statcard-num">{String(useReal ? 0 : 1).padStart(2, '0')}</span>
            <span className="aiup-statcard-label">待学生重交</span>
          </div>
        </div>

        <div className="aiup-statgrid" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
          <div className="aiup-card" style={{ padding: '16px 18px', display: 'flex', gap: 12, alignItems: 'center' }}>
            <span className="aiup-task-strip-icon" style={{ background: '#effaf3', color: '#16a34a' }}>
              <ShieldCheck size={17} />
            </span>
            <div>
              <div className="aiup-task-strip-title">可批量放行</div>
              <div className="aiup-task-strip-sub">AI 分 75 以上且按时 · 0 份</div>
            </div>
          </div>
          <div className="aiup-card" style={{ padding: '16px 18px', display: 'flex', gap: 12, alignItems: 'center' }}>
            <span className="aiup-task-strip-icon" style={{ background: '#fff7e6', color: '#d97706' }}>
              <AlertTriangle size={17} />
            </span>
            <div>
              <div className="aiup-task-strip-title">需注意</div>
              <div className="aiup-task-strip-sub">低分 / 低置信 / 逾期 · {useReal ? pending : 3} 份</div>
            </div>
          </div>
        </div>

        <div className="aiup-card aiup-card-pad">
          <h3 className="aiup-section-title">
            AI 已初评 · 待你确认
            <span className="aiup-badge aiup-badge-gray" style={{ marginLeft: 8 }}>
              共 {useReal ? pending : 3} 份
            </span>
          </h3>

          <div className="aiup-segments" style={{ margin: '14px 0 18px' }}>
            {['全部', '需注意', '可放行'].map((f) => (
              <button
                key={f}
                type="button"
                className={`aiup-seg${filter === f ? ' on' : ''}`}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>

          {useReal ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {approvals.map((ap, idx) => {
                let payload: any = {};
                try {
                  payload = JSON.parse(ap.payload || '{}');
                } catch {
                  payload = {};
                }
                const score = Number(payload.score ?? 0);
                return (
                  <div key={ap.id} className="aiup-card-flat" style={{ padding: '16px 18px' }}>
                    <div className="aiup-job-head">
                      <div style={{ fontWeight: 800, color: 'var(--aiup-ink)' }}>
                        待复核作品 {idx + 1}
                        <span className="aiup-badge aiup-badge-blue" style={{ marginLeft: 8 }}>
                          AI 初评 {score} 分
                        </span>
                      </div>
                      <span className="aiup-badge aiup-badge-gray">低置信 · 优先复核</span>
                    </div>
                    {payload.feedback && (
                      <div style={{ fontSize: 12.5, color: '#59616e', marginTop: 10, lineHeight: 1.7 }}>
                        {String(payload.feedback).slice(0, 160)}
                      </div>
                    )}
                    <div className="aiup-ccard-div" />
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <button type="button" className="aiup-btn aiup-btn-primary" onClick={() => handleApprove(ap.id)}>
                        <Check size={14} />
                        采纳 AI 评分
                      </button>
                      <button
                        type="button"
                        className="aiup-btn aiup-btn-secondary"
                        onClick={() => addToast('调整分数', '分值微调面板尚未接入，当前为静态占位。', 'info')}
                      >
                        <SlidersHorizontal size={14} />
                        调整分数
                      </button>
                      <button type="button" className="aiup-btn aiup-btn-secondary" onClick={() => handleReject(ap.id)}>
                        <RotateCcw size={14} />
                        退回重做
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {SAMPLE.map((item) => (
                <div key={item.key} className="aiup-card-flat" style={{ padding: '18px 20px' }}>
                  <div className="aiup-job-head">
                    <div>
                      <div style={{ fontSize: 15.5, fontWeight: 800, color: 'var(--aiup-ink)' }}>{item.title}</div>
                      <div style={{ fontSize: 12.5, color: '#59616e', marginTop: 3 }}>
                        {item.student} · AI 初评 {item.score} 分
                      </div>
                    </div>
                    <span className="aiup-badge aiup-badge-gray">低置信 · 优先复核</span>
                  </div>
                  <p style={{ fontSize: 12.5, color: '#59616e', marginTop: 10, lineHeight: 1.8 }}>{item.desc}</p>

                  <div className="aiup-ccard-div" />
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: '#1d2129', marginBottom: 8 }}>
                    AI 预评建议 · {item.level} · {item.score} 分 · 置信 {item.confidence}%
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                    {item.dims.map((d) => (
                      <span key={d.name} className="aiup-badge aiup-badge-gray">
                        {d.name} {d.value}
                      </span>
                    ))}
                  </div>
                  <div style={{ fontSize: 12.5, color: '#59616e', lineHeight: 1.8 }}>
                    <b style={{ color: '#1d2129' }}>凭什么给这个分？</b> {item.reason}
                  </div>

                  <div className="aiup-ccard-div" />
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: '#1d2129', marginBottom: 10 }}>
                    教师复核 · 确认后计入成绩
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="aiup-btn aiup-btn-primary"
                      onClick={() => addToast('采纳 AI 评分', '示例作品为静态占位，接入真实数据后可复核。', 'info')}
                    >
                      <Check size={14} />
                      采纳 AI 评分
                    </button>
                    <button
                      type="button"
                      className="aiup-btn aiup-btn-secondary"
                      onClick={() => addToast('调整分数', '分值微调面板尚未接入，当前为静态占位。', 'info')}
                    >
                      <SlidersHorizontal size={14} />
                      调整分数
                    </button>
                    <button
                      type="button"
                      className="aiup-btn aiup-btn-secondary"
                      onClick={() => addToast('退回重做', '示例作品为静态占位，接入真实数据后可退回。', 'info')}
                    >
                      <RotateCcw size={14} />
                      退回重做
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
