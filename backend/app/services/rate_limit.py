"""Small in-memory sliding-window rate limiter.

Good enough for one server process. If the API is ever run with several
workers, move the counters to Redis (each worker has its own memory).
"""
import threading
import time
from collections import deque

from fastapi import HTTPException, Request

from app.config import get_settings


class RateLimiter:
    def __init__(self, max_requests: int = 30, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window = window_seconds
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def check(self, key: str) -> int | None:
        """Record a hit. Returns None if allowed, else seconds until retry."""
        now = time.monotonic()
        with self._lock:
            hits = self._hits.setdefault(key, deque())
            while hits and now - hits[0] >= self.window:
                hits.popleft()
            if len(hits) >= self.max_requests:
                return int(self.window - (now - hits[0])) + 1
            hits.append(now)

            if len(self._hits) > 10_000:  # keep memory bounded
                self._hits = {k: v for k, v in self._hits.items() if v and now - v[-1] < self.window}
            return None

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


verify_limiter = RateLimiter(max_requests=30, window_seconds=60)


def client_ip(request: Request) -> str:
    """Address of the caller.

    Behind a trusted reverse proxy (BEHIND_PROXY=true) the proxy appends the
    real client address to X-Forwarded-For, so the LAST entry is the one to
    trust. Anything earlier in the header can be forged by the client.
    """
    if get_settings().behind_proxy:
        forwarded = request.headers.get("x-forwarded-for", "")
        parts = [p.strip() for p in forwarded.split(",") if p.strip()]
        if parts:
            return parts[-1]
    return request.client.host if request.client else "unknown"


def verify_rate_limit(request: Request) -> None:
    """FastAPI dependency for the verify endpoint."""
    retry_after = verify_limiter.check(client_ip(request))
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail="Too many verification attempts. Please wait and try again.",
            headers={"Retry-After": str(retry_after)},
        )