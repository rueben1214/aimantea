import React, { useState } from 'react';
import { RefreshCw, Settings2, UploadCloud, Sparkles, Search, Globe2 } from 'lucide-react';
import { useAppData } from '../../../../context/AppDataContext';

/* ── 我的积分 ───────────────────────────────────────────────────────────── */

export function AiupPointsPage() {
  const { students, addToast } = useAppData();
  const [classId, setClassId] = useState('');
  const [perScore, setPerScore] = useState('');

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">我的积分</h1>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="aiup-btn aiup-btn-link"
              onClick={() => addToast('使用明细', '积分流水尚未接入，当前为静态占位。', 'info')}
            >
              使用明细
            </button>
            <button
              type="button"
              className="aiup-btn aiup-btn-secondary"
              onClick={() => addToast('刷新余额', '积分钱包尚未接入，当前为静态占位。', 'info')}
            >
              <RefreshCw size={14} />
              刷新余额
            </button>
          </div>
        </div>

        <div className="aiup-card aiup-card-pad">
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>我的可用积分</div>
          <div style={{ fontSize: 44, fontWeight: 900, color: 'var(--aiup-ink)', lineHeight: 1.1, marginTop: 6 }}>
            0 <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-muted)' }}>积分</span>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 6 }}>
            自动使用当前适用的积分，无需选择钱包；课程专款仅限对应课程使用。
          </div>
        </div>

        <div className="aiup-card aiup-card-pad">
          <h3 className="aiup-section-title">积分来源</h3>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '10px 0 14px' }}>
            来源明细仅供查看，系统自动结算；分配与回收仍按所选积分包管理。
          </div>
          <div className="aiup-card-flat" style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--aiup-ink)' }}>教学积分包 · 教师个人积分</div>
              <div style={{ fontSize: 12.5, color: '#59616e', marginTop: 3 }}>可用 0 积分 · 冻结 0</div>
            </div>
            <span className="aiup-badge aiup-badge-gray">通用积分</span>
          </div>
        </div>

        <div className="aiup-card aiup-card-pad">
          <div className="aiup-page-head" style={{ marginBottom: 14 }}>
            <h3 className="aiup-section-title">学生积分</h3>
            <div className="aiup-toolbar">
              <select
                className="aiup-track-select"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                aria-label="选择班级"
              >
                <option value="">test（4 人）</option>
              </select>
              <div className="aiup-search-wrap" style={{ width: 200 }}>
                <span className="aiup-search-icon">
                  <Search size={15} />
                </span>
                <input className="aiup-input" placeholder="搜索学生姓名或账号" aria-label="搜索学生" />
              </div>
            </div>
          </div>
          <div className="aiup-sync-note" style={{ textAlign: 'left', marginBottom: 10 }}>
            按班级查看，每页 15 人。只回收本老师分出的未消费、未冻结积分。
          </div>
          <div className="aiup-table-wrap">
            <table className="aiup-table">
              <thead>
                <tr>
                  <th>学生</th>
                  <th>班级</th>
                  <th>可回收积分</th>
                  <th>冻结中</th>
                </tr>
              </thead>
              <tbody>
                {students.slice(0, 6).map((s: any) => (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 700 }}>{s.name}</td>
                    <td style={{ color: '#59616e' }}>test、数媒2401班</td>
                    <td>0</td>
                    <td>0</td>
                  </tr>
                ))}
                {students.length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: 32, color: '#94a0b0' }}>
                      暂无学生
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 16, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: '#59616e' }}>已选 0 人</span>
            <span style={{ fontSize: 12.5, color: '#59616e' }}>· 操作：分配积分</span>
            <input
              className="aiup-input"
              style={{ width: 140, paddingLeft: 12 }}
              placeholder="每人积分，例如 200"
              value={perScore}
              onChange={(e) => setPerScore(e.target.value)}
              aria-label="每人积分"
            />
            <span style={{ fontSize: 12.5, color: '#59616e' }}>合计 — 积分</span>
            <button
              type="button"
              className="aiup-btn aiup-btn-primary"
              onClick={() => addToast('确认分配', '积分分配尚未接入，当前为静态占位。', 'info')}
            >
              确认分配
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── 实训工具 ───────────────────────────────────────────────────────────── */

const TOOLS = [
  { name: '漫剧引擎', tag: '漫', status: '在线' },
  { name: '火山剧创', tag: '剧', status: '在线', note: '使用说明' },
  { name: '即梦', tag: '梦', status: '在线' },
];

export function AiupLabPage() {
  const { addToast } = useAppData();
  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">实训工具</h1>
          <button
            type="button"
            className="aiup-btn aiup-btn-secondary"
            onClick={() => addToast('配置外部工具', '外部工具配置尚未接入，当前为静态占位。', 'info')}
          >
            <Settings2 size={14} />
            配置外部工具
          </button>
        </div>

        <div className="aiup-card aiup-card-pad" style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.8 }}>
          当前为 AIGC 赛道。在线工具可直接打开，本地工具提供安装与配置指引；可在顶部切换已授权赛道。
        </div>

        <div className="aiup-card aiup-card-pad">
          <h3 className="aiup-section-title">实训工具 {TOOLS.length}</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
            {TOOLS.map((t) => (
              <div key={t.name} className="aiup-toolcard">
                <span className="aiup-tool-icon">{t.tag}</span>
                <div style={{ flex: 1 }}>
                  <div className="aiup-tool-name">{t.name}</div>
                  <div className="aiup-tool-meta">
                    <span className="aiup-badge aiup-badge-green" style={{ marginRight: 8 }}>
                      {t.status}
                    </span>
                    {t.note ?? '可直接打开使用'}
                  </div>
                </div>
                <button
                  type="button"
                  className="aiup-btn aiup-btn-secondary"
                  onClick={() => addToast(t.name, '外部工具尚未接入，当前为静态占位。', 'info')}
                >
                  打开
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── 岗位分析 ───────────────────────────────────────────────────────────── */

export function AiupJobPage() {
  const { addToast } = useAppData();
  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <h1 className="aiup-page-title">岗位分析</h1>

        <div className="aiup-card aiup-card-pad">
          <h3 className="aiup-section-title">外部岗位分析</h3>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '10px 0 16px' }}>
            粘贴外部招聘 JD 文本，或用下方「添加 JD 截图」（外部站禁复制时用截图）。
          </div>
          <textarea className="aiup-textarea" placeholder="在此粘贴岗位 JD 文本…" />
          <div className="aiup-dropzone" style={{ marginTop: 14 }} onClick={() => addToast('添加 JD 截图', '截图识别尚未接入，当前为静态占位。', 'info')}>
            <UploadCloud size={26} style={{ marginBottom: 8 }} />
            <div>添加 JD 截图（或 Cmd/Ctrl+V 粘贴）</div>
            <div style={{ marginTop: 6, fontSize: 12 }}>未选择任何文件</div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 16 }}>
            <button
              type="button"
              className="aiup-btn aiup-btn-primary"
              onClick={() => addToast('分析岗位差距', 'AI 岗位差距分析尚未接入，当前为静态占位。', 'info')}
            >
              <Sparkles size={14} />
              分析岗位差距
            </button>
          </div>

          <div className="aiup-alert" style={{ marginTop: 14 }}>
            分析失败：可用积分不足，无法预留本次调用费用（示例提示）
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── 面试推荐 ───────────────────────────────────────────────────────────── */

const JOBS = [
  { name: 'Unity 开发工程师', tag: 'AIGC', ok: 0 },
  { name: '虚拟现实交互开发工程师', tag: 'AIGC', ok: 0 },
  { name: '影视后期剪辑师', tag: 'AIGC', ok: 0, candidate: { name: '李同学', pct: 90, gap: '工具操作 差 18' } },
  { name: '三维动画设计师', tag: 'AIGC', ok: 0 },
  { name: '界面交互设计师', tag: 'AIGC', ok: 0 },
  { name: '融媒体运营师', tag: 'AIGC', ok: 0 },
];

export function AiupInterviewPage() {
  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <h1 className="aiup-page-title">面试推荐</h1>
        <div className="aiup-card aiup-card-pad" style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.8 }}>
          匹配度 = 覆盖岗位能力标准的比例；独立验证后确认达标，接近要求的学生仍可作为培养候选。
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {JOBS.map((j) => (
            <div key={j.name} className="aiup-jobcard">
              <div className="aiup-job-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Globe2 size={18} color="#8a94a6" />
                  <span className="aiup-job-name">{j.name}</span>
                  <span className="aiup-badge aiup-badge-blue">{j.tag}</span>
                </div>
                <div className="aiup-job-stat">
                  已确认达标 <b>{j.ok}</b> 人
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20, marginTop: 12, flexWrap: 'wrap' }}>
                <div style={{ fontSize: 12.5, color: '#94a0b0' }}>市场行情 · 在招量与薪资</div>
                {j.candidate ? (
                  <div className="aiup-candidate" style={{ minWidth: 260 }}>
                    <span>
                      <b>1</b> {j.candidate.name}
                    </span>
                    <span style={{ color: '#1664ff', fontWeight: 700 }}>{j.candidate.pct}% 匹配</span>
                    <span style={{ color: '#bb3440' }}>短板：{j.candidate.gap}</span>
                  </div>
                ) : (
                  <div style={{ fontSize: 12.5, color: '#94a0b0', maxWidth: 380 }}>
                    暂无可比候选学生。该岗位目前尚无达到能力标准或接近达标的学生；待学生完成对应实训或考核后更新。
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
