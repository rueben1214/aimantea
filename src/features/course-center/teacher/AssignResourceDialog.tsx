import React, { useCallback, useEffect, useState } from 'react';
import { Check, Plus, Send, X } from 'lucide-react';
import { ccApi } from '../api';
import { useAppData } from '../../../context/AppDataContext';

export type AssignResourceType = 'course' | 'case';

export type AssignResourceTarget = {
  type: AssignResourceType;
  id: string;
  title: string;
};

type SelectedResource = AssignResourceTarget & {
  status?: string;
};

type ResourceOption = {
  id: string;
  title: string;
  status?: string;
  lesson_count?: number;
  step_count?: number;
};

type PushTask = {
  resource: SelectedResource;
  classId: string;
};

const assignmentPairKey = (resourceType: AssignResourceType, resourceId: string, classId: string) =>
  `${resourceType}:${resourceId}:${classId}`;

/**
 * 把课程中心资源推送到教学班。
 * 不传 fixedResource 时为“开设课程”完整向导：先多选资源，再多选班级。
 */
export default function AssignResourceDialog({
  open,
  onClose,
  fixedResource,
  fixedClassId,
  onAssigned,
}: {
  open: boolean;
  onClose: () => void;
  fixedResource?: AssignResourceTarget | null;
  /** 固定推送目标班级；用于单班详情页直接推送，不允许改选其他班级。 */
  fixedClassId?: string | null;
  onAssigned?: (count?: number) => void;
}) {
  const { classes, fetchClasses } = useAppData();
  const [step, setStep] = useState<1 | 2>(fixedResource ? 2 : 1);
  const [resourceType, setResourceType] = useState<AssignResourceType>(fixedResource?.type || 'course');
  const [resources, setResources] = useState<ResourceOption[]>([]);
  const [selectedResources, setSelectedResources] = useState<SelectedResource[]>(
    fixedResource
      ? [{ type: fixedResource.type, id: fixedResource.id, title: fixedResource.title, status: 'published' }]
      : [],
  );
  const [selectedClassIds, setSelectedClassIds] = useState<Set<string>>(
    () => new Set(fixedClassId ? [fixedClassId] : []),
  );
  const [creatingClass, setCreatingClass] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existingPairs, setExistingPairs] = useState<Set<string>>(new Set());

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

  const loadAssignedPairs = useCallback(async (targets: SelectedResource[]) => {
    if (targets.length === 0) {
      setExistingPairs(new Set());
      return;
    }

    const results = await Promise.allSettled(
      targets.map(async (resource) => {
        const qs = new URLSearchParams({ resourceType: resource.type, resourceId: resource.id });
        const d = await ccApi.get(`/teacher/assignments?${qs.toString()}`);
        return (d.assignments || []).map((a: any) =>
          assignmentPairKey(resource.type, resource.id, a.class_id),
        );
      }),
    );

    setExistingPairs(
      new Set(
        results.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])),
      ),
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    const initialResources: SelectedResource[] = fixedResource
      ? [{ type: fixedResource.type, id: fixedResource.id, title: fixedResource.title, status: 'published' }]
      : [];

    setError(null);
    setSelectedClassIds(new Set(fixedClassId ? [fixedClassId] : []));
    setNewClassName('');
    setCreatingClass(false);
    setSelectedResources(initialResources);
    setExistingPairs(new Set());

    if (fixedResource) {
      setStep(2);
      setResourceType(fixedResource.type);
      void loadAssignedPairs(initialResources);
    } else {
      setStep(1);
      setResourceType('course');
      void loadResources('course');
    }
  }, [open, fixedResource, fixedClassId, loadResources, loadAssignedPairs]);

  if (!open) return null;

  const switchType = (type: AssignResourceType) => {
    setResourceType(type);
    setError(null);
    void loadResources(type);
  };

  const isResourceSelected = (type: AssignResourceType, id: string) =>
    selectedResources.some((resource) => resource.type === type && resource.id === id);

  const toggleResource = (resource: ResourceOption) => {
    if (resource.status !== 'published') return;
    setError(null);
    setSelectedResources((prev) => {
      if (prev.some((item) => item.type === resourceType && item.id === resource.id)) {
        return prev.filter((item) => !(item.type === resourceType && item.id === resource.id));
      }
      return [
        ...prev,
        {
          type: resourceType,
          id: resource.id,
          title: resource.title,
          status: resource.status,
        },
      ];
    });
  };

  const removeSelectedResource = (target: SelectedResource) => {
    setSelectedResources((prev) =>
      prev.filter((item) => !(item.type === target.type && item.id === target.id)),
    );
    setExistingPairs((prev) => {
      const prefix = `${target.type}:${target.id}:`;
      const next = new Set<string>();
      prev.forEach((key) => {
        if (!key.startsWith(prefix)) next.add(key);
      });
      return next;
    });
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

  const getPushedCountForClass = (classId: string) =>
    selectedResources.reduce(
      (count, resource) =>
        count +
        (existingPairs.has(assignmentPairKey(resource.type, resource.id, classId)) ? 1 : 0),
      0,
    );

  const toggleClass = (classId: string, allResourcesPushed: boolean) => {
    if (allResourcesPushed || busy) return;
    setError(null);
    setSelectedClassIds((prev) => {
      const next = new Set(prev);
      if (next.has(classId)) next.delete(classId);
      else next.add(classId);
      return next;
    });
  };

  const goToClassStep = async () => {
    if (selectedResources.length === 0) {
      setError('请选择至少一个课程或案例');
      return;
    }
    const draft = selectedResources.find((resource) => resource.status && resource.status !== 'published');
    if (draft) {
      setError(`「${draft.title}」仍是草稿，请先发布后再推送`);
      return;
    }
    setError(null);
    setStep(2);
    await loadAssignedPairs(selectedResources);
  };

  const submit = async () => {
    if (selectedResources.length === 0) {
      setError('请选择要推送的课程或案例');
      setStep(1);
      return;
    }
    const classIds = [...selectedClassIds];
    if (classIds.length === 0) {
      setError('请选择至少一个教学班，或新建教学班');
      return;
    }
    const draft = selectedResources.find((resource) => resource.status && resource.status !== 'published');
    if (draft) {
      setError(`「${draft.title}」仍是草稿，请先发布后再推送`);
      return;
    }

    const tasks: PushTask[] = selectedResources.flatMap((resource) =>
      classIds
        .filter((classId) => !existingPairs.has(assignmentPairKey(resource.type, resource.id, classId)))
        .map((classId) => ({ resource, classId })),
    );

    if (tasks.length === 0) {
      setError('所选课程/案例在这些班级均已推送，无需重复操作');
      return;
    }

    setBusy(true);
    setError(null);

    const results = await Promise.allSettled(
      tasks.map(({ resource, classId }) =>
        ccApi.post('/teacher/assignments', {
          resourceType: resource.type,
          resourceId: resource.id,
          classId,
        }),
      ),
    );
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    const successCount = results.length - failed.length;

    if (failed.length === 0) {
      setBusy(false);
      onAssigned?.(successCount);
      onClose();
      return;
    }

    const messages = failed
      .slice(0, 3)
      .map((r) => (r.reason instanceof Error ? r.reason.message : '推送失败'))
      .join('；');
    setError(
      `成功 ${successCount} 项推送，${failed.length} 项失败：${messages}${failed.length > 3 ? ' 等' : ''}`,
    );
    setSelectedClassIds(new Set(fixedClassId ? [fixedClassId] : []));
    await loadAssignedPairs(selectedResources);
    setBusy(false);
  };

  const pendingPairCount = selectedResources.reduce(
    (count, resource) =>
      count +
      [...selectedClassIds].filter(
        (classId) => !existingPairs.has(assignmentPairKey(resource.type, resource.id, classId)),
      ).length,
    0,
  );

  const fixedClass = fixedClassId ? classes.find((cls) => cls.id === fixedClassId) : null;
  const classOptions: Array<{ id: string; name: string; student_count?: number }> = fixedClassId
    ? [fixedClass ?? { id: fixedClassId, name: '当前班级' }]
    : classes;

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
                  const selected = isResourceSelected(resourceType, r.id);
                  return (
                    <button
                      type="button"
                      key={r.id}
                      aria-pressed={selected}
                      className={'cc-assign-option' + (selected ? ' is-selected' : '')}
                      onClick={() => toggleResource(r)}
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
                      <span className={'cc-assign-check' + (selected ? ' is-checked' : '')}>
                        {selected && <Check size={12} strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {error && <div className="cc-assign-error" role="alert">{error}</div>}

            <div className="cc-modal-actions">
              <button type="button" className="cc-btn" onClick={onClose} disabled={busy}>取消</button>
              <button
                type="button"
                className="cc-btn cc-btn-primary"
                disabled={selectedResources.length === 0 || busy}
                onClick={goToClassStep}
              >
                下一步：选择班级{selectedResources.length ? `（已选 ${selectedResources.length} 项）` : ''}
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
              <div className="cc-card-meta">
                已选择 {selectedResources.length} 个课程/案例
              </div>
              {selectedResources.map((resource) => (
                <div className="cc-assign-selected" key={`${resource.type}:${resource.id}`}>
                  <span className="cc-assign-option-icon">{resource.type === 'course' ? '🎬' : '🧩'}</span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="cc-card-meta">
                      {resource.type === 'course' ? '视频课程' : '项目案例'}
                    </div>
                    <strong>{resource.title}</strong>
                  </div>
                  {!fixedResource && (
                    <button
                      type="button"
                      className="cc-btn cc-btn-sm"
                      onClick={() => removeSelectedResource(resource)}
                      disabled={busy}
                      aria-label={`移除 ${resource.title}`}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              ))}
              {!fixedResource && (
                <div>
                  <button type="button" className="cc-btn cc-btn-sm" onClick={() => setStep(1)} disabled={busy}>
                    返回更换资源
                  </button>
                </div>
              )}
            </div>

            <label className="cc-label">
              {fixedClassId ? '推送至当前班级' : '推送到教学班（可多选）'}
            </label>
            {classOptions.length === 0 ? (
              <div className="cc-empty" style={{ padding: '28px 18px' }}>
                还没有教学班，请先新建。
              </div>
            ) : (
              <div className="cc-assign-class-list">
                {classOptions.map((cls) => {
                  const pushedCount = getPushedCountForClass(cls.id);
                  const allPushed = selectedResources.length > 0 && pushedCount === selectedResources.length;
                  const partiallyPushed = pushedCount > 0 && !allPushed;
                  const selected = selectedClassIds.has(cls.id);
                  return (
                    <button
                      type="button"
                      key={cls.id}
                      aria-pressed={selected}
                      className={'cc-assign-option' + (selected ? ' is-selected' : '')}
                      style={fixedClassId ? { opacity: 1, cursor: 'default' } : undefined}
                      onClick={() => {
                        if (!fixedClassId) toggleClass(cls.id, allPushed);
                      }}
                      disabled={fixedClassId ? true : allPushed || busy}
                    >
                      <span className="cc-assign-option-icon">👥</span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <strong>{cls.name}</strong>
                        <small>
                          {cls.student_count ?? 0} 名学生
                          {allPushed
                            ? ' · 已全部推送'
                            : partiallyPushed
                              ? ` · 已推送 ${pushedCount}/${selectedResources.length} 项`
                              : ''}
                        </small>
                      </span>
                      {allPushed ? (
                        <span className="cc-assign-pushed-tag">已推送</span>
                      ) : partiallyPushed ? (
                        <span className="cc-assign-pushed-tag">部分已推送</span>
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

            {!fixedClassId &&
              (creatingClass ? (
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
              ))}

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
                disabled={busy || pendingPairCount === 0}
              >
                <Send size={14} />
                {busy
                  ? '推送中…'
                  : `确认推送${pendingPairCount ? `（${pendingPairCount} 项）` : ''}`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
