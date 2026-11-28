import logging

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas import VerifyRequest, VerifyResponse
from app.services.rate_limit import client_ip, verify_rate_limit
from app.services.verification import hash_ip, verify_hash

log = logging.getLogger(__name__)
router = APIRouter(tags=["verify"])


@router.post("/verify", response_model=VerifyResponse, dependencies=[Depends(verify_rate_limit)])
def verify(payload: VerifyRequest, request: Request, db: Session = Depends(get_db)):
    try:
        return verify_hash(db, payload.hash_key, hash_ip(client_ip(request)))
    except SQLAlchemyError:
        db.rollback()
        log.exception("verify: database error")
        raise HTTPException(status_code=503, detail="Service temporarily unavailable. Please try again.")