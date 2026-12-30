# KalaVeda Technologies (`KAL1`) — Complete Team Directory, Hierarchy & Login Credentials

> **Company Name:** KalaVeda Technologies  
> **Company Code:** `KAL1`  
> **HQ City:** Bengaluru, India  
> **Departments:** `Platform Engineering`, `Applied AI`, `Product Design`, `IT Team`, `HR Team` *(subteam: `Background Verification (BGV)`)*, `Finance Department`, `Background Verification & Compliance`  
> **Default Password (all accounts except Pranav Joshi):** `HireSphere@2026!`

---

## 1. Live Portal URLs

| Portal | URL | Primary Users |
|---|---|---|
| **Backend API (FastAPI)** | `http://127.0.0.1:8020` | All frontends |
| **Candidate / Job Seeker Portal** | `http://127.0.0.1:5193/` | Job Seekers (Aarvik, Isha, etc.) |
| **Employer ATS Studio** | `http://127.0.0.1:5194/` | VP, Admin, HR Manager, Recruiter, Hiring Manager, BGV Officer |
| **Master Super Admin** | `http://127.0.0.1:5195/` | Platform Super Admin |
| **Employee HRMS Portal** | `http://127.0.0.1:5196/` | All KalaVeda employees (Leaves, Timesheets, Bank/PF, Job Requisitions) |

---

## 2. All KalaVeda Technologies Team Members & Login Credentials

| # | Hierarchy Level | Name | Title | Role Code | Department / Subteam | Employee ID | Login Email | Password | Portal Access |
|---|---|---|---|---|---|---|---|---|---|
| 1 | **VP / Owner** | **Kavya Sundaram** | VP Talent & Founder Office | `employer_owner` | Platform Engineering | — | `employer@kalaveda.example.in` | `HireSphere@2026!` | ATS Studio, Employee HRMS, Job Requisition Final Approver |
| 2 | **Admin** | **Vikramaditya Rao** | People Ops Admin | `employer_admin` | Platform Engineering | — | `admin@kalaveda.example.in` | `HireSphere@2026!` | ATS Studio, Employee HRMS |
| 3 | **Director** | **Divya Krishnan** | Director of Engineering | `hiring_manager` | Platform Engineering | — | `hm@kalaveda.example.in` | `HireSphere@2026!` | ATS Studio, Employee HRMS, Can Raise & Approve Job Requisitions |
| 4 | **Manager (HR)** | **Priya Menon** | HR Manager | `hr_manager` | Platform Engineering *(HR)* | — | `hr@kalaveda.example.in` | `HireSphere@2026!` | ATS Studio, Employee HRMS, **Recruiter Config Owner**, Recruiter Assigner |
| 5 | **Manager (IT/DevOps)** | **Vikranth Sunkarpally** | Azure DevOps Manager | `it_admin` | IT Team | `KAL1-E007` | `vikranth.sunkarpally@kalaveda.example.in` | `HireSphere@2026!` | Employee HRMS, Can Raise Job Requisitions |
| 6 | **Recruiter** | **Arjun Malhotra** | Senior Technical Recruiter | `recruiter` | Applied AI | — | `recruiter@kalaveda.example.in` | `HireSphere@2026!` | ATS Studio *(strictly filtered by HR Manager's Recruiter Config)* |
| 7 | **BGV Officer** | **Pranav Joshi** | BGV Verification Officer | `bgv_executive` | HR Team → `Background Verification (BGV)` | — | `bgv@kalavedatechnologi.example.in` | *(Custom password set by user)* | **BGV Control Tower ONLY** (`http://127.0.0.1:5194/bgv-control`) |
| 8 | **Interviewer / Staff** | **Nikhil Shetty** | Staff ML Engineer | `interviewer` | Applied AI | — | `interviewer@kalaveda.example.in` | `HireSphere@2026!` | Employee HRMS / Interview Panel |
| 9 | **Employee** | **Aarvik Siddesh Sunkarpally** | Senior QA Automation Engineer · Playwright, Selenium, REST Assured & CI/CD | `employee` | Platform Engineering | `KAL1000002` | `aarvik.sunkarpally@kalavedatechnologi.example.in` | `HireSphere@2026!` | **Employee HRMS ONLY** (`http://127.0.0.1:5196/`) |

> **Note:** No separate `Senior Manager` account is currently seeded in KalaVeda Technologies (`KAL1`).

---

## 3. Candidate / Job Seeker Portal Accounts

| Name | Email | Password | Unique Platform PAN ID | Active Request / Employee ID |
|---|---|---|---|---|
| **Aarvik Siddesh Sunkarpally** | `aarvik.sunkarpally@hiresphere.in` | `HireSphere@2026!` | `HSNKT3965C` | `REQ-KAL1-2026-0005` → `KAL1000002` *(BGV Cleared · HRMS Active)* |
| **Isha Chatterjee** | `candidate@hiresphere.in` | `HireSphere@2026!` | `HSKHK2503L` | `REQ-KAL1-2026-0001` / `0004` → `KAL1000001` |

---

## 4. Organization & Reporting Hierarchy Flow

```mermaid
flowchart TD
    VP["Kavya Sundaram<br/>VP Talent & Founder Office<br/>(employer@kalaveda.example.in)"]
    ADMIN["Vikramaditya Rao<br/>People Ops Admin<br/>(admin@kalaveda.example.in)"]
    DIR["Divya Krishnan<br/>Director of Engineering<br/>(hm@kalaveda.example.in)"]
    HR["Priya Menon<br/>HR Manager<br/>(hr@kalaveda.example.in)"]
    IT["Vikranth Sunkarpally<br/>Azure DevOps Manager · KAL1-E007<br/>(vikranth.sunkarpally@kalaveda.example.in)"]
    REC["Arjun Malhotra<br/>Senior Technical Recruiter<br/>(recruiter@kalaveda.example.in)"]
    BGV["Pranav Joshi<br/>BGV Verification Officer<br/>(bgv@kalavedatechnologi.example.in)"]
    INT["Nikhil Shetty<br/>Staff ML Engineer<br/>(interviewer@kalaveda.example.in)"]
    EMP["Aarvik Siddesh Sunkarpally<br/>Senior QA Automation Engineer · KAL1000002<br/>(aarvik.sunkarpally@kalavedatechnologi.example.in)"]

    VP --> ADMIN
    VP --> DIR
    VP --> HR
    DIR --> IT
    DIR --> INT
    DIR --> EMP
    HR --> REC
    HR --> BGV
```

### Enterprise Structure Reference
- **Global Parent Company:** KalaVeda Technologies (`KAL1`)
  - **Subsidiaries:** India (*Hyderabad, Bengaluru, Chennai, Pune*), United States, United Kingdom, Singapore
  - **Business Units:** IT Services, Product Engineering, Consulting, Operations
  - **Reporting Tiers:** `CEO` → `VP` → `Director` → `Senior Manager` → `Manager` → `Team Lead` → `Employee`

---

## 5. Role-Based Capabilities Summary

| Capability | VP / Owner | Director | HR Manager | Manager | Recruiter | BGV Officer | Employee |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Raise Job Requisition (HRMS) | ✅ | ✅ | ✅ | ✅ | — | — | — |
| Review Job Details & Approve / Final Post | ✅ | ✅ | ✅ | — | — | — | — |
| Select Dept & HR Manager at Final Stage | ✅ | ✅ | ✅ | — | — | — | — |
| Assign Recruiter to Approved Job | ✅ | — | ✅ | — | — | — | — |
| Configure Recruiter-Wise ATS Menus | ✅ | — | ✅ | — | — | — | — |
| Screening, Zoom & Paneling (ATS) | ✅ | ✅ | ✅ | — | ✅ *(configurable)* | — | — |
| BGV Edit & Upload Initial/Final Reports | View Only | View Only | View Only | — | — | **✅ Only** | — |
| Submit Bank / PF / Tax Details (HRMS) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |


## Exit Clearance Dedicated Portals (Segregation of Duties)
- **IT & Assets Clearance Portal** (`http://127.0.0.1:5194/it-assets`):
  - **Name:** Siddharth Nair (`IT & Assets Lead`, `IT Team`)
  - **Role:** `it_executive`
  - **Email:** `it@kalaveda.example.in`
  - **Password:** `HireSphere@2026!`
  - **Scope:** Step #2 exit clearance (laptop/asset recovery, SSO/email/Git revocation) → auto-routes Step #3 to Admin & Facilities.
- **Admin & Facilities Clearance Portal** (`http://127.0.0.1:5194/facilities`):
  - **Name:** Ananya Deshmukh (`Admin & Facilities Lead`, `Admin & Facilities`)
  - **Role:** `admin_executive`
  - **Email:** `facilities@kalaveda.example.in`
  - **Password:** `HireSphere@2026!`
  - **Scope:** Step #3 exit clearance (ID card, access badge, locker keys, parking pass) → auto-routes Step #4 to HR & Exit Interview.
