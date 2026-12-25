import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import {
  Activity, Briefcase, Building2, CheckCircle2, CreditCard, Database, KeyRound,
  ScrollText, ShieldAlert, Sparkles, Ticket, Users,
} from 'lucide-react';
import {
  api, Badge, Card, HeroBanner, QuickModuleCard, RadialGauge, SkeletonCard, StatCard, useTheme, useToast,
} from '@hiresphere/shared-ui';

export const AdminDashboardPage: React.FC = () => {
  const { skinMeta } = useTheme();
  const { toast } = useToast();
  const qc = useQueryClient();
  const nav = useNavigate();
  const q = useQuery({ queryKey: ['adm-dash'], queryFn: () => api.get('/admin/dashboard') });
  const mockQ = useQuery({ queryKey: ['adm-mock'], queryFn: () => api.get('/admin/mock-data') });
  const d = q.data?.data;
  const mock = mockQ.data?.data;

  const [toggling, setToggling] = React.useState(false);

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

  const verifiedPct = d?.total_employers ? Math.round((d.verified_companies / d.total_employers) * 100) : 0;
  const companyMix = [
    { name: 'Verified', value: d?.verified_companies ?? 0 },
    { name: 'Unverified', value: d?.unverified_companies ?? 0 },
  ];

  return (
    <div className="space-y-6">
      <HeroBanner
        eyebrow={`API: ${d?.system_health?.api || 'healthy'} · DB: ${d?.system_health?.database || 'connected'}`}
        title="Master Platform Command"
        subtitle="Real-time database telemetry across marketplace growth, company verification, licensing, all four monetization models, and trust & safety."
        actions={
          <>
            <ButtonLike onClick={() => nav('/employers')} primary><Building2 className="w-4 h-4" /> Onboard Company</ButtonLike>
            <ButtonLike onClick={() => nav('/licenses')}><KeyRound className="w-4 h-4" /> License Console</ButtonLike>
          </>
        }
        right={
          <div className="flex items-center gap-4 bg-white/10 border border-white/20 backdrop-blur-md rounded-2xl p-4">
            <RadialGauge value={verifiedPct} size={86} stroke={8} label="Verified" color="#FFFFFF" />
            <div className="text-xs space-y-1">
              <div className="font-bold text-sm">Trust Score</div>
              <div className="text-white/75">{d?.verified_companies ?? 0} of {d?.total_employers ?? 0} verified</div>
              <div className="text-white/75">{d?.pending_jobs ?? 0} jobs pending review</div>
            </div>
          </div>
        }
      />

      {/* Live Mock / Demo Data Control Panel */}
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 border-l-4" style={{ borderLeftColor: mock?.enabled ? 'var(--hs-jade)' : 'var(--hs-muted)' }}>
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: mock?.enabled ? 'var(--hs-jade-soft)' : 'var(--hs-surface-alt)', color: mock?.enabled ? 'var(--hs-jade)' : 'var(--hs-muted)' }}>
            <Database className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-sm">Global Mock / Demo Data Pack</h3>
              <Badge tone={mock?.enabled ? 'jade' : 'neutral'} dot>{mock?.enabled ? 'ENABLED' : 'DISABLED'}</Badge>
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
              {mock?.enabled
                ? `Active globally across ALL portals: ${mock.mock_jobs} demo jobs, ${mock.mock_companies} demo companies, ${mock.mock_users} demo candidates visible.`
                : `Disabled globally across ALL portals (${mock?.hidden_demo_jobs ?? 0} demo jobs & ${mock?.hidden_demo_companies ?? 0} demo companies hidden). Only real user-created records are displayed.`}
            </p>
          </div>
        </div>
        <button
          disabled={toggling}
          onClick={toggleMock}
          className="px-4 py-2 rounded-lg text-xs font-bold text-white shrink-0 transition hover:opacity-90 disabled:opacity-50"
          style={{ backgroundColor: mock?.enabled ? 'var(--hs-rose)' : 'var(--hs-saffron)' }}
        >
          {toggling ? 'Updating...' : mock?.enabled ? 'Disable Mock Data Globally' : 'Enable Mock Data Globally'}
        </button>
      </Card>

      {q.isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4"><SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Candidates" value={d?.total_candidates ?? 0} sub={`${d?.total_applications ?? 0} applications`} icon={<Users className="w-5 h-5" />} accent="indigo" />
            <StatCard label="Employers" value={d?.total_employers ?? 0} sub={`${d?.verified_companies ?? 0} verified`} icon={<Building2 className="w-5 h-5" />} accent="saffron" />
            <StatCard label="Active Jobs" value={d?.active_jobs ?? 0} sub={`${d?.pending_jobs ?? 0} awaiting approval`} icon={<Briefcase className="w-5 h-5" />} accent="jade" />
            <StatCard label="Revenue (INR)" value={`₹${(d?.subscription_revenue_inr ?? 0).toLocaleString('en-IN')}`} sub={`${d?.active_subscriptions ?? 0} active subs`} icon={<CreditCard className="w-5 h-5" />} accent="orchid" />
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Shortlisted" value={d?.shortlisted_candidates ?? 0} icon={<CheckCircle2 className="w-5 h-5" />} accent="saffron" />
            <StatCard label="Interviews" value={d?.total_interviews ?? 0} icon={<Activity className="w-5 h-5" />} accent="indigo" />
            <StatCard label="Open Support" value={d?.open_support_tickets ?? 0} icon={<Ticket className="w-5 h-5" />} accent="jade" />
            <StatCard label="Moderation" value={d?.open_moderation_cases ?? 0} icon={<ShieldAlert className="w-5 h-5" />} accent="rose" />
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <QuickModuleCard title="Licenses" desc="Company & recruiter keys" icon={<KeyRound className="w-5 h-5" />} tone="saffron" onClick={() => nav('/licenses')} />
            <QuickModuleCard title="Marketplace Tabs" desc="Toggle Candidate tabs live" icon={<Database className="w-5 h-5" />} tone="indigo" onClick={() => nav('/candidate-tabs')} />
            <QuickModuleCard title="Monetization" desc="Toggle Models A, B, C & D" icon={<CreditCard className="w-5 h-5" />} tone="orchid" onClick={() => nav('/monetization')} />
            <QuickModuleCard title="AI Engine" desc="Providers, routing & safety" icon={<Sparkles className="w-5 h-5" />} tone="jade" onClick={() => nav('/ai')} />
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-8">
              <h3 className="font-bold text-sm mb-4">Jobs Distribution by Category</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d?.jobs_by_category || []}>
                    <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                      {(d?.jobs_by_category || []).map((_: any, i: number) => <Cell key={i} fill={skinMeta.chartPalette[i % skinMeta.chartPalette.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="lg:col-span-4">
              <h3 className="font-bold text-sm mb-3">Company Verification Mix</h3>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={companyMix} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={78} paddingAngle={4}>
                      <Cell fill={skinMeta.primary} />
                      <Cell fill={skinMeta.secondary} />
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex justify-center gap-3 pt-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: skinMeta.primary }} /> Verified ({d?.verified_companies ?? 0})</span>
                <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: skinMeta.secondary }} /> Pending ({d?.unverified_companies ?? 0})</span>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};

const ButtonLike: React.FC<{ onClick: () => void; primary?: boolean; children: React.ReactNode }> = ({ onClick, primary, children }) => (
  <button
    onClick={onClick}
    className={`px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition ${primary ? 'hs-btn-accent shadow-md' : 'bg-white/15 hover:bg-white/25 border border-white/20 backdrop-blur-sm text-white'}`}
  >
    {children}
  </button>
);
