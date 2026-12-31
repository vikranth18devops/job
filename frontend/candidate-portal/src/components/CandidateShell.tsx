import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell, Bookmark, Briefcase, Calendar, ClipboardCheck, Compass, FileText,
  Home, LogOut, Palette, RefreshCw, Search, Settings, ShieldAlert, Sparkles, User, Send, X,
} from 'lucide-react';
import { api, API_BASE, AppFooter, HireSphereLogo, cn, useAuth, useTheme, useToast } from '@hiresphere/shared-ui';
import { CandidateThemeDrawer } from './CandidateThemeDrawer';

function resolveAvatar(url?: string | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  if (url.startsWith('/api/')) return `${API_BASE.replace(/\/api\/v1\/?$/, '')}${url}`;
  return url;
}

/**
 * Dedicated consumer-marketplace shell exclusively for the Candidate / Job Seeker side.
 * Layout: Slim primary nav bar + Studio pill sub-bar + native-feel mobile bottom tab bar.
 */
export const CandidateShell: React.FC<{ unreadCount?: number; children: React.ReactNode }> = ({
  unreadCount = 0,
  children,
}) => {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const { skinMeta, applyPersonalTheme, clearPersonalTheme } = useTheme();
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [imgErr, setImgErr] = useState(false);
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const handleGlobalRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await qc.invalidateQueries();
      await qc.refetchQueries({ type: 'active' });
      window.dispatchEvent(new CustomEvent('hs-global-refresh'));
      toast('Page data refreshed', 'success');
    } catch {
      toast('Could not refresh data', 'error');
    } finally {
      window.setTimeout(() => setRefreshing(false), 450);
    }
  };
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);
  const profQ = useQuery({ queryKey: ['cand-profile'], queryFn: () => api.get('/candidates/profile'), enabled: !!user });
  const lifecycleQ = useQuery({
    queryKey: ['cand-lifecycle-me'],
    queryFn: () => api.get('/employers/lifecycle/candidate/me'),
    enabled: !!user,
    staleTime: 10_000,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });
  const themePrefQ = useQuery({
    queryKey: ['cand-theme-pref', user?.id],
    queryFn: () => api.get('/candidates/preferences/theme'),
    enabled: !!user,
    staleTime: 60_000,
  });

  // Hydrate candidate's saved Outlook-style personal theme on login
  useEffect(() => {
    const pref = themePrefQ.data?.data;
    if (!pref) return;
    applyPersonalTheme(pref);
  }, [themePrefQ.data, applyPersonalTheme]);

  // Clear personal override when leaving the logged-in Candidate shell
  useEffect(() => {
    return () => {
      clearPersonalTheme();
    };
  }, [clearPersonalTheme]);
  const tabsQ = useQuery({
    queryKey: ['cand-tabs'],
    queryFn: () => api.get('/jobs/candidate-tabs'),
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'hs_candidate_tabs_changed') qc.invalidateQueries({ queryKey: ['cand-tabs'] });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [qc]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const hasOfferOrOnboarding = Boolean(lifecycleQ.data?.data?.has_offer_or_onboarding);
  const onboardingReqs: any[] = lifecycleQ.data?.data?.onboarding_requests || [];
  const onboardingActionCount = onboardingReqs.filter(
    (r) =>
      (r.offer && !r.offer.accepted_at) ||
      (r.documents_stage && ['Documents Requested', 'Document Upload in Progress', 'Resubmission Required'].includes(r.documents_stage)),
  ).length;

  const portalTabs: Record<string, boolean> = tabsQ.data?.data?.portal || {};
  const isTabOn = (k: string) => portalTabs[k] !== false;

  const completionPct: number = profQ.data?.data?.completion_percentage ?? 100;
  const avatarUrlRaw = user?.avatar_url || profQ.data?.data?.avatar_url || null;
  useEffect(() => { setImgErr(false); }, [avatarUrlRaw]);
  const avatarSrc = !imgErr ? resolveAvatar(avatarUrlRaw) : null;
  const showProfileNudge = !nudgeDismissed && !!profQ.data?.data && completionPct < 100;

  const primaryLinks = [
    { key: 'jobs', to: '/jobs', label: 'Explore Jobs' },
    { key: 'recommended', to: '/recommended', label: 'For You' },
    { key: 'applications', to: '/applications', label: 'Applications' },
    { key: 'saved', to: '/saved', label: 'Saved' },
  ].filter((l) => isTabOn(l.key));

  const studioLinks = [
    { key: 'home', to: '/', label: 'Home Hub', icon: <span className="w-5 h-5 rounded-md bg-blue-500/15 text-blue-600 flex items-center justify-center"><Home className="w-3 h-3" /></span>, badge: 0 },
    ...(hasOfferOrOnboarding
      ? [{ key: 'onboarding', to: '/onboarding', label: 'Onboarding & Docs', icon: <span className="w-5 h-5 rounded-md bg-emerald-500/15 text-emerald-600 flex items-center justify-center"><ShieldAlert className="w-3 h-3" /></span>, badge: onboardingActionCount }]
      : []),
    { key: 'profile', to: '/profile', label: 'My Profile', icon: <span className="w-5 h-5 rounded-md bg-indigo-500/15 text-indigo-600 flex items-center justify-center"><User className="w-3 h-3" /></span>, badge: 0 },
    { key: 'resumes', to: '/resumes', label: 'Resumes', icon: <span className="w-5 h-5 rounded-md bg-orange-500/15 text-orange-600 flex items-center justify-center"><FileText className="w-3 h-3" /></span>, badge: 0 },
    { key: 'interviews', to: '/interviews', label: 'Interviews', icon: <span className="w-5 h-5 rounded-md bg-violet-500/15 text-violet-600 flex items-center justify-center"><Calendar className="w-3 h-3" /></span>, badge: 0 },
    { key: 'assessments', to: '/assessments', label: 'Assessments', icon: <span className="w-5 h-5 rounded-md bg-teal-500/15 text-teal-600 flex items-center justify-center"><ClipboardCheck className="w-3 h-3" /></span>, badge: 0 },
    { key: 'resources', to: '/resources', label: 'Career Hub', icon: <span className="w-5 h-5 rounded-md bg-pink-500/15 text-pink-600 flex items-center justify-center"><Compass className="w-3 h-3" /></span>, badge: 0 },
    { key: 'settings', to: '/settings', label: 'Privacy & MFA', icon: <span className="w-5 h-5 rounded-md bg-amber-500/15 text-amber-600 flex items-center justify-center"><Settings className="w-3 h-3" /></span>, badge: 0 },
  ].filter((l) => l.key === 'home' || isTabOn(l.key));

  const mobileTabs = [
    { key: 'home', to: '/', label: 'Home', icon: <Home className="w-4 h-4" /> },
    { key: 'jobs', to: '/jobs', label: 'Jobs', icon: <Briefcase className="w-4 h-4" /> },
    { key: 'recommended', to: '/recommended', label: 'Matches', icon: <Sparkles className="w-4 h-4" /> },
    { key: 'applications', to: '/applications', label: 'Applied', icon: <Send className="w-4 h-4" /> },
    { key: 'profile', to: '/profile', label: 'Profile', icon: <User className="w-4 h-4" /> },
  ].filter((l) => l.key === 'home' || isTabOn(l.key));

  const routeKeyMap: Record<string, string> = {
    '/jobs': 'jobs', '/recommended': 'recommended', '/applications': 'applications', '/saved': 'saved',
    '/profile': 'profile', '/resumes': 'resumes', '/interviews': 'interviews',
    '/assessments': 'assessments', '/resources': 'resources', '/settings': 'settings',
  };
  const currentTabKey = routeKeyMap[location.pathname];
  const isCurrentRouteDisabled = !!currentTabKey && !isTabOn(currentTabKey);
  const JOB_GATED_ROUTES = ['/jobs', '/recommended', '/saved'];
  const isProfileIncomplete = !profQ.isLoading && !!profQ.data?.data && completionPct < 100;
  const isJobRouteLocked = isProfileIncomplete && JOB_GATED_ROUTES.includes(location.pathname);

  const handleLogout = async () => {
    clearPersonalTheme();
    await logout();
    nav('/explore');
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col pb-24 md:pb-6" style={{ color: 'var(--hs-ink)' }}>
      {/* Primary Consumer Marketplace Header */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-xl no-print w-full"
        style={{ backgroundColor: 'color-mix(in srgb, var(--hs-surface) 92%, transparent)', borderColor: 'var(--hs-border)' }}
      >
        <div className="max-w-[1380px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
          <div className="flex items-center gap-3 sm:gap-6 min-w-0 shrink-0">
            <button onClick={() => nav('/')} className="text-left">
              <HireSphereLogo size={30} subtitle="Careers · Free" />
            </button>
            <nav className="hidden lg:flex items-center gap-1">
              {primaryLinks.map((l) => (
                <NavLink
                  key={l.to}
                  to={l.to}
                  className={({ isActive }) =>
                    cn(
                      'px-3.5 py-2 rounded-lg text-[13.5px] font-semibold transition-all',
                      isActive ? 'bg-black/[0.05]' : 'hover:opacity-80'
                    )
                  }
                  style={({ isActive }) => ({
                    color: isActive ? 'var(--hs-saffron)' : 'var(--hs-muted)',
                  })}
                >
                  {l.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              nav(`/jobs${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`);
            }}
            className="hidden md:flex items-center flex-1 max-w-md relative"
          >
            <Search className="w-4 h-4 absolute left-3.5" style={{ color: 'var(--hs-muted)' }} />
            <input
              ref={searchInputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search role, skill, or company…"
              className="w-full pl-10 pr-14 py-2 text-sm rounded-full border outline-none transition focus:ring-2 focus:ring-[var(--hs-saffron)]/25"
              style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
            />
            <span
              className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-bold font-mono-num absolute right-3 pointer-events-none"
              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
            >
              ⌘K
            </span>
          </form>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => nav('/jobs')}
              className="md:hidden w-8 h-8 rounded-full border flex items-center justify-center hover:opacity-80 transition"
              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              title="Search jobs"
              aria-label="Search jobs"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setThemeOpen(true)}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border flex items-center justify-center hover:opacity-80 transition"
              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-saffron)' }}
              title="Theme preferences"
              aria-label="Open theme preferences"
            >
              <Palette className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleGlobalRefresh}
              disabled={refreshing}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border flex items-center justify-center hover:opacity-80 transition disabled:opacity-60"
              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
              title="Refresh page data"
              aria-label="Refresh page data"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => nav('/notifications')}
              className="relative w-9 h-9 rounded-full border flex items-center justify-center hover:opacity-80"
              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center hs-btn-accent">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              onClick={() => nav('/profile')}
              className="hidden sm:flex items-center gap-2 pl-1 pr-3 py-1 rounded-full border hover:opacity-90 transition"
              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
              title="Open Career Profile"
            >
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={user?.full_name || 'Profile'}
                  onError={() => setImgErr(true)}
                  className="w-7 h-7 rounded-full object-cover border shrink-0"
                  style={{ borderColor: 'var(--hs-border)' }}
                />
              ) : (
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                  style={{ background: `linear-gradient(135deg, ${skinMeta.primary}, ${skinMeta.ai})` }}
                >
                  {(user?.full_name || 'U').slice(0, 2).toUpperCase()}
                </span>
              )}
              <span className="flex flex-col items-start leading-tight">
                <span className="text-xs font-bold max-w-[92px] truncate" style={{ color: 'var(--hs-ink)' }}>
                  {user?.full_name?.split(' ')[0]}
                </span>
                <span className="text-[9.5px] font-mono-num font-bold" style={{ color: completionPct >= 80 ? 'var(--hs-jade)' : 'var(--hs-saffron)' }}>
                  {completionPct}% profile
                </span>
              </span>
            </button>
            <button
              onClick={handleLogout}
              className="w-9 h-9 rounded-full border flex items-center justify-center hover:opacity-80"
              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Secondary Career Studio Sub-Bar */}
        <div className="border-t" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-solid)' }}>
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-11 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {studioLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition',
                    isActive ? 'hs-btn-accent shadow-sm' : 'hover:opacity-80'
                  )
                }
                style={({ isActive }) => (isActive ? {} : { color: 'var(--hs-muted)' })}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span className="ml-0.5 px-1.5 py-0 rounded-full text-[9.5px] font-extrabold bg-rose-500 text-white font-mono-num">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            ))}
            {isTabOn('saved') && (
              <NavLink
                to="/saved"
                className={({ isActive }) =>
                  cn(
                    'lg:hidden inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap shrink-0',
                    isActive && 'hs-btn-accent'
                  )
                }
                style={({ isActive }) => (isActive ? {} : { color: 'var(--hs-muted)' })}
              >
                <Bookmark className="w-3.5 h-3.5" /> Saved
              </NavLink>
            )}
          </div>
        </div>
      </header>

      {showProfileNudge && (
        <div
          className="border-b no-print"
          style={{ backgroundColor: 'var(--hs-saffron-soft)', borderColor: 'var(--hs-border)' }}
        >
          <div className="max-w-[1380px] mx-auto px-3 sm:px-6 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <strong style={{ color: 'var(--hs-ink)' }}>Complete your profile to 100% to unlock &amp; browse jobs!</strong>
              <span style={{ color: 'var(--hs-muted)' }}>
                Currently {completionPct}% complete{!avatarSrc ? ' · Add photo' : ''} · {100 - completionPct}% remaining.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => nav('/profile')}
                className="font-bold underline"
                style={{ color: 'var(--hs-saffron)' }}
              >
                Update Profile &amp; Photo
              </button>
              <button onClick={() => setNudgeDismissed(true)} className="p-1 rounded hover:bg-black/5" title="Dismiss">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-[1380px] w-full min-w-0 mx-auto px-3 py-4 sm:px-6 sm:py-6 overflow-x-clip hs-animate-page hs-mobile-dock-safe">
        {isCurrentRouteDisabled ? (
          <div className="hs-card p-10 text-center max-w-lg mx-auto my-8 space-y-3">
            <ShieldAlert className="w-10 h-10 mx-auto" style={{ color: 'var(--hs-saffron)' }} />
            <h2 className="text-xl font-extrabold">This tab is currently disabled</h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--hs-muted)' }}>
              The Master Administrator has temporarily disabled this section in Candidate Marketplace settings.
            </p>
            <button onClick={() => nav('/')} className="px-4 py-2 rounded-lg text-xs font-bold hs-btn-accent">
              Go Back to Home Hub
            </button>
          </div>
        ) : isJobRouteLocked ? (
          <div className="hs-card p-8 sm:p-10 text-center max-w-xl mx-auto my-8 space-y-4">
            <div className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center bg-amber-100 text-amber-600">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold">Complete Your Profile to 100% to View Jobs</h2>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--hs-muted)' }}>
              Jobs, personalized matches, and saved roles unlock automatically once your profile reaches <strong>100% completion</strong>.
              You are currently at <strong className="font-mono-num">{completionPct}%</strong>.
            </p>
            <div className="w-full max-w-sm mx-auto space-y-1.5">
              <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(4, completionPct)}%`, backgroundColor: 'var(--hs-saffron)' }} />
              </div>
              <div className="text-[11px] font-bold font-mono-num" style={{ color: 'var(--hs-muted)' }}>
                {completionPct}% complete · {Math.max(0, 100 - completionPct)}% left to unlock jobs
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button onClick={() => nav('/profile')} className="px-5 py-2.5 rounded-xl text-xs font-extrabold hs-btn-accent shadow-sm">
                Complete My Profile →
              </button>
              <button onClick={() => nav('/resumes')} className="px-5 py-2.5 rounded-xl text-xs font-bold border bg-white hover:bg-slate-50" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}>
                Upload Resume
              </button>
            </div>
          </div>
        ) : children}
      </main>

      <AppFooter
        portalLabel="Candidate Studio · Free"
        variant="full"
        columns={[
          {
            heading: 'Explore',
            links: [
              { label: 'Home Hub', to: '/' },
              isTabOn('jobs') && { label: 'Explore Jobs', to: '/jobs' },
              isTabOn('recommended') && { label: 'Recommended For You', to: '/recommended' },
              isTabOn('saved') && { label: 'Saved Jobs', to: '/saved' },
            ].filter(Boolean) as any[],
          },
          {
            heading: 'Career Tools',
            links: [
              isTabOn('profile') && { label: 'My Profile', to: '/profile' },
              isTabOn('resumes') && { label: 'Resume Manager', to: '/resumes' },
              isTabOn('applications') && { label: 'My Applications', to: '/applications' },
              isTabOn('resources') && { label: 'Career Hub', to: '/resources' },
            ].filter(Boolean) as any[],
          },
          {
            heading: 'Account',
            links: [
              isTabOn('interviews') && { label: 'Interviews', to: '/interviews' },
              isTabOn('assessments') && { label: 'Assessments', to: '/assessments' },
              { label: 'Notifications', to: '/notifications' },
              isTabOn('settings') && { label: 'Privacy & MFA', to: '/settings' },
            ].filter(Boolean) as any[],
          },
        ]}
      />

      {/* Mobile App-Style Floating Bottom Navigation Dock (DexignZone JobBoard Mobile pattern) */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t rounded-t-2xl shadow-[0_-8px_28px_rgba(15,23,42,0.08)] backdrop-blur-xl px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-around gap-1 no-print"
        style={{ backgroundColor: 'color-mix(in srgb, var(--hs-surface-solid) 96%, transparent)', borderColor: 'var(--hs-border)' }}
      >
        {mobileTabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.to === '/'}
            className="flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded-xl text-[10px] font-bold truncate transition"
            style={({ isActive }) => ({ color: isActive ? 'var(--hs-saffron)' : 'var(--hs-muted)' })}
          >
            {({ isActive }) => (
              <>
                <span
                  className="w-9 h-7 rounded-full flex items-center justify-center transition"
                  style={isActive ? { backgroundColor: 'var(--hs-saffron-soft)', color: 'var(--hs-saffron)' } : {}}
                >
                  {t.icon}
                </span>
                <span className="truncate max-w-full leading-none">{t.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <CandidateThemeDrawer open={themeOpen} onClose={() => setThemeOpen(false)} />
    </div>
  );
};
