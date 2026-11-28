from datetime import date, datetime, timezone

from sqlalchemy import (
    Date, DateTime, ForeignKey, Index, Integer, String, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Manufacturer(Base):
    __tablename__ = "manufacturers"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    license_no: Mapped[str] = mapped_column(String(100), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    batches: Mapped[list["Batch"]] = relationship(back_populates="manufacturer")


class Batch(Base):
    __tablename__ = "batches"
    __table_args__ = (UniqueConstraint("manufacturer_id", "batch_no"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    manufacturer_id: Mapped[int] = mapped_column(ForeignKey("manufacturers.id"))
    batch_no: Mapped[str] = mapped_column(String(100))
    manufactured_on: Mapped[date] = mapped_column(Date)
    expires_on: Mapped[date] = mapped_column(Date)
    colour: Mapped[str | None] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    manufacturer: Mapped[Manufacturer] = relationship(back_populates="batches")
    products: Mapped[list["Product"]] = relationship(back_populates="batch")


class Product(Base):
    """One physical pack. `hash` is what the QR code carries."""
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id"), index=True)
    serial: Mapped[str] = mapped_column(String(64), unique=True)
    hash: Mapped[str] = mapped_column(String(64), unique=True)  # unique => indexed
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    first_scanned_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    scan_count: Mapped[int] = mapped_column(Integer, default=0)

    batch: Mapped[Batch] = relationship(back_populates="products")
    scans: Mapped[list["ScanLog"]] = relationship(back_populates="product")


class ScanLog(Base):
    """Every verification attempt, including unknown hashes (product_id NULL)."""
    __tablename__ = "scan_logs"
    __table_args__ = (Index("ix_scan_logs_product_scanned", "product_id", "scanned_at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id"))
    hash_prefix: Mapped[str] = mapped_column(String(12))  # never store full unknown hashes
    result: Mapped[str] = mapped_column(String(30))  # genuine / unknown / expired / suspicious
    ip_hash: Mapped[str | None] = mapped_column(String(64))
    scanned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    product: Mapped[Product | None] = relationship(back_populates="scans")
