import { Link, Navigate, Route, Routes } from 'react-router-dom';
import AdminLayout from './admin/AdminLayout';
import RequireAdmin from './admin/RequireAdmin';
import Layout from './components/Layout';
import { Card } from './components/ui';
import Batches from './pages/admin/Batches';
import CreateBatch from './pages/admin/CreateBatch';
import Dashboard from './pages/admin/Dashboard';
import SignIn from './pages/admin/SignIn';
import Scan from './pages/Scan';
import VerifyLink from './pages/VerifyLink';

function NotFound() {
  return (
    <Card>
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="mt-2">
        <Link to="/" className="font-semibold text-brand-700 underline">
          Go to the scanner
        </Link>
      </p>
    </Card>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Scan />} />
        <Route path="v/:hash" element={<VerifyLink />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="admin" element={<AdminLayout />}>
        <Route index element={<SignIn />} />
        <Route element={<RequireAdmin />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="batches" element={<Batches />} />
          <Route path="batches/new" element={<CreateBatch />} />
        </Route>
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  );
}