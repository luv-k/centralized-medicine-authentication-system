import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { VerifyResponse, VerifyStatus } from '../api/types';
import { t } from '../strings';
import { ResultView } from './ResultView';

const product = {
  serial: 'S-1',
  batch_no: 'B7',
  manufactured_on: '2026-01-05',
  expires_on: '2028-01-04',
  colour: 'Red',
  manufacturer_name: 'Acme Pharma',
  manufacturer_license_no: 'LIC-99',
};

function make(status: VerifyStatus, over: Partial<VerifyResponse> = {}): VerifyResponse {
  return {
    valid: status === 'genuine',
    status,
    message: 'server text that the app does not show',
    product: status === 'unknown' ? null : product,
    scan_count: status === 'unknown' ? 0 : 3,
    first_scanned_at: status === 'unknown' ? null : '2026-11-28T08:15:01Z',
    ...over,
  };
}

it.each(['genuine', 'expired', 'suspicious', 'unknown'] as const)('shows the %s result', (status) => {
  render(<ResultView result={make(status)} />);

  expect(screen.getByRole('heading', { level: 1, name: t.result[status].title })).toBeInTheDocument();
  expect(screen.getByText(t.result[status].summary)).toBeInTheDocument();

  if (status === 'unknown') {
    expect(screen.getByRole('heading', { level: 2, name: t.result.nextStepsTitle })).toBeInTheDocument();
    expect(screen.queryByText('Acme Pharma')).not.toBeInTheDocument();
  } else {
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
    expect(screen.getByText('Acme Pharma')).toBeInTheDocument();
    expect(screen.getByText('LIC-99')).toBeInTheDocument();
    expect(screen.getByText('B7')).toBeInTheDocument();
    expect(screen.getByText(/2028/)).toBeInTheDocument();
  }
});

it('renders server text as plain text, never as HTML', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const { container } = render(
    <ResultView result={make('genuine', { product: { ...product, manufacturer_name: evil } })} />,
  );
  expect(screen.getByText(evil)).toBeInTheDocument();
  expect(container.querySelector('img')).toBeNull();
});

it('moves focus to the verdict heading so it is announced', () => {
  render(<ResultView result={make('genuine')} />);
  expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
});