import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { endSession, startSession } from '../../admin/session';
import { saveBlob } from '../../lib/download';
import { t } from '../../strings';
import CreateBatch from './CreateBatch';

vi.mock('../../lib/download', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/download')>();
  return { ...actual, saveBlob: vi.fn() };
});

const f = t.admin.create;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function zipResponse(): Response {
  return new Response('zipdata', {
    status: 201,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="batch-7-NEW.zip"',
      'X-Batch-Id': '7',
      'X-Product-Count': '3',
    },
  });
}

function setField(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fillValidForm() {
  setField(f.fields.manufacturer_name, 'Acme');
  setField(f.fields.manufacturer_license_no, 'L-1');
  setField(f.fields.batch_no, 'NEW');
  setField(f.fields.quantity, '3');
  setField(f.fields.manufactured_on, '2026-11-01');
  setField(f.fields.expires_on, '2028-11-01');
}

const submit = () => screen.getByRole('button', { name: f.submit });

function renderPage() {
  return render(
    <MemoryRouter>
      <CreateBatch />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', 'http://api.test');
  sessionStorage.clear();
  startSession('test-key');
  vi.mocked(saveBlob).mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  sessionStorage.clear();
  endSession('signed_out');
});

it('shows field errors and does not call the server for an invalid form', () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  renderPage();

  fireEvent.click(submit());

  expect(screen.getAllByText(f.errors.required).length).toBeGreaterThanOrEqual(5);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('creates the batch, downloads the ZIP and shows a summary', async () => {
  const bodies: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, init: RequestInit) => {
      bodies.push(init.body as string);
      return Promise.resolve(zipResponse());
    }),
  );
  renderPage();
  fillValidForm();
  fireEvent.click(submit());

  expect(await screen.findByText(f.successTitle)).toBeInTheDocument();
  expect(saveBlob).toHaveBeenCalledWith(expect.anything(), 'batch-7-NEW.zip');
  expect(screen.getByText('batch-7-NEW.zip')).toBeInTheDocument();
  expect(screen.getByText('7')).toBeInTheDocument();
  expect(screen.getByText('3')).toBeInTheDocument();
  expect(JSON.parse(bodies[0])).toEqual({
    manufacturer_name: 'Acme',
    manufacturer_license_no: 'L-1',
    batch_no: 'NEW',
    manufactured_on: '2026-11-01',
    expires_on: '2028-11-01',
    quantity: 3,
  });
});

it('"Create another" keeps the manufacturer fields and clears the rest', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(zipResponse())));
  renderPage();
  fillValidForm();
  fireEvent.click(submit());
  await screen.findByText(f.successTitle);

  fireEvent.click(screen.getByRole('button', { name: f.createAnother }));

  expect(screen.getByLabelText(f.fields.manufacturer_name)).toHaveValue('Acme');
  expect(screen.getByLabelText(f.fields.manufacturer_license_no)).toHaveValue('L-1');
  expect(screen.getByLabelText(f.fields.batch_no)).toHaveValue('');
  expect(screen.getByLabelText(f.fields.quantity)).toHaveValue('');
});

it('shows a clear message when the batch number already exists', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(json({ detail: "Batch 'NEW' already exists for this manufacturer." }, 409))),
  );
  renderPage();
  fillValidForm();
  fireEvent.click(submit());

  expect(await screen.findByText(f.conflict)).toBeInTheDocument();
  expect(saveBlob).not.toHaveBeenCalled();
});

it('shows the server field errors for a 422', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(
        json({ detail: [{ loc: ['body', 'quantity'], msg: 'Input should be less than or equal to 5000', type: 'x' }] }, 422),
      ),
    ),
  );
  renderPage();
  fillValidForm();
  fireEvent.click(submit());

  expect(await screen.findByText('Input should be less than or equal to 5000')).toBeInTheDocument();
});

it('ignores a second submit while the first one is still running', async () => {
  let release: (r: Response) => void = () => {};
  const pending = new Promise<Response>((resolve) => {
    release = resolve;
  });
  const fetchMock = vi.fn(() => pending);
  vi.stubGlobal('fetch', fetchMock);
  renderPage();
  fillValidForm();

  fireEvent.click(submit());
  fireEvent.submit(submit().closest('form') as HTMLFormElement);

  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(screen.getByText(f.workingNote)).toBeInTheDocument();

  release(zipResponse());
  expect(await screen.findByText(f.successTitle)).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});