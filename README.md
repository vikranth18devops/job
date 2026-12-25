# HireSphere

> **AI-Powered Multi-Tenant Job Marketplace & Enterprise Recruitment Management Platform (ATS)**  
> Signature Theme: **Obsidian & Saffron Studio** — warm gallery paper (`#FBF8F3`), Regal Indigo-Ink (`#221F5B`), Marigold Saffron (`#E86A17`), Botanical Jade (`#0F766E`), optional Obsidian dark mode (`#0C0B14`), Plus Jakarta Sans + Fraunces editorial typography.

---

## What's Inside

| Layer | Technology | Highlights |
|---|---|---|
| **Candidate Portal** (`:5173`) | React 18, TypeScript, Vite, Tailwind, TanStack Query, Recharts | 12 live modules: Job Marketplace w/ NL search, Salary Insights, One-Click Apply, Timeline, Profile, Resume Upload & Builder, Assessments, Interviews, Referrals, Reviews, MFA & DPDP |
| **Employer ATS Portal** (`:5174`) | React 18, TypeScript, Vite, Tailwind, TanStack Query, Recharts | 17 live modules: Real KPI Dashboard, Interactive Kanban Pipeline, AI JD Generator, Safety Checker, Candidate Search, Talent CRM, Scorecards, Offers, Onboarding, Team & Custom Roles, Billing (4 models) |
| **Master Admin Portal** (`:5175`) | React 18, TypeScript, Vite, Tailwind, TanStack Query, Recharts | Platform KPIs, Employer Verification Queue, Job Moderation, Live Monetization Toggles (A/B/C/D), Coupons, Enterprise Contracts, AI Routing & Usage Logs, RBAC Matrix, Immutable Audit Logs, CMS, Taxonomy |
| **Backend API** (`:8000`) | FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2, Celery, Redis | **147 REST API paths** under `/api/v1/`, Swagger UI at `/docs`, Prometheus `/metrics`, `/health`, rate limiting, security headers, strict RBAC & tenant isolation |
| **Database** | PostgreSQL 16 (production/Docker) / SQLite (zero-infra local & CI) | 70+ normalized tables with UUID keys, FKs, indexes, soft deletes, and Alembic migrations (`backend/migrations/`) |
| **DevSecOps** | Docker Compose, Nginx, GitHub Actions, Azure DevOps, K8s, Terraform | Multi-stage Dockerfiles, reverse proxy routing `/`, `/employer/`, `/admin/`, `/api/v1/`, Prometheus/Grafana monitoring profile, backup/restore scripts |

---

## Quick Start (Local Development)

### 1. Backend API
```bash
cd backend
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload --port 8000
```
- API Docs (OpenAPI / Swagger): http://localhost:8000/docs
- Health Check: http://localhost:8000/health
- Prometheus Metrics: http://localhost:8000/metrics

### 2. Three Frontend Portals
```bash
cd frontend
npm run dev:candidate   # http://localhost:5173
npm run dev:employer    # http://localhost:5174
npm run dev:admin       # http://localhost:5175
```

### 3. One-Command Docker Compose Stack
```bash
cp .env.example .env
docker compose up --build -d
```
- Candidate Portal: http://localhost/
- Employer Portal: http://localhost/employer/
- Master Admin Portal: http://localhost/admin/
- API Docs: http://localhost/docs

---

## Development Seed Accounts
All seed accounts share the local development password: **`HireSphere@2026!`** (do not use in production):

| Portal | Role | Email |
|---|---|---|
| Candidate | Candidate | `candidate@hiresphere.in` |
| Employer | Employer Owner (Enterprise) | `employer@kalaveda.example.in` |
| Employer | Recruiter | `recruiter@kalaveda.example.in` |
| Employer | HR Manager | `hr@kalaveda.example.in` |
| Employer | Hiring Manager | `hm@kalaveda.example.in` |
| Employer | Interviewer | `interviewer@kalaveda.example.in` |
| Employer | Employer Owner (Pro Plan) | `employer@vayupay.example.in` |
| Admin | Master Super Admin | `admin@hiresphere.in` |
| Admin | Platform Admin | `platform.admin@hiresphere.in` |
| Admin | Finance Admin | `finance@hiresphere.in` |
| Admin | Support Admin | `support@hiresphere.in` |
| Admin | Content Moderator | `moderator@hiresphere.in` |

---

## Documentation
- [Architecture & Mermaid ER Diagram](docs/architecture/ARCHITECTURE.md)
- [Documentation Index (PRD, RBAC, Credentials, DPDP, Deployment)](docs/DOCUMENTATION_INDEX.md)

## Running Tests & Builds
```bash
make test    # Backend pytest suite (auth, RBAC, tenant isolation, ATS, billing, AI safety)
make build   # Typecheck & Vite production build for all 3 portals
```
