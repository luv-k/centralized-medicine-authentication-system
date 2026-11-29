from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator

MAX_BATCH_QUANTITY = 5000


class VerifyRequest(BaseModel):
    hash_key: str = Field(min_length=1, max_length=256)


class ProductInfo(BaseModel):
    serial: str
    batch_no: str
    manufactured_on: date
    expires_on: date
    colour: str | None
    manufacturer_name: str
    manufacturer_license_no: str


VerifyStatus = Literal["genuine", "expired", "suspicious", "unknown"]


class VerifyResponse(BaseModel):
    valid: bool                     # True only when status == "genuine"
    status: VerifyStatus
    message: str
    product: ProductInfo | None = None
    scan_count: int = 0             # includes this scan
    first_scanned_at: datetime | None = None


class BatchCreate(BaseModel):
    manufacturer_name: str = Field(min_length=1, max_length=200)
    manufacturer_license_no: str = Field(min_length=1, max_length=100)
    batch_no: str = Field(min_length=1, max_length=100)
    manufactured_on: date
    expires_on: date
    colour: str | None = Field(default=None, max_length=100)
    quantity: int = Field(ge=1, le=MAX_BATCH_QUANTITY)

    @model_validator(mode="after")
    def _expiry_after_manufacture(self):
        if self.expires_on <= self.manufactured_on:
            raise ValueError("expires_on must be later than manufactured_on")
        return self


# ---- admin: batch list and dashboard stats (Phase 7A)

class BatchSummary(BaseModel):
    id: int
    batch_no: str
    manufacturer_name: str
    manufacturer_license_no: str
    manufactured_on: date
    expires_on: date
    colour: str | None
    created_at: datetime
    product_count: int
    scanned_count: int       # packs scanned at least once
    suspicious_count: int    # packs with at least one suspicious scan


class BatchPage(BaseModel):
    total: int
    limit: int
    offset: int
    items: list[BatchSummary]


class StatsTotals(BaseModel):
    manufacturers: int
    batches: int
    products: int
    scanned_products: int
    scans: int


class DailyScans(BaseModel):
    date: date               # UTC day
    genuine: int = 0
    expired: int = 0
    suspicious: int = 0
    unknown: int = 0


class SuspiciousScan(BaseModel):
    scanned_at: datetime
    serial: str
    batch_no: str
    scan_count: int          # the pack's total scans so far


class StatsResponse(BaseModel):
    totals: StatsTotals
    scans_last_24h: int
    daily: list[DailyScans]  # last 7 UTC days, oldest first, zero-filled
    recent_suspicious: list[SuspiciousScan]