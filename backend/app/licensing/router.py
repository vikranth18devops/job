"""Company & Recruiter Licensing Management API (Candidates are 100% Free)."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import AuthContext, get_current_auth, log_audit, require_permission
from app.core.licensing import (
    generate_license_key,
    get_active_company_license,
    get_active_recruiter_license,
    is_license_enforcement_enabled,
    serialize_license,
)
from app.core.responses import AppError, ok
from app.models import Company, License, LicenseAuditEvent, PlatformSetting, User

router = APIRouter(prefix="/licenses", tags=["Company & Recruiter Licensing"])


class IssueLicenseIn(BaseModel):
    license_type: str = "company"  # company | recruiter
    tier: str = "company_growth"
    plan_name: str = "Growth Company License"
    company_id: Optional[str] = None
    user_id: Optional[str] = None
    max_recruiter_seats: int = 10
    max_active_jobs: int = 25
    max_candidate_views: int = 1000
    price_inr: int = 49999
    billing_cycle: str = "annual"
    validity_days: int = 365
    notes: Optional[str] = None


class ActivateKeyIn(BaseModel):
    license_key: str


class LicenseStatusIn(BaseModel):
    status: str  # active | suspended | revoked
    notes: Optional[str] = None


class RenewIn(BaseModel):
    extend_days: int = 365


class LicensingPolicyIn(BaseModel):
    enforce_company_and_recruiter_licenses: bool
    candidates_always_free: bool = True


@router.get("/policy")
def get_licensing_policy(db: Session = Depends(get_db)):
    return ok({
        "candidates_always_free": True,
        "enforce_company_and_recruiter_licenses": is_license_enforcement_enabled(db),
        "tiers": [
            {"code": "company_starter", "type": "company", "name": "Starter Company License", "seats": 3, "jobs": 10, "price_inr": 19999, "cycle": "annual"},
            {"code": "company_growth", "type": "company", "name": "Growth Company License", "seats": 15, "jobs": 50, "price_inr": 59999, "cycle": "annual"},
            {"code": "company_enterprise", "type": "company", "name": "Enterprise Unlimited License", "seats": -1, "jobs": -1, "price_inr": 249999, "cycle": "annual"},
            {"code": "recruiter_solo", "type": "recruiter", "name": "Solo Recruiter Seat License", "seats": 1, "jobs": 8, "price_inr": 4999, "cycle": "annual"},
            {"code": "recruiter_pro", "type": "recruiter", "name": "Pro Recruiter License", "seats": 1, "jobs": 30, "price_inr": 11999, "cycle": "annual"},
            {"code": "recruiter_agency", "type": "recruiter", "name": "Agency Recruiter License", "seats": 1, "jobs": 75, "price_inr": 24999, "cycle": "annual"},
        ],
    })


@router.put("/policy")
def update_licensing_policy(payload: LicensingPolicyIn, auth: AuthContext = Depends(require_permission("admin:billing")), db: Session = Depends(get_db)):
    ps = db.query(PlatformSetting).filter_by(key="licensing").first()
    val = {
        "enforce_company_and_recruiter_licenses": payload.enforce_company_and_recruiter_licenses,
        "candidates_always_free": True,
    }
    if ps:
        ps.value_json = val
    else:
        db.add(PlatformSetting(key="licensing", category="licensing", value_json=val, description="Company & Recruiter license enforcement"))
    log_audit(db, "licensing.policy.updated", "platform_setting", "licensing", auth=auth, new_value=val)
    db.commit()
    return ok(val, "Licensing policy updated")


@router.get("/mine")
def my_licenses(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if auth.user.user_type == "candidate":
        return ok({
            "candidates_always_free": True,
            "license_required": False,
            "message": "HireSphere is completely free for job seekers.",
            "company_license": None,
            "recruiter_license": None,
            "all_company_licenses": [],
        })

    comp_lic = get_active_company_license(db, auth.company_id)
    rec_lic = get_active_recruiter_license(db, auth.user.id, auth.company_id)
    all_rows = []
    if auth.company_id:
        all_rows = db.query(License).filter(
            (License.company_id == auth.company_id) | (License.user_id == auth.user.id)
        ).order_by(License.created_at.desc()).all()
    else:
        all_rows = db.query(License).filter_by(user_id=auth.user.id).all()

    return ok({
        "candidates_always_free": True,
        "enforcement_enabled": is_license_enforcement_enabled(db),
        "license_required": True,
        "has_valid_company_license": comp_lic is not None,
        "has_valid_recruiter_license": rec_lic is not None,
        "company_license": serialize_license(db, comp_lic) if comp_lic else None,
        "recruiter_license": serialize_license(db, rec_lic) if rec_lic else None,
        "all_company_licenses": [serialize_license(db, x) for x in all_rows],
    })


@router.post("/activate")
def activate_license_key(payload: ActivateKeyIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    key = payload.license_key.strip().upper()
    lic = db.query(License).filter_by(license_key=key).first()
    if not lic:
        raise AppError("License key not found. Verify the key and try again.", 404, "INVALID_LICENSE_KEY")
    if lic.status in ("revoked", "suspended"):
        raise AppError(f"This license key is {lic.status} and cannot be activated.", 400, "LICENSE_UNAVAILABLE")

    if lic.license_type == "company":
        if not auth.company_id:
            raise AppError("Only employer workspaces can activate a company license.", 400, "NO_COMPANY")
        if lic.company_id and lic.company_id != auth.company_id:
            raise AppError("This license key is already bound to another company.", 409, "LICENSE_IN_USE")
        lic.company_id = auth.company_id
    else:
        if lic.user_id and lic.user_id != auth.user.id:
            raise AppError("This recruiter license key is already assigned to another user.", 409, "LICENSE_IN_USE")
        lic.user_id = auth.user.id
        if not lic.company_id and auth.company_id:
            lic.company_id = auth.company_id

    lic.status = "active"
    db.add(LicenseAuditEvent(license_id=lic.id, event_type="activated", actor_user_id=auth.user.id, details={"key": key}))
    log_audit(db, "license.activated", "license", lic.id, auth=auth, company_id=auth.company_id, new_value={"license_key": key})
    db.commit()
    return ok(serialize_license(db, lic), "License key activated successfully!")


@router.get("/admin/all")
def admin_list_licenses(auth: AuthContext = Depends(require_permission("admin:billing")), db: Session = Depends(get_db)):
    rows = db.query(License).order_by(License.created_at.desc()).all()
    companies = [{"id": c.id, "name": c.name} for c in db.query(Company).filter_by(is_deleted=False).all()]
    recruiters = [{"id": u.id, "full_name": u.full_name, "email": u.email} for u in db.query(User).filter(User.user_type == "employer", User.is_deleted.is_(False)).all()]
    items = [serialize_license(db, l) for l in rows]
    return ok({
        "enforcement_enabled": is_license_enforcement_enabled(db),
        "summary": {
            "total": len(items),
            "active_company": sum(1 for x in items if x["license_type"] == "company" and x["status"] == "active"),
            "active_recruiter": sum(1 for x in items if x["license_type"] == "recruiter" and x["status"] == "active"),
            "expired_or_revoked": sum(1 for x in items if x["status"] in ("expired", "revoked", "suspended")),
        },
        "licenses": items,
        "companies": companies,
        "recruiters": recruiters,
    })


@router.post("/admin/issue", status_code=201)
def admin_issue_license(payload: IssueLicenseIn, auth: AuthContext = Depends(require_permission("admin:billing")), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    lic = License(
        license_key=generate_license_key(payload.license_type),
        license_type=payload.license_type,
        tier=payload.tier,
        plan_name=payload.plan_name,
        company_id=payload.company_id or None,
        user_id=payload.user_id or None,
        status="active" if (payload.company_id or payload.user_id) else "pending",
        max_recruiter_seats=payload.max_recruiter_seats,
        max_active_jobs=payload.max_active_jobs,
        max_candidate_views=payload.max_candidate_views,
        price_inr=payload.price_inr,
        billing_cycle=payload.billing_cycle,
        issued_at=now,
        valid_from=now,
        expires_at=now + timedelta(days=payload.validity_days),
        issued_by_id=auth.user.id,
        notes=payload.notes,
        features={"ats_pipeline": True, "ai_matching": True, "interview_scorecards": True},
    )
    db.add(lic)
    db.flush()
    db.add(LicenseAuditEvent(license_id=lic.id, event_type="issued", actor_user_id=auth.user.id, details={"tier": lic.tier}))
    log_audit(db, "license.issued", "license", lic.id, auth=auth, company_id=lic.company_id, new_value={"key": lic.license_key, "type": lic.license_type})
    db.commit()
    return ok(serialize_license(db, lic), f"Issued license {lic.license_key}")


@router.patch("/admin/{license_id}/status")
def admin_update_license_status(license_id: str, payload: LicenseStatusIn, auth: AuthContext = Depends(require_permission("admin:billing")), db: Session = Depends(get_db)):
    lic = db.query(License).filter_by(id=license_id).first()
    if not lic:
        raise AppError("License not found", 404, "NOT_FOUND")
    prev = lic.status
    lic.status = payload.status
    if payload.notes:
        lic.notes = payload.notes
    db.add(LicenseAuditEvent(license_id=lic.id, event_type=payload.status, actor_user_id=auth.user.id, details={"from": prev, "to": payload.status}))
    log_audit(db, f"license.{payload.status}", "license", lic.id, auth=auth, company_id=lic.company_id, previous_value={"status": prev}, new_value={"status": payload.status})
    db.commit()
    return ok(serialize_license(db, lic), f"License status set to {payload.status}")


@router.post("/admin/{license_id}/renew")
def admin_renew_license(license_id: str, payload: RenewIn, auth: AuthContext = Depends(require_permission("admin:billing")), db: Session = Depends(get_db)):
    lic = db.query(License).filter_by(id=license_id).first()
    if not lic:
        raise AppError("License not found", 404, "NOT_FOUND")
    now = datetime.now(timezone.utc)
    base = lic.expires_at if (lic.expires_at.tzinfo and lic.expires_at > now) else now
    lic.expires_at = base + timedelta(days=payload.extend_days)
    lic.status = "active"
    db.add(LicenseAuditEvent(license_id=lic.id, event_type="renewed", actor_user_id=auth.user.id, details={"days": payload.extend_days}))
    db.commit()
    return ok(serialize_license(db, lic), f"License renewed by {payload.extend_days} days")
