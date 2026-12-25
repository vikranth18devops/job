"""Jobs, Categories, Industries, Skills Taxonomy, Locations, Questions & Templates models."""
from __future__ import annotations

from datetime import datetime
from sqlalchemy import (
    Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, SoftDeleteMixin, TimestampMixin
from app.core.types import GUID, JSONType, new_uuid


class JobCategory(Base, TimestampMixin):
    __tablename__ = "job_categories"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    icon: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Industry(Base, TimestampMixin):
    __tablename__ = "industries"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class SkillTaxonomy(Base, TimestampMixin):
    __tablename__ = "skills_taxonomy"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    category: Mapped[str] = mapped_column(String(80), default="Engineering")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Location(Base, TimestampMixin):
    __tablename__ = "locations"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    city: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    state: Mapped[str | None] = mapped_column(String(120), nullable=True)
    country: Mapped[str] = mapped_column(String(80), default="India")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Job(Base, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "jobs"
    __table_args__ = (
        Index("ix_jobs_status_featured", "status", "is_featured"),
        Index("ix_jobs_company_status", "company_id", "status"),
    )

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    reference_id: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    department_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("departments.id", ondelete="SET NULL"), nullable=True)
    category_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("job_categories.id", ondelete="SET NULL"), nullable=True)
    hiring_manager_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    recruiter_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    title: Mapped[str] = mapped_column(String(240), index=True, nullable=False)
    department_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    category_name: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)
    industry: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    responsibilities: Mapped[list] = mapped_column(JSONType(), default=list)
    education_requirement: Mapped[str | None] = mapped_column(String(160), nullable=True)

    min_experience: Mapped[float] = mapped_column(Float, default=0.0, index=True)
    max_experience: Mapped[float] = mapped_column(Float, default=5.0)
    salary_min: Mapped[int | None] = mapped_column(Integer, index=True, nullable=True)
    salary_max: Mapped[int | None] = mapped_column(Integer, index=True, nullable=True)
    currency: Mapped[str] = mapped_column(String(8), default="INR")
    show_salary: Mapped[bool] = mapped_column(Boolean, default=True)

    country: Mapped[str] = mapped_column(String(64), default="India")
    city: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    work_mode: Mapped[str] = mapped_column(String(32), default="hybrid", index=True)  # remote|hybrid|office
    employment_type: Mapped[str] = mapped_column(String(40), default="full_time", index=True)  # full_time|part_time|contract|internship|freelance|walk_in
    vacancies: Mapped[int] = mapped_column(Integer, default=1)
    joining_timeline: Mapped[str | None] = mapped_column(String(80), nullable=True)
    required_documents: Mapped[list] = mapped_column(JSONType(), default=list)
    deadline_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    scheduled_publish_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    status: Mapped[str] = mapped_column(String(32), default="draft", index=True)  # draft|pending_approval|approved|scheduled|published|paused|closed|expired|rejected
    rejection_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False)
    is_urgent: Mapped[bool] = mapped_column(Boolean, default=False)
    is_campus: Mapped[bool] = mapped_column(Boolean, default=False)
    is_suspicious: Mapped[bool] = mapped_column(Boolean, default=False)
    suspicious_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)

    views_count: Mapped[int] = mapped_column(Integer, default=0)
    applications_count: Mapped[int] = mapped_column(Integer, default=0)
    billing_source: Mapped[str] = mapped_column(String(40), default="free")  # free|subscription|credit|enterprise
    custom_stages: Mapped[list] = mapped_column(JSONType(), default=list)

    skills: Mapped[list["JobSkill"]] = relationship(back_populates="job", cascade="all, delete-orphan")
    benefits: Mapped[list["JobBenefit"]] = relationship(back_populates="job", cascade="all, delete-orphan")
    questions: Mapped[list["JobQuestion"]] = relationship(back_populates="job", cascade="all, delete-orphan")


class JobSkill(Base, TimestampMixin):
    __tablename__ = "job_skills"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    job_id: Mapped[str] = mapped_column(GUID(), ForeignKey("jobs.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    is_required: Mapped[bool] = mapped_column(Boolean, default=True)

    job: Mapped["Job"] = relationship(back_populates="skills")


class JobBenefit(Base, TimestampMixin):
    __tablename__ = "job_benefits"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    job_id: Mapped[str] = mapped_column(GUID(), ForeignKey("jobs.id", ondelete="CASCADE"), index=True, nullable=False)
    label: Mapped[str] = mapped_column(String(160), nullable=False)

    job: Mapped["Job"] = relationship(back_populates="benefits")


class JobQuestion(Base, TimestampMixin):
    __tablename__ = "job_questions"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    job_id: Mapped[str] = mapped_column(GUID(), ForeignKey("jobs.id", ondelete="CASCADE"), index=True, nullable=False)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    question_type: Mapped[str] = mapped_column(String(32), default="text")  # text|yes_no|select|number
    options: Mapped[list] = mapped_column(JSONType(), default=list)
    is_required: Mapped[bool] = mapped_column(Boolean, default=True)

    job: Mapped["Job"] = relationship(back_populates="questions")


class JobTemplate(Base, TimestampMixin):
    __tablename__ = "job_templates"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    template_payload: Mapped[dict] = mapped_column(JSONType(), default=dict)
    created_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
