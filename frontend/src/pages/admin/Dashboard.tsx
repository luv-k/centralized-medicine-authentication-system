import { useEffect, useState } from 'react';
import { asApiError, fetchStats } from '../../api/admin';
import type { StatsResponse } from '../../api/types';
import type { Load } from '../../admin/load';
import { StatusChart } from '../../admin/StatusChart';
import { Alert, Button, Card, Spinner } from '../../components/ui';
import { formatDateTime, formatNumber } from '../../lib/format';
import { t } from '../../strings';

function DashboardContent({ stats }: { stats: StatsResponse }) {
  const d = t.admin.dashboard;
  const cards: Array<[string, number]> = [
    [d.totals.batches, stats.totals.batches],
    [d.totals.products, stats.totals.products],
    [d.totals.scannedProducts, stats.totals.scanned_products],
    [d.totals.scans, stats.totals.scans],
    [d.last24h, stats.scans_last_24h],
    [d.totals.manufacturers, stats.totals.manufacturers],
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(([label, value]) => (
          <Card key={label}>
            <p className="text-base font-medium text-slate-700">{label}</p>
            <p className="mt-1 text-3xl font-bold text-slate-900">{formatNumber(value)}</p>
          </Card>
        ))}
      </div>

      <Card className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">{d.chartTitle}</h2>
          <p className="text-sm text-slate-700">{d.chartNote}</p>
        </div>
        <StatusChart daily={stats.daily} />
      </Card>

      <Card className="space-y-4">
        <h2 className="text-xl font-semibold text-slate-900">{d.suspiciousTitle}</h2>
        {stats.recent_suspicious.length === 0 ? (
          <p className="text-base text-slate-700">{d.noSuspicious}</p>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-base">
                <thead>
                  <tr className="border-b border-slate-300 text-sm text-slate-700">
                    <th scope="col" className="py-2 pr-4 font-semibold">{d.cols.time}</th>
                    <th scope="col" className="px-4 py-2 font-semibold">{d.cols.batch}</th>
                    <th scope="col" className="px-4 py-2 font-semibold">{d.cols.serial}</th>
                    <th scope="col" className="py-2 pl-4 text-right font-semibold">{d.cols.scans}</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.recent_suspicious.map((s, i) => (
                    <tr key={`${s.serial}-${s.scanned_at}-${i}`} className="border-b border-slate-200">
                      <td className="py-2 pr-4 text-slate-900">{formatDateTime(s.scanned_at)}</td>
                      <td className="px-4 py-2 text-slate-900">{s.batch_no}</td>
                      <td className="break-all px-4 py-2 font-mono text-sm text-slate-900">{s.serial}</td>
                      <td className="py-2 pl-4 text-right font-semibold text-slate-900">{formatNumber(s.scan_count)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="space-y-3 md:hidden">
              {stats.recent_suspicious.map((s, i) => (
                <li key={`${s.serial}-${s.scanned_at}-${i}`} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-base font-semibold text-slate-900">{formatDateTime(s.scanned_at)}</p>
                  <p className="text-base text-slate-900">
                    {d.cols.batch}: {s.batch_no} · {d.cols.scans}: {formatNumber(s.scan_count)}
                  </p>
                  <p className="mt-1 break-all font-mono text-sm text-slate-700">{s.serial}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}

export default function Dashboard() {
  const [state, setState] = useState<Load<StatsResponse>>({ kind: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchStats().then(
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
  }, [reloadKey]);

  function reload() {
    setState({ kind: 'loading' });
    setReloadKey((k) => k + 1);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold text-slate-900">{t.admin.dashboard.title}</h1>
        <Button variant="secondary" onClick={reload} disabled={state.kind === 'loading'}>
          {t.admin.refresh}
        </Button>
      </div>
      {state.kind === 'loading' && <Spinner />}
      {state.kind === 'error' && (
        <Alert tone="danger" title={t.admin.dashboard.loadFailed}>
          {state.error.message}
        </Alert>
      )}
      {state.kind === 'ready' && <DashboardContent stats={state.data} />}
    </div>
  );
}