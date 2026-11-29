import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { DailyScans } from '../api/types';
import { StatusChart } from './StatusChart';

const days = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'];

function week(over: Partial<DailyScans> = {}): DailyScans[] {
  return days.map((date) => ({ date, genuine: 0, expired: 0, suspicious: 0, unknown: 0, ...over }));
}

it('draws one bar per day and repeats the numbers in a table', () => {
  const daily = week();
  daily[6] = { date: '2026-11-29', genuine: 3, expired: 1, suspicious: 2, unknown: 1 };
  const { container } = render(<StatusChart daily={daily} />);

  expect(screen.getByRole('img', { name: /7 days, 7 in total/ })).toBeInTheDocument();
  expect(container.querySelectorAll('svg rect')).toHaveLength(4); // four coloured segments, all on the last day
  expect(container.querySelectorAll('tbody tr')).toHaveLength(7);
  expect(screen.getAllByText('29 Nov')).toHaveLength(2); // axis label + table row
  for (const label of ['Genuine', 'Expired', 'Suspicious', 'Unknown']) {
    expect(screen.getAllByText(label).length).toBeGreaterThanOrEqual(2); // legend + table heading
  }
});

it('handles a week with no scans', () => {
  const { container } = render(<StatusChart daily={week()} />);
  expect(screen.getByRole('img', { name: /0 in total/ })).toBeInTheDocument();
  expect(container.querySelectorAll('svg rect')).toHaveLength(0);
});