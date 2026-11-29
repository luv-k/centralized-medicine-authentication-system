# Centralized Medicine Authentication System

Verify that a medicine pack is genuine by scanning its QR code against a central authority.
Counterfeit and copied codes are detected, expired medicine is flagged, and every scan is logged.

> **Status:** the backend has been redesigned (FastAPI + SQLAlchemy + Alembic on PostgreSQL).
> The frontend redesign is in progress, so the current `frontend/` does not work with the new API yet.
> Detailed progress is tracked in [`backend/PROGRESS.md`](backend/PROGRESS.md).

## How it works

```mermaid
flowchart LR
    M["Manufacturer<br/>(admin)"] -- "POST /api/v1/batches<br/>X-API-Key" --> API
    API -- "ZIP of QR codes" --> M
    M -- "prints QR on packs" --> P["Medicine pack"]
    U["Patient / pharmacist"] -- "scans QR" --> F["Frontend"]
    F -- "POST /api/v1/verify" --> API["FastAPI backend"]
    API <--> DB[("PostgreSQL")]
```

1. A manufacturer creates a batch through the API. For every pack the server generates a unique serial and signs it with HMAC-SHA256. That signature is what the QR code carries.
2. The server returns a ZIP with one QR image per pack and a `manifest.csv`.
3. Anyone can scan a QR code. The app sends the code to `/api/v1/verify`, which looks it up and returns one of four results:

| Status | Meaning |
|---|---|
| `genuine` | Known code, not expired, normal scan pattern |
| `expired` | Known code, but the batch has expired |
| `suspicious` | Scanned from 3 or more different networks, or 10 or more times. A copied QR code on fake packs looks like this |
| `unknown` | Code not in the database. Likely counterfeit |

Every scan is recorded (scan count, first scan time, a keyed hash of the IP, never the raw IP).

## Repository layout

```
backend/     FastAPI service: the only component that touches the database
frontend/    React + Vite verification app (redesign pending)
legacy/      Original code, kept for reference until it is deleted
docs/        Notes
.github/     CI workflow
```

## Run the backend

Requires Python 3.10 or newer.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # Windows: copy .env.example .env
```

Open `.env` and set real secrets (generate each one with `python -c "import secrets; print(secrets.token_hex(32))"`):

| Setting | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (default matches `docker-compose.yml`) |
| `HMAC_SECRET` | Signs serials and hashes IP addresses |
| `ADMIN_API_KEY` | Protects the batch endpoints |
| `CORS_ORIGINS` | Comma-separated frontend origins |
| `BEHIND_PROXY` | `true` only behind a reverse proxy you control |

### Start PostgreSQL

Pick one:

```bash
# Option A: Docker (from the repository root). Matches the default DATABASE_URL.
docker compose up -d db
```

- **Option B: a hosted database** such as Neon or Supabase (free tiers, nothing to install). Copy the connection string into `DATABASE_URL`, changing its start to `postgresql+psycopg://`.
- **Option C: PostgreSQL installed on your machine.** Create the user and database, then set `DATABASE_URL` to match:
  ```sql
  CREATE USER medauth WITH PASSWORD 'medauth';
  CREATE DATABASE medauth OWNER medauth;
  ```

### Create the tables and start the server

```bash
alembic upgrade head
uvicorn app.main:app --reload
```

Interactive API docs: http://localhost:8000/docs

### Import the original 100 records (optional)

Place the old `serials_hashes.db` and `info.db` in `backend/legacy_data/`, then:

```bash
python -m scripts.import_legacy --dry-run
python -m scripts.import_legacy
```

## API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | none | Liveness check |
| POST | `/api/v1/verify` | none, rate limited (30/min per IP) | Verify a scanned code |
| POST | `/api/v1/batches` | `X-API-Key` header | Create a batch, download its QR codes as a ZIP |
| GET | `/api/v1/batches/{id}/qrcodes` | `X-API-Key` header | Re-download a batch's QR codes |
| GET | `/api/v1/batches` | `X-API-Key` header | List batches with scan counts (paginated: `limit`, `offset`) |
| GET | `/api/v1/stats` | `X-API-Key` header | Dashboard totals, scans per day for the last 7 days, recent suspicious scans |

Verify a code:

```bash
curl -X POST http://localhost:8000/api/v1/verify \
  -H "Content-Type: application/json" \
  -d '{"hash_key": "<64-character hash from the QR code>"}'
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

Create a batch (1 to 5000 packs):

```bash
curl -X POST http://localhost:8000/api/v1/batches \
  -H "X-API-Key: <your ADMIN_API_KEY>" \
  -H "Content-Type: application/json" \
  -o batch.zip \
  -d '{
    "manufacturer_name": "XYZ-Inc.",
    "manufacturer_license_no": "PL2046/0060",
    "batch_no": "2",
    "manufactured_on": "2026-11-01",
    "expires_on": "2028-11-01",
    "colour": "Titanium-Red",
    "quantity": 500
  }'
```

The whole batch is saved in one transaction. If anything fails, nothing is saved.

## Database

```
manufacturers -> batches -> products -> scan_logs
```

`products.hash` is unique and indexed, so a verification is a single lookup.
After changing `app/models.py`, create a migration with
`alembic revision --autogenerate -m "describe the change"` and apply it with `alembic upgrade head`.

## Tests and CI

```bash
cd backend
python -m pytest
```

By default the tests use a fast in-memory database. To run the very same tests on PostgreSQL, create an empty
database with `test` in its name (its tables are dropped before and after every test) and set:

```bash
TEST_DATABASE_URL=postgresql+psycopg://medauth:medauth@localhost:5432/medauth_test
```

GitHub Actions (`.github/workflows/backend-ci.yml`) runs the tests on Python 3.10 and 3.12 for every push and pull request.
A second job starts a real PostgreSQL server, applies (and rolls back) the migrations, and runs the whole test suite against it.

## Security notes

- Secrets live only in `backend/.env`, which is git-ignored.
- Admin endpoints use a constant-time key comparison. In production the app refuses admin requests while `ADMIN_API_KEY` is still the default.
- Raw IP addresses are never stored.
- The rate limiter keeps its counters in memory, which is correct for a single server process. Running several workers would need a shared store such as Redis.
- The generated QR ZIP is not kept on the server. Treat it as sensitive: anyone holding the hashes could print copies of the codes.

## Roadmap

- [x] Backend redesign: one database, versioned API, suspicious-scan detection, batch generation
- [x] Tests and CI
- [ ] Frontend redesign (verification app)
- [x] Admin API for the console: batch list and dashboard stats
- [ ] Web admin page to replace the old Tkinter batch generator
- [ ] Deployment guide

## License

See [LICENSE](LICENSE).
