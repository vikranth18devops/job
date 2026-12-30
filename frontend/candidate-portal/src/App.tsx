import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, useAuth } from '@hiresphere/shared-ui';
import { CandidateShell } from './components/CandidateShell';
import { AuthPage } from './pages/AuthPage';
import { OAuthCallbackPage } from './pages/OAuthCallbackPage';
import { PublicJobsPage } from './pages/PublicJobsPage';
import { DashboardPage } from './pages/DashboardPage';
import { JobsPage } from './pages/JobsPage';
import { ApplicationsPage } from './pages/ApplicationsPage';
import { CandidateOnboardingPage } from './pages/CandidateOnboardingPage';
import { ReferralApplyPage } from './pages/ReferralApplyPage';
import { ProfilePage } from './pages/CareerProfilePage';
import { ResumeManagerPage } from './pages/ProfileAndResumePage';
import {
  AssessmentsPage, CareerResourcesPage, InterviewsPage, NotificationsPage, RecommendedPage, SavedJobsPage, SettingsPage,
} from './pages/ExtrasPages';

const ProtectedLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  const notifQ = useQuery({
    queryKey: ['notifs'],
    queryFn: () => api.get('/notifications'),
    enabled: !!user,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });
  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm">Loading HireSphere Studio...</div>;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <CandidateShell unreadCount={notifQ.data?.data?.unread_count || 0}>
      {children}
    </CandidateShell>
  );
};

const RootRoute: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm">Loading HireSphere...</div>;
  return user ? <ProtectedLayout><DashboardPage /></ProtectedLayout> : <PublicJobsPage />;
};

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage />} />
      <Route path="/auth/callback/:provider" element={<OAuthCallbackPage />} />
      <Route path="/explore" element={<PublicJobsPage />} />
      <Route path="/referral-apply/:refCode" element={<ReferralApplyPage />} />
      <Route path="/" element={<RootRoute />} />
      <Route path="/jobs" element={<ProtectedLayout><JobsPage /></ProtectedLayout>} />
      <Route path="/recommended" element={<ProtectedLayout><RecommendedPage /></ProtectedLayout>} />
      <Route path="/applications" element={<ProtectedLayout><ApplicationsPage /></ProtectedLayout>} />
      <Route path="/onboarding" element={<ProtectedLayout><CandidateOnboardingPage /></ProtectedLayout>} />
      <Route path="/saved" element={<ProtectedLayout><SavedJobsPage /></ProtectedLayout>} />
      <Route path="/profile" element={<ProtectedLayout><ProfilePage /></ProtectedLayout>} />
      <Route path="/resumes" element={<ProtectedLayout><ResumeManagerPage /></ProtectedLayout>} />
      <Route path="/interviews" element={<ProtectedLayout><InterviewsPage /></ProtectedLayout>} />
      <Route path="/assessments" element={<ProtectedLayout><AssessmentsPage /></ProtectedLayout>} />
      <Route path="/resources" element={<ProtectedLayout><CareerResourcesPage /></ProtectedLayout>} />
      <Route path="/notifications" element={<ProtectedLayout><NotificationsPage /></ProtectedLayout>} />
      <Route path="/settings" element={<ProtectedLayout><SettingsPage /></ProtectedLayout>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
