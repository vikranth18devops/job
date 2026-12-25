"""Authentication, RBAC, Tenant Isolation, Audit Logging & Notification helpers."""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.constants import ADMIN_ROLES, ROLE_MASTER_SUPER_ADMIN
from app.core.database import get_db
from app.core.responses import AppError
from app.core.security import decode_token
from app.models import (
    AuditLog,
    CompanyMember,
    Notification,
    NotificationDeliveryLog,
    Permission,
    Role,
    RolePermission,
    Session as UserSession,
    User,
    UserRole,
)

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class AuthContext:
    user: User
    roles: list[str] = field(default_factory=list)
    permissions: set[str] = field(default_factory=set)
    company_id: str | None = None
    session_id: str | None = None

    @property
    def is_super_admin(self) -> bool:
        return ROLE_MASTER_SUPER_ADMIN in self.roles

    @property
    def is_platform_admin(self) -> bool:
        return bool(ADMIN_ROLES.intersection(self.roles))

    def has_perm(self, perm: str) -> bool:
        return self.is_super_admin or (perm in self.permissions)


def load_auth_context(db: Session, user: User, company_id_hint: str | None = None, session_id: str | None = None) -> AuthContext:
    role_rows = (
        db.query(UserRole, Role)
        .join(Role, Role.id == UserRole.role_id)
        .filter(UserRole.user_id == user.id)
        .all()
    )
    roles: list[str] = []
    role_ids: list[str] = []
    company_id = company_id_hint
    for ur, r in role_rows:
        if r.code not in roles:
            roles.append(r.code)
        role_ids.append(r.id)
        if not company_id and ur.company_id:
            company_id = ur.company_id
        # Include 1-level parent inheritance
        if r.parent_role_id and r.parent_role_id not in role_ids:
            role_ids.append(r.parent_role_id)

    perms: set[str] = set()
    if role_ids:
        perm_rows = (
            db.query(Permission.code)
            .join(RolePermission, RolePermission.permission_id == Permission.id)
            .filter(RolePermission.role_id.in_(role_ids))
            .all()
        )
        perms = {p[0] for p in perm_rows}

    if not company_id:
        cm = db.query(CompanyMember).filter_by(user_id=user.id, is_active=True).first()
        if cm:
            company_id = cm.company_id

    return AuthContext(
        user=user,
        roles=roles,
        permissions=perms,
        company_id=company_id,
        session_id=session_id,
    )


def get_current_auth(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AuthContext:
    if not credentials or not credentials.credentials:
        raise AppError("Authentication required", status_code=401, code="UNAUTHORIZED")
    payload = decode_token(credentials.credentials)
    if not payload or payload.get("type") != "access":
        raise AppError("Invalid or expired access token", status_code=401, code="INVALID_TOKEN")

    user_id = payload.get("sub")
    sid = payload.get("sid")
    if sid:
        sess = db.query(UserSession).filter_by(id=sid, user_id=user_id).first()
        if sess and sess.is_revoked:
            raise AppError("Session has been revoked", status_code=401, code="SESSION_REVOKED")

    user = db.query(User).filter_by(id=user_id, is_deleted=False).first()
    if not user:
        raise AppError("User not found", status_code=401, code="USER_NOT_FOUND")
    if not user.is_active or user.is_suspended:
        raise AppError("Account is inactive or suspended", status_code=403, code="ACCOUNT_SUSPENDED")

    return load_auth_context(db, user, company_id_hint=payload.get("company_id"), session_id=sid)


def get_optional_auth(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AuthContext | None:
    if not credentials or not credentials.credentials:
        return None
    payload = decode_token(credentials.credentials)
    if not payload or payload.get("type") != "access":
        return None
    user = db.query(User).filter_by(id=payload.get("sub"), is_deleted=False, is_active=True, is_suspended=False).first()
    if not user:
        return None
    return load_auth_context(db, user, company_id_hint=payload.get("company_id"), session_id=payload.get("sid"))


def require_permission(perm: str):
    def _dep(auth: AuthContext = Depends(get_current_auth)) -> AuthContext:
        if not auth.has_perm(perm):
            raise AppError(
                f"Forbidden: missing required permission '{perm}'",
                status_code=403,
                code="FORBIDDEN",
            )
        return auth
    return _dep


def require_any_role(allowed: set[str] | list[str]):
    allowed_set = set(allowed)
    def _dep(auth: AuthContext = Depends(get_current_auth)) -> AuthContext:
        if auth.is_super_admin or allowed_set.intersection(auth.roles):
            return auth
        raise AppError("Forbidden: insufficient role privileges", status_code=403, code="FORBIDDEN")
    return _dep


def enforce_company_scope(auth: AuthContext, target_company_id: str) -> None:
    """Enforce strict tenant isolation. Only platform admins may cross company boundaries."""
    if auth.is_platform_admin:
        return
    if not auth.company_id or auth.company_id != target_company_id:
        raise AppError(
            "Forbidden: cross-tenant access denied",
            status_code=403,
            code="TENANT_ISOLATION_VIOLATION",
        )


def log_audit(
    db: Session,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    auth: AuthContext | None = None,
    company_id: str | None = None,
    previous_value: dict[str, Any] | None = None,
    new_value: dict[str, Any] | None = None,
    request: Request | None = None,
    outcome: str = "success",
) -> None:
    ip = request.client.host if (request and request.client) else None
    req_id = request.state.request_id if (request and hasattr(request.state, "request_id")) else None
    entry = AuditLog(
        actor_user_id=auth.user.id if auth else None,
        actor_email=auth.user.email if auth else None,
        actor_role=auth.roles[0] if (auth and auth.roles) else None,
        company_id=company_id or (auth.company_id if auth else None),
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id else None,
        previous_value=previous_value,
        new_value=new_value,
        ip_address=ip,
        request_id=req_id,
        outcome=outcome,
        created_at=datetime.now(timezone.utc),
    )
    db.add(entry)


def notify_user(
    db: Session,
    user_id: str,
    event_type: str,
    title: str,
    body: str,
    action_url: str | None = None,
    send_email: bool = False,
    recipient_email: str | None = None,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        event_type=event_type,
        title=title,
        body=body,
        channel="in_app",
        action_url=action_url,
    )
    db.add(notif)
    db.flush()

    db.add(NotificationDeliveryLog(
        notification_id=notif.id,
        channel="in_app",
        recipient=user_id,
        status="delivered",
    ))

    if send_email and recipient_email:
        # Honest reporting: never claim email sent when SMTP credentials are absent
        if settings.is_smtp_configured:
            db.add(NotificationDeliveryLog(
                notification_id=notif.id,
                channel="email",
                recipient=recipient_email,
                status="queued",
            ))
        else:
            db.add(NotificationDeliveryLog(
                notification_id=notif.id,
                channel="email",
                recipient=recipient_email,
                status="skipped_no_credentials",
                error_message="SMTP_HOST is not configured",
            ))
    return notif
