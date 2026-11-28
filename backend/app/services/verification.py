import hashlib
import hmac
import logging
import re
from datetime import datetime, timezone

from sqlalchemy import distinct, func, select, update
from sqlalchemy.orm import Session, joinedload

from app.config import get_settings
from app.models import Batch, Product, ScanLog
from app.schemas import ProductInfo, VerifyResponse

log = logging.getLogger(__name__)

HASH_RE = re.compile(r"^[0-9a-f]{64}$")  # HMAC-SHA256 hex

# A genuine pack is scanned by a few people (patient, pharmacist, ...).
# A copied QR code on fake packs shows up as many scans from many places.
SUSPICIOUS_DISTINCT_IPS = 3   # scanned from this many different networks
SUSPICIOUS_SCAN_COUNT = 10    # or scanned this many times in total


def hash_ip(ip: str) -> str:
    """Keyed hash so raw IP addresses are never stored."""
    key = get_settings().hmac_secret.encode()
    return hmac.new(key, f"ip:{ip}".encode(), hashlib.sha256).hexdigest()


def _record_scan(db: Session, product: Product | None, result: str,
                 hash_key: str, ip_hash: str | None, now: datetime) -> None:
    db.add(ScanLog(
        product_id=product.id if product else None,
        hash_prefix=hash_key[:12],      # never store full unknown input
        result=result,
        ip_hash=ip_hash,
        scanned_at=now,
    ))


def verify_hash(db: Session, raw_hash: str, ip_hash: str | None = None) -> VerifyResponse:
    now = datetime.now(timezone.utc)
    hash_key = raw_hash.strip().lower()

    product = None
    if HASH_RE.match(hash_key):  # malformed input can't match, skip the query
        product = db.scalars(
            select(Product)
            .options(joinedload(Product.batch).joinedload(Batch.manufacturer))
            .where(Product.hash == hash_key)
        ).first()

    if product is None:
        _record_scan(db, None, "unknown", hash_key, ip_hash, now)
        db.commit()
        log.info("verify: unknown hash prefix=%s", hash_key[:8])
        return VerifyResponse(
            valid=False, status="unknown",
            message="This code is not recognised. The medicine may be counterfeit.",
        )

    batch = product.batch
    info = ProductInfo(
        serial=product.serial,
        batch_no=batch.batch_no,
        manufactured_on=batch.manufactured_on,
        expires_on=batch.expires_on,
        colour=batch.colour,
        manufacturer_name=batch.manufacturer.name,
        manufacturer_license_no=batch.manufacturer.license_no,
    )
    product_id = product.id

    # Count this scan atomically (safe under concurrent scans), then judge.
    db.execute(
        update(Product)
        .where(Product.id == product_id)
        .values(scan_count=Product.scan_count + 1,
                first_scanned_at=func.coalesce(Product.first_scanned_at, now))
    )
    scan_count, first_scanned_at = db.execute(
        select(Product.scan_count, Product.first_scanned_at).where(Product.id == product_id)
    ).one()

    db.flush()
    distinct_ips = db.scalar(
        select(func.count(distinct(ScanLog.ip_hash))).where(ScanLog.product_id == product_id)
    ) or 0
    if ip_hash is not None:  # this scan isn't in scan_logs yet
        already_seen = db.scalar(
            select(func.count(ScanLog.id)).where(
                ScanLog.product_id == product_id, ScanLog.ip_hash == ip_hash)
        )
        if not already_seen:
            distinct_ips += 1

    if batch.expires_on < now.date():
        status, valid = "expired", False
        message = "This medicine is genuine but has expired. Do not use it."
    elif distinct_ips >= SUSPICIOUS_DISTINCT_IPS or scan_count >= SUSPICIOUS_SCAN_COUNT:
        status, valid = "suspicious", False
        message = ("This code has been scanned many times from different places. "
                   "The pack may be a copy. Check with your pharmacist before use.")
    else:
        status, valid = "genuine", True
        message = "This medicine is genuine."

    _record_scan(db, product, status, hash_key, ip_hash, now)
    db.commit()
    log.info("verify: %s serial=%s scans=%s ips=%s", status, info.serial, scan_count, distinct_ips)
    return VerifyResponse(valid=valid, status=status, message=message, product=info,
                          scan_count=scan_count, first_scanned_at=first_scanned_at)