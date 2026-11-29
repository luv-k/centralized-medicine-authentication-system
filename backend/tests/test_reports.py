from datetime import datetime, timezone

import pytest

from app.config import get_settings
from app.services.verification import verify_hash
from tests.conftest import EXPIRED_HASH, GOOD_HASH

KEY = {"X-API-Key": "test-admin-key"}


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("ADMIN_API_KEY", "test-admin-key")
    monkeypatch.setenv("HMAC_SECRET", "test-secret")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def scan(client, ip, h=GOOD_HASH):
    with client.session_factory() as db:
        return verify_hash(db, h, ip_hash=ip)


def test_both_endpoints_require_the_admin_key(client):
    assert client.get("/api/v1/batches").status_code == 401
    assert client.get("/api/v1/stats").status_code == 401
    assert client.get("/api/v1/stats", headers={"X-API-Key": "nope"}).status_code == 401


def test_batch_list_without_scans(client):
    body = client.get("/api/v1/batches", headers=KEY).json()
    assert body["total"] == 2 and body["limit"] == 20 and body["offset"] == 0
    assert [b["batch_no"] for b in body["items"]] == ["B0", "B1"]       # newest first
    b1 = body["items"][1]
    assert b1["manufacturer_name"] == "Test Pharma" and b1["manufacturer_license_no"] == "LIC-1"
    assert (b1["product_count"], b1["scanned_count"], b1["suspicious_count"]) == (1, 0, 0)


def test_batch_list_counts_scans_and_suspicious(client):
    for i in range(3):          # 3 different networks -> third scan is suspicious
        scan(client, f"ip{i}")
    scan(client, "ip1", EXPIRED_HASH)
    items = {b["batch_no"]: b for b in client.get("/api/v1/batches", headers=KEY).json()["items"]}
    assert (items["B1"]["scanned_count"], items["B1"]["suspicious_count"]) == (1, 1)
    assert (items["B0"]["scanned_count"], items["B0"]["suspicious_count"]) == (1, 0)


def test_pagination(client):
    first = client.get("/api/v1/batches?limit=1&offset=0", headers=KEY).json()
    second = client.get("/api/v1/batches?limit=1&offset=1", headers=KEY).json()
    assert first["total"] == second["total"] == 2
    assert [b["batch_no"] for b in first["items"]] == ["B0"]
    assert [b["batch_no"] for b in second["items"]] == ["B1"]
    assert client.get("/api/v1/batches?offset=5", headers=KEY).json()["items"] == []


@pytest.mark.parametrize("query", ["limit=0", "limit=101", "offset=-1", "limit=abc"])
def test_bad_pagination_is_422(client, query):
    assert client.get(f"/api/v1/batches?{query}", headers=KEY).status_code == 422


def test_stats_on_empty_activity(client):
    s = client.get("/api/v1/stats", headers=KEY).json()
    assert s["totals"] == {"manufacturers": 1, "batches": 2, "products": 2, "scanned_products": 0, "scans": 0}
    assert s["scans_last_24h"] == 0 and s["recent_suspicious"] == []
    assert len(s["daily"]) == 7 and all(d["genuine"] == 0 for d in s["daily"])


def test_stats_with_activity(client):
    for i in range(3):
        scan(client, f"ip{i}")                      # genuine, genuine, suspicious
    scan(client, "ip1", "c" * 64)                   # unknown
    scan(client, "ip1", EXPIRED_HASH)               # expired
    s = client.get("/api/v1/stats", headers=KEY).json()

    assert s["totals"]["scans"] == 5 and s["totals"]["scanned_products"] == 2
    assert s["scans_last_24h"] == 5

    assert len(s["daily"]) == 7
    today = datetime.now(timezone.utc).date().isoformat()
    assert s["daily"][-1]["date"] == today
    assert s["daily"][-1] == {"date": today, "genuine": 2, "expired": 1, "suspicious": 1, "unknown": 1}
    assert [d["date"] for d in s["daily"]] == sorted(d["date"] for d in s["daily"])

    assert len(s["recent_suspicious"]) == 1
    r = s["recent_suspicious"][0]
    assert (r["serial"], r["batch_no"], r["scan_count"]) == ("S-OK", "B1", 3)