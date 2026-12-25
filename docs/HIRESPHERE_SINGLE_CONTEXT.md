# HireSphere — Single Project Context

> **HireSphere** is a full-stack, multi-tenant **AI-Powered Job Marketplace & Enterprise Applicant Tracking System (ATS)** built with FastAPI, SQLAlchemy, React 18, TypeScript, Vite, and Tailwind CSS.
> Job seekers are always **free**; companies and recruiters operate on **plans, subscriptions, licenses, pay-per-job credits, and enterprise contracts**.

---

## 1. Repository Layout

```text
/Users/aarvik/Documents/Hireus/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI entrypoint (/api/v1)
│   │   ├── core/                # config, database, security, deps, storage, entitlements, company_code, mock_data, licensing, seed
│   │   ├── models/              # auth, candidate, employer, job, application, billing, etc.
│   │   ├── auth/                # registration, login, OTP, OAuth (Google/LinkedIn), MFA, sessions
│   │   ├── candidates/          # profile, photo/cover upload, experiences, resumes/cover letters, theme prefs
│   │   ├── employers/           # company profile, logo/cover, branches, departments CRUD, team, custom roles, offer templates
│   │   ├── jobs/                # public & employer jobs CRUD, auto ref ID, plan-aware scheduling, global theme
│   │   ├── applications/        # apply, withdraw, timeline, email + document pack dispatch & attachments
│   │   ├── ats/                 # Kanban pipeline, stage moves, notes, tags, candidate search & full profile detail
│   │   ├── interviews/          # scheduling, feedback, scorecards
│   │   ├── talent_crm/          # talent pools, offers (auto-creates team member + permanent candidate copy), onboarding
│   │   ├── admin/               # KPIs, employers queue, onboard studio, credentials console, moderation, billing, RBAC, audit
│   │   └── ...                  # assessments, billing, payments, notifications, analytics, ai, integrations, support
│   └── tests/test_hiresphere.py # 36 automated Pytest integration tests (all passing)
├── frontend/
│   ├── shared-ui/               # ThemeProvider, PortalShell, CompanyLogo, TechStackLogo, primitives, theme.css
│   ├── candidate-portal/        # Port 5193 — Public Marketplace + Candidate Studio
│   ├── employer-portal/         # Port 5194 — Employer ATS Studio
│   └── admin-portal/            # Port 5195 — Master Super Admin Command Center
└── docs/
    ├── plans-and-monetization.md
    └── HIRESPHERE_SINGLE_CONTEXT.md
```

---

## 2. Live Local URLs & Seed Credentials

| Service | URL |
|---|---|
| **Backend API** (FastAPI / Uvicorn) | `http://127.0.0.1:8020` (Swagger: `/docs`) |
| **Candidate Marketplace & Studio** | `http://127.0.0.1:5193/` |
| **Employer ATS Studio** | `http://127.0.0.1:5194/` |
| **Master Super Admin** | `http://127.0.0.1:5195/` |

**Default local dev password for all seed accounts:** `HireSphere@2026!`
- **Master Super Admin (`MASTER`):** `admin@hiresphere.in`
- **Moderator (non-Master):** `moderator@hiresphere.in`
- **Candidate:** `candidate@hiresphere.in`
- **Employer Owner (KalaVeda Technologies):** `employer@kalaveda.example.in`

---

## 3. Portal Capabilities & Key Routes

### Candidate Marketplace & Studio (`:5193`)
- `/` — Public job browsing by **tech stack** & **company** with real logos (login required for full job details & applying).
- `/dashboard` — 4-view switcher (`Bento`, `Minimal`, `Tiles`, `Executive`).
- `/jobs` — Job search (Split/Grid/Table) with posted date/time + live `"ago"` badge & realigned 3-row detail header.
- `/applications` — Executive **Master–Detail Split Workspace** for Applications & **permanent saved Offer Letter copies** (view full 10-page pack, Annexures A & B, HR/Owner signatures, original attachments, Download A4 PDF).
- `/profile` — Full-width Career Profile with **cover photo upload**, avatar crop/zoom, current & previous Work Experience CRUD, Skills, Education, Projects, Certifications, Job Preferences.
- `/resumes` — 2-column Document Studio for **Resumes / CVs & Cover Letters** (upload + builder).
- `/resources` — Career Hub (Companies, Referrals, Reviews, Campus Drives).
- `/settings` — Outlook-style left-sidebar Settings incl. **personal Theme Preferences** (saved per logged-in candidate; OS light/dark/system sync) + Security/MFA/Sessions/DPDP Privacy.

### Employer ATS Studio (`:5194`)
- `/` — 4-view **Company Dashboard** (`Command` default, `Bento`, `Minimal`, `Executive`) live-synced with company cover photo, logo, code, owner, and employee strength.
- `/analytics` — Real DB-backed hiring funnel, source breakdown, work-mode mix, job & recruiter performance.
- `/jobs` & `/jobs/new` — Minimal ledger + full CRUD (`View`, `Edit`, `Publish/Unpublish`, `Duplicate`, `Extend +30d`, `Featured`, `CSV Export`, `Delete`) + **auto-generated Company Code Job Ref IDs** + **plan-aware scheduling**.
- `/applications` & `/pipeline` — Drag-and-drop Kanban Board/List + table with **Mail / Offer Pack** button right beside every stage selector (template presets, **watermarked Draft Preview**, **clean un-watermarked original dispatch**, custom file attachments, sent history, print/save PDF).
- `/candidates` — Privacy-preserving Candidate Search (Cards/Table) opening a **full Candidate Profile Drawer** (experiences, education, skills, projects, certs, preferences, resumes).
- `/team` — 5-tab Team Management: **`Org Flow`** (Microsoft Teams-style vertical chart), **`Levels`** (L1–L5/CR), **`Departments (N)`** (full CRUD + head of dept + staffing goal + bulk assign/reassign + per-dept Roles & Responsibilities + L1–L5 Portal Matrix), **`Flat Table`**, and **`Custom Roles (N)`** CRUD.
- `/company` — 5-tab Company Profile (`Overview & Mandatory *`, `Owner & Leadership`, `Culture & Benefits`, `Legal & Verification`, `Branches & Depts`) with **logo & background cover upload** and live dashboard sync.
- `/offers` & `/onboarding` — Offer release **auto-creates a Team Management member** (updated on acceptance) and **permanently saves an immutable Offer Copy in the Candidate Portal**.
- `/offer-templates` *(Sidebar label: **`Templates`**)* — Per-company **10-page MNC Offer Letter Pack Studio** (appointment conditions, BGV, probation, comp/benefits, leave, NDA/IP, POSH/ethics, DPDP/InfoSec, **Annexure A Terms & Conditions**, **Annexure B INR Salary Breakup**, **Draw/Upload HR Signature & Company Owner Signature**, watermarked preview & clean 10-page PDF).
- `/licenses`, `/billing`, `/integrations`, `/settings`.

### Master Super Admin Command Center (`:5195`)
- `/` — Real DB platform KPIs + mock data enable/disable switch.
- `/employers` — Compact **Employers & Verification Queue** strictly gated by **`MASTER` role + password confirmation modal** (`admin@hiresphere.in` / dev password pill with Eye & Copy beside `MASTER Authorized`). Includes **Company Login Credentials Console** (list accounts, Generate/Custom password, View session password / honest bcrypt status, Resend 24h reset token, Revoke sessions, Suspend/Reactivate).
- `/employers/onboard` — Dedicated 4-step **Provisioning Studio** (`Identity & Brand`, `HQ/Culture/Legal`, `Owner Account`, `Verify & License`) with live company card preview, checklist, and post-onboarding Login & License Card copy.
- `/candidates`, `/jobs` — Filterable by company, tech stack, experience, and status.
- `/licenses`, `/monetization`, `/ai`, `/integrations`, `/support`, `/roles`, `/audit`, `/cms`, `/candidate-tabs`, `/theme` *(Global Design Studio — strictly Admin-only!)*, `/taxonomy`, `/notifications`, `/settings`.

---

## 4. Monetization & Plan Entitlements

Priority resolution in `backend/app/core/entitlements.py`:
1. **Model D — Enterprise Contract** (custom negotiated limits, SSO, API)
2. **Promotional Free Period** (temporarily unlimited)
3. **Model A — Paid Subscription** (`free`, `starter`, `professional`, `business`, `enterprise`)
4. **Model B — Free Mode** (`3` jobs, `2` seats fallback)
5. **Model C — Pay-Per-Job Credits** (Single ₹1,999 · Featured ₹4,999 · Urgent ₹2,999)

| Plan | Price (INR/USD) | Jobs | Owner (`HS-OWN`) | TA Director (`HS-TAD`) | Recruiter (`HS-REC`) | Schedule Ahead | Max Live Days |
|---|---|---:|---:|---:|---:|---:|---:|
| `free` | ₹0 / \$0 | 3 | 1 | 0 | 1 | 7d | 30d |
| `starter` | ₹4,999 / \$69 | 10 | 1 | 1 | 3 | 14d | 45d |
| `professional` | ₹14,999 / \$199 | 35 | 2 | 3 | 10 | 30d | 60d |
| `business` | ₹39,999 / \$499 | 100 | 3 | 7 | 30 | 60d | 90d |
| `enterprise` | ₹299,999 / \$3,999 | ∞ | ∞ | ∞ | ∞ | 180d | 180d |

---

## 5. Key Storage & Design Decisions (Zero Extra Migrations)

Additional per-user / per-company metadata uses `PlatformSetting`:
- `candidate_theme:{user_id}` — Candidate personal Outlook-style theme override.
- `candidate_cover:{user_id}` — Candidate profile cover photo URL.
- `company_cover:{company_id}` — Company profile & dashboard cover image URL.
- `dept_meta:{company_id}:{dept_id}` — Department code, color, target headcount, roles & responsibilities charter.
- `offer_templates:{company_id}` — Company 10-page MNC offer templates + HR & Owner signatures.
- `app_emails:{application_id}` — Sent candidate email & document pack history.
- `candidate_offer_copy:{user_id}:{offer_id}` — Immutable candidate copy of released/accepted offer packs.

---

## 6. Hard Constraints & Verification Rules

- **Strict `MASTER` gate** for all Employers & Verification Queue mutations and company credentials actions.
- **Global Design Studio** lives strictly in Master Super Admin; **Candidates** keep personal theme prefs when logged in; **Employer ATS Studio** and logged-out Marketplace have no theme controls.
- **Global crisp dark fonts** in light mode (`frontend/shared-ui/src/styles/theme.css`).
- **Exact route matching (`end`)** on `PortalShell` `NavLink` menus so parent/child routes never double-highlight.
- **Security honesty**: Never log plaintext passwords in `AuditLog`; never fake SMTP delivery when `SMTP_HOST` is unset; watermark applies only to Preview, while Send dispatches clean original files.
- **Verification commands**:
  - Backend: `cd backend && .venv/bin/pytest tests -v` (**36/36 passed**)
  - Frontends: `cd frontend && npm --workspace=<portal> run typecheck && npm --workspace=<portal> run build` (**0 errors**)
- Note: Uvicorn runs without `--reload`; restart the backend daemon after Python edits. Do not disturb unrelated host processes on ports `8000` and `5173`.
