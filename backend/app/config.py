"""Single source of truth for configuration and file paths.

Every path in the backend is resolved from BACKEND_DIR, never from the
current working directory, so the app behaves the same no matter where it
is launched from. Nothing else in the codebase may hardcode a path.
"""
from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent  # .../backend


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    # PostgreSQL is the real database. SQLite is only supported for throwaway
    # local experiments (DATABASE_URL=sqlite:///./data/medauth.db).
    database_url: str = "postgresql+psycopg://medauth:medauth@localhost:5432/medauth"
    db_pool_size: int = 10        # connections kept open per server process
    db_max_overflow: int = 20     # extra connections allowed during bursts
    hmac_secret: str = "change-me"
    cors_origins: str = "http://localhost:5173"  # comma-separated
    admin_api_key: str = "change-me-too"
    # Set to true ONLY when the API runs behind a reverse proxy you control
    # (nginx, Render, Railway, ...) that sets X-Forwarded-For. Otherwise clients
    # could fake their IP and dodge the rate limit and suspicious-scan checks.
    behind_proxy: bool = False

    @field_validator("database_url", mode="after")
    @classmethod
    def _normalize_database_url(cls, v: str) -> str:
        """Hosted providers (Neon, Supabase, ...) hand out postgres:// or postgresql://.
        We use the psycopg 3 driver, so rewrite the start to postgresql+psycopg://.
        A relative SQLite path would depend on the current directory; pin it to backend/."""
        for plain in ("postgres://", "postgresql://"):
            if v.startswith(plain):
                v = "postgresql+psycopg://" + v[len(plain):]
                break
        prefix = "sqlite:///"
        if v.startswith(prefix) and v != "sqlite://" and not v.startswith("sqlite:///:memory:"):
            path = Path(v[len(prefix):])
            if not path.is_absolute():
                return prefix + (BACKEND_DIR / path).resolve().as_posix()
        return v

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() == "production"


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    if settings.is_production and settings.hmac_secret == "change-me":
        raise RuntimeError("HMAC_SECRET must be set in production")
    return settings