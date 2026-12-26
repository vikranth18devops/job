"""Department Teams, Subteams, Separate Department Logins & Security Permissions.

Zero-migration design using existing SQLAlchemy models (Department, User, CompanyMember,
Role, Permission, RolePermission, UserRole, AuthSession, License, LicenseAuditEvent, PlatformSetting).
Shared by BOTH Employer ATS Studio and Master Super Admin for 100% live consistency.
"""

from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.constants import ROLE_PERMISSIONS
from app.core.deps import AuthContext, get_db, log_audit, require_permission
from app.core.entitlements import get_company_entitlements
from app.core.licensing import (
    ROLE_TO_LICENSE_BUCKET,
    generate_license_key,
    get_active_company_license,
    get_company_role_license_usage,
)
from app.core.responses import AppError, ok
from app.core.security import hash_password
from app.models import (
    Company,
    CompanyMember,
    Department,
    License,
    LicenseAuditEvent,
    Permission,
    PlatformSetting,
    Role,
    RolePermission,
    Session as AuthSession,
    User,
    UserRole,
)

dept_access_router = APIRouter(prefix="/dept-access", tags=["Department Access & Teams"])

# ─────────────────────────────────────────────────────────────────────────────
# Security Permission Catalog & Presets
# ─────────────────────────────────────────────────────────────────────────────

DEPT_PERMISSION_CATALOG: list[dict] = [
    # Workspace & Governance
    {"code": "company:view", "group": "Workspace", "label": "View Company Profile", "desc": "Read company overview, branches & departments"},
    {"code": "company:manage", "group": "Workspace", "label": "Edit Company Profile", "desc": "Update brand details, policies & org structure"},
    {"code": "company:team_manage", "group": "Workspace", "label": "Manage Team & Access", "desc": "Create/edit department accounts & roles"},
    {"code": "analytics:company", "group": "Workspace", "label": "View Analytics", "desc": "Access recruitment & department analytics"},
    {"code": "billing:view", "group": "Workspace", "label": "View Billing & Licenses", "desc": "Inspect plan quotas, credits & invoices"},
    # Hiring & ATS
    {"code": "jobs:create", "group": "Hiring & ATS", "label": "Create / Edit Jobs", "desc": "Draft & modify requisitions"},
    {"code": "jobs:publish", "group": "Hiring & ATS", "label": "Publish / Close Jobs", "desc": "Publish, pause or archive job openings"},
    {"code": "jobs:approve", "group": "Hiring & ATS", "label": "Approve Jobs", "desc": "Approve department hiring requisitions"},
    {"code": "ats:view", "group": "Hiring & ATS", "label": "View ATS Pipeline", "desc": "Read candidate pipeline & applications"},
    {"code": "ats:manage", "group": "Hiring & ATS", "label": "Manage ATS Stages", "desc": "Shortlist, move stages & tag candidates"},
    {"code": "candidates:search", "group": "Hiring & ATS", "label": "Search Talent Pool", "desc": "Browse & filter candidate directory"},
    {"code": "interviews:schedule", "group": "Hiring & ATS", "label": "Schedule Interviews", "desc": "Book panels & manage interview rounds"},
    {"code": "interviews:feedback", "group": "Hiring & ATS", "label": "Interview Feedback", "desc": "Submit scorecards & hiring recommendations"},
    {"code": "offers:manage", "group": "Hiring & ATS", "label": "Manage Offers", "desc": "Draft, approve & release offer letters"},
    {"code": "onboarding:manage", "group": "Hiring & ATS", "label": "Manage Onboarding", "desc": "Handle checklists & joining handover"},
    # IT & Security
    {"code": "it:systems", "group": "IT & Security", "label": "IT Infrastructure", "desc": "Manage cloud, devices & internal systems"},
    {"code": "it:security", "group": "IT & Security", "label": "Security & Compliance", "desc": "Monitor security posture & policies"},
    {"code": "it:iam", "group": "IT & Security", "label": "Identity & IAM", "desc": "Manage SSO, MFA & access governance"},
    {"code": "it:helpdesk", "group": "IT & Security", "label": "IT Helpdesk", "desc": "Handle employee provisioning & tickets"},
    {"code": "audit:view", "group": "IT & Security", "label": "View Audit Logs", "desc": "Inspect security & access activity logs"},
    # HR & People Ops
    {"code": "hr:employee_records", "group": "HR & People Ops", "label": "Employee Records", "desc": "Maintain employee profiles & documents"},
    {"code": "hr:payroll", "group": "HR & People Ops", "label": "Payroll & Compensation", "desc": "Manage salary breakup & payroll inputs"},
    {"code": "hr:policies", "group": "HR & People Ops", "label": "HR Policies", "desc": "Administer leave, attendance & policies"},
    {"code": "hr:onboarding", "group": "HR & People Ops", "label": "HR Induction", "desc": "Coordinate joining kit & orientation"},
]

ROLE_PRESETS: dict[str, dict] = {
    "employer_admin": {
        "label": "Company Admin",
        "license_bucket": None,
        "permissions": [
            "company:view", "company:manage", "company:team_manage", "analytics:company", "billing:view",
            "jobs:create", "jobs:publish", "jobs:approve", "ats:view", "ats:manage", "candidates:search",
            "interviews:schedule", "interviews:feedback", "offers:manage", "onboarding:manage",
            "it:iam", "audit:view", "hr:employee_records", "hr:policies",
        ],
    },
    "ta_director": {
        "label": "TA Director (Licensed)",
        "license_bucket": "ta_director",
        "permissions": [
            "company:view", "company:team_manage", "analytics:company", "billing:view",
            "jobs:create", "jobs:publish", "jobs:approve", "ats:view", "ats:manage",
            "candidates:search", "interviews:schedule", "interviews:feedback", "offers:manage",
            "onboarding:manage",
        ],
    },
    "recruiter": {
        "label": "Recruiter (Licensed)",
        "license_bucket": "recruiter",
        "permissions": [
            "company:view", "analytics:company", "jobs:create", "jobs:publish",
            "ats:view", "ats:manage", "candidates:search", "interviews:schedule",
            "interviews:feedback", "offers:manage",
        ],
    },
    "hr_manager": {
        "label": "HR Manager",
        "license_bucket": None,
        "permissions": [
            "company:view", "company:manage", "analytics:company", "jobs:approve",
            "ats:view", "ats:manage", "offers:manage", "onboarding:manage",
            "hr:employee_records", "hr:payroll", "hr:policies", "hr:onboarding",
        ],
    },
    "hr_ops": {
        "label": "HR Operations Specialist",
        "license_bucket": None,
        "permissions": ["company:view", "onboarding:manage", "hr:employee_records", "hr:payroll", "hr:policies", "hr:onboarding"],
    },
    "it_admin": {
        "label": "IT Team Lead / Admin",
        "license_bucket": None,
        "permissions": ["company:view", "analytics:company", "it:systems", "it:security", "it:iam", "it:helpdesk", "audit:view"],
    },
    "it_security": {
        "label": "Security & IAM Engineer",
        "license_bucket": None,
        "permissions": ["company:view", "it:security", "it:iam", "audit:view"],
    },
    "it_helpdesk": {
        "label": "IT Support / Helpdesk",
        "license_bucket": None,
        "permissions": ["company:view", "it:helpdesk", "it:systems"],
    },
    "hiring_manager": {
        "label": "Hiring Manager",
        "license_bucket": None,
        "permissions": ["company:view", "ats:view", "jobs:approve", "interviews:schedule", "interviews:feedback", "offers:manage", "analytics:company"],
    },
    "interviewer": {
        "label": "Interviewer / Panelist",
        "license_bucket": None,
        "permissions": ["company:view", "ats:view", "interviews:feedback"],
    },
    "employee": {
        "label": "Employee (Standard)",
        "license_bucket": None,
        "permissions": ["company:view"],
    },
}

DEFAULT_CORE_DEPARTMENTS = [
    {
        "key": "it",
        "name": "IT Team",
        "code": "IT",
        "kind": "it",
        "color": "#2563EB",
        "description": "Owns cloud infrastructure, security, IAM, SSO/MFA, internal devices, and employee technical provisioning.",
        "subteams": [
            {"name": "Infrastructure & Cloud", "code": "INFRA", "is_licensed_ta": False, "default_role_code": "it_admin", "description": "Servers, CI/CD, networking, and production uptime.", "default_permissions": ["company:view", "it:systems", "it:security"]},
            {"name": "Security & IAM", "code": "IAM", "is_licensed_ta": False, "default_role_code": "it_security", "description": "Identity governance, RBAC audits, SSO, and access reviews.", "default_permissions": ["company:view", "it:security", "it:iam", "audit:view"]},
            {"name": "Helpdesk & Provisioning", "code": "DESK", "is_licensed_ta": False, "default_role_code": "it_helpdesk", "description": "Laptops, software licenses, and new-hire IT onboarding.", "default_permissions": ["company:view", "it:helpdesk", "it:systems"]},
            {"name": "Data & Internal Systems", "code": "DATA", "is_licensed_ta": False, "default_role_code": "it_admin", "description": "Internal tools, ATS integrations, and analytics pipelines.", "default_permissions": ["company:view", "it:systems", "analytics:company"]},
        ],
    },
    {
        "key": "hr",
        "name": "HR Team",
        "code": "HR",
        "kind": "hr",
        "color": "#059669",
        "description": "Manages licensed talent acquisition, recruiting teams, HR operations, payroll, onboarding, and employee policies.",
        "subteams": [
            {"name": "Talent Acquisition & Recruiters", "code": "TA", "is_licensed_ta": True, "default_role_code": "recruiter", "description": "License-governed TA Directors and Recruiters (HS-TAD / HS-REC).", "default_permissions": ROLE_PRESETS["recruiter"]["permissions"]},
            {"name": "HR Operations & Payroll", "code": "HROPS", "is_licensed_ta": False, "default_role_code": "hr_ops", "description": "Compensation breakups, payroll, compliance, and attendance.", "default_permissions": ROLE_PRESETS["hr_ops"]["permissions"]},
            {"name": "Onboarding & Induction", "code": "ONB", "is_licensed_ta": False, "default_role_code": "hr_manager", "description": "Joining documentation, background checks, and Day-1 induction.", "default_permissions": ["company:view", "onboarding:manage", "hr:onboarding", "hr:employee_records"]},
            {"name": "Learning & Employee Relations", "code": "LND", "is_licensed_ta": False, "default_role_code": "hr_ops", "description": "Performance cycles, training programs, and workplace culture.", "default_permissions": ["company:view", "hr:policies", "hr:employee_records"]},
        ],
    },
]

# ─────────────────────────────────────────────────────────────────────────────
# Pydantic Schemas
# ─────────────────────────────────────────────────────────────────────────────


class DeptCreateIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    code: Optional[str] = Field(None, max_length=12)
    kind: str = Field("custom", max_length=24)  # it | hr | custom
    color: str = Field("#4F46E5", max_length=20)
    description: Optional[str] = Field(None, max_length=500)


class SubteamCreateIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    code: Optional[str] = Field(None, max_length=12)
    description: Optional[str] = Field(None, max_length=500)
    is_licensed_ta: bool = False
    default_role_code: str = Field("employee", max_length=60)
    default_permissions: list[str] = Field(default_factory=list)


class DeptLoginAccountCreateIn(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=140)
    email: str = Field(..., min_length=5, max_length=180)
    mobile: Optional[str] = Field(None, max_length=32)
    password: Optional[str] = Field(None, max_length=128)
    department_id: str
    subteam_id: Optional[str] = None
    role_code: str = Field("employee", max_length=60)
    title: Optional[str] = Field(None, max_length=120)
    access_level: str = Field("member", max_length=32)  # lead | admin | member | viewer
    security_permissions: list[str] = Field(default_factory=list)
    notes: Optional[str] = Field(None, max_length=400)


class DeptLoginAccountUpdateIn(BaseModel):
    department_id: Optional[str] = None
    subteam_id: Optional[str] = None
    role_code: Optional[str] = None
    title: Optional[str] = None
    access_level: Optional[str] = None
    security_permissions: Optional[list[str]] = None
    is_active: Optional[bool] = None
    notes: Optional[str] = None


class DeptResetPasswordIn(BaseModel):
    password: Optional[str] = Field(None, max_length=128)


class AssignEmployeeIn(BaseModel):
    member_id: str
    department_id: str
    subteam_id: Optional[str] = None


# ─────────────────────────────────────────────────────────────────────────────
# Internal Helpers
# ─────────────────────────────────────────────────────────────────────────────


def _tree_key(cid: str) -> str:
    return f"dept_access_tree:{cid}"


def _login_meta_key(cid: str, member_id: str) -> str:
    return f"dept_login_meta:{cid}:{member_id}"


def _require_company_id(auth: AuthContext) -> str:
    cid = auth.company_id
    if not cid:
        raise AppError("No company associated with this account.", 403, "NO_COMPANY")
    return cid


def _gen_pw(length: int = 12) -> str:
    upper = "ABCDEFGHJKLMNPQRSTUVWXYZ"
    lower = "abcdefghijkmnpqrstuvwxyz"
    digits = "23456789"
    special = "!@#$%&*"
    pool = upper + lower + digits + special
    chars = [secrets.choice(upper), secrets.choice(lower), secrets.choice(digits), secrets.choice(special)]
    chars += [secrets.choice(pool) for _ in range(max(8, length) - 4)]
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)


def _infer_kind(name: str) -> str:
    low = (name or "").strip().lower()
    if any(k in low for k in ("it ", "information tech", "security", "infra", "devops", "tech ops")) or low == "it":
        return "it"
    if any(k in low for k in ("hr", "human resource", "talent", "people", "recruit")):
        return "hr"
    return "custom"


def _ensure_tree(db: Session, cid: str) -> dict:
    """Ensure IT Team, HR Team (with subteams) and all real Department rows are synced into dept_access_tree."""
    ps = db.query(PlatformSetting).filter_by(key=_tree_key(cid)).first()
    tree = dict(ps.value_json) if (ps and isinstance(ps.value_json, dict)) else {"departments": []}
    changed = False

    existing_depts = db.query(Department).filter_by(company_id=cid).all()
    by_name = {d.name.strip().lower(): d for d in existing_depts}

    # Ensure core IT Team & HR Team exist as real Department rows
    for core in DEFAULT_CORE_DEPARTMENTS:
        dept_row = by_name.get(core["name"].lower())
        if not dept_row:
            # Check alias (e.g., "HR" / "IT" / "People & HR")
            if core["key"] == "hr":
                dept_row = next((d for d in existing_depts if "hr" in d.name.lower() or "people" in d.name.lower()), None)
            elif core["key"] == "it":
                dept_row = next((d for d in existing_depts if d.name.strip().lower() in ("it", "it team", "it & security")), None)
        if not dept_row:
            dept_row = Department(company_id=cid, name=core["name"], description=core["description"])
            db.add(dept_row)
            db.flush()
            existing_depts.append(dept_row)
            by_name[dept_row.name.strip().lower()] = dept_row
            changed = True

    meta_by_id = {entry["id"]: entry for entry in tree.get("departments", []) if isinstance(entry, dict) and entry.get("id")}
    updated_entries: list[dict] = []

    for d in existing_depts:
        entry = meta_by_id.get(d.id)
        low = d.name.strip().lower()
        core_match = None
        if low in ("it", "it team", "it & security") or "information tech" in low:
            core_match = DEFAULT_CORE_DEPARTMENTS[0]
        elif low in ("hr", "hr team", "people & hr", "human resources") or "people & hr" in low:
            core_match = DEFAULT_CORE_DEPARTMENTS[1]

        if not entry:
            subteams = []
            if core_match:
                for st in core_match["subteams"]:
                    subteams.append({
                        "id": f"st_{uuid.uuid4().hex[:10]}",
                        "name": st["name"],
                        "code": st["code"],
                        "description": st["description"],
                        "is_licensed_ta": st["is_licensed_ta"],
                        "default_role_code": st["default_role_code"],
                        "default_permissions": list(st["default_permissions"]),
                    })
            else:
                subteams.append({
                    "id": f"st_{uuid.uuid4().hex[:10]}",
                    "name": f"{d.name} Core",
                    "code": (d.name[:4].upper().replace(" ", "") or "TEAM"),
                    "description": f"Core team members under {d.name}.",
                    "is_licensed_ta": False,
                    "default_role_code": "employee",
                    "default_permissions": ["company:view"],
                })
            entry = {
                "id": d.id,
                "name": d.name,
                "code": (core_match["code"] if core_match else (d.name[:3].upper().replace(" ", "") or "DEP")),
                "kind": (core_match["kind"] if core_match else _infer_kind(d.name)),
                "color": (core_match["color"] if core_match else "#4F46E5"),
                "description": d.description or (core_match["description"] if core_match else ""),
                "subteams": subteams,
            }
            changed = True
        else:
            # Keep name/description synced with real Department table
            if entry.get("name") != d.name:
                entry["name"] = d.name
                changed = True
            if not entry.get("subteams"):
                entry["subteams"] = [{
                    "id": f"st_{uuid.uuid4().hex[:10]}",
                    "name": f"{d.name} Core",
                    "code": (entry.get("code") or "CORE"),
                    "description": f"Core team members under {d.name}.",
                    "is_licensed_ta": False,
                    "default_role_code": "employee",
                    "default_permissions": ["company:view"],
                }]
                changed = True
        updated_entries.append(entry)

    # Sort IT Team first, HR Team second, then alphabetical
    order = {"it": 0, "hr": 1, "custom": 2}
    updated_entries.sort(key=lambda x: (order.get(x.get("kind", "custom"), 2), (x.get("name") or "").lower()))
    tree = {"departments": updated_entries}

    if changed or not ps:
        if ps:
            ps.value_json = tree
        else:
            db.add(PlatformSetting(key=_tree_key(cid), category="dept_access", value_json=tree, description=f"Department & subteam hierarchy for company {cid}"))
        db.commit()
    return tree


def _save_tree(db: Session, cid: str, tree: dict) -> None:
    ps = db.query(PlatformSetting).filter_by(key=_tree_key(cid)).first()
    if ps:
        ps.value_json = tree
    else:
        db.add(PlatformSetting(key=_tree_key(cid), category="dept_access", value_json=tree, description=f"Department & subteam hierarchy for company {cid}"))


def _ensure_role_row(db: Session, code: str, cid: Optional[str] = None, permissions: Optional[list[str]] = None) -> Role:
    """Ensure a Role row exists in DB; attach any real RBAC Permission rows that exist."""
    role = db.query(Role).filter_by(code=code).first()
    if not role:
        preset = ROLE_PRESETS.get(code)
        role = Role(
            code=code,
            name=(preset["label"] if preset else code.replace("_", " ").title()),
            description=f"Department access role: {code}",
            is_system=False,
            company_id=cid,
        )
        db.add(role)
        db.flush()

    wanted = permissions if permissions is not None else (ROLE_PERMISSIONS.get(code) or ROLE_PRESETS.get(code, {}).get("permissions", []))
    real_perms = db.query(Permission).filter(Permission.code.in_(wanted)).all() if wanted else []
    existing_pids = {rp.permission_id for rp in db.query(RolePermission).filter_by(role_id=role.id).all()}
    for p in real_perms:
        if p.id not in existing_pids:
            db.add(RolePermission(role_id=role.id, permission_id=p.id))
            existing_pids.add(p.id)
    return role


def _default_subteam_for_member(dept_entry: Optional[dict], role_code: str) -> Optional[dict]:
    if not dept_entry or not dept_entry.get("subteams"):
        return None
    subs = dept_entry["subteams"]
    rc = (role_code or "").lower()
    if dept_entry.get("kind") == "hr":
        if rc in ("ta_director", "recruiter"):
            return next((s for s in subs if s.get("is_licensed_ta")), subs[0])
        if rc in ("hr_manager", "hr_ops"):
            return next((s for s in subs if "ops" in (s.get("name") or "").lower()), subs[0])
    if dept_entry.get("kind") == "it":
        if "sec" in rc or "iam" in rc:
            return next((s for s in subs if "security" in (s.get("name") or "").lower()), subs[0])
        if "desk" in rc or "support" in rc:
            return next((s for s in subs if "helpdesk" in (s.get("name") or "").lower()), subs[0])
    return subs[0]


def _default_perms_for_role(role_code: str) -> list[str]:
    if role_code in ROLE_PRESETS:
        return list(ROLE_PRESETS[role_code]["permissions"])
    if role_code in ROLE_PERMISSIONS:
        return list(ROLE_PERMISSIONS[role_code])
    return ["company:view"]


def build_company_dept_access(db: Session, cid: str) -> dict:
    """Shared builder used by BOTH Employer ATS Studio and Master Super Admin."""
    company = db.query(Company).filter_by(id=cid).first()
    if not company:
        return {"departments": [], "accounts": [], "unassigned_employees": [], "summary": {}}

    tree = _ensure_tree(db, cid)
    dept_entries = tree.get("departments", [])
    dept_by_id = {d["id"]: d for d in dept_entries}

    members = db.query(CompanyMember).filter_by(company_id=cid).all()
    user_ids = [m.user_id for m in members]
    users = {u.id: u for u in db.query(User).filter(User.id.in_(user_ids)).all()} if user_ids else {}
    lic_rows = db.query(License).filter_by(company_id=cid, status="active").all()
    lic_by_user = {l.user_id: l.license_key for l in lic_rows if l.user_id}

    # Fetch all dept_login_meta settings in one query
    meta_rows = db.query(PlatformSetting).filter(PlatformSetting.key.like(f"dept_login_meta:{cid}:%")).all()
    meta_by_member = {r.key.split(":")[-1]: (r.value_json if isinstance(r.value_json, dict) else {}) for r in meta_rows}

    # Build enriched accounts list
    accounts: list[dict] = []
    for m in members:
        u = users.get(m.user_id)
        if not u:
            continue
        meta = meta_by_member.get(m.id, {})
        dept_id = m.department_id or meta.get("department_id")
        # Auto-map unmapped HR/IT members for clean visibility
        if not dept_id:
            rc = (m.role_code or "").lower()
            if rc in ("ta_director", "recruiter", "hr_manager", "hr_ops"):
                hr_entry = next((x for x in dept_entries if x.get("kind") == "hr"), None)
                if hr_entry:
                    dept_id = hr_entry["id"]
            elif rc.startswith("it_"):
                it_entry = next((x for x in dept_entries if x.get("kind") == "it"), None)
                if it_entry:
                    dept_id = it_entry["id"]

        dept_entry = dept_by_id.get(dept_id) if dept_id else None
        subteam = None
        if dept_entry:
            sub_id = meta.get("subteam_id")
            if sub_id:
                subteam = next((s for s in dept_entry.get("subteams", []) if s["id"] == sub_id), None)
            if not subteam:
                subteam = _default_subteam_for_member(dept_entry, m.role_code)

        perms = meta.get("security_permissions")
        if not isinstance(perms, list) or not perms:
            perms = _default_perms_for_role(m.role_code)

        is_active = bool(m.is_active and not u.is_suspended)
        accounts.append({
            "member_id": m.id,
            "user_id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "mobile": u.mobile,
            "role_code": m.role_code,
            "role_label": ROLE_PRESETS.get(m.role_code, {}).get("label") or (m.role_code or "").replace("_", " ").title(),
            "title": m.title,
            "department_id": dept_entry["id"] if dept_entry else None,
            "department_name": dept_entry["name"] if dept_entry else "Unassigned",
            "department_kind": dept_entry.get("kind", "custom") if dept_entry else "none",
            "department_color": dept_entry.get("color", "#64748B") if dept_entry else "#64748B",
            "subteam_id": subteam["id"] if subteam else None,
            "subteam_name": subteam["name"] if subteam else None,
            "access_level": meta.get("access_level") or ("admin" if m.role_code in ("employer_owner", "employer_admin", "ta_director") else "member"),
            "security_permissions": perms,
            "permissions_count": len(perms),
            "license_key": lic_by_user.get(u.id),
            "is_licensed_seat": bool(lic_by_user.get(u.id)),
            "is_department_login": bool(meta.get("is_department_login", False)),
            "is_active": is_active,
            "is_suspended": bool(u.is_suspended),
            "mfa_enabled": bool(u.mfa_enabled),
            "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
            "password_updated_at": meta.get("password_updated_at"),
            "managed_by_name": meta.get("managed_by_name"),
            "notes": meta.get("notes") or "",
        })

    # Attach accounts into Department -> Subteam tree
    enriched_departments = []
    for d in dept_entries:
        d_accounts = [a for a in accounts if a["department_id"] == d["id"]]
        subteams_out = []
        placed_ids = set()
        for st in d.get("subteams", []):
            st_accounts = [a for a in d_accounts if a["subteam_id"] == st["id"]]
            for a in st_accounts:
                placed_ids.add(a["member_id"])
            subteams_out.append({
                **st,
                "members_count": len(st_accounts),
                "active_logins_count": sum(1 for a in st_accounts if a["is_active"]),
                "members": st_accounts,
            })
        overflow = [a for a in d_accounts if a["member_id"] not in placed_ids]
        enriched_departments.append({
            **d,
            "subteams": subteams_out,
            "subteams_count": len(subteams_out),
            "members_count": len(d_accounts),
            "active_logins_count": sum(1 for a in d_accounts if a["is_active"]),
            "unassigned_in_dept": overflow,
        })

    unassigned = [a for a in accounts if not a["department_id"]]
    ents = get_company_entitlements(db, cid)
    role_licenses = ents.get("role_licenses", {})

    it_dept = next((d for d in enriched_departments if d.get("kind") == "it"), None)
    hr_dept = next((d for d in enriched_departments if d.get("kind") == "hr"), None)

    return {
        "company_id": cid,
        "company_name": company.name,
        "company_code": company.company_code,
        "verification_status": company.verification_status,
        "plan_name": ents.get("plan_name"),
        "role_licenses": role_licenses,
        "permission_catalog": DEPT_PERMISSION_CATALOG,
        "role_presets": [
            {"code": code, **info} for code, info in ROLE_PRESETS.items()
        ],
        "summary": {
            "total_departments": len(enriched_departments),
            "total_subteams": sum(d["subteams_count"] for d in enriched_departments),
            "total_accounts": len(accounts),
            "active_accounts": sum(1 for a in accounts if a["is_active"]),
            "it_members": it_dept["members_count"] if it_dept else 0,
            "hr_members": hr_dept["members_count"] if hr_dept else 0,
            "licensed_seats_used": sum(1 for a in accounts if a["is_licensed_seat"]),
            "unassigned_count": len(unassigned),
        },
        "departments": enriched_departments,
        "accounts": sorted(accounts, key=lambda x: (x["department_name"], x["subteam_name"] or "", x["full_name"])),
        "unassigned_employees": unassigned,
    }


def _revoke_user_sessions(db: Session, user_id: str) -> int:
    active = db.query(AuthSession).filter(AuthSession.user_id == user_id, AuthSession.is_revoked.is_(False)).all()
    for s in active:
        s.is_revoked = True
    return len(active)


# ─────────────────────────────────────────────────────────────────────────────
# Endpoints
# ─────────────────────────────────────────────────────────────────────────────


@dept_access_router.get("")
def get_department_access(
    auth: AuthContext = Depends(require_permission("company:view")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    return ok(build_company_dept_access(db, cid))


@dept_access_router.post("/departments", status_code=201)
def create_dept_access_department(
    payload: DeptCreateIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    tree = _ensure_tree(db, cid)
    name = payload.name.strip()
    if len(name) < 2:
        raise AppError("Department name must be at least 2 characters.", 400, "INVALID_NAME")
    if db.query(Department).filter(Department.company_id == cid, Department.name.ilike(name)).first():
        raise AppError(f"Department '{name}' already exists.", 409, "DEPT_EXISTS")

    d = Department(company_id=cid, name=name, description=(payload.description or "").strip() or None)
    db.add(d)
    db.flush()

    kind = payload.kind if payload.kind in ("it", "hr", "custom") else _infer_kind(name)
    code = (payload.code or name[:4]).strip().upper().replace(" ", "")[:8] or "DEP"
    tree["departments"].append({
        "id": d.id,
        "name": name,
        "code": code,
        "kind": kind,
        "color": payload.color or "#4F46E5",
        "description": (payload.description or "").strip(),
        "subteams": [{
            "id": f"st_{uuid.uuid4().hex[:10]}",
            "name": f"{name} Core",
            "code": f"{code}1",
            "description": f"Primary subteam under {name}.",
            "is_licensed_ta": kind == "hr",
            "default_role_code": "recruiter" if kind == "hr" else ("it_admin" if kind == "it" else "employee"),
            "default_permissions": _default_perms_for_role("recruiter" if kind == "hr" else ("it_admin" if kind == "it" else "employee")),
        }],
    })
    _save_tree(db, cid, tree)
    log_audit(db, "dept_access.department_created", "department", d.id, auth=auth, company_id=cid, new_value={"name": name, "code": code, "kind": kind})
    db.commit()
    return ok(build_company_dept_access(db, cid), f"Department '{name}' created.")


@dept_access_router.put("/departments/{dept_id}")
def update_dept_access_department(
    dept_id: str,
    payload: DeptCreateIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    d = db.query(Department).filter_by(id=dept_id, company_id=cid).first()
    if not d:
        raise AppError("Department not found", 404, "NOT_FOUND")
    tree = _ensure_tree(db, cid)
    name = payload.name.strip()
    d.name = name
    d.description = (payload.description or "").strip() or None
    for entry in tree.get("departments", []):
        if entry["id"] == dept_id:
            entry["name"] = name
            entry["code"] = (payload.code or entry.get("code") or name[:3]).strip().upper()[:8]
            entry["color"] = payload.color or entry.get("color") or "#4F46E5"
            entry["description"] = (payload.description or "").strip()
            break
    _save_tree(db, cid, tree)
    log_audit(db, "dept_access.department_updated", "department", dept_id, auth=auth, company_id=cid, new_value={"name": name})
    db.commit()
    return ok(build_company_dept_access(db, cid), f"Department '{name}' updated.")


@dept_access_router.delete("/departments/{dept_id}")
def delete_dept_access_department(
    dept_id: str,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    d = db.query(Department).filter_by(id=dept_id, company_id=cid).first()
    if not d:
        raise AppError("Department not found", 404, "NOT_FOUND")
    tree = _ensure_tree(db, cid)
    db.query(CompanyMember).filter_by(company_id=cid, department_id=dept_id).update({"department_id": None}, synchronize_session=False)
    tree["departments"] = [x for x in tree.get("departments", []) if x["id"] != dept_id]
    _save_tree(db, cid, tree)
    name = d.name
    db.delete(d)
    log_audit(db, "dept_access.department_deleted", "department", dept_id, auth=auth, company_id=cid, previous_value={"name": name})
    db.commit()
    return ok(build_company_dept_access(db, cid), f"Department '{name}' removed.")


@dept_access_router.post("/departments/{dept_id}/subteams", status_code=201)
def create_subteam(
    dept_id: str,
    payload: SubteamCreateIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    tree = _ensure_tree(db, cid)
    target = next((x for x in tree.get("departments", []) if x["id"] == dept_id), None)
    if not target:
        raise AppError("Department not found", 404, "NOT_FOUND")
    name = payload.name.strip()
    new_st = {
        "id": f"st_{uuid.uuid4().hex[:10]}",
        "name": name,
        "code": (payload.code or name[:5]).strip().upper().replace(" ", "")[:8] or "SUB",
        "description": (payload.description or "").strip(),
        "is_licensed_ta": bool(payload.is_licensed_ta),
        "default_role_code": payload.default_role_code or "employee",
        "default_permissions": payload.default_permissions or _default_perms_for_role(payload.default_role_code or "employee"),
    }
    target.setdefault("subteams", []).append(new_st)
    _save_tree(db, cid, tree)
    log_audit(db, "dept_access.subteam_created", "department", dept_id, auth=auth, company_id=cid, new_value={"subteam": name, "code": new_st["code"]})
    db.commit()
    return ok(build_company_dept_access(db, cid), f"Subteam '{name}' added under {target['name']}.")


@dept_access_router.put("/subteams/{subteam_id}")
def update_subteam(
    subteam_id: str,
    payload: SubteamCreateIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    tree = _ensure_tree(db, cid)
    found = None
    for d in tree.get("departments", []):
        for st in d.get("subteams", []):
            if st["id"] == subteam_id:
                st["name"] = payload.name.strip()
                st["code"] = (payload.code or st.get("code") or "SUB").strip().upper()[:8]
                st["description"] = (payload.description or "").strip()
                st["is_licensed_ta"] = bool(payload.is_licensed_ta)
                st["default_role_code"] = payload.default_role_code or st.get("default_role_code") or "employee"
                if payload.default_permissions:
                    st["default_permissions"] = payload.default_permissions
                found = st
                break
    if not found:
        raise AppError("Subteam not found", 404, "NOT_FOUND")
    _save_tree(db, cid, tree)
    log_audit(db, "dept_access.subteam_updated", "subteam", subteam_id, auth=auth, company_id=cid, new_value={"name": found["name"]})
    db.commit()
    return ok(build_company_dept_access(db, cid), f"Subteam '{found['name']}' updated.")


@dept_access_router.delete("/subteams/{subteam_id}")
def delete_subteam(
    subteam_id: str,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    tree = _ensure_tree(db, cid)
    removed_name = None
    for d in tree.get("departments", []):
        before = len(d.get("subteams", []))
        for st in d.get("subteams", []):
            if st["id"] == subteam_id:
                removed_name = st["name"]
        d["subteams"] = [s for s in d.get("subteams", []) if s["id"] != subteam_id]
        if len(d["subteams"]) < before:
            break
    if not removed_name:
        raise AppError("Subteam not found", 404, "NOT_FOUND")
    _save_tree(db, cid, tree)
    # Clear subteam pointer from member metadata rows
    for ps in db.query(PlatformSetting).filter(PlatformSetting.key.like(f"dept_login_meta:{cid}:%")).all():
        if isinstance(ps.value_json, dict) and ps.value_json.get("subteam_id") == subteam_id:
            data = dict(ps.value_json)
            data["subteam_id"] = None
            ps.value_json = data
    log_audit(db, "dept_access.subteam_deleted", "subteam", subteam_id, auth=auth, company_id=cid, previous_value={"name": removed_name})
    db.commit()
    return ok(build_company_dept_access(db, cid), f"Subteam '{removed_name}' deleted.")


@dept_access_router.post("/accounts", status_code=201)
def create_dept_login_account(
    payload: DeptLoginAccountCreateIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    """Create a separate Department / Subteam login with real credentials, role & security permissions."""
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    if not company:
        raise AppError("Company not found", 404, "NOT_FOUND")

    tree = _ensure_tree(db, cid)
    dept_entry = next((x for x in tree.get("departments", []) if x["id"] == payload.department_id), None)
    if not dept_entry:
        raise AppError("Selected department not found.", 404, "DEPARTMENT_NOT_FOUND")
    subteam_obj = None
    if payload.subteam_id:
        subteam_obj = next((s for s in dept_entry.get("subteams", []) if s["id"] == payload.subteam_id), None)

    role_code = (payload.role_code or "employee").strip().lower()
    if role_code in ("employer_owner", "master_super_admin", "platform_admin"):
        raise AppError("Cannot assign owner or platform admin role here.", 400, "INVALID_ROLE")

    email = payload.email.strip().lower()
    if db.query(User).filter_by(email=email).first():
        raise AppError(f"An account with email '{email}' already exists.", 409, "EMAIL_EXISTS")

    # Enforce verification + role license quotas ONLY for licensed HR seats (TA Director / Recruiter)
    ents = get_company_entitlements(db, cid)
    bucket = ROLE_TO_LICENSE_BUCKET.get(role_code)
    issued_key = None
    if bucket in ("ta_director", "recruiter"):
        if company.verification_status != "verified":
            raise AppError(
                "Company must be verified by Master Super Admin before creating licensed TA Director or Recruiter accounts.",
                403,
                "COMPANY_NOT_VERIFIED",
            )
        quota = ents["role_licenses"][bucket]
        if quota["at_limit"]:
            raise AppError(
                f"{quota['label']} license limit reached ({quota['used_seats']}/{quota['licensed_seats']} used) for {ents['plan_name']} plan.",
                402,
                "ROLE_LICENSE_LIMIT_REACHED",
            )

    raw_pw = (payload.password or "").strip()
    if raw_pw and len(raw_pw) < 8:
        raise AppError("Password must be at least 8 characters.", 400, "WEAK_PASSWORD")
    pw_to_use = raw_pw if raw_pw else _gen_pw(12)

    perms = list(dict.fromkeys(payload.security_permissions or _default_perms_for_role(role_code)))
    now = datetime.now(timezone.utc)

    new_user = User(
        email=email,
        mobile=(payload.mobile or "").strip() or None,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(pw_to_use),
        user_type="employer",
        email_verified=True,
        terms_accepted_at=now,
        privacy_accepted_at=now,
    )
    db.add(new_user)
    db.flush()

    role_obj = _ensure_role_row(db, role_code, cid=cid, permissions=perms)
    db.add(UserRole(user_id=new_user.id, role_id=role_obj.id, company_id=cid, assigned_by_id=auth.user.id))

    member = CompanyMember(
        company_id=cid,
        user_id=new_user.id,
        department_id=dept_entry["id"],
        role_code=role_code,
        title=(payload.title or "").strip() or (subteam_obj["name"] + " — " if subteam_obj else "") + ROLE_PRESETS.get(role_code, {}).get("label", role_code.replace("_", " ").title()),
        is_active=True,
    )
    db.add(member)
    db.flush()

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
            plan_name=f"{ents['plan_name']} — {ents['role_licenses'][bucket]['label']} Seat",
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
            notes=f"Auto-issued seat license for {dept_entry['name']} / {subteam_obj['name'] if subteam_obj else 'Core'} ({email})",
        )
        db.add(lic)
        db.flush()
        db.add(LicenseAuditEvent(
            license_id=lic.id,
            event_type="seat_assigned",
            actor_user_id=auth.user.id,
            details={"email": email, "role_code": role_code, "department": dept_entry["name"]},
        ))

    meta = {
        "department_id": dept_entry["id"],
        "department_name": dept_entry["name"],
        "subteam_id": subteam_obj["id"] if subteam_obj else None,
        "subteam_name": subteam_obj["name"] if subteam_obj else None,
        "access_level": payload.access_level or "member",
        "security_permissions": perms,
        "is_department_login": True,
        "managed_by_name": auth.user.full_name,
        "password_updated_at": now.isoformat(),
        "notes": (payload.notes or "").strip(),
    }
    db.add(PlatformSetting(
        key=_login_meta_key(cid, member.id),
        category="dept_login",
        value_json=meta,
        description=f"Department login metadata for {email}",
    ))

    # Never log plaintext password in audit log!
    log_audit(
        db,
        "dept_access.login_created",
        "company_member",
        member.id,
        auth=auth,
        company_id=cid,
        new_value={
            "email": email,
            "department": dept_entry["name"],
            "subteam": subteam_obj["name"] if subteam_obj else None,
            "role_code": role_code,
            "license_key": issued_key,
            "permissions_count": len(perms),
        },
    )
    db.commit()

    return ok(
        {
            "member_id": member.id,
            "user_id": new_user.id,
            "full_name": new_user.full_name,
            "email": new_user.email,
            "department_name": dept_entry["name"],
            "subteam_name": subteam_obj["name"] if subteam_obj else None,
            "role_code": role_code,
            "temporary_password": pw_to_use,
            "license_key": issued_key,
            "security_permissions": perms,
            "role_licenses": get_company_role_license_usage(db, cid, ents["plan_code"]),
        },
        f"Login created for {new_user.email} under {dept_entry['name']}" + (f" · License: {issued_key}" if issued_key else ""),
    )


@dept_access_router.put("/accounts/{member_id}")
def update_dept_login_account(
    member_id: str,
    payload: DeptLoginAccountUpdateIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    m = db.query(CompanyMember).filter_by(id=member_id, company_id=cid).first()
    if not m:
        raise AppError("Team account not found", 404, "NOT_FOUND")
    u = db.query(User).filter_by(id=m.user_id).first()
    if not u:
        raise AppError("User account not found", 404, "NOT_FOUND")

    tree = _ensure_tree(db, cid)
    ps = db.query(PlatformSetting).filter_by(key=_login_meta_key(cid, m.id)).first()
    meta = dict(ps.value_json) if (ps and isinstance(ps.value_json, dict)) else {}

    if payload.department_id:
        dept_entry = next((x for x in tree.get("departments", []) if x["id"] == payload.department_id), None)
        if not dept_entry:
            raise AppError("Selected department not found", 404, "NOT_FOUND")
        m.department_id = dept_entry["id"]
        meta["department_id"] = dept_entry["id"]
        meta["department_name"] = dept_entry["name"]
        if payload.subteam_id is not None:
            st = next((s for s in dept_entry.get("subteams", []) if s["id"] == payload.subteam_id), None)
            meta["subteam_id"] = st["id"] if st else None
            meta["subteam_name"] = st["name"] if st else None
    elif payload.subteam_id is not None:
        meta["subteam_id"] = payload.subteam_id or None

    if payload.role_code and payload.role_code != m.role_code:
        if m.role_code == "employer_owner":
            raise AppError("Company Owner role cannot be downgraded here.", 400, "PROTECTED_ROLE")
        m.role_code = payload.role_code.strip().lower()
        role_obj = _ensure_role_row(db, m.role_code, cid=cid, permissions=payload.security_permissions)
        db.query(UserRole).filter_by(user_id=u.id, company_id=cid).delete(synchronize_session=False)
        db.add(UserRole(user_id=u.id, role_id=role_obj.id, company_id=cid, assigned_by_id=auth.user.id))

    if payload.title is not None:
        m.title = payload.title.strip() or m.title
    if payload.access_level is not None:
        meta["access_level"] = payload.access_level
    if payload.security_permissions is not None:
        meta["security_permissions"] = list(dict.fromkeys(payload.security_permissions))
    if payload.notes is not None:
        meta["notes"] = payload.notes.strip()
    if payload.is_active is not None and m.role_code != "employer_owner":
        m.is_active = bool(payload.is_active)
        u.is_suspended = not bool(payload.is_active)
        if not payload.is_active:
            _revoke_user_sessions(db, u.id)

    meta["managed_by_name"] = auth.user.full_name
    if ps:
        ps.value_json = meta
    else:
        db.add(PlatformSetting(key=_login_meta_key(cid, m.id), category="dept_login", value_json=meta, description=f"Department login metadata for {u.email}"))

    log_audit(db, "dept_access.login_updated", "company_member", m.id, auth=auth, company_id=cid, new_value={"email": u.email, "role_code": m.role_code, "permissions_count": len(meta.get("security_permissions", []))})
    db.commit()
    return ok(build_company_dept_access(db, cid), f"Updated access & permissions for {u.full_name}.")


@dept_access_router.post("/accounts/{member_id}/reset-password")
def reset_dept_login_password(
    member_id: str,
    payload: DeptResetPasswordIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    m = db.query(CompanyMember).filter_by(id=member_id, company_id=cid).first()
    if not m:
        raise AppError("Team account not found", 404, "NOT_FOUND")
    u = db.query(User).filter_by(id=m.user_id).first()
    if not u:
        raise AppError("User account not found", 404, "NOT_FOUND")

    raw_pw = (payload.password or "").strip()
    if raw_pw and len(raw_pw) < 8:
        raise AppError("Password must be at least 8 characters.", 400, "WEAK_PASSWORD")
    new_pw = raw_pw if raw_pw else _gen_pw(12)
    u.password_hash = hash_password(new_pw)
    revoked = _revoke_user_sessions(db, u.id)

    now_iso = datetime.now(timezone.utc).isoformat()
    ps = db.query(PlatformSetting).filter_by(key=_login_meta_key(cid, m.id)).first()
    meta = dict(ps.value_json) if (ps and isinstance(ps.value_json, dict)) else {}
    meta["password_updated_at"] = now_iso
    meta["managed_by_name"] = auth.user.full_name
    if ps:
        ps.value_json = meta
    else:
        db.add(PlatformSetting(key=_login_meta_key(cid, m.id), category="dept_login", value_json=meta, description=f"Department login metadata for {u.email}"))

    # Plaintext password NEVER logged
    log_audit(db, "dept_access.password_reset", "company_member", m.id, auth=auth, company_id=cid, new_value={"email": u.email, "sessions_revoked": revoked})
    db.commit()
    return ok(
        {"member_id": m.id, "email": u.email, "temporary_password": new_pw, "sessions_revoked": revoked, "password_updated_at": now_iso},
        f"Password reset for {u.email} ({revoked} active session(s) signed out).",
    )


@dept_access_router.post("/accounts/{member_id}/toggle-status")
def toggle_dept_login_status(
    member_id: str,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    m = db.query(CompanyMember).filter_by(id=member_id, company_id=cid).first()
    if not m:
        raise AppError("Team account not found", 404, "NOT_FOUND")
    if m.role_code == "employer_owner":
        raise AppError("Company Owner account cannot be suspended here.", 400, "PROTECTED_ROLE")
    u = db.query(User).filter_by(id=m.user_id).first()
    if not u:
        raise AppError("User account not found", 404, "NOT_FOUND")
    next_active = not bool(m.is_active and not u.is_suspended)
    m.is_active = next_active
    u.is_suspended = not next_active
    revoked = _revoke_user_sessions(db, u.id) if not next_active else 0
    log_audit(db, "dept_access.status_toggled", "company_member", m.id, auth=auth, company_id=cid, new_value={"email": u.email, "is_active": next_active, "sessions_revoked": revoked})
    db.commit()
    return ok(build_company_dept_access(db, cid), f"{u.full_name} {'activated' if next_active else 'disabled'}.")


@dept_access_router.delete("/accounts/{member_id}")
def revoke_dept_login_account(
    member_id: str,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    m = db.query(CompanyMember).filter_by(id=member_id, company_id=cid).first()
    if not m:
        raise AppError("Team account not found", 404, "NOT_FOUND")
    if m.role_code == "employer_owner":
        raise AppError("Company Owner account cannot be removed.", 400, "PROTECTED_ROLE")
    u = db.query(User).filter_by(id=m.user_id).first()
    if u:
        _revoke_user_sessions(db, u.id)
        u.is_suspended = True
        db.query(UserRole).filter_by(user_id=u.id, company_id=cid).delete(synchronize_session=False)
        for lic in db.query(License).filter_by(company_id=cid, user_id=u.id, status="active").all():
            lic.status = "revoked"
    ps = db.query(PlatformSetting).filter_by(key=_login_meta_key(cid, m.id)).first()
    if ps:
        db.delete(ps)
    email = u.email if u else member_id
    db.delete(m)
    log_audit(db, "dept_access.login_revoked", "company_member", member_id, auth=auth, company_id=cid, previous_value={"email": email})
    db.commit()
    return ok(build_company_dept_access(db, cid), f"Access revoked for {email}.")


@dept_access_router.post("/assign-employee")
def assign_employee_to_subteam(
    payload: AssignEmployeeIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    m = db.query(CompanyMember).filter_by(id=payload.member_id, company_id=cid).first()
    if not m:
        raise AppError("Employee not found", 404, "NOT_FOUND")
    tree = _ensure_tree(db, cid)
    dept_entry = next((x for x in tree.get("departments", []) if x["id"] == payload.department_id), None)
    if not dept_entry:
        raise AppError("Department not found", 404, "NOT_FOUND")
    sub_obj = next((s for s in dept_entry.get("subteams", []) if s["id"] == payload.subteam_id), None) if payload.subteam_id else None

    m.department_id = dept_entry["id"]
    ps = db.query(PlatformSetting).filter_by(key=_login_meta_key(cid, m.id)).first()
    meta = dict(ps.value_json) if (ps and isinstance(ps.value_json, dict)) else {}
    meta["department_id"] = dept_entry["id"]
    meta["department_name"] = dept_entry["name"]
    meta["subteam_id"] = sub_obj["id"] if sub_obj else None
    meta["subteam_name"] = sub_obj["name"] if sub_obj else None
    meta["managed_by_name"] = auth.user.full_name
    if ps:
        ps.value_json = meta
    else:
        db.add(PlatformSetting(key=_login_meta_key(cid, m.id), category="dept_login", value_json=meta, description=f"Department assignment for member {m.id}"))
    log_audit(db, "dept_access.employee_assigned", "company_member", m.id, auth=auth, company_id=cid, new_value={"department": dept_entry["name"], "subteam": sub_obj["name"] if sub_obj else None})
    db.commit()
    return ok(build_company_dept_access(db, cid), f"Assigned employee to {dept_entry['name']}" + (f" → {sub_obj['name']}" if sub_obj else ""))
