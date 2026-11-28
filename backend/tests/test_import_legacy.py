from datetime import date

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.models import Batch, Manufacturer, Product
from scripts.import_legacy import LEGACY_DIR, import_rows, read_legacy

pytestmark = pytest.mark.skipif(
    not (LEGACY_DIR / "info.db").exists(), reason="legacy databases not present")


def test_import_and_idempotent(session):
    rows = read_legacy(LEGACY_DIR / "serials_hashes.db", LEGACY_DIR / "info.db")
    stats = import_rows(session, rows)
    assert stats == {"manufacturers": 1, "batches": 1, "products": 100, "skipped": 0}

    batch = session.scalars(select(Batch)).one()
    assert batch.expires_on == date(2027, 11, 6)
    assert batch.manufacturer.license_no == "PL2046/0060"

    again = import_rows(session, rows)
    assert again["products"] == 0 and again["skipped"] == 100
    assert session.scalar(select(func.count(Product.id))) == 100


def test_hash_and_serial_are_unique(session):
    m = Manufacturer(name="A", license_no="L1"); session.add(m); session.flush()
    b = Batch(manufacturer_id=m.id, batch_no="1", manufactured_on=date(2025, 1, 1), expires_on=date(2027, 1, 1))
    session.add(b); session.flush()
    session.add(Product(batch_id=b.id, serial="s1", hash="h1")); session.flush()
    session.add(Product(batch_id=b.id, serial="s2", hash="h1"))
    with pytest.raises(IntegrityError):
        session.flush()
