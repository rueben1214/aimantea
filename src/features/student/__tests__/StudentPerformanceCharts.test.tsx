import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import { StudentPerformanceCharts } from '../StudentPerformanceCharts';

afterEach(() => {
  cleanup();
});

describe('StudentPerformanceCharts', () => {
  it('renders without throwing', () => {
    const { container } = render(<StudentPerformanceCharts assignments={[{ id: 'a1' }]} lang="zh" />);
    expect(container.querySelector('div')).toBeTruthy();
  });

  it('can hide demo sample entry for self-service student analytics', () => {
    render(<StudentPerformanceCharts assignments={[]} lang="zh" allowSamplePreview={false} />);
    expect(screen.queryByRole('button', { name: /查看演示成长曲线/ })).toBeNull();
  });
});
