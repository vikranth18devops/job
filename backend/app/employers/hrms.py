"""Human Resource Management System (HRMS) APIs for Employer ATS Studio & Master Super Admin.

Zero-migration design using existing SQLAlchemy models (Company, CompanyMember, User, Department,
PlatformSetting) with a shared `build_company_hrms(db, cid)` builder consumed by BOTH:
  - Employer ATS Studio: /api/v1/employers/hrms
  - Master Super Admin:  /api/v1/admin/employers/{company_id} (field: `hrms`)
"""

from __future__ import annotations

import uuid
from datetime import date, datetime, timezone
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
        })

    name_by_id = {e["member_id"]: e["full_name"] for e in result}
    for e in result:
        e["reporting_manager_name"] = name_by_id.get(e["reporting_manager_id"]) if e["reporting_manager_id"] else None
    return result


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
    if ext_changed:
        db.commit()

    today_att = [a for a in attendance_rows if a.get("work_date") == today_iso]
    present_today = sum(1 for a in today_att if a.get("status") in ("present", "wfh", "half_day"))
    wfh_today = sum(1 for a in today_att if a.get("status") == "wfh")
    on_leave_today = sum(1 for a in today_att if a.get("status") == "on_leave")
    pending_leaves = sum(1 for l in leaves if l.get("status") == "pending")
    pending_expenses = sum(1 for x in expenses if x.get("status") == "pending")
    open_tickets = sum(1 for t in tickets if t.get("status") in ("open", "in_progress"))
    latest_run = payroll_runs[0] if payroll_runs else None

    return {
        "company_id": cid,
        "company_name": company.name,
        "company_code": company.company_code,
        "today": today_iso,
        "current_month": curr_month,
        "leave_quotas": {"casual": 12, "sick": 10, "earned": 18, "comp_off": 4},
        "summary": {
            "total_employees": len(employees),
            "active_employees": sum(1 for e in employees if e["is_active"]),
            "present_today": present_today,
            "wfh_today": wfh_today,
            "on_leave_today": on_leave_today,
            "pending_leaves": pending_leaves,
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
            "avg_okr_progress": round(sum(int(o.get("progress", 0)) for o in okrs) / len(okrs)) if okrs else 0,
            "timesheet_hours": round(sum(float(t.get("hours", 0)) for t in timesheets), 1),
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
    if not is_admin_hr:
        # Defense-in-depth: regular employees only receive their own salary & payslip records
        uid = auth.user.id
        own_emp = next((e for e in data.get("employees", []) if e.get("user_id") == uid), None)
        own_member_id = own_emp["member_id"] if own_emp else None
        data["is_self_service"] = True
        data["current_member_id"] = own_member_id
        data["employees"] = [own_emp] if own_emp else []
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
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "decided_by": None,
        "comment": "",
    })
    _set_json(db, _leaves_key(cid), leaves, "hrms", f"HRMS leave requests for {cid}")
    log_audit(db, "hrms.leave.requested", "company_member", emp["member_id"], auth=auth, company_id=cid, new_value={"leave_type": payload.leave_type, "days": days})
    db.commit()
    return ok(build_company_hrms(db, cid), f"Leave request submitted for {emp['full_name']}.")


@hrms_router.post("/leaves/{leave_id}/decision")
def decide_leave_request(
    leave_id: str,
    payload: LeaveDecisionIn,
    auth: AuthContext = Depends(require_permission("company:team_manage")),
    db: Session = Depends(get_db),
):
    cid = _require_company_id(auth)
    if payload.status not in ("approved", "rejected"):
        raise AppError("Decision must be 'approved' or 'rejected'.", 400, "INVALID_DECISION")
    leaves = list(_get_json(db, _leaves_key(cid), []) or [])
    lv = next((x for x in leaves if x["id"] == leave_id), None)
    if not lv:
        raise AppError("Leave request not found", 404, "NOT_FOUND")
    lv["status"] = payload.status
    lv["decided_by"] = auth.user.full_name
    lv["comment"] = (payload.comment or "").strip()
    _set_json(db, _leaves_key(cid), leaves, "hrms", f"HRMS leave requests for {cid}")
    log_audit(db, f"hrms.leave.{payload.status}", "leave", leave_id, auth=auth, company_id=cid, new_value={"employee": lv["full_name"]})
    db.commit()
    return ok(build_company_hrms(db, cid), f"Leave request {payload.status}.")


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


@hrms_router.post("/okrs", status_code=201)
def create_okr(payload: OkrCreateIn, auth: AuthContext = Depends(require_permission("company:view")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emp = next((e for e in _build_employees(db, company) if e["member_id"] == payload.member_id), None)
    if not emp:
        raise AppError("Employee not found", 404, "NOT_FOUND")
    items = list(_get_json(db, _okrs_key(cid), []) or [])
    st = "completed" if payload.progress >= 100 else ("on_track" if payload.progress >= 50 else "at_risk")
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
        "status": st,
    })
    _set_json(db, _okrs_key(cid), items, "hrms", f"HRMS OKRs for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), "OKR / Goal added.")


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


class TimesheetCreateIn(BaseModel):
    member_id: str
    project: str = Field(..., min_length=2, max_length=140)
    task: str = Field(..., min_length=2, max_length=200)
    work_date: str
    hours: float = Field(..., gt=0, le=24)
    billable: bool = True


@hrms_router.post("/timesheets", status_code=201)
def create_timesheet(payload: TimesheetCreateIn, auth: AuthContext = Depends(require_permission("company:view")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    company = db.query(Company).filter_by(id=cid).first()
    emp = next((e for e in _build_employees(db, company) if e["member_id"] == payload.member_id), None)
    if not emp:
        raise AppError("Employee not found", 404, "NOT_FOUND")
    items = list(_get_json(db, _timesheets_key(cid), []) or [])
    items.insert(0, {
        "id": f"ts_{uuid.uuid4().hex[:8]}",
        "member_id": emp["member_id"],
        "full_name": emp["full_name"],
        "project": payload.project.strip(),
        "task": payload.task.strip(),
        "work_date": payload.work_date,
        "hours": float(payload.hours),
        "billable": bool(payload.billable),
        "status": "submitted",
    })
    _set_json(db, _timesheets_key(cid), items, "hrms", f"HRMS timesheets for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), "Timesheet entry logged.")


@hrms_router.post("/timesheets/{ts_id}/approve")
def approve_timesheet(ts_id: str, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    items = list(_get_json(db, _timesheets_key(cid), []) or [])
    target = next((x for x in items if x["id"] == ts_id), None)
    if not target:
        raise AppError("Timesheet entry not found", 404, "NOT_FOUND")
    target["status"] = "approved"
    _set_json(db, _timesheets_key(cid), items, "hrms", f"HRMS timesheets for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), "Timesheet approved.")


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
    body: str = Field(..., min_length=4, max_length=600)
    pinned: bool = False


@hrms_router.post("/announcements", status_code=201)
def create_announcement(payload: AnnouncementCreateIn, auth: AuthContext = Depends(require_permission("company:team_manage")), db: Session = Depends(get_db)):
    cid = _require_company_id(auth)
    items = list(_get_json(db, _announcements_key(cid), []) or [])
    items.insert(0, {
        "id": f"ann_{uuid.uuid4().hex[:8]}",
        "title": payload.title.strip(),
        "body": payload.body.strip(),
        "author": auth.user.full_name,
        "posted_at": date.today().isoformat(),
        "pinned": bool(payload.pinned),
    })
    _set_json(db, _announcements_key(cid), items, "hrms", f"HRMS announcements for {cid}")
    db.commit()
    return ok(build_company_hrms(db, cid), "Announcement posted.")
