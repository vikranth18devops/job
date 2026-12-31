"""Per-company dynamic Org Flow Blueprint: Departments, Roles, CRUD & Enable/Disable toggles."""
from __future__ import annotations

import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import AuthContext, log_audit, require_permission
from app.core.responses import AppError, ok
from app.models import PlatformSetting

blueprint_router = APIRouter()

DEFAULT_ORG_BLUEPRINT: List[Dict[str, Any]] = [
    {
        "name": "Executive Leadership",
        "code": "EXEC",
        "color": "#4F46E5",
        "roles": [
            "Chief Executive Officer (CEO)",
            "Chief Technology Officer (CTO)",
            "Senior Vice President (SVP)",
            "Vice President (VP)",
            "Senior Director",
            "Director",
        ],
    },
    {
        "name": "Human Resources Department",
        "code": "HR",
        "color": "#10B981",
        "roles": [
            "HR Manager",
            "Talent Acquisition (TA) Lead",
            "Senior Recruiter",
            "Technical Recruiter",
            "Non-Technical Recruiter",
            "HR Executive",
            "HR Operations Executive",
        ],
    },
    {
        "name": "Engineering / Development Department",
        "code": "ENG",
        "color": "#2563EB",
        "roles": [
            "VP – Engineering",
            "Senior Director – Engineering",
            "Director – Engineering",
            "Senior Engineering Manager",
            "Engineering Manager",
            "Technical Lead",
            "Principal Engineer",
            "Senior Software Engineer",
            "Software Engineer",
            "Associate Software Engineer",
            "Junior Software Engineer",
        ],
    },
    {
        "name": "Quality Assurance Department",
        "code": "QA",
        "color": "#7C3AED",
        "roles": [
            "Director – Quality Engineering",
            "Senior QA Manager",
            "QA Manager",
            "QA Lead",
            "Senior QA Engineer",
            "QA Automation Engineer",
            "Manual QA Engineer",
            "Performance Test Engineer",
            "Junior QA Engineer",
        ],
    },
    {
        "name": "IT Asset Management Department",
        "code": "ITAM",
        "color": "#0891B2",
        "roles": [
            "IT Asset Manager",
            "IT Asset Team Lead",
            "IT Asset Executive",
            "IT Support Engineer",
            "Desktop Support Engineer",
        ],
    },
    {
        "name": "Background Verification Department",
        "code": "BGC",
        "color": "#0D9488",
        "roles": [
            "BGC Manager",
            "BGC Team Lead",
            "BGC Executive",
            "Verification Specialist",
            "BGC Coordinator",
        ],
    },
    {
        "name": "Administration & Facilities Department",
        "code": "ADMIN",
        "color": "#F97316",
        "roles": [
            "Admin & Facilities Manager",
            "Admin Team Lead",
            "Admin Executive",
            "Facilities Executive",
            "Front Office Executive",
            "Office Assistant",
            "Security Coordinator",
        ],
    },
    {
        "name": "Finance & Accounts Department",
        "code": "FIN",
        "color": "#D97706",
        "roles": [
            "CFO / Finance Director",
            "Finance Manager",
            "Accounts Manager",
            "Senior Accountant",
            "Accountant",
            "Payroll Executive",
        ],
    },
]


def _key(company_id: str) -> str:
    return f"org_blueprint:{company_id}"


def _require_cid(auth: AuthContext) -> str:
    if not auth.company_id:
        raise AppError("Company context required.", 403, "NO_COMPANY")
    return auth.company_id


def _seed_default() -> List[Dict[str, Any]]:
    out = []
    for d in DEFAULT_ORG_BLUEPRINT:
        out.append({
            "id": f"dept_{uuid.uuid4().hex[:8]}",
            "name": d["name"],
            "code": d["code"],
            "color": d["color"],
            "enabled": True,
            "roles": [
                {
                    "id": f"role_{uuid.uuid4().hex[:8]}",
                    "name": r,
                    "enabled": True,
                }
                for r in d["roles"]
            ],
        })
    return out


def _load(db: Session, cid: str) -> tuple[PlatformSetting, List[Dict[str, Any]]]:
    ps = db.query(PlatformSetting).filter_by(key=_key(cid)).first()
    if not ps:
        data = _seed_default()
        ps = PlatformSetting(key=_key(cid), value_json={"departments": data})
        db.add(ps)
        db.commit()
        db.refresh(ps)
        return ps, data
    val = ps.value_json if isinstance(ps.value_json, dict) else {}
    depts = val.get("departments")
    if not isinstance(depts, list):
        depts = _seed_default()
        ps.value_json = {"departments": depts}
        db.commit()
    return ps, depts


def _save(db: Session, ps: PlatformSetting, depts: List[Dict[str, Any]]) -> None:
    from sqlalchemy.orm.attributes import flag_modified
    ps.value_json = {"departments": depts}
    flag_modified(ps, "value_json")
    db.commit()


class DeptCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    code: Optional[str] = None
    color: str = "#4F46E5"


class DeptUpdateIn(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    color: Optional[str] = None
    enabled: Optional[bool] = None


class RoleCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)


class RoleUpdateIn(BaseModel):
    name: Optional[str] = None
    enabled: Optional[bool] = None


@blueprint_router.get("/org-blueprint")
def get_org_blueprint(
    auth: AuthContext = Depends(require_permission("company:view")),
    db: Session = Depends(get_db),
):
    cid = _require_cid(auth)
    _, depts = _load(db, cid)
    return ok({"departments": depts})


@blueprint_router.post("/org-blueprint/departments", status_code=201)
def create_blueprint_dept(
    payload: DeptCreateIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_cid(auth)
    ps, depts = _load(db, cid)
    name = payload.name.strip()
    if any(d["name"].strip().lower() == name.lower() for d in depts):
        raise AppError("A department with this name already exists.", 400, "DUPLICATE_DEPT")
    code = (payload.code or "".join(w[0] for w in name.split() if w)[:4]).upper() or "DEPT"
    new_dept = {
        "id": f"dept_{uuid.uuid4().hex[:8]}",
        "name": name,
        "code": code,
        "color": payload.color or "#4F46E5",
        "enabled": True,
        "roles": [],
    }
    depts.append(new_dept)
    _save(db, ps, depts)
    log_audit(db, "org_blueprint.dept_created", "org_blueprint", new_dept["id"], auth=auth, company_id=cid, new_value={"name": name})
    db.commit()
    return ok(new_dept, f"Department '{name}' created")


@blueprint_router.put("/org-blueprint/departments/{dept_id}")
def update_blueprint_dept(
    dept_id: str,
    payload: DeptUpdateIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_cid(auth)
    ps, depts = _load(db, cid)
    target = next((d for d in depts if d["id"] == dept_id), None)
    if not target:
        raise AppError("Department not found.", 404, "NOT_FOUND")
    if payload.name is not None and payload.name.strip():
        target["name"] = payload.name.strip()
    if payload.code is not None and payload.code.strip():
        target["code"] = payload.code.strip().upper()[:6]
    if payload.color is not None:
        target["color"] = payload.color
    if payload.enabled is not None:
        target["enabled"] = bool(payload.enabled)
    _save(db, ps, depts)
    return ok(target, f"Department '{target['name']}' updated")


@blueprint_router.delete("/org-blueprint/departments/{dept_id}")
def delete_blueprint_dept(
    dept_id: str,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_cid(auth)
    ps, depts = _load(db, cid)
    target = next((d for d in depts if d["id"] == dept_id), None)
    if not target:
        raise AppError("Department not found.", 404, "NOT_FOUND")
    depts = [d for d in depts if d["id"] != dept_id]
    _save(db, ps, depts)
    log_audit(db, "org_blueprint.dept_deleted", "org_blueprint", dept_id, auth=auth, company_id=cid, previous_value={"name": target["name"]})
    db.commit()
    return ok({"id": dept_id}, f"Department '{target['name']}' deleted")


@blueprint_router.post("/org-blueprint/departments/{dept_id}/roles", status_code=201)
def create_blueprint_role(
    dept_id: str,
    payload: RoleCreateIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_cid(auth)
    ps, depts = _load(db, cid)
    target = next((d for d in depts if d["id"] == dept_id), None)
    if not target:
        raise AppError("Department not found.", 404, "NOT_FOUND")
    name = payload.name.strip()
    roles = target.setdefault("roles", [])
    if any(r["name"].strip().lower() == name.lower() for r in roles):
        raise AppError("This role already exists in the department.", 400, "DUPLICATE_ROLE")
    new_role = {"id": f"role_{uuid.uuid4().hex[:8]}", "name": name, "enabled": True}
    roles.append(new_role)
    _save(db, ps, depts)
    return ok(new_role, f"Role '{name}' added to {target['name']}")


@blueprint_router.put("/org-blueprint/departments/{dept_id}/roles/{role_id}")
def update_blueprint_role(
    dept_id: str,
    role_id: str,
    payload: RoleUpdateIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_cid(auth)
    ps, depts = _load(db, cid)
    target = next((d for d in depts if d["id"] == dept_id), None)
    if not target:
        raise AppError("Department not found.", 404, "NOT_FOUND")
    role = next((r for r in target.get("roles", []) if r["id"] == role_id), None)
    if not role:
        raise AppError("Role not found.", 404, "ROLE_NOT_FOUND")
    if payload.name is not None and payload.name.strip():
        role["name"] = payload.name.strip()
    if payload.enabled is not None:
        role["enabled"] = bool(payload.enabled)
    _save(db, ps, depts)
    return ok(role, f"Role '{role['name']}' updated")


class RoleAssignIn(BaseModel):
    user_id: Optional[str] = None
    employee_name: str = Field(min_length=1, max_length=120)
    employee_email: Optional[str] = None
    employee_mobile: Optional[str] = None
    employee_location: Optional[str] = None
    reports_to: Optional[str] = None


@blueprint_router.post("/org-blueprint/departments/{dept_id}/roles/{role_id}/assign", status_code=201)
def assign_employee_to_role(
    dept_id: str,
    role_id: str,
    payload: RoleAssignIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_cid(auth)
    ps, depts = _load(db, cid)
    target = next((d for d in depts if d["id"] == dept_id), None)
    if not target:
        raise AppError("Department not found.", 404, "NOT_FOUND")
    role = next((r for r in target.get("roles", []) if r["id"] == role_id), None)
    if not role:
        raise AppError("Role not found.", 404, "ROLE_NOT_FOUND")
    assigned = role.setdefault("assigned_employees", [])
    emp = {
        "id": f"emp_{uuid.uuid4().hex[:8]}",
        "user_id": payload.user_id,
        "name": payload.employee_name.strip(),
        "email": (payload.employee_email or "").strip() or None,
        "mobile": (payload.employee_mobile or "").strip() or None,
        "location": (payload.employee_location or "").strip() or None,
        "reports_to": (payload.reports_to or "").strip() or None,
    }
    assigned.append(emp)
    _save(db, ps, depts)
    return ok(emp, f"{emp['name']} mapped to {role['name']}")


@blueprint_router.delete("/org-blueprint/departments/{dept_id}/roles/{role_id}/assign/{assignment_id}")
def unassign_employee_from_role(
    dept_id: str,
    role_id: str,
    assignment_id: str,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_cid(auth)
    ps, depts = _load(db, cid)
    target = next((d for d in depts if d["id"] == dept_id), None)
    if not target:
        raise AppError("Department not found.", 404, "NOT_FOUND")
    role = next((r for r in target.get("roles", []) if r["id"] == role_id), None)
    if not role:
        raise AppError("Role not found.", 404, "ROLE_NOT_FOUND")
    role["assigned_employees"] = [a for a in role.get("assigned_employees", []) if a["id"] != assignment_id]
    _save(db, ps, depts)
    return ok({"id": assignment_id}, "Employee removed from role")


@blueprint_router.delete("/org-blueprint/departments/{dept_id}/roles/{role_id}")
def delete_blueprint_role(
    dept_id: str,
    role_id: str,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_cid(auth)
    ps, depts = _load(db, cid)
    target = next((d for d in depts if d["id"] == dept_id), None)
    if not target:
        raise AppError("Department not found.", 404, "NOT_FOUND")
    role = next((r for r in target.get("roles", []) if r["id"] == role_id), None)
    if not role:
        raise AppError("Role not found.", 404, "ROLE_NOT_FOUND")
    target["roles"] = [r for r in target.get("roles", []) if r["id"] != role_id]
    _save(db, ps, depts)
    return ok({"id": role_id}, f"Role '{role['name']}' deleted")
