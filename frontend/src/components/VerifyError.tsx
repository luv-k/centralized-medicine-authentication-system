import { useEffect, useState } from 'react';
import type { ApiError } from '../api/client';
import { t } from '../strings';
import { Alert, Button } from './ui';

function RetryCountdown({ seconds, onRetry }: { seconds: number; onRetry: () => void }) {
  const [left, setLeft] = useState(seconds);

  useEffect(() => {
    if (left <= 0) return;
    const id = window.setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [left]);

  return (
    <Button fullWidth disabled={left > 0} onClick={onRetry}>
      {left > 0 ? t.scan.retryIn(left) : t.common.retry}
    </Button>
  );
}

export function VerifyError({
  error,
  onRetry,
  onReset,
}: {
  error: ApiError;
  onRetry: () => void;
  onReset: () => void;
}) {
  return (
    <div className="space-y-4">
      <Alert tone="danger" title={t.scan.errorTitle}>
        {error.message}
      </Alert>
      {error.kind === 'rate_limited' && error.retryAfter !== undefined ? (
        <RetryCountdown seconds={error.retryAfter} onRetry={onRetry} />
      ) : (
        <Button fullWidth onClick={onRetry}>
          {t.common.retry}
        </Button>
      )}
      <Button variant="secondary" fullWidth onClick={onReset}>
        {t.scan.scanAnother}
      </Button>
    </div>
  );
}