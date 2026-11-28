import csv
import io
import zipfile

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Batch, Manufacturer, Product
from app.schemas import BatchCreate
from app.services.hashing import new_serial, sign_serial
from app.services.qr import qr_png_bytes


class BatchExistsError(Exception):
    pass


def create_batch(db: Session, data: BatchCreate, secret: str) -> tuple[Batch, list[tuple[str, str]]]:
    """Add manufacturer (if new), batch and all products. Flushes but does NOT
    commit, so the caller can commit only after everything else succeeded."""
    manufacturer = db.scalar(
        select(Manufacturer).where(Manufacturer.license_no == data.manufacturer_license_no)
    )
    if manufacturer is None:
        manufacturer = Manufacturer(name=data.manufacturer_name, license_no=data.manufacturer_license_no)
        db.add(manufacturer)
        db.flush()

    exists = db.scalar(
        select(Batch.id).where(Batch.manufacturer_id == manufacturer.id, Batch.batch_no == data.batch_no)
    )
    if exists:
        raise BatchExistsError(f"Batch '{data.batch_no}' already exists for this manufacturer.")

    batch = Batch(manufacturer_id=manufacturer.id, batch_no=data.batch_no, colour=data.colour,
                  manufactured_on=data.manufactured_on, expires_on=data.expires_on)
    db.add(batch)
    db.flush()

    rows: list[tuple[str, str]] = []
    for _ in range(data.quantity):
        serial = new_serial()
        rows.append((serial, sign_serial(serial, secret)))
    db.add_all([Product(batch_id=batch.id, serial=s, hash=h) for s, h in rows])
    db.flush()
    return batch, rows


def _csv_safe(value: str) -> str:
    """Stop spreadsheet apps from running user text that starts like a formula."""
    return "'" + value if value[:1] in ("=", "+", "-", "@") else value


def build_qr_zip(batch_no: str, rows: list[tuple[str, str]]) -> bytes:
    """ZIP with one PNG per product (qr/<serial>.png) plus manifest.csv."""
    manifest = io.StringIO()
    writer = csv.writer(manifest)
    writer.writerow(["serial", "hash", "batch_no"])
    for serial, h in rows:
        writer.writerow([serial, h, _csv_safe(batch_no)])

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("manifest.csv", manifest.getvalue())
        for serial, h in rows:
            z.writestr(f"qr/{serial}.png", qr_png_bytes(h))
    return buf.getvalue()