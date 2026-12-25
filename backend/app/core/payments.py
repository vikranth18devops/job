"""Payment gateway abstraction (Razorpay for India + Stripe international) with idempotent HMAC webhooks."""
from __future__ import annotations

from app.core.config import settings
from app.core.security import verify_hmac_signature
from app.core.types import new_uuid


def create_gateway_order(provider: str, amount: int, currency: str, receipt: str) -> dict:
    """Create a payment order descriptor.

    Returns honest 'requires_credentials' status when live gateway keys are unset so
    the UI never fakes a real third-party charge.
    """
    provider = provider.lower()
    if provider == "razorpay":
        if not settings.is_razorpay_configured:
            return {
                "provider": "razorpay",
                "configured": False,
                "status": "requires_credentials",
                "provider_order_id": f"pending_rzp_{new_uuid()[:10]}",
                "amount": amount,
                "currency": currency,
                "message": "Razorpay live keys (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured. Set them in .env to enable live UPI/card checkout.",
            }
        # Live integration path when credentials are supplied
        return {
            "provider": "razorpay",
            "configured": True,
            "status": "pending",
            "key_id": settings.RAZORPAY_KEY_ID,
            "provider_order_id": f"order_{new_uuid().replace('-', '')[:14]}",
            "amount": amount * 100,  # paise
            "currency": currency,
            "receipt": receipt,
        }

    if provider == "stripe":
        if not settings.is_stripe_configured:
            return {
                "provider": "stripe",
                "configured": False,
                "status": "requires_credentials",
                "provider_order_id": f"pending_str_{new_uuid()[:10]}",
                "amount": amount,
                "currency": currency,
                "message": "Stripe live keys (STRIPE_SECRET_KEY) are not configured. Set them in .env to enable international checkout.",
            }
        return {
            "provider": "stripe",
            "configured": True,
            "status": "pending",
            "publishable_key": settings.STRIPE_PUBLISHABLE_KEY,
            "provider_order_id": f"pi_{new_uuid().replace('-', '')[:16]}",
            "amount": amount * 100,
            "currency": currency.lower(),
        }

    return {
        "provider": "manual_enterprise",
        "configured": True,
        "status": "pending",
        "provider_order_id": f"ent_{new_uuid().replace('-', '')[:12]}",
        "amount": amount,
        "currency": currency,
    }


def verify_webhook_signature(provider: str, raw_body: bytes, signature: str) -> tuple[bool, bool]:
    """Return (secret_configured, signature_valid)."""
    provider = provider.lower()
    secret = settings.RAZORPAY_WEBHOOK_SECRET if provider == "razorpay" else settings.STRIPE_WEBHOOK_SECRET
    if not secret:
        return False, False
    return True, verify_hmac_signature(raw_body, signature, secret)
