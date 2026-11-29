import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

const styles = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700',
  secondary: 'border border-brand-600 bg-white text-brand-700 hover:bg-brand-50',
} as const;

/** A link that looks like a Button. */
export function ButtonLink({
  to,
  children,
  variant = 'secondary',
}: {
  to: string;
  children: ReactNode;
  variant?: keyof typeof styles;
}) {
  return (
    <Link
      to={to}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl px-5 py-2.5 text-base font-semibold transition-colors ${styles[variant]}`}
    >
      {children}
    </Link>
  );
}