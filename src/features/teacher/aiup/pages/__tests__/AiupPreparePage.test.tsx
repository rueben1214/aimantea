import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AiupPreparePage } from '../AiupPreparePage';
import { AppDataProvider } from '../../../../../context/AppDataContext';

const getAssignments = vi.fn();

vi.mock('../../../../course-center/api', () => ({
  ccApi: {
    get: (...args: unknown[]) => getAssignments(...args),
    post: vi.fn(),
    del: vi.fn(),
  },
}));

vi.mock('../../../../course-center/teacher/AssignResourceDialog', () => ({
  default: () => null,
}));

vi.mock('../../../../course-center/teacher/TeacherPreview', () => ({
  default: ({ kind, id }: { kind: 'course' | 'case'; id: string }) => (
    <div data-testid="teacher-preview" data-kind={kind} data-id={id} />
  ),
}));

vi.mock('../TeachingWorkspace', () => ({
  TeachingWorkspace: ({ assignmentId }: { assignmentId: string }) => (
    <div data-testid="teaching-workspace" data-assignment-id={assignmentId} />
  ),
}));

function renderPage() {
  return render(
    <AppDataProvider
      value={{
        classes: [],
        addToast: vi.fn(),
        setTeacherTab: vi.fn(),
      } as any}
    >
      <AiupPreparePage />
    </AppDataProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AiupPreparePage', () => {
  it('opens the student preview for the selected resource', async () => {
    getAssignments.mockResolvedValue({
      assignments: [
        {
          id: 'a1',
          resource_type: 'course',
          resource_id: 'course-1',
          resource_title: 'test1',
          class_id: 'c1',
          class_name: '一班',
          student_count: 8,
          item_count: 4,
          resource_status: 'published',
          created_at: '2026-12-18T10:00:00.000Z',
        },
      ],
    });

    renderPage();

    const button = await screen.findByRole('button', { name: '查看课程内容' });
    fireEvent.click(button);

    await waitFor(() => {
      const preview = screen.getByTestId('teacher-preview');
      expect(preview.dataset.kind).toBe('course');
      expect(preview.dataset.id).toBe('course-1');
    });
  });

  it('opens class teaching drawer and starts a class session', async () => {
    getAssignments.mockResolvedValue({
      assignments: [
        {
          id: 'a-teach',
          resource_type: 'course',
          resource_id: 'course-1',
          resource_title: '111',
          class_id: 'c1',
          class_name: '222班',
          student_count: 12,
          item_count: 3,
          resource_status: 'published',
          teaching_current_order: 2,
          teaching_completed_orders: '[1]',
          teaching_status: 'in_progress',
          created_at: '2026-12-23T10:00:00.000Z',
        },
      ],
    });

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: '按班上课' }));

    expect((await screen.findAllByText('222班')).length).toBeGreaterThan(0);
    expect(screen.getByText(/当前第 2 \/ 3 课时/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /继续授课|开始上课/ }));

    await waitFor(() => {
      const workspace = screen.getByTestId('teaching-workspace');
      expect(workspace.dataset.assignmentId).toBe('a-teach');
    });
  });
});
