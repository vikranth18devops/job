import React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  BarChart3, Briefcase, Building2, Calendar, ClipboardCheck, CreditCard, FilePlus2, FileText, Gift,
  Globe, Kanban, KeyRound, LayoutDashboard, Plug, Search, Settings, ShieldCheck, UserCheck, Users, UsersRound,
} from 'lucide-react';
import { CompanyLogo, PortalShell, useAuth } from '@hiresphere/shared-ui';
import { EmployerAuthPage } from './pages/EmployerAuthPage';
import { EmployerDashboardPage } from './pages/EmployerDashboardPage';
import { EmployerAnalyticsPage } from './pages/EmployerAnalyticsPage';
import { EmployerLicensesPage } from './pages/EmployerLicensesPage';
import { OfferTemplatesPage } from './pages/OfferTemplatesPage';
import { DepartmentAccessPage } from './pages/DepartmentAccessPage';
import { HrmsPage } from './pages/HrmsPage';
import { EnterpriseHierarchyPage } from './pages/EnterpriseHierarchyPage';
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
  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm">Loading workspace...</div>;
  if (!user) return <Navigate to="/login" replace />;

  const isHrmsOnly = !user.roles?.some((r: string) => ATS_ADMIN_ROLES.includes(r));

  // Employees only get access to the HRMS portal — block all ATS/Admin routes & menus
  if (isHrmsOnly && location.pathname !== '/hrms') {
    return <Navigate to="/hrms" replace />;
  }

  const navItems = isHrmsOnly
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
        { to: '/crm', label: 'Talent CRM', group: 'ATS Flow', icon: <UsersRound className="w-4 h-4" /> },
        { to: '/interviews', label: 'Interviews', group: 'Evaluate', icon: <Calendar className="w-4 h-4" /> },
        { to: '/assessments', label: 'Assessments', group: 'Evaluate', icon: <ClipboardCheck className="w-4 h-4" /> },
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
        { to: '/integrations', label: 'Integrations', group: 'Workspace', icon: <Plug className="w-4 h-4" /> },
        { to: '/settings', label: 'Settings', group: 'Workspace', icon: <Settings className="w-4 h-4" /> },
      ];

  return (
    <PortalShell
      portalLabel={isHrmsOnly ? `${user.company?.name || 'Employee'} · HRMS` : (user.company?.name || 'Employer ATS')}
      accentColor="var(--hs-jade)"
      navItems={navItems}
      notificationPath={isHrmsOnly ? '/hrms' : '/interviews'}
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
      <Route path="/interviews" element={<ProtectedLayout><EmployerInterviewsPage /></ProtectedLayout>} />
      <Route path="/assessments" element={<ProtectedLayout><EmployerAssessmentsPage /></ProtectedLayout>} />
      <Route path="/offers" element={<ProtectedLayout><OffersAndOnboardingPage mode="offers" /></ProtectedLayout>} />
      <Route path="/offer-templates" element={<ProtectedLayout><OfferTemplatesPage /></ProtectedLayout>} />
      <Route path="/onboarding" element={<ProtectedLayout><OffersAndOnboardingPage mode="onboarding" /></ProtectedLayout>} />
      <Route path="/team" element={<ProtectedLayout><TeamManagementPage /></ProtectedLayout>} />
      <Route path="/enterprise-hierarchy" element={<ProtectedLayout><EnterpriseHierarchyPage /></ProtectedLayout>} />
      <Route path="/department-teams" element={<ProtectedLayout><DepartmentAccessPage /></ProtectedLayout>} />
      <Route path="/hrms" element={<ProtectedLayout><HrmsPage /></ProtectedLayout>} />
      <Route path="/analytics" element={<ProtectedLayout><EmployerAnalyticsPage /></ProtectedLayout>} />
      <Route path="/licenses" element={<ProtectedLayout><EmployerLicensesPage /></ProtectedLayout>} />
      <Route path="/billing" element={<ProtectedLayout><EmployerBillingPage /></ProtectedLayout>} />
      <Route path="/integrations" element={<ProtectedLayout><EmployerIntegrationsPage /></ProtectedLayout>} />
      <Route path="/settings" element={<ProtectedLayout><EmployerSettingsPage /></ProtectedLayout>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
