import React, { useMemo, useState, type FormEvent } from 'react';
import { Plus, Search, Users, Inbox, ArrowRight } from 'lucide-react';
import { useAppData } from '../../../../context/AppDataContext';
import AccessibleDialog, {
  DialogBody,
  DialogCloseButton,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../../components/AccessibleDialog';

export function AiupClassesPage() {
  const { classes, addToast, setTeacherTab, fetchClasses } = useAppData();
  const [query, setQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [className, setClassName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter((c) => c.name.toLowerCase().includes(q));
  }, [classes, query]);

  const closeDialog = () => {
    if (saving) return;
    setDialogOpen(false);
    setClassName('');
    setError(null);
  };

  const handleCreate = async (e?: FormEvent) => {
    e?.preventDefault();
    if (saving) return;
    const name = className.trim();
    if (!name) {
      setError('请输入班级名称');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) {
        setError('创建失败，请重试');
        return;
      }
      setDialogOpen(false);
      setClassName('');
      await fetchClasses();
      addToast('新建教学班', `教学班「${name}」创建成功`, 'success');
    } catch {
      setError('网络错误，请重试');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">我的班级</h1>
          <button
            type="button"
            className="aiup-btn aiup-btn-primary"
            onClick={() => setDialogOpen(true)}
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

      {/* 新建教学班弹窗 —— 调用真实 /api/classes 接口 */}
      <AccessibleDialog
        open={dialogOpen}
        onClose={closeDialog}
        ariaLabelledBy="aiup-create-class-title"
        closedBy="closerequest"
        className="max-w-md"
      >
        <form noValidate onSubmit={(e) => void handleCreate(e)}>
          <DialogHeader>
            <DialogTitle id="aiup-create-class-title" icon={<Plus size={18} />}>
              新建教学班
            </DialogTitle>
            <DialogCloseButton label="关闭弹窗" onClick={closeDialog} />
          </DialogHeader>
          <DialogBody className="space-y-3">
            <label htmlFor="aiup-create-class-name" className="block text-sm text-muted">
              班级名称
            </label>
            <input
              id="aiup-create-class-name"
              name="className"
              type="text"
              autoFocus
              required
              maxLength={50}
              value={className}
              onChange={(e) => {
                setClassName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="请输入班级名称，如：2026 秋季 AIGC 一班"
              aria-invalid={error ? 'true' : 'false'}
              aria-describedby={error ? 'aiup-create-class-error' : undefined}
              className="aiup-input"
              style={{ width: '100%' }}
            />
            {error && (
              <p id="aiup-create-class-error" role="alert" className="text-xs text-rose-500">
                {error}
              </p>
            )}
            <p className="text-xs text-muted">创建后可在「更多 / 系统 → 班级管理」中维护学生名册。</p>
          </DialogBody>
          <DialogFooter>
            <button
              type="button"
              className="aiup-btn aiup-btn-secondary"
              onClick={closeDialog}
              disabled={saving}
            >
              取消
            </button>
            <button type="submit" className="aiup-btn aiup-btn-primary" disabled={saving}>
              {saving ? '创建中…' : '创建班级'}
            </button>
          </DialogFooter>
        </form>
      </AccessibleDialog>
    </div>
  );
}
