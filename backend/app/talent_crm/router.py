"""Talent CRM, Offer Management & Onboarding Checklists API."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import AuthContext, enforce_company_scope, get_current_auth, notify_user, require_permission
from app.core.responses import AppError, ok
from app.models import (
    Application,
    CandidateProfile,
    Company,
    CompanyMember,
    Job,
    Offer,
    OnboardingChecklist,
    OnboardingTask,
    PlatformSetting,
    TalentPool,
    TalentPoolMember,
    User,
)

router = APIRouter(tags=["Talent CRM, Offers & Onboarding"])


class PoolIn(BaseModel):
    name: str
    description: Optional[str] = None
    segment: str = "Engineering"


class PoolMemberIn(BaseModel):
    candidate_id: str
    note: Optional[str] = None
    engagement_status: str = "warm"


class OfferIn(BaseModel):
    application_id: str
    designation: str
    compensation_annual: int
    currency: str = "INR"
    bonus_details: Optional[str] = None
    joining_date: Optional[str] = None
    offer_letter_body: Optional[str] = None


class OfferRespondIn(BaseModel):
    decision: str  # accepted | rejected


class OnboardingTaskToggleIn(BaseModel):
    is_completed: bool


@router.get("/talent-crm/pools")
def list_pools(auth: AuthContext = Depends(require_permission("crm:manage")), db: Session = Depends(get_db)):
    pools = db.query(TalentPool).filter_by(company_id=auth.company_id).all()
    out = []
    for p in pools:
        members = []
        for m in p.members:
            cp = db.query(CandidateProfile).filter_by(id=m.candidate_id).first()
            u = db.query(User).filter_by(id=cp.user_id).first() if cp else None
            members.append({
                "id": m.id, "candidate_id": m.candidate_id,
                "candidate_name": u.full_name if u else "",
                "headline": cp.headline if cp else "",
                "note": m.note, "engagement_status": m.engagement_status,
            })
        out.append({"id": p.id, "name": p.name, "description": p.description, "segment": p.segment, "members": members})
    return ok(out)


@router.post("/talent-crm/pools", status_code=201)
def create_pool(payload: PoolIn, auth: AuthContext = Depends(require_permission("crm:manage")), db: Session = Depends(get_db)):
    p = TalentPool(company_id=auth.company_id, created_by_id=auth.user.id, **payload.model_dump())
    db.add(p)
    db.commit()
    return ok({"id": p.id, "name": p.name}, "Talent pool created")


@router.post("/talent-crm/pools/{pool_id}/members", status_code=201)
def add_pool_member(pool_id: str, payload: PoolMemberIn, auth: AuthContext = Depends(require_permission("crm:manage")), db: Session = Depends(get_db)):
    p = db.query(TalentPool).filter_by(id=pool_id).first()
    if not p:
        raise AppError("Pool not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, p.company_id)
    existing = db.query(TalentPoolMember).filter_by(pool_id=pool_id, candidate_id=payload.candidate_id).first()
    if existing:
        existing.note = payload.note
        existing.engagement_status = payload.engagement_status
    else:
        db.add(TalentPoolMember(pool_id=pool_id, **payload.model_dump()))
    db.commit()
    return ok(None, "Candidate added to talent pool")


def _offer_copy_key(user_id: str, offer_id: str) -> str:
    return f"candidate_offer_copy:{user_id}:{offer_id}"


def _build_offer_copy_snapshot(db: Session, o: Offer, cp: CandidateProfile | None, u: User | None, c: Company | None, j: Job | None) -> dict:
    """Build a complete self-contained copy of the offer pack (template, Annexures A/B, signatures, sent docs)."""
    # 1. Check any sent offer email pack from recruiter
    email_ps = db.query(PlatformSetting).filter_by(key=f"app_emails:{o.application_id}").first()
    email_hist = email_ps.value_json if (email_ps and isinstance(email_ps.value_json, list)) else []
    offer_packs = [h for h in email_hist if isinstance(h, dict) and (h.get("generated_docs") or h.get("attachments"))]
    latest_pack = offer_packs[0] if offer_packs else (email_hist[0] if email_hist else None)

    # 2. Load company default offer template (10-page MNC pack + HR & Owner signatures)
    tpl_ps = db.query(PlatformSetting).filter_by(key=f"offer_templates:{o.company_id}").first()
    tpl_list = tpl_ps.value_json if (tpl_ps and isinstance(tpl_ps.value_json, list)) else []
    matched_tpl = None
    if latest_pack and isinstance(latest_pack.get("offer_data"), dict) and latest_pack["offer_data"].get("template_id"):
        tid = latest_pack["offer_data"]["template_id"]
        matched_tpl = next((t for t in tpl_list if t.get("id") == tid), None)
    if not matched_tpl:
        matched_tpl = next((t for t in tpl_list if t.get("is_default")), tpl_list[0] if tpl_list else None)

    if not matched_tpl and c:
        from app.employers.offer_templates import build_default_mnc_template
        matched_tpl = build_default_mnc_template(c.name, c.company_code or "CMP", c.city or "Bengaluru")

    return {
        "captured_at": datetime.now(timezone.utc).isoformat(),
        "offer_id": o.id,
        "status": o.status,
        "company_name": c.name if c else "",
        "company_code": c.company_code if c else "",
        "company_city": c.city if c else "",
        "company_logo_url": c.logo_url if c else None,
        "company_brand_color": c.brand_color if c else None,
        "candidate_name": u.full_name if u else "",
        "candidate_email": u.email if u else "",
        "designation": o.designation,
        "job_title": j.title if j else o.designation,
        "compensation_annual": o.compensation_annual,
        "currency": o.currency,
        "bonus_details": o.bonus_details,
        "joining_date": o.joining_date,
        "offer_letter_body": o.offer_letter_body,
        "required_documents": o.required_documents or [],
        "released_at": o.released_at.isoformat() if o.released_at else None,
        "responded_at": o.responded_at.isoformat() if o.responded_at else None,
        "template_name": matched_tpl.get("name") if matched_tpl else "Standard Offer Pack",
        "pages": matched_tpl.get("pages", []) if matched_tpl else [],
        "salary_breakup_pcts": matched_tpl.get("salary_breakup_pcts", []) if matched_tpl else [],
        "hr_signatory_name": (latest_pack.get("offer_data", {}) or {}).get("hr_signatory_name") if latest_pack else (matched_tpl.get("hr_signatory_name") if matched_tpl else "HR Head"),
        "hr_signatory_title": (latest_pack.get("offer_data", {}) or {}).get("hr_signatory_title") if latest_pack else (matched_tpl.get("hr_signatory_title") if matched_tpl else "People & Talent Acquisition"),
        "hr_signature_data_url": (latest_pack.get("offer_data", {}) or {}).get("hr_signature_data_url") if latest_pack else (matched_tpl.get("hr_signature_data_url") if matched_tpl else None),
        "owner_signatory_name": (latest_pack.get("offer_data", {}) or {}).get("owner_signatory_name") if latest_pack else (matched_tpl.get("owner_signatory_name") if matched_tpl else "Managing Director"),
        "owner_signatory_title": (latest_pack.get("offer_data", {}) or {}).get("owner_signatory_title") if latest_pack else (matched_tpl.get("owner_signatory_title") if matched_tpl else "Company Owner"),
        "owner_signature_data_url": (latest_pack.get("offer_data", {}) or {}).get("owner_signature_data_url") if latest_pack else (matched_tpl.get("owner_signature_data_url") if matched_tpl else None),
        "sent_offer_data": latest_pack.get("offer_data") if latest_pack else None,
        "sent_attachments": [
            att for pack in offer_packs for att in (pack.get("attachments") or [])
        ],
    }


def _persist_offer_copy(db: Session, user_id: str, snapshot: dict) -> None:
    key = _offer_copy_key(user_id, snapshot["offer_id"])
    ps = db.query(PlatformSetting).filter_by(key=key).first()
    if ps:
        ps.value_json = snapshot
    else:
        db.add(PlatformSetting(
            key=key,
            category="candidate_offer_copy",
            value_json=snapshot,
            description=f"Immutable candidate copy of offer {snapshot['offer_id']}",
        ))


@router.get("/offers")
def list_offers(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if auth.user.user_type == "candidate":
        cp = db.query(CandidateProfile).filter_by(user_id=auth.user.id).first()
        rows = db.query(Offer).filter_by(candidate_id=cp.id if cp else "__none__").order_by(Offer.created_at.desc()).all()
    else:
        rows = db.query(Offer).filter_by(company_id=auth.company_id).order_by(Offer.created_at.desc()).all()
    items = []
    for o in rows:
        cp = db.query(CandidateProfile).filter_by(id=o.candidate_id).first()
        u = db.query(User).filter_by(id=cp.user_id).first() if cp else None
        c = db.query(Company).filter_by(id=o.company_id).first()
        j = db.query(Job).filter_by(id=o.job_id).first()

        # Prefer saved immutable copy when available (guaranteed preserved after acceptance)
        saved_ps = db.query(PlatformSetting).filter_by(key=_offer_copy_key(u.id, o.id)).first() if u else None
        if saved_ps and isinstance(saved_ps.value_json, dict):
            copy_doc = {**saved_ps.value_json, "status": o.status, "responded_at": o.responded_at.isoformat() if o.responded_at else saved_ps.value_json.get("responded_at")}
            has_saved_copy = True
        else:
            copy_doc = _build_offer_copy_snapshot(db, o, cp, u, c, j)
            has_saved_copy = False

        items.append({
            "id": o.id,
            "application_id": o.application_id,
            "designation": o.designation,
            "company_name": c.name if c else "",
            "company_code": c.company_code if c else "",
            "company_city": c.city if c else "",
            "company_logo_url": c.logo_url if c else None,
            "company_brand_color": c.brand_color if c else None,
            "job_title": j.title if j else "",
            "candidate_name": u.full_name if u else "",
            "compensation_annual": o.compensation_annual,
            "currency": o.currency,
            "bonus_details": o.bonus_details,
            "joining_date": o.joining_date,
            "offer_letter_body": o.offer_letter_body,
            "required_documents": o.required_documents or [],
            "status": o.status,
            "released_at": o.released_at.isoformat() if o.released_at else None,
            "responded_at": o.responded_at.isoformat() if o.responded_at else None,
            "has_saved_copy": has_saved_copy,
            "offer_copy": copy_doc,
        })
    return ok(items)


@router.post("/offers", status_code=201)
def create_offer(payload: OfferIn, auth: AuthContext = Depends(require_permission("offers:manage")), db: Session = Depends(get_db)):
    a = db.query(Application).filter_by(id=payload.application_id).first()
    if not a:
        raise AppError("Application not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, a.company_id)
    o = Offer(
        company_id=a.company_id, application_id=a.id, job_id=a.job_id, candidate_id=a.candidate_id,
        designation=payload.designation, compensation_annual=payload.compensation_annual,
        currency=payload.currency, bonus_details=payload.bonus_details, joining_date=payload.joining_date,
        offer_letter_body=payload.offer_letter_body or f"We are pleased to extend an offer for the position of {payload.designation}.",
        status="released", released_at=datetime.now(timezone.utc), approved_by_id=auth.user.id,
        required_documents=["Government ID", "Previous Experience Letters", "Educational Transcripts"],
    )
    db.add(o)
    a.status = "offer_released"
    a.current_stage_code = "offer_released"
    cp = db.query(CandidateProfile).filter_by(id=a.candidate_id).first()
    team_member_created = False
    team_member_id = None
    if cp:
        existing_cm = db.query(CompanyMember).filter_by(company_id=a.company_id, user_id=cp.user_id).first()
        if not existing_cm:
            cm = CompanyMember(
                company_id=a.company_id,
                user_id=cp.user_id,
                role_code="interviewer",
                title=f"{payload.designation} (Offer Released)",
                is_active=True,
            )
            db.add(cm)
            db.flush()
            team_member_created = True
            team_member_id = cm.id
        else:
            team_member_id = existing_cm.id
        # Save a candidate portal copy immediately on release
        cand_u = db.query(User).filter_by(id=cp.user_id).first()
        comp_row = db.query(Company).filter_by(id=a.company_id).first()
        job_row = db.query(Job).filter_by(id=a.job_id).first()
        snap = _build_offer_copy_snapshot(db, o, cp, cand_u, comp_row, job_row)
        _persist_offer_copy(db, cp.user_id, snap)
        notify_user(db, cp.user_id, "offer_released", "Congratulations! Offer Released", f"You received an offer for {payload.designation}. A copy is saved in My Applications & Offers.", "/applications")
    db.commit()
    return ok({
        "id": o.id,
        "status": o.status,
        "team_member_created": team_member_created,
        "team_member_id": team_member_id,
    }, "Offer released and candidate profile added to Team Management")


@router.post("/offers/{offer_id}/respond")
def respond_offer(offer_id: str, payload: OfferRespondIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if payload.decision not in ("accepted", "rejected"):
        raise AppError("Decision must be accepted or rejected", 400, "INVALID_DECISION")
    cp = db.query(CandidateProfile).filter_by(user_id=auth.user.id).first()
    o = db.query(Offer).filter_by(id=offer_id, candidate_id=cp.id if cp else "__none__").first()
    if not o:
        raise AppError("Offer not found", 404, "NOT_FOUND")
    o.status = payload.decision
    o.responded_at = datetime.now(timezone.utc)
    a = db.query(Application).filter_by(id=o.application_id).first()
    if a:
        a.status = "offer_accepted" if payload.decision == "accepted" else "offer_rejected"
        if payload.decision == "accepted":
            a.current_stage_code = "offer_accepted"
            if cp:
                existing_cm = db.query(CompanyMember).filter_by(company_id=o.company_id, user_id=cp.user_id).first()
                if not existing_cm:
                    db.add(CompanyMember(
                        company_id=o.company_id,
                        user_id=cp.user_id,
                        role_code="interviewer",
                        title=o.designation,
                        is_active=True,
                    ))
                elif existing_cm.title and "(Offer Released)" in existing_cm.title:
                    existing_cm.title = o.designation
            ob = OnboardingChecklist(company_id=o.company_id, offer_id=o.id, candidate_id=o.candidate_id, joining_date=o.joining_date)
            db.add(ob)
            db.flush()
            for ttitle, tcat in [("Upload signed offer letter", "documents"), ("Submit PAN/ID verification", "documents"), ("IT laptop & workspace setup", "it")]:
                db.add(OnboardingTask(checklist_id=ob.id, title=ttitle, category=tcat))
            # Persist permanent accepted offer copy in the candidate portal
            if cp:
                cand_u = db.query(User).filter_by(id=cp.user_id).first()
                comp_row = db.query(Company).filter_by(id=o.company_id).first()
                job_row = db.query(Job).filter_by(id=o.job_id).first()
                snap = _build_offer_copy_snapshot(db, o, cp, cand_u, comp_row, job_row)
                snap["accepted_at"] = o.responded_at.isoformat()
                _persist_offer_copy(db, cp.user_id, snap)
                notify_user(db, cp.user_id, "offer_accepted_copy", "Offer Accepted — Copy Saved", f"Your accepted offer letter pack for {o.designation} is permanently saved in My Applications & Offers.", "/applications")
    db.commit()
    return ok({"id": o.id, "status": o.status, "copy_saved": payload.decision == "accepted"}, f"Offer {payload.decision}")


@router.get("/onboarding")
def list_onboarding(auth: AuthContext = Depends(require_permission("onboarding:manage")), db: Session = Depends(get_db)):
    rows = db.query(OnboardingChecklist).filter_by(company_id=auth.company_id).all()
    out = []
    for ob in rows:
        cp = db.query(CandidateProfile).filter_by(id=ob.candidate_id).first()
        u = db.query(User).filter_by(id=cp.user_id).first() if cp else None
        out.append({
            "id": ob.id, "candidate_name": u.full_name if u else "", "joining_date": ob.joining_date,
            "status": ob.status, "progress_pct": ob.progress_pct,
            "tasks": [{"id": t.id, "title": t.title, "category": t.category, "is_completed": t.is_completed} for t in ob.tasks],
        })
    return ok(out)


@router.patch("/onboarding/tasks/{task_id}")
def toggle_onboarding_task(task_id: str, payload: OnboardingTaskToggleIn, auth: AuthContext = Depends(require_permission("onboarding:manage")), db: Session = Depends(get_db)):
    t = db.query(OnboardingTask).filter_by(id=task_id).first()
    if not t:
        raise AppError("Task not found", 404, "NOT_FOUND")
    ob = db.query(OnboardingChecklist).filter_by(id=t.checklist_id).first()
    if ob:
        enforce_company_scope(auth, ob.company_id)
    t.is_completed = payload.is_completed
    db.flush()
    if ob:
        all_tasks = db.query(OnboardingTask).filter_by(checklist_id=ob.id).all()
        done = sum(1 for x in all_tasks if x.is_completed)
        ob.progress_pct = int((done / len(all_tasks)) * 100) if all_tasks else 0
        ob.status = "completed" if ob.progress_pct == 100 else "in_progress"
    db.commit()
    return ok({"task_id": t.id, "is_completed": t.is_completed, "progress_pct": ob.progress_pct if ob else 0}, "Task updated")
