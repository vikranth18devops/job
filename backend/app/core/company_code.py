"""Unique Company Code (3 uppercase letters + number) and sequential Job Reference ID generator."""
from __future__ import annotations

import re
from sqlalchemy.orm import Session

from app.models import Company, Job


def _prefix_from_name(name: str) -> str:
    letters = re.sub(r"[^A-Za-z]", "", name or "").upper()
    if len(letters) < 3:
        letters = (letters + "XXX")[:3]
    return letters[:3]


def generate_unique_company_code(db: Session, company_name: str, exclude_company_id: str | None = None) -> str:
    """Generate a unique code of 3 uppercase letters + positive integer (e.g. KAL1, VAY1, SNA1)."""
    prefix = _prefix_from_name(company_name)
    q = db.query(Company.company_code).filter(Company.company_code.like(f"{prefix}%"))
    if exclude_company_id:
        q = q.filter(Company.id != exclude_company_id)
    taken = {r[0] for r in q.all() if r[0]}
    n = 1
    while f"{prefix}{n}" in taken:
        n += 1
    return f"{prefix}{n}"


def ensure_company_code(db: Session, company: Company) -> str:
    """Ensure a company has a persisted unique company_code (3 letters + number)."""
    if company.company_code and re.fullmatch(r"[A-Z]{3}\d+", company.company_code):
        return company.company_code
    code = generate_unique_company_code(db, company.name, exclude_company_id=company.id)
    company.company_code = code
    db.flush()
    return code


def generate_next_job_reference_id(db: Session, company: Company) -> tuple[str, str, int]:
    """Return (company_code, next_reference_id, sequence_number), e.g. ('KAL1', 'KAL1-JOB-0001', 1)."""
    code = ensure_company_code(db, company)
    prefix = f"{code}-JOB-"
    existing_refs = [
        r[0]
        for r in db.query(Job.reference_id)
        .filter(Job.reference_id.like(f"{prefix}%"))
        .all()
        if r[0]
    ]
    max_seq = 0
    for ref in existing_refs:
        tail = ref[len(prefix):]
        if tail.isdigit():
            max_seq = max(max_seq, int(tail))
    next_seq = max_seq + 1
    return code, f"{prefix}{next_seq:04d}", next_seq


def backfill_company_codes(db: Session) -> int:
    """Idempotently populate company_code for all existing companies missing one."""
    rows = db.query(Company).filter((Company.company_code.is_(None)) | (Company.company_code == "")).order_by(Company.created_at.asc()).all()
    updated = 0
    for comp in rows:
        ensure_company_code(db, comp)
        updated += 1
    if updated:
        db.commit()
    return updated
