"""Support Tickets, Omnichannel Outreach (Chat / Email / Call) & Moderation Hub APIs.

Used by:
- Employer ATS Portal (`/api/v1/employers/support/*`)
- Master Admin Command Portal (`/api/v1/admin/support*` & `/api/v1/admin/moderation*`)
"""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import AuthContext, get_current_auth, log_audit, notify_user, require_permission
from app.core.responses import AppError, ok
from app.models import (
    Company,
    ModerationCase,
    PlatformSetting,
    Role,
    SupportTicket,
    TicketComment,
    User,
    UserRole,
)

employer_support_router = APIRouter(prefix="/support", tags=["Employer Support"])
admin_support_router = APIRouter(tags=["Admin Support & Moderation"])
public_demo_router = APIRouter(prefix="/public", tags=["Public Demo Requests"])

SLA_HOURS = {
    "critical": 2,
    "high": 6,
    "medium": 24,
    "low": 48,
}

VALID_CATEGORIES = {"general", "billing", "licensing", "technical", "verification", "complaint", "fraud", "job_report"}
VALID_PRIORITIES = {"low", "medium", "high", "critical"}
VALID_STATUSES = {"open", "in_progress", "escalated", "resolved", "closed"}
VALID_CHANNELS = {"chat", "email", "call", "note"}
VALID_CALL_OUTCOMES = {"connected", "voicemail", "no_answer", "callback_requested", "resolved_on_call"}
VALID_MOD_STATUSES = {"open", "reviewing", "action_taken", "dismissed"}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _parse_dt(val: str | datetime | None) -> datetime | None:
    if not val:
        return None
    if isinstance(val, datetime):
        return val if val.tzinfo else val.replace(tzinfo=timezone.utc)
    try:
        dt = datetime.fromisoformat(str(val).replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except Exception:
        return None


def _meta_key(ticket_id: str) -> str:
    return f"support_ticket_meta:{ticket_id}"


def _load_meta(db: Session, ticket_id: str) -> dict:
    ps = db.query(PlatformSetting).filter_by(key=_meta_key(ticket_id)).first()
    if ps and isinstance(ps.value_json, dict):
        return dict(ps.value_json)
    return {"messages": [], "tags": [], "preferred_channel": "chat"}


def _save_meta(db: Session, ticket_id: str, meta: dict) -> None:
    ps = db.query(PlatformSetting).filter_by(key=_meta_key(ticket_id)).first()
    if ps:
        ps.value_json = meta
    else:
        db.add(PlatformSetting(
            key=_meta_key(ticket_id),
            value_json=meta,
            description=f"Support ticket metadata & omnichannel thread for {ticket_id}",
        ))


def _next_ticket_number(db: Session) -> str:
    count = db.query(SupportTicket).count()
    num = 1043 + count
    while db.query(SupportTicket).filter_by(ticket_number=f"HS-TKT-{num}").first():
        num += 1
    return f"HS-TKT-{num}"


def _get_platform_admin_users(db: Session) -> list[User]:
    admin_role_ids = [
        r.id for r in db.query(Role).filter(
            Role.code.in_(["master_super_admin", "platform_admin", "support_agent"])
        ).all()
    ]
    if not admin_role_ids:
        return []
    user_ids = [
        ur.user_id for ur in db.query(UserRole).filter(UserRole.role_id.in_(admin_role_ids)).all()
    ]
    if not user_ids:
        return []
    return db.query(User).filter(User.id.in_(set(user_ids)), User.is_active == True).all()


def _serialize_ticket(
    db: Session,
    t: SupportTicket,
    include_internal: bool = False,
    company_map: dict[str, Company] | None = None,
    user_map: dict[str, User] | None = None,
) -> dict:
    meta = _load_meta(db, t.id)
    comp = (company_map.get(t.company_id) if (company_map and t.company_id) else
            (db.query(Company).filter_by(id=t.company_id).first() if t.company_id else None))
    creator = (user_map.get(t.user_id) if (user_map and t.user_id) else
               (db.query(User).filter_by(id=t.user_id).first() if t.user_id else None))
    assignee = (user_map.get(t.assigned_to_id) if (user_map and t.assigned_to_id) else
                (db.query(User).filter_by(id=t.assigned_to_id).first() if t.assigned_to_id else None))

    raw_messages = list(meta.get("messages") or [])
    if not include_internal:
        raw_messages = [m for m in raw_messages if not m.get("is_internal") and m.get("channel") != "note"]

    created_dt = _parse_dt(t.created_at)
    sla_dt = _parse_dt(t.sla_due_at)
    now = datetime.now(timezone.utc)
    sla_breached = bool(
        sla_dt and t.status not in ("resolved", "closed") and now > sla_dt
    )
    sla_minutes_remaining = None
    if sla_dt and t.status not in ("resolved", "closed"):
        sla_minutes_remaining = int((sla_dt - now).total_seconds() // 60)

    first_resp_dt = _parse_dt(meta.get("first_response_at"))
    first_response_minutes = None
    if created_dt and first_resp_dt:
        first_response_minutes = max(0, int((first_resp_dt - created_dt).total_seconds() // 60))

    channel_counts = {"chat": 0, "email": 0, "call": 0, "note": 0}
    for m in raw_messages:
        ch = m.get("channel", "chat")
        if ch in channel_counts:
            channel_counts[ch] += 1

    return {
        "id": t.id,
        "ticket_number": t.ticket_number,
        "company_id": t.company_id,
        "company_name": comp.name if comp else meta.get("company_name") or "Platform / General",
        "company_slug": comp.slug if comp else None,
        "user_id": t.user_id,
        "contact_name": meta.get("contact_name") or (creator.full_name if creator else "Employer Contact"),
        "contact_email": meta.get("contact_email") or (creator.email if creator else (comp.email if comp else "")),
        "contact_phone": meta.get("contact_phone") or (creator.mobile if creator else (comp.phone if comp else "")),
        "preferred_channel": meta.get("preferred_channel") or "chat",
        "category": t.category,
        "priority": t.priority,
        "status": t.status,
        "subject": t.subject,
        "description": t.description,
        "resolution_notes": t.resolution_notes,
        "assigned_to_id": t.assigned_to_id,
        "assigned_to_name": assignee.full_name if assignee else None,
        "assigned_to_email": assignee.email if assignee else None,
        "sla_due_at": sla_dt.isoformat() if sla_dt else None,
        "sla_breached": sla_breached,
        "sla_minutes_remaining": sla_minutes_remaining,
        "first_response_at": first_resp_dt.isoformat() if first_resp_dt else None,
        "first_response_minutes": first_response_minutes,
        "resolved_at": meta.get("resolved_at"),
        "chat_active": bool(meta.get("chat_active") and t.status not in ("resolved", "closed")),
        "chat_initiated_at": meta.get("chat_initiated_at"),
        "chat_initiated_by": meta.get("chat_initiated_by"),
        "satisfaction_rating": meta.get("satisfaction_rating"),
        "satisfaction_feedback": meta.get("satisfaction_feedback"),
        "tags": meta.get("tags") or [],
        "is_demo_request": bool("demo_request" in (meta.get("tags") or []) or meta.get("demo_modules")),
        "demo_modules": meta.get("demo_modules") or [],
        "company_size": meta.get("company_size"),
        "preferred_date": meta.get("preferred_date"),
        "messages": raw_messages,
        "message_count": len(raw_messages),
        "channel_counts": channel_counts,
        "last_message_at": raw_messages[-1].get("created_at") if raw_messages else (created_dt.isoformat() if created_dt else None),
        "created_at": created_dt.isoformat() if created_dt else None,
        "updated_at": _parse_dt(t.updated_at).isoformat() if t.updated_at else None,
    }


def _append_message(
    db: Session,
    ticket: SupportTicket,
    *,
    sender_role: str,
    sender_user: User | None,
    channel: str,
    body: str,
    subject: str | None = None,
    is_internal: bool = False,
    call_duration_min: int | None = None,
    call_outcome: str | None = None,
    next_followup_at: str | None = None,
    email_status: str | None = None,
) -> dict:
    meta = _load_meta(db, ticket.id)
    msgs = list(meta.get("messages") or [])
    msg = {
        "id": str(uuid.uuid4()),
        "sender_role": sender_role,
        "sender_id": sender_user.id if sender_user else None,
        "sender_name": sender_user.full_name if sender_user else ("System" if sender_role == "system" else "Support Team"),
        "sender_email": sender_user.email if sender_user else None,
        "channel": channel,
        "subject": subject,
        "body": body.strip(),
        "is_internal": bool(is_internal or channel == "note"),
        "call_duration_min": call_duration_min,
        "call_outcome": call_outcome,
        "next_followup_at": next_followup_at,
        "email_status": email_status,
        "created_at": _now_iso(),
    }
    msgs.append(msg)
    meta["messages"] = msgs

    if sender_role == "admin" and channel == "chat" and not msg["is_internal"]:
        meta["chat_active"] = True
        meta["chat_initiated_at"] = meta.get("chat_initiated_at") or msg["created_at"]
        meta["chat_initiated_by"] = meta.get("chat_initiated_by") or msg["sender_name"]

    if sender_role == "admin" and not msg["is_internal"] and not meta.get("first_response_at"):
        meta["first_response_at"] = msg["created_at"]
    _save_meta(db, ticket.id, meta)

    if sender_user:
        db.add(TicketComment(
            ticket_id=ticket.id,
            author_user_id=sender_user.id,
            body=f"[{channel.upper()}] {body.strip()}",
            is_internal=msg["is_internal"],
        ))
    return msg


# ---------------------------------------------------------------------------
# Request Schemas
# ---------------------------------------------------------------------------
class EmployerTicketCreateIn(BaseModel):
    category: str = Field(default="general")
    priority: str = Field(default="medium")
    subject: str = Field(..., min_length=3, max_length=240)
    description: str = Field(..., min_length=5, max_length=5000)
    preferred_channel: str = Field(default="chat")
    contact_phone: Optional[str] = Field(default=None, max_length=40)
    contact_email: Optional[str] = Field(default=None, max_length=200)


class EmployerTicketReplyIn(BaseModel):
    body: str = Field(..., min_length=1, max_length=4000)


class EmployerTicketRatingIn(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    feedback: Optional[str] = Field(default=None, max_length=1000)


class EmployerTicketStatusIn(BaseModel):
    status: str = Field(...)


class AdminTicketCreateIn(BaseModel):
    company_id: Optional[str] = None
    category: str = Field(default="general")
    priority: str = Field(default="medium")
    subject: str = Field(..., min_length=3, max_length=240)
    description: str = Field(..., min_length=5, max_length=5000)
    preferred_channel: str = Field(default="call")
    contact_name: Optional[str] = Field(default=None, max_length=120)
    contact_email: Optional[str] = Field(default=None, max_length=200)
    contact_phone: Optional[str] = Field(default=None, max_length=40)


class AdminTicketMessageIn(BaseModel):
    channel: str = Field(default="chat")  # chat | email | call | note
    body: str = Field(..., min_length=1, max_length=5000)
    subject: Optional[str] = Field(default=None, max_length=240)
    call_duration_min: Optional[int] = Field(default=None, ge=0, le=600)
    call_outcome: Optional[str] = Field(default=None, max_length=60)
    next_followup_at: Optional[str] = Field(default=None, max_length=64)
    auto_status: Optional[str] = Field(default=None)


class AdminTicketUpdateIn(BaseModel):
    status: Optional[str] = None
    priority: Optional[str] = None
    category: Optional[str] = None
    assigned_to_id: Optional[str] = None
    resolution_notes: Optional[str] = None
    tags: Optional[list[str]] = None


class ModerationCaseCreateIn(BaseModel):
    resource_type: str = Field(..., min_length=2, max_length=40)
    resource_id: Optional[str] = None
    reason: str = Field(..., min_length=5, max_length=255)
    severity: str = Field(default="medium")


class ModerationCaseUpdateIn(BaseModel):
    status: str = Field(...)
    resolution: Optional[str] = Field(default=None, max_length=2000)


def _require_hr_support_access(db: Session, auth: AuthContext) -> None:
    """Only Human Resources Department (hr_manager / HR dept head or member) and platform admins may access Support."""
    roles = {r.lower() for r in (auth.roles or [])}
    if roles & {"hr_manager", "master_super_admin", "platform_admin"}:
        return
    if auth.company_id:
        from app.models import Department
        hr_depts = db.query(Department).filter_by(company_id=auth.company_id).all()
        for d in hr_depts:
            if d.head_user_id == auth.user.id and ("human resource" in (d.name or "").lower() or (d.name or "").strip().lower() == "hr"):
                return
        # Check Org Blueprint mapping (PlatformSetting key: org_blueprint:<company_id>)
        bp_ps = db.query(PlatformSetting).filter_by(key=f"org_blueprint:{auth.company_id}").first()
        if bp_ps and isinstance(bp_ps.value_json, dict):
            for dept in bp_ps.value_json.get("departments") or []:
                dname = str(dept.get("name") or "").lower()
                dcode = str(dept.get("code") or "").upper()
                if "human resource" in dname or dcode == "HR":
                    for role in dept.get("roles") or []:
                        for emp in role.get("employees") or []:
                            if emp.get("user_id") == auth.user.id or (emp.get("email") or "").lower() == (auth.user.email or "").lower():
                                return
    raise AppError(
        "Support & Helpdesk is restricted to the Human Resources Department only.",
        403,
        "HR_ONLY_SUPPORT",
    )


# ---------------------------------------------------------------------------
# Employer Portal Endpoints (`/api/v1/employers/support/*`)
# ---------------------------------------------------------------------------
@employer_support_router.get("/tickets")
def employer_list_tickets(
    status: Optional[str] = Query(default=None),
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    if not auth.company_id:
        raise AppError("No company workspace associated with this account", 400, "NO_COMPANY")
    _require_hr_support_access(db, auth)
    q = db.query(SupportTicket).filter_by(company_id=auth.company_id)
    if status and status != "all":
        q = q.filter_by(status=status)
    tickets = q.order_by(SupportTicket.created_at.desc()).all()
    data = [_serialize_ticket(db, t, include_internal=False) for t in tickets]
    counts = {
        "total": len(data),
        "open": sum(1 for d in data if d["status"] == "open"),
        "in_progress": sum(1 for d in data if d["status"] == "in_progress"),
        "escalated": sum(1 for d in data if d["status"] == "escalated"),
        "resolved": sum(1 for d in data if d["status"] in ("resolved", "closed")),
    }
    return ok({"tickets": data, "counts": counts})


@employer_support_router.post("/tickets")
def employer_create_ticket(
    payload: EmployerTicketCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    if not auth.company_id:
        raise AppError("No company workspace associated with this account", 400, "NO_COMPANY")
    _require_hr_support_access(db, auth)
    category = payload.category.lower() if payload.category.lower() in VALID_CATEGORIES else "general"
    priority = payload.priority.lower() if payload.priority.lower() in VALID_PRIORITIES else "medium"
    pref_ch = payload.preferred_channel.lower() if payload.preferred_channel.lower() in {"chat", "email", "call"} else "chat"
    comp = db.query(Company).filter_by(id=auth.company_id).first()
    sla_due = datetime.now(timezone.utc) + timedelta(hours=SLA_HOURS.get(priority, 24))

    t = SupportTicket(
        ticket_number=_next_ticket_number(db),
        user_id=auth.user.id,
        company_id=auth.company_id,
        category=category,
        priority=priority,
        status="open",
        subject=payload.subject.strip(),
        description=payload.description.strip(),
        sla_due_at=sla_due,
    )
    db.add(t)
    db.flush()

    meta = {
        "preferred_channel": pref_ch,
        "contact_name": auth.user.full_name,
        "contact_email": (payload.contact_email or auth.user.email or "").strip(),
        "contact_phone": (payload.contact_phone or auth.user.mobile or (comp.phone if comp else "") or "").strip(),
        "company_name": comp.name if comp else None,
        "messages": [],
        "tags": [category, pref_ch],
    }
    _save_meta(db, t.id, meta)
    _append_message(
        db,
        t,
        sender_role="employer",
        sender_user=auth.user,
        channel="chat",
        body=payload.description.strip(),
    )

    for admin in _get_platform_admin_users(db):
        notify_user(
            db,
            admin.id,
            "support_ticket_created",
            f"New {priority.upper()} Ticket {t.ticket_number} — {comp.name if comp else 'Employer'}",
            f"{auth.user.full_name} ({pref_ch.upper()} preferred): {t.subject}",
            "/support",
        )

    log_audit(db, "support.ticket.created", "support_ticket", t.id, auth=auth, company_id=auth.company_id, new_value={"ticket_number": t.ticket_number, "category": category, "priority": priority})
    db.commit()
    db.refresh(t)
    return ok(_serialize_ticket(db, t, include_internal=False), f"Ticket {t.ticket_number} raised! Master Admin team notified.")


@employer_support_router.post("/tickets/{ticket_id}/reply")
def employer_reply_ticket(
    ticket_id: str,
    payload: EmployerTicketReplyIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    _require_hr_support_access(db, auth)
    t = db.query(SupportTicket).filter_by(id=ticket_id, company_id=auth.company_id).first()
    if not t:
        raise AppError("Support ticket not found", 404, "NOT_FOUND")
    status_changed_msg = None
    if t.status in ("resolved", "closed"):
        old_status = t.status
        t.status = "in_progress" if t.assigned_to_id else "open"
        status_changed_msg = f"Ticket reopened by {auth.user.full_name} via chat reply — status synced ({old_status} → {t.status})."
    _append_message(
        db,
        t,
        sender_role="employer",
        sender_user=auth.user,
        channel="chat",
        body=payload.body,
    )
    if status_changed_msg:
        _append_message(
            db,
            t,
            sender_role="system",
            sender_user=None,
            channel="chat",
            body=status_changed_msg,
            is_internal=False,
        )
    notify_targets = []
    if t.assigned_to_id:
        assignee = db.query(User).filter_by(id=t.assigned_to_id).first()
        if assignee:
            notify_targets.append(assignee)
    if not notify_targets:
        notify_targets = _get_platform_admin_users(db)
    for admin in notify_targets:
        notify_user(
            db,
            admin.id,
            "support_ticket_reply",
            f"Reply on {t.ticket_number}: {t.subject[:60]}",
            f"{auth.user.full_name}: {payload.body[:180]}",
            "/support",
        )
    db.commit()
    return ok(_serialize_ticket(db, t, include_internal=False), "Message sent to Master Admin team")


@employer_support_router.post("/tickets/{ticket_id}/status")
def employer_update_ticket_status(
    ticket_id: str,
    payload: EmployerTicketStatusIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    _require_hr_support_access(db, auth)
    t = db.query(SupportTicket).filter_by(id=ticket_id, company_id=auth.company_id).first()
    if not t:
        raise AppError("Support ticket not found", 404, "NOT_FOUND")
    new_status = payload.status.lower()
    if new_status not in ("open", "closed"):
        raise AppError("Employers can only close or reopen tickets", 400, "INVALID_STATUS")
    t.status = new_status
    _append_message(
        db,
        t,
        sender_role="system",
        sender_user=None,
        channel="chat",
        body=f"Ticket marked as {new_status} by {auth.user.full_name}.",
    )
    db.commit()
    return ok(_serialize_ticket(db, t, include_internal=False), f"Ticket marked {new_status}")


@employer_support_router.post("/tickets/{ticket_id}/rating")
def employer_rate_ticket(
    ticket_id: str,
    payload: EmployerTicketRatingIn,
    auth: AuthContext = Depends(get_current_auth),
    db: Session = Depends(get_db),
):
    _require_hr_support_access(db, auth)
    t = db.query(SupportTicket).filter_by(id=ticket_id, company_id=auth.company_id).first()
    if not t:
        raise AppError("Support ticket not found", 404, "NOT_FOUND")
    meta = _load_meta(db, t.id)
    meta["satisfaction_rating"] = payload.rating
    meta["satisfaction_feedback"] = (payload.feedback or "").strip() or None
    _save_meta(db, t.id, meta)
    db.commit()
    return ok(_serialize_ticket(db, t, include_internal=False), "Thank you for rating our support!")


# ---------------------------------------------------------------------------
# Master Admin Portal Endpoints (`/api/v1/admin/support*` & `/moderation*`)
# ---------------------------------------------------------------------------
@admin_support_router.get("/support")
def admin_support(
    status: Optional[str] = Query(default=None),
    priority: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    auth: AuthContext = Depends(require_permission("support:manage")),
    db: Session = Depends(get_db),
):
    all_tickets = db.query(SupportTicket).order_by(SupportTicket.created_at.desc()).all()
    cases = db.query(ModerationCase).order_by(ModerationCase.created_at.desc()).all()
    admins = _get_platform_admin_users(db)

    company_ids = {t.company_id for t in all_tickets if t.company_id}
    company_map = {c.id: c for c in db.query(Company).filter(Company.id.in_(company_ids)).all()} if company_ids else {}
    user_ids = {t.user_id for t in all_tickets if t.user_id} | {t.assigned_to_id for t in all_tickets if t.assigned_to_id} | {m.reported_by_id for m in cases if m.reported_by_id} | {m.resolved_by_id for m in cases if m.resolved_by_id}
    user_map = {u.id: u for u in db.query(User).filter(User.id.in_(user_ids)).all()} if user_ids else {}

    serialized_all = [_serialize_ticket(db, t, include_internal=True, company_map=company_map, user_map=user_map) for t in all_tickets]
    support_only = [t for t in serialized_all if not t.get("is_demo_request")]
    demo_only = [t for t in serialized_all if t.get("is_demo_request")]

    # Build unified omnichannel outreach feed across support tickets only (excludes demo requests)
    outreach_log = []
    for st in support_only:
        for msg in st["messages"]:
            outreach_log.append({
                "id": msg["id"],
                "ticket_id": st["id"],
                "ticket_number": st["ticket_number"],
                "company_name": st["company_name"],
                "contact_name": st["contact_name"],
                "contact_phone": st["contact_phone"],
                "contact_email": st["contact_email"],
                "sender_role": msg.get("sender_role"),
                "sender_name": msg.get("sender_name"),
                "channel": msg.get("channel", "chat"),
                "subject": msg.get("subject"),
                "body": msg.get("body"),
                "is_internal": bool(msg.get("is_internal")),
                "call_duration_min": msg.get("call_duration_min"),
                "call_outcome": msg.get("call_outcome"),
                "next_followup_at": msg.get("next_followup_at"),
                "email_status": msg.get("email_status"),
                "created_at": msg.get("created_at"),
            })
    outreach_log.sort(key=lambda x: x.get("created_at") or "", reverse=True)

    # Stats over full dataset
    by_channel = {"chat": 0, "email": 0, "call": 0, "note": 0}
    by_category: dict[str, int] = {}
    by_priority: dict[str, int] = {"low": 0, "medium": 0, "high": 0, "critical": 0}
    by_preferred: dict[str, int] = {"chat": 0, "email": 0, "call": 0}
    resp_mins = []
    ratings = []

    for st in support_only:
        by_category[st["category"]] = by_category.get(st["category"], 0) + 1
        by_priority[st["priority"]] = by_priority.get(st["priority"], 0) + 1
        pc = st.get("preferred_channel") or "chat"
        by_preferred[pc] = by_preferred.get(pc, 0) + 1
        for ch, cnt in st["channel_counts"].items():
            if ch in by_channel:
                by_channel[ch] += cnt
        if st.get("first_response_minutes") is not None:
            resp_mins.append(st["first_response_minutes"])
        if st.get("satisfaction_rating") is not None:
            ratings.append(st["satisfaction_rating"])

    stats = {
        "total_tickets": len(support_only),
        "open": sum(1 for t in support_only if t["status"] == "open"),
        "in_progress": sum(1 for t in support_only if t["status"] == "in_progress"),
        "escalated": sum(1 for t in support_only if t["status"] == "escalated"),
        "resolved": sum(1 for t in support_only if t["status"] == "resolved"),
        "closed": sum(1 for t in support_only if t["status"] == "closed"),
        "sla_breached": sum(1 for t in support_only if t["sla_breached"]),
        "avg_first_response_min": round(sum(resp_mins) / len(resp_mins), 1) if resp_mins else 0,
        "avg_csat": round(sum(ratings) / len(ratings), 2) if ratings else None,
        "open_moderation": sum(1 for m in cases if m.status in ("open", "reviewing")),
        "total_moderation": len(cases),
        "demo_requests": len(demo_only),
        "open_demo_requests": sum(1 for t in demo_only if t["status"] not in ("resolved", "closed")),
        "by_channel": by_channel,
        "by_preferred_channel": by_preferred,
        "by_category": by_category,
        "by_priority": by_priority,
    }

    # Apply optional filters on support tickets only
    filtered = support_only
    if status and status != "all":
        filtered = [t for t in filtered if t["status"] == status]
    if priority and priority != "all":
        filtered = [t for t in filtered if t["priority"] == priority]
    if category and category != "all":
        filtered = [t for t in filtered if t["category"] == category]
    if q:
        ql = q.strip().lower()
        filtered = [
            t for t in filtered
            if ql in (t["ticket_number"] or "").lower()
            or ql in (t["subject"] or "").lower()
            or ql in (t["company_name"] or "").lower()
            or ql in (t["contact_name"] or "").lower()
            or ql in (t["contact_email"] or "").lower()
        ]

    companies_lite = [
        {"id": c.id, "name": c.name, "slug": c.slug, "email": c.email, "phone": c.phone}
        for c in db.query(Company).order_by(Company.name.asc()).all()
    ]

    return ok({
        "tickets": filtered,
        "demo_requests": demo_only,
        "moderation_cases": [
            {
                "id": m.id,
                "resource_type": m.resource_type,
                "resource_id": m.resource_id,
                "reason": m.reason,
                "severity": m.severity,
                "status": m.status,
                "resolution": m.resolution,
                "reported_by_name": user_map[m.reported_by_id].full_name if m.reported_by_id in user_map else None,
                "resolved_by_name": user_map[m.resolved_by_id].full_name if m.resolved_by_id in user_map else None,
                "created_at": _parse_dt(m.created_at).isoformat() if m.created_at else None,
            }
            for m in cases
        ],
        "outreach_log": outreach_log[:200],
        "admins": [{"id": a.id, "full_name": a.full_name, "email": a.email} for a in admins],
        "companies": companies_lite,
        "stats": stats,
        "smtp_configured": bool(settings.is_smtp_configured),
    })


@admin_support_router.post("/support/tickets")
def admin_create_ticket(
    payload: AdminTicketCreateIn,
    auth: AuthContext = Depends(require_permission("support:manage")),
    db: Session = Depends(get_db),
):
    category = payload.category.lower() if payload.category.lower() in VALID_CATEGORIES else "general"
    priority = payload.priority.lower() if payload.priority.lower() in VALID_PRIORITIES else "medium"
    pref_ch = payload.preferred_channel.lower() if payload.preferred_channel.lower() in {"chat", "email", "call"} else "call"
    comp = db.query(Company).filter_by(id=payload.company_id).first() if payload.company_id else None
    sla_due = datetime.now(timezone.utc) + timedelta(hours=SLA_HOURS.get(priority, 24))

    t = SupportTicket(
        ticket_number=_next_ticket_number(db),
        user_id=None,
        company_id=comp.id if comp else None,
        category=category,
        priority=priority,
        status="in_progress",
        subject=payload.subject.strip(),
        description=payload.description.strip(),
        assigned_to_id=auth.user.id,
        sla_due_at=sla_due,
    )
    db.add(t)
    db.flush()

    meta = {
        "preferred_channel": pref_ch,
        "contact_name": payload.contact_name or (comp.name if comp else "Employer Contact"),
        "contact_email": payload.contact_email or (comp.email if comp else ""),
        "contact_phone": payload.contact_phone or (comp.phone if comp else ""),
        "company_name": comp.name if comp else "Platform / General",
        "messages": [],
        "tags": [category, "admin_logged"],
    }
    _save_meta(db, t.id, meta)
    _append_message(
        db,
        t,
        sender_role="admin",
        sender_user=auth.user,
        channel=pref_ch,
        body=f"Inbound ticket logged via {pref_ch.upper()}: {payload.description.strip()}",
    )
    log_audit(db, "admin.support.ticket.created", "support_ticket", t.id, auth=auth, company_id=comp.id if comp else None)
    db.commit()
    db.refresh(t)
    return ok(_serialize_ticket(db, t, include_internal=True), f"Inbound ticket {t.ticket_number} created")


@admin_support_router.post("/support/tickets/{ticket_id}/message")
def admin_ticket_outreach(
    ticket_id: str,
    payload: AdminTicketMessageIn,
    auth: AuthContext = Depends(require_permission("support:manage")),
    db: Session = Depends(get_db),
):
    t = db.query(SupportTicket).filter_by(id=ticket_id).first()
    if not t:
        raise AppError("Ticket not found", 404, "NOT_FOUND")

    channel = payload.channel.lower()
    if channel not in VALID_CHANNELS:
        raise AppError("Invalid channel. Use chat, email, call, or note.", 400, "INVALID_CHANNEL")

    meta = _load_meta(db, t.id)
    contact_email = meta.get("contact_email") or ""
    email_status = None

    if channel == "email":
        email_status = "queued" if settings.is_smtp_configured else "logged_in_app"
        if t.user_id:
            notify_user(
                db,
                t.user_id,
                "support_email_outreach",
                payload.subject or f"[{t.ticket_number}] Update from HireSphere Support",
                payload.body.strip(),
                "/support",
                send_email=True,
                recipient_email=contact_email or None,
            )
    elif channel == "chat" and t.user_id:
        notify_user(
            db,
            t.user_id,
            "support_chat_reply",
            f"Support Reply on {t.ticket_number}",
            f"{auth.user.full_name}: {payload.body.strip()[:220]}",
            "/support",
        )
    elif channel == "call" and t.user_id:
        outcome_label = (payload.call_outcome or "connected").replace("_", " ").title()
        notify_user(
            db,
            t.user_id,
            "support_call_logged",
            f"Support Call Summary — {t.ticket_number} ({outcome_label})",
            payload.body.strip()[:220],
            "/support",
        )

    if channel != "note" and t.status == "open":
        old_status = t.status
        t.status = "in_progress"
        _append_message(
            db,
            t,
            sender_role="system",
            sender_user=None,
            channel="chat",
            body=f"{channel.upper()} support initiated by {auth.user.full_name} — status synced ({old_status} → in_progress).",
            is_internal=False,
        )
    if not t.assigned_to_id and channel != "note":
        t.assigned_to_id = auth.user.id
    if payload.auto_status and payload.auto_status in VALID_STATUSES:
        prev_status = t.status
        t.status = payload.auto_status
        if payload.auto_status != prev_status:
            _append_message(
                db,
                t,
                sender_role="system",
                sender_user=None,
                channel="chat",
                body=f"Status synced ({prev_status} → {payload.auto_status}) by {auth.user.full_name}.",
                is_internal=False,
            )
        if payload.auto_status in ("resolved", "closed"):
            meta_now = _load_meta(db, t.id)
            meta_now["resolved_at"] = _now_iso()
            _save_meta(db, t.id, meta_now)

    msg = _append_message(
        db,
        t,
        sender_role="admin",
        sender_user=auth.user,
        channel=channel,
        subject=payload.subject.strip() if payload.subject else None,
        body=payload.body.strip(),
        is_internal=(channel == "note"),
        call_duration_min=payload.call_duration_min if channel == "call" else None,
        call_outcome=(payload.call_outcome if channel == "call" and payload.call_outcome in VALID_CALL_OUTCOMES else ("connected" if channel == "call" else None)),
        next_followup_at=payload.next_followup_at if channel == "call" else None,
        email_status=email_status,
    )

    log_audit(db, f"admin.support.{channel}", "support_ticket", t.id, auth=auth, company_id=t.company_id, new_value={"channel": channel, "ticket_number": t.ticket_number})
    db.commit()
    label = {
        "chat": "Chat reply sent to employer",
        "email": "Email outreach logged & delivered" if email_status == "queued" else "Email logged in thread (in-app notified; SMTP not configured)",
        "call": "Call log saved & shared with employer",
        "note": "Internal note added",
    }[channel]
    return ok({"message": msg, "ticket": _serialize_ticket(db, t, include_internal=True)}, label)


@admin_support_router.post("/support/tickets/{ticket_id}/initiate-chat")
def admin_initiate_chat(
    ticket_id: str,
    auth: AuthContext = Depends(require_permission("support:manage")),
    db: Session = Depends(get_db),
):
    """Explicitly start a live chat session with the employer and sync ticket status to in_progress."""
    t = db.query(SupportTicket).filter_by(id=ticket_id).first()
    if not t:
        raise AppError("Ticket not found", 404, "NOT_FOUND")
    meta = _load_meta(db, t.id)
    now_iso = _now_iso()
    old_status = t.status
    if t.status in ("open", "resolved", "closed"):
        t.status = "in_progress"
    if not t.assigned_to_id:
        t.assigned_to_id = auth.user.id
    meta["chat_active"] = True
    meta["chat_initiated_at"] = meta.get("chat_initiated_at") or now_iso
    meta["chat_initiated_by"] = auth.user.full_name
    _save_meta(db, t.id, meta)
    _append_message(
        db,
        t,
        sender_role="system",
        sender_user=None,
        channel="chat",
        body=f"Live chat session initiated by {auth.user.full_name} — status synced ({old_status} → {t.status}).",
        is_internal=False,
    )
    if t.user_id:
        notify_user(
            db,
            t.user_id,
            "support_chat_initiated",
            f"Live Chat Started — {t.ticket_number}",
            f"{auth.user.full_name} from HireSphere Support started a live chat for '{t.subject}'.",
            "/support",
        )
    db.commit()
    return ok(_serialize_ticket(db, t, include_internal=True), "Live chat initiated & status synced")


@admin_support_router.patch("/support/tickets/{ticket_id}")
def admin_update_ticket(
    ticket_id: str,
    payload: AdminTicketUpdateIn,
    auth: AuthContext = Depends(require_permission("support:manage")),
    db: Session = Depends(get_db),
):
    t = db.query(SupportTicket).filter_by(id=ticket_id).first()
    if not t:
        raise AppError("Ticket not found", 404, "NOT_FOUND")
    meta = _load_meta(db, t.id)
    changes = []
    if payload.status and payload.status in VALID_STATUSES and payload.status != t.status:
        old = t.status
        t.status = payload.status
        changes.append(f"status {old} → {payload.status}")
        if payload.status in ("resolved", "closed"):
            meta["resolved_at"] = _now_iso()
            if t.user_id:
                notify_user(
                    db,
                    t.user_id,
                    "support_ticket_resolved",
                    f"Ticket {t.ticket_number} {payload.status.title()}",
                    payload.resolution_notes or f"Your support request '{t.subject}' has been marked {payload.status}.",
                    "/support",
                )
    if payload.priority and payload.priority in VALID_PRIORITIES and payload.priority != t.priority:
        t.priority = payload.priority
        base_dt = _parse_dt(t.created_at) or datetime.now(timezone.utc)
        t.sla_due_at = base_dt + timedelta(hours=SLA_HOURS.get(payload.priority, 24))
        changes.append(f"priority → {payload.priority}")
    if payload.category and payload.category in VALID_CATEGORIES:
        t.category = payload.category
    if payload.assigned_to_id is not None:
        t.assigned_to_id = payload.assigned_to_id or None
        changes.append("assignee updated")
    if payload.resolution_notes is not None:
        t.resolution_notes = payload.resolution_notes.strip() or None
    if payload.tags is not None:
        meta["tags"] = [str(x).strip() for x in payload.tags if str(x).strip()]
    _save_meta(db, t.id, meta)

    if changes:
        _append_message(
            db,
            t,
            sender_role="system",
            sender_user=None,
            channel="chat",
            body=f"{auth.user.full_name} updated: {', '.join(changes)}.",
            is_internal=False,
        )
    db.commit()
    return ok(_serialize_ticket(db, t, include_internal=True), "Ticket updated")


@admin_support_router.post("/moderation")
def admin_create_moderation_case(
    payload: ModerationCaseCreateIn,
    auth: AuthContext = Depends(require_permission("moderation:manage")),
    db: Session = Depends(get_db),
):
    m = ModerationCase(
        resource_type=payload.resource_type.lower(),
        resource_id=payload.resource_id or str(uuid.uuid4()),
        reported_by_id=auth.user.id,
        reason=payload.reason.strip(),
        severity=payload.severity.lower() if payload.severity.lower() in VALID_PRIORITIES else "medium",
        status="open",
    )
    db.add(m)
    db.commit()
    return ok({"id": m.id, "status": m.status}, "Moderation case created")


@admin_support_router.patch("/moderation/{case_id}")
def admin_resolve_case(
    case_id: str,
    status: str = Query(default="action_taken"),
    resolution: Optional[str] = Query(default=None),
    auth: AuthContext = Depends(require_permission("moderation:manage")),
    db: Session = Depends(get_db),
):
    m = db.query(ModerationCase).filter_by(id=case_id).first()
    if not m:
        raise AppError("Case not found", 404, "NOT_FOUND")
    if status not in VALID_MOD_STATUSES:
        raise AppError("Invalid moderation status", 400, "INVALID_STATUS")
    m.status = status
    if resolution is not None:
        m.resolution = resolution.strip() or None
    m.resolved_by_id = auth.user.id
    db.commit()
    return ok({"id": m.id, "status": m.status, "resolution": m.resolution}, "Moderation case updated")


# ---------------------------------------------------------------------------
# Public Demo Booking Endpoint (`/api/v1/public/demo-requests`)
# ---------------------------------------------------------------------------
class DemoRequestIn(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    company_name: str = Field(..., min_length=2, max_length=160)
    work_email: str = Field(..., min_length=5, max_length=200)
    phone: Optional[str] = Field(default=None, max_length=40)
    company_size: str = Field(default="51-200")
    modules: list[str] = Field(default_factory=lambda: ["ATS", "Payroll", "HRMS"])
    preferred_date: Optional[str] = Field(default=None, max_length=64)
    preferred_channel: str = Field(default="call")
    notes: Optional[str] = Field(default=None, max_length=2000)


@public_demo_router.post("/demo-requests")
def submit_demo_request(payload: DemoRequestIn, db: Session = Depends(get_db)):
    selected = [m.strip() for m in (payload.modules or []) if m.strip()] or ["ATS", "Payroll", "HRMS"]
    mods_label = ", ".join(selected)
    pref_ch = payload.preferred_channel.lower() if payload.preferred_channel.lower() in {"chat", "email", "call"} else "call"
    desc_lines = [
        f"Demo Request for: {mods_label}",
        f"Company: {payload.company_name.strip()} ({payload.company_size} employees)",
        f"Contact: {payload.full_name.strip()} | {payload.work_email.strip()}" + (f" | {payload.phone.strip()}" if payload.phone else ""),
        f"Preferred Slot: {payload.preferred_date}" if payload.preferred_date else "Preferred Slot: Flexible / ASAP",
    ]
    if payload.notes and payload.notes.strip():
        desc_lines.append(f"Notes: {payload.notes.strip()}")

    t = SupportTicket(
        ticket_number=_next_ticket_number(db),
        user_id=None,
        company_id=None,
        category="general",
        priority="high",
        status="open",
        subject=f"Demo Request: {mods_label} — {payload.company_name.strip()}",
        description="\n".join(desc_lines),
        sla_due_at=datetime.now(timezone.utc) + timedelta(hours=6),
    )
    db.add(t)
    db.flush()

    meta = {
        "preferred_channel": pref_ch,
        "contact_name": payload.full_name.strip(),
        "contact_email": payload.work_email.strip(),
        "contact_phone": (payload.phone or "").strip(),
        "company_name": payload.company_name.strip(),
        "messages": [
            {
                "id": str(uuid.uuid4()),
                "sender_role": "employer",
                "sender_id": None,
                "sender_name": payload.full_name.strip(),
                "sender_email": payload.work_email.strip(),
                "channel": pref_ch,
                "subject": f"Demo Request — {mods_label}",
                "body": "\n".join(desc_lines),
                "is_internal": False,
                "created_at": _now_iso(),
            }
        ],
        "tags": ["demo_request", *[m.lower() for m in selected]],
        "demo_modules": selected,
        "company_size": payload.company_size,
        "preferred_date": payload.preferred_date,
    }
    _save_meta(db, t.id, meta)

    for admin in _get_platform_admin_users(db):
        notify_user(
            db,
            admin.id,
            "demo_request_created",
            f"New Demo Request ({mods_label}) — {payload.company_name.strip()}",
            f"{payload.full_name.strip()} ({payload.work_email.strip()}) requested a live demo.",
            "/support",
        )
    db.commit()
    return ok({
        "ticket_number": t.ticket_number,
        "modules": selected,
        "company_name": payload.company_name.strip(),
    }, f"Demo request received! Reference #{t.ticket_number}")
