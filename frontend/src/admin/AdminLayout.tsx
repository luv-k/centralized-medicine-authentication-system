import { Link, NavLink, Outlet } from 'react-router-dom';
import { t } from '../strings';
import { endSession } from './session';
import { useAdminSession } from './useAdminSession';

const navClass = ({ isActive }: { isActive: boolean }): string =>
  `inline-flex min-h-11 items-center rounded-xl px-4 text-base font-semibold ${
    isActive ? 'bg-white text-brand-700' : 'text-white hover:bg-white/10'
  }`;

/** Wide, desktop-first shell for every /admin page. The menu wraps below the title on phones. */
export default function AdminLayout() {
  const { signedIn } = useAdminSession();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-brand-700 pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
          <Link to="/admin" className="inline-flex min-h-11 items-center text-lg font-semibold">
            {t.admin.title}
          </Link>
          {signedIn && (
            <>
              <nav aria-label={t.admin.navLabel} className="order-last flex w-full flex-wrap gap-1 sm:order-none sm:w-auto">
                <NavLink to="/admin/dashboard" className={navClass}>
                  {t.admin.nav.dashboard}
                </NavLink>
                <NavLink to="/admin/batches" end className={navClass}>
                  {t.admin.nav.batches}
                </NavLink>
                <NavLink to="/admin/batches/new" className={navClass}>
                  {t.admin.nav.create}
                </NavLink>
              </nav>
              <button
                type="button"
                onClick={() => endSession('signed_out')}
                className="inline-flex min-h-11 items-center rounded-xl border border-white/60 px-4 text-base font-semibold text-white hover:bg-white/10"
              >
                {t.admin.signOut}
              </button>
            </>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}