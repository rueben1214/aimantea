import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { ManualImportButton } from '../ManualImportButton';
import { downloadCSVTemplate } from '../../../../services/bulkImportService';

vi.mock('../../../../services/bulkImportService', () => ({
  downloadCSVTemplate: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function makeProps(overrides: Partial<ReturnType<typeof baseProps>> = {}) {
  const base = baseProps();
  return { ...base, ...overrides };
}

function baseProps() {
  return {
    lang: 'zh' as 'zh' | 'en',
    onImportFile: vi.fn().mockResolvedValue({ success: true, message: '导入完成' }),
  };
}

describe('ManualImportButton', () => {
  it('renders the zh label when lang is zh', () => {
    render(<ManualImportButton {...makeProps()} />);
    expect(screen.getByText('手动导入数据')).toBeTruthy();
  });

  it('renders the en label when lang is en', () => {
    render(<ManualImportButton {...makeProps({ lang: 'en' })} />);
    expect(screen.getByText('Manual Import')).toBeTruthy();
  });

  it('opens the system file picker when main button is clicked', () => {
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    render(<ManualImportButton {...makeProps()} />);

    fireEvent.click(screen.getByRole('button', { name: '手动导入数据' }));

    expect(clickSpy).toHaveBeenCalledTimes(1);
    clickSpy.mockRestore();
  });

  it('imports the selected file and alerts the result', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const onImportFile = vi.fn().mockResolvedValue({ success: true, message: '导入完成' });
    const { container } = render(<ManualImportButton {...makeProps({ onImportFile })} />);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['班级名称,学生姓名\n一班,张三'], 'students.csv', { type: 'text/csv' });

    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(onImportFile).toHaveBeenCalledWith(file));
    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('导入完成'));
    alertSpy.mockRestore();
  });

  it('downloads the class template from the arrow menu', () => {
    render(<ManualImportButton {...makeProps()} />);

    expect(screen.queryByRole('menuitem', { name: '下载班级与学生模板' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '下载班级导入模板' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '下载班级与学生模板' }));

    expect(downloadCSVTemplate).toHaveBeenCalledWith('class', 'zh');
  });
});
