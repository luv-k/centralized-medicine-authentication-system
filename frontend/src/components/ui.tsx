import { useId } from 'react';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { t } from '../strings';

const cx = (...parts: Array<string | false | undefined>): string => parts.filter(Boolean).join(' ');

/* ---------- Spinner ---------- */

function SpinnerIcon({ className }: { className?: string }) {
  return (
    <svg className={cx('size-5 animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity=".25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function Spinner({ label = t.common.loading, className }: { label?: string; className?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2">
      <SpinnerIcon className={className} />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/* ---------- Button ---------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 disabled:bg-brand-600/60',
  secondary: 'border border-brand-600 bg-white text-brand-700 hover:bg-brand-50 disabled:opacity-60',
  ghost: 'text-brand-700 hover:bg-brand-50 disabled:opacity-60',
  danger: 'bg-danger-700 text-white hover:bg-danger-800 disabled:bg-danger-700/60',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
  fullWidth?: boolean;
}

export function Button({
  variant = 'primary',
  loading = false,
  fullWidth = false,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-base font-semibold transition-colors disabled:cursor-not-allowed',
        buttonVariants[variant],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading && <SpinnerIcon />}
      {children}
    </button>
  );
}

/* ---------- Card ---------- */

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6', className)}>
      {children}
    </div>
  );
}

/* ---------- Badge ---------- */

type BadgeTone = 'neutral' | 'ok' | 'warn' | 'caution' | 'danger';

const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-slate-800 ring-slate-400/40',
  ok: 'bg-ok-50 text-ok-800 ring-ok-600/30',
  warn: 'bg-warn-50 text-warn-800 ring-warn-600/30',
  caution: 'bg-caution-50 text-caution-800 ring-caution-600/30',
  danger: 'bg-danger-50 text-danger-800 ring-danger-600/30',
};

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ring-1 ring-inset',
        badgeTones[tone],
      )}
    >
      {children}
    </span>
  );
}

/* ---------- Input ---------- */

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}

export function Input({ label, hint, error, id, className, ...rest }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-base font-medium text-slate-900">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cx(
          'block min-h-11 w-full rounded-xl border bg-white px-4 py-2.5 text-base text-slate-900 placeholder:text-slate-500',
          error ? 'border-danger-600' : 'border-slate-400',
          className,
        )}
        {...rest}
      />
      {hint && (
        <p id={hintId} className="text-sm text-slate-600">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm font-semibold text-danger-700">
          {error}
        </p>
      )}
    </div>
  );
}

/* ---------- Alert ---------- */

type AlertTone = 'info' | 'success' | 'warning' | 'danger';

const alertStyles: Record<AlertTone, { box: string; icon: string; title: string }> = {
  info: { box: 'border-brand-600/40 bg-brand-50', icon: 'text-brand-700', title: 'text-brand-700' },
  success: { box: 'border-ok-600/40 bg-ok-50', icon: 'text-ok-700', title: 'text-ok-800' },
  warning: { box: 'border-warn-600/40 bg-warn-50', icon: 'text-warn-800', title: 'text-warn-800' },
  danger: { box: 'border-danger-600/40 bg-danger-50', icon: 'text-danger-700', title: 'text-danger-800' },
};

function AlertIcon({ tone, className }: { tone: AlertTone; className?: string }) {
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
      {tone === 'warning' ? (
        <>
          <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
          <path d="M12 9v4M12 17h.01" />
        </>
      ) : (
        <>
          <circle cx="12" cy="12" r="10" />
          {tone === 'info' && <path d="M12 16v-4M12 8h.01" />}
          {tone === 'success' && <path d="m8 12 3 3 5-6" />}
          {tone === 'danger' && <path d="m15 9-6 6M9 9l6 6" />}
        </>
      )}
    </svg>
  );
}

export function Alert({
  tone = 'info',
  title,
  children,
  className,
}: {
  tone?: AlertTone;
  title?: string;
  children?: ReactNode;
  className?: string;
}) {
  const style = alertStyles[tone];
  const role = tone === 'danger' || tone === 'warning' ? 'alert' : 'status';
  return (
    <div role={role} className={cx('flex gap-3 rounded-xl border p-4', style.box, className)}>
      <AlertIcon tone={tone} className={cx('mt-0.5 size-6 shrink-0', style.icon)} />
      <div className="min-w-0 break-words text-base text-slate-900">
        {title && <p className={cx('font-semibold', style.title)}>{title}</p>}
        {children && <div className={title ? 'mt-1' : undefined}>{children}</div>}
      </div>
    </div>
  );
}
