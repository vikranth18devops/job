"""Job Applications, Status Timeline, Withdrawal & Employer Application Review API."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.ai_engine import compute_skill_match
from app.core.config import settings
from app.core.database import get_db
from app.core.deps import AuthContext, enforce_company_scope, get_current_auth, log_audit, notify_user, require_permission
from app.core.responses import AppError, ok
from app.core.storage import read_local_file, save_upload
from app.core.types import new_uuid
from app.models import (
    Application,
    ApplicationAnswer,
    ApplicationStatusHistory,
    CandidateProfile,
    Company,
    Job,
    PlatformSetting,
    Resume,
    User,
)

router = APIRouter(prefix="/applications", tags=["Applications"])


class ApplyIn(BaseModel):
    job_id: str
    resume_id: Optional[str] = None
    cover_letter: Optional[str] = None
    source: str = "portal"
    answers: list[dict] = []


class WithdrawIn(BaseModel):
    reason: Optional[str] = None


@router.post("", status_code=201)
def apply_to_job(payload: ApplyIn, auth: AuthContext = Depends(require_permission("candidate:apply")), db: Session = Depends(get_db)):
    job = db.query(Job).filter_by(id=payload.job_id, is_deleted=False, status="published").first()
    if not job:
        raise AppError("Job is unavailable or closed for applications", 404, "JOB_UNAVAILABLE")

    cand = db.query(CandidateProfile).filter_by(user_id=auth.user.id).first()
    if not cand:
        cand = CandidateProfile(user_id=auth.user.id)
        db.add(cand)
        db.flush()

    existing = db.query(Application).filter_by(job_id=job.id, candidate_id=cand.id).first()
    if existing:
        raise AppError("You have already applied to this position", 409, "DUPLICATE_APPLICATION")

    resume_id = payload.resume_id
    if not resume_id:
        primary = db.query(Resume).filter_by(candidate_id=cand.id, is_primary=True, is_deleted=False).first()
        resume_id = primary.id if primary else None

    match = compute_skill_match(
        db,
        [s.name for s in cand.skills],
        cand.total_experience_years,
        [s.name for s in job.skills],
        job.min_experience,
        job.max_experience,
        job_id=job.id,
        candidate_id=cand.id,
        user_id=auth.user.id,
        company_id=job.company_id,
    )

    app_row = Application(
        job_id=job.id,
        company_id=job.company_id,
        candidate_id=cand.id,
        resume_id=resume_id,
        assigned_recruiter_id=job.recruiter_id,
        status="applied",
        current_stage_code="new_applications",
        cover_letter=payload.cover_letter,
        source=payload.source,
        match_score=match["score"],
        match_explanation=match,
    )
    db.add(app_row)
    db.flush()

    for ans in payload.answers:
        if ans.get("question_text") and ans.get("answer_text") is not None:
            db.add(ApplicationAnswer(
                application_id=app_row.id,
                question_id=ans.get("question_id"),
                question_text=ans["question_text"],
                answer_text=str(ans["answer_text"]),
            ))

    db.add(ApplicationStatusHistory(
        application_id=app_row.id,
        previous_status=None,
        new_status="applied",
        changed_by_id=auth.user.id,
        note="Application submitted",
    ))
    job.applications_count += 1

    comp = db.query(Company).filter_by(id=job.company_id).first()
    notify_user(db, auth.user.id, "application_received", f"Applied to {job.title}", f"Your application to {comp.name if comp else 'the company'} has been received.", "/applications", send_email=True, recipient_email=auth.user.email)
    if job.recruiter_id:
        notify_user(db, job.recruiter_id, "application_received", "New Candidate Applied", f"{auth.user.full_name} applied to {job.title}.", "/applications")

    log_audit(db, "application.submitted", "application", app_row.id, auth=auth, company_id=job.company_id, new_value={"job_id": job.id})
    db.commit()
    return ok({"id": app_row.id, "status": app_row.status, "match_score": match["score"], "compatibility": match}, "Application submitted successfully")


@router.get("/mine")
def my_applications(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    from app.core.mock_data import filter_applications
    from app.models import PlatformSetting

    cand = db.query(CandidateProfile).filter_by(user_id=auth.user.id).first()
    items = []
    seen_app_ids: set[str] = set()
    seen_req_ids: set[str] = set()

    if cand:
        rows = filter_applications(db.query(Application).filter_by(candidate_id=cand.id), db).order_by(Application.created_at.desc()).all()
        for a in rows:
            job = db.query(Job).filter_by(id=a.job_id).first()
            comp = db.query(Company).filter_by(id=a.company_id).first()
            hist = db.query(ApplicationStatusHistory).filter_by(application_id=a.id).order_by(ApplicationStatusHistory.created_at.asc()).all()
            seen_app_ids.add(a.id)
            items.append({
                "id": a.id,
                "job_id": a.job_id,
                "job_title": job.title if job else "Removed role",
                "company_name": comp.name if comp else "",
                "city": job.city if job else "",
                "work_mode": job.work_mode if job else "",
                "status": a.status,
                "current_stage_code": a.current_stage_code,
                "match_score": a.match_score,
                "cover_letter": a.cover_letter,
                "created_at": a.created_at.isoformat(),
                "timeline": [{"previous_status": h.previous_status, "new_status": h.new_status, "note": h.note, "at": h.created_at.isoformat()} for h in hist],
            })

    # Merge sourced / lifecycle REQ-ID requests so Start Screening immediately shows in Candidate Applications
    user_email_lc = (auth.user.email or "").lower()
    for ps in db.query(PlatformSetting).filter(PlatformSetting.key.like("lifecycle_bgv:%")).all():
        data = ps.value_json if isinstance(ps.value_json, dict) else {}
        cid = data.get("company_id") or ps.key.split(":", 1)[-1]
        comp = db.query(Company).filter_by(id=cid).first()
        comp_name = comp.name if comp else "Hiring Company"
        for req in data.get("requests", []):
            is_match = (req.get("candidate_email") or "").lower() == user_email_lc or (cand and req.get("candidate_profile_id") == cand.id)
            if not is_match:
                continue
            rid = req.get("recruitment_request_id")
            if rid:
                seen_req_ids.add(rid)
            safe_timeline = [
                {
                    "previous_status": h.get("previous_status"),
                    "new_status": h.get("current_status"),
                    "note": h.get("candidate_remarks") or "",
                    "at": h.get("updated_at"),
                }
                for h in (req.get("history") or [])
            ]
            app_id = req.get("application_id")
            req_job_lc = (req.get("job_title") or "").strip().lower()
            req_comp_lc = (comp_name or "").strip().lower()
            existing = None
            if app_id and app_id in seen_app_ids:
                existing = next((x for x in items if x["id"] == app_id), None)
            if not existing and req_job_lc:
                existing = next(
                    (
                        x for x in items
                        if (x.get("job_title") or "").strip().lower() == req_job_lc
                        and (not req_comp_lc or (x.get("company_name") or "").strip().lower() == req_comp_lc)
                    ),
                    None,
                )
            if not existing and rid:
                existing = next((x for x in items if x.get("recruitment_request_id") == rid), None)
            if existing:
                existing["recruitment_request_id"] = rid or existing.get("recruitment_request_id")
                existing["lifecycle_status"] = req.get("status")
                if req.get("status"):
                    existing["status"] = req.get("status")
                existing["offer_released"] = bool(existing.get("offer_released") or req.get("offer") or req.get("status") in ("Offer Released", "Offer Accepted", "Offer Confirmed"))
                if safe_timeline:
                    existing["timeline"] = safe_timeline
                continue
            # Sourced directly from Candidate Search → Start Screening (no prior Application row)
            items.insert(0, {
                "id": req.get("id"),
                "job_id": req.get("job_id") or "",
                "job_title": req.get("job_title") or "Open Role",
                "company_name": comp_name,
                "city": (comp.city if comp else "") or "Hybrid",
                "work_mode": "hybrid",
                "status": req.get("status") or "Screening in Progress",
                "current_stage_code": (req.get("status") or "screening").lower().replace(" ", "_"),
                "recruitment_request_id": rid,
                "lifecycle_status": req.get("status"),
                "offer_released": bool(req.get("offer") or req.get("status") in ("Offer Released", "Offer Accepted", "Offer Confirmed")),
                "match_score": req.get("match_score") or 85,
                "cover_letter": None,
                "created_at": req.get("created_at") or req.get("updated_at"),
                "timeline": safe_timeline,
            })

    return ok(items)


@router.post("/{application_id}/withdraw")
def withdraw_application(application_id: str, payload: WithdrawIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cand = db.query(CandidateProfile).filter_by(user_id=auth.user.id).first()
    a = db.query(Application).filter_by(id=application_id, candidate_id=cand.id if cand else "__none__").first()
    if not a:
        raise AppError("Application not found", 404, "NOT_FOUND")
    if a.status in ("withdrawn", "rejected", "offer_accepted"):
        raise AppError(f"Cannot withdraw application in '{a.status}' state", 400, "INVALID_TRANSITION")
    prev = a.status
    a.status = "withdrawn"
    db.add(ApplicationStatusHistory(application_id=a.id, previous_status=prev, new_status="withdrawn", changed_by_id=auth.user.id, note=payload.reason or "Withdrawn by candidate"))
    db.commit()
    return ok({"id": a.id, "status": a.status}, "Application withdrawn")


@router.get("/employer")
def employer_applications(
    job_id: Optional[str] = None,
    stage: Optional[str] = None,
    status: Optional[str] = None,
    auth: AuthContext = Depends(require_permission("ats:view")),
    db: Session = Depends(get_db),
):
    if not auth.company_id:
        raise AppError("No company workspace", 400, "NO_COMPANY")
    from app.core.mock_data import filter_applications
    query = filter_applications(db.query(Application).filter_by(company_id=auth.company_id), db)
    if job_id:
        query = query.filter_by(job_id=job_id)
    if stage:
        query = query.filter_by(current_stage_code=stage)
    if status:
        query = query.filter_by(status=status)

    rows = query.order_by(Application.created_at.desc()).all()
    items = []
    for a in rows:
        job = db.query(Job).filter_by(id=a.job_id).first()
        cand = db.query(CandidateProfile).filter_by(id=a.candidate_id).first()
        u = db.query(User).filter_by(id=cand.user_id).first() if cand else None
        items.append({
            "id": a.id,
            "job_id": a.job_id,
            "job_title": job.title if job else "",
            "candidate_id": a.candidate_id,
            "candidate_name": u.full_name if u else "Candidate",
            "candidate_email": u.email if u else "",
            "candidate_headline": cand.headline if cand else "",
            "candidate_city": cand.city if cand else "",
            "experience_years": cand.total_experience_years if cand else 0,
            "skills": [s.name for s in cand.skills] if cand else [],
            "resume_id": a.resume_id,
            "status": a.status,
            "current_stage_code": a.current_stage_code,
            "source": a.source,
            "match_score": a.match_score,
            "match_explanation": a.match_explanation or {},
            "screening_score": a.screening_score,
            "notes_count": len(a.notes),
            "created_at": a.created_at.isoformat(),
        })
    return ok(items)


@router.get("/{application_id}")
def get_application_detail(application_id: str, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    a = db.query(Application).filter_by(id=application_id).first()
    if not a:
        raise AppError("Application not found", 404, "NOT_FOUND")
    cand = db.query(CandidateProfile).filter_by(id=a.candidate_id).first()
    is_owner_candidate = bool(cand and cand.user_id == auth.user.id)
    if not is_owner_candidate:
        enforce_company_scope(auth, a.company_id)

    job = db.query(Job).filter_by(id=a.job_id).first()
    u = db.query(User).filter_by(id=cand.user_id).first() if cand else None
    hist = db.query(ApplicationStatusHistory).filter_by(application_id=a.id).order_by(ApplicationStatusHistory.created_at.asc()).all()
    resp = {
        "id": a.id,
        "job_title": job.title if job else "",
        "candidate_name": u.full_name if u else "",
        "status": a.status,
        "current_stage_code": a.current_stage_code,
        "cover_letter": a.cover_letter,
        "match_score": a.match_score,
        "match_explanation": a.match_explanation,
        "answers": [{"question": ans.question_text, "answer": ans.answer_text} for ans in a.answers],
        "timeline": [{"previous_status": h.previous_status, "new_status": h.new_status, "note": h.note, "at": h.created_at.isoformat()} for h in hist],
    }
    if not is_owner_candidate:
        resp["notes"] = [{"id": n.id, "content": n.content, "created_at": n.created_at.isoformat()} for n in a.notes]
    return ok(resp)


def _app_email_history_key(application_id: str) -> str:
    return f"app_emails:{application_id}"


@router.get("/email-attachments/{filename}")
def serve_email_attachment(filename: str):
    raw, name = read_local_file(f"email_attachments/{filename}")
    ext = name.lower().rsplit(".", 1)[-1] if "." in name else ""
    mime = {
        "pdf": "application/pdf",
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "webp": "image/webp",
        "doc": "application/msword",
        "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "txt": "text/plain",
    }.get(ext, "application/octet-stream")
    return Response(content=raw, media_type=mime, headers={"Content-Disposition": f'inline; filename="{name}"'})


@router.get("/{application_id}/emails")
def list_application_emails(
    application_id: str,
    auth: AuthContext = Depends(require_permission("ats:view")),
    db: Session = Depends(get_db),
):
    a = db.query(Application).filter_by(id=application_id).first()
    if not a:
        raise AppError("Application not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, a.company_id)
    ps = db.query(PlatformSetting).filter_by(key=_app_email_history_key(a.id)).first()
    history = ps.value_json if (ps and isinstance(ps.value_json, list)) else []
    return ok({"smtp_configured": settings.is_smtp_configured, "history": history})


@router.post("/{application_id}/send-email", status_code=201)
async def send_application_email(
    application_id: str,
    request: Request,
    subject: str = Form(...),
    body: str = Form(...),
    template: str = Form("status_update"),
    include_offer_letter: bool = Form(False),
    include_annexure: bool = Form(False),
    include_salary_breakup: bool = Form(False),
    offer_payload_json: Optional[str] = Form(None),
    files: list[UploadFile] = File(default=[]),
    auth: AuthContext = Depends(require_permission("ats:manage")),
    db: Session = Depends(get_db),
):
    """Send candidate email + generated document pack (Offer Letter, Annexure, Salary Breakup) + custom attachments."""
    a = db.query(Application).filter_by(id=application_id).first()
    if not a:
        raise AppError("Application not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, a.company_id)
    if not subject.strip() or not body.strip():
        raise AppError("Subject and message body are required.", 400, "MISSING_EMAIL_CONTENT")

    cand = db.query(CandidateProfile).filter_by(id=a.candidate_id).first()
    u = db.query(User).filter_by(id=cand.user_id).first() if cand else None
    job = db.query(Job).filter_by(id=a.job_id).first()
    company = db.query(Company).filter_by(id=a.company_id).first()
    if not u:
        raise AppError("Candidate user record not found", 404, "CANDIDATE_NOT_FOUND")

    offer_data: dict = {}
    if offer_payload_json:
        try:
            offer_data = json.loads(offer_payload_json)
        except Exception:
            offer_data = {}

    base_url = str(request.base_url).rstrip("/")
    uploaded_attachments = []
    for f in files:
        if not f or not f.filename:
            continue
        meta = await save_upload(f, subdir="email_attachments")
        uploaded_attachments.append({
            "filename": meta["original_name"],
            "stored_name": meta["stored_name"],
            "size_bytes": meta["size_bytes"],
            "url": f"{base_url}/api/v1/applications/email-attachments/{meta['stored_name']}",
        })

    generated_docs = []
    if include_offer_letter:
        generated_docs.append("Offer Letter")
    if include_annexure:
        generated_docs.append("Annexure A — Terms & Conditions")
    if include_salary_breakup:
        generated_docs.append("Annexure B — Salary Breakup")

    docs_note = ""
    if generated_docs or uploaded_attachments:
        all_names = generated_docs + [x["filename"] for x in uploaded_attachments]
        docs_note = f" Documents included: {', '.join(all_names)}."

    notify_user(
        db,
        user_id=u.id,
        event_type=f"application.email.{template}",
        title=subject.strip(),
        body=body.strip() + docs_note,
        action_url="/applications",
        send_email=settings.is_smtp_configured,
        recipient_email=u.email,
    )

    record = {
        "id": new_uuid(),
        "sent_at": datetime.now(timezone.utc).isoformat(),
        "sent_by_name": auth.user.full_name,
        "sent_by_email": auth.user.email,
        "to_email": u.email,
        "to_name": u.full_name,
        "job_title": job.title if job else "",
        "company_name": company.name if company else "",
        "template": template,
        "stage_at_send": a.current_stage_code,
        "subject": subject.strip(),
        "body": body.strip(),
        "generated_docs": generated_docs,
        "attachments": uploaded_attachments,
        "offer_data": offer_data if (include_offer_letter or include_annexure or include_salary_breakup) else None,
        "delivery_channel": "smtp_and_in_app" if settings.is_smtp_configured else "in_app_logged",
        "smtp_configured": settings.is_smtp_configured,
    }

    key = _app_email_history_key(a.id)
    ps = db.query(PlatformSetting).filter_by(key=key).first()
    hist = list(ps.value_json) if (ps and isinstance(ps.value_json, list)) else []
    hist.insert(0, record)
    if ps:
        ps.value_json = hist[:50]
    else:
        db.add(PlatformSetting(key=key, category="app_email", value_json=hist[:50], description=f"Email & document pack history for application {a.id}"))

    log_audit(
        db,
        "application.email.sent",
        "application",
        a.id,
        auth=auth,
        company_id=a.company_id,
        new_value={
            "to": u.email,
            "template": template,
            "subject": subject.strip(),
            "generated_docs": generated_docs,
            "attachment_count": len(uploaded_attachments),
            "smtp_configured": settings.is_smtp_configured,
        },
    )
    db.commit()

    msg = (
        f"Email sent to {u.email} with {len(generated_docs) + len(uploaded_attachments)} document(s)."
        if settings.is_smtp_configured
        else f"Document pack & in-app notice delivered to {u.email} (SMTP not configured — add SMTP_HOST to send live emails)."
    )
    return ok(record, msg)
