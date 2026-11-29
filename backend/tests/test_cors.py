from starlette.middleware.cors import CORSMiddleware

from app.main import app


def test_retry_after_is_readable_by_browsers():
    cors = next(m for m in app.user_middleware if m.cls is CORSMiddleware)
    assert "Retry-After" in cors.kwargs["expose_headers"]