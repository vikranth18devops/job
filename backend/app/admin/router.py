"""Master Admin Portal API: Real DB KPIs, Verification, Moderation, Billing, Monetization, CMS, Taxonomy, RBAC & Audit."""
from __future__ import annotations

import secrets
import string
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.company_code import generate_unique_company_code
from app.core.config import settings
from app.core.constants import DEFAULT_ATS_STAGES, ROLE_EMPLOYER_OWNER, ROLE_MASTER_SUPER_ADMIN
from app.core.database import get_db
from app.core.deps import AuthContext, log_audit, notify_user, require_permission
from app.core.entitlements import get_monetization_config
from app.core.licensing import generate_license_key
from app.core.mock_data import (
    disable_mock_data,
    enable_mock_data,
    filter_applications,
    filter_candidate_profiles,
    filter_companies,
    filter_jobs,
    get_mock_data_status,
)
from app.core.responses import AppError, ok
from app.core.security import generate_secure_token, hash_password, hash_token, verify_password
from app.core.types import new_uuid
from app.models import (
    Application,
    AuditLog,
    Banner,
    CandidateProfile,
    CMSPage,
    Company,
    CompanyBranch,
    CompanyDocument,
    CompanyInvitation,
    CompanyMember,
    CompanyVerificationHistory,
    ConsentRecord,
    Coupon,
    DataDeletionRequest,
    Department,
    EnterpriseContract,
    IntegrationConfig,
    Interview,
    Invoice,
    Job,
    JobCategory,
    JobPostingCredit,
    License,
    LicenseAuditEvent,
    Location,
    LoginHistory,
    MFAMethod,
    ModerationCase,
    NotificationDeliveryLog,
    NotificationTemplate,
    Offer,
    Payment,
    Permission,
    PlanEntitlement,
    PlatformSetting,
    RecruitmentStage,
    Refund,
    RevenueStream,
    Role,
    RolePermission,
    Session as AuthSession,
    SkillTaxonomy,
    Subscription,
    SubscriptionPlan,
    SupportTicket,
    User,
    UserRole,
    VerificationToken,
)

router = APIRouter(prefix="/admin", tags=["Master Admin Portal"])


def require_master_super_admin(auth: AuthContext = Depends(require_permission("admin:employers"))) -> AuthContext:
    """Restrict sensitive Employers & Verification Queue mutations strictly to MASTER Super Admin."""
    if ROLE_MASTER_SUPER_ADMIN not in auth.roles:
        raise AppError(
            "MASTER Super Admin credentials are required for Employers & Verification Queue actions.",
            403,
            "MASTER_ADMIN_REQUIRED",
        )
    return auth


class MasterVerifyCredsIn(BaseModel):
    email: str
    password: str


@router.post("/verify-master-credentials")
def verify_master_credentials(payload: MasterVerifyCredsIn, auth: AuthContext = Depends(require_permission("admin:employers")), db: Session = Depends(get_db)):
    """Verify explicit MASTER Super Admin email + password before sensitive verification/onboarding actions."""
    u = db.query(User).filter_by(email=payload.email.strip().lower(), is_deleted=False, is_active=True).first()
    if not u or not verify_password(payload.password, u.password_hash or ""):
        raise AppError("Invalid MASTER Super Admin credentials.", 401, "INVALID_MASTER_CREDENTIALS")
    role_codes = [
        r.code
        for r in db.query(Role).join(UserRole, UserRole.role_id == Role.id).filter(UserRole.user_id == u.id).all()
    ]
    if ROLE_MASTER_SUPER_ADMIN not in role_codes:
        raise AppError("This account does not have MASTER Super Admin privileges.", 403, "MASTER_ADMIN_REQUIRED")
    log_audit(db, "admin.master_credentials.verified", "user", u.id, auth=auth, new_value={"verified_email": u.email})
    db.commit()
    return ok({"verified": True, "master_email": u.email, "master_name": u.full_name}, "MASTER credentials verified")


class VerifyCompanyIn(BaseModel):
    decision: str  # verified | rejected
    reason: Optional[str] = None


class OnboardCompanyIn(BaseModel):
    company_name: str
    company_code: Optional[str] = None
    industry: str = "SaaS & Enterprise"
    company_size: str = "50-250"
    founded_year: Optional[int] = None
    city: str = "Bengaluru"
    country: str = "India"
    address: Optional[str] = None
    phone: Optional[str] = None
    website: Optional[str] = None
    tagline: Optional[str] = None
    description: Optional[str] = None
    culture: Optional[str] = None
    benefits: list[str] = []
    social_links: dict = {}
    logo_url: Optional[str] = None
    brand_color: str = "#0095EB"
    gst_number: Optional[str] = None
    cin_number: Optional[str] = None
    branch_name: Optional[str] = None
    initial_departments: list[str] = []
    verification_notes: Optional[str] = None
    license_notes: Optional[str] = None
    owner_full_name: str
    owner_email: str
    owner_mobile: Optional[str] = None
    owner_password: str = "HireSphere@2026!"
    verify_immediately: bool = True
    issue_license: bool = True
    license_tier: str = "company_growth"
    billing_cycle: str = "annual"
    max_recruiter_seats: int = 10
    max_active_jobs: int = 30
    validity_days: int = 365


class SuspendIn(BaseModel):
    suspended: bool
    reason: Optional[str] = None


class JobModerationIn(BaseModel):
    status: str  # published | rejected | paused | closed
    is_featured: Optional[bool] = None
    reason: Optional[str] = None


class MonetizationUpdateIn(BaseModel):
    model_a_subscriptions_enabled: Optional[bool] = None
    model_b_free_mode_enabled: Optional[bool] = None
    model_c_pay_per_job_enabled: Optional[bool] = None
    model_d_enterprise_enabled: Optional[bool] = None
    free_job_posting_limit: Optional[int] = None
    free_recruiter_seat_limit: Optional[int] = None
    single_job_price_inr: Optional[int] = None
    featured_job_price_inr: Optional[int] = None
    urgent_hiring_price_inr: Optional[int] = None
    default_tax_pct: Optional[float] = None


class PlanCreateIn(BaseModel):
    code: str
    name: str
    tier: str = "custom"
    description: Optional[str] = None
    billing_cycle: str = "monthly"
    price_inr: int = 0
    price_usd: int = 0
    trial_days: int = 0
    entitlements: dict[str, int] = {}


class CouponIn(BaseModel):
    code: str
    description: Optional[str] = None
    discount_type: str = "percent"
    discount_value: float
    max_uses: int = 100


class EnterpriseContractIn(BaseModel):
    company_id: str
    contract_number: str
    annual_value: int
    currency: str = "INR"
    job_posting_limit: int = -1
    recruiter_seat_limit: int = 50
    sla_tier: str = "99.95% Priority"
    start_date: str
    end_date: str
    sso_enabled: bool = True
    white_label_enabled: bool = False


class RefundIn(BaseModel):
    payment_id: str
    amount: int
    reason: str


class TicketUpdateIn(BaseModel):
    status: str
    resolution_notes: Optional[str] = None


class CMSPageIn(BaseModel):
    slug: str
    title: str
    content: str
    status: str = "published"


class TaxonomyIn(BaseModel):
    name: str
    extra: Optional[str] = None


class RoleCreateIn(BaseModel):
    code: str
    name: str
    description: Optional[str] = None
    permission_codes: list[str] = []


class PlatformSettingIn(BaseModel):
    value_json: dict


class MockDataToggleIn(BaseModel):
    enabled: bool


CANDIDATE_TABS_KEY = "candidate_marketplace_tabs"
DEFAULT_CANDIDATE_TABS: dict[str, dict[str, bool]] = {
    "public": {
        "explore_jobs": True,
        "tech_stacks": True,
        "companies": True,
    },
    "portal": {
        "jobs": True,
        "recommended": True,
        "applications": True,
        "saved": True,
        "profile": True,
        "resumes": True,
        "interviews": True,
        "assessments": True,
        "resources": True,
        "settings": True,
    },
}


def get_candidate_tabs_config(db: Session) -> dict[str, dict[str, bool]]:
    ps = db.query(PlatformSetting).filter_by(key=CANDIDATE_TABS_KEY).first()
    raw = ps.value_json if (ps and isinstance(ps.value_json, dict)) else {}
    return {
        "public": {k: bool((raw.get("public") or {}).get(k, v)) for k, v in DEFAULT_CANDIDATE_TABS["public"].items()},
        "portal": {k: bool((raw.get("portal") or {}).get(k, v)) for k, v in DEFAULT_CANDIDATE_TABS["portal"].items()},
    }


class CandidateTabsUpdateIn(BaseModel):
    public: dict[str, bool] = {}
    portal: dict[str, bool] = {}


GLOBAL_THEME_KEY = "global_theme"
VALID_SKINS = {
    "nokri-azure", "aurora-teal", "velvet-rose", "midnight-copper", "pearl-coral",
    "obsidian-gold", "botanical-sage", "royal-sapphire", "cyber-violet", "swiss-mono",
}
VALID_LAYOUTS = {"topnav", "sidebar", "rail", "dock", "launchpad"}
VALID_STYLES = {"glass", "crisp", "bold"}
DEFAULT_GLOBAL_THEME = {
    "enforce_global_theme": False,
    "skin": "nokri-azure",
    "theme": "light",
    "layout": "sidebar",
    "style_mode": "crisp",
    "updated_at": None,
}


def get_global_theme_config(db: Session) -> dict:
    ps = db.query(PlatformSetting).filter_by(key=GLOBAL_THEME_KEY).first()
    raw = ps.value_json if (ps and isinstance(ps.value_json, dict)) else {}
    skin = raw.get("skin", DEFAULT_GLOBAL_THEME["skin"])
    theme = raw.get("theme", DEFAULT_GLOBAL_THEME["theme"])
    layout = raw.get("layout", DEFAULT_GLOBAL_THEME["layout"])
    style_mode = raw.get("style_mode", DEFAULT_GLOBAL_THEME["style_mode"])
    return {
        "enforce_global_theme": bool(raw.get("enforce_global_theme", False)),
        "skin": skin if skin in VALID_SKINS else "nokri-azure",
        "theme": theme if theme in ("light", "dark") else "light",
        "layout": layout if layout in VALID_LAYOUTS else "sidebar",
        "style_mode": style_mode if style_mode in VALID_STYLES else "crisp",
        "updated_at": raw.get("updated_at"),
    }


class GlobalThemeUpdateIn(BaseModel):
    enforce_global_theme: Optional[bool] = None
    skin: Optional[str] = None
    theme: Optional[str] = None
    layout: Optional[str] = None
    style_mode: Optional[str] = None


@router.get("/global-theme")
def admin_get_global_theme(auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    return ok(get_global_theme_config(db))


@router.put("/global-theme")
def admin_update_global_theme(payload: GlobalThemeUpdateIn, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    current = get_global_theme_config(db)
    if payload.enforce_global_theme is not None:
        current["enforce_global_theme"] = bool(payload.enforce_global_theme)
    if payload.skin is not None:
        if payload.skin not in VALID_SKINS:
            raise AppError(f"Unsupported theme skin '{payload.skin}'", 400, "INVALID_SKIN")
        current["skin"] = payload.skin
    if payload.theme is not None:
        if payload.theme not in ("light", "dark"):
            raise AppError("Theme mode must be 'light' or 'dark'", 400, "INVALID_THEME")
        current["theme"] = payload.theme
    if payload.layout is not None:
        if payload.layout not in VALID_LAYOUTS:
            raise AppError(f"Unsupported layout '{payload.layout}'", 400, "INVALID_LAYOUT")
        current["layout"] = payload.layout
    if payload.style_mode is not None:
        if payload.style_mode not in VALID_STYLES:
            raise AppError(f"Unsupported style mode '{payload.style_mode}'", 400, "INVALID_STYLE")
        current["style_mode"] = payload.style_mode
    current["updated_at"] = datetime.now(timezone.utc).isoformat()

    ps = db.query(PlatformSetting).filter_by(key=GLOBAL_THEME_KEY).first()
    if ps:
        ps.value_json = current
    else:
        db.add(PlatformSetting(
            key=GLOBAL_THEME_KEY,
            category="branding",
            value_json=current,
            description="Global UI theme enforced across Candidate, Employer ATS & Master Admin portals",
        ))
    log_audit(db, "admin.global_theme.updated", "platform_setting", GLOBAL_THEME_KEY, auth=auth, new_value=current)
    db.commit()
    return ok(current, "Global theme updated across all modules!" if current["enforce_global_theme"] else "Global theme preset saved (enforcement disabled).")


@router.get("/candidate-tabs")
def admin_get_candidate_tabs(auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    return ok(get_candidate_tabs_config(db))


@router.put("/candidate-tabs")
def admin_update_candidate_tabs(payload: CandidateTabsUpdateIn, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    current = get_candidate_tabs_config(db)
    for k in DEFAULT_CANDIDATE_TABS["public"]:
        if k in payload.public:
            current["public"][k] = bool(payload.public[k])
    for k in DEFAULT_CANDIDATE_TABS["portal"]:
        if k in payload.portal:
            current["portal"][k] = bool(payload.portal[k])
    ps = db.query(PlatformSetting).filter_by(key=CANDIDATE_TABS_KEY).first()
    if ps:
        ps.value_json = current
    else:
        db.add(PlatformSetting(
            key=CANDIDATE_TABS_KEY,
            category="marketplace",
            value_json=current,
            description="Enable or disable tabs/sections across the Candidate Marketplace and Candidate Portal",
        ))
    log_audit(db, "admin.candidate_tabs.updated", "platform_setting", CANDIDATE_TABS_KEY, auth=auth, new_value=current)
    db.commit()
    return ok(current, "Candidate Marketplace tabs updated globally!")


@router.get("/mock-data")
def admin_mock_data_status(auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    return ok(get_mock_data_status(db))


@router.post("/mock-data/toggle")
def admin_toggle_mock_data(payload: MockDataToggleIn, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    status = enable_mock_data(db) if payload.enabled else disable_mock_data(db)
    log_audit(db, "admin.mock_data.toggled", "platform_setting", "mock_data", auth=auth, new_value=status)
    db.commit()
    msg = (
        f"Mock data ENABLED globally ({status['mock_jobs']} demo jobs across {status['mock_companies']} demo companies visible)."
        if payload.enabled
        else "Mock data DISABLED globally across all portals. Only live user-created records are shown."
    )
    return ok(status, msg)


@router.get("/dashboard")
def admin_dashboard(auth: AuthContext = Depends(require_permission("analytics:platform")), db: Session = Depends(get_db)):
    mock_status = get_mock_data_status(db)
    total_candidates = filter_candidate_profiles(db.query(CandidateProfile).filter_by(is_deleted=False), db).count()
    total_companies = filter_companies(db.query(Company).filter_by(is_deleted=False), db).count()
    verified_companies = filter_companies(db.query(Company).filter_by(is_deleted=False, verification_status="verified"), db).count()
    jobs_q = filter_jobs(db.query(Job).filter_by(is_deleted=False), db)
    total_jobs = jobs_q.count()
    active_jobs = filter_jobs(db.query(Job).filter_by(is_deleted=False, status="published"), db).count()
    pending_jobs = filter_jobs(db.query(Job).filter_by(is_deleted=False, status="pending_approval"), db).count()
    total_apps = filter_applications(db.query(Application), db).count()
    shortlisted = filter_applications(db.query(Application).filter(Application.status.in_(["shortlisted", "interview_scheduled", "selected", "offer_released"])), db).count()
    total_interviews = db.query(Interview).count() if mock_status["enabled"] else 0
    total_hires = filter_applications(db.query(Application).filter(Application.status == "offer_accepted"), db).count()
    active_subs = db.query(Subscription).filter(Subscription.status.in_(["active", "trialing"])).count() if mock_status["enabled"] else 0
    captured_payments = db.query(Payment).filter_by(status="captured").all() if mock_status["enabled"] else []
    revenue_inr = sum(p.amount for p in captured_payments if p.currency == "INR")
    refunds = db.query(Refund).all()
    open_tickets = db.query(SupportTicket).filter(SupportTicket.status.in_(["open", "in_progress", "escalated"])).count()
    open_moderation = db.query(ModerationCase).filter_by(status="open").count()

    # Category distribution for chart
    cat_counts: dict[str, int] = {}
    for j in jobs_q.all():
        k = j.category_name or "Other"
        cat_counts[k] = cat_counts.get(k, 0) + 1

    return ok({
        "mock_data": mock_status,
        "total_candidates": total_candidates,
        "total_employers": total_companies,
        "verified_companies": verified_companies,
        "unverified_companies": total_companies - verified_companies,
        "total_jobs": total_jobs,
        "active_jobs": active_jobs,
        "pending_jobs": pending_jobs,
        "total_applications": total_apps,
        "shortlisted_candidates": shortlisted,
        "total_interviews": total_interviews,
        "total_hires": total_hires,
        "active_subscriptions": active_subs,
        "subscription_revenue_inr": revenue_inr,
        "total_transactions": db.query(Payment).count() if mock_status["enabled"] else 0,
        "total_refunds": len(refunds),
        "open_support_tickets": open_tickets,
        "open_moderation_cases": open_moderation,
        "jobs_by_category": [{"category": k, "count": v} for k, v in cat_counts.items()],
        "system_health": {"api": "healthy", "database": "connected", "ai_engine": "ready"},
    })


@router.get("/analytics/employers")
def admin_employer_analytics(
    range: str = "all",
    auth: AuthContext = Depends(require_permission("analytics:platform")),
    db: Session = Depends(get_db),
):
    from app.admin.employer_analytics import build_employer_analytics
    return ok(build_employer_analytics(db, range_key=range))


@router.get("/candidates")
def admin_candidates(
    q: Optional[str] = None,
    skill: Optional[str] = None,
    min_exp: Optional[float] = None,
    max_exp: Optional[float] = None,
    auth: AuthContext = Depends(require_permission("admin:candidates")),
    db: Session = Depends(get_db),
):
    rows = filter_candidate_profiles(db.query(CandidateProfile).filter_by(is_deleted=False), db).order_by(CandidateProfile.created_at.desc()).all()
    items = []
    ql = q.strip().lower() if q else ""
    sl = skill.strip().lower() if skill else ""
    for cp in rows:
        u = db.query(User).filter_by(id=cp.user_id).first()
        if not u:
            continue
        skills = [s.name for s in cp.skills]
        exp = float(cp.total_experience_years or 0.0)
        if min_exp is not None and exp < min_exp:
            continue
        if max_exp is not None and exp > max_exp:
            continue
        if sl and not any(sl == sk.lower() or sl in sk.lower() for sk in skills):
            continue
        if ql and not (
            ql in (u.full_name or "").lower()
            or ql in (u.email or "").lower()
            or ql in (cp.city or "").lower()
            or ql in (cp.headline or "").lower()
            or any(ql in sk.lower() for sk in skills)
        ):
            continue
        items.append({
            "id": cp.id, "user_id": u.id, "full_name": u.full_name, "email": u.email,
            "city": cp.city, "headline": cp.headline, "total_experience_years": cp.total_experience_years,
            "skills": skills,
            "completion_percentage": cp.completion_percentage, "is_verified": cp.is_verified,
            "is_suspended": u.is_suspended, "visibility": cp.visibility,
        })
    return ok(items)


@router.patch("/users/{user_id}/suspend")
def admin_suspend_user(user_id: str, payload: SuspendIn, auth: AuthContext = Depends(require_permission("admin:candidates")), db: Session = Depends(get_db)):
    u = db.query(User).filter_by(id=user_id).first()
    if not u:
        raise AppError("User not found", 404, "NOT_FOUND")
    u.is_suspended = payload.suspended
    u.suspension_reason = payload.reason
    log_audit(db, "admin.user.suspended" if payload.suspended else "admin.user.reactivated", "user", u.id, auth=auth, new_value={"reason": payload.reason})
    db.commit()
    return ok({"user_id": u.id, "is_suspended": u.is_suspended}, "User status updated")


@router.get("/candidates/{user_id}")
def admin_candidate_detail(
    user_id: str,
    auth: AuthContext = Depends(require_permission("admin:candidates")),
    db: Session = Depends(get_db),
):
    from app.models import Application, Resume

    u = db.query(User).filter_by(id=user_id, is_deleted=False).first()
    if not u:
        raise AppError("Candidate not found", 404, "NOT_FOUND")
    cp = db.query(CandidateProfile).filter_by(user_id=user_id, is_deleted=False).first()
    apps_count = db.query(Application).filter_by(candidate_id=user_id).count()
    resumes_count = db.query(Resume).filter_by(user_id=user_id).count() if hasattr(Resume, "user_id") else 0
    return ok({
        "user_id": u.id,
        "profile_id": cp.id if cp else None,
        "full_name": u.full_name,
        "email": u.email,
        "mobile": u.mobile,
        "is_active": u.is_active,
        "is_suspended": u.is_suspended,
        "suspension_reason": u.suspension_reason,
        "created_at": u.created_at.isoformat() if u.created_at else None,
        "city": cp.city if cp else None,
        "headline": cp.headline if cp else None,
        "total_experience_years": cp.total_experience_years if cp else 0,
        "completion_percentage": cp.completion_percentage if cp else 0,
        "visibility": cp.visibility if cp else "public",
        "is_verified": cp.is_verified if cp else False,
        "skills": list(cp.skills or []) if cp and hasattr(cp, "skills") and cp.skills else [],
        "applications_count": apps_count,
        "resumes_count": resumes_count,
    })


@router.delete("/candidates/{user_id}")
def admin_delete_candidate(
    user_id: str,
    auth: AuthContext = Depends(require_permission("admin:candidates")),
    db: Session = Depends(get_db),
):
    u = db.query(User).filter_by(id=user_id, is_deleted=False).first()
    if not u:
        raise AppError("Candidate not found", 404, "NOT_FOUND")
    cp = db.query(CandidateProfile).filter_by(user_id=user_id, is_deleted=False).first()
    now_str = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
    u.is_deleted = True
    u.is_active = False
    u.email = f"deleted.{now_str}.{u.email}"
    if cp:
        cp.is_deleted = True
    log_audit(db, "admin.candidate.deleted", "user", u.id, auth=auth, new_value={"full_name": u.full_name})
    db.commit()
    return ok({"user_id": user_id}, f"Candidate {u.full_name} deleted.")


@router.get("/employers")
def admin_employers(auth: AuthContext = Depends(require_permission("admin:employers")), db: Session = Depends(get_db)):
    rows = filter_companies(db.query(Company).filter_by(is_deleted=False), db).order_by(Company.created_at.desc()).all()
    items = []
    for c in rows:
        owner = db.query(User).filter_by(id=c.owner_user_id).first() if c.owner_user_id else None
        lics = db.query(License).filter_by(company_id=c.id).order_by(License.created_at.desc()).all()
        active_lic = next((l for l in lics if l.status == "active"), None)
        ps_act = db.query(PlatformSetting).filter_by(key="company_license_activated").first()
        act_map = (ps_act.value_json or {}) if ps_act and isinstance(ps_act.value_json, dict) else {}
        ps_pend = db.query(PlatformSetting).filter_by(key="company_license_pending").first()
        pend_map = (ps_pend.value_json or {}) if ps_pend and isinstance(ps_pend.value_json, dict) else {}
        raw_key = active_lic.license_key if active_lic else ""
        masked_key = f"{raw_key[:3]}{'•' * max(6, len(raw_key) - 3)}" if raw_key else ""
        act_info = act_map.get(c.id) or {}
        ps_pay = db.query(PlatformSetting).filter_by(key="company_onboarding_payments").first()
        pay_map = (ps_pay.value_json or {}) if ps_pay and isinstance(ps_pay.value_json, dict) else {}
        pay_info = pay_map.get(c.id) or {}
        items.append({
            "id": c.id,
            "company_code": c.company_code,
            "name": c.name,
            "slug": c.slug,
            "ats_url": f"http://127.0.0.1:5194/c/{c.slug}",
            "hrms_url": f"http://127.0.0.1:5196/c/{c.slug}",
            "payment_status": pay_info.get("status") or ("confirmed" if active_lic else "awaiting_payment"),
            "request_type": pay_info.get("request_type") or "onboarding",
            "payment_method": pay_info.get("payment_method") or "",
            "payment_reference": pay_info.get("payment_reference") or "",
            "payment_confirmed_at": pay_info.get("confirmed_at"),
            "requested_by": pay_info.get("requested_by") or "",
            "requested_at": pay_info.get("requested_at"),
            "rejection_reason": pay_info.get("rejection_reason") or "",
            "selected_plan_tier": pay_info.get("tier") or (active_lic.tier if active_lic else "company_growth"),
            "selected_plan_name": pay_info.get("plan_name") or (active_lic.plan_name if active_lic else "Growth Company License"),
            "selected_billing_cycle": pay_info.get("billing_cycle") or (active_lic.billing_cycle if active_lic else "annual"),
            "selected_amount_inr": int(pay_info.get("amount_inr") or 0),
            "selected_validity_days": int(pay_info.get("validity_days") or 365),
            "selected_coupon_code": pay_info.get("coupon_code") or "",
            "selected_discount_inr": int(pay_info.get("discount_inr") or 0),
            "selected_gst_inr": int(pay_info.get("gst_inr") or 0),
            "license_activated": c.id in act_map,
            "license_pending": c.id in pend_map,
            "license_activated_at": act_info.get("activated_at"),
            "active_license_key_masked": masked_key,
            "active_license_key_full": raw_key,
            "active_license_expires_at": active_lic.expires_at.isoformat() if (active_lic and active_lic.expires_at) else None,
            "industry": c.industry,
            "company_size": c.company_size,
            "city": c.city,
            "country": c.country,
            "phone": c.phone,
            "email": c.email,
            "website": c.website,
            "logo_url": c.logo_url,
            "brand_color": c.brand_color,
            "gst_number": c.gst_number,
            "cin_number": c.cin_number,
            "owner_name": owner.full_name if owner else None,
            "owner_email": owner.email if owner else c.email,
            "owner_mobile": owner.mobile if owner else c.phone,
            "verification_status": c.verification_status,
            "verification_notes": c.verification_notes,
            "verified_at": c.verified_at.isoformat() if c.verified_at else None,
            "is_suspended": c.is_suspended,
            "is_enterprise": c.is_enterprise,
            "jobs_count": filter_jobs(db.query(Job).filter_by(company_id=c.id, is_deleted=False), db).count(),
            "members_count": db.query(CompanyMember).filter_by(company_id=c.id).count(),
            "documents_count": db.query(CompanyDocument).filter_by(company_id=c.id).count(),
            "licenses_count": len(lics),
            "active_license_tier": active_lic.tier if active_lic else None,
            "active_license_key": active_lic.license_key if active_lic else None,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        })
    return ok(items)


EMPLOYER_PORTAL_TABS = [
    {"to": "/", "label": "Dashboard", "group": "Overview", "tier": "starter"},
    {"to": "/analytics", "label": "Analytics", "group": "Overview", "tier": "starter"},
    {"to": "/jobs", "label": "Jobs", "group": "Hiring", "tier": "starter"},
    {"to": "/jobs/new", "label": "Create Job", "group": "Hiring", "tier": "starter"},
    {"to": "/applications", "label": "Applications", "group": "Hiring", "tier": "starter"},
    {"to": "/referrals", "label": "Referral Applications", "group": "Hiring", "tier": "growth"},
    {"to": "/pipeline", "label": "Pipeline Board", "group": "ATS Flow", "tier": "starter"},
    {"to": "/candidates", "label": "Candidate Search", "group": "ATS Flow", "tier": "starter"},
    {"to": "/screening", "label": "Screening & Interview", "group": "Evaluate", "tier": "starter"},
    {"to": "/lifecycle-bgv", "label": "Onboarding & Docs", "group": "Evaluate", "tier": "starter"},
    {"to": "/manual-onboard", "label": "Manual Onboard", "group": "Evaluate", "tier": "starter"},
    {"to": "/bgv-control", "label": "BGV Control Tower", "group": "Evaluate", "tier": "growth"},
    {"to": "/offers", "label": "Offers", "group": "Close", "tier": "growth"},
    {"to": "/offer-templates", "label": "Templates", "group": "Close", "tier": "growth"},
    {"to": "/onboarding", "label": "Onboarding", "group": "Close", "tier": "starter"},
    {"to": "/licenses", "label": "Licenses", "group": "Workspace", "tier": "starter"},
    {"to": "/billing", "label": "Billing", "group": "Workspace", "tier": "starter"},
    {"to": "/company", "label": "Company Profile", "group": "Workspace", "tier": "starter"},
    {"to": "/team", "label": "Team Management", "group": "Workspace", "tier": "starter"},
    {"to": "/enterprise-hierarchy", "label": "Global Hierarchy", "group": "Workspace", "tier": "enterprise"},
    {"to": "/department-teams", "label": "Departments & Access", "group": "Workspace", "tier": "enterprise"},
    {"to": "/hrms", "label": "HRMS", "group": "Workspace", "tier": "starter"},
    {"to": "/exits", "label": "Exit Formalities", "group": "Workspace", "tier": "enterprise"},
    {"to": "/it-assets", "label": "IT & Assets", "group": "Workspace", "tier": "growth"},
    {"to": "/facilities", "label": "Admin & Facilities", "group": "Workspace", "tier": "growth"},
    {"to": "/finance", "label": "Finance & Payroll", "group": "Workspace", "tier": "enterprise"},
    {"to": "/integrations", "label": "Integrations", "group": "Workspace", "tier": "growth"},
    {"to": "/broadcast", "label": "Broadcast Hub", "group": "Workspace", "tier": "starter"},
    {"to": "/recruiter-config", "label": "Recruiter Config", "group": "Workspace", "tier": "enterprise"},
    {"to": "/configurations", "label": "Configurations", "group": "Workspace", "tier": "enterprise"},
    {"to": "/settings", "label": "Settings", "group": "Workspace", "tier": "starter"},
]


def _tab_plan_default(tab_tier: str, company_tier: str) -> bool:
    ct = (company_tier or "company_enterprise").lower()
    if ct == "company_starter":
        return tab_tier == "starter"
    if ct == "company_growth":
        return tab_tier in ("starter", "growth")
    return True


def _build_company_tabs_payload(db: Session, company: Company) -> dict:
    active_lic = (
        db.query(License)
        .filter_by(company_id=company.id, license_type="company", status="active")
        .order_by(License.issued_at.desc())
        .first()
    )
    company_tier = (active_lic.tier if active_lic else "company_growth").lower()
    ps = db.query(PlatformSetting).filter_by(key="company_tab_overrides").first()
    all_overrides = (ps.value_json or {}) if ps and isinstance(ps.value_json, dict) else {}
    comp_overrides = all_overrides.get(company.id) if isinstance(all_overrides.get(company.id), dict) else {}

    tabs_out = []
    for t in EMPLOYER_PORTAL_TABS:
        route = t["to"]
        plan_def = _tab_plan_default(t["tier"], company_tier)
        ov = comp_overrides.get(route) if route in comp_overrides else None
        effective = bool(ov) if isinstance(ov, bool) else plan_def
        tabs_out.append({
            "to": route,
            "label": t["label"],
            "group": t["group"],
            "plan_tier": t["tier"],
            "plan_default": plan_def,
            "override": ov,
            "enabled": effective,
        })
    return {
        "company_id": company.id,
        "company_name": company.name,
        "license_tier": company_tier,
        "plan_name": active_lic.plan_name if active_lic else "No Active License",
        "overrides": comp_overrides,
        "tabs": tabs_out,
    }


class CompanyTabsUpdateIn(BaseModel):
    overrides: dict[str, Optional[bool]] = Field(default_factory=dict)


@router.get("/employers/{company_id}/portal-tabs")
def admin_get_company_portal_tabs(
    company_id: str,
    auth: AuthContext = Depends(require_permission("admin:employers")),
    db: Session = Depends(get_db),
):
    company = db.query(Company).filter_by(id=company_id, is_deleted=False).first()
    if not company:
        raise AppError("Company not found", 404, "NOT_FOUND")
    return ok(_build_company_tabs_payload(db, company))


@router.put("/employers/{company_id}/portal-tabs")
def admin_update_company_portal_tabs(
    company_id: str,
    payload: CompanyTabsUpdateIn,
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    from sqlalchemy.orm.attributes import flag_modified

    company = db.query(Company).filter_by(id=company_id, is_deleted=False).first()
    if not company:
        raise AppError("Company not found", 404, "NOT_FOUND")

    valid_routes = {t["to"] for t in EMPLOYER_PORTAL_TABS}
    clean_overrides: dict[str, bool] = {}
    for route, val in (payload.overrides or {}).items():
        if route in valid_routes and isinstance(val, bool):
            clean_overrides[route] = val

    ps = db.query(PlatformSetting).filter_by(key="company_tab_overrides").first()
    all_overrides = dict(ps.value_json or {}) if ps and isinstance(ps.value_json, dict) else {}
    if clean_overrides:
        all_overrides[company.id] = clean_overrides
    else:
        all_overrides.pop(company.id, None)

    if ps:
        ps.value_json = all_overrides
        flag_modified(ps, "value_json")
    else:
        db.add(PlatformSetting(
            key="company_tab_overrides",
            category="licensing",
            value_json=all_overrides,
            description="Per-employer ATS portal tab enable/disable overrides managed by Master Admin",
        ))

    log_audit(db, "admin.company.portal_tabs_updated", "company", company.id, auth=auth, company_id=company.id, new_value={"overrides": clean_overrides})
    db.commit()
    return ok(_build_company_tabs_payload(db, company), f"Portal tab access updated for {company.name}!")


@router.get("/employers/{company_id}")
def admin_company_detail(company_id: str, auth: AuthContext = Depends(require_permission("admin:employers")), db: Session = Depends(get_db)):
    """Complete company profile & full onboarding dossier for Master Super Admin."""
    c = db.query(Company).filter_by(id=company_id, is_deleted=False).first()
    if not c:
        raise AppError("Company not found", 404, "NOT_FOUND")

    owner = db.query(User).filter_by(id=c.owner_user_id).first() if c.owner_user_id else None
    verifier = db.query(User).filter_by(id=c.verified_by_id).first() if c.verified_by_id else None

    hist_rows = (
        db.query(CompanyVerificationHistory)
        .filter_by(company_id=c.id)
        .order_by(CompanyVerificationHistory.created_at.desc())
        .all()
    )
    verification_history = []
    for h in hist_rows:
        actor = db.query(User).filter_by(id=h.actor_user_id).first() if h.actor_user_id else None
        verification_history.append({
            "id": h.id,
            "previous_status": h.previous_status,
            "new_status": h.new_status,
            "reason": h.reason,
            "actor_name": actor.full_name if actor else "System",
            "actor_email": actor.email if actor else None,
            "at": h.created_at.isoformat() if h.created_at else None,
        })

    # Determine onboarding source from initial verification history / audit log
    first_hist = hist_rows[-1] if hist_rows else None
    if first_hist and first_hist.reason and "admin" in first_hist.reason.lower():
        onboarding_source = "Master Admin Onboarding"
    elif first_hist and first_hist.reason and "initial" in first_hist.reason.lower():
        onboarding_source = "Platform Seed / Pre-Onboarded"
    else:
        onboarding_source = "Self-Service Registration"

    # Branches & departments
    branches = [
        {
            "id": b.id, "name": b.name, "city": b.city, "country": b.country,
            "address": b.address, "is_headquarters": b.is_headquarters,
            "created_at": b.created_at.isoformat() if b.created_at else None,
        }
        for b in db.query(CompanyBranch).filter_by(company_id=c.id).order_by(CompanyBranch.is_headquarters.desc()).all()
    ]
    dept_rows = db.query(Department).filter_by(company_id=c.id).all()
    dept_map = {d.id: d.name for d in dept_rows}
    departments = [
        {"id": d.id, "name": d.name, "description": d.description, "created_at": d.created_at.isoformat() if d.created_at else None}
        for d in dept_rows
    ]

    # Members & invitations
    lics_all_for_map = db.query(License).filter_by(company_id=c.id, status="active").all()
    lic_by_uid = {l.user_id: l.license_key for l in lics_all_for_map if l.user_id}
    now_utc = datetime.now(timezone.utc)
    members = []
    for m in db.query(CompanyMember).filter_by(company_id=c.id).order_by(CompanyMember.created_at.asc()).all():
        u = db.query(User).filter_by(id=m.user_id).first()
        sess_rows = db.query(AuthSession).filter(AuthSession.user_id == m.user_id, AuthSession.is_revoked.is_(False)).all()
        active_sess = sum(
            1 for s in sess_rows
            if s.expires_at and (s.expires_at if s.expires_at.tzinfo else s.expires_at.replace(tzinfo=timezone.utc)) > now_utc
        )
        members.append({
            "id": m.id,
            "user_id": m.user_id,
            "full_name": u.full_name if u else "Unknown",
            "email": u.email if u else "",
            "mobile": u.mobile if u else None,
            "title": m.title,
            "department_name": dept_map.get(m.department_id) if m.department_id else None,
            "role_code": m.role_code,
            "is_active": m.is_active,
            "is_suspended": u.is_suspended if u else False,
            "email_verified": u.email_verified if u else False,
            "mfa_enabled": u.mfa_enabled if u else False,
            "license_key": lic_by_uid.get(m.user_id),
            "active_sessions": active_sess,
            "last_login_at": u.last_login_at.isoformat() if (u and u.last_login_at) else None,
            "joined_at": m.created_at.isoformat() if m.created_at else None,
        })
    invitations = [
        {
            "id": i.id, "email": i.email, "role_code": i.role_code, "status": i.status,
            "expires_at": i.expires_at.isoformat() if i.expires_at else None,
            "created_at": i.created_at.isoformat() if i.created_at else None,
        }
        for i in db.query(CompanyInvitation).filter_by(company_id=c.id).order_by(CompanyInvitation.created_at.desc()).all()
    ]

    # Documents
    documents = [
        {
            "id": d.id, "doc_type": d.doc_type, "filename": d.original_filename,
            "status": d.status, "review_note": d.review_note,
            "uploaded_at": d.created_at.isoformat() if d.created_at else None,
        }
        for d in db.query(CompanyDocument).filter_by(company_id=c.id).order_by(CompanyDocument.created_at.desc()).all()
    ]

    # Commercial & licensing
    lics = db.query(License).filter_by(company_id=c.id).order_by(License.created_at.desc()).all()
    licenses = [
        {
            "id": l.id, "license_key": l.license_key, "license_type": l.license_type,
            "tier": l.tier, "plan_name": l.plan_name, "status": l.status,
            "max_recruiter_seats": l.max_recruiter_seats, "max_active_jobs": l.max_active_jobs,
            "max_candidate_views": l.max_candidate_views, "price_inr": l.price_inr,
            "billing_cycle": l.billing_cycle,
            "valid_from": l.valid_from.isoformat() if l.valid_from else None,
            "expires_at": l.expires_at.isoformat() if l.expires_at else None,
            "notes": l.notes,
        }
        for l in lics
    ]
    subs = []
    for s in db.query(Subscription).filter_by(company_id=c.id).order_by(Subscription.created_at.desc()).all():
        pl = db.query(SubscriptionPlan).filter_by(id=s.plan_id).first() if s.plan_id else None
        subs.append({
            "id": s.id, "plan_name": pl.name if pl else "Plan", "status": s.status,
            "billing_cycle": s.billing_cycle, "amount": s.amount, "currency": s.currency,
            "period_end": s.current_period_end.isoformat() if s.current_period_end else None,
        })
    contracts = [
        {
            "id": ec.id, "contract_number": ec.contract_number, "annual_value": ec.annual_value,
            "currency": ec.currency, "sla_tier": ec.sla_tier, "start_date": ec.start_date,
            "end_date": ec.end_date, "status": ec.status, "sso_enabled": ec.sso_enabled,
            "white_label_enabled": ec.white_label_enabled, "api_access_enabled": ec.api_access_enabled,
        }
        for ec in db.query(EnterpriseContract).filter_by(company_id=c.id).all()
    ]
    credits = [
        {"id": cr.id, "credit_type": cr.credit_type, "balance": cr.balance, "total_purchased": cr.total_purchased}
        for cr in db.query(JobPostingCredit).filter_by(company_id=c.id).all()
    ]
    invoices = [
        {
            "id": inv.id, "invoice_number": inv.invoice_number, "description": inv.description,
            "total_amount": inv.total_amount, "currency": inv.currency, "status": inv.status,
            "paid_at": inv.paid_at.isoformat() if inv.paid_at else None,
        }
        for inv in db.query(Invoice).filter_by(company_id=c.id).order_by(Invoice.created_at.desc()).limit(10).all()
    ]

    # Hiring activity
    comp_jobs = db.query(Job).filter_by(company_id=c.id, is_deleted=False).order_by(Job.created_at.desc()).all()
    comp_apps = db.query(Application).filter_by(company_id=c.id).all()
    comp_ivs = db.query(Interview).filter_by(company_id=c.id).count()
    comp_offers = db.query(Offer).filter_by(company_id=c.id).count()
    hires = sum(1 for a in comp_apps if a.current_stage_code == "hired" or a.status == "offer_accepted")

    # Onboarding readiness checklist (real DB signals)
    checklist_items = [
        {"key": "profile_description", "label": "Company description & tagline", "done": bool(c.description and c.tagline)},
        {"key": "logo", "label": "Company logo uploaded/set", "done": bool(c.logo_url)},
        {"key": "website", "label": "Corporate website provided", "done": bool(c.website)},
        {"key": "compliance_ids", "label": "GST or CIN corporate ID", "done": bool(c.gst_number or c.cin_number)},
        {"key": "documents", "label": "Verification documents uploaded", "done": len(documents) > 0},
        {"key": "branch", "label": "Headquarters / office branch added", "done": len(branches) > 0},
        {"key": "department", "label": "At least one department configured", "done": len(departments) > 0},
        {"key": "owner_verified", "label": "Owner email verified", "done": bool(owner and owner.email_verified)},
        {"key": "license", "label": "Active company license assigned", "done": any(l.status == "active" for l in lics)},
    ]
    done_cnt = sum(1 for item in checklist_items if item["done"])
    completion_pct = round((done_cnt / len(checklist_items)) * 100)

    # Scoped audit logs
    audit_rows = (
        db.query(AuditLog)
        .filter_by(company_id=c.id)
        .order_by(AuditLog.created_at.desc())
        .limit(20)
        .all()
    )
    audit_logs = [
        {
            "id": al.id, "action": al.action, "resource_type": al.resource_type,
            "actor_role": al.actor_role, "outcome": al.outcome, "new_value": al.new_value,
            "at": al.created_at.isoformat() if al.created_at else None,
        }
        for al in audit_rows
    ]

    return ok({
        "company": {
            "id": c.id, "company_code": c.company_code, "name": c.name, "slug": c.slug,
            "ats_url": f"http://127.0.0.1:5194/c/{c.slug}",
            "hrms_url": f"http://127.0.0.1:5196/c/{c.slug}",
            "industry": c.industry, "company_size": c.company_size, "founded_year": c.founded_year,
            "website": c.website, "email": c.email, "phone": c.phone,
            "logo_url": c.logo_url, "cover_url": c.cover_url, "brand_color": c.brand_color or "#0095EB",
            "tagline": c.tagline, "description": c.description, "culture": c.culture,
            "benefits": c.benefits or [], "social_links": c.social_links or {},
            "country": c.country, "city": c.city, "address": c.address,
            "gst_number": c.gst_number, "cin_number": c.cin_number,
            "verification_status": c.verification_status, "verification_notes": c.verification_notes,
            "verified_at": c.verified_at.isoformat() if c.verified_at else None,
            "verified_by": {"name": verifier.full_name, "email": verifier.email} if verifier else None,
            "is_suspended": c.is_suspended, "is_enterprise": c.is_enterprise,
            "rating_avg": c.rating_avg, "review_count": c.review_count,
            "created_at": c.created_at.isoformat() if c.created_at else None,
            "updated_at": c.updated_at.isoformat() if c.updated_at else None,
        },
        "onboarding": {
            "source": onboarding_source,
            "registered_at": c.created_at.isoformat() if c.created_at else None,
            "completion_pct": completion_pct,
            "checklist": checklist_items,
            "completed_count": done_cnt,
            "total_count": len(checklist_items),
        },
        "owner": {
            "id": owner.id, "full_name": owner.full_name, "email": owner.email,
            "mobile": owner.mobile, "email_verified": owner.email_verified,
            "mobile_verified": owner.mobile_verified, "mfa_enabled": owner.mfa_enabled,
            "is_active": owner.is_active, "is_suspended": owner.is_suspended,
            "terms_accepted_at": owner.terms_accepted_at.isoformat() if owner.terms_accepted_at else None,
            "privacy_accepted_at": owner.privacy_accepted_at.isoformat() if owner.privacy_accepted_at else None,
            "last_login_at": owner.last_login_at.isoformat() if owner.last_login_at else None,
            "created_at": owner.created_at.isoformat() if owner.created_at else None,
        } if owner else None,
        "branches": branches,
        "departments": departments,
        "members": members,
        "invitations": invitations,
        "documents": documents,
        "verification_history": verification_history,
        "licenses": licenses,
        "subscriptions": subs,
        "enterprise_contracts": contracts,
        "credits": credits,
        "invoices": invoices,
        "stats": {
            "total_jobs": len(comp_jobs),
            "published_jobs": sum(1 for j in comp_jobs if j.status == "published"),
            "pending_jobs": sum(1 for j in comp_jobs if j.status == "pending_approval"),
            "draft_jobs": sum(1 for j in comp_jobs if j.status == "draft"),
            "total_applications": len(comp_apps),
            "shortlisted": sum(1 for a in comp_apps if a.status in ("shortlisted", "interview_scheduled", "selected", "offer_released")),
            "interviews": comp_ivs,
            "offers_released": comp_offers,
            "hires": hires,
        },
        "jobs": [
            {
                "id": j.id, "reference_id": j.reference_id, "title": j.title,
                "city": j.city, "work_mode": j.work_mode, "status": j.status,
                "is_featured": j.is_featured, "views_count": j.views_count,
                "applications_count": j.applications_count,
                "created_at": j.created_at.isoformat() if j.created_at else None,
            }
            for j in comp_jobs[:15]
        ],
        "audit_logs": audit_logs,
        "employer_login_url": _employer_login_url(c.slug),
        "department_access": __import__("app.employers.department_access", fromlist=["build_company_dept_access"]).build_company_dept_access(db, c.id),
        "hrms": __import__("app.employers.hrms", fromlist=["build_company_hrms"]).build_company_hrms(db, c.id),
        "enterprise_hierarchy": __import__("app.employers.enterprise_hierarchy", fromlist=["build_enterprise_hierarchy"]).build_enterprise_hierarchy(db, c.id),
    })


@router.patch("/employers/{company_id}/suspend")
def admin_suspend_company(company_id: str, payload: SuspendIn, auth: AuthContext = Depends(require_master_super_admin), db: Session = Depends(get_db)):
    c = db.query(Company).filter_by(id=company_id).first()
    if not c:
        raise AppError("Company not found", 404, "NOT_FOUND")
    c.is_suspended = payload.suspended
    log_audit(
        db, "admin.company.suspended" if payload.suspended else "admin.company.reactivated",
        "company", c.id, auth=auth, company_id=c.id, new_value={"suspended": payload.suspended, "reason": payload.reason},
    )
    db.commit()
    return ok({"id": c.id, "is_suspended": c.is_suspended}, f"{c.name} {'suspended' if payload.suspended else 'reactivated'}")


@router.post("/employers/{company_id}/revoke")
def admin_revoke_company(
    company_id: str,
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    """MASTER Super Admin: Revoke company verification & suspend all active licenses."""
    from app.models import CompanyVerificationHistory
    c = db.query(Company).filter_by(id=company_id, is_deleted=False).first()
    if not c:
        raise AppError("Company not found", 404, "NOT_FOUND")
    prev_status = c.verification_status
    c.verification_status = "revoked"
    c.is_suspended = True
    revoked_lics = (
        db.query(License)
        .filter(License.company_id == c.id, License.status.in_(["active", "pending"]))
        .update({"status": "revoked"}, synchronize_session=False)
    )
    # Revoke active sessions of company members
    member_uids = [m.user_id for m in db.query(CompanyMember).filter_by(company_id=c.id).all()]
    revoked_sessions = 0
    if member_uids:
        revoked_sessions = (
            db.query(AuthSession)
            .filter(AuthSession.user_id.in_(member_uids), AuthSession.is_revoked.is_(False))
            .update({"is_revoked": True}, synchronize_session=False)
        )
    db.add(CompanyVerificationHistory(
        company_id=c.id,
        previous_status=prev_status,
        new_status="revoked",
        actor_user_id=auth.user.id,
        reason="Verification & licenses revoked by Master Super Admin",
    ))
    log_audit(
        db, "admin.company.revoked", "company", c.id, auth=auth, company_id=c.id,
        previous_value={"verification_status": prev_status},
        new_value={"verification_status": "revoked", "licenses_revoked": revoked_lics, "sessions_revoked": revoked_sessions},
    )
    db.commit()
    return ok(
        {"id": c.id, "verification_status": "revoked", "licenses_revoked": revoked_lics, "sessions_revoked": revoked_sessions},
        f"{c.name} revoked ({revoked_lics} license(s) & {revoked_sessions} session(s) invalidated).",
    )


@router.delete("/employers/{company_id}")
def admin_delete_company(
    company_id: str,
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    """MASTER Super Admin: Soft-delete company, revoke licenses & invalidate member sessions."""
    c = db.query(Company).filter_by(id=company_id, is_deleted=False).first()
    if not c:
        raise AppError("Company not found", 404, "NOT_FOUND")
    c.is_deleted = True
    c.is_suspended = True
    revoked_lics = (
        db.query(License)
        .filter(License.company_id == c.id, License.status.in_(["active", "pending", "suspended"]))
        .update({"status": "revoked"}, synchronize_session=False)
    )
    member_uids = [m.user_id for m in db.query(CompanyMember).filter_by(company_id=c.id).all()]
    revoked_sessions = 0
    if member_uids:
        revoked_sessions = (
            db.query(AuthSession)
            .filter(AuthSession.user_id.in_(member_uids), AuthSession.is_revoked.is_(False))
            .update({"is_revoked": True}, synchronize_session=False)
        )
        # Release emails of users who only belonged to this deleted company so they can be re-onboarded
        for uid in set(member_uids):
            other_active = (
                db.query(CompanyMember)
                .join(Company, Company.id == CompanyMember.company_id)
                .filter(CompanyMember.user_id == uid, Company.id != c.id, Company.is_deleted.is_(False))
                .first()
            )
            if not other_active:
                u_obj = db.query(User).filter_by(id=uid).first()
                if u_obj and u_obj.user_type != "admin":
                    u_obj.is_deleted = True
                    u_obj.is_active = False
                    u_obj.mobile = None
                    if not u_obj.email.startswith("deleted+"):
                        u_obj.email = f"deleted+{u_obj.id[:8]}+{u_obj.email}"[:190]

    # Release slug & company_code so the same company can be re-onboarded cleanly
    suffix = c.id[:6]
    if c.slug and f"-del-{suffix}" not in c.slug:
        c.slug = f"{c.slug[:80]}-del-{suffix}"
    if c.company_code and f"D{suffix[:3]}" not in c.company_code:
        c.company_code = f"{c.company_code[:6]}D{suffix[:3].upper()}"

    # Clear payment/license pending/activated maps for deleted company
    from sqlalchemy.orm.attributes import flag_modified
    for pkey in ("company_onboarding_payments", "company_license_pending", "company_license_activated"):
        ps = db.query(PlatformSetting).filter_by(key=pkey).first()
        if ps and isinstance(ps.value_json, dict) and c.id in ps.value_json:
            mp = dict(ps.value_json)
            mp.pop(c.id, None)
            ps.value_json = mp
            flag_modified(ps, "value_json")
    log_audit(
        db, "admin.company.deleted", "company", c.id, auth=auth, company_id=c.id,
        new_value={"name": c.name, "licenses_revoked": revoked_lics, "sessions_revoked": revoked_sessions},
    )
    db.commit()
    return ok({"id": c.id, "deleted": True}, f"{c.name} removed from active directory.")


# ── Company-wise Login Credentials Console (MASTER Super Admin only) ──

class GeneratePasswordIn(BaseModel):
    user_id: str
    length: int = 14
    custom_password: Optional[str] = None
    revoke_sessions: bool = True
    notify: bool = False


class ResendCredentialsIn(BaseModel):
    user_id: str


class RevokeCompanySessionsIn(BaseModel):
    user_id: Optional[str] = None


class CompanyUserStatusIn(BaseModel):
    user_id: str
    is_suspended: bool


def _generate_strong_password(length: int = 14) -> str:
    n = max(10, min(length, 32))
    upper = string.ascii_uppercase.replace("O", "").replace("I", "")
    lower = string.ascii_lowercase.replace("l", "")
    digits = "23456789"
    special = "!@#$%&*"
    pool = upper + lower + digits + special
    chars = [
        secrets.choice(upper),
        secrets.choice(lower),
        secrets.choice(digits),
        secrets.choice(special),
    ] + [secrets.choice(pool) for _ in range(n - 4)]
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)


def _get_company_member_user(db: Session, company_id: str, user_id: str) -> tuple[Company, CompanyMember, User]:
    company = db.query(Company).filter_by(id=company_id).first()
    if not company:
        raise AppError("Company not found", 404, "NOT_FOUND")
    member = db.query(CompanyMember).filter_by(company_id=company_id, user_id=user_id).first()
    if not member:
        raise AppError("User does not belong to this company", 404, "MEMBER_NOT_FOUND")
    user = db.query(User).filter_by(id=user_id).first()
    if not user:
        raise AppError("User account not found", 404, "USER_NOT_FOUND")
    return company, member, user


def _employer_login_url(slug: str | None = None) -> str:
    if slug:
        return f"http://127.0.0.1:5194/c/{slug}"
    origins = settings.cors_origins_list
    for o in origins:
        if "5194" in o:
            return f"{o.rstrip('/')}/login"
    return "http://127.0.0.1:5194/login"


@router.get("/employers/{company_id}/credentials")
def admin_get_company_credentials(
    company_id: str,
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    company = db.query(Company).filter_by(id=company_id).first()
    if not company:
        raise AppError("Company not found", 404, "NOT_FOUND")
    members = db.query(CompanyMember).filter_by(company_id=company_id).all()
    now = datetime.now(timezone.utc)
    accounts = []
    for m in members:
        u = db.query(User).filter_by(id=m.user_id).first()
        if not u:
            continue
        active_sessions = (
            db.query(AuthSession)
            .filter(
                AuthSession.user_id == u.id,
                AuthSession.is_revoked.is_(False),
            )
            .all()
        )
        valid_sessions = sum(
            1
            for s in active_sessions
            if s.expires_at and (s.expires_at if s.expires_at.tzinfo else s.expires_at.replace(tzinfo=timezone.utc)) > now
        )
        last_login = (
            db.query(LoginHistory)
            .filter(LoginHistory.user_id == u.id, LoginHistory.success.is_(True))
            .order_by(LoginHistory.created_at.desc())
            .first()
        )
        mfa_enabled = (
            db.query(MFAMethod)
            .filter(MFAMethod.user_id == u.id, MFAMethod.is_verified.is_(True))
            .first()
            is not None
        )
        accounts.append({
            "user_id": u.id,
            "member_id": m.id,
            "full_name": u.full_name,
            "email": u.email,
            "mobile": u.mobile,
            "role_code": m.role_code,
            "title": m.title,
            "is_active": m.is_active and u.is_active,
            "is_suspended": u.is_suspended,
            "email_verified": u.email_verified,
            "mfa_enabled": mfa_enabled,
            "active_sessions": valid_sessions,
            "last_login_at": last_login.created_at.isoformat() if last_login and last_login.created_at else None,
            "created_at": u.created_at.isoformat() if u.created_at else None,
        })

    # Owner first, then active, then alphabetical
    accounts.sort(key=lambda a: (0 if a["role_code"] == ROLE_EMPLOYER_OWNER else 1, a["is_suspended"], (a["full_name"] or "").lower()))

    return ok({
        "company": {
            "id": company.id,
            "name": company.name,
            "company_code": company.company_code,
            "slug": company.slug,
            "ats_url": f"http://127.0.0.1:5194/c/{company.slug}",
            "hrms_url": f"http://127.0.0.1:5196/c/{company.slug}",
            "logo_url": company.logo_url,
            "brand_color": company.brand_color,
        },
        "employer_login_url": _employer_login_url(company.slug),
        "smtp_configured": settings.is_smtp_configured,
        "accounts": accounts,
    })


@router.post("/employers/{company_id}/credentials/generate-password")
def admin_generate_company_password(
    company_id: str,
    payload: GeneratePasswordIn,
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    company, member, user = _get_company_member_user(db, company_id, payload.user_id)
    if payload.custom_password is not None and payload.custom_password.strip():
        new_pw = payload.custom_password.strip()
        if len(new_pw) < 8:
            raise AppError("Custom password must be at least 8 characters.", 400, "WEAK_PASSWORD")
        mode = "custom"
    else:
        new_pw = _generate_strong_password(payload.length)
        mode = "generated"

    user.password_hash = hash_password(new_pw)
    user.email_verified = True

    sessions_revoked = 0
    if payload.revoke_sessions:
        active = (
            db.query(AuthSession)
            .filter(AuthSession.user_id == user.id, AuthSession.is_revoked.is_(False))
            .all()
        )
        for s in active:
            s.is_revoked = True
            sessions_revoked += 1

    notification_note = "No notification sent"
    if payload.notify:
        notify_user(
            db,
            user_id=user.id,
            event_type="security.password_reset_by_admin",
            title="Employer ATS Password Updated",
            body=f"Your HireSphere Employer ATS password for {company.name} was reset by the platform administrator. Contact support if you did not request this.",
            action_url="/settings",
            send_email=settings.is_smtp_configured,
            recipient_email=user.email,
        )
        notification_note = (
            "Email notification dispatched via SMTP"
            if settings.is_smtp_configured
            else "In-app alert created (SMTP not configured — share password securely)"
        )

    # Never store plaintext passwords in audit logs!
    log_audit(
        db,
        "admin.company.credentials.password_reset",
        "user",
        user.id,
        auth=auth,
        company_id=company.id,
        new_value={
            "mode": mode,
            "target_email": user.email,
            "sessions_revoked": sessions_revoked,
            "notified": payload.notify,
        },
    )
    db.commit()

    return ok(
        {
            "user_id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "temporary_password": new_pw,
            "mode": mode,
            "sessions_revoked": sessions_revoked,
            "smtp_configured": settings.is_smtp_configured,
            "notification_note": notification_note,
        },
        f"New {'custom ' if mode == 'custom' else 'temporary '}password set for {user.email}.",
    )


@router.post("/employers/{company_id}/credentials/resend")
def admin_resend_company_credentials(
    company_id: str,
    payload: ResendCredentialsIn,
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    company, _, user = _get_company_member_user(db, company_id, payload.user_id)
    now = datetime.now(timezone.utc)
    raw_token = generate_secure_token(32)
    vt = VerificationToken(
        user_id=user.id,
        purpose="password_reset",
        token_hash=hash_token(raw_token),
        expires_at=now + timedelta(hours=24),
    )
    db.add(vt)
    notify_user(
        db,
        user_id=user.id,
        event_type="security.password_reset_link",
        title="Password Reset Requested",
        body=f"A 24-hour password reset token was issued for your {company.name} Employer ATS account ({user.email}).",
        action_url="/reset-password",
        send_email=settings.is_smtp_configured,
        recipient_email=user.email,
    )
    log_audit(
        db,
        "admin.company.credentials.resend_reset",
        "user",
        user.id,
        auth=auth,
        company_id=company.id,
        new_value={"target_email": user.email, "smtp_configured": settings.is_smtp_configured, "expires_hours": 24},
    )
    db.commit()

    msg = (
        f"Password reset email sent to {user.email} (valid 24h)."
        if settings.is_smtp_configured
        else f"24h reset token & in-app alert created for {user.email}. Configure SMTP_HOST to send live emails."
    )
    return ok(
        {
            "user_id": user.id,
            "email": user.email,
            "expires_at": vt.expires_at.isoformat(),
            "smtp_configured": settings.is_smtp_configured,
        },
        msg,
    )


@router.post("/employers/{company_id}/credentials/revoke-sessions")
def admin_revoke_company_sessions(
    company_id: str,
    payload: RevokeCompanySessionsIn,
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    company = db.query(Company).filter_by(id=company_id).first()
    if not company:
        raise AppError("Company not found", 404, "NOT_FOUND")
    if payload.user_id:
        _, _, u = _get_company_member_user(db, company_id, payload.user_id)
        target_ids = [u.id]
        scope = u.email
    else:
        target_ids = [m.user_id for m in db.query(CompanyMember).filter_by(company_id=company_id).all()]
        scope = f"all {len(target_ids)} company account(s)"

    revoked = 0
    if target_ids:
        active = (
            db.query(AuthSession)
            .filter(AuthSession.user_id.in_(target_ids), AuthSession.is_revoked.is_(False))
            .all()
        )
        for s in active:
            s.is_revoked = True
            revoked += 1

    log_audit(
        db,
        "admin.company.credentials.sessions_revoked",
        "company",
        company.id,
        auth=auth,
        company_id=company.id,
        new_value={"target_user_id": payload.user_id, "sessions_revoked": revoked},
    )
    db.commit()
    return ok({"sessions_revoked": revoked}, f"Revoked {revoked} active session(s) for {scope}.")


@router.patch("/employers/{company_id}/credentials/user-status")
def admin_toggle_company_user_status(
    company_id: str,
    payload: CompanyUserStatusIn,
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    company, _, user = _get_company_member_user(db, company_id, payload.user_id)
    user.is_suspended = payload.is_suspended
    revoked = 0
    if payload.is_suspended:
        active = (
            db.query(AuthSession)
            .filter(AuthSession.user_id == user.id, AuthSession.is_revoked.is_(False))
            .all()
        )
        for s in active:
            s.is_revoked = True
            revoked += 1

    log_audit(
        db,
        "admin.company.credentials.user_suspended" if payload.is_suspended else "admin.company.credentials.user_reactivated",
        "user",
        user.id,
        auth=auth,
        company_id=company.id,
        new_value={"target_email": user.email, "is_suspended": payload.is_suspended, "sessions_revoked": revoked},
    )
    db.commit()
    return ok(
        {"user_id": user.id, "is_suspended": user.is_suspended, "sessions_revoked": revoked},
        f"{user.email} {'suspended & logged out' if payload.is_suspended else 'reactivated'}.",
    )


@router.post("/employers/onboard", status_code=201)
def admin_onboard_company(
    payload: OnboardCompanyIn,
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    """Master Super Admin one-step company + owner + optional license onboarding."""
    from datetime import timedelta
    email = payload.owner_email.strip().lower()
    existing_owner = db.query(User).filter_by(email=email).first()
    if existing_owner:
        active_company_member = (
            db.query(CompanyMember)
            .join(Company, Company.id == CompanyMember.company_id)
            .filter(CompanyMember.user_id == existing_owner.id, Company.is_deleted.is_(False))
            .first()
        )
        if existing_owner.is_deleted or (existing_owner.user_type == "employer" and not active_company_member):
            existing_owner.is_deleted = True
            existing_owner.is_active = False
            existing_owner.mobile = None
            if not existing_owner.email.startswith("deleted+"):
                existing_owner.email = f"deleted+{existing_owner.id[:8]}+{existing_owner.email}"[:190]
            db.flush()
        else:
            raise AppError("An account with this owner email already exists", 409, "EMAIL_EXISTS")

    # Also release stale deleted owner mobile numbers so re-onboarding works with the same mobile
    if payload.owner_mobile and payload.owner_mobile.strip():
        mob_clean = payload.owner_mobile.strip()
        existing_mob = db.query(User).filter_by(mobile=mob_clean).first()
        if existing_mob:
            active_mob_member = (
                db.query(CompanyMember)
                .join(Company, Company.id == CompanyMember.company_id)
                .filter(CompanyMember.user_id == existing_mob.id, Company.is_deleted.is_(False))
                .first()
            )
            if existing_mob.is_deleted or (existing_mob.user_type == "employer" and not active_mob_member):
                existing_mob.mobile = None
                db.flush()
            # Multiple employer accounts may share the same mobile number.
    if len(payload.owner_password) < 8:
        raise AppError("Owner password must be at least 8 characters", 400, "WEAK_PASSWORD")

    now = datetime.now(timezone.utc)
    owner = User(
        email=email,
        mobile=payload.owner_mobile or None,
        full_name=payload.owner_full_name.strip(),
        password_hash=hash_password(payload.owner_password),
        user_type="employer",
        email_verified=True,
        terms_accepted_at=now,
        privacy_accepted_at=now,
    )
    db.add(owner)
    db.flush()

    import re
    requested_code = (payload.company_code or "").strip().upper()
    if requested_code:
        if not re.fullmatch(r"[A-Z]{3}\d+", requested_code):
            raise AppError("Company code must be 3 uppercase letters followed by a number (e.g. KAL1, ACN2).", 400, "INVALID_COMPANY_CODE")
        if db.query(Company).filter_by(company_code=requested_code).first():
            raise AppError(f"Company code '{requested_code}' is already assigned to another company.", 409, "COMPANY_CODE_EXISTS")
        final_company_code = requested_code
    else:
        final_company_code = generate_unique_company_code(db, payload.company_name)

    base_slug = re.sub(r"[^a-z0-9]+", "-", (payload.company_name or "company").lower()).strip("-")[:64] or "company"
    clean_slug = base_slug
    idx_slug = 2
    while db.query(Company).filter_by(slug=clean_slug).first() is not None:
        clean_slug = f"{base_slug}-{idx_slug}"
        idx_slug += 1
    company = Company(
        name=payload.company_name.strip(),
        slug=clean_slug,
        company_code=final_company_code,
        owner_user_id=owner.id,
        industry=payload.industry,
        company_size=payload.company_size,
        founded_year=payload.founded_year,
        city=payload.city,
        country=payload.country,
        address=payload.address or None,
        phone=payload.phone or payload.owner_mobile or None,
        website=payload.website or None,
        tagline=payload.tagline or None,
        description=payload.description or None,
        culture=payload.culture or None,
        benefits=payload.benefits or [],
        social_links=payload.social_links or {},
        logo_url=payload.logo_url or None,
        brand_color=payload.brand_color or "#0095EB",
        email=email,
        gst_number=payload.gst_number or None,
        cin_number=payload.cin_number or None,
        verification_status="verified" if payload.verify_immediately else "pending",
        verification_notes=payload.verification_notes or None,
        verified_at=now if payload.verify_immediately else None,
        verified_by_id=auth.user.id if payload.verify_immediately else None,
        is_enterprise=(payload.license_tier == "company_enterprise"),
    )
    db.add(company)
    db.flush()

    if payload.city or payload.address:
        db.add(CompanyBranch(
            company_id=company.id,
            name=(payload.branch_name or f"{payload.city or 'Headquarters'} HQ").strip(),
            city=payload.city or "Bengaluru",
            country=payload.country or "India",
            address=payload.address or None,
            is_headquarters=True,
        ))
    for dname in [d.strip() for d in (payload.initial_departments or []) if d and d.strip()]:
        db.add(Department(company_id=company.id, name=dname))

    role = db.query(Role).filter_by(code=ROLE_EMPLOYER_OWNER).first()
    if role:
        db.add(UserRole(user_id=owner.id, role_id=role.id, company_id=company.id, assigned_by_id=auth.user.id))
    db.add(CompanyMember(company_id=company.id, user_id=owner.id, title="Company Owner", role_code=ROLE_EMPLOYER_OWNER))
    db.add(CompanyVerificationHistory(
        company_id=company.id, previous_status=None, new_status=company.verification_status,
        actor_user_id=auth.user.id, reason="Onboarded directly by Master Super Admin",
    ))
    for code, name, color, order, mapped in DEFAULT_ATS_STAGES:
        db.add(RecruitmentStage(
            company_id=company.id, code=code, name=name, color=color, sort_order=order,
            mapped_candidate_status=mapped, is_terminal=code in ("hired", "rejected"),
        ))
    db.add(ConsentRecord(user_id=owner.id, consent_type="terms", version="1.0", granted=True))

    # Enforce Payment-First Gate: NO license issued & company stays pending until Master Admin confirms payment
    company.verification_status = "pending"
    company.verified_at = None
    company.verified_by_id = None

    from app.licensing.router import resolve_plan_price
    plan_tier = payload.license_tier or "company_growth"
    billing_cycle = (getattr(payload, "billing_cycle", "annual") or "annual").strip().lower()
    if billing_cycle not in ("monthly", "quarterly", "half_yearly", "annual"):
        billing_cycle = "annual"
    plan_label, default_amount, default_days = resolve_plan_price(db, plan_tier, billing_cycle)

    ps_pay = db.query(PlatformSetting).filter_by(key="company_onboarding_payments").first()
    pay_map = dict(ps_pay.value_json or {}) if ps_pay and isinstance(ps_pay.value_json, dict) else {}
    pay_map[company.id] = {
        "status": "awaiting_payment",
        "tier": plan_tier,
        "billing_cycle": billing_cycle,
        "plan_name": plan_label,
        "amount_inr": default_amount,
        "validity_days": default_days,
        "payment_reference": "",
        "confirmed_at": None,
        "confirmed_by": "",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    from sqlalchemy.orm.attributes import flag_modified
    if ps_pay:
        ps_pay.value_json = pay_map
        flag_modified(ps_pay, "value_json")
    else:
        db.add(PlatformSetting(
            key="company_onboarding_payments",
            category="billing",
            value_json=pay_map,
            description="Employer onboarding payment confirmation gate before license generation",
        ))

    license_key = None
    log_audit(db, "admin.company.onboarded_awaiting_payment", "company", company.id, auth=auth, company_id=company.id, new_value={"company": company.name, "owner_email": email, "payment_status": "awaiting_payment"})
    db.commit()
    return ok({
        "company_id": company.id,
        "company_code": company.company_code,
        "company_name": company.name,
        "slug": company.slug,
        "ats_url": f"http://127.0.0.1:5194/c/{company.slug}",
        "hrms_url": f"http://127.0.0.1:5196/c/{company.slug}",
        "owner_email": owner.email,
        "verification_status": company.verification_status,
        "payment_status": "awaiting_payment",
        "license_key": None,
    }, f"{company.name} onboarded! Confirm payment in Employers Queue to generate the License Key and send the Welcome & Tutorials email.")


class ConfirmPaymentIssueLicenseIn(BaseModel):
    payment_reference: str = Field(..., min_length=3, max_length=120)
    amount_inr: int = Field(default=59999, ge=0)
    tier: str = Field(default="company_growth")
    plan_name: str = Field(default="Growth Company License")
    validity_days: int = Field(default=365, ge=30, le=1825)
    max_recruiter_seats: int = Field(default=10, ge=-1)
    max_active_jobs: int = Field(default=30, ge=-1)


class SendOnboardingLinkIn(BaseModel):
    client_email: EmailStr
    company_name: Optional[str] = Field(default="", max_length=160)
    contact_name: Optional[str] = Field(default="", max_length=120)
    note: Optional[str] = Field(default="", max_length=500)


@router.get("/employers/onboarding-links")
def admin_list_onboarding_links(
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    ps = db.query(PlatformSetting).filter_by(key="employer_onboarding_invites").first()
    inv_map = (ps.value_json or {}) if ps and isinstance(ps.value_json, dict) else {}
    rows = sorted(inv_map.values(), key=lambda x: x.get("created_at") or "", reverse=True)
    return ok(rows)


@router.post("/employers/send-onboarding-link")
def admin_send_onboarding_link(
    payload: SendOnboardingLinkIn,
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    from sqlalchemy.orm.attributes import flag_modified
    import secrets
    token = secrets.token_urlsafe(18)
    invite_url = f"http://127.0.0.1:5194/onboard/{token}"
    now_iso = datetime.now(timezone.utc).isoformat()
    clean_email = payload.client_email.strip().lower()
    comp_name = (payload.company_name or "").strip()
    contact = (payload.contact_name or "").strip()

    ps = db.query(PlatformSetting).filter_by(key="employer_onboarding_invites").first()
    inv_map = dict(ps.value_json or {}) if ps and isinstance(ps.value_json, dict) else {}
    record = {
        "token": token,
        "invite_url": invite_url,
        "client_email": clean_email,
        "company_name": comp_name,
        "contact_name": contact,
        "note": (payload.note or "").strip(),
        "status": "pending",
        "sent_by": auth.user.full_name or auth.user.email,
        "created_at": now_iso,
        "submitted_at": None,
    }
    inv_map[token] = record
    if ps:
        ps.value_json = inv_map
        flag_modified(ps, "value_json")
    else:
        db.add(PlatformSetting(
            key="employer_onboarding_invites",
            category="onboarding",
            value_json=inv_map,
            description="Master Admin generated client employer onboarding invite links",
        ))

    subject = f"Complete Your Company Onboarding on HireSphere{' — ' + comp_name if comp_name else ''}"
    body = (
        f"Hello {contact or 'Partner'},\n\n"
        f"You are invited to onboard{(' ' + comp_name) if comp_name else ' your organization'} onto HireSphere Enterprise ATS & HRMS.\n\n"
        f"Please complete your company details, owner account setup, and plan selection using this link:\n"
        f"{invite_url}\n\n"
        f"{('Note: ' + payload.note.strip() + chr(10) + chr(10)) if (payload.note or '').strip() else ''}"
        f"Once our team confirms your payment, we will issue your License Key and send your dedicated ATS & HRMS login URLs with full module tutorials.\n\n"
        f"Regards,\nHireSphere Onboarding Team"
    )
    email_sent = False
    try:
        from app.services.email_service import send_email
        email_sent = bool(send_email(clean_email, subject, body))
    except Exception:
        email_sent = False

    log_audit(db, "admin.employer.onboarding_link_sent", "platform_setting", token, auth=auth, new_value={"client_email": clean_email, "company_name": comp_name, "invite_url": invite_url, "email_sent": email_sent})
    db.commit()
    return ok({**record, "email_sent": email_sent}, f"Onboarding link generated for {clean_email}!")


@router.post("/employers/{company_id}/confirm-payment-and-issue-license")
def admin_confirm_payment_and_issue_license(
    company_id: str,
    payload: ConfirmPaymentIssueLicenseIn,
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    """Master Admin confirms payment received -> generates License Key -> sends full Welcome & Module Tutorials email."""
    import secrets
    from sqlalchemy.orm.attributes import flag_modified
    from app.core.deps import notify_user

    company = db.query(Company).filter_by(id=company_id).first()
    if not company:
        raise AppError("Company not found", 404, "NOT_FOUND")
    owner = db.query(User).filter_by(id=company.owner_user_id).first() if company.owner_user_id else None
    if not owner:
        raise AppError("Company owner account not found", 404, "OWNER_NOT_FOUND")

    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()

    # Resolve live seat/job limits from pricing catalog
    from app.licensing.router import get_pricing_catalog
    catalog = get_pricing_catalog(db)
    tier_cfg = next((t for t in catalog if t.get("id") == payload.tier), None)
    seats_limit = int(tier_cfg.get("seats", payload.max_recruiter_seats)) if tier_cfg else payload.max_recruiter_seats
    jobs_limit = int(tier_cfg.get("jobs", payload.max_active_jobs)) if tier_cfg else payload.max_active_jobs
    plan_label = str(tier_cfg.get("plan_name") or payload.plan_name) if tier_cfg else payload.plan_name

    # Read existing payment/upgrade state
    ps_pay = db.query(PlatformSetting).filter_by(key="company_onboarding_payments").first()
    pay_map = dict(ps_pay.value_json or {}) if ps_pay and isinstance(ps_pay.value_json, dict) else {}
    existing_pay = dict(pay_map.get(company.id) or {})
    billing_cycle = str(existing_pay.get("billing_cycle") or "annual")

    active_existing = (
        db.query(License)
        .filter(
            License.company_id == company.id,
            License.license_type == "company",
            License.status == "active",
        )
        .order_by(License.issued_at.desc())
        .first()
    )
    is_upgrade_approval = bool(
        active_existing
        and (
            existing_pay.get("status") == "awaiting_upgrade_payment"
            or existing_pay.get("request_type") == "upgrade"
        )
    )

    ats_url = f"http://127.0.0.1:5194/c/{company.slug}"
    hrms_url = f"http://127.0.0.1:5196/c/{company.slug}"

    if is_upgrade_approval and active_existing:
        prev_tier = active_existing.tier
        prev_plan_name = active_existing.plan_name
        active_existing.tier = payload.tier
        active_existing.plan_name = plan_label
        active_existing.billing_cycle = billing_cycle
        active_existing.max_recruiter_seats = seats_limit
        active_existing.max_active_jobs = jobs_limit
        active_existing.max_candidate_views = -1 if payload.tier == "company_enterprise" else 1500
        active_existing.price_inr = payload.amount_inr
        active_existing.expires_at = now + timedelta(days=payload.validity_days)
        active_existing.notes = f"Upgraded from {prev_plan_name} after payment approval (Ref: {payload.payment_reference.strip()})"
        license_key = active_existing.license_key

        db.add(LicenseAuditEvent(
            license_id=active_existing.id,
            event_type="plan_upgraded",
            actor_user_id=auth.user.id,
            details={
                "previous_tier": prev_tier,
                "previous_plan_name": prev_plan_name,
                "new_tier": payload.tier,
                "new_plan_name": plan_label,
                "billing_cycle": billing_cycle,
                "payment_reference": payload.payment_reference.strip(),
                "amount_inr": payload.amount_inr,
            },
        ))

        company.verification_status = "verified"
        if not company.verified_at:
            company.verified_at = now
            company.verified_by_id = auth.user.id

        pay_map[company.id] = {
            **existing_pay,
            "status": "confirmed",
            "request_type": "upgrade",
            "previous_tier": prev_tier,
            "previous_plan_name": prev_plan_name,
            "tier": payload.tier,
            "plan_name": plan_label,
            "billing_cycle": billing_cycle,
            "amount_inr": payload.amount_inr,
            "validity_days": payload.validity_days,
            "payment_reference": payload.payment_reference.strip(),
            "confirmed_at": now_iso,
            "confirmed_by": auth.user.full_name,
            "approved_at": now_iso,
            "approved_by": auth.user.full_name,
            "license_key": license_key,
            "rejection_reason": "",
        }
        if ps_pay:
            ps_pay.value_json = pay_map
            flag_modified(ps_pay, "value_json")
        else:
            db.add(PlatformSetting(key="company_onboarding_payments", category="billing", value_json=pay_map, description="Employer onboarding & upgrade payment confirmation gate"))

        upgrade_body = (
            f"Great news, {company.name}!\n\n"
            f"Your plan upgrade payment (Ref: {payload.payment_reference.strip()} · ₹{payload.amount_inr:,}) has been verified and approved by Master Admin.\n\n"
            f"• Previous Plan: {prev_plan_name}\n"
            f"• New Active Plan: {plan_label} ({billing_cycle.replace('_', '-')})\n"
            f"• Valid For: {payload.validity_days} days\n"
            f"• Recruiter Seats: {'Unlimited' if seats_limit == -1 else seats_limit}\n"
            f"• Active Jobs: {'Unlimited' if jobs_limit == -1 else jobs_limit}\n\n"
            f"Your existing license key remains active — no re-activation required. All new features and limits are now unlocked inside your ATS & HRMS portals:\n"
            f"• ATS Portal: {ats_url}\n"
            f"• HRMS Portal: {hrms_url}\n"
        )
        notify_user(
            db,
            owner.id,
            "employer_upgrade_approved",
            f"Plan Upgrade Approved — {plan_label}",
            upgrade_body,
            "/billing",
            send_email=True,
            recipient_email=owner.email,
        )
        log_audit(db, "admin.plan_upgrade.approved", "company", company.id, auth=auth, company_id=company.id, new_value={"previous_tier": prev_tier, "new_tier": payload.tier, "amount_inr": payload.amount_inr, "payment_reference": payload.payment_reference.strip()})
        db.commit()
        return ok({
            "company_id": company.id,
            "upgrade_approved": True,
            "license_key": license_key,
            "license_key_masked": f"{license_key[:3]}{'•' * max(6, len(license_key) - 3)}",
            "tier": payload.tier,
            "plan_name": plan_label,
            "payment_status": "confirmed",
            "ats_url": ats_url,
            "hrms_url": hrms_url,
            "email_sent_to": owner.email,
        }, f"Plan upgrade to {plan_label} approved! Both portals updated & owner notified ({owner.email}).")

    license_key = f"HS-LIC-{secrets.token_hex(2).upper()}-{secrets.token_hex(2).upper()}"

    # Ensure only one active company license exists per company (revoke any prior active duplicates)
    prior_active = db.query(License).filter(
        License.company_id == company.id,
        License.license_type == "company",
        License.status == "active",
    ).all()
    for old_lic in prior_active:
        old_lic.status = "revoked"

    lic = License(
        license_key=license_key,
        license_type="company",
        tier=payload.tier,
        plan_name=plan_label,
        company_id=company.id,
        issued_by_id=auth.user.id,
        max_recruiter_seats=seats_limit,
        max_active_jobs=jobs_limit,
        price_inr=payload.amount_inr,
        status="active",
        issued_at=now,
        valid_from=now,
        expires_at=now + timedelta(days=payload.validity_days),
        billing_cycle=billing_cycle,
        max_candidate_views=-1 if payload.tier == "company_enterprise" else 1500,
        notes=f"Issued after payment confirmation (Ref: {payload.payment_reference.strip()})",
    )
    db.add(lic)
    db.flush()
    db.add(LicenseAuditEvent(
        license_id=lic.id,
        event_type="issued_after_payment",
        actor_user_id=auth.user.id,
        details={"payment_reference": payload.payment_reference.strip(), "amount_inr": payload.amount_inr},
    ))

    # Mark company verified
    company.verification_status = "verified"
    company.verified_at = now
    company.verified_by_id = auth.user.id

    # Mark payment confirmed
    pay_map[company.id] = {
        **existing_pay,
        "status": "confirmed",
        "tier": payload.tier,
        "plan_name": plan_label,
        "billing_cycle": billing_cycle,
        "amount_inr": payload.amount_inr,
        "validity_days": payload.validity_days,
        "payment_reference": payload.payment_reference.strip(),
        "confirmed_at": now_iso,
        "confirmed_by": auth.user.full_name,
        "license_key": license_key,
    }
    if ps_pay:
        ps_pay.value_json = pay_map
        flag_modified(ps_pay, "value_json")
    else:
        db.add(PlatformSetting(key="company_onboarding_payments", category="billing", value_json=pay_map, description="Employer onboarding payment confirmation gate"))

    # Require first-login activation with this license key
    ps_pend = db.query(PlatformSetting).filter_by(key="company_license_pending").first()
    pend_map = dict(ps_pend.value_json or {}) if ps_pend and isinstance(ps_pend.value_json, dict) else {}
    pend_map[company.id] = {
        "expected_license_key": license_key,
        "company_name": company.name,
        "owner_email": owner.email,
        "created_at": now_iso,
    }
    if ps_pend:
        ps_pend.value_json = pend_map
        flag_modified(ps_pend, "value_json")
    else:
        db.add(PlatformSetting(key="company_license_pending", category="licensing", value_json=pend_map, description="Newly onboarded companies awaiting first-login license key activation"))

    # Auto-provision standard departments, department admin logins, RBAC roles & org hierarchy
    from app.employers.auto_provision import provision_company_departments_and_admins
    dept_prov = provision_company_departments_and_admins(db, company, owner)
    dept_lines = ""
    if dept_prov.get("accounts_created"):
        dept_lines = "\n=== DEPARTMENT ADMIN LOGINS & HIERARCHY ===\n"
        for acc in dept_prov["accounts_created"]:
            dept_lines += (
                f"• {acc['department']} ({acc['title']} · role: {acc['role_code']}): "
                f"{acc['email']} | Temp Password: {acc['temp_password']}\n"
            )

    # Build complete Welcome + Login + Features + Module Tutorials email
    welcome_body = (
        f"Welcome to HireSphere Enterprise, {company.name}!\n\n"
        f"Your payment (Ref: {payload.payment_reference.strip()} · ₹{payload.amount_inr:,}) has been confirmed by Master Admin.\n"
        f"Your workspace is now VERIFIED and ready for activation.\n\n"
        f"=== LOGIN & ACTIVATION DETAILS ===\n"
        f"• Dedicated ATS Portal: {ats_url}\n"
        f"• Dedicated Employee HRMS Portal: {hrms_url}\n"
        f"• Owner Email: {owner.email}\n"
        f"• One-Time License Key (required on 1st login): {license_key}\n"
        f"• Plan: {payload.plan_name} (Valid {payload.validity_days} days)\n"
        f"{dept_lines}\n"
        f"=== MODULE TUTORIALS & QUICK START ===\n"
        f"1. Jobs & Requisitions (/jobs/new): Post roles with No. of Openings, Job Level, Skills & Certifications.\n"
        f"2. Screening & Zoom Interviews (/screening): Screen candidates, schedule L1/L2/HR Zoom rounds & record feedback.\n"
        f"3. Referral Applications (/referrals): Receive external referrals from HRMS synced bidirectionally with Screening.\n"
        f"4. Onboarding & BGV (/lifecycle-bgv, /bgv-control): Issue 12-page MNC offers, collect locked documents & run BGV.\n"
        f"5. Manual Employee Onboard (/manual-onboard): Directly add Main Org or Client Org deployed employees.\n"
        f"6. Exit Formalities (/exits): 2-stage resignation (Manager -> HR) with sequential team clearances:\n"
        f"   #1 Manager/KT -> #2 IT & Assets (/it-assets) -> #3 Admin & Facilities (/facilities) -> #4 HR -> #5 Finance (/finance-exits).\n"
        f"7. Employee HRMS ({hrms_url}): Attendance, Leaves, Timesheets, Bank/PF Setup, Payslips, Job Requisitions, Referrals & Exits.\n"
    )

    notify_user(
        db,
        owner.id,
        "employer_payment_confirmed_welcome",
        f"Payment Confirmed & License Ready — {company.name}",
        welcome_body,
        "/company",
        send_email=True,
        recipient_email=owner.email,
    )

    log_audit(db, "admin.payment.confirmed_license_issued", "company", company.id, auth=auth, company_id=company.id, new_value={"payment_reference": payload.payment_reference.strip(), "amount_inr": payload.amount_inr, "license_prefix": license_key[:3], "departments_created": len(dept_prov.get("departments_created") or []), "dept_admins_created": len(dept_prov.get("accounts_created") or [])})
    db.commit()
    return ok({
        "company_id": company.id,
        "license_key": license_key,
        "license_key_masked": f"{license_key[:3]}{'•' * max(6, len(license_key) - 3)}",
        "payment_status": "confirmed",
        "ats_url": ats_url,
        "hrms_url": hrms_url,
        "email_sent_to": owner.email,
        "department_provisioning": dept_prov,
    }, f"Payment confirmed! License issued, {len(dept_prov.get('accounts_created') or [])} department admin logins created & Welcome email sent to {owner.email}.")


class RejectUpgradeIn(BaseModel):
    reason: str = Field(default="Payment could not be verified. Please resubmit with valid UTR/reference.", max_length=500)


@router.post("/employers/{company_id}/reject-upgrade")
def admin_reject_company_upgrade(
    company_id: str,
    payload: RejectUpgradeIn,
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    """Master Admin rejects a pending plan upgrade request without disrupting the employer's existing active license."""
    from sqlalchemy.orm.attributes import flag_modified
    from app.core.deps import notify_user

    company = db.query(Company).filter_by(id=company_id).first()
    if not company:
        raise AppError("Company not found", 404, "NOT_FOUND")
    owner = db.query(User).filter_by(id=company.owner_user_id).first() if company.owner_user_id else None

    ps_pay = db.query(PlatformSetting).filter_by(key="company_onboarding_payments").first()
    pay_map = dict(ps_pay.value_json or {}) if ps_pay and isinstance(ps_pay.value_json, dict) else {}
    existing = dict(pay_map.get(company.id) or {})
    if existing.get("status") != "awaiting_upgrade_payment":
        raise AppError("No pending upgrade request found for this company.", 400, "NO_PENDING_UPGRADE")

    now_iso = datetime.now(timezone.utc).isoformat()
    reason = (payload.reason or "Payment could not be verified.").strip()
    pay_map[company.id] = {
        **existing,
        "status": "rejected",
        "request_type": "upgrade",
        "rejection_reason": reason,
        "rejected_at": now_iso,
        "rejected_by": auth.user.full_name,
    }
    if ps_pay:
        ps_pay.value_json = pay_map
        flag_modified(ps_pay, "value_json")

    if owner:
        notify_user(
            db,
            owner.id,
            "employer_upgrade_rejected",
            f"Plan Upgrade Request Declined — {company.name}",
            f"Your upgrade request to {existing.get('plan_name') or existing.get('tier')} could not be approved.\nReason: {reason}\nYour current plan remains active. You can resubmit from Billing & Plans anytime.",
            "/billing",
            send_email=True,
            recipient_email=owner.email,
        )

    log_audit(db, "admin.plan_upgrade.rejected", "company", company.id, auth=auth, company_id=company.id, new_value={"reason": reason, "requested_tier": existing.get("tier")})
    db.commit()
    return ok(pay_map[company.id], f"Upgrade request for {company.name} rejected and employer notified.")


@router.post("/employers/{company_id}/license/regenerate")
def admin_regenerate_company_license(
    company_id: str,
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    """Regenerate a company's active license key and require first-time activation on next owner login."""
    import secrets
    from sqlalchemy.orm.attributes import flag_modified

    company = db.query(Company).filter_by(id=company_id).first()
    if not company:
        raise AppError("Company not found", 404, "NOT_FOUND")

    active_lic = (
        db.query(License)
        .filter(License.company_id == company_id, License.status == "active")
        .order_by(License.created_at.desc())
        .first()
    )
    if not active_lic:
        raise AppError("No active license found for this company.", 404, "LICENSE_NOT_FOUND")

    new_key = f"HS-LIC-{secrets.token_hex(2).upper()}-{secrets.token_hex(2).upper()}"
    old_key = active_lic.license_key
    active_lic.license_key = new_key
    db.add(LicenseAuditEvent(
        license_id=active_lic.id,
        event_type="regenerated",
        actor_user_id=auth.user.id,
        details={"previous_prefix": (old_key or "")[:3], "new_prefix": new_key[:3]},
    ))

    # Clear activated status and re-arm pending activation for next login
    ps_act = db.query(PlatformSetting).filter_by(key="company_license_activated").first()
    if ps_act and isinstance(ps_act.value_json, dict):
        act_map = dict(ps_act.value_json)
        act_map.pop(company_id, None)
        ps_act.value_json = act_map
        flag_modified(ps_act, "value_json")

    ps_pend = db.query(PlatformSetting).filter_by(key="company_license_pending").first()
    pend_map = dict(ps_pend.value_json or {}) if ps_pend and isinstance(ps_pend.value_json, dict) else {}
    pend_map[company_id] = {
        "expected_license_key": new_key,
        "company_name": company.name,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    if ps_pend:
        ps_pend.value_json = pend_map
        flag_modified(ps_pend, "value_json")
    else:
        db.add(PlatformSetting(
            key="company_license_pending",
            category="licensing",
            value_json=pend_map,
            description="Newly onboarded companies awaiting first-login license key activation",
        ))

    log_audit(db, "admin.license.regenerated", "company", company.id, auth=auth, company_id=company.id, new_value={"company": company.name, "new_prefix": new_key[:3]})
    db.commit()
    masked = f"{new_key[:3]}{'•' * max(6, len(new_key) - 3)}"
    return ok({
        "company_id": company.id,
        "license_key": new_key,
        "license_key_masked": masked,
    }, f"License key regenerated for {company.name}. Employer must activate with the new key on next login.")


@router.post("/employers/{company_id}/verify")
def admin_verify_company(company_id: str, payload: VerifyCompanyIn, auth: AuthContext = Depends(require_master_super_admin), db: Session = Depends(get_db)):
    c = db.query(Company).filter_by(id=company_id).first()
    if not c:
        raise AppError("Company not found", 404, "NOT_FOUND")
    prev = c.verification_status
    c.verification_status = payload.decision
    c.verification_notes = payload.reason
    dept_prov = None
    if payload.decision == "verified":
        c.verified_at = datetime.now(timezone.utc)
        c.verified_by_id = auth.user.id
        owner = db.query(User).filter_by(id=c.owner_user_id).first() if c.owner_user_id else None
        from app.employers.auto_provision import provision_company_departments_and_admins
        dept_prov = provision_company_departments_and_admins(db, c, owner)
    db.add(CompanyVerificationHistory(company_id=c.id, previous_status=prev, new_status=payload.decision, actor_user_id=auth.user.id, reason=payload.reason))
    if c.owner_user_id:
        extra = ""
        if dept_prov and dept_prov.get("accounts_created"):
            extra = "\n\nAuto-created Department Admin Logins:\n" + "\n".join(
                f"• {a['department']} ({a['role_code']}): {a['email']} | Temp PW: {a['temp_password']}"
                for a in dept_prov["accounts_created"]
            )
        notify_user(db, c.owner_user_id, "employer_verification", f"Company Verification: {payload.decision.title()}", (payload.reason or f"{c.name} status updated to {payload.decision}.") + extra, "/company")
    log_audit(db, f"admin.company.{payload.decision}", "company", c.id, auth=auth, company_id=c.id, previous_value={"status": prev}, new_value={"status": payload.decision, "reason": payload.reason, "dept_admins_created": len((dept_prov or {}).get("accounts_created") or [])})
    db.commit()
    return ok({"id": c.id, "verification_status": c.verification_status, "department_provisioning": dept_prov}, f"Company marked {payload.decision}" + (f" ({len(dept_prov['accounts_created'])} dept admin logins created)" if dept_prov and dept_prov.get("accounts_created") else ""))


@router.post("/employers/{company_id}/provision-departments")
def admin_provision_company_departments(
    company_id: str,
    auth: AuthContext = Depends(require_master_super_admin),
    db: Session = Depends(get_db),
):
    """Manually trigger idempotent department, dept-admin login, RBAC & hierarchy provisioning for an employer."""
    c = db.query(Company).filter_by(id=company_id, is_deleted=False).first()
    if not c:
        raise AppError("Company not found", 404, "NOT_FOUND")
    owner = db.query(User).filter_by(id=c.owner_user_id).first() if c.owner_user_id else None
    from app.employers.auto_provision import provision_company_departments_and_admins
    dept_prov = provision_company_departments_and_admins(db, c, owner)
    log_audit(db, "admin.company.departments_provisioned", "company", c.id, auth=auth, company_id=c.id, new_value={"departments_created": len(dept_prov["departments_created"]), "accounts_created": len(dept_prov["accounts_created"])})
    db.commit()
    return ok(dept_prov, f"Provisioned {len(dept_prov['departments_created'])} departments & {len(dept_prov['accounts_created'])} department admin logins for {c.name}!")


@router.get("/jobs")
def admin_jobs(
    q: Optional[str] = None,
    company_id: Optional[str] = None,
    company: Optional[str] = None,
    skill: Optional[str] = None,
    status: Optional[str] = None,
    auth: AuthContext = Depends(require_permission("admin:jobs")),
    db: Session = Depends(get_db),
):
    query = filter_jobs(db.query(Job).filter_by(is_deleted=False), db)
    if company_id:
        query = query.filter_by(company_id=company_id)
    if status:
        query = query.filter_by(status=status)
    rows = query.order_by(Job.created_at.desc()).all()
    items = []
    ql = q.strip().lower() if q else ""
    cl = company.strip().lower() if company else ""
    sl = skill.strip().lower() if skill else ""
    for j in rows:
        c = db.query(Company).filter_by(id=j.company_id).first()
        cname = c.name if c else ""
        skills = [s.name for s in j.skills]
        if cl and cl not in cname.lower():
            continue
        if sl and not any(sl == sk.lower() or sl in sk.lower() for sk in skills):
            continue
        if ql and not (
            ql in (j.title or "").lower()
            or ql in (j.reference_id or "").lower()
            or ql in (j.city or "").lower()
            or ql in cname.lower()
            or any(ql in sk.lower() for sk in skills)
        ):
            continue
        items.append({
            "id": j.id, "reference_id": j.reference_id, "title": j.title,
            "company_id": j.company_id, "company_name": cname,
            "company_logo_url": c.logo_url if c else None,
            "company_brand_color": c.brand_color if c else None,
            "skills": skills, "work_mode": j.work_mode,
            "city": j.city, "status": j.status,
            "is_featured": j.is_featured, "is_suspicious": j.is_suspicious,
            "suspicious_reason": j.suspicious_reason, "applications_count": j.applications_count,
        })
    return ok(items)


@router.patch("/jobs/{job_id}/moderate")
def admin_moderate_job(job_id: str, payload: JobModerationIn, auth: AuthContext = Depends(require_permission("admin:jobs")), db: Session = Depends(get_db)):
    j = db.query(Job).filter_by(id=job_id).first()
    if not j:
        raise AppError("Job not found", 404, "NOT_FOUND")
    prev = j.status
    j.status = payload.status
    if payload.status == "published" and not j.published_at:
        j.published_at = datetime.now(timezone.utc)
    if payload.is_featured is not None:
        j.is_featured = payload.is_featured
    if payload.reason:
        j.rejection_reason = payload.reason
    log_audit(db, "admin.job.moderated", "job", j.id, auth=auth, company_id=j.company_id, previous_value={"status": prev}, new_value={"status": j.status})
    db.commit()
    return ok({"id": j.id, "status": j.status, "is_featured": j.is_featured}, "Job moderation updated")


# Monetization Console
@router.get("/monetization")
def admin_get_monetization(auth: AuthContext = Depends(require_permission("admin:billing")), db: Session = Depends(get_db)):
    cfg = get_monetization_config(db)
    plans = db.query(SubscriptionPlan).order_by(SubscriptionPlan.sort_order.asc()).all()
    coupons = db.query(Coupon).all()
    streams = db.query(RevenueStream).all()
    contracts = db.query(EnterpriseContract).order_by(EnterpriseContract.created_at.desc()).all()
    from app.core.entitlements import resolve_schedule_policy
    from app.core.licensing import resolve_role_license_policy
    return ok({
        "config": {
            "model_a_subscriptions_enabled": cfg.model_a_subscriptions_enabled,
            "model_b_free_mode_enabled": cfg.model_b_free_mode_enabled,
            "model_c_pay_per_job_enabled": cfg.model_c_pay_per_job_enabled,
            "model_d_enterprise_enabled": cfg.model_d_enterprise_enabled,
            "free_job_posting_limit": cfg.free_job_posting_limit,
            "free_recruiter_seat_limit": cfg.free_recruiter_seat_limit,
            "single_job_price_inr": cfg.single_job_price_inr,
            "featured_job_price_inr": cfg.featured_job_price_inr,
            "urgent_hiring_price_inr": cfg.urgent_hiring_price_inr,
            "default_tax_pct": cfg.default_tax_pct,
        },
        "plans": [
            {
                "id": p.id,
                "code": p.code,
                "name": p.name,
                "tier": p.tier,
                "description": p.description,
                "billing_cycle": p.billing_cycle,
                "price_inr": p.price_inr,
                "price_usd": p.price_usd,
                "trial_days": p.trial_days,
                "is_featured": p.is_featured,
                "is_active": p.is_active,
                "entitlements": {e.feature_key: e.limit_value for e in p.entitlements},
                "role_licenses": resolve_role_license_policy(p.code),
                "schedule_policy": resolve_schedule_policy("enterprise" if p.code == "enterprise" else "subscription", p.code, p.name),
            }
            for p in plans
        ],
        "coupons": [{"id": c.id, "code": c.code, "discount_type": c.discount_type, "discount_value": c.discount_value, "used_count": c.used_count, "max_uses": c.max_uses, "is_active": c.is_active} for c in coupons],
        "revenue_streams": [{"id": s.id, "code": s.code, "name": s.name, "price_inr": s.price_inr, "is_enabled": s.is_enabled} for s in streams],
        "enterprise_contracts": [
            {
                "id": ec.id, "company_id": ec.company_id,
                "company_name": (db.query(Company).filter_by(id=ec.company_id).first().name if db.query(Company).filter_by(id=ec.company_id).first() else ""),
                "contract_number": ec.contract_number, "annual_value": ec.annual_value, "currency": ec.currency,
                "sla_tier": ec.sla_tier, "start_date": ec.start_date, "end_date": ec.end_date, "status": ec.status,
            }
            for ec in contracts
        ],
    })


@router.put("/monetization")
def admin_update_monetization(payload: MonetizationUpdateIn, auth: AuthContext = Depends(require_permission("admin:billing")), db: Session = Depends(get_db)):
    cfg = get_monetization_config(db)
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(cfg, k, v)
    log_audit(db, "admin.monetization.updated", "monetization_config", cfg.id, auth=auth, new_value=payload.model_dump(exclude_unset=True))
    db.commit()
    return ok(payload.model_dump(exclude_unset=True), "Monetization configuration updated")


@router.post("/plans", status_code=201)
def admin_create_plan(payload: PlanCreateIn, auth: AuthContext = Depends(require_permission("admin:billing")), db: Session = Depends(get_db)):
    p = SubscriptionPlan(
        code=payload.code.lower().strip(), name=payload.name, tier=payload.tier,
        description=payload.description, billing_cycle=payload.billing_cycle,
        price_inr=payload.price_inr, price_usd=payload.price_usd, trial_days=payload.trial_days,
    )
    db.add(p)
    db.flush()
    for fk, lv in payload.entitlements.items():
        db.add(PlanEntitlement(plan_id=p.id, feature_key=fk, limit_value=lv, is_enabled=(lv != 0)))
    db.commit()
    return ok({"id": p.id, "code": p.code}, "Plan created")


class PlanUpdateIn(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    billing_cycle: Optional[str] = None
    price_inr: Optional[int] = None
    price_usd: Optional[int] = None
    trial_days: Optional[int] = None
    is_active: Optional[bool] = None
    entitlements: Optional[dict[str, int]] = None


@router.put("/plans/{plan_id}")
def admin_update_plan(
    plan_id: str,
    payload: PlanUpdateIn,
    auth: AuthContext = Depends(require_permission("admin:billing")),
    db: Session = Depends(get_db),
):
    p = db.query(SubscriptionPlan).filter_by(id=plan_id).first()
    if not p:
        raise AppError("Plan not found", 404, "NOT_FOUND")
    data = payload.model_dump(exclude_unset=True)
    ents = data.pop("entitlements", None)
    for k, v in data.items():
        setattr(p, k, v)
    if ents is not None:
        db.query(PlanEntitlement).filter_by(plan_id=p.id).delete(synchronize_session=False)
        for fk, lv in ents.items():
            db.add(PlanEntitlement(plan_id=p.id, feature_key=fk, limit_value=int(lv), is_enabled=(int(lv) != 0)))
    log_audit(db, "admin.plan.updated", "subscription_plan", p.id, auth=auth, new_value={"code": p.code, **data})
    db.commit()
    return ok({"id": p.id, "code": p.code, "price_inr": p.price_inr, "price_usd": p.price_usd}, f"Plan '{p.name}' updated")


@router.post("/coupons", status_code=201)
def admin_create_coupon(payload: CouponIn, auth: AuthContext = Depends(require_permission("admin:billing")), db: Session = Depends(get_db)):
    c = Coupon(code=payload.code.upper().strip(), description=payload.description, discount_type=payload.discount_type, discount_value=payload.discount_value, max_uses=payload.max_uses)
    db.add(c)
    db.commit()
    return ok({"id": c.id, "code": c.code}, "Coupon created")


@router.post("/enterprise-contracts", status_code=201)
def admin_create_contract(payload: EnterpriseContractIn, auth: AuthContext = Depends(require_permission("admin:billing")), db: Session = Depends(get_db)):
    ec = EnterpriseContract(**payload.model_dump())
    db.add(ec)
    comp = db.query(Company).filter_by(id=payload.company_id).first()
    if comp:
        comp.is_enterprise = True
    log_audit(db, "admin.enterprise_contract.created", "enterprise_contract", ec.id, auth=auth, company_id=payload.company_id)
    db.commit()
    return ok({"id": ec.id, "contract_number": ec.contract_number}, "Enterprise contract provisioned")


@router.get("/transactions")
def admin_transactions(auth: AuthContext = Depends(require_permission("admin:billing")), db: Session = Depends(get_db)):
    payments = db.query(Payment).order_by(Payment.created_at.desc()).limit(100).all()
    invoices = db.query(Invoice).order_by(Invoice.created_at.desc()).limit(100).all()
    refunds = db.query(Refund).order_by(Refund.created_at.desc()).all()
    return ok({
        "payments": [{"id": p.id, "company_id": p.company_id, "provider": p.provider, "amount": p.amount, "currency": p.currency, "status": p.status, "purpose": p.purpose, "created_at": p.created_at.isoformat()} for p in payments],
        "invoices": [{"id": i.id, "invoice_number": i.invoice_number, "total_amount": i.total_amount, "currency": i.currency, "status": i.status, "created_at": i.created_at.isoformat()} for i in invoices],
        "refunds": [{"id": r.id, "payment_id": r.payment_id, "amount": r.amount, "reason": r.reason, "status": r.status, "created_at": r.created_at.isoformat()} for r in refunds],
    })


@router.post("/refunds", status_code=201)
def admin_issue_refund(payload: RefundIn, auth: AuthContext = Depends(require_permission("admin:billing")), db: Session = Depends(get_db)):
    p = db.query(Payment).filter_by(id=payload.payment_id).first()
    if not p:
        raise AppError("Payment not found", 404, "NOT_FOUND")
    r = Refund(payment_id=p.id, company_id=p.company_id, amount=payload.amount, currency=p.currency, reason=payload.reason, processed_by_id=auth.user.id)
    p.status = "refunded"
    db.add(r)
    log_audit(db, "admin.refund.issued", "refund", r.id, auth=auth, company_id=p.company_id, new_value={"amount": payload.amount})
    db.commit()
    return ok({"id": r.id}, "Refund recorded")


# Support, Moderation, CMS, Taxonomy, RBAC, Audit, Integrations
# (Support & Moderation endpoints are mounted from app.employers.support.admin_support_router below)
from app.employers.support import admin_support_router as _admin_support_router  # noqa: E402
router.include_router(_admin_support_router)


class CMSBannerIn(BaseModel):
    id: Optional[str] = None
    title: str = Field(..., min_length=2, max_length=200)
    subtitle: Optional[str] = Field(default="", max_length=300)
    cta_text: Optional[str] = Field(default="", max_length=80)
    cta_url: Optional[str] = Field(default="", max_length=300)
    portal: str = Field(default="candidate")
    is_active: bool = True


class LocationTaxonomyIn(BaseModel):
    city: str = Field(..., min_length=2, max_length=120)
    state: Optional[str] = Field(default="", max_length=120)
    country: str = Field(default="India", max_length=80)


class DeletionDecisionIn(BaseModel):
    status: str = Field(..., pattern="^(pending|approved|rejected|completed)$")


@router.get("/cms")
def admin_cms(db: Session = Depends(get_db)):
    return ok({
        "pages": [
            {
                "id": p.id,
                "slug": p.slug,
                "title": p.title,
                "content": p.content,
                "status": p.status,
                "updated_at": p.updated_at.isoformat() if p.updated_at else None,
            }
            for p in db.query(CMSPage).order_by(CMSPage.updated_at.desc()).all()
        ],
        "banners": [
            {
                "id": b.id,
                "title": b.title,
                "subtitle": b.subtitle or "",
                "cta_text": b.cta_text or "",
                "cta_url": b.cta_url or "",
                "portal": b.portal,
                "is_active": b.is_active,
            }
            for b in db.query(Banner).order_by(Banner.created_at.desc()).all()
        ],
    })


@router.post("/cms/pages", status_code=201)
def admin_upsert_cms(payload: CMSPageIn, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    slug = payload.slug.strip().lower().replace(" ", "-")
    p = db.query(CMSPage).filter_by(slug=slug).first()
    if p:
        p.title = payload.title.strip()
        p.content = payload.content
        p.status = payload.status
    else:
        p = CMSPage(slug=slug, title=payload.title.strip(), content=payload.content, status=payload.status)
        db.add(p)
    db.commit()
    return ok({"id": p.id, "slug": p.slug, "status": p.status}, "CMS page saved")


@router.delete("/cms/pages/{page_id}")
def admin_delete_cms_page(page_id: str, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    p = db.query(CMSPage).filter_by(id=page_id).first()
    if not p:
        raise AppError("CMS page not found", 404, "NOT_FOUND")
    db.delete(p)
    db.commit()
    return ok({"id": page_id}, "CMS page deleted")


@router.post("/cms/banners", status_code=201)
def admin_upsert_banner(payload: CMSBannerIn, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    b = db.query(Banner).filter_by(id=payload.id).first() if payload.id else None
    if b:
        b.title = payload.title.strip()
        b.subtitle = (payload.subtitle or "").strip() or None
        b.cta_text = (payload.cta_text or "").strip() or None
        b.cta_url = (payload.cta_url or "").strip() or None
        b.portal = payload.portal or "candidate"
        b.is_active = payload.is_active
    else:
        b = Banner(
            title=payload.title.strip(),
            subtitle=(payload.subtitle or "").strip() or None,
            cta_text=(payload.cta_text or "").strip() or None,
            cta_url=(payload.cta_url or "").strip() or None,
            portal=payload.portal or "candidate",
            is_active=payload.is_active,
        )
        db.add(b)
    db.commit()
    return ok({"id": b.id, "title": b.title, "is_active": b.is_active}, "Banner saved")


@router.patch("/cms/banners/{banner_id}/toggle")
def admin_toggle_banner(banner_id: str, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    b = db.query(Banner).filter_by(id=banner_id).first()
    if not b:
        raise AppError("Banner not found", 404, "NOT_FOUND")
    b.is_active = not b.is_active
    db.commit()
    return ok({"id": b.id, "is_active": b.is_active}, f"Banner {'activated' if b.is_active else 'paused'}")


@router.delete("/cms/banners/{banner_id}")
def admin_delete_banner(banner_id: str, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    b = db.query(Banner).filter_by(id=banner_id).first()
    if not b:
        raise AppError("Banner not found", 404, "NOT_FOUND")
    db.delete(b)
    db.commit()
    return ok({"id": banner_id}, "Banner deleted")


@router.get("/taxonomy")
def get_taxonomy(db: Session = Depends(get_db)):
    return ok({
        "categories": [{"id": c.id, "name": c.name, "slug": c.slug, "icon": c.icon or "briefcase"} for c in db.query(JobCategory).order_by(JobCategory.name.asc()).all()],
        "skills": [{"id": s.id, "name": s.name, "category": s.category} for s in db.query(SkillTaxonomy).order_by(SkillTaxonomy.name.asc()).all()],
        "locations": [{"id": l.id, "city": l.city, "state": l.state, "country": l.country} for l in db.query(Location).order_by(Location.city.asc()).all()],
    })


@router.post("/taxonomy/skills", status_code=201)
def add_taxonomy_skill(payload: TaxonomyIn, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    clean = payload.name.strip()
    if not clean:
        raise AppError("Skill name is required", 400, "INVALID_NAME")
    if db.query(SkillTaxonomy).filter(SkillTaxonomy.name.ilike(clean)).first():
        raise AppError(f"Skill '{clean}' already exists", 409, "DUPLICATE_SKILL")
    s = SkillTaxonomy(name=clean, category=payload.extra or "Engineering")
    db.add(s)
    db.commit()
    return ok({"id": s.id, "name": s.name, "category": s.category}, "Skill added")


@router.delete("/taxonomy/skills/{item_id}")
def delete_taxonomy_skill(item_id: str, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    s = db.query(SkillTaxonomy).filter_by(id=item_id).first()
    if not s:
        raise AppError("Skill not found", 404, "NOT_FOUND")
    db.delete(s)
    db.commit()
    return ok({"id": item_id}, "Skill removed")


@router.post("/taxonomy/categories", status_code=201)
def add_taxonomy_cat(payload: TaxonomyIn, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    clean = payload.name.strip()
    if not clean:
        raise AppError("Category name is required", 400, "INVALID_NAME")
    slug = clean.lower().replace(" ", "-")
    if db.query(JobCategory).filter((JobCategory.name.ilike(clean)) | (JobCategory.slug == slug)).first():
        raise AppError(f"Category '{clean}' already exists", 409, "DUPLICATE_CATEGORY")
    c = JobCategory(name=clean, slug=slug, icon=payload.extra or "briefcase")
    db.add(c)
    db.commit()
    return ok({"id": c.id, "name": c.name, "slug": c.slug}, "Category added")


@router.delete("/taxonomy/categories/{item_id}")
def delete_taxonomy_cat(item_id: str, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    c = db.query(JobCategory).filter_by(id=item_id).first()
    if not c:
        raise AppError("Category not found", 404, "NOT_FOUND")
    db.delete(c)
    db.commit()
    return ok({"id": item_id}, "Category removed")


@router.post("/taxonomy/locations", status_code=201)
def add_taxonomy_location(payload: LocationTaxonomyIn, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    city = payload.city.strip()
    state = (payload.state or "").strip() or None
    country = (payload.country or "India").strip()
    if db.query(Location).filter(Location.city.ilike(city), Location.country.ilike(country)).first():
        raise AppError(f"Location '{city}, {country}' already exists", 409, "DUPLICATE_LOCATION")
    loc = Location(city=city, state=state, country=country, is_active=True)
    db.add(loc)
    db.commit()
    return ok({"id": loc.id, "city": loc.city, "state": loc.state, "country": loc.country}, "Location added")


@router.delete("/taxonomy/locations/{item_id}")
def delete_taxonomy_location(item_id: str, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    loc = db.query(Location).filter_by(id=item_id).first()
    if not loc:
        raise AppError("Location not found", 404, "NOT_FOUND")
    db.delete(loc)
    db.commit()
    return ok({"id": item_id}, "Location removed")


@router.get("/roles")
def admin_roles(auth: AuthContext = Depends(require_permission("admin:roles")), db: Session = Depends(get_db)):
    roles = db.query(Role).all()
    perms = db.query(Permission).order_by(Permission.module.asc(), Permission.code.asc()).all()
    perm_map = {p.id: p.code for p in perms}
    out = []
    for r in roles:
        codes = [perm_map[rp.permission_id] for rp in r.role_permissions if rp.permission_id in perm_map]
        out.append({"id": r.id, "code": r.code, "name": r.name, "description": r.description, "is_system": r.is_system, "is_tenant_role": r.is_tenant_role, "permissions": sorted(codes)})
    return ok({"roles": out, "all_permissions": [{"code": p.code, "module": p.module, "description": p.description} for p in perms]})


@router.post("/roles", status_code=201)
def admin_create_role(payload: RoleCreateIn, auth: AuthContext = Depends(require_permission("admin:roles")), db: Session = Depends(get_db)):
    r = Role(code=payload.code.lower().strip(), name=payload.name, description=payload.description, is_system=False)
    db.add(r)
    db.flush()
    for pcode in payload.permission_codes:
        perm = db.query(Permission).filter_by(code=pcode).first()
        if perm:
            db.add(RolePermission(role_id=r.id, permission_id=perm.id))
    log_audit(db, "admin.role.created", "role", r.id, auth=auth, new_value={"code": r.code})
    db.commit()
    return ok({"id": r.id, "code": r.code}, "Role created")


@router.get("/audit-logs")
def admin_audit_logs(limit: int = 80, auth: AuthContext = Depends(require_permission("audit:view")), db: Session = Depends(get_db)):
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(min(limit, 200)).all()
    return ok([
        {
            "id": a.id, "actor_email": a.actor_email, "actor_role": a.actor_role,
            "company_id": a.company_id, "action": a.action, "resource_type": a.resource_type,
            "resource_id": a.resource_id, "previous_value": a.previous_value, "new_value": a.new_value,
            "ip_address": a.ip_address, "request_id": a.request_id, "outcome": a.outcome,
            "created_at": a.created_at.isoformat(),
        }
        for a in rows
    ])


def _mask_secret(val: str) -> str:
    if not val:
        return ""
    if len(val) <= 6:
        return "•" * len(val)
    return f"{val[:3]}{'•' * min(10, len(val) - 5)}{val[-2:]}"


def _serialize_integration(i: IntegrationConfig) -> dict:
    import os
    meta = i.config_meta if isinstance(i.config_meta, dict) else {}
    saved_vals = meta.get("values") if isinstance(meta.get("values"), dict) else {}
    req_vars = list(i.required_env_vars or [])
    keys_info = []
    set_count = 0
    for k in req_vars:
        saved = str(saved_vals.get(k) or "").strip()
        env_v = str(os.environ.get(k) or "").strip()
        val = saved or env_v
        source = "admin" if saved else ("env" if env_v else "missing")
        if val:
            set_count += 1
        keys_info.append({
            "key": k,
            "is_set": bool(val),
            "source": source,
            "masked_value": _mask_secret(val) if val else "",
        })
    if req_vars and set_count == len(req_vars):
        status = "configured"
    elif set_count > 0:
        status = "partial"
    else:
        status = i.credentials_status or "missing_credentials"
        if status == "partial":
            status = "missing_credentials"
    return {
        "id": i.id,
        "code": i.code,
        "name": i.name,
        "category": i.category,
        "is_enabled": i.is_enabled,
        "credentials_status": status,
        "required_env_vars": req_vars,
        "keys": keys_info,
        "values_set_count": set_count,
        "updated_at": meta.get("updated_at"),
        "updated_by": meta.get("updated_by"),
    }


class IntegrationUpdateIn(BaseModel):
    is_enabled: Optional[bool] = None
    values: dict[str, str] = Field(default_factory=dict)
    clear_keys: list[str] = Field(default_factory=list)


@router.get("/integrations")
def admin_integrations(auth: AuthContext = Depends(require_permission("admin:integrations")), db: Session = Depends(get_db)):
    rows = db.query(IntegrationConfig).order_by(IntegrationConfig.category.asc(), IntegrationConfig.name.asc()).all()
    return ok([_serialize_integration(i) for i in rows])


@router.put("/integrations/{integration_id}")
def admin_update_integration(
    integration_id: str,
    payload: IntegrationUpdateIn,
    auth: AuthContext = Depends(require_permission("admin:integrations")),
    db: Session = Depends(get_db),
):
    import os
    from sqlalchemy.orm.attributes import flag_modified

    i = db.query(IntegrationConfig).filter_by(id=integration_id).first()
    if not i:
        raise AppError("Integration not found", 404, "NOT_FOUND")

    meta = dict(i.config_meta or {}) if isinstance(i.config_meta, dict) else {}
    saved_vals = dict(meta.get("values") or {}) if isinstance(meta.get("values"), dict) else {}

    for ck in payload.clear_keys:
        saved_vals.pop(ck, None)
    for k, v in (payload.values or {}).items():
        clean_k = str(k).strip()
        clean_v = str(v).strip()
        if clean_k and clean_v:
            saved_vals[clean_k] = clean_v

    meta["values"] = saved_vals
    meta["updated_at"] = datetime.now(timezone.utc).isoformat()
    meta["updated_by"] = auth.user.full_name
    i.config_meta = meta
    flag_modified(i, "config_meta")

    if payload.is_enabled is not None:
        i.is_enabled = bool(payload.is_enabled)

    req_vars = list(i.required_env_vars or [])
    set_count = sum(1 for k in req_vars if str(saved_vals.get(k) or os.environ.get(k) or "").strip())
    if req_vars and set_count == len(req_vars):
        i.credentials_status = "configured"
    elif set_count > 0:
        i.credentials_status = "partial"
    else:
        i.credentials_status = "missing_credentials"

    log_audit(
        db,
        "admin.integration.updated",
        "integration_config",
        i.id,
        auth=auth,
        new_value={"code": i.code, "is_enabled": i.is_enabled, "credentials_status": i.credentials_status, "keys_updated": [k for k, v in (payload.values or {}).items() if str(v).strip()]},
    )
    db.commit()
    return ok(_serialize_integration(i), f"{i.name} configuration saved!")


@router.delete("/integrations/{integration_id}/values")
def admin_clear_integration_values(
    integration_id: str,
    auth: AuthContext = Depends(require_permission("admin:integrations")),
    db: Session = Depends(get_db),
):
    from sqlalchemy.orm.attributes import flag_modified

    i = db.query(IntegrationConfig).filter_by(id=integration_id).first()
    if not i:
        raise AppError("Integration not found", 404, "NOT_FOUND")
    meta = dict(i.config_meta or {}) if isinstance(i.config_meta, dict) else {}
    meta["values"] = {}
    meta["updated_at"] = datetime.now(timezone.utc).isoformat()
    meta["updated_by"] = auth.user.full_name
    i.config_meta = meta
    flag_modified(i, "config_meta")
    i.credentials_status = "missing_credentials"
    i.is_enabled = False
    log_audit(db, "admin.integration.cleared", "integration_config", i.id, auth=auth, new_value={"code": i.code})
    db.commit()
    return ok(_serialize_integration(i), f"Cleared saved values for {i.name}.")


PORTAL_NOTIFICATION_TEMPLATES = {
    "candidate": [
        {
            "id": "cand_hiring_drive",
            "category": "hiring_drive",
            "label": "Mega Hiring Drive",
            "title": "New Verified Tech & Product Roles Live!",
            "body": "Over 150+ verified employers are actively hiring this week. Update your resume & apply early for priority shortlisting.",
            "action_url": "/jobs",
        },
        {
            "id": "cand_profile",
            "category": "reminder",
            "label": "Profile Completion Nudge",
            "title": "Complete Your Profile to Get 3× More Calls",
            "body": "Add your latest skills, experience, and resume so recruiters & AI Matchmaker can discover your profile faster.",
            "action_url": "/profile",
        },
        {
            "id": "cand_interview_tips",
            "category": "feature_launch",
            "label": "AI Interview Coach",
            "title": "Prepare Smarter with AI Mock Interviews",
            "body": "Check out updated resume insights and interview preparation tools inside your Candidate portal before your next round.",
            "action_url": "/dashboard",
        },
        {
            "id": "cand_security",
            "category": "security_alert",
            "label": "Job Scam Safety Alert",
            "title": "Safety Reminder: Never Pay Fees for Interviews",
            "body": "HireSphere never charges candidates for job applications or offers. Report suspicious messages immediately via Support.",
            "action_url": "/support",
        },
    ],
    "employer_ats": [
        {
            "id": "emp_renewal",
            "category": "billing_reminder",
            "label": "Plan Renewal / Upgrade",
            "title": "Review Your ATS + HRMS Plan & Seat Limits",
            "body": "Ensure uninterrupted hiring & employee management by reviewing your active license validity and seat capacity in Billing & Plans.",
            "action_url": "/billing",
        },
        {
            "id": "emp_feature",
            "category": "feature_launch",
            "label": "New ATS Feature Release",
            "title": "New Feature Live: Plan Upgrade Center & Dept Provisioning",
            "body": "You can now request plan upgrades with live Master Admin verification and automatically manage department admin roles from your ATS portal.",
            "action_url": "/",
        },
        {
            "id": "emp_compliance",
            "category": "policy_update",
            "label": "Compliance & Verification",
            "title": "Keep Your Company Profile & KYC Up to Date",
            "body": "Verified companies receive higher candidate trust and faster application turnaround. Review your company profile and compliance docs.",
            "action_url": "/company",
        },
        {
            "id": "emp_zoom",
            "category": "reminder",
            "label": "Zoom Integration Reminder",
            "title": "Connect Zoom for One-Click L1/L2 Interview Scheduling",
            "body": "Link your Zoom credentials under Integrations to schedule interviews directly from the Screening & Interview workbench.",
            "action_url": "/integrations",
        },
    ],
    "employee_hrms": [
        {
            "id": "hrms_payroll",
            "category": "payroll_alert",
            "label": "Monthly Payslip Release",
            "title": "Monthly Salary & Payslips Are Now Available",
            "body": "Your latest payslip has been published. Visit the HRMS Payslips & Bank section to view or download your PDF statement.",
            "action_url": "/hrms",
        },
        {
            "id": "hrms_attendance",
            "category": "reminder",
            "label": "Attendance / Timesheet Cutoff",
            "title": "Reminder: Submit Attendance & Timesheets Before Cutoff",
            "body": "Please ensure all pending leave requests, regularizations, and weekly timesheets are submitted before the monthly payroll cutoff.",
            "action_url": "/hrms",
        },
        {
            "id": "hrms_policy",
            "category": "policy_update",
            "label": "Holiday & Policy Update",
            "title": "Updated Workplace Policy & Holiday Calendar",
            "body": "Please review the latest HR policy updates and upcoming holiday schedule published in your Employee HRMS portal.",
            "action_url": "/hrms",
        },
        {
            "id": "hrms_referral",
            "category": "hiring_drive",
            "label": "Employee Referral Bonus",
            "title": "Refer Top Talent & Earn Referral Rewards",
            "body": "Open internal & external roles are live in HRMS. Refer qualified friends to track their progress live with the Recruiting team.",
            "action_url": "/hrms",
        },
    ],
    "department_admins": [
        {
            "id": "dept_bgv",
            "category": "reminder",
            "label": "BGV SLA Reminder",
            "title": "Pending Background Verification Cases Require Action",
            "body": "Please review pending BGV verification checks inside the BGV Control Tower to keep candidate onboarding SLAs on track.",
            "action_url": "/bgv-control",
        },
        {
            "id": "dept_fnf",
            "category": "payroll_alert",
            "label": "Finance FnF Deadline",
            "title": "Review Pending FnF Exit Settlements",
            "body": "Outstanding employee Full & Final exit clearances are awaiting Finance sign-off. Please complete verification before cycle close.",
            "action_url": "/finance-exits",
        },
        {
            "id": "dept_it",
            "category": "policy_update",
            "label": "IT Asset Clearance Check",
            "title": "Action Required: Pending IT & Asset Clearances",
            "body": "Verify laptop returns, email deactivation, and SSO revocations for employees currently in exit clearance workflow.",
            "action_url": "/it-assets",
        },
        {
            "id": "dept_ta",
            "category": "hiring_drive",
            "label": "TA Pipeline Review",
            "title": "Weekly Recruiting Pipeline & Interview SLA Check",
            "body": "Please update candidate screening statuses and confirm upcoming Zoom interview panels in the ATS workbench.",
            "action_url": "/screening",
        },
    ],
    "all": [
        {
            "id": "all_maintenance",
            "category": "maintenance",
            "label": "Scheduled Maintenance",
            "title": "Scheduled Platform Maintenance Window",
            "body": "HireSphere will undergo routine performance maintenance this Sunday from 02:00 AM to 03:00 AM IST. Brief interruptions may occur.",
            "action_url": "/",
        },
        {
            "id": "all_feature",
            "category": "feature_launch",
            "label": "Platform Release Notes",
            "title": "New Improvements Live Across HireSphere",
            "body": "We have rolled out faster loading, enhanced mobile responsiveness, and smoother workflows across all portals.",
            "action_url": "/",
        },
        {
            "id": "all_security",
            "category": "security_alert",
            "label": "Security Advisory",
            "title": "Security Notice: Update Temporary Passwords",
            "body": "For your account protection, please update any temporary password and never share login credentials or license keys.",
            "action_url": "/",
        },
        {
            "id": "all_policy",
            "category": "policy_update",
            "label": "Terms & Privacy Update",
            "title": "Updated Privacy Policy & Terms of Service",
            "body": "We have updated our platform privacy and data protection guidelines to stay aligned with DPDP compliance standards.",
            "action_url": "/",
        },
    ],
}

DEPT_ADMIN_ROLES = {
    "hr_manager", "recruiter", "bgv_executive", "finance_executive",
    "it_executive", "admin_executive", "hiring_manager",
}
EMPLOYER_ADMIN_ROLES = {"employer_owner", "employer_admin", "ta_director", "hr_manager"}


def _resolve_broadcast_recipients(
    db: Session,
    portal: str,
    company_id: Optional[str] = None,
    role_filter: Optional[str] = None,
) -> list[User]:
    base_q = db.query(User).filter(User.is_deleted.is_(False), User.is_active.is_(True))
    p = (portal or "all").lower()
    if p == "all":
        return base_q.all()
    if p == "candidate":
        return base_q.filter(User.user_type == "candidate").all()

    cm_q = db.query(CompanyMember).filter(CompanyMember.is_active.is_(True))
    if company_id:
        cm_q = cm_q.filter(CompanyMember.company_id == company_id)
    if p == "employer_ats":
        cm_q = cm_q.filter(CompanyMember.role_code.in_(list(EMPLOYER_ADMIN_ROLES)))
    elif p == "department_admins":
        if role_filter and role_filter in DEPT_ADMIN_ROLES:
            cm_q = cm_q.filter(CompanyMember.role_code == role_filter)
        else:
            cm_q = cm_q.filter(CompanyMember.role_code.in_(list(DEPT_ADMIN_ROLES)))
    elif p == "employee_hrms":
        pass

    user_ids = {cm.user_id for cm in cm_q.all() if cm.user_id}
    if not user_ids:
        return []
    return base_q.filter(User.id.in_(list(user_ids))).all()


class BroadcastSendIn(BaseModel):
    portal: str = Field(default="all")  # all | candidate | employer_ats | employee_hrms | department_admins
    company_id: Optional[str] = None
    role_filter: Optional[str] = None
    category: str = Field(default="announcement")
    title: str = Field(..., min_length=3, max_length=200)
    body: str = Field(..., min_length=5, max_length=2000)
    action_url: Optional[str] = Field(default="/", max_length=300)
    send_email: bool = False


@router.get("/broadcast/summary")
def admin_broadcast_summary(
    auth: AuthContext = Depends(require_permission("admin:notifications")),
    db: Session = Depends(get_db),
):
    counts = {
        "all": len(_resolve_broadcast_recipients(db, "all")),
        "candidate": len(_resolve_broadcast_recipients(db, "candidate")),
        "employer_ats": len(_resolve_broadcast_recipients(db, "employer_ats")),
        "employee_hrms": len(_resolve_broadcast_recipients(db, "employee_hrms")),
        "department_admins": len(_resolve_broadcast_recipients(db, "department_admins")),
    }
    companies = [
        {"id": c.id, "name": c.name, "slug": c.slug}
        for c in db.query(Company).filter_by(is_deleted=False).order_by(Company.name.asc()).all()
    ]
    ps_hist = db.query(PlatformSetting).filter_by(key="admin_broadcast_history").first()
    history = ps_hist.value_json if ps_hist and isinstance(ps_hist.value_json, list) else []
    return ok({
        "counts": counts,
        "companies": companies,
        "templates": PORTAL_NOTIFICATION_TEMPLATES,
        "dept_roles": sorted(list(DEPT_ADMIN_ROLES)),
        "history": history[:50],
    })


@router.post("/broadcast/send")
def admin_broadcast_send(
    payload: BroadcastSendIn,
    auth: AuthContext = Depends(require_permission("admin:notifications")),
    db: Session = Depends(get_db),
):
    from sqlalchemy.orm.attributes import flag_modified
    from app.core.deps import notify_user

    portal = (payload.portal or "all").lower()
    if portal not in ("all", "candidate", "employer_ats", "employee_hrms", "department_admins"):
        raise AppError("Invalid portal target.", 400, "INVALID_PORTAL")

    recipients = _resolve_broadcast_recipients(db, portal, payload.company_id or None, payload.role_filter or None)
    if not recipients:
        raise AppError("No active recipients matched the selected portal & filters.", 400, "NO_RECIPIENTS")

    company_name = None
    if payload.company_id:
        comp = db.query(Company).filter_by(id=payload.company_id).first()
        company_name = comp.name if comp else payload.company_id

    for u in recipients:
        notify_user(
            db,
            u.id,
            f"broadcast_{payload.category}",
            payload.title.strip(),
            payload.body.strip(),
            (payload.action_url or "/").strip(),
            send_email=bool(payload.send_email),
            recipient_email=u.email if payload.send_email else None,
        )

    record = {
        "id": f"BC-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}",
        "portal": portal,
        "company_id": payload.company_id or None,
        "company_name": company_name,
        "role_filter": payload.role_filter or None,
        "category": payload.category,
        "title": payload.title.strip(),
        "body": payload.body.strip(),
        "action_url": (payload.action_url or "/").strip(),
        "send_email": bool(payload.send_email),
        "recipients_count": len(recipients),
        "sent_by": auth.user.full_name,
        "sent_at": datetime.now(timezone.utc).isoformat(),
    }

    ps_hist = db.query(PlatformSetting).filter_by(key="admin_broadcast_history").first()
    hist = list(ps_hist.value_json or []) if ps_hist and isinstance(ps_hist.value_json, list) else []
    hist.insert(0, record)
    hist = hist[:100]
    if ps_hist:
        ps_hist.value_json = hist
        flag_modified(ps_hist, "value_json")
    else:
        db.add(PlatformSetting(
            key="admin_broadcast_history",
            category="notifications",
            value_json=hist,
            description="History of Master Admin portal-wise broadcast notifications",
        ))

    log_audit(db, "admin.broadcast.sent", "notification_broadcast", record["id"], auth=auth, new_value={"portal": portal, "company_name": company_name, "recipients_count": len(recipients), "category": payload.category, "title": payload.title.strip()})
    db.commit()
    return ok(record, f"Broadcast sent to {len(recipients)} recipient(s)!")


@router.get("/notifications-admin")
def admin_notifications_overview(auth: AuthContext = Depends(require_permission("admin:notifications")), db: Session = Depends(get_db)):
    templates = db.query(NotificationTemplate).all()
    logs = db.query(NotificationDeliveryLog).order_by(NotificationDeliveryLog.created_at.desc()).limit(50).all()
    return ok({
        "templates": [{"id": t.id, "code": t.code, "name": t.name, "channel": t.channel, "subject": t.subject, "body_template": t.body_template, "placeholders": t.placeholders} for t in templates],
        "delivery_logs": [{"id": l.id, "channel": l.channel, "recipient": l.recipient, "status": l.status, "error_message": l.error_message, "created_at": l.created_at.isoformat()} for l in logs],
    })


@router.get("/settings")
def admin_settings(auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    rows = db.query(PlatformSetting).all()
    dels = db.query(DataDeletionRequest).order_by(DataDeletionRequest.created_at.desc()).all()
    return ok({
        "settings": [{"key": s.key, "category": s.category, "value_json": s.value_json, "description": s.description} for s in rows],
        "deletion_requests": [{"id": d.id, "user_id": d.user_id, "reason": d.reason, "status": d.status, "created_at": d.created_at.isoformat()} for d in dels],
    })


@router.put("/settings/{key}")
def admin_update_setting(key: str, payload: PlatformSettingIn, auth: AuthContext = Depends(require_permission("admin:settings")), db: Session = Depends(get_db)):
    s = db.query(PlatformSetting).filter_by(key=key).first()
    if s:
        s.value_json = payload.value_json
    else:
        s = PlatformSetting(key=key, category=key, value_json=payload.value_json)
        db.add(s)
    log_audit(db, "admin.setting.updated", "platform_setting", key, auth=auth, new_value=payload.value_json)
    db.commit()
    return ok({"key": key, "value_json": payload.value_json}, "Setting saved")


@router.patch("/settings/deletion-requests/{request_id}")
def admin_update_deletion_request(
    request_id: str,
    payload: DeletionDecisionIn,
    auth: AuthContext = Depends(require_permission("admin:settings")),
    db: Session = Depends(get_db),
):
    dr = db.query(DataDeletionRequest).filter_by(id=request_id).first()
    if not dr:
        raise AppError("Deletion request not found", 404, "NOT_FOUND")
    dr.status = payload.status
    log_audit(db, "admin.deletion_request.updated", "data_deletion_request", request_id, auth=auth, new_value={"status": payload.status})
    db.commit()
    return ok({"id": dr.id, "status": dr.status}, f"Deletion request marked {payload.status}")
