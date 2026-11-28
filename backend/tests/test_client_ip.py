import pytest
from starlette.requests import Request

from app.config import get_settings
from app.services.rate_limit import client_ip


def make_request(forwarded: str | None = None) -> Request:
    headers = [(b"x-forwarded-for", forwarded.encode())] if forwarded else []
    return Request({"type": "http", "headers": headers, "client": ("9.9.9.9", 1234)})


@pytest.fixture(autouse=True)
def _reset_settings():
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_header_is_ignored_by_default(monkeypatch):
    monkeypatch.setenv("BEHIND_PROXY", "false")
    assert client_ip(make_request("1.1.1.1")) == "9.9.9.9"


def test_last_forwarded_entry_is_used_behind_proxy(monkeypatch):
    monkeypatch.setenv("BEHIND_PROXY", "true")
    # client sent a fake first entry, the proxy appended the real address
    assert client_ip(make_request("6.6.6.6, 203.0.113.7")) == "203.0.113.7"


def test_falls_back_when_header_missing(monkeypatch):
    monkeypatch.setenv("BEHIND_PROXY", "true")
    assert client_ip(make_request()) == "9.9.9.9"