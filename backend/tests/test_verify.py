from sqlalchemy import select

from app.models import Product, ScanLog
from app.services.rate_limit import verify_limiter
from tests.conftest import EXPIRED_HASH, GOOD_HASH

URL = "/api/v1/verify"


def post(client, h):
    return client.post(URL, json={"hash_key": h})


def test_genuine(client):
    r = post(client, GOOD_HASH)
    assert r.status_code == 200
    body = r.json()
    assert body["valid"] is True and body["status"] == "genuine"
    assert body["product"]["serial"] == "S-OK"
    assert body["product"]["manufacturer_name"] == "Test Pharma"


def test_input_is_trimmed_and_case_insensitive(client):
    assert post(client, f"  {GOOD_HASH.upper()}\n").json()["status"] == "genuine"


def test_expired(client):
    body = post(client, EXPIRED_HASH).json()
    assert body["valid"] is False and body["status"] == "expired"
    assert body["product"]["serial"] == "S-OLD"


def test_unknown_and_malformed(client):
    for h in ("c" * 64, "not-a-hash", "' OR 1=1 --"):
        body = post(client, h).json()
        assert body["valid"] is False and body["status"] == "unknown"
        assert body["product"] is None


def test_empty_or_missing_is_422(client):
    assert client.post(URL, json={"hash_key": ""}).status_code == 422
    assert client.post(URL, json={}).status_code == 422
    assert client.post(URL, json={"hash_key": "x" * 300}).status_code == 422


def test_scans_are_recorded(client):
    post(client, GOOD_HASH); post(client, GOOD_HASH); post(client, "c" * 64)
    with client.session_factory() as s:
        p = s.scalars(select(Product).where(Product.serial == "S-OK")).one()
        assert p.scan_count == 2 and p.first_scanned_at is not None
        logs = s.scalars(select(ScanLog).order_by(ScanLog.id)).all()
        assert [l.result for l in logs] == ["genuine", "genuine", "unknown"]
        assert logs[2].product_id is None
        assert logs[0].ip_hash and "testclient" not in logs[0].ip_hash


def test_rate_limit(client):
    verify_limiter.max_requests = 3
    codes = [post(client, GOOD_HASH).status_code for _ in range(5)]
    assert codes == [200, 200, 200, 429, 429]
    assert "retry-after" in post(client, GOOD_HASH).headers