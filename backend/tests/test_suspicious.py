from app.services.verification import (
    SUSPICIOUS_DISTINCT_IPS, SUSPICIOUS_SCAN_COUNT, verify_hash,
)
from tests.conftest import EXPIRED_HASH, GOOD_HASH


def scan(client, ip, h=GOOD_HASH):
    with client.session_factory() as db:
        return verify_hash(db, h, ip_hash=ip)


def test_first_scan_reports_count(client):
    r = scan(client, "ip1")
    assert r.status == "genuine" and r.scan_count == 1 and r.first_scanned_at is not None


def test_same_person_scanning_twice_is_fine(client):
    scan(client, "ip1")
    r = scan(client, "ip1")
    assert r.status == "genuine" and r.scan_count == 2


def test_many_different_networks_is_suspicious(client):
    results = [scan(client, f"ip{i}") for i in range(SUSPICIOUS_DISTINCT_IPS)]
    assert [r.status for r in results[:-1]] == ["genuine"] * (SUSPICIOUS_DISTINCT_IPS - 1)
    assert results[-1].status == "suspicious" and results[-1].valid is False
    assert results[-1].product is not None


def test_too_many_total_scans_is_suspicious(client):
    results = [scan(client, "ip1") for _ in range(SUSPICIOUS_SCAN_COUNT)]
    assert results[-2].status == "genuine"
    assert results[-1].status == "suspicious"


def test_expired_wins_over_suspicious(client):
    results = [scan(client, f"ip{i}", EXPIRED_HASH) for i in range(SUSPICIOUS_DISTINCT_IPS)]
    assert all(r.status == "expired" for r in results)


def test_one_pack_does_not_affect_another(client):
    for i in range(SUSPICIOUS_DISTINCT_IPS):
        scan(client, f"ip{i}")
    assert scan(client, "ip1", EXPIRED_HASH).scan_count == 1