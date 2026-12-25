# HireSphere — Complete Guides Index

This documentation directory covers the full HireSphere product, engineering, governance, AI, security, and cloud operations blueprint.

## 1. Product Requirements (PRD)
- Multi-tenant job marketplace + enterprise ATS targeting India initially with global expansion (INR/USD/EUR/GBP/AED/SGD).
- Three dedicated web portals: **Candidate Career Studio**, **Employer ATS Studio**, and **Master Admin Command**.
- All **12 RBAC roles** enforced server-side on every protected endpoint.
- All **4 monetization models** operable simultaneously via a single Entitlement Engine (`Model A` Freemium/Paid Subscriptions, `Model B` Completely Free Mode, `Model C` Pay-Per-Job Credits, `Model D` Enterprise Licensing).

## 2. Authentication & RBAC Roles
| Role Code | Scope | Key Capabilities |
|---|---|---|
| `candidate` | Candidate | Profile, resumes, job search, apply, assessments, referrals, DPDP privacy |
| `employer_owner` | Tenant | Full company, team, jobs, ATS, billing, custom roles |
| `employer_admin` | Tenant | Company, team, jobs, ATS, billing |
| `hr_manager` | Tenant | Jobs, approvals, ATS, offers, onboarding, analytics |
| `recruiter` | Tenant | Jobs, ATS pipeline, interviews, assessments, Talent CRM, offers |
| `hiring_manager` | Tenant | Review pipeline, schedule/evaluate interviews, approve jobs/offers |
| `interviewer` | Tenant | Assigned interviews & structured scorecards |
| `finance_admin` | Platform | Subscriptions, plans, invoices, refunds, revenue |
| `support_admin` | Platform | Tickets, complaints, moderation, candidate lookup |
| `content_moderator` | Platform | Job & company moderation, reviews |
| `platform_admin` | Platform | All platform governance, AI routing, integrations, audit |
| `master_super_admin` | Platform | Unrestricted platform super admin |

## 3. External Credentials Matrix (Optional Activations)
Features work cleanly out of the box with honest status reporting and deterministic fallbacks. To enable live third-party integrations, populate `.env`:
- **Payments**: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
- **AI Providers**: `OPENAI_API_KEY`, `AZURE_OPENAI_ENDPOINT` + `AZURE_OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `LOCAL_LLM_BASE_URL`
- **OAuth2**: `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`, `LINKEDIN_CLIENT_ID` + `LINKEDIN_CLIENT_SECRET`
- **Email/SMS/WhatsApp**: `SMTP_HOST`/`SMTP_USER`/`SMTP_PASSWORD`, `SMS_API_KEY`, `WHATSAPP_ACCESS_TOKEN`
- **Video/Calendar**: `GOOGLE_CALENDAR_CREDENTIALS_JSON`, `MICROSOFT_TENANT_ID` + `MICROSOFT_CLIENT_ID` + `MICROSOFT_CLIENT_SECRET`
- **Storage**: `S3_*` or `AZURE_STORAGE_CONNECTION_STRING`

## 4. Security & India DPDP Act Compliance
- Consent records persisted with version, timestamp, and IP.
- Data export (`GET /api/v1/auth/data-export`) and deletion request (`POST /api/v1/auth/data-deletion-request`) built into Candidate Settings and Admin governance.
- File upload validation: extension allowlist, size limit, path-traversal protection, SHA-256 checksums, and malware test signature hook.
- Prompt-injection screening neutralizes directive attacks embedded in uploaded resumes before AI processing.

## 5. Deployment & Troubleshooting
- **Local Dev**: `make dev-backend`, `make dev-candidate`, `make dev-employer`, `make dev-admin`.
- **Docker Compose**: `docker compose up --build -d` serves Candidate at `http://localhost/`, Employer at `http://localhost/employer/`, Admin at `http://localhost/admin/`, API docs at `http://localhost/docs`.
- **Monitoring**: `docker compose --profile monitoring up -d` starts Prometheus (`:9090`) and Grafana (`:3000`).
- **Backups**: `./scripts/backup.sh` and `./scripts/restore.sh <backup.sql.gz>`.
- **Cloud**: Kubernetes manifest at `infrastructure/kubernetes/hiresphere-stack.yaml`, Terraform blueprints at `infrastructure/terraform/{aws,azure}/main.tf`.
