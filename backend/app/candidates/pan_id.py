"""Unique Platform Candidate PAN ID generator and zero-migration store.

Note: These IDs are synthetic, platform-generated HireSphere Candidate Reference
IDs in a 10-character PAN-style format (``HS`` + 3 uppercase letters + 4 digits
+ 1 uppercase letter, e.g. ``HSPAA4821K``). They are NOT government-issued
income tax PAN numbers.
"""
from __future__ import annotations

import secrets
import string
from typing import Optional

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.models import PlatformSetting, Role, User, UserRole

PAN_MAP_KEY = "candidate_pan_ids"
_PAN_CATEGORY = "candidate_identity"
_PAN_DESC = "Unique synthetic Platform Candidate PAN IDs mapped by user_id"
_LETTERS = string.ascii_uppercase
_DIGITS = string.digits


def is_candidate_user(user: User, roles: Optional[list[str]] = None) -> bool:
    """Return True if the account is a Job Seeker / Candidate account."""
    if (user.user_type or "").lower() == "candidate":
        return True
    if roles and any((r or "").lower() == "candidate" for r in roles):
        return True
    return False


def _generate_candidate_pan(existing: set[str]) -> str:
    """Generate a unique 10-character platform PAN-style identifier."""
    for _ in range(500):
        mid_letters = "".join(secrets.choice(_LETTERS) for _ in range(3))
        digits = "".join(secrets.choice(_DIGITS) for _ in range(4))
        last_letter = secrets.choice(_LETTERS)
        code = f"HS{mid_letters}{digits}{last_letter}"
        if code not in existing:
            return code
    raise RuntimeError("Unable to generate a unique candidate PAN ID")


def _load_or_create_setting(db: Session) -> PlatformSetting:
    ps = db.query(PlatformSetting).filter_by(key=PAN_MAP_KEY).first()
    if not ps:
        ps = PlatformSetting(
            key=PAN_MAP_KEY,
            category=_PAN_CATEGORY,
            value_json={},
            description=_PAN_DESC,
        )
        db.add(ps)
        db.flush()
    elif not isinstance(ps.value_json, dict):
        ps.value_json = {}
        flag_modified(ps, "value_json")
        db.flush()
    return ps


def get_pan_id_map(db: Session) -> dict[str, str]:
    """Return the full {user_id: pan_id} mapping."""
    ps = db.query(PlatformSetting).filter_by(key=PAN_MAP_KEY).first()
    if ps and isinstance(ps.value_json, dict):
        return dict(ps.value_json)
    return {}


def get_candidate_pan_id(db: Session, user_id: str) -> Optional[str]:
    """Look up an existing PAN ID without mutating the database."""
    return get_pan_id_map(db).get(user_id)


def ensure_candidate_pan_id(
    db: Session,
    user: User,
    roles: Optional[list[str]] = None,
    commit: bool = False,
) -> Optional[str]:
    """Idempotently generate and persist a unique PAN ID for a candidate user."""
    if not is_candidate_user(user, roles):
        return None
    ps = _load_or_create_setting(db)
    mapping = dict(ps.value_json or {})
    existing = mapping.get(user.id)
    if existing:
        return existing

    used_values = {str(v).upper() for v in mapping.values() if v}
    new_pan = _generate_candidate_pan(used_values)
    mapping[user.id] = new_pan
    ps.value_json = mapping
    flag_modified(ps, "value_json")
    db.flush()
    if commit:
        db.commit()
    return new_pan


def backfill_all_candidate_pan_ids(db: Session) -> dict[str, str]:
    """Ensure every existing candidate user in the DB has a unique PAN ID."""
    cand_role = db.query(Role).filter_by(code="candidate").first()
    role_user_ids: set[str] = set()
    if cand_role:
        role_user_ids = {
            ur.user_id for ur in db.query(UserRole).filter_by(role_id=cand_role.id).all()
        }

    users = db.query(User).filter(User.is_deleted.is_(False)).all()
    ps = _load_or_create_setting(db)
    mapping = dict(ps.value_json or {})
    used_values = {str(v).upper() for v in mapping.values() if v}
    changed = False

    for u in users:
        if (u.user_type or "").lower() == "candidate" or u.id in role_user_ids:
            if not mapping.get(u.id):
                new_pan = _generate_candidate_pan(used_values)
                mapping[u.id] = new_pan
                used_values.add(new_pan)
                changed = True

    if changed:
        ps.value_json = mapping
        flag_modified(ps, "value_json")
        db.commit()
    return mapping
