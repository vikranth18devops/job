"""Authentication, Sessions, MFA, OAuth2 status, Privacy & DPDP Controls API."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.candidates.pan_id import ensure_candidate_pan_id, get_candidate_pan_id
from app.core.company_code import generate_unique_company_code
from app.core.config import settings
from app.core.constants import ROLE_CANDIDATE, ROLE_EMPLOYER_OWNER, DEFAULT_ATS_STAGES
from app.core.database import get_db
from app.core.deps import AuthContext, get_current_auth, load_auth_context, log_audit, notify_user
from app.core.responses import AppError, ok
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    generate_otp,
    generate_secure_token,
    generate_totp_secret,
    get_totp_uri,
    hash_password,
    hash_token,
    verify_password,
    verify_totp_code,
)
from app.core.types import new_uuid
from app.models import (
    CandidateProfile,
    Company,
    CompanyBranch,
    CompanyMember,
    CompanyVerificationHistory,
    ConsentRecord,
    DataDeletionRequest,
    Department,
    LoginHistory,
    MFAMethod,
    OAuthAccount,
    RecruitmentStage,
    Role,
    Session as UserSession,
    User,
    UserRole,
    VerificationToken,
)

router = APIRouter(prefix="/auth", tags=["Authentication & Security"])


class RegisterCandidateIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=200)
    email: EmailStr
    mobile: Optional[str] = None
    password: str = Field(min_length=8, max_length=128)
    accept_terms: bool = True
    accept_privacy: bool = True


class RegisterEmployerIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=200)
    email: EmailStr
    mobile: Optional[str] = None
    password: str = Field(min_length=8, max_length=128)
    company_name: str = Field(min_length=2, max_length=240)
    industry: Optional[str] = "SaaS & Enterprise"
    company_size: Optional[str] = "10-50"
    founded_year: Optional[int] = None
    phone: Optional[str] = None
    country: Optional[str] = "India"
    city: Optional[str] = "Bengaluru"
    address: Optional[str] = None
    website: Optional[str] = None
    logo_url: Optional[str] = None
    brand_color: Optional[str] = "#0D9488"
    tagline: Optional[str] = None
    description: Optional[str] = None
    culture: Optional[str] = None
    benefits: list[str] = []
    social_links: dict = {}
    gst_number: Optional[str] = None
    cin_number: Optional[str] = None
    branch_name: Optional[str] = None
    initial_departments: list[str] = []
    accept_terms: bool = True


class LoginIn(BaseModel):
    email: EmailStr
    password: str
    mfa_code: Optional[str] = None
    license_key: Optional[str] = None


class RefreshIn(BaseModel):
    refresh_token: str


class ResetPasswordIn(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)


class VerifyTokenIn(BaseModel):
    purpose: str = "email_verify"
    token: str


class MFACodeIn(BaseModel):
    code: str = Field(min_length=6, max_length=8)


class PrivacyUpdateIn(BaseModel):
    privacy_settings: dict
    preferred_theme: Optional[str] = None
    preferred_language: Optional[str] = None


class ConsentIn(BaseModel):
    consent_type: str
    granted: bool
    version: str = "1.0"


class DataDeletionIn(BaseModel):
    reason: Optional[str] = None


def _issue_session_tokens(db: Session, user: User, request: Request, company_id: str | None = None) -> dict:
    ctx = load_auth_context(db, user, company_id_hint=company_id)
    # Automatically generate a unique Platform Candidate PAN ID on job seeker login
    ensure_candidate_pan_id(db, user, ctx.roles)
    sid = new_uuid()
    refresh_raw = create_refresh_token(user.id, sid)
    sess = UserSession(
        id=sid,
        user_id=user.id,
        refresh_token_hash=hash_token(refresh_raw),
        ip_address=request.client.host if request.client else None,
        user_agent=(request.headers.get("user-agent") or "")[:490],
        device_label="Web Portal",
        expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        last_active_at=datetime.now(timezone.utc),
    )
    db.add(sess)
    user.last_login_at = datetime.now(timezone.utc)
    access = create_access_token(user.id, ctx.roles, company_id=ctx.company_id, session_id=sid)
    return {
        "access_token": access,
        "refresh_token": refresh_raw,
        "token_type": "bearer",
        "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "user": _serialize_user(ctx, db=db),
    }


def _make_clean_company_slug(db: Session, company_name: str) -> str:
    import re
    base = re.sub(r"[^a-z0-9]+", "-", (company_name or "company").lower()).strip("-")[:64] or "company"
    candidate = base
    idx = 2
    while db.query(Company).filter_by(slug=candidate).first() is not None:
        candidate = f"{base}-{idx}"
        idx += 1
    return candidate


def _portal_urls(slug: str) -> dict:
    clean = (slug or "").strip().lower()
    return {
        "ats_url": f"http://127.0.0.1:5194/c/{clean}",
        "hrms_url": f"http://127.0.0.1:5196/c/{clean}",
    }


def _serialize_user(ctx: AuthContext, db: Session | None = None) -> dict:
    u = ctx.user
    company_info = None
    if db is not None and ctx.company_id:
        comp = db.query(Company).filter_by(id=ctx.company_id).first()
        if comp:
            cm = db.query(CompanyMember).filter_by(company_id=comp.id, user_id=u.id).first()
            dept_name = None
            if cm and cm.department_id:
                dept = db.query(Department).filter_by(id=cm.department_id).first()
                dept_name = dept.name if dept else None
            # Attach real company license & plan info for sidebar badge
            plan_code = "free"
            plan_name = "Free Plan"
            license_key = None
            license_status = None
            license_tier = None
            user_license_key = None
            tab_overrides = {}
            try:
                from app.core.entitlements import get_company_entitlements
                from app.core.licensing import get_active_company_license
                from app.models import License, PlatformSetting

                ents = get_company_entitlements(db, comp.id)
                plan_code = ents.get("plan_code") or "free"
                plan_name = ents.get("plan_name") or "Free Plan"
                comp_lic = get_active_company_license(db, comp.id)
                if comp_lic:
                    license_key = comp_lic.license_key
                    license_status = comp_lic.status
                    license_tier = comp_lic.tier
                    if comp_lic.plan_name:
                        plan_name = comp_lic.plan_name
                user_lic = db.query(License).filter_by(company_id=comp.id, user_id=u.id, status="active").first()
                if user_lic:
                    user_license_key = user_lic.license_key
                ps_tabs = db.query(PlatformSetting).filter_by(key="company_tab_overrides").first()
                if ps_tabs and isinstance(ps_tabs.value_json, dict):
                    comp_ov = ps_tabs.value_json.get(comp.id)
                    if isinstance(comp_ov, dict):
                        tab_overrides = comp_ov
            except Exception:
                pass
            company_info = {
                "id": comp.id,
                "company_code": comp.company_code,
                "name": comp.name,
                "slug": comp.slug,
                **_portal_urls(comp.slug),
                "logo_url": comp.logo_url,
                "brand_color": comp.brand_color or "#0D9488",
                "industry": comp.industry,
                "city": comp.city,
                "country": comp.country,
                "tagline": comp.tagline,
                "website": comp.website,
                "verification_status": comp.verification_status,
                "is_enterprise": comp.is_enterprise,
                "member_title": cm.title if cm else None,
                "department_name": dept_name,
                "plan_code": plan_code,
                "plan_name": plan_name,
                "license_key": license_key,
                "license_status": license_status,
                "license_tier": license_tier,
                "user_license_key": user_license_key,
                "tab_overrides": tab_overrides,
            }
    pan_id = (
        get_candidate_pan_id(db, u.id)
        if (db is not None and ((u.user_type or "").lower() == "candidate" or "candidate" in ctx.roles))
        else None
    )
    return {
        "id": u.id,
        "email": u.email,
        "mobile": u.mobile,
        "full_name": u.full_name,
        "avatar_url": u.avatar_url,
        "pan_id": pan_id,
        "user_type": u.user_type,
        "roles": ctx.roles,
        "permissions": sorted(ctx.permissions),
        "company_id": ctx.company_id,
        "company": company_info,
        "email_verified": u.email_verified,
        "mobile_verified": u.mobile_verified,
        "mfa_enabled": u.mfa_enabled,
        "preferred_theme": u.preferred_theme,
        "preferred_language": u.preferred_language,
        "privacy_settings": u.privacy_settings or {},
    }


@router.post("/register/candidate", status_code=201)
def register_candidate(payload: RegisterCandidateIn, request: Request, db: Session = Depends(get_db)):
    if not (payload.accept_terms and payload.accept_privacy):
        raise AppError("Terms and privacy policy consent are required", 400, "CONSENT_REQUIRED")
    if db.query(User).filter_by(email=payload.email.lower()).first():
        raise AppError("An account with this email already exists", 409, "EMAIL_EXISTS")
    if payload.mobile and db.query(User).filter_by(mobile=payload.mobile).first():
        raise AppError("An account with this mobile number already exists", 409, "MOBILE_EXISTS")

    now = datetime.now(timezone.utc)
    user = User(
        email=payload.email.lower(),
        mobile=payload.mobile,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        user_type="candidate",
        terms_accepted_at=now,
        privacy_accepted_at=now,
    )
    db.add(user)
    db.flush()

    role = db.query(Role).filter_by(code=ROLE_CANDIDATE).first()
    if role:
        db.add(UserRole(user_id=user.id, role_id=role.id))

    db.add(CandidateProfile(
        user_id=user.id,
        headline="Exploring new opportunities on HireSphere",
        completion_percentage=25,
        referral_code=f"HS{new_uuid()[:6].upper()}",
    ))
    db.add(ConsentRecord(user_id=user.id, consent_type="terms", version="1.0", granted=True, ip_address=request.client.host if request.client else None))
    db.add(ConsentRecord(user_id=user.id, consent_type="privacy", version="1.0", granted=True, ip_address=request.client.host if request.client else None))

    verify_code = generate_otp(6)
    db.add(VerificationToken(
        user_id=user.id, purpose="email_verify", token_hash=hash_token(verify_code),
        expires_at=now + timedelta(hours=24),
    ))
    notify_user(db, user.id, "registration", "Welcome to HireSphere", "Your candidate account is ready. Complete your profile to unlock tailored job matches.", "/profile", send_email=True, recipient_email=user.email)
    tokens = _issue_session_tokens(db, user, request)
    log_audit(db, "auth.register.candidate", "user", user.id, request=request, new_value={"email": user.email})
    db.commit()
    return ok({**tokens, "verification_hint": "Verification code issued (check SMTP configuration)" if not settings.is_smtp_configured else "Sent to email", "dev_verification_code": verify_code if settings.DEBUG else None}, "Candidate account created")


@router.post("/register/employer", status_code=201)
def register_employer(payload: RegisterEmployerIn, request: Request, db: Session = Depends(get_db)):
    if not payload.accept_terms:
        raise AppError("Terms acceptance is required", 400, "CONSENT_REQUIRED")
    if db.query(User).filter_by(email=payload.email.lower()).first():
        raise AppError("An account with this email already exists", 409, "EMAIL_EXISTS")

    now = datetime.now(timezone.utc)
    user = User(
        email=payload.email.lower(),
        mobile=payload.mobile,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        user_type="employer",
        terms_accepted_at=now,
        privacy_accepted_at=now,
    )
    db.add(user)
    db.flush()

    slug = _make_clean_company_slug(db, payload.company_name)
    company = Company(
        name=payload.company_name.strip(),
        slug=slug,
        company_code=generate_unique_company_code(db, payload.company_name),
        owner_user_id=user.id,
        industry=payload.industry,
        company_size=payload.company_size,
        founded_year=payload.founded_year,
        phone=payload.phone or payload.mobile,
        country=payload.country or "India",
        city=payload.city,
        address=payload.address,
        website=payload.website,
        logo_url=payload.logo_url or None,
        brand_color=payload.brand_color or "#0D9488",
        tagline=payload.tagline or None,
        description=payload.description or None,
        culture=payload.culture or None,
        benefits=payload.benefits or [],
        social_links=payload.social_links or {},
        email=payload.email.lower(),
        gst_number=payload.gst_number,
        cin_number=payload.cin_number,
        verification_status="submitted" if (payload.gst_number or payload.cin_number) else "pending",
    )
    db.add(company)
    db.flush()

    if payload.city or payload.address:
        db.add(CompanyBranch(
            company_id=company.id,
            name=(payload.branch_name or f"{payload.city or 'Headquarters'} HQ").strip(),
            city=payload.city or "Bengaluru",
            country=payload.country or "India",
            address=payload.address,
            is_headquarters=True,
        ))
    for dname in [d.strip() for d in (payload.initial_departments or []) if d and d.strip()]:
        db.add(Department(company_id=company.id, name=dname))

    role = db.query(Role).filter_by(code=ROLE_EMPLOYER_OWNER).first()
    if role:
        db.add(UserRole(user_id=user.id, role_id=role.id, company_id=company.id))
    db.add(CompanyMember(company_id=company.id, user_id=user.id, title="Owner", role_code=ROLE_EMPLOYER_OWNER))
    db.add(CompanyVerificationHistory(company_id=company.id, previous_status=None, new_status=company.verification_status, actor_user_id=user.id, reason="Employer self-registration"))
    for code, name, color, order, mapped in DEFAULT_ATS_STAGES:
        db.add(RecruitmentStage(company_id=company.id, code=code, name=name, color=color, sort_order=order, mapped_candidate_status=mapped, is_terminal=code in ("hired", "rejected")))

    urls = _portal_urls(company.slug)
    notify_user(
        db, user.id, "employer_registered",
        f"Company Workspace Created — {company.name}",
        f"{company.name} is registered!\nATS Portal: {urls['ats_url']}\nEmployee HRMS Portal: {urls['hrms_url']}\nComplete verification to publish jobs publicly.",
        "/company", send_email=True, recipient_email=user.email,
    )
    # Notify Master Super Admins of newly registered company for onboarding review
    for admin_u in db.query(User).filter_by(user_type="admin", is_active=True, is_deleted=False).limit(5).all():
        notify_user(db, admin_u.id, "employer_registered", f"New Company Registered: {company.name}", f"{user.full_name} ({user.email}) registered {company.name} from {company.city or 'India'}. ATS: {urls['ats_url']} · HRMS: {urls['hrms_url']}", "/employers")
    tokens = _issue_session_tokens(db, user, request, company_id=company.id)
    log_audit(db, "auth.register.employer", "company", company.id, company_id=company.id, request=request, new_value={"company": company.name, "slug": company.slug, "ats_url": urls["ats_url"], "hrms_url": urls["hrms_url"], "owner_email": user.email, "source": "self_service"})
    db.commit()
    return ok({**tokens, "company": {"id": company.id, "name": company.name, "slug": company.slug, "company_code": company.company_code, **urls, "verification_status": company.verification_status}}, "Employer workspace created with dedicated ATS & HRMS URLs")


@router.post("/login")
def login(payload: LoginIn, request: Request, db: Session = Depends(get_db)):
    email = payload.email.lower()
    user = db.query(User).filter_by(email=email, is_deleted=False).first()
    ip = request.client.host if request.client else None
    ua = (request.headers.get("user-agent") or "")[:490]

    if not user or not verify_password(payload.password, user.password_hash or ""):
        db.add(LoginHistory(user_id=user.id if user else None, email=email, ip_address=ip, user_agent=ua, success=False, failure_reason="invalid_credentials"))
        db.commit()
        raise AppError("Invalid email or password", 401, "INVALID_CREDENTIALS")

    if not user.is_active or user.is_suspended:
        db.add(LoginHistory(user_id=user.id, email=email, ip_address=ip, user_agent=ua, success=False, failure_reason="account_suspended"))
        db.commit()
        raise AppError("Your account has been suspended or deactivated. Contact support.", 403, "ACCOUNT_SUSPENDED")

    if user.mfa_enabled:
        mfa = db.query(MFAMethod).filter_by(user_id=user.id, method_type="totp", is_verified=True).first()
        if mfa:
            if not payload.mfa_code:
                return ok({"mfa_required": True, "email": email}, "MFA verification code required")
            if not verify_totp_code(mfa.secret_encrypted or "", payload.mfa_code):
                db.add(LoginHistory(user_id=user.id, email=email, ip_address=ip, user_agent=ua, auth_method="mfa", success=False, failure_reason="invalid_mfa"))
                db.commit()
                raise AppError("Invalid MFA verification code", 401, "INVALID_MFA")

    # Strict Payment-First & License Key Gate for Employer ATS & Employee HRMS logins
    ctx_check = load_auth_context(db, user)
    if ctx_check.company_id and user.user_type != "admin":
        from app.models import License, PlatformSetting
        from sqlalchemy.orm.attributes import flag_modified

        # 1) Block ALL logins (ATS & HRMS) while onboarding payment is awaiting Master Admin confirmation
        ps_pay = db.query(PlatformSetting).filter_by(key="company_onboarding_payments").first()
        pay_map = dict(ps_pay.value_json or {}) if ps_pay and isinstance(ps_pay.value_json, dict) else {}
        pay_info = pay_map.get(ctx_check.company_id) or {}
        if pay_info and pay_info.get("status") != "confirmed":
            db.add(LoginHistory(user_id=user.id, email=email, ip_address=ip, user_agent=ua, success=False, failure_reason="payment_pending_confirmation"))
            db.commit()
            raise AppError(
                "Payment confirmation is pending. ATS & HRMS portal access will be unlocked only after Master Admin confirms payment and issues your License Key.",
                403,
                "PAYMENT_PENDING_CONFIRMATION",
            )

        # 2) First-time Employer License Key activation gate
        if "employer_owner" in ctx_check.roles or user.user_type == "employer":
            ps_pend = db.query(PlatformSetting).filter_by(key="company_license_pending").first()
            pend_map = dict(ps_pend.value_json or {}) if ps_pend and isinstance(ps_pend.value_json, dict) else {}
            if ctx_check.company_id in pend_map:
                entered = (payload.license_key or "").strip().upper()
                if not entered:
                    raise AppError(
                        "First-time employer login requires your Company License Key issued during onboarding.",
                        403,
                        "LICENSE_KEY_REQUIRED",
                    )
                lic_match = (
                    db.query(License)
                    .filter(
                        License.company_id == ctx_check.company_id,
                        License.status == "active",
                    )
                    .all()
                )
                valid_keys = {(l.license_key or "").strip().upper() for l in lic_match if l.license_key}
                expected = str((pend_map.get(ctx_check.company_id) or {}).get("expected_license_key") or "").strip().upper()
                if expected:
                    valid_keys.add(expected)
                if entered not in valid_keys:
                    db.add(LoginHistory(user_id=user.id, email=email, ip_address=ip, user_agent=ua, success=False, failure_reason="invalid_license_key"))
                    db.commit()
                    raise AppError(
                        "Invalid or inactive Company License Key. Please enter the exact key provided during onboarding.",
                        403,
                        "INVALID_LICENSE_KEY",
                    )
                # Mark company license activated on first valid login
                pend_map.pop(ctx_check.company_id, None)
                ps_pend.value_json = pend_map
                flag_modified(ps_pend, "value_json")

                ps_act = db.query(PlatformSetting).filter_by(key="company_license_activated").first()
                act_map = dict(ps_act.value_json or {}) if ps_act and isinstance(ps_act.value_json, dict) else {}
                act_map[ctx_check.company_id] = {
                    "license_key": entered,
                    "activated_by": user.email,
                    "activated_at": datetime.now(timezone.utc).isoformat(),
                }
                if ps_act:
                    ps_act.value_json = act_map
                    flag_modified(ps_act, "value_json")
                else:
                    db.add(PlatformSetting(key="company_license_activated", category="licensing", value_json=act_map, description="Companies that completed first-time license key activation"))
                log_audit(db, "auth.license.activated", "company", ctx_check.company_id, company_id=ctx_check.company_id, request=request, new_value={"license_key": entered, "owner_email": user.email})

    db.add(LoginHistory(user_id=user.id, email=email, ip_address=ip, user_agent=ua, auth_method="mfa" if user.mfa_enabled else "password", success=True))
    tokens = _issue_session_tokens(db, user, request)
    db.commit()
    return ok(tokens, "Login successful")


@router.post("/refresh")
def refresh_tokens(payload: RefreshIn, request: Request, db: Session = Depends(get_db)):
    decoded = decode_token(payload.refresh_token)
    if not decoded or decoded.get("type") != "refresh":
        raise AppError("Invalid refresh token", 401, "INVALID_REFRESH")
    sess = db.query(UserSession).filter_by(id=decoded.get("sid"), refresh_token_hash=hash_token(payload.refresh_token), is_revoked=False).first()
    if not sess:
        raise AppError("Session expired or revoked", 401, "SESSION_REVOKED")
    user = db.query(User).filter_by(id=sess.user_id, is_deleted=False, is_active=True, is_suspended=False).first()
    if not user:
        raise AppError("User unavailable", 401, "USER_UNAVAILABLE")

    sess.is_revoked = True
    tokens = _issue_session_tokens(db, user, request)
    db.commit()
    return ok(tokens, "Token refreshed")


@router.post("/logout")
def logout(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if auth.session_id:
        sess = db.query(UserSession).filter_by(id=auth.session_id, user_id=auth.user.id).first()
        if sess:
            sess.is_revoked = True
            db.commit()
    return ok(None, "Logged out successfully")


@router.get("/company-portal/{slug}")
def public_company_portal(slug: str, db: Session = Depends(get_db)):
    """Public tenant lookup so /c/<company-slug> renders branded ATS & HRMS login portals."""
    clean = (slug or "").strip().lower()
    comp = (
        db.query(Company)
        .filter(Company.is_deleted.is_(False), Company.slug == clean)
        .first()
    )
    if not comp:
        comp = (
            db.query(Company)
            .filter(Company.is_deleted.is_(False))
            .filter((Company.slug.ilike(f"{clean}%")) | (Company.company_code.ilike(clean)))
            .first()
        )
    if not comp:
        raise AppError("Company portal not found.", 404, "COMPANY_PORTAL_NOT_FOUND")

    from app.models import License, PlatformSetting
    ps_pend = db.query(PlatformSetting).filter_by(key="company_license_pending").first()
    pend_map = (ps_pend.value_json or {}) if ps_pend and isinstance(ps_pend.value_json, dict) else {}
    ps_act = db.query(PlatformSetting).filter_by(key="company_license_activated").first()
    act_map = (ps_act.value_json or {}) if ps_act and isinstance(ps_act.value_json, dict) else {}

    active_lic = (
        db.query(License)
        .filter(License.company_id == comp.id, License.status == "active")
        .order_by(License.created_at.desc())
        .first()
    )
    lic_pending = comp.id in pend_map
    act_info = act_map.get(comp.id) or {}
    lic_activated = (comp.id in act_map) or (not lic_pending and bool(active_lic))
    renews_at = active_lic.expires_at.isoformat() if (active_lic and active_lic.expires_at) else None
    tier_code = (active_lic.tier if active_lic else None) or ""
    hrms_enabled = True
    max_employees = 20 if tier_code == "company_starter" else (100 if tier_code == "company_growth" else -1)
    owner_user = db.query(User).filter_by(id=comp.owner_user_id).first() if comp.owner_user_id else None
    owner_email = (owner_user.email if owner_user else None) or comp.email or ""

    from app.models import Department
    dept_rows = (
        db.query(Department)
        .filter(Department.company_id == comp.id)
        .order_by(Department.name.asc())
        .all()
    )
    department_logins = []
    seen_emails = {owner_email.lower()} if owner_email else set()
    for dept in dept_rows:
        if not dept.head_user_id:
            continue
        head = db.query(User).filter_by(id=dept.head_user_id).first()
        if not head or not head.email:
            continue
        em_low = head.email.lower()
        if em_low in seen_emails:
            continue
        seen_emails.add(em_low)
        department_logins.append({
            "department_name": dept.name,
            "email": head.email,
            "full_name": head.full_name,
        })

    return ok({
        "id": comp.id,
        "name": comp.name,
        "slug": comp.slug,
        "company_code": comp.company_code,
        "owner_email": owner_email,
        "department_logins": department_logins,
        "logo_url": comp.logo_url,
        "brand_color": comp.brand_color or "#0D9488",
        "industry": comp.industry,
        "city": comp.city,
        "country": comp.country,
        "tagline": comp.tagline,
        "license_tier": tier_code,
        "hrms_enabled": hrms_enabled,
        "max_employees": max_employees,
        "license_pending": lic_pending,
        "license_activated": lic_activated,
        "license_activated_at": act_info.get("activated_at"),
        "license_renews_at": renews_at,
        **_portal_urls(comp.slug),
    })


class PublicEmployerOnboardIn(BaseModel):
    invite_token: Optional[str] = None
    company_name: str = Field(min_length=2, max_length=160)
    tagline: Optional[str] = Field(default=None, max_length=240)
    industry: str = Field(default="SaaS & Enterprise", max_length=100)
    company_size: str = Field(default="10-50", max_length=50)
    city: str = Field(default="Bengaluru", max_length=80)
    country: str = Field(default="India", max_length=80)
    gst_number: Optional[str] = Field(default=None, max_length=40)
    brand_color: str = Field(default="#0D9488", max_length=20)
    logo_url: Optional[str] = None
    departments: str = Field(default="Engineering, Talent, Finance")
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    mobile: Optional[str] = Field(default=None, max_length=24)
    password: str = Field(min_length=8, max_length=128)
    license_tier: str = Field(default="company_growth")
    billing_cycle: str = Field(default="annual")
    validity_days: int = Field(default=365, ge=30, le=1825)
    payment_method: str = Field(default="UPI / Bank Transfer")
    payment_reference: str = Field(default="", max_length=120)
    coupon_code: Optional[str] = Field(default=None, max_length=40)


@router.get("/employer-onboarding-info/{token}")
def get_public_onboarding_invite(token: str, db: Session = Depends(get_db)):
    """Validate an employer onboarding invite token and return prefill info."""
    from app.models import PlatformSetting
    ps = db.query(PlatformSetting).filter_by(key="employer_onboarding_invites").first()
    invites = (ps.value_json or {}) if ps and isinstance(ps.value_json, dict) else {}
    inv = invites.get((token or "").strip())
    if not inv:
        raise AppError("This onboarding link is invalid or has expired.", 404, "INVITE_NOT_FOUND")
    return ok({
        "token": token,
        "client_email": inv.get("client_email", ""),
        "company_name": inv.get("company_name", ""),
        "contact_name": inv.get("contact_name", ""),
        "note": inv.get("note", ""),
        "status": inv.get("status", "pending"),
        "created_at": inv.get("created_at"),
        "submitted_at": inv.get("submitted_at"),
    })


@router.post("/employer-onboarding/submit")
def submit_public_employer_onboarding(
    payload: PublicEmployerOnboardIn,
    request: Request,
    db: Session = Depends(get_db),
):
    """Public client submission endpoint. Lands in Master Admin awaiting payment confirmation."""
    import re
    from sqlalchemy.orm.attributes import flag_modified
    from app.models import PlatformSetting, Role, UserRole, CompanyMember, Department

    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email, User.is_deleted.is_(False)).first():
        raise AppError("An account with this owner email already exists.", 409, "EMAIL_EXISTS")

    mobile_clean = (payload.mobile or "").strip() or None
    # Multiple accounts/onboarding requests may share the same mobile number.

    base_slug = re.sub(r"[^a-z0-9]+", "-", payload.company_name.strip().lower()).strip("-") or "company"
    slug = base_slug
    idx = 2
    while db.query(Company).filter(Company.slug == slug).first():
        slug = f"{base_slug}-{idx}"
        idx += 1

    code_base = re.sub(r"[^A-Z0-9]", "", payload.company_name.upper())[:3] or "CMP"
    code = f"{code_base}1"
    cidx = 2
    while db.query(Company).filter(Company.company_code == code).first():
        code = f"{code_base}{cidx}"
        cidx += 1

    owner = User(
        full_name=payload.full_name.strip(),
        email=email,
        mobile=mobile_clean,
        password_hash=hash_password(payload.password),
        user_type="employer",
        email_verified=True,
        is_active=True,
    )
    db.add(owner)
    db.flush()

    owner_role = db.query(Role).filter_by(code="employer_owner").first()
    if owner_role:
        db.add(UserRole(user_id=owner.id, role_id=owner_role.id))

    company = Company(
        name=payload.company_name.strip(),
        slug=slug,
        company_code=code,
        tagline=(payload.tagline or "").strip() or None,
        industry=payload.industry.strip() or "SaaS & Enterprise",
        company_size=payload.company_size.strip() or "10-50",
        city=payload.city.strip() or "Bengaluru",
        country=payload.country.strip() or "India",
        gst_number=(payload.gst_number or "").strip() or None,
        brand_color=payload.brand_color or "#0D9488",
        logo_url=payload.logo_url or None,
        verification_status="pending",
        owner_user_id=owner.id,
        email=email,
        phone=mobile_clean,
    )
    db.add(company)
    db.flush()

    db.add(CompanyMember(company_id=company.id, user_id=owner.id, role_code="employer_owner", title="Owner & Admin", is_active=True))
    dept_list = [d.strip() for d in (payload.departments or "").split(",") if d.strip()] or ["Engineering", "Talent"]
    for dname in dept_list[:10]:
        db.add(Department(company_id=company.id, name=dname))

    # Payment-first gate: ATS/HRMS login stays blocked until Master Admin confirms payment
    from app.licensing.router import compute_checkout_amount
    plan_tier = payload.license_tier or "company_growth"
    billing_cycle = (payload.billing_cycle or "annual").strip().lower()
    if billing_cycle not in ("monthly", "quarterly", "half_yearly", "annual"):
        billing_cycle = "annual"
    pricing = compute_checkout_amount(db, plan_tier, billing_cycle, payload.coupon_code, consume=True)
    plan_label = pricing["plan_name"]
    default_amount = pricing["total_inr"]
    default_days = pricing["validity_days"]

    ps_pay = db.query(PlatformSetting).filter_by(key="company_onboarding_payments").first()
    pay_map = dict(ps_pay.value_json or {}) if ps_pay and isinstance(ps_pay.value_json, dict) else {}
    pay_map[company.id] = {
        "status": "awaiting_payment",
        "tier": plan_tier,
        "billing_cycle": billing_cycle,
        "plan_name": plan_label,
        "base_price_inr": pricing["base_price_inr"],
        "coupon_code": pricing["coupon_code"],
        "discount_inr": pricing["discount_inr"],
        "gst_inr": pricing["gst_inr"],
        "amount_inr": default_amount,
        "validity_days": default_days,
        "payment_method": payload.payment_method or "UPI / Bank Transfer",
        "payment_reference": (payload.payment_reference or "").strip(),
        "source": "client_onboarding_link",
        "invite_token": payload.invite_token or "",
        "confirmed_at": None,
        "confirmed_by": "",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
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

    if payload.invite_token:
        ps_inv = db.query(PlatformSetting).filter_by(key="employer_onboarding_invites").first()
        if ps_inv and isinstance(ps_inv.value_json, dict) and payload.invite_token in ps_inv.value_json:
            inv_map = dict(ps_inv.value_json)
            inv_map[payload.invite_token] = {
                **inv_map[payload.invite_token],
                "status": "submitted",
                "company_id": company.id,
                "company_slug": company.slug,
                "submitted_at": datetime.now(timezone.utc).isoformat(),
            }
            ps_inv.value_json = inv_map
            flag_modified(ps_inv, "value_json")

    urls = _portal_urls(company.slug)
    admins = db.query(User).filter(User.user_type == "admin", User.is_deleted.is_(False)).all()
    for admin_u in admins:
        notify_user(
            db,
            admin_u.id,
            "employer_onboarding_submitted",
            f"Onboarding Form Submitted: {company.name}",
            f"{owner.full_name} ({owner.email}) submitted company onboarding via link. Plan: {plan_label} (₹{default_amount:,}). Ref: {payload.payment_reference or 'Pending'}. Confirm payment to issue License Key.",
            "/employers",
        )

    log_audit(
        db,
        "auth.employer_onboarding.submitted",
        "company",
        company.id,
        company_id=company.id,
        request=request,
        new_value={"company": company.name, "slug": slug, "owner_email": email, "tier": plan_tier, "payment_ref": payload.payment_reference},
    )
    db.commit()
    return ok({
        "company_id": company.id,
        "company_name": company.name,
        "company_code": company.company_code,
        "slug": company.slug,
        "owner_email": owner.email,
        "plan_name": plan_label,
        "amount_inr": default_amount,
        "payment_status": "awaiting_payment",
        **urls,
    }, "Onboarding submitted! Once our team confirms payment, you'll receive your License Key and login credentials by email.")


@router.get("/me")
def me(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    ensure_candidate_pan_id(db, auth.user, auth.roles, commit=True)
    return ok(_serialize_user(auth, db=db))


class OAuthCallbackIn(BaseModel):
    code: str = Field(min_length=4, max_length=2048)
    state: Optional[str] = None
    redirect_uri: Optional[str] = None
    accept_terms: bool = True
    accept_privacy: bool = True


class OAuthConfirmPhotoIn(BaseModel):
    provider: str
    accept: bool
    photo_url: Optional[str] = None


@router.get("/oauth/providers")
def oauth_providers():
    g_state = generate_secure_token(16)
    l_state = generate_secure_token(16)
    g_params = urlencode({
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": settings.GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": "openid email profile",
        "access_type": "offline",
        "prompt": "select_account",
        "state": g_state,
    })
    l_params = urlencode({
        "response_type": "code",
        "client_id": settings.LINKEDIN_CLIENT_ID,
        "redirect_uri": settings.LINKEDIN_REDIRECT_URI,
        "scope": "openid profile email",
        "state": l_state,
    })
    return ok({
        "google": {
            "configured": settings.is_google_oauth_configured,
            "authorize_url": f"https://accounts.google.com/o/oauth2/v2/auth?{g_params}" if settings.is_google_oauth_configured else None,
            "state": g_state if settings.is_google_oauth_configured else None,
            "redirect_uri": settings.GOOGLE_REDIRECT_URI,
            "required_env": ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI"],
        },
        "linkedin": {
            "configured": settings.is_linkedin_oauth_configured,
            "authorize_url": f"https://www.linkedin.com/oauth/v2/authorization?{l_params}" if settings.is_linkedin_oauth_configured else None,
            "state": l_state if settings.is_linkedin_oauth_configured else None,
            "redirect_uri": settings.LINKEDIN_REDIRECT_URI,
            "required_env": ["LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET", "LINKEDIN_REDIRECT_URI"],
        },
    })


@router.post("/oauth/{provider}/callback")
async def oauth_callback(provider: str, payload: OAuthCallbackIn, request: Request, db: Session = Depends(get_db)):
    """Real Google & LinkedIn OpenID Connect code exchange for candidate sign-up / login."""
    prov = provider.strip().lower()
    if prov not in ("google", "linkedin"):
        raise AppError(f"Unsupported OAuth provider '{provider}'", 400, "UNSUPPORTED_PROVIDER")

    if prov == "google":
        if not settings.is_google_oauth_configured:
            raise AppError(
                "Google OAuth is not configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend .env.",
                503,
                "OAUTH_NOT_CONFIGURED",
            )
        token_url = "https://oauth2.googleapis.com/token"
        userinfo_url = "https://openidconnect.googleapis.com/v1/userinfo"
        token_form = {
            "code": payload.code,
            "client_id": settings.GOOGLE_CLIENT_ID,
            "client_secret": settings.GOOGLE_CLIENT_SECRET,
            "redirect_uri": payload.redirect_uri or settings.GOOGLE_REDIRECT_URI,
            "grant_type": "authorization_code",
        }
    else:
        if not settings.is_linkedin_oauth_configured:
            raise AppError(
                "LinkedIn OAuth is not configured yet. Set LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in backend .env.",
                503,
                "OAUTH_NOT_CONFIGURED",
            )
        token_url = "https://www.linkedin.com/oauth/v2/accessToken"
        userinfo_url = "https://api.linkedin.com/v2/userinfo"
        token_form = {
            "grant_type": "authorization_code",
            "code": payload.code,
            "client_id": settings.LINKEDIN_CLIENT_ID,
            "client_secret": settings.LINKEDIN_CLIENT_SECRET,
            "redirect_uri": payload.redirect_uri or settings.LINKEDIN_REDIRECT_URI,
        }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            tok_res = await client.post(token_url, data=token_form, headers={"Accept": "application/json"})
            if tok_res.status_code != 200:
                raise AppError(f"{prov.title()} token exchange failed ({tok_res.status_code})", 400, "OAUTH_TOKEN_ERROR")
            access_tok = tok_res.json().get("access_token")
            if not access_tok:
                raise AppError(f"{prov.title()} did not return an access token", 400, "OAUTH_TOKEN_MISSING")

            ui_res = await client.get(userinfo_url, headers={"Authorization": f"Bearer {access_tok}"})
            if ui_res.status_code != 200:
                raise AppError(f"Failed to fetch {prov.title()} profile info", 400, "OAUTH_PROFILE_ERROR")
            profile = ui_res.json()
    except httpx.RequestError as exc:
        raise AppError(f"Could not reach {prov.title()} OAuth service: {exc}", 502, "OAUTH_NETWORK_ERROR")

    provider_uid = str(profile.get("sub") or profile.get("id") or "").strip()
    email = str(profile.get("email") or "").strip().lower()
    full_name = str(profile.get("name") or f"{profile.get('given_name', '')} {profile.get('family_name', '')}").strip() or email.split("@")[0]
    avatar_url = profile.get("picture")
    if not provider_uid or not email:
        raise AppError(f"{prov.title()} profile is missing required email or user ID", 400, "OAUTH_PROFILE_INCOMPLETE")

    oauth_row = db.query(OAuthAccount).filter_by(provider=prov, provider_user_id=provider_uid).first()
    user = db.query(User).filter_by(id=oauth_row.user_id, is_deleted=False).first() if oauth_row else None
    is_new_user = False

    if not user:
        user = db.query(User).filter_by(email=email, is_deleted=False).first()

    now = datetime.now(timezone.utc)
    photo_confirmation_required = bool(avatar_url and avatar_url != (user.avatar_url if user else None))
    if not user:
        if not (payload.accept_terms and payload.accept_privacy):
            raise AppError("Terms and privacy policy consent are required", 400, "CONSENT_REQUIRED")
        is_new_user = True
        # Store provider photo as pending until the user explicitly confirms updating it
        user = User(
            email=email,
            full_name=full_name[:200],
            avatar_url=None,
            password_hash=None,
            user_type="candidate",
            email_verified=bool(profile.get("email_verified", True)),
            terms_accepted_at=now,
            privacy_accepted_at=now,
        )
        db.add(user)
        db.flush()

        role = db.query(Role).filter_by(code=ROLE_CANDIDATE).first()
        if role:
            db.add(UserRole(user_id=user.id, role_id=role.id))

        db.add(CandidateProfile(
            user_id=user.id,
            headline="Exploring new opportunities on HireSphere",
            completion_percentage=30,
            linkedin_url=profile.get("profile") if prov == "linkedin" else None,
            referral_code=f"HS{new_uuid()[:6].upper()}",
        ))
        db.add(ConsentRecord(user_id=user.id, consent_type="terms", version="1.0", granted=True, ip_address=request.client.host if request.client else None))
        db.add(ConsentRecord(user_id=user.id, consent_type="privacy", version="1.0", granted=True, ip_address=request.client.host if request.client else None))
        notify_user(db, user.id, "registration", f"Welcome via {prov.title()}!", "Your free HireSphere candidate account is ready. Browse jobs freely and finish your profile anytime.", "/jobs")
    elif not user.is_active or user.is_suspended:
        raise AppError("Your account has been suspended or deactivated. Contact support.", 403, "ACCOUNT_SUSPENDED")

    pdata = {
        "name": full_name,
        "picture": avatar_url,
        "email_verified": profile.get("email_verified"),
        "pending_photo_url": avatar_url if photo_confirmation_required else None,
        "photo_confirmed": False if photo_confirmation_required else True,
    }
    if not oauth_row:
        db.add(OAuthAccount(
            user_id=user.id,
            provider=prov,
            provider_user_id=provider_uid,
            email=email,
            profile_data=pdata,
        ))
    else:
        oauth_row.email = email
        oauth_row.profile_data = pdata

    db.add(LoginHistory(
        user_id=user.id,
        email=user.email,
        ip_address=request.client.host if request.client else None,
        user_agent=(request.headers.get("user-agent") or "")[:490],
        auth_method=f"oauth_{prov}",
        success=True,
    ))
    tokens = _issue_session_tokens(db, user, request)
    log_audit(db, f"auth.oauth.{prov}.{'register' if is_new_user else 'login'}", "user", user.id, request=request, new_value={"provider": prov, "email": user.email})
    db.commit()
    return ok({
        **tokens,
        "provider": prov,
        "is_new_user": is_new_user,
        "photo_confirmation_required": photo_confirmation_required,
        "suggested_photo_url": avatar_url if photo_confirmation_required else None,
    }, f"{'Registered' if is_new_user else 'Signed in'} with {prov.title()}")


@router.post("/oauth/confirm-photo")
def confirm_oauth_photo(payload: OAuthConfirmPhotoIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    """Explicitly confirm or skip syncing the candidate's profile photo from Google or LinkedIn."""
    prov = payload.provider.strip().lower()
    if prov not in ("google", "linkedin"):
        raise AppError("Unsupported OAuth provider", 400, "UNSUPPORTED_PROVIDER")
    acct = db.query(OAuthAccount).filter_by(user_id=auth.user.id, provider=prov).first()
    if not acct:
        raise AppError(f"No linked {prov.title()} account found", 404, "OAUTH_ACCOUNT_NOT_FOUND")
    pdata = dict(acct.profile_data or {})
    provider_photo = pdata.get("pending_photo_url") or pdata.get("picture")
    if payload.accept:
        if not provider_photo:
            raise AppError(f"No profile photo available from {prov.title()}", 400, "NO_PROVIDER_PHOTO")
        auth.user.avatar_url = provider_photo
        pdata["photo_confirmed"] = True
        pdata["pending_photo_url"] = None
        msg = f"Profile photo updated from {prov.title()}!"
    else:
        pdata["photo_confirmed"] = False
        pdata["pending_photo_url"] = None
        msg = "Kept your current profile photo."
    acct.profile_data = pdata
    log_audit(db, f"auth.oauth.{prov}.photo_{'confirmed' if payload.accept else 'skipped'}", "user", auth.user.id, auth=auth)
    db.commit()
    return ok({"avatar_url": auth.user.avatar_url, "user": _serialize_user(auth, db=db)}, msg)


@router.get("/oauth/linked")
def list_linked_oauth(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(OAuthAccount).filter_by(user_id=auth.user.id).all()
    return ok([
        {
            "id": r.id,
            "provider": r.provider,
            "email": r.email,
            "picture": (r.profile_data or {}).get("picture"),
            "pending_photo_url": (r.profile_data or {}).get("pending_photo_url"),
            "photo_confirmed": (r.profile_data or {}).get("photo_confirmed"),
            "linked_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ])


@router.post("/request-otp")
def request_otp(purpose: str = "mobile_otp", auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    code = generate_otp(6)
    db.add(VerificationToken(
        user_id=auth.user.id, purpose=purpose, token_hash=hash_token(code),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
    ))
    db.commit()
    return ok({
        "purpose": purpose,
        "delivery_mode": "smtp" if settings.is_smtp_configured else "log_only_no_credentials",
        "dev_code": code if settings.DEBUG else None,
    }, "Verification code issued")


@router.post("/verify-token")
def verify_user_token(payload: VerifyTokenIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    tok = (
        db.query(VerificationToken)
        .filter_by(user_id=auth.user.id, purpose=payload.purpose, token_hash=hash_token(payload.token))
        .filter(VerificationToken.used_at.is_(None))
        .first()
    )
    if not tok or tok.expires_at < datetime.now(timezone.utc):
        raise AppError("Invalid or expired verification code", 400, "INVALID_CODE")
    tok.used_at = datetime.now(timezone.utc)
    if payload.purpose == "email_verify":
        auth.user.email_verified = True
    elif payload.purpose == "mobile_otp":
        auth.user.mobile_verified = True
    db.commit()
    return ok({"email_verified": auth.user.email_verified, "mobile_verified": auth.user.mobile_verified}, "Verification complete")


@router.post("/forgot-password")
def forgot_password(email: EmailStr, db: Session = Depends(get_db)):
    user = db.query(User).filter_by(email=email.lower(), is_deleted=False).first()
    raw = generate_secure_token(24)
    if user:
        db.add(VerificationToken(
            user_id=user.id, purpose="password_reset", token_hash=hash_token(raw),
            expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
        ))
        db.commit()
    return ok({"dev_reset_token": raw if (settings.DEBUG and user) else None}, "If the email exists, a password reset link has been issued.")


@router.post("/reset-password")
def reset_password(payload: ResetPasswordIn, db: Session = Depends(get_db)):
    tok = (
        db.query(VerificationToken)
        .filter_by(purpose="password_reset", token_hash=hash_token(payload.token))
        .filter(VerificationToken.used_at.is_(None))
        .first()
    )
    if not tok or tok.expires_at < datetime.now(timezone.utc):
        raise AppError("Invalid or expired reset token", 400, "INVALID_RESET_TOKEN")
    user = db.query(User).filter_by(id=tok.user_id).first()
    if not user:
        raise AppError("User not found", 404, "NOT_FOUND")
    user.password_hash = hash_password(payload.new_password)
    tok.used_at = datetime.now(timezone.utc)
    db.query(UserSession).filter_by(user_id=user.id).update({"is_revoked": True})
    db.commit()
    return ok(None, "Password updated and active sessions revoked")


class ChangePasswordIn(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter_by(id=auth.user.id).first()
    if not user or not verify_password(payload.current_password, user.password_hash or ""):
        raise AppError("Current password is incorrect.", 400, "INVALID_CURRENT_PASSWORD")
    if payload.current_password == payload.new_password:
        raise AppError("New password must be different from your current password.", 400, "SAME_PASSWORD")
    user.password_hash = hash_password(payload.new_password)
    from app.core.deps import notify_user
    notify_user(
        db,
        user.id,
        "password_changed",
        "Your HireSphere Password Was Changed",
        (
            f"Hi {user.full_name},\n\n"
            f"The password for your account ({user.email}) was successfully changed at "
            f"{datetime.now(timezone.utc).strftime('%d %b %Y, %H:%M UTC')}.\n\n"
            f"If you did not make this change, please contact your company administrator or HireSphere Support immediately."
        ),
        "/settings",
        send_email=True,
        recipient_email=user.email,
    )
    log_audit(db, "auth.password.changed", "user", user.id, auth=auth, company_id=auth.company_id)
    db.commit()
    return ok({"updated": True, "email_sent_to": user.email}, f"Password changed successfully! Confirmation email sent to {user.email}.")


@router.post("/mfa/setup")
def mfa_setup(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    secret = generate_totp_secret()
    existing = db.query(MFAMethod).filter_by(user_id=auth.user.id, method_type="totp").first()
    if existing:
        existing.secret_encrypted = secret
        existing.is_verified = False
    else:
        db.add(MFAMethod(user_id=auth.user.id, method_type="totp", secret_encrypted=secret, is_verified=False))
    db.commit()
    return ok({"secret": secret, "provisioning_uri": get_totp_uri(secret, auth.user.email)}, "Scan in authenticator app and confirm code")


@router.post("/mfa/verify")
def mfa_verify(payload: MFACodeIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    mfa = db.query(MFAMethod).filter_by(user_id=auth.user.id, method_type="totp").first()
    if not mfa or not verify_totp_code(mfa.secret_encrypted or "", payload.code):
        raise AppError("Invalid TOTP code", 400, "INVALID_MFA")
    mfa.is_verified = True
    auth.user.mfa_enabled = True
    log_audit(db, "auth.mfa.enabled", "user", auth.user.id, auth=auth)
    db.commit()
    return ok({"mfa_enabled": True}, "MFA enabled successfully")


@router.post("/mfa/disable")
def mfa_disable(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    db.query(MFAMethod).filter_by(user_id=auth.user.id).delete()
    auth.user.mfa_enabled = False
    log_audit(db, "auth.mfa.disabled", "user", auth.user.id, auth=auth)
    db.commit()
    return ok({"mfa_enabled": False}, "MFA disabled")


@router.get("/sessions")
def list_sessions(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(UserSession).filter_by(user_id=auth.user.id).order_by(UserSession.created_at.desc()).limit(25).all()
    return ok([
        {
            "id": s.id,
            "ip_address": s.ip_address,
            "user_agent": s.user_agent,
            "device_label": s.device_label,
            "is_revoked": s.is_revoked,
            "is_current": s.id == auth.session_id,
            "last_active_at": s.last_active_at.isoformat() if s.last_active_at else None,
        }
        for s in rows
    ])


@router.delete("/sessions/{session_id}")
def revoke_session(session_id: str, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    sess = db.query(UserSession).filter_by(id=session_id, user_id=auth.user.id).first()
    if not sess:
        raise AppError("Session not found", 404, "NOT_FOUND")
    sess.is_revoked = True
    db.commit()
    return ok(None, "Session revoked")


@router.get("/login-history")
def login_history(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(LoginHistory).filter_by(user_id=auth.user.id).order_by(LoginHistory.created_at.desc()).limit(30).all()
    return ok([
        {
            "id": h.id,
            "ip_address": h.ip_address,
            "auth_method": h.auth_method,
            "success": h.success,
            "failure_reason": h.failure_reason,
            "created_at": h.created_at.isoformat() if h.created_at else None,
        }
        for h in rows
    ])


@router.put("/privacy")
def update_privacy(payload: PrivacyUpdateIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    auth.user.privacy_settings = payload.privacy_settings
    if payload.preferred_theme in ("light", "dark"):
        auth.user.preferred_theme = payload.preferred_theme
    if payload.preferred_language:
        auth.user.preferred_language = payload.preferred_language
    db.commit()
    return ok(_serialize_user(auth, db=db), "Preferences saved")


@router.post("/consents")
def record_consent(payload: ConsentIn, request: Request, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    c = ConsentRecord(
        user_id=auth.user.id, consent_type=payload.consent_type, version=payload.version,
        granted=payload.granted, ip_address=request.client.host if request.client else None,
    )
    db.add(c)
    db.commit()
    return ok({"id": c.id, "consent_type": c.consent_type, "granted": c.granted}, "Consent updated")


@router.get("/data-export")
def export_my_data(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    consents = db.query(ConsentRecord).filter_by(user_id=auth.user.id).all()
    log_audit(db, "privacy.data_export", "user", auth.user.id, auth=auth)
    db.commit()
    return ok({
        "user": _serialize_user(auth),
        "consents": [{"type": c.consent_type, "granted": c.granted, "version": c.version, "at": c.created_at.isoformat()} for c in consents],
        "exported_at": datetime.now(timezone.utc).isoformat(),
    }, "Personal data export ready")


@router.post("/data-deletion-request")
def request_data_deletion(payload: DataDeletionIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    req = DataDeletionRequest(user_id=auth.user.id, reason=payload.reason, status="requested")
    db.add(req)
    log_audit(db, "privacy.deletion_requested", "user", auth.user.id, auth=auth)
    db.commit()
    return ok({"id": req.id, "status": req.status}, "Data deletion request recorded for compliance review")


@router.post("/deactivate")
def deactivate_account(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    auth.user.is_active = False
    db.query(UserSession).filter_by(user_id=auth.user.id).update({"is_revoked": True})
    log_audit(db, "auth.account.deactivated", "user", auth.user.id, auth=auth)
    db.commit()
    return ok(None, "Account deactivated")
