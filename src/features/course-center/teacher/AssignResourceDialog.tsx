import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Plus, Send, X } from 'lucide-react';
import { ccApi } from '../api';
import { useAppData } from '../../../context/AppDataContext';

export type AssignResourceType = 'course' | 'case';

export type AssignResourceTarget = {
  type: AssignResourceType;
  id: string;
  title: string;
};

type ResourceOption = {
  id: string;
  title: string;
  status?: string;
  lesson_count?: number;
  step_count?: number;
};

/**
 * 把课程中心资源推送到教学班。
 * 不传 fixedResource 时为“开设课程”完整向导：先选资源，再选/建班级。
 */
export default function AssignResourceDialog({
  open,
  onClose,
  fixedResource,
  onAssigned,
}: {
  open: boolean;
  onClose: () => void;
  fixedResource?: AssignResourceTarget | null;
  onAssigned?: (count?: number) => void;
}) {
  const { classes, fetchClasses } = useAppData();
  const [step, setStep] = useState<1 | 2>(fixedResource ? 2 : 1);
  const [resourceType, setResourceType] = useState<AssignResourceType>(fixedResource?.type || 'course');
  const [resources, setResources] = useState<ResourceOption[]>([]);
  const [resourceId, setResourceId] = useState(fixedResource?.id || '');
  const [selectedClassIds, setSelectedClassIds] = useState<Set<string>>(new Set());
  const [creatingClass, setCreatingClass] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [assignedClassIds, setAssignedClassIds] = useState<Set<string>>(new Set());

  const selectedResource = useMemo(() => {
    if (fixedResource) {
      return { id: fixedResource.id, title: fixedResource.title, status: 'published' };
    }
    return resources.find((r) => r.id === resourceId) || null;
  }, [fixedResource, resources, resourceId]);

  const loadResources = useCallback(async (type: AssignResourceType) => {
    setLoading(true);
    try {
      const d = await ccApi.get(type === 'course' ? '/teacher/courses' : '/teacher/cases');
      setResources((type === 'course' ? d.courses : d.cases) || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : '资源加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAssignedClasses = useCallback(async (type: AssignResourceType, id: string) => {
    if (!id) {
      setAssignedClassIds(new Set());
      return;
    }
    try {
      const qs = new URLSearchParams({ resourceType: type, resourceId: id });
      const d = await ccApi.get(`/teacher/assignments?${qs.toString()}`);
      setAssignedClassIds(new Set((d.assignments || []).map((a: any) => a.class_id)));
    } catch {
      setAssignedClassIds(new Set());
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSelectedClassIds(new Set());
    setNewClassName('');
    setCreatingClass(false);
    setAssignedClassIds(new Set());
    if (fixedResource) {
      setStep(2);
      setResourceType(fixedResource.type);
      setResourceId(fixedResource.id);
      void loadAssignedClasses(fixedResource.type, fixedResource.id);
    } else {
      setStep(1);
      setResourceType('course');
      setResourceId('');
      void loadResources('course');
    }
  }, [open, fixedResource, loadResources, loadAssignedClasses]);

  useEffect(() => {
    if (open && !fixedResource && resourceId) {
      void loadAssignedClasses(resourceType, resourceId);
    }
  }, [open, fixedResource, resourceType, resourceId, loadAssignedClasses]);

  if (!open) return null;

  const switchType = (type: AssignResourceType) => {
    setResourceType(type);
    setResourceId('');
    setAssignedClassIds(new Set());
    setError(null);
    void loadResources(type);
  };

  const createClass = async () => {
    const name = newClassName.trim();
    if (!name) {
      setError('请输入班级名称');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.id) throw new Error(data?.error || '班级创建失败');
      await fetchClasses();
      setSelectedClassIds((prev) => new Set(prev).add(data.id));
      setCreatingClass(false);
      setNewClassName('');
    } catch (e) {
      setError(e instanceof Error ? e.message : '班级创建失败');
    } finally {
      setBusy(false);
    }
  };

  const toggleClass = (classId: string, pushed: boolean) => {
    if (pushed || busy) return;
    setError(null);
    setSelectedClassIds((prev) => {
      const next = new Set(prev);
      if (next.has(classId)) next.delete(classId);
      else next.add(classId);
      return next;
    });
  };

  const submit = async () => {
    if (!resourceId) {
      setError('请选择要推送的课程或案例');
      setStep(1);
      return;
    }
    const classIds = [...selectedClassIds].filter((id) => !assignedClassIds.has(id));
    if (classIds.length === 0) {
      setError('请选择至少一个教学班，或新建教学班');
      return;
    }
    if (selectedResource?.status && selectedResource.status !== 'published') {
      setError('该内容仍是草稿，请先发布后再推送');
      return;
    }
    setBusy(true);
    setError(null);

    const results = await Promise.allSettled(
      classIds.map((classId) =>
        ccApi.post('/teacher/assignments', { resourceType, resourceId, classId }),
      ),
    );
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    const successCount = results.length - failed.length;

    if (failed.length === 0) {
      setBusy(false);
      onAssigned?.(classIds.length);
      onClose();
      return;
    }

    const messages = failed
      .slice(0, 3)
      .map((r) => (r.reason instanceof Error ? r.reason.message : '推送失败'))
      .join('；');
    setError(
      `成功 ${successCount} 个班，${failed.length} 个班失败：${messages}${failed.length > 3 ? ' 等' : ''}`,
    );
    setSelectedClassIds(new Set());
    await loadAssignedClasses(resourceType, resourceId);
    setBusy(false);
  };

  return (
    <div className="cc-root cc-modal-mask" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="cc-modal" role="dialog" aria-modal="true" aria-label="推送到教学班">
        <div className="cc-modal-head">
          <strong>{fixedResource ? '推送到教学班' : '开设课程 · 选择资源与班级'}</strong>
          <button type="button" className="cc-btn cc-btn-sm" onClick={onClose} disabled={busy} aria-label="关闭">
            <X size={14} />
          </button>
        </div>

        {!fixedResource && (
          <div className="cc-steps-line">
            <span className={step >= 1 ? 'is-active' : ''}>1. 选择课程资源</span>
            <i />
            <span className={step >= 2 ? 'is-active' : ''}>2. 选择教学班</span>
          </div>
        )}

        {step === 1 && !fixedResource && (
          <div>
            <div className="cc-tabs" style={{ marginBottom: 14 }}>
              <button className={'cc-tab' + (resourceType === 'course' ? ' is-active' : '')} onClick={() => switchType('course')}>
                视频课程
              </button>
              <button className={'cc-tab' + (resourceType === 'case' ? ' is-active' : '')} onClick={() => switchType('case')}>
                项目案例
              </button>
            </div>

            {loading ? (
              <div className="cc-empty">加载中…</div>
            ) : resources.length === 0 ? (
              <div className="cc-empty">
                <div className="cc-empty-title">暂无可选择的内容</div>
                <div>请先在「课程资源」中创建并发布{resourceType === 'course' ? '视频课程' : '项目案例'}。</div>
              </div>
            ) : (
              <div className="cc-assign-resource-list">
                {resources.map((r) => {
                  const disabled = r.status !== 'published';
                  return (
                    <button
                      type="button"
                      key={r.id}
                      className={'cc-assign-option' + (resourceId === r.id ? ' is-selected' : '')}
                      onClick={() => { if (!disabled) setResourceId(r.id); }}
                      disabled={disabled}
                    >
                      <span className="cc-assign-option-icon">{resourceType === 'course' ? '🎬' : '🧩'}</span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <strong>{r.title}</strong>
                        <small>
                          {resourceType === 'course'
                            ? `${r.lesson_count || 0} 课时`
                            : `${r.step_count || 0} 个步骤`}
                          {disabled ? ' · 草稿不可推送' : ''}
                        </small>
                      </span>
                      <span className="cc-assign-radio" />
                    </button>
                  );
                })}
              </div>
            )}

            <div className="cc-modal-actions">
              <button type="button" className="cc-btn" onClick={onClose} disabled={busy}>取消</button>
              <button
                type="button"
                className="cc-btn cc-btn-primary"
                disabled={!resourceId || busy}
                onClick={() => setStep(2)}
              >
                下一步：选择班级
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <div className="cc-assign-selected">
              <span className="cc-assign-option-icon">{resourceType === 'course' ? '🎬' : '🧩'}</span>
              <div style={{ minWidth: 0 }}>
                <div className="cc-card-meta">已选择{resourceType === 'course' ? '视频课程' : '项目案例'}</div>
                <strong>{selectedResource?.title || resourceId}</strong>
              </div>
              {!fixedResource && (
                <button type="button" className="cc-btn cc-btn-sm" onClick={() => setStep(1)} disabled={busy}>
                  更换
                </button>
              )}
            </div>

            <label className="cc-label">推送到教学班（可多选）</label>
            {classes.length === 0 ? (
              <div className="cc-empty" style={{ padding: '28px 18px' }}>
                还没有教学班，请先新建。
              </div>
            ) : (
              <div className="cc-assign-class-list">
                {classes.map((cls) => {
                  const pushed = assignedClassIds.has(cls.id);
                  const selected = selectedClassIds.has(cls.id);
                  return (
                    <button
                      type="button"
                      key={cls.id}
                      aria-pressed={selected}
                      className={'cc-assign-option' + (selected ? ' is-selected' : '')}
                      onClick={() => toggleClass(cls.id, pushed)}
                      disabled={pushed || busy}
                    >
                      <span className="cc-assign-option-icon">👥</span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <strong>{cls.name}</strong>
                        <small>{cls.student_count ?? 0} 名学生{pushed ? ' · 已推送' : ''}</small>
                      </span>
                      {pushed ? (
                        <span className="cc-assign-pushed-tag">已推送</span>
                      ) : (
                        <span className={'cc-assign-check' + (selected ? ' is-checked' : '')}>
                          {selected && <Check size={12} strokeWidth={3} />}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {creatingClass ? (
              <div className="cc-create-class-inline">
                <input
                  className="cc-input"
                  autoFocus
                  maxLength={50}
                  placeholder="输入新教学班名称，如：2026 秋季 AIGC 一班"
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void createClass(); }}
                />
                <button type="button" className="cc-btn cc-btn-primary" onClick={createClass} disabled={busy}>
                  创建
                </button>
                <button type="button" className="cc-btn" onClick={() => setCreatingClass(false)} disabled={busy}>
                  取消
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="cc-btn cc-btn-sm"
                style={{ marginTop: 10 }}
                onClick={() => setCreatingClass(true)}
                disabled={busy}
              >
                <Plus size={14} /> 新建教学班
              </button>
            )}

            {error && <div className="cc-assign-error" role="alert">{error}</div>}

            <div className="cc-modal-actions">
              {!fixedResource && (
                <button type="button" className="cc-btn" onClick={() => setStep(1)} disabled={busy}>上一步</button>
              )}
              <span style={{ flex: 1 }} />
              <button type="button" className="cc-btn" onClick={onClose} disabled={busy}>取消</button>
              <button
                type="button"
                className="cc-btn cc-btn-primary"
                onClick={submit}
                disabled={busy || selectedClassIds.size === 0}
              >
                <Send size={14} />
                {busy ? '推送中…' : `确认推送${selectedClassIds.size ? `（${selectedClassIds.size} 个班）` : ''}`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
