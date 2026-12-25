"""Employer, Company, Branches, Departments, Team Members, Verification, Reviews, Campus & Agency models."""
from __future__ import annotations

from datetime import datetime
from sqlalchemy import (
    Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, SoftDeleteMixin, TimestampMixin
from app.core.types import GUID, JSONType, new_uuid


class Company(Base, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "companies"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(240), index=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(240), unique=True, index=True, nullable=False)
    company_code: Mapped[str | None] = mapped_column(String(16), unique=True, index=True, nullable=True)  # e.g. KAL1, VAY1, SNA1
    owner_user_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    industry: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)
    company_size: Mapped[str | None] = mapped_column(String(64), nullable=True)
    founded_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    website: Mapped[str | None] = mapped_column(String(500), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    logo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    cover_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    brand_color: Mapped[str | None] = mapped_column(String(20), nullable=True)
    tagline: Mapped[str | None] = mapped_column(String(240), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    culture: Mapped[str | None] = mapped_column(Text, nullable=True)
    benefits: Mapped[list] = mapped_column(JSONType(), default=list)
    gallery_urls: Mapped[list] = mapped_column(JSONType(), default=list)
    social_links: Mapped[dict] = mapped_column(JSONType(), default=dict)

    country: Mapped[str] = mapped_column(String(64), default="India")
    city: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Indian corporate compliance identifiers
    gst_number: Mapped[str | None] = mapped_column(String(32), nullable=True)
    cin_number: Mapped[str | None] = mapped_column(String(32), nullable=True)

    # Verification workflow
    verification_status: Mapped[str] = mapped_column(String(32), default="pending", index=True)  # pending|submitted|verified|rejected|resubmitted
    verification_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    verified_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    is_suspended: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_enterprise: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    rating_avg: Mapped[float] = mapped_column(Float, default=0.0)
    review_count: Mapped[int] = mapped_column(Integer, default=0)

    branches: Mapped[list["CompanyBranch"]] = relationship(back_populates="company", cascade="all, delete-orphan")
    departments: Mapped[list["Department"]] = relationship(back_populates="company", cascade="all, delete-orphan")
    documents: Mapped[list["CompanyDocument"]] = relationship(back_populates="company", cascade="all, delete-orphan")
    members: Mapped[list["CompanyMember"]] = relationship(back_populates="company", cascade="all, delete-orphan")


class CompanyBranch(Base, TimestampMixin):
    __tablename__ = "company_branches"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    country: Mapped[str] = mapped_column(String(64), default="India")
    city: Mapped[str] = mapped_column(String(120), nullable=False)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_headquarters: Mapped[bool] = mapped_column(Boolean, default=False)

    company: Mapped["Company"] = relationship(back_populates="branches")


class Department(Base, TimestampMixin):
    __tablename__ = "departments"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    head_user_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    company: Mapped["Company"] = relationship(back_populates="departments")


class CompanyDocument(Base, TimestampMixin):
    __tablename__ = "company_documents"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    doc_type: Mapped[str] = mapped_column(String(64), default="incorporation")  # gst|cin|incorporation|pan|domain
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(500), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="pending")  # pending|approved|rejected
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True)

    company: Mapped["Company"] = relationship(back_populates="documents")


class CompanyVerificationHistory(Base, TimestampMixin):
    __tablename__ = "company_verification_history"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    previous_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    new_status: Mapped[str] = mapped_column(String(32), nullable=False)
    actor_user_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)


class CompanyMember(Base, TimestampMixin):
    __tablename__ = "company_members"
    __table_args__ = (UniqueConstraint("company_id", "user_id", name="uq_company_member"),)

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    department_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("departments.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str | None] = mapped_column(String(160), nullable=True)
    role_code: Mapped[str] = mapped_column(String(80), default="recruiter")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    company: Mapped["Company"] = relationship(back_populates="members")


class CompanyInvitation(Base, TimestampMixin):
    __tablename__ = "company_invitations"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    email: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    role_code: Mapped[str] = mapped_column(String(80), default="recruiter")
    invited_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    token_hash: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="pending")  # pending|accepted|expired|revoked
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class RecruiterProfile(Base, TimestampMixin):
    __tablename__ = "recruiter_profiles"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    specialization: Mapped[str | None] = mapped_column(String(160), nullable=True)
    active_requisitions: Mapped[int] = mapped_column(Integer, default=0)
    total_hires: Mapped[int] = mapped_column(Integer, default=0)


class CompanyReview(Base, TimestampMixin):
    __tablename__ = "company_reviews"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    author_user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)  # 1..5
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    pros: Mapped[str | None] = mapped_column(Text, nullable=True)
    cons: Mapped[str | None] = mapped_column(Text, nullable=True)
    employer_response: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="published")  # published|flagged|hidden
    is_anonymous: Mapped[bool] = mapped_column(Boolean, default=True)


# Enterprise Extension Modules: Campus Recruitment & Staffing Agency
class College(Base, TimestampMixin):
    __tablename__ = "colleges"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(240), nullable=False)
    city: Mapped[str] = mapped_column(String(120), nullable=False)
    state: Mapped[str | None] = mapped_column(String(120), nullable=True)
    placement_officer_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    student_count: Mapped[int] = mapped_column(Integer, default=0)


class CampusCampaign(Base, TimestampMixin):
    __tablename__ = "campus_campaigns"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    college_id: Mapped[str] = mapped_column(GUID(), ForeignKey("colleges.id", ondelete="CASCADE"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    drive_date: Mapped[str | None] = mapped_column(String(40), nullable=True)
    target_roles: Mapped[list] = mapped_column(JSONType(), default=list)
    applicants_count: Mapped[int] = mapped_column(Integer, default=0)
    selected_count: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(32), default="planned")


class StaffingAgency(Base, TimestampMixin):
    __tablename__ = "staffing_agencies"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(240), nullable=False)
    owner_user_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    commission_rate_pct: Mapped[float] = mapped_column(Float, default=8.33)
    client_company_ids: Mapped[list] = mapped_column(JSONType(), default=list)
    status: Mapped[str] = mapped_column(String(32), default="active")


class AgencyPlacement(Base, TimestampMixin):
    __tablename__ = "agency_placements"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    agency_id: Mapped[str] = mapped_column(GUID(), ForeignKey("staffing_agencies.id", ondelete="CASCADE"), index=True, nullable=False)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    job_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("jobs.id", ondelete="SET NULL"), nullable=True)
    candidate_name: Mapped[str] = mapped_column(String(200), nullable=False)
    stage: Mapped[str] = mapped_column(String(40), default="submitted")  # submitted|interviewing|offered|placed
    commission_amount: Mapped[int] = mapped_column(Integer, default=0)
    currency: Mapped[str] = mapped_column(String(8), default="INR")
