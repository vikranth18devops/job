"""Monetization Engine (Models A, B, C, D), Entitlements, Billing, Payments & Contracts models."""
from __future__ import annotations

from datetime import datetime
from sqlalchemy import (
    Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, TimestampMixin
from app.core.types import GUID, JSONType, new_uuid


class MonetizationConfig(Base, TimestampMixin):
    """Master Admin toggles allowing all 4 monetization strategies simultaneously."""
    __tablename__ = "monetization_config"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    key: Mapped[str] = mapped_column(String(40), unique=True, default="global")
    model_a_subscriptions_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    model_b_free_mode_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    model_c_pay_per_job_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    model_d_enterprise_enabled: Mapped[bool] = mapped_column(Boolean, default=True)

    free_job_posting_limit: Mapped[int] = mapped_column(Integer, default=3)
    free_recruiter_seat_limit: Mapped[int] = mapped_column(Integer, default=2)
    single_job_price_inr: Mapped[int] = mapped_column(Integer, default=1999)
    featured_job_price_inr: Mapped[int] = mapped_column(Integer, default=4999)
    urgent_hiring_price_inr: Mapped[int] = mapped_column(Integer, default=2999)
    single_job_price_usd: Mapped[int] = mapped_column(Integer, default=29)
    default_tax_pct: Mapped[float] = mapped_column(Float, default=18.0)  # GST India
    promotional_free_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class SubscriptionPlan(Base, TimestampMixin):
    __tablename__ = "subscription_plans"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    code: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    tier: Mapped[str] = mapped_column(String(40), default="starter")  # free|starter|professional|business|premium|custom|enterprise
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    billing_cycle: Mapped[str] = mapped_column(String(32), default="monthly")  # monthly|quarterly|annual
    price_inr: Mapped[int] = mapped_column(Integer, default=0)
    price_usd: Mapped[int] = mapped_column(Integer, default=0)
    country_pricing: Mapped[dict] = mapped_column(JSONType(), default=dict)
    trial_days: Mapped[int] = mapped_column(Integer, default=0)
    grace_period_days: Mapped[int] = mapped_column(Integer, default=7)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=1)

    entitlements: Mapped[list["PlanEntitlement"]] = relationship(back_populates="plan", cascade="all, delete-orphan")


class PlanEntitlement(Base, TimestampMixin):
    __tablename__ = "plan_entitlements"
    __table_args__ = (UniqueConstraint("plan_id", "feature_key", name="uq_plan_feature"),)

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    plan_id: Mapped[str] = mapped_column(GUID(), ForeignKey("subscription_plans.id", ondelete="CASCADE"), index=True, nullable=False)
    feature_key: Mapped[str] = mapped_column(String(80), nullable=False)  # job_postings|recruiter_seats|resume_db_views|ai_credits|analytics_level|api_access|sso|white_label
    limit_value: Mapped[int] = mapped_column(Integer, default=0)  # -1 = unlimited
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True)

    plan: Mapped["SubscriptionPlan"] = relationship(back_populates="entitlements")


class Subscription(Base, TimestampMixin):
    __tablename__ = "subscriptions"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    plan_id: Mapped[str] = mapped_column(GUID(), ForeignKey("subscription_plans.id", ondelete="RESTRICT"), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="active", index=True)  # trialing|active|past_due|grace_period|cancelled|expired
    billing_cycle: Mapped[str] = mapped_column(String(32), default="monthly")
    auto_renew: Mapped[bool] = mapped_column(Boolean, default=True)
    current_period_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    current_period_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    currency: Mapped[str] = mapped_column(String(8), default="INR")
    amount: Mapped[int] = mapped_column(Integer, default=0)


class JobPostingCredit(Base, TimestampMixin):
    __tablename__ = "job_posting_credits"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    credit_type: Mapped[str] = mapped_column(String(40), default="standard")  # standard|featured|urgent|bulk
    balance: Mapped[int] = mapped_column(Integer, default=0)
    total_purchased: Mapped[int] = mapped_column(Integer, default=0)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CreditTransaction(Base, TimestampMixin):
    __tablename__ = "credit_transactions"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    credit_type: Mapped[str] = mapped_column(String(40), default="standard")
    delta: Mapped[int] = mapped_column(Integer, nullable=False)  # +purchase / -consume
    balance_after: Mapped[int] = mapped_column(Integer, default=0)
    reason: Mapped[str] = mapped_column(String(255), nullable=False)
    reference_id: Mapped[str | None] = mapped_column(String(120), nullable=True)


class Coupon(Base, TimestampMixin):
    __tablename__ = "coupons"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    code: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    description: Mapped[str | None] = mapped_column(String(255), nullable=True)
    discount_type: Mapped[str] = mapped_column(String(20), default="percent")  # percent|fixed
    discount_value: Mapped[float] = mapped_column(Float, nullable=False)
    max_uses: Mapped[int] = mapped_column(Integer, default=100)
    used_count: Mapped[int] = mapped_column(Integer, default=0)
    valid_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Invoice(Base, TimestampMixin):
    __tablename__ = "invoices"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    invoice_number: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    subscription_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("subscriptions.id", ondelete="SET NULL"), nullable=True)
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    subtotal: Mapped[int] = mapped_column(Integer, default=0)
    discount_amount: Mapped[int] = mapped_column(Integer, default=0)
    tax_amount: Mapped[int] = mapped_column(Integer, default=0)
    total_amount: Mapped[int] = mapped_column(Integer, default=0)
    currency: Mapped[str] = mapped_column(String(8), default="INR")
    status: Mapped[str] = mapped_column(String(32), default="pending")  # pending|paid|refunded|void
    line_items: Mapped[list] = mapped_column(JSONType(), default=list)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Payment(Base, TimestampMixin):
    __tablename__ = "payments"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    invoice_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("invoices.id", ondelete="SET NULL"), nullable=True)
    provider: Mapped[str] = mapped_column(String(32), default="razorpay")  # razorpay|stripe|manual_enterprise
    provider_order_id: Mapped[str | None] = mapped_column(String(160), unique=True, nullable=True)
    provider_payment_id: Mapped[str | None] = mapped_column(String(160), unique=True, nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="INR")
    status: Mapped[str] = mapped_column(String(32), default="pending", index=True)  # pending|requires_credentials|captured|failed|refunded
    purpose: Mapped[str] = mapped_column(String(64), default="subscription")  # subscription|job_credit|featured_job|enterprise
    metadata_json: Mapped[dict] = mapped_column(JSONType(), default=dict)


class PaymentEvent(Base, TimestampMixin):
    """Idempotent webhook event store."""
    __tablename__ = "payment_events"
    __table_args__ = (UniqueConstraint("provider", "event_id", name="uq_payment_webhook_event"),)

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    event_id: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    event_type: Mapped[str] = mapped_column(String(120), nullable=False)
    signature_valid: Mapped[bool] = mapped_column(Boolean, default=False)
    processed: Mapped[bool] = mapped_column(Boolean, default=False)
    payload: Mapped[dict] = mapped_column(JSONType(), default=dict)


class Refund(Base, TimestampMixin):
    __tablename__ = "refunds"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    payment_id: Mapped[str] = mapped_column(GUID(), ForeignKey("payments.id", ondelete="CASCADE"), index=True, nullable=False)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="INR")
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="processed")
    processed_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


class EnterpriseContract(Base, TimestampMixin):
    __tablename__ = "enterprise_contracts"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    contract_number: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    annual_value: Mapped[int] = mapped_column(Integer, default=0)
    currency: Mapped[str] = mapped_column(String(8), default="INR")
    job_posting_limit: Mapped[int] = mapped_column(Integer, default=-1)  # -1 unlimited
    recruiter_seat_limit: Mapped[int] = mapped_column(Integer, default=50)
    branches_limit: Mapped[int] = mapped_column(Integer, default=10)
    sso_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    white_label_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    api_access_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    sla_tier: Mapped[str] = mapped_column(String(40), default="99.9% Priority")
    start_date: Mapped[str] = mapped_column(String(32), nullable=False)
    end_date: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="active")
    custom_terms: Mapped[str | None] = mapped_column(Text, nullable=True)


class RevenueStream(Base, TimestampMixin):
    __tablename__ = "revenue_streams"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    price_inr: Mapped[int] = mapped_column(Integer, default=0)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
