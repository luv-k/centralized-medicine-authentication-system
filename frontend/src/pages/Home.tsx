import { useState } from 'react';
import { ApiError, checkHealth } from '../api/client';
import { Alert, Badge, Button, Card, Input, Spinner } from '../components/ui';
import { t } from '../strings';

type Health =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'ok' }
  | { state: 'error'; message: string };

export default function Home() {
  const [health, setHealth] = useState<Health>({ state: 'idle' });

  async function runCheck() {
    setHealth({ state: 'checking' });
    try {
      await checkHealth();
      setHealth({ state: 'ok' });
    } catch (e) {
      setHealth({ state: 'error', message: e instanceof ApiError ? e.message : t.errors.unexpected });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">{t.app.name}</h1>
        <p className="mt-2 text-lg text-slate-700">{t.app.tagline}</p>
      </div>

      <Card className="space-y-4">
        <h2 className="text-xl font-semibold">Server connection</h2>
        <p className="text-slate-700">Foundation check: confirms the app can reach the backend.</p>
        <Button onClick={runCheck} loading={health.state === 'checking'}>
          Check server connection
        </Button>
        {health.state === 'ok' && <Alert tone="success" title="Server is reachable" />}
        {health.state === 'error' && (
          <Alert tone="danger" title="Could not connect">
            {health.message}
          </Alert>
        )}
      </Card>

      <Card className="space-y-4">
        <h2 className="text-xl font-semibold">Design system check</h2>
        <div className="flex flex-wrap gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button disabled>Disabled</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge>Neutral</Badge>
          <Badge tone="ok">Genuine</Badge>
          <Badge tone="warn">Expired</Badge>
          <Badge tone="caution">Suspicious</Badge>
          <Badge tone="danger">Unknown</Badge>
        </div>
        <Alert tone="info" title="Info">A neutral note.</Alert>
        <Alert tone="warning" title="Warning">Something needs attention.</Alert>
        <Input label="Sample field" hint="Hint text appears here." placeholder="Type something" />
        <Input label="Field with an error" error="This value is not valid." defaultValue="oops" />
        <Spinner />
      </Card>
    </div>
  );
}
