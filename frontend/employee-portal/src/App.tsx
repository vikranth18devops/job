import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import {
  Banknote, Briefcase, CalendarCheck2, ClipboardList, Clock, Gift, GraduationCap, HelpCircle, Home,
  Inbox, Laptop, LogOut, Receipt, Target, Timer, UserCheck, UserPlus,
} from 'lucide-react';
import { CompanyLogo, PortalShell, useAuth } from '@hiresphere/shared-ui';
import { EmployeeLoginPage } from './pages/EmployeeLoginPage';
import {
  MyAssetsPage, MyAttendancePage, MyDashboardPage, MyExpensesPage, MyHelpdeskPage,
  MyLeavesPage, MyOkrsPage, MyPayrollPage, MyPoliciesPage, MyProfilePage, MyTimesheetsPage,
} from './pages/EmployeePortalPages';
import { MyBenefitsPage, MyInboxPage, MyLearningPage } from './pages/WorkdayPages';
import { JobRequisitionsPage } from './pages/JobRequisitionsPage';
import { ReferralsPage } from './pages/ReferralsPage';
import { ExitFormalitiesPage } from './pages/ExitFormalitiesPage';
import { HrmsHelpBanner } from './components/HrmsHelpBanner';

const EmployeeBrand: React.FC<{ user: any; compact?: boolean }> = ({ user, compact }) => {
  const c = user?.company;
  const avatar = <CompanyLogo name={c?.name || 'People'} logoUrl={c?.logo_url} color="#0F766E" size={34} />;
  if (compact) return avatar;
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      {avatar}
      <div className="leading-tight min-w-0">
        <div className="font-display font-extrabold text-sm tracking-tight truncate max-w-[165px]" style={{ color: 'var(--hs-ink)' }}>
          {c?.name || 'HireSphere People'}
        </div>
        <div className="text-[9.5px] font-bold uppercase tracking-[0.12em] truncate" style={{ color: '#0F766E' }}>
          Employee HRMS
        </div>
      </div>
    </div>
  );
};

const ProtectedEmployeeLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading, logout } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm">Loading Employee HRMS...</div>;
  if (!user) return <Navigate to="/login" replace />;

  const urlSlug = (window.location.pathname.match(/^\/c\/([^/]+)/)?.[1] || '').toLowerCase();
  const userSlug = String(user.company?.slug || '').toLowerCase();
  const isMasterOrPlatform = (user.roles || []).some((r: string) => ['master_super_admin', 'platform_admin'].includes(r));
  if (urlSlug && !isMasterOrPlatform && userSlug !== urlSlug) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ backgroundColor: 'var(--hs-bg)', color: 'var(--hs-ink)' }}>
        <div className="w-full max-w-md rounded-2xl border bg-white p-6 shadow-xl text-center space-y-4" style={{ borderColor: 'var(--hs-border)' }}>
          <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto font-black text-xl">!</div>
          <h1 className="text-lg font-black text-slate-900">Not Authorized to Access This Portal</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your account (<strong>{user.email}</strong>) belongs to <strong>{user.company?.name || 'another company'}</strong>, not <strong>{urlSlug}</strong>.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
            {userSlug && (
              <a
                href={`/c/${userSlug}/me`}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold transition"
              >
                Go to {user.company?.name || 'My Company'}
              </a>
            )}
            <button
              type="button"
              onClick={async () => {
                await logout();
                window.location.href = `/c/${urlSlug}/login`;
              }}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-extrabold transition"
            >
              Sign Out &amp; Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems = [
    { to: '/me', label: 'My Dashboard', group: 'Me', icon: <span className="w-6 h-6 rounded-lg bg-blue-500/15 text-blue-600 flex items-center justify-center"><Home className="w-3.5 h-3.5" /></span> },
    { to: '/inbox', label: 'Approvals Inbox', group: 'Me', icon: <span className="w-6 h-6 rounded-lg bg-violet-500/15 text-violet-600 flex items-center justify-center"><Inbox className="w-3.5 h-3.5" /></span> },
    { to: '/profile', label: 'My Profile & ID', group: 'Me', icon: <span className="w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-600 flex items-center justify-center"><UserCheck className="w-3.5 h-3.5" /></span> },
    { to: '/attendance', label: 'Attendance & Shifts', group: 'Time & Leave', icon: <span className="w-6 h-6 rounded-lg bg-teal-500/15 text-teal-600 flex items-center justify-center"><CalendarCheck2 className="w-3.5 h-3.5" /></span> },
    { to: '/leaves', label: 'Leave & Time Off', group: 'Time & Leave', icon: <span className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-600 flex items-center justify-center"><Clock className="w-3.5 h-3.5" /></span> },
    { to: '/timesheets', label: 'Timesheets', group: 'Time & Leave', icon: <span className="w-6 h-6 rounded-lg bg-sky-500/15 text-sky-600 flex items-center justify-center"><Timer className="w-3.5 h-3.5" /></span> },
    { to: '/payroll', label: 'My Pay & Tax', group: 'Compensation', icon: <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-600 flex items-center justify-center"><Banknote className="w-3.5 h-3.5" /></span> },
    { to: '/benefits', label: 'Benefits & Rewards', group: 'Compensation', icon: <span className="w-6 h-6 rounded-lg bg-pink-500/15 text-pink-600 flex items-center justify-center"><Gift className="w-3.5 h-3.5" /></span> },
    { to: '/expenses', label: 'Expenses & Claims', group: 'Compensation', icon: <span className="w-6 h-6 rounded-lg bg-orange-500/15 text-orange-600 flex items-center justify-center"><Receipt className="w-3.5 h-3.5" /></span> },
    { to: '/okrs', label: 'Goals & OKRs', group: 'Work & Growth', icon: <span className="w-6 h-6 rounded-lg bg-rose-500/15 text-rose-600 flex items-center justify-center"><Target className="w-3.5 h-3.5" /></span> },
    { to: '/job-requisitions', label: 'Job Requisitions', group: 'Work & Growth', icon: <span className="w-6 h-6 rounded-lg bg-cyan-500/15 text-cyan-600 flex items-center justify-center"><Briefcase className="w-3.5 h-3.5" /></span> },
    { to: '/referrals', label: 'Refer a Friend', group: 'Work & Growth', icon: <span className="w-6 h-6 rounded-lg bg-fuchsia-500/15 text-fuchsia-600 flex items-center justify-center"><UserPlus className="w-3.5 h-3.5" /></span> },
    { to: '/learning', label: 'Learning & Certs', group: 'Work & Growth', icon: <span className="w-6 h-6 rounded-lg bg-purple-500/15 text-purple-600 flex items-center justify-center"><GraduationCap className="w-3.5 h-3.5" /></span> },
    { to: '/assets', label: 'My Assets & IT', group: 'Work & Growth', icon: <span className="w-6 h-6 rounded-lg bg-sky-500/15 text-sky-700 flex items-center justify-center"><Laptop className="w-3.5 h-3.5" /></span> },
    { to: '/helpdesk', label: 'Helpdesk & Requests', group: 'Support & Info', icon: <span className="w-6 h-6 rounded-lg bg-lime-500/15 text-lime-700 flex items-center justify-center"><HelpCircle className="w-3.5 h-3.5" /></span> },
    { to: '/exits', label: 'Exit Formalities', group: 'Support & Info', icon: <span className="w-6 h-6 rounded-lg bg-rose-500/15 text-rose-700 flex items-center justify-center"><LogOut className="w-3.5 h-3.5" /></span> },
    { to: '/policies', label: 'Policies & Holidays', group: 'Support & Info', icon: <span className="w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-700 flex items-center justify-center"><ClipboardList className="w-3.5 h-3.5" /></span> },
  ];

  return (
    <PortalShell
      portalLabel={`${user.company?.name || 'HireSphere'} · Employee HRMS`}
      accentColor="#0F766E"
      navItems={navItems}
      notificationPath="/helpdesk"
      brandSlot={<EmployeeBrand user={user} />}
      brandCompactSlot={<EmployeeBrand user={user} compact />}
    >
      <HrmsHelpBanner />
      {children}
    </PortalShell>
  );
};

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<EmployeeLoginPage />} />
      <Route path="/c/:slug" element={<EmployeeLoginPage />} />
      <Route path="/c/:slug/login" element={<EmployeeLoginPage />} />
      <Route path="/me" element={<ProtectedEmployeeLayout><MyDashboardPage /></ProtectedEmployeeLayout>} />
      <Route path="/inbox" element={<ProtectedEmployeeLayout><MyInboxPage /></ProtectedEmployeeLayout>} />
      <Route path="/profile" element={<ProtectedEmployeeLayout><MyProfilePage /></ProtectedEmployeeLayout>} />
      <Route path="/attendance" element={<ProtectedEmployeeLayout><MyAttendancePage /></ProtectedEmployeeLayout>} />
      <Route path="/leaves" element={<ProtectedEmployeeLayout><MyLeavesPage /></ProtectedEmployeeLayout>} />
      <Route path="/timesheets" element={<ProtectedEmployeeLayout><MyTimesheetsPage /></ProtectedEmployeeLayout>} />
      <Route path="/payroll" element={<ProtectedEmployeeLayout><MyPayrollPage /></ProtectedEmployeeLayout>} />
      <Route path="/benefits" element={<ProtectedEmployeeLayout><MyBenefitsPage /></ProtectedEmployeeLayout>} />
      <Route path="/expenses" element={<ProtectedEmployeeLayout><MyExpensesPage /></ProtectedEmployeeLayout>} />
      <Route path="/okrs" element={<ProtectedEmployeeLayout><MyOkrsPage /></ProtectedEmployeeLayout>} />
      <Route path="/job-requisitions" element={<ProtectedEmployeeLayout><JobRequisitionsPage /></ProtectedEmployeeLayout>} />
      <Route path="/referrals" element={<ProtectedEmployeeLayout><ReferralsPage /></ProtectedEmployeeLayout>} />
      <Route path="/learning" element={<ProtectedEmployeeLayout><MyLearningPage /></ProtectedEmployeeLayout>} />
      <Route path="/assets" element={<ProtectedEmployeeLayout><MyAssetsPage /></ProtectedEmployeeLayout>} />
      <Route path="/helpdesk" element={<ProtectedEmployeeLayout><MyHelpdeskPage /></ProtectedEmployeeLayout>} />
      <Route path="/exits" element={<ProtectedEmployeeLayout><ExitFormalitiesPage /></ProtectedEmployeeLayout>} />
      <Route path="/policies" element={<ProtectedEmployeeLayout><MyPoliciesPage /></ProtectedEmployeeLayout>} />
      <Route path="*" element={<Navigate to="/me" replace />} />
    </Routes>
  );
}
