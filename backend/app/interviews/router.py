"""Interviews, Scorecards, Feedback & Assessments API."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import AuthContext, enforce_company_scope, get_current_auth, log_audit, notify_user, require_permission
from app.core.responses import AppError, ok
from app.models import (
    Application,
    Assessment,
    AssessmentQuestion,
    AssessmentResult,
    CandidateAssessment,
    CandidateProfile,
    Company,
    Interview,
    InterviewFeedback,
    Interviewer,
    Job,
    User,
)

router = APIRouter(tags=["Interviews & Assessments"])


class ScheduleInterviewIn(BaseModel):
    application_id: str
    title: str
    round_type: str = "technical"
    scheduled_at: str  # ISO 8601
    duration_minutes: int = 45
    mode: str = "google_meet"
    meeting_link: Optional[str] = None
    location: Optional[str] = None
    interviewer_user_ids: list[str] = []
    recording_consent: bool = False


class FeedbackIn(BaseModel):
    evaluation_type: str = "technical"
    technical_score: int = 4
    communication_score: int = 4
    problem_solving_score: int = 4
    recommendation: str = "hire"
    strengths: Optional[str] = None
    concerns: Optional[str] = None
    comments: Optional[str] = None


class InterviewStatusIn(BaseModel):
    status: str
    scheduled_at: Optional[str] = None


class AssessmentCreateIn(BaseModel):
    title: str
    description: Optional[str] = None
    assessment_type: str = "technical"
    duration_minutes: int = 30
    passing_score: int = 60
    questions: list[dict] = []


class AssignAssessmentIn(BaseModel):
    assessment_id: str
    candidate_id: str
    application_id: Optional[str] = None


class SubmitAssessmentIn(BaseModel):
    answers: dict[str, str]


@router.get("/interviews")
def list_interviews(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if auth.user.user_type == "candidate":
        cp = db.query(CandidateProfile).filter_by(user_id=auth.user.id).first()
        rows = db.query(Interview).filter_by(candidate_id=cp.id if cp else "__none__").order_by(Interview.scheduled_at.desc()).all()
    elif auth.is_platform_admin:
        rows = db.query(Interview).order_by(Interview.scheduled_at.desc()).limit(100).all()
    else:
        rows = db.query(Interview).filter_by(company_id=auth.company_id).order_by(Interview.scheduled_at.desc()).all()

    now_utc = datetime.now(timezone.utc)
    changed = False
    items = []
    for iv in rows:
        if iv.status == "scheduled" and iv.scheduled_at:
            sched_dt = iv.scheduled_at
            if sched_dt.tzinfo is None:
                sched_dt = sched_dt.replace(tzinfo=timezone.utc)
            if now_utc >= sched_dt:
                iv.status = "in_progress"
                changed = True
        j = db.query(Job).filter_by(id=iv.job_id).first()
        c = db.query(Company).filter_by(id=iv.company_id).first()
        cp = db.query(CandidateProfile).filter_by(id=iv.candidate_id).first()
        cu = db.query(User).filter_by(id=cp.user_id).first() if cp else None
        items.append({
            "id": iv.id,
            "application_id": iv.application_id,
            "title": (j.title if j else None) or iv.title,
            "round_type": iv.round_type,
            "job_title": j.title if j else "",
            "company_name": c.name if c else "",
            "candidate_name": cu.full_name if cu else "",
            "scheduled_at": iv.scheduled_at.isoformat(),
            "duration_minutes": iv.duration_minutes,
            "mode": iv.mode,
            "meeting_link": iv.meeting_link,
            "location": iv.location,
            "status": iv.status,
            "recommendation": iv.recommendation,
            "recording_consent": iv.recording_consent,
            "feedbacks": [
                {
                    "id": f.id, "evaluation_type": f.evaluation_type, "overall_rating": f.overall_rating,
                    "recommendation": f.recommendation, "strengths": f.strengths, "concerns": f.concerns, "comments": f.comments,
                }
                for f in iv.feedbacks
            ] if auth.user.user_type != "candidate" else [],
        })
    if changed:
        db.commit()

    # Merge L1 Zoom interviews scheduled from Evaluate → Screening (lifecycle_bgv:*)
    from app.models import PlatformSetting
    seen_links = {x.get("meeting_link") for x in items if x.get("meeting_link")}
    if auth.user.user_type == "candidate":
        ps_list = db.query(PlatformSetting).filter(PlatformSetting.key.like("lifecycle_bgv:%")).all()
    elif auth.is_platform_admin:
        ps_list = db.query(PlatformSetting).filter(PlatformSetting.key.like("lifecycle_bgv:%")).all()
    else:
        ps_list = db.query(PlatformSetting).filter_by(key=f"lifecycle_bgv:{auth.company_id}").all()

    user_email_lc = (auth.user.email or "").lower()
    cp_cand = db.query(CandidateProfile).filter_by(user_id=auth.user.id).first() if auth.user.user_type == "candidate" else None

    for ps in ps_list:
        data = ps.value_json if isinstance(ps.value_json, dict) else {}
        cid = data.get("company_id") or ps.key.split(":", 1)[-1]
        comp = db.query(Company).filter_by(id=cid).first()
        comp_name = comp.name if comp else "Hiring Company"
        for req in data.get("requests", []):
            if auth.user.user_type == "candidate":
                if (req.get("candidate_email") or "").lower() != user_email_lc and not (cp_cand and req.get("candidate_profile_id") == cp_cand.id):
                    continue
            for ziv in req.get("interviews") or []:
                mlink = ziv.get("meeting_link")
                if mlink and mlink in seen_links:
                    continue
                if mlink:
                    seen_links.add(mlink)
                items.insert(0, {
                    "id": ziv.get("id"),
                    "application_id": req.get("application_id"),
                    "recruitment_request_id": req.get("recruitment_request_id"),
                    "title": ziv.get("title") or "Level 1 Zoom Interview",
                    "round_type": ziv.get("round") or "L1",
                    "job_title": req.get("job_title") or "",
                    "company_name": comp_name,
                    "candidate_name": req.get("candidate_name") or "",
                    "scheduled_at": ziv.get("scheduled_at"),
                    "duration_minutes": ziv.get("duration_minutes") or 45,
                    "mode": "zoom",
                    "provider": ziv.get("provider") or "Zoom (Employer Integrated)",
                    "meeting_id": ziv.get("meeting_id"),
                    "passcode": ziv.get("passcode"),
                    "host_email": ziv.get("host_email"),
                    "interviewer_name": ziv.get("interviewer_name"),
                    "interviewer_email": ziv.get("interviewer_email"),
                    "meeting_link": mlink,
                    "location": "Online · Zoom",
                    "status": ziv.get("status") or "scheduled",
                    "candidate_outcome_label": ziv.get("candidate_outcome_label"),
                    "recommendation": None,
                    "recording_consent": False,
                    "feedbacks": [],
                })

    return ok(items)


@router.post("/interviews", status_code=201)
def schedule_interview(payload: ScheduleInterviewIn, auth: AuthContext = Depends(require_permission("interviews:schedule")), db: Session = Depends(get_db)):
    app_row = db.query(Application).filter_by(id=payload.application_id).first()
    if not app_row:
        raise AppError("Application not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, app_row.company_id)

    dt = datetime.fromisoformat(payload.scheduled_at.replace("Z", "+00:00"))
    iv = Interview(
        company_id=app_row.company_id,
        application_id=app_row.id,
        job_id=app_row.job_id,
        candidate_id=app_row.candidate_id,
        title=payload.title,
        round_type=payload.round_type,
        scheduled_at=dt,
        duration_minutes=payload.duration_minutes,
        mode=payload.mode,
        meeting_link=payload.meeting_link or ("https://meet.google.com/new" if payload.mode == "google_meet" else None),
        location=payload.location,
        recording_consent=payload.recording_consent,
        created_by_id=auth.user.id,
    )
    db.add(iv)
    db.flush()
    for uid in payload.interviewer_user_ids:
        db.add(Interviewer(interview_id=iv.id, user_id=uid))

    app_row.status = "interview_scheduled"
    cp = db.query(CandidateProfile).filter_by(id=app_row.candidate_id).first()
    if cp:
        notify_user(db, cp.user_id, "interview_scheduled", f"Interview Scheduled: {iv.title}", f"Your {iv.round_type} round is scheduled for {dt.strftime('%d %b %Y, %H:%M UTC')}.", "/interviews")
    log_audit(db, "interview.scheduled", "interview", iv.id, auth=auth, company_id=app_row.company_id)
    db.commit()
    return ok({"id": iv.id, "status": iv.status, "meeting_link": iv.meeting_link}, "Interview scheduled")


@router.patch("/interviews/{interview_id}")
def update_interview(interview_id: str, payload: InterviewStatusIn, auth: AuthContext = Depends(require_permission("interviews:schedule")), db: Session = Depends(get_db)):
    iv = db.query(Interview).filter_by(id=interview_id).first()
    if not iv:
        raise AppError("Interview not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, iv.company_id)
    iv.status = payload.status
    if payload.scheduled_at:
        iv.scheduled_at = datetime.fromisoformat(payload.scheduled_at.replace("Z", "+00:00"))
    db.commit()
    return ok({"id": iv.id, "status": iv.status}, "Interview updated")


@router.post("/interviews/{interview_id}/feedback", status_code=201)
def submit_feedback(interview_id: str, payload: FeedbackIn, auth: AuthContext = Depends(require_permission("interviews:feedback")), db: Session = Depends(get_db)):
    iv = db.query(Interview).filter_by(id=interview_id).first()
    if not iv:
        raise AppError("Interview not found", 404, "NOT_FOUND")
    enforce_company_scope(auth, iv.company_id)
    avg = round((payload.technical_score + payload.communication_score + payload.problem_solving_score) / 3.0, 1)
    fb = InterviewFeedback(
        interview_id=iv.id, reviewer_user_id=auth.user.id, overall_rating=avg, **payload.model_dump()
    )
    db.add(fb)
    iv.status = "completed"
    iv.recommendation = payload.recommendation
    db.commit()
    return ok({"id": fb.id, "overall_rating": avg}, "Scorecard submitted")


# Assessments
@router.get("/assessments")
def list_assessments(auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if auth.user.user_type == "candidate":
        cp = db.query(CandidateProfile).filter_by(user_id=auth.user.id).first()
        assigns = db.query(CandidateAssessment).filter_by(candidate_id=cp.id if cp else "__none__").all()
        out = []
        for ca in assigns:
            a = db.query(Assessment).filter_by(id=ca.assessment_id).first()
            res = db.query(AssessmentResult).filter_by(candidate_assessment_id=ca.id).first()
            if a:
                out.append({
                    "assignment_id": ca.id,
                    "assessment_id": a.id,
                    "title": a.title,
                    "description": a.description,
                    "assessment_type": a.assessment_type,
                    "duration_minutes": a.duration_minutes,
                    "passing_score": a.passing_score,
                    "status": ca.status,
                    "questions": [{"id": q.id, "prompt": q.prompt, "question_type": q.question_type, "options": q.options, "points": q.points} for q in a.questions],
                    "result": {"score": res.score, "max_score": res.max_score, "percentage": res.percentage, "passed": res.passed} if res else None,
                })
        return ok(out)

    rows = db.query(Assessment).filter_by(company_id=auth.company_id).all()
    out = []
    for a in rows:
        assigns = db.query(CandidateAssessment).filter_by(assessment_id=a.id).all()
        out.append({
            "id": a.id, "title": a.title, "description": a.description, "assessment_type": a.assessment_type,
            "duration_minutes": a.duration_minutes, "passing_score": a.passing_score,
            "questions_count": len(a.questions), "assigned_count": len(assigns),
            "completed_count": sum(1 for x in assigns if x.status in ("submitted", "graded")),
        })
    return ok(out)


@router.post("/assessments", status_code=201)
def create_assessment(payload: AssessmentCreateIn, auth: AuthContext = Depends(require_permission("assessments:manage")), db: Session = Depends(get_db)):
    a = Assessment(
        company_id=auth.company_id, title=payload.title, description=payload.description,
        assessment_type=payload.assessment_type, duration_minutes=payload.duration_minutes,
        passing_score=payload.passing_score, created_by_id=auth.user.id,
    )
    db.add(a)
    db.flush()
    for q in payload.questions:
        db.add(AssessmentQuestion(
            assessment_id=a.id, prompt=q["prompt"], question_type=q.get("question_type", "mcq"),
            options=q.get("options", []), correct_answer=q.get("correct_answer"), points=q.get("points", 10),
        ))
    db.commit()
    return ok({"id": a.id, "title": a.title}, "Assessment created")


@router.post("/assessments/assign", status_code=201)
def assign_assessment(payload: AssignAssessmentIn, auth: AuthContext = Depends(require_permission("assessments:manage")), db: Session = Depends(get_db)):
    ca = CandidateAssessment(
        assessment_id=payload.assessment_id, company_id=auth.company_id,
        candidate_id=payload.candidate_id, application_id=payload.application_id,
    )
    db.add(ca)
    cp = db.query(CandidateProfile).filter_by(id=payload.candidate_id).first()
    if cp:
        notify_user(db, cp.user_id, "assessment_assigned", "New Assessment Assigned", "Complete your assigned assessment in the Candidate Portal.", "/assessments")
    db.commit()
    return ok({"id": ca.id}, "Assessment assigned")


@router.post("/assessments/assignments/{assignment_id}/submit")
def submit_assessment(assignment_id: str, payload: SubmitAssessmentIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    cp = db.query(CandidateProfile).filter_by(user_id=auth.user.id).first()
    ca = db.query(CandidateAssessment).filter_by(id=assignment_id, candidate_id=cp.id if cp else "__none__").first()
    if not ca:
        raise AppError("Assessment assignment not found", 404, "NOT_FOUND")
    a = db.query(Assessment).filter_by(id=ca.assessment_id).first()
    if not a:
        raise AppError("Assessment missing", 404, "NOT_FOUND")

    max_score = sum(q.points for q in a.questions) or 100
    score = 0
    for q in a.questions:
        ans = (payload.answers.get(q.id) or "").strip()
        if q.correct_answer and ans.lower() == q.correct_answer.strip().lower():
            score += q.points
        elif q.question_type == "text" and len(ans) >= 10:
            score += int(q.points * 0.7)  # provisional pending human review

    pct = round((score / max_score) * 100, 1)
    passed = pct >= a.passing_score
    ca.status = "graded"
    ca.submitted_at = datetime.now(timezone.utc)

    existing = db.query(AssessmentResult).filter_by(candidate_assessment_id=ca.id).first()
    if existing:
        existing.answers = payload.answers
        existing.score = score
        existing.percentage = pct
        existing.passed = passed
    else:
        db.add(AssessmentResult(candidate_assessment_id=ca.id, answers=payload.answers, score=score, max_score=max_score, percentage=pct, passed=passed))
    db.commit()
    return ok({"score": score, "max_score": max_score, "percentage": pct, "passed": passed}, "Assessment submitted and scored")
