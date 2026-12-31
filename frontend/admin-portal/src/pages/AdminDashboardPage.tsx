import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, PieChart, Pie, Cell,
} from 'recharts';
import {
  Activity, AlertTriangle, ArrowUpRight, BarChart3, Briefcase, Building2,
  CheckCircle2, CreditCard, Database, Filter, Globe2, KeyRound, LayoutDashboard,
  Megaphone, Plus, ScrollText, Settings, Shield, Sparkles, Ticket, TrendingUp,
  Users, Wallet,
} from 'lucide-react';
import {
  api, Badge, Card, ProgressBar, RadialGauge, SkeletonCard, useTheme, useToast,
} from '@hiresphere/shared-ui';
import { AdminEmployerAnalyticsPage } from './AdminEmployerAnalyticsPage';

type TabId = 'overview' | 'employers' | 'funnel' | 'revenue' | 'geo' | 'health';

const fmtINR = (n: number) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;
const fmtTier = (t: string) =>
  t === 'company_starter' ? 'Starter'
    : t === 'company_growth' ? 'Growth'
      : t === 'company_enterprise' ? 'Enterprise'
        : 'Unlicensed';

export const AdminDashboardPage: React.FC = () => {
  const { skinMeta } = useTheme();
  const { toast } = useToast();
  const qc = useQueryClient();
  const nav = useNavigate();

  const [tab, setTab] = useState<TabId>('overview');
  const [toggling, setToggling] = useState(false);

  const q = useQuery({ queryKey: ['adm-dash'], queryFn: () => api.get('/admin/dashboard') });
  const mockQ = useQuery({ queryKey: ['adm-mock'], queryFn: () => api.get('/admin/mock-data') });
  const anaQ = useQuery({ queryKey: ['admin-employer-analytics', 'all'], queryFn: () => api.get('/admin/analytics/employers?range=all') });

  const d = q.data?.data;
  const mock = mockQ.data?.data;
  const ana = anaQ.data?.data;
  const s = ana?.summary || {};
  const employers: any[] = ana?.employers || [];
  const industries: any[] = ana?.industries || [];
  const cities: any[] = ana?.cities || [];
  const tiers: any[] = ana?.tiers || [];
  const funnel: any[] = ana?.funnel || [];
  const monthlyTrends: any[] = ana?.monthly_trends || [];
  const alerts: any[] = ana?.alerts || [];

  const topHiring = useMemo(
    () => [...employers].sort((a, b) => (b.active_jobs || 0) - (a.active_jobs || 0) || (b.total_apps || 0) - (a.total_apps || 0)).slice(0, 6),
    [employers]
  );
  const upsells = useMemo(() => employers.filter((e) => e.upsell_signal), [employers]);
  const topDemand = useMemo(
    () => [...employers].sort((a, b) => (b.app_to_job_ratio || 0) - (a.app_to_job_ratio || 0)).slice(0, 6),
    [employers]
  );

  const verifiedPct = d?.total_employers ? Math.round((d.verified_companies / d.total_employers) * 100) : 0;
  const avgHealth = Math.round(s.avg_health_score ?? verifiedPct);
  const companyMix = [
    { name: 'Verified', value: d?.verified_companies ?? 0 },
    { name: 'Pending', value: d?.unverified_companies ?? 0 },
  ];

  const toggleMock = async () => {
    setToggling(true);
    try {
      const next = !mock?.enabled;
      const r = await api.post('/admin/mock-data/toggle', { enabled: next });
      toast(r.message, next ? 'success' : 'info');
      localStorage.setItem('hs_mock_data_changed', String(Date.now()));
      await qc.invalidateQueries();
    } catch (e: any) {
      toast(e.message || 'Failed to toggle mock data', 'error');
    } finally {
      setToggling(false);
    }
  };

  const tabs: { id: TabId; label: string; icon: any; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'employers', label: 'Employers', icon: Building2, badge: employers.length || undefined },
    { id: 'funnel', label: 'Hiring Funnel', icon: Filter, badge: s.total_applications || undefined },
    { id: 'revenue', label: 'Revenue & Plans', icon: Wallet },
    { id: 'geo', label: 'Industries & Geo', icon: Globe2 },
    { id: 'health', label: 'Health & Alerts', icon: Shield, badge: alerts.length || undefined },
  ];

  return (
    <div className="space-y-5">
      <style>{`
        @keyframes hsTabIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .hs-tab-in { animation: hsTabIn 0.32s cubic-bezier(0.22, 1, 0.36, 1) both; }
        @media (prefers-reduced-motion: reduce) {
          .hs-tab-in { animation: none !important; }
        }
      `}</style>

      {/* Top Executive Header Card */}
      <div
        className="rounded-2xl border p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono uppercase tracking-wider">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              API {d?.system_health?.api || 'healthy'}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-700 font-bold">
              DB {d?.system_health?.database || 'connected'}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-700 font-bold">
              AI {d?.system_health?.ai_engine || 'ready'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Master Admin Command</h1>
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
            Multi-tab executive workspace covering employers, hiring funnels, revenue, geography, and tenant health.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print shrink-0">
          <button
            type="button"
            onClick={() => nav('/broadcast')}
            className="px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition hover:bg-slate-50"
            style={{ borderColor: 'var(--hs-border)' }}
          >
            <Megaphone className="w-3.5 h-3.5 text-rose-500" /> Broadcast
          </button>
          <button
            type="button"
            onClick={() => nav('/licenses')}
            className="px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition hover:bg-slate-50"
            style={{ borderColor: 'var(--hs-border)' }}
          >
            <KeyRound className="w-3.5 h-3.5 text-amber-600" /> Licenses
          </button>
          <button
            type="button"
            onClick={() => nav('/employers/onboard')}
            className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-indigo-600 hover:bg-indigo-700 inline-flex items-center gap-1.5 shadow-sm transition"
          >
            <Plus className="w-3.5 h-3.5" /> Onboard Company
          </button>
        </div>
      </div>

      {/* Rich 6-Tab Navigation Rail */}
      <div
        className="flex items-center gap-1.5 p-1.5 rounded-2xl border overflow-x-auto no-scrollbar no-print shadow-sm"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
      >
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all duration-200 ${
                active
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'hover:bg-slate-100/80'
              }`}
              style={{ color: active ? '#fff' : 'var(--hs-ink)' }}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {t.badge != null && t.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-mono-num ${
                    active ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-700'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-5 hs-tab-in">
          {q.isLoading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4"><SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
          ) : (
            <>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Employers', value: d?.total_employers ?? 0, sub: `${d?.verified_companies ?? 0} verified (${verifiedPct}%)`, icon: Building2, tone: 'from-indigo-500 to-blue-600', onClick: () => setTab('employers') },
                  { label: 'Revenue (INR)', value: fmtINR(s.total_revenue_inr ?? d?.subscription_revenue_inr ?? 0), sub: `${d?.active_subscriptions ?? 0} active plans`, icon: Wallet, tone: 'from-emerald-500 to-teal-600', onClick: () => setTab('revenue') },
                  { label: 'Active Jobs', value: d?.active_jobs ?? 0, sub: `${d?.pending_jobs ?? 0} pending approval`, icon: Briefcase, tone: 'from-amber-500 to-orange-500', onClick: () => nav('/jobs') },
                  { label: 'Candidates', value: d?.total_candidates ?? 0, sub: `${d?.total_applications ?? 0} applications`, icon: Users, tone: 'from-sky-500 to-cyan-600', onClick: () => setTab('funnel') },
                ].map((k) => {
                  const Icon = k.icon;
                  return (
                    <button
                      key={k.label}
                      type="button"
                      onClick={k.onClick}
                      className="text-left rounded-2xl border p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md group"
                      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                    >
                      <div className="flex items-start justify-between">
                        <span className={`w-10 h-10 rounded-xl bg-gradient-to-br ${k.tone} text-white flex items-center justify-center shadow-sm`}>
                          <Icon className="w-5 h-5" />
                        </span>
                        <ArrowUpRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition text-indigo-500" />
                      </div>
                      <div className="mt-3 text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{k.label}</div>
                      <div className="text-2xl font-black font-mono-num mt-0.5">{k.value}</div>
                      <div className="text-[11px] mt-1" style={{ color: 'var(--hs-muted)' }}>{k.sub}</div>
                    </button>
                  );
                })}
              </div>

              <div className="grid lg:grid-cols-12 gap-5">
                <Card className="lg:col-span-8 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-extrabold text-sm">6-Month Hiring Momentum</h3>
                      <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Jobs posted, applications received, and hires closed</p>
                    </div>
                    <button type="button" onClick={() => setTab('funnel')} className="text-xs font-bold text-indigo-600 hover:underline">
                      Open Funnel →
                    </button>
                  </div>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={monthlyTrends}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Area type="monotone" dataKey="jobs" name="Jobs" stroke="#4F46E5" fill="#4F46E5" fillOpacity={0.16} />
                        <Area type="monotone" dataKey="applications" name="Applications" stroke="#0EA5E9" fill="#0EA5E9" fillOpacity={0.14} />
                        <Area type="monotone" dataKey="hires" name="Hires" stroke="#10B981" fill="#10B981" fillOpacity={0.2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                <Card className="lg:col-span-4 p-5 flex flex-col items-center justify-between text-center">
                  <div className="w-full text-left">
                    <h3 className="font-extrabold text-sm">Trust &amp; Health Pulse</h3>
                    <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Live employer verification &amp; score</p>
                  </div>
                  <div className="flex items-center justify-center gap-4 py-3">
                    <RadialGauge value={verifiedPct} size={90} stroke={8} label="Verified" color="#10B981" />
                    <RadialGauge value={avgHealth} size={90} stroke={8} label="Health" color="#4F46E5" />
                  </div>
                  <div className="w-full grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl border" style={{ borderColor: 'var(--hs-border)' }}>
                      <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--hs-muted)' }}>Offer Accept</div>
                      <div className="font-black font-mono-num text-sm text-emerald-600">{s.offer_acceptance_pct ?? 0}%</div>
                    </div>
                    <div className="p-2.5 rounded-xl border" style={{ borderColor: 'var(--hs-border)' }}>
                      <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--hs-muted)' }}>Seat Usage</div>
                      <div className="font-black font-mono-num text-sm text-indigo-600">{s.seat_utilization_pct ?? 0}%</div>
                    </div>
                  </div>
                </Card>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {[
                  { title: 'Employer Scorecard', desc: 'Compare & drill down', icon: BarChart3, color: 'text-indigo-600 bg-indigo-500/10', onClick: () => setTab('employers') },
                  { title: 'Monetization', desc: 'Plans & billing models', icon: CreditCard, color: 'text-emerald-600 bg-emerald-500/10', onClick: () => nav('/monetization') },
                  { title: 'AI Engine', desc: 'Providers & routing', icon: Sparkles, color: 'text-fuchsia-600 bg-fuchsia-500/10', onClick: () => nav('/ai') },
                  { title: 'Support & Queue', desc: `${d?.open_support_tickets ?? 0} open tickets`, icon: Ticket, color: 'text-rose-600 bg-rose-500/10', onClick: () => nav('/support') },
                ].map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.title}
                      type="button"
                      onClick={m.onClick}
                      className="text-left p-4 rounded-2xl border flex items-center gap-3 transition hover:-translate-y-0.5 hover:shadow-md"
                      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                    >
                      <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${m.color}`}>
                        <Icon className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-xs truncate">{m.title}</div>
                        <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>{m.desc}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Compact Mock Data Bar */}
              <div
                className="rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
              >
                <div className="flex items-center gap-2.5">
                  <Database className="w-4 h-4" style={{ color: 'var(--hs-muted)' }} />
                  <span className="font-bold">Global Mock / Demo Data Pack</span>
                  <Badge tone={mock?.enabled ? 'jade' : 'neutral'} dot>{mock?.enabled ? 'ENABLED' : 'DISABLED'}</Badge>
                  <span className="hidden md:inline" style={{ color: 'var(--hs-muted)' }}>
                    {mock?.enabled
                      ? `${mock.mock_jobs} demo jobs · ${mock.mock_companies} demo companies · ${mock.mock_users} demo candidates`
                      : 'Hidden globally — real records only'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={toggling}
                  onClick={toggleMock}
                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white disabled:opacity-50"
                  style={{ backgroundColor: mock?.enabled ? 'var(--hs-rose)' : 'var(--hs-saffron)' }}
                >
                  {toggling ? 'Updating...' : mock?.enabled ? 'Disable Globally' : 'Enable Globally'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: EMPLOYERS (Full Scorecard, Filters, Compare, CSV/PDF, Drill-Down) */}
      {tab === 'employers' && (
        <div className="hs-tab-in">
          <AdminEmployerAnalyticsPage embedded />
        </div>
      )}

      {/* TAB 3: HIRING FUNNEL */}
      {tab === 'funnel' && (
        <div className="space-y-5 hs-tab-in">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {[
              { label: 'Total Applications', val: s.total_applications ?? 0, sub: 'Across all jobs' },
              { label: 'Interviews', val: s.total_interviews ?? 0, sub: 'Scheduled & completed' },
              { label: 'Offers Accepted', val: `${s.offers_accepted ?? 0}/${s.offers_released ?? 0}`, sub: `${s.offer_acceptance_pct ?? 0}% acceptance` },
              { label: 'BGV & Onboarded', val: (s.bgv_in_progress ?? 0) + (s.bgv_completed ?? 0) + (s.onboarded ?? 0), sub: `${s.onboarded ?? 0} onboarded` },
            ].map((k) => (
              <Card key={k.label} className="p-4">
                <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{k.label}</div>
                <div className="text-2xl font-black font-mono-num mt-1">{k.val}</div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>{k.sub}</div>
              </Card>
            ))}
          </div>

          <div className="grid lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7 p-5 space-y-3">
              <h3 className="font-extrabold text-sm">8-Stage ATS Conversion Funnel</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={funnel} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="label" width={96} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Candidates" fill="#4F46E5" radius={[0, 8, 8, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="lg:col-span-5 p-5 space-y-3">
              <h3 className="font-extrabold text-sm">Stage Volume Breakdown</h3>
              <div className="space-y-2.5">
                {funnel.map((st) => {
                  const pct = s.total_applications ? Math.round((st.count / s.total_applications) * 100) : 0;
                  return (
                    <div key={st.stage} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-semibold">{st.label}</span>
                        <span className="font-mono-num">{st.count} ({pct}%)</span>
                      </div>
                      <ProgressBar value={pct} />
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 4: REVENUE & PLANS */}
      {tab === 'revenue' && (
        <div className="space-y-5 hs-tab-in">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <Card className="p-4">
              <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Total Revenue</div>
              <div className="text-2xl font-black font-mono-num mt-1 text-emerald-600">{fmtINR(s.total_revenue_inr ?? 0)}</div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>Captured INR payments</div>
            </Card>
            <Card className="p-4">
              <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Pending Upgrades</div>
              <div className="text-2xl font-black font-mono-num mt-1 text-amber-600">{s.pending_upgrades ?? 0}</div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>Awaiting approval</div>
            </Card>
            <Card className="p-4">
              <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Seat Utilization</div>
              <div className="text-2xl font-black font-mono-num mt-1">{s.seat_utilization_pct ?? 0}%</div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>{s.total_seats_used ?? 0} / {s.total_seats_limit ?? 0} seats</div>
            </Card>
            <Card className="p-4">
              <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Upsell Signals</div>
              <div className="text-2xl font-black font-mono-num mt-1 text-indigo-600">{s.upsell_opportunities ?? 0}</div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>High usage tenants</div>
            </Card>
          </div>

          <div className="grid lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-6 p-5 space-y-3">
              <h3 className="font-extrabold text-sm">Plan Tier &amp; Revenue Distribution</h3>
              <div className="space-y-3 pt-1">
                {tiers.map((t) => (
                  <div key={t.tier} className="p-3 rounded-xl border space-y-2 text-xs" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold">{fmtTier(t.tier)}</span>
                      <span className="font-mono-num font-bold text-emerald-600">{fmtINR(t.revenue_inr)}</span>
                    </div>
                    <ProgressBar value={employers.length ? Math.round((t.count / employers.length) * 100) : 0} />
                    <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{t.count} employer(s) on this tier</div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="lg:col-span-6 p-5 space-y-3">
              <h3 className="font-extrabold text-sm">Upsell Opportunities</h3>
              {upsells.length === 0 ? (
                <div className="py-10 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
                  No employers are currently above 80% seat usage or Starter high-volume threshold.
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                  {upsells.map((e) => (
                    <div key={e.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold">{e.name}</div>
                        <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{fmtTier(e.tier)} · {e.seats_used}/{e.seats_limit} seats</div>
                      </div>
                      <Badge tone="saffron">Upsell</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 5: INDUSTRIES & GEO */}
      {tab === 'geo' && (
        <div className="space-y-5 hs-tab-in">
          <div className="grid lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7 p-5 space-y-3">
              <h3 className="font-extrabold text-sm">Jobs by Category</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d?.jobs_by_category || []}>
                    <XAxis dataKey="category" tick={{ fontSize: 10.5 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                      {(d?.jobs_by_category || []).map((_: any, i: number) => (
                        <Cell key={i} fill={skinMeta.chartPalette[i % skinMeta.chartPalette.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="lg:col-span-5 p-5 flex flex-col justify-between">
              <h3 className="font-extrabold text-sm">Verification Mix</h3>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={companyMix} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={74} paddingAngle={4}>
                      <Cell fill={skinMeta.primary} />
                      <Cell fill={skinMeta.secondary} />
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex justify-center gap-4 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: skinMeta.primary }} /> Verified ({d?.verified_companies ?? 0})</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: skinMeta.secondary }} /> Pending ({d?.unverified_companies ?? 0})</span>
              </div>
            </Card>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            <Card className="p-5 space-y-2.5">
              <h3 className="font-extrabold text-sm">Employers by Industry</h3>
              {industries.map((ind) => (
                <div key={ind.name} className="flex items-center justify-between text-xs py-1.5 border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                  <span className="font-semibold truncate pr-2">{ind.name}</span>
                  <span className="font-mono-num text-[11px] shrink-0" style={{ color: 'var(--hs-muted)' }}>{ind.count} emp · {ind.jobs} jobs</span>
                </div>
              ))}
            </Card>

            <Card className="p-5 space-y-2.5">
              <h3 className="font-extrabold text-sm">Top Hiring Cities</h3>
              {cities.map((c) => (
                <div key={c.name} className="flex items-center justify-between text-xs py-1.5 border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                  <span className="font-semibold truncate pr-2">{c.name}</span>
                  <span className="font-mono-num text-[11px] shrink-0" style={{ color: 'var(--hs-muted)' }}>{c.count} emp · {c.jobs} jobs</span>
                </div>
              ))}
            </Card>

            <Card className="p-5 space-y-2.5">
              <h3 className="font-extrabold text-sm flex items-center gap-1.5"><TrendingUp className="w-4 h-4 text-emerald-600" /> Highest App/Job Ratio</h3>
              {topDemand.map((e) => (
                <div key={e.id} className="flex items-center justify-between text-xs py-1.5 border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                  <span className="font-semibold truncate pr-2">{e.name}</span>
                  <span className="font-mono-num font-bold text-[11px] shrink-0">{e.app_to_job_ratio} / job</span>
                </div>
              ))}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 6: HEALTH & ALERTS */}
      {tab === 'health' && (
        <div className="space-y-5 hs-tab-in">
          <div className="grid lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7 p-5 space-y-3">
              <h3 className="font-extrabold text-sm">Top Hiring Employers Leaderboard</h3>
              <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {topHiring.map((e, i) => (
                  <div key={e.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-num text-[11px] font-black w-5 text-slate-400">#{i + 1}</span>
                      <span
                        className="w-8 h-8 rounded-lg text-[10px] font-black text-white inline-flex items-center justify-center shrink-0"
                        style={{ backgroundColor: e.brand_color || '#4F46E5' }}
                      >
                        {String(e.name || 'CO').slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold truncate">{e.name}</div>
                        <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{e.industry} · {e.city}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono-num">
                      <span className="font-bold">{e.active_jobs} jobs</span>
                      <span style={{ color: 'var(--hs-muted)' }}>{e.total_apps} apps</span>
                      <Badge tone={e.risk_level === 'healthy' ? 'jade' : e.risk_level === 'watch' ? 'saffron' : 'rose'}>{e.health_score}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="lg:col-span-5 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-sm flex items-center gap-1.5"><AlertTriangle className="w-4 h-4 text-amber-500" /> Actionable Alerts</h3>
                <Badge tone={alerts.length ? 'saffron' : 'jade'}>{alerts.length}</Badge>
              </div>
              {alerts.length === 0 ? (
                <div className="py-8 text-center text-xs space-y-1" style={{ color: 'var(--hs-muted)' }}>
                  <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
                  <div className="font-bold">All employer tenants look healthy.</div>
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {alerts.map((a) => (
                    <div key={a.company_id} className="p-3 rounded-xl border text-xs space-y-0.5" style={{ borderColor: 'var(--hs-border)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold truncate">{a.company_name}</span>
                        <Badge tone={a.severity === 'high' ? 'rose' : 'saffron'}>{a.severity}</Badge>
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{a.reasons.join(' · ')}</div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            <Card className="p-5 space-y-3">
              <h3 className="font-extrabold text-sm">Platform Coverage</h3>
              <div className="space-y-3 text-xs">
                <div className="space-y-1">
                  <div className="flex justify-between"><span>License Seats Used</span><span className="font-mono-num">{s.total_seats_used ?? 0} / {s.total_seats_limit ?? 0} ({s.seat_utilization_pct ?? 0}%)</span></div>
                  <ProgressBar value={Math.round(s.seat_utilization_pct ?? 0)} />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between"><span>Verified Employers</span><span className="font-mono-num">{d?.verified_companies ?? 0} / {d?.total_employers ?? 0} ({verifiedPct}%)</span></div>
                  <ProgressBar value={verifiedPct} />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between"><span>Employer MFA Adoption</span><span className="font-mono-num">{s.mfa_adoption_pct ?? 0}%</span></div>
                  <ProgressBar value={Math.round(s.mfa_adoption_pct ?? 0)} />
                </div>
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <h3 className="font-extrabold text-sm">Governance Shortcuts</h3>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {[
                  { label: 'Audit Logs', icon: ScrollText, to: '/audit' },
                  { label: 'Roles & RBAC', icon: Shield, to: '/roles' },
                  { label: 'Support Queue', icon: Ticket, to: '/support' },
                  { label: 'Settings', icon: Settings, to: '/settings' },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => nav(item.to)}
                      className="p-3 rounded-xl border hover:bg-slate-50 transition flex items-center justify-between gap-2 font-bold"
                      style={{ borderColor: 'var(--hs-border)' }}
                    >
                      <span className="inline-flex items-center gap-2"><Icon className="w-4 h-4 text-indigo-600" /> {item.label}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};
