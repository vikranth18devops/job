"""Celery background worker configuration with graceful in-process fallback."""
from __future__ import annotations

import logging
from app.core.config import settings

logger = logging.getLogger("hiresphere.worker")

try:
    from celery import Celery

    celery_app = Celery(
        "hiresphere",
        broker=settings.CELERY_BROKER_URL,
        backend=settings.CELERY_RESULT_BACKEND,
    )
    celery_app.conf.update(
        task_serializer="json",
        result_serializer="json",
        accept_content=["json"],
        timezone="Asia/Kolkata",
        enable_utc=True,
        task_acks_late=True,
        worker_prefetch_multiplier=1,
    )

    @celery_app.task(name="hiresphere.process_notification", bind=True, max_retries=3)
    def process_notification_task(self, notification_id: str):
        logger.info("Async notification dispatch requested", extra={"notification_id": notification_id})
        return {"notification_id": notification_id, "status": "queued_for_worker"}

    @celery_app.task(name="hiresphere.send_job_alerts")
    def send_job_alerts_task():
        logger.info("Running scheduled job alert digest")
        return {"status": "completed"}

except Exception:  # pragma: no cover
    celery_app = None
    process_notification_task = None
    send_job_alerts_task = None
