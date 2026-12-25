"""Sliding-window rate limiter middleware."""
from __future__ import annotations

import time
from collections import defaultdict, deque
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from app.core.config import settings


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, max_per_minute: int | None = None):
        super().__init__(app)
        self.max_per_minute = max_per_minute or settings.RATE_LIMIT_PER_MINUTE
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    async def dispatch(self, request: Request, call_next) -> Response:
        # Skip health & static endpoints
        path = request.url.path
        if path in ("/health", "/metrics", "/api/v1/health", "/docs", "/openapi.json", "/redoc"):
            return await call_next(request)

        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        window_start = now - 60.0
        bucket = self._buckets[client_ip]
        while bucket and bucket[0] < window_start:
            bucket.popleft()

        remaining = max(0, self.max_per_minute - len(bucket))
        if len(bucket) >= self.max_per_minute:
            return JSONResponse(
                status_code=429,
                content={
                    "success": False,
                    "error": {
                        "code": "RATE_LIMIT_EXCEEDED",
                        "message": "Too many requests. Please slow down and try again shortly.",
                    },
                },
                headers={
                    "X-RateLimit-Limit": str(self.max_per_minute),
                    "X-RateLimit-Remaining": "0",
                    "Retry-After": "60",
                },
            )

        bucket.append(now)
        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(self.max_per_minute)
        response.headers["X-RateLimit-Remaining"] = str(max(0, remaining - 1))
        return response
