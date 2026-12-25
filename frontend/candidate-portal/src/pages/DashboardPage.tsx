import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, ArrowUpRight, Bookmark, Briefcase, Calendar, CheckCircle2,
  ChevronRight, ClipboardCheck, Compass, FileText, LayoutGrid, Minus,
  Rows3, Sparkles, SquareStack, User,
} from 'lucide-react';
import {
  api, API_BASE, Button, CompanyLogo, RadialGauge, SkeletonCard,
  formatSalary, useAuth, useTheme,
} from '@hiresphere/shared-ui';

type DashViewMode = 'bento' | 'compact' | 'tiles' | 'split';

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

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { skinMeta } = useTheme();
  const nav = useNavigate();
  const [viewMode, setViewMode] = useState<DashViewMode>(() => {
    const saved = localStorage.getItem('hs_cand_dash_view') as DashViewMode;
    return ['bento', 'compact', 'tiles', 'split'].includes(saved) ? saved : 'bento';
  });

  const switchView = (m: DashViewMode) => {
    setViewMode(m);
    localStorage.setItem('hs_cand_dash_view', m);
  };

  const dashQ = useQuery({ queryKey: ['cand-dash'], queryFn: () => api.get('/candidates/dashboard') });
  const recQ = useQuery({ queryKey: ['cand-rec'], queryFn: () => api.get('/jobs/recommended') });
  const profQ = useQuery({ queryKey: ['cand-profile'], queryFn: () => api.get('/candidates/profile') });

  const d = dashQ.data?.data;
  const recs: any[] = recQ.data?.data || [];
  const profile = profQ.data?.data;

  const firstName = (user?.full_name || 'Candidate').split(' ')[0];
  const avatarSrc = resolveAsset(user?.avatar_url || profile?.avatar_url);
  const completionPct: number = d?.completion_percentage ?? 0;
  const resumeScore: number = d?.resume_score ?? 0;
  const upcomingInterviews: any[] = d?.upcoming_interviews || [];

  const totalApps = d?.total_applications ?? 0;
  const funnelMax = Math.max(1, totalApps);
  const funnelRows = [
    { label: 'Applied', count: totalApps, color: skinMeta.chartPalette[4] || '#334155' },
    { label: 'In Review', count: d?.under_review ?? 0, color: skinMeta.primary },
    { label: 'Shortlisted', count: d?.shortlisted ?? 0, color: skinMeta.secondary },
    { label: 'Offers', count: d?.offers ?? 0, color: skinMeta.ai },
  ];

  const stats = [
    {
      idx: '01',
      label: 'Applications',
      value: String(d?.total_applications ?? 0),
      note: `${d?.under_review ?? 0} in review`,
      icon: <Briefcase className="w-4 h-4" />,
      color: skinMeta.primary,
      tint: 'rgba(13, 148, 136, 0.10)',
      to: '/applications',
    },
    {
      idx: '02',
      label: 'Shortlisted',
      value: String(d?.shortlisted ?? 0),
      note: `${d?.offers ?? 0} offer(s)`,
      icon: <CheckCircle2 className="w-4 h-4" />,
      color: 'var(--hs-saffron)',
      tint: 'var(--hs-saffron-soft)',
      to: '/applications',
    },
    {
      idx: '03',
      label: 'Saved Roles',
      value: String(d?.saved_jobs ?? 0),
      note: `${d?.active_alerts ?? 0} alert(s)`,
      icon: <Bookmark className="w-4 h-4" />,
      color: 'var(--hs-jade)',
      tint: 'var(--hs-jade-soft)',
      to: '/saved',
    },
    {
      idx: '04',
      label: 'Resume Score',
      value: `${resumeScore}%`,
      note: `${d?.pending_assessments ?? 0} test(s) due`,
      icon: <FileText className="w-4 h-4" />,
      color: skinMeta.ai,
      tint: 'rgba(99, 102, 241, 0.12)',
      to: '/resumes',
    },
  ];

  const quickLinks = [
    { label: 'Recommended', sub: 'Matched to your skills', count: recs.length, to: '/recommended', icon: <Sparkles className="w-4 h-4" /> },
    { label: 'Assessments', sub: 'Pending skill tests', count: d?.pending_assessments ?? 0, to: '/assessments', icon: <ClipboardCheck className="w-4 h-4" /> },
    { label: 'Interviews', sub: 'Upcoming rounds', count: upcomingInterviews.length, to: '/interviews', icon: <Calendar className="w-4 h-4" /> },
    { label: 'Career Hub', sub: 'Reviews & referrals', count: null as number | null, to: '/resources', icon: <Compass className="w-4 h-4" /> },
  ];

  const viewSwitcher = (
    <div
      className="inline-flex items-center p-0.5 rounded-lg border shrink-0"
      style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
      role="tablist"
      aria-label="Dashboard view style"
    >
      {([
        { id: 'bento', label: 'Bento', icon: <LayoutGrid className="w-3 h-3" /> },
        { id: 'compact', label: 'Minimal', icon: <Minus className="w-3 h-3" /> },
        { id: 'tiles', label: 'Tiles', icon: <SquareStack className="w-3 h-3" /> },
        { id: 'split', label: 'Executive', icon: <Rows3 className="w-3 h-3" /> },
      ] as { id: DashViewMode; label: string; icon: React.ReactNode }[]).map((v) => {
        const active = viewMode === v.id;
        return (
          <button
            key={v.id}
            type="button"
            onClick={() => switchView(v.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition"
            style={
              active
                ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 2px rgba(0,0,0,0.08)' }
                : { color: 'var(--hs-muted)' }
            }
          >
            {v.icon}
            <span className="hidden sm:inline">{v.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Top Toolbar with Greeting & Instant View Switcher */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3 min-w-0">
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt={firstName}
              className="w-10 h-10 rounded-full object-cover border shrink-0"
              style={{ borderColor: 'var(--hs-border)' }}
            />
          ) : (
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0"
              style={{ background: `linear-gradient(135deg, ${skinMeta.primary}, ${skinMeta.ai})` }}
            >
              {(user?.full_name || 'C').slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight truncate" style={{ color: 'var(--hs-ink)' }}>
              {getGreeting()}, {firstName}
            </h1>
            <p className="text-[11.5px] truncate" style={{ color: 'var(--hs-muted)' }}>
              {profile?.current_designation || profile?.headline || 'Job Seeker'}
              {profile?.city ? ` · ${profile.city}` : ''}
              {' · '}
              {recs.length} matches
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {viewSwitcher}
          <button
            type="button"
            onClick={() => nav('/profile')}
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold border transition hover:opacity-80"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
          >
            <User className="w-3.5 h-3.5" /> Profile
          </button>
          <Button size="sm" variant="saffron" onClick={() => nav('/jobs')}>
            <Briefcase className="w-3.5 h-3.5" /> Browse Jobs
          </Button>
        </div>
      </header>

      {/* === 4 Distinct KPI / Summary View Designs === */}
      {dashQ.isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
      ) : viewMode === 'bento' ? (
        /* VIEW 1: Sleek Asymmetric Apple / Linear Bento */
        <section className="grid md:grid-cols-12 gap-3.5">
          {/* Featured dark/accent Resume Score tile */}
          <button
            type="button"
            onClick={() => nav('/resumes')}
            className="md:col-span-5 rounded-2xl p-5 text-left text-white relative overflow-hidden flex items-center justify-between gap-4 transition hover:shadow-lg group"
            style={{
              background: `linear-gradient(135deg, #0F172A 0%, ${skinMeta.primary} 135%)`,
            }}
          >
            <div className="space-y-1.5 relative z-10 min-w-0">
              <div className="text-[10.5px] font-bold uppercase tracking-widest text-white/65">
                Career Readiness
              </div>
              <div className="text-3xl font-extrabold font-mono-num tracking-tight">
                {resumeScore}<span className="text-base font-semibold text-white/70">/100</span>
              </div>
              <div className="text-xs text-white/80">
                Profile {completionPct}% complete · {d?.pending_assessments ?? 0} assessment(s) due
              </div>
              <div className="inline-flex items-center gap-1 text-[11px] font-bold text-white/95 pt-1 group-hover:underline">
                Open Resume Studio <ArrowRight className="w-3 h-3" />
              </div>
            </div>
            <div className="relative z-10 shrink-0">
              <RadialGauge value={resumeScore} size={76} stroke={7} color="#FFFFFF" label="Score" />
            </div>
          </button>

          {/* 3 Clean Stacked Hairline Stat Tiles */}
          <div className="md:col-span-7 grid sm:grid-cols-3 gap-3.5">
            {stats.slice(0, 3).map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => nav(s.to)}
                className="rounded-2xl border p-4 text-left flex flex-col justify-between gap-3 transition hover:border-[var(--hs-saffron)] hover:shadow-sm group"
                style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--hs-muted)' }}>{s.label}</span>
                  <span style={{ color: s.color }}>{s.icon}</span>
                </div>
                <div>
                  <div className="text-3xl font-extrabold font-mono-num tracking-tight leading-none" style={{ color: 'var(--hs-ink)' }}>
                    {s.value}
                  </div>
                  <div className="text-[11px] mt-1.5 flex items-center justify-between" style={{ color: 'var(--hs-muted)' }}>
                    <span>{s.note}</span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition" />
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : viewMode === 'compact' ? (
        /* VIEW 2: Ultra-Minimal Single Status Ribbon (Notion / GitHub style) */
        <section
          className="rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-4"
          style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
        >
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5">
            {stats.map((s, i) => (
              <React.Fragment key={s.label}>
                <button
                  type="button"
                  onClick={() => nav(s.to)}
                  className="inline-flex items-baseline gap-2 group hover:opacity-80 transition"
                >
                  <span className="font-mono-num text-xl font-extrabold" style={{ color: s.color }}>
                    {s.value}
                  </span>
                  <span className="text-xs font-semibold" style={{ color: 'var(--hs-ink)' }}>
                    {s.label}
                  </span>
                  <span className="text-[11px] hidden sm:inline" style={{ color: 'var(--hs-muted)' }}>
                    ({s.note})
                  </span>
                </button>
                {i < stats.length - 1 && (
                  <span className="hidden md:inline-block h-5 w-px" style={{ backgroundColor: 'var(--hs-border)' }} />
                )}
              </React.Fragment>
            ))}
          </div>
          <Link
            to="/resumes"
            className="text-xs font-semibold inline-flex items-center gap-1 hover:underline"
            style={{ color: 'var(--hs-saffron)' }}
          >
            Resume Studio <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </section>
      ) : viewMode === 'tiles' ? (
        /* VIEW 3: Architectural Numbered Soft-Wash Tiles */
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {stats.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => nav(s.to)}
              className="rounded-2xl border p-4 text-left flex flex-col justify-between gap-4 relative overflow-hidden transition hover:-translate-y-0.5 hover:shadow-md group"
              style={{
                background: `linear-gradient(155deg, var(--hs-surface-solid) 45%, ${s.tint} 100%)`,
                borderColor: 'var(--hs-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono-num text-[10px] font-bold tracking-widest" style={{ color: s.color }}>
                  {s.idx}
                </span>
                <span className="text-[11px] font-semibold" style={{ color: 'var(--hs-muted)' }}>
                  {s.note}
                </span>
              </div>
              <div>
                <div className="text-3xl font-extrabold font-mono-num tracking-tight leading-none" style={{ color: 'var(--hs-ink)' }}>
                  {s.value}
                </div>
                <div className="mt-2 pt-2 border-t flex items-center justify-between text-xs font-semibold" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}>
                  <span>{s.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" style={{ color: s.color }} />
                </div>
              </div>
            </button>
          ))}
        </section>
      ) : (
        /* VIEW 4: Executive Solid Dark Metric Band */
        <section
          className="rounded-2xl px-5 py-4 text-white grid grid-cols-2 lg:grid-cols-4 gap-4 divide-y lg:divide-y-0 lg:divide-x divide-white/15"
          style={{ background: `linear-gradient(120deg, #0F172A 0%, #1E293B 100%)` }}
        >
          {stats.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => nav(s.to)}
              className="text-left lg:px-4 first:lg:pl-0 last:lg:pr-0 pt-2 lg:pt-0 first:pt-0 hover:opacity-85 transition space-y-1"
            >
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-white/60 flex items-center gap-1.5">
                {s.icon}
                {s.label}
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-3xl font-extrabold font-mono-num tracking-tight">{s.value}</span>
                <span className="text-[11px] text-white/65">{s.note}</span>
              </div>
            </button>
          ))}
        </section>
      )}

      {/* Main Balanced Workspace Grid */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left Main Feed (8 cols) */}
        <div className="lg:col-span-8 space-y-5">
          <section
            className="rounded-2xl border overflow-hidden"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            <div
              className="px-5 py-3.5 border-b flex items-center justify-between gap-3"
              style={{ borderColor: 'var(--hs-border)' }}
            >
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold" style={{ color: 'var(--hs-ink)' }}>Recommended Roles</h2>
                <span
                  className="text-[10.5px] font-bold font-mono-num px-2 py-0.5 rounded-full"
                  style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}
                >
                  {recs.length}
                </span>
              </div>
              <Link
                to="/recommended"
                className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                style={{ color: 'var(--hs-saffron)' }}
              >
                See all <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {recQ.isLoading ? (
              <div className="p-5"><SkeletonCard rows={4} /></div>
            ) : recs.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
                No role matches yet. Add skills in your profile to unlock personalized matches.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {recs.slice(0, 5).map((job: any) => (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => nav(`/jobs?highlight=${job.id}`)}
                    className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 transition hover:bg-black/[0.02] group"
                    style={{ borderColor: 'var(--hs-border)' }}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <CompanyLogo
                        name={job.company_name}
                        logoUrl={resolveAsset(job.company_logo_url) || undefined}
                        color={job.company_brand_color}
                        size={40}
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[13.5px] font-bold truncate" style={{ color: 'var(--hs-ink)' }}>
                            {job.title}
                          </span>
                          {job.company_verified && (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--hs-jade)' }} />
                          )}
                        </div>
                        <div className="text-[11.5px] truncate" style={{ color: 'var(--hs-muted)' }}>
                          {job.company_name} · {job.city} · <span className="capitalize">{job.work_mode}</span>
                          {(job.salary_min || job.salary_max) && (
                            <> · <span className="font-semibold" style={{ color: 'var(--hs-ink)' }}>{formatSalary(job.salary_min, job.salary_max, job.currency)}</span></>
                          )}
                        </div>
                        {(job.skills || []).length > 0 && (
                          <div className="flex items-center gap-1 flex-wrap pt-0.5">
                            {job.skills.slice(0, 3).map((sk: string) => (
                              <span
                                key={sk}
                                className="text-[10px] font-medium px-1.5 py-0.5 rounded-md"
                                style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}
                              >
                                {sk}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className="text-[11px] font-bold font-mono-num px-2.5 py-1 rounded-full"
                        style={{ backgroundColor: 'var(--hs-jade-soft)', color: 'var(--hs-jade)' }}
                      >
                        {job.compatibility?.score ?? 0}% fit
                      </span>
                      <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" style={{ color: 'var(--hs-muted)' }} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section
            className="rounded-2xl border p-5 space-y-4"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold" style={{ color: 'var(--hs-ink)' }}>Application Progress</h2>
                <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Live breakdown across every hiring stage</p>
              </div>
              <Link to="/applications" className="text-xs font-semibold hover:underline" style={{ color: 'var(--hs-saffron)' }}>
                Track all →
              </Link>
            </div>
            <div className="space-y-3">
              {funnelRows.map((row) => {
                const pct = totalApps > 0 ? Math.round((row.count / funnelMax) * 100) : 0;
                return (
                  <div key={row.label} className="grid grid-cols-12 items-center gap-3 text-xs">
                    <span className="col-span-3 sm:col-span-2 font-medium truncate" style={{ color: 'var(--hs-muted)' }}>
                      {row.label}
                    </span>
                    <div className="col-span-7 sm:col-span-8 h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${row.count > 0 ? Math.max(8, pct) : 0}%`, backgroundColor: row.color }}
                      />
                    </div>
                    <span className="col-span-2 text-right font-mono-num font-bold" style={{ color: 'var(--hs-ink)' }}>
                      {row.count}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Neat Rail (4 cols) */}
        <div className="lg:col-span-4 space-y-5">
          <section
            className="rounded-2xl border overflow-hidden"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            <div className="px-4 py-3 border-b" style={{ borderColor: 'var(--hs-border)' }}>
              <h3 className="text-sm font-bold" style={{ color: 'var(--hs-ink)' }}>Quick Access</h3>
            </div>
            <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
              {quickLinks.map((q) => (
                <button
                  key={q.to}
                  type="button"
                  onClick={() => nav(q.to)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition hover:bg-black/[0.02] group"
                  style={{ borderColor: 'var(--hs-border)' }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-ink)' }}
                    >
                      {q.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate" style={{ color: 'var(--hs-ink)' }}>{q.label}</div>
                      <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{q.sub}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {q.count !== null && (
                      <span
                        className="font-mono-num text-[10.5px] font-bold px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-ink)' }}
                      >
                        {q.count}
                      </span>
                    )}
                    <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" style={{ color: 'var(--hs-muted)' }} />
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section
            className="rounded-2xl border p-4 space-y-3"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold" style={{ color: 'var(--hs-ink)' }}>Upcoming Interviews</h3>
              <Link to="/interviews" className="text-[11px] font-semibold hover:underline" style={{ color: 'var(--hs-saffron)' }}>
                View all
              </Link>
            </div>
            {upcomingInterviews.length === 0 ? (
              <p className="text-xs py-1" style={{ color: 'var(--hs-muted)' }}>
                No interviews scheduled yet.
              </p>
            ) : (
              <div className="space-y-2">
                {upcomingInterviews.slice(0, 3).map((iv: any) => (
                  <div
                    key={iv.id}
                    className="p-2.5 rounded-xl border space-y-0.5"
                    style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}
                  >
                    <div className="text-xs font-bold truncate" style={{ color: 'var(--hs-ink)' }}>{iv.title}</div>
                    <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>
                      {iv.company_name} · {new Date(iv.scheduled_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    </div>
                    {iv.meeting_link && (
                      <a
                        href={iv.meeting_link}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[10.5px] font-semibold inline-flex items-center gap-1 hover:underline pt-0.5"
                        style={{ color: 'var(--hs-saffron)' }}
                      >
                        Join meeting <ArrowUpRight className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}

            {(d?.recommended_skills || []).length > 0 && (
              <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-[11px] font-semibold" style={{ color: 'var(--hs-muted)' }}>
                  Trending Skills to Add
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {d.recommended_skills.slice(0, 6).map((sk: string) => (
                    <Link
                      key={sk}
                      to="/profile"
                      className="text-[10.5px] font-medium px-2 py-0.5 rounded-full border hover:border-[var(--hs-saffron)] transition"
                      style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                    >
                      + {sk}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
