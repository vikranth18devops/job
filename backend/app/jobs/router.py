"""Job Search Engine, Recommendations, Salary Insights & Employer Job Posting Management API."""
from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.ai_engine import check_suspicious_job_content, compute_skill_match
from app.core.config import settings
from app.core.database import get_db
from app.core.deps import AuthContext, enforce_company_scope, get_current_auth, get_optional_auth, log_audit, require_permission
from app.core.company_code import ensure_company_code, generate_next_job_reference_id
from app.core.entitlements import consume_job_credit_if_needed, get_company_entitlements
from app.core.licensing import require_recruiter_license
from app.core.mock_data import filter_companies, filter_jobs, is_mock_data_enabled
from app.core.responses import AppError, ok, paginated
from app.core.types import new_uuid
from app.models import (
    CandidateProfile,
    Company,
    Job,
    JobBenefit,
    JobCategory,
    JobQuestion,
    JobSkill,
    JobTemplate,
    ModerationCase,
    PlatformSetting,
    RecentJobView,
    SavedJob,
)

router = APIRouter(prefix="/jobs", tags=["Jobs & Search Engine"])


def _serialize_job(db: Session, j: Job, saved_ids: set[str] | None = None, cand: CandidateProfile | None = None, public_preview: bool = False) -> dict:
    comp = db.query(Company).filter_by(id=j.company_id).first()
    skills = [s.name for s in j.skills]
    benefits = [b.label for b in j.benefits]
    questions = [{"id": q.id, "question_text": q.question_text, "question_type": q.question_type, "options": q.options or [], "is_required": q.is_required} for q in j.questions]
    data = {
        "id": j.id,
        "reference_id": j.reference_id,
        "company_id": j.company_id,
        "company_code": comp.company_code if comp else None,
        "company_name": comp.name if comp else "Unknown",
        "company_verified": (comp.verification_status == "verified") if comp else False,
        "company_logo_url": comp.logo_url if comp else None,
        "company_brand_color": comp.brand_color if comp else "#0D9488",
        "company_rating": comp.rating_avg if comp else 0.0,
        "title": j.title,
        "department_name": j.department_name,
        "category_name": j.category_name,
        "industry": j.industry,
        "description": (j.description[:140] + "...") if public_preview and len(j.description) > 140 else j.description,
        "responsibilities": [] if public_preview else (j.responsibilities or []),
        "education_requirement": None if public_preview else j.education_requirement,
        "min_experience": j.min_experience,
        "max_experience": j.max_experience,
        "salary_min": (None if public_preview else (j.salary_min if j.show_salary else None)),
        "salary_max": (None if public_preview else (j.salary_max if j.show_salary else None)),
        "currency": j.currency,
        "country": j.country,
        "city": j.city,
        "work_mode": j.work_mode,
        "employment_type": j.employment_type,
        "vacancies": j.vacancies,
        "joining_timeline": None if public_preview else j.joining_timeline,
        "job_level": ((db.query(PlatformSetting).filter_by(key="jobs_extra_meta").first() or PlatformSetting(value_json={})).value_json or {}).get(j.id, {}).get("job_level") or "Mid-Level",
        "requisition_status": ((db.query(PlatformSetting).filter_by(key="jobs_extra_meta").first() or PlatformSetting(value_json={})).value_json or {}).get(j.id, {}).get("requisition_status") or "Approved",
        "job_summary": ((db.query(PlatformSetting).filter_by(key="jobs_extra_meta").first() or PlatformSetting(value_json={})).value_json or {}).get(j.id, {}).get("job_summary") or "",
        "preferred_skills": ((db.query(PlatformSetting).filter_by(key="jobs_extra_meta").first() or PlatformSetting(value_json={})).value_json or {}).get(j.id, {}).get("preferred_skills") or [],
        "certifications": ((db.query(PlatformSetting).filter_by(key="jobs_extra_meta").first() or PlatformSetting(value_json={})).value_json or {}).get(j.id, {}).get("certifications") or [],
        "status": j.status,
        "is_featured": j.is_featured,
        "is_urgent": j.is_urgent,
        "is_campus": j.is_campus,
        "is_suspicious": j.is_suspicious,
        "views_count": j.views_count,
        "applications_count": j.applications_count,
        "billing_source": j.billing_source,
        "scheduled_publish_at": j.scheduled_publish_at.isoformat() if j.scheduled_publish_at else None,
        "published_at": j.published_at.isoformat() if j.published_at else None,
        "expires_at": j.expires_at.isoformat() if j.expires_at else None,
        "deadline_at": j.deadline_at.isoformat() if j.deadline_at else None,
        "created_at": j.created_at.isoformat() if j.created_at else None,
        "updated_at": j.updated_at.isoformat() if j.updated_at else None,
        "skills": skills,
        "benefits": [] if public_preview else benefits,
        "questions": [] if public_preview else questions,
        "is_saved": (j.id in saved_ids) if saved_ids is not None else False,
        "details_locked": public_preview,
    }
    if cand is not None:
        cand_skills = [s.name for s in cand.skills]
        match = compute_skill_match(db, cand_skills, cand.total_experience_years, skills, j.min_experience, j.max_experience)
        data["compatibility"] = match
    return data


def _unverified_can_publish(db: Session) -> bool:
    ps = db.query(PlatformSetting).filter_by(key="policy").first()
    if ps and isinstance(ps.value_json, dict) and "unverified_employer_can_publish" in ps.value_json:
        return bool(ps.value_json["unverified_employer_can_publish"])
    return settings.UNVERIFIED_EMPLOYER_CAN_PUBLISH


class JobCreateIn(BaseModel):
    title: str = Field(min_length=3, max_length=240)
    department_name: Optional[str] = None
    category_name: Optional[str] = "Software Engineering"
    industry: Optional[str] = None
    description: str = Field(min_length=20)
    responsibilities: list[str] = []
    education_requirement: Optional[str] = None
    min_experience: float = 0.0
    max_experience: float = 5.0
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    currency: str = "INR"
    show_salary: bool = True
    country: str = "India"
    city: str = "Bengaluru"
    work_mode: str = "hybrid"
    employment_type: str = "full_time"
    vacancies: int = 1
    job_level: Optional[str] = "Mid-Level"
    requisition_status: Optional[str] = "Approved"
    job_summary: Optional[str] = ""
    preferred_skills: list[str] = []
    certifications: list[str] = []
    joining_timeline: Optional[str] = "30 Days"
    skills: list[str] = []
    benefits: list[str] = []
    questions: list[dict] = []
    is_featured: bool = False
    is_urgent: bool = False
    is_campus: bool = False
    publish_now: bool = False
    scheduled_publish_at: Optional[datetime] = None
    duration_days: Optional[int] = None
    deadline_at: Optional[datetime] = None


class JobScheduleIn(BaseModel):
    publish_mode: str = "schedule"  # schedule | publish_now | clear
    scheduled_publish_at: Optional[datetime] = None
    duration_days: Optional[int] = None
    deadline_at: Optional[datetime] = None


def _ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _promote_due_scheduled_jobs(db: Session, company_id: str | None = None) -> None:
    now = datetime.now(timezone.utc)
    q = db.query(Job).filter(Job.is_deleted.is_(False), Job.status == "scheduled", Job.scheduled_publish_at.isnot(None))
    if company_id:
        q = q.filter(Job.company_id == company_id)
    changed = False
    for j in q.all():
        sched = _ensure_utc(j.scheduled_publish_at)
        if sched and sched <= now:
            j.status = "published"
            j.published_at = sched
            if not j.expires_at or _ensure_utc(j.expires_at) <= sched:
                j.expires_at = sched + timedelta(days=45)
            changed = True
    if changed:
        db.commit()


class JobStatusIn(BaseModel):
    status: str


class JobUpdateIn(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=240)
    department_name: Optional[str] = None
    category_name: Optional[str] = None
    industry: Optional[str] = None
    description: Optional[str] = Field(default=None, min_length=20)
    responsibilities: Optional[list[str]] = None
    education_requirement: Optional[str] = None
    min_experience: Optional[float] = None
    max_experience: Optional[float] = None
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    currency: Optional[str] = None
    show_salary: Optional[bool] = None
    country: Optional[str] = None
    city: Optional[str] = None
    work_mode: Optional[str] = None
    employment_type: Optional[str] = None
    vacancies: Optional[int] = None
    joining_timeline: Optional[str] = None
    skills: Optional[list[str]] = None
    benefits: Optional[list[str]] = None
    is_featured: Optional[bool] = None
    is_urgent: Optional[bool] = None
    is_campus: Optional[bool] = None


class JobTemplateIn(BaseModel):
    name: str
    template_payload: dict


class ReportJobIn(BaseModel):
    reason: str


@router.get("")
def search_jobs(
    q: Optional[str] = None,
    location: Optional[str] = None,
    skill: Optional[str] = None,
    company: Optional[str] = None,
    category: Optional[str] = None,
    industry: Optional[str] = None,
    work_mode: Optional[str] = None,
    employment_type: Optional[str] = None,
    min_exp: Optional[float] = None,
    max_exp: Optional[float] = None,
    min_salary: Optional[int] = None,
    verified_only: bool = False,
    featured_only: bool = False,
    campus_only: bool = False,
    posted_days: Optional[int] = None,
    sort_by: str = "recent",
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=50),
    auth: AuthContext | None = Depends(get_optional_auth),
    db: Session = Depends(get_db),
):
    _promote_due_scheduled_jobs(db)
    query = filter_jobs(db.query(Job).filter(Job.is_deleted.is_(False), Job.status == "published"), db)

    # Natural-language query parsing (e.g., "remote python engineer bangalore")
    if q:
        ql = q.strip().lower()
        for wm in ("remote", "hybrid", "office"):
            if wm in ql and not work_mode:
                query = query.filter(Job.work_mode == wm)
                ql = ql.replace(wm, "").strip()
        for token in [t for t in re.split(r"[\s,]+", ql) if len(t) >= 2 and t not in ("in", "at", "for", "with", "jobs", "roles", "near")]:
            like = f"%{token}%"
            skill_job_ids = [r[0] for r in db.query(JobSkill.job_id).filter(JobSkill.name.ilike(like)).all()]
            comp_ids = [r[0] for r in db.query(Company.id).filter(Company.name.ilike(like)).all()]
            conds = [Job.title.ilike(like), Job.description.ilike(like), Job.city.ilike(like), Job.category_name.ilike(like)]
            if skill_job_ids:
                conds.append(Job.id.in_(skill_job_ids))
            if comp_ids:
                conds.append(Job.company_id.in_(comp_ids))
            query = query.filter(or_(*conds))

    if location:
        query = query.filter(or_(Job.city.ilike(f"%{location}%"), Job.country.ilike(f"%{location}%")))
    if skill:
        ids = [r[0] for r in db.query(JobSkill.job_id).filter(JobSkill.name.ilike(f"%{skill}%")).all()]
        query = query.filter(Job.id.in_(ids)) if ids else query.filter(Job.id == "__none__")
    if company:
        cids = [r[0] for r in db.query(Company.id).filter(Company.name.ilike(f"%{company}%")).all()]
        query = query.filter(Job.company_id.in_(cids)) if cids else query.filter(Job.id == "__none__")
    if category:
        query = query.filter(Job.category_name.ilike(f"%{category}%"))
    if industry:
        query = query.filter(Job.industry.ilike(f"%{industry}%"))
    if work_mode:
        query = query.filter(Job.work_mode == work_mode)
    if employment_type:
        query = query.filter(Job.employment_type == employment_type)
    if min_exp is not None:
        query = query.filter(Job.max_experience >= min_exp)
    if max_exp is not None:
        query = query.filter(Job.min_experience <= max_exp)
    if min_salary is not None:
        query = query.filter(Job.salary_max >= min_salary)
    if featured_only:
        query = query.filter(Job.is_featured.is_(True))
    if campus_only:
        query = query.filter(Job.is_campus.is_(True))
    if verified_only:
        vids = [r[0] for r in db.query(Company.id).filter_by(verification_status="verified").all()]
        query = query.filter(Job.company_id.in_(vids)) if vids else query.filter(Job.id == "__none__")
    if posted_days:
        cutoff = datetime.now(timezone.utc) - timedelta(days=posted_days)
        query = query.filter(Job.published_at >= cutoff)

    total = query.count()
    if sort_by == "salary_desc":
        query = query.order_by(Job.salary_max.desc().nullslast())
    elif sort_by == "trending":
        query = query.order_by(Job.views_count.desc(), Job.applications_count.desc())
    else:
        query = query.order_by(Job.is_featured.desc(), Job.published_at.desc().nullslast(), Job.created_at.desc())

    rows = query.offset((page - 1) * page_size).limit(page_size).all()
    saved_ids: set[str] | None = None
    cand: CandidateProfile | None = None
    if auth and auth.user.user_type == "candidate":
        cand = db.query(CandidateProfile).filter_by(user_id=auth.user.id).first()
        if cand:
            saved_ids = {s.job_id for s in db.query(SavedJob).filter_by(candidate_id=cand.id).all()}

    items = [_serialize_job(db, j, saved_ids=saved_ids, cand=cand, public_preview=(auth is None)) for j in rows]
    if cand:
        db.commit()
    return paginated(items, total, page, page_size)


@router.get("/candidate-tabs")
def public_candidate_tabs(db: Session = Depends(get_db)):
    """Public read-only visibility flags for Candidate Marketplace & Portal tabs."""
    from app.admin.router import get_candidate_tabs_config
    return ok(get_candidate_tabs_config(db))


@router.get("/global-theme")
def public_global_theme(db: Session = Depends(get_db)):
    """Public read-only global theme settings pushed by Master Admin to all modules."""
    from app.admin.router import get_global_theme_config
    return ok(get_global_theme_config(db))


@router.get("/public-catalog")
def public_job_catalog(db: Session = Depends(get_db)):
    """Pre-login public job showcase grouped by Tech Stack & Company (preview-only; details require login)."""
    from app.admin.router import get_candidate_tabs_config
    mock_enabled = is_mock_data_enabled(db)
    marketplace_tabs = get_candidate_tabs_config(db)
    jobs = (
        filter_jobs(db.query(Job).filter(Job.is_deleted.is_(False), Job.status == "published"), db)
        .order_by(Job.is_featured.desc(), Job.published_at.desc().nullslast())
        .all()
    )
    previews = [_serialize_job(db, j, public_preview=True) for j in jobs]

    stack_map: dict[str, list[dict]] = {}
    company_map: dict[str, dict] = {}
    for p in previews:
        for sk in p["skills"]:
            stack_map.setdefault(sk, []).append(p)
        cid = p["company_id"]
        if cid not in company_map:
            company_map[cid] = {
                "company_id": cid,
                "company_name": p["company_name"],
                "company_verified": p["company_verified"],
                "company_rating": p["company_rating"],
                "logo_url": p["company_logo_url"],
                "brand_color": p["company_brand_color"],
                "industry": p["industry"],
                "open_roles": 0,
                "jobs": [],
            }
        company_map[cid]["open_roles"] += 1
        company_map[cid]["jobs"].append(p)

    by_tech_stack = [
        {"tech": k, "count": len(v), "jobs": v}
        for k, v in sorted(stack_map.items(), key=lambda x: (-len(x[1]), x[0]))
    ]
    by_company = sorted(company_map.values(), key=lambda x: -x["open_roles"])
    return ok({
        "total_jobs": len(previews),
        "candidates_free": True,
        "details_require_login": True,
        "mock_data_enabled": mock_enabled,
        "marketplace_tabs": marketplace_tabs,
        "jobs": previews,
        "by_tech_stack": by_tech_stack,
        "by_company": by_company,
    })


@router.get("/autocomplete")
def autocomplete(q: str = Query("", min_length=1), db: Session = Depends(get_db)):
    like = f"%{q}%"
    titles = [r[0] for r in filter_jobs(db.query(Job.title).filter(Job.status == "published", Job.title.ilike(like)), db).distinct().limit(6).all()]
    skills = [r[0] for r in db.query(JobSkill.name).join(Job, Job.id == JobSkill.job_id).filter(Job.status == "published", JobSkill.name.ilike(like)).distinct().limit(6).all()] if is_mock_data_enabled(db) else [r[0] for r in filter_jobs(db.query(JobSkill.name).join(Job, Job.id == JobSkill.job_id).filter(Job.status == "published", JobSkill.name.ilike(like)), db).distinct().limit(6).all()]
    cities = [r[0] for r in filter_jobs(db.query(Job.city).filter(Job.status == "published", Job.city.ilike(like)), db).distinct().limit(5).all()]
    companies = [r[0] for r in filter_companies(db.query(Company.name).filter(Company.name.ilike(like)), db).distinct().limit(5).all()]
    return ok({"titles": titles, "skills": skills, "cities": cities, "companies": companies})


@router.get("/recommended")
def recommended_jobs(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cand = db.query(CandidateProfile).filter_by(user_id=auth.user.id).first()
    saved_ids = {s.job_id for s in db.query(SavedJob).filter_by(candidate_id=cand.id).all()} if cand else set()
    jobs = filter_jobs(db.query(Job).filter(Job.is_deleted.is_(False), Job.status == "published"), db).all()
    items = [_serialize_job(db, j, saved_ids=saved_ids, cand=cand) for j in jobs]
    # Strict desired-skillset matching: only return jobs that match at least 1 candidate skill
    matched_items = [x for x in items if len(x.get("compatibility", {}).get("matched_skills") or []) > 0]
    matched_items.sort(key=lambda x: x.get("compatibility", {}).get("score", 0), reverse=True)
    db.commit()
    return ok(matched_items)


@router.get("/salary-insights")
def salary_insights(category: Optional[str] = None, db: Session = Depends(get_db)):
    query = filter_jobs(db.query(Job).filter(Job.is_deleted.is_(False), Job.status == "published", Job.salary_min.isnot(None), Job.currency == "INR"), db)
    if category:
        query = query.filter(Job.category_name.ilike(f"%{category}%"))
    rows = query.all()
    buckets: dict[str, list[int]] = {}
    for j in rows:
        key = j.category_name or "Other"
        mid = ((j.salary_min or 0) + (j.salary_max or j.salary_min or 0)) // 2
        buckets.setdefault(key, []).append(mid)
    insights = [
        {"category": k, "jobs_count": len(v), "avg_salary_inr": int(sum(v) / len(v)), "min_inr": min(v), "max_inr": max(v)}
        for k, v in buckets.items()
    ]
    return ok(insights)


@router.get("/employer/next-reference-id")
def get_next_job_reference_id(auth: AuthContext = Depends(require_permission("jobs:create")), db: Session = Depends(get_db)):
    """Preview the next auto-generated sequential Reference Job ID for this company's unique code."""
    if not auth.company_id:
        raise AppError("No company workspace", 400, "NO_COMPANY")
    company = db.query(Company).filter_by(id=auth.company_id).first()
    if not company:
        raise AppError("Company not found", 404, "NOT_FOUND")
    code, next_ref, seq = generate_next_job_reference_id(db, company)
    db.commit()
    return ok({
        "company_code": code,
        "company_name": company.name,
        "next_reference_id": next_ref,
        "sequence_number": seq,
    })


@router.get("/employer/schedule-policy")
def get_employer_schedule_policy(auth: AuthContext = Depends(require_permission("jobs:create")), db: Session = Depends(get_db)):
    if not auth.company_id:
        raise AppError("No company workspace", 400, "NO_COMPANY")
    ents = get_company_entitlements(db, auth.company_id)
    return ok(ents["schedule_policy"])


@router.get("/employer/list")
def list_employer_jobs(auth: AuthContext = Depends(require_permission("jobs:create")), db: Session = Depends(get_db)):
    if not auth.company_id:
        raise AppError("No company workspace", 400, "NO_COMPANY")
    _promote_due_scheduled_jobs(db, company_id=auth.company_id)
    rows = filter_jobs(db.query(Job).filter_by(company_id=auth.company_id, is_deleted=False), db).order_by(Job.created_at.desc()).all()
    return ok([_serialize_job(db, j) for j in rows])


@router.get("/employer/templates")
def list_templates(auth: AuthContext = Depends(require_permission("jobs:create")), db: Session = Depends(get_db)):
    rows = db.query(JobTemplate).filter_by(company_id=auth.company_id).all()
    return ok([{"id": r.id, "name": r.name, "template_payload": r.template_payload} for r in rows])


@router.post("/employer/templates", status_code=201)
def create_template(payload: JobTemplateIn, auth: AuthContext = Depends(require_permission("jobs:create")), db: Session = Depends(get_db)):
    t = JobTemplate(company_id=auth.company_id, name=payload.name, template_payload=payload.template_payload, created_by_id=auth.user.id)
    db.add(t)
    db.commit()
    return ok({"id": t.id, "name": t.name}, "Template saved")


@router.get("/{job_id}")
def get_job_detail(job_id: str, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    """Full job details strictly require authentication (job seekers register for free)."""
    j = db.query(Job).filter_by(id=job_id, is_deleted=False).first()
    if not j:
        raise AppError("Job not found", 404, "NOT_FOUND")
    j.views_count += 1
    cand = None
    saved_ids = set()
    if auth.user.user_type == "candidate":
        cand = db.query(CandidateProfile).filter_by(user_id=auth.user.id).first()
        if cand:
            saved_ids = {s.job_id for s in db.query(SavedJob).filter_by(candidate_id=cand.id).all()}
            db.add(RecentJobView(candidate_id=cand.id, job_id=j.id, viewed_at=datetime.now(timezone.utc)))
    data = _serialize_job(db, j, saved_ids=saved_ids, cand=cand, public_preview=False)
    similar = db.query(Job).filter(Job.id != j.id, Job.status == "published", Job.category_name == j.category_name).limit(3).all()
    data["similar_jobs"] = [{"id": s.id, "title": s.title, "city": s.city, "work_mode": s.work_mode} for s in similar]
    db.commit()
    return ok(data)


@router.post("", status_code=201)
def create_job(payload: JobCreateIn, auth: AuthContext = Depends(require_permission("jobs:create")), db: Session = Depends(get_db)):
    if not auth.company_id:
        raise AppError("No company workspace", 400, "NO_COMPANY")
    require_recruiter_license(db, auth.user.id, auth.company_id, auth.roles)
    company = db.query(Company).filter_by(id=auth.company_id).first()
    if not company:
        raise AppError("Company not found", 404, "NOT_FOUND")

    risk = check_suspicious_job_content(db, payload.title, payload.description)
    cat = db.query(JobCategory).filter_by(name=payload.category_name).first()

    target_status = "draft"
    billing_source = "free"
    published_at = None
    scheduled_at = None
    now = datetime.now(timezone.utc)
    policy = get_company_entitlements(db, company.id)["schedule_policy"]
    dur_days = payload.duration_days or policy["default_duration_days"]
    if dur_days > policy["max_duration_days"]:
        raise AppError(
            f"Your {policy['plan_name']} plan allows job durations up to {policy['max_duration_days']} days.",
            400,
            "DURATION_EXCEEDS_PLAN",
        )
    expires_at = now + timedelta(days=dur_days)
    deadline_at = _ensure_utc(payload.deadline_at) if policy["auto_close_enabled"] else None

    if payload.scheduled_publish_at and not payload.publish_now:
        sched = _ensure_utc(payload.scheduled_publish_at)
        if not sched or sched <= now:
            raise AppError("Scheduled publish date & time must be in the future.", 400, "INVALID_SCHEDULE_TIME")
        if sched > now + timedelta(days=policy["max_schedule_days"]):
            raise AppError(
                f"Your {policy['plan_name']} plan allows scheduling up to {policy['max_schedule_days']} days in advance.",
                400,
                "SCHEDULE_EXCEEDS_PLAN",
            )
        if company.verification_status != "verified" and not _unverified_can_publish(db):
            target_status = "pending_approval"
        else:
            allowed, bsrc = consume_job_credit_if_needed(db, company.id, "new", prefer_featured=payload.is_featured)
            if not allowed:
                raise AppError("Job posting limit reached and no pay-per-job credits remain.", 402, "POSTING_LIMIT_REACHED")
            billing_source = bsrc
            target_status = "pending_approval" if risk["is_suspicious"] else "scheduled"
        scheduled_at = sched
        expires_at = sched + timedelta(days=dur_days)
    elif payload.publish_now:
        if company.verification_status != "verified" and not _unverified_can_publish(db):
            target_status = "pending_approval"
        else:
            allowed, bsrc = consume_job_credit_if_needed(db, company.id, "new", prefer_featured=payload.is_featured)
            if not allowed:
                raise AppError("Job posting limit reached and no pay-per-job credits remain. Upgrade plan or buy credits.", 402, "POSTING_LIMIT_REACHED")
            billing_source = bsrc
            target_status = "pending_approval" if risk["is_suspicious"] else "published"
            if target_status == "published":
                published_at = now
                expires_at = now + timedelta(days=dur_days)

    _code, auto_ref_id, _seq = generate_next_job_reference_id(db, company)

    j = Job(
        reference_id=auto_ref_id,
        company_id=company.id,
        category_id=cat.id if cat else None,
        created_by_id=auth.user.id,
        recruiter_id=auth.user.id,
        title=payload.title.strip(),
        department_name=payload.department_name,
        category_name=payload.category_name,
        industry=payload.industry or company.industry,
        description=payload.description,
        responsibilities=payload.responsibilities,
        education_requirement=payload.education_requirement,
        min_experience=payload.min_experience,
        max_experience=payload.max_experience,
        salary_min=payload.salary_min,
        salary_max=payload.salary_max,
        currency=payload.currency,
        show_salary=payload.show_salary,
        country=payload.country,
        city=payload.city,
        work_mode=payload.work_mode,
        employment_type=payload.employment_type,
        vacancies=payload.vacancies,
        joining_timeline=payload.joining_timeline,
        is_featured=payload.is_featured,
        is_urgent=payload.is_urgent,
        is_campus=payload.is_campus,
        status=target_status,
        billing_source=billing_source,
        scheduled_publish_at=scheduled_at,
        published_at=published_at,
        expires_at=expires_at,
        deadline_at=deadline_at,
        is_suspicious=risk["is_suspicious"],
        suspicious_reason="; ".join(risk["flags"]) if risk["flags"] else None,
    )
    db.add(j)
    db.flush()

    if payload.job_level or payload.requisition_status:
        from sqlalchemy.orm.attributes import flag_modified
        ps_meta = db.query(PlatformSetting).filter_by(key="jobs_extra_meta").first()
        meta_map = dict(ps_meta.value_json or {}) if ps_meta and isinstance(ps_meta.value_json, dict) else {}
        meta_map[j.id] = {
            "job_level": (payload.job_level or "Mid-Level").strip(),
            "requisition_status": (payload.requisition_status or "Approved").strip(),
            "job_summary": (payload.job_summary or "").strip(),
            "preferred_skills": [s.strip() for s in (payload.preferred_skills or []) if s.strip()],
            "certifications": [c.strip() for c in (payload.certifications or []) if c.strip()],
        }
        if ps_meta:
            ps_meta.value_json = meta_map
            flag_modified(ps_meta, "value_json")
        else:
            db.add(PlatformSetting(key="jobs_extra_meta", category="jobs", value_json=meta_map, description="Extra job posting metadata (job_level, requisition_status)"))

    for idx, sk in enumerate(payload.skills):
        if sk.strip():
            db.add(JobSkill(job_id=j.id, name=sk.strip(), is_required=(idx < 4)))
    for bf in payload.benefits:
        if bf.strip():
            db.add(JobBenefit(job_id=j.id, label=bf.strip()))
    for q in payload.questions:
        if q.get("question_text"):
            db.add(JobQuestion(job_id=j.id, question_text=q["question_text"], question_type=q.get("question_type", "text"), options=q.get("options", []), is_required=q.get("is_required", True)))

    if risk["is_suspicious"]:
        db.add(ModerationCase(resource_type="job", resource_id=j.id, reported_by_id=auth.user.id, reason=j.suspicious_reason or "Flagged by content check", severity="high"))

    log_audit(db, "job.created", "job", j.id, auth=auth, company_id=company.id, new_value={"reference_id": j.reference_id, "title": j.title, "status": j.status, "billing_source": billing_source})
    db.commit()
    return ok(_serialize_job(db, j), f"Job posted with ID {j.reference_id} ({j.status})")


@router.patch("/{job_id}/status")
def update_job_status(job_id: str, payload: JobStatusIn, auth: AuthContext = Depends(require_permission("jobs:publish")), db: Session = Depends(get_db)):
    valid_statuses = {"draft", "pending_approval", "published", "paused", "closed"}
    if payload.status not in valid_statuses:
        raise AppError(f"Invalid status '{payload.status}'. Must be one of {sorted(valid_statuses)}.", 400, "INVALID_STATUS")
    j = db.query(Job).filter_by(id=job_id, is_deleted=False).first()
    if not j:
        raise AppError("Job not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, j.company_id)
    if payload.status == "published":
        require_recruiter_license(db, auth.user.id, j.company_id, auth.roles)
    prev = j.status

    if payload.status == "published" and prev != "published":
        comp = db.query(Company).filter_by(id=j.company_id).first()
        if comp and comp.verification_status != "verified" and not _unverified_can_publish(db) and not auth.is_platform_admin:
            raise AppError("Unverified companies cannot publish jobs until approved by Master Admin.", 403, "COMPANY_NOT_VERIFIED")
        # Consume credit only on first publication so Publish <-> Unpublish toggles don't double-charge
        if not auth.is_platform_admin and not j.published_at:
            allowed, bsrc = consume_job_credit_if_needed(db, j.company_id, j.id, prefer_featured=j.is_featured)
            if not allowed:
                raise AppError("Posting limit reached and no credits available.", 402, "POSTING_LIMIT_REACHED")
            j.billing_source = bsrc
        now = datetime.now(timezone.utc)
        j.published_at = now
        exp_aware = j.expires_at.replace(tzinfo=timezone.utc) if (j.expires_at and j.expires_at.tzinfo is None) else j.expires_at
        if not exp_aware or exp_aware <= now:
            j.expires_at = now + timedelta(days=45)

    j.status = payload.status
    log_audit(db, "job.status_changed", "job", j.id, auth=auth, company_id=j.company_id, previous_value={"status": prev}, new_value={"status": j.status})
    db.commit()
    label = "unpublished (moved to draft)" if payload.status == "draft" and prev == "published" else f"updated to {j.status}"
    return ok(_serialize_job(db, j), f"Job {label}")


@router.put("/{job_id}")
def update_job(job_id: str, payload: JobUpdateIn, auth: AuthContext = Depends(require_permission("jobs:create")), db: Session = Depends(get_db)):
    j = db.query(Job).filter_by(id=job_id, is_deleted=False).first()
    if not j:
        raise AppError("Job not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, j.company_id)

    data = payload.model_dump(exclude_unset=True)
    skills = data.pop("skills", None)
    benefits = data.pop("benefits", None)

    for k, v in data.items():
        if k == "title" and v is not None:
            setattr(j, k, v.strip())
        else:
            setattr(j, k, v)

    if data.get("category_name"):
        cat = db.query(JobCategory).filter_by(name=data["category_name"]).first()
        j.category_id = cat.id if cat else j.category_id

    if skills is not None:
        db.query(JobSkill).filter_by(job_id=j.id).delete(synchronize_session=False)
        for idx, sk in enumerate(skills):
            if sk and sk.strip():
                db.add(JobSkill(job_id=j.id, name=sk.strip(), is_required=(idx < 4)))

    if benefits is not None:
        db.query(JobBenefit).filter_by(job_id=j.id).delete(synchronize_session=False)
        for bf in benefits:
            if bf and bf.strip():
                db.add(JobBenefit(job_id=j.id, label=bf.strip()))

    if "title" in data or "description" in data:
        risk = check_suspicious_job_content(db, j.title, j.description)
        j.is_suspicious = risk["is_suspicious"]
        j.suspicious_reason = "; ".join(risk["flags"]) if risk["flags"] else None

    log_audit(db, "job.updated", "job", j.id, auth=auth, company_id=j.company_id, new_value={"reference_id": j.reference_id, "title": j.title})
    db.commit()
    return ok(_serialize_job(db, j), f"Job {j.reference_id} updated")


@router.delete("/{job_id}")
def delete_job(job_id: str, auth: AuthContext = Depends(require_permission("jobs:create")), db: Session = Depends(get_db)):
    j = db.query(Job).filter_by(id=job_id, is_deleted=False).first()
    if not j:
        raise AppError("Job not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, j.company_id)
    j.is_deleted = True
    log_audit(db, "job.deleted", "job", j.id, auth=auth, company_id=j.company_id, previous_value={"reference_id": j.reference_id, "title": j.title, "status": j.status})
    db.commit()
    return ok({"id": j.id, "reference_id": j.reference_id}, f"Job {j.reference_id} deleted")


class ExtendJobIn(BaseModel):
    days: int = Field(default=30, ge=7, le=180)


@router.post("/{job_id}/extend")
def extend_job_expiry(job_id: str, payload: ExtendJobIn, auth: AuthContext = Depends(require_permission("jobs:publish")), db: Session = Depends(get_db)):
    j = db.query(Job).filter_by(id=job_id, is_deleted=False).first()
    if not j:
        raise AppError("Job not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, j.company_id)
    now = datetime.now(timezone.utc)
    base = j.expires_at if j.expires_at and j.expires_at.replace(tzinfo=j.expires_at.tzinfo or timezone.utc) > now else now
    if base.tzinfo is None:
        base = base.replace(tzinfo=timezone.utc)
    prev_exp = j.expires_at.isoformat() if j.expires_at else None
    j.expires_at = base + timedelta(days=payload.days)
    log_audit(db, "job.extended", "job", j.id, auth=auth, company_id=j.company_id, previous_value={"expires_at": prev_exp}, new_value={"expires_at": j.expires_at.isoformat(), "days": payload.days})
    db.commit()
    return ok(_serialize_job(db, j), f"Job validity extended by {payload.days} days")


@router.post("/{job_id}/schedule")
def schedule_job(job_id: str, payload: JobScheduleIn, auth: AuthContext = Depends(require_permission("jobs:publish")), db: Session = Depends(get_db)):
    j = db.query(Job).filter_by(id=job_id, is_deleted=False).first()
    if not j:
        raise AppError("Job not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, j.company_id)
    policy = get_company_entitlements(db, j.company_id)["schedule_policy"]
    now = datetime.now(timezone.utc)
    prev = {"status": j.status, "scheduled_publish_at": j.scheduled_publish_at.isoformat() if j.scheduled_publish_at else None}

    if payload.publish_mode == "clear":
        j.scheduled_publish_at = None
        if j.status == "scheduled":
            j.status = "draft"
        log_audit(db, "job.schedule_cleared", "job", j.id, auth=auth, company_id=j.company_id, previous_value=prev, new_value={"status": j.status})
        db.commit()
        return ok(_serialize_job(db, j), "Schedule cancelled — moved back to unpublished draft")

    dur_days = payload.duration_days or policy["default_duration_days"]
    if dur_days < 1 or dur_days > policy["max_duration_days"]:
        raise AppError(
            f"Your {policy['plan_name']} plan allows durations up to {policy['max_duration_days']} days.",
            400,
            "DURATION_EXCEEDS_PLAN",
        )

    if payload.publish_mode == "publish_now":
        require_recruiter_license(db, auth.user.id, j.company_id, auth.roles)
        j.status = "published"
        j.scheduled_publish_at = None
        j.published_at = now
        j.expires_at = now + timedelta(days=dur_days)
        if policy["auto_close_enabled"]:
            j.deadline_at = _ensure_utc(payload.deadline_at)
        log_audit(db, "job.published", "job", j.id, auth=auth, company_id=j.company_id, previous_value=prev, new_value={"status": "published", "duration_days": dur_days})
        db.commit()
        return ok(_serialize_job(db, j), f"Job published live for {dur_days} days")

    sched = _ensure_utc(payload.scheduled_publish_at)
    if not sched or sched <= now:
        raise AppError("Scheduled go-live date & time must be in the future.", 400, "INVALID_SCHEDULE_TIME")
    if sched > now + timedelta(days=policy["max_schedule_days"]):
        raise AppError(
            f"Your {policy['plan_name']} plan allows scheduling up to {policy['max_schedule_days']} days ahead.",
            400,
            "SCHEDULE_EXCEEDS_PLAN",
        )
    j.status = "scheduled"
    j.scheduled_publish_at = sched
    j.expires_at = sched + timedelta(days=dur_days)
    j.deadline_at = _ensure_utc(payload.deadline_at) if policy["auto_close_enabled"] else None
    log_audit(db, "job.scheduled", "job", j.id, auth=auth, company_id=j.company_id, previous_value=prev, new_value={"status": "scheduled", "scheduled_publish_at": sched.isoformat(), "duration_days": dur_days})
    db.commit()
    return ok(_serialize_job(db, j), f"Job scheduled for {sched.strftime('%d %b %Y, %I:%M %p')} UTC")


@router.post("/{job_id}/duplicate", status_code=201)
def duplicate_job(job_id: str, auth: AuthContext = Depends(require_permission("jobs:create")), db: Session = Depends(get_db)):
    src = db.query(Job).filter_by(id=job_id, is_deleted=False).first()
    if not src:
        raise AppError("Job not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, src.company_id)
    comp = db.query(Company).filter_by(id=src.company_id).first()
    dup_ref = generate_next_job_reference_id(db, comp)[1] if comp else f"HS-{datetime.now(timezone.utc).year}-{new_uuid()[:6].upper()}"
    copy = Job(
        reference_id=dup_ref,
        company_id=src.company_id, created_by_id=auth.user.id, recruiter_id=auth.user.id,
        title=f"{src.title} (Copy)", department_name=src.department_name, category_name=src.category_name,
        industry=src.industry, description=src.description, responsibilities=src.responsibilities,
        min_experience=src.min_experience, max_experience=src.max_experience,
        salary_min=src.salary_min, salary_max=src.salary_max, currency=src.currency,
        city=src.city, country=src.country, work_mode=src.work_mode, employment_type=src.employment_type,
        status="draft",
    )
    db.add(copy)
    db.flush()
    for sk in src.skills:
        db.add(JobSkill(job_id=copy.id, name=sk.name, is_required=sk.is_required))
    db.commit()
    return ok(_serialize_job(db, copy), "Job duplicated as draft")


@router.post("/{job_id}/report")
def report_job(job_id: str, payload: ReportJobIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    j = db.query(Job).filter_by(id=job_id).first()
    if not j:
        raise AppError("Job not found", 404, "NOT_FOUND")
    db.add(ModerationCase(resource_type="job", resource_id=j.id, reported_by_id=auth.user.id, reason=payload.reason, severity="medium"))
    db.commit()
    return ok(None, "Report submitted to moderation team")
