import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight, ArrowUpRight, Briefcase, Building2, Calendar, CheckCircle2, ChevronLeft, ChevronRight,
  Database, Filter, Layers, LayoutGrid, List, Lock, MapPin, RotateCcw,
  Search, ShieldCheck, Sparkles, Star, Table2, Users, Zap,
} from 'lucide-react';
import { BookDemoModal } from '../components/BookDemoModal';
import {
  api, AppFooter, Badge, Button, Card, CompanyLogo, HireSphereLogo, Input, Modal,
  SocialAuthButtons, TechStackLogo, setSession, useAuth, useTheme, useToast,
} from '@hiresphere/shared-ui';

type StackCat = 'All' | 'Frontend' | 'Backend' | 'Cloud & DevOps' | 'Data & AI' | 'Design & QA';

function classifyStack(name: string): Exclude<StackCat, 'All'> {
  const k = (name || '').toLowerCase();
  if (/react|typescript|javascript|tailwind|next|vue|angular/.test(k)) return 'Frontend';
  if (/kubernetes|docker|aws|azure|terraform|cloud|git/.test(k)) return 'Cloud & DevOps';
  if (/machine learning|llm|rag|sql|postgres|mongo|data/.test(k)) return 'Data & AI';
  if (/figma|design|product|playwright|pytest|qa/.test(k)) return 'Design & QA';
  return 'Backend';
}

const STACK_CAT_STYLE: Record<Exclude<StackCat, 'All'>, { bg: string; color: string }> = {
  Frontend: { bg: '#EFF6FF', color: '#2563EB' },
  Backend: { bg: '#ECFDF5', color: '#059669' },
  'Cloud & DevOps': { bg: '#F0F9FF', color: '#0284C7' },
  'Data & AI': { bg: '#F5F3FF', color: '#7C3AED' },
  'Design & QA': { bg: '#FFF1F2', color: '#E11D48' },
};

/**
 * Candidate Marketplace — Modern Bento Editorial & Split-Rail Explorer UI.
 * Distinct asymmetric hero with live preview cards + Spotlight Tech Stack matrix +
 * Left sticky facet filter rail paired with multi-view paginated job feed.
 */
function fmtActiveAgo(iso?: string | null): string {
  if (!iso) return 'Active';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Active';
  const diffMs = Date.now() - dt.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return mins <= 1 ? 'Active · Just now' : `Active · ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Active · ${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Active · 1 day ago';
  if (days < 7) return `Active · ${days} days ago`;
  const weeks = Math.floor(days / 7);
  if (weeks === 1) return 'Active · 1 week ago';
  if (days < 30) return `Active · ${weeks} weeks ago`;
  const months = Math.floor(days / 30);
  return months === 1 ? 'Active · 1 month ago' : `Active · ${months} months ago`;
}

export const PublicJobsPage: React.FC = () => {
  const [searchQ, setSearchQ] = useState('');
  const [selectedStack, setSelectedStack] = useState<string>('');
  const [stackCat, setStackCat] = useState<StackCat>('All');
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [showAllStacks, setShowAllStacks] = useState(false);
  const [selectedCompany, setSelectedCompany] = useState<string>('');
  const [workMode, setWorkMode] = useState<string>('');
  const [listView, setListView] = useState<'cards' | 'rows' | 'table'>('cards');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(6);

  const [gatedJob, setGatedJob] = useState<any>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);

  const { login, refreshUser } = useAuth();
  const { skinMeta } = useTheme();
  const { toast } = useToast();
  const nav = useNavigate();
  const qc = useQueryClient();

  const catalogQ = useQuery({
    queryKey: ['public-catalog'],
    queryFn: () => api.get('/jobs/public-catalog'),
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'hs_mock_data_changed' || e.key === 'hs_candidate_tabs_changed') {
        qc.invalidateQueries({ queryKey: ['public-catalog'] });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [qc]);

  const cat = catalogQ.data?.data;
  const pubTabs = cat?.marketplace_tabs?.public || { explore_jobs: true, tech_stacks: true, companies: true };
  const showExplore = pubTabs.explore_jobs !== false;
  const showStacks = pubTabs.tech_stacks !== false;
  const showCompanies = pubTabs.companies !== false;
  const allJobs: any[] = cat?.jobs || [];
  const stacks: any[] = cat?.by_tech_stack || [];
  const companies: any[] = cat?.by_company || [];

  const visibleStacks = stacks.filter((st) => stackCat === 'All' || classifyStack(st.tech) === stackCat);
  const displayedStacks = showAllStacks ? visibleStacks : visibleStacks.slice(0, 12);
  const totalOpenRoles = Math.max(1, cat?.total_jobs || 1);
  const heroPreviewJobs = allJobs.slice(0, 3);

  const filtered = allJobs.filter((j) => {
    const ql = searchQ.trim().toLowerCase();
    if (
      ql &&
      !(
        j.title.toLowerCase().includes(ql) ||
        j.company_name.toLowerCase().includes(ql) ||
        j.city.toLowerCase().includes(ql) ||
        (j.skills || []).some((s: string) => s.toLowerCase().includes(ql))
      )
    ) return false;
    if (selectedStack && !(j.skills || []).includes(selectedStack)) return false;
    if (selectedCompany && j.company_id !== selectedCompany) return false;
    if (workMode && j.work_mode !== workMode) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pagedJobs = filtered.slice(startIdx, startIdx + pageSize);

  const hasFilters = !!(selectedStack || selectedCompany || workMode || searchQ);
  const clearAll = () => {
    setSelectedStack('');
    setSelectedCompany('');
    setWorkMode('');
    setSearchQ('');
    setPage(1);
  };

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

  const handleOpenJob = (job: any) => {
    setGatedJob(job);
    setAuthMode('login');
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (authMode === 'login') {
        await login(email, password);
        toast('Signed in! Opening full job details...', 'success');
      } else {
        const res = await api.post('/auth/register/candidate', {
          full_name: fullName, email, password, accept_terms: true, accept_privacy: true,
        });
        setSession(res.data.access_token, res.data.refresh_token, res.data.user);
        await refreshUser();
        toast('Free job seeker account created!', 'success');
      }
      const target = gatedJob?.id ? `/jobs?highlight=${gatedJob.id}` : '/jobs';
      setGatedJob(null);
      nav(target);
    } catch (err: any) {
      toast(err.message || 'Authentication failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const activeCompanyObj = companies.find((c) => c.company_id === selectedCompany);

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--hs-canvas)', color: 'var(--hs-ink)' }}>
      {/* Floating Glass Pill Header */}
      <header className="sticky top-0 z-30 px-3 sm:px-6 pt-3 pb-2">
        <div
          className="max-w-7xl mx-auto h-16 px-4 sm:px-5 rounded-full border backdrop-blur-xl flex items-center justify-between gap-3 shadow-sm"
          style={{ backgroundColor: 'color-mix(in srgb, var(--hs-surface-solid) 88%, transparent)', borderColor: 'var(--hs-border)' }}
        >
          <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="shrink-0">
            <HireSphereLogo size={30} subtitle="Marketplace" />
          </button>

          <nav className="hidden md:flex items-center gap-1 p-1 rounded-full border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            {[
              showExplore && { label: 'Explore Jobs', id: 'listings' },
              showStacks && { label: 'Tech Stacks', id: 'stacks' },
              showCompanies && { label: 'Companies', id: 'companies' },
            ].filter(Boolean).map((item: any) => (
              <button
                key={item.id}
                onClick={() => scrollTo(item.id)}
                className="px-4 py-1.5 rounded-full text-xs font-semibold transition hover:bg-white/80 dark:hover:bg-white/10"
                style={{ color: 'var(--hs-ink)' }}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowDemoModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 shadow-sm hover:opacity-95 transition"
            >
              <Calendar className="w-3.5 h-3.5" />
              Book Demo · ATS, Payroll &amp; HRMS
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={() => nav('/login')}>Sign In</Button>
            <Button
              variant="saffron"
              size="sm"
              onClick={() => { setGatedJob({ title: 'Unlock All Job Details', is_generic: true }); setAuthMode('register'); }}
            >
              Join Free
            </Button>
          </div>
        </div>
      </header>

      {/* Asymmetric Split Editorial Hero + Live Bento Preview */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-8 pb-10">
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          {/* Left Editorial Column */}
          <div className="lg:col-span-7 space-y-6">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border"
                style={{ backgroundColor: 'var(--hs-jade-soft)', borderColor: 'var(--hs-border)', color: 'var(--hs-jade)' }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> 100% Free for Job Seekers
              </span>
              {cat && (
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border"
                  style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
                >
                  <Database className="w-3 h-3" style={{ color: cat.mock_data_enabled ? 'var(--hs-jade)' : 'var(--hs-muted)' }} />
                  {cat.mock_data_enabled ? 'Demo Dataset On' : 'Live Data Only'}
                </span>
              )}
            </div>

            <div className="space-y-3">
              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.06]">
                Find Your Next{' '}
                <span
                  className="bg-clip-text text-transparent"
                  style={{ backgroundImage: `linear-gradient(125deg, ${skinMeta.primary}, ${skinMeta.ai})` }}
                >
                  Breakthrough
                </span>{' '}
                Role Faster.
              </h1>
              <p className="text-sm sm:text-base max-w-xl leading-relaxed" style={{ color: 'var(--hs-muted)' }}>
                Explore verified openings directly by tech stack and licensed employer. Preview freely — sign in free to unlock compensation bands, full descriptions, and one-click apply.
              </p>
            </div>

            {/* Floating Command Search Capsule */}
            <div
              className="rounded-2xl border p-2 shadow-lg grid sm:grid-cols-12 gap-2 items-center"
              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
            >
              <div className="sm:col-span-5 relative flex items-center">
                <Search className="w-4 h-4 absolute left-3.5" style={{ color: 'var(--hs-muted)' }} />
                <input
                  value={searchQ}
                  onChange={(e) => { setSearchQ(e.target.value); setPage(1); }}
                  placeholder="Role, skill, city, or company..."
                  className="w-full pl-10 pr-3 py-2.5 text-sm rounded-xl bg-transparent outline-none"
                  style={{ color: 'var(--hs-ink)' }}
                />
              </div>
              <div className="sm:col-span-4 sm:border-l px-2" style={{ borderColor: 'var(--hs-border)' }}>
                <select
                  value={selectedStack}
                  onChange={(e) => { setSelectedStack(e.target.value); setPage(1); }}
                  className="w-full py-2.5 text-xs font-semibold outline-none bg-transparent"
                  style={{ color: 'var(--hs-ink)' }}
                >
                  <option value="">All Tech Stacks</option>
                  {stacks.map((s) => <option key={s.tech} value={s.tech}>{s.tech} ({s.count})</option>)}
                </select>
              </div>
              <div className="sm:col-span-3">
                <Button variant="saffron" className="w-full h-full min-h-[42px]" onClick={() => scrollTo('listings')}>
                  Search <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Quick Interactive Filter Pills */}
            {stacks.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="font-semibold inline-flex items-center gap-1" style={{ color: 'var(--hs-muted)' }}>
                  <Zap className="w-3.5 h-3.5" style={{ color: 'var(--hs-saffron)' }} /> Trending:
                </span>
                {stacks.slice(0, 5).map((st) => {
                  const active = selectedStack === st.tech;
                  return (
                    <button
                      key={st.tech}
                      onClick={() => { setSelectedStack(active ? '' : st.tech); setPage(1); scrollTo('listings'); }}
                      className="px-3 py-1 rounded-full font-semibold border transition hover:scale-[1.03]"
                      style={
                        active
                          ? { backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)', borderColor: 'transparent' }
                          : { backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }
                      }
                    >
                      {st.tech}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Live Marketplace Bento Showcase */}
          <div className="lg:col-span-5 space-y-3">
            {/* 2x2 Real Live Telemetry Tiles */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { icon: <Briefcase className="w-4 h-4" />, v: cat?.total_jobs ?? 0, l: 'Live Openings', tone: skinMeta.primary },
                { icon: <Building2 className="w-4 h-4" />, v: companies.length, l: 'Hiring Companies', tone: skinMeta.secondary },
                { icon: <Layers className="w-4 h-4" />, v: stacks.length, l: 'Tech Ecosystems', tone: skinMeta.ai },
                { icon: <Users className="w-4 h-4" />, v: '₹0', l: 'Always Free', tone: '#059669' },
              ].map((m) => (
                <div
                  key={m.l}
                  className="rounded-2xl border p-4 flex items-center gap-3 shadow-sm"
                  style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                >
                  <span
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: m.tone }}
                  >
                    {m.icon}
                  </span>
                  <div>
                    <div className="text-xl font-extrabold font-mono-num leading-none">{m.v}</div>
                    <div className="text-[11px] mt-1 font-medium" style={{ color: 'var(--hs-muted)' }}>{m.l}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Live Peeking Spotlight Jobs Card Stack */}
            <div
              className="rounded-2xl border p-4 space-y-2.5 shadow-sm"
              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
            >
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--hs-saffron)' }} /> Live Spotlight Roles
                </span>
                <span className="font-mono-num">{allJobs.length} total</span>
              </div>
              {heroPreviewJobs.length === 0 ? (
                <div className="py-6 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
                  No live jobs yet. Enable mock data or onboard a company to populate roles.
                </div>
              ) : (
                <div className="space-y-2">
                  {heroPreviewJobs.map((j) => (
                    <button
                      key={j.id}
                      onClick={() => handleOpenJob(j)}
                      className="w-full text-left p-3 rounded-xl border flex items-center gap-3 transition hover:border-[var(--hs-saffron)] hover:translate-x-0.5"
                      style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
                    >
                      <CompanyLogo name={j.company_name} logoUrl={j.company_logo_url} color={j.company_brand_color} size={38} />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs truncate">{j.title}</div>
                        <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>
                          {j.company_name} · {j.city} · <span className="capitalize">{j.work_mode}</span>
                        </div>
                      </div>
                      <Lock className="w-3.5 h-3.5 shrink-0 opacity-60" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-16">
        {/* Tech Stacks Explorer: Sleek Balanced Compact Ecosystem Strip */}
        {!showExplore && !showStacks && !showCompanies && (
          <Card className="p-12 text-center space-y-2">
            <h2 className="text-xl font-extrabold">Marketplace Sections Temporarily Paused</h2>
            <p className="text-sm" style={{ color: 'var(--hs-muted)' }}>
              The administrator has temporarily hidden all public marketplace tabs. Please check back shortly or sign in.
            </p>
          </Card>
        )}

        {showStacks && (
        <section id="stacks" className="rounded-3xl border p-6 sm:p-7 space-y-5 shadow-sm" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--hs-saffron)' }}>
                  Browse by Ecosystem
                </span>
                <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>
                  {stacks.length} Stacks Live
                </span>
              </div>
              <h2 className="text-2xl font-extrabold">Popular Tech Stacks</h2>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(['All', 'Frontend', 'Backend', 'Cloud & DevOps', 'Data & AI', 'Design & QA'] as StackCat[]).map((catName) => {
                const count = catName === 'All' ? stacks.length : stacks.filter((s) => classifyStack(s.tech) === catName).length;
                if (catName !== 'All' && count === 0) return null;
                const active = stackCat === catName;
                return (
                  <button
                    key={catName}
                    onClick={() => { setStackCat(catName); setShowAllStacks(false); }}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold border transition"
                    style={
                      active
                        ? { backgroundColor: 'var(--hs-ink)', color: 'var(--hs-surface-solid)', borderColor: 'transparent' }
                        : { backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }
                    }
                  >
                    {catName} <span className="opacity-70 font-mono-num ml-0.5">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {visibleStacks.length === 0 ? (
            <div className="p-8 text-center text-sm rounded-2xl border border-dashed" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)' }}>
              No active tech stacks yet.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {displayedStacks.map((st, idx) => {
                  const active = selectedStack === st.tech;
                  const meta = classifyStack(st.tech);
                  const palette = STACK_CAT_STYLE[meta];
                  const pct = Math.min(100, Math.round((st.count / totalOpenRoles) * 100));
                  return (
                    <button
                      key={st.tech}
                      onClick={() => { setSelectedStack(active ? '' : st.tech); setPage(1); scrollTo('listings'); }}
                      className="group relative rounded-2xl border p-3.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-md flex items-center gap-3.5 overflow-hidden"
                      style={{
                        backgroundColor: active ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-alt)',
                        borderColor: active ? 'var(--hs-saffron)' : 'var(--hs-border)',
                        borderWidth: active ? 2 : 1,
                      }}
                    >
                      <span
                        className="absolute left-0 top-0 bottom-0 w-1 transition-all group-hover:w-1.5"
                        style={{ backgroundColor: active ? 'var(--hs-saffron)' : palette.color }}
                      />
                      <TechStackLogo name={st.tech} size={42} />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-bold text-sm truncate" style={{ color: 'var(--hs-ink)' }}>
                            {st.tech}
                          </span>
                          <span
                            className="text-[10.5px] font-bold font-mono-num px-2 py-0.5 rounded-full shrink-0"
                            style={
                              idx === 0 && stackCat === 'All'
                                ? { backgroundColor: palette.color, color: '#FFFFFF' }
                                : { backgroundColor: palette.bg, color: palette.color }
                            }
                          >
                            {idx === 0 && stackCat === 'All' ? `#1 · ${st.count}` : `${st.count}`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>
                          <span className="font-semibold" style={{ color: palette.color }}>{meta}</span>
                          <span className="font-mono-num">{pct}% demand</span>
                        </div>
                        <div className="h-1 rounded-full overflow-hidden bg-black/5">
                          <div className="h-full rounded-full transition-all duration-300" style={{ width: `${Math.max(10, pct)}%`, backgroundColor: palette.color }} />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {visibleStacks.length > 12 && (
                <div className="flex justify-center pt-1">
                  <button
                    onClick={() => setShowAllStacks((v) => !v)}
                    className="px-4 py-1.5 rounded-full text-xs font-semibold border transition hover:opacity-80"
                    style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                  >
                    {showAllStacks ? 'Show Top 12 Stacks' : `View All ${visibleStacks.length} Tech Stacks`}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
        )}

        {/* Main Split-Rail Marketplace: Sticky Left Facet Filters + Right Paginated Feed */}
        {showExplore && (
        <section id="listings" className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left Sticky Facet Filter Rail */}
          <aside className="lg:col-span-3 lg:sticky lg:top-24 space-y-4">
            <Card className="p-5 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm inline-flex items-center gap-2">
                  <Filter className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} /> Refine Jobs
                </h3>
                {hasFilters && (
                  <button
                    onClick={clearAll}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold hover:underline"
                    style={{ color: 'var(--hs-saffron)' }}
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                )}
              </div>

              {/* Work Mode */}
              <div className="space-y-2">
                <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Work Mode</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: '', label: 'Any Mode' },
                    { id: 'remote', label: 'Remote' },
                    { id: 'hybrid', label: 'Hybrid' },
                    { id: 'office', label: 'On-Site' },
                  ].map((m) => {
                    const active = workMode === m.id;
                    return (
                      <button
                        key={m.id || 'any'}
                        onClick={() => { setWorkMode(m.id); setPage(1); }}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition"
                        style={
                          active
                            ? { backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)', borderColor: 'transparent' }
                            : { backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }
                        }
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Companies Facet */}
              <div className="space-y-2 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
                  Companies ({companies.length})
                </div>
                <div className="space-y-1 max-h-60 overflow-y-auto pr-1">
                  {companies.map((c) => {
                    const active = selectedCompany === c.company_id;
                    return (
                      <button
                        key={c.company_id}
                        onClick={() => { setSelectedCompany(active ? '' : c.company_id); setPage(1); }}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs transition"
                        style={{
                          backgroundColor: active ? 'var(--hs-saffron-soft)' : 'transparent',
                          color: 'var(--hs-ink)',
                        }}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <CompanyLogo name={c.company_name} logoUrl={c.logo_url} color={c.brand_color} size={24} />
                          <span className="truncate font-semibold">{c.company_name}</span>
                        </span>
                        <span className="font-mono-num text-[11px] opacity-65 shrink-0">{c.open_roles}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Top Tech Stack Filter Chips */}
              <div className="space-y-2 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Tech Stack</div>
                <div className="flex flex-wrap gap-1.5">
                  {stacks.slice(0, 12).map((st) => {
                    const active = selectedStack === st.tech;
                    return (
                      <button
                        key={st.tech}
                        onClick={() => { setSelectedStack(active ? '' : st.tech); setPage(1); }}
                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold border transition"
                        style={
                          active
                            ? { backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)', borderColor: 'transparent' }
                            : { backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }
                        }
                      >
                        {st.tech}
                      </button>
                    );
                  })}
                </div>
              </div>
            </Card>
          </aside>

          {/* Right Feed & Multi-View Toolbar */}
          <div className="lg:col-span-9 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-extrabold">Open Opportunities ({filtered.length})</h2>
                <p className="text-xs mt-0.5 flex items-center gap-1 flex-wrap" style={{ color: 'var(--hs-muted)' }}>
                  <Lock className="w-3 h-3" /> Showing {filtered.length === 0 ? 0 : startIdx + 1}–{Math.min(startIdx + pageSize, filtered.length)} of {filtered.length} · Sign in free to view salary &amp; full details
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex rounded-full p-1 border" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
                  {([
                    { id: 'cards', icon: <LayoutGrid className="w-3.5 h-3.5" />, label: 'Cards' },
                    { id: 'rows', icon: <List className="w-3.5 h-3.5" />, label: 'Rows' },
                    { id: 'table', icon: <Table2 className="w-3.5 h-3.5" />, label: 'Table' },
                  ] as const).map((vm) => (
                    <button
                      key={vm.id}
                      onClick={() => setListView(vm.id)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold transition"
                      style={listView === vm.id ? { backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)' } : { color: 'var(--hs-muted)' }}
                    >
                      {vm.icon} {vm.label}
                    </button>
                  ))}
                </div>
                <select
                  value={pageSize}
                  onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
                  className="px-3 py-1.5 text-xs font-semibold rounded-full border"
                  style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                >
                  {[4, 6, 8, 12].map((n) => <option key={n} value={n}>{n} / page</option>)}
                </select>
              </div>
            </div>

            {hasFilters && (
              <div className="flex items-center gap-2 flex-wrap text-xs">
                {searchQ && <Badge tone="indigo">Search: &ldquo;{searchQ}&rdquo;</Badge>}
                {selectedStack && <Badge tone="saffron">Stack: {selectedStack}</Badge>}
                {activeCompanyObj && <Badge tone="jade">Company: {activeCompanyObj.company_name}</Badge>}
                {workMode && <Badge tone="orchid">Mode: {workMode}</Badge>}
                <button onClick={clearAll} className="font-semibold underline ml-1" style={{ color: 'var(--hs-saffron)' }}>Clear all</button>
              </div>
            )}

            {pagedJobs.length === 0 ? (
              <Card className="p-12 text-center space-y-2">
                <div className="font-bold text-sm">No openings match your filters</div>
                <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
                  Try clearing filters or selecting another tech stack.
                </p>
                {hasFilters && <Button size="sm" variant="saffron" onClick={clearAll}>Reset Filters</Button>}
              </Card>
            ) : listView === 'cards' ? (
              <div className="grid sm:grid-cols-2 gap-4">
                {pagedJobs.map((j) => (
                  <button
                    key={j.id}
                    onClick={() => handleOpenJob(j)}
                    className="group text-left rounded-2xl border overflow-hidden flex flex-col justify-between transition hover:-translate-y-0.5 hover:shadow-lg"
                    style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                  >
                    <div className="h-1.5 w-full" style={{ backgroundColor: j.company_brand_color || 'var(--hs-saffron)' }} />
                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <CompanyLogo name={j.company_name} logoUrl={j.company_logo_url} color={j.company_brand_color} size={46} />
                          <div className="flex gap-1 flex-wrap justify-end">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              {fmtActiveAgo(j.published_at || j.created_at)}
                            </span>
                            {j.is_featured && <Badge tone="saffron">Featured</Badge>}
                            {j.is_urgent && <Badge tone="rose">Urgent</Badge>}
                          </div>
                        </div>
                        <div>
                          <h3 className="font-extrabold text-base leading-snug group-hover:text-[var(--hs-saffron)] transition">{j.title}</h3>
                          <div className="text-xs mt-1 flex items-center gap-1.5 flex-wrap" style={{ color: 'var(--hs-muted)' }}>
                            <span className="font-semibold" style={{ color: 'var(--hs-ink)' }}>{j.company_name}</span>
                            {j.company_verified && <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--hs-jade)' }} />}
                          </div>
                          <div className="text-[11px] mt-1.5 flex items-center gap-2 flex-wrap" style={{ color: 'var(--hs-muted)' }}>
                            <span className="inline-flex items-center gap-0.5"><MapPin className="w-3 h-3" /> {j.city}</span>
                            <span className="capitalize">· {j.work_mode}</span>
                            {j.employment_type && (
                              <span className="capitalize font-semibold text-teal-700">· {String(j.employment_type).replace(/_/g, ' ')}</span>
                            )}
                            <span>· {j.min_experience}–{j.max_experience} yrs</span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(j.skills || []).slice(0, 4).map((sk: string) => <Badge key={sk} tone="indigo">{sk}</Badge>)}
                        </div>
                      </div>

                      <div className="pt-3 border-t flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
                        <span className="text-[11px] inline-flex items-center gap-1" style={{ color: 'var(--hs-muted)' }}>
                          <Lock className="w-3 h-3" /> Salary locked
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: 'var(--hs-saffron)' }}>
                          Unlock Details <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            ) : listView === 'table' ? (
              <Card className="overflow-x-auto p-0">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left border-b" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)' }}>
                      <th className="p-3.5">Role &amp; Company</th><th className="p-3.5">Status</th><th className="p-3.5">Type</th><th className="p-3.5">Tech Stack</th><th className="p-3.5">Location</th><th className="p-3.5">Exp</th><th className="p-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedJobs.map((j) => (
                      <tr key={j.id} className="border-b last:border-0 hover:bg-black/[0.02] cursor-pointer" style={{ borderColor: 'var(--hs-border)' }} onClick={() => handleOpenJob(j)}>
                        <td className="p-3.5">
                          <div className="flex items-center gap-2.5">
                            <CompanyLogo name={j.company_name} logoUrl={j.company_logo_url} color={j.company_brand_color} size={34} />
                            <div><div className="font-bold text-sm">{j.title}</div><div className="opacity-70">{j.company_name}</div></div>
                          </div>
                        </td>
                        <td className="p-3.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            {fmtActiveAgo(j.published_at || j.created_at)}
                          </span>
                        </td>
                        <td className="p-3.5 capitalize font-semibold whitespace-nowrap">{String(j.employment_type || 'full_time').replace(/_/g, ' ')}</td>
                        <td className="p-3.5"><div className="flex gap-1 flex-wrap">{(j.skills || []).slice(0, 3).map((sk: string) => <Badge key={sk}>{sk}</Badge>)}</div></td>
                        <td className="p-3.5">{j.city} · <span className="capitalize">{j.work_mode}</span></td>
                        <td className="p-3.5 font-mono-num">{j.min_experience}–{j.max_experience}y</td>
                        <td className="p-3.5 text-right"><Button size="sm" variant="saffron" onClick={(e) => { e.stopPropagation(); handleOpenJob(j); }}>Unlock</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            ) : (
              <div className="space-y-3">
                {pagedJobs.map((j) => (
                  <Card key={j.id} hover onClick={() => handleOpenJob(j)} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5">
                    <div className="flex items-start gap-4 min-w-0">
                      <CompanyLogo name={j.company_name} logoUrl={j.company_logo_url} color={j.company_brand_color} size={48} />
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-base">{j.title}</h3>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            {fmtActiveAgo(j.published_at || j.created_at)}
                          </span>
                          {j.is_featured && <Badge tone="saffron">Featured</Badge>}
                          {j.is_urgent && <Badge tone="rose">Urgent</Badge>}
                          <Badge tone="jade">{(j.employment_type || '').replace(/_/g, ' ')}</Badge>
                        </div>
                        <div className="text-xs flex items-center gap-2 flex-wrap" style={{ color: 'var(--hs-muted)' }}>
                          <span className="font-semibold" style={{ color: 'var(--hs-ink)' }}>{j.company_name}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5"><MapPin className="w-3 h-3" /> {j.city}</span>
                          <span>·</span>
                          <span className="capitalize">{j.work_mode}</span>
                          <span>·</span>
                          <span>{j.min_experience}–{j.max_experience} yrs</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {(j.skills || []).slice(0, 5).map((sk: string) => <Badge key={sk} tone="indigo">{sk}</Badge>)}
                        </div>
                      </div>
                    </div>
                    <Button size="sm" variant="saffron" onClick={(e) => { e.stopPropagation(); handleOpenJob(j); }}>
                      View Details <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Card>
                ))}
              </div>
            )}

            {/* Working Pill Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-1.5 pt-4 flex-wrap">
                <button
                  disabled={safePage <= 1}
                  onClick={() => { setPage(safePage - 1); scrollTo('listings'); }}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border text-xs font-semibold disabled:opacity-40"
                  style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                {Array.from({ length: totalPages }).map((_, i) => {
                  const p = i + 1;
                  const active = p === safePage;
                  return (
                    <button
                      key={p}
                      onClick={() => { setPage(p); scrollTo('listings'); }}
                      className="w-8 h-8 rounded-full text-xs font-bold border transition"
                      style={active ? { backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)', borderColor: 'transparent' } : { backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                    >
                      {p}
                    </button>
                  );
                })}
                <button
                  disabled={safePage >= totalPages}
                  onClick={() => { setPage(safePage + 1); scrollTo('listings'); }}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border text-xs font-semibold disabled:opacity-40"
                  style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </section>
        )}

        {/* Top Hiring Companies Showcase Band */}
        {showCompanies && (
        <section id="companies" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--hs-saffron)' }}>
                Verified &amp; Licensed
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold">Top Hiring Companies</h2>
            </div>
            <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Tap any company to filter its open roles</p>
          </div>
          {companies.length === 0 ? (
            <Card className="p-10 text-center text-sm" style={{ color: 'var(--hs-muted)' }}>No companies listed yet.</Card>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {companies.map((c) => {
                const active = selectedCompany === c.company_id;
                return (
                  <button
                    key={c.company_id}
                    onClick={() => { setSelectedCompany(active ? '' : c.company_id); setPage(1); scrollTo('listings'); }}
                    className="rounded-2xl border p-5 text-left flex flex-col justify-between gap-4 transition hover:-translate-y-0.5 hover:shadow-md"
                    style={{
                      backgroundColor: active ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-solid)',
                      borderColor: active ? 'var(--hs-saffron)' : 'var(--hs-border)',
                      borderTopWidth: 3,
                      borderTopColor: c.brand_color || 'var(--hs-saffron)',
                    }}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <CompanyLogo name={c.company_name} logoUrl={c.logo_url} color={c.brand_color} size={48} />
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate flex items-center gap-1.5">
                          {c.company_name}
                          {c.company_verified && <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--hs-jade)' }} />}
                        </div>
                        <div className="text-xs flex items-center gap-1 mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                          <span>{c.industry}</span> · <Star className="w-3 h-3 text-amber-500" /> {c.company_rating || 'New'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs font-semibold pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                      <Badge tone="saffron">{c.open_roles} open jobs</Badge>
                      <span className="inline-flex items-center gap-1" style={{ color: 'var(--hs-saffron)' }}>View roles <ArrowRight className="w-3.5 h-3.5" /></span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
        )}
      </main>

      <Modal open={!!gatedJob} title={gatedJob?.is_generic ? 'Create Your Free Job Seeker Account' : `Sign in to view "${gatedJob?.title}"`} onClose={() => setGatedJob(null)}>
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl text-xs flex items-start gap-2.5" style={{ backgroundColor: 'var(--hs-saffron-soft)', color: 'var(--hs-ink)' }}>
            <Lock className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--hs-saffron)' }} />
            <div><strong>Login required for full job details.</strong> Salary range, responsibilities, screening questions, and one-click apply unlock instantly after free sign-in.</div>
          </div>
          <div className="flex rounded-lg p-1" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
            {(['login', 'register'] as const).map((m) => (
              <button key={m} type="button" onClick={() => setAuthMode(m)} className="flex-1 py-2 text-xs font-semibold rounded-md" style={authMode === m ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}>
                {m === 'login' ? 'Sign In' : 'Register Free'}
              </button>
            ))}
          </div>
          <SocialAuthButtons
            mode={authMode}
            nextPath={gatedJob?.id ? `/jobs?highlight=${gatedJob.id}` : '/jobs'}
            onNotice={(m) => toast(m, 'info')}
          />

          <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
            <span className="h-px flex-1" style={{ backgroundColor: 'var(--hs-border)' }} />
            <span>or use email</span>
            <span className="h-px flex-1" style={{ backgroundColor: 'var(--hs-border)' }} />
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            {authMode === 'register' && <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />}
            <Input label="Email Address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Input label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <Button type="submit" variant="saffron" loading={busy} className="w-full">
              {authMode === 'login' ? 'Sign In & View Job Details' : 'Create Free Account & View Details'}
            </Button>
          </form>
          {authMode === 'login' && (
            <Button type="button" variant="outline" size="sm" className="w-full justify-between" onClick={() => { setEmail('candidate@hiresphere.in'); setPassword('HireSphere@2026!'); }}>
              <span>Demo Candidate: candidate@hiresphere.in</span>
              <span style={{ color: 'var(--hs-saffron)' }}>Fill</span>
            </Button>
          )}
        </div>
      </Modal>

      <BookDemoModal open={showDemoModal} onClose={() => setShowDemoModal(false)} />

      <AppFooter
        portalLabel="Job Marketplace"
        variant="full"
        columns={[
          {
            heading: 'Job Seekers',
            links: [
              showExplore && { label: 'Browse All Jobs', onClick: () => scrollTo('listings') },
              showStacks && { label: 'Popular Tech Stacks', onClick: () => scrollTo('stacks') },
              showCompanies && { label: 'Top Hiring Companies', onClick: () => scrollTo('companies') },
              { label: 'Register Free', onClick: () => { setGatedJob({ title: 'Unlock All Job Details', is_generic: true }); setAuthMode('register'); } },
            ].filter(Boolean) as any[],
          },
          {
            heading: 'Portals',
            links: [
              { label: 'Candidate Sign In', to: '/login' },
              { label: 'Employer ATS Portal', href: window.location.port === '5193' ? 'http://127.0.0.1:5194/' : '/employer/' },
              { label: 'Master Admin Console', href: window.location.port === '5193' ? 'http://127.0.0.1:5195/' : '/admin/' },
            ],
          },
          {
            heading: 'Trust & Legal',
            links: [
              { label: 'DPDP Privacy Notice', onClick: () => toast('HireSphere aligns with India DPDP consent, export & deletion rights.', 'info') },
              { label: 'Terms of Service', onClick: () => toast('Job seekers are always 100% free; employers require active licenses.', 'info') },
              { label: 'Fair AI Policy', onClick: () => toast('AI matching is strictly advisory; humans make all hiring decisions.', 'info') },
            ],
          },
        ]}
      />
    </div>
  );
};
