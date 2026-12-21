import React, { useEffect, useState, type FormEvent } from 'react';
import { UserPlus, UserSearch, ArrowLeft } from 'lucide-react';
import AccessibleDialog, {
  DialogBody,
  DialogCloseButton,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../components/AccessibleDialog';
import { useAppData } from '../../../context/AppDataContext';

type StudentForm = {
  name: string;
  studentNumber: string;
  email: string;
  password: string;
};

type DialogMode = 'number' | 'create';

const EMPTY_FORM: StudentForm = { name: '', studentNumber: '', email: '', password: '' };

/** 单班详情中的添加学生入口：优先按学号加入已有学生，也可单独新建学生。 */
export function AddStudentButton({
  classId,
  size = 'md',
  fetchClassStudents,
  fetchStudents,
}: {
  classId: string;
  size?: 'sm' | 'md';
  fetchClassStudents: (classId: string) => Promise<void> | void;
  fetchStudents: () => Promise<void> | void;
}) {
  const { addToast } = useAppData();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<DialogMode>('number');
  const [studentNumber, setStudentNumber] = useState('');
  const [form, setForm] = useState<StudentForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode('number');
      setStudentNumber('');
      setForm(EMPTY_FORM);
      setError(null);
    }
  }, [open, classId]);

  const updateField = (field: keyof StudentForm, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (error) setError(null);
  };

  const refreshRoster = async () => {
    await Promise.all([fetchStudents(), fetchClassStudents(classId)]);
  };

  const handleEnrollByNumber = async (e?: FormEvent) => {
    e?.preventDefault();
    const number = studentNumber.trim();
    if (!number) {
      setError('请输入学生学号');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/classes/${classId}/students`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId: number }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || '加入班级失败，请稍后重试');
      }

      const name = data?.student?.name || number;
      if (data.status === 'already_enrolled') {
        addToast('学生已在班级', `「${name}」已经在当前班级中。`, 'info');
      } else {
        addToast('添加成功', `已有学生「${name}」已加入当前班级。`, 'success');
      }

      setOpen(false);
      await refreshRoster();
    } catch (err) {
      setError(err instanceof Error ? err.message : '加入班级失败，请稍后重试');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateStudent = async (e?: FormEvent) => {
    e?.preventDefault();
    const name = form.name.trim();
    if (!name) {
      setError('请输入学生姓名');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/classes/${classId}/students/bulk-enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          students: [
            {
              name,
              student_number: form.studentNumber.trim(),
              email: form.email.trim(),
              password: form.password,
            },
          ],
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || '新建学生失败，请稍后重试');
      }

      const result = Array.isArray(data.results) ? data.results[0] : null;
      if (result?.initial_password) {
        window.alert(
          `学生「${result.name || name}」已创建并加入班级。\n\n初始登录密码：${result.initial_password}\n请妥善保存并告知学生，该密码仅显示一次。`,
        );
      } else if (result?.status === 'enrolled_existing') {
        addToast('学生已加入班级', `已有学生「${result.name || name}」已加入当前班级。`, 'success');
      } else {
        addToast('新建成功', `学生「${name}」已创建并加入当前班级。`, 'success');
      }

      setOpen(false);
      await refreshRoster();
    } catch (err) {
      setError(err instanceof Error ? err.message : '新建学生失败，请稍后重试');
    } finally {
      setSaving(false);
    }
  };

  const buttonClass = size === 'md' ? 'aiup-btn aiup-btn-secondary' : 'aiup-btn aiup-btn-secondary aiup-btn-sm';

  return (
    <>
      <button type="button" className={buttonClass} onClick={() => setOpen(true)}>
        <UserPlus size={size === 'md' ? 15 : 13} />
        添加学生
      </button>

      <AccessibleDialog
        open={open}
        onClose={() => {
          if (!saving) setOpen(false);
        }}
        ariaLabelledBy="add-student-title"
        closedBy="closerequest"
        className="max-w-md"
      >
        <DialogHeader>
          <DialogTitle
            id="add-student-title"
            icon={mode === 'number' ? <UserSearch size={18} /> : <UserPlus size={18} />}
          >
            {mode === 'number' ? '按学号添加学生' : '新建学生并加入班级'}
          </DialogTitle>
          <DialogCloseButton label="关闭弹窗" onClick={() => setOpen(false)} />
        </DialogHeader>

        {mode === 'number' ? (
          <form noValidate onSubmit={(e) => void handleEnrollByNumber(e)}>
            <DialogBody>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-600">学号</span>
                <input
                  className="aiup-input w-full"
                  autoFocus
                  value={studentNumber}
                  maxLength={50}
                  onChange={(e) => {
                    setStudentNumber(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="请输入已有学生的学号，如：20260101"
                  aria-invalid={error ? 'true' : 'false'}
                  aria-describedby={error ? 'add-student-error' : undefined}
                />
              </label>

              {error && (
                <p id="add-student-error" role="alert" className="mt-3 text-xs text-rose-500">
                  {error}
                </p>
              )}

              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="mb-2 text-xs leading-5 text-slate-500">
                  如果学号还没有对应学生，可以单独新建学生档案并加入本班。
                </p>
                <button
                  type="button"
                  className="aiup-btn aiup-btn-secondary w-full justify-center"
                  onClick={() => {
                    setMode('create');
                    setError(null);
                  }}
                  disabled={saving}
                >
                  <UserPlus size={15} />
                  新建学生
                </button>
              </div>
            </DialogBody>

            <DialogFooter>
              <button
                type="button"
                className="aiup-btn aiup-btn-secondary"
                onClick={() => setOpen(false)}
                disabled={saving}
              >
                取消
              </button>
              <button type="submit" className="aiup-btn aiup-btn-primary" disabled={saving}>
                {saving ? '添加中…' : '按学号加入'}
              </button>
            </DialogFooter>
          </form>
        ) : (
          <form noValidate onSubmit={(e) => void handleCreateStudent(e)}>
            <DialogBody>
              <div className="space-y-3">
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                  onClick={() => {
                    setMode('number');
                    setError(null);
                  }}
                  disabled={saving}
                >
                  <ArrowLeft size={13} />
                  返回按学号添加
                </button>

                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-600">姓名 *</span>
                  <input
                    className="aiup-input w-full"
                    autoFocus
                    value={form.name}
                    maxLength={50}
                    onChange={(e) => updateField('name', e.target.value)}
                    placeholder="请输入学生姓名"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-600">学号</span>
                  <input
                    className="aiup-input w-full"
                    value={form.studentNumber}
                    maxLength={50}
                    onChange={(e) => updateField('studentNumber', e.target.value)}
                    placeholder="建议填写，如：20260101；留空则自动生成"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-600">邮箱</span>
                  <input
                    className="aiup-input w-full"
                    type="email"
                    value={form.email}
                    maxLength={100}
                    onChange={(e) => updateField('email', e.target.value)}
                    placeholder="可选"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-600">初始密码</span>
                  <input
                    className="aiup-input w-full"
                    value={form.password}
                    maxLength={100}
                    onChange={(e) => updateField('password', e.target.value)}
                    placeholder="留空则自动生成"
                  />
                </label>
                {error && (
                  <p id="add-student-error" role="alert" className="text-xs text-rose-500">
                    {error}
                  </p>
                )}
              </div>
            </DialogBody>

            <DialogFooter>
              <button
                type="button"
                className="aiup-btn aiup-btn-secondary"
                onClick={() => setMode('number')}
                disabled={saving}
              >
                返回
              </button>
              <button type="submit" className="aiup-btn aiup-btn-primary" disabled={saving}>
                {saving ? '创建中…' : '新建并加入班级'}
              </button>
            </DialogFooter>
          </form>
        )}
      </AccessibleDialog>
    </>
  );
}
