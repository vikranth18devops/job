import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { BookOpen, ChevronDown, ChevronUp, HelpCircle, Lightbulb } from 'lucide-react';

interface HelpGuide {
  title: string;
  summary: string;
  steps: string[];
  tip: string;
}

const HRMS_HELP_GUIDES: Record<string, HelpGuide> = {
  '/me': {
    title: 'My Dashboard Guide',
    summary: 'Your split command center showing Organization-Level Updates (left) and Team-Level Updates (right).',
    steps: [
      'Use the Work Timer (Office / WFH) in the hero banner to clock in and clock out daily.',
      'Watch the Amber Banner at the top to complete your Bank, PF & Tax details for Finance payout.',
      'Check Left column for company announcements, job requisitions & holidays; Right column for leaves & OKRs.',
    ],
    tip: 'If you miss the Friday EOD timesheet deadline, a red compliance alert automatically appears here and on your manager’s dashboard.',
  },
  '/inbox': {
    title: 'Approvals Inbox Guide',
    summary: 'Central manager queue to approve or reject pending leaves, timesheets, goals, and requests.',
    steps: [
      'Review pending items grouped by Leaves, Timesheets, Goals/OKRs, and Certifications.',
      'Inspect dates, project codes, or justification notes before making a decision.',
      'Click Approve or Reject with clear remarks so the employee is notified instantly.',
    ],
    tip: 'Clear timesheet approvals before Friday EOD to keep your team compliance score green.',
  },
  '/profile': {
    title: 'My Profile & ID Guide',
    summary: 'View your Employee ID, reporting manager, department, and contact details synced from onboarding.',
    steps: [
      'Verify your Employee Code, designation, shift timing, and assigned work location.',
      'Check your reporting hierarchy chain to confirm who approves your leaves and timesheets.',
      'Keep your profile photo and emergency contact up to date.',
    ],
    tip: 'Your profile photo automatically syncs across the top header, Employer ATS, and HRMS.',
  },
  '/attendance': {
    title: 'Attendance & Shifts Guide',
    summary: 'Track daily check-ins, WFH logs, shift timings, and monthly attendance status.',
    steps: [
      'Clock in from My Dashboard at shift start and select Office or WFH mode.',
      'Review your daily attendance log for present, WFH, half-day, or leave statuses.',
      'Raise a Helpdesk ticket if you forgot to clock out and need regularization.',
    ],
    tip: 'Regular WFH check-ins ensure accurate shift-hour and leave calculations.',
  },
  '/leaves': {
    title: 'Leave & Time Off Guide',
    summary: 'Apply for Casual, Sick, Earned, or Comp-Off leave and track manager approval status.',
    steps: [
      'Check your available leave balance bars before selecting dates.',
      'Choose leave type, start/end dates, and provide a brief handover reason.',
      'Submit — your leave deducts only after your Reporting Manager approves it.',
    ],
    tip: 'For planned vacations longer than 3 days, submit at least 2 weeks in advance.',
  },
  '/timesheets': {
    title: 'Timesheets Guide (Friday EOD SLA)',
    summary: 'Log calendar-wise billable/internal project hours every week before Friday end of day.',
    steps: [
      'Select your assigned project code provided by your Reporting Manager.',
      'Enter daily hours across the week calendar and add brief task notes.',
      'Submit before Friday EOD so your manager can approve on time.',
    ],
    tip: 'Unsubmitted or unapproved timesheets after Friday EOD trigger a Late Timesheet alert.',
  },
  '/payroll': {
    title: 'My Pay, Bank, PF & Tax Guide',
    summary: 'Submit mandatory Bank/PF/Tax details for Finance payout and unlock encrypted payslips.',
    steps: [
      'Complete all 3 sections: Bank Details, PF/UAN & Tax Regime, and Emergency Contact.',
      'Confirm Account Number matches and click "Save & Send to Finance Team".',
      'Click "Unlock Annual CTC & Payslips" and verify your password to view salary figures.',
    ],
    tip: 'Your salary payout updates to Finance only after your Bank, PF & PAN details are submitted and verified.',
  },
  '/benefits': {
    title: 'Benefits & Rewards Guide',
    summary: 'Explore your health insurance, wellness allowances, PF/gratuity, and employee perks.',
    steps: [
      'Review active medical insurance coverage and family floater details.',
      'Check annual learning budgets, meal cards, and wellness stipends.',
      'Contact HR via Helpdesk to add dependents or update nominee details.',
    ],
    tip: 'Review your tax-saving benefit allocations before the end of each financial year.',
  },
  '/expenses': {
    title: 'Expenses & Claims Guide',
    summary: 'Submit reimbursable travel, client, internet, or equipment expenses for approval.',
    steps: [
      'Select the expense category, date, and INR amount.',
      'Enter a clear business purpose and attach receipt references.',
      'Track claim status from Submitted → Approved → Reimbursed.',
    ],
    tip: 'Submit monthly reimbursement claims before the 25th to receive payout in the same payroll cycle.',
  },
  '/okrs': {
    title: 'Goals & OKRs Guide',
    summary: 'Set quarterly objectives and key results aligned with your team and track progress.',
    steps: [
      'Add clear, measurable quarterly goals with target metrics.',
      'Submit new goals for Reporting Manager approval.',
      'Update progress percentage regularly throughout the quarter.',
    ],
    tip: 'Keep 3–5 focused OKRs per quarter for meaningful performance reviews.',
  },
  '/job-requisitions': {
    title: 'Job Requisitions & Approval Guide',
    summary: 'Raise hiring requests (VP, Sr Director, Director, Sr Manager & Manager) and route approved roles to HR.',
    steps: [
      'Click "+ Raise Job Request" and fill in title, budget, skills, openings & justification.',
      'Approvers: click "View Job Details" to inspect full compensation, skills & description before approving.',
      'Final Approval requires selecting Department + HR Manager — the job auto-posts live and HR assigns a Recruiter.',
    ],
    tip: 'Once a Recruiter is assigned, candidates can be tracked live in the Employer ATS Pipeline Board.',
  },
  '/referrals': {
    title: 'External Candidate Referral Guide',
    summary: 'Refer talented friends or former colleagues outside the organization to any open company role.',
    steps: [
      'Click "Refer External Candidate" or pick any live role from the Quick Refer ribbon.',
      'Enter candidate contact details, experience, LinkedIn/resume link, and why they fit.',
      'Track referral status from Submitted → Screening → Interviewing → Offered → Hired & Bonus Paid.',
    ],
    tip: 'Every hired referral automatically qualifies for the employee referral reward payout.',
  },
  '/learning': {
    title: 'Learning & Certifications Guide',
    summary: 'Track assigned courses, certifications, and learning budgets.',
    steps: [
      'Browse recommended skill certifications for your role.',
      'Submit completed certifications for manager approval.',
      'Claim eligible certification exam fees through Expenses & Claims.',
    ],
    tip: 'Completed certifications strengthen your internal growth and annual appraisal profile.',
  },
  '/assets': {
    title: 'My Assets & IT Guide',
    summary: 'View company-issued laptops, monitors, access badges, and software licenses.',
    steps: [
      'Verify serial numbers and assignment dates for every listed asset.',
      'Report damaged, lost, or expiring equipment via Helpdesk immediately.',
      'Return all IT assets in good condition during offboarding.',
    ],
    tip: 'Keep OS security patches and disk encryption enabled on all assigned devices.',
  },
  '/helpdesk': {
    title: 'Helpdesk & Requests Guide',
    summary: 'Raise IT, HR, Payroll, or Facilities support tickets and track resolution status.',
    steps: [
      'Select the right category (HR, IT, Payroll, Facilities) and priority level.',
      'Describe the issue clearly with dates or employee/ticket references.',
      'Track replies and status updates until marked Resolved.',
    ],
    tip: 'For salary or Bank/PF correction queries, choose the Payroll category for fastest routing.',
  },
  '/policies': {
    title: 'Policies & Holidays Guide',
    summary: 'Reference official company policies, leave rules, POSH, security norms, and annual holidays.',
    steps: [
      'Browse the annual holiday calendar (National & Optional holidays).',
      'Read policy summaries covering leave, WFH, security, and conduct.',
      'Check back each quarter for updated HR policy versions.',
    ],
    tip: 'Bookmark this page before planning long weekends with your team.',
  },
  '/exits': {
    title: 'Exit Formalities & Offboarding Guide',
    summary: 'Submit resignation, track notice period, department clearances, FnF settlement & relieving letter.',
    steps: [
      'Submit your resignation with preferred notice period and handover colleague.',
      'Track real-time sign-offs from IT, Manager/KT, Finance, Admin, and Client Org (if deployed).',
      'Update handover notes and exit feedback — once completed, your Relieving Letter status updates here.',
    ],
    tip: 'You can withdraw your resignation directly from this page while in Initiated or Notice Period stage.',
  },
};

export const HrmsHelpBanner: React.FC = () => {
  const { pathname } = useLocation();
  const guide = HRMS_HELP_GUIDES[pathname] || {
    title: 'Employee HRMS Guide',
    summary: 'Use the left sidebar to navigate your personal, team, payroll, and support tools.',
    steps: [
      'Use the top search bar to quickly filter rows or jump to any module.',
      'Check your Approvals Inbox regularly for pending manager tasks.',
      'Use Helpdesk whenever you need HR, Payroll, or IT assistance.',
    ],
    tip: 'You can collapse the left sidebar using the top toggle icon for extra screen space.',
  };

  const [open, setOpen] = useState(false);

  // Auto-collapse when navigating between pages so content stays clean above the fold
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <div className="mb-4 no-print">
      <div
        className="rounded-2xl border overflow-hidden transition-all"
        style={{
          backgroundColor: open ? '#F0FDFA' : 'var(--hs-surface-solid)',
          borderColor: open ? '#99F6E4' : 'var(--hs-border)',
        }}
      >
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-teal-50/50 transition"
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-teal-600/10 text-teal-700 flex items-center justify-center shrink-0">
              <HelpCircle className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-extrabold text-slate-900 truncate">{guide.title}</span>
            <span className="hidden md:inline text-[11px] text-slate-500 truncate">— {guide.summary}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700 shrink-0">
            {open ? 'Hide Guide' : 'Show Help'}
            {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </span>
        </button>

        {open && (
          <div className="px-4 pb-4 pt-2 border-t border-teal-200/70 grid md:grid-cols-12 gap-3 text-xs">
            <div className="md:col-span-8 space-y-1.5">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-teal-800 inline-flex items-center gap-1">
                <BookOpen className="w-3 h-3" /> Step-by-Step How to Use This Section
              </div>
              <ol className="list-decimal pl-5 space-y-1 text-slate-700">
                {guide.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </div>
            <div className="md:col-span-4 rounded-xl bg-white/90 border border-teal-200 p-3 flex items-start gap-2">
              <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700">Pro Tip</div>
                <p className="text-[11px] text-slate-700 mt-0.5 leading-relaxed">{guide.tip}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
