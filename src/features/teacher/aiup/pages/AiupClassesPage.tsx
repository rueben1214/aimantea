import React, { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Search, Users, Inbox, ArrowRight, ArrowLeft, Loader2, Pencil, UserRound, Trash2 } from 'lucide-react';
import { useAppData } from '../../../../context/AppDataContext';
import { useAppStore } from '../../../../store/appStore';
import { ClassesView } from '../../classes/ClassesView';
import AccessibleDialog, {
  DialogBody,
  DialogCloseButton,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../../components/AccessibleDialog';
import { ManualImportButton } from '../../classes/ManualImportButton';
import { BulkEnrollStudentsButton } from '../../classes/BulkEnrollStudentsButton';
import { AddStudentButton } from '../../classes/AddStudentButton';
import { ccApi } from '../../../course-center/api';
import type { ClassType } from '../../../../types/app';

type TeacherOption = {
  id: string;
  username: string;
  name?: string | null;
  role?: string;
  status?: string;
};

export function AiupClassesPage() {
  const {
    classes,
    lang,
    session,
    addToast,
    setTeacherTab,
    fetchClasses,
    handleImportFile,
  } = useAppData();
  const classDataActions = useAppData() as unknown as {
    fetchClassStudents: (classId: string) => Promise<void>;
    fetchStudents: () => Promise<void>;
  };
  const [query, setQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [className, setClassName] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [teachersLoading, setTeachersLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameName, setRenameName] = useState('');
  const [renameSaving, setRenameSaving] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const routeLocate = useAppStore((state) => state.teacherRouteLocate);
  const setTeacherRouteLocate = useAppStore((state) => state.setTeacherRouteLocate);
  const activeClassId = routeLocate?.classId ?? null;
  const [classBootstrapReady, setClassBootstrapReady] = useState(false);
  const [assignmentRows, setAssignmentRows] = useState<
    Array<{ class_id?: string; resource_type?: string; resource_id?: string }>
  >([]);

  useEffect(() => {
    if (!activeClassId) {
      setClassBootstrapReady(false);
      return;
    }
    let cancelled = false;
    setClassBootstrapReady(false);
    Promise.resolve(fetchClasses()).finally(() => {
      if (!cancelled) setClassBootstrapReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [activeClassId, fetchClasses]);

  const loadAssignments = useCallback(async () => {
    try {
      const data = await ccApi.get('/teacher/assignments');
      setAssignmentRows(Array.isArray(data.assignments) ? data.assignments : []);
    } catch {
      setAssignmentRows([]);
    }
  }, []);

  useEffect(() => {
    void loadAssignments();
  }, [activeClassId, loadAssignments]);

  const teachingCountByClass = useMemo(() => {
    const resourcesByClass = new Map<string, Set<string>>();
    assignmentRows.forEach((row) => {
      if (!row.class_id || !row.resource_id) return;
      const resourceKey = `${row.resource_type || 'course'}:${row.resource_id}`;
      const resourceSet = resourcesByClass.get(row.class_id) ?? new Set<string>();
      resourceSet.add(resourceKey);
      resourcesByClass.set(row.class_id, resourceSet);
    });
    return Object.fromEntries(
      Array.from(resourcesByClass.entries()).map(([classId, resources]) => [classId, resources.size]),
    ) as Record<string, number>;
  }, [assignmentRows]);

  const isAdmin = session?.subRole === 'administrator';
  const ownerLabel = (cls: ClassType) => cls.owner_name || cls.owner_username || '未分配老师';

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    setTeachersLoading(true);
    fetch('/api/users', { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) throw new Error('教师列表加载失败');
        const data = await res.json();
        const list: TeacherOption[] = Array.isArray(data) ? data : Array.isArray(data?.users) ? data.users : [];
        if (cancelled) return;
        setTeachers(
          list
            .filter((user) => user.role === 'teacher' && (!user.status || user.status === 'active'))
            .sort((a, b) => String(a.name || a.username).localeCompare(String(b.name || b.username), 'zh-CN')),
        );
      })
      .catch(() => {
        if (!cancelled) setTeachers([]);
      })
      .finally(() => {
        if (!cancelled) setTeachersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const activeClass = useMemo(
    () => (activeClassId ? classes.find((item) => item.id === activeClassId) ?? null : null),
    [activeClassId, classes],
  );

  const backToClassList = () => {
    setTeacherRouteLocate(null);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter((c) => c.name.toLowerCase().includes(q));
  }, [classes, query]);

  const openCreateDialog = () => {
    setError(null);
    setClassName('');
    setOwnerId((current) => current || teachers[0]?.id || '');
    setDialogOpen(true);
  };

  const closeDialog = () => {
    if (saving) return;
    setDialogOpen(false);
    setClassName('');
    setOwnerId('');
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
    if (isAdmin && !ownerId) {
      setError('请选择负责老师');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          ...(isAdmin ? { owner_user_id: ownerId } : {}),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error || '创建失败，请重试');
        return;
      }
      setDialogOpen(false);
      setClassName('');
      setOwnerId('');
      await fetchClasses();
      addToast('新建教学班', `教学班「${name}」创建成功`, 'success');
    } catch {
      setError('网络错误，请重试');
    } finally {
      setSaving(false);
    }
  };

  const openRenameDialog = () => {
    if (!activeClass) return;
    setRenameName(activeClass.name);
    setRenameError(null);
    setRenameOpen(true);
  };

  const closeRenameDialog = () => {
    if (renameSaving) return;
    setRenameOpen(false);
    setRenameError(null);
  };

  const handleRename = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!activeClass || renameSaving) return;

    const name = renameName.trim();
    if (!name) {
      setRenameError('请输入班级名称');
      return;
    }
    if (name === activeClass.name) {
      setRenameOpen(false);
      return;
    }

    setRenameSaving(true);
    setRenameError(null);
    try {
      const res = await fetch(`/api/classes/${activeClass.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || '班级名称修改失败，请稍后重试');
      }

      await fetchClasses();
      addToast('班级名称已更新', `班级已重命名为「${name}」。`, 'success');
      setRenameOpen(false);
    } catch (err) {
      setRenameError(err instanceof Error ? err.message : '班级名称修改失败，请稍后重试');
    } finally {
      setRenameSaving(false);
    }
  };

  const openDeleteDialog = () => {
    if (!activeClass || deleting) return;
    setDeleteError(null);
    setDeleteOpen(true);
  };

  const closeDeleteDialog = () => {
    if (deleting) return;
    setDeleteOpen(false);
    setDeleteError(null);
  };

  const handleDeleteClass = async () => {
    if (!activeClass || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/classes/${activeClass.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || '删除班级失败，请稍后重试');
      }

      const deletedName = activeClass.name;
      setDeleteOpen(false);
      setTeacherRouteLocate(null);
      await Promise.all([fetchClasses(), loadAssignments()]);
      addToast('班级已删除', `教学班「${deletedName}」已删除。`, 'success');
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : '删除班级失败，请稍后重试');
    } finally {
      setDeleting(false);
    }
  };

  if (activeClassId) {
    return (
      <div className="aiup-page">
        <div className="aiup-page-stack" style={{ maxWidth: 1440 }}>
          <div className="aiup-page-title-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
              <button type="button" className="aiup-btn aiup-btn-secondary" onClick={backToClassList}>
                <ArrowLeft size={15} />
                返回班级列表
              </button>
              <div style={{ minWidth: 0 }}>
                <div className="flex items-center gap-1">
                  <h1 className="aiup-page-title" style={{ margin: 0 }}>
                    {activeClass?.name ?? '班级详情'}
                  </h1>
                  {activeClass && (
                    <button
                      type="button"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-blue-600"
                      title="修改班级名称"
                      aria-label="修改班级名称"
                      onClick={openRenameDialog}
                    >
                      <Pencil size={15} />
                    </button>
                  )}
                </div>
                {activeClass && (
                  <div style={{ marginTop: 4, fontSize: 13, color: 'var(--text-muted)' }}>
                    {activeClass.student_count ?? 0} 名学生 · {teachingCountByClass[activeClass.id] ?? 0} 门在教课
                    {isAdmin && (
                      <span style={{ marginLeft: 10, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <UserRound size={13} />
                        负责老师：{ownerLabel(activeClass)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
            {activeClass && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <AddStudentButton
                  classId={activeClass.id}
                  size="md"
                  fetchClassStudents={classDataActions.fetchClassStudents}
                  fetchStudents={classDataActions.fetchStudents}
                />
                <BulkEnrollStudentsButton
                  classId={activeClass.id}
                  lang={lang}
                  size="md"
                  fetchClassStudents={classDataActions.fetchClassStudents}
                  fetchStudents={classDataActions.fetchStudents}
                />
                <button
                  type="button"
                  className="aiup-btn aiup-btn-secondary"
                  onClick={() => addToast('分配积分', '积分分配功能即将上线。', 'info')}
                >
                  分配积分
                </button>
                <button
                  type="button"
                  className="aiup-btn aiup-btn-secondary"
                  onClick={openDeleteDialog}
                  disabled={deleting}
                  style={{ color: '#e11d48', borderColor: 'rgba(225, 29, 72, 0.25)' }}
                >
                  <Trash2 size={15} />
                  删除班级
                </button>
              </div>
            )}
          </div>

          {!activeClass ? (
            <div className="aiup-card aiup-empty">
              {classBootstrapReady ? (
                <>
                  <Inbox size={40} />
                  <span className="aiup-empty-text">未找到该班级，或当前账号无权访问</span>
                  <button type="button" className="aiup-btn aiup-btn-primary" onClick={backToClassList}>
                    返回我的班级
                  </button>
                </>
              ) : (
                <>
                  <Loader2 size={32} className="animate-spin" />
                  <span className="aiup-empty-text">正在加载班级数据…</span>
                </>
              )}
            </div>
          ) : (
            <ClassesView
              scopedClassId={activeClassId}
              onTeachingAssignmentsMutated={loadAssignments}
            />
          )}

          <AccessibleDialog
            open={renameOpen}
            onClose={closeRenameDialog}
            ariaLabelledBy="aiup-rename-class-title"
            closedBy="closerequest"
            className="max-w-md"
          >
            <form noValidate onSubmit={(e) => void handleRename(e)}>
              <DialogHeader>
                <DialogTitle id="aiup-rename-class-title" icon={<Pencil size={18} />}>
                  修改班级名称
                </DialogTitle>
                <DialogCloseButton label="关闭弹窗" onClick={closeRenameDialog} />
              </DialogHeader>
              <DialogBody>
                <label htmlFor="aiup-rename-class-input" className="block text-sm text-muted">
                  班级名称
                </label>
                <input
                  id="aiup-rename-class-input"
                  type="text"
                  autoFocus
                  required
                  maxLength={50}
                  value={renameName}
                  onChange={(e) => {
                    setRenameName(e.target.value);
                    if (renameError) setRenameError(null);
                  }}
                  className="aiup-input mt-2 w-full"
                  placeholder="请输入班级名称"
                  aria-invalid={renameError ? 'true' : 'false'}
                  aria-describedby={renameError ? 'aiup-rename-class-error' : undefined}
                />
                {renameError && (
                  <p id="aiup-rename-class-error" role="alert" className="mt-2 text-xs text-rose-500">
                    {renameError}
                  </p>
                )}
              </DialogBody>
              <DialogFooter>
                <button
                  type="button"
                  className="aiup-btn aiup-btn-secondary"
                  onClick={closeRenameDialog}
                  disabled={renameSaving}
                >
                  取消
                </button>
                <button type="submit" className="aiup-btn aiup-btn-primary" disabled={renameSaving}>
                  {renameSaving ? '保存中…' : '保存'}
                </button>
              </DialogFooter>
            </form>
          </AccessibleDialog>

          <AccessibleDialog
            open={deleteOpen}
            onClose={closeDeleteDialog}
            ariaLabelledBy="aiup-delete-class-title"
            closedBy="closerequest"
            className="max-w-md"
          >
            <form noValidate onSubmit={(e) => { e.preventDefault(); void handleDeleteClass(); }}>
              <DialogHeader>
                <DialogTitle id="aiup-delete-class-title" icon={<Trash2 size={18} color="#e11d48" />}>
                  删除班级
                </DialogTitle>
                <DialogCloseButton label="关闭弹窗" onClick={closeDeleteDialog} />
              </DialogHeader>
              <DialogBody>
                <p className="text-sm leading-6 text-slate-600">
                  确定删除班级「<strong>{activeClass?.name}</strong>」吗？
                </p>
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  删除后会清除该班名册关系、课程推送、课表和课堂数据；学生账号与课程资源本身不会被删除。此操作不可撤销。
                </p>
                {deleteError && (
                  <p role="alert" className="mt-3 text-xs text-rose-500">
                    {deleteError}
                  </p>
                )}
              </DialogBody>
              <DialogFooter>
                <button
                  type="button"
                  className="aiup-btn aiup-btn-secondary"
                  onClick={closeDeleteDialog}
                  disabled={deleting}
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="aiup-btn aiup-btn-primary"
                  disabled={deleting}
                  style={{ background: '#e11d48', borderColor: '#e11d48' }}
                >
                  {deleting ? '删除中…' : '确认删除'}
                </button>
              </DialogFooter>
            </form>
          </AccessibleDialog>
        </div>
      </div>
    );
  }

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">我的班级</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ManualImportButton lang={lang} size="md" onImportFile={handleImportFile} />
            <button
              type="button"
              className="aiup-btn aiup-btn-primary"
              onClick={openCreateDialog}
            >
              <Plus size={15} />
              新建教学班
            </button>
          </div>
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
                  <span className="aiup-badge aiup-badge-blue">{cls.class_type || '教学班'}</span>
                </div>
                <h3 style={{ fontSize: 20, fontWeight: 800, color: 'var(--aiup-ink)', margin: '14px 0 8px' }}>
                  {cls.name}
                </h3>
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  {cls.student_count ?? 0} 名学生 · {teachingCountByClass[cls.id] ?? 0} 门在教课
                </div>
                {isAdmin && (
                  <div
                    style={{
                      marginTop: 8,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      fontSize: 13,
                      color: 'var(--aiup-ink-soft, #64748b)',
                    }}
                  >
                    <UserRound size={14} />
                    <span>负责老师：{ownerLabel(cls)}</span>
                  </div>
                )}
                <div style={{ marginTop: 18 }}>
                  <button
                    type="button"
                    className="aiup-btn aiup-btn-secondary"
                    onClick={() => {
                      setTeacherTab('classes');
                      setTeacherRouteLocate({ classId: cls.id, subTab: 'students' });
                    }}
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

            {isAdmin && (
              <>
                <label htmlFor="aiup-create-class-owner" className="block text-sm text-muted">
                  负责老师
                </label>
                <select
                  id="aiup-create-class-owner"
                  className="aiup-input"
                  style={{ width: '100%' }}
                  value={ownerId}
                  disabled={teachersLoading}
                  onChange={(e) => {
                    setOwnerId(e.target.value);
                    if (error) setError(null);
                  }}
                >
                  <option value="">{teachersLoading ? '正在加载教师…' : '请选择负责老师'}</option>
                  {teachers.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.name ? `${teacher.name}（${teacher.username}）` : teacher.username}
                    </option>
                  ))}
                </select>
                {!teachersLoading && teachers.length === 0 && (
                  <p className="text-xs text-amber-600">暂无可用教师账号，请先在权限管理中创建教师。</p>
                )}
              </>
            )}

            {error && (
              <p id="aiup-create-class-error" role="alert" className="text-xs text-rose-500">
                {error}
              </p>
            )}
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
