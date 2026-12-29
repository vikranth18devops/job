# HireSphere Enterprise Recruitment, Onboarding, Document Management & BGV Specification

**Version:** 1.0 · **Date:** 2026-12-29 · **Platform:** HireSphere Multi-Tenant SaaS (`Employer ATS Studio` + `Candidate Portal` + `Employee HRMS` + `Master Super Admin`)

---

## 1. Software Requirements Specification (SRS)

### 1.1 Purpose & Scope
End-to-end, multi-company SaaS platform covering:
1. Job Seeker Registration, Profile Validation & **15-minute Searchable Visibility SLA** (`Pending Visibility`, `Active`, `Inactive`, `Archived`).
2. Employer Candidate Search, Profile Summary & Configurable Match Scoring.
3. Candidate Shortlisting & Unique **Recruitment Request ID** (`REQ-{CODE}-{YYYY}-{SEQ:04d}`), duplicate-prevented and synced across portals.
4. **14-Stage Recruitment Status Tracking** with immutable history and strict separation of **candidate-approved** vs **internal confidential** remarks.
5. **Offer Letter Management** with PDF generation, digital e-signature, SHA-256 verification hash, and `Offer Accepted – Pending Employer Confirmation`.
6. **Employer Confirmation & Employee ID Generation** (`{COMPANY_CODE}{SEQ:06d}`, e.g. `ABC000123` / `KAL1000001`) linked to the Recruitment Request ID.
7. Automated **Document Submission Email** (`Documents Requested`) with checklist, deadline, reminders, and secure portal link.
8. **8-Stage Employee Document Submission Management** with **pre-submission editing**, **post-submission hard lock (`403 DOCUMENTS_LOCKED`)**, version history, and **controlled single-document HR unlock**.
9. **Employer Document Verification** (Approve / Reject / Request Resubmission) with a **strict gate blocking BGV until 100% of mandatory docs are Approved**.
10. **Background Verification (BGV) Management** with unique **BGV Request ID** (`BGV-{CODE}-{YYYY}-{SEQ:04d}`) across **7 categories**.
11. **Initial BGV Report** (**2-day target / 3-day max SLA**, calendar or working days, reminders & overdue escalation).
12. **Final BGV Report** (**30-day target / 45-day max SLA**, outcomes: Green, Amber, Red, Unable to Verify, Closed).
13. **12-Stage BGV Status Tracking** with **candidate-safe projection** (never exposes confidential reports).

### 1.2 Configurable Assumptions (Zero Code Changes)
- **Company Code Prefix:** Configurable per tenant (default from `Company.company_code`, e.g., `KAL1` → `KAL1000001`).
- **Employee ID Sequence:** Sequential, atomic per company, duplicate-checked.
- **Document Checklist:** Configurable mandatory/optional toggle, allowed MIME types (`pdf`, `jpg`, `jpeg`, `png`), and max file size per company/role.
- **BGV SLA Mode:** Toggle between `calendar_days` and `working_days` (Mon–Fri); defaults: Initial `2d target / 3d max`, Final `30d target / 45d max`.
- **Transactional Email:** SMTP pluggable; in local/dev mode emails persist to the **Queued Notification Emails** preview ledger honestly without faking SMTP delivery.

---

## 2. Business Process Workflows & Flowcharts

```mermaid
flowchart TD
    A["Job Seeker Updates Profile"] --> B{"Mandatory Valid?"}
    B -- Yes --> C["Pending Visibility -> Active (<= 15 mins)"]
    C --> D["Employer Search & Match Score"]
    D --> E["Shortlisted -> Generate REQ-CODE-YYYY-SEQ"]
    E --> F["Screening & Interviews (14-Stage History)"]
    F --> G["Selected -> Offer Released (PDF)"]
    G --> H["Candidate E-Signs -> Offer Accepted (Pending Confirmation)"]
    H --> I["Employer Confirms Signature"]
    I --> J["Generate Employee ID (CODE000001) + Email Checklist"]
    J --> K["Candidate Uploads Docs (Editable Draft)"]
    K --> L["Final Submit -> HARD LOCK (403 on edits)"]
    L --> M{"HR Verifies Each Doc"}
    M -- "Incorrect Doc" --> N["Unlock ONLY That Doc -> Resubmission Required (Versions Kept)"]
    N --> L
    M -- "All Mandatory Approved" --> O["Forward to BGV -> Generate BGV-CODE-YYYY-SEQ"]
    O --> P["Initial Report (2d Target / 3d Max SLA)"]
    P --> Q["Final Report (30d Target / 45d Max SLA)"]
    Q --> R{"Outcome"}
    R -- Green --> S["BGV Cleared"]
    R -- "Amber / Red" --> T["BGV Discrepancy -> HR Review"]
    R -- "Closed / Unable" --> U["BGV Closed"]
```

---

## 3. User Roles & Permissions Matrix (RBAC)

| Capability | Job Seeker / Employee | Recruiter | Hiring Mgr | HR Exec / Mgr | BGV Exec / Mgr | Company Admin | Super Admin |
|---|---|---|---|---|---|---|---|
| Edit Own Profile / Upload Draft Docs | Yes | No | No | No | No | No | No |
| Edit Docs After Final Submit | **NO (403)** | No | No | Unlock Single Doc | No | Unlock Single Doc | Override |
| Search Candidates & Match Scores | No | Yes | Yes | Yes | No | Yes | Yes |
| Initiate `REQ-ID` & Update 14 Stages | No | Yes | Yes | Yes | No | Yes | Yes |
| View Internal Recruiter Remarks | **NO** | Yes | Yes | Yes | No | Yes | Yes |
| Release Offer / Verify Signature | No | Prepare | Review | Yes | No | Yes | Yes |
| Confirm Offer & Generate Employee ID | No | No | No | Yes | No | Yes | Yes |
| Verify Docs & Forward to BGV | No | No | No | Yes | View Authorized | Yes | Yes |
| Submit Initial & Final BGV Reports | No | No | No | View | **Yes** | View | View |
| View Confidential BGV Reports | **NO** | No | Restricted | Yes | Yes | Yes | Yes |
| Configure Company Code / SLAs / Checklists | No | No | No | Manage | No | Yes | Yes |

---

## 4. Functional & Non-Functional Requirements

- **FR-01 to FR-15:** Covered 1:1 with user spec sections 1–15 (Profile 15-min SLA, Match Scores, Unique `REQ-ID`, 14 stages, PDF Offers + E-sign, `EMP-ID` only post-confirmation, Doc Submission email, 8 doc stages + hard lock, single-doc HR unlock, BGV gate, `BGV-ID`, 2–3d Initial Report, 30–45d Final Report, 12 BGV stages, automated scheduler).
- **NFR-01 Security:** JWT auth, bcrypt hashing, RBAC enforcement, server-side stripping of `internal_remarks` & confidential BGV reports on candidate routes, SHA-256 document/signature hashes, encryption-at-rest ready object storage adapter.
- **NFR-02 Auditability:** Immutable append-only audit trail for every stage transition, Employee ID generation, document version, unlock, and BGV submission.
- **NFR-03 Multi-Tenancy:** Strict `company_id` isolation across every query, API, and `PlatformSetting` namespace.
- **NFR-04 Performance & Scalability:** Indexed PostgreSQL schema, async Redis/Celery queue workers for scheduler jobs, horizontal stateless FastAPI pods.

---

## 5. Use Case Diagram & Descriptions

```mermaid
flowchart LR
    JS["Job Seeker / Employee"] --> UC1["Update Profile (15-min SLA)"]
    JS --> UC2["Review & E-Sign Offer"]
    JS --> UC3["Upload & Lock Onboarding Docs"]
    JS --> UC4["Track Safe Status & BGV"]
    REC["Employer / Recruiter / HM"] --> UC5["Search, Match & Create REQ-ID"]
    REC --> UC6["Update 14-Stage Pipeline"]
    HR["HR Manager"] --> UC7["Confirm Offer & Generate Emp ID"]
    HR --> UC8["Verify Docs / Unlock Single Doc"]
    HR --> UC9["Forward to BGV (Gated)"]
    BGV["BGV Team"] --> UC10["Submit Initial (2-3d) & Final (30-45d) Reports"]
    ADM["Company / Super Admin"] --> UC11["Config Code, SLAs, Templates & Audit"]
```

---

## 6. Database Schema & ER Diagram

Normalized production PostgreSQL design (with zero-migration `PlatformSetting(lifecycle_bgv:{company_id})` runtime backing currently active in HireSphere dev):

```mermaid
erDiagram
    COMPANIES ||--o{ COMPANY_CODES : owns
    COMPANIES ||--o{ EMPLOYEE_ID_SEQUENCES : tracks
    COMPANIES ||--o{ JOB_REQUIREMENTS : posts
    COMPANIES ||--o{ DOCUMENT_CHECKLISTS : configures
    COMPANIES ||--o{ RECRUITMENT_REQUESTS : manages
    JOB_SEEKER_PROFILES ||--o{ RECRUITMENT_REQUESTS : applies
    JOB_REQUIREMENTS ||--o{ RECRUITMENT_REQUESTS : opens
    RECRUITMENT_REQUESTS ||--o{ RECRUITMENT_STATUS_HISTORY : logs
    RECRUITMENT_REQUESTS ||--o| OFFER_LETTERS : issues
    OFFER_LETTERS ||--o| OFFER_SIGNATURES : signed_by
    RECRUITMENT_REQUESTS ||--o| EMPLOYEES : converts_to
    EMPLOYEES ||--o{ EMPLOYEE_DOCUMENTS : submits
    EMPLOYEE_DOCUMENTS ||--o{ DOCUMENT_VERSIONS : versions
    EMPLOYEE_DOCUMENTS ||--o{ DOCUMENT_VERIFICATIONS : reviewed_by
    EMPLOYEES ||--o| BGV_REQUESTS : initiates
    BGV_REQUESTS ||--o| INITIAL_BGV_REPORTS : initial
    BGV_REQUESTS ||--o| FINAL_BGV_REPORTS : final
    COMPANIES ||--o{ AUDIT_LOGS : audits
    COMPANIES ||--o{ EMAIL_NOTIFICATIONS : sends
```

**Unique Constraints & Indexes:**
- `UNIQUE (candidate_id, job_id)` on `recruitment_requests` (prevents duplicates).
- `UNIQUE (employee_id)` and `UNIQUE (recruitment_request_id)` on `employees`.
- `UNIQUE (bgv_request_id)` and `UNIQUE (employee_id)` on `bgv_requests`.
- `UNIQUE (dedup_key)` on `email_notifications` (prevents duplicate alerts).
- Indexes on `(company_id, status)`, `(company_id, documents_stage)`, `(bgv_request_id, initial_due_date, final_due_date)`.

---

## 7. Application Architecture

| Layer | Implemented Stack | Production Scale Recommendation |
|---|---|---|
| Frontend Portals | React 18 + Vite + TypeScript + Tailwind (Candidate `:5193`, Employer ATS `:5194`, Master Admin `:5195`, Employee HRMS `:5196`) | Same mono-repo deployed to CDN / Nginx |
| Backend API | FastAPI (Python 3.12) + Pydantic v2 + SQLAlchemy 2 | FastAPI behind Gunicorn/Uvicorn + ALB |
| Database | SQLite (local dev zero-setup) | PostgreSQL 16 (RDS / Cloud SQL with RLS) |
| Storage | Local metadata + SHA-256 checksums | S3 / GCS encrypted (SSE-KMS + presigned URLs) |
| Async Jobs | On-demand `/run-scheduler` endpoint | Celery / Temporal / BullMQ cron workers |
| Email | Idempotent queued preview log | AWS SES / SendGrid / Postmark |

*(Why FastAPI over rewriting to NestJS: HireSphere already ships FastAPI, 12-role RBAC, Offer Templates, HRMS, Department Access, and Enterprise Hierarchy — extending it preserves 100% compatibility and performance.)*

---

## 8. API Specifications (Live in HireSphere)

Base prefix: `/api/v1/employers/lifecycle`

| Method | Endpoint | Purpose | Auth / Gate |
|---|---|---|---|
| `GET` | `/` | Overview: metrics, 14/8/12 stage enums, config, requests, emails, audit logs | `company:view` |
| `POST` | `/requests` | Create `REQ-CODE-YYYY-SEQ` (blocks dupes → `409 DUPLICATE_RECRUITMENT_REQUEST`) | `company:view` |
| `POST` | `/requests/{rid}/stage` | Transition 14-stage status (public + internal remarks) | `company:view` |
| `POST` | `/requests/{rid}/offer/release` | Release offer PDF metadata & notify candidate | `company:view` |
| `POST` | `/requests/{rid}/confirm-offer` | Verify signed offer, generate **`{CODE}{SEQ:06d}`**, queue doc email | `company:team_manage` |
| `POST` | `/requests/{rid}/documents/{doc_code}/verify` | `approve` / `reject` / `request_resubmission` (single-doc unlock!) | `company:team_manage` |
| `POST` | `/requests/{rid}/bgv/initiate` | Generate `BGV-CODE-YYYY-SEQ` (strictly blocked if mandatory docs unapproved → `400`) | `company:team_manage` |
| `POST` | `/requests/{rid}/bgv/status` | Update 12-stage BGV status | `company:view` |
| `POST` | `/requests/{rid}/bgv/initial-report` | Upload 2–3d Initial Report & notify HR | `company:view` |
| `POST` | `/requests/{rid}/bgv/final-report` | Upload 30–45d Final Report (`Green/Amber/Red/Unable/Closed`) | `company:view` |
| `PUT` | `/config` | Update Company Code, Checklist, Doc Deadline, BGV SLA mode/days | `company:team_manage` |
| `POST` | `/run-scheduler` | Run idempotent reminder & overdue SLA escalation pass | `company:view` |
| `GET` | `/candidate/me` | Candidate-safe lifecycle view (strips internal remarks & BGV reports!) | Candidate JWT |
| `POST` | `/candidate/requests/{cid}/{rid}/offer-response` | E-sign & accept or decline offer | Candidate JWT |
| `POST` | `/candidate/requests/{cid}/{rid}/documents/upload` | Upload/replace doc (`403 DOCUMENTS_LOCKED` after final submit!) | Candidate JWT |
| `DELETE` | `/candidate/requests/{cid}/{rid}/documents/{code}` | Remove draft doc before lock (`403 DOCUMENTS_LOCKED` after!) | Candidate JWT |
| `POST` | `/candidate/requests/{cid}/{rid}/documents/final-submit` | Lock all documents permanently (`Documents Locked`) | Candidate JWT |

---

## 9. UI/UX Screen Designs (Implemented)

- **Employer ATS — `Onboarding & BGV Control Tower`** (`http://127.0.0.1:5194/lifecycle-bgv`):
  - **KPI Strip:** Recruitment Reqs, Offers to Confirm, Employee IDs, Docs Verification, Active BGV, SLA Overdue.
  - **Tab 1 — Pipeline & Offers:** Request ID table + Inspector Drawer (Offer confirmation → Employee ID button, 14-stage selector, split Public vs Internal remarks, history).
  - **Tab 2 — Document Verification:** Per-candidate document grid, Lock badge, version history, HR Approve / Unlock & Resubmit / Reject, gated **Forward to Background Verification** button.
  - **Tab 3 — BGV Workbench:** `BGV-ID` linked to `EMP-ID` & `REQ-ID`, Initial (2–3d) & Final (30–45d) SLA countdown cards with Overdue escalation badges, 7 categories grid, 12-stage dropdown, Initial & Final Report upload modals.
  - **Tab 4 — Config, Emails & Audit:** Live Company Code + Next Employee ID preview, Calendar/Working Day SLA toggle, mandatory checklist checkboxes, queued emails, immutable audit trail.
- **Candidate Portal — `Onboarding & Docs`** (`http://127.0.0.1:5193/onboarding`):
  - Profile visibility SLA banner (`15 mins`), `REQ-ID` & `EMP-ID`, e-signature acceptance form, pre-submit upload/delete, **Final Submit & Lock Documents** confirmation, single-doc unlock indicator, candidate-safe BGV status & timeline.

---

## 10. Implementation Plan (Phased)
1. **Phase 1 (Complete):** Core backend lifecycle engine (`lifecycle_bgv.py`), 14/8/12 state machines, hard locks, BGV gate, sample seeded end-to-end cases.
2. **Phase 2 (Complete):** Employer `Onboarding & BGV Control Tower` (`/lifecycle-bgv`) + Candidate `Onboarding & Docs` (`/onboarding`).
3. **Phase 3 (Production Hardening):** Migrate `PlatformSetting` JSON state to normalized PostgreSQL tables (ER diagram §6), connect S3 SSE-KMS presigned uploads, wire SMTP provider & Celery Beat scheduler.

---

## 11. Scheduler & Automation Logic
- Runs every **15 minutes**: Promote `Pending Visibility` profiles to `Active` and index for employer search.
- Runs **daily at 09:00 IST**:
  - Pending document reminders (day 3, day 6, overdue).
  - BGV Initial Report reminders (`T-1 day`) & overdue escalation (`> 3 days` → HR + Management).
  - BGV Final Report reminders (`T-7 days`, `T-2 days`) & overdue escalation (`> 45 days` → HR + Management).
- Idempotency enforced via `dedup_key` (e.g., `esc_init:{bgv_id}:{YYYY-MM-DD}`).

---

## 12. Email Notification Templates
1. `request.initiated`: Subject `Recruitment Request Initiated — {{REQ_ID}}`
2. `stage.updated`: Subject `Status Update ({{REQ_ID}}): {{NEW_STAGE}}` (never includes `internal_remarks`)
3. `offer.released`: Subject `Offer Letter Released — {{DESIGNATION}} ({{REQ_ID}})`
4. `offer.accepted`: Subject `Offer Accepted — {{CANDIDATE}} ({{REQ_ID}})`
5. `documents.requested`: Subject `Action Required: Submit Onboarding Documents — Employee ID {{EMP_ID}}` (includes checklist, deadline, secure link)
6. `document.resubmission_requested`: Subject `Resubmission Required: {{DOC_NAME}} ({{EMP_ID}})`
7. `documents.submitted`: Subject `Documents Submitted & Locked — {{EMP_ID}}`
8. `bgv.initiated`: Subject `BGV Initiated: {{BGV_ID}} ({{EMP_ID}})`
9. `bgv.initial_report_received`: Subject `Initial BGV Report Received — {{BGV_ID}}`
10. `bgv.final_report_received`: Subject `Final BGV Report ({{OUTCOME}}) — {{BGV_ID}}`
11. `bgv.sla_escalation`: Subject `ESCALATION: BGV Report Overdue ({{BGV_ID}})`

---

## 13. Document Security & Audit Requirements
- Pre-submission: candidate upload/replace/delete with extension & size validation + SHA-256 checksum.
- Post-submission: server-enforced `documents_locked = True` (`403 DOCUMENTS_LOCKED` on any unauthorized mutation).
- Single-doc controlled unlock: HR unlocks ONLY the flawed document; all previous versions remain immutable in `versions[]`.
- Sensitive separation: Candidate API omits `internal_remarks`, `discrepancies`, `verifier_name`, and raw BGV reports.

---

## 14. Exception Handling & Escalation Workflows
| Exception | HTTP Code | Error Code | Handling |
|---|---|---|---|
| Duplicate Recruitment Request | `409` | `DUPLICATE_RECRUITMENT_REQUEST` | Returns existing `REQ-ID` |
| Employee ID before Offer Acceptance | `400` | `OFFER_NOT_ACCEPTED` | Prompts employer to wait for e-signature |
| Duplicate Employee ID | `409` | `DUPLICATE_EMPLOYEE_ID` | Idempotent refusal |
| Candidate edit after Final Submit | `403` | `DOCUMENTS_LOCKED` | Requires HR single-doc unlock |
| BGV initiated with unapproved mandatory docs | `400` | `MANDATORY_DOCS_PENDING` | Lists missing mandatory document names |
| Duplicate BGV Request | `409` | `DUPLICATE_BGV_REQUEST` | Returns active `BGV-ID` |
| Overdue Initial (>3d) / Final (>45d) Report | Scheduled | `bgv.sla_escalation` | Flags `escalated=true` & alerts HR |

---

## 15. Test Cases & Acceptance Criteria
- **TC-01:** Profile update reaches `Active` searchable visibility within 15 mins.
- **TC-02:** Initiating recruitment for the same `(candidate, job)` returns `409`. *(Verified via `TestClient`)*
- **TC-03:** Candidate endpoint NEVER contains `internal_remarks` or confidential BGV report fields. *(Verified via `TestClient`)*
- **TC-04:** Post-submission candidate upload returns `403 DOCUMENTS_LOCKED`. *(Verified via `TestClient`)*
- **TC-05:** HR unlocking 1 document permits upload ONLY for that document while keeping other docs locked & preserving `v1`.
- **TC-06:** Clicking **Forward to BGV** before mandatory docs are approved returns `400`. *(Verified via `TestClient`)*
- **TC-07:** Initial BGV report > 3 days old flags `Overdue` & queues escalation email once per day. *(Verified via `TestClient`)*

---

## 16. Deployment Plan
1. Containerize backend (`FastAPI`) + 4 Vite static frontends behind Nginx using `docker-compose.yml`.
2. Configure environment variables: `DATABASE_URL` (PostgreSQL 16), `REDIS_URL`, `S3_BUCKET`, `SMTP_HOST`, `JWT_SECRET`.
3. Enable TLS, HSTS, automated daily PostgreSQL backups, Prometheus `/metrics` scraping, and structured JSON audit log retention (7 years compliance).

---

## 17. Live Working Sample Data (Pre-Seeded for KalaVeda `KAL1`)
- `REQ-KAL1-2026-0001` — **Isha Chatterjee** (`Interview Scheduled`)
- `REQ-KAL1-2026-0002` — **Rahul Sen** (`Shortlisted`)
- `REQ-KAL1-2026-0003` — **Neha Bhat** (`Offer Accepted – Pending Employer Confirmation` → ready to click **Confirm Offer & Generate Employee ID**)
- `REQ-KAL1-2026-0004` — **Isha Chatterjee** (`Offer Confirmed`, `Employee ID: KAL1000001`, `Documents Locked & Approved`, `BGV-KAL1-2026-0001` active with **Initial Report OVERDUE** escalation demo)
