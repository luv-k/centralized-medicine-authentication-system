import { Navigate, Outlet } from 'react-router-dom';
import { useAdminSession } from './useAdminSession';

/** Guard for every /admin page except sign-in. */
export default function RequireAdmin() {
  const { signedIn } = useAdminSession();
  if (!signedIn) return <Navigate to="/admin" replace />;
  return <Outlet />;
}