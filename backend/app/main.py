import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import batches, health, stats, verify

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

settings = get_settings()

app = FastAPI(title="Medicine Authentication API", version="0.7.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition", "X-Batch-Id", "X-Product-Count", "Retry-After"],
)

app.include_router(health.router)
app.include_router(verify.router, prefix="/api/v1")
app.include_router(batches.router, prefix="/api/v1")
app.include_router(stats.router, prefix="/api/v1")