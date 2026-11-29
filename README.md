# Medauth

**Centralized Medicine Authentication System.** Scan the QR code on a medicine pack and find out in seconds
whether it is genuine, expired, a suspicious copy, or unknown (likely counterfeit).

[![Backend CI](https://github.com/luv-k/medauth/actions/workflows/backend-ci.yml/badge.svg)](https://github.com/luv-k/medauth/actions/workflows/backend-ci.yml)
[![Frontend CI](https://github.com/luv-k/medauth/actions/workflows/frontend-ci.yml/badge.svg)](https://github.com/luv-k/medauth/actions/workflows/frontend-ci.yml)

Counterfeit medicine is a real danger, and a printed QR code alone proves nothing: anyone can copy it onto a fake pack.
Medauth gives every pack a unique signed code, keeps the records in one central database, and notices when the same
code shows up too many times in too many places.

## Features

**For people holding a pack (mobile web app)**
- Live camera scanner that reads the QR code automatically
- Other ways in: upload a photo of the QR code, or type or paste the code
- Four clearly different results: **genuine**, **expired**, **suspicious**, **unknown**, each with an icon, a colour and plain words
- Shows the manufacturer, license number, batch, manufacture and expiry dates, and how often the pack was scanned
- Friendly handling of camera problems, bad connections and "too many attempts" (with a countdown)
- Installable on a phone's home screen (PWA)

**For manufacturers (admin console at `/admin`)**
- Create a batch of up to 5000 packs and download all QR codes as a ZIP, with a `manifest.csv`
- Download the QR codes of an old batch again at any time
- Batch list with how many packs were scanned and how many were flagged suspicious
- Dashboard: totals, scans in the last 24 hours, a 7-day chart by result, and the latest suspicious scans

**Backend**
- One PostgreSQL database with versioned migrations
- Each pack code is an HMAC-SHA256 signature of a unique serial
- Copy detection: a code scanned from 3 different networks, or 10 or more times, is flagged
- Rate limiting, admin API key, no raw IP addresses stored, every scan logged

## How it works

```mermaid
flowchart LR
    M["Manufacturer<br/>(admin console)"] -- "create batch<br/>X-API-Key" --> API
    API -- "ZIP of QR codes" --> M
    M -- "prints QR on packs" --> P["Medicine pack"]
    U["Patient / pharmacist"] -- "scans QR" --> F["Mobile web app"]
    F -- "POST /api/v1/verify" --> API["FastAPI backend"]
    API <--> DB[("PostgreSQL")]
```

1. A manufacturer creates a batch. For every pack the server generates a unique serial and signs it with a secret key. The signature is what the QR code carries.
2. The server returns the QR codes as a ZIP. They are not stored on the server.
3. Anyone can scan a code. The app sends it to the server, which looks it up, records the scan, and answers:

| Result | Meaning |
|---|---|
| `genuine` | Known code, not expired, normal scan pattern |
| `expired` | Known code, but the batch has expired |
| `suspicious` | Scanned from 3 or more different networks, or 10 or more times. This is what a copied QR code looks like |
| `unknown` | Not in the database. Likely counterfeit |

## Tech stack

| Part | Technology |
|---|---|
| Backend | Python 3.10+, FastAPI, SQLAlchemy 2, Alembic, Pydantic |
| Database | PostgreSQL (hosted on Neon, or local with Docker). SQLite is used only inside the tests |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, jsQR |
| Tests | pytest (backend), Vitest and Testing Library (frontend) |
| CI | GitHub Actions |

## Repository layout

```
backend/              FastAPI service, the only part that touches the database
  app/                routers, services, models, schemas, config
  alembic/            database migrations
  scripts/            one-off scripts (import of the original 100 records)
  tests/              47 tests
  PROGRESS.md         detailed build log of the backend
frontend/             mobile web app and admin console
  src/                pages, components, API client, QR scanner, strings
  PROGRESS.md         build log of the frontend
docker-compose.yml    local PostgreSQL
.github/workflows/    CI for the backend and the frontend
```

## Quick start

You need Python 3.10 or newer and Node.js 20.19 or newer.

```bash
git clone https://github.com/luv-k/medauth.git
cd medauth
```

### 1. Database

Pick one:

- **Hosted (easiest):** create a free PostgreSQL project on [Neon](https://neon.com), copy its connection string, and change the start from `postgresql://` to `postgresql+psycopg://`.
- **Docker:** `docker compose up -d db` from the repository root. The default settings already match it.
- **Installed on your PC:** create a user and a database, then build the connection string yourself.

### 2. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # Windows: copy .env.example .env
```

Open `backend/.env`, paste your `DATABASE_URL`, and set two secrets (generate each with `python -c "import secrets; print(secrets.token_hex(32))"`): `HMAC_SECRET` and `ADMIN_API_KEY`. Then:

```bash
alembic upgrade head               # create the tables
uvicorn app.main:app --reload      # http://localhost:8000  (API docs at /docs)
```

### 3. Frontend

```bash
cd frontend
cp .env.example .env               # VITE_API_BASE_URL defaults to http://localhost:8000
npm install
npm run dev                        # http://localhost:5173
```

### 4. Try it end to end

1. Open http://localhost:5173/admin and sign in with your `ADMIN_API_KEY`.
2. Create a batch (for example 5 packs) and download the ZIP.
3. Open `manifest.csv` from the ZIP and copy one value from the `hash` column.
4. Open http://localhost:5173, choose "Enter code instead", paste it, and you should see **genuine**.
5. Paste something random and you should see **unknown**.

On a phone the camera needs HTTPS. `localhost` on the computer is exempt, but a phone reaching your computer over the network is not. Use a tunnel service for a quick test, or a deployed site.

## Configuration

**Backend (`backend/.env`)**

| Setting | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (`postgresql+psycopg://...`) |
| `HMAC_SECRET` | Signs serials and hashes IP addresses. Keep it secret and never change it after printing packs |
| `ADMIN_API_KEY` | Protects the admin endpoints (sent as the `X-API-Key` header) |
| `CORS_ORIGINS` | Comma-separated list of frontend addresses allowed to call the API |
| `BEHIND_PROXY` | Set to `true` only behind a reverse proxy you control, so the real client IP is used |
| `APP_ENV` | `development` or `production`. Production refuses to start with default secrets |

**Frontend (`frontend/.env`)**

| Setting | Purpose |
|---|---|
| `VITE_API_BASE_URL` | Address of the backend, without a trailing slash |

Everything starting with `VITE_` is shipped to every visitor's browser. Never put a secret there.

## API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | none | Liveness check |
| POST | `/api/v1/verify` | none, 30 requests per minute per IP | Verify a scanned code |
| POST | `/api/v1/batches` | `X-API-Key` | Create a batch and download its QR codes as a ZIP |
| GET | `/api/v1/batches` | `X-API-Key` | List batches with scan counts (`limit`, `offset`) |
| GET | `/api/v1/batches/{id}/qrcodes` | `X-API-Key` | Download a batch's QR codes again |
| GET | `/api/v1/stats` | `X-API-Key` | Dashboard totals, last 7 days, recent suspicious scans |

Verify a code:

```bash
curl -X POST http://localhost:8000/api/v1/verify \
  -H "Content-Type: application/json" \
  -d '{"hash_key": "<64-character code from the QR>"}'
```

```json
{
  "valid": true,
  "status": "genuine",
  "message": "This medicine is genuine.",
  "product": {
    "serial": "bf47b77a-0248-4906-b156-4ebd6ffeca41",
    "batch_no": "1",
    "manufactured_on": "2025-11-05",
    "expires_on": "2027-11-06",
    "colour": "Titanium-Red",
    "manufacturer_name": "XYZ-Inc.",
    "manufacturer_license_no": "PL2046/0060"
  },
  "scan_count": 1,
  "first_scanned_at": "2026-11-28T08:15:01Z"
}
```

`status` is one of `genuine`, `expired`, `suspicious`, `unknown`, and `product` is `null` for `unknown`.
Interactive documentation for every endpoint is at `/docs` while the backend runs.

## Database

```
manufacturers -> batches -> products -> scan_logs
```

`products.hash` is unique and indexed, so a verification is a single lookup. After changing `backend/app/models.py`,
create a migration with `alembic revision --autogenerate -m "describe the change"` and apply it with `alembic upgrade head`.

## Tests and CI

```bash
cd backend && python -m pytest                              # 47 tests, in-memory database
cd frontend && npm run lint && npm run typecheck && npm test && npm run build    # 93 tests
```

To run the backend tests on PostgreSQL as well, create an empty database with `test` in its name (its tables are
dropped before and after every test) and set `TEST_DATABASE_URL` to it.

GitHub Actions runs the backend tests on Python 3.10 and 3.12, then applies the migrations and the whole test suite
on a real PostgreSQL server. A separate workflow runs lint, type-check, tests and build for the frontend.

## Security notes

- Secrets live only in `backend/.env`, which git ignores. The frontend never holds a secret except the admin key the admin types in.
- The admin key is kept only in the browser tab (`sessionStorage`), sent only in the `X-API-Key` header, never logged, and cleared on sign out.
- Admin endpoints compare the key in constant time. In production the backend refuses admin requests while the key is still the default.
- Raw IP addresses are never stored, only a keyed hash.
- Text from the server is always shown as text, never as HTML.
- The rate limiter keeps its counters in memory, which is correct for one server process. Several workers would need a shared store such as Redis.
- The QR ZIP is not kept on the server. Treat it as sensitive: anyone holding the codes could print copies of them.
- A single shared admin key is a stopgap. Real accounts with roles are on the roadmap.

## Roadmap

- [x] Backend: one PostgreSQL database, versioned API, copy detection, batch generation, 47 tests, CI
- [x] Mobile verification app with camera scanner, photo upload and typed codes
- [x] Admin console: create batches, download QR codes, batch list, dashboard
- [x] Test on real Android and iPhone devices
- [x] Deploy over HTTPS (frontend host and backend host)
- [x] Admin accounts with roles instead of one shared key
- [x] QR codes that carry a link, so any phone camera app can open the verification page

## License

See [LICENSE](LICENSE).
