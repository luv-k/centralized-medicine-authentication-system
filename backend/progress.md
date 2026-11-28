# Backend Progress Log

Centralized Medicine Authentication System, backend redesign.
Keep this file inside `backend/`. It is updated at the end of every phase. Replace the whole file each time.

**Last updated:** 2026-11-28
**Current position:** Backend complete and confirmed on your machine. It runs on PostgreSQL hosted on Neon, with your 100 records loaded, and all **36 tests pass**. Next: Phase 7 (frontend redesign).

---

## 1. Why we are doing this

The original backend had these problems:

| Problem | Where it showed up |
|---|---|
| Database paths kept conflicting | Three files each built their own path, one used `parents[2]`, one used a hardcoded Windows path |
| Two databases for one lookup | `serials_hashes.db` + `info.db`, joined by `serial`, two connections per scan |
| Duplicate copies of the data | A nested `Technology_Driven.../` folder and a "primary" and "backup" DB holding the same rows |
| Confusing API response | `{valid: true, data: {valid: false}}` forced the frontend to check `data.data.serial` |
| No protection against copied QR codes | The same QR verified as genuine forever |
| No config, no requirements file, no tests | Hardcoded IP in the frontend, CORS `*`, no `requirements.txt` |

---

## 2. Phase overview

| # | Phase | Status |
|---|---|---|
| 1 | Foundation: one folder structure, one config, no hardcoded paths | Done |
| 2 | Database: one schema, SQLAlchemy models, Alembic migration, legacy import | Done |
| 3 | API: flat response, `/api/v1/verify`, rate limiting, scan logging | Done |
| 4 | Security: suspicious-scan detection, admin API key | Done |
| 5 | Batch generation: `POST /api/v1/batches`, QR codes as ZIP, one transaction | Done |
| 6 | Quality: README, CI, cleanup, proxy-aware client IP | Done (pushing to GitHub and checking the Actions tab is still yours) |
| 6.1 | **Database switch:** PostgreSQL becomes the real default, SQLite only for tests | Done, running on Neon |
| 7+ | Frontend redesign and admin UI | Next |

---

## 3. What each phase did and how

### Phase 1: Foundation
- Merged `back_end/` and `managment_side/` into one `backend/` package. Old code is archived in `legacy/`.
- `app/config.py` is the single source of truth for settings and paths. Every path is resolved from the `backend/` folder, never from the folder you launch from.
- Removed the hardcoded Windows path in the QR generator.
- Added `requirements.txt`, `.env.example`, a proper `.gitignore`, and a first test (`/health`).
- Deleted the nested duplicate folder and the duplicate `.db` copies. One copy of each old database was kept in `backend/legacy_data/` only as an import source.

### Phase 2: Database
- Replaced the two databases with one schema of four tables:

```
manufacturers -> batches -> products -> scan_logs
```

- `products.hash` is unique (so indexed). Verifying a QR code is now one indexed query.
- `app/db.py` creates the engine from `DATABASE_URL`. Works with PostgreSQL and SQLite. SQLite gets foreign keys switched on.
- Alembic migration `0001_initial_schema` creates all tables (`alembic upgrade head`).
- `scripts/import_legacy.py` moved the original 100 records across. Safe to run twice (skips existing serials), runs in one transaction, has `--dry-run`.
- Tested on SQLite and on a real PostgreSQL server.
- `docker-compose.yml` (repo root) starts a local PostgreSQL.

### Phase 3: API
- New endpoint: `POST /api/v1/verify`. Flat response: `{valid, status, message, product}`.
- Malformed input is treated as `unknown` without touching the database.
- Input is trimmed and lower-cased before lookup.
- In-memory rate limit: 30 requests per minute per IP, returns `429` with `Retry-After`.
- Every scan writes a `scan_logs` row and increments `products.scan_count` atomically. Raw IPs are never stored, only a keyed hash (HMAC with `HMAC_SECRET`).
- Database errors return a clean `503` and are logged.
- CORS is restricted to `CORS_ORIGINS` from `.env`.

### Phase 4: Security
- New status `suspicious`: a code is flagged when it has been scanned from 3 different networks or scanned 10 times in total (constants at the top of `services/verification.py`).
- Status priority: `expired` is checked before `suspicious`.
- Response now also carries `scan_count` and `first_scanned_at`.
- `app/security.py` provides `require_admin_key`. Endpoints that depend on it need an `X-API-Key` header equal to `ADMIN_API_KEY`. The comparison is constant-time. In production, the app refuses admin requests while the key is still the default.

### Phase 5: Batch generation
- `POST /api/v1/batches` (admin key required) creates the manufacturer if new, the batch, and all products, then returns the QR codes as a ZIP.
- ZIP contents: `manifest.csv` (serial, hash, batch_no) and `qr/<serial>.png` for every product.
- Everything is one database transaction. The ZIP is built before the commit, so if anything fails, nothing is saved.
- Duplicate batch number for the same manufacturer returns `409`.
- Quantity limit is 1 to 5000. Expiry must be after manufacture date.
- `GET /api/v1/batches/{id}/qrcodes` rebuilds the ZIP from stored hashes, so a lost download can be recovered.
- QR codes are returned only in the response and are not stored on the server.
- Tested in the build environment: 500 codes in about 3.4 s, a generated QR image decodes back to its hash, and that hash verifies as `genuine`. Expect roughly 35 s for the maximum of 5000.
- In `/docs` there is no global Authorize button. Fill the `x-api-key` field on each admin endpoint instead.

### Phase 6: Quality and cleanup
- Root `README.md` rewritten: how it works (with a diagram), setup, API examples, database, tests, security notes, roadmap.
- GitHub Actions workflow `.github/workflows/backend-ci.yml`: runs the tests on Python 3.10 and 3.12 for every push and pull request, and applies the migrations on a real PostgreSQL service (including a rollback and re-apply).
- Removed the unused `QR_OUTPUT_DIR` setting and the `write_qr_png` function. Delete the empty `backend/data/qr_output/` folder.
- New setting `BEHIND_PROXY` (default `false`). When `true`, the client IP is taken from the last `X-Forwarded-For` entry, which is the one added by your own proxy. Earlier entries can be forged by the client, so they are ignored. Leave it `false` unless you deploy behind a reverse proxy.
- Decided: the rate limiter stays in memory. It is correct for one server process. Move it to Redis only if the API ever runs with several workers.
- 3 new tests for the client IP logic.

### Phase 6.1: PostgreSQL as the real database
Why: the goal was a scalable database instead of SQLite. PostgreSQL was chosen in Phase 2 and the code supported it, but the default stayed SQLite, so your local server was still running on SQLite. This phase fixes that.
- `DATABASE_URL` now defaults to PostgreSQL (`postgresql+psycopg://medauth:medauth@localhost:5432/medauth`), which matches `docker-compose.yml`. `.env.example` uses it too.
- Connection pooling for PostgreSQL: `DB_POOL_SIZE` (default 10) and `DB_MAX_OVERFLOW` (default 20), idle connections recycled every 30 minutes, dead connections detected before use.
- SQLite is no longer the default. It still works if you set it by hand, but only for throwaway experiments.
- Tests: `TEST_DATABASE_URL` runs the same test suite on a PostgreSQL database. A safety check refuses any database whose name does not contain `test`, because its tables are dropped.
- CI now has a PostgreSQL job that applies and rolls back the migrations and runs all tests on PostgreSQL.
- Verified in the build environment on a real PostgreSQL server: migrations, the legacy import (100 records), `/verify`, batch creation, and all 36 tests.
- Your database now: Neon (hosted PostgreSQL, free tier). Created as a project named `medauth`, connected with the direct (non-pooled) connection string, which is the right one for migrations.
- `config.py` now rewrites `postgres://` and `postgresql://` to `postgresql+psycopg://` automatically, because hosted providers hand out the plain form and it makes SQLAlchemy look for a driver we do not use.
- Confirmed on your machine: `alembic upgrade head`, `scripts.import_legacy` (100 records), `COUNT(*)` in Neon's SQL editor, a verified code in `/docs`, the scan appearing in `scan_logs`, and `pytest` with 36 passed.
- Your old SQLite file (`data/medauth.db`) is not migrated. It only holds the 100 imported records (re-imported with one command) plus test batches you made while trying things.

---

## 4. Current API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | none | Liveness check |
| POST | `/api/v1/verify` | none, rate limited | Verify a scanned hash |
| POST | `/api/v1/batches` | `X-API-Key` | Create a batch, download QR ZIP |
| GET | `/api/v1/batches/{id}/qrcodes` | `X-API-Key` | Re-download a batch's QR ZIP |

`/api/v1/verify` request:

```json
{ "hash_key": "<64 hex characters from the QR code>" }
```

Response:

```json
{
  "valid": true,
  "status": "genuine",
  "message": "This medicine is genuine.",
  "product": {
    "serial": "...", "batch_no": "1",
    "manufactured_on": "2025-11-05", "expires_on": "2027-11-06",
    "colour": "Titanium-Red",
    "manufacturer_name": "XYZ-Inc.", "manufacturer_license_no": "PL2046/0060"
  },
  "scan_count": 1,
  "first_scanned_at": "2026-11-28T08:15:01Z"
}
```

`status` is one of `genuine`, `expired`, `suspicious`, `unknown`. `valid` is true only for `genuine`. `product` is `null` for `unknown`.

`/api/v1/batches` request:

```json
{
  "manufacturer_name": "XYZ-Inc.",
  "manufacturer_license_no": "PL2046/0060",
  "batch_no": "2",
  "manufactured_on": "2026-11-01",
  "expires_on": "2028-11-01",
  "colour": "Titanium-Red",
  "quantity": 500
}
```

Response: `201` with `application/zip`. Headers: `Content-Disposition`, `X-Batch-Id`, `X-Product-Count`.

---

## 5. Current file layout

```
<repo root>/
  README.md
  docker-compose.yml
  .gitignore
  .github/workflows/backend-ci.yml
  frontend/               (redesign pending)
  legacy/                 (old code, safe to delete once you are happy)
  backend/
    app/
      main.py             app, CORS, routers, logging
      config.py           settings and paths (reads .env)
      db.py               engine, session, Base
      models.py           Manufacturer, Batch, Product, ScanLog
      schemas.py          request/response models
      security.py         require_admin_key
      routers/
        health.py
        verify.py
        batches.py
      services/
        hashing.py        serial + HMAC signing
        qr.py             QR image rendering (PNG bytes)
        verification.py   verify logic, suspicious rule, scan logging
        batches.py        create batch, build QR ZIP
        rate_limit.py     in-memory limiter, client IP
    alembic/              migrations (0001_initial_schema)
    alembic.ini
    data/                 only used if you choose SQLite by hand (git-ignored)
    legacy_data/          old .db files, import source only (git-ignored)
    scripts/
      import_legacy.py
    tests/
      conftest.py               in-memory SQLite by default, PostgreSQL via TEST_DATABASE_URL
      test_health.py            1 test
      test_import_legacy.py     2 tests
      test_verify.py            7 tests
      test_suspicious.py        6 tests
      test_security.py          4 tests
      test_batches.py          13 tests
      test_client_ip.py         3 tests
    requirements.txt
    pytest.ini
    .env.example
    PROGRESS.md           this file
```

Expected total: **36 tests**.

---

## 6. Problems we hit and how they were fixed

| Problem | Cause | Fix |
|---|---|---|
| `alembic` and `scripts.import_legacy` not found | Phase 2 files were not in the folder yet | Extracted the Phase 2 files over the project |
| `SettingsError ... cors_origins` | pydantic-settings reads list-typed `.env` values as JSON. My first test run had no `.env`, so it hid this | `cors_origins` is now a plain string, `cors_origin_list` property splits it |
| Relative SQLite path in `.env.example` | Would depend on where the app is launched, which is the original bug again | `config.py` now pins relative SQLite paths to `backend/` |
| `No module named app.services.rate_limit` | File was saved as `rate_limite.py` (typo) | Renamed the file. After pasting files, run `dir app\services` and compare names |
| `test_default_key_refused_in_production` got 401 instead of 503 | The test read your real `.env`, which has a real `ADMIN_API_KEY`. The code was right, the test was not isolated | Test now sets `ADMIN_API_KEY=change-me-too` explicitly |
| Server still ran on SQLite after we chose PostgreSQL | Default `DATABASE_URL` and the setup instructions were still SQLite | Phase 6.1: PostgreSQL is now the default and SQLite is tests-only |
| `ModuleNotFoundError: psycopg2` on `alembic upgrade head` | `DATABASE_URL` in `.env` started with `postgresql://`, which selects the psycopg2 driver we did not install | Start the URL with `postgresql+psycopg://`. Now automatic: `config.py` rewrites the prefix |
| No Authorize button in `/docs` | The key is a plain header parameter, not a registered security scheme | Documented: fill the `x-api-key` field on each admin endpoint |

Lessons: tests must not depend on the contents of `.env`, and file names must be checked after pasting.

---

## 7. Setup and run (reference)

From `backend/`:

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env        # then set HMAC_SECRET and ADMIN_API_KEY
alembic upgrade head
python -m scripts.import_legacy        # optional: the original 100 records
python -m pytest
uvicorn app.main:app --reload          # docs at http://localhost:8000/docs
```

Generate secrets with:

```powershell
python -c "import secrets; print(secrets.token_hex(32))"
```

Start PostgreSQL first (pick one):

```powershell
docker compose up -d db        # Docker, from the repo root. Matches the default DATABASE_URL
```

- Hosted (Neon, Supabase): copy the connection string into `DATABASE_URL`, changing its start to `postgresql+psycopg://`.
- Installed on your PC: in `psql` run `CREATE USER medauth WITH PASSWORD 'medauth';` then `CREATE DATABASE medauth OWNER medauth;`.

Run the tests on PostgreSQL as well (optional, needs an empty database with `test` in its name):

```powershell
# create it once: docker compose exec db createdb -U medauth medauth_test
$env:TEST_DATABASE_URL="postgresql+psycopg://medauth:medauth@localhost:5432/medauth_test"
python -m pytest
```

Settings in `.env`: `APP_ENV`, `DATABASE_URL`, `HMAC_SECRET`, `ADMIN_API_KEY`, `CORS_ORIGINS`, `BEHIND_PROXY` (optional: `DB_POOL_SIZE`, `DB_MAX_OVERFLOW`).

---

## 8. Where we are now and what comes next

**Just done:** Phases 5, 6 and 6.1 confirmed on your machine. The backend is finished: one PostgreSQL database on Neon, versioned API, suspicious-scan detection, admin-protected batch generation, tests, CI and a README.

**Still yours (not blocking Phase 7):**
- [ ] Place the new `README.md` at the repo root and `.github/workflows/backend-ci.yml` at the repo root
- [ ] Delete the empty `backend/data/qr_output/` folder
- [ ] Optional: delete `legacy/` once you are happy
- [ ] Push to GitHub (`git checkout -b backend-redesign`, check `git status` shows no `.env`, `.db` or `.venv`, then add, commit, push) and check the Actions tab shows green jobs

**Next: Phase 7 (Frontend redesign)**
- [ ] Decide the visual direction and screens (verify page, result states for genuine / expired / suspicious / unknown)
- [ ] Rebuild the verification app against the new `/api/v1/verify` response
- [ ] Replace the hardcoded API address with an environment variable
- [ ] Web admin page to create batches and download the QR ZIP, replacing the Tkinter app
- [ ] Update the README and this file when done

---

## 9. Update log

| Date | Update |
|---|---|
| 2026-11-28 | Phase 1: new folder structure and config |
| 2026-11-28 | Phase 2: database schema, migration, legacy import |
| 2026-11-28 | Fix: `cors_origins` parsing, SQLite path pinning |
| 2026-11-28 | Phase 3: `/api/v1/verify`, rate limiting, scan logging |
| 2026-11-28 | Phase 4: suspicious-scan detection, admin API key |
| 2026-11-28 | Fix: security test no longer depends on `.env` |
| 2026-11-28 | Phase 5: batch generation endpoint and QR ZIP |
| 2026-11-28 | Phase 6: README, CI workflow, cleanup, proxy-aware client IP |
| 2026-11-28 | Phase 6.1: PostgreSQL is now the default database, connection pooling, tests and CI run on PostgreSQL |
| 2026-11-28 | Fix: `postgresql://` URLs are rewritten to the psycopg driver automatically |
| 2026-11-28 | Phases 5, 6 and 6.1 confirmed on your machine: running on Neon, 36 tests pass. Backend complete |