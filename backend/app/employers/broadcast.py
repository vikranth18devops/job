"""Employer-scoped Notification Broadcast Hub router.
Allows Employer Owner / Admin / HR Manager to send targeted in-app bell & email
notifications ONLY to their own company's staff, departments, recruiters, or applied candidates.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.core.database import get_db
from app.core.deps import AuthContext, get_current_auth, log_audit, notify_user
from app.core.responses import AppError, ok
from app.models import Application, Company, CompanyMember, Department, Job, PlatformSetting, User

broadcast_router = APIRouter(prefix="/broadcast", tags=["Employer Broadcast Hub"])

ALLOWED_BROADCAST_ROLES = {
    "employer_owner", "employer_admin", "hr_manager", "ta_director",
    "master_super_admin", "platform_admin",
}
RECRUITER_ROLES = {"recruiter", "ta_director", "hiring_manager", "interviewer"}

EMPLOYER_BROADCAST_TEMPLATES = {
    "all_company": [
        {
            "id": "ec_payslip",
            "category": "payroll_alert",
            "label": "Monthly Payslip Release",
            "title": "Monthly Payslips Are Now Available in HRMS",
            "body": "Your latest monthly salary slip has been published. Please log in to the Employee HRMS portal to review or download your PDF.",
            "action_url": "/hrms",
        },
        {
            "id": "ec_holiday",
            "category": "announcement",
            "label": "Holiday / Office Notice",
            "title": "Upcoming Holiday & Office Schedule Announcement",
            "body": "Please take note of the updated holiday schedule and office hours. Reach out to HR for any shift or leave clarifications.",
            "action_url": "/hrms",
        },
        {
            "id": "ec_policy",
            "category": "policy_update",
            "label": "Policy Update",
            "title": "Updated Company Policy & Guidelines",
            "body": "We have published updated workplace guidelines in HRMS. Kindly review them at your earliest convenience.",
            "action_url": "/hrms",
        },
        {
            "id": "ec_townhall",
            "category": "announcement",
            "label": "Company Townhall",
            "title": "Invite: Quarterly Company All-Hands Townhall",
            "body": "Join leadership for our quarterly progress review, upcoming hiring goals, and open Q&A session. Calendar invite to follow.",
            "action_url": "/hrms",
        },
    ],
    "employees": [
        {
            "id": "ee_cutoff",
            "category": "reminder",
            "label": "Attendance & Timesheet Cutoff",
            "title": "Reminder: Submit Timesheets & Leave Requests",
            "body": "Please ensure all pending attendance regularizations, leaves, and weekly timesheets are submitted before payroll cutoff.",
            "action_url": "/hrms",
        },
        {
            "id": "ee_referral",
            "category": "hiring_drive",
            "label": "Internal Referral Drive",
            "title": "Refer Great Talent & Earn Referral Bonus",
            "body": "We are actively hiring across key teams. Submit referrals directly inside HRMS and track candidate progress live.",
            "action_url": "/hrms",
        },
        {
            "id": "ee_review",
            "category": "announcement",
            "label": "Performance Review Cycle",
            "title": "Self-Review Window Is Now Open",
            "body": "Please complete your quarterly goals and self-assessment inside your HRMS workspace before the review deadline.",
            "action_url": "/hrms",
        },
        {
            "id": "ee_bank",
            "category": "payroll_alert",
            "label": "Bank & PF Verification",
            "title": "Verify Your Bank & PF Details Before Payroll",
            "body": "Please double-check that your bank account, PAN, and PF details are up to date in HRMS to avoid payroll delays.",
            "action_url": "/hrms",
        },
    ],
    "recruiters": [
        {
            "id": "rec_sla",
            "category": "reminder",
            "label": "Interview Panel SLA",
            "title": "Action Required: Update Interview Feedbacks",
            "body": "Several completed L1/L2 interviews are awaiting feedback. Please update scorecards in Screening & Interview today.",
            "action_url": "/screening",
        },
        {
            "id": "rec_urgent",
            "category": "hiring_drive",
            "label": "Urgent Requisition Priority",
            "title": "Priority Hiring Sprint — Open Roles Need Profiles",
            "body": "Leadership has marked key openings as urgent. Please prioritize sourcing and shortlisting for open requisitions this week.",
            "action_url": "/jobs",
        },
        {
            "id": "rec_bgv",
            "category": "policy_update",
            "label": "BGV Handoff Reminder",
            "title": "Ensure Onboarding Docs Are Complete Before BGV",
            "body": "Verify that selected candidates have uploaded all required documents before triggering background verification.",
            "action_url": "/lifecycle-bgv",
        },
        {
            "id": "rec_offer",
            "category": "reminder",
            "label": "Offer Rollout Deadline",
            "title": "Pending Offer Approvals & Rollouts",
            "body": "Please review approved candidates in the Offers queue and roll out offer letters before end of business today.",
            "action_url": "/offers",
        },
    ],
    "department": [
        {
            "id": "dep_exit",
            "category": "reminder",
            "label": "Exit Clearance Reminder",
            "title": "Pending Exit Clearance Tasks Awaiting Sign-Off",
            "body": "One or more employee exit clearances are waiting on your department's sign-off. Please review and close pending tasks.",
            "action_url": "/exits",
        },
        {
            "id": "dep_sync",
            "category": "announcement",
            "label": "Department Sync",
            "title": "Department Weekly Review & Priorities",
            "body": "Please prepare your weekly status updates and blockers ahead of our department review meeting.",
            "action_url": "/",
        },
        {
            "id": "dep_audit",
            "category": "policy_update",
            "label": "Access & Asset Audit",
            "title": "Quarterly Tooling & Access Verification",
            "body": "Kindly confirm active team member access rights, software licenses, and assigned hardware assets for this quarter.",
            "action_url": "/it-assets",
        },
        {
            "id": "dep_goals",
            "category": "announcement",
            "label": "Quarterly Goal Alignment",
            "title": "Update Department Hiring & OKR Targets",
            "body": "Please align your department's headcount requisitions and quarterly targets inside the workspace.",
            "action_url": "/",
        },
    ],
    "candidates": [
        {
            "id": "cand_update",
            "category": "hiring_drive",
            "label": "Application Status Update",
            "title": "Update on Your Application With Us",
            "body": "Thank you for your interest in joining our team. Our recruiting panel is actively reviewing profiles and will update you shortly.",
            "action_url": "/applications",
        },
        {
            "id": "cand_docs",
            "category": "reminder",
            "label": "Document Submission Reminder",
            "title": "Action Required: Upload Pending Documents",
            "body": "Please log in to your Candidate portal and upload any pending verification documents to keep your onboarding moving smoothly.",
            "action_url": "/applications",
        },
        {
            "id": "cand_drive",
            "category": "hiring_drive",
            "label": "Interview Drive Invite",
            "title": "Upcoming Interview Drive — Check Your Schedule",
            "body": "We are conducting upcoming interview rounds for shortlisted applicants. Please keep an eye on your email and portal notifications.",
            "action_url": "/interviews",
        },
        {
            "id": "cand_thanks",
            "category": "announcement",
            "label": "Thank You Note",
            "title": "Thank You for Applying With Our Team",
            "body": "We appreciate the time you took to apply. We will reach out as soon as our hiring team completes the initial review.",
            "action_url": "/jobs",
        },
    ],
}


def _require_broadcaster(auth: AuthContext) -> str:
    roles = {r.lower() for r in (auth.roles or [])}
    if not (roles & ALLOWED_BROADCAST_ROLES):
        raise AppError("Only Employer Owner, Admin, TA Director, or HR Manager can send company broadcasts.", 403, "FORBIDDEN")
    if not auth.company_id:
        raise AppError("No company associated with this account.", 400, "NO_COMPANY")
    return auth.company_id


def _resolve_company_recipients(
    db: Session,
    company_id: str,
    audience: str,
    department_id: Optional[str] = None,
) -> list[User]:
    aud = (audience or "all_company").lower()
    if aud == "candidates":
        job_ids = [j.id for j in db.query(Job.id).filter(Job.company_id == company_id, Job.is_deleted.is_(False)).all()]
        if not job_ids:
            return []
        cand_ids = {
            a.candidate_id
            for a in db.query(Application.candidate_id).filter(Application.job_id.in_(job_ids)).all()
            if a.candidate_id
        }
        if not cand_ids:
            return []
        return (
            db.query(User)
            .filter(User.id.in_(list(cand_ids)), User.is_deleted.is_(False), User.is_active.is_(True))
            .all()
        )

    cm_q = db.query(CompanyMember).filter(CompanyMember.company_id == company_id, CompanyMember.is_active.is_(True))
    if aud == "recruiters":
        cm_q = cm_q.filter(CompanyMember.role_code.in_(list(RECRUITER_ROLES)))
    elif aud == "department" and department_id:
        cm_q = cm_q.filter(CompanyMember.department_id == department_id)
    elif aud == "employees":
        pass

    user_ids = {cm.user_id for cm in cm_q.all() if cm.user_id}
    if not user_ids:
        return []
    return (
        db.query(User)
        .filter(User.id.in_(list(user_ids)), User.is_deleted.is_(False), User.is_active.is_(True))
        .all()
    )


class EmployerBroadcastSendIn(BaseModel):
    audience: str = Field(default="all_company")  # all_company | employees | recruiters | department | candidates
    department_id: Optional[str] = None
    category: str = Field(default="announcement")
    title: str = Field(..., min_length=3, max_length=200)
    body: str = Field(..., min_length=5, max_length=2000)
    action_url: Optional[str] = Field(default="/", max_length=300)
    send_email: bool = False


@broadcast_router.get("/summary")
def employer_broadcast_summary(
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_broadcaster(auth)
    counts = {
        "all_company": len(_resolve_company_recipients(db, cid, "all_company")),
        "employees": len(_resolve_company_recipients(db, cid, "employees")),
        "recruiters": len(_resolve_company_recipients(db, cid, "recruiters")),
        "department": len(_resolve_company_recipients(db, cid, "department")),
        "candidates": len(_resolve_company_recipients(db, cid, "candidates")),
    }
    departments = [
        {"id": d.id, "name": d.name}
        for d in db.query(Department).filter_by(company_id=cid).order_by(Department.name.asc()).all()
    ]
    ps_hist = db.query(PlatformSetting).filter_by(key=f"company_broadcast_history:{cid}").first()
    history = ps_hist.value_json if ps_hist and isinstance(ps_hist.value_json, list) else []
    return ok({
        "counts": counts,
        "departments": departments,
        "templates": EMPLOYER_BROADCAST_TEMPLATES,
        "history": history[:50],
    })


@broadcast_router.post("/send")
def employer_broadcast_send(
    payload: EmployerBroadcastSendIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    cid = _require_broadcaster(auth)
    aud = (payload.audience or "all_company").lower()
    if aud not in ("all_company", "employees", "recruiters", "department", "candidates"):
        raise AppError("Invalid audience selected.", 400, "INVALID_AUDIENCE")

    recipients = _resolve_company_recipients(db, cid, aud, payload.department_id or None)
    if not recipients:
        raise AppError("No active recipients matched the selected audience.", 400, "NO_RECIPIENTS")

    dept_name = None
    if aud == "department" and payload.department_id:
        dept = db.query(Department).filter_by(id=payload.department_id, company_id=cid).first()
        dept_name = dept.name if dept else None

    comp = db.query(Company).filter_by(id=cid).first()
    for u in recipients:
        notify_user(
            db,
            u.id,
            f"company_broadcast_{payload.category}",
            payload.title.strip(),
            payload.body.strip(),
            (payload.action_url or "/").strip(),
            send_email=bool(payload.send_email),
            recipient_email=u.email if payload.send_email else None,
        )

    record = {
        "id": f"CBC-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}",
        "audience": aud,
        "department_id": payload.department_id or None,
        "department_name": dept_name,
        "category": payload.category,
        "title": payload.title.strip(),
        "body": payload.body.strip(),
        "action_url": (payload.action_url or "/").strip(),
        "send_email": bool(payload.send_email),
        "recipients_count": len(recipients),
        "sent_by": auth.user.full_name,
        "sent_at": datetime.now(timezone.utc).isoformat(),
    }

    hist_key = f"company_broadcast_history:{cid}"
    ps_hist = db.query(PlatformSetting).filter_by(key=hist_key).first()
    hist = list(ps_hist.value_json or []) if ps_hist and isinstance(ps_hist.value_json, list) else []
    hist.insert(0, record)
    hist = hist[:100]
    if ps_hist:
        ps_hist.value_json = hist
        flag_modified(ps_hist, "value_json")
    else:
        db.add(PlatformSetting(
            key=hist_key,
            category="notifications",
            value_json=hist,
            description=f"Broadcast notification history for {comp.name if comp else cid}",
        ))

    log_audit(db, "company.broadcast.sent", "company", cid, auth=auth, company_id=cid, new_value={"audience": aud, "department_name": dept_name, "recipients_count": len(recipients), "title": payload.title.strip()})
    db.commit()
    return ok(record, f"Broadcast sent to {len(recipients)} recipient(s)!")
