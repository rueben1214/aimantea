import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ProfileModal } from '../ProfileModal';
import type { SessionType } from '../../types/app';

describe('ProfileModal AI Provider Isolation & Settings UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  const teacherSession: SessionType = {
    role: 'teacher',
    userId: 'teacher_1',
    name: 'Teacher One',
    subRole: 'teacher',
  };

  const studentSession: SessionType = {
    role: 'student',
    studentId: 'student_1',
    name: 'Student One',
  };

  it('does not display AI Provider tab for student session', () => {
    render(<ProfileModal open={true} session={studentSession} lang="zh" onClose={vi.fn()} onSaved={vi.fn()} />);

    expect(screen.getByText('个人资料')).toBeTruthy();
    expect(screen.queryByText('AI 模型设置')).toBeNull();
  });

  it('教师端也只显示个人资料内容，不显示 AI 模型设置页签', () => {
    render(<ProfileModal open={true} session={teacherSession} lang="zh" onClose={vi.fn()} onSaved={vi.fn()} />);

    expect(screen.getByRole('heading', { name: '个人资料' })).toBeTruthy();
    expect(screen.getByText('显示名称')).toBeTruthy();
    expect(screen.getByText('修改密码')).toBeTruthy();
    expect(screen.getByText('用户名（登录账号）')).toBeTruthy();
    expect(screen.getByText('角色')).toBeTruthy();
    expect(screen.queryByText('AI 模型设置')).toBeNull();
  });

  it('validates display name and change-password fields inline with accessible focus and toggles', () => {
    render(<ProfileModal open={true} session={studentSession} lang="zh" onClose={vi.fn()} onSaved={vi.fn()} />);

    const displayNameInput = document.getElementById('profile-display-name') as HTMLInputElement;
    expect(displayNameInput.getAttribute('autocomplete')).toBe('name');
    expect(displayNameInput.getAttribute('aria-invalid')).toBe('false');

    fireEvent.change(displayNameInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(displayNameInput.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(displayNameInput);
    expect(screen.getByText('显示名称不能为空')).toBeTruthy();

    // Open change-password form
    fireEvent.click(screen.getByRole('button', { name: '修改' }));
    const oldPwd = document.getElementById('profile-old-password') as HTMLInputElement;
    const newPwd = document.getElementById('profile-new-password') as HTMLInputElement;
    const confirmPwd = document.getElementById('profile-confirm-password') as HTMLInputElement;

    expect(newPwd.getAttribute('aria-describedby')).toBe('profile-new-password-hint');

    fireEvent.change(oldPwd, { target: { value: 'OldPass123' } });
    fireEvent.change(newPwd, { target: { value: 'NewPass123' } });
    fireEvent.change(confirmPwd, { target: { value: 'Mismatch123' } });
    fireEvent.click(screen.getByRole('button', { name: '提交' }));

    expect(confirmPwd.getAttribute('aria-invalid')).toBe('true');
    expect(confirmPwd.getAttribute('aria-describedby')).toBe('profile-confirm-password-error');
    expect(document.activeElement).toBe(confirmPwd);
  });
});
