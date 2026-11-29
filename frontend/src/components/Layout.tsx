import { Link, Outlet } from 'react-router-dom';
import { t } from '../strings';

export default function Layout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-brand-700 pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex w-full max-w-xl items-center px-4 py-3">
          <Link to="/" className="inline-flex min-h-11 items-center text-lg font-semibold">
            {t.app.name}
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
