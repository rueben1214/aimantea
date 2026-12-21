import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AssignResourceDialog from '../AssignResourceDialog';
import { AppDataProvider } from '../../../../context/AppDataContext';
import { ccApi } from '../../api';

vi.mock('../../api', () => ({
  ccApi: {
    get: vi.fn(),
    post: vi.fn().mockResolvedValue({}),
    del: vi.fn(),
  },
}));

const mockedGet = vi.mocked(ccApi.get);
const mockedPost = vi.mocked(ccApi.post);

function renderDialog() {
  const onClose = vi.fn();
  const onAssigned = vi.fn();
  const value = {
    classes: [{ id: 'class-1', name: '三年级(1)班', student_count: 8 }],
    fetchClasses: vi.fn().mockResolvedValue(undefined),
  };

  render(
    <AppDataProvider value={value as any}>
      <AssignResourceDialog open onClose={onClose} onAssigned={onAssigned} />
    </AppDataProvider>,
  );

  return { onClose, onAssigned };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AssignResourceDialog multi-resource push', () => {
  it('pushes multiple selected courses to one class', async () => {
    mockedGet.mockImplementation(async (url: string) => {
      if (url.includes('/teacher/courses')) {
        return {
          courses: [
            { id: 'course-1', title: '课程 A', status: 'published', lesson_count: 2 },
            { id: 'course-2', title: '课程 B', status: 'published', lesson_count: 4 },
          ],
        };
      }
      if (url.includes('/teacher/assignments')) return { assignments: [] };
      return {};
    });

    const { onAssigned } = renderDialog();

    fireEvent.click(await screen.findByRole('button', { name: /课程 A/ }));
    fireEvent.click(screen.getByRole('button', { name: /课程 B/ }));
    fireEvent.click(screen.getByRole('button', { name: /下一步：选择班级（已选 2 项）/ }));

    expect(await screen.findByText('已选择 2 个课程/案例')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /三年级\(1\)班/ }));
    fireEvent.click(screen.getByRole('button', { name: /确认推送（2 项）/ }));

    await waitFor(() => {
      expect(mockedPost).toHaveBeenCalledTimes(2);
    });

    expect(mockedPost).toHaveBeenCalledWith('/teacher/assignments', {
      resourceType: 'course',
      resourceId: 'course-1',
      classId: 'class-1',
    });
    expect(mockedPost).toHaveBeenCalledWith('/teacher/assignments', {
      resourceType: 'course',
      resourceId: 'course-2',
      classId: 'class-1',
    });
    expect(onAssigned).toHaveBeenCalledWith(2);
  });

  it('skips resource-class pairs that are already assigned', async () => {
    mockedGet.mockImplementation(async (url: string) => {
      if (url.includes('/teacher/courses')) {
        return {
          courses: [
            { id: 'course-1', title: '课程 A', status: 'published' },
            { id: 'course-2', title: '课程 B', status: 'published' },
          ],
        };
      }
      if (url.includes('resourceId=course-1')) {
        return { assignments: [{ class_id: 'class-1' }] };
      }
      return { assignments: [] };
    });

    renderDialog();

    fireEvent.click(await screen.findByRole('button', { name: /课程 A/ }));
    fireEvent.click(screen.getByRole('button', { name: /课程 B/ }));
    fireEvent.click(screen.getByRole('button', { name: /下一步：选择班级（已选 2 项）/ }));

    expect(await screen.findByText(/已推送\s*1\/2\s*项/)).toBeTruthy();

    const classButton = screen.getByRole('button', { name: /三年级\(1\)班/ });
    fireEvent.click(classButton);
    fireEvent.click(screen.getByRole('button', { name: /确认推送（1 项）/ }));

    await waitFor(() => {
      expect(mockedPost).toHaveBeenCalledTimes(1);
    });
    expect(mockedPost).toHaveBeenCalledWith('/teacher/assignments', {
      resourceType: 'course',
      resourceId: 'course-2',
      classId: 'class-1',
    });
  });
});
