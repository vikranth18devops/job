# HireSphere — Plans, Entitlements & Monetization Guide

Plans in **HireSphere** are stored in the database via `SubscriptionPlan` and `PlanEntitlement` (`backend/app/models/billing.py`) and resolved dynamically at runtime by the **Central Entitlement Engine** (`backend/app/core/entitlements.py`).

> Job seekers / candidates are always **free**. Licensing, subscriptions, pay-per-job credits, and enterprise contracts apply only to **employers and recruiters**.

---

## 1. Four Simultaneous Monetization Models

Master Super Admin can independently enable, disable, and configure each model via `MonetizationConfig` (`key="global"`).

### Priority Resolution Order
When checking what a company is allowed to do, `get_company_entitlements()` evaluates rules in this exact order:

1. **Model D — Enterprise Contract (`EnterpriseContract`)**: Active negotiated contract with custom job/seat limits, API access, and SSO.
2. **Promotional Free Period (`promotional_free_until`)**: Temporarily unlocks unlimited jobs and seats across the platform.
3. **Model A — Paid Subscription (`Subscription` → `SubscriptionPlan` → `PlanEntitlement`)**: Tiered limits per `feature_key`.
4. **Model B — Free Mode**: Platform fallback limits (default: `3` active jobs, `2` recruiter seats).
5. **Model C — Pay-Per-Job Credits (`JobPostingCredit`)**: Consumable credits used automatically by `consume_job_credit_if_needed()` when a company hits its active job limit.

### Pay-Per-Job Default Pricing
- **Single Job Posting:** ₹1,999 / \$29
- **Featured Job Posting:** ₹4,999
- **Urgent Hiring Add-On:** ₹2,999
- **Default Tax (GST):** 18%

Credit consumption order:
- Featured preferred: `featured` → `standard` → `bulk` → `urgent`
- Standard preferred: `standard` → `bulk` → `featured` → `urgent`

---

## 2. Default Seeded Plans

Defined in `backend/app/core/seed.py`. A limit value of **`-1`** means **Unlimited**.

| Plan Code | Name | Cycle | Price (INR / USD) | Active Jobs | Recruiter Seats | Resume DB Views | AI Credits | Analytics Level | API | SSO | Trial | Featured |
|---|---|---|---|---:|---:|---:|---:|---:|---|---|---:|---|
| `free` | Free Forever | Monthly | ₹0 / \$0 | 3 | 2 | 25 | 15 | 1 | No | No | 0d | No |
| `starter` | Starter Studio | Monthly | ₹4,999 / \$69 | 10 | 5 | 250 | 100 | 2 | No | No | 14d | No |
| `professional` | Professional Growth | Monthly | ₹14,999 / \$199 | 35 | 15 | 1,200 | 500 | 3 | Yes | No | 14d | Yes |
| `business` | Business Scale | Quarterly | ₹39,999 / \$499 | 100 | 40 | 5,000 | 2,000 | 4 | Yes | Yes | 14d | No |
| `enterprise` | Enterprise Custom | Annual | ₹299,999 / \$3,999 | Unlimited | Unlimited | Unlimited | Unlimited | 5 | Yes | Yes | 30d | No |

### Role-Based Seat Licensing Matrix (Per Plan)

Every company workspace allocates explicit licensed seats across **Company Owner** (`HS-OWN`), **TA Director** (`HS-TAD`), and **Recruiter** (`HS-REC`). Defined in `PLAN_ROLE_LICENSES` inside `backend/app/core/licensing.py` and returned live under `entitlements.role_licenses`.

| Plan Code | Company Owner (`HS-OWN`) | TA Director (`HS-TAD`) | Recruiter (`HS-REC`) | Total Licensed Seats | Add-On Seat Price (INR/mo) |
|---|---:|---:|---:|---:|---|
| `free` | **1** | **0** | **1** | **2** | Upgrade required |
| `starter` | **1** | **1** | **3** | **5** | Owner ₹1,999 · TA Dir ₹1,499 · Rec ₹799 |
| `professional` | **2** | **3** | **10** | **15** | Owner ₹1,999 · TA Dir ₹1,299 · Rec ₹699 |
| `business` | **3** | **7** | **30** | **40** | Owner ₹1,499 · TA Dir ₹999 · Rec ₹599 |
| `enterprise` | **Unlimited (`-1`)** | **Unlimited (`-1`)** | **Unlimited (`-1`)** | **Unlimited** | Negotiated SLA |

**Role-to-License Mapping:**
- `employer_owner` → **Company Owner License (`HS-OWN`)**
- `ta_director`, `employer_admin`, `hr_manager`, `hiring_manager` → **TA Director License (`HS-TAD`)**
- `recruiter` → **Recruiter License (`HS-REC`)**
- Candidates / job seekers → **Always Free** (no license required)

---

## 3. Plan-Aware Job Scheduling & Live Duration Limits

Resolved automatically by `resolve_schedule_policy()` in `backend/app/core/entitlements.py`:

| Tier / Source | Schedule Ahead Window | Default Live Duration | Max Live Duration | Allowed Duration Options (Days) | Auto-Close |
|---|---:|---:|---:|---|---|
| **Free / Pay-Per-Job** | 7 days | 30 days | 30 days | 7, 14, 30 | No |
| **Starter** | 14 days | 30 days | 45 days | 7, 14, 30, 45 | Yes |
| **Professional / Growth** | 30 days | 45 days | 60 days | 7, 14, 30, 45, 60 | Yes |
| **Business / Premium / Scale** | 60 days | 60 days | 90 days | 7, 14, 30, 45, 60, 90 | Yes |
| **Enterprise / Promo Free** | 180 days | 90 days | 180 days | 7, 14, 30, 45, 60, 90, 120, 180 | Yes |

---

## 4. Seeded Coupons & Additional Revenue Streams

### Coupons
| Code | Type | Value | Max Uses | Description |
|---|---|---:|---:|---|
| `LAUNCH25` | Percent | 25% | 500 | Launch festival 25% off any paid plan |
| `INDIA1000` | Fixed | ₹1,000 | 500 | Flat INR 1,000 off pay-per-job credit bundles |

### Optional Add-On Revenue Streams
| Code | Name | Price (INR) | Description |
|---|---|---:|---|
| `featured_candidates` | Featured Candidate Profiles | ₹499 | Boost visibility in recruiter search results |
| `sponsored_jobs` | Sponsored Job Campaigns | ₹6,999 | Top-of-feed marketplace placement for 30 days |
| `campus_hiring_pack` | Campus Hiring Suite | ₹24,999 | Bulk onboarding, college campaigns & drive analytics |
| `agency_pack` | Staffing Agency Workspace | ₹14,999 | Multi-client submissions & commission tracker |
| `assessment_pack` | Proctored Assessment Credits | ₹2,999 | 100 coding and aptitude test invitations |
| `white_label_license` | White-Label Branding Add-On | ₹49,999 | Custom domain, logos, and email branding |

---

## 5. Key Source Files

- Entitlement & scheduling engine: `backend/app/core/entitlements.py`
- Billing & plan models: `backend/app/models/billing.py`
- Seeded plans, coupons & streams: `backend/app/core/seed.py`
- Admin monetization & plan APIs: `backend/app/admin/router.py`

## 6. Portal Management URLs

- **Master Admin — Plans & Billing:** `http://127.0.0.1:5195/monetization`
- **Master Admin — Licenses:** `http://127.0.0.1:5195/licenses`
- **Employer Portal — Billing:** `http://127.0.0.1:5194/billing`
- **Employer Portal — Licenses:** `http://127.0.0.1:5194/licenses`
