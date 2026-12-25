# HireSphere — Software Architecture & Database Design

## High-Level Architecture

```mermaid
flowchart LR
  subgraph Portals["React + TypeScript + Vite (Obsidian & Saffron Studio)"]
    C["Candidate Portal :5173 (/)"]
    E["Employer ATS Portal :5174 (/employer)"]
    A["Master Admin Portal :5175 (/admin)"]
  end

  NX["Nginx Reverse Proxy :80"]
  API["FastAPI REST API (/api/v1) :8000"]
  WK["Celery Background Worker"]
  PG[("PostgreSQL 16 (SQLAlchemy + Alembic)")]
  RD[("Redis 7 (Cache + Broker)")]
  ST["Storage Abstraction (Local / S3 / Azure Blob)"]
  AI["AI Engine (OpenAI/Azure/Anthropic/Gemini/Local + Fallback)"]
  PGW["Payments (Razorpay / Stripe HMAC Webhooks)"]

  C --> NX
  E --> NX
  A --> NX
  NX --> API
  API --> PG
  API --> RD
  API --> ST
  API --> AI
  API --> PGW
  RD --> WK
  WK --> PG
```

## Core Entity-Relationship Diagram

```mermaid
erDiagram
  USERS ||--o{ USER_ROLES : assigned
  ROLES ||--o{ USER_ROLES : grants
  ROLES ||--o{ ROLE_PERMISSIONS : includes
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : mapped
  USERS ||--o| CANDIDATE_PROFILES : owns
  CANDIDATE_PROFILES ||--o{ RESUMES : uploads
  CANDIDATE_PROFILES ||--o{ APPLICATIONS : submits
  COMPANIES ||--o{ COMPANY_MEMBERS : employs
  COMPANIES ||--o{ JOBS : publishes
  JOBS ||--o{ APPLICATIONS : receives
  APPLICATIONS ||--o{ INTERVIEWS : schedules
  INTERVIEWS ||--o{ INTERVIEW_FEEDBACK : records
  COMPANIES ||--o{ SUBSCRIPTIONS : holds
  SUBSCRIPTION_PLANS ||--o{ SUBSCRIPTIONS : defines
  COMPANIES ||--o{ JOB_POSTING_CREDITS : consumes
  COMPANIES ||--o{ ENTERPRISE_CONTRACTS : negotiates
  COMPANIES ||--o{ INVOICES : billed
  INVOICES ||--o{ PAYMENTS : settles
  COMPANIES ||--o{ OFFERS : extends
```

## Security & Multi-Tenant Isolation

- Every protected route validates JWT access tokens, active session revocation state, and fine-grained `module:action` permissions.
- Every employer/ATS/billing/interview/offer operation enforces `enforce_company_scope(auth, target_company_id)` on the backend.
- Audit logs are append-only with actor ID, role, company scope, previous/new JSON values, request correlation ID, and timestamp.
