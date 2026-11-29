# Frontend: Medauth

Mobile-first React app. The home screen is a camera scanner: it reads the QR code on a medicine pack,
sends the 64-character code to the backend, and shows whether the pack is genuine, expired, suspicious or unknown.
An admin console comes later. The camera needs HTTPS (or localhost).
React + Vite + TypeScript, Tailwind CSS v4, React Router, Vitest.

## Run

```powershell
cd frontend
copy .env.example .env     # set VITE_API_BASE_URL (default http://localhost:8000)
npm install
npm run dev                # http://localhost:5173
```

The backend must be running, and the frontend's origin must be listed in the backend's `CORS_ORIGINS`.

## Testing on a phone

The phone camera needs HTTPS. For a quick test, open a free Cloudflare tunnel to the backend (port 8000)
and one to the frontend (port 5173), put the backend tunnel address in `VITE_API_BASE_URL`, and add the
frontend tunnel address to the backend's `CORS_ORIGINS`. Set a real `ADMIN_API_KEY` first. Close the
tunnels afterwards.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm test` | Vitest, one run |
| `npm run build` | Type-check + production build into `dist/` |

## Rules

- No secret ever goes in this folder. Everything prefixed `VITE_` is public.
- `src/api/client.ts` is the only code that calls the backend.
- All user-facing text is in `src/strings.ts` (Hindi can be added later).
- Server text is rendered as text, never as HTML. Codes and keys are never logged.
- A single shared admin key is a stopgap. Real accounts with roles are a later phase.

## Layout

```
src/api/         client.ts (fetch, errors, timeout), types.ts
src/components/  ui.tsx (Button, Card, Badge, Input, Spinner, Alert), CameraScanner, ResultView, VerifyError, Layout
src/pages/       Scan (camera, photo upload, typed code), VerifyLink (/v/<hash>)
src/scanner/     decode.ts (the only file that knows the QR library)
src/hooks/       useVerifier (one request at a time)
src/lib/         parseCode (what counts as a valid code), format (dates)
src/strings.ts   all text
src/index.css    colour tokens (@theme) and base styles
```