"""Standardized API response envelopes, pagination, and domain exception classes."""
from __future__ import annotations

from typing import Any
from fastapi import HTTPException, status


class AppError(HTTPException):
    def __init__(
        self,
        message: str,
        status_code: int = status.HTTP_400_BAD_REQUEST,
        code: str = "BAD_REQUEST",
        details: Any = None,
    ):
        super().__init__(
            status_code=status_code,
            detail={"success": False, "error": {"code": code, "message": message, "details": details}},
        )


def ok(data: Any = None, message: str = "Success", meta: dict[str, Any] | None = None) -> dict[str, Any]:
    return {"success": True, "message": message, "data": data, "meta": meta or {}}


def paginated(
    items: list[Any],
    total: int,
    page: int,
    page_size: int,
    extra_meta: dict[str, Any] | None = None,
) -> dict[str, Any]:
    total_pages = max(1, (total + page_size - 1) // page_size)
    meta = {
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "has_next": page < total_pages,
        "has_prev": page > 1,
    }
    if extra_meta:
        meta.update(extra_meta)
    return {"success": True, "data": items, "meta": meta}
