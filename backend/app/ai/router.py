"""AI-Powered Recruitment Intelligence API (with honest credential reporting & deterministic fallback)."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.ai_engine import (
    _provider_has_credentials,
    check_suspicious_job_content,
    compute_skill_match,
    extract_resume_intelligence,
    generate_job_description,
    suggest_interview_questions,
)
from app.core.database import get_db
from app.core.deps import AuthContext, get_current_auth, require_permission
from app.core.responses import ok
from app.models import AIConfiguration, AIModel, AIProvider, AIUsageLog

router = APIRouter(prefix="/ai", tags=["AI Recruitment Engine"])


class JDGenerateIn(BaseModel):
    title: str
    skills: list[str] = []
    city: str = "Bengaluru"
    work_mode: str = "hybrid"
    min_exp: float = 2
    max_exp: float = 6


class MatchIn(BaseModel):
    candidate_skills: list[str]
    candidate_exp: float = 3.0
    job_skills: list[str]
    job_min_exp: float = 2.0
    job_max_exp: float = 6.0


class ResumeAnalyzeIn(BaseModel):
    text: str


class InterviewQIn(BaseModel):
    job_title: str
    skills: list[str] = []
    round_type: str = "technical"


class SuspiciousCheckIn(BaseModel):
    title: str
    description: str


class AIConfigUpdateIn(BaseModel):
    primary_provider: Optional[str] = None
    primary_model: Optional[str] = None
    is_enabled: Optional[bool] = None
    token_limit: Optional[int] = None


@router.get("/status")
def ai_status(db: Session = Depends(get_db)):
    providers = db.query(AIProvider).all()
    models = db.query(AIModel).all()
    configs = db.query(AIConfiguration).all()
    return ok({
        "providers": [
            {
                "code": p.code, "name": p.name, "endpoint_url": p.endpoint_url,
                "is_enabled": p.is_enabled,
                "credentials_configured": _provider_has_credentials(p.code),
                "monthly_budget_usd": p.monthly_budget_usd,
            }
            for p in providers
        ],
        "models": [{"provider_code": m.provider_code, "model_id": m.model_id, "display_name": m.display_name, "cost_per_1k_tokens": m.cost_per_1k_tokens} for m in models],
        "features": [{"feature_key": c.feature_key, "primary_provider": c.primary_provider, "primary_model": c.primary_model, "fallback_provider": c.fallback_provider, "is_enabled": c.is_enabled, "token_limit": c.token_limit} for c in configs],
        "fallback_active": not any(_provider_has_credentials(p.code) for p in providers),
    })


@router.post("/generate-jd")
def api_generate_jd(payload: JDGenerateIn, auth: AuthContext = Depends(require_permission("ai:use")), db: Session = Depends(get_db)):
    res = generate_job_description(db, payload.title, payload.skills, payload.city, payload.work_mode, payload.min_exp, payload.max_exp, user_id=auth.user.id, company_id=auth.company_id)
    db.commit()
    return ok(res)


@router.post("/match-score")
def api_match_score(payload: MatchIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    res = compute_skill_match(db, payload.candidate_skills, payload.candidate_exp, payload.job_skills, payload.job_min_exp, payload.job_max_exp, user_id=auth.user.id, company_id=auth.company_id)
    db.commit()
    return ok(res)


@router.post("/analyze-resume")
def api_analyze_resume(payload: ResumeAnalyzeIn, auth: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    res = extract_resume_intelligence(db, payload.text, user_id=auth.user.id)
    db.commit()
    return ok(res)


@router.post("/interview-questions")
def api_interview_questions(payload: InterviewQIn, auth: AuthContext = Depends(require_permission("ai:use")), db: Session = Depends(get_db)):
    res = suggest_interview_questions(db, payload.job_title, payload.skills, payload.round_type, user_id=auth.user.id, company_id=auth.company_id)
    db.commit()
    return ok(res)


@router.post("/check-job-safety")
def api_check_job(payload: SuspiciousCheckIn, db: Session = Depends(get_db)):
    res = check_suspicious_job_content(db, payload.title, payload.description)
    db.commit()
    return ok(res)


@router.put("/config/{feature_key}")
def update_ai_config(feature_key: str, payload: AIConfigUpdateIn, auth: AuthContext = Depends(require_permission("ai:configure")), db: Session = Depends(get_db)):
    cfg = db.query(AIConfiguration).filter_by(feature_key=feature_key).first()
    if not cfg:
        cfg = AIConfiguration(feature_key=feature_key)
        db.add(cfg)
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(cfg, k, v)
    db.commit()
    return ok({"feature_key": cfg.feature_key, "primary_provider": cfg.primary_provider, "primary_model": cfg.primary_model, "is_enabled": cfg.is_enabled}, "AI configuration updated")


@router.get("/usage-logs")
def ai_usage_logs(auth: AuthContext = Depends(require_permission("ai:configure")), db: Session = Depends(get_db)):
    rows = db.query(AIUsageLog).order_by(AIUsageLog.created_at.desc()).limit(50).all()
    return ok([
        {
            "id": r.id, "feature_key": r.feature_key, "provider": r.provider, "model_name": r.model_name,
            "mode": r.mode, "tokens_used": r.tokens_used, "estimated_cost_usd": r.estimated_cost_usd,
            "injection_flagged": r.injection_flagged, "status": r.status, "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ])
