"""Applicant Tracking System (ATS) Pipeline, Stages, Notes, Tags, Candidate Search & Comparison API."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import AuthContext, enforce_company_scope, log_audit, notify_user, require_permission
from app.core.licensing import require_recruiter_license
from app.core.mock_data import filter_applications, filter_candidate_profiles
from app.core.responses import AppError, ok
from app.models import (
    Application,
    ApplicationStatusHistory,
    CandidateCertification,
    CandidateEducation,
    CandidateExperience,
    CandidateNote,
    CandidatePreference,
    CandidateProfile,
    CandidateProject,
    CandidateSkill,
    CandidateStageHistory,
    CandidateTag,
    CandidateTagLink,
    Job,
    PlatformSetting,
    RecruitmentStage,
    Resume,
    User,
)

router = APIRouter(prefix="/ats", tags=["ATS & Recruitment Pipeline"])


class StageCreateIn(BaseModel):
    code: str
    name: str
    color: str = "#2D2A6E"
    sort_order: int = 10
    mapped_candidate_status: str = "under_review"
    job_id: Optional[str] = None


class MoveStageIn(BaseModel):
    to_stage: str
    reason: Optional[str] = None
    screening_score: Optional[int] = None


class BulkMoveIn(BaseModel):
    application_ids: list[str]
    to_stage: str
    reason: Optional[str] = None


class NoteIn(BaseModel):
    content: str
    is_private: bool = False


class TagIn(BaseModel):
    name: str
    color: str = "#E86A17"


@router.get("/stages")
def list_stages(job_id: Optional[str] = None, auth: AuthContext = Depends(require_permission("ats:view")), db: Session = Depends(get_db)):
    if not auth.company_id:
        raise AppError("No company workspace", 400, "NO_COMPANY")
    query = db.query(RecruitmentStage).filter_by(company_id=auth.company_id)
    if job_id:
        custom = query.filter_by(job_id=job_id).order_by(RecruitmentStage.sort_order.asc()).all()
        if custom:
            return ok([{"id": s.id, "code": s.code, "name": s.name, "color": s.color, "sort_order": s.sort_order, "mapped_candidate_status": s.mapped_candidate_status} for s in custom])
    rows = query.filter(RecruitmentStage.job_id.is_(None)).order_by(RecruitmentStage.sort_order.asc()).all()
    return ok([{"id": s.id, "code": s.code, "name": s.name, "color": s.color, "sort_order": s.sort_order, "mapped_candidate_status": s.mapped_candidate_status} for s in rows])


@router.post("/stages", status_code=201)
def create_stage(payload: StageCreateIn, auth: AuthContext = Depends(require_permission("ats:manage")), db: Session = Depends(get_db)):
    s = RecruitmentStage(company_id=auth.company_id, **payload.model_dump())
    db.add(s)
    db.commit()
    return ok({"id": s.id, "code": s.code, "name": s.name}, "Recruitment stage added")


@router.get("/pipeline")
def get_pipeline(job_id: Optional[str] = None, auth: AuthContext = Depends(require_permission("ats:view")), db: Session = Depends(get_db)):
    if not auth.company_id:
        raise AppError("No company workspace", 400, "NO_COMPANY")
    stages = (
        db.query(RecruitmentStage)
        .filter_by(company_id=auth.company_id)
        .filter(RecruitmentStage.job_id.is_(None))
        .order_by(RecruitmentStage.sort_order.asc())
        .all()
    )
    app_q = filter_applications(db.query(Application).filter_by(company_id=auth.company_id), db)
    if job_id:
        app_q = app_q.filter_by(job_id=job_id)
    apps = app_q.all()

    by_stage: dict[str, list[dict]] = {s.code: [] for s in stages}
    for a in apps:
        cand = db.query(CandidateProfile).filter_by(id=a.candidate_id).first()
        u = db.query(User).filter_by(id=cand.user_id).first() if cand else None
        j = db.query(Job).filter_by(id=a.job_id).first()
        card = {
            "id": a.id,
            "candidate_id": a.candidate_id,
            "candidate_name": u.full_name if u else "Candidate",
            "candidate_email": u.email if u else "",
            "candidate_city": cand.city if cand else "",
            "experience_years": cand.total_experience_years if cand else 0,
            "candidate_headline": cand.headline if cand else "",
            "job_id": a.job_id,
            "job_title": j.title if j else "",
            "match_score": a.match_score,
            "screening_score": a.screening_score,
            "status": a.status,
            "stage": a.current_stage_code,
            "source": a.source,
            "skills": [sk.name for sk in cand.skills[:4]] if cand else [],
        }
        by_stage.setdefault(a.current_stage_code, []).append(card)

    columns = [
        {"code": s.code, "name": s.name, "color": s.color, "sort_order": s.sort_order, "candidates": by_stage.get(s.code, [])}
        for s in stages
    ]
    return ok({"columns": columns, "total_applications": len(apps)})


@router.post("/applications/{application_id}/move")
def move_stage(application_id: str, payload: MoveStageIn, auth: AuthContext = Depends(require_permission("ats:manage")), db: Session = Depends(get_db)):
    a = db.query(Application).filter_by(id=application_id).first()
    if not a:
        raise AppError("Application not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, a.company_id)
    require_recruiter_license(db, auth.user.id, a.company_id, auth.roles)

    stage = db.query(RecruitmentStage).filter_by(company_id=a.company_id, code=payload.to_stage).first()
    prev_stage = a.current_stage_code
    prev_status = a.status
    a.current_stage_code = payload.to_stage
    if stage:
        a.status = stage.mapped_candidate_status
    if payload.screening_score is not None:
        a.screening_score = payload.screening_score

    db.add(CandidateStageHistory(application_id=a.id, from_stage=prev_stage, to_stage=payload.to_stage, changed_by_id=auth.user.id, reason=payload.reason))
    db.add(ApplicationStatusHistory(application_id=a.id, previous_status=prev_status, new_status=a.status, changed_by_id=auth.user.id, note=payload.reason or f"Moved to {payload.to_stage.replace('_', ' ').title()}"))

    cand = db.query(CandidateProfile).filter_by(id=a.candidate_id).first()
    job = db.query(Job).filter_by(id=a.job_id).first()
    if cand:
        notify_user(db, cand.user_id, "status_update", f"Application Update: {job.title if job else ''}", f"Your application moved to {a.status.replace('_', ' ').title()}.", "/applications")

    log_audit(db, "ats.stage_moved", "application", a.id, auth=auth, company_id=a.company_id, previous_value={"stage": prev_stage}, new_value={"stage": payload.to_stage})
    db.commit()
    return ok({"id": a.id, "stage": a.current_stage_code, "status": a.status}, "Candidate moved")


@router.post("/applications/bulk-move")
def bulk_move(payload: BulkMoveIn, auth: AuthContext = Depends(require_permission("ats:manage")), db: Session = Depends(get_db)):
    updated = 0
    stage = db.query(RecruitmentStage).filter_by(company_id=auth.company_id, code=payload.to_stage).first()
    for app_id in payload.application_ids:
        a = db.query(Application).filter_by(id=app_id, company_id=auth.company_id).first()
        if not a:
            continue
        prev = a.current_stage_code
        a.current_stage_code = payload.to_stage
        if stage:
            a.status = stage.mapped_candidate_status
        db.add(CandidateStageHistory(application_id=a.id, from_stage=prev, to_stage=payload.to_stage, changed_by_id=auth.user.id, reason=payload.reason or "Bulk update"))
        updated += 1
    db.commit()
    return ok({"updated": updated}, f"Moved {updated} applications")


@router.post("/applications/{application_id}/notes", status_code=201)
def add_note(application_id: str, payload: NoteIn, auth: AuthContext = Depends(require_permission("ats:manage")), db: Session = Depends(get_db)):
    a = db.query(Application).filter_by(id=application_id).first()
    if not a:
        raise AppError("Application not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, a.company_id)
    n = CandidateNote(company_id=a.company_id, application_id=a.id, candidate_id=a.candidate_id, author_user_id=auth.user.id, content=payload.content, is_private=payload.is_private)
    db.add(n)
    db.commit()
    return ok({"id": n.id, "content": n.content}, "Note added")


@router.get("/tags")
def list_tags(auth: AuthContext = Depends(require_permission("ats:view")), db: Session = Depends(get_db)):
    rows = db.query(CandidateTag).filter_by(company_id=auth.company_id).all()
    return ok([{"id": t.id, "name": t.name, "color": t.color} for t in rows])


@router.post("/tags", status_code=201)
def create_tag(payload: TagIn, auth: AuthContext = Depends(require_permission("ats:manage")), db: Session = Depends(get_db)):
    t = CandidateTag(company_id=auth.company_id, name=payload.name.strip(), color=payload.color)
    db.add(t)
    db.commit()
    return ok({"id": t.id, "name": t.name, "color": t.color}, "Tag created")


@router.post("/candidates/{candidate_id}/tags/{tag_id}")
def tag_candidate(candidate_id: str, tag_id: str, auth: AuthContext = Depends(require_permission("ats:manage")), db: Session = Depends(get_db)):
    existing = db.query(CandidateTagLink).filter_by(tag_id=tag_id, candidate_id=candidate_id).first()
    if not existing:
        db.add(CandidateTagLink(tag_id=tag_id, candidate_id=candidate_id))
        db.commit()
    return ok(None, "Tag attached")


@router.get("/candidates/search")
def search_candidates(
    q: Optional[str] = None,
    city: Optional[str] = None,
    skill: Optional[str] = None,
    min_exp: Optional[float] = None,
    auth: AuthContext = Depends(require_permission("candidates:search")),
    db: Session = Depends(get_db),
):
    """Privacy-preserving talent discovery: excludes private profiles."""
    query = filter_candidate_profiles(
        db.query(CandidateProfile).filter(CandidateProfile.is_deleted.is_(False), CandidateProfile.visibility.in_(["public", "recruiters_only"])),
        db,
    )
    if q:
        like = f"%{q}%"
        sids = [r[0] for r in db.query(CandidateSkill.candidate_id).filter(CandidateSkill.name.ilike(like)).all()]
        conds = [CandidateProfile.headline.ilike(like), CandidateProfile.current_designation.ilike(like), CandidateProfile.summary.ilike(like)]
        if sids:
            conds.append(CandidateProfile.id.in_(sids))
        query = query.filter(or_(*conds))
    if city:
        query = query.filter(CandidateProfile.city.ilike(f"%{city}%"))
    if skill:
        sids = [r[0] for r in db.query(CandidateSkill.candidate_id).filter(CandidateSkill.name.ilike(f"%{skill}%")).all()]
        query = query.filter(CandidateProfile.id.in_(sids)) if sids else query.filter(CandidateProfile.id == "__none__")
    if min_exp is not None:
        query = query.filter(CandidateProfile.total_experience_years >= min_exp)

    rows = query.limit(40).all()
    items = []
    for cp in rows:
        u = db.query(User).filter_by(id=cp.user_id).first()
        items.append({
            "id": cp.id,
            "full_name": u.full_name if u else "Candidate",
            "headline": cp.headline,
            "summary": cp.summary,
            "city": cp.city,
            "country": cp.country,
            "avatar_url": u.avatar_url if u else None,
            "total_experience_years": cp.total_experience_years,
            "current_employer": cp.current_employer,
            "current_designation": cp.current_designation,
            "notice_period_days": cp.notice_period_days,
            "availability": cp.availability,
            "resume_score": cp.resume_score,
            "completion_percentage": cp.completion_percentage,
            "is_verified": cp.is_verified,
            "skills": [s.name for s in cp.skills],
        })
    return ok(items)


@router.get("/candidates/{candidate_id}")
def get_candidate_full_detail(
    candidate_id: str,
    auth: AuthContext = Depends(require_permission("candidates:search")),
    db: Session = Depends(get_db),
):
    """Full candidate profile for authorized employers. Respects private visibility unless the candidate applied to this company."""
    cp = db.query(CandidateProfile).filter_by(id=candidate_id, is_deleted=False).first()
    if not cp:
        raise AppError("Candidate not found", 404, "NOT_FOUND")
    has_applied_here = bool(
        auth.company_id
        and db.query(Application).filter_by(candidate_id=cp.id, company_id=auth.company_id).first()
    )
    if cp.visibility not in ("public", "recruiters_only") and not has_applied_here:
        raise AppError("This candidate profile is private.", 403, "PRIVATE_PROFILE")

    u = db.query(User).filter_by(id=cp.user_id).first()
    cover_ps = db.query(PlatformSetting).filter_by(key=f"candidate_cover:{cp.user_id}").first()
    cover_url = cover_ps.value_json.get("cover_url") if (cover_ps and isinstance(cover_ps.value_json, dict)) else None
    pref = db.query(CandidatePreference).filter_by(candidate_id=cp.id).first()
    exps = db.query(CandidateExperience).filter_by(candidate_id=cp.id).all()
    edus = db.query(CandidateEducation).filter_by(candidate_id=cp.id).all()
    projs = db.query(CandidateProject).filter_by(candidate_id=cp.id).all()
    certs = db.query(CandidateCertification).filter_by(candidate_id=cp.id).all()
    skills = db.query(CandidateSkill).filter_by(candidate_id=cp.id).all()
    resumes = db.query(Resume).filter_by(candidate_id=cp.id, is_deleted=False).order_by(Resume.is_primary.desc(), Resume.created_at.desc()).all()

    return ok({
        "id": cp.id,
        "user_id": cp.user_id,
        "full_name": u.full_name if u else "Candidate",
        "email": u.email if u else None,
        "mobile": u.mobile if u else None,
        "avatar_url": u.avatar_url if u else None,
        "cover_url": cover_url,
        "headline": cp.headline,
        "summary": cp.summary,
        "city": cp.city,
        "country": cp.country,
        "total_experience_years": cp.total_experience_years,
        "current_employer": cp.current_employer,
        "current_designation": cp.current_designation,
        "notice_period_days": cp.notice_period_days,
        "availability": cp.availability,
        "resume_score": cp.resume_score,
        "completion_percentage": cp.completion_percentage,
        "is_verified": cp.is_verified,
        "visibility": cp.visibility,
        "languages": cp.languages or [],
        "achievements": cp.achievements or [],
        "portfolio_url": cp.portfolio_url,
        "github_url": cp.github_url,
        "linkedin_url": cp.linkedin_url,
        "website_url": cp.website_url,
        "has_applied_to_company": has_applied_here,
        "skills": [
            {"id": s.id, "name": s.name, "skill_type": s.skill_type, "proficiency": s.proficiency, "years": s.years}
            for s in skills
        ],
        "experiences": [
            {
                "id": e.id, "company_name": e.company_name, "designation": e.designation,
                "location": e.location, "start_date": e.start_date, "end_date": e.end_date,
                "is_current": e.is_current, "description": e.description,
            }
            for e in exps
        ],
        "education": [
            {
                "id": ed.id, "qualification": ed.qualification, "field_of_study": ed.field_of_study,
                "university": ed.university, "college": ed.college, "passing_year": ed.passing_year,
                "grade": ed.grade,
            }
            for ed in edus
        ],
        "projects": [
            {
                "id": p.id, "title": p.title, "description": p.description,
                "tech_stack": p.tech_stack or [], "project_url": p.project_url,
            }
            for p in projs
        ],
        "certifications": [
            {
                "id": c.id, "name": c.name, "issuer": c.issuer,
                "issue_year": c.issue_year, "credential_url": c.credential_url,
            }
            for c in certs
        ],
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
        "resumes": [
            {
                "id": r.id,
                "title": r.title,
                "filename": r.versions[-1].original_filename if r.versions else None,
                "doc_type": (r.builder_data or {}).get("doc_type", "resume") if isinstance(r.builder_data, dict) else "resume",
                "is_primary": r.is_primary,
                "ats_score": r.resume_score,
                "has_file": bool(r.versions and r.versions[-1].storage_key),
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in resumes
        ],
    })


@router.get("/compare")
def compare_candidates(ids: str = Query(...), auth: AuthContext = Depends(require_permission("ats:compare")), db: Session = Depends(get_db)):
    id_list = [i.strip() for i in ids.split(",") if i.strip()][:5]
    out = []
    for cid in id_list:
        cp = db.query(CandidateProfile).filter_by(id=cid).first()
        if not cp:
            continue
        u = db.query(User).filter_by(id=cp.user_id).first()
        out.append({
            "id": cp.id,
            "full_name": u.full_name if u else "",
            "headline": cp.headline,
            "city": cp.city,
            "total_experience_years": cp.total_experience_years,
            "notice_period_days": cp.notice_period_days,
            "resume_score": cp.resume_score,
            "skills": [s.name for s in cp.skills],
            "education": [f"{e.qualification} ({e.university})" for e in cp.education],
        })
    return ok(out)
