"""Default 12-page MNC-standard Offer Letter Template (incl. Annexures A, B, C & D)."""
from __future__ import annotations

from app.core.types import new_uuid

DEFAULT_SALARY_BREAKUP_PCTS = [
    {"component": "Basic Salary", "pct": 40, "taxable": True, "notes": "Fixed monthly component"},
    {"component": "House Rent Allowance (HRA)", "pct": 20, "taxable": True, "notes": "Eligible for Sec 10(13A) exemption"},
    {"component": "Special Allowance", "pct": 25, "taxable": True, "notes": "Flexible balancing allowance"},
    {"component": "Performance Variable / Bonus", "pct": 10, "taxable": True, "notes": "Paid half-yearly based on KPIs"},
    {"component": "Employer PF Contribution", "pct": 5, "taxable": False, "notes": "Statutory EPF contribution (12% cap)"},
]


def build_default_mnc_template(company_name: str, company_code: str = "CMP", city: str = "Bengaluru") -> dict:
    """Return a complete, realistic 10-page MNC Offer Letter pack template."""
    return {
        "id": new_uuid(),
        "name": "MNC Standard 12-Page Offer Pack",
        "description": "Comprehensive 12-page enterprise offer & appointment letter pack covering appointment conditions, IP/NDA, POSH, DPDP security, Annexure A (Terms & Conditions), Annexure B (Salary Breakup), Annexure C (Benefits & Perks), and Annexure D (BGV Consent & Signatures).",
        "is_default": True,
        "version": "v2.0",
        "default_ctc_annual": 1800000,
        "default_probation_months": 6,
        "default_notice_period_days": 60,
        "signatory_name": "VP — People & Talent Acquisition",
        "signatory_title": "Authorized Signatory",
        "salary_breakup_pcts": [dict(r) for r in DEFAULT_SALARY_BREAKUP_PCTS],
        "pages": [
            {
                "page_number": 1,
                "section_code": "OFFER",
                "title": "Cover & Formal Offer of Employment",
                "content": (
                    f"Date: {{{{today}}}}\n"
                    f"Reference ID: {company_code}/HR/OFFER/{{{{ref_id}}}}\n"
                    f"Confidential — Strictly Private\n\n"
                    f"Dear {{{{candidate_name}}}},\n\n"
                    f"Congratulations! Following our recent discussions and comprehensive evaluation process, we are delighted to extend to you a formal offer of employment with {{{{company_name}}}} (hereinafter referred to as the \"Company\").\n\n"
                    f"Your appointment summary is as follows:\n"
                    f"• Designation / Role: {{{{job_title}}}}\n"
                    f"• Primary Work Location: {{{{work_location}}}}\n"
                    f"• Proposed Date of Joining: {{{{joining_date}}}}\n"
                    f"• Total Annual Cost to Company (CTC): {{{{ctc_annual}}}}\n"
                    f"• Probation Period: {{{{probation_months}}}} month(s) from date of joining\n"
                    f"• Notice Period (Post-Confirmation): {{{{notice_period_days}}}} calendar days\n\n"
                    f"This offer is accompanied by detailed appointment terms (Pages 2–8), Annexure A — General Terms & Conditions of Employment (Page 9), and Annexure B — Detailed Annual & Monthly Salary Breakup (Page 10). All pages together constitute a single binding Offer Pack.\n\n"
                    f"This offer remains valid for 7 (seven) calendar days from the date of issue. Please return your signed acceptance copy on or before the expiry date to confirm your joining.\n\n"
                    f"We are excited about the expertise and energy you will bring to {{{{company_name}}}} and look forward to building something extraordinary together."
                ),
            },
            {
                "page_number": 2,
                "section_code": "JOINING",
                "title": "Appointment Conditions, Joining Formalities & BGV",
                "content": (
                    "2.1 Conditions Precedent to Appointment\n"
                    "This offer of employment is strictly contingent upon the following:\n"
                    "a) Submission of complete, authentic academic, identity, and prior employment records during onboarding.\n"
                    "b) Satisfactory completion of the Company's Background Verification (BGV) check covering identity, education, criminal record, global sanctions screening, and previous employment tenure/conduct.\n"
                    "c) Confirmation that you are legally authorized to work in the designated country and free from any restrictive covenant, non-compete, or legal obligation to a previous employer that would prevent you from performing your duties.\n"
                    "d) Medical fitness declaration in accordance with applicable statutory health standards.\n\n"
                    "2.2 Mandatory Onboarding Documentation Checklist\n"
                    "Please keep digital copies of the following ready at least 3 business days prior to {{joining_date}}:\n"
                    "• Government-issued Photo ID (PAN Card, Passport / Aadhaar / National ID)\n"
                    "• Educational Certificates (10th, 12th, Graduation & Post-Graduation degree/marksheets)\n"
                    "• Prior Employment Letters (Offer letter, Relieving/Experience letters, Last 3 months' payslips, Form 16)\n"
                    "• Bank account details for payroll processing (cancelled cheque or bank passbook copy)\n"
                    "• Recent passport-size formal photograph (white background)\n"
                    "• UAN (Universal Account Number) for Provident Fund transfer, if applicable\n\n"
                    "2.3 Misrepresentation & Dual Employment\n"
                    "If at any time before or after joining, any declaration, document, or information furnished by you is found to be false, forged, or materially misleading, the Company reserves the right to withdraw this offer or terminate employment immediately without notice or compensation. Exclusive, full-time employment is expected; dual employment or moonlighting without prior written approval from HR is strictly prohibited."
                ),
            },
            {
                "page_number": 3,
                "section_code": "PROBATION",
                "title": "Roles, Work Schedule, Hybrid Policy & Probation",
                "content": (
                    "3.1 Duties, Reporting & Transferability\n"
                    "You will initially be assigned to the role of {{job_title}} at {{work_location}}. You shall faithfully and diligently perform all duties assigned to you by your Reporting Manager and leadership, adhering to quality, timeliness, and engineering/operational standards. Based on business requirements, client needs, or organizational restructuring, the Company reserves the right to assign you to another department, project, affiliate, or office location across India or globally with reasonable notice.\n\n"
                    "3.2 Working Hours & Hybrid / Flexible Work Policy\n"
                    "• Standard working week comprises 40 hours across Monday to Friday (excluding meal breaks).\n"
                    "• Core collaboration hours apply in accordance with your team's time zone and project commitments.\n"
                    "• Where designated Hybrid or Remote, attendance norms set by your department (e.g., agreed anchor office days) must be followed. The Company reserves the right to revise hybrid/remote arrangements based on operational needs.\n"
                    "• Shift work, weekend releases, or on-call support may occasionally be required and will be compensated via compensatory off or applicable shift/on-call allowance per policy.\n\n"
                    "3.3 Probation Period & Confirmation\n"
                    "You will be on probation for {{probation_months}} month(s) from {{joining_date}}. During probation:\n"
                    "• Your performance, cultural alignment, and conduct will be reviewed formally at mid-point and completion.\n"
                    "• Upon satisfactory performance, your employment will be confirmed in writing. Absence of written confirmation does not imply automatic confirmation.\n"
                    "• The Company may extend probation by up to 3 additional months if required to evaluate performance.\n"
                    "• Either party may terminate employment during probation with 15 calendar days' written notice or base salary in lieu thereof (immediate termination applies for misconduct or BGV failure)."
                ),
            },
            {
                "page_number": 4,
                "section_code": "COMP",
                "title": "Compensation Philosophy, Variable Pay & Benefits",
                "content": (
                    "4.1 Total Compensation & Payroll Cycle\n"
                    "Your Total Annual Cost to Company (CTC) is {{ctc_annual}}, structured as detailed in Annexure B (Page 10). Fixed cash components are disbursed monthly via direct electronic transfer to your nominated bank account on or before the last working day of each calendar month.\n\n"
                    "4.2 Variable / Performance-Linked Pay\n"
                    "Performance Variable / Bonus is not guaranteed and is contingent upon:\n"
                    "• Overall Company financial performance and business unit achievement;\n"
                    "• Your individual KPI/OKR rating during the applicable review cycle; and\n"
                    "• Active employment status on the payout date (not serving notice period or under disciplinary action).\n\n"
                    "4.3 Statutory Deductions & Taxation\n"
                    "All payments are subject to applicable statutory deductions including Tax Deducted at Source (TDS), Professional Tax, Employee Provident Fund (EPF), Employees' State Insurance (ESI) where applicable, and Labour Welfare Fund. Personal income tax planning and filings remain your sole responsibility.\n\n"
                    "4.4 Group Insurance & Statutory Benefits\n"
                    "From your date of joining, you will be enrolled in the Company's benefits suite (subject to policy terms):\n"
                    "• Group Medical Insurance (Employee + Spouse + up to 2 dependent children)\n"
                    "• Group Term Life Insurance & Personal Accident Cover\n"
                    "• Gratuity eligibility strictly in accordance with the Payment of Gratuity Act, 1972 (minimum 5 years of continuous service)\n"
                    "• Annual Preventive Health Checkup & Employee Assistance Program (EAP)\n\n"
                    "4.5 Confidentiality of Compensation\n"
                    "Your compensation package is strictly personal and confidential. You are expected not to disclose or discuss your remuneration details with peers or external parties except as required by law or tax advisors."
                ),
            },
            {
                "page_number": 5,
                "section_code": "LEAVE",
                "title": "Leave Policy, Holidays, Wellness & Relocation",
                "content": (
                    "5.1 Annual Leave Entitlements\n"
                    "In addition to declared national and regional public holidays published annually on the HR portal, permanent employees are entitled to the following pro-rated leave balances per calendar year:\n"
                    "• Earned / Privilege Leave (EL/PL): 18 working days (eligible for accrual and limited carryover/encashment per policy)\n"
                    "• Casual & Sick Leave (CL/SL): 12 working days (medical certificate required for absences exceeding 3 consecutive working days)\n"
                    "• Maternity Leave: Up to 26 weeks with full pay in accordance with the Maternity Benefit Act\n"
                    "• Paternity Leave: 10 working days to be availed within 6 months of childbirth/adoption\n"
                    "• Bereavement Leave: 5 working days in the event of loss of an immediate family member\n"
                    "• Optional / Floating Festivals: 2 regional festival days selected annually\n\n"
                    "5.2 Leave Approval & Absence Without Permission\n"
                    "All planned leaves exceeding 2 days should be requested at least 7 days in advance through the HRMS portal. Unexplained absence for 5 or more consecutive working days without approved communication may be treated as voluntary abandonment of service subject to HR inquiry procedures.\n\n"
                    "5.3 Learning, Certifications & Wellness Stipend\n"
                    "Eligible employees receive access to Company-sponsored learning platforms, role-relevant certification reimbursements (upon successful exam clearance), and wellness initiatives announced each fiscal year.\n\n"
                    "5.4 Relocation & Joining Bonus Clawback (Where Applicable)\n"
                    "Any relocation assistance, temporary accommodation, or sign-on/joining bonus explicitly specified in your offer addenda is subject to a 12-month pro-rata clawback clause if you voluntarily resign or are terminated for cause within 12 months of joining."
                ),
            },
            {
                "page_number": 6,
                "section_code": "IP_NDA",
                "title": "Confidentiality, NDA & Intellectual Property Rights",
                "content": (
                    "6.1 Confidential Information & Non-Disclosure\n"
                    "During your employment and strictly following separation, you shall hold in strictest confidence all proprietary and non-public information of the Company and its clients, including but not limited to: source code, algorithms, AI models, architectures, roadmaps, pricing, customer lists, contracts, financial metrics, security diagrams, and HR/employee records (\"Confidential Information\").\n\n"
                    "You agree not to copy, extract, store on personal devices/clouds, disclose, or use Confidential Information for any purpose other than performing your authorized job duties. Upon separation or upon request, all Company property and copies of Confidential Information must be returned or certified destroyed.\n\n"
                    "6.2 Assignment of Intellectual Property (IP)\n"
                    "All inventions, software, code, designs, patents, copyrights, trademarks, documentation, research notes, datasets, and creative works conceived, developed, or reduced to practice by you—solely or jointly—during the course of your employment or using Company resources/time/Confidential Information (\"Work Product\") shall be treated as \"works made for hire\" and remain the sole and exclusive property of {{company_name}}.\n\n"
                    "You irrevocably assign all worldwide right, title, and interest (including moral rights to the fullest extent permitted by law) in such Work Product to the Company and agree to execute all necessary filings or assignments to perfect the Company's ownership.\n\n"
                    "6.3 Third-Party IP & Open-Source Hygiene\n"
                    "You shall not incorporate any prior employer's proprietary code, unlicensed commercial assets, or copyleft/restricted open-source libraries into Company repositories without written approval from Legal/Architecture."
                ),
            },
            {
                "page_number": 7,
                "section_code": "ETHICS",
                "title": "Code of Conduct, POSH, Anti-Bribery & Governance",
                "content": (
                    "7.1 Equal Opportunity & Anti-Harassment (POSH Compliance)\n"
                    "{{company_name}} is committed to a safe, inclusive, dignified, and merit-based workplace free from discrimination based on gender, religion, caste, age, disability, sexual orientation, nationality, or any protected characteristic. We maintain a zero-tolerance policy toward sexual harassment in accordance with the Sexual Harassment of Women at Workplace (Prevention, Prohibition and Redressal) Act, 2013 (POSH). An Internal Committee (IC) oversees confidential investigations and mandatory annual training.\n\n"
                    "7.2 Anti-Bribery, Anti-Corruption & Gifts\n"
                    "You must strictly comply with all applicable anti-bribery and anti-corruption laws (including the Prevention of Corruption Act, FCPA, and UK Bribery Act where client-applicable). Offering, soliciting, or accepting bribes, kickbacks, facilitation payments, or lavish gifts/hospitality from vendors, clients, or government officials is strictly prohibited.\n\n"
                    "7.3 Conflict of Interest & Insider Trading\n"
                    "Any potential conflict of interest—such as financial stakes in competitors/vendors, family relationships in reporting lines, or advisory roles with external startups—must be proactively disclosed to Compliance in writing. Trading in securities of clients or partners based on Material Non-Public Information (MNPI) is illegal and constitutes gross misconduct.\n\n"
                    "7.4 Whistleblower Protection & External Communications\n"
                    "Employees are encouraged to report suspected unethical conduct, fraud, or safety concerns via the anonymous Ethics Helpline without fear of retaliation. Only authorized spokespersons may comment on Company matters to media, analysts, or public forums."
                ),
            },
            {
                "page_number": 8,
                "section_code": "INFOSEC",
                "title": "Information Security, Data Privacy & Non-Solicitation",
                "content": (
                    "8.1 Information Security & Acceptable Use\n"
                    "All Company laptops, credentials, VPN keys, email accounts, code repositories, and SaaS systems are provided strictly for authorized business use and remain the Company's property. You must:\n"
                    "• Enable Multi-Factor Authentication (MFA), disk encryption, and strong passwords on every work account.\n"
                    "• Never share credentials, bypass DLP/endpoint protections, or install unauthorized/pirated software.\n"
                    "• Immediately report lost devices, phishing attempts, or suspected data breaches to InfoSec.\n"
                    "• Use only Company-approved Generative AI tools; never paste Confidential Information, source code, or personal data into unapproved public AI services.\n\n"
                    "8.2 Data Protection & Privacy (DPDP Act / GDPR)\n"
                    "You agree to process personal data of candidates, customers, and colleagues strictly on a need-to-know basis, following least-privilege principles and applicable legislation including India's Digital Personal Data Protection (DPDP) Act and international privacy standards.\n\n"
                    "8.3 Non-Solicitation & Post-Employment Restraints\n"
                    "For a period of 12 (twelve) months immediately following the termination or resignation of your employment for any reason, you shall not directly or indirectly:\n"
                    "a) Solicit, recruit, or entice any employee or contractor of {{company_name}} to leave their employment; or\n"
                    "b) Solicit or divert any active client, customer, or prospect with whom you had material business contact during the preceding 12 months.\n\n"
                    "8.4 Audit & Monitoring Notice\n"
                    "Company-owned IT assets and networks may be monitored for security, compliance, and operational integrity in accordance with applicable law. Employees should have no expectation of personal privacy on Company systems."
                ),
            },
            {
                "page_number": 9,
                "section_code": "ANNEXURE_A",
                "title": "Annexure A — General Terms & Conditions of Employment",
                "content": (
                    "ANNEXURE A — DETAILED TERMS & CONDITIONS\n\n"
                    "A.1 Notice Period, Buyout & Garden Leave\n"
                    "Post confirmation, either party may terminate employment by giving {{notice_period_days}} calendar days' prior written notice or paying an amount equivalent to Basic Salary for the unserved notice period (solely at the Company's discretion regarding early buyout acceptance). During the notice period, the Company may place you on paid Garden Leave, restrict system access, or reassign handover tasks.\n\n"
                    "A.2 Termination for Cause\n"
                    "The Company may terminate your employment forthwith, without notice or salary in lieu, in the event of gross misconduct, willful disobedience, fraud, breach of NDA/IP/InfoSec, criminal conviction, failure of BGV, sexual harassment findings, or material violation of Company policies.\n\n"
                    "A.3 Return of Assets & Full & Final Settlement\n"
                    "Upon separation, you must surrender all laptops, badges, security tokens, records, and client assets on your last working day. Full & Final (F&F) settlement—including unpaid salary, eligible leave encashment, and statutory dues—shall be processed within 45 days following clearance of all departments.\n\n"
                    "A.4 Retirement Age\n"
                    "Normal retirement age is 60 (sixty) years, unless extended at the Company's written discretion.\n\n"
                    "A.5 Force Majeure & Policy Amendments\n"
                    "The Company reserves the right to revise HR, benefits, hybrid work, and operational policies from time to time; updated policies published on the intranet apply uniformly. Neither party is liable for delays caused by force majeure events beyond reasonable control.\n\n"
                    f"A.6 Governing Law, Jurisdiction & Severability\n"
                    f"This Offer Pack shall be governed by and construed in accordance with the laws of India. Any dispute arising out of or relating to this employment shall first be attempted to be resolved amicably, failing which the courts located at {city}, India shall hold exclusive jurisdiction. If any provision is held invalid by a court of competent jurisdiction, the remaining provisions shall remain in full force and effect.\n\n"
                    "A.7 Entire Agreement\n"
                    "This 10-page Offer Pack (including Annexures A & B) supersedes all prior verbal discussions, emails, or informal representations regarding your terms of employment."
                ),
            },
            {
                "page_number": 10,
                "section_code": "ANNEXURE_B",
                "title": "Annexure B — Detailed Salary Breakup & Acceptance",
                "content": (
                    "ANNEXURE B — COMPENSATION BREAKUP (INR)\n\n"
                    "Below is the detailed annualized and monthly compensation structure corresponding to your Total Cost to Company (CTC) of {{ctc_annual}}.\n"
                    "• Fixed Annual CTC: {{fixed_ctc}}\n"
                    "• Variable / Performance Pay: {{variable_pay}}\n"
                    "• One-Time Joining / Sign-On Bonus: {{joining_bonus}}\n\n"
                    "Statutory contributions, taxes, and variable payouts are governed by the rules described in Section 4 of this Offer Pack.\n\n"
                    "Note: The exact live INR breakup table (Basic, HRA, Special Allowance, Performance Variable, Employer PF) is automatically computed from your assigned CTC and rendered directly beneath this section."
                ),
            },
            {
                "page_number": 11,
                "section_code": "ANNEXURE_C",
                "title": "Annexure C — Benefits, Perks, Insurance & Allowances",
                "content": (
                    "ANNEXURE C — TOTAL REWARDS, BENEFITS & PERKS SCHEDULE\n\n"
                    "In addition to your annual cash compensation of {{ctc_annual}}, {{company_name}} provides the following agreed benefits and allowances tailored to your offer:\n\n"
                    "11.1 Agreed Offer-Specific Benefits & Perks\n"
                    "{{benefits}}\n\n"
                    "11.2 Statutory & Core MNC Benefits\n"
                    "• Employees' Provident Fund (EPF): Statutory employer and employee contributions as applicable under the Employees' Provident Funds and Miscellaneous Provisions Act, 1952.\n"
                    "• Gratuity: Eligible upon completion of 5 years of continuous service under the Payment of Gratuity Act, 1972.\n"
                    "• Group Medical Coverage: Cashless hospitalization coverage for Employee, Spouse, and dependent children.\n"
                    "• Group Term Life & Accidental Cover: Company-funded protection active from Day 1 of employment.\n"
                    "• Annual Preventive Health Checkup & Mental Wellness / EAP Access.\n\n"
                    "11.3 Additional Employment Terms & Notes\n"
                    "{{employment_terms}}"
                ),
            },
            {
                "page_number": 12,
                "section_code": "ANNEXURE_D",
                "title": "Annexure D — BGV Consent, Asset Undertaking & Signatures",
                "content": (
                    "ANNEXURE D — BACKGROUND VERIFICATION CONSENT, ASSET UNDERTAKING & FINAL ACCEPTANCE\n\n"
                    "12.1 Background Verification (BGV) Authorization\n"
                    "I hereby authorize {{company_name}} and its accredited Background Verification partners to verify my identity, residential address, educational credentials, prior employment records, professional references, and legally permitted criminal/global sanctions records. I understand that initial verification reports are due within 2–3 business days and final verification reports within 30–45 days from initiation.\n\n"
                    "12.2 Document Integrity & Lock Policy\n"
                    "I confirm that all onboarding documents submitted through the Candidate Portal are genuine, unaltered, and legally valid. I acknowledge that submitted documents are locked post-submission for audit integrity and may only be modified upon HR-authorized controlled resubmission.\n\n"
                    "12.3 IT Asset & Security Undertaking\n"
                    "I undertake to safeguard all Company laptops, security keys, software licenses, and client data assigned to me, and to return all assets in good working order on or before my last working day.\n\n"
                    "12.4 Formal Acceptance & Declaration\n"
                    "I, {{candidate_name}}, confirm that I have carefully read, understood, and accepted all pages of this Offer & Appointment Pack for the position of {{job_title}} at {{work_location}}. I declare that all information shared with {{company_name}} is true and accurate to the best of my knowledge, and I agree to join on {{joining_date}}."
                ),
            },
        ],
    }


def build_default_mnc_template_suite(company_name: str, company_code: str = "CMP", city: str = "Bengaluru") -> list[dict]:
    """Return 5 distinct enterprise-grade 12-page MNC Offer Pack template designs."""
    from copy import deepcopy

    base = build_default_mnc_template(company_name, company_code, city)
    base["design_key"] = "corporate_navy"
    base["design_label"] = "Corporate Navy"
    base["accent_color"] = "#0F172A"
    base["secondary_color"] = "#2563EB"
    base["header_badge"] = "STANDARD MNC PACK"

    def _clone_design(
        *,
        design_key: str,
        design_label: str,
        name: str,
        description: str,
        accent_color: str,
        secondary_color: str,
        header_badge: str,
        default_ctc: int,
        probation: int,
        notice: int,
        signatory: str,
        breakup: list[dict],
        cover_note: str,
    ) -> dict:
        t = deepcopy(base)
        t["id"] = new_uuid()
        t["design_key"] = design_key
        t["design_label"] = design_label
        t["name"] = name
        t["description"] = description
        t["is_default"] = False
        t["version"] = "v2.0"
        t["accent_color"] = accent_color
        t["secondary_color"] = secondary_color
        t["header_badge"] = header_badge
        t["default_ctc_annual"] = default_ctc
        t["default_probation_months"] = probation
        t["default_notice_period_days"] = notice
        t["signatory_name"] = signatory
        t["salary_breakup_pcts"] = breakup
        t["pages"][0]["content"] = cover_note + "\n\n" + t["pages"][0]["content"]
        return t

    executive = _clone_design(
        design_key="executive_gold",
        design_label="Midnight & Gold",
        name="Executive Leadership Offer Pack",
        description="Designed for VP, Director & Principal roles with executive governance, ESOP vesting summary, signing bonus & board-ready layout.",
        accent_color="#1E1B4B",
        secondary_color="#B45309",
        header_badge="EXECUTIVE EDITION",
        default_ctc=4500000,
        probation=3,
        notice=90,
        signatory="Chief Executive Officer & CHRO",
        breakup=[
            {"component": "Basic Salary", "pct": 38, "taxable": True, "notes": "Executive fixed base"},
            {"component": "House Rent Allowance (HRA)", "pct": 19, "taxable": True, "notes": "Sec 10(13A) eligible"},
            {"component": "Executive Special Allowance", "pct": 20, "taxable": True, "notes": "Flexible allowance basket"},
            {"component": "Long-Term Incentive / Variable", "pct": 18, "taxable": True, "notes": "Annual leadership KPI payout"},
            {"component": "Employer PF & Retiral", "pct": 5, "taxable": False, "notes": "Statutory EPF & retiral"},
        ],
        cover_note="EXECUTIVE APPOINTMENT — CONFIDENTIAL BOARD EDITION",
    )

    startup = _clone_design(
        design_key="tech_indigo",
        design_label="Electric Indigo",
        name="Tech Startup Modern Offer Pack",
        description="Built for Engineering, Product & QA Automation roles featuring hybrid flexibility, learning stipend & fast-track 3-month confirmation.",
        accent_color="#312E81",
        secondary_color="#4F46E5",
        header_badge="TECH MODERN PACK",
        default_ctc=2400000,
        probation=3,
        notice=60,
        signatory="VP — Engineering & People Ops",
        breakup=[
            {"component": "Basic Salary", "pct": 42, "taxable": True, "notes": "Monthly fixed pay"},
            {"component": "House Rent Allowance (HRA)", "pct": 21, "taxable": True, "notes": "Metro/non-metro HRA"},
            {"component": "Tech & Flexible Allowance", "pct": 22, "taxable": True, "notes": "Broadband, learning & wellness"},
            {"component": "Annual Performance Bonus", "pct": 10, "taxable": True, "notes": "Bi-annual sprint & OKR bonus"},
            {"component": "Employer PF Contribution", "pct": 5, "taxable": False, "notes": "Statutory EPF"},
        ],
        cover_note="PRODUCT & ENGINEERING TALENT OFFER — MODERN EDITION",
    )

    remote = _clone_design(
        design_key="global_teal",
        design_label="Global Teal",
        name="Global Remote (EOR) Offer Pack",
        description="Tailored for remote-first and cross-border hires with home-office setup allowance, async collaboration norms & DPDP/GDPR clauses.",
        accent_color="#134E4A",
        secondary_color="#0D9488",
        header_badge="GLOBAL REMOTE PACK",
        default_ctc=2800000,
        probation=6,
        notice=60,
        signatory="Global Mobility & HR Director",
        breakup=[
            {"component": "Basic Salary", "pct": 40, "taxable": True, "notes": "Base compensation"},
            {"component": "House Rent / Workspace Allowance", "pct": 20, "taxable": True, "notes": "Home office & HRA"},
            {"component": "Remote Connectivity & Stipend", "pct": 25, "taxable": True, "notes": "Internet, co-working & gear"},
            {"component": "Annual Results Bonus", "pct": 10, "taxable": True, "notes": "Outcome-based payout"},
            {"component": "Statutory Social Security / PF", "pct": 5, "taxable": False, "notes": "Employer statutory share"},
        ],
        cover_note="GLOBAL DISTRIBUTED WORKFORCE OFFER — REMOTE-FIRST EDITION",
    )

    campus = _clone_design(
        design_key="campus_saffron",
        design_label="Warm Saffron",
        name="Campus & Early-Career Offer Pack",
        description="Crafted for graduates, interns-to-FTE & associate hires highlighting onboarding bootcamp, mentorship & certification sponsorships.",
        accent_color="#7C2D12",
        secondary_color="#EA580C",
        header_badge="EARLY CAREER PACK",
        default_ctc=900000,
        probation=6,
        notice=30,
        signatory="Head — Early Careers & Campus Hiring",
        breakup=[
            {"component": "Basic Salary", "pct": 45, "taxable": True, "notes": "Fixed monthly salary"},
            {"component": "House Rent Allowance (HRA)", "pct": 20, "taxable": True, "notes": "Eligible for tax exemption"},
            {"component": "Training & Skill Allowance", "pct": 20, "taxable": True, "notes": "Certifications & learning"},
            {"component": "Joining / Year-1 Retention Bonus", "pct": 10, "taxable": True, "notes": "Paid on completion of 12 months"},
            {"component": "Employer PF Contribution", "pct": 5, "taxable": False, "notes": "Statutory EPF"},
        ],
        cover_note="WELCOME TO THE GRADUATE & EARLY-CAREER ACCELERATOR PROGRAM",
    )

    return [base, executive, startup, remote, campus]

