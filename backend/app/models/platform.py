"""Notifications, Messages, Support, AI Engine, Audit Logs, Moderation, CMS & Security models."""
from __future__ import annotations

from datetime import datetime
from sqlalchemy import (
    Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin
from app.core.types import GUID, JSONType, new_uuid


# Communication & Notifications
class Notification(Base, TimestampMixin):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    event_type: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    channel: Mapped[str] = mapped_column(String(32), default="in_app")  # in_app|email|sms|whatsapp|push
    action_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    metadata_json: Mapped[dict] = mapped_column(JSONType(), default=dict)


class NotificationTemplate(Base, TimestampMixin):
    __tablename__ = "notification_templates"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    code: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    channel: Mapped[str] = mapped_column(String(32), default="email")
    subject: Mapped[str | None] = mapped_column(String(255), nullable=True)
    body_template: Mapped[str] = mapped_column(Text, nullable=False)
    placeholders: Mapped[list] = mapped_column(JSONType(), default=list)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class NotificationDeliveryLog(Base, TimestampMixin):
    __tablename__ = "notification_delivery_logs"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    notification_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("notifications.id", ondelete="SET NULL"), nullable=True)
    channel: Mapped[str] = mapped_column(String(32), nullable=False)
    recipient: Mapped[str] = mapped_column(String(255), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="queued")  # delivered|queued|skipped_no_credentials|failed
    attempt_count: Mapped[int] = mapped_column(Integer, default=1)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)


class NotificationPreference(Base, TimestampMixin):
    __tablename__ = "notification_preferences"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    email_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    sms_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    whatsapp_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    push_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    in_app_enabled: Mapped[bool] = mapped_column(Boolean, default=True)


class Message(Base, TimestampMixin):
    __tablename__ = "messages"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    application_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("applications.id", ondelete="SET NULL"), index=True, nullable=True)
    sender_user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    recipient_user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    subject: Mapped[str | None] = mapped_column(String(200), nullable=True)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)


# Support & Moderation
class SupportTicket(Base, TimestampMixin):
    __tablename__ = "support_tickets"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    ticket_number: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    user_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    company_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="SET NULL"), nullable=True)
    category: Mapped[str] = mapped_column(String(64), default="general")  # general|billing|complaint|fraud|job_report|technical
    priority: Mapped[str] = mapped_column(String(32), default="medium")  # low|medium|high|critical
    status: Mapped[str] = mapped_column(String(32), default="open", index=True)  # open|in_progress|escalated|resolved|closed
    subject: Mapped[str] = mapped_column(String(240), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    assigned_to_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    sla_due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    resolution_notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class TicketComment(Base, TimestampMixin):
    __tablename__ = "ticket_comments"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    ticket_id: Mapped[str] = mapped_column(GUID(), ForeignKey("support_tickets.id", ondelete="CASCADE"), index=True, nullable=False)
    author_user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_internal: Mapped[bool] = mapped_column(Boolean, default=False)


class ModerationCase(Base, TimestampMixin):
    __tablename__ = "moderation_cases"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    resource_type: Mapped[str] = mapped_column(String(40), index=True, nullable=False)  # job|company|review|candidate
    resource_id: Mapped[str] = mapped_column(GUID(), index=True, nullable=False)
    reported_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reason: Mapped[str] = mapped_column(String(255), nullable=False)
    severity: Mapped[str] = mapped_column(String(32), default="medium")
    status: Mapped[str] = mapped_column(String(32), default="open", index=True)  # open|reviewing|action_taken|dismissed
    resolution: Mapped[str | None] = mapped_column(Text, nullable=True)
    resolved_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


# AI Engine
class AIProvider(Base, TimestampMixin):
    __tablename__ = "ai_providers"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)  # openai|azure_openai|anthropic|gemini|local
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    endpoint_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    credentials_configured: Mapped[bool] = mapped_column(Boolean, default=False)
    timeout_seconds: Mapped[int] = mapped_column(Integer, default=20)
    monthly_budget_usd: Mapped[float] = mapped_column(Float, default=100.0)


class AIModel(Base, TimestampMixin):
    __tablename__ = "ai_models"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    provider_code: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    model_id: Mapped[str] = mapped_column(String(120), nullable=False)
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    max_tokens: Mapped[int] = mapped_column(Integer, default=2048)
    cost_per_1k_tokens: Mapped[float] = mapped_column(Float, default=0.002)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class AIConfiguration(Base, TimestampMixin):
    __tablename__ = "ai_configurations"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    feature_key: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)  # resume_parse|jd_generate|match_score|interview_questions|suspicious_job|...
    primary_provider: Mapped[str] = mapped_column(String(40), default="openai")
    primary_model: Mapped[str] = mapped_column(String(120), default="gpt-4o-mini")
    fallback_provider: Mapped[str] = mapped_column(String(40), default="deterministic_fallback")
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    token_limit: Mapped[int] = mapped_column(Integer, default=2000)


class AIMatchResult(Base, TimestampMixin):
    __tablename__ = "ai_match_results"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    job_id: Mapped[str] = mapped_column(GUID(), ForeignKey("jobs.id", ondelete="CASCADE"), index=True, nullable=False)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    score: Mapped[int] = mapped_column(Integer, default=0)
    matched_skills: Mapped[list] = mapped_column(JSONType(), default=list)
    missing_skills: Mapped[list] = mapped_column(JSONType(), default=list)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    disclaimer: Mapped[str] = mapped_column(
        String(255),
        default="Advisory compatibility estimate only. Final hiring decisions require human review.",
    )
    provider: Mapped[str] = mapped_column(String(40), default="deterministic_fallback")
    model_version: Mapped[str] = mapped_column(String(120), default="skill-overlap-v1")


class AIUsageLog(Base, TimestampMixin):
    __tablename__ = "ai_usage_logs"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    user_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    company_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="SET NULL"), nullable=True)
    feature_key: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    provider: Mapped[str] = mapped_column(String(40), nullable=False)
    model_name: Mapped[str] = mapped_column(String(120), nullable=False)
    mode: Mapped[str] = mapped_column(String(32), default="fallback")  # live_provider|fallback
    tokens_used: Mapped[int] = mapped_column(Integer, default=0)
    estimated_cost_usd: Mapped[float] = mapped_column(Float, default=0.0)
    injection_flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(32), default="success")


# Administration, Audit, CMS, Integrations, Privacy (DPDP)
class AuditLog(Base):
    """Append-only immutable audit trail."""
    __tablename__ = "audit_logs"
    __table_args__ = (Index("ix_audit_resource", "resource_type", "resource_id"),)

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    actor_user_id: Mapped[str | None] = mapped_column(GUID(), nullable=True, index=True)
    actor_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    actor_role: Mapped[str | None] = mapped_column(String(80), nullable=True)
    company_id: Mapped[str | None] = mapped_column(GUID(), nullable=True, index=True)
    action: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    resource_type: Mapped[str] = mapped_column(String(80), nullable=False)
    resource_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    previous_value: Mapped[dict | None] = mapped_column(JSONType(), nullable=True)
    new_value: Mapped[dict | None] = mapped_column(JSONType(), nullable=True)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    request_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    outcome: Mapped[str] = mapped_column(String(32), default="success")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)


class PlatformSetting(Base, TimestampMixin):
    __tablename__ = "platform_settings"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    key: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    category: Mapped[str] = mapped_column(String(64), default="general")
    value_json: Mapped[dict] = mapped_column(JSONType(), default=dict)
    description: Mapped[str | None] = mapped_column(String(255), nullable=True)


class CMSPage(Base, TimestampMixin):
    __tablename__ = "cms_pages"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    slug: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="published")


class Banner(Base, TimestampMixin):
    __tablename__ = "banners"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    subtitle: Mapped[str | None] = mapped_column(String(300), nullable=True)
    cta_text: Mapped[str | None] = mapped_column(String(80), nullable=True)
    cta_url: Mapped[str | None] = mapped_column(String(300), nullable=True)
    portal: Mapped[str] = mapped_column(String(32), default="candidate")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class ConsentRecord(Base, TimestampMixin):
    __tablename__ = "consent_records"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    consent_type: Mapped[str] = mapped_column(String(64), nullable=False)  # terms|privacy|marketing|ai_processing|interview_recording
    version: Mapped[str] = mapped_column(String(24), default="1.0")
    granted: Mapped[bool] = mapped_column(Boolean, default=True)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)


class DataDeletionRequest(Base, TimestampMixin):
    __tablename__ = "data_deletion_requests"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="requested")  # requested|reviewing|completed|cancelled
    processed_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


class IntegrationConfig(Base, TimestampMixin):
    __tablename__ = "integration_configs"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(64), default="auth")  # auth|calendar|video|messaging|payments|storage|job_board
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    credentials_status: Mapped[str] = mapped_column(String(40), default="missing_credentials")
    required_env_vars: Mapped[list] = mapped_column(JSONType(), default=list)
    config_meta: Mapped[dict] = mapped_column(JSONType(), default=dict)
