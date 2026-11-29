import { useEffect, useRef, useState } from 'react';
import { asApiError, downloadBatchQr, listBatches } from '../../api/admin';
import type { BatchItem, BatchListResponse } from '../../api/types';
import type { Load } from '../../admin/load';
import { ButtonLink } from '../../admin/ButtonLink';
import { Alert, Badge, Button, Card, Spinner } from '../../components/ui';
import { saveBlob } from '../../lib/download';
import { formatDate, formatDateTime, formatNumber } from '../../lib/format';
import { t } from '../../strings';

const PAGE_SIZE = 20;

function SuspiciousCount({ count }: { count: number }) {
  if (count === 0) return <>0</>;
  return (
    <Badge tone="danger">
      {formatNumber(count)}
      <span className="sr-only"> {t.admin.batches.suspiciousSr}</span>
    </Badge>
  );
}

export default function Batches() {
  const [state, setState] = useState<Load<BatchListResponse>>({ kind: 'loading' });
  const [offset, setOffset] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const downloading = useRef(false);

  useEffect(() => {
    let cancelled = false;
    listBatches(PAGE_SIZE, offset).then(
      (data) => {
        if (!cancelled) setState({ kind: 'ready', data });
      },
      (e: unknown) => {
        if (!cancelled) setState({ kind: 'error', error: asApiError(e) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [offset, reloadKey]);

  function goTo(next: number) {
    setState({ kind: 'loading' });
    setOffset(next);
  }

  function reload() {
    setState({ kind: 'loading' });
    setReloadKey((k) => k + 1);
  }

  async function download(batch: BatchItem) {
    if (downloading.current) return; // one ZIP at a time
    downloading.current = true;
    setDownloadingId(batch.id);
    setDownloadError(null);
    try {
      const file = await downloadBatchQr(batch.id);
      saveBlob(file.blob, file.filename);
    } catch (e) {
      setDownloadError(asApiError(e).message);
    } finally {
      downloading.current = false;
      setDownloadingId(null);
    }
  }

  const c = t.admin.batches.cols;

  function downloadButton(batch: BatchItem) {
    return (
      <Button
        variant="secondary"
        onClick={() => void download(batch)}
        loading={downloadingId === batch.id}
        disabled={downloadingId !== null}
      >
        {downloadingId === batch.id ? t.admin.batches.preparing : t.admin.batches.downloadAgain}
      </Button>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold text-slate-900">{t.admin.batches.title}</h1>
        <ButtonLink to="/admin/batches/new" variant="primary">
          {t.admin.nav.create}
        </ButtonLink>
      </div>

      {downloadError && <Alert tone="danger">{downloadError}</Alert>}
      {state.kind === 'loading' && <Spinner />}
      {state.kind === 'error' && (
        <div className="space-y-3">
          <Alert tone="danger" title={t.admin.batches.loadFailed}>
            {state.error.message}
          </Alert>
          <Button variant="secondary" onClick={reload}>
            {t.common.retry}
          </Button>
        </div>
      )}

      {state.kind === 'ready' && state.data.items.length === 0 && (
        <Card className="space-y-3">
          <p className="text-lg text-slate-900">{t.admin.batches.empty}</p>
          <ButtonLink to="/admin/batches/new" variant="primary">
            {t.admin.batches.createFirst}
          </ButtonLink>
        </Card>
      )}

      {state.kind === 'ready' && state.data.items.length > 0 && (
        <>
          {/* Desktop: table */}
          <Card className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-base">
              <thead>
                <tr className="border-b border-slate-300 text-sm text-slate-700">
                  <th scope="col" className="py-2 pr-3 font-semibold">{c.batch}</th>
                  <th scope="col" className="px-3 py-2 font-semibold">{c.manufacturer}</th>
                  <th scope="col" className="px-3 py-2 font-semibold">{c.manufactured}</th>
                  <th scope="col" className="px-3 py-2 font-semibold">{c.expires}</th>
                  <th scope="col" className="px-3 py-2 font-semibold">{c.colour}</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">{c.packs}</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">{c.scanned}</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">{c.suspicious}</th>
                  <th scope="col" className="py-2 pl-3 font-semibold">{c.actions}</th>
                </tr>
              </thead>
              <tbody>
                {state.data.items.map((b) => (
                  <tr key={b.id} className="border-b border-slate-200 align-top">
                    <th scope="row" className="py-3 pr-3 font-semibold text-slate-900">{b.batch_no}</th>
                    <td className="px-3 py-3 text-slate-900">
                      {b.manufacturer_name}
                      <span className="block text-sm text-slate-700">{b.manufacturer_license_no}</span>
                    </td>
                    <td className="px-3 py-3 text-slate-900">{formatDate(b.manufactured_on)}</td>
                    <td className="px-3 py-3 text-slate-900">{formatDate(b.expires_on)}</td>
                    <td className="px-3 py-3 text-slate-900">{b.colour ?? '–'}</td>
                    <td className="px-3 py-3 text-right text-slate-900">{formatNumber(b.product_count)}</td>
                    <td className="px-3 py-3 text-right text-slate-900">{formatNumber(b.scanned_count)}</td>
                    <td className="px-3 py-3 text-right text-slate-900"><SuspiciousCount count={b.suspicious_count} /></td>
                    <td className="py-3 pl-3">{downloadButton(b)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {/* Phone: cards */}
          <ul className="space-y-4 md:hidden">
            {state.data.items.map((b) => (
              <li key={b.id}>
                <Card className="space-y-3">
                  <div>
                    <p className="text-xl font-bold text-slate-900">
                      {c.batch} {b.batch_no}
                    </p>
                    <p className="text-base text-slate-900">{b.manufacturer_name}</p>
                    <p className="text-sm text-slate-700">{b.manufacturer_license_no}</p>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-base">
                    <div><dt className="text-sm text-slate-700">{c.manufactured}</dt><dd className="font-semibold text-slate-900">{formatDate(b.manufactured_on)}</dd></div>
                    <div><dt className="text-sm text-slate-700">{c.expires}</dt><dd className="font-semibold text-slate-900">{formatDate(b.expires_on)}</dd></div>
                    <div><dt className="text-sm text-slate-700">{c.colour}</dt><dd className="font-semibold text-slate-900">{b.colour ?? '–'}</dd></div>
                    <div><dt className="text-sm text-slate-700">{t.admin.batches.created}</dt><dd className="font-semibold text-slate-900">{formatDateTime(b.created_at)}</dd></div>
                    <div><dt className="text-sm text-slate-700">{c.packs}</dt><dd className="font-semibold text-slate-900">{formatNumber(b.product_count)}</dd></div>
                    <div><dt className="text-sm text-slate-700">{c.scanned}</dt><dd className="font-semibold text-slate-900">{formatNumber(b.scanned_count)}</dd></div>
                    <div><dt className="text-sm text-slate-700">{c.suspicious}</dt><dd className="font-semibold text-slate-900"><SuspiciousCount count={b.suspicious_count} /></dd></div>
                  </dl>
                  {downloadButton(b)}
                </Card>
              </li>
            ))}
          </ul>

          <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-base text-slate-700">
              {t.admin.batches.showing(
                state.data.offset + 1,
                state.data.offset + state.data.items.length,
                state.data.total,
              )}
            </p>
            <div className="flex gap-3">
              <Button variant="secondary" disabled={offset === 0} onClick={() => goTo(Math.max(0, offset - PAGE_SIZE))}>
                {t.admin.batches.previous}
              </Button>
              <Button
                variant="secondary"
                disabled={offset + state.data.items.length >= state.data.total}
                onClick={() => goTo(offset + PAGE_SIZE)}
              >
                {t.admin.batches.next}
              </Button>
            </div>
          </nav>
        </>
      )}
    </div>
  );
}