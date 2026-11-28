"""Import the original two SQLite databases into the new schema.

    python -m scripts.import_legacy            # uses backend/legacy_data/*.db
    python -m scripts.import_legacy --dry-run  # show what would happen

Safe to run twice: serials that already exist are skipped. Everything runs
in a single transaction, so a failure leaves the database unchanged.
"""
import argparse
import sqlite3
from datetime import date, datetime, timezone
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import BACKEND_DIR
from app.db import SessionLocal
from app.models import Batch, Manufacturer, Product

LEGACY_DIR = BACKEND_DIR / "legacy_data"


def _dt(value: str) -> datetime:
    parsed = datetime.fromisoformat(value)
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def read_legacy(serials_db: Path, info_db: Path) -> list[dict]:
    for p in (serials_db, info_db):
        if not p.is_file():
            raise FileNotFoundError(f"Legacy database not found: {p}")

    with sqlite3.connect(serials_db) as a, sqlite3.connect(info_db) as b:
        hashes = {s: (h, c) for s, h, c in a.execute("SELECT serial, hash, created_at FROM products")}
        rows = b.execute(
            """SELECT serial, batch_no, date_expire, date_manufacture, colour,
                      manufactured_by, manufacturing_license_no FROM product_info"""
        ).fetchall()

    out = []
    for serial, batch_no, exp, mfg, colour, maker, lic in rows:
        if serial not in hashes:
            continue  # info without a hash can never be verified
        h, created = hashes[serial]
        out.append(dict(serial=serial, hash=h, created_at=_dt(created), batch_no=batch_no,
                        expires_on=date.fromisoformat(exp), manufactured_on=date.fromisoformat(mfg),
                        colour=colour, maker=maker or "Unknown", license_no=lic or "UNKNOWN"))
    return out


def import_rows(session: Session, rows: list[dict]) -> dict:
    stats = {"manufacturers": 0, "batches": 0, "products": 0, "skipped": 0}
    makers: dict[str, Manufacturer] = {}
    batches: dict[tuple, Batch] = {}
    existing = set(session.scalars(select(Product.serial)))

    for r in rows:
        if r["serial"] in existing:
            stats["skipped"] += 1
            continue

        m = makers.get(r["license_no"]) or session.scalar(
            select(Manufacturer).where(Manufacturer.license_no == r["license_no"]))
        if m is None:
            m = Manufacturer(name=r["maker"], license_no=r["license_no"])
            session.add(m); session.flush(); stats["manufacturers"] += 1
        makers[r["license_no"]] = m

        key = (m.id, r["batch_no"])
        b = batches.get(key) or session.scalar(
            select(Batch).where(Batch.manufacturer_id == m.id, Batch.batch_no == r["batch_no"]))
        if b is None:
            b = Batch(manufacturer_id=m.id, batch_no=r["batch_no"], colour=r["colour"],
                      manufactured_on=r["manufactured_on"], expires_on=r["expires_on"])
            session.add(b); session.flush(); stats["batches"] += 1
        batches[key] = b

        session.add(Product(batch_id=b.id, serial=r["serial"], hash=r["hash"], created_at=r["created_at"]))
        stats["products"] += 1

    session.flush()
    return stats


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--serials-db", type=Path, default=LEGACY_DIR / "serials_hashes.db")
    ap.add_argument("--info-db", type=Path, default=LEGACY_DIR / "info.db")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    rows = read_legacy(args.serials_db, args.info_db)
    with SessionLocal() as session, session.begin():
        stats = import_rows(session, rows)
        if args.dry_run:
            session.rollback()
    print(("DRY RUN - nothing saved. " if args.dry_run else "Imported. ") + str(stats))


if __name__ == "__main__":
    main()
