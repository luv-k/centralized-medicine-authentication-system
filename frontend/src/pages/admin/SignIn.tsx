import { useState } from 'react';
import type { FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { asApiError, signIn } from '../../api/admin';
import { useAdminSession } from '../../admin/useAdminSession';
import { Alert, Button, Card, Input } from '../../components/ui';
import { t } from '../../strings';

export default function SignIn() {
  const session = useAdminSession();
  const [key, setKey] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (session.signedIn) return <Navigate to="/admin/dashboard" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!key.trim()) {
      setMessage(t.admin.signIn.empty);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await signIn(key);
      // The session store now says "signed in" and this page redirects by itself.
    } catch (err) {
      const e2 = asApiError(err);
      setMessage(e2.kind === 'unavailable' && e2.detail ? `${e2.message} (${e2.detail})` : e2.message);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">{t.admin.signIn.title}</h1>
        <p className="mt-2 text-lg text-slate-700">{t.admin.signIn.intro}</p>
      </div>

      {session.expired && <Alert tone="warning">{t.admin.signIn.expired}</Alert>}

      <Card>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <Input
            label={t.admin.signIn.keyLabel}
            hint={t.admin.signIn.keyHint}
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
          {message && <Alert tone="danger">{message}</Alert>}
          <Button type="submit" fullWidth loading={busy}>
            {t.admin.signIn.submit}
          </Button>
        </form>
      </Card>

      <p className="text-sm text-slate-700">{t.admin.signIn.stopgap}</p>
    </div>
  );
}