"""Domain constants: 12 RBAC roles, permission matrix, statuses, ATS stages, and monetization models."""
from __future__ import annotations

# 12 Required Roles (Section 2)
ROLE_CANDIDATE = "candidate"
ROLE_EMPLOYER_OWNER = "employer_owner"
ROLE_EMPLOYER_ADMIN = "employer_admin"
ROLE_HR_MANAGER = "hr_manager"
ROLE_RECRUITER = "recruiter"
ROLE_HIRING_MANAGER = "hiring_manager"
ROLE_INTERVIEWER = "interviewer"
ROLE_FINANCE_ADMIN = "finance_admin"
ROLE_SUPPORT_ADMIN = "support_admin"
ROLE_CONTENT_MODERATOR = "content_moderator"
ROLE_PLATFORM_ADMIN = "platform_admin"
ROLE_MASTER_SUPER_ADMIN = "master_super_admin"

ALL_ROLES = [
    (ROLE_CANDIDATE, "Candidate", "Job seeker and career portal member", False),
    (ROLE_EMPLOYER_OWNER, "Employer Owner", "Company owner with full tenant control", True),
    (ROLE_EMPLOYER_ADMIN, "Employer Admin", "Employer administrator with team & job management", True),
    (ROLE_HR_MANAGER, "HR Manager", "HR lead overseeing hiring, offers & onboarding", True),
    (ROLE_RECRUITER, "Recruiter", "Recruiter managing jobs, ATS pipeline & candidates", True),
    (ROLE_HIRING_MANAGER, "Hiring Manager", "Reviews shortlisted candidates & approves offers", True),
    (ROLE_INTERVIEWER, "Interviewer", "Conducts assigned interviews & submits scorecards", True),
    (ROLE_FINANCE_ADMIN, "Finance Admin", "Manages subscriptions, invoices, refunds & revenue", False),
    (ROLE_SUPPORT_ADMIN, "Support Admin", "Handles support tickets, complaints & escalations", False),
    (ROLE_CONTENT_MODERATOR, "Content Moderator", "Moderates jobs, company profiles & reviews", False),
    (ROLE_PLATFORM_ADMIN, "Platform Administrator", "Platform-level operations & governance", False),
    (ROLE_MASTER_SUPER_ADMIN, "Master Super Admin", "Unrestricted enterprise platform super admin", False),
]

EMPLOYER_ROLES = {
    ROLE_EMPLOYER_OWNER,
    ROLE_EMPLOYER_ADMIN,
    ROLE_HR_MANAGER,
    ROLE_RECRUITER,
    ROLE_HIRING_MANAGER,
    ROLE_INTERVIEWER,
}

ADMIN_ROLES = {
    ROLE_FINANCE_ADMIN,
    ROLE_SUPPORT_ADMIN,
    ROLE_CONTENT_MODERATOR,
    ROLE_PLATFORM_ADMIN,
    ROLE_MASTER_SUPER_ADMIN,
}

# Granular module:action permissions
PERMISSION_CATALOG = [
    # Candidate
    ("candidate:profile", "candidate", "Manage own candidate profile & preferences"),
    ("candidate:resume", "candidate", "Manage & upload own resumes"),
    ("candidate:apply", "candidate", "Apply to jobs & manage applications"),
    ("candidate:search_jobs", "candidate", "Search & view jobs"),
    ("candidate:assessments_take", "candidate", "Take assigned assessments"),
    # Employer & Company
    ("company:view", "company", "View own company details"),
    ("company:manage", "company", "Edit company profile, branches & departments"),
    ("company:team_manage", "company", "Invite/deactivate employees & manage roles"),
    ("company:verify_submit", "company", "Submit company verification documents"),
    # Jobs
    ("jobs:create", "jobs", "Create & edit job postings"),
    ("jobs:publish", "jobs", "Publish, pause, reopen or close jobs"),
    ("jobs:delete", "jobs", "Delete draft or archived jobs"),
    ("jobs:approve", "jobs", "Approve jobs within company or platform"),
    # Applications & ATS
    ("ats:view", "ats", "View applications & ATS pipeline"),
    ("ats:manage", "ats", "Move stages, tag, comment & assign recruiters"),
    ("ats:compare", "ats", "Compare candidates & view resumes"),
    ("candidates:search", "ats", "Search platform candidate directory"),
    # Interviews & Assessments
    ("interviews:view", "interviews", "View interviews"),
    ("interviews:schedule", "interviews", "Schedule, reschedule or cancel interviews"),
    ("interviews:feedback", "interviews", "Submit interview scorecards & feedback"),
    ("assessments:manage", "assessments", "Create, assign & grade assessments"),
    # Talent CRM, Offers, Onboarding
    ("crm:manage", "crm", "Manage talent pools & segments"),
    ("offers:manage", "offers", "Create, approve & release job offers"),
    ("onboarding:manage", "onboarding", "Manage onboarding checklists & handover"),
    # Billing & Monetization
    ("billing:view", "billing", "View company billing, credits & invoices"),
    ("billing:manage", "billing", "Purchase plans, job credits & manage billing"),
    ("admin:billing", "admin", "Manage global plans, pricing, refunds & contracts"),
    # Analytics & AI
    ("analytics:company", "analytics", "View company recruitment analytics"),
    ("analytics:platform", "analytics", "View platform-wide analytics & revenue"),
    ("ai:use", "ai", "Use AI-assisted recruitment features"),
    ("ai:configure", "ai", "Configure AI providers, models & safety limits"),
    # Admin / Moderation / Support / Security
    ("admin:candidates", "admin", "Inspect, verify, suspend candidates"),
    ("admin:employers", "admin", "Verify, approve, reject or suspend employers"),
    ("admin:jobs", "admin", "Moderate, approve, remove or feature jobs"),
    ("admin:roles", "admin", "Manage roles, custom roles & permissions"),
    ("admin:settings", "admin", "Manage platform settings, CMS & taxonomy"),
    ("admin:notifications", "admin", "Manage notification templates & delivery logs"),
    ("admin:integrations", "admin", "Configure third-party integrations"),
    ("moderation:manage", "moderation", "Handle moderation queues & reviews"),
    ("support:manage", "support", "Manage support tickets, SLAs & complaints"),
    ("audit:view", "audit", "Inspect immutable audit logs & security alerts"),
]

# Role -> inherited/assigned permissions
ROLE_PERMISSIONS: dict[str, list[str]] = {
    ROLE_CANDIDATE: [
        "candidate:profile", "candidate:resume", "candidate:apply",
        "candidate:search_jobs", "candidate:assessments_take", "ai:use",
    ],
    ROLE_INTERVIEWER: [
        "company:view", "ats:view", "interviews:view", "interviews:feedback",
    ],
    ROLE_HIRING_MANAGER: [
        "company:view", "ats:view", "ats:compare", "interviews:view",
        "interviews:feedback", "interviews:schedule", "jobs:approve",
        "offers:manage", "analytics:company", "ai:use",
    ],
    ROLE_RECRUITER: [
        "company:view", "jobs:create", "jobs:publish", "ats:view", "ats:manage",
        "ats:compare", "candidates:search", "interviews:view", "interviews:schedule",
        "interviews:feedback", "assessments:manage", "crm:manage", "offers:manage",
        "analytics:company", "ai:use",
    ],
    ROLE_HR_MANAGER: [
        "company:view", "company:manage", "jobs:create", "jobs:publish", "jobs:approve",
        "ats:view", "ats:manage", "ats:compare", "candidates:search",
        "interviews:view", "interviews:schedule", "interviews:feedback",
        "assessments:manage", "crm:manage", "offers:manage", "onboarding:manage",
        "analytics:company", "billing:view", "ai:use",
    ],
    ROLE_EMPLOYER_ADMIN: [
        "company:view", "company:manage", "company:team_manage", "company:verify_submit",
        "jobs:create", "jobs:publish", "jobs:delete", "jobs:approve",
        "ats:view", "ats:manage", "ats:compare", "candidates:search",
        "interviews:view", "interviews:schedule", "interviews:feedback",
        "assessments:manage", "crm:manage", "offers:manage", "onboarding:manage",
        "billing:view", "billing:manage", "analytics:company", "ai:use",
    ],
    ROLE_EMPLOYER_OWNER: [
        "company:view", "company:manage", "company:team_manage", "company:verify_submit",
        "jobs:create", "jobs:publish", "jobs:delete", "jobs:approve",
        "ats:view", "ats:manage", "ats:compare", "candidates:search",
        "interviews:view", "interviews:schedule", "interviews:feedback",
        "assessments:manage", "crm:manage", "offers:manage", "onboarding:manage",
        "billing:view", "billing:manage", "analytics:company", "ai:use",
    ],
    ROLE_FINANCE_ADMIN: [
        "admin:billing", "analytics:platform", "audit:view",
    ],
    ROLE_SUPPORT_ADMIN: [
        "support:manage", "admin:candidates", "moderation:manage", "audit:view",
    ],
    ROLE_CONTENT_MODERATOR: [
        "admin:jobs", "moderation:manage", "admin:employers", "support:manage",
    ],
    ROLE_PLATFORM_ADMIN: [
        "admin:candidates", "admin:employers", "admin:jobs", "admin:billing",
        "admin:roles", "admin:settings", "admin:notifications", "admin:integrations",
        "moderation:manage", "support:manage", "analytics:platform",
        "ai:configure", "ai:use", "audit:view",
    ],
    ROLE_MASTER_SUPER_ADMIN: [p[0] for p in PERMISSION_CATALOG],
}

# Required Candidate Application Statuses (Section 3.4)
APPLICATION_STATUSES = [
    "applied",
    "application_received",
    "under_review",
    "screening",
    "shortlisted",
    "assessment_pending",
    "interview_scheduled",
    "interview_completed",
    "selected",
    "offer_released",
    "offer_accepted",
    "offer_rejected",
    "rejected",
    "withdrawn",
    "closed",
]

# Required Default ATS Pipeline Stages (Section 4.5)
DEFAULT_ATS_STAGES = [
    ("new_applications", "New Applications", "#6366F1", 1, "applied"),
    ("resume_screening", "Resume Screening", "#8B5CF6", 2, "under_review"),
    ("recruiter_screening", "Recruiter Screening", "#A855F7", 3, "screening"),
    ("shortlisted", "Shortlisted", "#0F766E", 4, "shortlisted"),
    ("assessment", "Assessment", "#D97706", 5, "assessment_pending"),
    ("technical_interview", "Technical Interview", "#E86A17", 6, "interview_scheduled"),
    ("manager_interview", "Manager Interview", "#EA580C", 7, "interview_scheduled"),
    ("hr_interview", "HR Interview", "#0284C7", 8, "interview_completed"),
    ("final_selection", "Final Selection", "#059669", 9, "selected"),
    ("offer_released", "Offer Released", "#10B981", 10, "offer_released"),
    ("offer_accepted", "Offer Accepted", "#14B8A6", 11, "offer_accepted"),
    ("hired", "Hired", "#047857", 12, "offer_accepted"),
    ("rejected", "Rejected", "#E11D48", 13, "rejected"),
    ("on_hold", "On Hold", "#78716C", 14, "under_review"),
]

# Job Lifecycle States (Section 4.4)
JOB_STATUSES = [
    "draft",
    "pending_approval",
    "approved",
    "scheduled",
    "published",
    "paused",
    "closed",
    "expired",
    "rejected",
]

# Monetization Models (Section 6)
MONETIZATION_MODEL_FREEMIUM = "model_a_freemium_subscription"
MONETIZATION_MODEL_FREE = "model_b_completely_free"
MONETIZATION_MODEL_PAY_PER_JOB = "model_c_pay_per_job"
MONETIZATION_MODEL_ENTERPRISE = "model_d_enterprise_licensing"

SUPPORTED_CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD"]
