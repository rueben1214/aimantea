import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import TeacherAssignmentsPanel from '../TeacherAssignmentsPanel';

const getAssignments = vi.fn();

vi.mock('../../api', () => ({
  ccApi: {
    get: (...args: unknown[]) => getAssignments(...args),
    del: vi.fn(),
  },
}));

vi.mock('../TeacherPreview', () => ({
  default: () => <div data-testid="teacher-preview" />,
}));

const assignments = [
  {
    id: 'a1',
    resource_type: 'course',
    resource_id: 'r1',
    resource_title: 'test1',
    class_id: 'c1',
    class_name: '一班',
    student_count: 8,
    created_at: '2026-12-18T10:00:00.000Z',
  },
  {
    id: 'a2',
    resource_type: 'course',
    resource_id: 'r2',
    resource_title: '111',
    class_id: 'c2',
    class_name: '二班',
    student_count: 2,
    created_at: '2026-12-18T09:00:00.000Z',
  },
  {
    id: 'a3',
    resource_type: 'case',
    resource_id: 'r3',
    resource_title: '案例A',
    class_id: 'c1',
    class_name: '一班',
    student_count: 8,
    created_at: '2026-12-18T08:00:00.000Z',
  },
];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('TeacherAssignmentsPanel filters', () => {
  it('filters assignments by class and course', async () => {
    getAssignments.mockResolvedValue({ assignments });
    render(<TeacherAssignmentsPanel />);

    const classSelect = await screen.findByLabelText('按班级筛选');
    const courseSelect = screen.getByLabelText('按课程筛选');

    await waitFor(() => {
      const tbody = document.querySelector('.cc-push-table tbody');
      expect(tbody?.querySelectorAll('tr')).toHaveLength(3);
    });

    fireEvent.change(classSelect, { target: { value: 'c1' } });

    let tbody = document.querySelector<HTMLTableSectionElement>('.cc-push-table tbody')!;
    await waitFor(() => {
      expect(within(tbody).getAllByRole('row')).toHaveLength(2);
    });
    expect(within(tbody).getByText('test1')).toBeTruthy();
    expect(within(tbody).getByText('案例A')).toBeTruthy();
    expect(within(tbody).queryByText('111')).toBeNull();

    fireEvent.change(courseSelect, { target: { value: 'case:r3' } });

    tbody = document.querySelector<HTMLTableSectionElement>('.cc-push-table tbody')!;
    await waitFor(() => {
      expect(within(tbody).getAllByRole('row')).toHaveLength(1);
    });
    expect(within(tbody).getByText('案例A')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /清除筛选/ }));

    await waitFor(() => {
      expect(document.querySelector('.cc-push-table tbody')?.querySelectorAll('tr')).toHaveLength(3);
    });
  });
});
