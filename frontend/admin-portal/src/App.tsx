import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import {
  Bell, Briefcase, Building2, Calendar, CreditCard, FileText, KeyRound, Layers, LayoutDashboard,
  Megaphone, Palette, Plug, ScrollText, Settings, Shield, Sparkles, Ticket, Users,
} from 'lucide-react';
import { PortalShell, useAuth } from '@hiresphere/shared-ui';
import { AdminAuthPage } from './pages/AdminAuthPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminLicensesPage } from './pages/AdminLicensesPage';
import { AdminCandidateTabsPage } from './pages/AdminCandidateTabsPage';
import { AdminThemePage } from './pages/AdminThemePage';
import { AdminOnboardCompanyPage } from './pages/AdminOnboardCompanyPage';
import { AdminBroadcastPage } from './pages/AdminBroadcastPage';
import { AdminSupportPage } from './pages/AdminSupportPage';
import { AdminDemoRequestsPage } from './pages/AdminDemoRequestsPage';
import { AdminAIPage, AdminEntitiesPage, AdminGovernancePage, AdminMonetizationPage } from './pages/AdminPages';

const ProtectedLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm">Loading Command Center...</div>;
  if (!user) return <Navigate to="/login" replace />;

  const navItems = [
    { to: '/', label: 'Dashboard', group: 'Command', icon: <span className="w-6 h-6 rounded-lg bg-blue-500/15 text-blue-600 flex items-center justify-center"><LayoutDashboard className="w-3.5 h-3.5" /></span> },
    { to: '/candidates', label: 'Candidates', group: 'Marketplace', icon: <span className="w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-600 flex items-center justify-center"><Users className="w-3.5 h-3.5" /></span> },
    { to: '/employers', label: 'Employers', group: 'Marketplace', icon: <span className="w-6 h-6 rounded-lg bg-orange-500/15 text-orange-600 flex items-center justify-center"><Building2 className="w-3.5 h-3.5" /></span> },
    { to: '/jobs', label: 'Jobs', group: 'Marketplace', icon: <span className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-600 flex items-center justify-center"><Briefcase className="w-3.5 h-3.5" /></span> },
    { to: '/licenses', label: 'Licenses', group: 'Revenue', icon: <span className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-700 flex items-center justify-center"><KeyRound className="w-3.5 h-3.5" /></span> },
    { to: '/monetization', label: 'Plans & Billing', group: 'Revenue', icon: <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-600 flex items-center justify-center"><CreditCard className="w-3.5 h-3.5" /></span> },
    { to: '/ai', label: 'AI Configuration', group: 'Intelligence', icon: <span className="w-6 h-6 rounded-lg bg-fuchsia-500/15 text-fuchsia-600 flex items-center justify-center"><Sparkles className="w-3.5 h-3.5" /></span> },
    { to: '/integrations', label: 'Integrations', group: 'Intelligence', icon: <span className="w-6 h-6 rounded-lg bg-purple-500/15 text-purple-600 flex items-center justify-center"><Plug className="w-3.5 h-3.5" /></span> },
    { to: '/support', label: 'Support & Queue', group: 'Governance', icon: <span className="w-6 h-6 rounded-lg bg-rose-500/15 text-rose-600 flex items-center justify-center"><Ticket className="w-3.5 h-3.5" /></span> },
    { to: '/demo-requests', label: 'Demo Requests', group: 'Governance', icon: <span className="w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-600 flex items-center justify-center"><Calendar className="w-3.5 h-3.5" /></span> },
    { to: '/roles', label: 'Roles & RBAC', group: 'Governance', icon: <span className="w-6 h-6 rounded-lg bg-cyan-500/15 text-cyan-600 flex items-center justify-center"><Shield className="w-3.5 h-3.5" /></span> },
    { to: '/audit', label: 'Audit Logs', group: 'Governance', icon: <span className="w-6 h-6 rounded-lg bg-teal-500/15 text-teal-600 flex items-center justify-center"><ScrollText className="w-3.5 h-3.5" /></span> },
    { to: '/cms', label: 'CMS & Banners', group: 'Platform', icon: <span className="w-6 h-6 rounded-lg bg-sky-500/15 text-sky-600 flex items-center justify-center"><FileText className="w-3.5 h-3.5" /></span> },
    { to: '/candidate-tabs', label: 'Marketplace Tabs', group: 'Platform', icon: <span className="w-6 h-6 rounded-lg bg-lime-500/15 text-lime-700 flex items-center justify-center"><Layers className="w-3.5 h-3.5" /></span> },
    { to: '/theme', label: 'Global Theme', group: 'Platform', icon: <span className="w-6 h-6 rounded-lg bg-pink-500/15 text-pink-600 flex items-center justify-center"><Palette className="w-3.5 h-3.5" /></span> },
    { to: '/taxonomy', label: 'Taxonomy', group: 'Platform', icon: <span className="w-6 h-6 rounded-lg bg-violet-500/15 text-violet-600 flex items-center justify-center"><Layers className="w-3.5 h-3.5" /></span> },
    { to: '/broadcast', label: 'Broadcast Hub', group: 'Platform', icon: <span className="w-6 h-6 rounded-lg bg-rose-500/15 text-rose-600 flex items-center justify-center"><Megaphone className="w-3.5 h-3.5" /></span> },
    { to: '/notifications', label: 'Notifications', group: 'Platform', icon: <span className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-600 flex items-center justify-center"><Bell className="w-3.5 h-3.5" /></span> },
    { to: '/settings', label: 'Settings', group: 'Platform', icon: <span className="w-6 h-6 rounded-lg bg-slate-500/15 text-slate-600 flex items-center justify-center"><Settings className="w-3.5 h-3.5" /></span> },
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
      <Route path="/employer-analytics" element={<Navigate to="/" replace />} />
      <Route path="/candidates" element={<ProtectedLayout><AdminEntitiesPage tab="candidates" /></ProtectedLayout>} />
      <Route path="/employers" element={<ProtectedLayout><AdminEntitiesPage tab="employers" /></ProtectedLayout>} />
      <Route path="/employers/onboard" element={<ProtectedLayout><AdminOnboardCompanyPage /></ProtectedLayout>} />
      <Route path="/jobs" element={<ProtectedLayout><AdminEntitiesPage tab="jobs" /></ProtectedLayout>} />
      <Route path="/licenses" element={<ProtectedLayout><AdminLicensesPage /></ProtectedLayout>} />
      <Route path="/monetization" element={<ProtectedLayout><AdminMonetizationPage /></ProtectedLayout>} />
      <Route path="/ai" element={<ProtectedLayout><AdminAIPage /></ProtectedLayout>} />
      <Route path="/support" element={<ProtectedLayout><AdminSupportPage /></ProtectedLayout>} />
      <Route path="/demo-requests" element={<ProtectedLayout><AdminDemoRequestsPage /></ProtectedLayout>} />
      <Route path="/roles" element={<ProtectedLayout><AdminGovernancePage section="roles" /></ProtectedLayout>} />
      <Route path="/audit" element={<ProtectedLayout><AdminGovernancePage section="audit" /></ProtectedLayout>} />
      <Route path="/cms" element={<ProtectedLayout><AdminGovernancePage section="cms" /></ProtectedLayout>} />
      <Route path="/candidate-tabs" element={<ProtectedLayout><AdminCandidateTabsPage /></ProtectedLayout>} />
      <Route path="/theme" element={<ProtectedLayout><AdminThemePage /></ProtectedLayout>} />
      <Route path="/taxonomy" element={<ProtectedLayout><AdminGovernancePage section="taxonomy" /></ProtectedLayout>} />
      <Route path="/broadcast" element={<ProtectedLayout><AdminBroadcastPage /></ProtectedLayout>} />
      <Route path="/notifications" element={<ProtectedLayout><AdminGovernancePage section="notifications" /></ProtectedLayout>} />
      <Route path="/integrations" element={<ProtectedLayout><AdminGovernancePage section="integrations" /></ProtectedLayout>} />
      <Route path="/settings" element={<ProtectedLayout><AdminGovernancePage section="settings" /></ProtectedLayout>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
