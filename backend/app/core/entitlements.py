"""Central Entitlement Engine implementing all 4 monetization models simultaneously.

Priority resolution:
1. Model B (Free Mode) promotional / completely free limits
2. Model D (Enterprise Licensing) negotiated contract limits
3. Model A (Paid Subscription) plan entitlements
4. Model C (Pay-Per-Job) consumable posting credits
"""
from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models import (
    CreditTransaction,
    EnterpriseContract,
    Job,
    JobPostingCredit,
    MonetizationConfig,
    PlanEntitlement,
    Subscription,
    SubscriptionPlan,
)


def get_monetization_config(db: Session) -> MonetizationConfig:
    cfg = db.query(MonetizationConfig).filter_by(key="global").first()
    if not cfg:
        cfg = MonetizationConfig(key="global")
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def get_company_entitlements(db: Session, company_id: str) -> dict:
    cfg = get_monetization_config(db)
    now = datetime.now(timezone.utc)
    active_jobs = (
        db.query(Job)
        .filter(Job.company_id == company_id, Job.is_deleted.is_(False), Job.status.in_(["published", "scheduled", "approved"]))
        .count()
    )

    credits_rows = db.query(JobPostingCredit).filter_by(company_id=company_id).all()
    credits_by_type = {c.credit_type: c.balance for c in credits_rows}
    total_credits = sum(credits_by_type.values())

    # 1. Check Enterprise Contract (Model D)
    contract = None
    if cfg.model_d_enterprise_enabled:
        contract = (
            db.query(EnterpriseContract)
            .filter_by(company_id=company_id, status="active")
            .order_by(EnterpriseContract.created_at.desc())
            .first()
        )

    # 2. Check Subscription (Model A)
    sub = None
    plan = None
    plan_ents: dict[str, int] = {}
    if cfg.model_a_subscriptions_enabled:
        sub = (
            db.query(Subscription)
            .filter(Subscription.company_id == company_id, Subscription.status.in_(["active", "trialing", "grace_period"]))
            .order_by(Subscription.created_at.desc())
            .first()
        )
        if sub:
            plan = db.query(SubscriptionPlan).filter_by(id=sub.plan_id).first()
            if plan:
                for ent in db.query(PlanEntitlement).filter_by(plan_id=plan.id).all():
                    plan_ents[ent.feature_key] = ent.limit_value if ent.is_enabled else 0

    # Resolve limits
    promo_active = bool(cfg.promotional_free_until and cfg.promotional_free_until > now)
    if contract:
        source = "enterprise"
        job_limit = contract.job_posting_limit
        seat_limit = contract.recruiter_seat_limit
        api_access = contract.api_access_enabled
        sso = contract.sso_enabled
    elif promo_active:
        source = "promotional_free"
        job_limit = -1
        seat_limit = -1
        api_access = True
        sso = False
    elif plan:
        source = "subscription"
        job_limit = plan_ents.get("job_postings", cfg.free_job_posting_limit)
        seat_limit = plan_ents.get("recruiter_seats", cfg.free_recruiter_seat_limit)
        api_access = bool(plan_ents.get("api_access", 0))
        sso = bool(plan_ents.get("sso", 0))
    elif cfg.model_b_free_mode_enabled:
        source = "free_mode"
        job_limit = cfg.free_job_posting_limit
        seat_limit = cfg.free_recruiter_seat_limit
        api_access = False
        sso = False
    else:
        source = "pay_per_job_only"
        job_limit = 0
        seat_limit = cfg.free_recruiter_seat_limit
        api_access = False
        sso = False

    plan_code_resolved = plan.code if plan else ("enterprise" if contract else "free")
    schedule_policy = resolve_schedule_policy(source, plan_code_resolved, plan.name if plan else ("Enterprise Contract" if contract else "Free Tier"))
    from app.core.licensing import get_company_role_license_usage
    role_licenses = get_company_role_license_usage(db, company_id, "enterprise" if source in ("enterprise", "promotional_free") else plan_code_resolved)

    can_publish_via_limit = (job_limit == -1) or (active_jobs < job_limit)
    can_publish_via_credit = cfg.model_c_pay_per_job_enabled and total_credits > 0
    can_publish = can_publish_via_limit or can_publish_via_credit

    return {
        "company_id": company_id,
        "source": source,
        "plan_name": plan.name if plan else ("Enterprise Contract" if contract else "Free Tier"),
        "plan_code": plan_code_resolved,
        "subscription_status": sub.status if sub else ("active" if contract else "none"),
        "active_jobs": active_jobs,
        "job_posting_limit": job_limit,
        "recruiter_seat_limit": seat_limit,
        "credits_by_type": credits_by_type,
        "total_credits": total_credits,
        "api_access": api_access,
        "sso_enabled": sso,
        "can_publish_job": can_publish,
        "schedule_policy": schedule_policy,
        "role_licenses": role_licenses,
        "models_enabled": {
            "model_a_subscriptions": cfg.model_a_subscriptions_enabled,
            "model_b_free_mode": cfg.model_b_free_mode_enabled,
            "model_c_pay_per_job": cfg.model_c_pay_per_job_enabled,
            "model_d_enterprise": cfg.model_d_enterprise_enabled,
        },
    }


def resolve_schedule_policy(source: str, plan_code: str, plan_name: str) -> dict:
    """Return plan-aware job scheduling & active duration limits."""
    code = (plan_code or "free").lower()
    if source in ("enterprise", "promotional_free") or "enterprise" in code:
        return {
            "plan_name": plan_name,
            "plan_code": code,
            "scheduling_enabled": True,
            "max_schedule_days": 180,
            "default_duration_days": 90,
            "max_duration_days": 180,
            "duration_options": [7, 14, 30, 45, 60, 90, 120, 180],
            "auto_close_enabled": True,
        }
    if any(k in code for k in ("business", "premium", "scale")):
        return {
            "plan_name": plan_name,
            "plan_code": code,
            "scheduling_enabled": True,
            "max_schedule_days": 60,
            "default_duration_days": 60,
            "max_duration_days": 90,
            "duration_options": [7, 14, 30, 45, 60, 90],
            "auto_close_enabled": True,
        }
    if any(k in code for k in ("professional", "pro", "growth")):
        return {
            "plan_name": plan_name,
            "plan_code": code,
            "scheduling_enabled": True,
            "max_schedule_days": 30,
            "default_duration_days": 45,
            "max_duration_days": 60,
            "duration_options": [7, 14, 30, 45, 60],
            "auto_close_enabled": True,
        }
    if "starter" in code:
        return {
            "plan_name": plan_name,
            "plan_code": code,
            "scheduling_enabled": True,
            "max_schedule_days": 14,
            "default_duration_days": 30,
            "max_duration_days": 45,
            "duration_options": [7, 14, 30, 45],
            "auto_close_enabled": True,
        }
    return {
        "plan_name": plan_name,
        "plan_code": code,
        "scheduling_enabled": True,
        "max_schedule_days": 7,
        "default_duration_days": 30,
        "max_duration_days": 30,
        "duration_options": [7, 14, 30],
        "auto_close_enabled": False,
    }


def consume_job_credit_if_needed(db: Session, company_id: str, job_id: str, prefer_featured: bool = False) -> tuple[bool, str]:
    """Return (allowed, billing_source). Consumes a pay-per-job credit if plan limit is reached."""
    ents = get_company_entitlements(db, company_id)
    if ents["source"] == "enterprise":
        return True, "enterprise"
    if ents["source"] == "promotional_free":
        return True, "free"

    limit = ents["job_posting_limit"]
    if (limit == -1) or (ents["active_jobs"] < limit):
        return True, "subscription" if ents["source"] == "subscription" else "free"

    # Fall back to pay-per-job credits (Model C)
    if ents["models_enabled"]["model_c_pay_per_job"]:
        preferred_order = ["featured", "standard", "bulk", "urgent"] if prefer_featured else ["standard", "bulk", "featured", "urgent"]
        for ctype in preferred_order:
            row = (
                db.query(JobPostingCredit)
                .filter(JobPostingCredit.company_id == company_id, JobPostingCredit.credit_type == ctype, JobPostingCredit.balance > 0)
                .first()
            )
            if row:
                row.balance -= 1
                db.add(CreditTransaction(
                    company_id=company_id,
                    credit_type=ctype,
                    delta=-1,
                    balance_after=row.balance,
                    reason=f"Consumed to publish job {job_id}",
                    reference_id=job_id,
                ))
                return True, "credit"

    return False, "limit_reached"
