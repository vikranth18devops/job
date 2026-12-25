"""Reversible Global Mock/Demo Data Pack controlled by Master Super Admin.

When Mock Data is ENABLED:
- The reversible extended pack (4 `*-mock` companies, 16 `HS-MOCK-*` jobs,
  4 `*.mock@hiresphere.demo` candidates & applications) is present in DB.
- Base seeded demo records (KalaVeda, VayuPay, Sahyadri, HS-2026-101..112,
  and seeded demo candidates) are visible across every portal.

When Mock Data is DISABLED:
- Extended `*-mock` / `HS-MOCK-*` / `*.mock@hiresphere.demo` records are removed.
- Base seeded demo companies/jobs/candidates/applications are also hidden globally
  via query helpers across public catalog, jobs, companies, employer dashboards,
  ATS pipeline, candidate search, and admin KPIs — WITHOUT deleting login accounts
  or newly created real customer records!
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from sqlalchemy import or_
from sqlalchemy.orm import Query, Session

from app.core.company_code import generate_unique_company_code
from app.core.constants import DEFAULT_ATS_STAGES, ROLE_CANDIDATE, ROLE_EMPLOYER_OWNER
from app.core.security import hash_password
from app.models import (
    Application,
    CandidateProfile,
    CandidateSkill,
    Company,
    CompanyMember,
    Job,
    JobBenefit,
    JobQuestion,
    JobSkill,
    License,
    PlatformSetting,
    RecruitmentStage,
    Role,
    User,
    UserRole,
)

MOCK_SETTING_KEY = "mock_data"

# Deterministic identifiers of base seed demo records (never matches real user-created records!)
SEED_COMPANY_SLUGS = (
    "kalaveda-technologies",
    "vayupay-financial",
    "sahyadri-cleangrid",
)
SEED_JOB_REFS = (
    "HS-2026-101", "HS-2026-102", "HS-2026-103", "HS-2026-104",
    "HS-2026-105", "HS-2026-106", "HS-2026-107", "HS-2026-108",
    "HS-2026-109", "HS-2026-110", "HS-2026-111", "HS-2026-112",
)
SEED_CANDIDATE_EMAILS = (
    "candidate@hiresphere.in",
    "rahul.sen@example.in",
    "neha.bhat@example.in",
    "karthik.iyer@example.in",
)


def is_mock_data_enabled(db: Session) -> bool:
    """Global switch read across all portals; defaults to True when unset."""
    ps = db.query(PlatformSetting).filter_by(key=MOCK_SETTING_KEY).first()
    if ps and isinstance(ps.value_json, dict) and "enabled" in ps.value_json:
        return bool(ps.value_json["enabled"])
    return True


def filter_companies(query: Query, db: Session) -> Query:
    """Hide mock & seeded demo companies when global mock data is disabled."""
    if is_mock_data_enabled(db):
        return query
    return query.filter(~Company.slug.like("%-mock"), ~Company.slug.in_(SEED_COMPANY_SLUGS))


def filter_jobs(query: Query, db: Session) -> Query:
    """Hide mock & seeded demo jobs when global mock data is disabled."""
    if is_mock_data_enabled(db):
        return query
    return query.filter(~Job.reference_id.like("HS-MOCK-%"), ~Job.reference_id.in_(SEED_JOB_REFS))


def filter_candidate_profiles(query: Query, db: Session) -> Query:
    """Hide mock & seeded demo candidate profiles when global mock data is disabled."""
    if is_mock_data_enabled(db):
        return query
    hidden_user_ids = [
        r[0]
        for r in db.query(User.id)
        .filter(or_(User.email.like("%.mock@hiresphere.demo"), User.email.in_(SEED_CANDIDATE_EMAILS)))
        .all()
    ]
    if not hidden_user_ids:
        return query
    return query.filter(~CandidateProfile.user_id.in_(hidden_user_ids))


def filter_applications(query: Query, db: Session) -> Query:
    """Hide applications belonging to mock/seeded demo jobs when global mock data is disabled."""
    if is_mock_data_enabled(db):
        return query
    hidden_job_ids = [
        r[0]
        for r in db.query(Job.id)
        .filter(or_(Job.reference_id.like("HS-MOCK-%"), Job.reference_id.in_(SEED_JOB_REFS)))
        .all()
    ]
    if not hidden_job_ids:
        return query
    return query.filter(~Application.job_id.in_(hidden_job_ids))


def get_mock_data_status(db: Session) -> dict:
    enabled = is_mock_data_enabled(db)
    ext_companies = db.query(Company).filter(Company.slug.like("%-mock")).count()
    ext_jobs = db.query(Job).filter(Job.reference_id.like("HS-MOCK-%")).count()
    ext_users = db.query(User).filter(User.email.like("%.mock@hiresphere.demo")).count()
    seed_companies = db.query(Company).filter(Company.slug.in_(SEED_COMPANY_SLUGS)).count()
    seed_jobs = db.query(Job).filter(Job.reference_id.in_(SEED_JOB_REFS)).count()
    seed_candidates = db.query(User).filter(User.email.in_(SEED_CANDIDATE_EMAILS)).count()
    return {
        "enabled": enabled,
        "mock_companies": ext_companies + (seed_companies if enabled else 0),
        "mock_jobs": ext_jobs + (seed_jobs if enabled else 0),
        "mock_users": ext_users + (seed_candidates if enabled else 0),
        "extended_mock_jobs": ext_jobs,
        "seed_demo_jobs": seed_jobs,
        "hidden_demo_jobs": 0 if enabled else seed_jobs,
        "hidden_demo_companies": 0 if enabled else seed_companies,
    }


def _set_flag(db: Session, enabled: bool) -> None:
    ps = db.query(PlatformSetting).filter_by(key=MOCK_SETTING_KEY).first()
    val = {"enabled": enabled, "updated_at": datetime.now(timezone.utc).isoformat()}
    if ps:
        ps.value_json = val
    else:
        db.add(PlatformSetting(
            key=MOCK_SETTING_KEY,
            category="system",
            value_json=val,
            description="Global toggle controlling mock/demo data across all portals",
        ))
    db.flush()


def enable_mock_data(db: Session) -> dict:
    """Idempotently restore/show all demo & extended mock records across the platform."""
    _set_flag(db, True)
    if db.query(Job).filter(Job.reference_id.like("HS-MOCK-%")).count() > 0:
        db.commit()
        return get_mock_data_status(db)

    now = datetime.now(timezone.utc)
    owner_role = db.query(Role).filter_by(code=ROLE_EMPLOYER_OWNER).first()
    cand_role = db.query(Role).filter_by(code=ROLE_CANDIDATE).first()
    pw = hash_password("HireSphere@2026!")

    mock_companies_spec = [
        ("ZetaGrid Cloud", "zetagrid-cloud-mock", "Cloud & DevSecOps", "Bengaluru", "#2563EB", "/api/v1/employers/company/logo/zetagrid.svg", "High-velocity Kubernetes & observability platforms."),
        ("FinPulse Labs", "finpulse-labs-mock", "FinTech", "Mumbai", "#0D9488", "/api/v1/employers/company/logo/finpulse.svg", "Instant B2B billing and cross-border rails."),
        ("AstraAI Robotics", "astraai-robotics-mock", "AI & Robotics", "Hyderabad", "#7C3AED", "/api/v1/employers/company/logo/astraai.svg", "Autonomous agents & industrial computer vision."),
        ("Verdant Mobility", "verdant-mobility-mock", "CleanTech", "Pune", "#059669", "/api/v1/employers/company/logo/verdant.svg", "EV fleet telemetry and smart battery swapping."),
    ]
    comps: list[Company] = []
    for name, slug, ind, city, color, logo_url, tagline in mock_companies_spec:
        c = db.query(Company).filter_by(slug=slug).first()
        if not c:
            owner_email = f"{slug.replace('-', '.')}.mock@hiresphere.demo"
            owner = db.query(User).filter_by(email=owner_email).first()
            if not owner:
                owner = User(email=owner_email, full_name=f"{name} Lead", password_hash=pw, user_type="employer", email_verified=True)
                db.add(owner)
                db.flush()
            c = Company(
                name=name, slug=slug, company_code=generate_unique_company_code(db, name), owner_user_id=owner.id, industry=ind,
                company_size="100-500", city=city, country="India", email=owner_email,
                logo_url=logo_url,
                brand_color=color, tagline=tagline, description=f"{name} — {tagline}",
                verification_status="verified", verified_at=now, rating_avg=4.5, review_count=12,
            )
            db.add(c)
            db.flush()
            if owner_role:
                db.add(UserRole(user_id=owner.id, role_id=owner_role.id, company_id=c.id))
            db.add(CompanyMember(company_id=c.id, user_id=owner.id, title="VP Talent", role_code=ROLE_EMPLOYER_OWNER))
            for code, sname, scolor, order, mapped in DEFAULT_ATS_STAGES:
                db.add(RecruitmentStage(company_id=c.id, code=code, name=sname, color=scolor, sort_order=order, mapped_candidate_status=mapped, is_terminal=code in ("hired", "rejected")))
            db.add(License(
                license_key=f"HS-CMP-MCK{len(comps)+1}-2026", license_type="company", tier="company_growth",
                plan_name="Mock Growth License", company_id=c.id, status="active",
                max_recruiter_seats=10, max_active_jobs=40, issued_at=now, valid_from=now,
                expires_at=now + timedelta(days=365), notes="Reversible mock data license",
            ))
        comps.append(c)

    mock_jobs_spec = [
        ("HS-MOCK-201", 0, "Senior Kubernetes Platform Engineer", "Cloud & DevSecOps", "Bengaluru", "hybrid", "full_time", 4, 8, 2800000, 4400000, True, False, ["Kubernetes", "Docker", "AWS", "Terraform"]),
        ("HS-MOCK-202", 0, "Staff Go Microservices Engineer", "Software Engineering", "Remote", "remote", "full_time", 5, 10, 3500000, 5200000, True, True, ["Go", "PostgreSQL", "Redis", "Docker"]),
        ("HS-MOCK-203", 0, "Cloud Security Architect", "Cloud & DevSecOps", "Chennai", "hybrid", "full_time", 6, 11, 3800000, 5600000, False, False, ["AWS", "Azure", "Kubernetes", "Python"]),
        ("HS-MOCK-204", 0, "SRE / Observability Lead", "Cloud & DevSecOps", "Gurugram", "hybrid", "full_time", 4, 9, 2600000, 4000000, False, True, ["Docker", "AWS", "Python", "PostgreSQL"]),
        ("HS-MOCK-205", 1, "Senior React & TypeScript Architect", "Software Engineering", "Mumbai", "hybrid", "full_time", 4, 8, 2600000, 4200000, True, False, ["React", "TypeScript", "Tailwind CSS", "Node.js"]),
        ("HS-MOCK-206", 1, "Java Spring Payments Engineer", "Software Engineering", "Mumbai", "office", "full_time", 3, 7, 2200000, 3600000, False, False, ["Java", "PostgreSQL", "Redis", "System Design"]),
        ("HS-MOCK-207", 1, "Analytics Engineer (SQL & dbt)", "Data & AI", "Pune", "remote", "full_time", 2, 5, 1600000, 2600000, False, False, ["SQL", "PostgreSQL", "Python"]),
        ("HS-MOCK-208", 1, "Product Designer — Checkout UX", "Product & Design", "Mumbai", "hybrid", "full_time", 3, 6, 2000000, 3200000, False, True, ["Figma", "Product Strategy", "Tailwind CSS"]),
        ("HS-MOCK-209", 2, "Principal LLM & RAG Engineer", "Data & AI", "Hyderabad", "hybrid", "full_time", 5, 9, 4200000, 6500000, True, True, ["Python", "LLMs & RAG", "Machine Learning", "FastAPI"]),
        ("HS-MOCK-210", 2, "Computer Vision ML Scientist", "Data & AI", "Bengaluru", "office", "full_time", 3, 7, 3000000, 4800000, False, False, ["Python", "Machine Learning", "AWS", "Docker"]),
        ("HS-MOCK-211", 2, "Full-Stack AI Product Engineer", "Software Engineering", "Remote", "remote", "full_time", 2, 6, 2200000, 3600000, True, False, ["TypeScript", "React", "Python", "FastAPI"]),
        ("HS-MOCK-212", 2, "AI Evaluation QA Lead", "Software Engineering", "Hyderabad", "hybrid", "contract", 3, 6, 1800000, 2800000, False, False, ["Playwright", "Pytest", "Python", "TypeScript"]),
        ("HS-MOCK-213", 3, "Node.js IoT Telemetry Engineer", "Software Engineering", "Pune", "hybrid", "full_time", 3, 6, 1900000, 3000000, False, False, ["Node.js", "TypeScript", "Redis", "AWS"]),
        ("HS-MOCK-214", 3, "Frontend Dashboard Engineer", "Software Engineering", "Pune", "remote", "full_time", 2, 5, 1600000, 2600000, False, False, ["React", "TypeScript", "Tailwind CSS", "Figma"]),
        ("HS-MOCK-215", 3, "Data Platform Engineer", "Data & AI", "Bengaluru", "hybrid", "full_time", 4, 8, 2800000, 4200000, False, False, ["Python", "SQL", "PostgreSQL", "Docker"]),
        ("HS-MOCK-216", 3, "Mobile-Web UX Intern", "Product & Design", "Pune", "hybrid", "internship", 0, 1, 480000, 720000, False, False, ["Figma", "React", "Tailwind CSS"]),
    ]
    created_jobs: list[Job] = []
    for ref, cidx, title, cat, city, wmode, etype, mne, mxe, smin, smax, feat, urg, sks in mock_jobs_spec:
        if db.query(Job).filter_by(reference_id=ref).first():
            continue
        comp = comps[cidx]
        j = Job(
            reference_id=ref, company_id=comp.id, title=title, category_name=cat,
            industry=comp.industry, city=city, country="Global" if city == "Remote" else "India",
            work_mode=wmode, employment_type=etype, min_experience=mne, max_experience=mxe,
            salary_min=smin, salary_max=smax, currency="INR", status="published",
            is_featured=feat, is_urgent=urg, published_at=now - timedelta(days=(len(created_jobs) % 9)),
            expires_at=now + timedelta(days=45), vacancies=3,
            description=f"[Demo Opening] Join {comp.name} as a {title} in {city}. Build resilient products with {', '.join(sks[:3])}.",
            responsibilities=["Design clean scalable architecture.", "Ship production features with automated tests.", "Collaborate with product and design leads."],
            billing_source="subscription", views_count=85 + len(created_jobs) * 9,
        )
        db.add(j)
        db.flush()
        for idx, sk in enumerate(sks):
            db.add(JobSkill(job_id=j.id, name=sk, is_required=(idx < 3)))
        db.add(JobBenefit(job_id=j.id, label="Health & Wellness Cover"))
        db.add(JobQuestion(job_id=j.id, question_text="What is your expected notice period?", question_type="text", is_required=True))
        created_jobs.append(j)

    # Seed 4 mock candidates & applications
    mock_cands = [
        ("aditya.rao.mock@hiresphere.demo", "Aditya Rao", "Bengaluru", 5.0, ["Kubernetes", "Docker", "AWS", "Go"]),
        ("tanvi.sharma.mock@hiresphere.demo", "Tanvi Sharma", "Mumbai", 4.0, ["React", "TypeScript", "Tailwind CSS", "Node.js"]),
        ("varun.nair.mock@hiresphere.demo", "Varun Nair", "Hyderabad", 6.5, ["Python", "LLMs & RAG", "Machine Learning", "FastAPI"]),
        ("sneha.kulkarni.mock@hiresphere.demo", "Sneha Kulkarni", "Pune", 3.5, ["SQL", "Python", "PostgreSQL", "Figma"]),
    ]
    for idx, (cemail, cname, ccity, cexp, cskills) in enumerate(mock_cands):
        u = db.query(User).filter_by(email=cemail).first()
        if not u:
            u = User(email=cemail, full_name=cname, password_hash=pw, user_type="candidate", email_verified=True)
            db.add(u)
            db.flush()
            if cand_role:
                db.add(UserRole(user_id=u.id, role_id=cand_role.id))
            cp = CandidateProfile(
                user_id=u.id, headline=f"{cskills[0]} & {cskills[1]} Specialist", city=ccity,
                total_experience_years=cexp, completion_percentage=85, resume_score=82, is_verified=True,
            )
            db.add(cp)
            db.flush()
            for sk in cskills:
                db.add(CandidateSkill(candidate_id=cp.id, name=sk, proficiency="advanced", years=2.0))
            if created_jobs:
                target_job = created_jobs[idx % len(created_jobs)]
                db.add(Application(
                    job_id=target_job.id, company_id=target_job.company_id, candidate_id=cp.id,
                    status=["applied", "shortlisted", "interview_scheduled", "under_review"][idx % 4],
                    current_stage_code=["new_applications", "shortlisted", "technical_interview", "resume_screening"][idx % 4],
                    source="portal", match_score=82 + idx * 3,
                ))

    db.commit()
    return get_mock_data_status(db)


def disable_mock_data(db: Session) -> dict:
    """Disable mock/demo data globally across ALL portals and remove extended mock rows."""
    db.query(Job).filter(Job.reference_id.like("HS-MOCK-%")).delete(synchronize_session=False)
    db.query(Company).filter(Company.slug.like("%-mock")).delete(synchronize_session=False)
    db.query(User).filter(User.email.like("%.mock@hiresphere.demo")).delete(synchronize_session=False)
    _set_flag(db, False)
    db.commit()
    return get_mock_data_status(db)
