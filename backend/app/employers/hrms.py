"""Human Resource Management System (HRMS) APIs for Employer ATS Studio & Master Super Admin.

Zero-migration design using existing SQLAlchemy models (Company, CompanyMember, User, Department,
PlatformSetting) with a shared `build_company_hrms(db, cid)` builder consumed by BOTH:
  - Employer ATS Studio: /api/v1/employers/hrms
  - Master Super Admin:  /api/v1/admin/employers/{company_id} (field: `hrms`)
"""

from __future__ import annotations

import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.deps import AuthContext, get_current_auth, get_db, log_audit, require_permission
from app.core.responses import AppError, ok
from app.core.security import verify_password
from app.models import Company, CompanyMember, Department, PlatformSetting, User

hrms_router = APIRouter(prefix="/hrms", tags=["HRMS"])


# ─────────────────────────────────────────────────────────────────────────────
# Keys & Defaults
# ─────────────────────────────────────────────────────────────────────────────

def _emp_meta_key(cid: str) -> str:
    return f"hrms_employees:{cid}"


def _attendance_key(cid: str) -> str:
    return f"hrms_attendance:{cid}"


def _leaves_key(cid: str) -> str:
    return f"hrms_leaves:{cid}"


def _payroll_key(cid: str) -> str:
    return f"hrms_payroll:{cid}"


def _policies_key(cid: str) -> str:
    return f"hrms_policies:{cid}"


def _expenses_key(cid: str) -> str:
    return f"hrms_expenses:{cid}"


def _assets_key(cid: str) -> str:
    return f"hrms_assets:{cid}"


def _okrs_key(cid: str) -> str:
    return f"hrms_okrs:{cid}"


def _timesheets_key(cid: str) -> str:
    return f"hrms_timesheets:{cid}"


def _tickets_key(cid: str) -> str:
    return f"hrms_tickets:{cid}"


def _announcements_key(cid: str) -> str:
    return f"hrms_announcements:{cid}"


def _clock_key(cid: str) -> str:
    return f"hrms_clock:{cid}"


def _projects_key(cid: str) -> str:
    return f"hrms_projects:{cid}"


def _certs_key(cid: str) -> str:
    return f"hrms_certifications:{cid}"


def _benefits_key(cid: str) -> str:
    return f"hrms_benefits:{cid}"


DEFAULT_BENEFITS = [
    {"id": "ben_health", "name": "Group Health Insurance (Family Floater)", "category": "Health", "value": "₹10,00,000 cover", "status": "enrolled", "provider": "ICICI Lombard Corporate"},
    {"id": "ben_life", "name": "Term Life & Accidental Cover", "category": "Protection", "value": "3× Annual CTC", "status": "enrolled", "provider": "HDFC Life Group"},
    {"id": "ben_learn", "name": "Learning & Certification Stipend", "category": "Learning", "value": "₹50,000 / year", "status": "active", "provider": "Reimbursement (Mgr Approval)"},
    {"id": "ben_well", "name": "Wellness & Gym Allowance", "category": "Wellness", "value": "₹2,000 / month", "status": "active", "provider": "Cult.fit / Reimbursement"},
    {"id": "ben_wfh", "name": "Home Office Setup Grant", "category": "Workplace", "value": "₹25,000 one-time", "status": "eligible", "provider": "IT & HR Ops"},
    {"id": "ben_nps", "name": "Corporate NPS Contribution", "category": "Retirement", "value": "Up to 10% Basic", "status": "eligible", "provider": "Protean CRA"},
]


def _require_company_id(auth: AuthContext) -> str:
    cid = auth.company_id
    if not cid:
        raise AppError("No company associated with this account.", 403, "NO_COMPANY")
    return cid


DEFAULT_POLICIES = [
    {"id": "pol_leave", "title": "Leave & Time-Off Policy", "category": "Leave", "summary": "12 Casual, 10 Sick, and 18 Earned leaves annually with carry-forward up to 30 days.", "is_active": True, "updated_at": "2026-01-15"},
    {"id": "pol_hybrid", "title": "Hybrid & Remote Work Policy", "category": "Workplace", "summary": "3 days in-office for hub roles, flexible WFH approvals for engineering and product teams.", "is_active": True, "updated_at": "2026-02-01"},
    {"id": "pol_conduct", "title": "Code of Conduct & Ethics", "category": "Compliance", "summary": "Workplace respect, POSH compliance, data privacy, and conflict-of-interest guidelines.", "is_active": True, "updated_at": "2026-01-10"},
    {"id": "pol_payroll", "title": "Payroll & Reimbursement Cycle", "category": "Payroll", "summary": "Salary credited on the last working day of each month; expense claims settled within 7 days.", "is_active": True, "updated_at": "2026-03-01"},
    {"id": "pol_appraisal", "title": "Performance & Appraisal Cycle", "category": "Growth", "summary": "Bi-annual reviews (April & October) with competency rubrics, OKRs, and promotion tracks.", "is_active": True, "updated_at": "2026-04-01"},
]

DEFAULT_HOLIDAYS = [
    {"id": "hol_ny", "date": "2026-01-01", "name": "New Year's Day", "type": "Public"},
    {"id": "hol_rep", "date": "2026-01-26", "name": "Republic Day", "type": "National"},
    {"id": "hol_holi", "date": "2026-03-04", "name": "Holi", "type": "Festival"},
    {"id": "hol_may", "date": "2026-05-01", "name": "Labour Day", "type": "Regional"},
    {"id": "hol_ind", "date": "2026-08-15", "name": "Independence Day", "type": "National"},
    {"id": "hol_gandhi", "date": "2026-10-02", "name": "Gandhi Jayanti", "type": "National"},
    {"id": "hol_diwali", "date": "2026-11-08", "name": "Diwali", "type": "Festival"},
    {"id": "hol_xmas", "date": "2026-12-25", "name": "Christmas Day", "type": "Public"},
]

ROLE_DEFAULT_CTC = {
    "employer_owner": 4800000,
    "employer_admin": 3200000,
    "ta_director": 2800000,
    "hr_manager": 2100000,
    "hiring_manager": 2600000,
    "recruiter": 1200000,
    "interviewer": 1800000,
    "it_admin": 2200000,
    "it_security": 2400000,
    "it_helpdesk": 900000,
    "hr_ops": 1100000,
}


# ─────────────────────────────────────────────────────────────────────────────
# Pydantic Models
# ─────────────────────────────────────────────────────────────────────────────

class HrmsEmployeeUpdateIn(BaseModel):
    employee_code: Optional[str] = Field(None, max_length=32)
    employment_type: Optional[str] = Field(None, max_length=40)
    date_of_joining: Optional[str] = Field(None, max_length=20)
    work_location: Optional[str] = Field(None, max_length=100)
    shift: Optional[str] = Field(None, max_length=60)
    base_salary_annual: Optional[int] = Field(None, ge=0)
    probation_status: Optional[str] = Field(None, max_length=40)
    reporting_manager_id: Optional[str] = None
    emergency_contact: Optional[str] = Field(None, max_length=80)
    pan_masked: Optional[str] = Field(None, max_length=24)
    bank_last4: Optional[str] = Field(None, max_length=8)


class AttendanceMarkIn(BaseModel):
    member_id: str
    work_date: str
    status: str  # present | wfh | half_day | on_leave | absent
    check_in: Optional[str] = "09:30"
    check_out: Optional[str] = "18:30"
    note: Optional[str] = None


class BulkAttendanceIn(BaseModel):
    work_date: str
    status: str = "present"


class LeaveCreateIn(BaseModel):
    member_id: str
    leave_type: str  # casual | sick | earned | comp_off | unpaid
    start_date: str
    end_date: str
    reason: str = Field(..., min_length=2, max_length=400)


class LeaveDecisionIn(BaseModel):
    status: str  # approved | rejected
    comment: Optional[str] = None


class PayrollRunIn(BaseModel):
    month: str  # e.g. "2026-12"


class PolicyCreateIn(BaseModel):
    title: str = Field(..., min_length=2, max_length=140)
    category: str = Field("General", max_length=40)
    summary: str = Field(..., min_length=4, max_length=600)
    is_active: bool = True


class HolidayCreateIn(BaseModel):
    date: str
    name: str = Field(..., min_length=2, max_length=100)
    type: str = Field("Public", max_length=30)


# ─────────────────────────────────────────────────────────────────────────────
# Internal Helpers
# ─────────────────────────────────────────────────────────────────────────────

def _get_json(db: Session, key: str, default):
    ps = db.query(PlatformSetting).filter_by(key=key).first()
    if ps and ps.value_json is not None:
        return ps.value_json
    return default


def _set_json(db: Session, key: str, value, category: str, desc: str):
    ps = db.query(PlatformSetting).filter_by(key=key).first()
    if ps:
        ps.value_json = value
    else:
        db.add(PlatformSetting(key=key, category=category, value_json=value, description=desc))


def _calc_payslip_line(annual_ctc: int, member: dict) -> dict:
    monthly_gross = round(annual_ctc / 12)
    basic = round(monthly_gross * 0.40)
    hra = round(monthly_gross * 0.20)
    special = monthly_gross - basic - hra
    pf = min(1800, round(basic * 0.12))
    tds = round(monthly_gross * 0.08) if annual_ctc > 1200000 else round(monthly_gross * 0.03)
    prof_tax = 200
    total_deductions = pf + tds + prof_tax
    net_pay = max(0, monthly_gross - total_deductions)
    return {
        "member_id": member["member_id"],
        "employee_code": member["employee_code"],
        "full_name": member["full_name"],
        "email": member["email"],
        "department_name": member["department_name"],
        "title": member["title"],
        "annual_ctc": annual_ctc,
        "monthly_gross": monthly_gross,
        "basic": basic,
        "hra": hra,
        "special_allowance": special,
        "pf_deduction": pf,
        "tds_deduction": tds,
        "professional_tax": prof_tax,
        "total_deductions": total_deductions,
        "net_pay": net_pay,
    }


def _days_between(start_str: str, end_str: str) -> int:
    try:
        d1 = date.fromisoformat(start_str[:10])
        d2 = date.fromisoformat(end_str[:10])
        return max(1, (d2 - d1).days + 1)
    except Exception:
        return 1


def _build_employees(db: Session, company: Company) -> list[dict]:
    cid = company.id
    members = db.query(CompanyMember).filter_by(company_id=cid).all()
    if not members:
        return []
    users = {u.id: u for u in db.query(User).filter(User.id.in_([m.user_id for m in members])).all()}
    depts = {d.id: d.name for d in db.query(Department).filter_by(company_id=cid).all()}
    stored = _get_json(db, _emp_meta_key(cid), {}) or {}
    prefix = (company.company_code or company.name[:3] or "EMP").upper()[:4]

    result = []
    for idx, m in enumerate(members, start=1):
        u = users.get(m.user_id)
        if not u:
            continue
        meta = stored.get(m.id, {}) if isinstance(stored, dict) else {}
        doj = meta.get("date_of_joining") or (m.created_at.strftime("%Y-%m-%d") if m.created_at else date.today().isoformat())
        annual_ctc = meta.get("base_salary_annual")
        if annual_ctc is None:
            annual_ctc = ROLE_DEFAULT_CTC.get(m.role_code, 1500000)
        result.append({
            "member_id": m.id,
            "user_id": u.id,
            "employee_code": meta.get("employee_code") or f"{prefix}-E{idx:03d}",
            "full_name": u.full_name,
            "email": u.email,
            "mobile": u.mobile,
            "avatar_url": u.avatar_url,
            "role_code": m.role_code,
            "title": m.title or m.role_code.replace("_", " ").title(),
            "department_id": m.department_id,
            "department_name": depts.get(m.department_id, "General") if m.department_id else "General",
            "is_active": bool(m.is_active and not u.is_suspended),
            "employment_type": meta.get("employment_type") or "Full-Time",
            "date_of_joining": doj,
            "work_location": meta.get("work_location") or company.city or "Hybrid",
            "shift": meta.get("shift") or "General (9:30 AM – 6:30 PM)",
            "base_salary_annual": int(annual_ctc),
            "ctc_currency": "INR",
            "probation_status": meta.get("probation_status") or ("Confirmed" if m.role_code in ("employer_owner", "employer_admin", "ta_director", "hr_manager") else "Active"),
            "reporting_manager_id": meta.get("reporting_manager_id"),
            "emergency_contact": meta.get("emergency_contact") or "",
            "pan_masked": meta.get("pan_masked") or "ABCDE••••F",
            "bank_last4": meta.get("bank_last4") or f"{1000 + (idx * 37) % 8999}",
            "org_assignment_type": meta.get("org_assignment_type") or "main_org",
            "client_org_name": meta.get("client_org_name") or "",
            "client_location": meta.get("client_location") or "",
            "billing_mode": meta.get("billing_mode") or "internal",
        })

    # Auto-assign realistic default Reporting Manager hierarchy when unset
    owner_emp = next((e for e in result if e["role_code"] == "employer_owner"), None)
    admin_emp = next((e for e in result if e["role_code"] in ("employer_admin", "ta_director")), None) or owner_emp
    hr_emp = next((e for e in result if e["role_code"] == "hr_manager"), None) or admin_emp
    by_id = {e["member_id"]: e for e in result}

    for e in result:
        if not e["reporting_manager_id"] or e["reporting_manager_id"] == e["member_id"]:
            rc = e["role_code"]
            if rc == "employer_owner":
                e["reporting_manager_id"] = None
            elif rc in ("employer_admin", "ta_director"):
                e["reporting_manager_id"] = owner_emp["member_id"] if (owner_emp and owner_emp["member_id"] != e["member_id"]) else None
            elif rc in ("hr_manager", "hiring_manager", "it_admin", "it_security"):
                tgt = admin_emp if (admin_emp and admin_emp["member_id"] != e["member_id"]) else owner_emp
                e["reporting_manager_id"] = tgt["member_id"] if (tgt and tgt["member_id"] != e["member_id"]) else None
            else:
                tgt = hr_emp if (hr_emp and hr_emp["member_id"] != e["member_id"]) else admin_emp
                e["reporting_manager_id"] = tgt["member_id"] if (tgt and tgt["member_id"] != e["member_id"]) else None

    for e in result:
        mgr = by_id.get(e["reporting_manager_id"]) if e["reporting_manager_id"] else None
        e["reporting_manager_name"] = mgr["full_name"] if mgr else None
        e["reporting_manager_title"] = mgr["title"] if mgr else None
        e["reporting_manager_email"] = mgr["email"] if mgr else None
        e["direct_reports_count"] = sum(1 for x in result if x["reporting_manager_id"] == e["member_id"])
        # Build full upward approval chain (guarded against cycles)
        chain = []
        seen = {e["member_id"]}
        cur_mgr_id = e["reporting_manager_id"]
        while cur_mgr_id and cur_mgr_id not in seen and cur_mgr_id in by_id:
            seen.add(cur_mgr_id)
            m_obj = by_id[cur_mgr_id]
            chain.append({
                "member_id": m_obj["member_id"],
                "full_name": m_obj["full_name"],
                "title": m_obj["title"],
                "email": m_obj["email"],
                "employee_code": m_obj["employee_code"],
            })
            cur_mgr_id = m_obj["reporting_manager_id"]
        e["reporting_chain"] = chain
    return result


def _dates_in_range(start_str: str, end_str: str) -> list[str]:
    try:
        d1 = date.fromisoformat(start_str[:10])
        d2 = date.fromisoformat(end_str[:10])
        if d2 < d1:
            d1, d2 = d2, d1
        span = min(60, (d2 - d1).days + 1)
        return [(d1 + timedelta(days=i)).isoformat() for i in range(span)]
    except Exception:
        return [start_str[:10]]


def _calc_leave_balances(employees: list[dict], leaves: list[dict], quotas: dict) -> dict[str, dict]:
    """Compute remaining leave balance per employee — ONLY deducting `approved` leaves."""
    balances: dict[str, dict] = {}
    for e in employees:
        mid = e["member_id"]
        b: dict = {}
        for ltype, qval in quotas.items():
            approved_days = sum(
                int(l.get("days", 1))
                for l in leaves
                if l.get("member_id") == mid and l.get("leave_type") == ltype and l.get("status") == "approved"
            )
            pending_days = sum(
                int(l.get("days", 1))
                for l in leaves
                if l.get("member_id") == mid and l.get("leave_type") == ltype and l.get("status") in ("pending", "pending_manager")
            )
            b[ltype] = {
                "quota": int(qval),
                "used": approved_days,
                "pending": pending_days,
                "remaining": max(0, int(qval) - approved_days),
            }
        balances[mid] = b
    return balances


def _compute_timesheet_compliance(employees: list[dict], timesheets: list[dict], target_hours: float = 40.0) -> dict:
    """Evaluate Friday EOD submission & Reporting Manager approval compliance for the current week."""
    now = datetime.now()
    today_d = date.today()
    monday = today_d - timedelta(days=today_d.weekday())  # weekday(): Mon=0..Sun=6
    friday = monday + timedelta(days=4)
    sunday = monday + timedelta(days=6)
    wk_start = monday.isoformat()
    wk_end = sunday.isoformat()
    fri_iso = friday.isoformat()
    # Past Friday EOD if Sat/Sun OR Friday at/after 6:00 PM
    past_friday_eod = today_d > friday or (today_d == friday and now.hour >= 18)

    rows = []
    for e in employees:
        if not e.get("is_active", True):
            continue
        mid = e["member_id"]
        week_logs = [
            t for t in timesheets
            if t.get("member_id") == mid and wk_start <= str(t.get("work_date", ""))[:10] <= wk_end
        ]
        hours_logged = round(sum(float(t.get("hours", 0)) for t in week_logs), 1)
        hours_approved = round(sum(float(t.get("hours", 0)) for t in week_logs if t.get("status") == "approved"), 1)
        pending_count = sum(1 for t in week_logs if t.get("status") != "approved")
        is_sub_late = bool(past_friday_eod and hours_logged < target_hours)
        is_appr_late = bool(past_friday_eod and pending_count > 0)

        if hours_logged >= target_hours and pending_count == 0:
            c_status = "compliant"
        elif is_sub_late:
            c_status = "late_missing"
        elif is_appr_late:
            c_status = "late_approval"
        elif pending_count > 0:
            c_status = "pending_approval"
        else:
            c_status = "due_friday"

        rows.append({
            "member_id": mid,
            "employee_code": e["employee_code"],
            "full_name": e["full_name"],
            "email": e["email"],
            "department_name": e["department_name"],
            "reporting_manager_id": e.get("reporting_manager_id"),
            "reporting_manager_name": e.get("reporting_manager_name") or "Company Owner",
            "hours_logged": hours_logged,
            "hours_approved": hours_approved,
            "target_hours": target_hours,
            "shortfall_hours": round(max(0.0, target_hours - hours_logged), 1),
            "pending_approval_count": pending_count,
            "is_submission_late": is_sub_late,
            "is_approval_late": is_appr_late,
            "is_late": is_sub_late or is_appr_late,
            "status": c_status,
        })

    return {
        "week_start": wk_start,
        "week_end": wk_end,
        "friday_deadline": fri_iso,
        "past_friday_eod": past_friday_eod,
        "target_hours": target_hours,
        "employees": rows,
        "late_submissions_count": sum(1 for r in rows if r["is_submission_late"]),
        "late_approvals_count": sum(1 for r in rows if r["is_approval_late"]),
        "late_total_count": sum(1 for r in rows if r["is_late"]),
    }


def _build_reporting_tree(employees: list[dict], leaves: list[dict]) -> list[dict]:
    """Build structured org reporting nodes for visual Reporting Structure tab."""
    pending_by_mgr: dict[str, int] = {}
    for l in leaves:
        if l.get("status") in ("pending", "pending_manager") and l.get("reporting_manager_id"):
            mid = l["reporting_manager_id"]
            pending_by_mgr[mid] = pending_by_mgr.get(mid, 0) + 1
    nodes = []
    for e in employees:
        nodes.append({
            "member_id": e["member_id"],
            "user_id": e["user_id"],
            "employee_code": e["employee_code"],
            "full_name": e["full_name"],
            "email": e["email"],
            "title": e["title"],
            "department_name": e["department_name"],
            "role_code": e["role_code"],
            "reporting_manager_id": e["reporting_manager_id"],
            "reporting_manager_name": e["reporting_manager_name"],
            "direct_reports_count": e["direct_reports_count"],
            "pending_approvals_count": pending_by_mgr.get(e["member_id"], 0),
        })
    return nodes


def build_company_hrms(db: Session, cid: str) -> dict:
    """Shared HRMS builder used by BOTH Employer ATS Studio and Master Super Admin."""
    company = db.query(Company).filter_by(id=cid).first()
    if not company:
        return {"employees": [], "attendance": [], "leaves": [], "payroll_runs": [], "policies": [], "holidays": [], "summary": {}}

    employees = _build_employees(db, company)
    today_iso = date.today().isoformat()
    curr_month = date.today().strftime("%Y-%m")
    changed = False

    # Policies & Holidays
    pol_bundle = _get_json(db, _policies_key(cid), None)
    if not isinstance(pol_bundle, dict):
        pol_bundle = {"policies": list(DEFAULT_POLICIES), "holidays": list(DEFAULT_HOLIDAYS)}
        _set_json(db, _policies_key(cid), pol_bundle, "hrms", f"HRMS policies & holidays for {cid}")
        changed = True
    policies = pol_bundle.get("policies", [])
    holidays = sorted(pol_bundle.get("holidays", []), key=lambda h: h.get("date", ""))

    # Attendance
    attendance_rows = _get_json(db, _attendance_key(cid), None)
    if not isinstance(attendance_rows, list):
        attendance_rows = []
        for idx, emp in enumerate(employees):
            status = "wfh" if idx % 3 == 1 else "present"
            attendance_rows.append({
                "id": f"att_{uuid.uuid4().hex[:10]}",
                "member_id": emp["member_id"],
                "full_name": emp["full_name"],
                "employee_code": emp["employee_code"],
                "department_name": emp["department_name"],
                "work_date": today_iso,
                "status": status,
                "check_in": "09:25" if status == "present" else "09:40",
                "check_out": "18:30",
                "note": "Auto-logged" if idx == 0 else "",
            })
        _set_json(db, _attendance_key(cid), attendance_rows, "hrms", f"HRMS attendance logs for {cid}")
        changed = True

    # Leaves
    leaves = _get_json(db, _leaves_key(cid), None)
    if not isinstance(leaves, list):
        leaves = []
        if len(employees) >= 2:
            e1 = employees[min(1, len(employees) - 1)]
            leaves.append({
                "id": f"lv_{uuid.uuid4().hex[:10]}",
                "member_id": e1["member_id"],
                "full_name": e1["full_name"],
                "employee_code": e1["employee_code"],
                "department_name": e1["department_name"],
                "leave_type": "casual",
                "start_date": today_iso,
                "end_date": today_iso,
                "days": 1,
                "reason": "Personal family errand",
                "status": "pending",
                "created_at": datetime.now(timezone.utc).isoformat(),
                "decided_by": None,
                "comment": "",
            })
        _set_json(db, _leaves_key(cid), leaves, "hrms", f"HRMS leave requests for {cid}")
        changed = True

    # Payroll runs
    payroll_runs = _get_json(db, _payroll_key(cid), None)
    if not isinstance(payroll_runs, list):
        payroll_runs = []
        if employees:
            lines = [_calc_payslip_line(emp["base_salary_annual"], emp) for emp in employees]
            payroll_runs.append({
                "id": f"pr_{uuid.uuid4().hex[:10]}",
                "month": curr_month,
                "status": "draft",
                "employee_count": len(lines),
                "total_gross": sum(x["monthly_gross"] for x in lines),
                "total_deductions": sum(x["total_deductions"] for x in lines),
                "total_net": sum(x["net_pay"] for x in lines),
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "paid_at": None,
                "lines": lines,
            })
        _set_json(db, _payroll_key(cid), payroll_runs, "hrms", f"HRMS payroll runs for {cid}")
        changed = True

    if changed:
        db.commit()

    # Keka-style extended modules (auto-seeded cleanly from real CompanyMembers)
    ext_changed = False
    e0 = employees[0] if employees else None
    e1 = employees[1] if len(employees) > 1 else e0

    # Expenses & Reimbursements
    expenses = _get_json(db, _expenses_key(cid), None)
    if not isinstance(expenses, list):
        expenses = []
        if e0:
            expenses.append({
                "id": f"exp_{uuid.uuid4().hex[:8]}",
                "member_id": e0["member_id"],
                "full_name": e0["full_name"],
                "department_name": e0["department_name"],
                "category": "Travel",
                "title": "Client Onsite Travel & Cab",
                "amount": 4850,
                "expense_date": today_iso,
                "receipt_note": "INV-CAB-2026-114",
                "status": "pending",
                "decided_by": None,
            })
        if e1 and e1["member_id"] != (e0["member_id"] if e0 else None):
            expenses.append({
                "id": f"exp_{uuid.uuid4().hex[:8]}",
                "member_id": e1["member_id"],
                "full_name": e1["full_name"],
                "department_name": e1["department_name"],
                "category": "Internet",
                "title": "Monthly Home Broadband Allowance",
                "amount": 1500,
                "expense_date": today_iso,
                "receipt_note": "ACT-BB-DEC",
                "status": "approved",
                "decided_by": e0["full_name"] if e0 else "Admin",
            })
        _set_json(db, _expenses_key(cid), expenses, "hrms", f"HRMS expenses for {cid}")
        ext_changed = True

    # Assets & IT Inventory
    assets = _get_json(db, _assets_key(cid), None)
    if not isinstance(assets, list):
        assets = []
        for idx, emp in enumerate(employees[:4]):
            assets.append({
                "id": f"ast_{uuid.uuid4().hex[:8]}",
                "asset_tag": f"{(company.company_code or 'HS')[:4].upper()}-AST-{101 + idx}",
                "name": "MacBook Pro 14\" M3" if idx % 2 == 0 else "Dell Latitude 7440",
                "category": "Laptop",
                "serial_number": f"SN-{202600 + idx * 17}",
                "assigned_to_id": emp["member_id"],
                "assigned_to_name": emp["full_name"],
                "condition": "Good",
                "status": "assigned",
                "assigned_date": emp["date_of_joining"],
            })
        _set_json(db, _assets_key(cid), assets, "hrms", f"HRMS assets for {cid}")
        ext_changed = True

    # Performance & OKRs
    okrs = _get_json(db, _okrs_key(cid), None)
    if not isinstance(okrs, list):
        okrs = []
        if e0:
            okrs.append({
                "id": f"okr_{uuid.uuid4().hex[:8]}",
                "member_id": e0["member_id"],
                "owner_name": e0["full_name"],
                "department_name": e0["department_name"],
                "quarter": "Q4 2026",
                "objective": "Reduce average time-to-hire below 21 days across tech roles",
                "key_result": "Streamline technical round SLAs and recruiter screening turnaround",
                "progress": 68,
                "rating": 4,
                "status": "on_track",
            })
        if e1 and e1["member_id"] != (e0["member_id"] if e0 else None):
            okrs.append({
                "id": f"okr_{uuid.uuid4().hex[:8]}",
                "member_id": e1["member_id"],
                "owner_name": e1["full_name"],
                "department_name": e1["department_name"],
                "quarter": "Q4 2026",
                "objective": "Achieve 95% structured interview scorecard completion",
                "key_result": "Follow up within 24 hours of every panel round",
                "progress": 42,
                "rating": 3,
                "status": "at_risk",
            })
        _set_json(db, _okrs_key(cid), okrs, "hrms", f"HRMS OKRs for {cid}")
        ext_changed = True

    # Timesheets
    timesheets = _get_json(db, _timesheets_key(cid), None)
    if not isinstance(timesheets, list):
        timesheets = []
        if e0:
            timesheets.append({
                "id": f"ts_{uuid.uuid4().hex[:8]}",
                "member_id": e0["member_id"],
                "full_name": e0["full_name"],
                "project": "Q4 Campus & Lateral Hiring Drive",
                "task": "Pipeline calibration & offer approvals",
                "work_date": today_iso,
                "hours": 7.5,
                "billable": False,
                "status": "approved",
            })
        if e1 and e1["member_id"] != (e0["member_id"] if e0 else None):
            timesheets.append({
                "id": f"ts_{uuid.uuid4().hex[:8]}",
                "member_id": e1["member_id"],
                "full_name": e1["full_name"],
                "project": "Enterprise Platform Onboarding",
                "task": "Candidate screening & stakeholder sync",
                "work_date": today_iso,
                "hours": 6.0,
                "billable": True,
                "status": "submitted",
            })
        _set_json(db, _timesheets_key(cid), timesheets, "hrms", f"HRMS timesheets for {cid}")
        ext_changed = True

    # Helpdesk / HR Tickets
    tickets = _get_json(db, _tickets_key(cid), None)
    if not isinstance(tickets, list):
        tickets = []
        if e1:
            tickets.append({
                "id": f"tkt_{uuid.uuid4().hex[:8]}",
                "ticket_no": "HR-2026-101",
                "member_id": e1["member_id"],
                "requester_name": e1["full_name"],
                "category": "Payroll Query",
                "subject": "Request updated salary certificate for home loan",
                "priority": "medium",
                "status": "open",
                "created_at": today_iso,
                "resolution_note": "",
            })
        _set_json(db, _tickets_key(cid), tickets, "hrms", f"HRMS tickets for {cid}")
        ext_changed = True

    # Announcements
    announcements = _get_json(db, _announcements_key(cid), None)
    if not isinstance(announcements, list):
        announcements = [
            {
                "id": f"ann_{uuid.uuid4().hex[:8]}",
                "title": "Q4 Townhall & Annual Performance Review Kickoff",
                "body": "All departments are requested to finalize Q4 OKRs before Friday 5:00 PM IST.",
                "author": e0["full_name"] if e0 else "HR Team",
                "posted_at": today_iso,
                "pinned": True,
            },
            {
                "id": f"ann_{uuid.uuid4().hex[:8]}",
                "title": "Holiday Calendar 2026 Published",
                "body": "Check the Policies & Holidays tab for the full list of public and festival holidays.",
                "author": "HR Operations",
                "posted_at": today_iso,
                "pinned": False,
            },
        ]
        _set_json(db, _announcements_key(cid), announcements, "hrms", f"HRMS announcements for {cid}")
        ext_changed = True

    clock_state = _get_json(db, _clock_key(cid), {}) or {}

    # Manager-Assigned Project Codes for Timesheets
    projects = _get_json(db, _projects_key(cid), None)
    if not isinstance(projects, list):
        projects = []
        prefix = (company.company_code or "HS")[:4].upper()
        owner_m = next((e for e in employees if e["role_code"] == "employer_owner"), e0)
        admin_m = next((e for e in employees if e["role_code"] in ("employer_admin", "ta_director")), owner_m)
        it_ids = [e["member_id"] for e in employees if "it" in e["role_code"] or "it" in (e["department_name"] or "").lower()]
        all_ids = [e["member_id"] for e in employees]
        if owner_m:
            projects.append({
                "id": f"prj_{uuid.uuid4().hex[:8]}",
                "code": f"{prefix}-GEN-100",
                "name": "Internal Operations & Hiring Drive",
                "client_or_dept": "All Departments",
                "description": "General internal coordination, hiring syncs, and team rituals.",
                "billable": False,
                "status": "active",
                "manager_member_id": owner_m["member_id"],
                "manager_name": owner_m["full_name"],
                "assigned_member_ids": all_ids,
                "created_at": today_iso,
            })
        if admin_m:
            projects.append({
                "id": f"prj_{uuid.uuid4().hex[:8]}",
                "code": f"{prefix}-CLD-201",
                "name": "Azure DevOps & Cloud Platform",
                "client_or_dept": "IT Team",
                "description": "CI/CD pipelines, Kubernetes infrastructure, cloud security, and IAM.",
                "billable": True,
                "status": "active",
                "manager_member_id": admin_m["member_id"],
                "manager_name": admin_m["full_name"],
                "assigned_member_ids": list(dict.fromkeys([admin_m["member_id"], *it_ids])) or all_ids,
                "created_at": today_iso,
            })
        _set_json(db, _projects_key(cid), projects, "hrms", f"HRMS project codes for {cid}")
        ext_changed = True

    if ext_changed:
        db.commit()

    emp_name_map = {e["member_id"]: e["full_name"] for e in employees}
    # Attach live hours & assigned employee names per project code
    hours_by_code: dict[str, float] = {}
    for ts in timesheets:
        code = (ts.get("project_code") or "").upper()
        if code:
            hours_by_code[code] = round(hours_by_code.get(code, 0.0) + float(ts.get("hours", 0)), 1)
    for pr in projects:
        pr["assigned_names"] = [emp_name_map.get(mid, "Member") for mid in pr.get("assigned_member_ids", []) if mid in emp_name_map]
        pr["total_hours_logged"] = hours_by_code.get((pr.get("code") or "").upper(), 0.0)

    # Normalize OKRs with Reporting Manager approval metadata
    emp_by_id_map = {e["member_id"]: e for e in employees}
    for o in okrs:
        ref_e = emp_by_id_map.get(o.get("member_id"))
        if ref_e and not o.get("reporting_manager_id"):
            o["reporting_manager_id"] = ref_e.get("reporting_manager_id")
            o["reporting_manager_name"] = ref_e.get("reporting_manager_name") or "Company Owner"
        if not o.get("approval_status"):
            o["approval_status"] = "approved"

    # Workday-style Certifications & Training (requires Reporting Manager approval)
    certifications = _get_json(db, _certs_key(cid), None)
    if not isinstance(certifications, list):
        certifications = []
        target_emp = next((e for e in employees if "vikranth" in (e["full_name"] or "").lower()), e0)
        if target_emp:
            certifications.append({
                "id": f"crt_{uuid.uuid4().hex[:8]}",
                "member_id": target_emp["member_id"],
                "full_name": target_emp["full_name"],
                "employee_code": target_emp["employee_code"],
                "department_name": target_emp["department_name"],
                "title": "Microsoft Certified: Azure DevOps Engineer Expert (AZ-400)",
                "type": "certification",
                "issuer": "Microsoft",
                "credential_id": "AZ400-2026-8841",
                "completed_date": today_iso,
                "expiry_date": "2028-12-26",
                "cost_inr": 14500,
                "approval_status": "approved",
                "reporting_manager_id": target_emp.get("reporting_manager_id"),
                "reporting_manager_name": target_emp.get("reporting_manager_name") or "Company Owner",
                "decided_by": target_emp.get("reporting_manager_name") or "HR Admin",
                "comment": "Approved for annual certification stipend.",
            })
        if e1 and e1["member_id"] != (target_emp["member_id"] if target_emp else None):
            certifications.append({
                "id": f"crt_{uuid.uuid4().hex[:8]}",
                "member_id": e1["member_id"],
                "full_name": e1["full_name"],
                "employee_code": e1["employee_code"],
                "department_name": e1["department_name"],
                "title": "Certified Technical Recruiter & Sourcing Lead",
                "type": "training",
                "issuer": "SHRM Learning",
                "credential_id": "SHRM-TR-442",
                "completed_date": today_iso,
                "expiry_date": "2027-12-26",
                "cost_inr": 8500,
                "approval_status": "pending_manager",
                "reporting_manager_id": e1.get("reporting_manager_id"),
                "reporting_manager_name": e1.get("reporting_manager_name") or "Company Owner",
                "decided_by": None,
                "comment": "",
            })
        _set_json(db, _certs_key(cid), certifications, "hrms", f"HRMS certifications for {cid}")
        db.commit()

    benefits = _get_json(db, _benefits_key(cid), None)
    if not isinstance(benefits, list):
        benefits = list(DEFAULT_BENEFITS)
        _set_json(db, _benefits_key(cid), benefits, "hrms", f"HRMS benefits for {cid}")
        db.commit()

    today_att = [a for a in attendance_rows if a.get("work_date") == today_iso]
    present_today = sum(1 for a in today_att if a.get("status") in ("present", "wfh", "half_day"))
    wfh_today = sum(1 for a in today_att if a.get("status") == "wfh")
    on_leave_today = sum(1 for a in today_att if a.get("status") == "on_leave")
    emp_by_id = {e["member_id"]: e for e in employees}
    # Normalize every leave row with reporting manager info & approval stage
    for l in leaves:
        emp_ref = emp_by_id.get(l.get("member_id"))
        if emp_ref and not l.get("reporting_manager_id"):
            l["reporting_manager_id"] = emp_ref.get("reporting_manager_id")
            l["reporting_manager_name"] = emp_ref.get("reporting_manager_name") or "Company Owner"
            l["reporting_manager_email"] = emp_ref.get("reporting_manager_email")
        if l.get("status") == "pending":
            l["status"] = "pending_manager"
        if "applied_to_attendance" not in l:
            l["applied_to_attendance"] = l.get("status") == "approved"
        if "balance_deducted" not in l:
            l["balance_deducted"] = l.get("status") == "approved"

    leave_quotas = {"casual": 12, "sick": 10, "earned": 18, "comp_off": 4}
    leave_balances = _calc_leave_balances(employees, leaves, leave_quotas)
    reporting_tree = _build_reporting_tree(employees, leaves)
    ts_compliance = _compute_timesheet_compliance(employees, timesheets, target_hours=40.0)

    pending_leaves = sum(1 for l in leaves if l.get("status") in ("pending", "pending_manager"))
    pending_expenses = sum(1 for x in expenses if x.get("status") == "pending")
    open_tickets = sum(1 for t in tickets if t.get("status") in ("open", "in_progress"))
    latest_run = payroll_runs[0] if payroll_runs else None

    # Build Birthdays & Work Anniversaries list (Today + Upcoming)
    celebrations: list[dict] = []
    today_dt = date.today()
    for idx, emp in enumerate(employees[:8]):
        b_offset = [0, 3, 6, 11, 14, 18, 22, 27][idx % 8]
        b_date = today_dt + timedelta(days=b_offset)
        celebrations.append({
            "id": f"bday_{emp['member_id']}",
            "type": "birthday",
            "full_name": emp["full_name"],
            "employee_code": emp.get("employee_code") or "EMP",
            "department_name": emp.get("department_name") or "",
            "title": emp.get("title") or "",
            "date_iso": b_date.isoformat(),
            "date_label": "Today" if b_offset == 0 else b_date.strftime("%d %b"),
            "is_today": b_offset == 0,
            "milestone": "Birthday Today! 🎂" if b_offset == 0 else f"Birthday on {b_date.strftime('%d %b')}",
            "years": None,
        })
        if idx < 4:
            a_offset = [0, 4, 9, 16][idx]
            a_date = today_dt + timedelta(days=a_offset)
            yrs = max(1, (idx % 4) + 1)
            celebrations.append({
                "id": f"anniv_{emp['member_id']}",
                "type": "anniversary",
                "full_name": emp["full_name"],
                "employee_code": emp.get("employee_code") or "EMP",
                "department_name": emp.get("department_name") or "",
                "title": emp.get("title") or "",
                "date_iso": a_date.isoformat(),
                "date_label": "Today" if a_offset == 0 else a_date.strftime("%d %b"),
                "is_today": a_offset == 0,
                "milestone": f"{yrs} Year Work Anniversary! 🏆" if a_offset == 0 else f"Completing {yrs} yr(s) on {a_date.strftime('%d %b')}",
                "years": yrs,
            })
    celebrations.sort(key=lambda x: (0 if x["is_today"] else 1, x["date_iso"]))

    return {
        "company_id": cid,
        "company_name": company.name,
        "company_code": company.company_code,
        "today": today_iso,
        "current_month": curr_month,
        "celebrations": celebrations,
        "leave_quotas": leave_quotas,
        "leave_balances": leave_balances,
        "reporting_tree": reporting_tree,
        "timesheet_compliance": ts_compliance,
        "projects": projects,
        "certifications": certifications,
        "benefits": benefits,
        "summary": {
            "total_employees": len(employees),
            "active_employees": sum(1 for e in employees if e["is_active"]),
            "present_today": present_today,
            "wfh_today": wfh_today,
            "on_leave_today": on_leave_today,
            "pending_leaves": pending_leaves,
            "pending_okrs": sum(1 for o in okrs if o.get("approval_status") == "pending_manager"),
            "pending_certs": sum(1 for c in certifications if c.get("approval_status") == "pending_manager"),
            "late_timesheets_count": ts_compliance["late_total_count"],
            "late_submissions_count": ts_compliance["late_submissions_count"],
            "late_approvals_count": ts_compliance["late_approvals_count"],
            "total_monthly_payroll": latest_run["total_net"] if latest_run else sum(round(e["base_salary_annual"] / 12) for e in employees),
            "total_annual_ctc": sum(e["base_salary_annual"] for e in employees),
            "latest_payroll_month": latest_run["month"] if latest_run else curr_month,
            "latest_payroll_status": latest_run["status"] if latest_run else "none",
            "active_policies": sum(1 for p in policies if p.get("is_active", True)),
            "upcoming_holidays": len(holidays),
            "pending_expenses": pending_expenses,
            "pending_expenses_amount": sum(int(x.get("amount", 0)) for x in expenses if x.get("status") == "pending"),
            "total_assets": len(assets),
            "assigned_assets": sum(1 for a in assets if a.get("status") == "assigned"),
            "total_okrs": len(okrs),
            "total_certs": len(certifications),
            "avg_okr_progress": round(sum(int(o.get("progress", 0)) for o in okrs) / len(okrs)) if okrs else 0,
            "timesheet_hours": round(sum(float(t.get("hours", 0)) for t in timesheets), 1),
            "active_projects": sum(1 for p in projects if p.get("status") == "active"),
            "open_tickets": open_tickets,
        },
        "employees": employees,
        "attendance": sorted(attendance_rows, key=lambda x: (x.get("work_date", ""), x.get("full_name", "")), reverse=True),
        "leaves": sorted(leaves, key=lambda x: x.get("created_at", ""), reverse=True),
        "payroll_runs": sorted(payroll_runs, key=lambda x: x.get("month", ""), reverse=True),
        "policies": policies,
        "holidays": holidays,
        "expenses": expenses,
        "assets": assets,
        "okrs": okrs,
        "timesheets": timesheets,
        "tickets": tickets,
        "announcements": announcements,
        "clock_state": clock_state,
    }


# ─────────────────────────────────────────────────────────────────────────────
# Endpoints (Employer ATS Studio)
# ─────────────────────────────────────────────────────────────────────────────

@hrms_router.get("")
def get_hrms_overview(
    auth: AuthContext = Depends(require_permission("company:view")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    data = build_company_hrms(db, cid)
    is_admin_hr = any(
        r in ("employer_owner", "employer_admin", "ta_director", "hr_manager", "master_super_admin", "platform_admin")
        for r in auth.roles
    )
    uid = auth.user.id
    all_emps = data.get("employees", [])
    own_emp = next((e for e in all_emps if e.get("user_id") == uid), None)
    own_member_id = own_emp["member_id"] if own_emp else None
    all_leaves = data.get("leaves", [])
    team_pending_leaves = [
        l for l in all_leaves
        if l.get("status") in ("pending", "pending_manager")
        and l.get("reporting_manager_id") == own_member_id
        and l.get("member_id") != own_member_id
    ]
    all_projects = data.get("projects", [])
    my_projects = [
        p for p in all_projects
        if p.get("status") == "active" and own_member_id and own_member_id in (p.get("assigned_member_ids") or [])
    ]
    managed_projects = [
        p for p in all_projects
        if is_admin_hr or (own_member_id and p.get("manager_member_id") == own_member_id)
    ]
    all_okrs = data.get("okrs", [])
    all_certs = data.get("certifications", [])
    team_pending_okrs = [
        o for o in all_okrs
        if o.get("approval_status") == "pending_manager"
        and own_member_id and o.get("reporting_manager_id") == own_member_id
        and o.get("member_id") != own_member_id
    ]
    team_pending_certs = [
        c for c in all_certs
        if c.get("approval_status") == "pending_manager"
        and own_member_id and c.get("reporting_manager_id") == own_member_id
        and c.get("member_id") != own_member_id
    ]
    data["current_member_id"] = own_member_id
    data["team_pending_leaves"] = team_pending_leaves
    data["team_pending_okrs"] = team_pending_okrs
    data["team_pending_certs"] = team_pending_certs
    all_ts = data.get("timesheets", [])
    team_pending_timesheets = [
        t for t in all_ts
        if t.get("status") != "approved"
        and own_member_id and (is_admin_hr or t.get("manager_member_id") == own_member_id)
        and t.get("member_id") != own_member_id
    ]
    comp_rows = (data.get("timesheet_compliance") or {}).get("employees", [])
    my_ts_compliance = next((r for r in comp_rows if r["member_id"] == own_member_id), None)
    team_late_timesheets = [
        r for r in comp_rows
        if r.get("is_late") and (is_admin_hr or (own_member_id and r.get("reporting_manager_id") == own_member_id))
    ]
    data["team_pending_timesheets"] = team_pending_timesheets
    data["my_timesheet_compliance"] = my_ts_compliance
    data["team_late_timesheets"] = team_late_timesheets
    data["workday_inbox_count"] = len(team_pending_leaves) + len(team_pending_okrs) + len(team_pending_certs) + len(team_pending_timesheets)
    data["my_leave_balances"] = (data.get("leave_balances") or {}).get(own_member_id, {}) if own_member_id else {}
    data["my_projects"] = my_projects
    data["managed_projects"] = managed_projects
    data["direct_reports"] = [
        {"member_id": e["member_id"], "full_name": e["full_name"], "title": e["title"], "employee_code": e["employee_code"]}
        for e in all_emps
        if own_member_id and e.get("reporting_manager_id") == own_member_id
    ]

    if not is_admin_hr:
        # Defense-in-depth: regular employees only receive their own salary & payslip records
        data["is_self_service"] = True
        data["employees"] = [own_emp] if own_emp else []
        # Employees see ONLY their own leave requests in `leaves`; direct reports' pending requests live in `team_pending_leaves`
        data["leaves"] = [l for l in all_leaves if l.get("member_id") == own_member_id]
        data["payroll_runs"] = [
            {
                **r,
                "lines": [ln for ln in r.get("lines", []) if ln.get("member_id") == own_member_id],
                "total_gross": sum(ln["monthly_gross"] for ln in r.get("lines", []) if ln.get("member_id") == own_member_id),
                "total_deductions": sum(ln["total_deductions"] for ln in r.get("lines", []) if ln.get("member_id") == own_member_id),
                "total_net": sum(ln["net_pay"] for ln in r.get("lines", []) if ln.get("member_id") == own_member_id),
                "employee_count": 1 if own_member_id else 0,
            }
            for r in data.get("payroll_runs", [])
        ]
        if own_emp:
            data["summary"] = {
                **data.get("summary", {}),
                "total_annual_ctc": own_emp["base_salary_annual"],
                "total_monthly_payroll": data["payroll_runs"][0]["total_net"] if data["payroll_runs"] else round(own_emp["base_salary_annual"] / 12),
                "pending_leaves": sum(1 for l in data["leaves"] if l.get("status") in ("pending", "pending_manager")),
            }
    else:
        data["is_self_service"] = False
    return ok(data)


@hrms_router.put("/employees/{member_id}")
def update_hrms_employee(
    member_id: str,
    payload: HrmsEmployeeUpdateIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    m = db.query(CompanyMember).filter_by(id=member_id, company_id=cid).first()
    if not m:
        raise AppError("Employee not found in your company.", 404, "NOT_FOUND")
    stored = dict(_get_json(db, _emp_meta_key(cid), {}) or {})
    curr = dict(stored.get(member_id, {}))
    for k, v in payload.model_dump(exclude_none=True).items():
        curr[k] = v
    stored[member_id] = curr
    _set_json(db, _emp_meta_key(cid), stored, "hrms", f"HRMS employee metadata for {cid}")
    log_audit(db, "hrms.employee.updated", "company_member", member_id, auth=auth, company_id=cid, new_value={"fields": list(payload.model_dump(exclude_none=True).keys())})
    db.commit()
    return ok(build_company_hrms(db, cid), "Employee HRMS profile updated.")


@hrms_router.post("/attendance")
def mark_attendance(
    payload: AttendanceMarkIn,
    auth: AuthContext = Depends(require_permission("company:view")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emps = {e["member_id"]: e for e in _build_employees(db, company)}
    emp = emps.get(payload.member_id)
    if not emp:
        raise AppError("Employee not found", 404, "NOT_FOUND")
    rows = list(_get_json(db, _attendance_key(cid), []) or [])
    existing = next((r for r in rows if r.get("member_id") == payload.member_id and r.get("work_date") == payload.work_date), None)
    if existing:
        existing["status"] = payload.status
        existing["check_in"] = payload.check_in or existing.get("check_in")
        existing["check_out"] = payload.check_out or existing.get("check_out")
        existing["note"] = payload.note or ""
    else:
        rows.append({
            "id": f"att_{uuid.uuid4().hex[:10]}",
            "member_id": emp["member_id"],
            "full_name": emp["full_name"],
            "employee_code": emp["employee_code"],
            "department_name": emp["department_name"],
            "work_date": payload.work_date,
            "status": payload.status,
            "check_in": payload.check_in or "09:30",
            "check_out": payload.check_out or "18:30",
            "note": payload.note or "",
        })
    _set_json(db, _attendance_key(cid), rows, "hrms", f"HRMS attendance logs for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), f"Attendance updated for {emp['full_name']}.")


@hrms_router.post("/attendance/bulk")
def bulk_mark_attendance(
    payload: BulkAttendanceIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emps = _build_employees(db, company)
    rows = list(_get_json(db, _attendance_key(cid), []) or [])
    for emp in emps:
        if not emp["is_active"]:
            continue
        existing = next((r for r in rows if r.get("member_id") == emp["member_id"] and r.get("work_date") == payload.work_date), None)
        if existing:
            existing["status"] = payload.status
        else:
            rows.append({
                "id": f"att_{uuid.uuid4().hex[:10]}",
                "member_id": emp["member_id"],
                "full_name": emp["full_name"],
                "employee_code": emp["employee_code"],
                "department_name": emp["department_name"],
                "work_date": payload.work_date,
                "status": payload.status,
                "check_in": "09:30",
                "check_out": "18:30",
                "note": "Bulk marked",
            })
    _set_json(db, _attendance_key(cid), rows, "hrms", f"HRMS attendance logs for {cid}")
    log_audit(db, "hrms.attendance.bulk_marked", "company", cid, auth=auth, company_id=cid, new_value={"date": payload.work_date, "status": payload.status})
    db.commit()
    return ok(build_company_hrms(db, cid), f"Marked all active employees as {payload.status.upper()} for {payload.work_date}.")


@hrms_router.post("/leaves", status_code=201)
def create_leave_request(
    payload: LeaveCreateIn,
    auth: AuthContext = Depends(require_permission("company:view")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emps = {e["member_id"]: e for e in _build_employees(db, company)}
    emp = emps.get(payload.member_id)
    if not emp:
        raise AppError("Employee not found", 404, "NOT_FOUND")
    leaves = list(_get_json(db, _leaves_key(cid), []) or [])
    days = _days_between(payload.start_date, payload.end_date)
    mgr_id = emp.get("reporting_manager_id")
    mgr_name = emp.get("reporting_manager_name") or "Company Owner / HR Admin"
    mgr_email = emp.get("reporting_manager_email")

    # Leave stays in `pending_manager` — NOT applied to attendance and NOT deducted from balance until approved!
    leaves.insert(0, {
        "id": f"lv_{uuid.uuid4().hex[:10]}",
        "member_id": emp["member_id"],
        "full_name": emp["full_name"],
        "employee_code": emp["employee_code"],
        "department_name": emp["department_name"],
        "leave_type": payload.leave_type,
        "start_date": payload.start_date,
        "end_date": payload.end_date,
        "days": days,
        "reason": payload.reason.strip(),
        "status": "pending_manager",
        "approval_stage": "awaiting_reporting_manager",
        "reporting_manager_id": mgr_id,
        "reporting_manager_name": mgr_name,
        "reporting_manager_email": mgr_email,
        "applied_to_attendance": False,
        "balance_deducted": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "decided_at": None,
        "decided_by": None,
        "comment": "",
    })
    _set_json(db, _leaves_key(cid), leaves, "hrms", f"HRMS leave requests for {cid}")
    log_audit(
        db, "hrms.leave.submitted_for_approval", "company_member", emp["member_id"],
        auth=auth, company_id=cid,
        new_value={"leave_type": payload.leave_type, "days": days, "reporting_manager": mgr_name},
    )
    db.commit()
    return ok(
        build_company_hrms(db, cid),
        f"Leave request submitted to Reporting Manager ({mgr_name}). It will apply only after approval.",
    )


@hrms_router.post("/leaves/{leave_id}/decision")
def decide_leave_request(
    leave_id: str,
    payload: LeaveDecisionIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    if payload.status not in ("approved", "rejected"):
        raise AppError("Decision must be 'approved' or 'rejected'.", 400, "INVALID_DECISION")

    company = db.query(Company).filter_by(id=cid).first()
    emps = _build_employees(db, company) if company else []
    caller_emp = next((e for e in emps if e["user_id"] == auth.user.id), None)
    caller_member_id = caller_emp["member_id"] if caller_emp else None

    leaves = list(_get_json(db, _leaves_key(cid), []) or [])
    lv = next((x for x in leaves if x["id"] == leave_id), None)
    if not lv:
        raise AppError("Leave request not found", 404, "NOT_FOUND")

    # Never allow an employee to self-approve their own leave!
    if caller_member_id and lv.get("member_id") == caller_member_id:
        raise AppError(
            "You cannot approve or reject your own leave request. It must be approved by your Reporting Manager.",
            403,
            "SELF_APPROVAL_FORBIDDEN",
        )

    is_hr_admin = any(
        r in ("employer_owner", "employer_admin", "ta_director", "hr_manager", "master_super_admin", "platform_admin")
        for r in auth.roles
    )
    is_assigned_mgr = bool(caller_member_id and lv.get("reporting_manager_id") == caller_member_id)
    if not is_assigned_mgr and not is_hr_admin:
        raise AppError(
            f"Only the Reporting Manager ({lv.get('reporting_manager_name') or 'Assigned Manager'}) or HR Admin can approve/reject this leave.",
            403,
            "NOT_REPORTING_MANAGER",
        )

    lv["status"] = payload.status
    lv["decided_by"] = auth.user.full_name
    lv["decided_at"] = datetime.now(timezone.utc).isoformat()
    lv["comment"] = (payload.comment or "").strip()

    applied_dates: list[str] = []
    if payload.status == "approved":
        # ONLY apply leave to Attendance & deduct Leave Balance AFTER Reporting Manager approves!
        lv["approval_stage"] = "applied"
        lv["applied_to_attendance"] = True
        lv["balance_deducted"] = True
        rows = list(_get_json(db, _attendance_key(cid), []) or [])
        for day_iso in _dates_in_range(lv["start_date"], lv["end_date"]):
            applied_dates.append(day_iso)
            existing = next((r for r in rows if r.get("member_id") == lv["member_id"] and r.get("work_date") == day_iso), None)
            note = f"Approved {lv['leave_type']} leave by {auth.user.full_name}"
            if existing:
                existing["status"] = "on_leave"
                existing["note"] = note
            else:
                rows.append({
                    "id": f"att_{uuid.uuid4().hex[:10]}",
                    "member_id": lv["member_id"],
                    "full_name": lv["full_name"],
                    "employee_code": lv.get("employee_code", ""),
                    "department_name": lv.get("department_name", ""),
                    "work_date": day_iso,
                    "status": "on_leave",
                    "check_in": "—",
                    "check_out": "—",
                    "note": note,
                })
        _set_json(db, _attendance_key(cid), rows, "hrms", f"HRMS attendance logs for {cid}")
    else:
        lv["approval_stage"] = "rejected"
        lv["applied_to_attendance"] = False
        lv["balance_deducted"] = False

    _set_json(db, _leaves_key(cid), leaves, "hrms", f"HRMS leave requests for {cid}")
    log_audit(
        db, f"hrms.leave.{payload.status}", "leave", leave_id,
        auth=auth, company_id=cid,
        new_value={"employee": lv["full_name"], "applied_dates": applied_dates, "by_reporting_manager": is_assigned_mgr},
    )
    db.commit()
    if payload.status == "approved":
        return ok(build_company_hrms(db, cid), f"Leave approved by {auth.user.full_name} & applied to attendance ({len(applied_dates)} day(s)).")
    return ok(build_company_hrms(db, cid), f"Leave request rejected by {auth.user.full_name}. Leave balance untouched.")


@hrms_router.post("/payroll/run", status_code=201)
def generate_payroll_run(
    payload: PayrollRunIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emps = [e for e in _build_employees(db, company) if e["is_active"]]
    month = payload.month.strip()[:7]
    lines = [_calc_payslip_line(emp["base_salary_annual"], emp) for emp in emps]
    runs = list(_get_json(db, _payroll_key(cid), []) or [])
    runs = [r for r in runs if r.get("month") != month]
    runs.insert(0, {
        "id": f"pr_{uuid.uuid4().hex[:10]}",
        "month": month,
        "status": "processed",
        "employee_count": len(lines),
        "total_gross": sum(x["monthly_gross"] for x in lines),
        "total_deductions": sum(x["total_deductions"] for x in lines),
        "total_net": sum(x["net_pay"] for x in lines),
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "paid_at": None,
        "lines": lines,
    })
    _set_json(db, _payroll_key(cid), runs, "hrms", f"HRMS payroll runs for {cid}")
    log_audit(db, "hrms.payroll.generated", "company", cid, auth=auth, company_id=cid, new_value={"month": month, "employees": len(lines)})
    db.commit()
    return ok(build_company_hrms(db, cid), f"Payroll run processed for {month} ({len(lines)} employees).")


@hrms_router.post("/payroll/{run_id}/mark-paid")
def mark_payroll_paid(
    run_id: str,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    runs = list(_get_json(db, _payroll_key(cid), []) or [])
    target = next((r for r in runs if r["id"] == run_id), None)
    if not target:
        raise AppError("Payroll run not found", 404, "NOT_FOUND")
    target["status"] = "paid"
    target["paid_at"] = datetime.now(timezone.utc).isoformat()
    _set_json(db, _payroll_key(cid), runs, "hrms", f"HRMS payroll runs for {cid}")
    log_audit(db, "hrms.payroll.paid", "payroll_run", run_id, auth=auth, company_id=cid, new_value={"month": target["month"]})
    db.commit()
    return ok(build_company_hrms(db, cid), f"Payroll for {target['month']} marked as PAID.")


@hrms_router.post("/policies", status_code=201)
def add_hr_policy(
    payload: PolicyCreateIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    bundle = dict(_get_json(db, _policies_key(cid), {"policies": list(DEFAULT_POLICIES), "holidays": list(DEFAULT_HOLIDAYS)}) or {})
    pols = list(bundle.get("policies", []))
    pols.insert(0, {
        "id": f"pol_{uuid.uuid4().hex[:8]}",
        "title": payload.title.strip(),
        "category": payload.category.strip(),
        "summary": payload.summary.strip(),
        "is_active": payload.is_active,
        "updated_at": date.today().isoformat(),
    })
    bundle["policies"] = pols
    _set_json(db, _policies_key(cid), bundle, "hrms", f"HRMS policies & holidays for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), "HR policy added.")


@hrms_router.delete("/policies/{policy_id}")
def delete_hr_policy(
    policy_id: str,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    bundle = dict(_get_json(db, _policies_key(cid), {"policies": [], "holidays": []}) or {})
    bundle["policies"] = [p for p in bundle.get("policies", []) if p.get("id") != policy_id]
    _set_json(db, _policies_key(cid), bundle, "hrms", f"HRMS policies & holidays for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), "Policy removed.")


@hrms_router.post("/holidays", status_code=201)
def add_holiday(
    payload: HolidayCreateIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    bundle = dict(_get_json(db, _policies_key(cid), {"policies": list(DEFAULT_POLICIES), "holidays": list(DEFAULT_HOLIDAYS)}) or {})
    hols = list(bundle.get("holidays", []))
    hols.append({"id": f"hol_{uuid.uuid4().hex[:8]}", "date": payload.date, "name": payload.name.strip(), "type": payload.type.strip()})
    bundle["holidays"] = sorted(hols, key=lambda h: h.get("date", ""))
    _set_json(db, _policies_key(cid), bundle, "hrms", f"HRMS policies & holidays for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), "Holiday added.")


@hrms_router.delete("/holidays/{holiday_id}")
def delete_holiday(
    holiday_id: str,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    bundle = dict(_get_json(db, _policies_key(cid), {"policies": [], "holidays": []}) or {})
    bundle["holidays"] = [h for h in bundle.get("holidays", []) if h.get("id") != holiday_id]
    _set_json(db, _policies_key(cid), bundle, "hrms", f"HRMS policies & holidays for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), "Holiday removed.")


# ─────────────────────────────────────────────────────────────────────────────
# Password-Protected Compensation Unlock (Real bcrypt verification)
# ─────────────────────────────────────────────────────────────────────────────

class VerifyCompPasswordIn(BaseModel):
    password: str = Field(..., min_length=1, max_length=128)


@hrms_router.post("/verify-compensation-access")
def verify_compensation_access(
    payload: VerifyCompPasswordIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    """Verify the logged-in user's real account password before unmasking Annual CTC & payroll figures."""
    u = auth.user
    if not u or not u.password_hash or not verify_password(payload.password, u.password_hash):
        log_audit(db, "hrms.compensation.unlock_failed", "user", u.id if u else "unknown", auth=auth, company_id=auth.company_id, outcome="denied")
        db.commit()
        raise AppError("Incorrect password. Compensation remains locked.", 403, "INVALID_PASSWORD")
    log_audit(db, "hrms.compensation.unlocked", "user", u.id, auth=auth, company_id=auth.company_id)
    db.commit()
    return ok({"unlocked": True, "verified_by": u.email}, "Compensation unlocked for this session.")


# ─────────────────────────────────────────────────────────────────────────────
# Keka-Style Extended HRMS Endpoints
# ─────────────────────────────────────────────────────────────────────────────

class ClockActionIn(BaseModel):
    action: str  # clock_in | clock_out
    mode: str = "office"  # office | wfh


@hrms_router.post("/clock")
def hrms_web_clock(
    payload: ClockActionIn,
    auth: AuthContext = Depends(require_permission("company:view")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    state = dict(_get_json(db, _clock_key(cid), {}) or {})
    now_iso = datetime.now(timezone.utc).isoformat()
    today_iso = date.today().isoformat()
    uid = auth.user.id
    if payload.action == "clock_in":
        state[uid] = {"clocked_in": True, "clock_in_at": now_iso, "clock_out_at": None, "mode": payload.mode, "date": today_iso}
        msg = f"Web Clock-In recorded ({payload.mode.upper()})."
    else:
        prev = dict(state.get(uid, {}))
        prev.update({"clocked_in": False, "clock_out_at": now_iso, "date": today_iso})
        state[uid] = prev
        msg = "Web Clock-Out recorded."
    _set_json(db, _clock_key(cid), state, "hrms", f"HRMS web clock state for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), msg)


class ExpenseCreateIn(BaseModel):
    member_id: str
    category: str = "Travel"
    title: str = Field(..., min_length=2, max_length=160)
    amount: int = Field(..., gt=0)
    expense_date: str
    receipt_note: Optional[str] = ""


class ExpenseDecisionIn(BaseModel):
    status: str  # approved | rejected | reimbursed


@hrms_router.post("/expenses", status_code=201)
def create_expense(payload: ExpenseCreateIn, auth: AuthContext = Depends(require_permission("company:view")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emp = next((e for e in _build_employees(db, company) if e["member_id"] == payload.member_id), None)
    if not emp:
        raise AppError("Employee not found", 404, "NOT_FOUND")
    items = list(_get_json(db, _expenses_key(cid), []) or [])
    items.insert(0, {
        "id": f"exp_{uuid.uuid4().hex[:8]}",
        "member_id": emp["member_id"],
        "full_name": emp["full_name"],
        "department_name": emp["department_name"],
        "category": payload.category,
        "title": payload.title.strip(),
        "amount": int(payload.amount),
        "expense_date": payload.expense_date,
        "receipt_note": (payload.receipt_note or "").strip(),
        "status": "pending",
        "decided_by": None,
    })
    _set_json(db, _expenses_key(cid), items, "hrms", f"HRMS expenses for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), "Expense claim submitted.")


@hrms_router.post("/expenses/{expense_id}/decision")
def decide_expense(expense_id: str, payload: ExpenseDecisionIn, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    items = list(_get_json(db, _expenses_key(cid), []) or [])
    target = next((x for x in items if x["id"] == expense_id), None)
    if not target:
        raise AppError("Expense claim not found", 404, "NOT_FOUND")
    target["status"] = payload.status
    target["decided_by"] = auth.user.full_name
    _set_json(db, _expenses_key(cid), items, "hrms", f"HRMS expenses for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), f"Expense marked as {payload.status}.")


class AssetCreateIn(BaseModel):
    asset_tag: str = Field(..., min_length=2, max_length=40)
    name: str = Field(..., min_length=2, max_length=120)
    category: str = "Laptop"
    serial_number: Optional[str] = ""
    assigned_to_id: Optional[str] = None
    condition: str = "Good"


@hrms_router.post("/assets", status_code=201)
def create_asset(payload: AssetCreateIn, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emp = next((e for e in _build_employees(db, company) if e["member_id"] == payload.assigned_to_id), None) if payload.assigned_to_id else None
    items = list(_get_json(db, _assets_key(cid), []) or [])
    items.insert(0, {
        "id": f"ast_{uuid.uuid4().hex[:8]}",
        "asset_tag": payload.asset_tag.strip().upper(),
        "name": payload.name.strip(),
        "category": payload.category,
        "serial_number": (payload.serial_number or "").strip(),
        "assigned_to_id": emp["member_id"] if emp else None,
        "assigned_to_name": emp["full_name"] if emp else "In Stock",
        "condition": payload.condition,
        "status": "assigned" if emp else "available",
        "assigned_date": date.today().isoformat(),
    })
    _set_json(db, _assets_key(cid), items, "hrms", f"HRMS assets for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), "Asset recorded in IT inventory.")


@hrms_router.post("/assets/{asset_id}/return")
def return_asset(asset_id: str, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    items = list(_get_json(db, _assets_key(cid), []) or [])
    target = next((x for x in items if x["id"] == asset_id), None)
    if not target:
        raise AppError("Asset not found", 404, "NOT_FOUND")
    target["assigned_to_id"] = None
    target["assigned_to_name"] = "In Stock"
    target["status"] = "available"
    _set_json(db, _assets_key(cid), items, "hrms", f"HRMS assets for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), "Asset returned to inventory.")


class OkrCreateIn(BaseModel):
    member_id: str
    quarter: str = "Q4 2026"
    objective: str = Field(..., min_length=3, max_length=220)
    key_result: Optional[str] = ""
    progress: int = Field(0, ge=0, le=100)
    rating: int = Field(4, ge=1, le=5)


class OkrUpdateIn(BaseModel):
    progress: int = Field(..., ge=0, le=100)
    rating: Optional[int] = Field(None, ge=1, le=5)
    status: Optional[str] = None


class ApprovalDecisionIn(BaseModel):
    status: str  # approved | rejected | revision_requested
    comment: Optional[str] = ""


@hrms_router.post("/okrs", status_code=201)
def create_okr(payload: OkrCreateIn, auth: AuthContext = Depends(require_permission("company:view")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emp = next((e for e in _build_employees(db, company) if e["member_id"] == payload.member_id), None)
    if not emp:
        raise AppError("Employee not found", 404, "NOT_FOUND")
    items = list(_get_json(db, _okrs_key(cid), []) or [])
    mgr_name = emp.get("reporting_manager_name") or "Company Owner / HR Admin"
    # Goals & OKRs require Reporting Manager approval before becoming active!
    items.insert(0, {
        "id": f"okr_{uuid.uuid4().hex[:8]}",
        "member_id": emp["member_id"],
        "owner_name": emp["full_name"],
        "department_name": emp["department_name"],
        "quarter": payload.quarter,
        "objective": payload.objective.strip(),
        "key_result": (payload.key_result or "").strip(),
        "progress": payload.progress,
        "rating": payload.rating,
        "status": "pending_approval",
        "approval_status": "pending_manager",
        "reporting_manager_id": emp.get("reporting_manager_id"),
        "reporting_manager_name": mgr_name,
        "decided_by": None,
        "comment": "",
    })
    _set_json(db, _okrs_key(cid), items, "hrms", f"HRMS OKRs for {cid}")
    log_audit(db, "hrms.okr.submitted", "company_member", emp["member_id"], auth=auth, company_id=cid, new_value={"objective": payload.objective.strip(), "manager": mgr_name})
    db.commit()
    return ok(build_company_hrms(db, cid), f"Goal / OKR sent to Reporting Manager ({mgr_name}) for approval.")


@hrms_router.post("/okrs/{okr_id}/decision")
def decide_okr(okr_id: str, payload: ApprovalDecisionIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    if payload.status not in ("approved", "rejected", "revision_requested"):
        raise AppError("Invalid decision status.", 400, "INVALID_DECISION")
    company = db.query(Company).filter_by(id=cid).first()
    emps = _build_employees(db, company)
    caller_emp = next((e for e in emps if e["user_id"] == auth.user.id), None)
    items = list(_get_json(db, _okrs_key(cid), []) or [])
    target = next((x for x in items if x["id"] == okr_id), None)
    if not target:
        raise AppError("OKR not found", 404, "NOT_FOUND")
    if caller_emp and target.get("member_id") == caller_emp["member_id"]:
        raise AppError("You cannot approve your own Goal / OKR. It must be approved by your Reporting Manager.", 403, "SELF_APPROVAL_FORBIDDEN")
    is_admin_hr = any(r in ("employer_owner", "employer_admin", "ta_director", "hr_manager", "master_super_admin", "platform_admin") for r in auth.roles)
    is_mgr = bool(caller_emp and target.get("reporting_manager_id") == caller_emp["member_id"])
    if not is_admin_hr and not is_mgr:
        raise AppError(f"Only the Reporting Manager ({target.get('reporting_manager_name') or 'Manager'}) or HR Admin can approve this Goal / OKR.", 403, "NOT_REPORTING_MANAGER")
    target["approval_status"] = payload.status
    target["decided_by"] = auth.user.full_name
    target["comment"] = (payload.comment or "").strip()
    if payload.status == "approved":
        p = int(target.get("progress", 0))
        target["status"] = "completed" if p >= 100 else ("on_track" if p >= 50 else "at_risk")
    elif payload.status == "rejected":
        target["status"] = "rejected"
    else:
        target["status"] = "revision_requested"
    _set_json(db, _okrs_key(cid), items, "hrms", f"HRMS OKRs for {cid}")
    log_audit(db, f"hrms.okr.{payload.status}", "okr", okr_id, auth=auth, company_id=cid, new_value={"objective": target.get("objective")})
    db.commit()
    return ok(build_company_hrms(db, cid), f"Goal / OKR {payload.status.replace('_', ' ')} by {auth.user.full_name}.")


class CertCreateIn(BaseModel):
    member_id: str
    title: str = Field(..., min_length=2, max_length=180)
    type: str = "certification"  # certification | training | workshop | degree
    issuer: str = Field(..., min_length=2, max_length=120)
    credential_id: Optional[str] = ""
    completed_date: Optional[str] = None
    expiry_date: Optional[str] = None
    cost_inr: int = Field(0, ge=0)


@hrms_router.post("/certifications", status_code=201)
def create_certification(payload: CertCreateIn, auth: AuthContext = Depends(require_permission("company:view")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emp = next((e for e in _build_employees(db, company) if e["member_id"] == payload.member_id), None)
    if not emp:
        raise AppError("Employee not found", 404, "NOT_FOUND")
    items = list(_get_json(db, _certs_key(cid), []) or [])
    mgr_name = emp.get("reporting_manager_name") or "Company Owner / HR Admin"
    items.insert(0, {
        "id": f"crt_{uuid.uuid4().hex[:8]}",
        "member_id": emp["member_id"],
        "full_name": emp["full_name"],
        "employee_code": emp["employee_code"],
        "department_name": emp["department_name"],
        "title": payload.title.strip(),
        "type": payload.type,
        "issuer": payload.issuer.strip(),
        "credential_id": (payload.credential_id or "").strip(),
        "completed_date": payload.completed_date or date.today().isoformat(),
        "expiry_date": payload.expiry_date or "",
        "cost_inr": int(payload.cost_inr),
        "approval_status": "pending_manager",
        "reporting_manager_id": emp.get("reporting_manager_id"),
        "reporting_manager_name": mgr_name,
        "decided_by": None,
        "comment": "",
    })
    _set_json(db, _certs_key(cid), items, "hrms", f"HRMS certifications for {cid}")
    log_audit(db, "hrms.cert.submitted", "company_member", emp["member_id"], auth=auth, company_id=cid, new_value={"title": payload.title.strip(), "manager": mgr_name})
    db.commit()
    return ok(build_company_hrms(db, cid), f"Certification submitted to Reporting Manager ({mgr_name}) for approval.")


@hrms_router.post("/certifications/{cert_id}/decision")
def decide_certification(cert_id: str, payload: ApprovalDecisionIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    if payload.status not in ("approved", "rejected"):
        raise AppError("Decision must be 'approved' or 'rejected'.", 400, "INVALID_DECISION")
    company = db.query(Company).filter_by(id=cid).first()
    emps = _build_employees(db, company)
    caller_emp = next((e for e in emps if e["user_id"] == auth.user.id), None)
    items = list(_get_json(db, _certs_key(cid), []) or [])
    target = next((x for x in items if x["id"] == cert_id), None)
    if not target:
        raise AppError("Certification not found", 404, "NOT_FOUND")
    if caller_emp and target.get("member_id") == caller_emp["member_id"]:
        raise AppError("You cannot approve your own certification.", 403, "SELF_APPROVAL_FORBIDDEN")
    is_admin_hr = any(r in ("employer_owner", "employer_admin", "ta_director", "hr_manager", "master_super_admin", "platform_admin") for r in auth.roles)
    is_mgr = bool(caller_emp and target.get("reporting_manager_id") == caller_emp["member_id"])
    if not is_admin_hr and not is_mgr:
        raise AppError(f"Only the Reporting Manager ({target.get('reporting_manager_name') or 'Manager'}) or HR Admin can approve this certification.", 403, "NOT_REPORTING_MANAGER")
    target["approval_status"] = payload.status
    target["decided_by"] = auth.user.full_name
    target["comment"] = (payload.comment or "").strip()
    _set_json(db, _certs_key(cid), items, "hrms", f"HRMS certifications for {cid}")
    log_audit(db, f"hrms.cert.{payload.status}", "certification", cert_id, auth=auth, company_id=cid, new_value={"title": target.get("title")})
    db.commit()
    return ok(build_company_hrms(db, cid), f"Certification {payload.status} by {auth.user.full_name}.")


@hrms_router.put("/okrs/{okr_id}")
def update_okr(okr_id: str, payload: OkrUpdateIn, auth: AuthContext = Depends(require_permission("company:view")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    items = list(_get_json(db, _okrs_key(cid), []) or [])
    target = next((x for x in items if x["id"] == okr_id), None)
    if not target:
        raise AppError("OKR not found", 404, "NOT_FOUND")
    target["progress"] = payload.progress
    if payload.rating is not None:
        target["rating"] = payload.rating
    target["status"] = payload.status or ("completed" if payload.progress >= 100 else ("on_track" if payload.progress >= 50 else "at_risk"))
    _set_json(db, _okrs_key(cid), items, "hrms", f"HRMS OKRs for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), "OKR progress updated.")


class ProjectCodeCreateIn(BaseModel):
    code: str = Field(..., min_length=2, max_length=32)
    name: str = Field(..., min_length=2, max_length=140)
    client_or_dept: str = Field("Internal", max_length=80)
    description: Optional[str] = Field("", max_length=300)
    billable: bool = True
    assigned_member_ids: list[str] = Field(default_factory=list)


class ProjectAssignIn(BaseModel):
    assigned_member_ids: list[str] = Field(default_factory=list)


@hrms_router.post("/projects", status_code=201)
def create_project_code(
    payload: ProjectCodeCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    """Reporting Manager or HR/Admin creates & assigns a Project Code for timesheet logging."""
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emps = _build_employees(db, company)
    caller_emp = next((e for e in emps if e["user_id"] == auth.user.id), None)
    is_admin_hr = any(
        r in ("employer_owner", "employer_admin", "ta_director", "hr_manager", "master_super_admin", "platform_admin")
        for r in auth.roles
    )
    is_manager = bool(caller_emp and caller_emp.get("direct_reports_count", 0) > 0)
    if not is_admin_hr and not is_manager:
        raise AppError(
            "Only a Reporting Manager or HR/Company Admin can create and issue Project Codes.",
            403,
            "MANAGER_ONLY",
        )

    code = payload.code.strip().upper().replace(" ", "-")
    projects = list(_get_json(db, _projects_key(cid), []) or [])
    if any((p.get("code") or "").upper() == code for p in projects):
        raise AppError(f"Project code '{code}' already exists.", 409, "PROJECT_CODE_EXISTS")

    valid_ids = {e["member_id"] for e in emps}
    assigned = [mid for mid in payload.assigned_member_ids if mid in valid_ids]
    if not assigned and caller_emp:
        # Default to the manager's direct reports if none explicitly checked
        direct_ids = [e["member_id"] for e in emps if e.get("reporting_manager_id") == caller_emp["member_id"]]
        assigned = direct_ids or [caller_emp["member_id"]]

    projects.insert(0, {
        "id": f"prj_{uuid.uuid4().hex[:8]}",
        "code": code,
        "name": payload.name.strip(),
        "client_or_dept": payload.client_or_dept.strip() or "Internal",
        "description": (payload.description or "").strip(),
        "billable": bool(payload.billable),
        "status": "active",
        "manager_member_id": caller_emp["member_id"] if caller_emp else None,
        "manager_name": caller_emp["full_name"] if caller_emp else auth.user.full_name,
        "assigned_member_ids": list(dict.fromkeys(assigned)),
        "created_at": date.today().isoformat(),
    })
    _set_json(db, _projects_key(cid), projects, "hrms", f"HRMS project codes for {cid}")
    log_audit(db, "hrms.project_code.created", "project_code", code, auth=auth, company_id=cid, new_value={"code": code, "name": payload.name, "assigned_count": len(assigned)})
    db.commit()
    return ok(build_company_hrms(db, cid), f"Project code '{code}' created and assigned to {len(assigned)} employee(s).")


@hrms_router.post("/projects/{project_id}/assign")
def assign_project_code(
    project_id: str,
    payload: ProjectAssignIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emps = _build_employees(db, company)
    caller_emp = next((e for e in emps if e["user_id"] == auth.user.id), None)
    is_admin_hr = any(
        r in ("employer_owner", "employer_admin", "ta_director", "hr_manager", "master_super_admin", "platform_admin")
        for r in auth.roles
    )
    projects = list(_get_json(db, _projects_key(cid), []) or [])
    pr = next((x for x in projects if x["id"] == project_id), None)
    if not pr:
        raise AppError("Project code not found", 404, "NOT_FOUND")
    if not is_admin_hr and (not caller_emp or pr.get("manager_member_id") != caller_emp["member_id"]):
        raise AppError("Only the issuing Reporting Manager or HR Admin can update assignments.", 403, "FORBIDDEN")
    valid_ids = {e["member_id"] for e in emps}
    pr["assigned_member_ids"] = list(dict.fromkeys([mid for mid in payload.assigned_member_ids if mid in valid_ids]))
    _set_json(db, _projects_key(cid), projects, "hrms", f"HRMS project codes for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), f"Updated assignments for {pr['code']}.")


@hrms_router.delete("/projects/{project_id}")
def delete_project_code(
    project_id: str,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emps = _build_employees(db, company)
    caller_emp = next((e for e in emps if e["user_id"] == auth.user.id), None)
    is_admin_hr = any(
        r in ("employer_owner", "employer_admin", "ta_director", "hr_manager", "master_super_admin", "platform_admin")
        for r in auth.roles
    )
    projects = list(_get_json(db, _projects_key(cid), []) or [])
    pr = next((x for x in projects if x["id"] == project_id), None)
    if not pr:
        raise AppError("Project code not found", 404, "NOT_FOUND")
    if not is_admin_hr and (not caller_emp or pr.get("manager_member_id") != caller_emp["member_id"]):
        raise AppError("Only the issuing Reporting Manager or HR Admin can remove this project code.", 403, "FORBIDDEN")
    projects = [x for x in projects if x["id"] != project_id]
    _set_json(db, _projects_key(cid), projects, "hrms", f"HRMS project codes for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), f"Project code '{pr['code']}' removed.")


class TimesheetCreateIn(BaseModel):
    member_id: str
    project_code: str = Field(..., min_length=2, max_length=32)
    project: Optional[str] = Field(None, max_length=140)
    task: str = Field(..., min_length=2, max_length=200)
    work_date: str
    hours: float = Field(..., gt=0, le=24)
    billable: Optional[bool] = None


@hrms_router.post("/timesheets", status_code=201)
def create_timesheet(payload: TimesheetCreateIn, auth: AuthContext = Depends(require_permission("company:view")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emps = _build_employees(db, company)
    emp = next((e for e in emps if e["member_id"] == payload.member_id), None)
    if not emp:
        raise AppError("Employee not found", 404, "NOT_FOUND")

    code = payload.project_code.strip().upper()
    projects = list(_get_json(db, _projects_key(cid), []) or [])
    pr = next((p for p in projects if (p.get("code") or "").upper() == code), None)
    if not pr:
        raise AppError(
            f"Project code '{code}' not found. Ask your Reporting Manager ({emp.get('reporting_manager_name') or 'Manager'}) to issue a valid project code.",
            404,
            "PROJECT_CODE_NOT_FOUND",
        )
    if pr.get("status") != "active":
        raise AppError(f"Project code '{code}' is closed and cannot accept new hours.", 400, "PROJECT_CLOSED")

    is_admin_hr = any(
        r in ("employer_owner", "employer_admin", "ta_director", "hr_manager", "master_super_admin", "platform_admin")
        for r in auth.roles
    )
    if not is_admin_hr and emp["member_id"] not in (pr.get("assigned_member_ids") or []):
        raise AppError(
            f"Project code '{code}' is not assigned to you. Request assignment from your Reporting Manager ({emp.get('reporting_manager_name') or pr.get('manager_name')}).",
            403,
            "PROJECT_NOT_ASSIGNED",
        )

    items = list(_get_json(db, _timesheets_key(cid), []) or [])
    items.insert(0, {
        "id": f"ts_{uuid.uuid4().hex[:8]}",
        "member_id": emp["member_id"],
        "full_name": emp["full_name"],
        "project_id": pr["id"],
        "project_code": pr["code"],
        "project": pr["name"],
        "task": payload.task.strip(),
        "work_date": payload.work_date,
        "hours": float(payload.hours),
        "billable": pr.get("billable", True) if payload.billable is None else bool(payload.billable),
        "manager_member_id": emp.get("reporting_manager_id") or pr.get("manager_member_id"),
        "manager_name": emp.get("reporting_manager_name") or pr.get("manager_name"),
        "status": "submitted",
    })
    _set_json(db, _timesheets_key(cid), items, "hrms", f"HRMS timesheets for {cid}")
    log_audit(db, "hrms.timesheet.logged", "project_code", pr["code"], auth=auth, company_id=cid, new_value={"employee": emp["full_name"], "hours": float(payload.hours)})
    db.commit()
    return ok(build_company_hrms(db, cid), f"Logged {payload.hours}h under project code {pr['code']}.")


@hrms_router.post("/timesheets/{ts_id}/approve")
def approve_timesheet(ts_id: str, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emps = _build_employees(db, company)
    caller_emp = next((e for e in emps if e["user_id"] == auth.user.id), None)
    items = list(_get_json(db, _timesheets_key(cid), []) or [])
    target = next((x for x in items if x["id"] == ts_id), None)
    if not target:
        raise AppError("Timesheet entry not found", 404, "NOT_FOUND")
    if caller_emp and target.get("member_id") == caller_emp["member_id"]:
        raise AppError("You cannot approve your own timesheet.", 403, "SELF_APPROVAL_FORBIDDEN")
    is_admin_hr = any(
        r in ("employer_owner", "employer_admin", "ta_director", "hr_manager", "master_super_admin", "platform_admin")
        for r in auth.roles
    )
    is_mgr = bool(caller_emp and target.get("manager_member_id") == caller_emp["member_id"])
    if not is_admin_hr and not is_mgr:
        raise AppError("Only the Reporting Manager or HR Admin can approve this timesheet.", 403, "FORBIDDEN")
    target["status"] = "approved"
    target["approved_by"] = auth.user.full_name
    _set_json(db, _timesheets_key(cid), items, "hrms", f"HRMS timesheets for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), f"Timesheet approved by {auth.user.full_name}.")


class TicketCreateIn(BaseModel):
    member_id: str
    category: str = "Payroll Query"
    subject: str = Field(..., min_length=3, max_length=200)
    priority: str = "medium"


@hrms_router.post("/tickets", status_code=201)
def create_ticket(payload: TicketCreateIn, auth: AuthContext = Depends(require_permission("company:view")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emp = next((e for e in _build_employees(db, company) if e["member_id"] == payload.member_id), None)
    if not emp:
        raise AppError("Employee not found", 404, "NOT_FOUND")
    items = list(_get_json(db, _tickets_key(cid), []) or [])
    items.insert(0, {
        "id": f"tkt_{uuid.uuid4().hex[:8]}",
        "ticket_no": f"HR-{date.today().year}-{101 + len(items)}",
        "member_id": emp["member_id"],
        "requester_name": emp["full_name"],
        "category": payload.category,
        "subject": payload.subject.strip(),
        "priority": payload.priority,
        "status": "open",
        "created_at": date.today().isoformat(),
        "resolution_note": "",
    })
    _set_json(db, _tickets_key(cid), items, "hrms", f"HRMS tickets for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), "Helpdesk ticket raised.")


@hrms_router.post("/tickets/{ticket_id}/resolve")
def resolve_ticket(ticket_id: str, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    items = list(_get_json(db, _tickets_key(cid), []) or [])
    target = next((x for x in items if x["id"] == ticket_id), None)
    if not target:
        raise AppError("Ticket not found", 404, "NOT_FOUND")
    target["status"] = "resolved"
    target["resolution_note"] = f"Resolved by {auth.user.full_name}"
    _set_json(db, _tickets_key(cid), items, "hrms", f"HRMS tickets for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), f"Ticket {target['ticket_no']} resolved.")


class AnnouncementCreateIn(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    body: str = Field(..., min_length=4, max_length=1200)
    category: str = Field(default="general")  # general | celebration | job_update | event | policy
    event_date: Optional[str] = None
    pinned: bool = False
    send_email: bool = True


_ANN_TEMPLATES = {
    "celebration": {"label": "Celebration", "emoji": "🎉", "grad": "linear-gradient(135deg,#B45309,#F59E0B)", "bg": "#FFFBEB", "accent": "#B45309", "cta": "Join the Celebration in HRMS →"},
    "job_update": {"label": "Job Opening Update", "emoji": "💼", "grad": "linear-gradient(135deg,#312E81,#4F46E5)", "bg": "#EEF2FF", "accent": "#4338CA", "cta": "View Open Roles & Refer →"},
    "event": {"label": "Company Event", "emoji": "📅", "grad": "linear-gradient(135deg,#0F766E,#0D9488)", "bg": "#F0FDFA", "accent": "#0F766E", "cta": "View Event in HRMS →"},
    "policy": {"label": "Policy Update", "emoji": "📋", "grad": "linear-gradient(135deg,#0F172A,#334155)", "bg": "#F8FAFC", "accent": "#0F172A", "cta": "Read Policy in HRMS →"},
    "general": {"label": "Announcement", "emoji": "📢", "grad": "linear-gradient(135deg,#1E3A8A,#0284C7)", "bg": "#F0F9FF", "accent": "#0369A1", "cta": "Open Employee HRMS →"},
}


def _render_announcement_email_html(company_name: str, ann: dict) -> str:
    tpl = _ANN_TEMPLATES.get(ann.get("category") or "general", _ANN_TEMPLATES["general"])
    date_line = f"<div style='display:inline-block;margin-top:8px;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,0.2);font-size:11px;font-weight:700'>📅 {ann['event_date']}</div>" if ann.get("event_date") else ""
    safe_title = str(ann.get("title") or "").replace("<", "&lt;").replace(">", "&gt;")
    safe_body = str(ann.get("body") or "").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br/>")
    return (
        f"<div style='font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;background:#FFFFFF'>"
        f"<div style='background:{tpl['grad']};color:#FFFFFF;padding:24px 28px'>"
        f"<div style='font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;opacity:0.9'>{tpl['emoji']} {company_name} · {tpl['label']}</div>"
        f"<h2 style='margin:8px 0 0;font-size:22px;line-height:1.25'>{safe_title}</h2>"
        f"{date_line}</div>"
        f"<div style='padding:24px 28px;color:#1E293B;font-size:14px;line-height:1.65'>{safe_body}"
        f"<div style='margin-top:20px;padding:12px 16px;border-radius:12px;background:{tpl['bg']};border-left:4px solid {tpl['accent']};font-size:12px;color:#334155'>"
        f"<strong>Posted by:</strong> {ann.get('author', 'HR Team')} · {ann.get('posted_at', '')}</div>"
        f"<div style='margin-top:22px'><a href='http://127.0.0.1:5196/me' style='display:inline-block;padding:11px 20px;border-radius:10px;background:{tpl['accent']};color:#FFFFFF;text-decoration:none;font-weight:800;font-size:13px'>{tpl['cta']}</a></div>"
        f"</div><div style='padding:12px 28px;background:#F8FAFC;border-top:1px solid #E2E8F0;font-size:11px;color:#64748B;text-align:center'>"
        f"{company_name} · Employee Communications via HireSphere HRMS</div></div>"
    )


@hrms_router.post("/announcements", status_code=201)
def create_announcement(payload: AnnouncementCreateIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    roles = {r.lower() for r in (auth.roles or [])}
    if not (roles & {"hr_manager", "employer_owner", "employer_admin", "ta_director", "master_super_admin", "platform_admin"}):
        raise AppError("Only HR Manager or Admin can post company-wide updates & celebrations.", 403, "HR_MANAGER_ONLY")
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    cat = payload.category if payload.category in _ANN_TEMPLATES else "general"
    items = list(_get_json(db, _announcements_key(cid), []) or [])
    employees = _build_employees(db, company)
    ann = {
        "id": f"ann_{uuid.uuid4().hex[:8]}",
        "title": payload.title.strip(),
        "body": payload.body.strip(),
        "category": cat,
        "event_date": (payload.event_date or "").strip() or None,
        "author": auth.user.full_name,
        "posted_at": date.today().isoformat(),
        "pinned": bool(payload.pinned),
        "send_email": bool(payload.send_email),
        "emails_queued": 0,
    }
    ann["email_preview_html"] = _render_announcement_email_html(company.name if company else "Company", ann)

    # Notify & queue styled HTML email to every active employee in the company
    queued = 0
    if payload.send_email:
        from app.core.deps import notify_user
        tpl = _ANN_TEMPLATES[cat]
        for emp in employees:
            uid = emp.get("user_id")
            email = emp.get("email")
            if not uid or not email:
                continue
            notify_user(
                db, uid, f"hrms_{cat}",
                f"{tpl['emoji']} {ann['title']}",
                ann["body"][:240],
                "/me",
                send_email=True,
                recipient_email=email,
            )
            queued += 1
    ann["emails_queued"] = queued
    items.insert(0, ann)
    _set_json(db, _announcements_key(cid), items, "hrms", f"HRMS announcements for {cid}")
    db.commit()
    msg = f"Posted to HRMS & queued styled {_ANN_TEMPLATES[cat]['label']} email to {queued} employee(s)!" if payload.send_email else "Announcement posted to HRMS!"
    return ok(build_company_hrms(db, cid), msg)


# ── Job Requisition Requests & Multi-Level Approval (Employee HRMS Only) ──────

def _job_reqs_key(cid: str) -> str:
    return f"hrms_job_reqs:{cid}"


def _job_req_role_info(title: str | None, role_code: str | None) -> tuple[int, str, bool]:
    """Return (level, label, is_final_approver) for Job Requisition eligibility.

    Eligible to raise: VP, Sr Director, Director, Sr Manager, Manager.
    Final approvers: HR / Owner / Admin / VP.
    """
    t = (title or "").lower()
    rc = (role_code or "").lower()
    if rc in ("employer_owner", "master_super_admin", "platform_admin", "company_admin"):
        return (6, "Executive / Owner", True)
    if "vice president" in t or t.startswith("vp") or " vp" in t or "ceo" in t or "cto" in t or "chief" in t:
        return (5, "VP", True)
    if "sr director" in t or "senior director" in t or "sr. director" in t:
        return (4, "Sr Director", False)
    if "director" in t:
        return (3, "Director", False)
    if "sr manager" in t or "senior manager" in t or "sr. manager" in t:
        return (2, "Sr Manager", False)
    if "manager" in t and "lead" not in t:
        return (1, "Manager", False)
    is_hr = rc in ("hr_manager", "hr_executive", "recruiter", "ta_director") or "hr " in t or "human resource" in t
    if is_hr:
        return (0, "HR / TA Approver", True)
    return (0, "Employee", False)


class JobRequisitionCreateIn(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    department: str = Field(default="Engineering", max_length=120)
    city: str = Field(default="Hyderabad", max_length=100)
    country: str = Field(default="India", max_length=80)
    work_mode: str = Field(default="hybrid")  # remote | hybrid | onsite
    employment_type: str = Field(default="full_time")
    openings: int = Field(default=1, ge=1, le=50)
    min_experience: float = Field(default=2, ge=0, le=30)
    max_experience: float = Field(default=6, ge=0, le=40)
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    currency: str = Field(default="INR")
    skills: list[str] = Field(default_factory=list)
    urgency: str = Field(default="normal")  # normal | high | critical
    target_start_date: Optional[str] = None
    justification: str = Field(..., min_length=8, max_length=1200)
    description: Optional[str] = None


class JobRequisitionDecisionIn(BaseModel):
    action: str  # approve | reject
    remarks: str = Field(default="", max_length=600)
    department: Optional[str] = Field(default=None, max_length=120)
    hr_manager_id: Optional[str] = None
    hr_manager_name: Optional[str] = None


class JobRequisitionAssignRecruiterIn(BaseModel):
    recruiter_id: str
    recruiter_name: Optional[str] = None
    notes: str = Field(default="", max_length=400)


def _ensure_seeded_job_reqs(db: Session, company: Company, employees: list[dict]) -> list[dict]:
    items = _get_json(db, _job_reqs_key(company.id), None)
    if isinstance(items, list):
        return items
    code = (company.company_code or "CMP").upper()
    mgr = next((e for e in employees if _job_req_role_info(e.get("title"), e.get("role_code"))[0] >= 1), None)
    req_name = mgr["full_name"] if mgr else "Vikram Rao"
    req_title = mgr["title"] if mgr else "Senior Manager - Engineering"
    req_id = mgr["user_id"] if mgr else ""
    now_iso = datetime.now(timezone.utc).isoformat()
    seeded = [
        {
            "id": f"jr_{uuid.uuid4().hex[:8]}",
            "req_code": f"JR-{code}-2026-0001",
            "title": "Senior Automation Architect (Playwright & CI)",
            "department": "Engineering",
            "city": company.city or "Hyderabad",
            "country": company.country or "India",
            "work_mode": "hybrid",
            "employment_type": "full_time",
            "openings": 2,
            "min_experience": 5,
            "max_experience": 9,
            "salary_min": 2200000,
            "salary_max": 3400000,
            "currency": "INR",
            "skills": ["Playwright", "TypeScript", "API Testing", "CI/CD"],
            "urgency": "high",
            "target_start_date": (date.today() + timedelta(days=30)).isoformat(),
            "justification": "Q1 enterprise release requires dedicated Playwright E2E and API contract automation leadership.",
            "description": "Lead end-to-end automation architecture across web, API, and cloud CI pipelines.",
            "requested_by_id": req_id,
            "requested_by_name": req_name,
            "requested_by_title": req_title,
            "requested_by_level": "Sr Manager",
            "status": "pending_approval",
            "current_stage_index": 0,
            "approval_chain": [
                {"stage": 1, "label": "Director / VP Approval", "role_hint": "VP / Director", "status": "pending", "decided_by": None, "decided_at": None, "remarks": ""},
                {"stage": 2, "label": "HR / TA Final Approval & Auto-Post", "role_hint": "HR / Owner", "status": "pending", "decided_by": None, "decided_at": None, "remarks": ""},
            ],
            "posted_job_id": None,
            "posted_job_title": None,
            "created_at": now_iso,
            "updated_at": now_iso,
        },
        {
            "id": f"jr_{uuid.uuid4().hex[:8]}",
            "req_code": f"JR-{code}-2026-0002",
            "title": "Staff Backend Engineer (Python / FastAPI)",
            "department": "Product Engineering",
            "city": "Bengaluru",
            "country": "India",
            "work_mode": "hybrid",
            "employment_type": "full_time",
            "openings": 1,
            "min_experience": 6,
            "max_experience": 11,
            "salary_min": 2800000,
            "salary_max": 4200000,
            "currency": "INR",
            "skills": ["Python", "FastAPI", "PostgreSQL", "Kubernetes"],
            "urgency": "critical",
            "target_start_date": (date.today() + timedelta(days=15)).isoformat(),
            "justification": "Backfill and scale multi-tenant API throughput for enterprise ATS customers.",
            "description": "Own high-availability FastAPI services, SQL tuning, and distributed async workers.",
            "requested_by_id": req_id,
            "requested_by_name": req_name,
            "requested_by_title": req_title,
            "requested_by_level": "VP",
            "status": "approved_posted",
            "current_stage_index": 2,
            "approval_chain": [
                {"stage": 1, "label": "Director / VP Approval", "role_hint": "VP / Director", "status": "approved", "decided_by": "Priya Menon", "decided_at": now_iso, "remarks": "Approved against FY26 headcount plan."},
                {"stage": 2, "label": "HR / TA Final Approval & Auto-Post", "role_hint": "HR / Owner", "status": "approved", "decided_by": "KalaVeda HR Owner", "decided_at": now_iso, "remarks": "Final approval granted & published to Job Postings."},
            ],
            "posted_job_id": None,
            "posted_job_title": "Staff Backend Engineer (Python / FastAPI)",
            "created_at": now_iso,
            "updated_at": now_iso,
        },
    ]
    _set_json(db, _job_reqs_key(company.id), seeded, "hrms", f"HRMS job requisitions for {company.id}")
    db.commit()
    return seeded


@hrms_router.get("/job-requisitions")
def list_job_requisitions(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    employees = _build_employees(db, company)
    me_emp = next((e for e in employees if e["user_id"] == auth.user.id), None)
    my_title = me_emp.get("title") if me_emp else ""
    my_role = me_emp.get("role_code") if me_emp else (auth.roles[0] if auth.roles else "")
    level, label, is_final = _job_req_role_info(my_title, my_role)
    can_raise = level >= 1 or any(r in ("employer_owner", "master_super_admin", "platform_admin", "hr_manager") for r in (auth.roles or []))
    is_final_approver = is_final or any(r in ("employer_owner", "master_super_admin", "platform_admin", "hr_manager", "ta_director") for r in (auth.roles or []))

    items = _ensure_seeded_job_reqs(db, company, employees)
    from app.models import Department
    dept_names = sorted({
        d.name for d in db.query(Department).filter_by(company_id=cid).all() if d.name
    } | {"Engineering", "Product Engineering", "DevOps / Cloud", "Quality Assurance", "Human Resources", "Finance", "Sales", "Operations"})
    hr_managers = [
        {"user_id": e["user_id"], "full_name": e["full_name"], "title": e.get("title") or "", "role_code": e.get("role_code") or ""}
        for e in employees
        if (e.get("role_code") or "").lower() in ("hr_manager", "employer_owner", "employer_admin", "ta_director")
        or "hr" in (e.get("title") or "").lower()
    ]
    recruiters = [
        {"user_id": e["user_id"], "full_name": e["full_name"], "title": e.get("title") or "", "role_code": e.get("role_code") or ""}
        for e in employees
        if (e.get("role_code") or "").lower() in ("recruiter", "hr_manager", "ta_director", "hr_executive")
        or "recruiter" in (e.get("title") or "").lower()
        or "talent" in (e.get("title") or "").lower()
    ]
    if not recruiters:
        recruiters = list(hr_managers)
    stats = {
        "total": len(items),
        "pending": sum(1 for x in items if x["status"] == "pending_approval"),
        "approved_posted": sum(1 for x in items if x["status"] == "approved_posted"),
        "rejected": sum(1 for x in items if x["status"] == "rejected"),
    }
    return ok({
        "company_name": company.name,
        "can_raise": can_raise,
        "my_level": level,
        "my_level_label": label,
        "my_title": my_title or label,
        "is_final_approver": is_final_approver,
        "departments": dept_names,
        "hr_managers": hr_managers,
        "recruiters": recruiters,
        "stats": stats,
        "items": items,
    })


@hrms_router.post("/job-requisitions", status_code=201)
def create_job_requisition(
    payload: JobRequisitionCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    employees = _build_employees(db, company)
    me_emp = next((e for e in employees if e["user_id"] == auth.user.id), None)
    my_title = me_emp.get("title") if me_emp else ""
    my_role = me_emp.get("role_code") if me_emp else (auth.roles[0] if auth.roles else "")
    level, label, _ = _job_req_role_info(my_title, my_role)
    if level < 1 and not any(r in ("employer_owner", "master_super_admin", "platform_admin", "hr_manager") for r in (auth.roles or [])):
        raise AppError(
            "Only VP, Sr Director, Director, Sr Manager, and Manager roles can raise a new job requisition request.",
            403,
            "JOB_REQ_ROLE_DENIED",
        )

    items = list(_ensure_seeded_job_reqs(db, company, employees))
    code = (company.company_code or "CMP").upper()
    seq = len(items) + 1
    now_iso = datetime.now(timezone.utc).isoformat()
    chain = (
        [
            {"stage": 1, "label": "VP / Sr Director Sign-Off", "role_hint": "VP / Sr Director", "status": "pending", "decided_by": None, "decided_at": None, "remarks": ""},
            {"stage": 2, "label": "HR / TA Final Approval & Auto-Post", "role_hint": "HR / Owner", "status": "pending", "decided_by": None, "decided_at": None, "remarks": ""},
        ]
        if level >= 3
        else [
            {"stage": 1, "label": "Director / VP Approval", "role_hint": "Director / VP", "status": "pending", "decided_by": None, "decided_at": None, "remarks": ""},
            {"stage": 2, "label": "HR / TA Final Approval & Auto-Post", "role_hint": "HR / Owner", "status": "pending", "decided_by": None, "decided_at": None, "remarks": ""},
        ]
    )
    entry = {
        "id": f"jr_{uuid.uuid4().hex[:8]}",
        "req_code": f"JR-{code}-{date.today().year}-{seq:04d}",
        "title": payload.title.strip(),
        "department": payload.department.strip(),
        "city": payload.city.strip(),
        "country": payload.country.strip(),
        "work_mode": payload.work_mode,
        "employment_type": payload.employment_type,
        "openings": payload.openings,
        "min_experience": payload.min_experience,
        "max_experience": payload.max_experience,
        "salary_min": payload.salary_min,
        "salary_max": payload.salary_max,
        "currency": payload.currency,
        "skills": [s.strip() for s in payload.skills if s and s.strip()],
        "urgency": payload.urgency,
        "target_start_date": payload.target_start_date,
        "justification": payload.justification.strip(),
        "description": (payload.description or payload.justification).strip(),
        "requested_by_id": auth.user.id,
        "requested_by_name": auth.user.full_name,
        "requested_by_title": my_title or label,
        "requested_by_level": label,
        "status": "pending_approval",
        "current_stage_index": 0,
        "approval_chain": chain,
        "posted_job_id": None,
        "posted_job_title": None,
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    items.insert(0, entry)
    _set_json(db, _job_reqs_key(cid), items, "hrms", f"HRMS job requisitions for {cid}")
    db.commit()
    return ok(entry, f"Job requisition {entry['req_code']} submitted for approval.")


@hrms_router.post("/job-requisitions/{req_id}/decision")
def decide_job_requisition(
    req_id: str,
    payload: JobRequisitionDecisionIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    employees = _build_employees(db, company)
    me_emp = next((e for e in employees if e["user_id"] == auth.user.id), None)
    my_title = me_emp.get("title") if me_emp else ""
    my_role = me_emp.get("role_code") if me_emp else (auth.roles[0] if auth.roles else "")
    level, _, is_final = _job_req_role_info(my_title, my_role)
    is_final_approver = is_final or any(r in ("employer_owner", "master_super_admin", "platform_admin", "hr_manager", "ta_director") for r in (auth.roles or []))

    if level < 3 and not is_final_approver:
        raise AppError("Only Director, VP, HR, or Admin approvers can approve or reject job requisitions.", 403, "APPROVER_ROLE_REQUIRED")

    items = list(_ensure_seeded_job_reqs(db, company, employees))
    req = next((x for x in items if x["id"] == req_id or x["req_code"] == req_id), None)
    if not req:
        raise AppError("Job requisition not found.", 404, "NOT_FOUND")
    if req["status"] != "pending_approval":
        raise AppError("This requisition has already been finalized.", 400, "ALREADY_DECIDED")

    action = payload.action.lower()
    if action not in ("approve", "reject"):
        raise AppError("Invalid decision action. Use approve or reject.", 400, "INVALID_ACTION")

    idx = int(req.get("current_stage_index") or 0)
    chain = req.get("approval_chain") or []
    now_iso = datetime.now(timezone.utc).isoformat()
    if idx < len(chain):
        chain[idx]["status"] = "approved" if action == "approve" else "rejected"
        chain[idx]["decided_by"] = auth.user.full_name
        chain[idx]["decided_at"] = now_iso
        chain[idx]["remarks"] = (payload.remarks or "").strip()

    if action == "reject":
        req["status"] = "rejected"
        req["updated_at"] = now_iso
        _set_json(db, _job_reqs_key(cid), items, "hrms", f"HRMS job requisitions for {cid}")
        db.commit()
        return ok(req, f"Requisition {req['req_code']} rejected.")

    # Advance approval chain; on final approval automatically create & publish a real Job!
    if idx + 1 < len(chain):
        req["current_stage_index"] = idx + 1
        req["updated_at"] = now_iso
        msg = f"Stage {idx + 1} approved. Forwarded to {chain[idx + 1]['label']}."
    else:
        chosen_dept = (payload.department or req.get("department") or "Engineering").strip()
        hr_name = (payload.hr_manager_name or "").strip()
        if payload.hr_manager_id and not hr_name:
            hit = next((e for e in employees if e["user_id"] == payload.hr_manager_id), None)
            hr_name = hit["full_name"] if hit else ""
        if not payload.hr_manager_id and not hr_name:
            raise AppError("Please select both Department and HR Manager before completing final approval.", 400, "HR_MANAGER_REQUIRED")

        from app.models import Department, Job, JobSkill
        dept_obj = db.query(Department).filter_by(company_id=cid, name=chosen_dept).first()
        job = Job(
            company_id=cid,
            department_id=dept_obj.id if dept_obj else None,
            hiring_manager_id=req.get("requested_by_id") or None,
            created_by_id=auth.user.id,
            reference_id=f"{req['req_code']}-{uuid.uuid4().hex[:4].upper()}",
            title=req["title"],
            department_name=chosen_dept,
            description=req.get("description") or req.get("justification") or "",
            responsibilities=req.get("justification") or "",
            city=req.get("city") or company.city or "Hyderabad",
            country=req.get("country") or company.country or "India",
            work_mode=req.get("work_mode") or "hybrid",
            employment_type=req.get("employment_type") or "full_time",
            vacancies=int(req.get("openings") or 1),
            min_experience=float(req.get("min_experience") or 0),
            max_experience=float(req.get("max_experience") or 10),
            salary_min=req.get("salary_min"),
            salary_max=req.get("salary_max"),
            currency=req.get("currency") or "INR",
            status="published",
            is_urgent=(req.get("urgency") == "critical"),
            is_featured=True,
            published_at=datetime.now(timezone.utc),
        )
        db.add(job)
        db.flush()
        for sk in (req.get("skills") or []):
            db.add(JobSkill(job_id=job.id, name=sk, is_required=True))
        req["department"] = chosen_dept
        req["assigned_department"] = chosen_dept
        req["assigned_hr_manager_id"] = payload.hr_manager_id
        req["assigned_hr_manager_name"] = hr_name
        req["recruiter_assignment_status"] = "pending_recruiter"
        req["status"] = "approved_posted"
        req["current_stage_index"] = len(chain)
        req["posted_job_id"] = job.id
        req["posted_job_title"] = job.title
        req["updated_at"] = now_iso
        msg = f"Final approval complete! Assigned to {hr_name} ({chosen_dept}) & Job '{job.title}' is LIVE. HR Manager can now assign a recruiter."

    _set_json(db, _job_reqs_key(cid), items, "hrms", f"HRMS job requisitions for {cid}")
    db.commit()
    return ok(req, msg)


@hrms_router.post("/job-requisitions/{req_id}/assign-recruiter")
def assign_recruiter_to_job_req(
    req_id: str,
    payload: JobRequisitionAssignRecruiterIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    employees = _build_employees(db, company)
    me_emp = next((e for e in employees if e["user_id"] == auth.user.id), None)
    my_role = (me_emp.get("role_code") if me_emp else (auth.roles[0] if auth.roles else "")).lower()
    is_hr_or_admin = my_role in ("hr_manager", "employer_owner", "employer_admin", "ta_director", "master_super_admin", "platform_admin") or any(
        r in ("hr_manager", "employer_owner", "employer_admin", "ta_director", "master_super_admin", "platform_admin") for r in (auth.roles or [])
    )
    if not is_hr_or_admin:
        raise AppError("Only the HR Manager or Admin can assign a recruiter to an approved requisition.", 403, "HR_MANAGER_REQUIRED")

    items = list(_ensure_seeded_job_reqs(db, company, employees))
    req = next((x for x in items if x["id"] == req_id or x["req_code"] == req_id), None)
    if not req:
        raise AppError("Job requisition not found.", 404, "NOT_FOUND")
    if req["status"] != "approved_posted":
        raise AppError("Recruiter can only be assigned after final approval.", 400, "NOT_APPROVED_YET")

    rec_emp = next((e for e in employees if e["user_id"] == payload.recruiter_id), None)
    rec_name = (payload.recruiter_name or (rec_emp["full_name"] if rec_emp else "")).strip() or "Recruiter"
    now_iso = datetime.now(timezone.utc).isoformat()
    req["assigned_recruiter_id"] = payload.recruiter_id
    req["assigned_recruiter_name"] = rec_name
    req["recruiter_assigned_by"] = auth.user.full_name
    req["recruiter_assigned_at"] = now_iso
    req["recruiter_notes"] = payload.notes.strip()
    req["recruiter_assignment_status"] = "assigned"
    req["updated_at"] = now_iso
    if req.get("posted_job_id"):
        from app.models import Job
        posted_job = db.query(Job).filter_by(id=req["posted_job_id"]).first()
        if posted_job:
            posted_job.recruiter_id = payload.recruiter_id
    _set_json(db, _job_reqs_key(cid), items, "hrms", f"HRMS job requisitions for {cid}")
    db.commit()
    return ok(req, f"Recruiter {rec_name} assigned to {req['req_code']}.")


# ── Employee Bank, PF, Tax & Emergency Details → Finance Team Verification Gate ──

def _bank_pf_key(cid: str) -> str:
    return f"hrms_bank_pf:{cid}"


class BankPfDetailsIn(BaseModel):
    account_holder_name: str = Field(..., min_length=2, max_length=140)
    bank_name: str = Field(..., min_length=2, max_length=120)
    account_number: str = Field(..., min_length=6, max_length=32)
    confirm_account_number: str = Field(..., min_length=6, max_length=32)
    ifsc_code: str = Field(..., min_length=6, max_length=20)
    branch_name: str = Field(default="", max_length=120)
    account_type: str = Field(default="salary")  # salary | savings
    uan_number: str = Field(default="", max_length=20)
    pf_number: str = Field(default="", max_length=40)
    previous_pf_member_id: str = Field(default="", max_length=40)
    vpf_pct: float = Field(default=0, ge=0, le=100)
    esi_number: str = Field(default="", max_length=30)
    pan_number: str = Field(..., min_length=8, max_length=16)
    aadhaar_last4: str = Field(..., min_length=4, max_length=4)
    tax_regime: str = Field(default="new")  # new | old
    emergency_contact_name: str = Field(..., min_length=2, max_length=120)
    emergency_contact_relation: str = Field(default="Family", max_length=60)
    emergency_contact_phone: str = Field(..., min_length=7, max_length=20)
    declaration_accepted: bool = Field(default=True)


class BankPfVerifyIn(BaseModel):
    action: str  # verify | request_correction
    remarks: str = Field(default="", max_length=400)


@hrms_router.get("/my-bank-pf")
def get_my_bank_pf(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    store = dict(_get_json(db, _bank_pf_key(cid), {}) or {})
    rec = store.get(auth.user.id)
    if not rec:
        return ok({
            "completed": False,
            "status": "pending_submission",
            "message": "Your salary payout is on hold until your Bank, PF & Tax details are submitted to Finance.",
            "details": None,
        })
    return ok({
        "completed": True,
        "status": rec.get("status", "submitted_to_finance"),
        "submitted_at": rec.get("submitted_at"),
        "verified_at": rec.get("verified_at"),
        "verified_by": rec.get("verified_by"),
        "finance_remarks": rec.get("finance_remarks", ""),
        "details": rec,
    })


@hrms_router.put("/my-bank-pf")
def save_my_bank_pf(
    payload: BankPfDetailsIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    if payload.account_number.strip() != payload.confirm_account_number.strip():
        raise AppError("Bank Account Number and Confirm Account Number do not match.", 400, "ACCOUNT_MISMATCH")
    if not payload.declaration_accepted:
        raise AppError("Please confirm the accuracy declaration before submitting to Finance.", 400, "DECLARATION_REQUIRED")

    company = db.query(Company).filter_by(id=cid).first()
    employees = _build_employees(db, company)
    me_emp = next((e for e in employees if e["user_id"] == auth.user.id), None)
    now_iso = datetime.now(timezone.utc).isoformat()
    store = dict(_get_json(db, _bank_pf_key(cid), {}) or {})
    entry = {
        "user_id": auth.user.id,
        "member_id": me_emp["member_id"] if me_emp else None,
        "employee_code": me_emp["employee_code"] if me_emp else None,
        "employee_name": auth.user.full_name,
        "employee_email": auth.user.email,
        "account_holder_name": payload.account_holder_name.strip(),
        "bank_name": payload.bank_name.strip(),
        "account_number": payload.account_number.strip(),
        "account_masked": f"••••{payload.account_number.strip()[-4:]}",
        "ifsc_code": payload.ifsc_code.strip().upper(),
        "branch_name": payload.branch_name.strip(),
        "account_type": payload.account_type,
        "uan_number": payload.uan_number.strip(),
        "pf_number": payload.pf_number.strip(),
        "previous_pf_member_id": payload.previous_pf_member_id.strip(),
        "vpf_pct": float(payload.vpf_pct or 0),
        "esi_number": payload.esi_number.strip(),
        "pan_number": payload.pan_number.strip().upper(),
        "aadhaar_last4": payload.aadhaar_last4.strip(),
        "tax_regime": payload.tax_regime,
        "emergency_contact_name": payload.emergency_contact_name.strip(),
        "emergency_contact_relation": payload.emergency_contact_relation.strip(),
        "emergency_contact_phone": payload.emergency_contact_phone.strip(),
        "status": "submitted_to_finance",
        "submitted_at": now_iso,
        "verified_at": None,
        "verified_by": None,
        "finance_remarks": "",
    }
    store[auth.user.id] = entry
    _set_json(db, _bank_pf_key(cid), store, "hrms", f"HRMS bank & PF payout details for {cid}")
    db.commit()
    return ok({
        "completed": True,
        "status": "submitted_to_finance",
        "submitted_at": now_iso,
        "details": entry,
    }, "Bank, PF & Tax details saved and sent to the Finance team for payroll verification.")


@hrms_router.get("/bank-pf")
def list_company_bank_pf(
    auth: AuthContext = Depends(require_permission("company:view")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    store = dict(_get_json(db, _bank_pf_key(cid), {}) or {})
    return ok(list(store.values()))


@hrms_router.get("/finance-overview")
def get_finance_overview(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    roles = {r.lower() for r in (auth.roles or [])}
    allowed_view = {"finance_executive", "employer_owner", "employer_admin", "master_super_admin", "platform_admin"}
    if not (roles & allowed_view):
        raise AppError("This workspace is restricted to the Finance team and Employer Executives.", 403, "FINANCE_TEAM_ONLY")
    can_verify = "finance_executive" in roles
    cid = _require_company_id(auth)
    hrms_data = build_company_hrms(db, cid)
    bank_store = dict(_get_json(db, _bank_pf_key(cid), {}) or {})
    bank_list = list(bank_store.values())
    employees = hrms_data.get("employees") or []
    timesheets = hrms_data.get("timesheets") or []
    payroll_runs = hrms_data.get("payroll_runs") or []
    expenses = hrms_data.get("expenses") or []
    latest_run = payroll_runs[0] if payroll_runs else None

    # Aggregate approved/submitted timesheets weekly per employee for live Finance payout sync
    emp_by_mid = {e["member_id"]: e for e in employees}
    weekly_map: dict[tuple[str, str], dict] = {}
    approved_hrs_by_mid: dict[str, float] = {}
    pending_hrs_by_mid: dict[str, float] = {}

    for ts in timesheets:
        mid = ts.get("member_id") or ""
        emp = emp_by_mid.get(mid)
        if not emp:
            continue
        dt_str = str(ts.get("work_date") or ts.get("date") or date.today().isoformat())[:10]
        try:
            d_obj = date.fromisoformat(dt_str)
            iso_yr, iso_wk, _ = d_obj.isocalendar()
            wk_start = d_obj - timedelta(days=d_obj.weekday())
            wk_end = wk_start + timedelta(days=6)
            wk_key = f"{iso_yr}-W{iso_wk:02d}"
            wk_label = f"{wk_start.strftime('%d %b')} – {wk_end.strftime('%d %b %Y')}"
        except Exception:
            wk_key = str(ts.get("week_ending") or "Current")
            wk_label = wk_key

        hrs = float(ts.get("hours") or 0)
        st = str(ts.get("status") or "").lower()
        is_approved = st == "approved"
        is_submitted = st in ("submitted", "pending", "pending_manager")

        if is_approved:
            approved_hrs_by_mid[mid] = approved_hrs_by_mid.get(mid, 0.0) + hrs
        elif is_submitted:
            pending_hrs_by_mid[mid] = pending_hrs_by_mid.get(mid, 0.0) + hrs

        k = (mid, wk_key)
        if k not in weekly_map:
            annual_ctc = float(emp.get("base_salary_annual") or 0)
            hourly_rate = round(annual_ctc / 2080.0, 2) if annual_ctc > 0 else 0.0
            b_rec = bank_store.get(emp.get("user_id") or "")
            weekly_map[k] = {
                "id": f"{mid}_{wk_key}",
                "member_id": mid,
                "employee_code": emp.get("employee_code") or "EMP",
                "employee_name": emp.get("full_name") or "Employee",
                "department_name": emp.get("department_name") or "",
                "week_key": wk_key,
                "week_label": wk_label,
                "approved_hours": 0.0,
                "pending_hours": 0.0,
                "total_hours": 0.0,
                "hourly_rate": hourly_rate,
                "approved_payout": 0.0,
                "bank_status": b_rec.get("status") if b_rec else "not_submitted",
                "entries_count": 0,
            }
        bucket = weekly_map[k]
        bucket["entries_count"] += 1
        bucket["total_hours"] = round(bucket["total_hours"] + hrs, 2)
        if is_approved:
            bucket["approved_hours"] = round(bucket["approved_hours"] + hrs, 2)
        elif is_submitted:
            bucket["pending_hours"] = round(bucket["pending_hours"] + hrs, 2)
        bucket["approved_payout"] = round(bucket["approved_hours"] * bucket["hourly_rate"])

    weekly_timesheets = sorted(
        weekly_map.values(),
        key=lambda x: (x["week_key"], 0 if x["approved_hours"] > 0 else 1, x["employee_name"]),
        reverse=True,
    )

    # Full Employee Pay Master for Finance Team
    employee_pay_master = []
    for emp in employees:
        mid = emp["member_id"]
        annual = int(emp.get("base_salary_annual") or 0)
        monthly_gross = round(annual / 12)
        monthly_est_net = round(monthly_gross * 0.82)
        b_rec = bank_store.get(emp.get("user_id") or "")
        app_hrs = round(approved_hrs_by_mid.get(mid, 0.0), 1)
        hourly_rate = round(annual / 2080.0, 2) if annual > 0 else 0.0
        employee_pay_master.append({
            "member_id": mid,
            "user_id": emp.get("user_id"),
            "employee_code": emp.get("employee_code") or "EMP",
            "full_name": emp.get("full_name") or "Employee",
            "email": emp.get("email") or "",
            "title": emp.get("title") or "",
            "department_name": emp.get("department_name") or "",
            "annual_ctc": annual,
            "monthly_gross": monthly_gross,
            "monthly_net_est": monthly_est_net,
            "hourly_rate": hourly_rate,
            "approved_hours": app_hrs,
            "pending_hours": round(pending_hrs_by_mid.get(mid, 0.0), 1),
            "computed_weekly_pay": round(app_hrs * hourly_rate),
            "bank_status": b_rec.get("status") if b_rec else "not_submitted",
            "bank_masked": b_rec.get("account_masked") if b_rec else None,
            "pan_number": b_rec.get("pan_number") if b_rec else None,
        })

    return ok({
        "company_name": hrms_data.get("company_name"),
        "can_verify": can_verify,
        "employee_pay_master": employee_pay_master,
        "weekly_timesheets": weekly_timesheets,
        "bank_pf_submissions": bank_list,
        "payroll_runs": payroll_runs,
        "expenses": expenses,
        "stats": {
            "total_employees": len(employee_pay_master),
            "total_annual_ctc": sum(x["annual_ctc"] for x in employee_pay_master),
            "pending_bank_pf": sum(1 for x in bank_list if x.get("status") == "submitted_to_finance"),
            "verified_bank_pf": sum(1 for x in bank_list if x.get("status") == "verified"),
            "latest_monthly_payroll": latest_run.get("total_net", 0) if latest_run else 0,
            "latest_payroll_month": latest_run.get("month", "") if latest_run else "",
            "approved_weekly_hours": round(sum(x["approved_hours"] for x in weekly_timesheets), 1),
            "weekly_payout_ready": round(sum(x["approved_payout"] for x in weekly_timesheets)),
            "pending_expenses_count": sum(1 for x in expenses if x.get("status") == "pending"),
            "pending_expenses_amount": sum(int(x.get("amount", 0)) for x in expenses if x.get("status") == "pending"),
        },
    })


@hrms_router.post("/bank-pf/{user_id}/verify")
def verify_employee_bank_pf(
    user_id: str,
    payload: BankPfVerifyIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    roles = {r.lower() for r in (auth.roles or [])}
    if "finance_executive" not in roles:
        raise AppError("Only the Finance team can verify employee Bank & PF details.", 403, "FINANCE_TEAM_ONLY")
    cid = _require_company_id(auth)
    store = dict(_get_json(db, _bank_pf_key(cid), {}) or {})
    rec = store.get(user_id)
    if not rec:
        raise AppError("Employee Bank/PF submission not found.", 404, "NOT_FOUND")
    now_iso = datetime.now(timezone.utc).isoformat()
    if payload.action == "verify":
        rec["status"] = "verified"
        rec["verified_at"] = now_iso
        rec["verified_by"] = auth.user.full_name
        rec["finance_remarks"] = (payload.remarks or "Verified & activated for monthly payroll.").strip()
        msg = f"Verified {rec['employee_name']}'s bank & PF details — payroll payout enabled."
    elif payload.action == "request_correction":
        rec["status"] = "correction_required"
        rec["finance_remarks"] = (payload.remarks or "Please double-check IFSC/account details and resubmit.").strip()
        msg = f"Correction requested from {rec['employee_name']}."
    else:
        raise AppError("Invalid action.", 400, "INVALID_ACTION")
    store[user_id] = rec
    _set_json(db, _bank_pf_key(cid), store, "hrms", f"HRMS bank & PF payout details for {cid}")
    db.commit()
    return ok(rec, msg)


# ── Employee External Candidate Referral Program (Open to ALL Employees) ──────

def _referrals_key(cid: str) -> str:
    return f"hrms_referrals:{cid}"


class ExternalReferralCreateIn(BaseModel):
    job_id: Optional[str] = None
    job_title: str = Field(..., min_length=2, max_length=160)
    candidate_name: str = Field(..., min_length=2, max_length=140)
    candidate_email: str = Field(..., min_length=5, max_length=180)
    candidate_phone: str = Field(default="", max_length=30)
    current_location: str = Field(default="", max_length=120)
    preferred_location: str = Field(default="", max_length=120)
    experience_years: float = Field(default=0, ge=0, le=50)
    current_company: str = Field(default="", max_length=140)
    current_ctc_lpa: Optional[float] = None
    expected_ctc_lpa: Optional[float] = None
    qualification: str = Field(default="", max_length=120)
    earliest_joining_date: Optional[str] = None
    notice_period_days: int = Field(default=30, ge=0, le=180)
    linkedin_url: str = Field(default="", max_length=300)
    portfolio_url: str = Field(default="", max_length=300)
    skills: list[str] = Field(default_factory=list)
    relationship: str = Field(default="Former Colleague", max_length=80)
    notes: str = Field(default="", max_length=600)


class ExternalReferralStatusIn(BaseModel):
    status: str  # submitted | screening | interviewing | offered | hired | bonus_paid | rejected
    remarks: str = Field(default="", max_length=400)


@hrms_router.get("/referrals")
def list_external_referrals(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    items = list(_get_json(db, _referrals_key(cid), []) or [])
    from app.models import Job
    open_jobs_rows = (
        db.query(Job)
        .filter_by(company_id=cid, status="published", is_deleted=False)
        .order_by(Job.created_at.desc())
        .limit(30)
        .all()
    )
    open_jobs = [
        {
            "id": j.id,
            "title": j.title,
            "department_name": j.department_name or "",
            "city": j.city or (company.city if company else "Bengaluru"),
            "work_mode": j.work_mode or "hybrid",
            "salary_min": j.salary_min,
            "salary_max": j.salary_max,
            "currency": j.currency or "INR",
        }
        for j in open_jobs_rows
    ]
    stats = {
        "total": len(items),
        "active": sum(1 for x in items if x.get("status") in ("submitted", "screening", "interviewing", "offered")),
        "hired": sum(1 for x in items if x.get("status") in ("hired", "bonus_paid")),
        "total_bonus": sum(int(x.get("referral_bonus") or 25000) for x in items if x.get("status") in ("hired", "bonus_paid")),
    }
    return ok({"company_name": company.name if company else "Company", "items": items, "open_jobs": open_jobs, "stats": stats})


@hrms_router.post("/referrals", status_code=201)
def create_external_referral(
    payload: ExternalReferralCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    items = list(_get_json(db, _referrals_key(cid), []) or [])
    code = (company.company_code or "CMP").upper() if company else "CMP"
    seq = len(items) + 1
    now_iso = datetime.now(timezone.utc).isoformat()
    entry = {
        "id": f"ref_{uuid.uuid4().hex[:8]}",
        "ref_code": f"REF-{code}-{date.today().year}-{seq:04d}",
        "company_id": cid,
        "company_name": company.name if company else "Company",
        "job_id": payload.job_id,
        "job_title": payload.job_title.strip(),
        "candidate_name": payload.candidate_name.strip(),
        "candidate_email": payload.candidate_email.strip().lower(),
        "candidate_phone": payload.candidate_phone.strip(),
        "current_location": payload.current_location.strip(),
        "preferred_location": payload.preferred_location.strip(),
        "experience_years": float(payload.experience_years or 0),
        "current_company": payload.current_company.strip(),
        "current_ctc_lpa": payload.current_ctc_lpa,
        "expected_ctc_lpa": payload.expected_ctc_lpa,
        "qualification": payload.qualification.strip(),
        "earliest_joining_date": payload.earliest_joining_date,
        "notice_period_days": int(payload.notice_period_days or 30),
        "linkedin_url": payload.linkedin_url.strip(),
        "portfolio_url": payload.portfolio_url.strip(),
        "skills": [s.strip() for s in payload.skills if s and s.strip()],
        "relationship": payload.relationship.strip(),
        "notes": payload.notes.strip(),
        "referral_bonus": 25000,
        "status": "invited",
        "candidate_submitted_at": None,
        "referred_by_id": auth.user.id,
        "referred_by_name": auth.user.full_name,
        "referred_by_email": auth.user.email,
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    entry["apply_url"] = f"http://127.0.0.1:5193/referral-apply/{entry['ref_code']}"
    entry["invite_email_html"] = (
        f"<div style='font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;background:#fff'>"
        f"<div style='background:linear-gradient(135deg,#0F172A,#3730A3,#0D9488);color:#fff;padding:24px 28px'>"
        f"<div style='font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;opacity:0.9'>🎉 {entry['company_name']} · Employee Referral Invitation</div>"
        f"<h2 style='margin:8px 0 0;font-size:21px'>You’ve been referred for {entry['job_title']}!</h2>"
        f"</div><div style='padding:24px 28px;color:#1E293B;font-size:14px;line-height:1.6'>"
        f"Hi <strong>{entry['candidate_name']}</strong>,<br/><br/>"
        f"<strong>{auth.user.full_name}</strong> has referred you for the <strong>{entry['job_title']}</strong> role at <strong>{entry['company_name']}</strong>.<br/><br/>"
        f"Please complete your candidate profile and submit your application using your unique referral code <strong>{entry['ref_code']}</strong>:<br/>"
        f"<div style='margin:20px 0'><a href='{entry['apply_url']}' style='display:inline-block;padding:12px 22px;border-radius:10px;background:#4F46E5;color:#fff;text-decoration:none;font-weight:800;font-size:13px'>Complete Referral Application →</a></div>"
        f"<div style='font-size:12px;color:#64748B'>Direct link: {entry['apply_url']}</div></div></div>"
    )
    items.insert(0, entry)
    _set_json(db, _referrals_key(cid), items, "hrms", f"HRMS external candidate referrals for {cid}")

    # Queue notification to HR team members
    from app.core.deps import notify_user
    for m in db.query(CompanyMember).filter_by(company_id=cid, is_active=True).all():
        if (m.role_code or "").lower() in ("hr_manager", "recruiter", "employer_owner"):
            notify_user(
                db, m.user_id, "referral_invited",
                f"New External Referral: {entry['candidate_name']}",
                f"{auth.user.full_name} referred {entry['candidate_name']} for {entry['job_title']} ({entry['ref_code']}). Invite emailed to candidate.",
                "/referrals",
                send_email=True,
            )
    db.commit()
    return ok(entry, f"Referral {entry['ref_code']} created & invitation email sent to {entry['candidate_email']}!")


class PublicReferralSubmitIn(BaseModel):
    candidate_name: str = Field(..., min_length=2, max_length=140)
    candidate_email: str = Field(..., min_length=5, max_length=180)
    candidate_phone: str = Field(..., min_length=6, max_length=30)
    qualification: str = Field(default="", max_length=120)
    current_location: str = Field(default="", max_length=120)
    preferred_location: str = Field(default="", max_length=120)
    current_company: str = Field(default="", max_length=140)
    experience_years: float = Field(default=0, ge=0, le=50)
    current_ctc_lpa: Optional[float] = None
    expected_ctc_lpa: Optional[float] = None
    notice_period_days: int = Field(default=30, ge=0, le=180)
    earliest_joining_date: Optional[str] = None
    linkedin_url: str = Field(default="", max_length=300)
    portfolio_url: str = Field(default="", max_length=300)
    skills: list[str] = Field(default_factory=list)
    cover_note: str = Field(default="", max_length=1000)


def _find_referral_across_companies(db: Session, ref_code: str) -> tuple[Company | None, list[dict], dict | None]:
    code_up = (ref_code or "").strip().upper()
    for comp in db.query(Company).all():
        items = list(_get_json(db, _referrals_key(comp.id), []) or [])
        for r in items:
            if (r.get("ref_code") or "").upper() == code_up:
                return comp, items, r
    return None, [], None


@hrms_router.get("/public/referrals/{ref_code}")
def get_public_referral(ref_code: str, db: Session = Depends(get_db)):
    comp, _, r = _find_referral_across_companies(db, ref_code)
    if not r or not comp:
        raise AppError("Referral invitation not found or expired.", 404, "REFERRAL_NOT_FOUND")
    return ok({
        "ref_code": r["ref_code"],
        "company_name": comp.name,
        "job_title": r.get("job_title"),
        "referred_by_name": r.get("referred_by_name"),
        "status": r.get("status"),
        "candidate_submitted_at": r.get("candidate_submitted_at"),
        "candidate_name": r.get("candidate_name", ""),
        "candidate_email": r.get("candidate_email", ""),
        "candidate_phone": r.get("candidate_phone", ""),
        "qualification": r.get("qualification", ""),
        "current_location": r.get("current_location", ""),
        "preferred_location": r.get("preferred_location", ""),
        "current_company": r.get("current_company", ""),
        "experience_years": r.get("experience_years", 0),
        "current_ctc_lpa": r.get("current_ctc_lpa"),
        "expected_ctc_lpa": r.get("expected_ctc_lpa"),
        "notice_period_days": r.get("notice_period_days", 30),
        "earliest_joining_date": r.get("earliest_joining_date") or "",
        "linkedin_url": r.get("linkedin_url", ""),
        "portfolio_url": r.get("portfolio_url", ""),
        "skills": r.get("skills") or [],
    })


@hrms_router.post("/public/referrals/{ref_code}/submit")
def submit_public_referral(ref_code: str, payload: PublicReferralSubmitIn, db: Session = Depends(get_db)):
    comp, items, r = _find_referral_across_companies(db, ref_code)
    if not r or not comp:
        raise AppError("Referral invitation not found.", 404, "REFERRAL_NOT_FOUND")
    now_iso = datetime.now(timezone.utc).isoformat()
    r["candidate_name"] = payload.candidate_name.strip()
    r["candidate_email"] = payload.candidate_email.strip().lower()
    r["candidate_phone"] = payload.candidate_phone.strip()
    r["qualification"] = payload.qualification.strip()
    r["current_location"] = payload.current_location.strip()
    r["preferred_location"] = payload.preferred_location.strip()
    r["current_company"] = payload.current_company.strip()
    r["experience_years"] = float(payload.experience_years or 0)
    r["current_ctc_lpa"] = payload.current_ctc_lpa
    r["expected_ctc_lpa"] = payload.expected_ctc_lpa
    r["notice_period_days"] = int(payload.notice_period_days or 30)
    r["earliest_joining_date"] = payload.earliest_joining_date
    r["linkedin_url"] = payload.linkedin_url.strip()
    r["portfolio_url"] = payload.portfolio_url.strip()
    r["skills"] = [s.strip() for s in payload.skills if s and s.strip()]
    r["candidate_cover_note"] = payload.cover_note.strip()
    r["status"] = "candidate_submitted"
    r["candidate_submitted_at"] = now_iso
    r["updated_at"] = now_iso
    _set_json(db, _referrals_key(comp.id), items, "hrms", f"HRMS external candidate referrals for {comp.id}")

    from app.core.deps import notify_user
    if r.get("referred_by_id"):
        notify_user(
            db, r["referred_by_id"], "referral_submitted",
            f"Candidate Submitted Referral: {r['candidate_name']}",
            f"{r['candidate_name']} completed their application for {r['job_title']} ({r['ref_code']}). Sent to HR for review!",
            "/referrals",
            send_email=True,
            recipient_email=r.get("referred_by_email"),
        )
    for m in db.query(CompanyMember).filter_by(company_id=comp.id, is_active=True).all():
        if (m.role_code or "").lower() in ("hr_manager", "recruiter", "employer_owner"):
            notify_user(
                db, m.user_id, "referral_submitted",
                f"Referral Application Ready: {r['candidate_name']}",
                f"{r['candidate_name']} submitted full details for {r['job_title']} ({r['ref_code']}). Review in Referral Applications.",
                "/referrals",
                send_email=True,
            )
    db.commit()
    return ok({"ref_code": r["ref_code"], "status": r["status"], "company_name": comp.name, "job_title": r["job_title"]}, "Your referral application has been submitted! HR and your referrer have been notified.")


_REFERRAL_TO_LIFECYCLE_STATUS = {
    "candidate_submitted": "Recruitment Initiated",
    "submitted": "Recruitment Initiated",
    "screening": "Screening in Progress",
    "interviewing": "Interview Scheduled",
    "offered": "Offer Released",
    "hired": "Offer Confirmed",
    "bonus_paid": "Offer Confirmed",
    "rejected": "Rejected",
}


def _sync_referral_to_lifecycle(db: Session, company: Company, target: dict, actor_name: str, remarks: str = ""):
    mapped = _REFERRAL_TO_LIFECYCLE_STATUS.get(target.get("status", ""))
    if not mapped:
        return None
    from sqlalchemy.orm.attributes import flag_modified

    lc_key = f"lifecycle_bgv:{company.id}"
    ps_lc = db.query(PlatformSetting).filter_by(key=lc_key).first()
    if ps_lc and isinstance(ps_lc.value_json, dict):
        state = dict(ps_lc.value_json)
    else:
        state = {"requests": []}
    reqs = list(state.get("requests") or [])
    now_iso = datetime.now(timezone.utc).isoformat()
    ref_code = target.get("ref_code") or f"REF-{uuid.uuid4().hex[:6].upper()}"
    cand_email = (target.get("candidate_email") or "").strip().lower()

    existing = next(
        (
            x for x in reqs
            if x.get("recruitment_request_id") == ref_code
            or x.get("referral_id") == target.get("id")
            or (cand_email and (x.get("candidate_email") or "").strip().lower() == cand_email and x.get("job_title") == target.get("job_title"))
        ),
        None,
    )

    if existing:
        prev_status = existing.get("status") or "Recruitment Initiated"
        existing["status"] = mapped
        existing["updated_at"] = now_iso
        if not existing.get("screening"):
            existing["screening"] = {}
        existing["screening"]["current_ctc_lpa"] = target.get("current_ctc_lpa")
        existing["screening"]["expected_ctc_lpa"] = target.get("expected_ctc_lpa")
        existing["screening"]["notice_period_days"] = target.get("notice_period_days")
        hist = list(existing.get("history") or [])
        if prev_status != mapped:
            hist.append({
                "request_id": existing.get("recruitment_request_id") or ref_code,
                "previous_status": prev_status,
                "current_status": mapped,
                "updated_at": now_iso,
                "updated_by": actor_name,
                "candidate_remarks": f"Application moved to {mapped}.",
                "internal_remarks": f"[Referral Sync {ref_code}] {remarks}".strip(),
            })
        existing["history"] = hist
    else:
        existing = {
            "id": f"lcr_{uuid.uuid4().hex[:10]}",
            "application_id": None,
            "job_id": target.get("job_id"),
            "job_title": target.get("job_title") or "Referred Role",
            "candidate_profile_id": None,
            "candidate_name": target.get("candidate_name") or "Referred Candidate",
            "candidate_email": target.get("candidate_email") or "",
            "candidate_phone": target.get("candidate_phone") or "",
            "match_score": 85.0,
            "recruitment_request_id": ref_code,
            "referral_id": target.get("id"),
            "source": "employee_referral",
            "referred_by_name": target.get("referred_by_name") or "",
            "employee_id": None,
            "status": mapped,
            "history": [{
                "request_id": ref_code,
                "previous_status": "Referred",
                "current_status": mapped,
                "updated_at": now_iso,
                "updated_by": actor_name,
                "candidate_remarks": f"Referral application moved to {mapped}.",
                "internal_remarks": f"[Employee Referral by {target.get('referred_by_name') or 'Employee'}] {remarks}".strip(),
            }],
            "offer": None,
            "documents_stage": "Pending",
            "documents_locked": False,
            "documents_deadline": None,
            "documents_submitted_at": None,
            "documents": [],
            "bgv": {},
            "screening": {
                "current_company": target.get("current_company") or "",
                "experience_years": target.get("experience_years") or 0,
                "current_ctc_lpa": target.get("current_ctc_lpa"),
                "expected_ctc_lpa": target.get("expected_ctc_lpa"),
                "notice_period_days": target.get("notice_period_days") or 30,
                "linkedin_url": target.get("linkedin_url") or "",
                "skills": target.get("skills") or [],
                "saved": False,
            },
            "interviews": [],
            "hr_terms": {},
            "created_at": now_iso,
            "updated_at": now_iso,
        }
        reqs.insert(0, existing)

    state["requests"] = reqs
    if ps_lc:
        ps_lc.value_json = state
        flag_modified(ps_lc, "value_json")
    else:
        db.add(PlatformSetting(key=lc_key, category="lifecycle", value_json=state, description=f"ATS lifecycle & BGV state for {company.id}"))
    return existing


@hrms_router.post("/referrals/{ref_id}/status")
def update_external_referral_status(
    ref_id: str,
    payload: ExternalReferralStatusIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    roles = {r.lower() for r in (auth.roles or [])}
    if not (roles & {"hr_manager", "employer_owner", "employer_admin", "recruiter", "ta_director", "master_super_admin", "platform_admin"}):
        raise AppError("Only HR, Recruiters, or Admin can update referral statuses.", 403, "HR_ONLY")
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    items = list(_get_json(db, _referrals_key(cid), []) or [])
    target = next((x for x in items if x["id"] == ref_id or x["ref_code"] == ref_id), None)
    if not target:
        raise AppError("Referral not found.", 404, "NOT_FOUND")
    allowed = {"invited", "candidate_submitted", "submitted", "screening", "interviewing", "offered", "hired", "bonus_paid", "rejected"}
    if payload.status not in allowed:
        raise AppError("Invalid referral status.", 400, "INVALID_STATUS")
    target["status"] = payload.status
    target["hr_remarks"] = payload.remarks.strip()
    target["updated_by"] = auth.user.full_name
    target["updated_at"] = datetime.now(timezone.utc).isoformat()
    _set_json(db, _referrals_key(cid), items, "hrms", f"HRMS external candidate referrals for {cid}")

    lc_record = None
    if company:
        lc_record = _sync_referral_to_lifecycle(db, company, target, auth.user.full_name, payload.remarks.strip())

    db.commit()
    return ok(
        {**target, "lifecycle_request_id": lc_record.get("id") if lc_record else None, "lifecycle_status": lc_record.get("status") if lc_record else None},
        f"Referral {target['ref_code']} updated to {payload.status} and synced to Screening & Interview.",
    )


# ── Manual Employee Onboarding (Employer Creates Employee Directly) ──────────

class ManualOnboardIn(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=160)
    email: str = Field(..., min_length=5, max_length=180)
    mobile: str = Field(default="", max_length=30)
    title: str = Field(default="Software Engineer", max_length=140)
    department_name: str = Field(default="Platform Engineering", max_length=120)
    role_code: str = Field(default="employee")
    work_location: str = Field(default="Hyderabad", max_length=120)
    work_mode: str = Field(default="hybrid")
    date_of_joining: Optional[str] = None
    annual_ctc: int = Field(default=1200000, ge=0)
    employee_code: str = Field(default="", max_length=40)
    temp_password: str = Field(default="HireSphere@2026!", min_length=6, max_length=64)
    start_doc_bgv_onboarding: bool = True
    send_welcome_email: bool = True
    org_assignment_type: str = Field(default="main_org")  # main_org | client_org
    client_org_name: str = Field(default="", max_length=160)
    client_location: str = Field(default="", max_length=140)
    billing_mode: str = Field(default="internal")  # internal | billable | bench


@hrms_router.post("/employees/manual-onboard", status_code=201)
def manual_onboard_employee(
    payload: ManualOnboardIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    roles = {r.lower() for r in (auth.roles or [])}
    if not (roles & {"employer_owner", "employer_admin", "hr_manager", "master_super_admin", "platform_admin"}):
        raise AppError("Only Employer Owner, Admin, or HR Manager can manually onboard employees.", 403, "HR_ADMIN_ONLY")

    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()

    # Enforce plan-based HRMS employee limit (Starter: 20, Growth: 100, Enterprise: Unlimited)
    from app.licensing.router import get_company_employee_limit
    emp_lim = get_company_employee_limit(db, cid)
    max_emp = emp_lim["max_employees"]
    if max_emp != -1:
        active_emp_count = (
            db.query(CompanyMember)
            .filter(CompanyMember.company_id == cid, CompanyMember.status != "inactive")
            .count()
        )
        if active_emp_count >= max_emp:
            next_plan = emp_lim["next_plan"] or "Enterprise (Unlimited employees)"
            raise AppError(
                f"Employee limit reached ({active_emp_count}/{max_emp}) on your {emp_lim['plan_name']} Plan. Please upgrade to {next_plan} to onboard more employees.",
                403,
                "EMPLOYEE_LIMIT_REACHED",
            )

    email = payload.email.strip().lower()
    if db.query(User).filter_by(email=email).first():
        raise AppError(f"An account with email '{email}' already exists.", 409, "EMAIL_EXISTS")

    from app.core.security import hash_password
    from app.models import Department, Role, UserRole

    role_code = (payload.role_code or "employee").strip().lower()
    role_obj = db.query(Role).filter_by(code=role_code).first()
    if not role_obj:
        role_obj = db.query(Role).filter_by(code="employee").first()
        role_code = role_obj.code if role_obj else "employee"

    dept_obj = db.query(Department).filter_by(company_id=cid, name=payload.department_name.strip()).first()
    existing_count = db.query(CompanyMember).filter_by(company_id=cid).count()
    prefix = (company.company_code or "EMP").upper()
    emp_code = payload.employee_code.strip().upper() or f"{prefix}{existing_count + 1:06d}"

    user = User(
        email=email,
        mobile=payload.mobile.strip() or None,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.temp_password),
        user_type="employer",
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.flush()

    if role_obj:
        db.add(UserRole(user_id=user.id, role_id=role_obj.id, company_id=cid))

    cm = CompanyMember(
        company_id=cid,
        user_id=user.id,
        department_id=dept_obj.id if dept_obj else None,
        title=payload.title.strip(),
        role_code=role_code,
        is_active=True,
    )
    db.add(cm)
    db.flush()

    doj = payload.date_of_joining or date.today().isoformat()
    emp_meta = dict(_get_json(db, _emp_meta_key(cid), {}) or {})
    emp_meta[cm.id] = {
        "employee_code": emp_code,
        "date_of_joining": doj,
        "work_location": f"{payload.work_location.strip()} ({payload.work_mode.title()})",
        "employment_type": "full_time",
        "shift": "General (9:30 AM – 6:30 PM)",
        "base_salary_annual": int(payload.annual_ctc or 0),
        "onboarding_source": "manual_employer",
        "org_assignment_type": payload.org_assignment_type,
        "client_org_name": payload.client_org_name.strip() if payload.org_assignment_type == "client_org" else "",
        "client_location": payload.client_location.strip() if payload.org_assignment_type == "client_org" else "",
        "billing_mode": payload.billing_mode if payload.org_assignment_type == "client_org" else "internal",
    }
    _set_json(db, _emp_meta_key(cid), emp_meta, "hrms", f"HRMS employee metadata for {cid}")

    # Optionally seed a matching Onboarding & Docs record so HR can collect docs & initiate BGV
    req_id = None
    if payload.start_doc_bgv_onboarding:
        lc_key = f"lifecycle_bgv:{cid}"
        ps_lc = db.query(PlatformSetting).filter_by(key=lc_key).first()
        if ps_lc and isinstance(ps_lc.value_json, dict):
            state = dict(ps_lc.value_json)
            reqs = list(state.get("requests") or [])
            seq = len(reqs) + 1
            req_id = f"REQ-{prefix}-{date.today().year}-{seq:04d}"
            now_iso = datetime.now(timezone.utc).isoformat()
            reqs.insert(0, {
                "id": f"req_{uuid.uuid4().hex[:8]}",
                "recruitment_request_id": req_id,
                "candidate_name": user.full_name,
                "candidate_email": user.email,
                "job_title": payload.title.strip(),
                "status": "Offer Confirmed",
                "employee_id": emp_code,
                "documents_stage": "Documents Requested",
                "documents_locked": False,
                "documents_deadline": (date.today() + timedelta(days=7)).isoformat(),
                "documents": [],
                "history": [{
                    "request_id": req_id,
                    "previous_status": "Manual Entry",
                    "current_status": "Offer Confirmed",
                    "updated_at": now_iso,
                    "updated_by": auth.user.full_name,
                    "candidate_remarks": f"Manually onboarded with Employee ID {emp_code}. Welcome email queued.",
                    "internal_remarks": "Created via Manual Employee Onboarding drawer.",
                }],
                "created_at": now_iso,
                "updated_at": now_iso,
                "initiated_by": auth.user.full_name,
            })
            state["requests"] = reqs
            ps_lc.value_json = state
            from sqlalchemy.orm.attributes import flag_modified
            flag_modified(ps_lc, "value_json")

    if payload.send_welcome_email:
        from app.core.deps import notify_user
        notify_user(
            db, user.id, "manual_onboard_welcome",
            f"Welcome to {company.name}! Employee ID: {emp_code}",
            f"Your Employee HRMS account is live at http://127.0.0.1:5196/c/{company.slug}. Email: {user.email} · Temp Password: {payload.temp_password}",
            "/me",
            send_email=True,
            recipient_email=user.email,
        )

    db.commit()
    return ok({
        "user_id": user.id,
        "member_id": cm.id,
        "employee_code": emp_code,
        "full_name": user.full_name,
        "email": user.email,
        "temp_password": payload.temp_password,
        "role_code": role_code,
        "department_name": payload.department_name,
        "recruitment_request_id": req_id,
        "org_assignment_type": payload.org_assignment_type,
        "client_org_name": payload.client_org_name.strip() if payload.org_assignment_type == "client_org" else "",
        "hrms_url": f"http://127.0.0.1:5196/c/{company.slug}",
    }, f"Employee {user.full_name} ({emp_code}) onboarded successfully!")


# ─────────────────────────────────────────────────────────────────────────────
# Employee Exit Formalities & Offboarding (HRMS + ATS)
# ─────────────────────────────────────────────────────────────────────────────

def _exits_key(cid: str) -> str:
    return f"hrms_exit_requests:{cid}"


def _exit_roles_can_manage(roles: set[str]) -> bool:
    return bool(roles & {
        "employer_owner", "employer_admin", "hr_manager",
        "ta_director", "finance_executive", "it_executive", "admin_executive",
        "master_super_admin", "platform_admin",
    })


_CLEARANCE_ORDER = ["clr_mgr", "clr_it", "clr_adm", "clr_hr", "clr_fin", "clr_client"]


def _default_clearance_checklist(org_assignment_type: str = "main_org", client_org_name: str = "") -> list[dict]:
    items = [
        {"id": "clr_mgr", "department": "Manager / KT", "task": "Complete knowledge transfer, code/doc handover & active task transition", "status": "pending", "remark": "", "updated_by": "", "updated_at": ""},
        {"id": "clr_it", "department": "IT & Assets", "task": "Return laptop, charger, peripherals & revoke SSO / email / Git access", "status": "pending", "remark": "", "updated_by": "", "updated_at": ""},
        {"id": "clr_adm", "department": "Admin & Facilities", "task": "Collect ID card, access badge, locker keys & parking pass", "status": "pending", "remark": "", "updated_by": "", "updated_at": ""},
        {"id": "clr_hr", "department": "HR & Exit Interview", "task": "Conduct exit interview, NDA reminder & generate relieving letter", "status": "pending", "remark": "", "updated_by": "", "updated_at": ""},
        {"id": "clr_fin", "department": "Finance & FnF", "task": "Clear expense claims, notice recovery, leave encashment & FnF settlement", "status": "pending", "remark": "", "updated_by": "", "updated_at": ""},
    ]
    if org_assignment_type == "client_org":
        label = f" ({client_org_name})" if client_org_name else ""
        items.append({
            "id": "clr_client",
            "department": f"Client Offboarding{label}",
            "task": "Revoke client VPN/repo access, submit final client timesheet & confirm handover",
            "status": "pending",
            "remark": "",
            "updated_by": "",
            "updated_at": "",
        })
    return items


def _sort_clearance_items(checklist: list[dict]) -> list[dict]:
    def _rank(item: dict) -> int:
        cid_item = item.get("id") or ""
        return _CLEARANCE_ORDER.index(cid_item) if cid_item in _CLEARANCE_ORDER else 99
    return sorted([dict(c) for c in checklist], key=_rank)


def _find_clearance_recipient(db: Session, company: Optional[Company], rec: dict, item_id: str) -> tuple[Optional[str], Optional[str]]:
    if not company:
        return (None, None)
    emps = _build_employees(db, company)
    if item_id == "clr_mgr":
        mgr_uid = rec.get("reporting_manager_user_id")
        mgr = next((e for e in emps if e.get("user_id") == mgr_uid), None)
        if mgr:
            return (mgr["user_id"], mgr.get("email"))
    elif item_id == "clr_fin":
        fin = next((e for e in emps if e.get("role_code") == "finance_executive"), None)
        if fin:
            return (fin["user_id"], fin.get("email"))
    elif item_id == "clr_hr":
        hr = next((e for e in emps if e.get("role_code") == "hr_manager"), None)
        if hr:
            return (hr["user_id"], hr.get("email"))
    elif item_id == "clr_it":
        it = next((e for e in emps if e.get("role_code") == "it_executive"), None) or next(
            (e for e in emps if "it" in (e.get("department_name") or "").lower() or "devops" in (e.get("title") or "").lower()), None
        )
        if it:
            return (it["user_id"], it.get("email"))
    elif item_id == "clr_adm":
        adm = next((e for e in emps if e.get("role_code") == "admin_executive"), None) or next(
            (e for e in emps if e.get("role_code") in ("employer_admin", "employer_owner")), None
        )
        if adm:
            return (adm["user_id"], adm.get("email"))
    fallback = next((e for e in emps if e.get("role_code") in ("hr_manager", "employer_admin", "employer_owner")), None)
    return (fallback["user_id"], fallback.get("email")) if fallback else (None, None)


def _persist_exits(db: Session, cid: str, items: list[dict]):
    from sqlalchemy.orm.attributes import flag_modified
    key = _exits_key(cid)
    ps = db.query(PlatformSetting).filter_by(key=key).first()
    if ps:
        ps.value_json = items
        flag_modified(ps, "value_json")
    else:
        db.add(PlatformSetting(
            key=key,
            category="hrms",
            value_json=items,
            description=f"Employee exit formalities & offboarding records for {cid}",
        ))


def _exit_summary(items: list[dict]) -> dict:
    return {
        "total": len(items),
        "pending_manager_approval": sum(1 for x in items if x.get("status") == "pending_manager_approval"),
        "pending_hr_review": sum(1 for x in items if x.get("status") == "pending_hr_review"),
        "initiated": sum(1 for x in items if x.get("status") == "initiated"),
        "notice_period": sum(1 for x in items if x.get("status") == "notice_period"),
        "clearance_in_progress": sum(1 for x in items if x.get("status") == "clearance_in_progress"),
        "fnf_pending": sum(1 for x in items if x.get("status") == "fnf_pending"),
        "completed": sum(1 for x in items if x.get("status") == "completed"),
        "manager_rejected": sum(1 for x in items if x.get("status") == "manager_rejected"),
        "withdrawn": sum(1 for x in items if x.get("status") == "withdrawn"),
    }


def _enrich_exit(item: dict) -> dict:
    raw_list = _sort_clearance_items(item.get("clearance_checklist") or [])
    mgr_gate_open = item.get("status") not in ("pending_manager_approval", "manager_rejected", "withdrawn")
    checklist = []
    prev_done = True
    current_clearance_dept = ""
    for order_idx, c in enumerate(raw_list, start=1):
        c_copy = dict(c)
        c_copy["step_order"] = order_idx
        is_done = c_copy.get("status") in ("cleared", "not_applicable")
        c_copy["unlocked"] = bool(mgr_gate_open and (prev_done or is_done))
        if mgr_gate_open and prev_done and not is_done and not current_clearance_dept:
            current_clearance_dept = c_copy.get("department") or ""
        if not is_done:
            prev_done = False
        checklist.append(c_copy)

    total_clr = len(checklist)
    done_clr = sum(1 for c in checklist if c.get("status") in ("cleared", "not_applicable"))
    out = dict(item)
    out["clearance_checklist"] = checklist
    out["clearance_done"] = done_clr
    out["clearance_total"] = total_clr
    out["clearance_pct"] = round((done_clr / total_clr) * 100) if total_clr else 0
    out["current_clearance_dept"] = current_clearance_dept
    return out


class ExitCreateIn(BaseModel):
    employee_user_id: Optional[str] = None
    exit_type: str = Field(default="Resignation", max_length=60)
    resignation_date: Optional[str] = None
    last_working_day: Optional[str] = None
    notice_period_days: int = Field(default=60, ge=0, le=180)
    notice_waived: bool = False
    reason_category: str = Field(default="Better Opportunity", max_length=80)
    reason_details: str = Field(default="", max_length=1500)
    handover_to_name: str = Field(default="", max_length=140)
    exit_interview_notes: str = Field(default="", max_length=2000)


class ExitUpdateIn(BaseModel):
    status: Optional[str] = None
    last_working_day: Optional[str] = None
    notice_period_days: Optional[int] = Field(default=None, ge=0, le=180)
    notice_waived: Optional[bool] = None
    handover_to_name: Optional[str] = None
    handover_notes: Optional[str] = None
    exit_interview_notes: Optional[str] = None
    fnf_status: Optional[str] = None
    fnf_amount_inr: Optional[int] = None
    relieving_letter_issued: Optional[bool] = None
    hr_remarks: Optional[str] = None


class ExitClearanceIn(BaseModel):
    item_id: str
    status: str = Field(..., pattern="^(pending|requested|cleared|hold|not_applicable)$")
    remark: str = Field(default="", max_length=500)


class ExitManagerDecisionIn(BaseModel):
    decision: str = Field(..., pattern="^(approve|reject)$")
    remark: str = Field(default="", max_length=1000)


@hrms_router.get("/exits")
def list_exit_requests(
    status: Optional[str] = None,
    q: Optional[str] = None,
    scope: Optional[str] = None,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    roles = {r.lower() for r in (auth.roles or [])}
    can_manage = _exit_roles_can_manage(roles)

    raw_items = list(_get_json(db, _exits_key(cid), []) or [])
    items = [_enrich_exit(x) for x in raw_items]

    employees = _build_employees(db, company) if company else []
    me_emp = next((e for e in employees if e["user_id"] == auth.user.id), None)
    my_member_id = me_emp.get("member_id") if me_emp else None

    # Exits where logged-in user is the assigned reporting manager (for Manager Approvals queue)
    manager_approvals = [
        x for x in items
        if x.get("reporting_manager_user_id") == auth.user.id
        or (my_member_id and x.get("reporting_manager_member_id") == my_member_id)
    ]

    # Employees only see their own exit record unless HR/Owner/Admin/Finance
    if scope == "manager":
        visible = list(manager_approvals)
    elif not can_manage or scope == "mine":
        visible = [x for x in items if x.get("employee_user_id") == auth.user.id]
    else:
        # HR/ATS default queue excludes unapproved employee resignations unless explicitly filtered
        if status and status.lower() == "pending_manager_approval":
            visible = [x for x in items if x.get("status") == "pending_manager_approval"]
        elif status and status.lower() == "manager_rejected":
            visible = [x for x in items if x.get("status") == "manager_rejected"]
        elif status and status.lower() != "all":
            visible = [x for x in items if (x.get("status") or "").lower() == status.lower()]
        else:
            visible = [
                x for x in items
                if x.get("status") not in ("pending_manager_approval", "manager_rejected")
                or x.get("manager_approved") is True
            ]

    if scope in ("mine", "manager") and status and status.lower() != "all":
        visible = [x for x in visible if (x.get("status") or "").lower() == status.lower()]
    if q and q.strip():
        needle = q.strip().lower()
        visible = [
            x for x in visible
            if needle in " ".join([
                x.get("exit_code", ""),
                x.get("employee_name", ""),
                x.get("employee_code", ""),
                x.get("employee_email", ""),
                x.get("department_name", ""),
                x.get("exit_type", ""),
                x.get("client_org_name", ""),
                x.get("reason_category", ""),
            ]).lower()
        ]

    my_mgr_id = me_emp.get("reporting_manager_id") if me_emp else None
    my_dept = (me_emp.get("department_name") or "").strip().lower() if me_emp else ""

    colleagues = []
    for e in employees:
        if not e.get("is_active", True) or e["user_id"] == auth.user.id:
            continue
        is_mgr = bool(my_mgr_id and (e.get("member_id") == my_mgr_id or e.get("user_id") == my_mgr_id))
        is_direct_report = bool(my_member_id and e.get("reporting_manager_id") in (my_member_id, auth.user.id))
        is_same_dept = bool(my_dept and (e.get("department_name") or "").strip().lower() == my_dept)
        if is_mgr:
            relation = "reporting_manager"
        elif is_direct_report or is_same_dept:
            relation = "team_member"
        else:
            relation = "other"
        colleagues.append({
            "user_id": e["user_id"],
            "member_id": e["member_id"],
            "employee_code": e["employee_code"],
            "full_name": e["full_name"],
            "department_name": e["department_name"],
            "title": e["title"],
            "reporting_manager_id": e.get("reporting_manager_id"),
            "relation": relation,
        })

    # Sort: Reporting Manager first, then Team Members, then Others
    order = {"reporting_manager": 0, "team_member": 1, "other": 2}
    colleagues.sort(key=lambda c: (order.get(c["relation"], 9), c["full_name"].lower()))

    # Overall counts for HR including pending_manager_approval badge
    all_summary = _exit_summary(items)

    return ok({
        "items": visible,
        "summary": all_summary if can_manage else _exit_summary(visible),
        "can_manage": can_manage,
        "is_manager": len(manager_approvals) > 0 or bool(roles & {"hiring_manager", "ta_director", "employer_admin", "employer_owner", "hr_manager"}),
        "manager_pending_count": sum(1 for x in manager_approvals if x.get("status") == "pending_manager_approval"),
        "colleagues": colleagues,
        "employees": [
            {
                "user_id": e["user_id"],
                "member_id": e["member_id"],
                "employee_code": e["employee_code"],
                "full_name": e["full_name"],
                "email": e["email"],
                "department_name": e["department_name"],
                "title": e["title"],
                "reporting_manager_id": e.get("reporting_manager_id"),
                "org_assignment_type": e.get("org_assignment_type", "main_org"),
                "client_org_name": e.get("client_org_name", ""),
                "is_active": e.get("is_active", True),
            }
            for e in (employees if can_manage else [])
        ],
    })


@hrms_router.post("/exits", status_code=201)
def create_exit_request(
    payload: ExitCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    if not company:
        raise AppError("Company not found.", 404, "COMPANY_NOT_FOUND")
    roles = {r.lower() for r in (auth.roles or [])}
    can_manage = _exit_roles_can_manage(roles)

    target_user_id = payload.employee_user_id or auth.user.id
    if target_user_id != auth.user.id and not can_manage:
        raise AppError("Only HR, Admin, or Owner can initiate exit formalities for another employee.", 403, "HR_ADMIN_ONLY")

    if not payload.reason_details or len(payload.reason_details.strip()) < 30:
        raise AppError("Please provide detailed Reason Details & Message to HR (minimum 30 characters).", 400, "REASON_TOO_SHORT")

    employees = _build_employees(db, company)
    emp = next((e for e in employees if e["user_id"] == target_user_id), None)
    if not emp:
        raise AppError("Employee not found in this organization.", 404, "EMPLOYEE_NOT_FOUND")

    items = list(_get_json(db, _exits_key(cid), []) or [])
    active_dup = next(
        (x for x in items if x.get("employee_user_id") == target_user_id and x.get("status") not in ("completed", "withdrawn")),
        None,
    )
    if active_dup:
        raise AppError(f"An active exit request ({active_dup.get('exit_code')}) already exists for {emp['full_name']}.", 409, "EXIT_EXISTS")

    res_date = payload.resignation_date or date.today().isoformat()
    try:
        base_dt = date.fromisoformat(res_date[:10])
    except Exception:
        base_dt = date.today()
        res_date = base_dt.isoformat()
    lwd = payload.last_working_day or (
        base_dt.isoformat() if payload.notice_waived else (base_dt + timedelta(days=payload.notice_period_days)).isoformat()
    )

    prefix = (company.company_code or "EXT").upper()[:4]
    exit_code = f"EXT-{prefix}-{date.today().year}-{len(items) + 1:03d}"
    now_iso = datetime.now(timezone.utc).isoformat()

    # Resolve employee's Reporting Manager for 2-stage approval (Employee -> Manager -> HR)
    mgr_id = emp.get("reporting_manager_id")
    mgr_emp = next(
        (e for e in employees if mgr_id and (e["member_id"] == mgr_id or e["user_id"] == mgr_id)),
        None,
    )
    # If HR/Owner initiates directly, manager stage is bypassed; employee self-service goes to Manager first
    is_hr_initiated = can_manage and target_user_id != auth.user.id
    if is_hr_initiated or not mgr_emp:
        initial_status = "notice_period" if is_hr_initiated else "pending_hr_review"
        mgr_approved = is_hr_initiated
        mgr_approval_status = "approved" if is_hr_initiated else "not_assigned"
    else:
        initial_status = "pending_manager_approval"
        mgr_approved = False
        mgr_approval_status = "pending"

    org_type = emp.get("org_assignment_type") or "main_org"
    client_name = emp.get("client_org_name") or ""

    record = {
        "id": f"exit_{uuid.uuid4().hex[:8]}",
        "exit_code": exit_code,
        "employee_user_id": emp["user_id"],
        "member_id": emp["member_id"],
        "employee_code": emp["employee_code"],
        "employee_name": emp["full_name"],
        "employee_email": emp["email"],
        "department_name": emp["department_name"],
        "title": emp["title"],
        "org_assignment_type": org_type,
        "client_org_name": client_name,
        "exit_type": payload.exit_type.strip() or "Resignation",
        "status": initial_status,
        "resignation_date": res_date,
        "last_working_day": lwd,
        "notice_period_days": int(payload.notice_period_days),
        "notice_waived": bool(payload.notice_waived),
        "reason_category": payload.reason_category.strip() or "Other",
        "reason_details": payload.reason_details.strip(),
        "handover_to_name": payload.handover_to_name.strip(),
        "handover_notes": "",
        "exit_interview_notes": payload.exit_interview_notes.strip(),
        "hr_remarks": "",
        "reporting_manager_user_id": mgr_emp["user_id"] if mgr_emp else None,
        "reporting_manager_member_id": mgr_emp["member_id"] if mgr_emp else None,
        "reporting_manager_name": mgr_emp["full_name"] if mgr_emp else "",
        "reporting_manager_email": mgr_emp["email"] if mgr_emp else "",
        "manager_approved": mgr_approved,
        "manager_approval_status": mgr_approval_status,
        "manager_remark": "",
        "manager_decided_at": now_iso if is_hr_initiated else None,
        "manager_decided_by": auth.user.full_name if is_hr_initiated else "",
        "fnf_status": "pending",
        "fnf_amount_inr": None,
        "relieving_letter_issued": False,
        "clearance_checklist": _default_clearance_checklist(org_type, client_name),
        "initiated_by": auth.user.full_name,
        "initiated_by_id": auth.user.id,
        "created_at": now_iso,
        "updated_at": now_iso,
        "completed_at": None,
        "history": [{
            "action": "Resignation Submitted — Sent to Manager" if initial_status == "pending_manager_approval" else "Exit Initiated",
            "by": auth.user.full_name,
            "at": now_iso,
            "note": f"{payload.exit_type} · LWD {lwd} · {payload.reason_category}" + (f" · Awaiting {mgr_emp['full_name']}" if initial_status == "pending_manager_approval" and mgr_emp else ""),
        }],
    }
    items.insert(0, record)
    _persist_exits(db, cid, items)

    from app.core.deps import notify_user
    if initial_status == "pending_manager_approval" and mgr_emp:
        notify_user(
            db,
            mgr_emp["user_id"],
            "hrms_exit_manager_review",
            f"Action Required: Resignation from {emp['full_name']} ({exit_code})",
            f"{emp['full_name']} submitted a resignation ({payload.exit_type}, LWD: {lwd}). Approve to route it to HR.",
            "/exits",
            send_email=True,
            recipient_email=mgr_emp.get("email"),
        )

    log_audit(db, "hrms.exit.created", "exit_request", record["id"], auth=auth, company_id=cid, new_value={"exit_code": exit_code, "employee": emp["employee_code"], "status": initial_status})
    db.commit()
    msg = (
        f"Resignation {exit_code} submitted and routed to your Reporting Manager ({mgr_emp['full_name']}) for approval."
        if initial_status == "pending_manager_approval" and mgr_emp
        else f"Exit formalities {exit_code} initiated for {emp['full_name']}."
    )
    return ok(_enrich_exit(record), msg)


@hrms_router.post("/exits/{exit_id}/manager-decision")
def exit_manager_decision(
    exit_id: str,
    payload: ExitManagerDecisionIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    roles = {r.lower() for r in (auth.roles or [])}
    can_manage = _exit_roles_can_manage(roles)

    items = list(_get_json(db, _exits_key(cid), []) or [])
    idx = next((i for i, x in enumerate(items) if x.get("id") == exit_id), -1)
    if idx < 0:
        raise AppError("Exit request not found.", 404, "EXIT_NOT_FOUND")
    rec = dict(items[idx])

    is_assigned_mgr = rec.get("reporting_manager_user_id") == auth.user.id
    if not is_assigned_mgr and not can_manage:
        raise AppError("Only the assigned Reporting Manager or HR/Owner can approve this resignation.", 403, "MANAGER_ONLY")
    if rec.get("status") != "pending_manager_approval":
        raise AppError("This resignation is not awaiting manager approval.", 400, "INVALID_STAGE")

    now_iso = datetime.now(timezone.utc).isoformat()
    hist = list(rec.get("history") or [])

    from app.core.deps import notify_user
    if payload.decision == "approve":
        rec["status"] = "pending_hr_review"
        rec["manager_approved"] = True
        rec["manager_approval_status"] = "approved"
        rec["manager_remark"] = payload.remark.strip()
        rec["manager_decided_at"] = now_iso
        rec["manager_decided_by"] = auth.user.full_name
        # Auto-sort and unlock Step 1 (Manager / KT) clearance for sequential team routing
        cl = _sort_clearance_items(rec.get("clearance_checklist") or _default_clearance_checklist(rec.get("org_assignment_type", "main_org"), rec.get("client_org_name", "")))
        if cl and cl[0].get("status") == "pending":
            cl[0]["status"] = "requested"
            cl[0]["remark"] = "Auto-requested after Manager approval"
        rec["clearance_checklist"] = cl
        hist.insert(0, {
            "action": "Manager Approved — Routed to HR & Step 1 (Manager / KT) Requested",
            "by": auth.user.full_name,
            "at": now_iso,
            "note": payload.remark.strip() or "Approved and forwarded to HR Exit Formalities queue.",
        })
        if rec.get("employee_user_id"):
            notify_user(
                db,
                rec["employee_user_id"],
                "hrms_exit_mgr_approved",
                f"Resignation Approved by Manager — {rec.get('exit_code')}",
                f"{auth.user.full_name} approved your resignation. It has now been routed to HR for offboarding formalities.",
                "/exits",
                send_email=True,
                recipient_email=rec.get("employee_email"),
            )
        msg = f"Resignation {rec.get('exit_code')} approved and routed to HR!"
    else:
        rec["status"] = "manager_rejected"
        rec["manager_approved"] = False
        rec["manager_approval_status"] = "rejected"
        rec["manager_remark"] = payload.remark.strip()
        rec["manager_decided_at"] = now_iso
        rec["manager_decided_by"] = auth.user.full_name
        hist.insert(0, {
            "action": "Manager Rejected Resignation",
            "by": auth.user.full_name,
            "at": now_iso,
            "note": payload.remark.strip() or "Returned to employee.",
        })
        if rec.get("employee_user_id"):
            notify_user(
                db,
                rec["employee_user_id"],
                "hrms_exit_mgr_rejected",
                f"Resignation Returned by Manager — {rec.get('exit_code')}",
                f"{auth.user.full_name} did not approve your resignation request. Remark: {payload.remark.strip() or 'Please discuss directly.'}",
                "/exits",
                send_email=True,
                recipient_email=rec.get("employee_email"),
            )
        msg = f"Resignation {rec.get('exit_code')} rejected and returned to employee."

    rec["updated_at"] = now_iso
    rec["history"] = hist[:40]
    items[idx] = rec
    _persist_exits(db, cid, items)
    log_audit(db, f"hrms.exit.manager_{payload.decision}", "exit_request", rec["id"], auth=auth, company_id=cid, new_value={"exit_code": rec.get("exit_code")})
    db.commit()
    return ok(_enrich_exit(rec), msg)


@hrms_router.patch("/exits/{exit_id}")
def update_exit_request(
    exit_id: str,
    payload: ExitUpdateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    roles = {r.lower() for r in (auth.roles or [])}
    can_manage = _exit_roles_can_manage(roles)

    items = list(_get_json(db, _exits_key(cid), []) or [])
    idx = next((i for i, x in enumerate(items) if x.get("id") == exit_id), -1)
    if idx < 0:
        raise AppError("Exit request not found.", 404, "EXIT_NOT_FOUND")
    rec = dict(items[idx])

    is_owner_emp = rec.get("employee_user_id") == auth.user.id
    if not can_manage and not is_owner_emp:
        raise AppError("Not authorized to update this exit request.", 403, "FORBIDDEN")

    now_iso = datetime.now(timezone.utc).isoformat()
    changes = []

    if is_owner_emp and not can_manage:
        if payload.handover_notes is not None:
            rec["handover_notes"] = payload.handover_notes.strip()
            changes.append("Handover notes updated")
        if payload.exit_interview_notes is not None:
            rec["exit_interview_notes"] = payload.exit_interview_notes.strip()
            changes.append("Exit feedback updated")
        if payload.status == "withdrawn" and rec.get("status") in ("pending_manager_approval", "pending_hr_review", "initiated", "notice_period"):
            rec["status"] = "withdrawn"
            changes.append("Resignation withdrawn by employee")
    else:
        if payload.status and payload.status != rec.get("status"):
            valid_statuses = {"pending_manager_approval", "manager_rejected", "pending_hr_review", "initiated", "notice_period", "clearance_in_progress", "fnf_pending", "completed", "withdrawn"}
            if payload.status not in valid_statuses:
                raise AppError("Invalid exit status.", 400, "INVALID_STATUS")
            rec["status"] = payload.status
            changes.append(f"Status → {payload.status.replace('_', ' ').title()}")
        if payload.last_working_day is not None:
            rec["last_working_day"] = payload.last_working_day
            changes.append(f"LWD → {payload.last_working_day}")
        if payload.notice_period_days is not None:
            rec["notice_period_days"] = int(payload.notice_period_days)
        if payload.notice_waived is not None:
            rec["notice_waived"] = bool(payload.notice_waived)
        if payload.handover_to_name is not None:
            rec["handover_to_name"] = payload.handover_to_name.strip()
        if payload.handover_notes is not None:
            rec["handover_notes"] = payload.handover_notes.strip()
        if payload.exit_interview_notes is not None:
            rec["exit_interview_notes"] = payload.exit_interview_notes.strip()
        if payload.hr_remarks is not None:
            rec["hr_remarks"] = payload.hr_remarks.strip()
        if payload.fnf_status is not None:
            rec["fnf_status"] = payload.fnf_status
            changes.append(f"FnF → {payload.fnf_status}")
        if payload.fnf_amount_inr is not None:
            rec["fnf_amount_inr"] = int(payload.fnf_amount_inr)
        if payload.relieving_letter_issued is not None:
            rec["relieving_letter_issued"] = bool(payload.relieving_letter_issued)
            if payload.relieving_letter_issued:
                changes.append("Relieving letter issued")

    rec["updated_at"] = now_iso
    hist = list(rec.get("history") or [])
    if changes:
        hist.insert(0, {"action": "; ".join(changes), "by": auth.user.full_name, "at": now_iso, "note": ""})
    rec["history"] = hist[:40]
    items[idx] = rec
    _persist_exits(db, cid, items)
    db.commit()
    return ok(_enrich_exit(rec), "Exit formalities updated.")


@hrms_router.post("/exits/{exit_id}/clearance")
def update_exit_clearance(
    exit_id: str,
    payload: ExitClearanceIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    roles = {r.lower() for r in (auth.roles or [])}

    items = list(_get_json(db, _exits_key(cid), []) or [])
    idx = next((i for i, x in enumerate(items) if x.get("id") == exit_id), -1)
    if idx < 0:
        raise AppError("Exit request not found.", 404, "EXIT_NOT_FOUND")
    rec = dict(items[idx])

    is_assigned_mgr = rec.get("reporting_manager_user_id") == auth.user.id
    if not _exit_roles_can_manage(roles) and not is_assigned_mgr:
        raise AppError("Only authorized department teams or the assigned Reporting Manager can update clearances.", 403, "HR_ADMIN_ONLY")

    # Enforce strict respective-team ownership (HR portal is view-only for non-HR steps)
    is_super = bool(roles & {"master_super_admin", "platform_admin"})
    is_hr_team = bool(roles & {"hr_manager", "employer_owner", "employer_admin", "ta_director"})
    is_it_team = "it_executive" in roles
    is_adm_team = "admin_executive" in roles
    is_fin_team = "finance_executive" in roles

    if not is_super:
        if payload.item_id == "clr_mgr" and not is_assigned_mgr:
            raise AppError("Step #1 (Manager / KT) can only be approved by the assigned Reporting Manager in HRMS.", 403, "DEPT_SCOPE_ONLY")
        if payload.item_id == "clr_it" and not is_it_team:
            raise AppError("Step #2 (IT & Assets) can only be approved from the IT & Assets Portal.", 403, "DEPT_SCOPE_ONLY")
        if payload.item_id == "clr_adm" and not is_adm_team:
            raise AppError("Step #3 (Admin & Facilities) can only be approved from the Admin & Facilities Portal.", 403, "DEPT_SCOPE_ONLY")
        if payload.item_id == "clr_hr" and not is_hr_team:
            raise AppError("Step #4 (HR & Exit Interview) can only be approved by HR.", 403, "DEPT_SCOPE_ONLY")
        if payload.item_id == "clr_fin" and not is_fin_team:
            raise AppError("Step #5 (Finance & FnF) can only be approved from the Finance & Payroll Portal.", 403, "DEPT_SCOPE_ONLY")
    if rec.get("status") == "pending_manager_approval":
        raise AppError("Manager approval is required before HR can process department clearances.", 400, "MANAGER_APPROVAL_REQUIRED")
    if rec.get("status") == "manager_rejected":
        raise AppError("This resignation was rejected by the Reporting Manager.", 400, "MANAGER_REJECTED")
    checklist = _sort_clearance_items(rec.get("clearance_checklist") or [])
    now_iso = datetime.now(timezone.utc).isoformat()
    match_idx = next((i for i, c in enumerate(checklist) if c.get("id") == payload.item_id), -1)
    if match_idx < 0:
        raise AppError("Clearance item not found.", 404, "CLEARANCE_NOT_FOUND")

    # Enforce strict sequential approval order (1 -> 2 -> 3 -> 4 -> 5 -> 6)
    for prev_i in range(match_idx):
        prev_c = checklist[prev_i]
        if prev_c.get("status") not in ("cleared", "not_applicable"):
            raise AppError(
                f"Complete Step {prev_i + 1} ({prev_c.get('department')}) before updating {checklist[match_idx].get('department')}.",
                400,
                "CLEARANCE_SEQUENCE_LOCKED",
            )

    matched = checklist[match_idx]
    matched["status"] = payload.status
    matched["remark"] = payload.remark.strip()
    matched["updated_by"] = auth.user.full_name
    matched["updated_at"] = now_iso

    # Automatically unlock and notify the next department in sequence once current step is cleared
    next_team_notified = ""
    if payload.status in ("cleared", "not_applicable") and match_idx + 1 < len(checklist):
        nxt = checklist[match_idx + 1]
        if nxt.get("status") == "pending":
            nxt["status"] = "requested"
            nxt["remark"] = f"Auto-routed after {matched.get('department')} cleared"
            next_team_notified = nxt.get("department") or ""
            company = db.query(Company).filter_by(id=cid).first()
            rec_uid, rec_email = _find_clearance_recipient(db, company, rec, nxt.get("id", ""))
            if rec_uid:
                from app.core.deps import notify_user
                notify_user(
                    db,
                    rec_uid,
                    "hrms_exit_clearance_requested",
                    f"Exit Clearance Required: {nxt.get('department')} — {rec.get('exit_code')}",
                    f"{matched.get('department')} cleared {rec.get('employee_name')}. Please complete Step {match_idx + 2} ({nxt.get('department')}) clearance.",
                    "/exits",
                    send_email=True,
                    recipient_email=rec_email,
                )

    rec["clearance_checklist"] = checklist
    all_cleared = all(c.get("status") in ("cleared", "not_applicable") for c in checklist)
    if rec.get("status") in ("pending_hr_review", "initiated", "notice_period"):
        rec["status"] = "clearance_in_progress"
    if all_cleared and rec.get("status") == "clearance_in_progress":
        rec["status"] = "fnf_pending"
    rec["updated_at"] = now_iso
    hist = list(rec.get("history") or [])
    hist.insert(0, {
        "action": f"Clearance #{match_idx + 1}: {matched['department']} → {payload.status.replace('_', ' ').title()}",
        "by": auth.user.full_name,
        "at": now_iso,
        "note": (payload.remark.strip() + (f" · Auto-routed to {next_team_notified}" if next_team_notified else "")).strip(" ·"),
    })
    rec["history"] = hist[:40]
    items[idx] = rec
    _persist_exits(db, cid, items)
    db.commit()
    return ok(
        _enrich_exit(rec),
        f"{matched['department']} marked {payload.status.replace('_', ' ')}" + (f" · Request routed to {next_team_notified}!" if next_team_notified else "."),
    )


@hrms_router.post("/exits/{exit_id}/complete")
def complete_exit_request(
    exit_id: str,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    roles = {r.lower() for r in (auth.roles or [])}
    if not _exit_roles_can_manage(roles):
        raise AppError("Only HR, Admin, or Owner can complete an employee exit.", 403, "HR_ADMIN_ONLY")

    items = list(_get_json(db, _exits_key(cid), []) or [])
    idx = next((i for i, x in enumerate(items) if x.get("id") == exit_id), -1)
    if idx < 0:
        raise AppError("Exit request not found.", 404, "EXIT_NOT_FOUND")
    rec = dict(items[idx])
    if rec.get("status") == "pending_manager_approval":
        raise AppError("Manager approval is required before completing this exit.", 400, "MANAGER_APPROVAL_REQUIRED")
    if rec.get("status") == "manager_rejected":
        raise AppError("This resignation was rejected by the Reporting Manager.", 400, "MANAGER_REJECTED")
    checklist = _sort_clearance_items(rec.get("clearance_checklist") or [])
    incomplete = [c.get("department") for c in checklist if c.get("status") not in ("cleared", "not_applicable")]
    if incomplete:
        raise AppError(
            f"All department clearance stages must be approved before completing exit. Pending: {', '.join(incomplete)}.",
            400,
            "CLEARANCES_INCOMPLETE",
        )
    now_iso = datetime.now(timezone.utc).isoformat()
    rec["status"] = "completed"
    rec["fnf_status"] = "settled"
    rec["relieving_letter_issued"] = True
    rec["completed_at"] = now_iso
    rec["updated_at"] = now_iso
    hist = list(rec.get("history") or [])
    hist.insert(0, {
        "action": "Exit Completed & Relieving Letter Issued",
        "by": auth.user.full_name,
        "at": now_iso,
        "note": f"Final working day: {rec.get('last_working_day')}",
    })
    rec["history"] = hist[:40]
    items[idx] = rec
    _persist_exits(db, cid, items)

    # Mark employee metadata with exit_date & employment_status
    emp_meta = dict(_get_json(db, _emp_meta_key(cid), {}) or {})
    mid = rec.get("member_id")
    if mid:
        m_meta = dict(emp_meta.get(mid) or {})
        m_meta["employment_status"] = "exited"
        m_meta["exit_date"] = rec.get("last_working_day") or date.today().isoformat()
        emp_meta[mid] = m_meta
        from sqlalchemy.orm.attributes import flag_modified
        ps_emp = db.query(PlatformSetting).filter_by(key=_emp_meta_key(cid)).first()
        if ps_emp:
            ps_emp.value_json = emp_meta
            flag_modified(ps_emp, "value_json")
        else:
            db.add(PlatformSetting(key=_emp_meta_key(cid), category="hrms", value_json=emp_meta, description=f"HRMS employee metadata for {cid}"))

    # Notify employee
    from app.core.deps import notify_user
    if rec.get("employee_user_id"):
        notify_user(
            db,
            rec["employee_user_id"],
            "hrms_exit_completed",
            f"Exit Formalities Completed — {rec.get('exit_code')}",
            f"All clearances and FnF settlement are complete. Your Relieving & Experience Letter is now ready.",
            "/exits",
            send_email=True,
            recipient_email=rec.get("employee_email"),
        )

    db.commit()
    return ok(_enrich_exit(rec), f"Exit completed for {rec.get('employee_name')} and relieving letter issued.")

