"""HireSphere FastAPI Application Entrypoint."""
from __future__ import annotations

import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from sqlalchemy import text

from app.admin.router import router as admin_router
from app.employers.support import public_demo_router
from app.ai.router import router as ai_router
from app.applications.router import router as applications_router
from app.ats.router import router as ats_router
from app.auth.router import router as auth_router
from app.billing.router import router as billing_router
from app.candidates.router import router as candidates_router
from app.core.config import settings
from app.core.database import SessionLocal, engine
from app.core.logging import HTTP_REQUESTS_TOTAL, HTTP_REQUEST_DURATION, configure_logging
from app.core.rate_limit import RateLimitMiddleware
from app.core.seed import run_seed
from app.employers.router import router as employers_router
from app.interviews.router import router as interviews_router
from app.jobs.router import router as jobs_router
from app.licensing.router import router as licensing_router
from app.notifications.router import router as notifications_router
from app.talent_crm.router import router as talent_crm_router

configure_logging(debug=settings.DEBUG)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Ensure demo seed runs idempotently when enabled in dev/local environments
    if settings.SEED_DEMO_DATA:
        try:
            db = SessionLocal()
            try:
                run_seed(db)
                from app.core.company_code import backfill_company_codes
                backfill_company_codes(db)
            finally:
                db.close()
        except Exception:
            pass
    yield


app = FastAPI(
    title="HireSphere API",
    description=(
        "Multi-tenant AI-powered Job Marketplace & Enterprise Recruitment Management Platform (ATS). "
        "Supports 12 RBAC roles, 4 simultaneous monetization models, multi-provider AI with honest "
        "deterministic fallbacks, DPDP privacy controls, and Razorpay/Stripe idempotent billing."
    ),
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

# Security & CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RateLimitMiddleware)


@app.middleware("http")
async def observability_and_security_headers(request: Request, call_next):
    req_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
    request.state.request_id = req_id
    start = time.perf_counter()
    response = await call_next(request)
    duration = time.perf_counter() - start

    response.headers["X-Request-ID"] = req_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"

    path_label = request.url.path
    if len(path_label) > 60:
        path_label = path_label[:60]
    HTTP_REQUESTS_TOTAL.labels(method=request.method, path=path_label, status=str(response.status_code)).inc()
    HTTP_REQUEST_DURATION.labels(method=request.method, path=path_label).observe(duration)
    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    req_id = getattr(request.state, "request_id", "unknown")
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected error occurred.",
                "request_id": req_id,
            },
        },
    )


@app.get("/health", tags=["Observability"])
@app.get(f"{settings.API_V1_PREFIX}/health", tags=["Observability"])
def health_check():
    db_ok = True
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    status_str = "healthy" if db_ok else "degraded"
    return {
        "status": status_str,
        "service": settings.APP_NAME,
        "version": "1.0.0",
        "database": "connected" if db_ok else "unreachable",
    }


@app.get("/metrics", tags=["Observability"])
def metrics():
    return PlainTextResponse(generate_latest(), media_type=CONTENT_TYPE_LATEST)


# Mount all versioned REST API modules under /api/v1
prefix = settings.API_V1_PREFIX
app.include_router(auth_router, prefix=prefix)
app.include_router(candidates_router, prefix=prefix)
app.include_router(employers_router, prefix=prefix)
app.include_router(jobs_router, prefix=prefix)
app.include_router(licensing_router, prefix=prefix)
app.include_router(applications_router, prefix=prefix)
app.include_router(ats_router, prefix=prefix)
app.include_router(interviews_router, prefix=prefix)
app.include_router(talent_crm_router, prefix=prefix)
app.include_router(billing_router, prefix=prefix)
app.include_router(ai_router, prefix=prefix)
app.include_router(notifications_router, prefix=prefix)
app.include_router(admin_router, prefix=prefix)
app.include_router(public_demo_router, prefix=prefix)


@app.get("/", tags=["Root"])
def root():
    return {
        "service": "HireSphere API",
        "version": "1.0.0",
        "docs": "/docs",
        "api_prefix": prefix,
        "theme": "Obsidian & Saffron Studio",
    }
