import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  AreaChart, Area, Legend,
} from 'recharts';
import {
  AlertTriangle, ArrowUpDown, BarChart3, Building2, CheckCircle2, Columns3,
  Download, ExternalLink, Printer, Search, ShieldCheck, Sparkles, TrendingUp,
  Users, Wallet, X,
} from 'lucide-react';
import { api, Badge, Button, Card, Modal, PageHeader, ProgressBar } from '@hiresphere/shared-ui';

type RangeKey = '7d' | '30d' | '90d' | 'ytd' | 'all';
type PresetKey = 'all' | 'healthy' | 'watch' | 'at_risk' | 'upsell' | 'expiring' | 'missing_depts';
type SortKey = 'health_score' | 'revenue_inr' | 'active_jobs' | 'total_apps' | 'offer_acceptance_pct' | 'seat_pct' | 'dept_count';

const fmtINR = (n: number) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;
const fmtTier = (t: string) =>
  t === 'company_starter' ? 'Starter'
    : t === 'company_growth' ? 'Growth'
      : t === 'company_enterprise' ? 'Enterprise'
        : 'Unlicensed';

const riskTone = (r: string): 'jade' | 'saffron' | 'rose' => (r === 'healthy' ? 'jade' : r === 'watch' ? 'saffron' : 'rose');

export const AdminEmployerAnalyticsPage: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const [range, setRange] = useState<RangeKey>('all');
  const [preset, setPreset] = useState<PresetKey>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('health_score');
  const [sortDesc, setSortDesc] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [activeCompany, setActiveCompany] = useState<any | null>(null);

  const q = useQuery({
    queryKey: ['admin-employer-analytics', range],
    queryFn: () => api.get(`/admin/analytics/employers?range=${range}`),
  });

  const data = q.data?.data;
  const summary = data?.summary || {};
  const employers: any[] = data?.employers || [];
  const industries: any[] = data?.industries || [];
  const cities: any[] = data?.cities || [];
  const tiers: any[] = data?.tiers || [];
  const funnel: any[] = data?.funnel || [];
  const monthlyTrends: any[] = data?.monthly_trends || [];
  const alerts: any[] = data?.alerts || [];

  const filtered = useMemo(() => {
    const ql = search.trim().toLowerCase();
    return employers
      .filter((e) => {
        if (preset === 'healthy' && e.risk_level !== 'healthy') return false;
        if (preset === 'watch' && e.risk_level !== 'watch') return false;
        if (preset === 'at_risk' && e.risk_level !== 'at_risk') return false;
        if (preset === 'upsell' && !e.upsell_signal) return false;
        if (preset === 'expiring' && !(e.days_to_expiry != null && e.days_to_expiry >= 0 && e.days_to_expiry <= 30)) return false;
        if (preset === 'missing_depts' && (e.dept_count || 0) >= 7) return false;
        if (!ql) return true;
        return [e.name, e.slug, e.industry, e.city, e.owner_email, e.tier]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(ql));
      })
      .sort((a, b) => {
        const av = Number(a[sortBy] ?? 0);
        const bv = Number(b[sortBy] ?? 0);
        return sortDesc ? bv - av : av - bv;
      });
  }, [employers, preset, search, sortBy, sortDesc]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) setSortDesc((d) => !d);
    else { setSortBy(key); setSortDesc(true); }
  };

  const toggleCompare = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const comparedCompanies = useMemo(
    () => selectedIds.map((id) => employers.find((e) => e.id === id)).filter(Boolean),
    [selectedIds, employers]
  );

  const exportCsv = () => {
    const headers = [
      'Company', 'Slug', 'Industry', 'City', 'Verification', 'Plan Tier',
      'Seats Used', 'Seats Limit', 'Seat %', 'Departments', 'Dept Admins',
      'Active Jobs', 'Total Jobs', 'Applications', 'Interviews',
      'Offers Released', 'Offers Accepted', 'Offer Acceptance %',
      'Revenue (INR)', 'Open Tickets', 'Health Score', 'Risk Level',
    ];
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map((e) => [
      e.name, e.slug, e.industry, e.city, e.verification_status, fmtTier(e.tier),
      e.seats_used, e.seats_limit, e.seat_pct, e.dept_count, e.dept_admins_count,
      e.active_jobs, e.total_jobs, e.total_apps, e.total_interviews,
      e.offers_released, e.offers_accepted, e.offer_acceptance_pct,
      e.revenue_inr, e.open_tickets, e.health_score, e.risk_level,
    ].map(esc).join(','));
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hiresphere-employer-analytics-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const controlsBar = (
    <div className="flex flex-wrap items-center gap-2 no-print">
      <div className="inline-flex rounded-xl border p-0.5" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
        {([
          ['7d', '7D'],
          ['30d', '30D'],
          ['90d', '90D'],
          ['ytd', 'YTD'],
          ['all', 'All'],
        ] as [RangeKey, string][]).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setRange(k)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
              range === k ? 'bg-indigo-600 text-white shadow-sm' : 'hover:bg-slate-100'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>
      <Button size="sm" variant="outline" onClick={exportCsv} disabled={filtered.length === 0}>
        <Download className="w-3.5 h-3.5" /> Export CSV
      </Button>
      <Button size="sm" variant="outline" onClick={() => window.print()}>
        <Printer className="w-3.5 h-3.5" /> Print / PDF
      </Button>
    </div>
  );

  return (
    <div className="space-y-6">
      {embedded ? (
        <div className="flex flex-wrap items-end justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-indigo-600" />
              Employer Analytics &amp; Health Intelligence
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
              Portfolio health, revenue, seat utilization, hiring funnels, SLAs, and risk signals across every employer tenant.
            </p>
          </div>
          {controlsBar}
        </div>
      ) : (
        <PageHeader
          title="Employer Analytics & Health Intelligence"
          subtitle="Portfolio health, revenue, seat utilization, hiring funnels, SLAs, and risk signals across every employer tenant."
          actions={controlsBar}
        />
      )}

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Employers', value: summary.total_employers ?? 0, sub: `${summary.verified_employers ?? 0} verified`, icon: Building2, color: 'text-indigo-600' },
          { label: 'Revenue (INR)', value: fmtINR(summary.total_revenue_inr || 0), sub: `${summary.pending_upgrades ?? 0} pending upgrades`, icon: Wallet, color: 'text-emerald-600' },
          { label: 'Seat Utilization', value: `${summary.seat_utilization_pct ?? 0}%`, sub: `${summary.total_seats_used ?? 0} / ${summary.total_seats_limit ?? 0} seats`, icon: Users, color: 'text-sky-600' },
          { label: 'Active Jobs', value: summary.active_jobs ?? 0, sub: `${summary.total_applications ?? 0} applications`, icon: BarChart3, color: 'text-violet-600' },
          { label: 'Offer Acceptance', value: `${summary.offer_acceptance_pct ?? 0}%`, sub: `${summary.offers_accepted ?? 0} / ${summary.offers_released ?? 0} accepted`, icon: CheckCircle2, color: 'text-teal-600' },
          { label: 'Avg Health Score', value: `${summary.avg_health_score ?? 0}`, sub: `${summary.upsell_opportunities ?? 0} upsells · ${summary.at_risk_employers ?? 0} at-risk`, icon: TrendingUp, color: 'text-amber-600' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="p-4 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{kpi.label}</span>
                <Icon className={`w-4 h-4 ${kpi.color}`} />
              </div>
              <div className="text-xl font-black font-mono-num">{kpi.value}</div>
              <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{kpi.sub}</div>
            </Card>
          );
        })}
      </div>

      {/* Executive Alerts Strip (if any) */}
      {alerts.length > 0 && (
        <Card className="p-4 border-amber-200 bg-amber-50/70">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Actionable Employer Alerts ({alerts.length})
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {alerts.slice(0, 6).map((a) => (
              <button
                key={a.company_id}
                type="button"
                onClick={() => {
                  const found = employers.find((e) => e.id === a.company_id);
                  if (found) setActiveCompany(found);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-200 hover:border-amber-400 text-[11px] text-left transition"
              >
                <span className="font-bold text-slate-900">{a.company_name}</span>
                <span className="text-amber-800"> · {a.reasons.join(' · ')}</span>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* Charts Row 1: Growth Trend + Platform ATS Funnel */}
      <div className="grid lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-extrabold text-sm">6-Month Platform Hiring Trend</h3>
              <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Jobs posted, candidate applications, and hires across all employers</p>
            </div>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area type="monotone" dataKey="jobs" name="Jobs" stroke="#6366F1" fill="#6366F1" fillOpacity={0.18} />
                <Area type="monotone" dataKey="applications" name="Applications" stroke="#0EA5E9" fill="#0EA5E9" fillOpacity={0.16} />
                <Area type="monotone" dataKey="hires" name="Hires" stroke="#10B981" fill="#10B981" fillOpacity={0.22} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5 p-5 space-y-3">
          <div>
            <h3 className="font-extrabold text-sm">8-Stage ATS Funnel</h3>
            <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Combined candidate stage volume across all tenants</p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnel} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="label" width={92} tick={{ fontSize: 10.5 }} />
                <Tooltip />
                <Bar dataKey="count" name="Candidates" fill="#4F46E5" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Charts Row 2: Plan Tiers + Industries + Top Cities */}
      <div className="grid md:grid-cols-3 gap-4">
        <Card className="p-5 space-y-3">
          <h3 className="font-extrabold text-sm">Plan Tier & Revenue Mix</h3>
          <div className="space-y-2.5">
            {tiers.map((t) => (
              <div key={t.tier} className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="font-bold">{fmtTier(t.tier)}</span>
                  <span className="font-mono-num" style={{ color: 'var(--hs-muted)' }}>
                    {t.count} emp · {fmtINR(t.revenue_inr)}
                  </span>
                </div>
                <ProgressBar value={employers.length ? Math.round((t.count / employers.length) * 100) : 0} />
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h3 className="font-extrabold text-sm">Employers by Industry</h3>
          <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
            {industries.map((ind) => (
              <div key={ind.name} className="flex items-center justify-between text-xs py-1 border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                <span className="font-semibold truncate pr-2">{ind.name}</span>
                <span className="font-mono-num text-[11px] shrink-0" style={{ color: 'var(--hs-muted)' }}>
                  {ind.count} emp · {ind.jobs} jobs
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h3 className="font-extrabold text-sm">Top Hiring Cities</h3>
          <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
            {cities.map((c) => (
              <div key={c.name} className="flex items-center justify-between text-xs py-1 border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                <span className="font-semibold truncate pr-2">{c.name}</span>
                <span className="font-mono-num text-[11px] shrink-0" style={{ color: 'var(--hs-muted)' }}>
                  {c.count} emp · {c.jobs} jobs
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Employer Scorecard Table */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-extrabold text-sm">Employer Scorecard & Health Matrix</h3>
            <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
              Click any row for a detailed drill-down drawer, or select up to 3 employers to compare side by side.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            {selectedIds.length >= 2 && (
              <Button size="sm" variant="saffron" onClick={() => setShowCompare(true)}>
                <Columns3 className="w-3.5 h-3.5" /> Compare ({selectedIds.length})
              </Button>
            )}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search company, city, industry..."
                className="pl-8 pr-3 py-1.5 rounded-lg border text-xs bg-white outline-none w-56"
                style={{ borderColor: 'var(--hs-border)' }}
              />
            </div>
          </div>
        </div>

        {/* Saved Filter Presets */}
        <div className="flex flex-wrap items-center gap-1.5 no-print">
          {([
            ['all', 'All'],
            ['healthy', 'Healthy (70+)'],
            ['watch', 'Watch (45–69)'],
            ['at_risk', 'At-Risk (<45)'],
            ['upsell', 'Upsell Signal'],
            ['expiring', 'Expiring ≤30d'],
            ['missing_depts', 'Depts < 7'],
          ] as [PresetKey, string][]).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setPreset(k)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                preset === k
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--hs-border)' }}>
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider font-extrabold" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>
                <th className="py-2.5 px-2.5 w-8 no-print">Cmp</th>
                <th className="py-2.5 px-3">Employer</th>
                <th className="py-2.5 px-2">Plan</th>
                <th className="py-2.5 px-2 cursor-pointer" onClick={() => toggleSort('seat_pct')}>
                  <span className="inline-flex items-center gap-1">Seats <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-2.5 px-2 cursor-pointer" onClick={() => toggleSort('dept_count')}>
                  <span className="inline-flex items-center gap-1">Depts <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-2.5 px-2 cursor-pointer" onClick={() => toggleSort('active_jobs')}>
                  <span className="inline-flex items-center gap-1">Jobs <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-2.5 px-2 cursor-pointer" onClick={() => toggleSort('total_apps')}>
                  <span className="inline-flex items-center gap-1">Apps <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-2.5 px-2">IVs</th>
                <th className="py-2.5 px-2 cursor-pointer" onClick={() => toggleSort('offer_acceptance_pct')}>
                  <span className="inline-flex items-center gap-1">Offers <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-2.5 px-2 cursor-pointer" onClick={() => toggleSort('revenue_inr')}>
                  <span className="inline-flex items-center gap-1">Revenue <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-2.5 px-2 cursor-pointer" onClick={() => toggleSort('health_score')}>
                  <span className="inline-flex items-center gap-1">Health <ArrowUpDown className="w-3 h-3" /></span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
              {q.isLoading ? (
                <tr><td colSpan={11} className="py-8 text-center" style={{ color: 'var(--hs-muted)' }}>Loading employer analytics...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={11} className="py-8 text-center" style={{ color: 'var(--hs-muted)' }}>No employers match the current filter.</td></tr>
              ) : (
                filtered.map((e) => {
                  const checked = selectedIds.includes(e.id);
                  return (
                    <tr
                      key={e.id}
                      onClick={() => setActiveCompany(e)}
                      className="cursor-pointer hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-2.5 px-2.5 no-print" onClick={(ev) => ev.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCompare(e.id)}
                          aria-label={`Compare ${e.name}`}
                          className="rounded border-slate-300"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-7 h-7 rounded-lg text-[10px] font-black text-white inline-flex items-center justify-center shrink-0"
                            style={{ backgroundColor: e.brand_color || '#4F46E5' }}
                          >
                            {String(e.name || 'CO').slice(0, 2).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold truncate flex items-center gap-1">
                              {e.name}
                              {e.upsell_signal && <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />}
                            </div>
                            <div className="text-[10px] truncate" style={{ color: 'var(--hs-muted)' }}>
                              {e.industry} · {e.city}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <Badge tone={e.tier === 'company_enterprise' ? 'indigo' : e.tier === 'company_growth' ? 'jade' : 'neutral'}>
                          {fmtTier(e.tier)}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-2 font-mono-num whitespace-nowrap">
                        {e.seats_used}/{e.seats_limit || '—'}
                      </td>
                      <td className="py-2.5 px-2 font-mono-num whitespace-nowrap">
                        {e.dept_count} <span className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>({e.dept_admins_count}★)</span>
                      </td>
                      <td className="py-2.5 px-2 font-mono-num whitespace-nowrap">
                        <strong>{e.active_jobs}</strong>/{e.total_jobs}
                      </td>
                      <td className="py-2.5 px-2 font-mono-num">{e.total_apps}</td>
                      <td className="py-2.5 px-2 font-mono-num">{e.total_interviews}</td>
                      <td className="py-2.5 px-2 font-mono-num whitespace-nowrap">
                        {e.offers_accepted}/{e.offers_released}
                      </td>
                      <td className="py-2.5 px-2 font-mono-num whitespace-nowrap font-bold">
                        {fmtINR(e.revenue_inr)}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <Badge tone={riskTone(e.risk_level)}>
                          {e.health_score}/100
                        </Badge>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Side-by-Side Comparison Modal */}
      {showCompare && comparedCompanies.length >= 2 && (
        <Modal open={showCompare} title="Side-by-Side Employer Comparison" onClose={() => setShowCompare(false)}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--hs-border)' }}>
                  <th className="py-2 px-3 text-left text-[10.5px] uppercase text-slate-400">Metric</th>
                  {comparedCompanies.map((c) => (
                    <th key={c.id} className="py-2 px-3 text-left font-extrabold">{c.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {[
                  ['Plan Tier', (c: any) => fmtTier(c.tier)],
                  ['Health Score', (c: any) => `${c.health_score} / 100 (${c.risk_level})`],
                  ['Seats Used', (c: any) => `${c.seats_used} / ${c.seats_limit} (${c.seat_pct}%)`],
                  ['Departments / Admins', (c: any) => `${c.dept_count} depts · ${c.dept_admins_count} admins`],
                  ['Active / Total Jobs', (c: any) => `${c.active_jobs} / ${c.total_jobs}`],
                  ['Applications (per Job)', (c: any) => `${c.total_apps} (${c.app_to_job_ratio}/job)`],
                  ['Interviews', (c: any) => c.total_interviews],
                  ['Offers Accepted / Released', (c: any) => `${c.offers_accepted} / ${c.offers_released} (${c.offer_acceptance_pct}%)`],
                  ['Revenue (INR)', (c: any) => fmtINR(c.revenue_inr)],
                  ['Open Tickets', (c: any) => c.open_tickets],
                  ['MFA Adoption', (c: any) => `${c.mfa_pct}%`],
                  ['Zoom Connected', (c: any) => (c.zoom_connected ? 'Yes' : 'No')],
                ].map(([label, fn]) => (
                  <tr key={label as string}>
                    <td className="py-2 px-3 font-semibold" style={{ color: 'var(--hs-muted)' }}>{label as string}</td>
                    {comparedCompanies.map((c) => (
                      <td key={c.id} className="py-2 px-3 font-mono-num font-bold">{(fn as (x: any) => any)(c)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Modal>
      )}

      {/* Drill-Down Modal for Selected Employer */}
      {activeCompany && (
        <Modal open={!!activeCompany} title={`${activeCompany.name} — Employer Intelligence`} onClose={() => setActiveCompany(null)}>
          <div className="space-y-4 text-xs max-h-[75vh] overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--hs-border)' }}>
              <div>
                <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                  {activeCompany.industry} · {activeCompany.city}, {activeCompany.country} · Owner: <strong>{activeCompany.owner_email || '—'}</strong>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Badge tone={riskTone(activeCompany.risk_level)}>Health {activeCompany.health_score}/100</Badge>
                <Badge tone="indigo">{fmtTier(activeCompany.tier)}</Badge>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="text-[10px] font-bold uppercase text-slate-400">Active Jobs</div>
                <div className="text-lg font-black font-mono-num">{activeCompany.active_jobs}</div>
              </div>
              <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="text-[10px] font-bold uppercase text-slate-400">Applications</div>
                <div className="text-lg font-black font-mono-num">{activeCompany.total_apps}</div>
              </div>
              <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="text-[10px] font-bold uppercase text-slate-400">Offers Acc.</div>
                <div className="text-lg font-black font-mono-num">{activeCompany.offers_accepted}/{activeCompany.offers_released}</div>
              </div>
              <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="text-[10px] font-bold uppercase text-slate-400">Revenue</div>
                <div className="text-lg font-black font-mono-num">{fmtINR(activeCompany.revenue_inr)}</div>
              </div>
            </div>

            {/* Mini ATS Funnel */}
            <div className="space-y-2">
              <div className="font-extrabold text-[11px] uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Hiring Funnel Breakdown</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.entries(activeCompany.stages || {}).map(([st, cnt]) => (
                  <div key={st} className="px-2.5 py-2 rounded-lg border flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
                    <span className="capitalize text-[10.5px]">{st.replace(/_/g, ' ')}</span>
                    <strong className="font-mono-num">{String(cnt)}</strong>
                  </div>
                ))}
              </div>
            </div>

            {/* Team / Compliance / Lifecycle */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border space-y-1" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="font-bold flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Access & Setup</div>
                <div>Seats: <strong className="font-mono-num">{activeCompany.seats_used} / {activeCompany.seats_limit}</strong> ({activeCompany.seat_pct}%)</div>
                <div>Departments: <strong>{activeCompany.dept_count}</strong> ({activeCompany.dept_admins_count} with head admin)</div>
                <div>MFA Adoption: <strong>{activeCompany.mfa_pct}%</strong></div>
                <div>Offer Templates: <strong>{activeCompany.offer_templates_count}</strong> · Zoom: <strong>{activeCompany.zoom_connected ? 'Connected' : 'Not set'}</strong></div>
              </div>
              <div className="p-3 rounded-xl border space-y-1" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="font-bold flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> Lifecycle & Alerts</div>
                <div>BGV In Progress: <strong>{activeCompany.bgv_in_progress}</strong> · Completed: <strong>{activeCompany.bgv_completed}</strong></div>
                <div>Onboarded: <strong>{activeCompany.onboarded}</strong> · Avg Time-to-Hire: <strong>{activeCompany.avg_days_to_hire != null ? `${activeCompany.avg_days_to_hire}d` : '—'}</strong></div>
                <div>Open Tickets: <strong>{activeCompany.open_tickets}</strong> · Moderation: <strong>{activeCompany.open_moderation}</strong></div>
                <div>Signals: {activeCompany.alert_reasons?.length ? activeCompany.alert_reasons.join(', ') : 'All healthy'}</div>
              </div>
            </div>

            <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
              <a
                href={`http://127.0.0.1:5194/c/${activeCompany.slug}/login`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-bold text-indigo-600 hover:underline"
              >
                Open Employer Portal <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <div className="flex gap-2">
                <Link to="/employers" onClick={() => setActiveCompany(null)}>
                  <Button size="sm" variant="outline">Manage in Queue</Button>
                </Link>
                <Link to="/broadcast" onClick={() => setActiveCompany(null)}>
                  <Button size="sm" variant="saffron">Send Broadcast</Button>
                </Link>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
