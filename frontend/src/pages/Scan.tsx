import { useCallback, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { CameraScanner } from '../components/CameraScanner';
import { ResultView } from '../components/ResultView';
import { VerifyError } from '../components/VerifyError';
import { Alert, Button, Card, Input, Spinner } from '../components/ui';
import { useVerifier } from '../hook/useVerifier';
import { parseCode } from '../lib/parseCode';
import { decodeImageFile } from '../scanner/decode';
import { t } from '../strings';

const MAX_PHOTO_BYTES = 20 * 1024 * 1024;

export default function Scan() {
  const { state, verify, retry, reset } = useVerifier();
  const [mode, setMode] = useState<'camera' | 'code'>('camera');
  const [notice, setNotice] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Text that came from the camera or a photo: check it locally, then ask the server.
  const handleScanned = useCallback(
    (text: string) => {
      const parsed = parseCode(text);
      if (!parsed.ok) {
        setNotice(t.scan.notAMedicineCode);
        return;
      }
      setNotice(null);
      void verify(parsed.hash);
    },
    [verify],
  );

  function submitCode(e: FormEvent) {
    e.preventDefault();
    const parsed = parseCode(code);
    if (!parsed.ok) {
      setCodeError(parsed.message);
      return;
    }
    setCodeError(null);
    void verify(parsed.hash);
  }

  async function onPhotoChosen(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // lets the person pick the same file again
    if (!file) return;
    if (file.size > MAX_PHOTO_BYTES) {
      setNotice(t.scan.photoTooBig);
      return;
    }
    setReadingPhoto(true);
    setNotice(null);
    try {
      const text = await decodeImageFile(file);
      if (text === null) setNotice(t.scan.noQrInPhoto);
      else handleScanned(text);
    } catch {
      setNotice(t.scan.photoUnreadable);
    } finally {
      setReadingPhoto(false);
    }
  }

  function scanAnother() {
    setCode('');
    setCodeError(null);
    setNotice(null);
    reset();
  }

  function switchMode(next: 'camera' | 'code') {
    setNotice(null);
    setCodeError(null);
    setMode(next);
  }

  return (
    <div className="space-y-5">
      {state.kind === 'idle' && (
        <>
          <div>
            <h1 className="text-3xl font-bold text-slate-900">{t.scan.title}</h1>
            <p className="mt-2 text-lg text-slate-700">{t.scan.help}</p>
          </div>

          {mode === 'camera' ? (
            <CameraScanner onCode={handleScanned} />
          ) : (
            <form onSubmit={submitCode} noValidate className="space-y-3">
              <Input
                label={t.scan.codeLabel}
                hint={t.scan.codeHint}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                error={codeError ?? undefined}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
              />
              <Button type="submit" fullWidth>
                {t.scan.verify}
              </Button>
            </form>
          )}

          {notice && <Alert tone="warning">{notice}</Alert>}

          <div className="grid gap-3 sm:grid-cols-2">
            <Button
              variant="secondary"
              loading={readingPhoto}
              onClick={() => fileInput.current?.click()}
            >
              {t.scan.uploadPhoto}
            </Button>
            {mode === 'camera' ? (
              <Button variant="secondary" onClick={() => switchMode('code')}>
                {t.scan.enterCode}
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => switchMode('camera')}>
                {t.scan.useCamera}
              </Button>
            )}
          </div>
          <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={onPhotoChosen} />
        </>
      )}

      <div aria-live="polite">
        {state.kind === 'loading' && (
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
    </div>
  );
}