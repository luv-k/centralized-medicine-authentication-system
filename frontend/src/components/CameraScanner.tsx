import { useEffect, useRef, useState } from 'react';
import { decodeRgba } from '../scanner/decode';
import { t } from '../strings';
import { Alert, Button } from './ui';

type Problem = keyof typeof t.camera.problems;
type CameraStatus = 'starting' | 'scanning' | Problem;

function initialStatus(): CameraStatus {
  if (typeof window !== 'undefined' && window.isSecureContext === false) return 'insecure';
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return 'unsupported';
  return 'starting';
}

function statusForError(e: unknown): Problem {
  const name = typeof e === 'object' && e !== null && 'name' in e ? String((e as { name: unknown }).name) : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no_camera';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  return 'error';
}

const SCAN_EVERY_MS = 150;
const MAX_FRAME_WIDTH = 640;
const SAME_CODE_PAUSE_MS = 3000;

/**
 * Live camera preview that looks for a QR code and calls onCode(text) with what it found.
 * It never logs or stores what it reads. The parent decides what to do with the text.
 */
export function CameraScanner({ onCode }: { onCode: (text: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onCodeRef = useRef(onCode);
  const [status, setStatus] = useState<CameraStatus>(initialStatus);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    onCodeRef.current = onCode;
  }, [onCode]);

  useEffect(() => {
    if (initialStatus() !== 'starting') return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let lastText = '';
    let lastAt = 0;

    const stop = () => {
      if (timer !== undefined) window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };

    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stop();
          return;
        }
        if (!video || !ctx) throw new Error('video unavailable');
        video.srcObject = stream;
        await video.play();
        if (cancelled) return;
        setStatus('scanning');

        timer = window.setInterval(() => {
          if (video.readyState < 2 || video.videoWidth === 0) return;
          const scale = Math.min(1, MAX_FRAME_WIDTH / video.videoWidth);
          const w = Math.round(video.videoWidth * scale);
          const h = Math.round(video.videoHeight * scale);
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          ctx.drawImage(video, 0, 0, w, h);
          const text = decodeRgba(ctx.getImageData(0, 0, w, h).data, w, h);
          if (text === null) return;
          const now = Date.now();
          if (text === lastText && now - lastAt < SAME_CODE_PAUSE_MS) return; // same code still in view
          lastText = text;
          lastAt = now;
          onCodeRef.current(text);
        }, SCAN_EVERY_MS);
      } catch (e) {
        if (!cancelled) {
          stop();
          setStatus(statusForError(e));
        }
      }
    })();

    return () => {
      cancelled = true;
      stop();
      if (video) video.srcObject = null;
    };
  }, [attempt]);

  function retry() {
    setStatus('starting');
    setAttempt((a) => a + 1);
  }

  if (status !== 'starting' && status !== 'scanning') {
    const problem = t.camera.problems[status];
    const canRetry = status !== 'insecure' && status !== 'unsupported';
    return (
      <div className="space-y-3">
        <Alert tone="warning" title={problem.title}>
          {problem.body}
        </Alert>
        {canRetry && (
          <Button variant="secondary" fullWidth onClick={retry}>
            {t.camera.retry}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative mx-auto aspect-square max-h-[60dvh] w-full max-w-md overflow-hidden rounded-2xl bg-slate-900">
        <video
          ref={videoRef}
          className="absolute inset-0 size-full object-cover"
          playsInline
          muted
          autoPlay
          aria-label={t.camera.previewLabel}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[15%] rounded-2xl border-4 border-white shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]"
        />
      </div>
      <p role="status" className="text-center text-base text-slate-700">
        {status === 'starting' ? t.camera.starting : t.camera.scanning}
      </p>
    </div>
  );
}