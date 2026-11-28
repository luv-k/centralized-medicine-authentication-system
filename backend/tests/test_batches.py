import csv
import io
import zipfile
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.config import get_settings
from app.main import app
from app.models import Batch, Manufacturer, Product

URL = "/api/v1/batches"
KEY = {"X-API-Key": "test-admin-key"}


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("ADMIN_API_KEY", "test-admin-key")
    monkeypatch.setenv("HMAC_SECRET", "test-secret")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def body(**over):
    data = {
        "manufacturer_name": "Test Pharma", "manufacturer_license_no": "LIC-1", "batch_no": "NEW-1",
        "manufactured_on": str(date.today()), "expires_on": str(date.today() + timedelta(days=700)),
        "colour": "Green", "quantity": 3,
    }
    data.update(over)
    return data


def read_zip(resp):
    z = zipfile.ZipFile(io.BytesIO(resp.content))
    rows = list(csv.DictReader(io.StringIO(z.read("manifest.csv").decode())))
    return z, rows


def test_requires_admin_key(client):
    assert client.post(URL, json=body()).status_code == 401
    assert client.post(URL, json=body(), headers={"X-API-Key": "wrong"}).status_code == 401
    assert client.get(f"{URL}/1/qrcodes").status_code == 401


def test_create_batch_returns_zip_and_codes_verify(client):
    r = client.post(URL, json=body(quantity=3), headers=KEY)
    assert r.status_code == 201
    assert r.headers["content-type"] == "application/zip"
    assert r.headers["x-product-count"] == "3"

    z, rows = read_zip(r)
    pngs = [n for n in z.namelist() if n.endswith(".png")]
    assert len(rows) == 3 and len(pngs) == 3
    assert z.read(pngs[0])[:8] == b"\x89PNG\r\n\x1a\n"

    # end to end: a freshly generated code verifies as genuine
    v = client.post("/api/v1/verify", json={"hash_key": rows[0]["hash"]}).json()
    assert v["status"] == "genuine"
    assert v["product"]["batch_no"] == "NEW-1" and v["product"]["serial"] == rows[0]["serial"]


def test_existing_manufacturer_is_reused(client):
    assert client.post(URL, json=body(), headers=KEY).status_code == 201
    with client.session_factory() as s:
        assert s.scalar(select(func.count(Manufacturer.id))) == 1
        assert s.scalar(select(func.count(Batch.id))) == 3


def test_new_manufacturer_is_created(client):
    r = client.post(URL, json=body(manufacturer_license_no="LIC-2", manufacturer_name="Other Co"), headers=KEY)
    assert r.status_code == 201
    with client.session_factory() as s:
        assert s.scalar(select(func.count(Manufacturer.id))) == 2


def test_duplicate_batch_is_409(client):
    assert client.post(URL, json=body(), headers=KEY).status_code == 201
    r = client.post(URL, json=body(), headers=KEY)
    assert r.status_code == 409
    with client.session_factory() as s:
        assert s.scalar(select(func.count(Product.id))) == 2 + 3  # seed + first batch only


@pytest.mark.parametrize("bad", [
    {"quantity": 0}, {"quantity": 5001}, {"batch_no": ""},
    {"expires_on": str(date.today() - timedelta(days=1))},
    {"manufactured_on": "not-a-date"},
])
def test_validation_errors_are_422(client, bad):
    assert client.post(URL, json=body(**bad), headers=KEY).status_code == 422


def test_nothing_saved_if_zip_building_fails(client, monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("zip failed")
    monkeypatch.setattr("app.routers.batches.build_qr_zip", boom)
    safe_client = TestClient(app, raise_server_exceptions=False)
    assert safe_client.post(URL, json=body(), headers=KEY).status_code == 500
    with client.session_factory() as s:
        assert s.scalar(select(func.count(Batch.id))) == 2          # seed batches only
        assert s.scalar(select(func.count(Product.id))) == 2


def test_redownload_matches_stored_hashes(client):
    first = client.post(URL, json=body(quantity=2), headers=KEY)
    batch_id = int(first.headers["x-batch-id"])
    again = client.get(f"{URL}/{batch_id}/qrcodes", headers=KEY)
    assert again.status_code == 200
    _, rows1 = read_zip(first)
    _, rows2 = read_zip(again)
    assert {r["hash"] for r in rows1} == {r["hash"] for r in rows2}


def test_redownload_unknown_batch_is_404(client):
    assert client.get(f"{URL}/9999/qrcodes", headers=KEY).status_code == 404