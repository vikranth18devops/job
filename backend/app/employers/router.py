"""Employer Portal APIs: Company profile, Verification, Branches, Departments, Team, Reviews, Campus & Agency."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import AuthContext, enforce_company_scope, get_current_auth, log_audit, require_permission
from app.core.entitlements import get_company_entitlements
from app.core.licensing import (
    ROLE_TO_LICENSE_BUCKET,
    generate_license_key,
    get_active_company_license,
    get_company_role_license_usage,
)
from app.core.responses import AppError, ok
from app.core.security import generate_secure_token, hash_password, hash_token
from app.core.storage import read_local_file, save_upload
from app.models import (
    AgencyPlacement,
    Application,
    CampusCampaign,
    College,
    Company,
    CompanyBranch,
    CompanyDocument,
    CompanyInvitation,
    CompanyMember,
    CompanyReview,
    CompanyVerificationHistory,
    Department,
    Interview,
    Job,
    License,
    LicenseAuditEvent,
    Offer,
    Permission,
    PlatformSetting,
    Role,
    RolePermission,
    StaffingAgency,
    User,
    UserRole,
)

router = APIRouter(prefix="/employers", tags=["Employer & Company"])


def _require_company_id(auth: AuthContext) -> str:
    if not auth.company_id:
        raise AppError("No company workspace associated with this account", 400, "NO_COMPANY")
    return auth.company_id


def _company_cover_key(company_id: str) -> str:
    return f"company_cover:{company_id}"


def _get_company_cover_url(db: Session, company_id: str) -> str | None:
    ps = db.query(PlatformSetting).filter_by(key=_company_cover_key(company_id)).first()
    if ps and isinstance(ps.value_json, dict):
        return ps.value_json.get("cover_url") or None
    return None


def _serialize_company(db: Session, c: Company) -> dict:
    owner_member = (
        db.query(CompanyMember).filter_by(company_id=c.id, role_code="employer_owner").first()
        or db.query(CompanyMember).filter_by(company_id=c.id, role_code="employer_admin").first()
    )
    owner_user = db.query(User).filter_by(id=owner_member.user_id).first() if owner_member else None
    members_count = db.query(CompanyMember).filter_by(company_id=c.id).count()
    jobs_count = db.query(Job).filter_by(company_id=c.id, is_deleted=False).count()
    return {
        "id": c.id,
        "company_code": c.company_code,
        "name": c.name,
        "slug": c.slug,
        "industry": c.industry,
        "company_size": c.company_size,
        "founded_year": c.founded_year,
        "website": c.website,
        "email": c.email,
        "phone": c.phone,
        "logo_url": c.logo_url,
        "cover_url": _get_company_cover_url(db, c.id),
        "brand_color": c.brand_color,
        "tagline": c.tagline,
        "description": c.description,
        "culture": c.culture,
        "benefits": c.benefits or [],
        "social_links": c.social_links or {},
        "country": c.country,
        "city": c.city,
        "address": c.address,
        "gst_number": c.gst_number,
        "cin_number": c.cin_number,
        "verification_status": c.verification_status,
        "verification_notes": c.verification_notes,
        "is_enterprise": c.is_enterprise,
        "is_suspended": c.is_suspended,
        "rating_avg": c.rating_avg,
        "review_count": c.review_count,
        "members_count": members_count,
        "jobs_count": jobs_count,
        "owner": {
            "user_id": owner_user.id,
            "full_name": owner_user.full_name,
            "email": owner_user.email,
            "mobile": owner_user.mobile,
            "title": owner_member.title if owner_member else "Owner",
            "role_code": owner_member.role_code if owner_member else "employer_owner",
            "is_verified": owner_user.email_verified,
        } if owner_user else None,
        "branches": [{"id": b.id, "name": b.name, "city": b.city, "country": b.country, "address": b.address, "is_headquarters": b.is_headquarters} for b in c.branches],
        "departments": [{"id": d.id, "name": d.name, "description": d.description} for d in c.departments],
        "documents": [{"id": d.id, "doc_type": d.doc_type, "filename": d.original_filename, "status": d.status} for d in c.documents],
        "verification_history": [
            {"previous_status": h.previous_status, "new_status": h.new_status, "reason": h.reason, "at": h.created_at.isoformat()}
            for h in db.query(CompanyVerificationHistory).filter_by(company_id=c.id).order_by(CompanyVerificationHistory.created_at.desc()).all()
        ],
    }


class CompanyUpdateIn(BaseModel):
    name: Optional[str] = None
    industry: Optional[str] = None
    company_size: Optional[str] = None
    founded_year: Optional[int] = None
    website: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    logo_url: Optional[str] = None
    brand_color: Optional[str] = None
    tagline: Optional[str] = None
    description: Optional[str] = None
    culture: Optional[str] = None
    benefits: Optional[list[str]] = None
    social_links: Optional[dict] = None
    city: Optional[str] = None
    address: Optional[str] = None
    gst_number: Optional[str] = None
    cin_number: Optional[str] = None


class BranchIn(BaseModel):
    name: str
    city: str
    country: str = "India"
    address: Optional[str] = None
    is_headquarters: bool = False


class DepartmentIn(BaseModel):
    name: str
    description: Optional[str] = None


class InviteEmployeeIn(BaseModel):
    email: EmailStr
    role_code: str = "recruiter"
    title: Optional[str] = None
    department_id: Optional[str] = None


class CreateTeamMemberIn(BaseModel):
    full_name: str
    email: EmailStr
    password: Optional[str] = None
    mobile: Optional[str] = None
    role_code: str = "recruiter"  # ta_director | employer_admin | hr_manager | hiring_manager | recruiter | interviewer
    title: Optional[str] = None
    department_id: Optional[str] = None


class CustomRoleIn(BaseModel):
    name: str
    description: Optional[str] = None
    permission_codes: list[str]


class MemberUpdateIn(BaseModel):
    title: Optional[str] = None
    role_code: Optional[str] = None
    is_active: Optional[bool] = None
    department_id: Optional[str] = None


class DeptResponsibilityIn(BaseModel):
    role_code: str
    title: str
    duties: str


class RichDepartmentIn(BaseModel):
    name: str
    description: Optional[str] = None
    head_user_id: Optional[str] = None
    code: Optional[str] = None
    color: Optional[str] = "#2563EB"
    target_headcount: Optional[int] = None
    responsibilities: Optional[list[DeptResponsibilityIn]] = None


class AssignDeptMembersIn(BaseModel):
    member_ids: list[str]


class TransferJobIn(BaseModel):
    new_recruiter_user_id: str


class ReviewIn(BaseModel):
    company_id: str
    rating: int
    title: str
    pros: Optional[str] = None
    cons: Optional[str] = None
    is_anonymous: bool = True


class ReviewResponseIn(BaseModel):
    response: str


@router.get("/dashboard")
def employer_dashboard(auth: AuthContext = Depends(require_permission("company:view")), db: Session = Depends(get_db)):
    from app.core.mock_data import filter_applications, filter_jobs, is_mock_data_enabled
    mock_enabled = is_mock_data_enabled(db)
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    jobs = filter_jobs(db.query(Job).filter_by(company_id=cid, is_deleted=False), db).all()
    apps = filter_applications(db.query(Application).filter_by(company_id=cid), db).all()
    ivs = db.query(Interview).filter_by(company_id=cid).all() if mock_enabled else []
    offers = db.query(Offer).filter_by(company_id=cid).all() if mock_enabled else []
    ents = get_company_entitlements(db, cid)

    source_counts: dict[str, int] = {}
    for a in apps:
        source_counts[a.source] = source_counts.get(a.source, 0) + 1

    stage_counts: dict[str, int] = {}
    for a in apps:
        stage_counts[a.current_stage_code] = stage_counts.get(a.current_stage_code, 0) + 1

    hired = sum(1 for a in apps if a.current_stage_code == "hired" or a.status == "offer_accepted")
    conversion = round((hired / len(apps)) * 100, 1) if apps else 0.0
    cm = db.query(CompanyMember).filter_by(company_id=cid, user_id=auth.user.id).first()
    dept = db.query(Department).filter_by(id=cm.department_id).first() if (cm and cm.department_id) else None
    all_members = db.query(CompanyMember).filter_by(company_id=cid).all()
    owner_cm = next((m for m in all_members if m.role_code == "employer_owner"), None) or next((m for m in all_members if m.role_code == "employer_admin"), None)
    owner_u = db.query(User).filter_by(id=owner_cm.user_id).first() if owner_cm else None

    return ok({
        "mock_data_enabled": mock_enabled,
        "company_name": company.name if company else "",
        "verification_status": company.verification_status if company else "pending",
        "company": {
            "id": company.id,
            "company_code": company.company_code,
            "name": company.name,
            "logo_url": company.logo_url,
            "cover_url": _get_company_cover_url(db, company.id),
            "brand_color": company.brand_color or "#0D9488",
            "industry": company.industry,
            "company_size": company.company_size,
            "city": company.city,
            "country": company.country,
            "tagline": company.tagline,
            "website": company.website,
            "email": company.email,
            "phone": company.phone,
            "gst_number": company.gst_number,
            "cin_number": company.cin_number,
            "verification_status": company.verification_status,
            "is_enterprise": company.is_enterprise,
            "branches_count": len(company.branches),
            "departments_count": len(company.departments),
            "employees_total": len(all_members),
            "employees_active": sum(1 for m in all_members if m.is_active),
            "owner_name": owner_u.full_name if owner_u else None,
            "member_title": cm.title if cm else None,
            "department_name": dept.name if dept else None,
        } if company else None,
        "total_active_jobs": sum(1 for j in jobs if j.status == "published"),
        "draft_jobs": sum(1 for j in jobs if j.status == "draft"),
        "published_jobs": sum(1 for j in jobs if j.status == "published"),
        "total_applications": len(apps),
        "shortlisted_candidates": sum(1 for a in apps if a.status in ("shortlisted", "assessment_pending", "interview_scheduled", "selected", "offer_released")),
        "upcoming_interviews": sum(1 for i in ivs if i.status == "scheduled"),
        "completed_interviews": sum(1 for i in ivs if i.status == "completed"),
        "offers_released": sum(1 for o in offers if o.status in ("released", "accepted")),
        "candidates_hired": hired,
        "hiring_conversion_pct": conversion,
        "source_breakdown": [{"source": k, "count": v} for k, v in source_counts.items()],
        "stage_breakdown": [{"stage": k, "count": v} for k, v in stage_counts.items()],
        "jobs_performance": [
            {"id": j.id, "title": j.title, "status": j.status, "views": j.views_count, "applications": j.applications_count}
            for j in jobs
        ],
        "entitlements": ents,
    })


@router.get("/analytics")
def employer_analytics(auth: AuthContext = Depends(require_permission("company:view")), db: Session = Depends(get_db)):
    """Dedicated real DB-backed Recruitment Analytics for Employer ATS Studio."""
    from app.core.mock_data import filter_applications, filter_jobs, is_mock_data_enabled
    from app.models import RecruitmentStage

    mock_enabled = is_mock_data_enabled(db)
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()

    jobs = filter_jobs(db.query(Job).filter_by(company_id=cid, is_deleted=False), db).order_by(Job.created_at.desc()).all()
    apps = filter_applications(db.query(Application).filter_by(company_id=cid), db).all()
    ivs = db.query(Interview).filter_by(company_id=cid).all() if mock_enabled else []
    offers = db.query(Offer).filter_by(company_id=cid).all() if mock_enabled else []
    stages = db.query(RecruitmentStage).filter_by(company_id=cid).filter(RecruitmentStage.job_id.is_(None)).order_by(RecruitmentStage.sort_order.asc()).all()

    total_views = sum(j.views_count or 0 for j in jobs)
    total_apps = len(apps)
    shortlisted_statuses = {"shortlisted", "assessment_pending", "interview_scheduled", "interview_completed", "selected", "offer_released", "offer_accepted"}
    interview_statuses = {"interview_scheduled", "interview_completed", "selected", "offer_released", "offer_accepted"}
    selected_statuses = {"selected", "offer_released", "offer_accepted"}
    offer_statuses = {"offer_released", "offer_accepted"}

    shortlisted_cnt = sum(1 for a in apps if a.status in shortlisted_statuses)
    interviewed_cnt = sum(1 for a in apps if a.status in interview_statuses)
    selected_cnt = sum(1 for a in apps if a.status in selected_statuses)
    offer_cnt = sum(1 for a in apps if a.status in offer_statuses or a.current_stage_code == "offer_released")
    hired_cnt = sum(1 for a in apps if a.status == "offer_accepted" or a.current_stage_code == "hired")

    # Avg time to hire from real offer/application timestamps when available
    tth_days_list = []
    app_by_id = {a.id: a for a in apps}
    for o in offers:
        ap = app_by_id.get(o.application_id)
        if ap and o.created_at and ap.created_at:
            diff = (o.created_at - ap.created_at).total_seconds() / 86400.0
            if diff >= 0:
                tth_days_list.append(diff)
    avg_tth = round(sum(tth_days_list) / len(tth_days_list), 1) if tth_days_list else None

    match_scores = [a.match_score for a in apps if a.match_score is not None]
    avg_match = round(sum(match_scores) / len(match_scores), 1) if match_scores else 0.0

    # Funnel
    denom = max(1, total_apps)
    funnel = [
        {"stage": "Applied", "count": total_apps, "pct": 100.0 if total_apps else 0.0},
        {"stage": "Shortlisted", "count": shortlisted_cnt, "pct": round((shortlisted_cnt / denom) * 100, 1) if total_apps else 0.0},
        {"stage": "Interview", "count": interviewed_cnt, "pct": round((interviewed_cnt / denom) * 100, 1) if total_apps else 0.0},
        {"stage": "Selected", "count": selected_cnt, "pct": round((selected_cnt / denom) * 100, 1) if total_apps else 0.0},
        {"stage": "Offer Released", "count": offer_cnt, "pct": round((offer_cnt / denom) * 100, 1) if total_apps else 0.0},
        {"stage": "Hired", "count": hired_cnt, "pct": round((hired_cnt / denom) * 100, 1) if total_apps else 0.0},
    ]

    # Stage breakdown using configured ATS stages so chart is meaningful
    stage_counts_raw: dict[str, int] = {}
    for a in apps:
        stage_counts_raw[a.current_stage_code] = stage_counts_raw.get(a.current_stage_code, 0) + 1
    if stages:
        stage_breakdown = [
            {"code": s.code, "stage": s.name, "count": stage_counts_raw.get(s.code, 0), "color": s.color}
            for s in stages
        ]
    else:
        stage_breakdown = [{"code": k, "stage": k.replace("_", " ").title(), "count": v, "color": None} for k, v in stage_counts_raw.items()]

    # Source effectiveness
    src_map: dict[str, dict] = {}
    for a in apps:
        skey = a.source or "portal"
        bucket = src_map.setdefault(skey, {"source": skey, "count": 0, "shortlisted": 0, "hired": 0})
        bucket["count"] += 1
        if a.status in shortlisted_statuses:
            bucket["shortlisted"] += 1
        if a.status == "offer_accepted" or a.current_stage_code == "hired":
            bucket["hired"] += 1
    source_breakdown = [
        {**b, "conversion_pct": round((b["hired"] / b["count"]) * 100, 1) if b["count"] else 0.0}
        for b in sorted(src_map.values(), key=lambda x: -x["count"])
    ]

    # Work mode & category mix
    wm_map: dict[str, int] = {}
    cat_map: dict[str, int] = {}
    for j in jobs:
        wm_map[j.work_mode or "hybrid"] = wm_map.get(j.work_mode or "hybrid", 0) + 1
        cat_map[j.category_name or "Other"] = cat_map.get(j.category_name or "Other", 0) + 1

    # Job performance
    apps_by_job: dict[str, list[Application]] = {}
    for a in apps:
        apps_by_job.setdefault(a.job_id, []).append(a)
    job_performance = []
    for j in jobs:
        japps = apps_by_job.get(j.id, [])
        acount = max(len(japps), j.applications_count or 0)
        views = j.views_count or 0
        job_performance.append({
            "id": j.id,
            "reference_id": j.reference_id,
            "title": j.title,
            "status": j.status,
            "city": j.city,
            "work_mode": j.work_mode,
            "views": views,
            "applications": acount,
            "view_to_apply_pct": round((acount / views) * 100, 1) if views > 0 else 0.0,
            "shortlisted": sum(1 for a in japps if a.status in shortlisted_statuses),
            "offers": sum(1 for a in japps if a.status in offer_statuses),
        })

    # Recruiter productivity
    members = db.query(CompanyMember).filter_by(company_id=cid, is_active=True).all()
    recruiter_productivity = []
    for m in members:
        u = db.query(User).filter_by(id=m.user_id).first()
        if not u:
            continue
        owned_jobs = sum(1 for j in jobs if j.recruiter_id == u.id or j.created_by_id == u.id)
        assigned_apps = [a for a in apps if a.assigned_recruiter_id == u.id]
        ivs_created = sum(1 for iv in ivs if iv.created_by_id == u.id)
        recruiter_productivity.append({
            "user_id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "role_code": m.role_code,
            "title": m.title,
            "jobs_owned": owned_jobs,
            "applications_assigned": len(assigned_apps),
            "shortlisted": sum(1 for a in assigned_apps if a.status in shortlisted_statuses),
            "interviews_scheduled": ivs_created,
            "hires": sum(1 for a in assigned_apps if a.status == "offer_accepted" or a.current_stage_code == "hired"),
        })

    return ok({
        "company_name": company.name if company else "",
        "mock_data_enabled": mock_enabled,
        "summary": {
            "total_jobs": len(jobs),
            "published_jobs": sum(1 for j in jobs if j.status == "published"),
            "draft_jobs": sum(1 for j in jobs if j.status == "draft"),
            "pending_jobs": sum(1 for j in jobs if j.status == "pending_approval"),
            "total_views": total_views,
            "total_applications": total_apps,
            "shortlisted": shortlisted_cnt,
            "interviews_total": len(ivs),
            "interviews_completed": sum(1 for i in ivs if i.status == "completed"),
            "offers_released": len(offers),
            "hires": hired_cnt,
            "conversion_rate_pct": round((hired_cnt / denom) * 100, 1) if total_apps else 0.0,
            "view_to_apply_pct": round((total_apps / total_views) * 100, 1) if total_views > 0 else 0.0,
            "avg_time_to_hire_days": avg_tth,
            "avg_match_score": avg_match,
        },
        "funnel": funnel,
        "stage_breakdown": stage_breakdown,
        "source_breakdown": source_breakdown,
        "work_mode_mix": [{"mode": k, "count": v} for k, v in wm_map.items()],
        "category_mix": [{"category": k, "count": v} for k, v in sorted(cat_map.items(), key=lambda x: -x[1])],
        "job_performance": job_performance,
        "recruiter_productivity": recruiter_productivity,
    })


@router.get("/company")
def get_company(auth: AuthContext = Depends(require_permission("company:view")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    c = db.query(Company).filter_by(id=cid).first()
    if not c:
        raise AppError("Company not found", 404, "NOT_FOUND")
    return ok(_serialize_company(db, c))


@router.put("/company")
def update_company(payload: CompanyUpdateIn, auth: AuthContext = Depends(require_permission("company:manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    c = db.query(Company).filter_by(id=cid).first()
    if not c:
        raise AppError("Company not found", 404, "NOT_FOUND")
    for k, v in payload.model_dump(exclude_unset=True).items():
        if k in ("name", "city") and v is not None and not str(v).strip():
            raise AppError(f"{k.title()} is mandatory and cannot be empty.", 400, "MISSING_REQUIRED_FIELD")
        setattr(c, k, v)
    log_audit(db, "company.updated", "company", cid, auth=auth, company_id=cid)
    db.commit()
    return ok(_serialize_company(db, c), "Company profile updated")


@router.post("/company/submit-verification")
def submit_verification(auth: AuthContext = Depends(require_permission("company:verify_submit")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    c = db.query(Company).filter_by(id=cid).first()
    if not c:
        raise AppError("Company not found", 404, "NOT_FOUND")
    prev = c.verification_status
    c.verification_status = "resubmitted" if prev == "rejected" else "submitted"
    db.add(CompanyVerificationHistory(company_id=cid, previous_status=prev, new_status=c.verification_status, actor_user_id=auth.user.id, reason="Submitted for admin verification"))
    log_audit(db, "company.verification.submitted", "company", cid, auth=auth, company_id=cid)
    db.commit()
    return ok({"verification_status": c.verification_status}, "Company submitted for verification review")


@router.post("/company/logo", status_code=201)
async def upload_company_logo(
    request: Request,
    file: UploadFile = File(...),
    auth: AuthContext = Depends(require_permission("company:manage")),
    db: Session = Depends(get_db),
):
    """Upload a real company logo (PNG/JPG/WEBP) and attach it to the company profile."""
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    if not company:
        raise AppError("Company not found", 404, "NOT_FOUND")
    meta = await save_upload(file, subdir="company_logos")
    base_url = str(request.base_url).rstrip("/")
    company.logo_url = f"{base_url}/api/v1/employers/company/logo/{meta['stored_name']}"
    log_audit(db, "company.logo.updated", "company", cid, auth=auth, company_id=cid, new_value={"logo_url": company.logo_url})
    db.commit()
    return ok({"logo_url": company.logo_url, "company": _serialize_company(db, company)}, "Company logo uploaded")


@router.get("/company/logo/{filename}")
def serve_company_logo(filename: str):
    """Serve uploaded or bundled company logos safely from local storage."""
    raw, name = read_local_file(f"company_logos/{filename}")
    ext = name.lower().rsplit(".", 1)[-1] if "." in name else "png"
    mime = {
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "webp": "image/webp",
        "svg": "image/svg+xml",
    }.get(ext, "application/octet-stream")
    headers = {"Cache-Control": "public, max-age=3600"}
    if ext == "svg":
        headers["Content-Security-Policy"] = "sandbox"
    return Response(content=raw, media_type=mime, headers=headers)


@router.post("/company/cover", status_code=201)
async def upload_company_cover(
    request: Request,
    file: UploadFile = File(...),
    auth: AuthContext = Depends(require_permission("company:manage")),
    db: Session = Depends(get_db),
):
    """Upload a custom company background/cover image (PNG/JPG/JPEG/WEBP)."""
    cid = _require_company_id(auth)
    allowed = {"png", "jpg", "jpeg", "webp"}
    ext = (file.filename or "").lower().rsplit(".", 1)[-1] if "." in (file.filename or "") else ""
    if ext not in allowed:
        raise AppError("Background image must be PNG, JPG, JPEG, or WEBP", 400, "INVALID_IMAGE_TYPE")
    meta = await save_upload(file, subdir="company_covers")
    base_url = str(request.base_url).rstrip("/")
    cover_url = f"{base_url}/api/v1/employers/company/cover/{meta['stored_name']}"
    key = _company_cover_key(cid)
    ps = db.query(PlatformSetting).filter_by(key=key).first()
    if ps:
        ps.value_json = {"cover_url": cover_url}
    else:
        db.add(PlatformSetting(key=key, category="company_pref", value_json={"cover_url": cover_url}, description="Company profile background cover image"))
    log_audit(db, "company.cover.updated", "company", cid, auth=auth, company_id=cid, new_value={"cover_url": cover_url})
    db.commit()
    return ok({"cover_url": cover_url}, "Background image updated!")


@router.delete("/company/cover")
def remove_company_cover(auth: AuthContext = Depends(require_permission("company:manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    ps = db.query(PlatformSetting).filter_by(key=_company_cover_key(cid)).first()
    if ps:
        db.delete(ps)
        db.commit()
    return ok({"cover_url": None}, "Background image removed")


@router.get("/company/cover/{filename}")
def serve_company_cover(filename: str):
    """Serve uploaded company background/cover images safely."""
    raw, name = read_local_file(f"company_covers/{filename}")
    ext = name.lower().rsplit(".", 1)[-1] if "." in name else "png"
    mime = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp"}.get(ext, "application/octet-stream")
    return Response(content=raw, media_type=mime, headers={"Cache-Control": "public, max-age=3600"})


@router.post("/company/documents", status_code=201)
async def upload_company_doc(
    doc_type: str = Form("gst"),
    file: UploadFile = File(...),
    auth: AuthContext = Depends(require_permission("company:verify_submit")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    meta = await save_upload(file, subdir="company_docs")
    doc = CompanyDocument(company_id=cid, doc_type=doc_type, original_filename=meta["original_name"], storage_key=meta["storage_key"])
    db.add(doc)
    db.commit()
    return ok({"id": doc.id, "doc_type": doc.doc_type, "filename": doc.original_filename}, "Verification document uploaded")


@router.post("/company/branches", status_code=201)
def add_branch(payload: BranchIn, auth: AuthContext = Depends(require_permission("company:manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    b = CompanyBranch(company_id=cid, **payload.model_dump())
    db.add(b)
    db.commit()
    return ok({"id": b.id, "name": b.name, "city": b.city}, "Branch added")


@router.post("/company/departments", status_code=201)
def add_department(payload: DepartmentIn, auth: AuthContext = Depends(require_permission("company:manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    d = Department(company_id=cid, **payload.model_dump())
    db.add(d)
    db.commit()
    return ok({"id": d.id, "name": d.name}, "Department added")


def _dept_meta_key(company_id: str, dept_id: str) -> str:
    return f"dept_meta:{company_id}:{dept_id}"


def _default_dept_responsibilities(dept_name: str) -> list[dict]:
    return [
        {
            "role_code": "hiring_manager",
            "title": f"{dept_name} Hiring Lead",
            "duties": "Approve requisitions, shortlist top profiles, calibrate interview scorecards, and sign off on final hires.",
        },
        {
            "role_code": "recruiter",
            "title": f"{dept_name} Talent Partner",
            "duties": "Publish department jobs, manage candidate pipeline stages, coordinate interviews, and drive SLA velocity.",
        },
        {
            "role_code": "interviewer",
            "title": f"{dept_name} Panelist",
            "duties": "Conduct structured technical/domain interviews and submit timely rubric feedback in the ATS.",
        },
    ]


def _serialize_departments(db: Session, cid: str) -> list[dict]:
    depts = db.query(Department).filter_by(company_id=cid).order_by(Department.name.asc()).all()
    members = db.query(CompanyMember).filter_by(company_id=cid).all()
    users = {u.id: u for u in db.query(User).filter(User.id.in_([m.user_id for m in members])).all()} if members else {}
    jobs = db.query(Job).filter_by(company_id=cid, is_deleted=False).all()

    items = []
    for d in depts:
        ps = db.query(PlatformSetting).filter_by(key=_dept_meta_key(cid, d.id)).first()
        meta = ps.value_json if (ps and isinstance(ps.value_json, dict)) else {}
        d_members = [m for m in members if m.department_id == d.id]
        d_jobs = [j for j in jobs if j.department_id == d.id or (j.department_name or "").strip().lower() == d.name.strip().lower()]
        head_u = users.get(d.head_user_id) if d.head_user_id else None
        if not head_u and d.head_user_id:
            head_u = db.query(User).filter_by(id=d.head_user_id).first()
        items.append({
            "id": d.id,
            "name": d.name,
            "description": d.description,
            "head_user_id": d.head_user_id,
            "head_name": head_u.full_name if head_u else None,
            "head_email": head_u.email if head_u else None,
            "code": meta.get("code") or (d.name[:3].upper() if d.name else "DEP"),
            "color": meta.get("color") or "#2563EB",
            "target_headcount": meta.get("target_headcount"),
            "responsibilities": meta.get("responsibilities") if isinstance(meta.get("responsibilities"), list) else _default_dept_responsibilities(d.name),
            "members_count": len(d_members),
            "active_members_count": sum(1 for m in d_members if m.is_active),
            "total_jobs_count": len(d_jobs),
            "open_jobs_count": sum(1 for j in d_jobs if j.status == "published"),
            "members": [
                {
                    "id": m.id,
                    "user_id": m.user_id,
                    "full_name": users[m.user_id].full_name if m.user_id in users else "Member",
                    "email": users[m.user_id].email if m.user_id in users else "",
                    "role_code": m.role_code,
                    "title": m.title,
                    "is_active": m.is_active,
                }
                for m in d_members
                if m.user_id in users
            ],
        })
    return items


@router.get("/departments")
def list_departments(auth: AuthContext = Depends(require_permission("company:view")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    return ok(_serialize_departments(db, cid))


@router.post("/departments", status_code=201)
def create_department_rich(payload: RichDepartmentIn, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    name = payload.name.strip()
    if len(name) < 2:
        raise AppError("Department name must be at least 2 characters.", 400, "INVALID_NAME")
    if payload.head_user_id:
        if not db.query(CompanyMember).filter_by(company_id=cid, user_id=payload.head_user_id).first():
            raise AppError("Department head must belong to this company.", 400, "INVALID_HEAD")
    d = Department(
        company_id=cid,
        name=name,
        description=(payload.description or "").strip() or None,
        head_user_id=payload.head_user_id or None,
    )
    db.add(d)
    db.flush()
    resps = [r.model_dump() for r in payload.responsibilities] if payload.responsibilities is not None else _default_dept_responsibilities(name)
    meta = {
        "code": (payload.code or name[:3]).strip().upper()[:6] or "DEP",
        "color": payload.color or "#2563EB",
        "target_headcount": payload.target_headcount,
        "responsibilities": resps,
    }
    db.add(PlatformSetting(key=_dept_meta_key(cid, d.id), category="company_dept", value_json=meta, description=f"Department metadata for {name}"))
    log_audit(db, "department.created", "department", d.id, auth=auth, company_id=cid, new_value={"name": name, "code": meta["code"]})
    db.commit()
    created = next((x for x in _serialize_departments(db, cid) if x["id"] == d.id), None)
    return ok(created, f"Department '{name}' created")


@router.put("/departments/{dept_id}")
def update_department_rich(dept_id: str, payload: RichDepartmentIn, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    d = db.query(Department).filter_by(id=dept_id, company_id=cid).first()
    if not d:
        raise AppError("Department not found", 404, "NOT_FOUND")
    name = payload.name.strip()
    if len(name) < 2:
        raise AppError("Department name must be at least 2 characters.", 400, "INVALID_NAME")
    if payload.head_user_id:
        if not db.query(CompanyMember).filter_by(company_id=cid, user_id=payload.head_user_id).first():
            raise AppError("Department head must belong to this company.", 400, "INVALID_HEAD")
    prev = {"name": d.name, "head_user_id": d.head_user_id}
    d.name = name
    d.description = (payload.description or "").strip() or None
    d.head_user_id = payload.head_user_id or None

    key = _dept_meta_key(cid, d.id)
    ps = db.query(PlatformSetting).filter_by(key=key).first()
    existing = ps.value_json if (ps and isinstance(ps.value_json, dict)) else {}
    meta = {
        "code": (payload.code or existing.get("code") or name[:3]).strip().upper()[:6] or "DEP",
        "color": payload.color or existing.get("color") or "#2563EB",
        "target_headcount": payload.target_headcount if payload.target_headcount is not None else existing.get("target_headcount"),
        "responsibilities": [r.model_dump() for r in payload.responsibilities] if payload.responsibilities is not None else existing.get("responsibilities", _default_dept_responsibilities(name)),
    }
    if ps:
        ps.value_json = meta
    else:
        db.add(PlatformSetting(key=key, category="company_dept", value_json=meta, description=f"Department metadata for {name}"))
    log_audit(db, "department.updated", "department", d.id, auth=auth, company_id=cid, previous_value=prev, new_value={"name": name, "code": meta["code"]})
    db.commit()
    updated = next((x for x in _serialize_departments(db, cid) if x["id"] == d.id), None)
    return ok(updated, f"Department '{name}' updated")


@router.delete("/departments/{dept_id}")
def delete_department_rich(
    dept_id: str,
    reassign_to: Optional[str] = None,
    remove_members: bool = False,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    d = db.query(Department).filter_by(id=dept_id, company_id=cid).first()
    if not d:
        raise AppError("Department not found", 404, "NOT_FOUND")
    comp = db.query(Company).filter_by(id=cid).first()
    owner_uid = comp.owner_user_id if comp else None
    removed_members = 0
    affected = 0
    target_id = None
    if remove_members:
        dept_members = db.query(CompanyMember).filter_by(company_id=cid, department_id=dept_id).all()
        for cm in dept_members:
            if owner_uid and cm.user_id == owner_uid:
                cm.department_id = None
            else:
                db.delete(cm)
                removed_members += 1
        affected = removed_members
    else:
        if reassign_to and reassign_to != dept_id:
            tgt = db.query(Department).filter_by(id=reassign_to, company_id=cid).first()
            if not tgt:
                raise AppError("Target reassignment department not found", 404, "TARGET_NOT_FOUND")
            target_id = tgt.id
        affected = db.query(CompanyMember).filter_by(company_id=cid, department_id=dept_id).update({"department_id": target_id}, synchronize_session=False)
    ps = db.query(PlatformSetting).filter_by(key=_dept_meta_key(cid, dept_id)).first()
    if ps:
        db.delete(ps)
    name = d.name
    db.delete(d)
    log_audit(db, "department.deleted", "department", dept_id, auth=auth, company_id=cid, previous_value={"name": name}, new_value={"reassigned_members": affected, "removed_members": removed_members, "reassign_to": target_id})
    db.commit()
    msg = (
        f"Department '{name}' removed along with {removed_members} member(s) from Org Flow"
        if remove_members
        else f"Department '{name}' removed"
    )
    return ok({"id": dept_id, "reassigned_members": affected, "removed_members": removed_members}, msg)


@router.post("/departments/{dept_id}/assign-members")
def assign_department_members(
    dept_id: str,
    payload: AssignDeptMembersIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    if dept_id != "unassigned":
        d = db.query(Department).filter_by(id=dept_id, company_id=cid).first()
        if not d:
            raise AppError("Department not found", 404, "NOT_FOUND")
        target_id = d.id
        target_name = d.name
    else:
        target_id = None
        target_name = "Unassigned"
    if not payload.member_ids:
        return ok({"updated": 0}, "No members selected")
    updated = (
        db.query(CompanyMember)
        .filter(CompanyMember.company_id == cid, CompanyMember.id.in_(payload.member_ids))
        .update({"department_id": target_id}, synchronize_session=False)
    )
    log_audit(db, "department.members_assigned", "department", dept_id, auth=auth, company_id=cid, new_value={"member_ids": payload.member_ids, "updated": updated})
    db.commit()
    return ok({"updated": updated, "department_id": target_id}, f"Assigned {updated} member(s) to {target_name}")


@router.get("/team")
def list_team(auth: AuthContext = Depends(require_permission("company:view")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    ents = get_company_entitlements(db, cid)
    members = db.query(CompanyMember).filter_by(company_id=cid).all()
    dept_map = {d.id: d.name for d in db.query(Department).filter_by(company_id=cid).all()}
    lic_rows = db.query(License).filter_by(company_id=cid, status="active").all()
    lic_by_user = {l.user_id: l.license_key for l in lic_rows if l.user_id}
    items = []
    for m in members:
        u = db.query(User).filter_by(id=m.user_id).first()
        if u:
            items.append({
                "id": m.id, "user_id": u.id, "full_name": u.full_name, "email": u.email,
                "role_code": m.role_code, "title": m.title, "is_active": m.is_active,
                "department_id": m.department_id,
                "department_name": dept_map.get(m.department_id) if m.department_id else None,
                "license_key": lic_by_user.get(u.id),
            })
    invites = db.query(CompanyInvitation).filter_by(company_id=cid, status="pending").all()
    is_verified = bool(company and company.verification_status == "verified")
    has_active_lic = get_active_company_license(db, cid) is not None
    return ok({
        "company_name": company.name if company else "",
        "company_verification_status": company.verification_status if company else "pending",
        "is_company_verified": is_verified,
        "has_active_company_license": has_active_lic,
        "can_create_accounts": is_verified,
        "plan_name": ents["plan_name"],
        "plan_code": ents["plan_code"],
        "role_licenses": ents["role_licenses"],
        "members": items,
        "departments": [{"id": k, "name": v} for k, v in sorted(dept_map.items(), key=lambda x: x[1].lower())],
        "invitations": [{"id": i.id, "email": i.email, "role_code": i.role_code, "status": i.status, "expires_at": i.expires_at.isoformat()} for i in invites],
    })


def _ensure_ta_director_role(db: Session) -> Role:
    r = db.query(Role).filter_by(code="ta_director").first()
    if r:
        return r
    r = Role(
        code="ta_director",
        name="TA Director",
        description="Talent Acquisition Director — creates Recruiters, manages departments, pipelines & offers within licensed quota.",
        is_system=True,
    )
    db.add(r)
    db.flush()
    hr = db.query(Role).filter_by(code="hr_manager").first()
    added_pids: set[str] = set()
    if hr:
        for rp in db.query(RolePermission).filter_by(role_id=hr.id).all():
            if rp.permission_id not in added_pids:
                db.add(RolePermission(role_id=r.id, permission_id=rp.permission_id))
                added_pids.add(rp.permission_id)
    for pcode in ("company:team_manage", "jobs:create", "jobs:publish", "ats:manage", "offers:manage"):
        perm = db.query(Permission).filter_by(code=pcode).first()
        if perm and perm.id not in added_pids:
            db.add(RolePermission(role_id=r.id, permission_id=perm.id))
            added_pids.add(perm.id)
    db.flush()
    return r


def _generate_temp_password(length: int = 12) -> str:
    import secrets
    import string
    upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"
    lower = "abcdefghijkmnpqrstuvwxyz"
    digits = "23456789"
    special = "!@#$%&*"
    pool = upper + lower + digits + special
    chars = [secrets.choice(upper), secrets.choice(lower), secrets.choice(digits), secrets.choice(special)]
    chars += [secrets.choice(pool) for _ in range(max(8, length) - 4)]
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)


@router.post("/team/create-member", status_code=201)
def create_licensed_team_member(
    payload: CreateTeamMemberIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    """Create a real TA Director / Recruiter / Interviewer login gated by company verification & plan role licenses."""
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    if not company:
        raise AppError("Company not found", 404, "NOT_FOUND")
    if company.verification_status != "verified":
        raise AppError(
            "Your company must be verified by Master Super Admin before creating TA Director or Recruiter accounts.",
            403,
            "COMPANY_NOT_VERIFIED",
        )

    role_code = (payload.role_code or "recruiter").strip().lower()
    allowed_roles = {"ta_director", "employer_admin", "hr_manager", "hiring_manager", "recruiter", "interviewer"}
    if role_code not in allowed_roles:
        raise AppError("Cannot create an owner or unsupported role from this endpoint.", 400, "INVALID_ROLE")

    caller_is_owner = any(r in ("employer_owner", "master_super_admin", "platform_admin") for r in auth.roles)
    if not caller_is_owner and role_code in ("ta_director", "employer_admin", "hr_manager"):
        raise AppError("Only the Company Owner can create TA Director / Admin accounts.", 403, "OWNER_ONLY")

    email = payload.email.strip().lower()
    if db.query(User).filter_by(email=email).first():
        raise AppError(f"An account with email '{email}' already exists.", 409, "EMAIL_EXISTS")

    if payload.department_id:
        if not db.query(Department).filter_by(id=payload.department_id, company_id=cid).first():
            raise AppError("Selected department not found in your company.", 404, "DEPARTMENT_NOT_FOUND")

    # Enforce per-plan role-based license seat quota
    ents = get_company_entitlements(db, cid)
    role_licenses = ents["role_licenses"]
    bucket = ROLE_TO_LICENSE_BUCKET.get(role_code)
    if bucket in ("company_owner", "ta_director", "recruiter"):
        quota = role_licenses[bucket]
        if quota["at_limit"]:
            raise AppError(
                f"{quota['label']} license limit reached for your {ents['plan_name']} plan "
                f"({quota['used_seats']}/{quota['licensed_seats']} used). Upgrade your plan or purchase an add-on {quota['label']} seat.",
                402,
                "ROLE_LICENSE_LIMIT_REACHED",
            )

    raw_pw = (payload.password or "").strip()
    if raw_pw:
        if len(raw_pw) < 8:
            raise AppError("Password must be at least 8 characters.", 400, "WEAK_PASSWORD")
        pw_to_use = raw_pw
    else:
        pw_to_use = _generate_temp_password(12)

    now = datetime.now(timezone.utc)
    new_user = User(
        email=email,
        mobile=payload.mobile or None,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(pw_to_use),
        user_type="employer",
        email_verified=True,
        terms_accepted_at=now,
        privacy_accepted_at=now,
    )
    db.add(new_user)
    db.flush()

    if role_code == "ta_director":
        role_obj = _ensure_ta_director_role(db)
    else:
        role_obj = db.query(Role).filter_by(code=role_code).first()
    if role_obj:
        db.add(UserRole(user_id=new_user.id, role_id=role_obj.id, company_id=cid, assigned_by_id=auth.user.id))

    default_titles = {
        "ta_director": "TA Director",
        "employer_admin": "Workspace Admin",
        "hr_manager": "HR Manager",
        "hiring_manager": "Hiring Manager",
        "recruiter": "Recruiter",
        "interviewer": "Interviewer",
    }
    member = CompanyMember(
        company_id=cid,
        user_id=new_user.id,
        department_id=payload.department_id or None,
        role_code=role_code,
        title=(payload.title or "").strip() or default_titles.get(role_code, "Team Member"),
        is_active=True,
    )
    db.add(member)
    db.flush()

    # Auto-issue a real role-scoped License key (HS-TAD-... or HS-REC-...)
    issued_key = None
    if bucket in ("ta_director", "recruiter"):
        comp_lic = get_active_company_license(db, cid)
        exp_at = comp_lic.expires_at if comp_lic else (now + timedelta(days=365))
        if exp_at.tzinfo is None:
            exp_at = exp_at.replace(tzinfo=timezone.utc)
        issued_key = generate_license_key(bucket)
        lic = License(
            license_key=issued_key,
            license_type="recruiter",
            tier=f"{bucket}_{ents['plan_code']}",
            plan_name=f"{ents['plan_name']} — {role_licenses[bucket]['label']} Seat",
            company_id=cid,
            user_id=new_user.id,
            status="active",
            max_recruiter_seats=1,
            max_active_jobs=-1,
            max_candidate_views=-1,
            issued_at=now,
            valid_from=now,
            expires_at=exp_at,
            issued_by_id=auth.user.id,
            notes=f"Auto-issued seat license for {email} ({role_code})",
        )
        db.add(lic)
        db.flush()
        db.add(LicenseAuditEvent(
            license_id=lic.id,
            event_type="seat_assigned",
            actor_user_id=auth.user.id,
            details={"note": f"Seat allocated under {ents['plan_name']} plan for {role_code}", "email": email, "role_code": role_code},
        ))

    # Never log plaintext passwords in audit logs!
    log_audit(
        db,
        "team.member_created_licensed",
        "company_member",
        member.id,
        auth=auth,
        company_id=cid,
        new_value={"email": email, "role_code": role_code, "license_key": issued_key, "plan": ents["plan_code"]},
    )
    db.commit()

    return ok(
        {
            "member_id": member.id,
            "user_id": new_user.id,
            "full_name": new_user.full_name,
            "email": new_user.email,
            "role_code": role_code,
            "title": member.title,
            "temporary_password": pw_to_use,
            "license_key": issued_key,
            "role_licenses": get_company_role_license_usage(db, cid, ents["plan_code"]),
        },
        f"{default_titles.get(role_code, 'Member')} account created for {new_user.email}" + (f" · License: {issued_key}" if issued_key else ""),
    )


@router.post("/team/invite", status_code=201)
def invite_employee(payload: InviteEmployeeIn, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    ents = get_company_entitlements(db, cid)
    current_count = db.query(CompanyMember).filter_by(company_id=cid, is_active=True).count()
    if ents["recruiter_seat_limit"] != -1 and current_count >= ents["recruiter_seat_limit"]:
        raise AppError("Recruiter seat limit reached for your current plan. Upgrade to invite more team members.", 402, "SEAT_LIMIT_REACHED")

    raw_tok = generate_secure_token(20)
    inv = CompanyInvitation(
        company_id=cid, email=payload.email.lower(), role_code=payload.role_code,
        invited_by_id=auth.user.id, token_hash=hash_token(raw_tok),
        expires_at=datetime.now(timezone.utc) + timedelta(days=7),
    )
    db.add(inv)
    log_audit(db, "team.invited", "company_invitation", inv.id, auth=auth, company_id=cid, new_value={"email": payload.email, "role": payload.role_code})
    db.commit()
    return ok({"id": inv.id, "email": inv.email, "role_code": inv.role_code, "status": inv.status}, "Team invitation created")


@router.post("/team/{member_id}/deactivate")
def deactivate_member(member_id: str, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    m = db.query(CompanyMember).filter_by(id=member_id, company_id=cid).first()
    if not m:
        raise AppError("Member not found", 404, "NOT_FOUND")
    m.is_active = False
    log_audit(db, "team.deactivated", "company_member", m.id, auth=auth, company_id=cid)
    db.commit()
    return ok(None, "Team member deactivated")


@router.post("/team/custom-roles", status_code=201)
def create_custom_role(payload: CustomRoleIn, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    name = payload.name.strip()
    if len(name) < 2:
        raise AppError("Role name must be at least 2 characters.", 400, "INVALID_ROLE_NAME")
    slug = "".join(ch if ch.isalnum() else "_" for ch in name.lower()).strip("_")[:28] or "role"
    code = f"custom_{cid[:6]}_{slug}"
    if db.query(Role).filter_by(code=code).first():
        code = f"{code}_{new_uuid()[:4]}"
    r = Role(code=code, name=name, description=payload.description, is_system=False, is_tenant_role=True, company_id=cid)
    db.add(r)
    db.flush()
    assigned: list[str] = []
    for pcode in payload.permission_codes:
        if pcode.startswith("admin:"):
            continue
        perm = db.query(Permission).filter_by(code=pcode).first()
        if perm:
            db.add(RolePermission(role_id=r.id, permission_id=perm.id))
            assigned.append(perm.code)
    log_audit(db, "team.custom_role_created", "role", r.id, auth=auth, company_id=cid, new_value={"name": r.name, "code": r.code, "permissions": assigned})
    db.commit()
    return ok({"id": r.id, "code": r.code, "name": r.name, "description": r.description, "permission_codes": assigned}, "Custom role created")


@router.get("/team/custom-roles")
def list_custom_roles(auth: AuthContext = Depends(require_permission("company:view")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    roles = db.query(Role).filter_by(company_id=cid, is_system=False, is_tenant_role=True).order_by(Role.created_at.asc()).all()
    items = []
    for r in roles:
        rp_rows = db.query(RolePermission).filter_by(role_id=r.id).all()
        perm_ids = [rp.permission_id for rp in rp_rows]
        perms = db.query(Permission).filter(Permission.id.in_(perm_ids)).all() if perm_ids else []
        members_count = db.query(CompanyMember).filter_by(company_id=cid, role_code=r.code).count()
        items.append({
            "id": r.id,
            "code": r.code,
            "name": r.name,
            "description": r.description,
            "permission_codes": sorted(p.code for p in perms),
            "members_count": members_count,
        })
    avail = (
        db.query(Permission)
        .filter(~Permission.code.like("admin:%"))
        .order_by(Permission.code.asc())
        .all()
    )
    return ok({
        "roles": items,
        "available_permissions": [{"code": p.code, "name": p.description or p.code, "module": p.module} for p in avail],
    })


@router.put("/team/custom-roles/{role_id}")
def update_custom_role(role_id: str, payload: CustomRoleIn, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    r = db.query(Role).filter_by(id=role_id, company_id=cid, is_system=False, is_tenant_role=True).first()
    if not r:
        raise AppError("Custom role not found", 404, "NOT_FOUND")
    name = payload.name.strip()
    if len(name) < 2:
        raise AppError("Role name must be at least 2 characters.", 400, "INVALID_ROLE_NAME")
    prev = {"name": r.name, "description": r.description}
    r.name = name
    r.description = payload.description
    db.query(RolePermission).filter_by(role_id=r.id).delete(synchronize_session=False)
    assigned: list[str] = []
    for pcode in payload.permission_codes:
        if pcode.startswith("admin:"):
            continue
        perm = db.query(Permission).filter_by(code=pcode).first()
        if perm:
            db.add(RolePermission(role_id=r.id, permission_id=perm.id))
            assigned.append(perm.code)
    log_audit(db, "team.custom_role_updated", "role", r.id, auth=auth, company_id=cid, previous_value=prev, new_value={"name": r.name, "permissions": assigned})
    db.commit()
    return ok({"id": r.id, "code": r.code, "name": r.name, "description": r.description, "permission_codes": sorted(assigned)}, "Custom role updated")


@router.delete("/team/custom-roles/{role_id}")
def delete_custom_role(role_id: str, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    r = db.query(Role).filter_by(id=role_id, company_id=cid, is_system=False, is_tenant_role=True).first()
    if not r:
        raise AppError("Custom role not found", 404, "NOT_FOUND")
    # Reassign any members using this deleted custom role to 'recruiter' safely
    db.query(CompanyMember).filter_by(company_id=cid, role_code=r.code).update({"role_code": "recruiter"}, synchronize_session=False)
    db.query(RolePermission).filter_by(role_id=r.id).delete(synchronize_session=False)
    log_audit(db, "team.custom_role_deleted", "role", r.id, auth=auth, company_id=cid, previous_value={"name": r.name, "code": r.code})
    db.delete(r)
    db.commit()
    return ok({"id": role_id}, "Custom role deleted")


@router.put("/team/{member_id}")
def update_team_member(member_id: str, payload: MemberUpdateIn, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    m = db.query(CompanyMember).filter_by(id=member_id, company_id=cid).first()
    if not m:
        raise AppError("Member not found", 404, "NOT_FOUND")
    prev = {"title": m.title, "role_code": m.role_code, "is_active": m.is_active, "department_id": m.department_id}
    if payload.title is not None:
        m.title = payload.title.strip() or None
    if payload.role_code is not None:
        m.role_code = payload.role_code
    if payload.is_active is not None:
        m.is_active = bool(payload.is_active)
    if payload.department_id is not None:
        if payload.department_id == "":
            m.department_id = None
        else:
            if not db.query(Department).filter_by(id=payload.department_id, company_id=cid).first():
                raise AppError("Department not found", 404, "DEPARTMENT_NOT_FOUND")
            m.department_id = payload.department_id
    log_audit(db, "team.member_updated", "company_member", m.id, auth=auth, company_id=cid, previous_value=prev, new_value={"title": m.title, "role_code": m.role_code, "is_active": m.is_active, "department_id": m.department_id})
    db.commit()
    return ok({"id": m.id, "title": m.title, "role_code": m.role_code, "is_active": m.is_active, "department_id": m.department_id}, "Team member updated")


@router.delete("/team/{member_id}")
def delete_team_member(member_id: str, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    """Remove a non-owner member/role from the company Org Flow & team."""
    cid = _require_company_id(auth)
    m = db.query(CompanyMember).filter_by(id=member_id, company_id=cid).first()
    if not m:
        raise AppError("Member not found", 404, "NOT_FOUND")
    comp = db.query(Company).filter_by(id=cid).first()
    if (comp and comp.owner_user_id == m.user_id) or m.role_code == "employer_owner":
        raise AppError("The company Owner cannot be removed from Org Flow.", 400, "OWNER_PROTECTED")
    # Detach as department head if assigned
    db.query(Department).filter_by(company_id=cid, head_user_id=m.user_id).update({"head_user_id": None}, synchronize_session=False)
    prev = {"user_id": m.user_id, "title": m.title, "role_code": m.role_code, "department_id": m.department_id}
    db.delete(m)
    log_audit(db, "team.member_deleted", "company_member", member_id, auth=auth, company_id=cid, previous_value=prev)
    db.commit()
    return ok({"id": member_id}, "Role / member removed from Org Flow")


@router.post("/jobs/{job_id}/transfer-owner")
def transfer_job_owner(job_id: str, payload: TransferJobIn, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    j = db.query(Job).filter_by(id=job_id).first()
    if not j:
        raise AppError("Job not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, j.company_id)
    prev = j.recruiter_id
    j.recruiter_id = payload.new_recruiter_user_id
    log_audit(db, "job.ownership_transferred", "job", j.id, auth=auth, company_id=j.company_id, previous_value={"recruiter_id": prev}, new_value={"recruiter_id": payload.new_recruiter_user_id})
    db.commit()
    return ok({"job_id": j.id, "recruiter_id": j.recruiter_id}, "Job ownership transferred")


# Public / Shared Company Directory & Reviews
@router.get("/directory")
def public_companies(db: Session = Depends(get_db)):
    from app.core.mock_data import filter_companies
    rows = filter_companies(
        db.query(Company).filter_by(is_deleted=False, is_suspended=False), db
    ).order_by(Company.verification_status.desc(), Company.name.asc()).all()
    return ok([
        {
            "id": c.id, "name": c.name, "slug": c.slug, "industry": c.industry,
            "city": c.city, "company_size": c.company_size, "tagline": c.tagline,
            "logo_url": c.logo_url,
            "verification_status": c.verification_status, "rating_avg": c.rating_avg,
            "review_count": c.review_count, "brand_color": c.brand_color,
        }
        for c in rows
    ])


@router.get("/reviews/{company_id}")
def list_company_reviews(company_id: str, db: Session = Depends(get_db)):
    rows = db.query(CompanyReview).filter_by(company_id=company_id, status="published").order_by(CompanyReview.created_at.desc()).all()
    return ok([
        {"id": r.id, "rating": r.rating, "title": r.title, "pros": r.pros, "cons": r.cons, "employer_response": r.employer_response, "created_at": r.created_at.isoformat()}
        for r in rows
    ])


@router.post("/reviews", status_code=201)
def submit_review(payload: ReviewIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if not (1 <= payload.rating <= 5):
        raise AppError("Rating must be between 1 and 5", 400, "INVALID_RATING")
    r = CompanyReview(author_user_id=auth.user.id, **payload.model_dump())
    db.add(r)
    db.flush()
    all_revs = db.query(CompanyReview).filter_by(company_id=payload.company_id, status="published").all()
    comp = db.query(Company).filter_by(id=payload.company_id).first()
    if comp and all_revs:
        comp.rating_avg = round(sum(x.rating for x in all_revs) / len(all_revs), 1)
        comp.review_count = len(all_revs)
    db.commit()
    return ok({"id": r.id}, "Company review submitted")


@router.post("/reviews/{review_id}/respond")
def respond_review(review_id: str, payload: ReviewResponseIn, auth: AuthContext = Depends(require_permission("company:manage")), db: Session = Depends(get_db)):
    r = db.query(CompanyReview).filter_by(id=review_id).first()
    if not r:
        raise AppError("Review not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, r.company_id)
    r.employer_response = payload.response
    db.commit()
    return ok({"id": r.id, "employer_response": r.employer_response}, "Response posted")


# Campus & Staffing Agency overview endpoints
@router.get("/campus-campaigns")
def list_campus(db: Session = Depends(get_db)):
    rows = db.query(CampusCampaign).all()
    out = []
    for c in rows:
        col = db.query(College).filter_by(id=c.college_id).first()
        comp = db.query(Company).filter_by(id=c.company_id).first()
        out.append({
            "id": c.id, "title": c.title, "college_name": col.name if col else "",
            "company_name": comp.name if comp else "", "drive_date": c.drive_date,
            "target_roles": c.target_roles, "applicants_count": c.applicants_count,
            "selected_count": c.selected_count, "status": c.status,
        })
    return ok(out)


@router.get("/agencies")
def list_agencies(db: Session = Depends(get_db)):
    agencies = db.query(StaffingAgency).all()
    out = []
    for a in agencies:
        placements = db.query(AgencyPlacement).filter_by(agency_id=a.id).all()
        out.append({
            "id": a.id, "name": a.name, "email": a.email, "commission_rate_pct": a.commission_rate_pct,
            "status": a.status, "placements": [{"id": p.id, "candidate_name": p.candidate_name, "stage": p.stage, "commission_amount": p.commission_amount, "currency": p.currency} for p in placements],
        })
    return ok(out)


# ── Company-wise 10-Page MNC Offer Letter Templates (incl. Annexure A & B) ──

class OfferTemplatePageIn(BaseModel):
    page_number: int
    section_code: str = "PAGE"
    title: str
    content: str


class SalaryBreakupPctIn(BaseModel):
    component: str
    pct: float
    taxable: bool = True
    notes: Optional[str] = None


class OfferTemplateIn(BaseModel):
    name: str
    description: Optional[str] = None
    is_default: bool = False
    version: str = "v1.0"
    default_ctc_annual: float = 1800000
    default_probation_months: int = 6
    default_notice_period_days: int = 60
    signatory_name: str = "VP — People & Talent Acquisition"
    signatory_title: str = "Authorized Signatory"
    hr_signatory_name: Optional[str] = None
    hr_signatory_title: Optional[str] = None
    hr_signature_data_url: Optional[str] = None
    owner_signatory_name: Optional[str] = None
    owner_signatory_title: Optional[str] = None
    owner_signature_data_url: Optional[str] = None
    salary_breakup_pcts: Optional[list[SalaryBreakupPctIn]] = None
    pages: list[OfferTemplatePageIn]


def _offer_templates_key(company_id: str) -> str:
    return f"offer_templates:{company_id}"


def _load_or_seed_offer_templates(db: Session, cid: str) -> tuple[PlatformSetting, list[dict]]:
    from sqlalchemy.orm.attributes import flag_modified
    from app.employers.offer_templates import build_default_mnc_template_suite
    key = _offer_templates_key(cid)
    ps = db.query(PlatformSetting).filter_by(key=key).first()
    c = db.query(Company).filter_by(id=cid).first()
    suite = build_default_mnc_template_suite(
        company_name=c.name if c else "Company",
        company_code=(c.company_code or "CMP") if c else "CMP",
        city=(c.city or "Bengaluru") if c else "Bengaluru",
    )
    if ps and isinstance(ps.value_json, list) and len(ps.value_json) > 0:
        existing = list(ps.value_json)
        # Ensure all 5 built-in designs are available without overwriting user edits
        existing_keys = {t.get("design_key") for t in existing if t.get("design_key")}
        existing_names = {(t.get("name") or "").strip().lower() for t in existing}
        added = False
        if not existing[0].get("accent_color"):
            existing[0]["design_key"] = suite[0]["design_key"]
            existing[0]["design_label"] = suite[0]["design_label"]
            existing[0]["accent_color"] = suite[0]["accent_color"]
            existing[0]["secondary_color"] = suite[0]["secondary_color"]
            existing[0]["header_badge"] = suite[0]["header_badge"]
            added = True
        for tpl in suite:
            if tpl["design_key"] not in existing_keys and tpl["name"].strip().lower() not in existing_names:
                existing.append(tpl)
                existing_keys.add(tpl["design_key"])
                added = True
        if added:
            ps.value_json = existing
            flag_modified(ps, "value_json")
            db.commit()
        return ps, existing
    if ps:
        ps.value_json = suite
        flag_modified(ps, "value_json")
    else:
        ps = PlatformSetting(
            key=key,
            category="offer_templates",
            value_json=suite,
            description="Per-company multi-page MNC offer letter template designs (5 presets) with Annexures A–D",
        )
        db.add(ps)
    db.commit()
    return ps, suite


@router.get("/offer-templates")
def list_offer_templates(
    auth: AuthContext = Depends(require_permission("company:view")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    _, tpls = _load_or_seed_offer_templates(db, cid)
    return ok(tpls)


@router.post("/offer-templates", status_code=201)
def create_offer_template(
    payload: OfferTemplateIn,
    auth: AuthContext = Depends(require_permission("company:manage")),
    db: Session = Depends(get_db),
):
    from app.employers.offer_templates import DEFAULT_SALARY_BREAKUP_PCTS
    from app.core.types import new_uuid
    cid = _require_company_id(auth)
    if len(payload.name.strip()) < 2:
        raise AppError("Template name must be at least 2 characters.", 400, "INVALID_TEMPLATE_NAME")
    if not payload.pages:
        raise AppError("Template must include at least one page.", 400, "EMPTY_TEMPLATE")

    ps, tpls = _load_or_seed_offer_templates(db, cid)
    if payload.is_default:
        for t in tpls:
            t["is_default"] = False
    new_tpl = {
        "id": new_uuid(),
        "name": payload.name.strip(),
        "description": (payload.description or "").strip(),
        "is_default": payload.is_default,
        "version": payload.version,
        "default_ctc_annual": payload.default_ctc_annual,
        "default_probation_months": payload.default_probation_months,
        "default_notice_period_days": payload.default_notice_period_days,
        "signatory_name": payload.signatory_name,
        "signatory_title": payload.signatory_title,
        "hr_signatory_name": payload.hr_signatory_name or payload.signatory_name,
        "hr_signatory_title": payload.hr_signatory_title or "HR Head / Talent Acquisition",
        "hr_signature_data_url": payload.hr_signature_data_url,
        "owner_signatory_name": payload.owner_signatory_name,
        "owner_signatory_title": payload.owner_signatory_title or "Company Owner / Managing Director",
        "owner_signature_data_url": payload.owner_signature_data_url,
        "salary_breakup_pcts": [r.model_dump() for r in payload.salary_breakup_pcts] if payload.salary_breakup_pcts is not None else [dict(r) for r in DEFAULT_SALARY_BREAKUP_PCTS],
        "pages": [p.model_dump() for p in sorted(payload.pages, key=lambda x: x.page_number)],
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    tpls.append(new_tpl)
    ps.value_json = tpls
    log_audit(db, "offer_template.created", "offer_template", new_tpl["id"], auth=auth, company_id=cid, new_value={"name": new_tpl["name"], "pages": len(new_tpl["pages"])})
    db.commit()
    return ok(new_tpl, f"Template '{new_tpl['name']}' created")


@router.put("/offer-templates/{template_id}")
def update_offer_template(
    template_id: str,
    payload: OfferTemplateIn,
    auth: AuthContext = Depends(require_permission("company:manage")),
    db: Session = Depends(get_db),
):
    from app.employers.offer_templates import DEFAULT_SALARY_BREAKUP_PCTS
    cid = _require_company_id(auth)
    ps, tpls = _load_or_seed_offer_templates(db, cid)
    idx = next((i for i, t in enumerate(tpls) if t.get("id") == template_id), None)
    if idx is None:
        raise AppError("Offer template not found", 404, "NOT_FOUND")
    if payload.is_default:
        for t in tpls:
            t["is_default"] = False
    updated = {
        **tpls[idx],
        "name": payload.name.strip(),
        "description": (payload.description or "").strip(),
        "is_default": payload.is_default,
        "version": payload.version,
        "default_ctc_annual": payload.default_ctc_annual,
        "default_probation_months": payload.default_probation_months,
        "default_notice_period_days": payload.default_notice_period_days,
        "signatory_name": payload.signatory_name,
        "signatory_title": payload.signatory_title,
        "hr_signatory_name": payload.hr_signatory_name if payload.hr_signatory_name is not None else tpls[idx].get("hr_signatory_name"),
        "hr_signatory_title": payload.hr_signatory_title if payload.hr_signatory_title is not None else tpls[idx].get("hr_signatory_title"),
        "hr_signature_data_url": payload.hr_signature_data_url,
        "owner_signatory_name": payload.owner_signatory_name if payload.owner_signatory_name is not None else tpls[idx].get("owner_signatory_name"),
        "owner_signatory_title": payload.owner_signatory_title if payload.owner_signatory_title is not None else tpls[idx].get("owner_signatory_title"),
        "owner_signature_data_url": payload.owner_signature_data_url,
        "salary_breakup_pcts": [r.model_dump() for r in payload.salary_breakup_pcts] if payload.salary_breakup_pcts is not None else tpls[idx].get("salary_breakup_pcts", DEFAULT_SALARY_BREAKUP_PCTS),
        "pages": [p.model_dump() for p in sorted(payload.pages, key=lambda x: x.page_number)],
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    tpls[idx] = updated
    ps.value_json = tpls
    log_audit(db, "offer_template.updated", "offer_template", template_id, auth=auth, company_id=cid, new_value={"name": updated["name"], "pages": len(updated["pages"])})
    db.commit()
    return ok(updated, f"Template '{updated['name']}' saved")


@router.delete("/offer-templates/{template_id}")
def delete_offer_template(
    template_id: str,
    auth: AuthContext = Depends(require_permission("company:manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    ps, tpls = _load_or_seed_offer_templates(db, cid)
    if len(tpls) <= 1:
        raise AppError("At least one offer letter template must remain for your company.", 400, "LAST_TEMPLATE")
    remaining = [t for t in tpls if t.get("id") != template_id]
    if len(remaining) == len(tpls):
        raise AppError("Offer template not found", 404, "NOT_FOUND")
    if not any(t.get("is_default") for t in remaining):
        remaining[0]["is_default"] = True
    ps.value_json = remaining
    log_audit(db, "offer_template.deleted", "offer_template", template_id, auth=auth, company_id=cid)
    db.commit()
    return ok({"id": template_id}, "Offer template deleted")


# ── Company Profile: Roles, Channels, Departments & Levels ──

class OrgChannelIn(BaseModel):
    id: str
    name: str
    channel_type: str = "hiring"  # hiring | leadership | operations | campus | announcements
    visibility: str = "public"    # public | private
    department_name: Optional[str] = None
    description: Optional[str] = None
    member_count: int = 0


class OrgLevelIn(BaseModel):
    id: str
    code: str
    name: str
    description: Optional[str] = None
    color: str = "#2563EB"
    role_codes: list[str] = []


class OrgStructureUpdateIn(BaseModel):
    channels: Optional[list[OrgChannelIn]] = None
    levels: Optional[list[OrgLevelIn]] = None


def _org_structure_key(company_id: str) -> str:
    return f"company_org_structure:{company_id}"


def _default_org_structure(company_name: str) -> dict:
    from app.core.types import new_uuid
    return {
        "channels": [
            {
                "id": new_uuid(),
                "name": "#announcements",
                "channel_type": "announcements",
                "visibility": "public",
                "department_name": "All Company",
                "description": f"Official updates, hiring milestones & policy notices across {company_name}.",
                "member_count": 0,
            },
            {
                "id": new_uuid(),
                "name": "#ta-leadership",
                "channel_type": "leadership",
                "visibility": "private",
                "department_name": "Talent",
                "description": "Executive hiring approvals, license allocation & weekly funnel reviews.",
                "member_count": 0,
            },
            {
                "id": new_uuid(),
                "name": "#engineering-hiring",
                "channel_type": "hiring",
                "visibility": "public",
                "department_name": "Engineering",
                "description": "Calibration syncs, interview feedback reminders & urgent engineering requisitions.",
                "member_count": 0,
            },
            {
                "id": new_uuid(),
                "name": "#offer-approvals",
                "channel_type": "operations",
                "visibility": "private",
                "department_name": "People & HR",
                "description": "CTC sign-offs, Annexure A/B checks & final offer dispatch coordination.",
                "member_count": 0,
            },
            {
                "id": new_uuid(),
                "name": "#campus-drives",
                "channel_type": "campus",
                "visibility": "public",
                "department_name": "Talent",
                "description": "University placement drives, internship cohorts & assessment schedules.",
                "member_count": 0,
            },
        ],
        "levels": [
            {
                "id": new_uuid(),
                "code": "L1",
                "name": "Executive Leadership",
                "description": "Company Owners & Workspace Admins — billing, seats, branding, compliance & approvals.",
                "color": "#F97316",
                "role_codes": ["employer_owner", "employer_admin"],
            },
            {
                "id": new_uuid(),
                "code": "L2",
                "name": "TA & People Leadership",
                "description": "TA Directors & HR Managers — create Recruiters, offers, onboarding & department goals.",
                "color": "#059669",
                "role_codes": ["ta_director", "hr_manager"],
            },
            {
                "id": new_uuid(),
                "code": "L3",
                "name": "Hiring Managers",
                "description": "Department Leads — requisitions, shortlisting, calibration & final hiring sign-off.",
                "color": "#7C3AED",
                "role_codes": ["hiring_manager"],
            },
            {
                "id": new_uuid(),
                "code": "L4",
                "name": "Talent Acquisition",
                "description": "Recruiters — job publishing, sourcing, screening, pipeline & candidate communication.",
                "color": "#2563EB",
                "role_codes": ["recruiter"],
            },
            {
                "id": new_uuid(),
                "code": "L5",
                "name": "Interview Panel",
                "description": "Interviewers — technical/domain evaluations, feedback & structured scorecards.",
                "color": "#0F172A",
                "role_codes": ["interviewer"],
            },
        ],
    }


def _load_or_seed_org_structure(db: Session, cid: str) -> tuple[PlatformSetting, dict]:
    key = _org_structure_key(cid)
    ps = db.query(PlatformSetting).filter_by(key=key).first()
    if ps and isinstance(ps.value_json, dict) and ("channels" in ps.value_json or "levels" in ps.value_json):
        return ps, dict(ps.value_json)
    c = db.query(Company).filter_by(id=cid).first()
    seeded = _default_org_structure(c.name if c else "Company")
    if ps:
        ps.value_json = seeded
    else:
        ps = PlatformSetting(
            key=key,
            category="company_org",
            value_json=seeded,
            description="Company profile channels and career/authority levels",
        )
        db.add(ps)
    db.commit()
    return ps, seeded


@router.get("/company/org-structure")
def get_company_org_structure(
    auth: AuthContext = Depends(require_permission("company:view")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    _, data = _load_or_seed_org_structure(db, cid)
    return ok(data)


@router.put("/company/org-structure")
def update_company_org_structure(
    payload: OrgStructureUpdateIn,
    auth: AuthContext = Depends(require_permission("company:manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    ps, current = _load_or_seed_org_structure(db, cid)
    if payload.channels is not None:
        current["channels"] = [ch.model_dump() for ch in payload.channels]
    if payload.levels is not None:
        current["levels"] = [lv.model_dump() for lv in payload.levels]
    ps.value_json = current
    log_audit(
        db, "company.org_structure.updated", "company", cid, auth=auth, company_id=cid,
        new_value={"channels": len(current.get("channels", [])), "levels": len(current.get("levels", []))},
    )
    db.commit()
    return ok(current, "Organization structure updated")


# ── HR Manager-Only Recruiter Portal Visibility Configuration ────────────────

RECRUITER_MENU_CATALOG = [
    {"path": "/", "label": "Dashboard", "group": "Overview", "default_enabled": True, "description": "Daily recruitment metrics & quick actions."},
    {"path": "/analytics", "label": "Analytics", "group": "Overview", "default_enabled": False, "description": "Executive funnel & hiring analytics reports."},
    {"path": "/jobs", "label": "Jobs", "group": "Hiring", "default_enabled": True, "description": "View & manage assigned job postings."},
    {"path": "/jobs/new", "label": "Create Job", "group": "Hiring", "default_enabled": True, "description": "Create new job openings."},
    {"path": "/applications", "label": "Applications", "group": "Hiring", "default_enabled": True, "description": "Review incoming candidate applications."},
    {"path": "/pipeline", "label": "Pipeline Board", "group": "ATS Flow", "default_enabled": True, "description": "Live Stage Flow, Kanban & List board."},
    {"path": "/candidates", "label": "Candidate Search", "group": "ATS Flow", "default_enabled": True, "description": "Search talent marketplace & start screening."},
    {"path": "/screening", "label": "Screening & Interview", "group": "Evaluate", "default_enabled": True, "description": "Screening intake, Hike %, Zoom & Paneling."},
    {"path": "/lifecycle-bgv", "label": "Onboarding & Docs", "group": "Evaluate", "default_enabled": False, "description": "Offers, Employee ID & document verification."},
    {"path": "/bgv-control", "label": "BGV Control Tower", "group": "Evaluate", "default_enabled": False, "description": "Background verification view & tracking."},
    {"path": "/offers", "label": "Offers", "group": "Close", "default_enabled": False, "description": "Track drafted & accepted compensation offers."},
    {"path": "/offer-templates", "label": "Templates", "group": "Close", "default_enabled": False, "description": "12-page MNC offer letter templates."},
    {"path": "/onboarding", "label": "Onboarding Checklists", "group": "Close", "default_enabled": False, "description": "Day-1 IT/HR/Payroll checklists."},
    {"path": "/licenses", "label": "Licenses", "group": "Workspace", "default_enabled": False, "description": "Subscription seats & licenses."},
    {"path": "/billing", "label": "Billing", "group": "Workspace", "default_enabled": False, "description": "Invoices & payment settings."},
    {"path": "/company", "label": "Company Profile", "group": "Workspace", "default_enabled": False, "description": "Company branding & details."},
    {"path": "/team", "label": "Team Management", "group": "Workspace", "default_enabled": False, "description": "Org team & member directory."},
    {"path": "/enterprise-hierarchy", "label": "Global Hierarchy", "group": "Workspace", "default_enabled": False, "description": "Subsidiaries, BUs & reporting chart."},
    {"path": "/department-teams", "label": "Departments & Access", "group": "Workspace", "default_enabled": False, "description": "Department subteams & login access."},
    {"path": "/hrms", "label": "HRMS", "group": "Workspace", "default_enabled": False, "description": "Internal employee HRMS administration."},
    {"path": "/integrations", "label": "Integrations", "group": "Workspace", "default_enabled": False, "description": "Zoom, SSO & external integrations."},
    {"path": "/settings", "label": "Settings", "group": "Workspace", "default_enabled": False, "description": "Security & workspace settings."},
]


def _recruiter_cfg_key(cid: str, recruiter_id: Optional[str] = None) -> str:
    return f"recruiter_menu_config:{cid}:{recruiter_id}" if recruiter_id else f"recruiter_menu_config:{cid}"


def _default_recruiter_modules() -> dict[str, bool]:
    return {m["path"]: bool(m["default_enabled"]) for m in RECRUITER_MENU_CATALOG}


def _list_company_recruiters(db: Session, cid: str) -> list[dict]:
    members = db.query(CompanyMember).filter_by(company_id=cid, is_active=True).all()
    items = []
    for m in members:
        u = db.query(User).filter_by(id=m.user_id).first()
        if not u:
            continue
        rc = (m.role_code or "").lower()
        tl = (m.title or "").lower()
        if rc in ("recruiter", "hr_executive", "ta_director") or "recruiter" in tl or "talent acquisition" in tl:
            has_override = bool(db.query(PlatformSetting).filter_by(key=_recruiter_cfg_key(cid, u.id)).first())
            items.append({
                "user_id": u.id,
                "full_name": u.full_name,
                "email": u.email,
                "title": m.title or m.role_code or "Recruiter",
                "role_code": m.role_code or "recruiter",
                "has_custom_override": has_override,
            })
    items.sort(key=lambda x: x["full_name"])
    return items


class RecruiterMenuConfigIn(BaseModel):
    modules: dict[str, bool]
    recruiter_id: Optional[str] = None
    reset_to_default: bool = False


@router.get("/recruiter-menu-config")
def get_recruiter_menu_config(
    recruiter_id: Optional[str] = Query(default=None),
    auth: AuthContext = Depends(require_permission("company:view")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    roles = {r.lower() for r in (auth.roles or [])}
    can_edit = bool(roles & {"hr_manager", "master_super_admin", "platform_admin", "employer_owner"})
    # When a recruiter reads their own config without query param, resolve their personal override automatically
    target_rec_id = recruiter_id if (recruiter_id and recruiter_id != "default") else (
        auth.user.id if (not recruiter_id and "recruiter" in roles and not can_edit) else None
    )

    defaults = _default_recruiter_modules()
    ps_global = db.query(PlatformSetting).filter_by(key=_recruiter_cfg_key(cid)).first()
    global_saved = ps_global.value_json if (ps_global and isinstance(ps_global.value_json, dict)) else {}
    global_merged = {**defaults, **{k: bool(v) for k, v in global_saved.items() if k in defaults}}

    is_custom_override = False
    merged = global_merged
    if target_rec_id:
        ps_rec = db.query(PlatformSetting).filter_by(key=_recruiter_cfg_key(cid, target_rec_id)).first()
        if ps_rec and isinstance(ps_rec.value_json, dict):
            is_custom_override = True
            merged = {**global_merged, **{k: bool(v) for k, v in ps_rec.value_json.items() if k in defaults}}

    return ok({
        "recruiter_id": target_rec_id,
        "is_custom_override": is_custom_override,
        "recruiters": _list_company_recruiters(db, cid),
        "modules": merged,
        "catalog": RECRUITER_MENU_CATALOG,
        "can_edit": can_edit,
    })


@router.put("/recruiter-menu-config")
def update_recruiter_menu_config(
    payload: RecruiterMenuConfigIn,
    auth: AuthContext = Depends(require_permission("company:view")),
    db: Session = Depends(get_db),
):
    roles = {r.lower() for r in (auth.roles or [])}
    if not (roles & {"hr_manager", "master_super_admin", "platform_admin", "employer_owner"}):
        raise AppError("Only the HR Manager can configure Recruiter portal module visibility.", 403, "HR_MANAGER_ONLY")
    cid = _require_company_id(auth)
    from sqlalchemy.orm.attributes import flag_modified
    target_rec_id = payload.recruiter_id if (payload.recruiter_id and payload.recruiter_id != "default") else None
    key = _recruiter_cfg_key(cid, target_rec_id)

    if target_rec_id and payload.reset_to_default:
        existing = db.query(PlatformSetting).filter_by(key=key).first()
        if existing:
            db.delete(existing)
            db.commit()
        ps_global = db.query(PlatformSetting).filter_by(key=_recruiter_cfg_key(cid)).first()
        defaults = _default_recruiter_modules()
        global_saved = ps_global.value_json if (ps_global and isinstance(ps_global.value_json, dict)) else {}
        return ok({
            "recruiter_id": target_rec_id,
            "is_custom_override": False,
            "recruiters": _list_company_recruiters(db, cid),
            "modules": {**defaults, **{k: bool(v) for k, v in global_saved.items() if k in defaults}},
            "catalog": RECRUITER_MENU_CATALOG,
            "can_edit": True,
        }, "Recruiter reset to Company Default configuration.")

    defaults = _default_recruiter_modules()
    merged = {**defaults, **{k: bool(v) for k, v in payload.modules.items() if k in defaults}}
    ps = db.query(PlatformSetting).filter_by(key=key).first()
    if ps:
        ps.value_json = merged
        flag_modified(ps, "value_json")
    else:
        desc = f"Custom recruiter menu visibility for {target_rec_id} in {cid}" if target_rec_id else f"Default recruiter menu visibility for {cid}"
        db.add(PlatformSetting(key=key, category="rbac", value_json=merged, description=desc))
    log_audit(db, "company.recruiter_menu_config.updated", "company", cid, auth=auth, company_id=cid, new_value={"recruiter_id": target_rec_id, "modules": merged})
    db.commit()
    msg = "Saved individual recruiter visibility configuration." if target_rec_id else "Saved company default recruiter configuration."
    return ok({
        "recruiter_id": target_rec_id,
        "is_custom_override": bool(target_rec_id),
        "recruiters": _list_company_recruiters(db, cid),
        "modules": merged,
        "catalog": RECRUITER_MENU_CATALOG,
        "can_edit": True,
    }, msg)


# ── Unified Department-Wise Permissions & Configurations (Owner Holds All) ────

DEPT_PERMISSION_CATALOG = [
    {"key": "jobs", "label": "Jobs & Hiring", "desc": "Create, edit & view job postings"},
    {"key": "pipeline", "label": "Pipeline Board", "desc": "Move & track candidates in funnel"},
    {"key": "candidates", "label": "Candidate Search", "desc": "Search marketplace & start screening"},
    {"key": "screening", "label": "Screening & Interview", "desc": "Intake, Hike %, Zoom & Paneling"},
    {"key": "onboarding_docs", "label": "Onboarding & Docs", "desc": "Offers, Emp ID & document review"},
    {"key": "bgv", "label": "BGV Control Tower", "desc": "Background verification access"},
    {"key": "offer_templates", "label": "Offer Templates", "desc": "Manage 12-page offer pack themes"},
    {"key": "finance", "label": "Finance & Payroll", "desc": "Pay ledger, weekly timesheets & Bank/PF"},
    {"key": "team_hierarchy", "label": "Team & Hierarchy", "desc": "Manage team members & org chart"},
    {"key": "hrms_approvals", "label": "HRMS & Approvals", "desc": "Job requisitions, leaves & updates"},
]


def _dept_perms_key(cid: str) -> str:
    return f"department_permissions_config:{cid}"


def _default_dept_perms(dept_name: str) -> dict[str, bool]:
    dn = (dept_name or "").lower()
    base = {p["key"]: False for p in DEPT_PERMISSION_CATALOG}
    if "hr" in dn or "human" in dn or "talent" in dn:
        for k in ("jobs", "pipeline", "candidates", "screening", "onboarding_docs", "offer_templates", "team_hierarchy", "hrms_approvals"):
            base[k] = True
    elif "finance" in dn:
        for k in ("finance", "hrms_approvals"):
            base[k] = True
    elif "background" in dn or "bgv" in dn or "compliance" in dn:
        base["bgv"] = True
    elif "it" in dn or "devops" in dn:
        for k in ("team_hierarchy", "hrms_approvals"):
            base[k] = True
    else:
        for k in ("jobs", "pipeline", "candidates", "screening", "hrms_approvals"):
            base[k] = True
    return base


class DeptPermissionsConfigIn(BaseModel):
    matrix: dict[str, dict[str, bool]]


@router.get("/department-permissions")
def get_department_permissions(
    auth: AuthContext = Depends(require_permission("company:view")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    depts = db.query(Department).filter_by(company_id=cid).order_by(Department.name.asc()).all()
    ps = db.query(PlatformSetting).filter_by(key=_dept_perms_key(cid)).first()
    saved = ps.value_json if (ps and isinstance(ps.value_json, dict)) else {}
    matrix: dict[str, dict[str, bool]] = {}
    for d in depts:
        defaults = _default_dept_perms(d.name)
        s_row = saved.get(d.id) or saved.get(d.name) or {}
        matrix[d.name] = {**defaults, **{k: bool(v) for k, v in s_row.items() if k in defaults}}
    roles = {r.lower() for r in (auth.roles or [])}
    is_owner = bool(roles & {"employer_owner", "master_super_admin", "platform_admin"})
    return ok({
        "is_owner": is_owner,
        "owner_rule": "Employer Owner always holds ALL permissions across every department and module.",
        "departments": [d.name for d in depts],
        "catalog": DEPT_PERMISSION_CATALOG,
        "matrix": matrix,
    })


@router.put("/department-permissions")
def update_department_permissions(
    payload: DeptPermissionsConfigIn,
    auth: AuthContext = Depends(require_permission("company:view")),
    db: Session = Depends(get_db),
):
    roles = {r.lower() for r in (auth.roles or [])}
    if not (roles & {"employer_owner", "master_super_admin", "platform_admin"}):
        raise AppError("Only the Employer Owner can modify Department-wise permissions.", 403, "OWNER_ONLY")
    cid = _require_company_id(auth)
    from sqlalchemy.orm.attributes import flag_modified
    valid_keys = {p["key"] for p in DEPT_PERMISSION_CATALOG}
    clean_matrix = {
        dept_name: {k: bool(v) for k, v in perms.items() if k in valid_keys}
        for dept_name, perms in payload.matrix.items()
    }
    key = _dept_perms_key(cid)
    ps = db.query(PlatformSetting).filter_by(key=key).first()
    if ps:
        ps.value_json = clean_matrix
        flag_modified(ps, "value_json")
    else:
        db.add(PlatformSetting(key=key, category="rbac", value_json=clean_matrix, description=f"Department-wise permissions for {cid}"))
    log_audit(db, "company.department_permissions.updated", "company", cid, auth=auth, company_id=cid, new_value={"departments": list(clean_matrix.keys())})
    db.commit()
    return ok({"matrix": clean_matrix}, "Department-wise permissions saved successfully.")


class MemberResetPasswordIn(BaseModel):
    new_password: str


@router.post("/members/{member_user_id}/reset-password")
def employer_reset_member_password(
    member_user_id: str,
    payload: MemberResetPasswordIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    """Employer Owner / Admin / HR Manager can reset a department admin or team member's password."""
    from app.core.security import hash_password

    if len(payload.new_password or "") < 8:
        raise AppError("New password must be at least 8 characters.", 400, "WEAK_PASSWORD")

    roles = {r.lower() for r in (auth.roles or [])}
    if not (roles & {"employer_owner", "employer_admin", "hr_manager", "master_super_admin", "platform_admin"}):
        raise AppError("Only Employer Owner, Admin, or HR Manager can reset team passwords.", 403, "FORBIDDEN")
    if not auth.company_id:
        raise AppError("No company associated with this account.", 400, "NO_COMPANY")

    cm = db.query(CompanyMember).filter_by(company_id=auth.company_id, user_id=member_user_id).first()
    if not cm:
        raise AppError("Team member not found in your company.", 404, "MEMBER_NOT_FOUND")
    u = db.query(User).filter_by(id=member_user_id).first()
    if not u:
        raise AppError("User account not found.", 404, "USER_NOT_FOUND")

    u.password_hash = hash_password(payload.new_password)
    from datetime import datetime, timezone
    from app.core.deps import notify_user
    comp = db.query(Company).filter_by(id=auth.company_id).first()
    login_url = f"http://127.0.0.1:5194/c/{comp.slug}/login" if (comp and comp.slug) else "http://127.0.0.1:5194/login"
    notify_user(
        db,
        u.id,
        "password_reset_by_admin",
        f"Your Password Was Reset — {comp.name if comp else 'HireSphere'}",
        (
            f"Hi {u.full_name},\n\n"
            f"Your login password was reset by {auth.user.full_name} ({auth.user.email}) on "
            f"{datetime.now(timezone.utc).strftime('%d %b %Y, %H:%M UTC')}.\n\n"
            f"• Portal URL: {login_url}\n"
            f"• Email: {u.email}\n"
            f"• New Password: {payload.new_password}\n\n"
            f"Please log in and change your password under Settings → Change My Password."
        ),
        "/settings",
        send_email=True,
        recipient_email=u.email,
    )
    log_audit(db, "company.member.password_reset", "user", u.id, auth=auth, company_id=auth.company_id, new_value={"email": u.email, "role_code": cm.role_code})
    db.commit()
    return ok({"user_id": u.id, "email": u.email, "email_sent_to": u.email}, f"Password updated & email sent to {u.email}!")


from app.employers.department_access import dept_access_router as _dept_access_router  # noqa: E402
from app.employers.hrms import hrms_router as _hrms_router  # noqa: E402
from app.employers.enterprise_hierarchy import hierarchy_router as _hierarchy_router  # noqa: E402
from app.employers.lifecycle_bgv import lifecycle_router as _lifecycle_router  # noqa: E402
from app.employers.broadcast import broadcast_router as _broadcast_router  # noqa: E402

router.include_router(_dept_access_router)
router.include_router(_hrms_router)
router.include_router(_hierarchy_router)
router.include_router(_lifecycle_router)
router.include_router(_broadcast_router)

from app.employers.org_blueprint import blueprint_router as _blueprint_router  # noqa: E402
from app.employers.support import employer_support_router as _employer_support_router  # noqa: E402
router.include_router(_blueprint_router)
router.include_router(_employer_support_router)
