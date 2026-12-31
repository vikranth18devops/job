"""Idempotent auto-provisioning of departments, department admin logins, RBAC roles, and org hierarchy
whenever a new employer is onboarded and approved by Master Super Admin.
"""
from __future__ import annotations

import re
import secrets
from datetime import datetime, timezone

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.core.security import hash_password
from app.models import Company, CompanyMember, Department, PlatformSetting, Role, User, UserRole

GENERIC_DOMAINS = {
    "gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com",
    "protonmail.com", "live.com", "rediffmail.com", "aol.com",
}

DEFAULT_DEPARTMENTS_BLUEPRINT = [
    {
        "name": "Human Resources Department",
        "prefix": "hr.manager",
        "code": "HR",
        "role_code": "hr_manager",
        "title": "HR Manager",
        "full_name_suffix": "HR Manager",
        "reports_to": "owner",
        "reports_to_label": "Owner & Admin",
        "description": "HR operations, policies, employee onboarding, exits, and people management.",
    },
    {
        "name": "Human Resources Department",
        "prefix": "ta.lead",
        "code": "TA",
        "role_code": "recruiter",
        "title": "Talent Acquisition (TA) Lead",
        "full_name_suffix": "TA Lead",
        "reports_to": "hr_manager",
        "reports_to_label": "HR Manager (HR)",
        "description": "End-to-end hiring, job requisitions, screening, interviews, and referrals.",
    },
    {
        "name": "Engineering / Development Department",
        "prefix": "eng.manager",
        "code": "ENG",
        "role_code": "hiring_manager",
        "title": "Engineering Manager",
        "full_name_suffix": "Engineering Manager",
        "reports_to": "owner",
        "reports_to_label": "Owner & Admin",
        "description": "Engineering requisitions, technical interviews, and candidate evaluations.",
    },
    {
        "name": "Quality Assurance Department",
        "prefix": "qa.manager",
        "code": "QA",
        "role_code": "hiring_manager",
        "title": "QA Manager",
        "full_name_suffix": "QA Manager",
        "reports_to": "owner",
        "reports_to_label": "Owner & Admin",
        "description": "Quality engineering, automation, and QA hiring evaluations.",
    },
    {
        "name": "IT Asset Management Department",
        "prefix": "it.manager",
        "code": "ITAM",
        "role_code": "it_executive",
        "title": "IT Asset Manager",
        "full_name_suffix": "IT Asset Manager",
        "reports_to": "owner",
        "reports_to_label": "Owner & Admin",
        "description": "Hardware/software provisioning, SSO access, and IT exit clearances.",
    },
    {
        "name": "Background Verification Department",
        "prefix": "bgc.manager",
        "code": "BGC",
        "role_code": "bgv_executive",
        "title": "BGC Manager",
        "full_name_suffix": "BGC Manager",
        "reports_to": "owner",
        "reports_to_label": "Owner & Admin",
        "description": "Dedicated background verification control tower and compliance checks.",
    },
    {
        "name": "Administration & Facilities Department",
        "prefix": "admin.manager",
        "code": "ADMIN",
        "role_code": "admin_executive",
        "title": "Admin & Facilities Manager",
        "full_name_suffix": "Admin & Facilities Manager",
        "reports_to": "owner",
        "reports_to_label": "Owner & Admin",
        "description": "Workspace access cards, seating, and facilities exit clearances.",
    },
    {
        "name": "Finance & Accounts Department",
        "prefix": "finance.manager",
        "code": "FIN",
        "role_code": "finance_executive",
        "title": "Finance Manager",
        "full_name_suffix": "Finance Manager",
        "reports_to": "owner",
        "reports_to_label": "Owner & Admin",
        "description": "Payroll processing, payslips, bank verification, and FnF exit settlements.",
    },
]


def _pick_domain(company: Company, owner: User | None) -> str:
    slug = re.sub(r"[^a-z0-9-]", "", (company.slug or "company").lower()) or "company"
    if owner and owner.email and "@" in owner.email:
        dom = owner.email.split("@", 1)[1].strip().lower()
        if dom and dom not in GENERIC_DOMAINS:
            return dom
    return f"{slug}.hiresphere.in"


def _make_unique_email(db: Session, prefix: str, slug: str, domain: str) -> str:
    candidate = f"{prefix}@{domain}".lower()
    if not db.query(User).filter(User.email == candidate).first():
        return candidate
    fallback = f"{prefix}.{slug}@hiresphere.in".lower()
    if not db.query(User).filter(User.email == fallback).first():
        return fallback
    return f"{prefix}.{slug}.{secrets.token_hex(2)}@hiresphere.in".lower()


def provision_company_departments_and_admins(
    db: Session,
    company: Company,
    owner: User | None,
) -> dict:
    """Create standard departments, department admin logins, RBAC UserRoles, CompanyMembers,
    and link them into the company's org hierarchy. Safe to call repeatedly (idempotent).
    """
    slug = re.sub(r"[^a-z0-9-]", "", (company.slug or "company").lower()) or "company"
    domain = _pick_domain(company, owner)
    now_iso = datetime.now(timezone.utc).isoformat()

    created_accounts: list[dict] = []
    existing_accounts: list[dict] = []
    created_departments: list[str] = []
    role_head_user_id: dict[str, str] = {}
    if owner:
        role_head_user_id["owner"] = owner.id

    # First ensure owner is a CompanyMember
    if owner:
        owner_cm = db.query(CompanyMember).filter_by(company_id=company.id, user_id=owner.id).first()
        if not owner_cm:
            db.add(CompanyMember(
                company_id=company.id,
                user_id=owner.id,
                role_code="employer_owner",
                title="Owner & Admin",
                is_active=True,
            ))
            db.flush()

    for spec in DEFAULT_DEPARTMENTS_BLUEPRINT:
        dept_name = spec["name"]
        role_code = spec["role_code"]

        dept = (
            db.query(Department)
            .filter(Department.company_id == company.id, Department.name == dept_name)
            .first()
        )
        if not dept:
            dept = Department(
                company_id=company.id,
                name=dept_name,
                description=spec["description"],
            )
            db.add(dept)
            db.flush()
            created_departments.append(dept_name)

        role_row = db.query(Role).filter_by(code=role_code).first()

        # Check if this company already has a member with this role_code inside this department
        existing_cm = (
            db.query(CompanyMember)
            .filter(
                CompanyMember.company_id == company.id,
                CompanyMember.role_code == role_code,
                CompanyMember.user_id != (owner.id if owner else ""),
            )
            .first()
        )
        if existing_cm:
            u = db.query(User).filter_by(id=existing_cm.user_id).first()
            if u:
                role_head_user_id[role_code] = u.id
                if not dept.head_user_id:
                    dept.head_user_id = u.id
                if not existing_cm.department_id:
                    existing_cm.department_id = dept.id
                if role_row:
                    has_ur = db.query(UserRole).filter_by(user_id=u.id, role_id=role_row.id, company_id=company.id).first()
                    if not has_ur:
                        db.add(UserRole(user_id=u.id, role_id=role_row.id, company_id=company.id))
                existing_accounts.append({
                    "department": dept_name,
                    "role_code": role_code,
                    "email": u.email,
                    "title": existing_cm.title or spec["title"],
                    "status": "existing",
                })
            continue

        # Create fresh department admin login
        email = _make_unique_email(db, spec["prefix"], slug, domain)
        temp_password = "HireSphere@2026!"
        user = User(
            email=email,
            full_name=f"{company.name} {spec['full_name_suffix']}",
            password_hash=hash_password(temp_password),
            user_type="employer",
            is_active=True,
            is_suspended=False,
            email_verified=True,
        )
        db.add(user)
        db.flush()

        if role_row:
            db.add(UserRole(user_id=user.id, role_id=role_row.id, company_id=company.id))

        db.add(CompanyMember(
            company_id=company.id,
            user_id=user.id,
            department_id=dept.id,
            role_code=role_code,
            title=spec["title"],
            is_active=True,
        ))
        dept.head_user_id = user.id
        role_head_user_id[role_code] = user.id
        db.flush()

        created_accounts.append({
            "department": dept_name,
            "role_code": role_code,
            "email": email,
            "temp_password": temp_password,
            "title": spec["title"],
            "reports_to": spec["reports_to"],
            "status": "created",
        })

    # Record hierarchy reporting manager links in PlatformSetting
    hier_key = f"company_dept_provisioned:{company.id}"
    ps_hier = db.query(PlatformSetting).filter_by(key=hier_key).first()
    hierarchy_links = []
    for spec in DEFAULT_DEPARTMENTS_BLUEPRINT:
        emp_uid = role_head_user_id.get(spec["role_code"])
        mgr_uid = role_head_user_id.get(spec["reports_to"]) or role_head_user_id.get("owner")
        if emp_uid:
            hierarchy_links.append({
                "department": spec["name"],
                "role_code": spec["role_code"],
                "user_id": emp_uid,
                "reporting_manager_id": mgr_uid,
            })

    summary = {
        "company_id": company.id,
        "company_name": company.name,
        "provisioned_at": now_iso,
        "departments_created": created_departments,
        "accounts_created": created_accounts,
        "accounts_existing": existing_accounts,
        "hierarchy_links": hierarchy_links,
    }
    if ps_hier:
        ps_hier.value_json = summary
        flag_modified(ps_hier, "value_json")
    else:
        db.add(PlatformSetting(
            key=hier_key,
            category="org_provision",
            value_json=summary,
            description=f"Auto-provisioned departments, admin logins & hierarchy for {company.name}",
        ))

    # Record exempt auto-provisioned dummy user IDs so they NEVER count against package seat quotas
    dummy_key = f"auto_provisioned_dummy_users:{company.id}"
    ps_dummy = db.query(PlatformSetting).filter_by(key=dummy_key).first()
    existing_dummy_ids = set((ps_dummy.value_json or {}).get("user_ids", [])) if (ps_dummy and isinstance(ps_dummy.value_json, dict)) else set()
    for acct in created_accounts + existing_accounts:
        u_row = db.query(User).filter_by(email=acct["email"]).first()
        if u_row and (not owner or u_row.id != owner.id):
            existing_dummy_ids.add(u_row.id)
    dummy_payload = {"company_id": company.id, "user_ids": sorted(existing_dummy_ids), "updated_at": now_iso}
    if ps_dummy:
        ps_dummy.value_json = dummy_payload
        flag_modified(ps_dummy, "value_json")
    else:
        db.add(PlatformSetting(
            key=dummy_key,
            category="org_provision",
            value_json=dummy_payload,
            description=f"Auto-provisioned dummy dept manager accounts exempt from package seat limits for {company.name}",
        ))

    # Auto-seed the company's 8-Department, 56-Role Org Blueprint & map all 8 manager accounts
    try:
        import uuid as _uuid
        from app.employers.org_blueprint import _load as _load_bp, _save as _save_bp
        ps_bp, bp_depts = _load_bp(db, company.id)
        for spec in DEFAULT_DEPARTMENTS_BLUEPRINT:
            u_row = db.query(User).filter_by(email=next((a["email"] for a in created_accounts + existing_accounts if a.get("title") == spec["title"]), "")).first()
            if not u_row:
                continue
            bp_d = next((x for x in bp_depts if x["name"].strip().lower() == spec["name"].strip().lower()), None)
            if not bp_d:
                continue
            bp_r = next((r for r in bp_d.get("roles", []) if r["name"].strip().lower() == spec["title"].strip().lower()), None)
            if not bp_r:
                continue
            assigned = bp_r.setdefault("assigned_employees", [])
            if not any((a.get("email") or "").lower() == u_row.email.lower() for a in assigned):
                assigned.append({
                    "id": f"emp_{_uuid.uuid4().hex[:8]}",
                    "user_id": u_row.id,
                    "name": u_row.full_name,
                    "email": u_row.email,
                    "reports_to": spec.get("reports_to_label", "Owner & Admin"),
                })
        _save_bp(db, ps_bp, bp_depts)
    except Exception:
        pass

    # Also ensure the company's Global Enterprise Hierarchy setting is initialized
    try:
        from app.employers.enterprise_hierarchy import build_enterprise_hierarchy
        build_enterprise_hierarchy(db, company.id)
    except Exception:
        pass

    return summary
