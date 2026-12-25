"""Structured JSON logging and Prometheus metric counters."""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from prometheus_client import Counter, Histogram

HTTP_REQUESTS_TOTAL = Counter(
    "hiresphere_http_requests_total",
    "Total HTTP requests processed",
    ["method", "path", "status"],
)
HTTP_REQUEST_DURATION = Histogram(
    "hiresphere_http_request_duration_seconds",
    "HTTP request latency in seconds",
    ["method", "path"],
)
AI_INVOCATIONS_TOTAL = Counter(
    "hiresphere_ai_invocations_total",
    "Total AI feature invocations",
    ["feature", "provider", "mode"],
)
PAYMENT_WEBHOOKS_TOTAL = Counter(
    "hiresphere_payment_webhooks_total",
    "Total payment webhook events processed",
    ["provider", "status"],
)


class JSONFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        if hasattr(record, "request_id"):
            payload["request_id"] = record.request_id
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload)


def configure_logging(debug: bool = False) -> None:
    root = logging.getLogger()
    root.setLevel(logging.DEBUG if debug else logging.INFO)
    if not root.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(JSONFormatter())
        root.addHandler(handler)
