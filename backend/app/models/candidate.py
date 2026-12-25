"""Candidate profile, experience, education, skills, resumes, saved jobs, alerts & referrals."""
from __future__ import annotations

from datetime import datetime
from sqlalchemy import (
    Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, SoftDeleteMixin, TimestampMixin
from app.core.types import GUID, JSONType, new_uuid


class CandidateProfile(Base, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "candidate_profiles"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False)
    headline: Mapped[str | None] = mapped_column(String(240), nullable=True)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    current_location: Mapped[str | None] = mapped_column(String(160), index=True, nullable=True)
    country: Mapped[str] = mapped_column(String(64), default="India")
    city: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)

    total_experience_years: Mapped[float] = mapped_column(Float, default=0.0, index=True)
    current_employer: Mapped[str | None] = mapped_column(String(200), nullable=True)
    current_designation: Mapped[str | None] = mapped_column(String(200), nullable=True)
    notice_period_days: Mapped[int] = mapped_column(Integer, default=30)
    availability: Mapped[str] = mapped_column(String(64), default="Immediate")

    languages: Mapped[list] = mapped_column(JSONType(), default=list)
    achievements: Mapped[list] = mapped_column(JSONType(), default=list)
    portfolio_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    github_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    linkedin_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    website_url: Mapped[str | None] = mapped_column(String(500), nullable=True)

    visibility: Mapped[str] = mapped_column(String(32), default="public")  # public | recruiters_only | private
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    completion_percentage: Mapped[int] = mapped_column(Integer, default=20)
    resume_score: Mapped[int] = mapped_column(Integer, default=0)
    referral_code: Mapped[str | None] = mapped_column(String(32), unique=True, nullable=True)

    experiences: Mapped[list["CandidateExperience"]] = relationship(back_populates="candidate", cascade="all, delete-orphan")
    education: Mapped[list["CandidateEducation"]] = relationship(back_populates="candidate", cascade="all, delete-orphan")
    skills: Mapped[list["CandidateSkill"]] = relationship(back_populates="candidate", cascade="all, delete-orphan")
    certifications: Mapped[list["CandidateCertification"]] = relationship(back_populates="candidate", cascade="all, delete-orphan")
    projects: Mapped[list["CandidateProject"]] = relationship(back_populates="candidate", cascade="all, delete-orphan")
    references: Mapped[list["CandidateReference"]] = relationship(back_populates="candidate", cascade="all, delete-orphan")
    preferences: Mapped["CandidatePreference | None"] = relationship(back_populates="candidate", uselist=False, cascade="all, delete-orphan")


class CandidateExperience(Base, TimestampMixin):
    __tablename__ = "candidate_experiences"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    company_name: Mapped[str] = mapped_column(String(200), nullable=False)
    designation: Mapped[str] = mapped_column(String(200), nullable=False)
    location: Mapped[str | None] = mapped_column(String(160), nullable=True)
    employment_type: Mapped[str] = mapped_column(String(40), default="full_time")
    start_date: Mapped[str] = mapped_column(String(32), nullable=False)
    end_date: Mapped[str | None] = mapped_column(String(32), nullable=True)
    is_current: Mapped[bool] = mapped_column(Boolean, default=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    candidate: Mapped["CandidateProfile"] = relationship(back_populates="experiences")


class CandidateEducation(Base, TimestampMixin):
    __tablename__ = "candidate_education"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    qualification: Mapped[str] = mapped_column(String(160), nullable=False)
    field_of_study: Mapped[str | None] = mapped_column(String(160), nullable=True)
    university: Mapped[str] = mapped_column(String(200), nullable=False)
    college: Mapped[str | None] = mapped_column(String(200), nullable=True)
    passing_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    grade: Mapped[str | None] = mapped_column(String(64), nullable=True)

    candidate: Mapped["CandidateProfile"] = relationship(back_populates="education")


class CandidateSkill(Base, TimestampMixin):
    __tablename__ = "candidate_skills"
    __table_args__ = (UniqueConstraint("candidate_id", "name", name="uq_candidate_skill_name"),)

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    skill_type: Mapped[str] = mapped_column(String(32), default="technical")  # technical | soft
    proficiency: Mapped[str] = mapped_column(String(32), default="intermediate")  # beginner|intermediate|advanced|expert
    years: Mapped[float] = mapped_column(Float, default=1.0)

    candidate: Mapped["CandidateProfile"] = relationship(back_populates="skills")


class CandidateCertification(Base, TimestampMixin):
    __tablename__ = "candidate_certifications"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    issuer: Mapped[str] = mapped_column(String(200), nullable=False)
    issue_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    credential_url: Mapped[str | None] = mapped_column(String(500), nullable=True)

    candidate: Mapped["CandidateProfile"] = relationship(back_populates="certifications")


class CandidateProject(Base, TimestampMixin):
    __tablename__ = "candidate_projects"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    tech_stack: Mapped[list] = mapped_column(JSONType(), default=list)
    project_url: Mapped[str | None] = mapped_column(String(500), nullable=True)

    candidate: Mapped["CandidateProfile"] = relationship(back_populates="projects")


class CandidateReference(Base, TimestampMixin):
    __tablename__ = "candidate_references"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    designation: Mapped[str | None] = mapped_column(String(160), nullable=True)
    company: Mapped[str | None] = mapped_column(String(160), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    relationship_note: Mapped[str | None] = mapped_column(String(200), nullable=True)

    candidate: Mapped["CandidateProfile"] = relationship(back_populates="references")


class CandidatePreference(Base, TimestampMixin):
    __tablename__ = "candidate_preferences"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), unique=True, nullable=False)
    desired_designation: Mapped[str | None] = mapped_column(String(200), nullable=True)
    desired_industry: Mapped[str | None] = mapped_column(String(120), nullable=True)
    desired_locations: Mapped[list] = mapped_column(JSONType(), default=list)
    expected_salary_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    expected_salary_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    currency: Mapped[str] = mapped_column(String(8), default="INR")
    employment_types: Mapped[list] = mapped_column(JSONType(), default=list)
    work_modes: Mapped[list] = mapped_column(JSONType(), default=list)
    open_to_relocate: Mapped[bool] = mapped_column(Boolean, default=True)
    notice_period_days: Mapped[int] = mapped_column(Integer, default=30)

    candidate: Mapped["CandidateProfile"] = relationship(back_populates="preferences")


class CandidateDocument(Base, TimestampMixin):
    __tablename__ = "candidate_documents"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    doc_type: Mapped[str] = mapped_column(String(64), default="certificate")
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(500), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    verified: Mapped[bool] = mapped_column(Boolean, default=False)


class Resume(Base, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "resumes"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    current_version: Mapped[int] = mapped_column(Integer, default=1)
    source: Mapped[str] = mapped_column(String(32), default="upload")  # upload | builder
    builder_data: Mapped[dict] = mapped_column(JSONType(), default=dict)
    resume_score: Mapped[int] = mapped_column(Integer, default=0)

    versions: Mapped[list["ResumeVersion"]] = relationship(back_populates="resume", cascade="all, delete-orphan")


class ResumeVersion(Base, TimestampMixin):
    __tablename__ = "resume_versions"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    resume_id: Mapped[str] = mapped_column(GUID(), ForeignKey("resumes.id", ondelete="CASCADE"), index=True, nullable=False)
    version_number: Mapped[int] = mapped_column(Integer, default=1)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    storage_backend: Mapped[str] = mapped_column(String(32), default="local")
    storage_key: Mapped[str] = mapped_column(String(500), nullable=False)
    content_type: Mapped[str] = mapped_column(String(120), default="application/pdf")
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    checksum_sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    extracted_text: Mapped[str | None] = mapped_column(Text, nullable=True)

    resume: Mapped["Resume"] = relationship(back_populates="versions")


class ResumeExtraction(Base, TimestampMixin):
    __tablename__ = "resume_extractions"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    resume_id: Mapped[str] = mapped_column(GUID(), ForeignKey("resumes.id", ondelete="CASCADE"), index=True, nullable=False)
    version_number: Mapped[int] = mapped_column(Integer, default=1)
    provider: Mapped[str] = mapped_column(String(64), default="deterministic_fallback")
    model_name: Mapped[str] = mapped_column(String(120), default="heuristic-v1")
    extracted_skills: Mapped[list] = mapped_column(JSONType(), default=list)
    extracted_experience_years: Mapped[float | None] = mapped_column(Float, nullable=True)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    improvement_suggestions: Mapped[list] = mapped_column(JSONType(), default=list)
    injection_flagged: Mapped[bool] = mapped_column(Boolean, default=False)
    raw_metadata: Mapped[dict] = mapped_column(JSONType(), default=dict)


class SavedJob(Base, TimestampMixin):
    __tablename__ = "saved_jobs"
    __table_args__ = (UniqueConstraint("candidate_id", "job_id", name="uq_saved_job"),)

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    job_id: Mapped[str] = mapped_column(GUID(), ForeignKey("jobs.id", ondelete="CASCADE"), index=True, nullable=False)


class SavedSearch(Base, TimestampMixin):
    __tablename__ = "saved_searches"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    query: Mapped[str | None] = mapped_column(String(255), nullable=True)
    filters: Mapped[dict] = mapped_column(JSONType(), default=dict)


class JobAlert(Base, TimestampMixin):
    __tablename__ = "job_alerts"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    keywords: Mapped[str | None] = mapped_column(String(255), nullable=True)
    location: Mapped[str | None] = mapped_column(String(120), nullable=True)
    frequency: Mapped[str] = mapped_column(String(32), default="daily")  # instant|daily|weekly
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    last_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class RecentJobView(Base, TimestampMixin):
    __tablename__ = "recent_job_views"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    job_id: Mapped[str] = mapped_column(GUID(), ForeignKey("jobs.id", ondelete="CASCADE"), index=True, nullable=False)
    viewed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class Referral(Base, TimestampMixin):
    __tablename__ = "referrals"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    referrer_user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    referred_email: Mapped[str] = mapped_column(String(255), nullable=False)
    job_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("jobs.id", ondelete="SET NULL"), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="invited")  # invited|registered|applied|hired
    reward_status: Mapped[str] = mapped_column(String(32), default="pending")
