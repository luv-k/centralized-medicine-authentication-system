import { useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ResultView } from '../components/ResultView';
import { VerifyError } from '../components/VerifyError';
import { Alert, Button, Card, Spinner } from '../components/ui';
import { useVerifier } from '../hook/useVerifier';
import { parseCode } from '../lib/parseCode';
import { t } from '../strings';

/** /v/<hash>: a direct link (for example from a URL-based QR code). Verifies immediately. */
export default function VerifyLink() {
  const { hash = '' } = useParams();
  const navigate = useNavigate();
  const { state, verify, retry } = useVerifier();
  const parsed = useMemo(() => parseCode(hash), [hash]);
  const startedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!parsed.ok || startedFor.current === parsed.hash) return;
    startedFor.current = parsed.hash; // one request per code, even when React re-runs effects
    void verify(parsed.hash);
  }, [parsed, verify]);

  const scanAnother = () => navigate('/');

  if (!parsed.ok) {
    return (
      <div className="space-y-4">
        <Alert tone="danger" title={t.scan.invalidLink}>
          {parsed.message}
        </Alert>
        <Button fullWidth onClick={scanAnother}>
          {t.scan.scanAnother}
        </Button>
      </div>
    );
  }

  return (
    <div aria-live="polite">
      {(state.kind === 'idle' || state.kind === 'loading') && (
        <Card className="flex items-center gap-3">
          <Spinner label={t.scan.checking} />
          <p aria-hidden="true" className="text-lg text-slate-900">
            {t.scan.checking}
          </p>
        </Card>
      )}
      {state.kind === 'result' && (
        <div className="space-y-4">
          <ResultView result={state.data} />
          <Button fullWidth onClick={scanAnother}>
            {t.scan.scanAnother}
          </Button>
        </div>
      )}
      {state.kind === 'error' && <VerifyError error={state.error} onRetry={retry} onReset={scanAnother} />}
    </div>
  );
}