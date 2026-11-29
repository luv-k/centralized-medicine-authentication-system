"""Read-only queries for the admin console (batch list and dashboard)."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import case, distinct, func, select
from sqlalchemy.orm import Session

from app.models import Batch, Manufacturer, Product, ScanLog
from app.schemas import (
    BatchPage, BatchSummary, DailyScans, StatsResponse, StatsTotals, SuspiciousScan,
)

RESULTS = ("genuine", "expired", "suspicious", "unknown")


def list_batches(db: Session, limit: int, offset: int) -> BatchPage:
    total = db.scalar(select(func.count(Batch.id))) or 0

    page = db.execute(
        select(Batch, Manufacturer.name, Manufacturer.license_no)
        .join(Manufacturer, Manufacturer.id == Batch.manufacturer_id)
        .order_by(Batch.created_at.desc(), Batch.id.desc())
        .limit(limit).offset(offset)
    ).all()
    ids = [b.id for b, _, _ in page]

    counts: dict[int, tuple[int, int]] = {}
    suspicious: dict[int, int] = {}
    if ids:  # only aggregate the batches on this page
        for batch_id, n, scanned in db.execute(
            select(Product.batch_id, func.count(Product.id),
                   func.sum(case((Product.scan_count > 0, 1), else_=0)))
            .where(Product.batch_id.in_(ids)).group_by(Product.batch_id)
        ):
            counts[batch_id] = (n, int(scanned or 0))
        for batch_id, n in db.execute(
            select(Product.batch_id, func.count(distinct(ScanLog.product_id)))
            .join(ScanLog, ScanLog.product_id == Product.id)
            .where(Product.batch_id.in_(ids), ScanLog.result == "suspicious")
            .group_by(Product.batch_id)
        ):
            suspicious[batch_id] = n

    items = [
        BatchSummary(
            id=b.id, batch_no=b.batch_no, manufacturer_name=name, manufacturer_license_no=lic,
            manufactured_on=b.manufactured_on, expires_on=b.expires_on, colour=b.colour,
            created_at=b.created_at,
            product_count=counts.get(b.id, (0, 0))[0],
            scanned_count=counts.get(b.id, (0, 0))[1],
            suspicious_count=suspicious.get(b.id, 0),
        )
        for b, name, lic in page
    ]
    return BatchPage(total=total, limit=limit, offset=offset, items=items)


def build_stats(db: Session) -> StatsResponse:
    now = datetime.now(timezone.utc)
    today = now.date()
    first_day = today - timedelta(days=6)
    window_start = datetime(first_day.year, first_day.month, first_day.day, tzinfo=timezone.utc)

    totals = StatsTotals(
        manufacturers=db.scalar(select(func.count(Manufacturer.id))) or 0,
        batches=db.scalar(select(func.count(Batch.id))) or 0,
        products=db.scalar(select(func.count(Product.id))) or 0,
        scanned_products=db.scalar(select(func.count(Product.id)).where(Product.scan_count > 0)) or 0,
        scans=db.scalar(select(func.count(ScanLog.id))) or 0,
    )
    last_24h = db.scalar(
        select(func.count(ScanLog.id)).where(ScanLog.scanned_at >= now - timedelta(hours=24))
    ) or 0

    # group by UTC day, whatever timezone the database server uses
    if db.get_bind().dialect.name == "postgresql":
        day = func.date(func.timezone("UTC", ScanLog.scanned_at))
    else:
        day = func.date(ScanLog.scanned_at)
    by_day = {first_day + timedelta(days=i): DailyScans(date=first_day + timedelta(days=i)) for i in range(7)}
    for d, result, n in db.execute(
        select(day, ScanLog.result, func.count(ScanLog.id))
        .where(ScanLog.scanned_at >= window_start).group_by(day, ScanLog.result)
    ):
        key = d if hasattr(d, "year") else datetime.strptime(str(d), "%Y-%m-%d").date()
        if key in by_day and result in RESULTS:
            setattr(by_day[key], result, n)

    recent = [
        SuspiciousScan(scanned_at=at, serial=serial, batch_no=batch_no, scan_count=scan_count)
        for at, serial, batch_no, scan_count in db.execute(
            select(ScanLog.scanned_at, Product.serial, Batch.batch_no, Product.scan_count)
            .join(Product, Product.id == ScanLog.product_id)
            .join(Batch, Batch.id == Product.batch_id)
            .where(ScanLog.result == "suspicious")
            .order_by(ScanLog.scanned_at.desc(), ScanLog.id.desc()).limit(20)
        )
    ]
    return StatsResponse(totals=totals, scans_last_24h=last_24h,
                         daily=list(by_day.values()), recent_suspicious=recent)