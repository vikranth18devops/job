"""Idempotent database seeder for HireSphere development and demo environments.

All seed accounts use the password: HireSphere@2026!
Never use real personal information in seed data.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.constants import (
    ALL_ROLES,
    DEFAULT_ATS_STAGES,
    PERMISSION_CATALOG,
    ROLE_CANDIDATE,
    ROLE_CONTENT_MODERATOR,
    ROLE_EMPLOYER_ADMIN,
    ROLE_EMPLOYER_OWNER,
    ROLE_FINANCE_ADMIN,
    ROLE_HIRING_MANAGER,
    ROLE_HR_MANAGER,
    ROLE_INTERVIEWER,
    ROLE_MASTER_SUPER_ADMIN,
    ROLE_PERMISSIONS,
    ROLE_PLATFORM_ADMIN,
    ROLE_RECRUITER,
    ROLE_SUPPORT_ADMIN,
)
from app.core.security import hash_password
from app.core.types import new_uuid
from app.models import (
    AgencyPlacement,
    AIConfiguration,
    AIModel,
    AIProvider,
    Application,
    ApplicationStatusHistory,
    Assessment,
    AssessmentQuestion,
    AuditLog,
    Banner,
    CampusCampaign,
    CandidateAssessment,
    CandidateCertification,
    CandidateEducation,
    CandidateExperience,
    CandidatePreference,
    CandidateProfile,
    CandidateProject,
    CandidateSkill,
    CandidateTag,
    CMSPage,
    College,
    Company,
    CompanyBranch,
    CompanyMember,
    CompanyReview,
    CompanyVerificationHistory,
    ConsentRecord,
    Coupon,
    CreditTransaction,
    Department,
    EnterpriseContract,
    Industry,
    IntegrationConfig,
    Interview,
    InterviewFeedback,
    Interviewer,
    Invoice,
    Job,
    JobBenefit,
    JobCategory,
    JobPostingCredit,
    JobQuestion,
    JobSkill,
    License,
    LicenseAuditEvent,
    Location,
    ModerationCase,
    MonetizationConfig,
    Notification,
    NotificationTemplate,
    Offer,
    OnboardingChecklist,
    OnboardingTask,
    Payment,
    Permission,
    PlanEntitlement,
    PlatformSetting,
    RecruitmentStage,
    Resume,
    RevenueStream,
    Role,
    RolePermission,
    SavedJob,
    SkillTaxonomy,
    StaffingAgency,
    Subscription,
    SubscriptionPlan,
    SupportTicket,
    TalentPool,
    TalentPoolMember,
    User,
    UserRole,
)

DEMO_PASSWORD = "HireSphere@2026!"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def seed_rbac(db: Session) -> tuple[dict[str, Role], dict[str, Permission]]:
    perms: dict[str, Permission] = {}
    for code, module, desc in PERMISSION_CATALOG:
        p = db.query(Permission).filter_by(code=code).first()
        if not p:
            p = Permission(code=code, module=module, description=desc)
            db.add(p)
            db.flush()
        perms[code] = p

    roles: dict[str, Role] = {}
    for code, name, desc, is_tenant in ALL_ROLES:
        r = db.query(Role).filter_by(code=code).first()
        if not r:
            r = Role(code=code, name=name, description=desc, is_system=True, is_tenant_role=is_tenant)
            db.add(r)
            db.flush()
        roles[code] = r

    for role_code, perm_codes in ROLE_PERMISSIONS.items():
        role = roles[role_code]
        existing = {rp.permission_id for rp in db.query(RolePermission).filter_by(role_id=role.id).all()}
        for pc in perm_codes:
            p = perms.get(pc)
            if p and p.id not in existing:
                db.add(RolePermission(role_id=role.id, permission_id=p.id))

    db.flush()
    return roles, perms


def _ensure_user(db: Session, roles: dict[str, Role], email: str, full_name: str, user_type: str, role_code: str, company_id: str | None = None, mobile: str | None = None) -> User:
    u = db.query(User).filter_by(email=email).first()
    if not u:
        u = User(
            email=email,
            mobile=mobile,
            full_name=full_name,
            password_hash=hash_password(DEMO_PASSWORD),
            user_type=user_type,
            email_verified=True,
            mobile_verified=bool(mobile),
            terms_accepted_at=_now(),
            privacy_accepted_at=_now(),
        )
        db.add(u)
        db.flush()
        db.add(ConsentRecord(user_id=u.id, consent_type="terms", version="1.0", granted=True))
        db.add(ConsentRecord(user_id=u.id, consent_type="privacy", version="1.0", granted=True))

    role = roles[role_code]
    existing = db.query(UserRole).filter_by(user_id=u.id, role_id=role.id, company_id=company_id).first()
    if not existing:
        db.add(UserRole(user_id=u.id, role_id=role.id, company_id=company_id))
    db.flush()
    return u


def seed_monetization(db: Session) -> dict[str, SubscriptionPlan]:
    if not db.query(MonetizationConfig).filter_by(key="global").first():
        db.add(MonetizationConfig(
            key="global",
            model_a_subscriptions_enabled=True,
            model_b_free_mode_enabled=True,
            model_c_pay_per_job_enabled=True,
            model_d_enterprise_enabled=True,
            free_job_posting_limit=3,
            free_recruiter_seat_limit=2,
            single_job_price_inr=1999,
            featured_job_price_inr=4999,
            urgent_hiring_price_inr=2999,
            single_job_price_usd=29,
            default_tax_pct=18.0,
        ))

    plan_defs = [
        ("free", "Free Forever", "free", "Start hiring with essential ATS features at zero cost.", "monthly", 0, 0, 0, 1, False, {
            "job_postings": 3, "recruiter_seats": 2, "resume_db_views": 25, "ai_credits": 15, "analytics_level": 1, "api_access": 0, "sso": 0,
        }),
        ("starter", "Starter Studio", "starter", "For fast-growing Indian startups building their first core team.", "monthly", 4999, 69, 14, 2, False, {
            "job_postings": 10, "recruiter_seats": 5, "resume_db_views": 250, "ai_credits": 100, "analytics_level": 2, "api_access": 0, "sso": 0,
        }),
        ("professional", "Professional Growth", "professional", "Full ATS, interview scorecards, Talent CRM, and AI matching.", "monthly", 14999, 199, 14, 3, True, {
            "job_postings": 35, "recruiter_seats": 15, "resume_db_views": 1200, "ai_credits": 500, "analytics_level": 3, "api_access": 1, "sso": 0,
        }),
        ("business", "Business Scale", "business", "Multi-branch hiring, assessments, offers, and onboarding workflows.", "quarterly", 39999, 499, 14, 4, False, {
            "job_postings": 100, "recruiter_seats": 40, "resume_db_views": 5000, "ai_credits": 2000, "analytics_level": 4, "api_access": 1, "sso": 1,
        }),
        ("enterprise", "Enterprise Custom", "enterprise", "Unlimited hiring with white-label, SSO, dedicated SLA, and API.", "annual", 299999, 3999, 30, 5, False, {
            "job_postings": -1, "recruiter_seats": -1, "resume_db_views": -1, "ai_credits": -1, "analytics_level": 5, "api_access": 1, "sso": 1,
        }),
    ]
    plans: dict[str, SubscriptionPlan] = {}
    for code, name, tier, desc, cycle, inr, usd, trial, order, featured, ents in plan_defs:
        p = db.query(SubscriptionPlan).filter_by(code=code).first()
        if not p:
            p = SubscriptionPlan(
                code=code, name=name, tier=tier, description=desc, billing_cycle=cycle,
                price_inr=inr, price_usd=usd, trial_days=trial, sort_order=order, is_featured=featured,
                country_pricing={"IN": {"currency": "INR", "amount": inr}, "US": {"currency": "USD", "amount": usd}},
            )
            db.add(p)
            db.flush()
            for fk, lv in ents.items():
                db.add(PlanEntitlement(plan_id=p.id, feature_key=fk, limit_value=lv, is_enabled=(lv != 0)))
        plans[code] = p

    for code, desc, dtype, val in [
        ("LAUNCH25", "Launch festival 25% off any paid plan", "percent", 25.0),
        ("INDIA1000", "Flat INR 1,000 off pay-per-job credit bundles", "fixed", 1000.0),
    ]:
        if not db.query(Coupon).filter_by(code=code).first():
            db.add(Coupon(code=code, description=desc, discount_type=dtype, discount_value=val, max_uses=500))

    streams = [
        ("featured_candidates", "Featured Candidate Profiles", 499, "Boost visibility in recruiter search results"),
        ("sponsored_jobs", "Sponsored Job Campaigns", 6999, "Top-of-feed marketplace placement for 30 days"),
        ("campus_hiring_pack", "Campus Hiring Suite", 24999, "Bulk onboarding, college campaigns & drive analytics"),
        ("agency_pack", "Staffing Agency Workspace", 14999, "Multi-client submissions & commission tracker"),
        ("assessment_pack", "Proctored Assessment Credits", 2999, "100 coding and aptitude test invitations"),
        ("white_label_license", "White-Label Branding Add-On", 49999, "Custom domain, logos, and email branding"),
    ]
    for code, name, price, desc in streams:
        if not db.query(RevenueStream).filter_by(code=code).first():
            db.add(RevenueStream(code=code, name=name, price_inr=price, description=desc, is_enabled=True))

    db.flush()
    return plans


def seed_taxonomy(db: Session) -> None:
    categories = [
        ("Software Engineering", "software-engineering", "code"),
        ("Data & AI", "data-ai", "sparkles"),
        ("Product & Design", "product-design", "layers"),
        ("Growth & Marketing", "growth-marketing", "trending-up"),
        ("Finance & Ops", "finance-ops", "landmark"),
        ("People & HR", "people-hr", "users"),
        ("Sales & Partnerships", "sales-partnerships", "handshake"),
        ("Cloud & DevSecOps", "cloud-devsecops", "shield"),
    ]
    for name, slug, icon in categories:
        if not db.query(JobCategory).filter_by(slug=slug).first():
            db.add(JobCategory(name=name, slug=slug, icon=icon))

    for ind in ["FinTech", "SaaS & Enterprise", "E-Commerce", "HealthTech", "AI & Robotics", "CleanTech", "EdTech", "Consulting"]:
        slug = ind.lower().replace(" & ", "-").replace(" ", "-")
        if not db.query(Industry).filter_by(slug=slug).first():
            db.add(Industry(name=ind, slug=slug))

    skills = [
        ("Python", "Engineering"), ("TypeScript", "Engineering"), ("React", "Engineering"),
        ("FastAPI", "Engineering"), ("PostgreSQL", "Data"), ("Kubernetes", "Cloud"),
        ("AWS", "Cloud"), ("Azure", "Cloud"), ("Docker", "Cloud"), ("Redis", "Engineering"),
        ("Go", "Engineering"), ("Java", "Engineering"), ("Node.js", "Engineering"),
        ("Tailwind CSS", "Design"), ("Figma", "Design"), ("SQL", "Data"),
        ("Machine Learning", "AI"), ("LLMs & RAG", "AI"), ("Product Strategy", "Product"),
        ("System Design", "Engineering"), ("Pytest", "QA"), ("Playwright", "QA"),
    ]
    for sname, scat in skills:
        if not db.query(SkillTaxonomy).filter_by(name=sname).first():
            db.add(SkillTaxonomy(name=sname, category=scat))

    locs = [
        ("Bengaluru", "Karnataka", "India"), ("Hyderabad", "Telangana", "India"),
        ("Mumbai", "Maharashtra", "India"), ("Pune", "Maharashtra", "India"),
        ("Gurugram", "Haryana", "India"), ("Chennai", "Tamil Nadu", "India"),
        ("Noida", "Uttar Pradesh", "India"), ("Remote", "Global", "Global"),
        ("Singapore", "Central", "Singapore"), ("London", "England", "United Kingdom"),
    ]
    for city, state, country in locs:
        if not db.query(Location).filter_by(city=city, country=country).first():
            db.add(Location(city=city, state=state, country=country))
    db.flush()


def seed_ai_and_platform(db: Session) -> None:
    providers = [
        ("openai", "OpenAI", "https://api.openai.com/v1", bool(settings.OPENAI_API_KEY)),
        ("azure_openai", "Azure OpenAI", settings.AZURE_OPENAI_ENDPOINT or "", bool(settings.AZURE_OPENAI_API_KEY and settings.AZURE_OPENAI_ENDPOINT)),
        ("anthropic", "Anthropic Claude", "https://api.anthropic.com", bool(settings.ANTHROPIC_API_KEY)),
        ("gemini", "Google Gemini", "https://generativelanguage.googleapis.com", bool(settings.GEMINI_API_KEY)),
        ("local", "Local OpenAI-Compatible", settings.LOCAL_LLM_BASE_URL or "http://localhost:11434/v1", bool(settings.LOCAL_LLM_BASE_URL)),
    ]
    for code, name, endpoint, configured in providers:
        if not db.query(AIProvider).filter_by(code=code).first():
            db.add(AIProvider(code=code, name=name, endpoint_url=endpoint, is_enabled=configured, credentials_configured=configured))

    models = [
        ("openai", "gpt-4o-mini", "GPT-4o Mini", 4096, 0.0006),
        ("openai", "gpt-4o", "GPT-4o", 4096, 0.005),
        ("anthropic", "claude-3-5-sonnet-20241022", "Claude 3.5 Sonnet", 4096, 0.003),
        ("gemini", "gemini-2.0-flash", "Gemini 2.0 Flash", 4096, 0.0004),
        ("azure_openai", "gpt-4o-deployment", "Azure GPT-4o Deployment", 4096, 0.005),
        ("local", "llama3.1:8b", "Llama 3.1 8B (Local)", 4096, 0.0),
    ]
    for pcode, mid, dname, mtok, cost in models:
        if not db.query(AIModel).filter_by(provider_code=pcode, model_id=mid).first():
            db.add(AIModel(provider_code=pcode, model_id=mid, display_name=dname, max_tokens=mtok, cost_per_1k_tokens=cost))

    features = [
        ("resume_parse", "openai", "gpt-4o-mini"),
        ("jd_generate", "openai", "gpt-4o-mini"),
        ("match_score", "gemini", "gemini-2.0-flash"),
        ("interview_questions", "anthropic", "claude-3-5-sonnet-20241022"),
        ("suspicious_job", "openai", "gpt-4o-mini"),
        ("resume_improve", "openai", "gpt-4o-mini"),
    ]
    for fk, pp, pm in features:
        if not db.query(AIConfiguration).filter_by(feature_key=fk).first():
            db.add(AIConfiguration(feature_key=fk, primary_provider=pp, primary_model=pm, fallback_provider="deterministic_fallback", is_enabled=True))

    integrations = [
        ("google_oauth", "Google OAuth 2.0", "auth", settings.is_google_oauth_configured, ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]),
        ("linkedin_oauth", "LinkedIn OAuth", "auth", settings.is_linkedin_oauth_configured, ["LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"]),
        ("razorpay", "Razorpay (India Payments)", "payments", settings.is_razorpay_configured, ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"]),
        ("stripe", "Stripe (Global Payments)", "payments", settings.is_stripe_configured, ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]),
        ("smtp_email", "SMTP Email Delivery", "messaging", settings.is_smtp_configured, ["SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD"]),
        ("whatsapp_business", "WhatsApp Business API", "messaging", bool(settings.WHATSAPP_ACCESS_TOKEN), ["WHATSAPP_API_URL", "WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"]),
        ("google_meet", "Google Workspace & Meet", "video", bool(settings.GOOGLE_CALENDAR_CREDENTIALS_JSON), ["GOOGLE_CALENDAR_CREDENTIALS_JSON"]),
        ("ms_teams", "Microsoft 365 & Teams", "video", bool(settings.MICROSOFT_CLIENT_SECRET), ["MICROSOFT_TENANT_ID", "MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET"]),
    ]
    for code, name, cat, ok_flag, req in integrations:
        if not db.query(IntegrationConfig).filter_by(code=code).first():
            db.add(IntegrationConfig(
                code=code, name=name, category=cat, is_enabled=ok_flag,
                credentials_status="configured" if ok_flag else "missing_credentials",
                required_env_vars=req,
            ))

    templates = [
        ("application_received", "Application Confirmation", "email", "We received your application for {{job_title}}", "Hi {{candidate_name}}, your application for {{job_title}} at {{company_name}} has been received.", ["candidate_name", "job_title", "company_name"]),
        ("interview_scheduled", "Interview Scheduled", "email", "Interview Invitation: {{job_title}} at {{company_name}}", "Hi {{candidate_name}}, your {{round_type}} interview is scheduled on {{scheduled_at}} via {{mode}}.", ["candidate_name", "job_title", "company_name", "round_type", "scheduled_at", "mode"]),
        ("offer_released", "Offer Released", "email", "Congratulations! Offer from {{company_name}}", "Hi {{candidate_name}}, {{company_name}} has released an offer for {{designation}}.", ["candidate_name", "company_name", "designation"]),
        ("employer_verified", "Employer Verified", "email", "Your company {{company_name}} is verified", "Congratulations! {{company_name}} is now verified to publish jobs on HireSphere.", ["company_name"]),
    ]
    for code, name, chan, subj, body, ph in templates:
        if not db.query(NotificationTemplate).filter_by(code=code).first():
            db.add(NotificationTemplate(code=code, name=name, channel=chan, subject=subj, body_template=body, placeholders=ph))

    pages = [
        ("about", "About HireSphere", "HireSphere is India's modern multi-tenant AI-powered job marketplace and enterprise ATS designed for high-trust hiring."),
        ("privacy-policy", "Privacy & DPDP Notice", "HireSphere aligns with India's Digital Personal Data Protection principles: explicit consent, purpose limitation, access controls, data export, and deletion rights."),
        ("terms", "Terms of Service", "Use of HireSphere is governed by fair hiring, anti-spam, and human-in-the-loop AI governance standards."),
    ]
    for slug, title, content in pages:
        if not db.query(CMSPage).filter_by(slug=slug).first():
            db.add(CMSPage(slug=slug, title=title, content=content, status="published"))

    if db.query(Banner).count() == 0:
        db.add(Banner(
            title="Discover India's Boldest Engineering & AI Teams",
            subtitle="Verified employers, transparent INR & USD compensation bands, and explainable skill matching.",
            cta_text="Explore Roles",
            cta_url="/jobs",
            portal="candidate",
            is_active=True,
        ))

    defaults = [
        ("branding", {"name": "HireSphere", "theme": "Aurora Teal & Ember", "primary_color": "#0D9488", "accent_color": "#F97316", "secondary_color": "#4F46E5"}),
        ("policy", {"unverified_employer_can_publish": False, "default_currency": "INR", "default_country": "IN", "dpdp_retention_days": 730}),
        ("auth", {"mfa_optional": True, "password_min_length": 8, "session_ttl_minutes": 60}),
        ("licensing", {"enforce_company_and_recruiter_licenses": True, "candidates_always_free": True}),
    ]
    for key, val in defaults:
        if not db.query(PlatformSetting).filter_by(key=key).first():
            db.add(PlatformSetting(key=key, category=key, value_json=val, description=f"Default {key} configuration"))
    db.flush()


def run_seed(db: Session) -> None:
    roles, _ = seed_rbac(db)
    plans = seed_monetization(db)
    seed_taxonomy(db)
    seed_ai_and_platform(db)

    # Admin users (covering all 5 admin roles)
    super_admin = _ensure_user(db, roles, "admin@hiresphere.in", "Aarav Deshmukh", "admin", ROLE_MASTER_SUPER_ADMIN, mobile="+919800000001")
    _ensure_user(db, roles, "platform.admin@hiresphere.in", "Meera Nair", "admin", ROLE_PLATFORM_ADMIN)
    _ensure_user(db, roles, "finance@hiresphere.in", "Siddharth Joshi", "admin", ROLE_FINANCE_ADMIN)
    _ensure_user(db, roles, "support@hiresphere.in", "Ananya Verma", "admin", ROLE_SUPPORT_ADMIN)
    _ensure_user(db, roles, "moderator@hiresphere.in", "Rohan Kulkarni", "admin", ROLE_CONTENT_MODERATOR)

    # Ensure licensing policy setting always exists
    if not db.query(PlatformSetting).filter_by(key="licensing").first():
        db.add(PlatformSetting(
            key="licensing", category="licensing",
            value_json={"enforce_company_and_recruiter_licenses": True, "candidates_always_free": True},
            description="Company & Recruiter license enforcement",
        ))
        db.flush()

    # If companies already exist, ensure demo licenses exist too, then return (idempotent)
    if db.query(Company).count() > 0:
        if db.query(License).count() == 0:
            c1_ex = db.query(Company).filter_by(slug="kalaveda-technologies").first()
            c2_ex = db.query(Company).filter_by(slug="vayupay-financial").first()
            rec_ex = db.query(User).filter_by(email="recruiter@kalaveda.example.in").first()
            if c1_ex:
                db.add(License(
                    license_key="HS-CMP-KALA-2026-ENT1", license_type="company", tier="company_enterprise",
                    plan_name="Enterprise Unlimited License", company_id=c1_ex.id, status="active",
                    max_recruiter_seats=-1, max_active_jobs=-1, max_candidate_views=-1,
                    price_inr=249999, billing_cycle="annual", issued_at=_now() - timedelta(days=40),
                    valid_from=_now() - timedelta(days=40), expires_at=_now() + timedelta(days=325),
                    issued_by_id=super_admin.id, notes="Enterprise multi-branch license for KalaVeda Technologies",
                ))
            if c2_ex:
                db.add(License(
                    license_key="HS-CMP-VAYU-2026-GRW1", license_type="company", tier="company_growth",
                    plan_name="Growth Company License", company_id=c2_ex.id, status="active",
                    max_recruiter_seats=15, max_active_jobs=50, max_candidate_views=2000,
                    price_inr=59999, billing_cycle="annual", issued_at=_now() - timedelta(days=12),
                    valid_from=_now() - timedelta(days=12), expires_at=_now() + timedelta(days=353),
                    issued_by_id=super_admin.id, notes="Annual growth license for VayuPay Financial",
                ))
            if rec_ex and c1_ex:
                db.add(License(
                    license_key="HS-REC-ARJN-2026-PRO1", license_type="recruiter", tier="recruiter_pro",
                    plan_name="Pro Recruiter License", company_id=c1_ex.id, user_id=rec_ex.id, status="active",
                    max_recruiter_seats=1, max_active_jobs=30, max_candidate_views=1000,
                    price_inr=11999, billing_cycle="annual", issued_at=_now() - timedelta(days=30),
                    valid_from=_now() - timedelta(days=30), expires_at=_now() + timedelta(days=335),
                    issued_by_id=super_admin.id, notes="Assigned individual seat for Senior Technical Recruiter",
                ))
            db.add(License(
                license_key="HS-CMP-DEMO-2026-KEY1", license_type="company", tier="company_starter",
                plan_name="Starter Company License (Unassigned)", status="pending",
                max_recruiter_seats=5, max_active_jobs=15, max_candidate_views=500,
                price_inr=19999, billing_cycle="annual", issued_at=_now(),
                valid_from=_now(), expires_at=_now() + timedelta(days=365),
                issued_by_id=super_admin.id, notes="Redeemable demo license key for activation testing",
            ))
        db.commit()
        return

    # Companies
    c1 = Company(
        name="KalaVeda Technologies", slug="kalaveda-technologies", industry="AI & Robotics",
        company_size="250-1000", founded_year=2019, website="https://kalaveda.example.in",
        email="talent@kalaveda.example.in", phone="+918040001234",
        logo_url="/api/v1/employers/company/logo/kalaveda.svg", brand_color="#2D2A6E",
        tagline="Applied AI infrastructure engineered from Bengaluru to the world.",
        description="KalaVeda builds multilingual enterprise AI copilots, low-latency retrieval engines, and developer tooling trusted across 14 countries.",
        culture="High ownership, crisp writing, hybrid Tue-Thu studio rhythm, and generous learning budgets.",
        benefits=["Health & Parent Cover", "ESOP Pool", "Annual Learning Stipend", "Flexible Hybrid", "Home Office Grant"],
        social_links={"linkedin": "https://linkedin.com/company/kalaveda-demo", "github": "https://github.com/kalaveda-demo"},
        country="India", city="Bengaluru", address="Indiranagar 100ft Road, Bengaluru 560038",
        gst_number="29AABCK1234A1Z5", cin_number="U72900KA2019PTC123456",
        verification_status="verified", verified_at=_now() - timedelta(days=45), verified_by_id=super_admin.id,
        is_enterprise=True, rating_avg=4.6, review_count=2,
    )
    c2 = Company(
        name="VayuPay Financial", slug="vayupay-financial", industry="FinTech",
        company_size="100-250", founded_year=2021, website="https://vayupay.example.in",
        email="careers@vayupay.example.in", phone="+912240005678",
        logo_url="/api/v1/employers/company/logo/vayupay.svg", brand_color="#0F766E",
        tagline="Instant cross-border treasury & UPI automation for modern CFOs.",
        description="VayuPay powers real-time settlements, GST-native reconciliation, and treasury workflows for 8,000+ Indian SMEs.",
        culture="Bias for clarity, pragmatic architecture, and customer-obsessed sprints.",
        benefits=["Top-Quartile Salary", "Performance Bonus", "Wellness Allowance", "Team Offsites"],
        country="India", city="Mumbai", address="Bandra Kurla Complex, Mumbai 400051",
        gst_number="27AABCV5678B1Z2", cin_number="U65999MH2021PTC234567",
        verification_status="verified", verified_at=_now() - timedelta(days=20), verified_by_id=super_admin.id,
        rating_avg=4.3, review_count=1,
    )
    c3 = Company(
        name="Sahyadri CleanGrid", slug="sahyadri-cleangrid", industry="CleanTech",
        company_size="50-100", founded_year=2023, website="https://sahyadricleangrid.example.in",
        email="hr@sahyadricleangrid.example.in",
        logo_url="/api/v1/employers/company/logo/sahyadri.svg", brand_color="#E86A17",
        tagline="Smart solar micro-grid telemetry for rural and industrial India.",
        description="IoT energy forecasting and battery orchestration startup based in Pune.",
        country="India", city="Pune", address="Baner Road, Pune 411045",
        gst_number="27AADCS9999K1Z8", verification_status="submitted",
    )
    db.add_all([c1, c2, c3])
    db.flush()

    for comp in (c1, c2, c3):
        db.add(CompanyVerificationHistory(
            company_id=comp.id, previous_status="pending", new_status=comp.verification_status,
            actor_user_id=super_admin.id, reason="Initial onboarding review",
        ))
        for code, name, color, order, mapped in DEFAULT_ATS_STAGES:
            db.add(RecruitmentStage(
                company_id=comp.id, code=code, name=name, color=color, sort_order=order,
                mapped_candidate_status=mapped, is_terminal=code in ("hired", "rejected"),
            ))

    # Branches & departments
    db.add_all([
        CompanyBranch(company_id=c1.id, name="Bengaluru HQ", city="Bengaluru", address="Indiranagar 100ft Rd", is_headquarters=True),
        CompanyBranch(company_id=c1.id, name="Hyderabad AI Lab", city="Hyderabad", address="HITEC City Phase 2"),
        CompanyBranch(company_id=c2.id, name="Mumbai HQ", city="Mumbai", address="BKC Tower 4", is_headquarters=True),
        CompanyBranch(company_id=c3.id, name="Pune Studio", city="Pune", address="Baner High St", is_headquarters=True),
    ])
    d_eng = Department(company_id=c1.id, name="Platform Engineering", description="Core APIs, distributed systems & infra")
    d_ai = Department(company_id=c1.id, name="Applied AI", description="Model serving, evaluation & RAG pipelines")
    d_des = Department(company_id=c1.id, name="Product Design", description="Design systems & research")
    d_fin = Department(company_id=c2.id, name="Payments Core", description="Ledger, UPI & banking rails")
    db.add_all([d_eng, d_ai, d_des, d_fin])
    db.flush()

    # Employer users (covering ALL 6 employer roles)
    emp_owner = _ensure_user(db, roles, "employer@kalaveda.example.in", "Kavya Sundaram", "employer", ROLE_EMPLOYER_OWNER, c1.id, "+919800000010")
    emp_admin = _ensure_user(db, roles, "admin@kalaveda.example.in", "Vikramaditya Rao", "employer", ROLE_EMPLOYER_ADMIN, c1.id)
    hr_mgr = _ensure_user(db, roles, "hr@kalaveda.example.in", "Priya Menon", "employer", ROLE_HR_MANAGER, c1.id)
    recruiter = _ensure_user(db, roles, "recruiter@kalaveda.example.in", "Arjun Malhotra", "employer", ROLE_RECRUITER, c1.id)
    hiring_mgr = _ensure_user(db, roles, "hm@kalaveda.example.in", "Divya Krishnan", "employer", ROLE_HIRING_MANAGER, c1.id)
    interviewer = _ensure_user(db, roles, "interviewer@kalaveda.example.in", "Nikhil Shetty", "employer", ROLE_INTERVIEWER, c1.id)
    emp2_owner = _ensure_user(db, roles, "employer@vayupay.example.in", "Rhea Kapoor", "employer", ROLE_EMPLOYER_OWNER, c2.id)
    emp3_owner = _ensure_user(db, roles, "employer@sahyadri.example.in", "Omkar Patil", "employer", ROLE_EMPLOYER_OWNER, c3.id)

    c1.owner_user_id = emp_owner.id
    c2.owner_user_id = emp2_owner.id
    c3.owner_user_id = emp3_owner.id
    db.add_all([
        CompanyMember(company_id=c1.id, user_id=emp_owner.id, department_id=d_eng.id, title="VP Talent & Founder Office", role_code=ROLE_EMPLOYER_OWNER),
        CompanyMember(company_id=c1.id, user_id=emp_admin.id, department_id=d_eng.id, title="People Ops Admin", role_code=ROLE_EMPLOYER_ADMIN),
        CompanyMember(company_id=c1.id, user_id=hr_mgr.id, department_id=d_eng.id, title="HR Manager", role_code=ROLE_HR_MANAGER),
        CompanyMember(company_id=c1.id, user_id=recruiter.id, department_id=d_ai.id, title="Senior Technical Recruiter", role_code=ROLE_RECRUITER),
        CompanyMember(company_id=c1.id, user_id=hiring_mgr.id, department_id=d_eng.id, title="Director of Engineering", role_code=ROLE_HIRING_MANAGER),
        CompanyMember(company_id=c1.id, user_id=interviewer.id, department_id=d_ai.id, title="Staff ML Engineer", role_code=ROLE_INTERVIEWER),
        CompanyMember(company_id=c2.id, user_id=emp2_owner.id, department_id=d_fin.id, title="Co-Founder & COO", role_code=ROLE_EMPLOYER_OWNER),
        CompanyMember(company_id=c3.id, user_id=emp3_owner.id, title="Founder", role_code=ROLE_EMPLOYER_OWNER),
    ])

    # Subscriptions, Credits, Enterprise Contract & Invoices
    sub1 = Subscription(
        company_id=c1.id, plan_id=plans["enterprise"].id, status="active", billing_cycle="annual",
        current_period_start=_now() - timedelta(days=40), current_period_end=_now() + timedelta(days=325),
        currency="INR", amount=299999,
    )
    sub2 = Subscription(
        company_id=c2.id, plan_id=plans["professional"].id, status="active", billing_cycle="monthly",
        current_period_start=_now() - timedelta(days=12), current_period_end=_now() + timedelta(days=18),
        currency="INR", amount=14999,
    )
    db.add_all([sub1, sub2])
    db.flush()

    db.add(EnterpriseContract(
        company_id=c1.id, contract_number="HS-ENT-2026-001", annual_value=299999, currency="INR",
        job_posting_limit=-1, recruiter_seat_limit=50, branches_limit=10, sso_enabled=True,
        white_label_enabled=True, api_access_enabled=True, sla_tier="99.95% Dedicated",
        start_date="2026-11-01", end_date="2027-10-31", status="active",
        custom_terms="Dedicated solutions architect + custom ATS webhook integration.",
    ))
    db.add_all([
        JobPostingCredit(company_id=c1.id, credit_type="featured", balance=12, total_purchased=15),
        JobPostingCredit(company_id=c2.id, credit_type="standard", balance=5, total_purchased=8),
        CreditTransaction(company_id=c2.id, credit_type="standard", delta=8, balance_after=8, reason="Initial bundle purchase"),
    ])

    inv1 = Invoice(
        invoice_number="INV-2026-1001", company_id=c1.id, subscription_id=sub1.id,
        description="Enterprise Custom Annual Plan", subtotal=299999, tax_amount=54000, total_amount=353999,
        currency="INR", status="paid", paid_at=_now() - timedelta(days=40),
        line_items=[{"label": "Enterprise Custom (Annual)", "amount": 299999}],
    )
    inv2 = Invoice(
        invoice_number="INV-2026-1002", company_id=c2.id, subscription_id=sub2.id,
        description="Professional Growth Monthly Plan", subtotal=14999, tax_amount=2700, total_amount=17699,
        currency="INR", status="paid", paid_at=_now() - timedelta(days=12),
        line_items=[{"label": "Professional Growth (Monthly)", "amount": 14999}],
    )
    db.add_all([inv1, inv2])
    db.flush()
    db.add_all([
        Payment(company_id=c1.id, invoice_id=inv1.id, provider="manual_enterprise", idempotency_key="seed-pay-1", amount=353999, currency="INR", status="captured", purpose="enterprise"),
        Payment(company_id=c2.id, invoice_id=inv2.id, provider="razorpay", idempotency_key="seed-pay-2", amount=17699, currency="INR", status="captured", purpose="subscription"),
    ])

    # Candidates
    cand_specs = [
        ("candidate@hiresphere.in", "Isha Chatterjee", "+919811100001", "Senior Full-Stack Engineer · React, FastAPI & Distributed Systems", "Bengaluru", 5.5, "Nimbus Cloud", "Senior Software Engineer", ["Python", "FastAPI", "React", "TypeScript", "PostgreSQL", "Docker", "AWS", "Redis"]),
        ("rahul.sen@example.in", "Rahul Sen", "+919811100002", "Staff ML Engineer · LLM Systems & RAG Pipelines", "Hyderabad", 7.0, "Vertex Labs", "Lead AI Engineer", ["Python", "Machine Learning", "LLMs & RAG", "Kubernetes", "PostgreSQL", "AWS"]),
        ("neha.bhat@example.in", "Neha Bhat", "+919811100003", "Principal Product Designer · Design Systems & SaaS", "Mumbai", 6.2, "Palette Studio", "Lead Designer", ["Figma", "Tailwind CSS", "Product Strategy", "React", "TypeScript"]),
        ("karthik.iyer@example.in", "Karthik Iyer", "+919811100004", "Cloud & DevSecOps Architect · K8s, Terraform, Zero-Trust", "Pune", 8.0, "Sentinel Infra", "DevSecOps Lead", ["Kubernetes", "Docker", "AWS", "Azure", "Python", "System Design"]),
    ]
    candidates: list[tuple[User, CandidateProfile, Resume]] = []
    for email, name, mobile, headline, city, exp, emp, desig, skills in cand_specs:
        u = _ensure_user(db, roles, email, name, "candidate", ROLE_CANDIDATE, mobile=mobile)
        cp = CandidateProfile(
            user_id=u.id, headline=headline, city=city, current_location=f"{city}, India",
            summary=f"Impact-driven professional with {exp} years building scalable products across high-growth teams.",
            total_experience_years=exp, current_employer=emp, current_designation=desig,
            notice_period_days=30, availability="30 Days", languages=["English", "Hindi"],
            achievements=["Scaled core platform to 12M+ monthly active users", "Mentored 8 engineers across squads"],
            github_url=f"https://github.com/{name.lower().replace(' ', '')}",
            linkedin_url=f"https://linkedin.com/in/{name.lower().replace(' ', '')}",
            visibility="public", is_verified=True, completion_percentage=90, resume_score=84,
            referral_code=f"HS{new_uuid()[:6].upper()}",
        )
        db.add(cp)
        db.flush()
        for sk in skills:
            db.add(CandidateSkill(candidate_id=cp.id, name=sk, skill_type="technical", proficiency="advanced", years=max(1.0, exp - 1)))
        db.add(CandidateExperience(
            candidate_id=cp.id, company_name=emp, designation=desig, location=city,
            start_date="2023-04", is_current=True, description="Architected mission-critical features and led technical reviews.",
        ))
        db.add(CandidateEducation(
            candidate_id=cp.id, qualification="B.Tech", field_of_study="Computer Science",
            university="NIT Surathkal", passing_year=2019, grade="8.7 CGPA",
        ))
        db.add(CandidateCertification(candidate_id=cp.id, name="AWS Solutions Architect", issuer="Amazon Web Services", issue_year=2024))
        db.add(CandidateProject(candidate_id=cp.id, title="PulseTrace Observability", description="Open-source distributed tracing dashboard.", tech_stack=skills[:3]))
        db.add(CandidatePreference(
            candidate_id=cp.id, desired_designation=desig, desired_industry="SaaS & Enterprise",
            desired_locations=[city, "Remote"], expected_salary_min=2200000, expected_salary_max=3800000,
            currency="INR", employment_types=["full_time"], work_modes=["hybrid", "remote"],
        ))
        res = Resume(
            candidate_id=cp.id, title=f"{name} - Primary Resume 2026", is_primary=True, source="builder",
            resume_score=84, builder_data={"name": name, "headline": headline, "skills": skills, "experience_years": exp},
        )
        db.add(res)
        db.flush()
        candidates.append((u, cp, res))

    # Jobs
    job_specs = [
        ("HS-2026-101", c1, "Staff Full-Stack Engineer", "Platform Engineering", "Software Engineering", "AI & Robotics", "Bengaluru", "hybrid", "full_time", 4, 8, 3200000, 4800000, "INR", "published", True, False, False, ["Python", "FastAPI", "React", "TypeScript", "PostgreSQL", "Docker"]),
        ("HS-2026-102", c1, "Applied AI / RAG Architect", "Applied AI", "Data & AI", "AI & Robotics", "Hyderabad", "hybrid", "full_time", 4, 9, 3600000, 5600000, "INR", "published", True, True, False, ["Python", "LLMs & RAG", "Machine Learning", "PostgreSQL", "AWS"]),
        ("HS-2026-103", c1, "Design Systems Lead", "Product Design", "Product & Design", "AI & Robotics", "Bengaluru", "remote", "full_time", 4, 8, 2600000, 4000000, "INR", "published", False, False, False, ["Figma", "Tailwind CSS", "React", "Product Strategy"]),
        ("HS-2026-104", c2, "Principal Backend Engineer (Payments)", "Payments Core", "Software Engineering", "FinTech", "Mumbai", "hybrid", "full_time", 5, 10, 3800000, 5800000, "INR", "published", True, True, False, ["Go", "PostgreSQL", "Redis", "Kubernetes", "System Design"]),
        ("HS-2026-105", c2, "Platform Security & DevSecOps Lead", "Payments Core", "Cloud & DevSecOps", "FinTech", "Pune", "hybrid", "full_time", 5, 9, 3000000, 4600000, "INR", "published", False, False, False, ["Kubernetes", "Docker", "AWS", "Azure", "Python"]),
        ("HS-2026-106", c1, "Global Solutions Engineer (EMEA/APAC)", "Platform Engineering", "Software Engineering", "SaaS & Enterprise", "Remote", "remote", "full_time", 3, 7, 85000, 125000, "USD", "published", True, False, False, ["TypeScript", "Python", "AWS", "System Design"]),
        ("HS-2026-107", c2, "FinTech Data Analyst", "Payments Core", "Data & AI", "FinTech", "Mumbai", "office", "full_time", 2, 5, 1400000, 2200000, "INR", "published", False, False, False, ["SQL", "Python", "Machine Learning"]),
        ("HS-2026-108", c1, "Frontend Engineering Intern", "Platform Engineering", "Software Engineering", "AI & Robotics", "Bengaluru", "hybrid", "internship", 0, 1, 600000, 840000, "INR", "published", False, False, True, ["React", "TypeScript", "Tailwind CSS"]),
        ("HS-2026-109", c2, "QA Automation Engineer (Playwright)", "Payments Core", "Software Engineering", "FinTech", "Gurugram", "hybrid", "full_time", 2, 5, 1600000, 2400000, "INR", "published", False, False, False, ["Playwright", "Pytest", "TypeScript", "Python"]),
        ("HS-2026-110", c1, "Technical Recruiter (AI Hiring)", "Platform Engineering", "People & HR", "AI & Robotics", "Bengaluru", "hybrid", "contract", 2, 6, 1200000, 1800000, "INR", "published", False, False, False, ["Product Strategy", "System Design"]),
        ("HS-2026-111", c1, "Product Manager — Enterprise ATS", "Product Design", "Product & Design", "SaaS & Enterprise", "Bengaluru", "hybrid", "full_time", 4, 8, 3000000, 4400000, "INR", "draft", False, False, False, ["Product Strategy", "SQL", "Figma"]),
        ("HS-2026-112", c3, "IoT Firmware Engineer (Grid)", "Engineering", "Software Engineering", "CleanTech", "Pune", "office", "full_time", 2, 5, 1500000, 2200000, "INR", "pending_approval", False, False, False, ["Python", "Docker", "AWS"]),
    ]
    jobs: list[Job] = []
    for ref, comp, title, dept, cat, ind, city, wmode, etype, mn_e, mx_e, smin, smax, curr, st, feat, urg, campus, sks in job_specs:
        j = Job(
            reference_id=ref, company_id=comp.id, title=title, department_name=dept, category_name=cat,
            industry=ind, country="Global" if city == "Remote" else "India", city=city, work_mode=wmode,
            employment_type=etype, min_experience=mn_e, max_experience=mx_e,
            salary_min=smin, salary_max=smax, currency=curr, vacancies=2, status=st,
            is_featured=feat, is_urgent=urg, is_campus=campus,
            recruiter_id=recruiter.id if comp.id == c1.id else emp2_owner.id,
            hiring_manager_id=hiring_mgr.id if comp.id == c1.id else emp2_owner.id,
            created_by_id=emp_owner.id if comp.id == c1.id else emp2_owner.id,
            published_at=_now() - timedelta(days=5) if st == "published" else None,
            expires_at=_now() + timedelta(days=45),
            joining_timeline="Immediate to 45 Days",
            description=(
                f"Join {comp.name} as a {title} in {city}. You will architect high-reliability systems, "
                "collaborate closely with product and design leads, and ship measurable outcomes for thousands of teams."
            ),
            responsibilities=[
                "Own end-to-end architecture, implementation, and production quality.",
                "Partner with cross-functional engineers, designers, and stakeholders.",
                "Mentor peers through thoughtful design reviews and code craft.",
            ],
            education_requirement="B.Tech / M.Tech / Equivalent practical experience",
            views_count=140 if feat else 48,
            billing_source="enterprise" if comp.id == c1.id else "subscription",
        )
        db.add(j)
        db.flush()
        for idx, sk in enumerate(sks):
            db.add(JobSkill(job_id=j.id, name=sk, is_required=(idx < 4)))
        db.add_all([JobBenefit(job_id=j.id, label="Health Insurance"), JobBenefit(job_id=j.id, label="Learning Budget")])
        db.add(JobQuestion(job_id=j.id, question_text="What is your current notice period?", question_type="text", is_required=True))
        jobs.append(j)

    # Applications across ATS stages
    app1 = Application(
        job_id=jobs[0].id, company_id=c1.id, candidate_id=candidates[0][1].id, resume_id=candidates[0][2].id,
        assigned_recruiter_id=recruiter.id, status="interview_scheduled", current_stage_code="technical_interview",
        cover_letter="Excited to bring 5.5 years of FastAPI, React, and PostgreSQL architecture to KalaVeda.",
        source="portal", match_score=94,
        match_explanation={"matched_skills": ["Python", "FastAPI", "React", "TypeScript", "PostgreSQL", "Docker"], "missing_skills": [], "mode": "deterministic_fallback"},
    )
    app2 = Application(
        job_id=jobs[1].id, company_id=c1.id, candidate_id=candidates[1][1].id, resume_id=candidates[1][2].id,
        assigned_recruiter_id=recruiter.id, status="shortlisted", current_stage_code="shortlisted",
        source="referral", match_score=91,
        match_explanation={"matched_skills": ["Python", "LLMs & RAG", "Machine Learning", "PostgreSQL", "AWS"], "missing_skills": [], "mode": "deterministic_fallback"},
    )
    app3 = Application(
        job_id=jobs[2].id, company_id=c1.id, candidate_id=candidates[2][1].id, resume_id=candidates[2][2].id,
        assigned_recruiter_id=recruiter.id, status="offer_released", current_stage_code="offer_released",
        source="portal", match_score=88,
        match_explanation={"matched_skills": ["Figma", "Tailwind CSS", "React", "Product Strategy"], "missing_skills": [], "mode": "deterministic_fallback"},
    )
    app4 = Application(
        job_id=jobs[4].id, company_id=c2.id, candidate_id=candidates[3][1].id, resume_id=candidates[3][2].id,
        assigned_recruiter_id=emp2_owner.id, status="applied", current_stage_code="new_applications",
        source="portal", match_score=92,
        match_explanation={"matched_skills": ["Kubernetes", "Docker", "AWS", "Azure", "Python"], "missing_skills": [], "mode": "deterministic_fallback"},
    )
    db.add_all([app1, app2, app3, app4])
    db.flush()
    jobs[0].applications_count = 1
    jobs[1].applications_count = 1
    jobs[2].applications_count = 1
    jobs[4].applications_count = 1

    for ap in (app1, app2, app3, app4):
        db.add(ApplicationStatusHistory(application_id=ap.id, previous_status=None, new_status="applied", note="Application submitted via Candidate Portal"))
    db.add(ApplicationStatusHistory(application_id=app1.id, previous_status="applied", new_status="shortlisted", changed_by_id=recruiter.id, note="Strong FastAPI + React systems fit"))
    db.add(ApplicationStatusHistory(application_id=app1.id, previous_status="shortlisted", new_status="interview_scheduled", changed_by_id=recruiter.id, note="Technical round scheduled"))

    # Saved job for primary candidate
    db.add(SavedJob(candidate_id=candidates[0][1].id, job_id=jobs[3].id))

    # Interviews
    iv1 = Interview(
        company_id=c1.id, application_id=app1.id, job_id=jobs[0].id, candidate_id=candidates[0][1].id,
        title="System Design & FastAPI Deep Dive", round_type="technical",
        scheduled_at=_now() + timedelta(days=2, hours=3), duration_minutes=60,
        mode="google_meet", meeting_link="https://meet.google.com/new", status="scheduled",
        created_by_id=recruiter.id,
    )
    iv2 = Interview(
        company_id=c1.id, application_id=app3.id, job_id=jobs[2].id, candidate_id=candidates[2][1].id,
        title="Design Critique & Culture Panel", round_type="manager",
        scheduled_at=_now() - timedelta(days=3), duration_minutes=45,
        mode="teams", status="completed", recommendation="strong_hire", created_by_id=hr_mgr.id,
    )
    db.add_all([iv1, iv2])
    db.flush()
    db.add_all([
        Interviewer(interview_id=iv1.id, user_id=interviewer.id, role_label="Lead Technical Panelist"),
        Interviewer(interview_id=iv2.id, user_id=hiring_mgr.id, role_label="Hiring Manager"),
        InterviewFeedback(
            interview_id=iv2.id, reviewer_user_id=hiring_mgr.id, evaluation_type="culture",
            technical_score=5, communication_score=5, problem_solving_score=5, overall_rating=5.0,
            recommendation="strong_hire", strengths="Crisp systems thinking and impeccable UI craft.",
        ),
    ])

    # Assessment
    asmt = Assessment(
        company_id=c1.id, title="Full-Stack Architecture Challenge",
        description="Evaluate REST API design, SQL indexing, and React state management.",
        assessment_type="technical", duration_minutes=30, passing_score=60, created_by_id=hiring_mgr.id,
    )
    db.add(asmt)
    db.flush()
    db.add_all([
        AssessmentQuestion(assessment_id=asmt.id, prompt="Which HTTP status code indicates an idempotent conflict during resource creation?", question_type="mcq", options=["200", "201", "409", "503"], correct_answer="409", points=25),
        AssessmentQuestion(assessment_id=asmt.id, prompt="What PostgreSQL feature accelerates JSONB key-value lookups?", question_type="mcq", options=["GIN index", "Hash ring", "Foreign table", "Sequence"], correct_answer="GIN index", points=25),
        AssessmentQuestion(assessment_id=asmt.id, prompt="Why should JWT refresh tokens be stored hashed in the database?", question_type="mcq", options=["Faster sorting", "Prevents token theft if DB leaks", "Shorter URLs", "CORS compliance"], correct_answer="Prevents token theft if DB leaks", points=25),
        AssessmentQuestion(assessment_id=asmt.id, prompt="Which React pattern prevents unnecessary refetch waterfalls?", question_type="mcq", options=["Inline eval", "TanStack Query caching & parallel queries", "Global window variables", "Direct DOM mutation"], correct_answer="TanStack Query caching & parallel queries", points=25),
    ])
    db.add(CandidateAssessment(
        assessment_id=asmt.id, company_id=c1.id, candidate_id=candidates[0][1].id,
        application_id=app1.id, status="assigned", due_at=_now() + timedelta(days=5),
    ))

    # Talent CRM
    tag_hot = CandidateTag(company_id=c1.id, name="Strong Systems", color="#0F766E")
    tag_ai = CandidateTag(company_id=c1.id, name="AI Specialist", color="#7C3AED")
    db.add_all([tag_hot, tag_ai])
    pool1 = TalentPool(company_id=c1.id, name="Bengaluru Staff Engineers", description="Passive senior engineers for Q1/Q2 2027 requisitions.", segment="Engineering", created_by_id=recruiter.id)
    db.add(pool1)
    db.flush()
    db.add(TalentPoolMember(pool_id=pool1.id, candidate_id=candidates[0][1].id, note="Met during PyCon India; strong distributed systems depth.", engagement_status="hot"))
    db.add(TalentPoolMember(pool_id=pool1.id, candidate_id=candidates[1][1].id, note="Ideal for future Principal AI role.", engagement_status="warm"))

    # Offer & Onboarding
    offer = Offer(
        company_id=c1.id, application_id=app3.id, job_id=jobs[2].id, candidate_id=candidates[2][1].id,
        designation="Design Systems Lead", compensation_annual=3600000, currency="INR",
        bonus_details="10% annual performance bonus + ESOP grant worth INR 8,00,000 over 4 years",
        joining_date="2027-01-18", status="released", approved_by_id=hiring_mgr.id, released_at=_now() - timedelta(days=1),
        offer_letter_body="Dear Neha, we are delighted to extend this formal offer to join KalaVeda Technologies as Design Systems Lead.",
        required_documents=["Government ID", "Previous Experience Letters", "Educational Transcripts"],
    )
    db.add(offer)
    db.flush()
    ob = OnboardingChecklist(
        company_id=c1.id, offer_id=offer.id, candidate_id=candidates[2][1].id,
        assigned_hr_id=hr_mgr.id, joining_date="2027-01-18", status="in_progress", progress_pct=33,
    )
    db.add(ob)
    db.flush()
    db.add_all([
        OnboardingTask(checklist_id=ob.id, title="Collect signed offer letter", category="documents", is_completed=True),
        OnboardingTask(checklist_id=ob.id, title="Provision laptop & SSO workspace", category="it", is_completed=False),
        OnboardingTask(checklist_id=ob.id, title="Schedule Day-1 engineering orientation", category="orientation", is_completed=False),
    ])

    # Company Reviews, Campus, Staffing Agency
    db.add_all([
        CompanyReview(company_id=c1.id, author_user_id=candidates[0][0].id, rating=5, title="Sharp engineering bar with real autonomy", pros="Transparent roadmap, great peers, hybrid flexibility.", cons="Fast pace requires crisp prioritization."),
        CompanyReview(company_id=c1.id, author_user_id=candidates[1][0].id, rating=4, title="Exciting AI problem space", pros="Strong compute budget and research mindset.", cons="Interview process has 4 rounds."),
        CompanyReview(company_id=c2.id, author_user_id=candidates[3][0].id, rating=4, title="Solid FinTech fundamentals", pros="Strong ownership and clear compensation.", cons="Occasional sprint spikes during compliance audits."),
    ])
    col = College(name="IIT Madras", city="Chennai", state="Tamil Nadu", placement_officer_email="placement@iitm.example.edu", verified=True, student_count=1800)
    db.add(col)
    db.flush()
    db.add(CampusCampaign(company_id=c1.id, college_id=col.id, title="Winter 2027 Graduate AI Drive", drive_date="2027-01-25", target_roles=["Frontend Engineering Intern", "ML Research Trainee"], applicants_count=142, selected_count=12, status="active"))
    ag = StaffingAgency(name="Shakti Executive Search", email="desk@shaktisearch.example.in", commission_rate_pct=10.0, client_company_ids=[c1.id, c2.id])
    db.add(ag)
    db.flush()
    db.add(AgencyPlacement(agency_id=ag.id, company_id=c1.id, job_id=jobs[0].id, candidate_name="Samarth Desai", stage="interviewing", commission_amount=380000, currency="INR"))

    # Notifications, Support Tickets, Moderation, Audit Logs
    db.add_all([
        Notification(user_id=candidates[0][0].id, event_type="interview_scheduled", title="Interview Scheduled", body="Your technical round with KalaVeda Technologies is confirmed in 2 days.", action_url="/interviews"),
        Notification(user_id=emp_owner.id, event_type="application_received", title="New High-Match Application", body="Isha Chatterjee applied for Staff Full-Stack Engineer (94% advisory skill match).", action_url="/applications"),
        Notification(user_id=super_admin.id, event_type="employer_verification", title="Employer Verification Pending", body="Sahyadri CleanGrid submitted GST & verification details for review.", action_url="/employers"),
    ])
    db.add(SupportTicket(
        ticket_number="HS-TKT-1042", user_id=emp2_owner.id, company_id=c2.id,
        category="billing", priority="medium", status="open",
        subject="GST Invoice download query for FY 2026-27",
        description="Please confirm our BKC GSTIN appears on monthly Razorpay invoices.",
        sla_due_at=_now() + timedelta(hours=24),
    ))
    db.add(ModerationCase(
        resource_type="job", resource_id=jobs[11].id, reason="First-time employer job pending verification approval",
        severity="low", status="open",
    ))
    db.add(AuditLog(
        actor_user_id=super_admin.id, actor_email=super_admin.email, actor_role=ROLE_MASTER_SUPER_ADMIN,
        action="platform.seed.completed", resource_type="system", resource_id="initial",
        previous_value=None, new_value={"roles": 12, "companies": 3, "jobs": len(jobs)},
        outcome="success", created_at=_now(),
    ))

    # Seed Company & Recruiter Licenses (Sahyadri CleanGrid left unlicensed intentionally for testing enforcement)
    if db.query(License).count() == 0:
        lic_c1 = License(
            license_key="HS-CMP-KALA-2026-ENT1", license_type="company", tier="company_enterprise",
            plan_name="Enterprise Unlimited License", company_id=c1.id, status="active",
            max_recruiter_seats=-1, max_active_jobs=-1, max_candidate_views=-1,
            price_inr=249999, billing_cycle="annual", issued_at=_now() - timedelta(days=40),
            valid_from=_now() - timedelta(days=40), expires_at=_now() + timedelta(days=325),
            issued_by_id=super_admin.id, notes="Enterprise multi-branch license for KalaVeda Technologies",
        )
        lic_c2 = License(
            license_key="HS-CMP-VAYU-2026-GRW1", license_type="company", tier="company_growth",
            plan_name="Growth Company License", company_id=c2.id, status="active",
            max_recruiter_seats=15, max_active_jobs=50, max_candidate_views=2000,
            price_inr=59999, billing_cycle="annual", issued_at=_now() - timedelta(days=12),
            valid_from=_now() - timedelta(days=12), expires_at=_now() + timedelta(days=353),
            issued_by_id=super_admin.id, notes="Annual growth license for VayuPay Financial",
        )
        lic_r1 = License(
            license_key="HS-REC-ARJN-2026-PRO1", license_type="recruiter", tier="recruiter_pro",
            plan_name="Pro Recruiter License", company_id=c1.id, user_id=recruiter.id, status="active",
            max_recruiter_seats=1, max_active_jobs=30, max_candidate_views=1000,
            price_inr=11999, billing_cycle="annual", issued_at=_now() - timedelta(days=30),
            valid_from=_now() - timedelta(days=30), expires_at=_now() + timedelta(days=335),
            issued_by_id=super_admin.id, notes="Assigned individual seat for Senior Technical Recruiter",
        )
        lic_demo_free = License(
            license_key="HS-CMP-DEMO-2026-KEY1", license_type="company", tier="company_starter",
            plan_name="Starter Company License (Unassigned)", status="pending",
            max_recruiter_seats=5, max_active_jobs=15, max_candidate_views=500,
            price_inr=19999, billing_cycle="annual", issued_at=_now(),
            valid_from=_now(), expires_at=_now() + timedelta(days=365),
            issued_by_id=super_admin.id, notes="Redeemable demo license key for activation testing",
        )
        db.add_all([lic_c1, lic_c2, lic_r1, lic_demo_free])
        db.flush()
        for lc in (lic_c1, lic_c2, lic_r1, lic_demo_free):
            db.add(LicenseAuditEvent(license_id=lc.id, event_type="issued", actor_user_id=super_admin.id, details={"key": lc.license_key}))

    db.commit()
