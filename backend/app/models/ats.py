"""Applications, ATS pipeline, Interviews, Assessments, Talent CRM, Offers & Onboarding models."""
from __future__ import annotations

from datetime import datetime
from sqlalchemy import (
    Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, TimestampMixin
from app.core.types import GUID, JSONType, new_uuid


class RecruitmentStage(Base, TimestampMixin):
    __tablename__ = "recruitment_stages"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    job_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("jobs.id", ondelete="CASCADE"), index=True, nullable=True)
    code: Mapped[str] = mapped_column(String(80), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    color: Mapped[str] = mapped_column(String(20), default="#2D2A6E")
    sort_order: Mapped[int] = mapped_column(Integer, default=1)
    mapped_candidate_status: Mapped[str] = mapped_column(String(48), default="under_review")
    is_terminal: Mapped[bool] = mapped_column(Boolean, default=False)


class Application(Base, TimestampMixin):
    __tablename__ = "applications"
    __table_args__ = (UniqueConstraint("job_id", "candidate_id", name="uq_application_job_candidate"),)

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    job_id: Mapped[str] = mapped_column(GUID(), ForeignKey("jobs.id", ondelete="CASCADE"), index=True, nullable=False)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    resume_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("resumes.id", ondelete="SET NULL"), nullable=True)
    assigned_recruiter_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    status: Mapped[str] = mapped_column(String(48), default="applied", index=True)
    current_stage_code: Mapped[str] = mapped_column(String(80), default="new_applications", index=True)
    cover_letter: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(64), default="portal")  # portal|referral|campus|agency|direct
    match_score: Mapped[int] = mapped_column(Integer, default=0)  # explainable compatibility estimate (not final decision)
    match_explanation: Mapped[dict] = mapped_column(JSONType(), default=dict)
    screening_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_duplicate_flagged: Mapped[bool] = mapped_column(Boolean, default=False)

    answers: Mapped[list["ApplicationAnswer"]] = relationship(back_populates="application", cascade="all, delete-orphan")
    status_history: Mapped[list["ApplicationStatusHistory"]] = relationship(back_populates="application", cascade="all, delete-orphan")
    notes: Mapped[list["CandidateNote"]] = relationship(back_populates="application", cascade="all, delete-orphan")


class ApplicationAnswer(Base, TimestampMixin):
    __tablename__ = "application_answers"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    application_id: Mapped[str] = mapped_column(GUID(), ForeignKey("applications.id", ondelete="CASCADE"), index=True, nullable=False)
    question_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("job_questions.id", ondelete="SET NULL"), nullable=True)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    answer_text: Mapped[str] = mapped_column(Text, nullable=False)

    application: Mapped["Application"] = relationship(back_populates="answers")


class ApplicationStatusHistory(Base, TimestampMixin):
    __tablename__ = "application_status_history"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    application_id: Mapped[str] = mapped_column(GUID(), ForeignKey("applications.id", ondelete="CASCADE"), index=True, nullable=False)
    previous_status: Mapped[str | None] = mapped_column(String(48), nullable=True)
    new_status: Mapped[str] = mapped_column(String(48), nullable=False)
    changed_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)

    application: Mapped["Application"] = relationship(back_populates="status_history")


class CandidateStageHistory(Base, TimestampMixin):
    __tablename__ = "candidate_stage_history"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    application_id: Mapped[str] = mapped_column(GUID(), ForeignKey("applications.id", ondelete="CASCADE"), index=True, nullable=False)
    from_stage: Mapped[str | None] = mapped_column(String(80), nullable=True)
    to_stage: Mapped[str] = mapped_column(String(80), nullable=False)
    changed_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)


class RecruiterAssignment(Base, TimestampMixin):
    __tablename__ = "recruiter_assignments"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    application_id: Mapped[str] = mapped_column(GUID(), ForeignKey("applications.id", ondelete="CASCADE"), index=True, nullable=False)
    recruiter_user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    assigned_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


class CandidateNote(Base, TimestampMixin):
    __tablename__ = "candidate_notes"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    application_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("applications.id", ondelete="CASCADE"), index=True, nullable=True)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    author_user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    is_private: Mapped[bool] = mapped_column(Boolean, default=False)

    application: Mapped["Application | None"] = relationship(back_populates="notes")


class CandidateTag(Base, TimestampMixin):
    __tablename__ = "candidate_tags"
    __table_args__ = (UniqueConstraint("company_id", "name", name="uq_company_tag"),)

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    color: Mapped[str] = mapped_column(String(20), default="#E86A17")


class CandidateTagLink(Base, TimestampMixin):
    __tablename__ = "candidate_tag_links"
    __table_args__ = (UniqueConstraint("tag_id", "candidate_id", name="uq_tag_candidate"),)

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    tag_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_tags.id", ondelete="CASCADE"), nullable=False)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), nullable=False)


# Interviews
class Interview(Base, TimestampMixin):
    __tablename__ = "interviews"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    application_id: Mapped[str] = mapped_column(GUID(), ForeignKey("applications.id", ondelete="CASCADE"), index=True, nullable=False)
    job_id: Mapped[str] = mapped_column(GUID(), ForeignKey("jobs.id", ondelete="CASCADE"), index=True, nullable=False)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    round_type: Mapped[str] = mapped_column(String(64), default="technical")  # screening|technical|manager|hr|panel
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=45)
    mode: Mapped[str] = mapped_column(String(32), default="google_meet")  # google_meet|teams|phone|onsite
    meeting_link: Mapped[str | None] = mapped_column(String(500), nullable=True)
    location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="scheduled")  # scheduled|rescheduled|completed|cancelled|no_show
    recommendation: Mapped[str | None] = mapped_column(String(32), nullable=True)  # strong_hire|hire|hold|no_hire
    recording_consent: Mapped[bool] = mapped_column(Boolean, default=False)
    created_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    interviewers: Mapped[list["Interviewer"]] = relationship(back_populates="interview", cascade="all, delete-orphan")
    feedbacks: Mapped[list["InterviewFeedback"]] = relationship(back_populates="interview", cascade="all, delete-orphan")


class Interviewer(Base, TimestampMixin):
    __tablename__ = "interviewers"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    interview_id: Mapped[str] = mapped_column(GUID(), ForeignKey("interviews.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    role_label: Mapped[str] = mapped_column(String(80), default="Interviewer")

    interview: Mapped["Interview"] = relationship(back_populates="interviewers")


class InterviewScorecard(Base, TimestampMixin):
    __tablename__ = "interview_scorecards"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    criteria: Mapped[list] = mapped_column(JSONType(), default=list)


class InterviewFeedback(Base, TimestampMixin):
    __tablename__ = "interview_feedback"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    interview_id: Mapped[str] = mapped_column(GUID(), ForeignKey("interviews.id", ondelete="CASCADE"), index=True, nullable=False)
    reviewer_user_id: Mapped[str] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    evaluation_type: Mapped[str] = mapped_column(String(32), default="technical")  # technical|hr|culture
    technical_score: Mapped[int] = mapped_column(Integer, default=3)  # 1..5
    communication_score: Mapped[int] = mapped_column(Integer, default=3)
    problem_solving_score: Mapped[int] = mapped_column(Integer, default=3)
    overall_rating: Mapped[float] = mapped_column(Float, default=3.0)
    recommendation: Mapped[str] = mapped_column(String(32), default="hire")
    strengths: Mapped[str | None] = mapped_column(Text, nullable=True)
    concerns: Mapped[str | None] = mapped_column(Text, nullable=True)
    comments: Mapped[str | None] = mapped_column(Text, nullable=True)

    interview: Mapped["Interview"] = relationship(back_populates="feedbacks")


# Assessments
class Assessment(Base, TimestampMixin):
    __tablename__ = "assessments"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    assessment_type: Mapped[str] = mapped_column(String(32), default="technical")  # coding|aptitude|technical|custom
    duration_minutes: Mapped[int] = mapped_column(Integer, default=45)
    passing_score: Mapped[int] = mapped_column(Integer, default=60)
    created_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    questions: Mapped[list["AssessmentQuestion"]] = relationship(back_populates="assessment", cascade="all, delete-orphan")


class AssessmentQuestion(Base, TimestampMixin):
    __tablename__ = "assessment_questions"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    assessment_id: Mapped[str] = mapped_column(GUID(), ForeignKey("assessments.id", ondelete="CASCADE"), index=True, nullable=False)
    prompt: Mapped[str] = mapped_column(Text, nullable=False)
    question_type: Mapped[str] = mapped_column(String(32), default="mcq")  # mcq|text|coding
    options: Mapped[list] = mapped_column(JSONType(), default=list)
    correct_answer: Mapped[str | None] = mapped_column(String(255), nullable=True)
    points: Mapped[int] = mapped_column(Integer, default=10)

    assessment: Mapped["Assessment"] = relationship(back_populates="questions")


class CandidateAssessment(Base, TimestampMixin):
    __tablename__ = "candidate_assessments"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    assessment_id: Mapped[str] = mapped_column(GUID(), ForeignKey("assessments.id", ondelete="CASCADE"), index=True, nullable=False)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    application_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("applications.id", ondelete="SET NULL"), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="assigned")  # assigned|in_progress|submitted|graded
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class AssessmentResult(Base, TimestampMixin):
    __tablename__ = "assessment_results"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    candidate_assessment_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_assessments.id", ondelete="CASCADE"), unique=True, nullable=False)
    answers: Mapped[dict] = mapped_column(JSONType(), default=dict)
    score: Mapped[int] = mapped_column(Integer, default=0)
    max_score: Mapped[int] = mapped_column(Integer, default=100)
    percentage: Mapped[float] = mapped_column(Float, default=0.0)
    passed: Mapped[bool] = mapped_column(Boolean, default=False)
    reviewer_notes: Mapped[str | None] = mapped_column(Text, nullable=True)


# Talent CRM
class TalentPool(Base, TimestampMixin):
    __tablename__ = "talent_pools"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    segment: Mapped[str] = mapped_column(String(80), default="General")
    created_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    members: Mapped[list["TalentPoolMember"]] = relationship(back_populates="pool", cascade="all, delete-orphan")


class TalentPoolMember(Base, TimestampMixin):
    __tablename__ = "talent_pool_members"
    __table_args__ = (UniqueConstraint("pool_id", "candidate_id", name="uq_pool_candidate"),)

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    pool_id: Mapped[str] = mapped_column(GUID(), ForeignKey("talent_pools.id", ondelete="CASCADE"), index=True, nullable=False)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    engagement_status: Mapped[str] = mapped_column(String(32), default="warm")

    pool: Mapped["TalentPool"] = relationship(back_populates="members")


# Offer Management & Onboarding
class Offer(Base, TimestampMixin):
    __tablename__ = "offers"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    application_id: Mapped[str] = mapped_column(GUID(), ForeignKey("applications.id", ondelete="CASCADE"), index=True, nullable=False)
    job_id: Mapped[str] = mapped_column(GUID(), ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)

    designation: Mapped[str] = mapped_column(String(200), nullable=False)
    compensation_annual: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(8), default="INR")
    bonus_details: Mapped[str | None] = mapped_column(Text, nullable=True)
    joining_date: Mapped[str | None] = mapped_column(String(40), nullable=True)
    offer_letter_body: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="draft")  # draft|approved|released|accepted|rejected|expired
    approved_by_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    released_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    required_documents: Mapped[list] = mapped_column(JSONType(), default=list)


class OnboardingChecklist(Base, TimestampMixin):
    __tablename__ = "onboarding_checklists"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    company_id: Mapped[str] = mapped_column(GUID(), ForeignKey("companies.id", ondelete="CASCADE"), index=True, nullable=False)
    offer_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("offers.id", ondelete="SET NULL"), nullable=True)
    candidate_id: Mapped[str] = mapped_column(GUID(), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    assigned_hr_id: Mapped[str | None] = mapped_column(GUID(), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    joining_date: Mapped[str | None] = mapped_column(String(40), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="in_progress")  # in_progress|completed|handed_over
    progress_pct: Mapped[int] = mapped_column(Integer, default=0)

    tasks: Mapped[list["OnboardingTask"]] = relationship(back_populates="checklist", cascade="all, delete-orphan")


class OnboardingTask(Base, TimestampMixin):
    __tablename__ = "onboarding_tasks"

    id: Mapped[str] = mapped_column(GUID(), primary_key=True, default=new_uuid)
    checklist_id: Mapped[str] = mapped_column(GUID(), ForeignKey("onboarding_checklists.id", ondelete="CASCADE"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(64), default="documents")  # documents|it|hr|orientation
    is_completed: Mapped[bool] = mapped_column(Boolean, default=False)
    due_date: Mapped[str | None] = mapped_column(String(40), nullable=True)

    checklist: Mapped["OnboardingChecklist"] = relationship(back_populates="tasks")
