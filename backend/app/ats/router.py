"""Applicant Tracking System (ATS) Pipeline, Stages, Notes, Tags, Candidate Search & Comparison API."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.candidates.pan_id import get_pan_id_map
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


def _lifecycle_to_pipeline_stage(req: dict) -> str:
    """Maps a lifecycle / screening REQ status + latest interview round to the ATS Pipeline Board stage code."""
    st = req.get("status") or ""
    ivs = req.get("interviews") or []
    latest_round = str(ivs[-1].get("round") or "").upper() if ivs else ""
    if st == "Shortlisted":
        return "shortlisted"
    if st in ("Recruitment Initiated", "Screening in Progress", "Screening Completed"):
        return "recruiter_screening"
    if st in ("Interview Scheduled", "Interview Completed"):
        if "HR" in latest_round:
            return "hr_interview"
        if "MANAGER" in latest_round:
            return "manager_interview"
        return "technical_interview"
    if st in ("Under Evaluation", "Selected"):
        return "final_selection"
    if st == "Offer Released":
        return "offer_released"
    if st == "Offer Accepted":
        return "offer_accepted"
    if st == "Offer Confirmed":
        return "hired"
    if st == "On Hold":
        return "on_hold"
    if st in ("Rejected", "Cancelled"):
        return "rejected"
    return "recruiter_screening"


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

    # Index live lifecycle_bgv:{company_id} records by application_id so Screening & Zoom updates sync onto the board
    from app.models import PlatformSetting
    ps_lc = db.query(PlatformSetting).filter_by(key=f"lifecycle_bgv:{auth.company_id}").first()
    lc_reqs: list[dict] = (ps_lc.value_json.get("requests", []) if ps_lc and isinstance(ps_lc.value_json, dict) else [])
    lc_by_app: dict[str, dict] = {r["application_id"]: r for r in lc_reqs if r.get("application_id")}
    matched_lc_ids: set[str] = set()

    by_stage: dict[str, list[dict]] = {s.code: [] for s in stages}
    valid_stage_codes = {s.code for s in stages}
    recruiter_names: set[str] = set()

    for a in apps:
        cand = db.query(CandidateProfile).filter_by(id=a.candidate_id).first()
        u = db.query(User).filter_by(id=cand.user_id).first() if cand else None
        j = db.query(Job).filter_by(id=a.job_id).first()
        lc = lc_by_app.get(a.id)
        lc_hist_by = (((lc.get("history") or [{}])[0] or {}).get("updated_by") if lc else None)
        recruiter_name = (
            (lc.get("recruiter_name") or lc.get("initiated_by") or lc_hist_by) if lc else None
        ) or "Direct Apply / HR"
        recruiter_names.add(recruiter_name)
        target_stage = a.current_stage_code
        ivs = (lc.get("interviews") or []) if lc else []
        latest_iv = ivs[-1] if ivs else None
        if lc:
            matched_lc_ids.add(lc["id"])
            mapped = _lifecycle_to_pipeline_stage(lc)
            if mapped in valid_stage_codes:
                target_stage = mapped
        card = {
            "id": a.id,
            "candidate_id": a.candidate_id,
            "candidate_name": u.full_name if u else "Candidate",
            "candidate_email": u.email if u else "",
            "avatar_url": u.avatar_url if u else None,
            "candidate_city": cand.city if cand else "",
            "experience_years": cand.total_experience_years if cand else 0,
            "candidate_headline": cand.headline if cand else "",
            "job_id": a.job_id,
            "job_title": j.title if j else "",
            "match_score": a.match_score,
            "screening_score": a.screening_score,
            "status": a.status,
            "stage": target_stage,
            "source": a.source,
            "recruiter_name": recruiter_name,
            "skills": [sk.name for sk in cand.skills[:4]] if cand else [],
            "recruitment_request_id": lc.get("recruitment_request_id") if lc else None,
            "lifecycle_status": lc.get("status") if lc else None,
            "round_label": latest_iv.get("round") if latest_iv else None,
            "round_status": latest_iv.get("status") if latest_iv else None,
            "employee_id": lc.get("employee_id") if lc else None,
            "bgv_status": (lc.get("bgv") or {}).get("status") if lc and lc.get("bgv") else None,
            "hrms_active": bool(lc and lc.get("hrms_account")),
            "is_lifecycle_synced": bool(lc),
        }
        by_stage.setdefault(target_stage, []).append(card)

    # Also include sourced / Candidate Search lifecycle requests (app_id=None, e.g., Aarvik REQ-KAL1-2026-0005)
    total_count = len(apps)
    for lc in lc_reqs:
        if lc.get("id") in matched_lc_ids:
            continue
        if job_id and lc.get("job_id") and lc.get("job_id") != job_id:
            continue
        cu = db.query(User).filter(User.email.ilike(lc.get("candidate_email") or "")).first()
        cp = db.query(CandidateProfile).filter_by(user_id=cu.id).first() if cu else None
        ivs = lc.get("interviews") or []
        latest_iv = ivs[-1] if ivs else None
        lc_hist_by = ((lc.get("history") or [{}])[0] or {}).get("updated_by")
        recruiter_name = (lc.get("recruiter_name") or lc.get("initiated_by") or lc_hist_by or "HR Team").strip()
        recruiter_names.add(recruiter_name)
        target_stage = _lifecycle_to_pipeline_stage(lc)
        if target_stage not in valid_stage_codes and stages:
            target_stage = stages[0].code
        card = {
            "id": f"lc:{lc['id']}",
            "lifecycle_id": lc["id"],
            "candidate_id": cp.id if cp else lc.get("candidate_profile_id"),
            "candidate_name": lc.get("candidate_name") or (cu.full_name if cu else "Candidate"),
            "candidate_email": lc.get("candidate_email") or "",
            "avatar_url": cu.avatar_url if cu else None,
            "candidate_city": cp.city if cp else "",
            "experience_years": cp.total_experience_years if cp else 0,
            "candidate_headline": cp.headline if cp else "",
            "job_id": lc.get("job_id"),
            "job_title": lc.get("job_title") or "",
            "match_score": int(lc.get("match_score") or 90),
            "screening_score": None,
            "status": lc.get("status") or "",
            "stage": target_stage,
            "source": "Candidate Search · Screening",
            "recruiter_name": recruiter_name,
            "skills": [sk.name for sk in cp.skills[:4]] if cp else [],
            "recruitment_request_id": lc.get("recruitment_request_id"),
            "lifecycle_status": lc.get("status"),
            "round_label": latest_iv.get("round") if latest_iv else None,
            "round_status": latest_iv.get("status") if latest_iv else None,
            "employee_id": lc.get("employee_id"),
            "bgv_status": (lc.get("bgv") or {}).get("status") if lc.get("bgv") else None,
            "hrms_active": bool(lc.get("hrms_account")),
            "is_lifecycle_synced": True,
            "is_sourced_only": True,
        }
        by_stage.setdefault(target_stage, []).append(card)
        total_count += 1

    columns = [
        {"code": s.code, "name": s.name, "color": s.color, "sort_order": s.sort_order, "candidates": by_stage.get(s.code, [])}
        for s in stages
    ]
    return ok({"columns": columns, "total_applications": total_count, "recruiters": sorted(recruiter_names)})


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

    # Keep Screening & Interview (lifecycle_bgv) and Referrals in sync with ATS pipeline stage
    try:
        from sqlalchemy.orm.attributes import flag_modified
        from app.models import Company, PlatformSetting, User
        from app.employers.lifecycle_bgv import _sync_lifecycle_to_referrals

        cand_user = db.query(User).filter_by(id=cand.user_id).first() if (cand and cand.user_id) else None
        cand_email = (cand_user.email if cand_user else "").strip().lower()
        job_title = (job.title if job else "").strip().lower()
        stage_label_map = {
            "applied": "New Applicant",
            "new": "New Applicant",
            "new_applications": "New Applicant",
            "screening": "Screening In Progress",
            "resume_screening": "Screening In Progress",
            "screen_done": "Screening Completed",
            "screened": "Screening Completed",
            "shortlisted": "Shortlisted",
            "assessment": "Assessment In Progress",
            "iv_scheduled": "Interview Scheduled",
            "interview": "Interview Scheduled",
            "interview_scheduled": "Interview Scheduled",
            "iv_done": "Interview Completed",
            "technical_interview": "Technical Interview",
            "interviewing": "Interview In Progress",
            "evaluation": "HR Evaluation",
            "hr_round": "HR Round",
            "hr_interview": "HR Interview",
            "selected": "Selected",
            "on_hold": "On Hold",
            "offered": "Offer Released",
            "offer": "Offer Released",
            "offer_released": "Offer Released",
            "hired": "Joining Confirmed",
            "rejected": "Rejected",
            "withdrawn": "Rejected",
        }
        mapped_status = stage_label_map.get(
            (payload.to_stage or "").strip().lower(),
            (stage.name if stage and getattr(stage, "name", None) else payload.to_stage.replace("_", " ").title()),
        )
        lc_key = f"lifecycle_bgv:{a.company_id}"
        ps_lc = db.query(PlatformSetting).filter_by(key=lc_key).first()
        if ps_lc and isinstance(ps_lc.value_json, dict):
            state = dict(ps_lc.value_json)
            reqs = [dict(x) for x in (state.get("requests") or [])]
            lc_changed = False
            for r in reqs:
                same_app = r.get("application_id") == a.id
                same_person_job = (
                    cand_email
                    and (r.get("candidate_email") or "").strip().lower() == cand_email
                    and (not job_title or (r.get("job_title") or "").strip().lower() == job_title)
                )
                if same_app or same_person_job:
                    r["status"] = mapped_status
                    r["ats_stage_code"] = payload.to_stage
                    r["ats_status"] = a.status
                    r["application_id"] = a.id
                    lc_changed = True
            if lc_changed:
                state["requests"] = reqs
                ps_lc.value_json = state
                flag_modified(ps_lc, "value_json")
                comp_obj = db.query(Company).filter_by(id=a.company_id).first()
                if comp_obj:
                    _sync_lifecycle_to_referrals(db, comp_obj, state)
    except Exception:
        pass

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
    country: Optional[str] = None,
    employer: Optional[str] = None,
    skill: Optional[str] = None,
    skill_mode: str = "any",
    skill_proficiency: Optional[str] = None,
    min_exp: Optional[float] = None,
    max_exp: Optional[float] = None,
    max_notice_days: Optional[int] = None,
    qualification: Optional[str] = None,
    certification: Optional[str] = None,
    language: Optional[str] = None,
    work_mode: Optional[str] = None,
    employment_type: Optional[str] = None,
    open_to_relocate: Optional[bool] = None,
    expected_salary_max: Optional[int] = None,
    min_resume_score: Optional[int] = None,
    min_completion: Optional[int] = None,
    availability: Optional[str] = None,
    has_resume: bool = False,
    has_github: bool = False,
    has_linkedin: bool = False,
    featured_only: bool = False,
    verified_only: bool = False,
    exclude_applied: bool = False,
    updated_within_days: Optional[int] = None,
    visibility: Optional[str] = None,
    sort_by: str = "score_desc",
    auth: AuthContext = Depends(require_permission("candidates:search")),
    db: Session = Depends(get_db),
):
    """Privacy-preserving talent discovery with full enterprise recruiter & hiring-manager filters."""
    from datetime import timedelta

    query = filter_candidate_profiles(
        db.query(CandidateProfile).filter(CandidateProfile.is_deleted.is_(False), CandidateProfile.visibility.in_(["public", "recruiters_only"])),
        db,
    )
    if visibility in ("public", "recruiters_only"):
        query = query.filter(CandidateProfile.visibility == visibility)
    if verified_only:
        query = query.filter(CandidateProfile.is_verified.is_(True))
    if featured_only:
        query = query.filter(CandidateProfile.is_featured.is_(True))
    if has_github:
        query = query.filter(CandidateProfile.github_url.isnot(None), CandidateProfile.github_url != "")
    if has_linkedin:
        query = query.filter(CandidateProfile.linkedin_url.isnot(None), CandidateProfile.linkedin_url != "")
    if country:
        query = query.filter(CandidateProfile.country.ilike(f"%{country}%"))
    if city:
        query = query.filter(CandidateProfile.city.ilike(f"%{city}%"))
    if employer:
        like_emp = f"%{employer}%"
        eids_exp = [r[0] for r in db.query(CandidateExperience.candidate_id).filter(CandidateExperience.company_name.ilike(like_emp)).all()]
        e_conds = [CandidateProfile.current_employer.ilike(like_emp)]
        if eids_exp:
            e_conds.append(CandidateProfile.id.in_(eids_exp))
        query = query.filter(or_(*e_conds))
    if q:
        like = f"%{q}%"
        sids = [r[0] for r in db.query(CandidateSkill.candidate_id).filter(CandidateSkill.name.ilike(like)).all()]
        uids = [r[0] for r in db.query(User.id).filter(User.full_name.ilike(like)).all()]
        conds = [
            CandidateProfile.headline.ilike(like),
            CandidateProfile.current_designation.ilike(like),
            CandidateProfile.current_employer.ilike(like),
            CandidateProfile.summary.ilike(like),
        ]
        if sids:
            conds.append(CandidateProfile.id.in_(sids))
        if uids:
            conds.append(CandidateProfile.user_id.in_(uids))
        query = query.filter(or_(*conds))
    if skill:
        tokens = [t.strip() for t in skill.split(",") if t.strip()]
        if tokens:
            if skill_mode == "all":
                for tok in tokens:
                    sq = db.query(CandidateSkill.candidate_id).filter(CandidateSkill.name.ilike(f"%{tok}%"))
                    if skill_proficiency:
                        sq = sq.filter(CandidateSkill.proficiency.ilike(skill_proficiency))
                    sids = [r[0] for r in sq.all()]
                    query = query.filter(CandidateProfile.id.in_(sids)) if sids else query.filter(CandidateProfile.id == "__none__")
            else:
                s_conds = [CandidateSkill.name.ilike(f"%{tok}%") for tok in tokens]
                sq = db.query(CandidateSkill.candidate_id).filter(or_(*s_conds))
                if skill_proficiency:
                    sq = sq.filter(CandidateSkill.proficiency.ilike(skill_proficiency))
                sids = [r[0] for r in sq.all()]
                query = query.filter(CandidateProfile.id.in_(sids)) if sids else query.filter(CandidateProfile.id == "__none__")
    elif skill_proficiency:
        sids = [r[0] for r in db.query(CandidateSkill.candidate_id).filter(CandidateSkill.proficiency.ilike(skill_proficiency)).all()]
        query = query.filter(CandidateProfile.id.in_(sids)) if sids else query.filter(CandidateProfile.id == "__none__")
    if min_exp is not None:
        query = query.filter(CandidateProfile.total_experience_years >= min_exp)
    if max_exp is not None:
        query = query.filter(CandidateProfile.total_experience_years <= max_exp)
    if max_notice_days is not None:
        query = query.filter(CandidateProfile.notice_period_days <= max_notice_days)
    if min_resume_score is not None:
        query = query.filter(CandidateProfile.resume_score >= min_resume_score)
    if min_completion is not None:
        query = query.filter(CandidateProfile.completion_percentage >= min_completion)
    if availability:
        query = query.filter(CandidateProfile.availability.ilike(f"%{availability}%"))
    if updated_within_days is not None:
        cutoff = datetime.now(timezone.utc) - timedelta(days=updated_within_days)
        query = query.filter(CandidateProfile.updated_at >= cutoff)
    if qualification:
        like_q = f"%{qualification}%"
        eids = [
            r[0] for r in db.query(CandidateEducation.candidate_id)
            .filter(or_(CandidateEducation.qualification.ilike(like_q), CandidateEducation.field_of_study.ilike(like_q)))
            .all()
        ]
        query = query.filter(CandidateProfile.id.in_(eids)) if eids else query.filter(CandidateProfile.id == "__none__")
    if certification:
        like_c = f"%{certification}%"
        cids = [
            r[0] for r in db.query(CandidateCertification.candidate_id)
            .filter(or_(CandidateCertification.name.ilike(like_c), CandidateCertification.issuer.ilike(like_c)))
            .all()
        ]
        query = query.filter(CandidateProfile.id.in_(cids)) if cids else query.filter(CandidateProfile.id == "__none__")
    if has_resume:
        rids = [r[0] for r in db.query(Resume.candidate_id).filter(Resume.is_deleted.is_(False)).all()]
        query = query.filter(CandidateProfile.id.in_(rids)) if rids else query.filter(CandidateProfile.id == "__none__")
    if exclude_applied and auth.company_id:
        applied_ids = [r[0] for r in db.query(Application.candidate_id).filter_by(company_id=auth.company_id).all()]
        if applied_ids:
            query = query.filter(~CandidateProfile.id.in_(applied_ids))

    if sort_by == "exp_desc":
        query = query.order_by(CandidateProfile.total_experience_years.desc())
    elif sort_by == "exp_asc":
        query = query.order_by(CandidateProfile.total_experience_years.asc())
    elif sort_by == "notice_asc":
        query = query.order_by(CandidateProfile.notice_period_days.asc())
    elif sort_by == "recent":
        query = query.order_by(CandidateProfile.updated_at.desc())
    else:
        query = query.order_by(CandidateProfile.resume_score.desc(), CandidateProfile.completion_percentage.desc())

    rows = query.limit(100).all()
    items = []
    lang_tok = (language or "").strip().lower()
    wm_tok = (work_mode or "").strip().lower()
    et_tok = (employment_type or "").strip().lower()

    for cp in rows:
        # JSON-backed filters evaluated cleanly post-query for SQLite/Postgres parity
        if lang_tok:
            langs = [str(x).lower() for x in (cp.languages or [])]
            if not any(lang_tok in lg for lg in langs):
                continue
        pref = db.query(CandidatePreference).filter_by(candidate_id=cp.id).first()
        if wm_tok:
            wms = [str(x).lower() for x in (pref.work_modes or [])] if pref else []
            if not any(wm_tok in w for w in wms):
                continue
        if et_tok:
            ets = [str(x).lower() for x in (pref.employment_types or [])] if pref else []
            if not any(et_tok in e for e in ets):
                continue
        if open_to_relocate is True and not (pref and pref.open_to_relocate):
            continue
        if expected_salary_max is not None and pref and pref.expected_salary_min is not None:
            if pref.expected_salary_min > expected_salary_max:
                continue

        u = db.query(User).filter_by(id=cp.user_id).first()
        edu = db.query(CandidateEducation).filter_by(candidate_id=cp.id).order_by(CandidateEducation.passing_year.desc()).first()
        pan_map = get_pan_id_map(db)
        items.append({
            "id": cp.id,
            "full_name": u.full_name if u else "Candidate",
            "email": u.email if u else None,
            "pan_id": pan_map.get(cp.user_id),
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
            "qualification": edu.qualification if edu else None,
            "languages": cp.languages or [],
            "work_modes": (pref.work_modes or []) if pref else [],
            "expected_salary_min": pref.expected_salary_min if pref else None,
            "expected_salary_max": pref.expected_salary_max if pref else None,
            "open_to_relocate": bool(pref.open_to_relocate) if pref else False,
            "has_github": bool(cp.github_url),
            "has_linkedin": bool(cp.linkedin_url),
            "resume_score": cp.resume_score,
            "completion_percentage": cp.completion_percentage,
            "visibility": cp.visibility,
            "is_verified": cp.is_verified,
            "is_featured": cp.is_featured,
            "updated_at": cp.updated_at.isoformat() if cp.updated_at else None,
            "skills": [s.name for s in cp.skills],
        })
    return ok(items)


# ── Saved Custom Candidate Search Filters (Shared per Company Hiring Team) ────

def _saved_filters_key(company_id: str) -> str:
    return f"candidate_saved_filters:{company_id}"


def _default_saved_filters() -> list[dict]:
    return [
        {
            "id": "csf_qa_hyd",
            "name": "QA Automation · Hyderabad",
            "description": "Playwright / Selenium / QA engineers with 4–8 yrs exp",
            "filters": {"q": "", "city": "Hyderabad", "skill": "QA Automation, Playwright", "skill_mode": "any", "min_exp": "4", "max_exp": "8", "max_notice_days": "30", "qualification": "", "min_resume_score": "80", "visibility": "", "verified_only": False, "sort_by": "score_desc"},
            "created_by": "Hiring Team",
            "created_at": "2026-12-29T00:00:00+00:00",
        },
        {
            "id": "csf_imm_join",
            "name": "Immediate Joiners (≤15d)",
            "description": "Candidates available to join within 15 days",
            "filters": {"q": "", "city": "", "skill": "", "skill_mode": "any", "min_exp": "", "max_exp": "", "max_notice_days": "15", "qualification": "", "min_resume_score": "", "visibility": "", "verified_only": False, "sort_by": "notice_asc"},
            "created_by": "Talent Acquisition",
            "created_at": "2026-12-29T00:00:00+00:00",
        },
        {
            "id": "csf_top_verified",
            "name": "Top Verified Bench (85+)",
            "description": "Verified profiles with strong resume score (85+/100)",
            "filters": {"q": "", "city": "", "skill": "", "skill_mode": "any", "min_exp": "", "max_exp": "", "max_notice_days": "", "qualification": "", "min_resume_score": "85", "visibility": "", "verified_only": True, "sort_by": "score_desc"},
            "created_by": "Hiring Team",
            "created_at": "2026-12-29T00:00:00+00:00",
        },
    ]


class SavedCandidateFilterIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    description: str = ""
    filters: dict = Field(default_factory=dict)


@router.get("/candidates/saved-filters")
def list_saved_candidate_filters(
    auth: AuthContext = Depends(require_permission("candidates:search")),
    db: Session = Depends(get_db),
):
    cid = auth.company_id or "global"
    ps = db.query(PlatformSetting).filter_by(key=_saved_filters_key(cid)).first()
    if not ps or not isinstance(ps.value_json, list):
        items = _default_saved_filters()
        db.add(PlatformSetting(key=_saved_filters_key(cid), category="ats_filters", value_json=items, description=f"Saved custom candidate filters for {cid}"))
        db.commit()
        return ok(items)
    return ok(ps.value_json)


@router.post("/candidates/saved-filters", status_code=201)
def create_saved_candidate_filter(
    payload: SavedCandidateFilterIn,
    auth: AuthContext = Depends(require_permission("candidates:search")),
    db: Session = Depends(get_db),
):
    cid = auth.company_id or "global"
    key = _saved_filters_key(cid)
    ps = db.query(PlatformSetting).filter_by(key=key).first()
    items = list(ps.value_json) if (ps and isinstance(ps.value_json, list)) else _default_saved_filters()
    entry = {
        "id": f"csf_{uuid.uuid4().hex[:8]}",
        "name": payload.name.strip(),
        "description": payload.description.strip(),
        "filters": payload.filters,
        "created_by": auth.user.full_name,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    items.insert(0, entry)
    if ps:
        ps.value_json = items
    else:
        db.add(PlatformSetting(key=key, category="ats_filters", value_json=items, description=f"Saved custom candidate filters for {cid}"))
    db.commit()
    return ok(entry, f"Saved custom filter '{entry['name']}' for your hiring team.")


@router.delete("/candidates/saved-filters/{filter_id}")
def delete_saved_candidate_filter(
    filter_id: str,
    auth: AuthContext = Depends(require_permission("candidates:search")),
    db: Session = Depends(get_db),
):
    cid = auth.company_id or "global"
    key = _saved_filters_key(cid)
    ps = db.query(PlatformSetting).filter_by(key=key).first()
    if not ps or not isinstance(ps.value_json, list):
        raise AppError("Saved filter not found.", 404, "NOT_FOUND")
    before = len(ps.value_json)
    remaining = [x for x in ps.value_json if x.get("id") != filter_id]
    if len(remaining) == before:
        raise AppError("Saved filter not found.", 404, "NOT_FOUND")
    ps.value_json = remaining
    db.commit()
    return ok({"deleted_id": filter_id}, "Custom filter removed.")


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
        "pan_id": get_pan_id_map(db).get(cp.user_id),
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
