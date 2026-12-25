import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import {
  ArrowUpRight, Award, Briefcase, Building2, Calendar, CheckCircle2, Gift,
  Kanban, KeyRound, LayoutGrid, LayoutList, Minus, Plus, ShieldCheck,
  Sparkles, Target, TrendingUp, Users, UsersRound,
} from 'lucide-react';
import {
  api, Badge, Button, Card, CompanyLogo, QuickModuleCard, RadialGauge,
  SkeletonCard, StatCard, formatLabel, statusTone, useTheme,
} from '@hiresphere/shared-ui';

type DashView = 'command' | 'bento' | 'minimal' | 'executive';

const VIEW_KEY = 'hs_emp_dash_view';

const VIEW_MODES: { id: DashView; label: string; icon: React.ReactNode }[] = [
  { id: 'command', label: 'Command', icon: <Sparkles className="w-3.5 h-3.5" /> },
  { id: 'bento', label: 'Bento', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  { id: 'minimal', label: 'Minimal', icon: <Minus className="w-3.5 h-3.5" /> },
  { id: 'executive', label: 'Executive', icon: <LayoutList className="w-3.5 h-3.5" /> },
];

export const EmployerDashboardPage: React.FC = () => {
  const { skinMeta } = useTheme();
  const nav = useNavigate();
  const qc = useQueryClient();

  const [view, setView] = useState<DashView>(() => {
    const saved = localStorage.getItem(VIEW_KEY) as DashView | null;
    return saved && ['command', 'bento', 'minimal', 'executive'].includes(saved) ? saved : 'command';
  });

  const switchView = (next: DashView) => {
    setView(next);
    localStorage.setItem(VIEW_KEY, next);
  };

  const q = useQuery({
    queryKey: ['emp-dash'],
    queryFn: () => api.get('/employers/dashboard'),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'hs_mock_data_changed' || e.key === 'hs_company_profile_changed') {
        qc.invalidateQueries({ queryKey: ['emp-dash'] });
        qc.invalidateQueries({ queryKey: ['emp-comp'] });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [qc]);

  const d = q.data?.data;
  const comp = d?.company;
  const brand = comp?.brand_color || '#0D9488';

  const stageRows: any[] = d?.stage_breakdown || [];
  const sourceRows: any[] = d?.source_breakdown || [];
  const topJobs: any[] = d?.jobs_performance || [];
  const ents = d?.entitlements || {};
  const maxStage = Math.max(1, ...stageRows.map((s) => Number(s.count || 0)));
  const totalApps = Number(d?.total_applications || 0);
  const seatsLimit = ents.recruiter_seat_limit ?? -1;
  const empActive = Number(comp?.employees_active ?? comp?.employees_total ?? 0);
  const seatPct = seatsLimit > 0 ? Math.min(100, Math.round((empActive / seatsLimit) * 100)) : 28;
  const jobLimit = ents.job_posting_limit ?? -1;
  const activeJobs = Number(d?.total_active_jobs ?? 0);
  const jobPct = jobLimit > 0 ? Math.min(100, Math.round((activeJobs / jobLimit) * 100)) : 24;

  const viewSwitcher = (
    <div
      className="inline-flex items-center p-1 rounded-xl border gap-0.5 shrink-0"
      style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
    >
      {VIEW_MODES.map((m) => {
        const active = view === m.id;
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => switchView(m.id)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-bold transition whitespace-nowrap"
            style={
              active
                ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 3px rgba(15,23,42,0.12)' }
                : { color: 'var(--hs-muted)' }
            }
          >
            {m.icon}
            <span className="hidden sm:inline">{m.label}</span>
          </button>
        );
      })}
    </div>
  );

  // Synced Brand Header Strip (shared cleanly across views, tailored per layout)
  const brandHero = (compact = false) => (
    <section
      className="rounded-2xl border overflow-hidden relative"
      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
    >
      <div
        className={`relative z-0 ${compact ? 'min-h-[120px] p-5' : 'min-h-[164px] p-6'} flex flex-col lg:flex-row lg:items-center justify-between gap-5 text-white overflow-hidden`}
        style={
          comp?.cover_url
            ? undefined
            : {
                background: `radial-gradient(circle at 86% 18%, rgba(255,255,255,0.20), transparent 46%), linear-gradient(122deg, ${brand} 0%, #0F172A 82%)`,
              }
        }
      >
        {comp?.cover_url && (
          <>
            <img src={comp.cover_url} alt={comp.name} className="absolute inset-0 w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-r from-black/78 via-black/58 to-black/38" />
          </>
        )}

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
          <div className={`rounded-2xl border-2 border-white/40 bg-white shadow-lg overflow-hidden shrink-0 ${compact ? 'w-[54px] h-[54px]' : 'w-[64px] h-[64px]'} flex items-center justify-center`}>
            <CompanyLogo name={comp?.name || d?.company_name || 'Company'} logoUrl={comp?.logo_url} color={brand} size={compact ? 48 : 58} />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap text-[11px] font-bold uppercase tracking-wider text-white/85">
              <span>{comp?.industry || 'Employer Workspace'}</span>
              {comp?.city && <><span>·</span><span>{comp.city}</span></>}
              {comp?.company_code && (
                <span className="font-mono-num px-2 py-0.5 rounded bg-white/15 border border-white/25">{comp.company_code}</span>
              )}
              {d?.verification_status && (
                <span className="px-2 py-0.5 rounded bg-emerald-500/30 border border-emerald-300/40 text-emerald-50">
                  {formatLabel(d.verification_status)}
                </span>
              )}
            </div>
            <h1 className={`${compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'} font-extrabold tracking-tight truncate`}>
              {comp?.name || d?.company_name || 'Employer ATS'}
            </h1>
            {!compact && (
              <p className="text-xs sm:text-[13px] text-white/85 max-w-2xl">
                {comp?.tagline || 'Manage requisitions, track candidate velocity, and oversee team hiring.'}
              </p>
            )}
            <div className="flex items-center gap-3 flex-wrap text-[11.5px] text-white/90 pt-0.5">
              {typeof comp?.employees_total === 'number' && (
                <span className="font-semibold">
                  <Users className="w-3.5 h-3.5 inline mr-1" />
                  {comp.employees_total} employees ({comp.employees_active ?? comp.employees_total} active)
                </span>
              )}
              {comp?.owner_name && <span>· Owner: <strong>{comp.owner_name}</strong></span>}
              {comp?.member_title && <span>· Role: {comp.member_title}</span>}
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-3 flex-wrap shrink-0">
          <Button variant="saffron" size="sm" onClick={() => nav('/jobs/new')}>
            <Plus className="w-4 h-4" /> Post Job
          </Button>
          <button
            onClick={() => nav('/team')}
            className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white/15 hover:bg-white/25 border border-white/25 backdrop-blur-sm inline-flex items-center gap-1.5 transition"
          >
            <Building2 className="w-3.5 h-3.5" /> Team &amp; Depts
          </button>
          <Link
            to="/company"
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white/90 hover:text-white underline"
          >
            Profile →
          </Link>
        </div>
      </div>
    </section>
  );

  return (
    <div className="space-y-5">
      {/* Top Toolbar: Live Label + View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-bold uppercase tracking-wider text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>
            Employer Command · Real-Time DB Metrics
          </span>
        </div>
        {viewSwitcher}
      </div>

      {q.isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4"><SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
      ) : view === 'command' ? (
        /* ── VIEW 1: COMMAND STUDIO (NEW DEFAULT) ── */
        <>
          {brandHero(false)}

          {/* 4 Bold Accent KPI Tiles with inline micro-bars */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Active Requisitions', val: activeJobs, sub: `${d?.draft_jobs ?? 0} draft(s)`, pct: jobPct, color: '#2563EB', soft: 'rgba(37,99,235,0.10)', icon: <Briefcase className="w-4 h-4" />, to: '/jobs' },
              { label: 'Total Applicants', val: totalApps, sub: `${d?.shortlisted_candidates ?? 0} shortlisted`, pct: totalApps ? Math.min(100, Math.round(((d?.shortlisted_candidates ?? 0) / totalApps) * 100)) : 0, color: '#F97316', soft: 'rgba(249,115,22,0.12)', icon: <Users className="w-4 h-4" />, to: '/applications' },
              { label: 'Interviews Scheduled', val: d?.upcoming_interviews ?? 0, sub: `${d?.completed_interviews ?? 0} completed`, pct: Math.min(100, ((d?.upcoming_interviews ?? 0) + (d?.completed_interviews ?? 0)) * 20), color: '#7C3AED', soft: 'rgba(124,58,237,0.10)', icon: <Calendar className="w-4 h-4" />, to: '/pipeline' },
              { label: 'Offers & Hires', val: `${d?.offers_released ?? 0} / ${d?.candidates_hired ?? 0}`, sub: `${d?.hiring_conversion_pct ?? 0}% conversion`, pct: Math.min(100, Math.round(d?.hiring_conversion_pct ?? 0)), color: '#059669', soft: 'rgba(5,150,105,0.12)', icon: <Award className="w-4 h-4" />, to: '/offers' },
            ].map((k) => (
              <button
                key={k.label}
                type="button"
                onClick={() => nav(k.to)}
                className="text-left rounded-2xl border p-4 space-y-3 transition hover:shadow-md hover:-translate-y-0.5"
                style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: k.soft, color: k.color }}>
                    {k.icon}
                  </div>
                  <ArrowUpRight className="w-4 h-4 opacity-40" />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{k.label}</div>
                  <div className="text-2xl font-extrabold font-mono-num mt-0.5" style={{ color: 'var(--hs-ink)' }}>{k.val}</div>
                </div>
                <div className="space-y-1">
                  <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(6, k.pct)}%`, backgroundColor: k.color }} />
                  </div>
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--hs-muted)' }}>{k.sub}</div>
                </div>
              </button>
            ))}
          </div>

          <div className="grid lg:grid-cols-12 gap-5">
            {/* Left 7 Cols: Clean Funnel Progress Bars */}
            <Card className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-sm">Hiring Stage Velocity</h3>
                  <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Live candidate distribution across active ATS stages.</p>
                </div>
                <Link to="/pipeline" className="text-xs font-bold hover:underline" style={{ color: 'var(--hs-saffron)' }}>Open Kanban →</Link>
              </div>
              {stageRows.length === 0 ? (
                <div className="py-12 text-center text-xs rounded-xl border border-dashed" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                  No candidates in the pipeline yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {stageRows.map((s: any, i: number) => {
                    const pct = Math.round((Number(s.count || 0) / maxStage) * 100);
                    const color = skinMeta.chartPalette[i % skinMeta.chartPalette.length];
                    return (
                      <div key={s.stage} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold">{formatLabel(s.stage)}</span>
                          <span className="font-mono-num font-extrabold">{s.count}</span>
                        </div>
                        <div className="h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                          <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(4, pct)}%`, backgroundColor: color }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Right 5 Cols: Quick Actions & Plan Capacity */}
            <div className="lg:col-span-5 space-y-4">
              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-sm">Workspace Launchpad</h3>
                  <Badge tone="indigo">ATS</Badge>
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  {[
                    { label: 'Kanban Pipeline', desc: 'Move stages', icon: <Kanban className="w-4 h-4" />, to: '/pipeline', col: 'var(--hs-saffron)' },
                    { label: 'Departments & Team', desc: 'Roles & heads', icon: <Building2 className="w-4 h-4" />, to: '/team', col: 'var(--hs-jade)' },
                    { label: 'Talent CRM', desc: 'Candidate pools', icon: <UsersRound className="w-4 h-4" />, to: '/crm', col: 'var(--hs-orchid)' },
                    { label: 'Offer Letters', desc: `${d?.offers_released ?? 0} active`, icon: <Gift className="w-4 h-4" />, to: '/offers', col: '#2563EB' },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => nav(item.to)}
                      className="p-3 rounded-xl border text-left hover:shadow-sm transition space-y-1.5"
                      style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
                    >
                      <span style={{ color: item.col }}>{item.icon}</span>
                      <div className="font-bold leading-tight">{item.label}</div>
                      <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{item.desc}</div>
                    </button>
                  ))}
                </div>
              </Card>

              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-sm">License Utilization</h3>
                  <Badge tone="jade"><ShieldCheck className="w-3 h-3" /> {ents.plan_name || 'Active'}</Badge>
                </div>
                <div className="space-y-2.5 text-xs">
                  <div className="space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>Active Job Slots</span>
                      <span className="font-mono-num">{activeJobs} / {jobLimit === -1 ? '∞' : jobLimit}</span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                      <div className="h-full rounded-full" style={{ width: `${jobPct}%`, backgroundColor: 'var(--hs-saffron)' }} />
                    </div>
                  </div>
                  {ents.role_licenses ? (
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {(['company_owner', 'ta_director', 'recruiter'] as const).map((k) => {
                        const rl = ents.role_licenses[k];
                        if (!rl) return null;
                        return (
                          <div key={k} className="p-2 rounded-xl border text-center" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: rl.at_limit ? 'var(--hs-rose)' : 'var(--hs-border)' }}>
                            <div className="text-[9px] font-mono-num font-bold opacity-70">{rl.key_prefix}</div>
                            <div className="text-[10px] font-bold truncate">{rl.label.replace('Company ', '')}</div>
                            <div className="font-mono-num text-xs font-extrabold mt-0.5">
                              {rl.used_seats}/{rl.licensed_seats === -1 ? '∞' : rl.licensed_seats}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span>Recruiter Seats</span>
                        <span className="font-mono-num">{empActive} / {seatsLimit === -1 ? '∞' : seatsLimit}</span>
                      </div>
                      <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                        <div className="h-full rounded-full" style={{ width: `${seatPct}%`, backgroundColor: 'var(--hs-jade)' }} />
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex justify-between items-center pt-2 border-t text-[11px]" style={{ borderColor: 'var(--hs-border)' }}>
                  <span>Credits: <strong className="font-mono-num">{ents.total_credits ?? 0}</strong></span>
                  <Link to="/licenses" className="font-bold hover:underline" style={{ color: 'var(--hs-saffron)' }}>Manage Licenses →</Link>
                </div>
              </Card>
            </div>
          </div>

          {/* Job Performance Ledger */}
          <Card className="p-0 overflow-hidden">
            <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
              <h3 className="font-extrabold text-sm">Top Job Performance</h3>
              <Link to="/jobs" className="text-xs font-bold hover:underline" style={{ color: 'var(--hs-saffron)' }}>View All Jobs →</Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b uppercase text-[10.5px]" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                    <th className="px-5 py-2.5">Job Title</th>
                    <th className="px-5 py-2.5">Status</th>
                    <th className="px-5 py-2.5 text-right">Views</th>
                    <th className="px-5 py-2.5 text-right">Applicants</th>
                    <th className="px-5 py-2.5 text-right">Conv %</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                  {topJobs.map((j: any) => {
                    const conv = j.views > 0 ? ((j.applications / j.views) * 100).toFixed(1) : '0.0';
                    return (
                      <tr key={j.id} className="hover:bg-black/[0.02]">
                        <td className="px-5 py-3 font-bold text-sm">{j.title}</td>
                        <td className="px-5 py-3"><Badge tone={statusTone(j.status)}>{formatLabel(j.status)}</Badge></td>
                        <td className="px-5 py-3 text-right font-mono-num">{j.views}</td>
                        <td className="px-5 py-3 text-right font-mono-num font-bold">{j.applications}</td>
                        <td className="px-5 py-3 text-right font-mono-num font-bold" style={{ color: 'var(--hs-jade)' }}>{conv}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : view === 'bento' ? (
        /* ── VIEW 2: BENTO ANALYTICS (WITH RECHARTS) ── */
        <>
          {brandHero(false)}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Active Jobs" value={activeJobs} sub={`${d?.draft_jobs ?? 0} draft(s)`} icon={<Briefcase className="w-5 h-5" />} accent="indigo" />
            <StatCard label="Applications" value={totalApps} sub={`${d?.shortlisted_candidates ?? 0} shortlisted`} icon={<Users className="w-5 h-5" />} accent="saffron" />
            <StatCard label="Interviews" value={d?.upcoming_interviews ?? 0} sub={`${d?.completed_interviews ?? 0} completed`} icon={<Calendar className="w-5 h-5" />} accent="orchid" />
            <StatCard label="Offers / Hired" value={`${d?.offers_released ?? 0} / ${d?.candidates_hired ?? 0}`} sub={`${d?.hiring_conversion_pct ?? 0}% conversion`} icon={<Award className="w-5 h-5" />} accent="jade" />
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <QuickModuleCard title="ATS Pipeline" desc="Interactive Kanban hiring stages" icon={<Kanban className="w-5 h-5" />} tone="saffron" onClick={() => nav('/pipeline')} />
            <QuickModuleCard title="Team & Depts" desc="Departments, heads & roles" icon={<Building2 className="w-5 h-5" />} tone="jade" onClick={() => nav('/team')} />
            <QuickModuleCard title="Talent CRM" desc="Curated passive candidate pools" icon={<UsersRound className="w-5 h-5" />} tone="orchid" onClick={() => nav('/crm')} />
            <QuickModuleCard title="Licenses" desc="Company & recruiter seat keys" icon={<KeyRound className="w-5 h-5" />} tone="indigo" onClick={() => nav('/licenses')} />
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-7">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-sm">Pipeline Stage Distribution</h3>
                <Badge tone="saffron">Real-Time</Badge>
              </div>
              {stageRows.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-xs rounded-xl border border-dashed" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                  No candidates in pipeline yet.
                </div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stageRows}>
                      <XAxis dataKey="stage" tickFormatter={(v) => formatLabel(v).split(' ')[0]} tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                        {stageRows.map((_: any, i: number) => <Cell key={i} fill={skinMeta.chartPalette[i % skinMeta.chartPalette.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card className="lg:col-span-5">
              <h3 className="font-bold text-sm mb-3">Application Sources</h3>
              {sourceRows.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-xs rounded-xl border border-dashed" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                  No application sources yet.
                </div>
              ) : (
                <>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={sourceRows} dataKey="count" nameKey="source" cx="50%" cy="50%" innerRadius={48} outerRadius={78} paddingAngle={4}>
                          {sourceRows.map((_: any, i: number) => <Cell key={i} fill={skinMeta.chartPalette[i % skinMeta.chartPalette.length]} />)}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    {sourceRows.map((s: any, i: number) => (
                      <span key={s.source} className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: skinMeta.chartPalette[i % skinMeta.chartPalette.length] }} />
                        {formatLabel(s.source)}: {s.count}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </Card>
          </div>
        </>
      ) : view === 'minimal' ? (
        /* ── VIEW 3: MINIMAL LEDGER ── */
        <div className="space-y-4">
          <div
            className="rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <CompanyLogo name={comp?.name || 'CO'} logoUrl={comp?.logo_url} color={brand} size={48} />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-extrabold truncate">{comp?.name || d?.company_name}</h1>
                  {comp?.company_code && <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700">{comp.company_code}</span>}
                </div>
                <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>
                  {comp?.city} · {comp?.employees_total ?? 0} employees · Owner: {comp?.owner_name || '—'}
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => nav('/team')}>Team &amp; Depts</Button>
              <Button size="sm" variant="saffron" onClick={() => nav('/jobs/new')}><Plus className="w-3.5 h-3.5" /> New Job</Button>
            </div>
          </div>

          <div
            className="rounded-2xl border grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x overflow-hidden"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            {[
              { label: 'Active Jobs', val: activeJobs, meta: `${d?.draft_jobs ?? 0} draft` },
              { label: 'Applicants', val: totalApps, meta: `${d?.shortlisted_candidates ?? 0} shortlisted` },
              { label: 'Interviews', val: d?.upcoming_interviews ?? 0, meta: `${d?.completed_interviews ?? 0} done` },
              { label: 'Conversion', val: `${d?.hiring_conversion_pct ?? 0}%`, meta: `${d?.candidates_hired ?? 0} hired` },
            ].map((m) => (
              <div key={m.label} className="p-5 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{m.label}</div>
                <div className="text-3xl font-extrabold font-mono-num">{m.val}</div>
                <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{m.meta}</div>
              </div>
            ))}
          </div>

          <Card className="p-0 overflow-hidden">
            <div className="px-5 py-3 border-b text-xs font-extrabold uppercase tracking-wider flex justify-between" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
              <span>Requisitions Snapshot</span>
              <Link to="/jobs" className="normal-case" style={{ color: 'var(--hs-saffron)' }}>Manage →</Link>
            </div>
            <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
              {topJobs.map((j: any) => (
                <div key={j.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs hover:bg-black/[0.02]">
                  <div className="font-bold text-sm truncate">{j.title}</div>
                  <div className="flex items-center gap-4 shrink-0">
                    <Badge tone={statusTone(j.status)}>{formatLabel(j.status)}</Badge>
                    <span className="font-mono-num">{j.views} views</span>
                    <span className="font-mono-num font-bold">{j.applications} apps</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : (
        /* ── VIEW 4: EXECUTIVE SCORECARD ── */
        <>
          {brandHero(true)}
          <div className="grid lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-4 flex flex-col items-center justify-center text-center gap-3 p-6">
              <div className="text-[11px] font-extrabold uppercase tracking-widest" style={{ color: 'var(--hs-muted)' }}>Overall Hiring Conversion</div>
              <RadialGauge value={Math.min(100, Math.round(d?.hiring_conversion_pct ?? 0))} size={136} stroke={11} label="Convert" color={brand} />
              <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>
                <strong style={{ color: 'var(--hs-ink)' }}>{d?.candidates_hired ?? 0}</strong> hired out of <strong style={{ color: 'var(--hs-ink)' }}>{totalApps}</strong> total applicant(s).
              </div>
              <div className="w-full pt-3 border-t flex justify-between text-xs" style={{ borderColor: 'var(--hs-border)' }}>
                <span>Plan</span>
                <strong style={{ color: 'var(--hs-jade)' }}>{ents.plan_name || 'Licensed'}</strong>
              </div>
            </Card>

            <div className="lg:col-span-8 grid sm:grid-cols-2 gap-4">
              {[
                { label: 'Active Roles', val: activeJobs, desc: `${d?.draft_jobs ?? 0} drafts ready to launch`, icon: <Target className="w-5 h-5" />, accent: 'var(--hs-saffron)' },
                { label: 'Team Strength', val: comp?.employees_total ?? 0, desc: `${comp?.employees_active ?? 0} active across departments`, icon: <Users className="w-5 h-5" />, accent: 'var(--hs-jade)' },
                { label: 'Interview Volume', val: (d?.upcoming_interviews ?? 0) + (d?.completed_interviews ?? 0), desc: `${d?.upcoming_interviews ?? 0} upcoming scheduled`, icon: <TrendingUp className="w-5 h-5" />, accent: 'var(--hs-orchid)' },
                { label: 'Offers Released', val: d?.offers_released ?? 0, desc: `${ents.total_credits ?? 0} posting credits remaining`, icon: <Gift className="w-5 h-5" />, accent: '#2563EB' },
              ].map((card) => (
                <Card key={card.label} className="p-5 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{card.label}</div>
                    <div className="text-3xl font-extrabold font-mono-num">{card.val}</div>
                    <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>{card.desc}</div>
                  </div>
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'var(--hs-surface-alt)', color: card.accent }}>
                    {card.icon}
                  </div>
                </Card>
              ))}
            </div>
          </div>

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">Source Effectiveness Summary</h3>
              <Link to="/analytics" className="text-xs font-bold hover:underline" style={{ color: 'var(--hs-saffron)' }}>Full Analytics →</Link>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {sourceRows.length === 0 ? (
                <div className="text-xs col-span-full py-6 text-center" style={{ color: 'var(--hs-muted)' }}>No source data available yet.</div>
              ) : sourceRows.map((s: any, i: number) => (
                <div key={s.source} className="p-3.5 rounded-xl border flex items-center justify-between" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: skinMeta.chartPalette[i % skinMeta.chartPalette.length] }} />
                    {formatLabel(s.source)}
                  </div>
                  <span className="font-mono-num font-extrabold text-sm">{s.count}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-4 flex items-center justify-between flex-wrap gap-3 text-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--hs-jade)' }} />
              <span>Workspace is live on <strong>{ents.plan_name}</strong> · Credits: <strong>{ents.total_credits ?? 0}</strong></span>
            </div>
            <div className="flex gap-2">
              <Link to="/licenses"><Button size="sm" variant="saffron">Licenses</Button></Link>
              <Link to="/billing"><Button size="sm" variant="outline">Billing</Button></Link>
            </div>
          </Card>
        </>
      )}
    </div>
  );
};
