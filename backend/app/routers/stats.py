from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas import StatsResponse
from app.security import require_admin_key
from app.services.reports import build_stats

router = APIRouter(tags=["stats"], dependencies=[Depends(require_admin_key)])


@router.get("/stats", response_model=StatsResponse)
def stats(db: Session = Depends(get_db)):
    """Dashboard numbers for the admin console."""
    return build_stats(db)