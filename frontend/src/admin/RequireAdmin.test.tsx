import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it } from 'vitest';
import RequireAdmin from './RequireAdmin';
import { endSession, startSession } from './session';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin" element={<p>sign in page</p>} />
        <Route element={<RequireAdmin />}>
          <Route path="/admin/batches" element={<p>secret page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  sessionStorage.clear();
  endSession('signed_out');
});

afterEach(() => {
  sessionStorage.clear();
  endSession('signed_out');
});

it('sends a visitor without a key to the sign-in page', () => {
  renderAt('/admin/batches');
  expect(screen.getByText('sign in page')).toBeInTheDocument();
  expect(screen.queryByText('secret page')).not.toBeInTheDocument();
});

it('lets a signed-in admin through', () => {
  startSession('some-key');
  renderAt('/admin/batches');
  expect(screen.getByText('secret page')).toBeInTheDocument();
});

it('sends the admin back to sign-in as soon as the session ends', async () => {
  startSession('some-key');
  renderAt('/admin/batches');
  expect(screen.getByText('secret page')).toBeInTheDocument();

  act(() => endSession('signed_out'));

  expect(await screen.findByText('sign in page')).toBeInTheDocument();
  expect(screen.queryByText('secret page')).not.toBeInTheDocument();
});