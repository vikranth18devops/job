import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, ArrowUpRight, Bookmark, Briefcase, Calendar, CheckCircle2,
  ChevronDown, ChevronUp, ClipboardCheck, Compass, Copy, FileText, Flame, History, Lock, MapPin, ShieldCheck,
  Sparkles, TrendingUp, UserCheck, Zap,
} from 'lucide-react';
import {
  api, API_BASE, Badge, CompanyLogo, RadialGauge, SkeletonCard,
  formatSalary, useAuth, useToast,
} from '@hiresphere/shared-ui';
import { MarketplaceExplorerSections } from '../components/MarketplaceExplorerSections';

function resolveAsset(url?: string | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  if (url.startsWith('/api/')) return `${API_BASE.replace(/\/api\/v1\/?$/, '')}${url}`;
  return url;
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Job Seeker Home Hub — Executive Split Cockpit Layout.
 * Sticky Left Profile & Workspace Identity Column (3 cols) paired with
 * Right Live Career Cockpit (9 cols), followed by Marketplace Explorer below.
 */
export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const nav = useNavigate();
  const [showHistory, setShowHistory] = useState(false);

  const dashQ = useQuery({ queryKey: ['cand-dash'], queryFn: () => api.get('/candidates/dashboard') });
  const recQ = useQuery({ queryKey: ['cand-rec'], queryFn: () => api.get('/jobs/recommended') });
  const profQ = useQuery({ queryKey: ['cand-profile'], queryFn: () => api.get('/candidates/profile') });
  const lifecycleQ = useQuery({ queryKey: ['cand-lifecycle-me'], queryFn: () => api.get('/employers/lifecycle/candidate/me') });

  const d = dashQ.data?.data;
  const recs: any[] = recQ.data?.data || [];
  const profile = profQ.data?.data;
  const hasOfferOrOnboarding = Boolean(lifecycleQ.data?.data?.has_offer_or_onboarding);
  const onboardingReqs: any[] = lifecycleQ.data?.data?.onboarding_requests || [];
  const lifecycleReqs: any[] = lifecycleQ.data?.data?.requests || [];

  const firstName = (user?.full_name || 'Candidate').split(' ')[0];
  const avatarSrc = resolveAsset(user?.avatar_url || profile?.avatar_url);
  const panId: string | null = d?.pan_id || profile?.pan_id || user?.pan_id || null;
  const completionPct: number = d?.completion_percentage ?? 0;
  const resumeScore: number = d?.resume_score ?? 0;
  const upcomingInterviews: any[] = d?.upcoming_interviews || [];

  // Strict desired-skillset matching for Top Matched Roles
  const userSkills: string[] = (Array.isArray(profile?.skills) ? profile.skills : [])
    .map((s: any) => (typeof s === 'string' ? s : (s?.name || s?.skill_name || '')).trim().toLowerCase())
    .filter(Boolean);

  const matchedRecs = userSkills.length === 0
    ? []
    : recs.filter((job: any) => {
        const compatMatched = job?.compatibility?.matched_skills;
        return Array.isArray(compatMatched) && compatMatched.length > 0;
      });
  const matchedJobIds = matchedRecs.map((j: any) => j.id);
  const totalApps = d?.total_applications ?? 0;
  const funnelMax = Math.max(1, totalApps);

  const funnelRows = [
    { label: 'Applied', count: totalApps, color: '#0F172A', bg: '#F1F5F9' },
    { label: 'In Review', count: d?.under_review ?? 0, color: '#2563EB', bg: '#EFF6FF' },
    { label: 'Shortlisted', count: d?.shortlisted ?? 0, color: '#EA580C', bg: '#FFF7ED' },
    { label: 'Offers', count: d?.offers ?? 0, color: '#059669', bg: '#ECFDF5' },
  ];

  const kpis = [
    { label: 'Applications', value: d?.total_applications ?? 0, sub: `${d?.under_review ?? 0} in review`, icon: <Briefcase className="w-4 h-4" />, color: '#1D4ED8', bg: '#EFF6FF', border: '#BFDBFE', to: '/applications' },
    { label: 'Shortlisted', value: d?.shortlisted ?? 0, sub: `${d?.offers ?? 0} offer(s)`, icon: <Flame className="w-4 h-4" />, color: '#C2410C', bg: '#FFF7ED', border: '#FED7AA', to: '/applications' },
    { label: 'Saved Roles', value: d?.saved_jobs ?? 0, sub: `${d?.active_alerts ?? 0} alert(s)`, icon: <Bookmark className="w-4 h-4" />, color: '#047857', bg: '#ECFDF5', border: '#A7F3D0', to: '/saved' },
    { label: 'Resume Score', value: `${resumeScore}%`, sub: `${d?.pending_assessments ?? 0} test(s) due`, icon: <Sparkles className="w-4 h-4" />, color: '#6D28D9', bg: '#F5F3FF', border: '#DDD6FE', to: '/resumes' },
  ];

  const sideLinks = [
    { label: 'Recommended', count: recs.length, to: '/recommended', icon: <Zap className="w-3.5 h-3.5" />, color: '#4F46E5', bg: '#EEF2FF' },
    { label: 'Assessments', count: d?.pending_assessments ?? 0, to: '/assessments', icon: <ClipboardCheck className="w-3.5 h-3.5" />, color: '#EA580C', bg: '#FFF7ED' },
    { label: 'Interviews', count: upcomingInterviews.length, to: '/interviews', icon: <Calendar className="w-3.5 h-3.5" />, color: '#059669', bg: '#ECFDF5' },
    ...(hasOfferOrOnboarding
      ? [{ label: 'Onboarding & Docs', count: onboardingReqs.length, to: '/onboarding', icon: <UserCheck className="w-3.5 h-3.5" />, color: '#0284C7', bg: '#F0F9FF' }]
      : []),
    { label: 'Career Hub', count: null as number | null, to: '/resources', icon: <Compass className="w-3.5 h-3.5" />, color: '#334155', bg: '#F1F5F9' },
  ];

  return (
    <div className="space-y-6 sm:space-y-8 w-full min-w-0">
      {/* ── Split Cockpit: Sticky Left Profile Rail (3 cols) + Right Command Center (9 cols) ── */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start min-w-0">
        {/* LEFT STICKY PROFILE CARD */}
        <aside className="lg:col-span-3 lg:sticky lg:top-[124px] min-w-0 w-full">
          <div className="rounded-3xl border bg-white shadow-md overflow-hidden" style={{ borderColor: 'var(--hs-border)' }}>
            {/* Top Geometric Accent Banner */}
            <div
              className="h-24 relative"
              style={{ background: 'linear-gradient(135deg, #0F172A 0%, #1E40AF 58%, #0EA5E9 100%)' }}
            >
              <div className="absolute inset-0 opacity-15" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '12px 12px' }} />
              <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-400/25 border border-emerald-300/40 text-emerald-50 backdrop-blur-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" /> Active
              </span>
            </div>

            {/* Avatar overlapping banner */}
            <div className="px-5 pb-5 -mt-10 relative">
              <div className="flex flex-col items-center text-center">
                <div className="relative">
                  {avatarSrc ? (
                    <img src={avatarSrc} alt={firstName} className="w-20 h-20 rounded-2xl object-cover border-4 border-white shadow-lg" />
                  ) : (
                    <div className="w-20 h-20 rounded-2xl border-4 border-white shadow-lg bg-gradient-to-br from-indigo-600 to-sky-500 text-white font-extrabold text-2xl flex items-center justify-center">
                      {(user?.full_name || 'C').slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center shadow">
                    <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                  </span>
                </div>

                <h2 className="text-base font-extrabold mt-3 leading-tight" style={{ color: '#0F172A' }}>
                  {user?.full_name || 'Candidate'}
                </h2>
                <p className="text-[11px] mt-1 line-clamp-2" style={{ color: 'var(--hs-muted)' }}>
                  {profile?.current_designation || profile?.headline || 'Job Seeker'}
                </p>
                {profile?.city && (
                  <div className="text-[10.5px] font-semibold inline-flex items-center gap-1 mt-1 text-slate-500">
                    <MapPin className="w-3 h-3" /> {profile.city}
                  </div>
                )}

                {panId && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(panId);
                      toast(`Platform PAN ID ${panId} copied!`, 'success');
                    }}
                    title="Your unique HireSphere Platform Candidate PAN ID (click to copy)"
                    className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[10.5px] font-extrabold font-mono-num tracking-wide transition"
                  >
                    <ShieldCheck className="w-3 h-3 shrink-0" />
                    <span className="text-[9px] uppercase font-sans font-bold text-indigo-500">PAN</span>
                    <span>{panId}</span>
                    <Copy className="w-2.5 h-2.5 opacity-65 shrink-0" />
                  </button>
                )}

                {/* Compact Dual Strength Indicator */}
                <div className="w-full mt-4 p-3 rounded-2xl bg-slate-50 border flex items-center justify-between gap-3" style={{ borderColor: 'var(--hs-border)' }}>
                  <RadialGauge value={completionPct} size={58} stroke={6} color="#2563EB" label="" />
                  <div className="text-left flex-1 min-w-0 space-y-1">
                    <div className="text-[11px] font-extrabold text-slate-900">Profile Strength</div>
                    <div className="text-[10.5px] font-mono-num text-slate-600">Resume: <strong>{resumeScore}/100</strong></div>
                    <div className="text-[9.5px] font-bold text-emerald-700 inline-flex items-center gap-0.5">
                      <ShieldCheck className="w-3 h-3" /> 15-min Visibility SLA
                    </div>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="grid grid-cols-2 gap-2 w-full mt-3">
                  <button
                    type="button"
                    onClick={() => nav('/profile')}
                    className="px-3 py-2 rounded-xl text-[11px] font-extrabold bg-slate-900 hover:bg-slate-800 text-white transition"
                  >
                    Edit Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => nav('/resumes')}
                    className="px-3 py-2 rounded-xl text-[11px] font-bold border hover:bg-slate-50 transition inline-flex items-center justify-center gap-1"
                    style={{ borderColor: 'var(--hs-border)', color: '#0F172A' }}
                  >
                    <FileText className="w-3 h-3" /> Resumes
                  </button>
                </div>
              </div>

              {/* Compact Quick Launcher */}
              <div className="mt-4 pt-4 border-t space-y-1.5" style={{ borderColor: 'var(--hs-border)' }}>
                {sideLinks.map((sl) => (
                  <button
                    key={sl.to}
                    type="button"
                    onClick={() => nav(sl.to)}
                    className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-bold hover:bg-slate-100/80 transition group"
                    style={{ color: '#0F172A' }}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-transform group-hover:scale-105" style={{ backgroundColor: sl.bg, color: sl.color }}>
                        {sl.icon}
                      </span>
                      <span className="truncate">{sl.label}</span>
                    </span>
                    {sl.count !== null && (
                      <span className="font-mono-num text-[10px] font-extrabold px-2 py-0.5 rounded-full" style={{ backgroundColor: sl.bg, color: sl.color }}>
                        {sl.count}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* RIGHT COMMAND COCKPIT */}
        <div className="lg:col-span-9 space-y-4 sm:space-y-5 min-w-0 w-full">
          {/* Top Greeting Bar */}
          <div
            className="rounded-3xl border bg-white px-4 sm:px-6 py-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0"
            style={{ borderColor: 'var(--hs-border)' }}
          >
            <div className="min-w-0">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-blue-700">
                Career Cockpit · Free Forever
              </div>
              <h1 className="text-xl sm:text-2xl xl:text-3xl font-extrabold tracking-tight" style={{ color: '#0F172A' }}>
                {getGreeting()}, {firstName}
              </h1>
              <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--hs-muted)' }}>
                You have <strong className="text-slate-900">{recs.length}</strong> matched role(s), <strong className="text-slate-900">{upcomingInterviews.length}</strong> upcoming interview(s), and <strong className="text-slate-900">{lifecycleReqs.length}</strong> active Request ID(s).
              </p>
            </div>
            <button
              type="button"
              onClick={() => document.getElementById('dash-listings')?.scrollIntoView({ behavior: 'smooth' })}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-2xl text-xs font-extrabold text-white shadow-md hover:scale-[1.02] transition shrink-0"
              style={{ background: 'linear-gradient(135deg, #F97316, #EA580C)' }}
            >
              <Briefcase className="w-4 h-4" /> Explore Roles <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* View Application History Tab (expands/collapses the 4 KPI summary cards) */}
          <div className="rounded-3xl border bg-white shadow-sm overflow-hidden" style={{ borderColor: 'var(--hs-border)' }}>
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="w-full px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-slate-50/80 transition"
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0">
                  <History className="w-4 h-4" />
                </span>
                <span className="font-extrabold text-sm text-slate-900">View Application History</span>
                <span className="hidden sm:inline text-[11px] font-semibold text-slate-500">
                  · {d?.total_applications ?? 0} Apps · {d?.shortlisted ?? 0} Shortlisted · {d?.saved_jobs ?? 0} Saved · {resumeScore}% Score
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 shrink-0">
                {showHistory ? 'Hide Summary' : 'Open Summary'}
                {showHistory ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </span>
            </button>

            {showHistory && (
              <div className="px-5 pb-5 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                {dashQ.isLoading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5"><SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                    {kpis.map((k) => (
                      <button
                        key={k.label}
                        type="button"
                        onClick={() => nav(k.to)}
                        className="rounded-2xl border p-4 text-left transition-all hover:-translate-y-1 hover:shadow-lg group"
                        style={{ backgroundColor: k.bg, borderColor: k.border }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="w-9 h-9 rounded-xl bg-white shadow-sm flex items-center justify-center transition-transform group-hover:scale-110" style={{ color: k.color }}>
                            {k.icon}
                          </span>
                          <ArrowUpRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition" style={{ color: k.color }} />
                        </div>
                        <div className="mt-3 text-2xl font-extrabold font-mono-num" style={{ color: '#0F172A' }}>{k.value}</div>
                        <div className="text-xs font-extrabold" style={{ color: '#0F172A' }}>{k.label}</div>
                        <div className="text-[10.5px] font-semibold mt-0.5" style={{ color: k.color }}>{k.sub}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Dual Analytical Row: Application Progress (5) + Request IDs & Onboarding (7) */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch min-w-0">
            {/* Application Progress */}
            <section className="md:col-span-5 rounded-3xl border bg-white p-4 sm:p-5 shadow-sm space-y-4 min-w-0" style={{ borderColor: 'var(--hs-border)' }}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-orange-600" />
                  <h2 className="text-sm font-extrabold" style={{ color: '#0F172A' }}>Application Progress</h2>
                </div>
                <Link to="/applications" className="text-[11px] font-bold text-orange-600 hover:underline">View all →</Link>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {funnelRows.map((row) => {
                  const pct = totalApps > 0 ? Math.round((row.count / funnelMax) * 100) : 0;
                  return (
                    <div key={row.label} className="rounded-2xl p-3 space-y-1.5" style={{ backgroundColor: row.bg }}>
                      <div className="text-[10.5px] font-bold text-slate-600">{row.label}</div>
                      <div className="flex items-baseline justify-between">
                        <span className="text-2xl font-extrabold font-mono-num" style={{ color: '#0F172A' }}>{row.count}</span>
                        <span className="text-[10px] font-bold font-mono-num" style={{ color: row.color }}>{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/90 overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${row.count > 0 ? Math.max(10, pct) : 0}%`, backgroundColor: row.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Request IDs, Onboarding & Interviews */}
            <section className="md:col-span-7 rounded-3xl border bg-white p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-4 min-w-0" style={{ borderColor: 'var(--hs-border)' }}>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-indigo-600" />
                    <h2 className="text-sm font-extrabold" style={{ color: '#0F172A' }}>
                      {hasOfferOrOnboarding ? 'Offers, Employee ID & BGV' : 'Active Applications & Request IDs'}
                    </h2>
                  </div>
                  <Link to={hasOfferOrOnboarding ? '/onboarding' : '/applications'} className="text-[11px] font-bold text-indigo-700 hover:underline">
                    {hasOfferOrOnboarding ? 'Open Onboarding →' : 'View Applications →'}
                  </Link>
                </div>

                {(hasOfferOrOnboarding ? onboardingReqs : lifecycleReqs).length === 0 ? (
                  <div className="p-4 rounded-2xl border border-dashed text-xs text-slate-500" style={{ borderColor: 'var(--hs-border)' }}>
                    No active Recruitment Request IDs yet. Apply to roles below — offers, Employee ID, and onboarding documents appear automatically once an offer is released.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {(hasOfferOrOnboarding ? onboardingReqs : lifecycleReqs).slice(0, 2).map((lr) => (
                      <button
                        key={lr.id}
                        type="button"
                        onClick={() => nav(hasOfferOrOnboarding ? '/onboarding' : '/applications')}
                        className="w-full text-left p-3 sm:p-3.5 rounded-2xl border bg-gradient-to-r from-slate-50 to-indigo-50/40 hover:border-indigo-400 hover:shadow-sm transition flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3 min-w-0"
                        style={{ borderColor: '#E2E8F0' }}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono-num text-[11px] font-extrabold text-indigo-800">{lr.recruitment_request_id}</span>
                            {hasOfferOrOnboarding && lr.employee_id && <Badge tone="jade">{lr.employee_id}</Badge>}
                            {hasOfferOrOnboarding && lr.documents_locked && <Badge tone="indigo"><Lock className="w-2.5 h-2.5" /> Locked</Badge>}
                          </div>
                          <div className="text-xs font-extrabold truncate text-slate-900">{lr.job_title} · <span className="font-semibold text-slate-500">{lr.company_name}</span></div>
                        </div>
                        <Badge tone={lr.status === 'Offer Confirmed' ? 'jade' : 'saffron'}>{lr.status}</Badge>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Next interview / Trending Skills strip */}
              <div className="pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2" style={{ borderColor: 'var(--hs-border)' }}>
                {upcomingInterviews[0] ? (
                  <div className="text-[11px] font-semibold text-slate-700 inline-flex items-center gap-2 truncate">
                    <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">Next: <strong>{upcomingInterviews[0].title}</strong> ({new Date(upcomingInterviews[0].scheduled_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })})</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Add skills:</span>
                    {(d?.recommended_skills || []).slice(0, 3).map((sk: string) => (
                      <Link key={sk} to="/profile" className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 hover:bg-orange-100">
                        + {sk}
                      </Link>
                    ))}
                  </div>
                )}
                <Link to="/interviews" className="text-[11px] font-bold text-emerald-700 hover:underline shrink-0">Interviews →</Link>
              </div>
            </section>
          </div>

          {/* 3-Column Top Role Matches Showcase (Locked until Profile is 100% Complete) */}
          {!dashQ.isLoading && completionPct < 100 ? (
            <section className="rounded-3xl border-2 border-dashed border-amber-300 bg-amber-50/60 p-6 sm:p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center bg-amber-100 text-amber-700">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-extrabold text-slate-900">Jobs Locked — Complete Your Profile to 100%</h2>
                <p className="text-xs text-slate-600 max-w-md mx-auto">
                  Reach <strong>100% profile completion</strong> to unlock matched jobs, live openings, and one-click apply.
                </p>
              </div>
              <div className="w-full max-w-sm mx-auto space-y-1.5">
                <div className="h-2.5 rounded-full bg-white border border-amber-200 overflow-hidden">
                  <div className="h-full rounded-full bg-amber-500 transition-all duration-500" style={{ width: `${Math.max(4, completionPct)}%` }} />
                </div>
                <div className="text-[11px] font-bold font-mono-num text-amber-800">
                  {completionPct}% complete · {Math.max(0, 100 - completionPct)}% remaining
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => nav('/profile')}
                  className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold transition shadow-sm"
                >
                  Complete My Profile →
                </button>
                <button
                  type="button"
                  onClick={() => nav('/resumes')}
                  className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-amber-300 text-slate-800 text-xs font-bold transition"
                >
                  Upload Resume
                </button>
              </div>
            </section>
          ) : (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                <h2 className="text-base font-extrabold" style={{ color: '#0F172A' }}>Top Matched Roles ({matchedRecs.length})</h2>
              </div>
              {matchedRecs.length > 0 && (
                <Link to="/recommended" className="text-xs font-bold text-indigo-700 hover:underline inline-flex items-center gap-1">
                  View all matches <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
            {recQ.isLoading ? (
              <div className="hs-mobile-snap-row no-scrollbar"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
            ) : matchedRecs.length === 0 ? (
              <div className="rounded-2xl border border-dashed bg-slate-50/80 p-6 sm:p-8 text-center space-y-2.5" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-sm font-extrabold text-slate-900">No results found for your desired skillset</div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {userSkills.length > 0
                    ? `We currently don't have open roles matching: ${userSkills.slice(0, 6).join(', ')}. Check Open Opportunities below for other tech stacks.`
                    : 'Add your desired skills in your profile to see matching roles here.'}
                </p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <Link to="/profile" className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition">
                    Update Desired Skills
                  </Link>
                </div>
              </div>
            ) : (
              <div className="hs-mobile-snap-row no-scrollbar">
                {matchedRecs.slice(0, 3).map((job: any) => (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => nav(`/jobs?highlight=${job.id}`)}
                    className="group rounded-2xl border bg-white overflow-hidden text-left shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl flex flex-col justify-between"
                    style={{ borderColor: 'var(--hs-border)' }}
                  >
                    <div className="h-1.5 w-full" style={{ backgroundColor: job.company_brand_color || '#2563EB' }} />
                    <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <CompanyLogo name={job.company_name} logoUrl={resolveAsset(job.company_logo_url) || undefined} color={job.company_brand_color} size={42} />
                          <span className="font-mono-num text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            {job.compatibility?.score ?? 0}% fit
                          </span>
                        </div>
                        <div>
                          <h3 className="font-extrabold text-sm leading-snug line-clamp-1 group-hover:text-blue-700 transition" style={{ color: '#0F172A' }}>{job.title}</h3>
                          <div className="text-[11px] flex items-center gap-1 mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                            <span className="font-semibold text-slate-700 truncate">{job.company_name}</span>
                            {job.company_verified && <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />}
                          </div>
                          <div className="text-[10.5px] mt-1 inline-flex items-center gap-1 text-slate-500">
                            <MapPin className="w-3 h-3" /> {job.city} · <span className="capitalize">{job.work_mode}</span>
                          </div>
                        </div>
                      </div>
                      <div className="pt-2.5 border-t flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
                        <span className="text-xs font-extrabold font-mono-num text-slate-900">
                          {(job.salary_min || job.salary_max) ? formatSalary(job.salary_min, job.salary_max, job.currency) : 'Competitive'}
                        </span>
                        <span className="text-[11px] font-extrabold text-orange-600 inline-flex items-center gap-0.5">
                          Apply <ArrowUpRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
          )}
        </div>
      </section>

      {/* ── Marketplace Explorer Sections directly below Application Progress grid (only when Profile is 100%) ── */}
      {(dashQ.isLoading || completionPct >= 100) && (
        <MarketplaceExplorerSections excludeJobIds={matchedJobIds} />
      )}
    </div>
  );
};
