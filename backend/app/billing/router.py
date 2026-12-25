"""Monetization Engine (Models A, B, C, D), Billing, Credits, Coupons & Idempotent Payment Webhooks."""
from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Header, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import AuthContext, get_current_auth, log_audit, require_permission
from app.core.entitlements import get_company_entitlements, get_monetization_config
from app.core.logging import PAYMENT_WEBHOOKS_TOTAL
from app.core.payments import create_gateway_order, verify_webhook_signature
from app.core.responses import AppError, ok
from app.core.types import new_uuid
from app.models import (
    Coupon,
    CreditTransaction,
    EnterpriseContract,
    Invoice,
    JobPostingCredit,
    Payment,
    PaymentEvent,
    RevenueStream,
    Subscription,
    SubscriptionPlan,
)

router = APIRouter(prefix="/billing", tags=["Monetization & Billing"])


class CheckoutSubscriptionIn(BaseModel):
    plan_code: str
    provider: str = "razorpay"
    currency: str = "INR"
    coupon_code: Optional[str] = None
    idempotency_key: Optional[str] = None


class BuyCreditsIn(BaseModel):
    credit_type: str = "standard"  # standard|featured|urgent|bulk
    quantity: int = 1
    provider: str = "razorpay"
    coupon_code: Optional[str] = None
    idempotency_key: Optional[str] = None


def _apply_coupon(db: Session, subtotal: int, code: str | None) -> tuple[int, str | None]:
    if not code:
        return 0, None
    cpn = db.query(Coupon).filter_by(code=code.strip().upper(), is_active=True).first()
    if not cpn or cpn.used_count >= cpn.max_uses:
        raise AppError("Invalid or exhausted coupon code", 400, "INVALID_COUPON")
    discount = int(subtotal * (cpn.discount_value / 100.0)) if cpn.discount_type == "percent" else int(cpn.discount_value)
    discount = min(subtotal, max(0, discount))
    cpn.used_count += 1
    return discount, cpn.code


@router.get("/plans")
def list_plans(db: Session = Depends(get_db)):
    cfg = get_monetization_config(db)
    plans = db.query(SubscriptionPlan).filter_by(is_active=True).order_by(SubscriptionPlan.sort_order.asc()).all()
    streams = db.query(RevenueStream).filter_by(is_enabled=True).all()
    return ok({
        "monetization_models": {
            "model_a_subscriptions_enabled": cfg.model_a_subscriptions_enabled,
            "model_b_free_mode_enabled": cfg.model_b_free_mode_enabled,
            "model_c_pay_per_job_enabled": cfg.model_c_pay_per_job_enabled,
            "model_d_enterprise_enabled": cfg.model_d_enterprise_enabled,
            "free_job_posting_limit": cfg.free_job_posting_limit,
            "single_job_price_inr": cfg.single_job_price_inr,
            "featured_job_price_inr": cfg.featured_job_price_inr,
            "urgent_hiring_price_inr": cfg.urgent_hiring_price_inr,
            "default_tax_pct": cfg.default_tax_pct,
        },
        "plans": [
            {
                "id": p.id, "code": p.code, "name": p.name, "tier": p.tier, "description": p.description,
                "billing_cycle": p.billing_cycle, "price_inr": p.price_inr, "price_usd": p.price_usd,
                "trial_days": p.trial_days, "is_featured": p.is_featured,
                "entitlements": {e.feature_key: (e.limit_value if e.is_enabled else 0) for e in p.entitlements},
            }
            for p in plans
        ],
        "add_on_streams": [{"code": s.code, "name": s.name, "price_inr": s.price_inr, "description": s.description} for s in streams],
    })


@router.get("/entitlements")
def my_entitlements(auth: AuthContext = Depends(require_permission("billing:view")), db: Session = Depends(get_db)):
    if not auth.company_id:
        raise AppError("No company workspace", 400, "NO_COMPANY")
    return ok(get_company_entitlements(db, auth.company_id))


@router.get("/overview")
def billing_overview(auth: AuthContext = Depends(require_permission("billing:view")), db: Session = Depends(get_db)):
    cid = auth.company_id
    ents = get_company_entitlements(db, cid)
    invoices = db.query(Invoice).filter_by(company_id=cid).order_by(Invoice.created_at.desc()).all()
    payments = db.query(Payment).filter_by(company_id=cid).order_by(Payment.created_at.desc()).all()
    txns = db.query(CreditTransaction).filter_by(company_id=cid).order_by(CreditTransaction.created_at.desc()).limit(20).all()
    contract = db.query(EnterpriseContract).filter_by(company_id=cid, status="active").first()
    return ok({
        "entitlements": ents,
        "contract": {
            "contract_number": contract.contract_number,
            "annual_value": contract.annual_value,
            "currency": contract.currency,
            "sla_tier": contract.sla_tier,
            "start_date": contract.start_date,
            "end_date": contract.end_date,
            "sso_enabled": contract.sso_enabled,
            "white_label_enabled": contract.white_label_enabled,
        } if contract else None,
        "invoices": [{"id": i.id, "invoice_number": i.invoice_number, "description": i.description, "subtotal": i.subtotal, "discount_amount": i.discount_amount, "tax_amount": i.tax_amount, "total_amount": i.total_amount, "currency": i.currency, "status": i.status, "created_at": i.created_at.isoformat()} for i in invoices],
        "payments": [{"id": p.id, "provider": p.provider, "amount": p.amount, "currency": p.currency, "status": p.status, "purpose": p.purpose, "created_at": p.created_at.isoformat()} for p in payments],
        "credit_transactions": [{"id": t.id, "credit_type": t.credit_type, "delta": t.delta, "balance_after": t.balance_after, "reason": t.reason, "at": t.created_at.isoformat()} for t in txns],
    })


@router.post("/checkout/subscription")
def checkout_subscription(payload: CheckoutSubscriptionIn, auth: AuthContext = Depends(require_permission("billing:manage")), db: Session = Depends(get_db)):
    cfg = get_monetization_config(db)
    if not cfg.model_a_subscriptions_enabled:
        raise AppError("Subscription plans are currently disabled by platform policy.", 403, "MODEL_DISABLED")
    plan = db.query(SubscriptionPlan).filter_by(code=payload.plan_code, is_active=True).first()
    if not plan:
        raise AppError("Subscription plan not found", 404, "NOT_FOUND")

    idem = payload.idempotency_key or f"sub-{auth.company_id}-{plan.code}-{new_uuid()[:8]}"
    existing_pay = db.query(Payment).filter_by(idempotency_key=idem).first()
    if existing_pay:
        return ok({"payment_id": existing_pay.id, "status": existing_pay.status, "idempotent_replay": True})

    subtotal = plan.price_inr if payload.currency == "INR" else plan.price_usd
    discount, applied_coupon = _apply_coupon(db, subtotal, payload.coupon_code)
    taxable = subtotal - discount
    tax = int(round(taxable * (cfg.default_tax_pct / 100.0))) if payload.currency == "INR" else 0
    total = taxable + tax

    # Free plan activates immediately
    if total == 0:
        sub = Subscription(
            company_id=auth.company_id, plan_id=plan.id, status="active",
            billing_cycle=plan.billing_cycle, current_period_start=datetime.now(timezone.utc),
            current_period_end=datetime.now(timezone.utc) + timedelta(days=30),
            currency=payload.currency, amount=0,
        )
        db.add(sub)
        db.commit()
        return ok({"subscription_id": sub.id, "status": "active", "total_amount": 0}, "Free plan activated")

    inv = Invoice(
        invoice_number=f"INV-{datetime.now(timezone.utc).year}-{new_uuid()[:6].upper()}",
        company_id=auth.company_id, description=f"{plan.name} ({plan.billing_cycle})",
        subtotal=subtotal, discount_amount=discount, tax_amount=tax, total_amount=total,
        currency=payload.currency, status="pending",
        line_items=[{"label": plan.name, "amount": subtotal}],
    )
    db.add(inv)
    db.flush()

    gw = create_gateway_order(payload.provider, total, payload.currency, inv.invoice_number)
    pay = Payment(
        company_id=auth.company_id, invoice_id=inv.id, provider=payload.provider,
        provider_order_id=gw["provider_order_id"], idempotency_key=idem, amount=total,
        currency=payload.currency, status=gw["status"], purpose="subscription",
        metadata_json={"plan_code": plan.code, "coupon": applied_coupon},
    )
    db.add(pay)
    log_audit(db, "billing.subscription_checkout", "payment", pay.id, auth=auth, company_id=auth.company_id, new_value={"plan": plan.code, "amount": total, "status": gw["status"]})
    db.commit()
    return ok({"payment_id": pay.id, "invoice_id": inv.id, "total_amount": total, "tax_amount": tax, "discount_amount": discount, "gateway": gw}, "Checkout order initialized")


@router.post("/checkout/credits")
def buy_credits(payload: BuyCreditsIn, auth: AuthContext = Depends(require_permission("billing:manage")), db: Session = Depends(get_db)):
    cfg = get_monetization_config(db)
    if not cfg.model_c_pay_per_job_enabled:
        raise AppError("Pay-per-job credits are currently disabled.", 403, "MODEL_DISABLED")
    unit_map = {
        "standard": cfg.single_job_price_inr,
        "featured": cfg.featured_job_price_inr,
        "urgent": cfg.urgent_hiring_price_inr,
        "bulk": int(cfg.single_job_price_inr * 0.8),
    }
    subtotal = unit_map.get(payload.credit_type, cfg.single_job_price_inr) * max(1, payload.quantity)
    discount, applied_coupon = _apply_coupon(db, subtotal, payload.coupon_code)
    tax = int(round((subtotal - discount) * (cfg.default_tax_pct / 100.0)))
    total = (subtotal - discount) + tax

    idem = payload.idempotency_key or f"crd-{auth.company_id}-{new_uuid()[:10]}"
    inv = Invoice(
        invoice_number=f"INV-{datetime.now(timezone.utc).year}-{new_uuid()[:6].upper()}",
        company_id=auth.company_id, description=f"{payload.quantity}x {payload.credit_type.title()} Job Posting Credit",
        subtotal=subtotal, discount_amount=discount, tax_amount=tax, total_amount=total,
        currency="INR", status="pending",
    )
    db.add(inv)
    db.flush()
    gw = create_gateway_order(payload.provider, total, "INR", inv.invoice_number)
    pay = Payment(
        company_id=auth.company_id, invoice_id=inv.id, provider=payload.provider,
        provider_order_id=gw["provider_order_id"], idempotency_key=idem, amount=total,
        currency="INR", status=gw["status"], purpose="job_credit",
        metadata_json={"credit_type": payload.credit_type, "quantity": payload.quantity, "coupon": applied_coupon},
    )
    db.add(pay)
    db.commit()
    return ok({"payment_id": pay.id, "invoice_id": inv.id, "total_amount": total, "gateway": gw}, "Credit order initialized")


@router.post("/webhooks/{provider}")
async def payment_webhook(
    provider: str,
    request: Request,
    x_webhook_signature: str = Header(default=""),
    x_razorpay_signature: str = Header(default=""),
    stripe_signature: str = Header(default=""),
    db: Session = Depends(get_db),
):
    """Secure, HMAC-verified, idempotent webhook handler for Razorpay & Stripe."""
    raw = await request.body()
    sig = x_webhook_signature or x_razorpay_signature or stripe_signature
    secret_configured, valid = verify_webhook_signature(provider, raw, sig)

    if not secret_configured:
        PAYMENT_WEBHOOKS_TOTAL.labels(provider=provider, status="missing_secret").inc()
        raise AppError(f"Webhook secret for '{provider}' is not configured.", 503, "WEBHOOK_SECRET_MISSING")
    if not valid:
        PAYMENT_WEBHOOKS_TOTAL.labels(provider=provider, status="invalid_signature").inc()
        raise AppError("Invalid webhook HMAC signature", 401, "INVALID_SIGNATURE")

    body = json.loads(raw.decode("utf-8") or "{}")
    event_id = str(body.get("event_id") or body.get("id") or new_uuid())
    event_type = str(body.get("event") or body.get("type") or "payment.captured")

    # Idempotency check
    existing = db.query(PaymentEvent).filter_by(provider=provider.lower(), event_id=event_id).first()
    if existing:
        PAYMENT_WEBHOOKS_TOTAL.labels(provider=provider, status="duplicate").inc()
        return ok({"event_id": event_id, "duplicate": True}, "Event already processed")

    ev = PaymentEvent(provider=provider.lower(), event_id=event_id, event_type=event_type, signature_valid=True, payload=body)
    db.add(ev)
    db.flush()

    order_id = body.get("provider_order_id") or body.get("order_id")
    if order_id and "captured" in event_type or "succeeded" in event_type:
        pay = db.query(Payment).filter_by(provider_order_id=order_id).first()
        if pay and pay.status != "captured":
            pay.status = "captured"
            pay.provider_payment_id = body.get("provider_payment_id") or f"cap_{event_id[:12]}"
            if pay.invoice_id:
                inv = db.query(Invoice).filter_by(id=pay.invoice_id).first()
                if inv:
                    inv.status = "paid"
                    inv.paid_at = datetime.now(timezone.utc)
            if pay.purpose == "subscription":
                plan_code = (pay.metadata_json or {}).get("plan_code")
                plan = db.query(SubscriptionPlan).filter_by(code=plan_code).first()
                if plan:
                    db.add(Subscription(
                        company_id=pay.company_id, plan_id=plan.id, status="active",
                        billing_cycle=plan.billing_cycle,
                        current_period_start=datetime.now(timezone.utc),
                        current_period_end=datetime.now(timezone.utc) + timedelta(days=30 if plan.billing_cycle == "monthly" else 90),
                        currency=pay.currency, amount=pay.amount,
                    ))
            elif pay.purpose == "job_credit":
                meta = pay.metadata_json or {}
                ctype = meta.get("credit_type", "standard")
                qty = int(meta.get("quantity", 1))
                row = db.query(JobPostingCredit).filter_by(company_id=pay.company_id, credit_type=ctype).first()
                if row:
                    row.balance += qty
                    row.total_purchased += qty
                else:
                    row = JobPostingCredit(company_id=pay.company_id, credit_type=ctype, balance=qty, total_purchased=qty)
                    db.add(row)
                db.flush()
                db.add(CreditTransaction(company_id=pay.company_id, credit_type=ctype, delta=qty, balance_after=row.balance, reason="Verified payment webhook credit grant", reference_id=pay.id))

    ev.processed = True
    PAYMENT_WEBHOOKS_TOTAL.labels(provider=provider, status="processed").inc()
    db.commit()
    return ok({"event_id": event_id, "processed": True}, "Webhook processed")
