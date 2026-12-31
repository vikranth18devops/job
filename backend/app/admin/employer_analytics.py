"""Master Admin — Comprehensive Employer Analytics & Health Intelligence."""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.core.responses import ok
from app.models import (
    Application,
    Company,
    CompanyMember,
    Department,
    Interview,
    Job,
    License,
    ModerationCase,
    Payment,
    PlatformSetting,
    SupportTicket,
    User,
)

STAGE_KEYS = [
    "screening",
    "screen_done",
    "iv_scheduled",
    "iv_done",
    "evaluation",
    "selected",
    "on_hold",
    "rejected",
]


def _parse_dt(val: Any) -> Optional[datetime]:
    if not val:
        return None
    if isinstance(val, datetime):
        return val if val.tzinfo else val.replace(tzinfo=timezone.utc)
    if isinstance(val, str):
        try:
            dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except Exception:
            return None
    return None


def _cutoff_for_range(rng: str) -> Optional[datetime]:
    now = datetime.now(timezone.utc)
    r = (rng or "all").lower()
    if r == "7d":
        return now - timedelta(days=7)
    if r == "30d":
        return now - timedelta(days=30)
    if r == "90d":
        return now - timedelta(days=90)
    if r == "ytd":
        return datetime(now.year, 1, 1, tzinfo=timezone.utc)
    return None


def _map_app_stage(app: Application) -> str:
    code = (app.current_stage_code or "").strip().lower()
    if code in STAGE_KEYS:
        return code
    st = (app.status or "").strip().lower()
    if st in ("applied", "submitted", "new", "screening"):
        return "screening"
    if st in ("shortlisted", "screen_done", "screening_completed"):
        return "screen_done"
    if st in ("interview_scheduled", "iv_scheduled"):
        return "iv_scheduled"
    if st in ("interview_completed", "iv_done"):
        return "iv_done"
    if st in ("under_evaluation", "evaluation"):
        return "evaluation"
    if st in ("selected", "offer_released", "offer_accepted", "offer_confirmed", "onboarded"):
        return "selected"
    if st in ("on_hold",):
        return "on_hold"
    if st in ("rejected", "withdrawn", "cancelled"):
        return "rejected"
    return "screening"


def build_employer_analytics(db: Session, range_key: str = "all") -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    cutoff = _cutoff_for_range(range_key)

    companies: List[Company] = (
        db.query(Company)
        .filter(Company.is_deleted.is_(False))
        .order_by(Company.created_at.desc())
        .all()
    )
    company_ids = [c.id for c in companies]

    # Preload platform settings for upgrades, tab overrides, lifecycle BGV, offer templates
    ps_rows = db.query(PlatformSetting).filter(
        PlatformSetting.key.in_([
            "company_license_pending",
            "company_tab_overrides",
        ])
    ).all()
    ps_map = {p.key: (p.value_json if isinstance(p.value_json, dict) else {}) for p in ps_rows}
    pending_upgrades = ps_map.get("company_license_pending", {})
    tab_overrides_map = ps_map.get("company_tab_overrides", {})

    dummy_rows = db.query(PlatformSetting).filter(
        PlatformSetting.key.like("auto_provisioned_dummy_users:%")
    ).all()
    exempt_uids_by_cid: Dict[str, set] = {}
    for row in dummy_rows:
        cid_k = row.key.split(":", 1)[1] if ":" in row.key else ""
        if cid_k and isinstance(row.value_json, dict):
            exempt_uids_by_cid[cid_k] = {str(x) for x in (row.value_json.get("user_ids") or []) if x}

    # Preload lifecycle & offer template counts per company
    lc_rows = db.query(PlatformSetting).filter(
        PlatformSetting.key.like("lifecycle_bgv:%")
    ).all()
    lifecycle_by_cid: Dict[str, Dict[str, Any]] = {}
    for row in lc_rows:
        cid = row.key.split(":", 1)[1] if ":" in row.key else ""
        if cid and isinstance(row.value_json, dict):
            lifecycle_by_cid[cid] = row.value_json

    tpl_rows = db.query(PlatformSetting).filter(
        PlatformSetting.key.like("offer_templates:%")
    ).all()
    tpl_count_by_cid: Dict[str, int] = {}
    for row in tpl_rows:
        cid = row.key.split(":", 1)[1] if ":" in row.key else ""
        val = row.value_json
        if isinstance(val, dict):
            tpls = val.get("templates") or []
            tpl_count_by_cid[cid] = len(tpls)
        elif isinstance(val, list):
            tpl_count_by_cid[cid] = len(val)

    # Preload bulk relations
    licenses_by_cid: Dict[str, List[License]] = defaultdict(list)
    for lic in db.query(License).order_by(License.created_at.desc()).all():
        if lic.company_id:
            licenses_by_cid[lic.company_id].append(lic)

    members_by_cid: Dict[str, List[CompanyMember]] = defaultdict(list)
    for m in db.query(CompanyMember).all():
        if m.company_id:
            members_by_cid[m.company_id].append(m)

    depts_by_cid: Dict[str, List[Department]] = defaultdict(list)
    for d in db.query(Department).all():
        if d.company_id:
            depts_by_cid[d.company_id].append(d)

    all_users: Dict[str, User] = {u.id: u for u in db.query(User).all()}

    jobs_by_cid: Dict[str, List[Job]] = defaultdict(list)
    job_to_cid: Dict[str, str] = {}
    all_jobs = db.query(Job).filter(Job.is_deleted.is_(False)).all()
    for j in all_jobs:
        if j.company_id:
            job_to_cid[j.id] = j.company_id
            j_dt = _parse_dt(j.created_at)
            if not cutoff or (j_dt and j_dt >= cutoff):
                jobs_by_cid[j.company_id].append(j)

    apps_by_cid: Dict[str, List[Application]] = defaultdict(list)
    all_apps = db.query(Application).all()
    for a in all_apps:
        cid = job_to_cid.get(a.job_id) if a.job_id else None
        if not cid:
            continue
        a_dt = _parse_dt(a.created_at)
        if not cutoff or (a_dt and a_dt >= cutoff):
            apps_by_cid[cid].append(a)

    interviews_by_cid: Dict[str, List[Interview]] = defaultdict(list)
    app_to_cid: Dict[str, str] = {a.id: job_to_cid.get(a.job_id, "") for a in all_apps if a.job_id}
    for iv in db.query(Interview).all():
        cid = app_to_cid.get(getattr(iv, "application_id", "") or "")
        if cid:
            iv_dt = _parse_dt(getattr(iv, "scheduled_at", None) or getattr(iv, "created_at", None))
            if not cutoff or (iv_dt and iv_dt >= cutoff):
                interviews_by_cid[cid].append(iv)

    payments_by_cid: Dict[str, List[Payment]] = defaultdict(list)
    for p in db.query(Payment).all():
        cid = getattr(p, "company_id", None)
        if cid:
            p_dt = _parse_dt(p.created_at)
            if not cutoff or (p_dt and p_dt >= cutoff):
                payments_by_cid[cid].append(p)

    tickets_by_cid: Dict[str, int] = defaultdict(int)
    for t in db.query(SupportTicket).filter(SupportTicket.status.in_(["open", "in_progress", "escalated"])).all():
        cid = getattr(t, "company_id", None)
        if not cid and getattr(t, "user_id", None):
            u = all_users.get(t.user_id)
            cid = getattr(u, "company_id", None) if u else None
        if cid:
            tickets_by_cid[cid] += 1

    mod_by_cid: Dict[str, int] = defaultdict(int)
    for mc in db.query(ModerationCase).filter_by(status="open").all():
        cid = getattr(mc, "company_id", None)
        if cid:
            mod_by_cid[cid] += 1

    # Aggregators
    industry_agg: Dict[str, Dict[str, Any]] = {}
    city_agg: Dict[str, Dict[str, Any]] = {}
    tier_agg: Dict[str, Dict[str, Any]] = {}
    platform_funnel: Dict[str, int] = {k: 0 for k in STAGE_KEYS}
    alerts: List[Dict[str, Any]] = []
    employer_rows: List[Dict[str, Any]] = []

    total_mfa_users = 0
    total_team_users = 0
    total_seats_used = 0
    total_seats_limit = 0
    total_revenue_inr = 0.0
    total_jobs = 0
    total_active_jobs = 0
    total_pending_jobs = 0
    total_apps = 0
    total_interviews = 0
    total_offers_released = 0
    total_offers_accepted = 0
    total_bgv_in_progress = 0
    total_bgv_completed = 0
    total_onboarded = 0
    expiring_soon_count = 0
    upsell_count = 0
    at_risk_count = 0

    for comp in companies:
        cid = comp.id
        lics = licenses_by_cid.get(cid, [])
        active_lic = next((l for l in lics if (l.status or "").lower() == "active"), lics[0] if lics else None)
        tier = (active_lic.tier if active_lic else None) or "unlicensed"
        lic_status = (active_lic.status if active_lic else None) or "none"
        exp_dt = _parse_dt(active_lic.expires_at) if active_lic else None
        days_to_expiry = (exp_dt - now).days if exp_dt else None
        if days_to_expiry is not None and 0 <= days_to_expiry <= 30:
            expiring_soon_count += 1

        seats_limit = 20 if tier == "company_starter" else (100 if tier == "company_growth" else (500 if tier == "company_enterprise" else 0))
        members = members_by_cid.get(cid, [])
        member_uids = {m.user_id for m in members if m.user_id}
        if comp.owner_user_id:
            member_uids.add(comp.owner_user_id)
        team_count = len(member_uids)
        exempt_uids = exempt_uids_by_cid.get(cid, set())
        seats_used = len([uid for uid in member_uids if uid not in exempt_uids])
        seat_pct = round(min(100.0, (seats_used / seats_limit) * 100.0), 1) if seats_limit > 0 else 0.0

        total_seats_used += seats_used
        total_seats_limit += seats_limit

        mfa_cnt = sum(1 for uid in member_uids if all_users.get(uid) and getattr(all_users[uid], "mfa_enabled", False))
        mfa_pct = round((mfa_cnt / team_count) * 100.0, 1) if team_count > 0 else 0.0
        total_mfa_users += mfa_cnt
        total_team_users += team_count

        depts = depts_by_cid.get(cid, [])
        dept_count = len(depts)
        dept_admins_count = sum(1 for d in depts if d.head_user_id)

        owner_user = all_users.get(comp.owner_user_id) if comp.owner_user_id else None
        owner_email = (owner_user.email if owner_user else None) or comp.email or ""

        c_jobs = jobs_by_cid.get(cid, [])
        j_total = len(c_jobs)
        j_active = sum(1 for j in c_jobs if (j.status or "").lower() == "published")
        j_pending = sum(1 for j in c_jobs if (j.status or "").lower() == "pending_approval")
        j_closed = sum(1 for j in c_jobs if (j.status or "").lower() in ("closed", "archived", "filled"))

        c_apps = apps_by_cid.get(cid, [])
        a_total = len(c_apps)
        stage_counts = {k: 0 for k in STAGE_KEYS}
        for a in c_apps:
            st_key = _map_app_stage(a)
            stage_counts[st_key] += 1
            platform_funnel[st_key] += 1

        app_to_job_ratio = round(a_total / j_total, 1) if j_total > 0 else 0.0
        c_ivs = interviews_by_cid.get(cid, [])
        iv_total = len(c_ivs)

        # Lifecycle BGV stats
        lc_state = lifecycle_by_cid.get(cid, {})
        lc_reqs = lc_state.get("requests") or []
        offers_rel = 0
        offers_acc = 0
        bgv_in_prog = 0
        bgv_done = 0
        onboarded = 0
        hire_days: List[float] = []
        for req in lc_reqs:
            r_status = str(req.get("recruitment_status") or req.get("status") or "").lower()
            if req.get("offer") or "offer" in r_status or "onboard" in r_status:
                offers_rel += 1
            if any(k in r_status for k in ("offer accepted", "offer confirmed", "joining confirmed", "onboarded")):
                offers_acc += 1
                created_dt = _parse_dt(req.get("created_at"))
                acc_dt = _parse_dt((req.get("offer") or {}).get("responded_at") or req.get("updated_at"))
                if created_dt and acc_dt and acc_dt >= created_dt:
                    hire_days.append((acc_dt - created_dt).days)
            if "bgv in progress" in r_status:
                bgv_in_prog += 1
            if "bgv completed" in r_status:
                bgv_done += 1
            if "onboarded" in r_status:
                onboarded += 1

        # Fallback to Application status if lifecycle requests have no offers recorded
        if offers_rel == 0:
            offers_rel = sum(1 for a in c_apps if (a.status or "").lower() in ("offer_released", "offer_accepted", "offer_confirmed", "onboarded"))
        if offers_acc == 0:
            offers_acc = sum(1 for a in c_apps if (a.status or "").lower() in ("offer_accepted", "offer_confirmed", "onboarded"))

        offer_acc_pct = round((offers_acc / offers_rel) * 100.0, 1) if offers_rel > 0 else 0.0
        avg_days_to_hire = round(sum(hire_days) / len(hire_days), 1) if hire_days else None

        c_pays = payments_by_cid.get(cid, [])
        rev_inr = round(sum(float(p.amount or 0) for p in c_pays if (p.status or "").lower() == "captured" and (p.currency or "INR").upper() == "INR"), 2)
        open_tickets = tickets_by_cid.get(cid, 0)
        open_mod = mod_by_cid.get(cid, 0)
        pending_upg = cid in pending_upgrades
        tab_overrides = tab_overrides_map.get(cid) if isinstance(tab_overrides_map.get(cid), dict) else {}
        zoom_connected = bool((lc_state.get("integrations") or {}).get("zoom", {}).get("connected"))
        tpl_count = tpl_count_by_cid.get(cid, 0)

        # Last activity timestamp across company/jobs/apps
        cand_dates = [_parse_dt(comp.updated_at or comp.created_at)]
        cand_dates.extend(_parse_dt(j.updated_at or j.created_at) for j in c_jobs[:10])
        cand_dates.extend(_parse_dt(a.updated_at or a.created_at) for a in c_apps[:10])
        valid_dates = [d for d in cand_dates if d is not None]
        last_activity_dt = max(valid_dates) if valid_dates else None
        days_idle = (now - last_activity_dt).days if last_activity_dt else 999

        # Health Score (0-100)
        score = 0
        if (comp.verification_status or "").lower() == "verified":
            score += 25
        if lic_status == "active":
            score += 15
        if j_active > 0:
            score += min(20, 10 + j_active * 2)
        if a_total > 0:
            score += min(15, 5 + a_total)
        if dept_admins_count >= 5:
            score += 10
        elif dept_admins_count >= 1:
            score += 5
        if days_idle <= 7:
            score += 10
        elif days_idle <= 30:
            score += 5
        if open_tickets == 0 and open_mod == 0:
            score += 5
        health_score = max(0, min(100, score))

        alert_reasons: List[str] = []
        if (comp.verification_status or "").lower() != "verified":
            alert_reasons.append("Pending verification")
        if pending_upg:
            alert_reasons.append("Pending plan upgrade")
        if days_to_expiry is not None and 0 <= days_to_expiry <= 30:
            alert_reasons.append(f"License expires in {days_to_expiry}d")
        if seats_limit > 0 and seat_pct >= 80:
            alert_reasons.append(f"High seat usage ({seat_pct:.0f}%)")
        if dept_count < 7:
            alert_reasons.append(f"Departments incomplete ({dept_count}/7)")
        if open_tickets > 0:
            alert_reasons.append(f"{open_tickets} open ticket(s)")
        if days_idle > 30:
            alert_reasons.append(f"Dormant ({days_idle}d idle)")

        upsell_signal = bool(
            (seats_limit > 0 and seat_pct >= 80) or (tier == "company_starter" and j_active >= 5)
        )
        if upsell_signal:
            upsell_count += 1

        if health_score >= 70:
            risk_level = "healthy"
        elif health_score >= 45:
            risk_level = "watch"
        else:
            risk_level = "at_risk"
            at_risk_count += 1

        if pending_upg or (days_to_expiry is not None and 0 <= days_to_expiry <= 14) or open_tickets >= 2:
            alerts.append({
                "company_id": cid,
                "company_name": comp.name,
                "company_slug": comp.slug,
                "severity": "high" if (days_to_expiry is not None and days_to_expiry <= 7) or open_tickets >= 3 else "medium",
                "reasons": alert_reasons[:3],
            })

        # Rollups
        total_revenue_inr += rev_inr
        total_jobs += j_total
        total_active_jobs += j_active
        total_pending_jobs += j_pending
        total_apps += a_total
        total_interviews += iv_total
        total_offers_released += offers_rel
        total_offers_accepted += offers_acc
        total_bgv_in_progress += bgv_in_prog
        total_bgv_completed += bgv_done
        total_onboarded += onboarded

        ind_key = (comp.industry or "Unspecified").strip() or "Unspecified"
        if ind_key not in industry_agg:
            industry_agg[ind_key] = {"name": ind_key, "count": 0, "jobs": 0, "apps": 0}
        industry_agg[ind_key]["count"] += 1
        industry_agg[ind_key]["jobs"] += j_total
        industry_agg[ind_key]["apps"] += a_total

        city_key = (comp.city or "Unspecified").strip() or "Unspecified"
        if city_key not in city_agg:
            city_agg[city_key] = {"name": city_key, "count": 0, "jobs": 0}
        city_agg[city_key]["count"] += 1
        city_agg[city_key]["jobs"] += j_total

        if tier not in tier_agg:
            tier_agg[tier] = {"tier": tier, "count": 0, "revenue_inr": 0.0}
        tier_agg[tier]["count"] += 1
        tier_agg[tier]["revenue_inr"] = round(tier_agg[tier]["revenue_inr"] + rev_inr, 2)

        employer_rows.append({
            "id": cid,
            "name": comp.name,
            "slug": comp.slug,
            "company_code": comp.company_code,
            "logo_url": comp.logo_url,
            "brand_color": comp.brand_color or "#0D9488",
            "industry": ind_key,
            "city": city_key,
            "country": comp.country or "India",
            "verification_status": comp.verification_status or "pending",
            "owner_email": owner_email,
            "created_at": comp.created_at.isoformat() if comp.created_at else None,
            "last_activity_at": last_activity_dt.isoformat() if last_activity_dt else None,
            "days_idle": days_idle,
            "tier": tier,
            "license_status": lic_status,
            "expires_at": exp_dt.isoformat() if exp_dt else None,
            "days_to_expiry": days_to_expiry,
            "pending_upgrade": pending_upg,
            "seats_used": seats_used,
            "seats_limit": seats_limit,
            "seat_pct": seat_pct,
            "team_count": team_count,
            "dept_count": dept_count,
            "dept_admins_count": dept_admins_count,
            "mfa_enabled_count": mfa_cnt,
            "mfa_pct": mfa_pct,
            "zoom_connected": zoom_connected,
            "tab_overrides_count": len(tab_overrides),
            "offer_templates_count": tpl_count,
            "total_jobs": j_total,
            "active_jobs": j_active,
            "pending_jobs": j_pending,
            "closed_jobs": j_closed,
            "app_to_job_ratio": app_to_job_ratio,
            "total_apps": a_total,
            "stages": stage_counts,
            "total_interviews": iv_total,
            "offers_released": offers_rel,
            "offers_accepted": offers_acc,
            "offer_acceptance_pct": offer_acc_pct,
            "avg_days_to_hire": avg_days_to_hire,
            "bgv_in_progress": bgv_in_prog,
            "bgv_completed": bgv_done,
            "onboarded": onboarded,
            "revenue_inr": rev_inr,
            "transactions": len(c_pays),
            "open_tickets": open_tickets,
            "open_moderation": open_mod,
            "health_score": health_score,
            "risk_level": risk_level,
            "upsell_signal": upsell_signal,
            "alert_reasons": alert_reasons,
        })

    # 6-month trend buckets
    month_buckets: List[Dict[str, Any]] = []
    for offset in range(5, -1, -1):
        y = now.year
        m = now.month - offset
        while m <= 0:
            m += 12
            y -= 1
        label = datetime(y, m, 1, tzinfo=timezone.utc).strftime("%b %y")
        month_buckets.append({
            "key": f"{y:04d}-{m:02d}",
            "month": label,
            "employers": 0,
            "jobs": 0,
            "applications": 0,
            "hires": 0,
            "revenue_inr": 0.0,
        })
    bucket_map = {b["key"]: b for b in month_buckets}
    for comp in companies:
        dt = _parse_dt(comp.created_at)
        if dt and dt.strftime("%Y-%m") in bucket_map:
            bucket_map[dt.strftime("%Y-%m")]["employers"] += 1
    for j in all_jobs:
        dt = _parse_dt(j.created_at)
        if dt and dt.strftime("%Y-%m") in bucket_map:
            bucket_map[dt.strftime("%Y-%m")]["jobs"] += 1
    for a in all_apps:
        dt = _parse_dt(a.created_at)
        if dt and dt.strftime("%Y-%m") in bucket_map:
            b = bucket_map[dt.strftime("%Y-%m")]
            b["applications"] += 1
            if (a.status or "").lower() in ("offer_accepted", "offer_confirmed", "onboarded"):
                b["hires"] += 1
    for p in db.query(Payment).all():
        if (p.status or "").lower() == "captured" and (p.currency or "INR").upper() == "INR":
            dt = _parse_dt(p.created_at)
            if dt and dt.strftime("%Y-%m") in bucket_map:
                bucket_map[dt.strftime("%Y-%m")]["revenue_inr"] = round(
                    bucket_map[dt.strftime("%Y-%m")]["revenue_inr"] + float(p.amount or 0), 2
                )

    avg_health = round(sum(r["health_score"] for r in employer_rows) / len(employer_rows), 1) if employer_rows else 0.0
    verified_count = sum(1 for r in employer_rows if (r["verification_status"] or "").lower() == "verified")
    platform_offer_acc_pct = round((total_offers_accepted / total_offers_released) * 100.0, 1) if total_offers_released > 0 else 0.0
    platform_seat_pct = round((total_seats_used / total_seats_limit) * 100.0, 1) if total_seats_limit > 0 else 0.0
    platform_mfa_pct = round((total_mfa_users / total_team_users) * 100.0, 1) if total_team_users > 0 else 0.0

    return {
        "range": range_key,
        "generated_at": now.isoformat(),
        "summary": {
            "total_employers": len(employer_rows),
            "verified_employers": verified_count,
            "pending_employers": len(employer_rows) - verified_count,
            "pending_upgrades": len(pending_upgrades),
            "expiring_soon": expiring_soon_count,
            "upsell_opportunities": upsell_count,
            "at_risk_employers": at_risk_count,
            "avg_health_score": avg_health,
            "total_seats_used": total_seats_used,
            "total_seats_limit": total_seats_limit,
            "seat_utilization_pct": platform_seat_pct,
            "mfa_adoption_pct": platform_mfa_pct,
            "total_revenue_inr": round(total_revenue_inr, 2),
            "total_jobs": total_jobs,
            "active_jobs": total_active_jobs,
            "pending_jobs": total_pending_jobs,
            "total_applications": total_apps,
            "total_interviews": total_interviews,
            "offers_released": total_offers_released,
            "offers_accepted": total_offers_accepted,
            "offer_acceptance_pct": platform_offer_acc_pct,
            "bgv_in_progress": total_bgv_in_progress,
            "bgv_completed": total_bgv_completed,
            "onboarded": total_onboarded,
        },
        "industries": sorted(industry_agg.values(), key=lambda x: x["count"], reverse=True),
        "cities": sorted(city_agg.values(), key=lambda x: x["count"], reverse=True)[:10],
        "tiers": sorted(tier_agg.values(), key=lambda x: x["count"], reverse=True),
        "funnel": [{"stage": k, "label": k.replace("_", " ").title(), "count": platform_funnel[k]} for k in STAGE_KEYS],
        "monthly_trends": month_buckets,
        "alerts": alerts[:20],
        "employers": employer_rows,
    }
