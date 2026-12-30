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

DEFAULT_PRICING_CATALOG = [
    {
        "id": "company_starter",
        "name": "Starter",
        "plan_name": "Starter Company License",
        "badge": "Small Teams",
        "seats": 5,
        "jobs": 10,
        "max_employees": 20,
        "monthly_price_inr": 2499,
        "quarterly_price_inr": 6999,
        "half_yearly_price_inr": 13499,
        "annual_price_inr": 24999,
        "monthly_days": 30,
        "quarterly_days": 90,
        "half_yearly_days": 180,
        "annual_days": 365,
        "desc": "For emerging startups — ATS + HRMS for up to 20 employees.",
        "recommended": False,
        "hrms_enabled": True,
        "features": [
            {"label": "ATS Pipeline, Jobs & Applications", "included": True},
            {"label": "Core HRMS (Attendance, Leaves, Timesheets)", "included": True},
            {"label": "Manual Employee Onboarding (up to 20)", "included": True},
            {"label": "BGV Control Tower", "included": False},
            {"label": "IT, Admin & Facilities Portals", "included": False},
            {"label": "Payroll & Finance Sync Ledger", "included": False},
            {"label": "5-Stage Exit Clearances & FnF", "included": False},
            {"label": "Priority 24×7 Support & SLA", "included": False},
        ],
    },
    {
        "id": "company_growth",
        "name": "Growth",
        "plan_name": "Growth Company License",
        "badge": "Recommended",
        "seats": 15,
        "jobs": 40,
        "max_employees": 100,
        "monthly_price_inr": 5999,
        "quarterly_price_inr": 16999,
        "half_yearly_price_inr": 31999,
        "annual_price_inr": 59999,
        "monthly_days": 30,
        "quarterly_days": 90,
        "half_yearly_days": 180,
        "annual_days": 365,
        "desc": "Balanced ATS + HRMS scale for growing product orgs.",
        "recommended": True,
        "hrms_enabled": True,
        "features": [
            {"label": "ATS Pipeline, Jobs & Applications", "included": True},
            {"label": "Core HRMS (Attendance, Leaves, Timesheets)", "included": True},
            {"label": "Employee Onboarding (up to 100)", "included": True},
            {"label": "BGV Control Tower & Offers Pack", "included": True},
            {"label": "IT, Admin & Facilities Portals", "included": True},
            {"label": "Referral ↔ Interview Live Sync", "included": True},
            {"label": "Payroll & Finance Sync Ledger", "included": False},
            {"label": "Priority 24×7 Support & SLA", "included": False},
        ],
    },
    {
        "id": "company_enterprise",
        "name": "Enterprise",
        "plan_name": "Enterprise Company License",
        "badge": "Unlimited",
        "seats": -1,
        "jobs": -1,
        "max_employees": -1,
        "monthly_price_inr": 14999,
        "quarterly_price_inr": 39999,
        "half_yearly_price_inr": 79999,
        "annual_price_inr": 149999,
        "monthly_days": 30,
        "quarterly_days": 90,
        "half_yearly_days": 180,
        "annual_days": 365,
        "desc": "Unlimited recruiters, active jobs, BGV, Payroll & SLA.",
        "recommended": False,
        "hrms_enabled": True,
        "features": [
            {"label": "Everything in Growth Plan", "included": True},
            {"label": "Unlimited Seats, Jobs & Employees", "included": True},
            {"label": "Payroll & Finance Sync Ledger", "included": True},
            {"label": "5-Stage Exit Clearances & FnF", "included": True},
            {"label": "Main & Client Org Deployment Tags", "included": True},
            {"label": "Department & Recruiter RBAC Config", "included": True},
            {"label": "Dedicated Branded /c/<slug> URLs", "included": True},
            {"label": "Priority 24×7 Support & 99.98% SLA", "included": True},
        ],
    },
]


def _normalize_tier(row: dict) -> dict:
    """Backfill monthly, half-yearly & employee limit keys seamlessly if older catalog exists in DB."""
    fallback = next((d for d in DEFAULT_PRICING_CATALOG if d["id"] == row.get("id")), DEFAULT_PRICING_CATALOG[1])
    merged = {**fallback, **row}
    merged["hrms_enabled"] = True
    if "max_employees" not in merged or merged["max_employees"] is None:
        merged["max_employees"] = fallback["max_employees"]
    if not merged.get("features"):
        merged["features"] = fallback.get("features", [])
    return merged


def get_company_employee_limit(db: Session, company_id: str) -> dict:
    """Return active employee limit & recommended next upgrade plan for a company."""
    lic = (
        db.query(License)
        .filter(License.company_id == company_id, License.status == "active")
        .order_by(License.created_at.desc())
        .first()
    )
    tier_id = (lic.tier if lic else None) or "company_growth"
    catalog = get_pricing_catalog(db)
    match = next((p for p in catalog if p.get("id") == tier_id), None) or catalog[1 if len(catalog) > 1 else 0]
    max_emp = int(match.get("max_employees", 100))
    if tier_id == "company_starter":
        next_plan = "Growth (up to 100 employees)"
    elif tier_id == "company_growth":
        next_plan = "Enterprise (Unlimited employees)"
    else:
        next_plan = ""
    return {
        "tier": tier_id,
        "plan_name": match.get("name") or tier_id,
        "max_employees": max_emp,
        "next_plan": next_plan,
    }


def get_pricing_catalog(db: Session) -> list[dict]:
    ps = db.query(PlatformSetting).filter_by(key="pricing_catalog").first()
    if ps and isinstance(ps.value_json, list) and len(ps.value_json) > 0:
        return [_normalize_tier(r) for r in ps.value_json if isinstance(r, dict)]
    return DEFAULT_PRICING_CATALOG


def resolve_plan_price(db: Session, tier: str, billing_cycle: str = "annual", include_gst: bool = True, gst_rate: float = 18.0) -> tuple[str, int, int]:
    """Return (plan_name, amount_inr, validity_days) from the live pricing catalog (+18% GST by default)."""
    catalog = get_pricing_catalog(db)
    match = next((p for p in catalog if p.get("id") == tier), None) or catalog[1 if len(catalog) > 1 else 0]
    cyc = (billing_cycle or "annual").strip().lower()
    if cyc == "monthly":
        base = int(match.get("monthly_price_inr", 5999))
        days = int(match.get("monthly_days", 30))
    elif cyc == "quarterly":
        base = int(match.get("quarterly_price_inr", 16999))
        days = int(match.get("quarterly_days", 90))
    elif cyc in ("half_yearly", "half-yearly", "semiannual"):
        base = int(match.get("half_yearly_price_inr", 31999))
        days = int(match.get("half_yearly_days", 180))
    else:
        base = int(match.get("annual_price_inr", 59999))
        days = int(match.get("annual_days", 365))
    total = round(base * (1.0 + gst_rate / 100.0)) if include_gst else base
    return (match.get("plan_name") or f"{match.get('name', 'Growth')} Company License", int(total), days)


def compute_checkout_amount(db: Session, tier: str, billing_cycle: str = "annual", coupon_code: str | None = None, gst_rate: float = 18.0, consume: bool = False) -> dict:
    """Compute Base - Coupon Discount + 18% GST from the live pricing catalog and Coupon table."""
    from app.models.billing import Coupon
    plan_name, base_price, days = resolve_plan_price(db, tier, billing_cycle, include_gst=False)
    discount_inr = 0
    applied_coupon = None
    discount_type = None
    discount_value = 0.0

    clean_code = (coupon_code or "").strip().upper()
    if clean_code:
        c = db.query(Coupon).filter(Coupon.code == clean_code, Coupon.is_active.is_(True)).first()
        if not c:
            raise AppError(f"Coupon code '{clean_code}' is invalid or inactive.", 404, "INVALID_COUPON")
        if c.valid_until and c.valid_until < datetime.now(timezone.utc):
            raise AppError(f"Coupon code '{clean_code}' has expired.", 400, "COUPON_EXPIRED")
        if c.max_uses and c.used_count >= c.max_uses:
            raise AppError(f"Coupon code '{clean_code}' has reached its maximum usage limit.", 400, "COUPON_LIMIT_REACHED")
        discount_type = c.discount_type
        discount_value = float(c.discount_value)
        if c.discount_type == "percent":
            discount_inr = round(base_price * (discount_value / 100.0))
        else:
            discount_inr = round(discount_value)
        discount_inr = max(0, min(base_price, discount_inr))
        applied_coupon = c.code
        if consume:
            c.used_count = int(c.used_count or 0) + 1

    taxable = max(0, base_price - discount_inr)
    gst_inr = round(taxable * (gst_rate / 100.0))
    total_inr = taxable + gst_inr
    return {
        "plan_name": plan_name,
        "validity_days": days,
        "base_price_inr": int(base_price),
        "coupon_code": applied_coupon,
        "discount_type": discount_type,
        "discount_value": discount_value,
        "discount_inr": int(discount_inr),
        "taxable_inr": int(taxable),
        "gst_rate": gst_rate,
        "gst_inr": int(gst_inr),
        "total_inr": int(total_inr),
    }


class ApplyCouponIn(BaseModel):
    code: str
    tier: str = "company_growth"
    billing_cycle: str = "quarterly"


@router.post("/apply-coupon")
def public_apply_coupon(payload: ApplyCouponIn, db: Session = Depends(get_db)):
    """Validate a coupon code against live pricing and return the discounted + GST breakdown."""
    res = compute_checkout_amount(db, payload.tier, payload.billing_cycle, payload.code, consume=False)
    return ok(res, f"Coupon {res['coupon_code']} applied! Saved ₹{res['discount_inr']:,}.")


class UpgradeRequestIn(BaseModel):
    tier: str
    billing_cycle: str = "quarterly"
    coupon_code: Optional[str] = None
    payment_method: str = "UPI / QR Payment"
    payment_reference: str = ""


@router.post("/request-upgrade")
def request_company_plan_upgrade(
    payload: UpgradeRequestIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    """Employer requests a plan upgrade; Master Admin confirms payment to issue the upgraded license."""
    from sqlalchemy.orm.attributes import flag_modified
    from app.core.deps import notify_user

    roles = {r.lower() for r in (auth.roles or [])}
    if not (roles & {"employer_owner", "employer_admin", "hr_manager", "master_super_admin", "platform_admin"}):
        raise AppError("Only Employer Owner or Admin can request a plan upgrade.", 403, "OWNER_ONLY")

    cid = auth.company_id
    if not cid:
        raise AppError("No company associated with this account.", 400, "NO_COMPANY")
    company = db.query(Company).filter_by(id=cid).first()
    if not company:
        raise AppError("Company not found.", 404, "COMPANY_NOT_FOUND")

    tier = (payload.tier or "company_growth").strip().lower()
    if tier not in ("company_starter", "company_growth", "company_enterprise"):
        raise AppError("Invalid plan tier selected.", 400, "INVALID_TIER")
    cycle = (payload.billing_cycle or "quarterly").strip().lower()
    if cycle not in ("monthly", "quarterly", "half_yearly", "annual"):
        cycle = "quarterly"

    pricing = compute_checkout_amount(db, tier, cycle, payload.coupon_code, consume=True)
    now_iso = datetime.now(timezone.utc).isoformat()

    ps_pay = db.query(PlatformSetting).filter_by(key="company_onboarding_payments").first()
    pay_map = dict(ps_pay.value_json or {}) if ps_pay and isinstance(ps_pay.value_json, dict) else {}
    pay_map[company.id] = {
        "status": "awaiting_upgrade_payment",
        "request_type": "upgrade",
        "tier": tier,
        "billing_cycle": cycle,
        "plan_name": pricing["plan_name"],
        "base_price_inr": pricing["base_price_inr"],
        "coupon_code": pricing["coupon_code"],
        "discount_inr": pricing["discount_inr"],
        "gst_inr": pricing["gst_inr"],
        "amount_inr": pricing["total_inr"],
        "validity_days": pricing["validity_days"],
        "payment_method": payload.payment_method or "UPI / QR Payment",
        "payment_reference": (payload.payment_reference or "").strip(),
        "requested_by": auth.user.email,
        "requested_at": now_iso,
        "created_at": now_iso,
    }
    if ps_pay:
        ps_pay.value_json = pay_map
        flag_modified(ps_pay, "value_json")
    else:
        db.add(PlatformSetting(
            key="company_onboarding_payments",
            category="billing",
            value_json=pay_map,
            description="Employer onboarding & upgrade payment confirmation gate",
        ))

    admins = db.query(User).filter(User.user_type == "admin", User.is_deleted.is_(False)).all()
    for admin_u in admins:
        notify_user(
            db,
            admin_u.id,
            "plan_upgrade_requested",
            f"Plan Upgrade Request: {company.name}",
            f"{company.name} requested upgrade to {pricing['plan_name']} ({cycle.replace('_', '-')}) · ₹{pricing['total_inr']:,}. Ref: {payload.payment_reference or 'Pending'}. Confirm payment in Employers Queue to activate.",
            "/employers",
        )

    log_audit(db, "employer.plan_upgrade.requested", "company", company.id, auth=auth, company_id=company.id, new_value=pay_map[company.id])
    db.commit()
    return ok(pay_map[company.id], f"Upgrade request to {pricing['plan_name']} submitted! Master Admin will verify payment and activate your new license.")


@router.get("/upgrade-status")
def get_company_upgrade_status(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    """Return the company's active license info and latest plan upgrade request status."""
    cid = auth.company_id
    if not cid:
        return ok({"active_license": None, "upgrade_request": None})

    active_lic = (
        db.query(License)
        .filter_by(company_id=cid, license_type="company", status="active")
        .order_by(License.issued_at.desc())
        .first()
    )
    ps_pay = db.query(PlatformSetting).filter_by(key="company_onboarding_payments").first()
    pay_map = (ps_pay.value_json or {}) if ps_pay and isinstance(ps_pay.value_json, dict) else {}
    pay_info = pay_map.get(cid) or None

    upgrade_req = None
    if pay_info and (pay_info.get("request_type") == "upgrade" or pay_info.get("status") == "awaiting_upgrade_payment"):
        upgrade_req = pay_info

    return ok({
        "active_license": {
            "tier": active_lic.tier,
            "plan_name": active_lic.plan_name,
            "billing_cycle": active_lic.billing_cycle,
            "max_recruiter_seats": active_lic.max_recruiter_seats,
            "max_active_jobs": active_lic.max_active_jobs,
            "expires_at": active_lic.expires_at.isoformat() if active_lic.expires_at else None,
        } if active_lic else None,
        "upgrade_request": upgrade_req,
    })


class PricingTierIn(BaseModel):
    id: str
    name: str
    plan_name: str
    badge: str = ""
    seats: int = 15
    jobs: int = 40
    max_employees: int = 100
    monthly_price_inr: int = 5999
    quarterly_price_inr: int = 16999
    half_yearly_price_inr: int = 31999
    annual_price_inr: int = 59999
    monthly_days: int = 30
    quarterly_days: int = 90
    half_yearly_days: int = 180
    annual_days: int = 365
    desc: str = ""
    recommended: bool = False
    hrms_enabled: bool = True
    features: list[dict] = []


class PricingCatalogUpdateIn(BaseModel):
    tiers: list[PricingTierIn]


@router.get("/pricing-catalog")
def public_get_pricing_catalog(db: Session = Depends(get_db)):
    """Public live quarterly & annual pricing catalog shared across all payment modules."""
    return ok(get_pricing_catalog(db))


@router.put("/pricing-catalog")
def admin_update_pricing_catalog(
    payload: PricingCatalogUpdateIn,
    auth: AuthContext = Depends(require_permission("admin:billing")),
    db: Session = Depends(get_db),
):
    from sqlalchemy.orm.attributes import flag_modified
    tiers_json = [t.model_dump() for t in payload.tiers]
    ps = db.query(PlatformSetting).filter_by(key="pricing_catalog").first()
    if ps:
        ps.value_json = tiers_json
        flag_modified(ps, "value_json")
    else:
        db.add(PlatformSetting(
            key="pricing_catalog",
            category="billing",
            value_json=tiers_json,
            description="Single source of truth for quarterly & annual company pricing across all payment modules",
        ))
    log_audit(db, "admin.pricing_catalog.updated", "platform_setting", "pricing_catalog", auth=auth, new_value={"tiers": tiers_json})
    db.commit()
    return ok(tiers_json, "Quarterly & annual pricing updated across all payment modules!")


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
