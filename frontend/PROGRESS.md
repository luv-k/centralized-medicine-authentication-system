# Frontend Progress Log

Phase 7: mobile web app (public verification + admin console).

**Last updated:** 2026-11-29
**Current position:** 7C confirmed working on the PC. Real phone test (Android and iPhone) is next.

## 1. Phase overview

| # | Step | Status |
|---|---|---|
| 7A | Backend additions (batch list, stats, QR URL setting) | Postponed to just before 7D |
| 7B | Foundation: Vite, Tailwind, router, design system, API client, CI | Done |
| 7C | Public verification app: scanner, parsing, four results | Done on PC (31 tests pass, lint and build clean, camera and results work) |
| 7C+ | PWA manifest and icons | Next (small) |
| 7D | Admin console | After 7A |
| 7E | Quality: manual phone checklist, docs | Later |
| 7F | Deploy (Vercel + a hosted backend), production settings | Later |

## 2. What the app does
- `/` is the scanner: live camera, auto-detects a QR code, checks it locally, calls `POST /api/v1/verify`.
- "Upload a photo" and "Enter code instead" are one tap away.
- `/v/<hash>` verifies immediately (for URL-based QR codes later).
- Accepts a raw 64-character hash or a URL ending in `/v/<hash>`; trims and lower-cases; rejects anything else locally.
- Four result screens (genuine, expired, suspicious, unknown): colour + icon + words; the verdict gets focus.
- Friendly camera errors (blocked, none, busy, not HTTPS, unsupported); network retry; 429 countdown from `Retry-After`.
- One request at a time, because every server call counts as a scan.

## 3. Decisions
- QR library: jsQR (pure JavaScript, stable, not actively developed). Used only in `src/scanner/decode.ts`.
- The app shows its own texts (`src/strings.ts`), not the server's `message`.
- Backend CORS exposes `Retry-After` so the browser can read it.

## 4. Next
- [ ] Phone test through Cloudflare tunnels (camera permission, scan, photo upload, all four results, slow network)
- [ ] PWA manifest and icons
- [ ] 7A backend endpoints, then the admin console (7D)
- [ ] Permanent deploy (7F)

## 5. Problems and fixes
| Problem | Cause | Fix |
|---|---|---|
| 2 backend tests failed between 00:00 and 05:30 IST | Test fixture used the local date, the server uses the UTC date | `tests/conftest.py` now uses the UTC date |
| Dev server would refuse tunnel addresses | Vite blocks unknown hosts | `server.allowedHosts: ['.trycloudflare.com']` in `vite.config.ts` |

## 6. Update log
| Date | Update |
|---|---|
| 2026-11-30 | 7B: foundation written; confirmed working (server reachable, design system, 400 px view) |
| 2026-11-30 | 7C: camera scanner, parsing, four result screens, 31 tests; confirmed working on the PC |
| 2026-11-30 | Phone-test setup (tunnels) prepared |