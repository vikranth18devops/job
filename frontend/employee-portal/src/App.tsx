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
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm">Loading Employee HRMS...</div>;
  if (!user) return <Navigate to="/login" replace />;

  const navItems = [
    { to: '/me', label: 'My Dashboard', group: 'Me', icon: <Home className="w-4 h-4" /> },
    { to: '/inbox', label: 'Approvals Inbox', group: 'Me', icon: <Inbox className="w-4 h-4" /> },
    { to: '/profile', label: 'My Profile & ID', group: 'Me', icon: <UserCheck className="w-4 h-4" /> },
    { to: '/attendance', label: 'Attendance & Shifts', group: 'Time & Leave', icon: <CalendarCheck2 className="w-4 h-4" /> },
    { to: '/leaves', label: 'Leave & Time Off', group: 'Time & Leave', icon: <Clock className="w-4 h-4" /> },
    { to: '/timesheets', label: 'Timesheets', group: 'Time & Leave', icon: <Timer className="w-4 h-4" /> },
    { to: '/payroll', label: 'My Pay & Tax', group: 'Compensation', icon: <Banknote className="w-4 h-4" /> },
    { to: '/benefits', label: 'Benefits & Rewards', group: 'Compensation', icon: <Gift className="w-4 h-4" /> },
    { to: '/expenses', label: 'Expenses & Claims', group: 'Compensation', icon: <Receipt className="w-4 h-4" /> },
    { to: '/okrs', label: 'Goals & OKRs', group: 'Work & Growth', icon: <Target className="w-4 h-4" /> },
    { to: '/job-requisitions', label: 'Job Requisitions', group: 'Work & Growth', icon: <Briefcase className="w-4 h-4" /> },
    { to: '/referrals', label: 'Refer a Friend', group: 'Work & Growth', icon: <UserPlus className="w-4 h-4" /> },
    { to: '/learning', label: 'Learning & Certs', group: 'Work & Growth', icon: <GraduationCap className="w-4 h-4" /> },
    { to: '/assets', label: 'My Assets & IT', group: 'Work & Growth', icon: <Laptop className="w-4 h-4" /> },
    { to: '/helpdesk', label: 'Helpdesk & Requests', group: 'Support & Info', icon: <HelpCircle className="w-4 h-4" /> },
    { to: '/exits', label: 'Exit Formalities', group: 'Support & Info', icon: <LogOut className="w-4 h-4" /> },
    { to: '/policies', label: 'Policies & Holidays', group: 'Support & Info', icon: <ClipboardList className="w-4 h-4" /> },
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
