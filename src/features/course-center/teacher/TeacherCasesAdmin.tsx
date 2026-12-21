import React, { useCallback, useEffect, useState } from 'react';
import { ccApi, mediaUrl } from '../api';
import { UploadButton, useCcToast, CcToast, StatusBadge } from './shared';
import TeacherPreview from './TeacherPreview';
import AssignResourceDialog, { type AssignResourceTarget } from './AssignResourceDialog';
import CreateTitleDialog from './CreateTitleDialog';

type CaseItem = any;
type Step = { id?: string; title: string; blocks: any[] };

const CATEGORIES = ['AI 视频', 'AI 绘画', 'AI 文本', 'AI 音频', 'Prompts 工程', '综合实战'];

function newBlock(type: string): any {
  const id = `b_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  switch (type) {
    case 'text': return { id, type, tone: 'info', text: '' };
    case 'checklist': return { id, type, items: [''] };
    case 'prompt': return { id, type, title: '提示词', text: '' };
    case 'quiz': return { id, type, question: '', options: ['', ''], answerIndex: 0 };
    case 'video': return { id, type, assetId: '', caption: '' };
    default: return { id, type: 'text', text: '' };
  }
}

export default function TeacherCasesAdmin({
  initialEditingId = null,
  onEditingChange,
}: {
  initialEditingId?: string | null;
  onEditingChange?: (editing: boolean) => void;
}) {
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(initialEditingId);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [pushTarget, setPushTarget] = useState<AssignResourceTarget | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [toast, showToast] = useCcToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await ccApi.get('/teacher/cases');
      setCases(d.cases || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    onEditingChange?.(Boolean(editingId));
    return () => onEditingChange?.(false);
  }, [editingId, onEditingChange]);

  const createCase = async (title: string) => {
    setCreating(true);
    setCreateError(null);
    try {
      const d = await ccApi.post('/teacher/cases', { title });
      await load();
      setCreateOpen(false);
      setEditingId(d.id);
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : '创建失败');
    } finally {
      setCreating(false);
    }
  };

  if (editingId) return <CaseEditor caseId={editingId} onBack={() => { setEditingId(null); load(); }} />;

  return (
    <div>
      <div className="cc-toolbar">
        <div>
          <div style={{ fontSize: 18, fontWeight: 900 }}>项目案例</div>
          <div className="cc-card-meta" style={{ marginTop: 4 }}>
            按步骤编排实战教学：讲解、提示词、交付清单、测验与演示视频，学生逐步完成。
          </div>
        </div>
        <button className="cc-btn cc-btn-primary" onClick={() => { setCreateError(null); setCreateOpen(true); }}>+ 新建案例</button>
      </div>
      {loading ? (
        <div className="cc-empty">加载中…</div>
      ) : cases.length === 0 ? (
        <div className="cc-empty">
          <div className="cc-empty-title">还没有项目案例</div>
          <div>点击右上角「新建案例」，手工编排第一个分步实战。</div>
        </div>
      ) : (
        <div className="cc-grid">
          {cases.map((c) => (
            <div className="cc-card" key={c.id}>
              <div className="cc-cover">
                {c.cover_asset_id ? <img src={mediaUrl(c.cover_asset_id)} alt="" /> : '🧩'}
                <StatusBadge status={c.status} />
              </div>
              <div className="cc-card-body">
                <div className="cc-card-title">{c.title}</div>
                <div className="cc-card-meta">{c.category} · {c.step_count || 0} 个步骤</div>
                {c.summary && <div className="cc-card-meta" style={{ lineHeight: 1.5 }}>{c.summary}</div>}
                <div className="cc-card-actions">
                  <button className="cc-btn cc-btn-sm" onClick={() => setPreviewId(c.id)}>查看</button>
                  <button className="cc-btn cc-btn-primary cc-btn-sm" onClick={() => setEditingId(c.id)}>编排步骤</button>
                  <button
                    className="cc-btn cc-btn-sm"
                    disabled={c.status !== 'published'}
                    title={c.status !== 'published' ? '发布后可推送给班级' : '推送到教学班'}
                    onClick={() => setPushTarget({ type: 'case', id: c.id, title: c.title })}
                  >
                    推送
                  </button>
                  <button className="cc-btn cc-btn-sm cc-btn-danger" onClick={async () => {
                    if (!window.confirm(`删除案例「${c.title}」？`)) return;
                    await ccApi.del(`/teacher/cases/${c.id}`);
                    load();
                  }}>删除</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {previewId && (
        <TeacherPreview kind="case" id={previewId} onClose={() => setPreviewId(null)} />
      )}
      <AssignResourceDialog
        open={Boolean(pushTarget)}
        fixedResource={pushTarget}
        onClose={() => setPushTarget(null)}
        onAssigned={() => showToast('已推送到班级')}
      />
      <CreateTitleDialog
        open={createOpen}
        title="新建项目案例"
        label="案例标题"
        placeholder="例如：品牌广告片实战"
        confirmText="创建并编排"
        busy={creating}
        error={createError}
        onClose={() => { if (!creating) setCreateOpen(false); }}
        onSubmit={createCase}
      />
      <CcToast msg={toast} />
    </div>
  );
}

function CaseEditor({ caseId, onBack }: { caseId: string; onBack: () => void }) {
  const [meta, setMeta] = useState<any>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [openStep, setOpenStep] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [toast, showToast] = useCcToast();

  useEffect(() => {
    (async () => {
      const d = await ccApi.get(`/teacher/cases/${caseId}`);
      setMeta(d.case);
      setSteps((d.steps || []).map((s: any) => ({ id: s.id, title: s.title, blocks: s.blocks || [] })));
    })();
  }, [caseId]);

  const patchMeta = (p: Record<string, unknown>) => setMeta((m: any) => ({ ...m, ...p }));

  const addStep = () => {
    setSteps((ss) => [...ss, { title: `步骤 ${ss.length + 1}`, blocks: [] }]);
    setOpenStep(steps.length);
  };
  const removeStep = (i: number) => {
    if (!window.confirm('删除该步骤？')) return;
    setSteps((ss) => ss.filter((_, idx) => idx !== i));
  };
  const moveStep = (i: number, dir: -1 | 1) => {
    setSteps((ss) => {
      const j = i + dir;
      if (j < 0 || j >= ss.length) return ss;
      const next = [...ss];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
    setOpenStep((o) => o + dir);
  };
  const patchStep = (i: number, p: Partial<Step>) =>
    setSteps((ss) => ss.map((s, idx) => (idx === i ? { ...s, ...p } : s)));

  const save = async (nextStatus: 'draft' | 'published') => {
    if (!meta?.title?.trim()) { showToast('请填写案例标题'); return; }
    setSaving(true);
    try {
      await ccApi.put(`/teacher/cases/${caseId}`, {
        title: meta.title,
        category: meta.category,
        summary: meta.summary,
        coverAssetId: meta.cover_asset_id,
        tags: meta.tags,
        status: nextStatus,
        steps,
      });
      setMeta((current: any) => (current ? { ...current, status: nextStatus } : current));
      showToast(nextStatus === 'published' ? '已保存并发布，学生可见' : '已保存为草稿');
      if (nextStatus === 'published') onBack();
    } catch (e) {
      showToast(e instanceof Error ? e.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  if (!meta) return <div className="cc-empty">加载中…</div>;

  return (
    <div>
      <div className="cc-toolbar">
        <div className="cc-row">
          <button className="cc-btn cc-btn-sm" onClick={onBack}>← 返回列表</button>
          <div style={{ fontSize: 17, fontWeight: 900 }}>{meta.title}</div>
          <StatusBadge status={meta.status} />
        </div>
      </div>

      <div className="cc-panel">
        <div className="cc-field-grid">
          <div>
            <label className="cc-label">案例标题</label>
            <input className="cc-input" value={meta.title || ''} onChange={(e) => patchMeta({ title: e.target.value })} />
          </div>
          <div>
            <label className="cc-label">分类</label>
            <select className="cc-select" value={meta.category} onChange={(e) => patchMeta({ category: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <label className="cc-label">案例简介</label>
        <textarea className="cc-textarea" value={meta.summary || ''} onChange={(e) => patchMeta({ summary: e.target.value })} />
        <div className="cc-row" style={{ marginTop: 12 }}>
          <UploadButton variant="sm" accept="image/*" label="上传封面"
            onUploaded={(a) => patchMeta({ cover_asset_id: a.assetId })} />
          {meta.cover_asset_id && <a className="cc-link" href={mediaUrl(meta.cover_asset_id)} target="_blank" rel="noreferrer">查看封面</a>}
        </div>
      </div>

      <div className="cc-panel">
        <div className="cc-panel-title">
          教学步骤（{steps.length}）
          <span style={{ flex: 1 }} />
          <button className="cc-btn cc-btn-primary cc-btn-sm" onClick={addStep}>+ 添加步骤</button>
        </div>

        {steps.length === 0 && <div className="cc-empty" style={{ padding: '30px 20px' }}>还没有步骤，点击「添加步骤」开始编排。</div>}

        {steps.map((step, i) => (
          <div className="cc-step-card" key={step.id || i}>
            <div className="cc-step-card-head" onClick={() => setOpenStep(openStep === i ? -1 : i)}>
              <span className="cc-step-num">{i + 1}</span>
              <strong style={{ flex: 1 }}>{step.title || `步骤 ${i + 1}`}</strong>
              <button className="cc-btn cc-btn-sm" onClick={(e) => { e.stopPropagation(); moveStep(i, -1); }}>↑</button>
              <button className="cc-btn cc-btn-sm" onClick={(e) => { e.stopPropagation(); moveStep(i, 1); }}>↓</button>
              <button className="cc-btn cc-btn-sm cc-btn-danger" onClick={(e) => { e.stopPropagation(); removeStep(i); }}>删除</button>
            </div>
            {openStep === i && (
              <div className="cc-step-card-body">
                <label className="cc-label">步骤标题</label>
                <input className="cc-input" value={step.title}
                  onChange={(e) => patchStep(i, { title: e.target.value })} />

                <div style={{ marginTop: 14 }}>
                  {step.blocks.map((b, bi) => (
                    <BlockEditor
                      key={b.id || bi}
                      block={b}
                      onChange={(nb) => patchStep(i, { blocks: step.blocks.map((x, xi) => (xi === bi ? nb : x)) })}
                      onRemove={() => patchStep(i, { blocks: step.blocks.filter((_, xi) => xi !== bi) })}
                      onMove={(dir) => {
                        const arr = [...step.blocks];
                        const j = bi + dir;
                        if (j < 0 || j >= arr.length) return;
                        [arr[bi], arr[j]] = [arr[j], arr[bi]];
                        patchStep(i, { blocks: arr });
                      }}
                    />
                  ))}
                </div>

                <div className="cc-row" style={{ marginTop: 8 }}>
                  {(['text', 'checklist', 'prompt', 'quiz', 'video'] as const).map((t) => (
                    <button key={t} className="cc-btn cc-btn-sm"
                      onClick={() => patchStep(i, { blocks: [...step.blocks, newBlock(t)] })}>
                      + {blockTypeName(t)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <div
        className="cc-panel"
        style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10 }}
      >
        <button
          type="button"
          className="cc-btn"
          disabled={saving}
          onClick={() => void save('draft')}
        >
          {saving ? '保存中…' : '保存为草稿'}
        </button>
        <button
          type="button"
          className="cc-btn cc-btn-primary"
          disabled={saving}
          onClick={() => void save('published')}
        >
          {saving ? '保存中…' : '保存并发布'}
        </button>
      </div>

      <CcToast msg={toast} />
    </div>
  );
}

function blockTypeName(t: string) {
  return { text: '讲解', checklist: '完成清单', prompt: '提示词', quiz: '测验', video: '演示视频' }[t] || t;
}

function BlockEditor({ block, onChange, onRemove, onMove }: {
  block: any;
  onChange: (b: any) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
}) {
  const set = (p: Record<string, unknown>) => onChange({ ...block, ...p });

  return (
    <div className="cc-block-editor">
      <div className="cc-row" style={{ marginBottom: 8 }}>
        <span className="cc-block-type">{blockTypeName(block.type)}</span>
        <span style={{ flex: 1 }} />
        <button className="cc-btn cc-btn-sm" onClick={() => onMove(-1)}>↑</button>
        <button className="cc-btn cc-btn-sm" onClick={() => onMove(1)}>↓</button>
        <button className="cc-btn cc-btn-sm cc-btn-danger" onClick={onRemove}>删除</button>
      </div>

      {block.type === 'text' && (
        <>
          <select className="cc-select" style={{ width: 150, marginBottom: 8 }} value={block.tone || 'info'}
            onChange={(e) => set({ tone: e.target.value })}>
            <option value="info">蓝色提示</option>
            <option value="tip">绿色要点</option>
            <option value="warn">橙色注意</option>
            <option value="plain">正文段落</option>
          </select>
          <textarea className="cc-textarea" value={block.text || ''} placeholder="讲解内容…"
            onChange={(e) => set({ text: e.target.value })} />
        </>
      )}

      {block.type === 'checklist' && (
        <div>
          {(block.items || []).map((it: string, i: number) => (
            <div className="cc-row" key={i} style={{ marginBottom: 6 }}>
              <input className="cc-input" value={it} placeholder={`清单项 ${i + 1}`}
                onChange={(e) => set({ items: block.items.map((x: string, xi: number) => (xi === i ? e.target.value : x)) })} />
              <button className="cc-btn cc-btn-sm cc-btn-danger"
                onClick={() => set({ items: block.items.filter((_: string, xi: number) => xi !== i) })}>删</button>
            </div>
          ))}
          <button className="cc-btn cc-btn-sm" onClick={() => set({ items: [...(block.items || []), ''] })}>+ 一项</button>
        </div>
      )}

      {block.type === 'prompt' && (
        <>
          <input className="cc-input" style={{ marginBottom: 8 }} value={block.title || ''} placeholder="标题，如：品牌策划提示词"
            onChange={(e) => set({ title: e.target.value })} />
          <textarea className="cc-textarea" style={{ minHeight: 110 }} value={block.text || ''} placeholder="可复制的提示词正文…"
            onChange={(e) => set({ text: e.target.value })} />
        </>
      )}

      {block.type === 'quiz' && (
        <>
          <input className="cc-input" style={{ marginBottom: 8 }} value={block.question || ''} placeholder="测验题目"
            onChange={(e) => set({ question: e.target.value })} />
          {(block.options || []).map((op: string, i: number) => (
            <div className="cc-row" key={i} style={{ marginBottom: 6 }}>
              <input type="radio" checked={Number(block.answerIndex) === i}
                onChange={() => set({ answerIndex: i })} title="设为正确答案" />
              <input className="cc-input" value={op} placeholder={`选项 ${i + 1}`}
                onChange={(e) => set({ options: block.options.map((x: string, xi: number) => (xi === i ? e.target.value : x)) })} />
              <button className="cc-btn cc-btn-sm cc-btn-danger"
                onClick={() => set({ options: block.options.filter((_: string, xi: number) => xi !== i) })}>删</button>
            </div>
          ))}
          <button className="cc-btn cc-btn-sm" onClick={() => set({ options: [...(block.options || []), ''] })}>+ 选项</button>
          <div className="cc-card-meta" style={{ marginTop: 6 }}>单选按钮标记正确答案。</div>
        </>
      )}

      {block.type === 'video' && (
        <div className="cc-row">
          <UploadButton variant="primary" accept="video/*" label={block.assetId ? '更换视频' : '上传演示视频'}
            onUploaded={(a) => set({ assetId: a.assetId })} />
          {block.assetId && <a className="cc-link" href={mediaUrl(block.assetId)} target="_blank" rel="noreferrer">预览</a>}
          <input className="cc-input" style={{ flex: 1, minWidth: 160 }} value={block.caption || ''} placeholder="视频说明（可选）"
            onChange={(e) => set({ caption: e.target.value })} />
        </div>
      )}
    </div>
  );
}
