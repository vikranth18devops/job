import React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3, Briefcase, Building2, Calendar, ClipboardCheck, CreditCard, FilePlus2, FileText, Gift,
  Globe, Kanban, KeyRound, Laptop, LayoutDashboard, LifeBuoy, LogOut, Megaphone, Plug, Search, Settings, ShieldCheck, SlidersHorizontal,
  UserCheck, Users, UsersRound,
} from 'lucide-react';
import { api, CompanyLogo, PortalShell, useAuth } from '@hiresphere/shared-ui';
import { RecruiterConfigPage } from './pages/RecruiterConfigPage';
import { FinancePortalPage } from './pages/FinancePortalPage';
import { ConfigurationsPage } from './pages/ConfigurationsPage';
import { EmployerReferralsPage } from './pages/EmployerReferralsPage';
import { ExitFormalitiesPage } from './pages/ExitFormalitiesPage';
import { DepartmentClearancePortalPage } from './pages/DepartmentClearancePortalPage';
import { EmployerAuthPage } from './pages/EmployerAuthPage';
import { EmployerBroadcastPage } from './pages/EmployerBroadcastPage';
import { EmployerSupportPage } from './pages/EmployerSupportPage';
import { EmployerPublicOnboardPage } from './pages/EmployerPublicOnboardPage';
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
  const { user, loading, logout } = useAuth();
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
  const urlSlug = (window.location.pathname.match(/^\/c\/([^/]+)/)?.[1] || '').toLowerCase();
  const userSlug = String(user.company?.slug || '').toLowerCase();
  const isGlobalAdmin = roles.some((r: string) => ['master_super_admin', 'platform_admin'].includes(r));
  if (urlSlug && !isGlobalAdmin && userSlug !== urlSlug) {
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
                href={`/c/${userSlug}/`}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition"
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
  const isBgvOnly =
    Boolean(roles.includes('bgv_executive')) &&
    !roles.some((r: string) => ATS_ADMIN_ROLES.includes(r));
  const isFinanceOnly =
    Boolean(roles.includes('finance_executive')) &&
    !roles.some((r: string) => ATS_ADMIN_ROLES.includes(r));
  const isItOnly =
    Boolean(roles.includes('it_executive')) &&
    !roles.some((r: string) => ATS_ADMIN_ROLES.includes(r));
  const isAdminFacOnly =
    Boolean(roles.includes('admin_executive')) &&
    !roles.some((r: string) => ATS_ADMIN_ROLES.includes(r));
  const isHrmsOnly = !isBgvOnly && !isFinanceOnly && !isItOnly && !isAdminFacOnly && !roles.some((r: string) => ATS_ADMIN_ROLES.includes(r));
  const isRecruiterOnly =
    Boolean(roles.includes('recruiter')) &&
    !roles.some((r: string) => ['employer_owner', 'employer_admin', 'hr_manager', 'ta_director', 'master_super_admin', 'platform_admin'].includes(r));
  const canConfigureRecruiter = roles.some((r: string) => ['hr_manager', 'employer_owner', 'master_super_admin', 'platform_admin'].includes(r));
  const canViewFinance = roles.some((r: string) => ['finance_executive', 'employer_owner', 'employer_admin', 'master_super_admin', 'platform_admin'].includes(r));
  const canAccessSupport = roles.some((r: string) => ['hr_manager', 'master_super_admin', 'platform_admin'].includes(r));
  const recModules: Record<string, boolean> | null = recCfgQ.data?.data?.modules || null;

  // BGV Officers get a dedicated BGV Control Tower workspace (segregation of duties)
  if (isBgvOnly && location.pathname !== '/bgv-control') {
    return <Navigate to="/bgv-control" replace />;
  }

  // Finance Team gets a dedicated Finance & Payroll workspace + FnF Exit Clearances
  if (isFinanceOnly && !['/finance', '/finance-exits'].includes(location.pathname)) {
    return <Navigate to="/finance" replace />;
  }

  // IT & Assets Team gets a dedicated IT & Assets Clearance portal ONLY
  if (isItOnly && location.pathname !== '/it-assets') {
    return <Navigate to="/it-assets" replace />;
  }

  // Admin & Facilities Team gets a dedicated Admin & Facilities Clearance portal ONLY
  if (isAdminFacOnly && location.pathname !== '/facilities') {
    return <Navigate to="/facilities" replace />;
  }

  // Employees only get access to the HRMS portal — block all ATS/Admin routes & menus
  if (isHrmsOnly && location.pathname !== '/hrms') {
    return <Navigate to="/hrms" replace />;
  }

  // Support & Helpdesk is restricted to Human Resources Department only
  if (location.pathname === '/support' && !canAccessSupport) {
    return <Navigate to="/" replace />;
  }

  const navItems = isBgvOnly
    ? [
      { to: '/bgv-control', label: 'BGV Control Tower', group: 'BGV Portal', icon: <span className="w-6 h-6 rounded-lg bg-cyan-500/15 text-cyan-600 flex items-center justify-center"><ShieldCheck className="w-3.5 h-3.5" /></span> },
    ]
    : isFinanceOnly
      ? [
        { to: '/finance', label: 'Finance & Payroll', group: 'Finance Portal', icon: <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-600 flex items-center justify-center"><CreditCard className="w-3.5 h-3.5" /></span> },
        { to: '/finance-exits', label: 'FnF Exit Clearances', group: 'Finance Portal', icon: <span className="w-6 h-6 rounded-lg bg-teal-500/15 text-teal-600 flex items-center justify-center"><LogOut className="w-3.5 h-3.5" /></span> },
      ]
      : isItOnly
        ? [
          { to: '/it-assets', label: 'IT & Assets Clearance', group: 'IT Portal', icon: <span className="w-6 h-6 rounded-lg bg-sky-500/15 text-sky-600 flex items-center justify-center"><Laptop className="w-3.5 h-3.5" /></span> },
        ]
        : isAdminFacOnly
          ? [
            { to: '/facilities', label: 'Admin & Facilities', group: 'Facilities Portal', icon: <span className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-600 flex items-center justify-center"><KeyRound className="w-3.5 h-3.5" /></span> },
          ]
          : isHrmsOnly
            ? [
              { to: '/hrms', label: 'HRMS', group: 'Employee Portal', icon: <span className="w-6 h-6 rounded-lg bg-teal-500/15 text-teal-600 flex items-center justify-center"><ClipboardCheck className="w-3.5 h-3.5" /></span> },
            ]
            : [
              { to: '/', label: 'Dashboard', group: 'Overview', icon: <span className="w-6 h-6 rounded-lg bg-blue-500/15 text-blue-600 flex items-center justify-center"><LayoutDashboard className="w-3.5 h-3.5" /></span> },
              { to: '/analytics', label: 'Analytics', group: 'Overview', icon: <span className="w-6 h-6 rounded-lg bg-sky-500/15 text-sky-600 flex items-center justify-center"><BarChart3 className="w-3.5 h-3.5" /></span> },
              { to: '/jobs', label: 'Jobs', group: 'Hiring', icon: <span className="w-6 h-6 rounded-lg bg-orange-500/15 text-orange-600 flex items-center justify-center"><Briefcase className="w-3.5 h-3.5" /></span> },
              { to: '/jobs/new', label: 'Create Job', group: 'Hiring', icon: <span className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-600 flex items-center justify-center"><FilePlus2 className="w-3.5 h-3.5" /></span> },
              { to: '/applications', label: 'Applications', group: 'Hiring', icon: <span className="w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-600 flex items-center justify-center"><Users className="w-3.5 h-3.5" /></span> },
              { to: '/referrals', label: 'Referral Applications', group: 'Hiring', icon: <span className="w-6 h-6 rounded-lg bg-pink-500/15 text-pink-600 flex items-center justify-center"><Gift className="w-3.5 h-3.5" /></span> },
              { to: '/pipeline', label: 'Pipeline Board', group: 'ATS Flow', icon: <span className="w-6 h-6 rounded-lg bg-violet-500/15 text-violet-600 flex items-center justify-center"><Kanban className="w-3.5 h-3.5" /></span> },
              { to: '/candidates', label: 'Candidate Search', group: 'ATS Flow', icon: <span className="w-6 h-6 rounded-lg bg-purple-500/15 text-purple-600 flex items-center justify-center"><Search className="w-3.5 h-3.5" /></span> },
              { to: '/screening', label: 'Screening & Interview', group: 'Evaluate', icon: <span className="w-6 h-6 rounded-lg bg-teal-500/15 text-teal-600 flex items-center justify-center"><ClipboardCheck className="w-3.5 h-3.5" /></span> },
              { to: '/lifecycle-bgv', label: 'Onboarding & Docs', group: 'Evaluate', icon: <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-600 flex items-center justify-center"><UserCheck className="w-3.5 h-3.5" /></span> },
              { to: '/manual-onboard', label: '↳ Manual Onboard', group: 'Evaluate', icon: <span className="w-6 h-6 rounded-lg bg-green-500/15 text-green-600 flex items-center justify-center"><FilePlus2 className="w-3.5 h-3.5" /></span> },
              { to: '/bgv-control', label: 'BGV Control Tower', group: 'Evaluate', icon: <span className="w-6 h-6 rounded-lg bg-cyan-500/15 text-cyan-600 flex items-center justify-center"><ShieldCheck className="w-3.5 h-3.5" /></span> },
              { to: '/offers', label: 'Offers', group: 'Close', icon: <span className="w-6 h-6 rounded-lg bg-rose-500/15 text-rose-600 flex items-center justify-center"><Gift className="w-3.5 h-3.5" /></span> },
              { to: '/offer-templates', label: 'Templates', group: 'Close', icon: <span className="w-6 h-6 rounded-lg bg-fuchsia-500/15 text-fuchsia-600 flex items-center justify-center"><FileText className="w-3.5 h-3.5" /></span> },
              { to: '/onboarding', label: 'Onboarding', group: 'Close', icon: <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-700 flex items-center justify-center"><UserCheck className="w-3.5 h-3.5" /></span> },
              { to: '/licenses', label: 'Licenses', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-700 flex items-center justify-center"><KeyRound className="w-3.5 h-3.5" /></span> },
              { to: '/billing', label: 'Billing', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-lime-500/15 text-lime-700 flex items-center justify-center"><CreditCard className="w-3.5 h-3.5" /></span> },
              { to: '/company', label: 'Company Profile', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-slate-500/15 text-slate-700 flex items-center justify-center"><Building2 className="w-3.5 h-3.5" /></span> },
              { to: '/team', label: 'Team Management', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-blue-500/15 text-blue-700 flex items-center justify-center"><Users className="w-3.5 h-3.5" /></span> },
              { to: '/enterprise-hierarchy', label: 'Global Hierarchy', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-700 flex items-center justify-center"><Globe className="w-3.5 h-3.5" /></span> },
              { to: '/department-teams', label: 'Departments & Access', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-cyan-500/15 text-cyan-700 flex items-center justify-center"><ShieldCheck className="w-3.5 h-3.5" /></span> },
              { to: '/hrms', label: 'HRMS', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-teal-500/15 text-teal-700 flex items-center justify-center"><ClipboardCheck className="w-3.5 h-3.5" /></span> },
              { to: '/exits', label: 'Exit Formalities', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-rose-500/15 text-rose-600 flex items-center justify-center"><LogOut className="w-3.5 h-3.5" /></span> },
              { to: '/it-assets', label: 'IT & Assets', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-sky-500/15 text-sky-600 flex items-center justify-center"><Laptop className="w-3.5 h-3.5" /></span> },
              { to: '/facilities', label: 'Admin & Facilities', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-600 flex items-center justify-center"><KeyRound className="w-3.5 h-3.5" /></span> },
              ...(canViewFinance
                ? [{ to: '/finance', label: 'Finance & Payroll', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-700 flex items-center justify-center"><CreditCard className="w-3.5 h-3.5" /></span> }]
                : []),
              { to: '/integrations', label: 'Integrations', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-purple-500/15 text-purple-700 flex items-center justify-center"><Plug className="w-3.5 h-3.5" /></span> },
              { to: '/broadcast', label: 'Broadcast Hub', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-rose-500/15 text-rose-600 flex items-center justify-center"><Megaphone className="w-3.5 h-3.5" /></span> },
              ...(canAccessSupport
                ? [{ to: '/support', label: 'Support & Helpdesk', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-600 flex items-center justify-center"><LifeBuoy className="w-3.5 h-3.5" /></span> }]
                : []),
              ...(canConfigureRecruiter
                ? [{ to: '/recruiter-config', label: 'Recruiter Config', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-orange-500/15 text-orange-700 flex items-center justify-center"><SlidersHorizontal className="w-3.5 h-3.5" /></span> }]
                : []),
              ...(canViewFinance
                ? [{ to: '/configurations', label: 'Configurations', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-rose-500/15 text-rose-700 flex items-center justify-center"><ShieldCheck className="w-3.5 h-3.5" /></span> }]
                : []),
              { to: '/settings', label: 'Settings', group: 'Workspace', icon: <span className="w-6 h-6 rounded-lg bg-slate-500/15 text-slate-600 flex items-center justify-center"><Settings className="w-3.5 h-3.5" /></span> },
            ];

  const isMasterOrPlatform = roles.some((r: string) => ['master_super_admin', 'platform_admin'].includes(r));
  const companyTier: string = String(user?.company?.license_tier || '').toLowerCase();
  const isStarterPlan = !isMasterOrPlatform && companyTier === 'company_starter';
  const isGrowthPlan = !isMasterOrPlatform && companyTier === 'company_growth';
  const GROWTH_ONLY_ROUTES = ['/referrals', '/bgv-control', '/offers', '/offer-templates', '/it-assets', '/facilities', '/integrations'];
  const ENTERPRISE_ONLY_ROUTES = ['/finance', '/exits', '/enterprise-hierarchy', '/department-teams', '/recruiter-config', '/configurations'];

  const tabOverrides: Record<string, boolean> = user?.company?.tab_overrides || {};

  const planFilteredNavItems = navItems.filter((item) => {
    if (!isMasterOrPlatform && typeof tabOverrides[item.to] === 'boolean') {
      return tabOverrides[item.to];
    }
    if (isStarterPlan && (GROWTH_ONLY_ROUTES.includes(item.to) || ENTERPRISE_ONLY_ROUTES.includes(item.to))) return false;
    if (isGrowthPlan && ENTERPRISE_ONLY_ROUTES.includes(item.to)) return false;
    return true;
  });

  const finalNavItems = isRecruiterOnly && recModules
    ? planFilteredNavItems.filter((item) => recModules[item.to] !== false)
    : planFilteredNavItems;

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
      <Route path="/onboard" element={<EmployerPublicOnboardPage />} />
      <Route path="/onboard/:token" element={<EmployerPublicOnboardPage />} />
      <Route path="/c/:slug" element={<EmployerAuthPage />} />
      <Route path="/c/:slug/login" element={<EmployerAuthPage />} />
      <Route path="/" element={<ProtectedLayout><EmployerDashboardPage /></ProtectedLayout>} />
      <Route path="/company" element={<ProtectedLayout><CompanyProfilePage /></ProtectedLayout>} />
      <Route path="/jobs" element={<ProtectedLayout><EmployerJobsPage /></ProtectedLayout>} />
      <Route path="/jobs/new" element={<ProtectedLayout><CreateJobPage /></ProtectedLayout>} />
      <Route path="/applications" element={<ProtectedLayout><EmployerApplicationsPage /></ProtectedLayout>} />
      <Route path="/referrals" element={<ProtectedLayout><EmployerReferralsPage /></ProtectedLayout>} />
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
      <Route path="/manual-onboard" element={<ProtectedLayout><LifecycleBgvPage mode="onboarding" initialManualOnboard /></ProtectedLayout>} />
      <Route path="/bgv-control" element={<ProtectedLayout><LifecycleBgvPage mode="bgv" /></ProtectedLayout>} />
      <Route path="/team" element={<ProtectedLayout><TeamManagementPage /></ProtectedLayout>} />
      <Route path="/enterprise-hierarchy" element={<ProtectedLayout><EnterpriseHierarchyPage /></ProtectedLayout>} />
      <Route path="/department-teams" element={<ProtectedLayout><DepartmentAccessPage /></ProtectedLayout>} />
      <Route path="/hrms" element={<ProtectedLayout><HrmsPage /></ProtectedLayout>} />
      <Route path="/exits" element={<ProtectedLayout><ExitFormalitiesPage /></ProtectedLayout>} />
      <Route path="/it-assets" element={<ProtectedLayout><DepartmentClearancePortalPage mode="it" /></ProtectedLayout>} />
      <Route path="/facilities" element={<ProtectedLayout><DepartmentClearancePortalPage mode="facilities" /></ProtectedLayout>} />
      <Route path="/finance-exits" element={<ProtectedLayout><DepartmentClearancePortalPage mode="finance" /></ProtectedLayout>} />
      <Route path="/analytics" element={<ProtectedLayout><EmployerAnalyticsPage /></ProtectedLayout>} />
      <Route path="/licenses" element={<ProtectedLayout><EmployerLicensesPage /></ProtectedLayout>} />
      <Route path="/billing" element={<ProtectedLayout><EmployerBillingPage /></ProtectedLayout>} />
      <Route path="/integrations" element={<ProtectedLayout><EmployerIntegrationsPage /></ProtectedLayout>} />
      <Route path="/broadcast" element={<ProtectedLayout><EmployerBroadcastPage /></ProtectedLayout>} />
      <Route path="/support" element={<ProtectedLayout><EmployerSupportPage /></ProtectedLayout>} />
      <Route path="/recruiter-config" element={<ProtectedLayout><RecruiterConfigPage /></ProtectedLayout>} />
      <Route path="/finance" element={<ProtectedLayout><FinancePortalPage /></ProtectedLayout>} />
      <Route path="/configurations" element={<ProtectedLayout><ConfigurationsPage /></ProtectedLayout>} />
      <Route path="/settings" element={<ProtectedLayout><EmployerSettingsPage /></ProtectedLayout>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
