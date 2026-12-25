import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import {
  Bell, Briefcase, Building2, CreditCard, FileText, KeyRound, Layers, LayoutDashboard,
  Palette, Plug, ScrollText, Settings, Shield, ShieldAlert, Sparkles, Ticket, Users,
} from 'lucide-react';
import { PortalShell, useAuth } from '@hiresphere/shared-ui';
import { AdminAuthPage } from './pages/AdminAuthPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminLicensesPage } from './pages/AdminLicensesPage';
import { AdminCandidateTabsPage } from './pages/AdminCandidateTabsPage';
import { AdminThemePage } from './pages/AdminThemePage';
import { AdminOnboardCompanyPage } from './pages/AdminOnboardCompanyPage';
import { AdminAIPage, AdminEntitiesPage, AdminGovernancePage, AdminMonetizationPage } from './pages/AdminPages';

const ProtectedLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm">Loading Command Center...</div>;
  if (!user) return <Navigate to="/login" replace />;

  const navItems = [
    { to: '/', label: 'Dashboard', group: 'Command', icon: <LayoutDashboard className="w-4 h-4" /> },
    { to: '/candidates', label: 'Candidates', group: 'Marketplace', icon: <Users className="w-4 h-4" /> },
    { to: '/employers', label: 'Employers', group: 'Marketplace', icon: <Building2 className="w-4 h-4" /> },
    { to: '/jobs', label: 'Jobs', group: 'Marketplace', icon: <Briefcase className="w-4 h-4" /> },
    { to: '/licenses', label: 'Licenses', group: 'Revenue', icon: <KeyRound className="w-4 h-4" /> },
    { to: '/monetization', label: 'Plans & Billing', group: 'Revenue', icon: <CreditCard className="w-4 h-4" /> },
    { to: '/ai', label: 'AI Configuration', group: 'Intelligence', icon: <Sparkles className="w-4 h-4" /> },
    { to: '/integrations', label: 'Integrations', group: 'Intelligence', icon: <Plug className="w-4 h-4" /> },
    { to: '/support', label: 'Support & Queue', group: 'Governance', icon: <Ticket className="w-4 h-4" /> },
    { to: '/roles', label: 'Roles & RBAC', group: 'Governance', icon: <Shield className="w-4 h-4" /> },
    { to: '/audit', label: 'Audit Logs', group: 'Governance', icon: <ScrollText className="w-4 h-4" /> },
    { to: '/cms', label: 'CMS & Banners', group: 'Platform', icon: <FileText className="w-4 h-4" /> },
    { to: '/candidate-tabs', label: 'Marketplace Tabs', group: 'Platform', icon: <Layers className="w-4 h-4" /> },
    { to: '/theme', label: 'Global Theme', group: 'Platform', icon: <Palette className="w-4 h-4" /> },
    { to: '/taxonomy', label: 'Taxonomy', group: 'Platform', icon: <Layers className="w-4 h-4" /> },
    { to: '/notifications', label: 'Notifications', group: 'Platform', icon: <Bell className="w-4 h-4" /> },
    { to: '/settings', label: 'Settings', group: 'Platform', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <PortalShell portalLabel="Master Command" accentColor="var(--hs-orchid)" navItems={navItems} notificationPath="/support" allowThemeControls>
      {children}
    </PortalShell>
  );
};

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AdminAuthPage />} />
      <Route path="/" element={<ProtectedLayout><AdminDashboardPage /></ProtectedLayout>} />
      <Route path="/candidates" element={<ProtectedLayout><AdminEntitiesPage tab="candidates" /></ProtectedLayout>} />
      <Route path="/employers" element={<ProtectedLayout><AdminEntitiesPage tab="employers" /></ProtectedLayout>} />
      <Route path="/employers/onboard" element={<ProtectedLayout><AdminOnboardCompanyPage /></ProtectedLayout>} />
      <Route path="/jobs" element={<ProtectedLayout><AdminEntitiesPage tab="jobs" /></ProtectedLayout>} />
      <Route path="/licenses" element={<ProtectedLayout><AdminLicensesPage /></ProtectedLayout>} />
      <Route path="/monetization" element={<ProtectedLayout><AdminMonetizationPage /></ProtectedLayout>} />
      <Route path="/ai" element={<ProtectedLayout><AdminAIPage /></ProtectedLayout>} />
      <Route path="/support" element={<ProtectedLayout><AdminGovernancePage section="support" /></ProtectedLayout>} />
      <Route path="/roles" element={<ProtectedLayout><AdminGovernancePage section="roles" /></ProtectedLayout>} />
      <Route path="/audit" element={<ProtectedLayout><AdminGovernancePage section="audit" /></ProtectedLayout>} />
      <Route path="/cms" element={<ProtectedLayout><AdminGovernancePage section="cms" /></ProtectedLayout>} />
      <Route path="/candidate-tabs" element={<ProtectedLayout><AdminCandidateTabsPage /></ProtectedLayout>} />
      <Route path="/theme" element={<ProtectedLayout><AdminThemePage /></ProtectedLayout>} />
      <Route path="/taxonomy" element={<ProtectedLayout><AdminGovernancePage section="taxonomy" /></ProtectedLayout>} />
      <Route path="/notifications" element={<ProtectedLayout><AdminGovernancePage section="notifications" /></ProtectedLayout>} />
      <Route path="/integrations" element={<ProtectedLayout><AdminGovernancePage section="integrations" /></ProtectedLayout>} />
      <Route path="/settings" element={<ProtectedLayout><AdminGovernancePage section="settings" /></ProtectedLayout>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
