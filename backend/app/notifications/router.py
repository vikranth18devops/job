"""Notifications, Direct Messages & Support Tickets API."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import AuthContext, get_current_auth
from app.core.responses import AppError, ok
from app.core.types import new_uuid
from app.models import Message, Notification, NotificationPreference, SupportTicket, TicketComment

router = APIRouter(tags=["Notifications & Support"])


class MessageIn(BaseModel):
    recipient_user_id: str
    application_id: Optional[str] = None
    subject: Optional[str] = None
    body: str


class TicketIn(BaseModel):
    category: str = "general"
    priority: str = "medium"
    subject: str
    description: str


class TicketCommentIn(BaseModel):
    body: str


class PrefIn(BaseModel):
    email_enabled: bool = True
    sms_enabled: bool = False
    whatsapp_enabled: bool = False
    push_enabled: bool = True
    in_app_enabled: bool = True


@router.get("/notifications")
def list_notifications(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(Notification).filter_by(user_id=auth.user.id).order_by(Notification.created_at.desc()).limit(40).all()
    unread = sum(1 for r in rows if not r.is_read)
    return ok({
        "unread_count": unread,
        "items": [
            {
                "id": r.id, "event_type": r.event_type, "title": r.title, "body": r.body,
                "action_url": r.action_url, "is_read": r.is_read, "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
    })


@router.post("/notifications/{notif_id}/read")
def mark_read(notif_id: str, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    n = db.query(Notification).filter_by(id=notif_id, user_id=auth.user.id).first()
    if n:
        n.is_read = True
        n.read_at = datetime.now(timezone.utc)
        db.commit()
    return ok(None, "Marked as read")


@router.post("/notifications/read-all")
def mark_all_read(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    db.query(Notification).filter_by(user_id=auth.user.id, is_read=False).update({"is_read": True, "read_at": datetime.now(timezone.utc)})
    db.commit()
    return ok(None, "All notifications marked as read")


@router.put("/notifications/preferences")
def update_notif_prefs(payload: PrefIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    pref = db.query(NotificationPreference).filter_by(user_id=auth.user.id).first()
    if pref:
        for k, v in payload.model_dump().items():
            setattr(pref, k, v)
    else:
        db.add(NotificationPreference(user_id=auth.user.id, **payload.model_dump()))
    db.commit()
    return ok(payload.model_dump(), "Notification preferences updated")


@router.get("/messages")
def list_messages(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = (
        db.query(Message)
        .filter((Message.sender_user_id == auth.user.id) | (Message.recipient_user_id == auth.user.id))
        .order_by(Message.created_at.desc())
        .limit(50)
        .all()
    )
    return ok([{"id": m.id, "sender_user_id": m.sender_user_id, "recipient_user_id": m.recipient_user_id, "subject": m.subject, "body": m.body, "is_read": m.is_read, "created_at": m.created_at.isoformat()} for m in rows])


@router.post("/messages", status_code=201)
def send_message(payload: MessageIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    m = Message(sender_user_id=auth.user.id, **payload.model_dump())
    db.add(m)
    db.commit()
    return ok({"id": m.id}, "Message sent")


@router.get("/support/tickets")
def my_tickets(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(SupportTicket).filter_by(user_id=auth.user.id).order_by(SupportTicket.created_at.desc()).all()
    return ok([
        {
            "id": t.id, "ticket_number": t.ticket_number, "category": t.category,
            "priority": t.priority, "status": t.status, "subject": t.subject,
            "description": t.description, "resolution_notes": t.resolution_notes,
            "created_at": t.created_at.isoformat(),
        }
        for t in rows
    ])


@router.post("/support/tickets", status_code=201)
def create_ticket(payload: TicketIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    t = SupportTicket(
        ticket_number=f"HS-TKT-{new_uuid()[:5].upper()}",
        user_id=auth.user.id, company_id=auth.company_id,
        sla_due_at=datetime.now(timezone.utc) + timedelta(hours=24),
        **payload.model_dump(),
    )
    db.add(t)
    db.commit()
    return ok({"id": t.id, "ticket_number": t.ticket_number}, "Support ticket opened")


@router.post("/support/tickets/{ticket_id}/comments", status_code=201)
def add_ticket_comment(ticket_id: str, payload: TicketCommentIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    t = db.query(SupportTicket).filter_by(id=ticket_id).first()
    if not t:
        raise AppError("Ticket not found", 404, "NOT_FOUND")
    c = TicketComment(ticket_id=t.id, author_user_id=auth.user.id, body=payload.body)
    db.add(c)
    db.commit()
    return ok({"id": c.id}, "Comment added")
