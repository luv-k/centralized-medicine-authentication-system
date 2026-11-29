"""Test database.

By default tests run on a fast in-memory SQLite database. To run the same
tests on PostgreSQL, point TEST_DATABASE_URL at an EMPTY database whose name
contains "test" (its tables are dropped before and after every test):

    TEST_DATABASE_URL=postgresql+psycopg://medauth:medauth@localhost:5432/medauth_test
"""
import os
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.db import Base, get_db
from app.main import app
from app.models import Batch, Manufacturer, Product
from app.services.rate_limit import verify_limiter

GOOD_HASH = "a" * 64
EXPIRED_HASH = "b" * 64

TEST_DB_URL = os.environ.get("TEST_DATABASE_URL")
if TEST_DB_URL and "test" not in (make_url(TEST_DB_URL).database or "").lower():
    pytest.exit("TEST_DATABASE_URL must point at a database with 'test' in its name "
                "(its tables are dropped). Refusing to run.", returncode=2)


@pytest.fixture
def engine():
    if TEST_DB_URL:
        engine = create_engine(TEST_DB_URL)
        Base.metadata.drop_all(engine)
    else:
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        event.listen(engine, "connect", lambda c, _: c.execute("PRAGMA foreign_keys=ON"))
    Base.metadata.create_all(engine)
    yield engine
    if TEST_DB_URL:
        Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture
def session(engine):
    with sessionmaker(bind=engine)() as s:
        yield s


@pytest.fixture
def client(engine):
    Session = sessionmaker(bind=engine)

    # The server judges expiry against the UTC date, so the fixture must too.
    # (date.today() is the LOCAL date and broke these tests between 00:00 and 05:30 IST.)
    today = datetime.now(timezone.utc).date()

    with Session() as s:
        m = Manufacturer(name="Test Pharma", license_no="LIC-1")
        s.add(m); s.flush()
        ok = Batch(manufacturer_id=m.id, batch_no="B1", colour="Red",
                   manufactured_on=today - timedelta(days=30),
                   expires_on=today + timedelta(days=365))
        old = Batch(manufacturer_id=m.id, batch_no="B0", colour="Blue",
                    manufactured_on=today - timedelta(days=800),
                    expires_on=today - timedelta(days=1))
        s.add_all([ok, old]); s.flush()
        s.add_all([Product(batch_id=ok.id, serial="S-OK", hash=GOOD_HASH),
                   Product(batch_id=old.id, serial="S-OLD", hash=EXPIRED_HASH)])
        s.commit()

    def override():
        with Session() as db:
            yield db

    app.dependency_overrides[get_db] = override
    verify_limiter.reset()
    verify_limiter.max_requests = 30
    c = TestClient(app)
    c.session_factory = Session
    yield c
    app.dependency_overrides.clear()