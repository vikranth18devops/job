"""Global Enterprise Hierarchy APIs (Parent Company, Subsidiaries, Hubs, Business Units, Departments, Reporting Hierarchy).

Zero-migration design stored in `PlatformSetting(key=f"enterprise_hierarchy:{company_id}")` and
shared by BOTH Employer ATS Studio and Master Super Admin.
"""

from __future__ import annotations

import uuid
from copy import deepcopy
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.deps import AuthContext, get_db, log_audit, require_permission
from app.core.responses import AppError, ok
from app.models import Company, CompanyMember, PlatformSetting, User

hierarchy_router = APIRouter(prefix="/enterprise-hierarchy", tags=["Enterprise Hierarchy"])


def _key(cid: str) -> str:
    return f"enterprise_hierarchy:{cid}"


def _require_company_id(auth: AuthContext) -> str:
    cid = auth.company_id
    if not cid:
        raise AppError("No company associated with this account.", 403, "NO_COMPANY")
    return cid


DEFAULT_SUBSIDIARIES = [
    {
        "id": "sub_in",
        "name": "India",
        "code": "IND",
        "legal_entity": "India Private Limited",
        "currency": "INR",
        "region": "APAC",
        "hubs": ["Hyderabad", "Bengaluru", "Chennai", "Pune"],
        "is_active": True,
    },
    {
        "id": "sub_us",
        "name": "United States",
        "code": "USA",
        "legal_entity": "Americas Inc.",
        "currency": "USD",
        "region": "AMER",
        "hubs": [],
        "is_active": True,
    },
    {
        "id": "sub_uk",
        "name": "United Kingdom",
        "code": "GBR",
        "legal_entity": "UK Ltd.",
        "currency": "GBP",
        "region": "EMEA",
        "hubs": [],
        "is_active": True,
    },
    {
        "id": "sub_sg",
        "name": "Singapore",
        "code": "SGP",
        "legal_entity": "APAC Pte. Ltd.",
        "currency": "SGD",
        "region": "APAC",
        "hubs": [],
        "is_active": True,
    },
]

DEFAULT_BUSINESS_UNITS = [
    {"id": "bu_it", "code": "BU-IT", "name": "IT Services", "color": "#2563EB", "description": "Managed infrastructure, cloud delivery, enterprise support, and modernization.", "is_active": True},
    {"id": "bu_pe", "code": "BU-PE", "name": "Product Engineering", "color": "#7C3AED", "description": "Core SaaS platforms, AI systems, architecture, and product R&D.", "is_active": True},
    {"id": "bu_co", "code": "BU-CO", "name": "Consulting", "color": "#059669", "description": "Digital transformation advisory, solution architecture, and client strategy.", "is_active": True},
    {"id": "bu_op", "code": "BU-OP", "name": "Operations", "color": "#EA580C", "description": "Global business operations, delivery governance, facilities, and procurement.", "is_active": True},
]

DEFAULT_DEPARTMENTS = [
    {"id": "ed_eng", "code": "ENG", "name": "Engineering", "color": "#2563EB", "description": "Software engineering, full-stack, mobile, QA, and platform architecture."},
    {"id": "ed_dev", "code": "CLD", "name": "DevOps / Cloud", "color": "#0891B2", "description": "Azure/AWS/GCP cloud infrastructure, CI/CD, SRE, and Kubernetes."},
    {"id": "ed_sec", "code": "SEC", "name": "Security", "color": "#DC2626", "description": "Cybersecurity, IAM, SSO/MFA, SOC monitoring, and compliance audits."},
    {"id": "ed_hr", "code": "HR", "name": "Human Resources", "color": "#059669", "description": "HR operations, payroll, policies, employee relations, and L&D."},
    {"id": "ed_ta", "code": "TA", "name": "Talent Acquisition", "color": "#10B981", "description": "Licensed recruiting, sourcing, campus drives, and employer branding."},
    {"id": "ed_fin", "code": "FIN", "name": "Finance", "color": "#D97706", "description": "FP&A, taxation, billing, payroll disbursements, and statutory audits."},
    {"id": "ed_sls", "code": "SLS", "name": "Sales", "color": "#7C3AED", "description": "Enterprise sales, global account management, alliances, and revenue ops."},
]

DEFAULT_REPORTING_LEVELS = [
    {"id": "rl_ceo", "order": 1, "code": "L1", "title": "CEO", "description": "Global executive authority, board governance & company strategy.", "color": "#0F172A"},
    {"id": "rl_vp", "order": 2, "code": "L2", "title": "VP", "description": "Regional / Business Unit leadership & multi-department P&L.", "color": "#4F46E5"},
    {"id": "rl_dir", "order": 3, "code": "L3", "title": "Director", "description": "Functional head across Engineering, HR, TA, Cloud, or Sales.", "color": "#2563EB"},
    {"id": "rl_sm", "order": 4, "code": "L4", "title": "Senior Manager", "description": "Cross-team delivery, workforce planning & policy enforcement.", "color": "#0891B2"},
    {"id": "rl_mgr", "order": 5, "code": "L5", "title": "Manager", "description": "People manager approving leaves, timesheets, goals & certifications.", "color": "#059669"},
    {"id": "rl_tl", "order": 6, "code": "L6", "title": "Team Lead", "description": "Technical / operational lead guiding sprints, reviews & daily execution.", "color": "#D97706"},
    {"id": "rl_emp", "order": 7, "code": "L7", "title": "Employee", "description": "Individual contributor logging attendance, timesheets, OKRs & learning.", "color": "#64748B"},
]


def _classify_member_tier(role_code: str, title: str) -> str:
    rc = (role_code or "").lower()
    t = (title or "").lower()
    if rc == "employer_owner" or "ceo" in t or "founder" in t or "chief" in t:
        return "CEO"
    if rc == "employer_admin" or "vp" in t or "vice president" in t:
        return "VP"
    if rc in ("ta_director", "hr_manager") or "director" in t or "head" in t:
        return "Director"
    if "senior manager" in t or "sr manager" in t:
        return "Senior Manager"
    if rc in ("hiring_manager", "it_admin") or "manager" in t:
        return "Manager"
    if "lead" in t or rc == "it_security":
        return "Team Lead"
    return "Employee"


def _default_payload(company: Company) -> dict:
    return {
        "parent_company": {
            "name": company.name,
            "code": company.company_code or "HQ",
            "headquarters": f"{company.city or 'Bengaluru'}, {company.country or 'India'}",
            "website": company.website or "",
            "industry": company.industry or "Global Technology & Services",
            "tagline": company.tagline or "Global Parent Holding Entity",
        },
        "subsidiaries": deepcopy(DEFAULT_SUBSIDIARIES),
        "business_units": deepcopy(DEFAULT_BUSINESS_UNITS),
        "departments": deepcopy(DEFAULT_DEPARTMENTS),
        "reporting_levels": deepcopy(DEFAULT_REPORTING_LEVELS),
    }


def build_enterprise_hierarchy(db: Session, cid: str) -> dict:
    company = db.query(Company).filter_by(id=cid).first()
    if not company:
        return {"parent_company": {}, "subsidiaries": [], "business_units": [], "departments": [], "reporting_levels": [], "summary": {}}

    ps = db.query(PlatformSetting).filter_by(key=_key(cid)).first()
    if not ps or not isinstance(ps.value_json, dict):
        data = _default_payload(company)
        db.add(PlatformSetting(key=_key(cid), category="enterprise_hierarchy", value_json=data, description=f"Global enterprise hierarchy for {company.name}"))
        db.commit()
    else:
        data = deepcopy(ps.value_json)

    # Enrich Reporting Hierarchy with real employees & live HRMS reporting tree (direct reports / team members)
    from app.employers.hrms import _build_employees

    hrms_emps = _build_employees(db, company)
    direct_reports_by_mgr: dict[str, list[dict]] = {}
    for e in hrms_emps:
        mgr_id = e.get("reporting_manager_id")
        if mgr_id:
            direct_reports_by_mgr.setdefault(mgr_id, []).append({
                "member_id": e["member_id"],
                "employee_code": e.get("employee_code"),
                "full_name": e["full_name"],
                "email": e["email"],
                "role_code": e["role_code"],
                "title": e["title"],
                "department_name": e.get("department_name") or "General",
                "work_location": e.get("work_location") or "",
                "is_active": bool(e.get("is_active", True)),
            })

    def _collect_downstream(mid: str, visited: set[str] | None = None) -> list[dict]:
        seen = visited if visited is not None else {mid}
        out: list[dict] = []
        for rep in direct_reports_by_mgr.get(mid, []):
            rmid = rep["member_id"]
            if rmid in seen:
                continue
            seen.add(rmid)
            out.append(rep)
            out.extend(_collect_downstream(rmid, seen))
        return out

    by_tier: dict[str, list[dict]] = {}
    all_employees_out: list[dict] = []
    for e in hrms_emps:
        mid = e["member_id"]
        tier = _classify_member_tier(e.get("role_code", ""), e.get("title") or "")
        d_reports = direct_reports_by_mgr.get(mid, [])
        all_team = _collect_downstream(mid)
        all_employees_out.append({
            "member_id": mid,
            "employee_code": e.get("employee_code"),
            "full_name": e["full_name"],
            "email": e["email"],
            "role_code": e.get("role_code"),
            "title": e.get("title") or "",
            "department_name": e.get("department_name") or "General",
            "work_location": e.get("work_location") or "",
            "reporting_manager_id": e.get("reporting_manager_id"),
            "reporting_manager_name": e.get("reporting_manager_name"),
            "tier": tier,
            "is_active": bool(e.get("is_active", True)),
        })
        by_tier.setdefault(tier, []).append({
            "member_id": mid,
            "employee_code": e.get("employee_code"),
            "full_name": e["full_name"],
            "email": e["email"],
            "role_code": e.get("role_code"),
            "title": e.get("title") or e.get("role_code", "").replace("_", " ").title(),
            "department_name": e.get("department_name") or "General",
            "work_location": e.get("work_location") or "",
            "is_active": bool(e.get("is_active", True)),
            "reporting_manager_id": e.get("reporting_manager_id"),
            "reporting_manager_name": e.get("reporting_manager_name"),
            "direct_reports_count": len(d_reports),
            "direct_reports": d_reports,
            "all_team_count": len(all_team),
        })

    levels_out = []
    for lv in sorted(data.get("reporting_levels", []), key=lambda x: x.get("order", 99)):
        matched = by_tier.get(lv["title"], [])
        levels_out.append({**lv, "members": matched, "members_count": len(matched)})

    subs = data.get("subsidiaries", [])
    total_hubs = sum(len(s.get("hubs") or []) for s in subs)

    return {
        "company_id": cid,
        "parent_company": data.get("parent_company", _default_payload(company)["parent_company"]),
        "subsidiaries": subs,
        "business_units": data.get("business_units", []),
        "departments": data.get("departments", []),
        "reporting_levels": levels_out,
        "all_employees": all_employees_out,
        "summary": {
            "subsidiaries_count": len(subs),
            "hubs_count": total_hubs,
            "business_units_count": len(data.get("business_units", [])),
            "departments_count": len(data.get("departments", [])),
            "reporting_levels_count": len(levels_out),
            "total_employees": len(hrms_emps),
        },
    }


class HierarchyUpdateIn(BaseModel):
    parent_company: Optional[dict] = None
    subsidiaries: Optional[list[dict]] = None
    business_units: Optional[list[dict]] = None
    departments: Optional[list[dict]] = None
    reporting_levels: Optional[list[dict]] = None


@hierarchy_router.get("")
def get_hierarchy(
    auth: AuthContext = Depends(require_permission("company:view")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    return ok(build_enterprise_hierarchy(db, cid))


@hierarchy_router.put("")
def update_hierarchy(
    payload: HierarchyUpdateIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    ps = db.query(PlatformSetting).filter_by(key=_key(cid)).first()
    curr = deepcopy(ps.value_json) if (ps and isinstance(ps.value_json, dict)) else _default_payload(company)

    if payload.parent_company is not None:
        curr["parent_company"] = payload.parent_company
    if payload.subsidiaries is not None:
        for s in payload.subsidiaries:
            if not s.get("id"):
                s["id"] = f"sub_{uuid.uuid4().hex[:6]}"
        curr["subsidiaries"] = payload.subsidiaries
    if payload.business_units is not None:
        for b in payload.business_units:
            if not b.get("id"):
                b["id"] = f"bu_{uuid.uuid4().hex[:6]}"
        curr["business_units"] = payload.business_units
    if payload.departments is not None:
        for d in payload.departments:
            if not d.get("id"):
                d["id"] = f"ed_{uuid.uuid4().hex[:6]}"
        curr["departments"] = payload.departments
    if payload.reporting_levels is not None:
        for idx, lv in enumerate(payload.reporting_levels, start=1):
            if not lv.get("id"):
                lv["id"] = f"rl_{uuid.uuid4().hex[:6]}"
            lv["order"] = idx
        curr["reporting_levels"] = payload.reporting_levels

    if ps:
        ps.value_json = curr
    else:
        db.add(PlatformSetting(key=_key(cid), category="enterprise_hierarchy", value_json=curr, description=f"Global enterprise hierarchy for {company.name}"))

    log_audit(db, "enterprise_hierarchy.updated", "company", cid, auth=auth, company_id=cid, new_value={"subsidiaries": len(curr["subsidiaries"]), "business_units": len(curr["business_units"]), "departments": len(curr["departments"]), "reporting_levels": len(curr["reporting_levels"])})
    db.commit()
    return ok(build_enterprise_hierarchy(db, cid), "Global Enterprise Hierarchy saved.")


@hierarchy_router.post("/reset")
def reset_hierarchy(
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    defaults = _default_payload(company)
    ps = db.query(PlatformSetting).filter_by(key=_key(cid)).first()
    if ps:
        ps.value_json = defaults
    else:
        db.add(PlatformSetting(key=_key(cid), category="enterprise_hierarchy", value_json=defaults, description=f"Global enterprise hierarchy for {company.name}"))
    db.commit()
    return ok(build_enterprise_hierarchy(db, cid), "Enterprise Hierarchy reset to default MNC blueprint.")
