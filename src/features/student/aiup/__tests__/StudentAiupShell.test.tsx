import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { StudentAiupShell } from '../StudentAiupShell';

vi.mock('../../../../context/AppDataContext', () => ({
  useAppData: () => ({
    session: { name: '张三', username: '20260101', studentId: 'stu_1' },
    handleLogout: vi.fn(),
    setProfileOpen: vi.fn(),
  }),
}));

vi.mock('../../StudentMyClasses', () => ({
  default: ({ embedded }: { embedded?: boolean }) => (
    <div data-testid="student-classes" data-embedded={embedded ? 'true' : 'false'}>
      我的班级内容
    </div>
  ),
}));

vi.mock('../../../course-center/student/StudentLearnCenter', () => ({
  default: ({ embedded }: { embedded?: boolean }) => (
    <div data-testid="student-resources" data-embedded={embedded ? 'true' : 'false'}>
      课程资源内容
    </div>
  ),
}));

vi.mock('../../../assessment/student/StudentAssessmentsView', () => ({
  StudentAssessmentsView: () => <div data-testid="student-assessments">测评内容</div>,
}));

vi.mock('../StudentAnalyticsPage', () => ({
  StudentAnalyticsPage: () => <div data-testid="student-analytics">学情内容</div>,
}));

vi.mock('../StudentPlaceholderPages', () => ({
  StudentLabPlaceholderPage: () => <div data-testid="student-lab">实训占位</div>,
  StudentPointsPlaceholderPage: () => <div data-testid="student-points">积分占位</div>,
}));

describe('StudentAiupShell', () => {
  beforeEach(() => {
    window.location.hash = '';
  });

  afterEach(() => {
    cleanup();
  });

  it('按固定顺序渲染六个学生导航，并默认展示我的班级', () => {
    render(<StudentAiupShell />);

    const nav = screen.getByRole('navigation', { name: '学生主导航' });
    const labels = within(nav)
      .getAllByRole('button')
      .filter((node) => node.classList.contains('aiup-nav-item'))
      .map((node) => node.getAttribute('aria-label'));

    expect(labels).toEqual(['我的班级', '课程资源', '测评中心', '实训平台', '我的积分', '学情分析']);
    expect(screen.getByTestId('student-classes').getAttribute('data-embedded')).toBe('true');
  });

  it('点击导航切换到对应学生页面', () => {
    render(<StudentAiupShell />);
    const nav = screen.getByRole('navigation', { name: '学生主导航' });

    fireEvent.click(within(nav).getByRole('button', { name: '测评中心' }));
    expect(screen.getByTestId('student-assessments')).toBeTruthy();
    expect(window.location.hash).toBe('#/student/assessments');

    fireEvent.click(within(nav).getByRole('button', { name: '学情分析' }));
    expect(screen.getByTestId('student-analytics')).toBeTruthy();
    expect(window.location.hash).toBe('#/student/analytics');

    fireEvent.click(within(nav).getByRole('button', { name: '实训平台' }));
    expect(screen.getByTestId('student-lab')).toBeTruthy();

    fireEvent.click(within(nav).getByRole('button', { name: '我的积分' }));
    expect(screen.getByTestId('student-points')).toBeTruthy();

    fireEvent.click(within(nav).getByRole('button', { name: '课程资源' }));
    expect(screen.getByTestId('student-resources').getAttribute('data-embedded')).toBe('true');
  });
});
