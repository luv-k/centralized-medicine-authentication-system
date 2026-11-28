"""API-key protection for manufacturer-only endpoints (used from Phase 5)."""
import hmac
import logging

from fastapi import Header, HTTPException

from app.config import get_settings

log = logging.getLogger(__name__)

_DEFAULT_KEY = "change-me-too"


def require_admin_key(x_api_key: str | None = Header(default=None)) -> None:
    settings = get_settings()

    if settings.is_production and settings.admin_api_key == _DEFAULT_KEY:
        log.error("ADMIN_API_KEY is still the default; refusing admin requests")
        raise HTTPException(status_code=503, detail="Admin access is not configured.")

    # constant-time comparison so the key can't be guessed from response timing
    if not x_api_key or not hmac.compare_digest(x_api_key, settings.admin_api_key):
        raise HTTPException(status_code=401, detail="Invalid or missing API key.")