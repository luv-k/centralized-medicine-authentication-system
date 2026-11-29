import type { DailyScans } from '../api/types';
import { niceAxisMax, stackSegments } from '../lib/chart';
import { formatDayShort, formatNumber } from '../lib/format';
import { t } from '../strings';

const STATUSES = ['genuine', 'expired', 'suspicious', 'unknown'] as const;
type Status = (typeof STATUSES)[number];

const FILL: Record<Status, string> = {
  genuine: 'fill-ok-600',
  expired: 'fill-warn-600',
  suspicious: 'fill-caution-600',
  unknown: 'fill-danger-600',
};
const SWATCH: Record<Status, string> = {
  genuine: 'bg-ok-600',
  expired: 'bg-warn-600',
  suspicious: 'bg-caution-600',
  unknown: 'bg-danger-600',
};

const W = 400;
const H = 220;
const LEFT = 36;
const RIGHT = 8;
const TOP = 16;
const BOTTOM = 28;
const PLOT_W = W - LEFT - RIGHT;
const PLOT_H = H - TOP - BOTTOM;

const dayTotal = (d: DailyScans): number => d.genuine + d.expired + d.suspicious + d.unknown;

/** Stacked bars of scans per day by result, drawn as plain SVG. The legend and table repeat the data in words. */
export function StatusChart({ daily }: { daily: DailyScans[] }) {
  const labels = t.admin.dashboard.statuses;
  const grand = daily.reduce((sum, d) => sum + dayTotal(d), 0);
  const axisMax = niceAxisMax(Math.max(0, ...daily.map(dayTotal)));
  const slot = PLOT_W / Math.max(daily.length, 1);
  const barW = slot * 0.6;
  const baseY = TOP + PLOT_H;

  return (
    <div className="space-y-4">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.admin.dashboard.chartLabel(grand)} className="h-auto w-full">
        {[0, 1, 2, 3, 4].map((i) => {
          const value = (axisMax / 4) * i;
          const y = baseY - (value / axisMax) * PLOT_H;
          return (
            <g key={i}>
              <line x1={LEFT} x2={W - RIGHT} y1={y} y2={y} className="stroke-slate-200" strokeWidth="1" />
              <text x={LEFT - 6} y={y + 4} textAnchor="end" fontSize="11" className="fill-slate-700">
                {formatNumber(value)}
              </text>
            </g>
          );
        })}
        {daily.map((d, index) => {
          const x = LEFT + index * slot + (slot - barW) / 2;
          const segments = stackSegments(d, STATUSES, axisMax, PLOT_H, baseY);
          const total = dayTotal(d);
          const topY = segments.length > 0 ? segments[segments.length - 1].y : baseY;
          return (
            <g key={d.date}>
              {segments.map((s) => (
                <rect key={s.key} x={x} y={s.y} width={barW} height={s.height} className={FILL[s.key]} />
              ))}
              {total > 0 && (
                <text x={x + barW / 2} y={topY - 4} textAnchor="middle" fontSize="11" className="fill-slate-900">
                  {formatNumber(total)}
                </text>
              )}
              <text x={x + barW / 2} y={H - 8} textAnchor="middle" fontSize="11" className="fill-slate-700">
                {formatDayShort(d.date)}
              </text>
            </g>
          );
        })}
      </svg>

      <ul className="flex flex-wrap gap-x-5 gap-y-2">
        {STATUSES.map((status) => (
          <li key={status} className="flex items-center gap-2 text-base text-slate-900">
            <span aria-hidden="true" className={`inline-block size-3.5 rounded-sm ${SWATCH[status]}`} />
            {labels[status]}
          </li>
        ))}
      </ul>

      <details>
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-base font-semibold text-brand-700">
          {t.admin.dashboard.viewTable}
        </summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead>
              <tr className="border-b border-slate-300 text-sm text-slate-700">
                <th scope="col" className="py-2 pr-4 font-semibold">{t.admin.dashboard.date}</th>
                {STATUSES.map((status) => (
                  <th key={status} scope="col" className="px-2 py-2 text-right font-semibold">{labels[status]}</th>
                ))}
                <th scope="col" className="py-2 pl-2 text-right font-semibold">{t.admin.dashboard.total}</th>
              </tr>
            </thead>
            <tbody>
              {daily.map((d) => (
                <tr key={d.date} className="border-b border-slate-200">
                  <th scope="row" className="py-2 pr-4 font-medium text-slate-900">{formatDayShort(d.date)}</th>
                  {STATUSES.map((status) => (
                    <td key={status} className="px-2 py-2 text-right text-slate-900">{formatNumber(d[status])}</td>
                  ))}
                  <td className="py-2 pl-2 text-right font-semibold text-slate-900">{formatNumber(dayTotal(d))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}