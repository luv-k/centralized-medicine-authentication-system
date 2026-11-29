import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { VerifyResponse, VerifyStatus } from '../api/types';
import { formatDate, formatDateTime } from '../lib/format';
import { t } from '../strings';

// One look per status: colour AND icon shape AND words (never colour alone).
const looks: Record<VerifyStatus, { box: string; icon: string; title: string }> = {
  genuine: { box: 'border-ok-600 bg-ok-50', icon: 'text-ok-700', title: 'text-ok-800' },
  expired: { box: 'border-warn-600 bg-warn-50', icon: 'text-warn-800', title: 'text-warn-800' },
  suspicious: { box: 'border-caution-600 bg-caution-50', icon: 'text-caution-700', title: 'text-caution-800' },
  unknown: { box: 'border-danger-600 bg-danger-50', icon: 'text-danger-700', title: 'text-danger-800' },
};

function StatusIcon({ status, className }: { status: VerifyStatus; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {status === 'genuine' && (
        <>
          <circle cx="12" cy="12" r="10" />
          <path d="m8 12 3 3 5-6" />
        </>
      )}
      {status === 'expired' && (
        <>
          <circle cx="12" cy="12" r="10" />
          <path d="M12 7v5l3 2" />
        </>
      )}
      {status === 'suspicious' && (
        <>
          <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
          <path d="M12 9v4M12 17h.01" />
        </>
      )}
      {status === 'unknown' && (
        <>
          <path d="M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9z" />
          <path d="m15 9-6 6M9 9l6 6" />
        </>
      )}
    </svg>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
      <dt className="text-sm font-medium text-slate-700 sm:w-44 sm:shrink-0">{label}</dt>
      <dd className="min-w-0 break-words text-base font-semibold text-slate-900">{children}</dd>
    </div>
  );
}

/** Shows the verdict. Everything from the server is rendered as plain text. */
export function ResultView({ result }: { result: VerifyResponse }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus(); // so screen readers read the verdict first
  }, []);

  const { status, product } = result;
  const look = looks[status];
  const text = t.result[status];
  const f = t.result.fields;

  return (
    <section className={`rounded-2xl border-2 p-5 sm:p-6 ${look.box}`}>
      <div className="flex items-center gap-4">
        <StatusIcon status={status} className={`size-14 shrink-0 ${look.icon}`} />
        <div className="min-w-0">
          <h1 ref={headingRef} tabIndex={-1} className={`text-3xl font-bold outline-none ${look.title}`}>
            {text.title}
          </h1>
        </div>
      </div>
      <p className="mt-3 text-lg text-slate-900">{text.summary}</p>

      {status === 'unknown' && (
        <div className="mt-5">
          <h2 className={`text-lg font-semibold ${look.title}`}>{t.result.nextStepsTitle}</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-base text-slate-900">
            {t.result.nextSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      )}

      {product && (
        <dl className="mt-5 space-y-3 rounded-xl bg-white/70 p-4">
          <Row label={f.manufacturer}>{product.manufacturer_name}</Row>
          <Row label={f.license}>{product.manufacturer_license_no}</Row>
          <Row label={f.batch}>{product.batch_no}</Row>
          <Row label={f.manufactured}>{formatDate(product.manufactured_on)}</Row>
          <Row label={f.expires}>{formatDate(product.expires_on)}</Row>
          {product.colour && <Row label={f.colour}>{product.colour}</Row>}
          <Row label={f.serial}>{product.serial}</Row>
          {result.first_scanned_at && <Row label={f.firstVerified}>{formatDateTime(result.first_scanned_at)}</Row>}
          <Row label={f.timesScanned}>{result.scan_count}</Row>
        </dl>
      )}
    </section>
  );
}