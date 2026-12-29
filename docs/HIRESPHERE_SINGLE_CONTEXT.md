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
│   │   ├── employers/           # company profile, org-structure, dept_access, hrms, departments CRUD, team, custom roles, offer templates
│   │   ├── jobs/                # public & employer jobs CRUD, auto ref ID, plan-aware scheduling, global theme
│   │   ├── applications/        # apply, withdraw, timeline, email + document pack dispatch & attachments
│   │   ├── ats/                 # Kanban pipeline, stage moves, notes, tags, candidate search & full profile detail
│   │   ├── interviews/          # scheduling, feedback, scorecards
│   │   ├── talent_crm/          # talent pools, offers (auto-creates team member + permanent candidate copy), onboarding
│   │   ├── admin/               # KPIs, employers queue, onboard studio, credentials console, moderation, billing, RBAC, audit
│   │   └── ...                  # assessments, billing, payments, notifications, analytics, ai, integrations, support
│   └── tests/test_hiresphere.py # 36 automated Pytest integration tests (all passing)
├── frontend/
│   ├── shared-ui/               # ThemeProvider, PortalShell (real license badge), CompanyLogo, TechStackLogo, primitives, theme.css
│   ├── candidate-portal/        # Port 5193 — Public Marketplace + Candidate Studio
│   ├── employer-portal/         # Port 5194 — Employer Admin / HR & ATS Studio
│   ├── admin-portal/            # Port 5195 — Master Super Admin Command Center
│   └── employee-portal/         # Port 5196 — Dedicated Employee Self-Service (ESS) HRMS Portal
└── docs/
    ├── plans-and-monetization.md
    └── HIRESPHERE_SINGLE_CONTEXT.md
```

---

## 2. Live Local URLs & Seed Credentials

| Service                                    | Base URL                   | Login URL                       | Direct Key URLs                                                                                                                                         |
| ------------------------------------------ | -------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Backend API** (FastAPI / Uvicorn)  | `http://127.0.0.1:8020`  | —                              | Swagger: `http://127.0.0.1:8020/docs`                                                                                                                 |
| **Candidate Marketplace & Studio**   | `http://127.0.0.1:5193/` | `http://127.0.0.1:5193/login` | `/jobs`, `/dashboard`, `/applications`, `/profile`, `/resumes`, `/resources`, `/settings`                                                 |
| **Employer Admin / HR & ATS Studio** | `http://127.0.0.1:5194/` | `http://127.0.0.1:5194/login` | `/analytics`, `/jobs`, `/pipeline`, `/team`, `/department-teams`, `/hrms`, `/company`, `/offer-templates`                               |
| **Master Super Admin**               | `http://127.0.0.1:5195/` | `http://127.0.0.1:5195/login` | `/employers`, `/employers/onboard`, `/jobs`, `/candidates`, `/licenses`, `/monetization`, `/theme`                                        |
| **Employee HRMS Portal (ESS)**       | `http://127.0.0.1:5196/` | `http://127.0.0.1:5196/login` | `/me`, `/profile`, `/attendance`, `/leaves`, `/timesheets`, `/payroll`, `/expenses`, `/okrs`, `/assets`, `/helpdesk`, `/policies` |

**Default local dev password for all seed accounts:** `HireSphere@2026!`

- **Master Super Admin (`MASTER`):** `admin@hiresphere.in`
- **Moderator (non-Master):** `moderator@hiresphere.in`
- **Candidate:** `candidate@hiresphere.in`
- **Employer Owner (KalaVeda Technologies · `KAL1`):** `employer@kalaveda.example.in`
- **Employer Admin:** `admin@kalaveda.example.in`
- **HR Manager:** `hr@kalaveda.example.in`
- **Recruiter:** `recruiter@kalaveda.example.in`
- **Hiring Manager:** `hm@kalaveda.example.in`
- **Interviewer:** `interviewer@kalaveda.example.in`
- **Employee HRMS (`KAL1-E007` · Azure DevOps Manager · IT Team):** `vikranth.sunkarpally@kalaveda.example.in` *(password-protected Annual CTC & Payslip unlock uses this same password)*

> **CORS Origins (Backend `8020`):** Includes `localhost`/`127.0.0.1` for ports `5193`, `5194`, `5195`, `5196`, `5173`, `5174`, `5175`.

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

### Employer Admin / HR & ATS Studio (`http://127.0.0.1:5194`)

- `/` — Balanced **`Studio`** default Dashboard (`Studio`, `Analytics`, `Minimal`, `Executive`) with split cover/solid-white identity header, 4 KPI tiles, equal-height 3-column velocity/license/launchpad row, and **paginated Top Job Performance** ledger (backend returns all jobs).
- `/analytics` — Redesigned **Recruitment Analytics** (`Overview`, interactive **`Funnel & Stages`** with step-by-step flow & clickable stage inspector, `Jobs Ledger`, `Team Productivity`), 6-tile KPI strip, fixed `Offer/Stage` chart labels, and searchable/paginated ledgers.
- `/jobs` & `/jobs/new` — Minimal ledger + full CRUD (`View`, `Edit`, `Publish/Unpublish`, `Duplicate`, `Extend +30d`, `Featured`, `CSV Export`, `Delete`) + **auto-generated Company Code Job Ref IDs** + **plan-aware scheduling**.
- `/applications` & `/pipeline` — Drag-and-drop Kanban Board/List + table with **Mail / Offer Pack** button right beside every stage selector (template presets, **watermarked Draft Preview**, **clean un-watermarked original dispatch**, custom file attachments, sent history, print/save PDF).
- `/candidates` — Privacy-preserving Candidate Search (Cards/Table) opening a **full Candidate Profile Drawer** (experiences, education, skills, projects, certs, preferences, resumes).
- `/team` — 5-tab Team Management: **`Org Flow`**, **`Levels`**, **`Departments (N)`**, **`Flat Table`**, and **`Custom Roles (N)`**.
- `/department-teams` — Dedicated **Departments & Access** console: auto-seeded **IT Team** (Infra, IAM, Helpdesk, Data) & **HR Team** (license-controlled TA/Recruiters, HR Ops, Onboarding, L&D) + custom departments/subteams, **separate department login credentials**, real RBAC + department **Security Permissions Matrix**, password reset, active/suspend toggle, and revoke — **synced live to Master Admin**.
- `/hrms` — **Keka-style HRMS Suite** (11 tabs: `Home`, `Employees`, `Attendance`, `Leaves`, `Payroll`, `Timesheets`, `Expenses`, `Assets`, `OKRs`, `Helpdesk`, `Policies`) with **Web Clock-In/Out**, **password-protected Annual CTC & Payroll masking** (`EyeOff` → real bcrypt password verification), printable payslips — **synced live to Master Admin**.
- `/company` — Company Profile incl. **`Employees (N)`** and **`Roles · Channels · Levels`** tabs with **logo & background cover upload**.
- `/offers` & `/onboarding` — Offer release **auto-creates a Team Management member** and **permanently saves an immutable Offer Copy in the Candidate Portal**.
- `/offer-templates` *(Sidebar label: **`Templates`**)* — Per-company **10-page MNC Offer Letter Pack Studio** with HR & Owner signatures.
- `/licenses`, `/billing`, `/integrations`, `/settings`.
- *Role Gate:* Non-admin employee roles (`it_admin`, `it_security`, `it_helpdesk`, `hr_ops`, `employee`, `interviewer`) on `:5194` see **only `HRMS`** and are redirected to `/hrms` (with server-side self-service scoping in `GET /api/v1/employers/hrms`).

### Employee HRMS Portal — Dedicated ESS (`http://127.0.0.1:5196`)

- Standalone MNC **Employee Self-Service (ESS)** portal with animated hero mesh, pulsing live work-timer ring, smooth entrance transitions, and zero ATS/Admin menus.
- `/login` — Dedicated Employee HRMS sign-in (with link to Employer Admin Portal `http://127.0.0.1:5194/login`).
- `/me` — **My Dashboard** (Web Clock-In/Out `Office / WFH`, Announcements, Quick Actions, Leave Balances, Holidays, OKR snapshot).
- `/profile` — MNC Employee ID Card, employment details, masked KYC/PAN/Bank last 4, password-gated **Annual CTC**, and printable Snapshot.
- `/attendance` — Shift info, Office/WFH check-in, and attendance register.
- `/leaves` — Quota cards, **Apply Leave** modal, and request history.
- `/timesheets` — Project/task hours logger.
- `/payroll` — **Password-gated `Annual CTC`, `Gross`, `Deductions`, `Net Take-Home`** (`EyeOff` → real bcrypt check), Salary Structure Donut, and printable **Payslips**.
- `/expenses` — Submit reimbursement claims & track payouts.
- `/okrs` — Quarterly goals with animated progress bars & quick updates.
- `/assets` — Assigned IT hardware cards + Report Issue shortcut.
- `/helpdesk` — Raise `IT Support`, `Payroll Query`, `Leave Correction`, `Letter Request`, or `Asset Issue` tickets.
- `/policies` — Searchable HR Policy Library & 2026 Holiday Calendar.

### Master Super Admin Command Center (`http://127.0.0.1:5195`)

- `/` — Real DB platform KPIs + mock data enable/disable switch.
- `/employers` — Zero-scroll **Employers & Verification Queue** strictly gated by **`MASTER` role + password confirmation modal**. Company detail modal includes **`Overview & Onboarding`**, **`Dept Teams & Access`** (live IT/HR/subteam tree & security permissions), **`HRMS & Employees`** (live employees, password-gated CTC mask, leaves, payroll, expenses, assets, OKRs, tickets), **`Login Credentials`** (Generate/View/Reset/Revoke/Suspend), **`Compliance & Docs`**, **`Team & Org`**, **`Licenses & Billing`**, and **`Hiring & Audit`**.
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

| Plan             | Price (INR/USD)     | Jobs | Owner (`HS-OWN`) | TA Director (`HS-TAD`) | Recruiter (`HS-REC`) | Schedule Ahead | Max Live Days |
| ---------------- | ------------------- | ---: | -----------------: | -----------------------: | ---------------------: | -------------: | ------------: |
| `free`         | ₹0 / \$0           |    3 |                  1 |                        0 |                      1 |             7d |           30d |
| `starter`      | ₹4,999 / \$69      |   10 |                  1 |                        1 |                      3 |            14d |           45d |
| `professional` | ₹14,999 / \$199    |   35 |                  2 |                        3 |                     10 |            30d |           60d |
| `business`     | ₹39,999 / \$499    |  100 |                  3 |                        7 |                     30 |            60d |           90d |
| `enterprise`   | ₹299,999 / \$3,999 |   ∞ |                 ∞ |                       ∞ |                     ∞ |           180d |          180d |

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
- `company_org_structure:{company_id}` — Company channels & career levels.
- `dept_access_tree:{company_id}` — IT Team, HR Team, custom departments & subteams hierarchy.
- `dept_login_meta:{company_id}:{member_id}` — Separate department login metadata & security permissions.
- `hrms_employees:{company_id}`, `hrms_attendance:{company_id}`, `hrms_leaves:{company_id}`, `hrms_payroll:{company_id}`, `hrms_policies:{company_id}`, `hrms_expenses:{company_id}`, `hrms_assets:{company_id}`, `hrms_okrs:{company_id}`, `hrms_timesheets:{company_id}`, `hrms_tickets:{company_id}`, `hrms_announcements:{company_id}`, `hrms_clock:{company_id}` — Full HRMS state synced between Employer ATS (`:5194`), Employee HRMS (`:5196`), and Master Admin (`:5195`).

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

### **BGV Subteam Members Created (Password for all: `HireSphere@2026!`)**

| Company                         | Code     | BGV Officer            | Login Email                           | Department / Subteam                    |
| ------------------------------- | -------- | ---------------------- | ------------------------------------- | --------------------------------------- |
| **KalaVeda Technologies** | `KAL1` | **Pranav Joshi** | `bgv@kalavedatechnologi.example.in` | HR Team / Background Verification (BGV) |
| **AstraAI Robotics**      | `AST1` | Rohan Kulkarni         | `bgv@astraairoboticsmoc.example.in` | HR Team / Background Verification (BGV) |
| **FinPulse Labs**         | `FIN1` | Sneha Deshmukh         | `bgv@finpulselabsmock.example.in`   | HR Team / Background Verification (BGV) |
| **Sahyadri CleanGrid**    | `SAH1` | Tanvi Sharma           | `bgv@sahyadricleangrid.example.in`  | HR Team / Background Verification (BGV) |
| **SnapThreadz**           | `SNA1` | Karthik Menon          | `bgv@snapthreadzf1e684.example.in`  | HR Team / Background Verification (BGV) |
| **Snapthreadz**           | `SAN1` | Aditi Verma            | `bgv@sanpthreadz5a03ca.example.in`  | HR Team / Background Verification (BGV) |
| **VayuPay Financial**     | `VAY1` | Suresh Iyer            | `bgv@vayupayfinancial.example.in`   | HR Team / Background Verification (BGV) |
| **Verdant Mobility**      | `VER1` | Meghana Reddy          | `bgv@verdantmobilitymoc.example.in` | HR Team / Background Verification (BGV) |
| **ZetaGrid Cloud**        | `ZET1` | Harshvardhan Nair      | `bgv@zetagridcloudmock.example.in`  | HR Team / Background Verification (BGV) |

### **What Was Wired**
