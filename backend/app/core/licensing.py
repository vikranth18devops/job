"""License generation, validation & enforcement service for Companies and Recruiters."""
from __future__ import annotations

import secrets
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.core.responses import AppError
from app.models import Company, CompanyMember, License, PlatformSetting, User


# Explicit Role-Based License Matrix per Plan (-1 = Unlimited)
# Total seats align cleanly with seed.py recruiter_seats:
# free=2 (1+0+1), starter=5 (1+1+3), professional=15 (2+3+10), business=40 (3+7+30), enterprise=-1
PLAN_ROLE_LICENSES: dict[str, dict] = {
    "free": {
        "company_owner_seats": 1,
        "ta_director_seats": 0,
        "recruiter_seats": 1,
        "total_licensed_seats": 2,
        "addon_price_inr": {
            "company_owner": None,
            "ta_director": None,
            "recruiter": None,
        },
        "notes": "Upgrade to Starter to add TA Director or extra Recruiter licenses.",
    },
    "starter": {
        "company_owner_seats": 1,
        "ta_director_seats": 1,
        "recruiter_seats": 3,
        "total_licensed_seats": 5,
        "addon_price_inr": {
            "company_owner": 1999,
            "ta_director": 1499,
            "recruiter": 799,
        },
        "notes": "Includes 1 Company Owner, 1 TA Director & 3 Recruiter licenses.",
    },
    "professional": {
        "company_owner_seats": 2,
        "ta_director_seats": 3,
        "recruiter_seats": 10,
        "total_licensed_seats": 15,
        "addon_price_inr": {
            "company_owner": 1999,
            "ta_director": 1299,
            "recruiter": 699,
        },
        "notes": "Includes 2 Company Owner, 3 TA Director & 10 Recruiter licenses.",
    },
    "business": {
        "company_owner_seats": 3,
        "ta_director_seats": 7,
        "recruiter_seats": 30,
        "total_licensed_seats": 40,
        "addon_price_inr": {
            "company_owner": 1499,
            "ta_director": 999,
            "recruiter": 599,
        },
        "notes": "Includes 3 Company Owner, 7 TA Director & 30 Recruiter licenses.",
    },
    "enterprise": {
        "company_owner_seats": -1,
        "ta_director_seats": -1,
        "recruiter_seats": -1,
        "total_licensed_seats": -1,
        "addon_price_inr": {
            "company_owner": 0,
            "ta_director": 0,
            "recruiter": 0,
        },
        "notes": "Unlimited Company Owner, TA Director & Recruiter licenses under SLA.",
    },
}

LICENSE_PREFIX_MAP = {
    "company": "HS-CMP",
    "company_owner": "HS-OWN",
    "ta_director": "HS-TAD",
    "recruiter": "HS-REC",
}

ROLE_TO_LICENSE_BUCKET = {
    "employer_owner": "company_owner",
    "employer_admin": "ta_director",
    "hr_manager": "ta_director",
    "ta_director": "ta_director",
    "hiring_manager": "ta_director",
    "recruiter": "recruiter",
}


def resolve_role_license_policy(plan_code: str) -> dict:
    code = (plan_code or "free").lower()
    if "enterprise" in code:
        return dict(PLAN_ROLE_LICENSES["enterprise"])
    if any(k in code for k in ("business", "premium", "scale")):
        return dict(PLAN_ROLE_LICENSES["business"])
    if any(k in code for k in ("professional", "pro", "growth")):
        return dict(PLAN_ROLE_LICENSES["professional"])
    if "starter" in code:
        return dict(PLAN_ROLE_LICENSES["starter"])
    return dict(PLAN_ROLE_LICENSES["free"])


def get_auto_provisioned_dummy_user_ids(db: Session, company_id: str) -> set[str]:
    """Return user IDs of auto-provisioned dummy department manager accounts (exempt from package seat quotas)."""
    from app.models import PlatformSetting
    ps = db.query(PlatformSetting).filter_by(key=f"auto_provisioned_dummy_users:{company_id}").first()
    if ps and isinstance(ps.value_json, dict):
        ids = ps.value_json.get("user_ids") or []
        return {str(x) for x in ids if x}
    return set()


def get_company_role_license_usage(db: Session, company_id: str, plan_code: str) -> dict:
    """Return live licensed vs used counts for Company Owner, TA Director & Recruiter.
    Auto-provisioned dummy department manager accounts are excluded from package seat quotas.
    """
    policy = resolve_role_license_policy(plan_code)
    exempt_uids = get_auto_provisioned_dummy_user_ids(db, company_id)
    members = db.query(CompanyMember).filter_by(company_id=company_id, is_active=True).all()
    used = {"company_owner": 0, "ta_director": 0, "recruiter": 0}
    for m in members:
        if m.user_id in exempt_uids:
            continue
        bucket = ROLE_TO_LICENSE_BUCKET.get(m.role_code)
        if bucket:
            used[bucket] += 1

    def _entry(bucket: str, label: str, limit: int, key_prefix: str) -> dict:
        u = used[bucket]
        return {
            "role_group": bucket,
            "label": label,
            "key_prefix": key_prefix,
            "licensed_seats": limit,
            "used_seats": u,
            "available_seats": -1 if limit == -1 else max(0, limit - u),
            "at_limit": limit != -1 and u >= limit,
            "addon_price_inr": policy["addon_price_inr"][bucket],
        }

    return {
        "plan_code": plan_code,
        "notes": policy["notes"],
        "total_licensed_seats": policy["total_licensed_seats"],
        "company_owner": _entry("company_owner", "Company Owner", policy["company_owner_seats"], "HS-OWN"),
        "ta_director": _entry("ta_director", "TA Director", policy["ta_director_seats"], "HS-TAD"),
        "recruiter": _entry("recruiter", "Recruiter", policy["recruiter_seats"], "HS-REC"),
    }


def generate_license_key(license_type: str = "company") -> str:
    prefix = LICENSE_PREFIX_MAP.get(license_type, "HS-REC")
    part1 = secrets.token_hex(2).upper()
    part2 = secrets.token_hex(2).upper()
    part3 = secrets.token_hex(2).upper()
    return f"{prefix}-{part1}-{part2}-{part3}"


def is_license_enforcement_enabled(db: Session) -> bool:
    ps = db.query(PlatformSetting).filter_by(key="licensing").first()
    if ps and isinstance(ps.value_json, dict) and "enforce_company_and_recruiter_licenses" in ps.value_json:
        return bool(ps.value_json["enforce_company_and_recruiter_licenses"])
    return True


def _is_valid_now(lic: License | None) -> bool:
    if not lic or lic.status != "active":
        return False
    now = datetime.now(timezone.utc)
    exp = lic.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    return exp > now


def get_active_company_license(db: Session, company_id: str | None) -> License | None:
    if not company_id:
        return None
    lic = (
        db.query(License)
        .filter_by(license_type="company", company_id=company_id, status="active")
        .order_by(License.expires_at.desc())
        .first()
    )
    return lic if _is_valid_now(lic) else None


def get_active_recruiter_license(db: Session, user_id: str | None, company_id: str | None = None) -> License | None:
    if not user_id:
        return None
    lic = (
        db.query(License)
        .filter_by(license_type="recruiter", user_id=user_id, status="active")
        .order_by(License.expires_at.desc())
        .first()
    )
    if _is_valid_now(lic):
        return lic
    # Also allow if their company has an active company license covering seats
    if company_id and get_active_company_license(db, company_id):
        return get_active_company_license(db, company_id)
    return None


def require_company_license(db: Session, company_id: str | None) -> None:
    if not is_license_enforcement_enabled(db):
        return
    if not get_active_company_license(db, company_id):
        raise AppError(
            "An active Company License is required to publish jobs or access paid employer tools. "
            "Candidates browse and apply for free; companies & recruiters require an active license.",
            status_code=402,
            code="COMPANY_LICENSE_REQUIRED",
        )


def require_recruiter_license(db: Session, user_id: str, company_id: str | None, roles: list[str]) -> None:
    """Enforce license check for recruiter/employer seats. Platform admins & candidates bypass."""
    if not is_license_enforcement_enabled(db):
        return
    if any(r in ("master_super_admin", "platform_admin", "candidate") for r in roles):
        return
    if "recruiter" in roles:
        if not get_active_recruiter_license(db, user_id, company_id):
            raise AppError(
                "An active Recruiter License is required to manage pipelines and publish jobs. "
                "Activate a license key in Billing & Licenses or contact your company owner.",
                status_code=402,
                code="RECRUITER_LICENSE_REQUIRED",
            )
    else:
        require_company_license(db, company_id)


def serialize_license(db: Session, lic: License) -> dict:
    comp = db.query(Company).filter_by(id=lic.company_id).first() if lic.company_id else None
    usr = db.query(User).filter_by(id=lic.user_id).first() if lic.user_id else None
    now = datetime.now(timezone.utc)
    exp = lic.expires_at if lic.expires_at.tzinfo else lic.expires_at.replace(tzinfo=timezone.utc)
    days_left = max(0, (exp - now).days)
    return {
        "id": lic.id,
        "license_key": lic.license_key,
        "license_type": lic.license_type,
        "tier": lic.tier,
        "plan_name": lic.plan_name,
        "company_id": lic.company_id,
        "company_name": comp.name if comp else None,
        "user_id": lic.user_id,
        "user_name": usr.full_name if usr else None,
        "user_email": usr.email if usr else None,
        "status": "expired" if (lic.status == "active" and exp <= now) else lic.status,
        "max_recruiter_seats": lic.max_recruiter_seats,
        "max_active_jobs": lic.max_active_jobs,
        "max_candidate_views": lic.max_candidate_views,
        "price_inr": lic.price_inr,
        "currency": lic.currency,
        "billing_cycle": lic.billing_cycle,
        "issued_at": lic.issued_at.isoformat(),
        "valid_from": lic.valid_from.isoformat(),
        "expires_at": lic.expires_at.isoformat(),
        "days_remaining": days_left,
        "auto_renew": lic.auto_renew,
        "notes": lic.notes,
        "features": lic.features or {},
    }
