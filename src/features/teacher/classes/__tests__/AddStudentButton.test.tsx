import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AddStudentButton } from '../AddStudentButton';
import { AppDataProvider } from '../../../../context/AppDataContext';

function renderButton() {
  const fetchClassStudents = vi.fn().mockResolvedValue(undefined);
  const fetchStudents = vi.fn().mockResolvedValue(undefined);
  const addToast = vi.fn();

  render(
    <AppDataProvider value={{ addToast } as any}>
      <AddStudentButton
        classId="class-1"
        fetchClassStudents={fetchClassStudents}
        fetchStudents={fetchStudents}
      />
    </AppDataProvider>,
  );

  return { fetchClassStudents, fetchStudents, addToast };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('AddStudentButton', () => {
  it('adds an existing student by student number first', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe('/api/classes/class-1/students');
      expect(init?.method).toBe('POST');
      return new Response(
        JSON.stringify({
          success: true,
          status: 'enrolled_existing',
          student: { id: 'stu-1', name: '张三', student_number: '20260101' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const { fetchClassStudents, fetchStudents } = renderButton();

    fireEvent.click(screen.getByRole('button', { name: /添加学生/ }));

    expect(screen.getByLabelText('学号')).toBeTruthy();
    expect(screen.queryByLabelText('姓名 *')).toBeNull();

    fireEvent.change(screen.getByLabelText('学号'), { target: { value: '20260101' } });
    fireEvent.click(screen.getByRole('button', { name: '按学号加入' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
        studentId: '20260101',
      });
      expect(fetchStudents).toHaveBeenCalledWith();
      expect(fetchClassStudents).toHaveBeenCalledWith('class-1');
    });
  });

  it('switches to a separate create-student form', async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) =>
      new Response(
        JSON.stringify({
          success: true,
          results: [{ name: '新同学', status: 'created_and_enrolled' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderButton();

    fireEvent.click(screen.getByRole('button', { name: /添加学生/ }));
    fireEvent.click(screen.getByRole('button', { name: /新建学生/ }));

    expect(await screen.findByLabelText('姓名 *')).toBeTruthy();
    expect(screen.getByLabelText('学号')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('姓名 *'), { target: { value: '新同学' } });
    fireEvent.change(screen.getByLabelText('学号'), { target: { value: '20260199' } });
    fireEvent.click(screen.getByRole('button', { name: '新建并加入班级' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/classes/class-1/students/bulk-enroll',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    const requestInit = fetchMock.mock.calls[0][1] as RequestInit | undefined;
    const body = JSON.parse(String(requestInit?.body));
    expect(body.students[0]).toMatchObject({
      name: '新同学',
      student_number: '20260199',
    });
  });
});
