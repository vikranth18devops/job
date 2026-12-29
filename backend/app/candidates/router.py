"""Candidate Portal APIs: Profile, Resumes, Uploads, Saved Jobs, Alerts, Referrals & Dashboard."""
from __future__ import annotations

import io
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.candidates.pan_id import ensure_candidate_pan_id, get_candidate_pan_id
from app.core.ai_engine import extract_resume_intelligence
from app.core.database import get_db
from app.core.deps import AuthContext, get_current_auth
from app.core.responses import AppError, ok
from app.core.storage import read_local_file, save_upload
from app.core.types import new_uuid
from app.models import (
    Application,
    CandidateAssessment,
    CandidateCertification,
    CandidateEducation,
    CandidateExperience,
    CandidatePreference,
    CandidateProfile,
    CandidateProject,
    CandidateSkill,
    Company,
    Interview,
    Job,
    JobAlert,
    JobSkill,
    Notification,
    PlatformSetting,
    RecentJobView,
    Referral,
    Resume,
    ResumeExtraction,
    ResumeVersion,
    SavedJob,
    SavedSearch,
)

router = APIRouter(prefix="/candidates", tags=["Candidate Portal"])


def _get_or_create_profile(db: Session, user_id: str) -> CandidateProfile:
    cp = db.query(CandidateProfile).filter_by(user_id=user_id).first()
    if not cp:
        cp = CandidateProfile(user_id=user_id, referral_code=f"HS{new_uuid()[:6].upper()}")
        db.add(cp)
        db.flush()
    return cp


def _recompute_completion(db: Session, cp: CandidateProfile) -> int:
    score = 15
    if cp.headline:
        score += 10
    if cp.summary:
        score += 10
    if cp.city:
        score += 5
    if cp.total_experience_years is not None and cp.total_experience_years > 0:
        score += 10
    if db.query(CandidateExperience).filter_by(candidate_id=cp.id).count() > 0:
        score += 10
    if db.query(CandidateEducation).filter_by(candidate_id=cp.id).count() > 0:
        score += 10
    if db.query(CandidateSkill).filter_by(candidate_id=cp.id).count() >= 3:
        score += 15
    if db.query(Resume).filter_by(candidate_id=cp.id, is_deleted=False).count() > 0:
        score += 10
    if db.query(CandidatePreference).filter_by(candidate_id=cp.id).first():
        score += 5
    cp.completion_percentage = min(100, score)
    return cp.completion_percentage


def _cover_setting_key(user_id: str) -> str:
    return f"candidate_cover:{user_id}"


def _get_cover_url(db: Session, user_id: str) -> str | None:
    ps = db.query(PlatformSetting).filter_by(key=_cover_setting_key(user_id)).first()
    if ps and isinstance(ps.value_json, dict):
        return ps.value_json.get("cover_url") or None
    return None


def _serialize_profile(db: Session, cp: CandidateProfile, user_name: str, user_email: str, user_mobile: str | None, avatar_url: str | None = None) -> dict:
    pref = db.query(CandidatePreference).filter_by(candidate_id=cp.id).first()
    return {
        "id": cp.id,
        "user_id": cp.user_id,
        "full_name": user_name,
        "email": user_email,
        "mobile": user_mobile,
        "avatar_url": avatar_url,
        "cover_url": _get_cover_url(db, cp.user_id),
        "headline": cp.headline,
        "summary": cp.summary,
        "current_location": cp.current_location,
        "country": cp.country,
        "city": cp.city,
        "total_experience_years": cp.total_experience_years,
        "current_employer": cp.current_employer,
        "current_designation": cp.current_designation,
        "notice_period_days": cp.notice_period_days,
        "availability": cp.availability,
        "languages": cp.languages or [],
        "achievements": cp.achievements or [],
        "portfolio_url": cp.portfolio_url,
        "github_url": cp.github_url,
        "linkedin_url": cp.linkedin_url,
        "website_url": cp.website_url,
        "visibility": cp.visibility,
        "is_verified": cp.is_verified,
        "completion_percentage": cp.completion_percentage,
        "resume_score": cp.resume_score,
        "referral_code": cp.referral_code,
        "pan_id": get_candidate_pan_id(db, cp.user_id),
        "skills": [{"id": s.id, "name": s.name, "skill_type": s.skill_type, "proficiency": s.proficiency, "years": s.years} for s in cp.skills],
        "experiences": [{"id": e.id, "company_name": e.company_name, "designation": e.designation, "location": e.location, "start_date": e.start_date, "end_date": e.end_date, "is_current": e.is_current, "description": e.description} for e in cp.experiences],
        "education": [{"id": ed.id, "qualification": ed.qualification, "field_of_study": ed.field_of_study, "university": ed.university, "college": ed.college, "passing_year": ed.passing_year, "grade": ed.grade} for ed in cp.education],
        "certifications": [{"id": c.id, "name": c.name, "issuer": c.issuer, "issue_year": c.issue_year, "credential_url": c.credential_url} for c in cp.certifications],
        "projects": [{"id": p.id, "title": p.title, "description": p.description, "tech_stack": p.tech_stack or [], "project_url": p.project_url} for p in cp.projects],
        "preferences": {
            "desired_designation": pref.desired_designation,
            "desired_industry": pref.desired_industry,
            "desired_locations": pref.desired_locations or [],
            "expected_salary_min": pref.expected_salary_min,
            "expected_salary_max": pref.expected_salary_max,
            "currency": pref.currency,
            "employment_types": pref.employment_types or [],
            "work_modes": pref.work_modes or [],
            "open_to_relocate": pref.open_to_relocate,
            "notice_period_days": pref.notice_period_days,
        } if pref else None,
    }


class ProfileUpdateIn(BaseModel):
    headline: Optional[str] = None
    summary: Optional[str] = None
    current_location: Optional[str] = None
    country: Optional[str] = None
    city: Optional[str] = None
    total_experience_years: Optional[float] = None
    current_employer: Optional[str] = None
    current_designation: Optional[str] = None
    notice_period_days: Optional[int] = None
    availability: Optional[str] = None
    portfolio_url: Optional[str] = None
    github_url: Optional[str] = None
    linkedin_url: Optional[str] = None
    website_url: Optional[str] = None
    visibility: Optional[str] = None
    languages: Optional[list[str]] = None
    achievements: Optional[list[str]] = None


class SkillIn(BaseModel):
    name: str
    skill_type: str = "technical"
    proficiency: str = "intermediate"
    years: float = 1.0


class ExperienceIn(BaseModel):
    company_name: str
    designation: str
    location: Optional[str] = None
    start_date: str
    end_date: Optional[str] = None
    is_current: bool = False
    description: Optional[str] = None


class EducationIn(BaseModel):
    qualification: str
    field_of_study: Optional[str] = None
    university: str
    college: Optional[str] = None
    passing_year: Optional[int] = None
    grade: Optional[str] = None


class CertificationIn(BaseModel):
    name: str
    issuer: str
    issue_year: Optional[int] = None
    credential_url: Optional[str] = None


class ProjectIn(BaseModel):
    title: str
    description: Optional[str] = None
    tech_stack: list[str] = []
    project_url: Optional[str] = None


class PreferenceIn(BaseModel):
    desired_designation: Optional[str] = None
    desired_industry: Optional[str] = None
    desired_locations: list[str] = []
    expected_salary_min: Optional[int] = None
    expected_salary_max: Optional[int] = None
    currency: str = "INR"
    employment_types: list[str] = []
    work_modes: list[str] = []
    open_to_relocate: bool = True
    notice_period_days: int = 30


class BuilderResumeIn(BaseModel):
    title: str
    is_primary: bool = True
    doc_type: str = "resume"  # resume | cover_letter
    builder_data: dict


class SavedSearchIn(BaseModel):
    name: str
    query: Optional[str] = None
    filters: dict = {}


class JobAlertIn(BaseModel):
    title: str
    keywords: Optional[str] = None
    location: Optional[str] = None
    frequency: str = "daily"


class ReferralIn(BaseModel):
    referred_email: str
    job_id: Optional[str] = None


@router.get("/dashboard")
def candidate_dashboard(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    from app.core.mock_data import filter_applications, filter_jobs, is_mock_data_enabled
    mock_enabled = is_mock_data_enabled(db)
    cp = _get_or_create_profile(db, auth.user.id)
    _recompute_completion(db, cp)
    apps = filter_applications(db.query(Application).filter_by(candidate_id=cp.id), db).all()
    if mock_enabled:
        saved_count = db.query(SavedJob).filter_by(candidate_id=cp.id).count()
    else:
        valid_job_ids = [r[0] for r in filter_jobs(db.query(Job.id).filter_by(is_deleted=False), db).all()]
        saved_count = db.query(SavedJob).filter(SavedJob.candidate_id == cp.id, SavedJob.job_id.in_(valid_job_ids)).count() if valid_job_ids else 0
    alerts_count = db.query(JobAlert).filter_by(candidate_id=cp.id, is_active=True).count()
    unread_notifs = db.query(Notification).filter_by(user_id=auth.user.id, is_read=False).count()
    pending_assessments = db.query(CandidateAssessment).filter_by(candidate_id=cp.id, status="assigned").count() if mock_enabled else 0
    upcoming_ivs = (
        db.query(Interview)
        .filter(Interview.candidate_id == cp.id, Interview.status == "scheduled")
        .order_by(Interview.scheduled_at.asc())
        .limit(5)
        .all()
    ) if mock_enabled else []
    iv_list = []
    for iv in upcoming_ivs:
        j = db.query(Job).filter_by(id=iv.job_id).first()
        c = db.query(Company).filter_by(id=iv.company_id).first()
        iv_list.append({
            "id": iv.id, "title": iv.title, "round_type": iv.round_type,
            "job_title": j.title if j else "", "company_name": c.name if c else "",
            "scheduled_at": iv.scheduled_at.isoformat(), "mode": iv.mode, "meeting_link": iv.meeting_link,
        })

    # Recent views
    recent_rows = db.query(RecentJobView).filter_by(candidate_id=cp.id).order_by(RecentJobView.viewed_at.desc()).limit(5).all()
    recent_jobs = []
    for rv in recent_rows:
        j = filter_jobs(db.query(Job).filter_by(id=rv.job_id), db).first()
        if j:
            c = db.query(Company).filter_by(id=j.company_id).first()
            recent_jobs.append({"id": j.id, "title": j.title, "company_name": c.name if c else "", "city": j.city})

    # Skill gaps based on published jobs
    my_skills = {s.name.lower() for s in cp.skills}
    demand: dict[str, int] = {}
    for js in filter_jobs(db.query(JobSkill).join(Job, Job.id == JobSkill.job_id).filter(Job.status == "published", Job.is_deleted.is_(False)), db).all():
        if js.name.lower() not in my_skills:
            demand[js.name] = demand.get(js.name, 0) + 1
    recommended_skills = [k for k, _ in sorted(demand.items(), key=lambda x: -x[1])[:6]]

    db.commit()
    return ok({
        "mock_data_enabled": mock_enabled,
        "pan_id": ensure_candidate_pan_id(db, auth.user, auth.roles, commit=True),
        "completion_percentage": cp.completion_percentage,
        "resume_score": cp.resume_score,
        "total_applications": len(apps),
        "under_review": sum(1 for a in apps if a.status in ("applied", "application_received", "under_review", "screening")),
        "shortlisted": sum(1 for a in apps if a.status in ("shortlisted", "assessment_pending", "interview_scheduled", "selected", "offer_released")),
        "offers": sum(1 for a in apps if a.status in ("offer_released", "offer_accepted")),
        "saved_jobs": saved_count,
        "active_alerts": alerts_count,
        "unread_notifications": unread_notifs,
        "pending_assessments": pending_assessments,
        "upcoming_interviews": iv_list,
        "recently_viewed_jobs": recent_jobs,
        "recommended_skills": recommended_skills,
    })


@router.get("/profile")
def get_profile(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    ensure_candidate_pan_id(db, auth.user, auth.roles)
    _recompute_completion(db, cp)
    db.commit()
    return ok(_serialize_profile(db, cp, auth.user.full_name, auth.user.email, auth.user.mobile, auth.user.avatar_url))


@router.put("/profile")
def update_profile(payload: ProfileUpdateIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    ensure_candidate_pan_id(db, auth.user, auth.roles)
    for field_name, val in payload.model_dump(exclude_unset=True).items():
        setattr(cp, field_name, val)
    _recompute_completion(db, cp)
    db.commit()
    return ok(_serialize_profile(db, cp, auth.user.full_name, auth.user.email, auth.user.mobile, auth.user.avatar_url), "Profile updated")


@router.post("/profile/photo", status_code=201)
async def upload_profile_photo(
    file: UploadFile = File(...),
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    """Upload a candidate profile photo (PNG/JPG/WEBP) and attach it to the user account."""
    allowed = {"png", "jpg", "jpeg", "webp"}
    ext = (file.filename or "").lower().rsplit(".", 1)[-1] if "." in (file.filename or "") else ""
    if ext not in allowed:
        raise AppError("Profile photo must be PNG, JPG, JPEG, or WEBP", 400, "INVALID_IMAGE_TYPE")
    meta = await save_upload(file, subdir="profile_photos")
    photo_url = f"/api/v1/candidates/profile/photo/{meta['stored_name']}"
    auth.user.avatar_url = photo_url
    db.commit()
    return ok({"avatar_url": photo_url}, "Profile photo uploaded successfully")


@router.delete("/profile/photo")
def remove_profile_photo(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    auth.user.avatar_url = None
    db.commit()
    return ok({"avatar_url": None}, "Profile photo removed")


@router.get("/profile/photo/{filename}")
def serve_profile_photo(filename: str):
    """Serve uploaded candidate profile photos safely from local storage."""
    raw, name = read_local_file(f"profile_photos/{filename}")
    ext = name.lower().rsplit(".", 1)[-1] if "." in name else "png"
    mime = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp"}.get(ext, "application/octet-stream")
    return Response(content=raw, media_type=mime, headers={"Cache-Control": "public, max-age=3600"})


@router.post("/profile/cover", status_code=201)
async def upload_profile_cover(
    file: UploadFile = File(...),
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    """Upload a candidate profile background/cover photo (PNG/JPG/WEBP)."""
    allowed = {"png", "jpg", "jpeg", "webp"}
    ext = (file.filename or "").lower().rsplit(".", 1)[-1] if "." in (file.filename or "") else ""
    if ext not in allowed:
        raise AppError("Background photo must be PNG, JPG, JPEG, or WEBP", 400, "INVALID_IMAGE_TYPE")
    meta = await save_upload(file, subdir="profile_covers")
    cover_url = f"/api/v1/candidates/profile/cover/{meta['stored_name']}"
    key = _cover_setting_key(auth.user.id)
    ps = db.query(PlatformSetting).filter_by(key=key).first()
    if ps:
        ps.value_json = {"cover_url": cover_url}
    else:
        db.add(PlatformSetting(key=key, category="candidate_pref", value_json={"cover_url": cover_url}, description="Candidate profile background cover photo"))
    db.commit()
    return ok({"cover_url": cover_url}, "Background photo updated!")


@router.delete("/profile/cover")
def remove_profile_cover(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    ps = db.query(PlatformSetting).filter_by(key=_cover_setting_key(auth.user.id)).first()
    if ps:
        db.delete(ps)
        db.commit()
    return ok({"cover_url": None}, "Background photo removed")


@router.get("/profile/cover/{filename}")
def serve_profile_cover(filename: str):
    """Serve uploaded candidate background/cover photos safely from local storage."""
    raw, name = read_local_file(f"profile_covers/{filename}")
    ext = name.lower().rsplit(".", 1)[-1] if "." in name else "png"
    mime = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp"}.get(ext, "application/octet-stream")
    return Response(content=raw, media_type=mime, headers={"Cache-Control": "public, max-age=3600"})


@router.post("/profile/skills")
def add_skill(payload: SkillIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    existing = db.query(CandidateSkill).filter_by(candidate_id=cp.id, name=payload.name.strip()).first()
    if existing:
        existing.proficiency = payload.proficiency
        existing.years = payload.years
    else:
        db.add(CandidateSkill(candidate_id=cp.id, name=payload.name.strip(), skill_type=payload.skill_type, proficiency=payload.proficiency, years=payload.years))
    _recompute_completion(db, cp)
    db.commit()
    return ok({"skills": [{"id": s.id, "name": s.name, "proficiency": s.proficiency, "years": s.years} for s in cp.skills]}, "Skill saved")


@router.delete("/profile/skills/{skill_id}")
def delete_skill(skill_id: str, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    row = db.query(CandidateSkill).filter_by(id=skill_id, candidate_id=cp.id).first()
    if row:
        db.delete(row)
        _recompute_completion(db, cp)
        db.commit()
    return ok(None, "Skill removed")


@router.post("/profile/experiences")
def add_experience(payload: ExperienceIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    data = payload.model_dump()
    if data.get("is_current"):
        data["end_date"] = None
    row = CandidateExperience(candidate_id=cp.id, **data)
    db.add(row)
    _recompute_completion(db, cp)
    db.commit()
    return ok({"id": row.id}, "Experience added")


@router.put("/profile/experiences/{exp_id}")
def update_experience(exp_id: str, payload: ExperienceIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    row = db.query(CandidateExperience).filter_by(id=exp_id, candidate_id=cp.id).first()
    if not row:
        raise AppError("Experience entry not found", 404, "NOT_FOUND")
    data = payload.model_dump()
    if data.get("is_current"):
        data["end_date"] = None
    for k, v in data.items():
        setattr(row, k, v)
    _recompute_completion(db, cp)
    db.commit()
    return ok({"id": row.id}, "Experience updated")


@router.delete("/profile/experiences/{exp_id}")
def delete_experience(exp_id: str, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    row = db.query(CandidateExperience).filter_by(id=exp_id, candidate_id=cp.id).first()
    if row:
        db.delete(row)
        db.commit()
    return ok(None, "Experience deleted")


@router.post("/profile/education")
def add_education(payload: EducationIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    row = CandidateEducation(candidate_id=cp.id, **payload.model_dump())
    db.add(row)
    _recompute_completion(db, cp)
    db.commit()
    return ok({"id": row.id}, "Education added")


@router.post("/profile/certifications")
def add_certification(payload: CertificationIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    row = CandidateCertification(candidate_id=cp.id, **payload.model_dump())
    db.add(row)
    db.commit()
    return ok({"id": row.id}, "Certification added")


@router.post("/profile/projects")
def add_project(payload: ProjectIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    row = CandidateProject(candidate_id=cp.id, **payload.model_dump())
    db.add(row)
    db.commit()
    return ok({"id": row.id}, "Project added")


@router.put("/profile/preferences")
def update_preferences(payload: PreferenceIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    pref = db.query(CandidatePreference).filter_by(candidate_id=cp.id).first()
    if pref:
        for k, v in payload.model_dump().items():
            setattr(pref, k, v)
    else:
        db.add(CandidatePreference(candidate_id=cp.id, **payload.model_dump()))
    _recompute_completion(db, cp)
    db.commit()
    return ok(payload.model_dump(), "Job preferences saved")


# Resumes
@router.get("/resumes")
def list_resumes(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    rows = db.query(Resume).filter_by(candidate_id=cp.id, is_deleted=False).order_by(Resume.created_at.desc()).all()
    items = []
    for r in rows:
        ext = db.query(ResumeExtraction).filter_by(resume_id=r.id).order_by(ResumeExtraction.created_at.desc()).first()
        items.append({
            "id": r.id,
            "title": r.title,
            "doc_type": "cover_letter" if (r.source or "").startswith("cover_letter") else "resume",
            "is_primary": r.is_primary,
            "current_version": r.current_version,
            "source": r.source,
            "resume_score": r.resume_score,
            "builder_data": r.builder_data,
            "versions": [{"version": v.version_number, "filename": v.original_filename, "size_bytes": v.size_bytes, "created_at": v.created_at.isoformat()} for v in r.versions],
            "extraction": {
                "extracted_skills": ext.extracted_skills,
                "extracted_experience_years": ext.extracted_experience_years,
                "summary": ext.summary,
                "improvement_suggestions": ext.improvement_suggestions,
                "injection_flagged": ext.injection_flagged,
                "provider": ext.provider,
            } if ext else None,
            "created_at": r.created_at.isoformat(),
        })
    return ok(items)


@router.post("/resumes/upload", status_code=201)
async def upload_resume(
    title: str = Form("Uploaded Resume"),
    is_primary: bool = Form(True),
    doc_type: str = Form("resume"),
    file: UploadFile = File(...),
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cp = _get_or_create_profile(db, auth.user.id)
    meta = await save_upload(file, subdir="resumes")
    is_cover = doc_type.strip().lower() == "cover_letter"

    # Extract plain text from PDF/TXT safely
    extracted_text = ""
    raw = meta["raw_bytes"]
    if meta["original_name"].lower().endswith(".pdf"):
        try:
            from pypdf import PdfReader
            reader = PdfReader(io.BytesIO(raw))
            extracted_text = "\n".join((p.extract_text() or "") for p in reader.pages[:8])
        except Exception:
            extracted_text = ""
    elif meta["original_name"].lower().endswith(".txt"):
        extracted_text = raw.decode("utf-8", errors="ignore")

    if is_primary and not is_cover:
        db.query(Resume).filter(Resume.candidate_id == cp.id, ~Resume.source.like("cover_letter%")).update({"is_primary": False}, synchronize_session=False)

    resume = Resume(
        candidate_id=cp.id,
        title=title.strip(),
        is_primary=(is_primary and not is_cover),
        source="cover_letter_upload" if is_cover else "upload",
    )
    db.add(resume)
    db.flush()

    db.add(ResumeVersion(
        resume_id=resume.id,
        version_number=1,
        original_filename=meta["original_name"],
        storage_backend=meta["storage_backend"],
        storage_key=meta["storage_key"],
        content_type=meta["content_type"],
        size_bytes=meta["size_bytes"],
        checksum_sha256=meta["checksum_sha256"],
        extracted_text=extracted_text[:15000],
    ))

    intel = extract_resume_intelligence(db, extracted_text or title, user_id=auth.user.id)
    score = min(98, 55 + len(intel["extracted_skills"]) * 5)
    resume.resume_score = score
    if not is_cover:
        cp.resume_score = max(cp.resume_score, score)

    db.add(ResumeExtraction(
        resume_id=resume.id,
        version_number=1,
        provider=intel["provider"],
        model_name=intel["model_name"],
        extracted_skills=intel["extracted_skills"],
        extracted_experience_years=intel["extracted_experience_years"],
        summary=intel["summary"],
        improvement_suggestions=intel["improvement_suggestions"],
        injection_flagged=intel["injection_flagged"],
        raw_metadata={"note": intel["note"]},
    ))
    _recompute_completion(db, cp)
    db.commit()
    return ok({"id": resume.id, "title": resume.title, "resume_score": score, "extraction": intel}, "Resume uploaded and analyzed")


@router.post("/resumes/builder", status_code=201)
def save_builder_resume(payload: BuilderResumeIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    is_cover = payload.doc_type.strip().lower() == "cover_letter"
    if payload.is_primary and not is_cover:
        db.query(Resume).filter(Resume.candidate_id == cp.id, ~Resume.source.like("cover_letter%")).update({"is_primary": False}, synchronize_session=False)
    text_blob = " ".join(str(v) for v in payload.builder_data.values())
    intel = extract_resume_intelligence(db, text_blob, user_id=auth.user.id)
    score = min(96, 62 + len(intel["extracted_skills"]) * 4)
    r = Resume(
        candidate_id=cp.id,
        title=payload.title,
        is_primary=(payload.is_primary and not is_cover),
        source="cover_letter_builder" if is_cover else "builder",
        builder_data=payload.builder_data,
        resume_score=score,
    )
    db.add(r)
    db.flush()
    if not is_cover:
        db.add(ResumeExtraction(
            resume_id=r.id, version_number=1, provider=intel["provider"], model_name=intel["model_name"],
            extracted_skills=intel["extracted_skills"], summary=intel["summary"],
            improvement_suggestions=intel["improvement_suggestions"], injection_flagged=intel["injection_flagged"],
        ))
        cp.resume_score = max(cp.resume_score, score)
    _recompute_completion(db, cp)
    db.commit()
    return ok({"id": r.id, "doc_type": "cover_letter" if is_cover else "resume", "resume_score": score, "extraction": intel}, "Cover letter saved" if is_cover else "Resume saved from builder")


@router.delete("/resumes/{resume_id}")
def delete_resume(resume_id: str, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    r = db.query(Resume).filter_by(id=resume_id, candidate_id=cp.id, is_deleted=False).first()
    if not r:
        raise AppError("Document not found", 404, "NOT_FOUND")
    r.is_deleted = True
    db.commit()
    return ok(None, "Document deleted")


@router.get("/resumes/{resume_id}/download")
def download_resume(resume_id: str, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    r = db.query(Resume).filter_by(id=resume_id, is_deleted=False).first()
    if not r:
        raise AppError("Resume not found", 404, "NOT_FOUND")
    cp = db.query(CandidateProfile).filter_by(id=r.candidate_id).first()
    if not auth.is_platform_admin and auth.user.user_type == "candidate" and (not cp or cp.user_id != auth.user.id):
        raise AppError("Forbidden", 403, "FORBIDDEN")
    ver = db.query(ResumeVersion).filter_by(resume_id=r.id).order_by(ResumeVersion.version_number.desc()).first()
    if not ver:
        content = str(r.builder_data).encode("utf-8")
        return Response(content=content, media_type="text/plain", headers={"Content-Disposition": f'attachment; filename="{r.title}.txt"'})
    raw, fname = read_local_file(ver.storage_key)
    return Response(content=raw, media_type=ver.content_type, headers={"Content-Disposition": f'attachment; filename="{ver.original_filename}"'})


# Saved Jobs, Saved Searches, Job Alerts, Referrals
@router.get("/saved-jobs")
def list_saved_jobs(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    rows = db.query(SavedJob).filter_by(candidate_id=cp.id).order_by(SavedJob.created_at.desc()).all()
    out = []
    for s in rows:
        j = db.query(Job).filter_by(id=s.job_id, is_deleted=False).first()
        if j:
            c = db.query(Company).filter_by(id=j.company_id).first()
            out.append({
                "saved_id": s.id, "job_id": j.id, "title": j.title,
                "company_name": c.name if c else "", "city": j.city,
                "work_mode": j.work_mode, "salary_min": j.salary_min, "salary_max": j.salary_max,
                "currency": j.currency, "employment_type": j.employment_type,
            })
    return ok(out)


@router.post("/saved-jobs/{job_id}")
def toggle_saved_job(job_id: str, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    existing = db.query(SavedJob).filter_by(candidate_id=cp.id, job_id=job_id).first()
    if existing:
        db.delete(existing)
        db.commit()
        return ok({"saved": False}, "Removed from saved jobs")
    db.add(SavedJob(candidate_id=cp.id, job_id=job_id))
    db.commit()
    return ok({"saved": True}, "Job saved")


@router.get("/saved-searches")
def list_saved_searches(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    rows = db.query(SavedSearch).filter_by(candidate_id=cp.id).all()
    return ok([{"id": r.id, "name": r.name, "query": r.query, "filters": r.filters} for r in rows])


@router.post("/saved-searches", status_code=201)
def create_saved_search(payload: SavedSearchIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    r = SavedSearch(candidate_id=cp.id, **payload.model_dump())
    db.add(r)
    db.commit()
    return ok({"id": r.id, "name": r.name}, "Search saved")


@router.get("/alerts")
def list_alerts(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    rows = db.query(JobAlert).filter_by(candidate_id=cp.id).all()
    return ok([{"id": r.id, "title": r.title, "keywords": r.keywords, "location": r.location, "frequency": r.frequency, "is_active": r.is_active} for r in rows])


@router.post("/alerts", status_code=201)
def create_alert(payload: JobAlertIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    r = JobAlert(candidate_id=cp.id, **payload.model_dump())
    db.add(r)
    db.commit()
    return ok({"id": r.id, "title": r.title}, "Job alert created")


@router.delete("/alerts/{alert_id}")
def delete_alert(alert_id: str, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = _get_or_create_profile(db, auth.user.id)
    r = db.query(JobAlert).filter_by(id=alert_id, candidate_id=cp.id).first()
    if r:
        db.delete(r)
        db.commit()
    return ok(None, "Alert removed")


@router.get("/referrals")
def list_referrals(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(Referral).filter_by(referrer_user_id=auth.user.id).order_by(Referral.created_at.desc()).all()
    return ok([{"id": r.id, "referred_email": r.referred_email, "job_id": r.job_id, "status": r.status, "reward_status": r.reward_status, "created_at": r.created_at.isoformat()} for r in rows])


@router.post("/referrals", status_code=201)
def create_referral(payload: ReferralIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    r = Referral(referrer_user_id=auth.user.id, referred_email=payload.referred_email, job_id=payload.job_id)
    db.add(r)
    db.commit()
    return ok({"id": r.id, "status": r.status}, "Referral invite recorded")


# Per-candidate Outlook-style personal theme preference
CAND_VALID_SKINS = {
    "nokri-azure", "aurora-teal", "velvet-rose", "midnight-copper", "pearl-coral",
    "obsidian-gold", "botanical-sage", "royal-sapphire", "cyber-violet", "swiss-mono",
}
CAND_VALID_MODES = {"light", "dark", "system"}
CAND_VALID_STYLES = {"glass", "crisp", "bold"}


class CandidateThemePrefIn(BaseModel):
    use_org_default: bool = False
    skin: Optional[str] = None
    mode: Optional[str] = None  # light | dark | system
    style_mode: Optional[str] = None  # glass | crisp | bold


def _theme_setting_key(user_id: str) -> str:
    return f"candidate_theme:{user_id}"


def _serialize_candidate_theme(ps: PlatformSetting | None) -> dict:
    if not ps or not isinstance(ps.value_json, dict) or ps.value_json.get("use_org_default", True):
        return {
            "use_org_default": True,
            "skin": "nokri-azure",
            "mode": "system",
            "style_mode": "crisp",
            "updated_at": None,
        }
    raw = ps.value_json
    skin = raw.get("skin", "nokri-azure")
    mode = raw.get("mode", "light")
    style_mode = raw.get("style_mode", "crisp")
    return {
        "use_org_default": False,
        "skin": skin if skin in CAND_VALID_SKINS else "nokri-azure",
        "mode": mode if mode in CAND_VALID_MODES else "light",
        "style_mode": style_mode if style_mode in CAND_VALID_STYLES else "crisp",
        "updated_at": raw.get("updated_at"),
    }


@router.get("/preferences/theme")
def get_candidate_theme_preference(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    ps = db.query(PlatformSetting).filter_by(key=_theme_setting_key(auth.user.id)).first()
    return ok(_serialize_candidate_theme(ps))


@router.put("/preferences/theme")
def update_candidate_theme_preference(
    payload: CandidateThemePrefIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    key = _theme_setting_key(auth.user.id)
    ps = db.query(PlatformSetting).filter_by(key=key).first()

    if payload.use_org_default:
        if ps:
            db.delete(ps)
            db.commit()
        return ok(_serialize_candidate_theme(None), "Reverted to platform default theme")

    current = _serialize_candidate_theme(ps)
    skin = payload.skin if payload.skin is not None else current["skin"]
    mode = payload.mode if payload.mode is not None else current["mode"]
    style_mode = payload.style_mode if payload.style_mode is not None else current["style_mode"]

    if skin not in CAND_VALID_SKINS:
        raise AppError(f"Unsupported theme '{skin}'", 400, "INVALID_SKIN")
    if mode not in CAND_VALID_MODES:
        raise AppError("Theme mode must be 'light', 'dark', or 'system'", 400, "INVALID_MODE")
    if style_mode not in CAND_VALID_STYLES:
        raise AppError(f"Unsupported surface style '{style_mode}'", 400, "INVALID_STYLE")

    value = {
        "use_org_default": False,
        "skin": skin,
        "mode": mode,
        "style_mode": style_mode,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if ps:
        ps.value_json = value
    else:
        ps = PlatformSetting(
            key=key,
            category="candidate_pref",
            value_json=value,
            description="Personal Outlook-style theme preference for candidate user",
        )
        db.add(ps)
    db.commit()
    return ok(value, "Theme preference saved")


@router.delete("/preferences/theme")
def reset_candidate_theme_preference(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    ps = db.query(PlatformSetting).filter_by(key=_theme_setting_key(auth.user.id)).first()
    if ps:
        db.delete(ps)
        db.commit()
    return ok(_serialize_candidate_theme(None), "Reverted to platform default theme")
