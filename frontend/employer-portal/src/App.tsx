import React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3, Briefcase, Building2, Calendar, ClipboardCheck, CreditCard, FilePlus2, FileText, Gift,
  Globe, Kanban, KeyRound, LayoutDashboard, Plug, Search, Settings, ShieldCheck, SlidersHorizontal,
  UserCheck, Users, UsersRound,
} from 'lucide-react';
import { api, CompanyLogo, PortalShell, useAuth } from '@hiresphere/shared-ui';
import { RecruiterConfigPage } from './pages/RecruiterConfigPage';
import { FinancePortalPage } from './pages/FinancePortalPage';
import { ConfigurationsPage } from './pages/ConfigurationsPage';
import { EmployerAuthPage } from './pages/EmployerAuthPage';
import { EmployerDashboardPage } from './pages/EmployerDashboardPage';
import { EmployerAnalyticsPage } from './pages/EmployerAnalyticsPage';
import { EmployerLicensesPage } from './pages/EmployerLicensesPage';
import { OfferTemplatesPage } from './pages/OfferTemplatesPage';
import { DepartmentAccessPage } from './pages/DepartmentAccessPage';
import { HrmsPage } from './pages/HrmsPage';
import { EnterpriseHierarchyPage } from './pages/EnterpriseHierarchyPage';
import { LifecycleBgvPage } from './pages/LifecycleBgvPage';
import { ScreeningPage } from './pages/ScreeningPage';
import { CreateJobPage, EmployerApplicationsPage, EmployerJobsPage, PipelineKanbanPage } from './pages/JobsAndATSPage';
import {
  CandidateSearchPage, CompanyProfilePage, EmployerAssessmentsPage, EmployerBillingPage,
  EmployerIntegrationsPage, EmployerInterviewsPage, EmployerSettingsPage, OffersAndOnboardingPage, TalentCRMPage, TeamManagementPage,
} from './pages/WorkspacePages';

const CompanyBrand: React.FC<{ user: any; compact?: boolean }> = ({ user, compact }) => {
  const c = user?.company;
  if (!c) return null;
  const avatar = <CompanyLogo name={c.name || 'Company'} logoUrl={c.logo_url} color={c.brand_color} size={34} />;
  if (compact) return avatar;
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      {avatar}
      <div className="leading-tight min-w-0">
        <div className="font-display font-extrabold text-sm tracking-tight truncate max-w-[165px]" style={{ color: 'var(--hs-ink)' }}>
          {c.name}
        </div>
        <div className="text-[9.5px] font-semibold uppercase tracking-[0.1em] truncate" style={{ color: 'var(--hs-muted)' }}>
          {c.city || c.industry || 'ATS'} · HireSphere
        </div>
      </div>
    </div>
  );
};

const ATS_ADMIN_ROLES = [
  'employer_owner',
  'employer_admin',
  'ta_director',
  'hr_manager',
  'recruiter',
  'hiring_manager',
  'master_super_admin',
  'platform_admin',
];

const ProtectedLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  const recCfgQ = useQuery({
    queryKey: ['recruiter-menu-config', user?.id || 'anon'],
    queryFn: () => api.get('/employers/recruiter-menu-config'),
    enabled: Boolean(user),
    staleTime: 10_000,
  });
  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm">Loading workspace...</div>;
  if (!user) return <Navigate to="/login" replace />;

  const roles: string[] = user.roles || [];
  const isBgvOnly =
    Boolean(roles.includes('bgv_executive')) &&
    !roles.some((r: string) => ATS_ADMIN_ROLES.includes(r));
  const isFinanceOnly =
    Boolean(roles.includes('finance_executive')) &&
    !roles.some((r: string) => ATS_ADMIN_ROLES.includes(r));
  const isHrmsOnly = !isBgvOnly && !isFinanceOnly && !roles.some((r: string) => ATS_ADMIN_ROLES.includes(r));
  const isRecruiterOnly =
    Boolean(roles.includes('recruiter')) &&
    !roles.some((r: string) => ['employer_owner', 'employer_admin', 'hr_manager', 'ta_director', 'master_super_admin', 'platform_admin'].includes(r));
  const canConfigureRecruiter = roles.some((r: string) => ['hr_manager', 'employer_owner', 'master_super_admin', 'platform_admin'].includes(r));
  const canViewFinance = roles.some((r: string) => ['finance_executive', 'employer_owner', 'employer_admin', 'master_super_admin', 'platform_admin'].includes(r));
  const recModules: Record<string, boolean> | null = recCfgQ.data?.data?.modules || null;

  // BGV Officers get a dedicated BGV Control Tower workspace (segregation of duties)
  if (isBgvOnly && location.pathname !== '/bgv-control') {
    return <Navigate to="/bgv-control" replace />;
  }

  // Finance Team gets a dedicated Finance & Payroll workspace ONLY (segregation of duties)
  if (isFinanceOnly && location.pathname !== '/finance') {
    return <Navigate to="/finance" replace />;
  }

  // Employees only get access to the HRMS portal — block all ATS/Admin routes & menus
  if (isHrmsOnly && location.pathname !== '/hrms') {
    return <Navigate to="/hrms" replace />;
  }

  const navItems = isBgvOnly
    ? [
        { to: '/bgv-control', label: 'BGV Control Tower', group: 'BGV Portal', icon: <ShieldCheck className="w-4 h-4" /> },
      ]
    : isFinanceOnly
      ? [
          { to: '/finance', label: 'Finance & Payroll', group: 'Finance Portal', icon: <CreditCard className="w-4 h-4" /> },
        ]
    : isHrmsOnly
      ? [
          { to: '/hrms', label: 'HRMS', group: 'Employee Portal', icon: <ClipboardCheck className="w-4 h-4" /> },
        ]
      : [
        { to: '/', label: 'Dashboard', group: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
        { to: '/analytics', label: 'Analytics', group: 'Overview', icon: <BarChart3 className="w-4 h-4" /> },
        { to: '/jobs', label: 'Jobs', group: 'Hiring', icon: <Briefcase className="w-4 h-4" /> },
        { to: '/jobs/new', label: 'Create Job', group: 'Hiring', icon: <FilePlus2 className="w-4 h-4" /> },
        { to: '/applications', label: 'Applications', group: 'Hiring', icon: <Users className="w-4 h-4" /> },
        { to: '/pipeline', label: 'Pipeline Board', group: 'ATS Flow', icon: <Kanban className="w-4 h-4" /> },
        { to: '/candidates', label: 'Candidate Search', group: 'ATS Flow', icon: <Search className="w-4 h-4" /> },
        { to: '/screening', label: 'Screening & Interview', group: 'Evaluate', icon: <ClipboardCheck className="w-4 h-4" /> },
        { to: '/lifecycle-bgv', label: 'Onboarding & Docs', group: 'Evaluate', icon: <UserCheck className="w-4 h-4" /> },
        { to: '/bgv-control', label: 'BGV Control Tower', group: 'Evaluate', icon: <ShieldCheck className="w-4 h-4" /> },
        { to: '/offers', label: 'Offers', group: 'Close', icon: <Gift className="w-4 h-4" /> },
        { to: '/offer-templates', label: 'Templates', group: 'Close', icon: <FileText className="w-4 h-4" /> },
        { to: '/onboarding', label: 'Onboarding', group: 'Close', icon: <UserCheck className="w-4 h-4" /> },
        { to: '/licenses', label: 'Licenses', group: 'Workspace', icon: <KeyRound className="w-4 h-4" /> },
        { to: '/billing', label: 'Billing', group: 'Workspace', icon: <CreditCard className="w-4 h-4" /> },
        { to: '/company', label: 'Company Profile', group: 'Workspace', icon: <Building2 className="w-4 h-4" /> },
        { to: '/team', label: 'Team Management', group: 'Workspace', icon: <Users className="w-4 h-4" /> },
        { to: '/enterprise-hierarchy', label: 'Global Hierarchy', group: 'Workspace', icon: <Globe className="w-4 h-4" /> },
        { to: '/department-teams', label: 'Departments & Access', group: 'Workspace', icon: <ShieldCheck className="w-4 h-4" /> },
        { to: '/hrms', label: 'HRMS', group: 'Workspace', icon: <ClipboardCheck className="w-4 h-4" /> },
        ...(canViewFinance
          ? [{ to: '/finance', label: 'Finance & Payroll', group: 'Workspace', icon: <CreditCard className="w-4 h-4" /> }]
          : []),
        { to: '/integrations', label: 'Integrations', group: 'Workspace', icon: <Plug className="w-4 h-4" /> },
        ...(canConfigureRecruiter
          ? [{ to: '/recruiter-config', label: 'Recruiter Config', group: 'Workspace', icon: <SlidersHorizontal className="w-4 h-4" /> }]
          : []),
        ...(canViewFinance
          ? [{ to: '/configurations', label: 'Configurations', group: 'Workspace', icon: <ShieldCheck className="w-4 h-4" /> }]
          : []),
        { to: '/settings', label: 'Settings', group: 'Workspace', icon: <Settings className="w-4 h-4" /> },
      ];

  const finalNavItems = isRecruiterOnly && recModules
    ? navItems.filter((item) => recModules[item.to] !== false)
    : navItems;

  return (
    <PortalShell
      portalLabel={isHrmsOnly ? `${user.company?.name || 'Employee'} · HRMS` : (user.company?.name || 'Employer ATS')}
      accentColor="var(--hs-jade)"
      navItems={finalNavItems}
      notificationPath={isHrmsOnly ? '/hrms' : '/screening'}
      brandSlot={user.company ? <CompanyBrand user={user} /> : undefined}
      brandCompactSlot={user.company ? <CompanyBrand user={user} compact /> : undefined}
    >
      {children}
    </PortalShell>
  );
};

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<EmployerAuthPage />} />
      <Route path="/" element={<ProtectedLayout><EmployerDashboardPage /></ProtectedLayout>} />
      <Route path="/company" element={<ProtectedLayout><CompanyProfilePage /></ProtectedLayout>} />
      <Route path="/jobs" element={<ProtectedLayout><EmployerJobsPage /></ProtectedLayout>} />
      <Route path="/jobs/new" element={<ProtectedLayout><CreateJobPage /></ProtectedLayout>} />
      <Route path="/applications" element={<ProtectedLayout><EmployerApplicationsPage /></ProtectedLayout>} />
      <Route path="/candidates" element={<ProtectedLayout><CandidateSearchPage /></ProtectedLayout>} />
      <Route path="/crm" element={<ProtectedLayout><TalentCRMPage /></ProtectedLayout>} />
      <Route path="/pipeline" element={<ProtectedLayout><PipelineKanbanPage /></ProtectedLayout>} />
      <Route path="/screening" element={<ProtectedLayout><ScreeningPage /></ProtectedLayout>} />
      <Route path="/interviews" element={<ProtectedLayout><EmployerInterviewsPage /></ProtectedLayout>} />
      <Route path="/assessments" element={<ProtectedLayout><EmployerAssessmentsPage /></ProtectedLayout>} />
      <Route path="/offers" element={<ProtectedLayout><OffersAndOnboardingPage mode="offers" /></ProtectedLayout>} />
      <Route path="/offer-templates" element={<ProtectedLayout><OfferTemplatesPage /></ProtectedLayout>} />
      <Route path="/onboarding" element={<ProtectedLayout><OffersAndOnboardingPage mode="onboarding" /></ProtectedLayout>} />
      <Route path="/lifecycle-bgv" element={<ProtectedLayout><LifecycleBgvPage mode="onboarding" /></ProtectedLayout>} />
      <Route path="/bgv-control" element={<ProtectedLayout><LifecycleBgvPage mode="bgv" /></ProtectedLayout>} />
      <Route path="/team" element={<ProtectedLayout><TeamManagementPage /></ProtectedLayout>} />
      <Route path="/enterprise-hierarchy" element={<ProtectedLayout><EnterpriseHierarchyPage /></ProtectedLayout>} />
      <Route path="/department-teams" element={<ProtectedLayout><DepartmentAccessPage /></ProtectedLayout>} />
      <Route path="/hrms" element={<ProtectedLayout><HrmsPage /></ProtectedLayout>} />
      <Route path="/analytics" element={<ProtectedLayout><EmployerAnalyticsPage /></ProtectedLayout>} />
      <Route path="/licenses" element={<ProtectedLayout><EmployerLicensesPage /></ProtectedLayout>} />
      <Route path="/billing" element={<ProtectedLayout><EmployerBillingPage /></ProtectedLayout>} />
      <Route path="/integrations" element={<ProtectedLayout><EmployerIntegrationsPage /></ProtectedLayout>} />
      <Route path="/recruiter-config" element={<ProtectedLayout><RecruiterConfigPage /></ProtectedLayout>} />
      <Route path="/finance" element={<ProtectedLayout><FinancePortalPage /></ProtectedLayout>} />
      <Route path="/configurations" element={<ProtectedLayout><ConfigurationsPage /></ProtectedLayout>} />
      <Route path="/settings" element={<ProtectedLayout><EmployerSettingsPage /></ProtectedLayout>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
