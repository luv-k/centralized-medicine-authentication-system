import logging
import re

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import Batch, Product
from app.schemas import BatchCreate, BatchPage
from app.security import require_admin_key
from app.services.batches import BatchExistsError, build_qr_zip, create_batch
from app.services.reports import list_batches

log = logging.getLogger(__name__)
router = APIRouter(prefix="/batches", tags=["batches"], dependencies=[Depends(require_admin_key)])


def _zip_response(content: bytes, batch_id: int, batch_no: str, count: int, status_code: int = 200) -> Response:
    safe = re.sub(r"[^A-Za-z0-9_.-]", "_", batch_no)
    return Response(
        content=content,
        status_code=status_code,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="batch-{batch_id}-{safe}.zip"',
            "X-Batch-Id": str(batch_id),
            "X-Product-Count": str(count),
        },
    )


@router.get("", response_model=BatchPage)
def list_batches_endpoint(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """Newest batches first, with scan counts. Paginated."""
    return list_batches(db, limit, offset)


@router.post("", status_code=201)
def create_batch_endpoint(payload: BatchCreate, db: Session = Depends(get_db)):
    """Create a batch and return its QR codes as a ZIP.

    Everything happens in one transaction: if anything fails (including
    building the ZIP) nothing is saved."""
    try:
        batch, rows = create_batch(db, payload, get_settings().hmac_secret)
        batch_id, batch_no = batch.id, batch.batch_no
        content = build_qr_zip(batch_no, rows)
        db.commit()
    except BatchExistsError as e:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(e))
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Batch already exists or conflicts with existing data.")
    except SQLAlchemyError:
        db.rollback()
        log.exception("batches: database error")
        raise HTTPException(status_code=503, detail="Service temporarily unavailable. Please try again.")
    except Exception:
        db.rollback()
        log.exception("batches: failed, nothing was saved")
        raise

    log.info("batches: created batch id=%s no=%s products=%s", batch_id, batch_no, len(rows))
    return _zip_response(content, batch_id, batch_no, len(rows), status_code=201)


@router.get("/{batch_id}/qrcodes")
def download_qrcodes(batch_id: int, db: Session = Depends(get_db)):
    """Re-download a batch's QR codes (rebuilt from the stored hashes)."""
    batch = db.get(Batch, batch_id)
    if batch is None:
        raise HTTPException(status_code=404, detail="Batch not found.")
    rows = [(p.serial, p.hash) for p in db.scalars(
        select(Product).where(Product.batch_id == batch_id).order_by(Product.id))]
    return _zip_response(build_qr_zip(batch.batch_no, rows), batch.id, batch.batch_no, len(rows))