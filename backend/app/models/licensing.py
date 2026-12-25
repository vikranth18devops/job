"""Company & Recruiter License management models (Candidates remain 100% free)."""
from __future__ import annotations

from datetime import datetime
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin
from app.core.types import GUID, JSONType, new_uuid


class License(Base, TimestampMixin):
    """Issued license for either a Company ('company') or an individual Recruiter ('recruiter')."""
    __tablename__ = "licenses"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    license_key: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    license_type: Mapped[str] = mapped_column(String(32), index=True, nullable=False)  # company | recruiter
    tier: Mapped[str] = mapped_column(String(64), default="company_standard")  # company_starter|company_growth|company_enterprise|recruiter_solo|recruiter_pro|recruiter_agency
    plan_name: Mapped[str] = mapped_column(String(160), nullable=False)

    company_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=True)
    user_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=True)

    status: Mapped[str] = mapped_column(String(32), default="active", index=True)  # active | pending | suspended | revoked | expired
    max_recruiter_seats: Mapped[int] = mapped_column(Integer, default=5)   # -1 = unlimited (company license)
    max_active_jobs: Mapped[int] = mapped_column(Integer, default=15)      # -1 = unlimited
    max_candidate_views: Mapped[int] = mapped_column(Integer, default=500) # -1 = unlimited
    price_inr: Mapped[int] = mapped_column(Integer, default=0)
    currency: Mapped[str] = mapped_column(String(8), default="INR")
    billing_cycle: Mapped[str] = mapped_column(String(32), default="annual")  # monthly|quarterly|annual

    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    valid_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    auto_renew: Mapped[bool] = mapped_column(Boolean, default=True)
    issued_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    features: Mapped[dict] = mapped_column(JSONType(), default=dict)


class LicenseAuditEvent(Base, TimestampMixin):
    __tablename__ = "license_audit_events"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    license_id: Mapped[str] = mapped_column(GUID(), ForeignKey("licenses.id", ondelete="CASCADE"), index=True, nullable=False)
    event_type: Mapped[str] = mapped_column(String(64), nullable=False)  # issued|activated|renewed|suspended|revoked|seat_assigned
    actor_user_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    details: Mapped[dict] = mapped_column(JSONType(), default=dict)
