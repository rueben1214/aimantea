import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AiupClassesPage } from '../AiupClassesPage';
import { AppDataProvider } from '../../../../../context/AppDataContext';
import { appStore } from '../../../../../store/appStore';

vi.mock('../../../classes/ClassesView', () => ({
  ClassesView: ({ scopedClassId }: { scopedClassId?: string | null }) => (
    <div data-testid="scoped-classes-view">{scopedClassId}</div>
  ),
}));

vi.mock('../../../classes/ManualImportButton', () => ({
  ManualImportButton: () => <button type="button">手动导入</button>,
}));

const getAssignments = vi.fn();

vi.mock('../../../../course-center/api', () => ({
  ccApi: {
    get: (...args: unknown[]) => getAssignments(...args),
  },
}));

function renderPage(
  assignments: unknown[] = [],
  options: { session?: Record<string, unknown>; classes?: Record<string, unknown>[] } = {},
) {
  getAssignments.mockResolvedValue({ assignments });
  const fetchClasses = vi.fn().mockResolvedValue(undefined);
  const setTeacherTab = vi.fn();
  const value = {
    lang: 'zh',
    session: options.session,
    classes: options.classes ?? [
      {
        id: 'c1',
        name: '三年级(1)班',
        student_count: 12,
        course_count: 3,
      },
    ],
    fetchClasses,
    setTeacherTab,
    addToast: vi.fn(),
    handleImportFile: vi.fn(),
  };

  return render(
    <AppDataProvider value={value as any}>
      <AiupClassesPage />
    </AppDataProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  appStore.setState({ teacherRouteLocate: null });
});

describe('AiupClassesPage class detail routing', () => {
  it('opens only the selected class workspace and returns to the card list', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /查看班级/ }));

    expect((await screen.findByTestId('scoped-classes-view')).textContent).toContain('c1');
    expect(screen.getByRole('heading', { name: '三年级(1)班' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /新建教学班/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /返回班级列表/ }));

    expect(screen.queryByTestId('scoped-classes-view')).toBeNull();
    expect(screen.getByRole('button', { name: /查看班级/ })).toBeTruthy();
  });

  it('shows unique assigned resource count on class cards instead of schedule course_count', async () => {
    renderPage([
      { id: 'a1', class_id: 'c1', resource_type: 'course', resource_id: 'r1' },
      { id: 'a2', class_id: 'c1', resource_type: 'case', resource_id: 'r2' },
      { id: 'a3', class_id: 'c1', resource_type: 'course', resource_id: 'r1' },
    ]);

    await waitFor(() => {
      expect(screen.getByText(/2 门在教课/)).toBeTruthy();
    });
    expect(screen.queryByText(/3 门在教课/)).toBeNull();
  });

  it('deletes the active class after explicit confirmation', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === '/api/classes/c1' && init?.method === 'DELETE') {
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /查看班级/ }));
    expect(await screen.findByRole('heading', { name: '三年级(1)班' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /删除班级/ }));
    expect(await screen.findByText(/确定删除班级/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '确认删除' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/classes/c1', { method: 'DELETE' });
    });
    expect(await screen.findByRole('button', { name: /查看班级/ })).toBeTruthy();
  });

  it('requires an owner teacher when an administrator creates a class', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/users') {
        return new Response(
          JSON.stringify([
            { id: 't1', username: 'teacher_wang', name: '王老师', role: 'teacher', status: 'active' },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url === '/api/classes' && init?.method === 'POST') {
        return new Response(JSON.stringify({ success: true, id: 'new-class' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPage([], {
      session: { subRole: 'administrator' },
      classes: [
        {
          id: 'c1',
          name: '三年级(1)班',
          student_count: 12,
          owner_name: '王老师',
          owner_username: 'teacher_wang',
        },
      ],
    });

    expect(await screen.findByText(/负责老师：王老师/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /新建教学班/ }));
    const ownerSelect = await screen.findByLabelText('负责老师');
    fireEvent.change(ownerSelect, { target: { value: 't1' } });
    fireEvent.change(screen.getByLabelText('班级名称'), { target: { value: '管理员新建班' } });
    fireEvent.click(screen.getByRole('button', { name: '创建班级' }));

    await waitFor(() => {
      const createCall = fetchMock.mock.calls.find(([url, init]) =>
        String(url) === '/api/classes' && (init as RequestInit)?.method === 'POST',
      );
      expect(createCall).toBeTruthy();
      expect(JSON.parse(String((createCall![1] as RequestInit).body))).toMatchObject({
        name: '管理员新建班',
        owner_user_id: 't1',
      });
    });
  });
});
