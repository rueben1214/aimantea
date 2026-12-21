import React, { useMemo, useRef, useState } from 'react';
import { RefreshCw, Settings2, UploadCloud, Sparkles, Search, Globe2, CheckCircle2, XCircle, Target, ImagePlus, Loader2 } from 'lucide-react';
import { useAppData } from '../../../../context/AppDataContext';

/* ── 岗位差距分析：本地技能词典与匹配（不依赖大模型，开箱即用） ───────────── */

type SkillHit = { skill: string; covered: boolean; lessonTitles: string[] };

/** 常见岗位技能关键词表：命中 JD 文本即识别为该技能；匹配课程标题/内容判断是否覆盖。 */
const SKILL_DICT: { name: string; keywords: string[] }[] = [
  { name: 'Java', keywords: ['java', 'spring', 'springboot', 'spring boot', 'jvm'] },
  { name: 'Python', keywords: ['python', 'django', 'flask', 'fastapi'] },
  { name: 'JavaScript/TypeScript', keywords: ['javascript', 'typescript', 'js', 'ts', 'node.js', 'nodejs'] },
  { name: '前端框架', keywords: ['react', 'vue', 'angular', '前端', 'frontend', 'html', 'css'] },
  { name: '数据库', keywords: ['mysql', 'postgresql', 'postgres', 'mongodb', 'redis', '数据库', 'sql'] },
  { name: '云计算/运维', keywords: ['docker', 'kubernetes', 'k8s', 'linux', 'aws', '阿里云', '运维', 'devops'] },
  { name: 'AI/机器学习', keywords: ['人工智能', '机器学习', '深度学习', 'ai', 'llm', '大模型', 'nlp', '神经网络', 'pytorch', 'tensorflow'] },
  { name: '数据分析', keywords: ['数据分析', '数据仓库', 'hadoop', 'spark', 'bi', '数据清洗', 'sql分析'] },
  { name: '移动开发', keywords: ['android', 'ios', 'flutter', '小程序', '移动端', 'react native'] },
  { name: '产品设计', keywords: ['产品设计', 'ui', 'ux', '交互设计', '原型', 'figma', '用户体验'] },
  { name: '软件测试', keywords: ['测试', 'qa', '自动化测试', '单元测试', 'pytest', '性能测试'] },
  { name: '项目管理', keywords: ['项目管理', '敏捷', 'scrum', '需求分析', '团队协作'] },
  { name: '英语', keywords: ['英语', 'english', 'cet-4', 'cet-6', '雅思', '托福'] },
  { name: 'AIGC/内容创作', keywords: ['aigc', '生成式', '文生图', '短视频', '内容创作', '提示词', 'prompt'] },
];

/** 从文本中识别技能（按词典关键词命中，忽略大小写）。 */
function detectSkills(text: string): string[] {
  const lower = (text || '').toLowerCase();
  if (!lower.trim()) return [];
  return SKILL_DICT.filter((entry) => entry.keywords.some((kw) => lower.includes(kw))).map((entry) => entry.name);
}

/** 计算岗位 JD 与平台课程的技能差距。 */
function analyzeJobGap(jd: string, lessons: { title: string; content?: string }[]): SkillHit[] {
  const required = detectSkills(jd);
  const lessonText = lessons
    .map((l) => `${l.title || ''} ${l.content || ''}`.toLowerCase())
    .join(' \n ');
  return required.map((skill) => {
    const entry = SKILL_DICT.find((e) => e.name === skill)!;
    const matched = lessons.filter((l) => {
      const t = `${l.title || ''} ${l.content || ''}`.toLowerCase();
      return entry.keywords.some((kw) => t.includes(kw));
    });
    return { skill, covered: matched.length > 0 && lessonText.length > 0, lessonTitles: matched.map((l) => l.title) };
  });
}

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

type LabTool = {
  name: string;
  tag: string;
  status: string;
  note?: string;
  url?: string;
};

const TOOLS: LabTool[] = [
  { name: '艾漫平台', tag: '艾', status: '在线', url: 'https://aiiama.com' },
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
                  onClick={() => {
                    if (t.url) {
                      window.open(t.url, '_blank', 'noopener,noreferrer');
                      return;
                    }
                    addToast(t.name, '外部工具尚未接入，当前为静态占位。', 'info');
                  }}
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

/** 示例招聘 JD：点击即可填入文本框，方便快速验证岗位差距分析。 */
const SAMPLE_JDS = [
  {
    name: 'AI 应用开发工程师',
    text: `【招聘岗位】AI 应用开发工程师
【岗位职责】
1. 负责基于大模型（LLM）的智能应用开发与落地，包括智能问答、内容生成等场景；
2. 使用 Python 进行后端服务开发，基于 PyTorch 进行模型微调与推理优化；
3. 结合 Prompt 提示词工程与 AIGC 工具，设计文生图、内容创作类功能；
4. 使用 Docker 完成服务容器化部署，在 Linux 环境下进行运维。
【任职要求】
1. 计算机相关专业，熟悉 Python、JavaScript/TypeScript；
2. 了解机器学习、深度学习、NLP 自然语言处理，有大模型应用经验优先；
3. 熟悉 MySQL、Redis 数据库，具备数据分析能力；
4. 具备良好的团队协作与需求分析能力，英语 CET-4 以上。`,
  },
  {
    name: 'Java 后端开发工程师',
    text: `【招聘岗位】Java 后端开发工程师
【岗位职责】
1. 负责公司业务系统的 Java 后端开发与维护；
2. 基于 Spring Boot / Spring Cloud 构建微服务，参与需求分析与设计；
3. 负责 MySQL 数据库设计与 SQL 优化，使用 Redis 做缓存。
【任职要求】
1. 扎实的 Java 基础，熟悉 JVM、并发编程；
2. 熟悉 Spring Boot、Spring Cloud 微服务架构；
3. 熟悉 Docker、Linux 部署，了解 Kubernetes 者优先；
4. 掌握软件测试与单元测试，具备项目管理意识；
5. 英语 CET-4 及以上，能阅读英文文档。`,
  },
  {
    name: '前端开发工程师',
    text: `【招聘岗位】前端开发工程师
【岗位职责】
1. 负责 Web 前端开发，使用 React、TypeScript 构建中后台与移动端页面；
2. 基于 HTML、CSS、JavaScript 实现交互效果，配合 UI/UX 设计师完成原型落地；
3. 使用 Figma 进行界面还原，参与用户体验优化；
4. 编写单元测试，保障前端质量。
【任职要求】
1. 熟练 React、Vue 等前端框架，熟悉 Node.js 工程化；
2. 掌握 HTML、CSS、JavaScript、TypeScript；
3. 了解 UI 设计、交互设计与 Figma 工具；
4. 有小程序、移动端开发经验优先；
5. 具备良好的团队协作与英语读写能力。`,
  },
];

export function AiupJobPage() {
  const { lessons, addToast } = useAppData();
  const [jdText, setJdText] = useState('');
  const [jdImageName, setJdImageName] = useState('');
  const [result, setResult] = useState<{ hits: SkillHit[]; analyzedAt: string } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const coveredCount = useMemo(() => result?.hits.filter((h) => h.covered).length ?? 0, [result]);
  const totalCount = result?.hits.length ?? 0;
  const coverageRate = totalCount ? Math.round((coveredCount / totalCount) * 100) : 0;

  function handleAnalyze() {
    const text = jdText.trim();
    if (!text && !jdImageName) {
      addToast('分析岗位差距', '请先粘贴岗位 JD 文本，或添加一张 JD 截图。', 'warning');
      return;
    }
    if (!text) {
      addToast(
        '分析岗位差距',
        '已读取截图「' + jdImageName + '」，当前为本地分析模式，请再把截图里的 JD 文字粘贴到文本框后分析。',
        'info',
      );
      return;
    }
    setAnalyzing(true);
    // 本地同步分析，短延时仅为按钮反馈；词典匹配本身无需网络与大模型
    window.setTimeout(() => {
      const hits = analyzeJobGap(text, lessons);
      setResult({ hits, analyzedAt: new Date().toLocaleString('zh-CN') });
      setAnalyzing(false);
      if (hits.length === 0) {
        addToast('分析完成', '未从 JD 中识别出已知技能关键词，可补充更具体的技术栈描述。', 'info');
      } else {
        addToast('分析完成', `识别 ${hits.length} 项技能，课程覆盖 ${coveredCount} 项。`, 'success');
      }
    }, 350);
  }

  function handlePickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setJdImageName(file.name);
    addToast('添加 JD 截图', `已选择「${file.name}」。本地模式请同时粘贴 JD 文字以完成分析。`, 'info');
  }

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <h1 className="aiup-page-title">岗位分析</h1>

        <div className="aiup-card aiup-card-pad">
          <h3 className="aiup-section-title">外部岗位分析</h3>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '10px 0 10px' }}>
            粘贴外部招聘 JD 文本，或用下方「添加 JD 截图」（外部站禁复制时用截图）。分析基于本地技能词典与平台现有课程，无需联网。
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>示例 JD（点击填入）：</span>
            {SAMPLE_JDS.map((s) => (
              <button
                key={s.name}
                type="button"
                className="aiup-btn aiup-btn-secondary"
                style={{ fontSize: 12, padding: '5px 10px' }}
                onClick={() => {
                  setJdText(s.text);
                  setJdImageName('');
                  addToast('已填入示例 JD', `已填入「${s.name}」，点击「分析岗位差距」查看匹配结果。`, 'success');
                }}
              >
                {s.name}
              </button>
            ))}
          </div>
          <textarea
            className="aiup-textarea"
            placeholder="在此粘贴岗位 JD 文本，例如：负责 Java 后端开发，要求掌握 Spring Boot、MySQL、Redis，了解 Docker 与机器学习…"
            value={jdText}
            onChange={(e) => setJdText(e.target.value)}
          />
          <div
            className="aiup-dropzone"
            style={{ marginTop: 14 }}
            onClick={() => fileRef.current?.click()}
            onPaste={(e) => {
              const item = Array.from(e.clipboardData.items).find((it) => it.type.startsWith('image/'));
              if (item) {
                const file = item.getAsFile();
                if (file) setJdImageName(file.name || '粘贴的截图.png');
              }
            }}
          >
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={handlePickImage} />
            {jdImageName ? <ImagePlus size={26} style={{ marginBottom: 8 }} /> : <UploadCloud size={26} style={{ marginBottom: 8 }} />}
            <div>{jdImageName ? '已添加 JD 截图' : '添加 JD 截图（或 Cmd/Ctrl+V 粘贴）'}</div>
            <div style={{ marginTop: 6, fontSize: 12 }}>{jdImageName || '未选择任何文件'}</div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 16 }}>
            <button
              type="button"
              className="aiup-btn aiup-btn-primary"
              onClick={handleAnalyze}
              disabled={analyzing}
            >
              {analyzing ? <Loader2 size={14} className="aiup-spin" /> : <Sparkles size={14} />}
              {analyzing ? '分析中…' : '分析岗位差距'}
            </button>
            {result && (
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>分析于 {result.analyzedAt}</span>
            )}
          </div>

          {result && (
            <div style={{ marginTop: 18, borderTop: '1px solid var(--border-theme)', paddingTop: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <Target size={18} style={{ color: 'var(--aiup-blue)' }} />
                <strong style={{ fontSize: 15 }}>岗位技能匹配结果</strong>
                <span className="aiup-badge aiup-badge-blue">覆盖率 {coverageRate}%</span>
                <span className="aiup-badge aiup-badge-gray">识别 {totalCount} 项 · 已覆盖 {coveredCount} 项 · 差距 {totalCount - coveredCount} 项</span>
              </div>

              {totalCount === 0 ? (
                <div className="aiup-empty">
                  <div className="aiup-empty-text">未识别到已知技能关键词</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {result.hits.map((h) => (
                    <div
                      key={h.skill}
                      style={{
                        flex: '1 1 220px',
                        border: '1px solid var(--border-theme)',
                        borderRadius: 10,
                        padding: '12px 14px',
                        background: 'var(--card)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {h.covered ? (
                          <CheckCircle2 size={16} style={{ color: 'var(--aiup-green)' }} />
                        ) : (
                          <XCircle size={16} style={{ color: '#e5484d' }} />
                        )}
                        <strong style={{ fontSize: 13.5 }}>{h.skill}</strong>
                        <span className={h.covered ? 'aiup-badge aiup-badge-green' : 'aiup-badge aiup-badge-gray'} style={{ marginLeft: 'auto' }}>
                          {h.covered ? '已覆盖' : '有差距'}
                        </span>
                      </div>
                      <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text-muted)' }}>
                        {h.covered
                          ? `平台课程：${h.lessonTitles.slice(0, 3).join('、') || '相关课程'}`
                          : '平台暂无对应课程，建议补充或新建相关课程'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="aiup-alert" style={{ marginTop: 14 }}>
                说明：本结果由本地技能词典与平台课程自动匹配得出，供教学规划参考；配置 AI 模型后可升级为语义级深度分析。
              </div>
            </div>
          )}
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
