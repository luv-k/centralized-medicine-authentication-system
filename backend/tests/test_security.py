import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.config import get_settings
from app.security import require_admin_key


@pytest.fixture
def admin_client(monkeypatch):
    monkeypatch.setenv("ADMIN_API_KEY", "secret-123")
    get_settings.cache_clear()
    app = FastAPI()

    @app.get("/protected", dependencies=[Depends(require_admin_key)])
    def protected():
        return {"ok": True}

    yield TestClient(app)
    get_settings.cache_clear()


def test_missing_key_rejected(admin_client):
    assert admin_client.get("/protected").status_code == 401


def test_wrong_key_rejected(admin_client):
    assert admin_client.get("/protected", headers={"X-API-Key": "nope"}).status_code == 401


def test_right_key_accepted(admin_client):
    r = admin_client.get("/protected", headers={"X-API-Key": "secret-123"})
    assert r.status_code == 200


def test_default_key_refused_in_production(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("HMAC_SECRET", "real-secret")
    monkeypatch.setenv("ADMIN_API_KEY", "change-me-too")
    get_settings.cache_clear()
    app = FastAPI()

    @app.get("/protected", dependencies=[Depends(require_admin_key)])
    def protected():
        return {"ok": True}

    r = TestClient(app).get("/protected", headers={"X-API-Key": "change-me-too"})
    assert r.status_code == 503
    get_settings.cache_clear()