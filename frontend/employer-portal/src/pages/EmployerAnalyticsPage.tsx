import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
} from 'recharts';
import {
  Award, BarChart3, Briefcase, ChevronLeft, ChevronRight, Clock, Download,
  Eye, Filter, Layers, LayoutGrid, Plus, RefreshCw, Search, Sparkles,
  TrendingUp, Users, UsersRound,
} from 'lucide-react';
import {
  api, Badge, Button, Card, EmptyState, SkeletonCard,
  formatLabel, statusTone, useTheme,
} from '@hiresphere/shared-ui';

type AnalyticsTab = 'overview' | 'pipeline' | 'jobs' | 'team';
type LedgerTab = 'jobs' | 'team';

const TAB_ITEMS: { id: AnalyticsTab; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  { id: 'pipeline', label: 'Funnel & Stages', icon: <Layers className="w-3.5 h-3.5" /> },
  { id: 'jobs', label: 'Jobs Ledger', icon: <Briefcase className="w-3.5 h-3.5" /> },
  { id: 'team', label: 'Team Productivity', icon: <UsersRound className="w-3.5 h-3.5" /> },
];

const WORK_MODE_COLORS = ['#2563EB', '#059669', '#7C3AED', '#EA580C', '#0891B2'];

function initials(name?: string) {
  if (!name) return 'TM';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function shortenStage(label: string) {
  const clean = String(label || '').trim();
  if (clean.length <= 12) return clean;
  return clean.slice(0, 11).trimEnd() + '…';
}

export const EmployerAnalyticsPage: React.FC = () => {
  const { skinMeta } = useTheme();
  const nav = useNavigate();

  const [activeTab, setActiveTab] = useState<AnalyticsTab>('overview');
  const [ledgerTab, setLedgerTab] = useState<LedgerTab>('jobs');
  const [showAllStages, setShowAllStages] = useState(false);
  const [stageView, setStageView] = useState<'bars' | 'chart'>('bars');
  const [selectedPipelineStage, setSelectedPipelineStage] = useState<string | null>(null);

  // Job table filters & pagination
  const [jobQuery, setJobQuery] = useState('');
  const [jobStatus, setJobStatus] = useState<string>('all');
  const [jobPage, setJobPage] = useState(1);
  const [jobPageSize, setJobPageSize] = useState(6);

  // Team table search & pagination
  const [teamQuery, setTeamQuery] = useState('');
  const [teamPage, setTeamPage] = useState(1);
  const [teamPageSize, setTeamPageSize] = useState(6);

  const q = useQuery({
    queryKey: ['emp-analytics'],
    queryFn: () => api.get('/employers/analytics'),
  });

  const d = q.data?.data;
  const s = d?.summary;
  const funnel: any[] = d?.funnel || [];
  const stages: any[] = d?.stage_breakdown || [];
  const sources: any[] = d?.source_breakdown || [];
  const jobPerf: any[] = d?.job_performance || [];
  const recruiters: any[] = d?.recruiter_productivity || [];
  const workModes: any[] = d?.work_mode_mix || [];
  const categories: any[] = d?.category_mix || [];

  const totalWorkModeCount = Math.max(1, workModes.reduce((acc, w) => acc + Number(w.count || 0), 0));
  const totalCategoryCount = Math.max(1, categories.reduce((acc, c) => acc + Number(c.count || 0), 0));
  const totalSourceApps = sources.reduce((acc, src) => acc + Number(src.count || 0), 0);
  const maxViews = Math.max(1, ...jobPerf.map((j) => Number(j.views || 0)));
  const maxStageCount = Math.max(1, ...stages.map((st) => Number(st.count || 0)));
  const maxRecruiterLoad = Math.max(
    1,
    ...recruiters.map((r) => Number(r.jobs_owned || 0) + Number(r.applications_assigned || 0) + Number(r.interviews_scheduled || 0))
  );

  const displayedStages = useMemo(() => {
    const activeOnly = stages.filter((st) => Number(st.count || 0) > 0);
    if (showAllStages) return stages;
    return activeOnly.length > 0 ? activeOnly : stages.slice(0, 6);
  }, [stages, showAllStages]);

  const filteredJobs = useMemo(() => {
    const needle = jobQuery.trim().toLowerCase();
    return jobPerf.filter((j) => {
      if (jobStatus !== 'all' && j.status !== jobStatus) return false;
      if (!needle) return true;
      return [j.title, j.reference_id, j.city, j.work_mode].some((v) =>
        String(v || '').toLowerCase().includes(needle)
      );
    });
  }, [jobPerf, jobQuery, jobStatus]);

  const filteredTeam = useMemo(() => {
    const needle = teamQuery.trim().toLowerCase();
    return recruiters.filter((r) => {
      if (!needle) return true;
      return [r.full_name, r.email, r.role_code].some((v) =>
        String(v || '').toLowerCase().includes(needle)
      );
    });
  }, [recruiters, teamQuery]);

  // Pagination helpers
  const jobTotalPages = Math.max(1, Math.ceil(filteredJobs.length / jobPageSize));
  const safeJobPage = Math.min(jobPage, jobTotalPages);
  const jobStart = (safeJobPage - 1) * jobPageSize;
  const pagedJobs = filteredJobs.slice(jobStart, jobStart + jobPageSize);

  const teamTotalPages = Math.max(1, Math.ceil(filteredTeam.length / teamPageSize));
  const safeTeamPage = Math.min(teamPage, teamTotalPages);
  const teamStart = (safeTeamPage - 1) * teamPageSize;
  const pagedTeam = filteredTeam.slice(teamStart, teamStart + teamPageSize);

  useEffect(() => {
    setJobPage(1);
  }, [jobQuery, jobStatus, jobPageSize]);

  useEffect(() => {
    setTeamPage(1);
  }, [teamQuery, teamPageSize]);

  const exportCsv = () => {
    const header = ['Reference ID', 'Job Title', 'Status', 'City', 'Work Mode', 'Views', 'Applications', 'View->Apply %', 'Shortlisted', 'Offers'];
    const lines = jobPerf.map((j) =>
      [j.reference_id, `"${(j.title || '').replace(/"/g, '""')}"`, j.status, j.city, j.work_mode, j.views, j.applications, j.view_to_apply_pct, j.shortlisted, j.offers].join(',')
    );
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(d?.company_name || 'hiresphere').toLowerCase().replace(/\s+/g, '-')}-recruitment-analytics.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderPagination = (
    total: number,
    page: number,
    totalPages: number,
    pageSize: number,
    startIdx: number,
    onPage: (p: number) => void,
    onSize: (sz: number) => void,
    noun: string
  ) => {
    if (total === 0) return null;
    const from = startIdx + 1;
    const to = Math.min(startIdx + pageSize, total);
    const pages: (number | 'dots')[] = [];
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (page > 3) pages.push('dots');
      for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) pages.push(i);
      if (page < totalPages - 2) pages.push('dots');
      pages.push(totalPages);
    }
    return (
      <div
        className="px-4 py-2.5 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
        style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}
      >
        <div className="flex items-center gap-3 flex-wrap">
          <span style={{ color: 'var(--hs-muted)' }}>
            Showing <strong className="font-mono-num" style={{ color: 'var(--hs-ink)' }}>{from}–{to}</strong> of{' '}
            <strong className="font-mono-num" style={{ color: 'var(--hs-ink)' }}>{total}</strong> {noun}
          </span>
          <label className="inline-flex items-center gap-1.5" style={{ color: 'var(--hs-muted)' }}>
            <span>Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => onSize(Number(e.target.value))}
              className="rounded-lg border px-1.5 py-0.5 text-xs font-bold outline-none"
              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
            >
              {[5, 6, 8, 12, 20].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onPage(Math.max(1, page - 1))}
            disabled={page <= 1}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border font-bold disabled:opacity-40"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
          >
            <ChevronLeft className="w-3.5 h-3.5" /> Prev
          </button>
          {pages.map((p, idx) =>
            p === 'dots' ? (
              <span key={`d-${idx}`} className="px-1 font-bold" style={{ color: 'var(--hs-muted)' }}>…</span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPage(p)}
                className="min-w-[28px] h-[28px] rounded-lg border font-mono-num font-bold transition"
                style={
                  page === p
                    ? { backgroundColor: 'var(--hs-ink)', borderColor: 'var(--hs-ink)', color: '#fff' }
                    : { backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }
                }
              >
                {p}
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => onPage(Math.min(totalPages, page + 1))}
            disabled={page >= totalPages}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border font-bold disabled:opacity-40"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
          >
            Next <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  /* ── Reusable Sections ── */
  const funnelCard = (
    <Card className="p-5 flex flex-col justify-between gap-4 h-full">
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-extrabold text-sm">Hiring Funnel Conversion</h3>
            <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Stage-by-stage progression across all applications</p>
          </div>
          <Badge tone="saffron">Live DB</Badge>
        </div>

        {(s?.total_applications ?? 0) === 0 ? (
          <div
            className="h-48 flex items-center justify-center text-xs text-center rounded-xl border border-dashed px-4"
            style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
          >
            No applications received yet — funnel steps populate automatically once candidates apply.
          </div>
        ) : (
          <div className="space-y-2.5">
            {funnel.map((step, i) => {
              const color = skinMeta.chartPalette[i % skinMeta.chartPalette.length];
              const prevCount = i > 0 ? Number(funnel[i - 1]?.count || 0) : null;
              const stepConv = prevCount && prevCount > 0 ? Math.round((Number(step.count || 0) / prevCount) * 100) : null;
              return (
                <div key={step.stage} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-md font-mono-num text-[10px] font-extrabold flex items-center justify-center shrink-0" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-ink)' }}>
                        {i + 1}
                      </span>
                      <span className="font-bold truncate">{step.stage}</span>
                      {stepConv !== null && (
                        <span className="text-[10px] font-mono-num font-bold px-1.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>
                          {stepConv}% of prev
                        </span>
                      )}
                    </div>
                    <span className="font-mono-num font-extrabold shrink-0">
                      {step.count} <span className="font-semibold" style={{ color: 'var(--hs-muted)' }}>({step.pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${step.count > 0 ? Math.max(6, step.pct) : 0}%`, backgroundColor: color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="pt-3 border-t grid grid-cols-3 gap-2 text-center" style={{ borderColor: 'var(--hs-border)' }}>
        <div className="rounded-xl py-2" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
          <div className="text-[9.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>View → Apply</div>
          <div className="font-mono-num font-extrabold text-sm">{s?.view_to_apply_pct ?? 0}%</div>
        </div>
        <div className="rounded-xl py-2" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
          <div className="text-[9.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Shortlisted</div>
          <div className="font-mono-num font-extrabold text-sm" style={{ color: 'var(--hs-saffron)' }}>{s?.shortlisted ?? 0}</div>
        </div>
        <div className="rounded-xl py-2" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
          <div className="text-[9.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Hire Rate</div>
          <div className="font-mono-num font-extrabold text-sm" style={{ color: 'var(--hs-jade)' }}>{s?.conversion_rate_pct ?? 0}%</div>
        </div>
      </div>
    </Card>
  );

  const sourceCard = (
    <Card className="p-5 flex flex-col justify-between gap-4 h-full">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-extrabold text-sm">Source Effectiveness</h3>
          <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Channel attribution &amp; shortlist yield</p>
        </div>
        <Badge tone="indigo">{sources.length} channels</Badge>
      </div>

      {sources.length === 0 ? (
        <div
          className="flex-1 min-h-[180px] flex items-center justify-center text-xs text-center rounded-xl border border-dashed"
          style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
        >
          No source attribution data yet.
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-between gap-4">
          <div className="relative h-44 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={sources} dataKey="count" nameKey="source" cx="50%" cy="50%" innerRadius={54} outerRadius={78} paddingAngle={4} stroke="none">
                  {sources.map((_, i) => (
                    <Cell key={i} fill={skinMeta.chartPalette[i % skinMeta.chartPalette.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(val: any, name: any) => [val, formatLabel(String(name))]} />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <div className="font-mono-num text-2xl font-extrabold leading-none" style={{ color: 'var(--hs-ink)' }}>{totalSourceApps}</div>
              <div className="text-[10px] font-bold uppercase tracking-wider mt-0.5" style={{ color: 'var(--hs-muted)' }}>Total Apps</div>
            </div>
          </div>

          <div className="space-y-2.5">
            {sources.map((src, i) => {
              const color = skinMeta.chartPalette[i % skinMeta.chartPalette.length];
              const share = totalSourceApps > 0 ? Math.round((Number(src.count || 0) / totalSourceApps) * 100) : 0;
              return (
                <div key={src.source} className="p-2.5 rounded-xl border space-y-1.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 font-bold">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                      {formatLabel(src.source)}
                    </span>
                    <div className="flex items-center gap-3 font-mono-num text-[11px]">
                      <span><strong>{src.count}</strong> apps ({share}%)</span>
                      <span style={{ color: 'var(--hs-muted)' }}>{src.shortlisted} short</span>
                      <span className="font-extrabold" style={{ color: src.conversion_pct > 0 ? '#047857' : 'var(--hs-muted)' }}>{src.conversion_pct}%</span>
                    </div>
                  </div>
                  <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-solid)' }}>
                    <div className="h-full rounded-full" style={{ width: `${Math.max(4, share)}%`, backgroundColor: color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );

  const stageCard = (
    <Card className="p-5 flex flex-col justify-between gap-4 h-full">
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-extrabold text-sm">ATS Pipeline Stage Distribution</h3>
            <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
              {showAllStages ? `Showing all ${stages.length} configured stages` : `Active stages with candidates (${stages.filter((st) => st.count > 0).length} of ${stages.length})`}
            </p>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="inline-flex p-0.5 rounded-lg border text-[11px] font-bold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
              <button
                type="button"
                onClick={() => setShowAllStages(false)}
                className="px-2 py-1 rounded-md transition"
                style={!showAllStages ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}
              >
                Active
              </button>
              <button
                type="button"
                onClick={() => setShowAllStages(true)}
                className="px-2 py-1 rounded-md transition"
                style={showAllStages ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}
              >
                All ({stages.length})
              </button>
            </div>
            <div className="inline-flex p-0.5 rounded-lg border text-[11px] font-bold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
              <button
                type="button"
                onClick={() => setStageView('bars')}
                className="px-2 py-1 rounded-md transition"
                style={stageView === 'bars' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}
              >
                List
              </button>
              <button
                type="button"
                onClick={() => setStageView('chart')}
                className="px-2 py-1 rounded-md transition"
                style={stageView === 'chart' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}
              >
                <BarChart3 className="w-3.5 h-3.5" />
              </button>
            </div>
            <Link to="/pipeline" className="text-[11.5px] font-bold hover:underline ml-1" style={{ color: 'var(--hs-saffron)' }}>
              Open Pipeline →
            </Link>
          </div>
        </div>

        {stages.length === 0 ? (
          <div className="h-44 flex items-center justify-center text-xs rounded-xl border border-dashed" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
            No stages configured.
          </div>
        ) : stageView === 'bars' ? (
          <div className="grid sm:grid-cols-2 gap-2.5">
            {displayedStages.map((st, i) => {
              const count = Number(st.count || 0);
              const pct = Math.round((count / maxStageCount) * 100);
              const color = st.color || skinMeta.chartPalette[i % skinMeta.chartPalette.length];
              return (
                <div
                  key={st.code || st.stage || i}
                  className="p-3 rounded-xl border space-y-2"
                  style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 font-bold truncate" title={st.stage}>
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                      <span className="truncate">{st.stage}</span>
                    </span>
                    <span className="font-mono-num font-extrabold text-sm shrink-0">{count}</span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-solid)' }}>
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: count > 0 ? `${Math.max(8, pct)}%` : '0%', backgroundColor: color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={displayedStages} margin={{ bottom: 26, left: -12, right: 8, top: 6 }}>
                <XAxis
                  dataKey="stage"
                  tickFormatter={shortenStage}
                  tick={{ fontSize: 10.5 }}
                  interval={0}
                  angle={-22}
                  textAnchor="end"
                  height={48}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: any) => [val, 'Candidates']} />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={42}>
                  {displayedStages.map((st, i) => (
                    <Cell key={st.code || i} fill={st.color || skinMeta.chartPalette[i % skinMeta.chartPalette.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="pt-3 border-t flex items-center justify-between text-[11px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
        <span>Total candidates in active ATS stages: <strong className="font-mono-num" style={{ color: 'var(--hs-ink)' }}>{stages.reduce((a, b) => a + Number(b.count || 0), 0)}</strong></span>
        <span className="font-semibold">Tip: Switch to <strong style={{ color: 'var(--hs-ink)' }}>All</strong> to inspect empty stages</span>
      </div>
    </Card>
  );

  const jobMixCard = (
    <Card className="p-5 flex flex-col justify-between gap-4 h-full">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-extrabold text-sm">Job Mix Breakdown</h3>
            <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Work mode &amp; functional distribution</p>
          </div>
          <span className="font-mono-num text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-ink)' }}>
            {s?.total_jobs ?? jobPerf.length} jobs
          </span>
        </div>

        {/* Stacked Work Mode Bar */}
        <div className="space-y-2">
          <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>By Work Mode</div>
          {workModes.length === 0 ? (
            <p className="text-xs opacity-60">No jobs yet.</p>
          ) : (
            <>
              <div className="h-3 rounded-full overflow-hidden flex gap-0.5" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                {workModes.map((wm, i) => {
                  const pct = (Number(wm.count || 0) / totalWorkModeCount) * 100;
                  return (
                    <div
                      key={wm.mode}
                      style={{ width: `${Math.max(4, pct)}%`, backgroundColor: WORK_MODE_COLORS[i % WORK_MODE_COLORS.length] }}
                      title={`${formatLabel(wm.mode)}: ${wm.count} (${Math.round(pct)}%)`}
                    />
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-2">
                {workModes.map((wm, i) => {
                  const pct = Math.round((Number(wm.count || 0) / totalWorkModeCount) * 100);
                  return (
                    <span
                      key={wm.mode}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold"
                      style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
                    >
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: WORK_MODE_COLORS[i % WORK_MODE_COLORS.length] }} />
                      {formatLabel(wm.mode)}: <span className="font-mono-num">{wm.count}</span>
                      <span className="font-normal" style={{ color: 'var(--hs-muted)' }}>({pct}%)</span>
                    </span>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Category Progress Bars */}
        <div className="space-y-2.5 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
          <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>By Category</div>
          {categories.length === 0 ? (
            <p className="text-xs opacity-60">No jobs yet.</p>
          ) : (
            <div className="space-y-2.5">
              {categories.map((cat, i) => {
                const pct = Math.round((Number(cat.count || 0) / totalCategoryCount) * 100);
                const color = skinMeta.chartPalette[i % skinMeta.chartPalette.length];
                return (
                  <div key={cat.category} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">{cat.category}</span>
                      <span className="font-mono-num font-bold shrink-0">
                        {cat.count} <span className="font-normal" style={{ color: 'var(--hs-muted)' }}>({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                      <div className="h-full rounded-full" style={{ width: `${Math.max(6, pct)}%`, backgroundColor: color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="pt-3 border-t grid grid-cols-3 gap-2 text-center" style={{ borderColor: 'var(--hs-border)' }}>
        <div className="rounded-xl py-1.5" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
          <div className="text-[9.5px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Published</div>
          <div className="font-mono-num font-extrabold text-sm" style={{ color: '#047857' }}>{s?.published_jobs ?? 0}</div>
        </div>
        <div className="rounded-xl py-1.5" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
          <div className="text-[9.5px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Drafts</div>
          <div className="font-mono-num font-extrabold text-sm">{s?.draft_jobs ?? 0}</div>
        </div>
        <div className="rounded-xl py-1.5" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
          <div className="text-[9.5px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Pending</div>
          <div className="font-mono-num font-extrabold text-sm" style={{ color: 'var(--hs-saffron)' }}>{s?.pending_jobs ?? 0}</div>
        </div>
      </div>
    </Card>
  );

  const jobsTableCard = (
    <Card className="p-0 overflow-hidden">
      <div className="px-5 py-3.5 border-b flex flex-col md:flex-row md:items-center justify-between gap-3" style={{ borderColor: 'var(--hs-border)' }}>
        <div className="flex items-center gap-2.5 flex-wrap">
          <h3 className="font-extrabold text-sm">Job Performance Breakdown</h3>
          <span className="font-mono-num text-[10.5px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>
            {filteredJobs.length} / {jobPerf.length}
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              value={jobQuery}
              onChange={(e) => setJobQuery(e.target.value)}
              placeholder="Search title, ID, city…"
              className="pl-8 pr-3 py-1.5 rounded-lg border text-xs outline-none w-48"
              style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
            />
          </div>
          <div className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            <Filter className="w-3 h-3 opacity-60" />
            <select
              value={jobStatus}
              onChange={(e) => setJobStatus(e.target.value)}
              className="bg-transparent font-bold outline-none"
              style={{ color: 'var(--hs-ink)' }}
            >
              <option value="all">All Status</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <Link to="/jobs" className="text-xs font-bold hover:underline ml-1" style={{ color: 'var(--hs-saffron)' }}>All Jobs →</Link>
        </div>
      </div>

      {filteredJobs.length === 0 ? (
        <p className="p-8 text-xs text-center" style={{ color: 'var(--hs-muted)' }}>No matching jobs found.</p>
      ) : (
        <div className="overflow-hidden">
          <table className="w-full table-fixed text-xs text-left border-collapse">
            <thead>
              <tr className="border-b uppercase text-[10px] font-bold tracking-wider" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <th className="px-5 py-2.5 w-[35%]">Role &amp; Reference</th>
                <th className="px-3 py-2.5 w-[12%] text-center">Status</th>
                <th className="px-3 py-2.5 w-[19%]">Views Reach</th>
                <th className="px-2 py-2.5 w-[9%] text-right">Apps</th>
                <th className="px-2 py-2.5 w-[9%] text-right">V→A %</th>
                <th className="px-2 py-2.5 w-[8%] text-right">Short</th>
                <th className="px-5 py-2.5 w-[8%] text-right">Offers</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
              {pagedJobs.map((j) => {
                const viewPct = Math.round((Number(j.views || 0) / maxViews) * 100);
                return (
                  <tr key={j.id} className="hover:bg-black/[0.02] transition align-middle">
                    <td className="px-5 py-3 min-w-0">
                      <div className="font-bold text-[12.5px] truncate" title={j.title}>{j.title}</div>
                      <div className="text-[10.5px] font-mono-num truncate" style={{ color: 'var(--hs-muted)' }}>
                        {j.reference_id} · {j.city} · {formatLabel(j.work_mode)}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center"><Badge tone={statusTone(j.status)}>{formatLabel(j.status)}</Badge></td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                          <div className="h-full rounded-full" style={{ width: `${j.views > 0 ? Math.max(5, viewPct) : 0}%`, backgroundColor: '#2563EB' }} />
                        </div>
                        <span className="font-mono-num font-semibold w-8 text-right">{j.views}</span>
                      </div>
                    </td>
                    <td className="px-2 py-3 text-right font-mono-num font-extrabold">{j.applications}</td>
                    <td className="px-2 py-3 text-right font-mono-num">{j.view_to_apply_pct}%</td>
                    <td className="px-2 py-3 text-right font-mono-num">{j.shortlisted}</td>
                    <td className="px-5 py-3 text-right">
                      <span
                        className="font-mono-num font-extrabold px-2 py-0.5 rounded-full text-[11px]"
                        style={{
                          backgroundColor: j.offers > 0 ? 'var(--hs-jade-soft)' : 'var(--hs-surface-alt)',
                          color: j.offers > 0 ? '#047857' : 'var(--hs-muted)',
                        }}
                      >
                        {j.offers}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {renderPagination(filteredJobs.length, safeJobPage, jobTotalPages, jobPageSize, jobStart, setJobPage, setJobPageSize, 'jobs')}
    </Card>
  );

  const teamTableCard = (
    <Card className="p-0 overflow-hidden">
      <div className="px-5 py-3.5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ borderColor: 'var(--hs-border)' }}>
        <div className="flex items-center gap-2.5">
          <h3 className="font-extrabold text-sm">Recruiter &amp; Team Productivity</h3>
          <span className="font-mono-num text-[10.5px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>
            {filteredTeam.length} / {recruiters.length}
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              value={teamQuery}
              onChange={(e) => setTeamQuery(e.target.value)}
              placeholder="Search member or role…"
              className="pl-8 pr-3 py-1.5 rounded-lg border text-xs outline-none w-48"
              style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
            />
          </div>
          <Link to="/team" className="text-xs font-bold hover:underline" style={{ color: 'var(--hs-saffron)' }}>Manage Team →</Link>
        </div>
      </div>

      {filteredTeam.length === 0 ? (
        <p className="p-8 text-xs text-center" style={{ color: 'var(--hs-muted)' }}>No matching team members found.</p>
      ) : (
        <div className="overflow-hidden">
          <table className="w-full table-fixed text-xs text-left border-collapse">
            <thead>
              <tr className="border-b uppercase text-[10px] font-bold tracking-wider" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <th className="px-5 py-2.5 w-[29%]">Member</th>
                <th className="px-3 py-2.5 w-[15%]">Role</th>
                <th className="px-3 py-2.5 w-[16%]">Activity Load</th>
                <th className="px-2 py-2.5 w-[9%] text-right">Jobs</th>
                <th className="px-2 py-2.5 w-[9%] text-right">Assigned</th>
                <th className="px-2 py-2.5 w-[8%] text-right">Short</th>
                <th className="px-2 py-2.5 w-[7%] text-right">IVs</th>
                <th className="px-5 py-2.5 w-[7%] text-right">Hires</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
              {pagedTeam.map((r, i) => {
                const load = Number(r.jobs_owned || 0) + Number(r.applications_assigned || 0) + Number(r.interviews_scheduled || 0);
                const loadPct = Math.round((load / maxRecruiterLoad) * 100);
                const avColor = skinMeta.chartPalette[i % skinMeta.chartPalette.length];
                return (
                  <tr key={r.user_id} className="hover:bg-black/[0.02] transition align-middle">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-8 h-8 rounded-full text-[11px] font-extrabold text-white flex items-center justify-center shrink-0"
                          style={{ backgroundColor: avColor }}
                        >
                          {initials(r.full_name)}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-[12.5px] truncate">{r.full_name}</div>
                          <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{r.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3"><Badge tone="neutral">{formatLabel(r.role_code)}</Badge></td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                          <div className="h-full rounded-full" style={{ width: `${load > 0 ? Math.max(8, loadPct) : 0}%`, backgroundColor: avColor }} />
                        </div>
                        <span className="font-mono-num text-[11px] font-semibold w-5 text-right">{load}</span>
                      </div>
                    </td>
                    <td className="px-2 py-3 text-right font-mono-num">{r.jobs_owned}</td>
                    <td className="px-2 py-3 text-right font-mono-num">{r.applications_assigned}</td>
                    <td className="px-2 py-3 text-right font-mono-num">{r.shortlisted}</td>
                    <td className="px-2 py-3 text-right font-mono-num">{r.interviews_scheduled}</td>
                    <td className="px-5 py-3 text-right font-mono-num font-extrabold" style={{ color: r.hires > 0 ? '#047857' : 'var(--hs-muted)' }}>
                      {r.hires}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {renderPagination(filteredTeam.length, safeTeamPage, teamTotalPages, teamPageSize, teamStart, setTeamPage, setTeamPageSize, 'members')}
    </Card>
  );

  return (
    <div className="space-y-4 w-full">
      {/* Compact Header Banner */}
      <div
        className="rounded-2xl border px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
      >
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-indigo-soft)', color: 'var(--hs-indigo)' }}>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Recruitment Intelligence
            </span>
            {d?.company_name && (
              <span className="text-[11px] font-bold" style={{ color: 'var(--hs-muted)' }}>
                {d.company_name}{d?.mock_data_enabled === false ? ' · Live Data Only' : ''}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>
            Recruitment Analytics
          </h1>
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
            Real-time hiring funnel conversion, source yield, stage velocity, recruiter productivity, and job performance.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Button variant="outline" size="sm" onClick={() => q.refetch()}>
            <RefreshCw className={`w-3.5 h-3.5 ${q.isFetching ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          {jobPerf.length > 0 && (
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <Download className="w-3.5 h-3.5" /> Export CSV
            </Button>
          )}
          <Button variant="saffron" size="sm" onClick={() => nav('/jobs/new')}>
            <Plus className="w-3.5 h-3.5" /> Post Job
          </Button>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl border"
          style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
        >
          {TAB_ITEMS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap"
                style={
                  active
                    ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 3px rgba(15,23,42,0.10)' }
                    : { color: 'var(--hs-muted)' }
                }
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </div>
        <div className="text-[11px] font-semibold" style={{ color: 'var(--hs-muted)' }}>
          {s?.total_jobs ?? 0} jobs · {s?.total_applications ?? 0} applicants · {recruiters.length} team members
        </div>
      </div>

      {q.isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
        </div>
      ) : q.isError ? (
        <Card className="p-8 text-center space-y-3">
          <div className="font-bold text-sm" style={{ color: 'var(--hs-rose)' }}>
            Unable to load recruitment analytics
          </div>
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
            {(q.error as any)?.message || 'Please check your session permissions and try again.'}
          </p>
          <Button variant="saffron" size="sm" onClick={() => q.refetch()}>Retry</Button>
        </Card>
      ) : (
        <>
          {/* Single Tight 6-Tile KPI Strip (Overview / Jobs / Team) */}
          {activeTab !== 'pipeline' && (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
              {[
                { label: 'Job Views', val: s?.total_views ?? 0, sub: `${s?.view_to_apply_pct ?? 0}% view → apply`, color: '#1E293B', soft: 'rgba(30,41,59,0.10)', icon: <Eye className="w-4 h-4" /> },
                { label: 'Applications', val: s?.total_applications ?? 0, sub: `${s?.shortlisted ?? 0} shortlisted`, color: '#2563EB', soft: 'rgba(37,99,235,0.12)', icon: <Users className="w-4 h-4" /> },
                { label: 'Avg Match', val: `${s?.avg_match_score ?? 0}%`, sub: `${s?.interviews_total ?? 0} IVs (${s?.interviews_completed ?? 0} done)`, color: '#7C3AED', soft: 'rgba(124,58,237,0.12)', icon: <Sparkles className="w-4 h-4" /> },
                { label: 'Offers / Hires', val: `${s?.offers_released ?? 0} / ${s?.hires ?? 0}`, sub: `${s?.conversion_rate_pct ?? 0}% hire rate`, color: '#059669', soft: 'rgba(5,150,105,0.12)', icon: <Award className="w-4 h-4" /> },
                { label: 'Active Jobs', val: `${s?.published_jobs ?? 0} / ${s?.total_jobs ?? 0}`, sub: `${s?.draft_jobs ?? 0} draft · ${s?.pending_jobs ?? 0} pend`, color: '#EA580C', soft: 'rgba(234,88,12,0.12)', icon: <Briefcase className="w-4 h-4" /> },
                { label: 'Time to Hire', val: s?.avg_time_to_hire_days !== null && s?.avg_time_to_hire_days !== undefined ? `${s.avg_time_to_hire_days}d` : '—', sub: s?.hires ? 'Avg offer to hire' : 'No hires yet', color: '#0891B2', soft: 'rgba(8,145,178,0.12)', icon: <Clock className="w-4 h-4" /> },
              ].map((k) => (
                <div
                  key={k.label}
                  className="rounded-2xl border p-3.5 flex flex-col justify-between gap-2 relative overflow-hidden"
                  style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider truncate" style={{ color: 'var(--hs-muted)' }}>{k.label}</span>
                    <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: k.soft, color: k.color }}>
                      {k.icon}
                    </span>
                  </div>
                  <div>
                    <div className="text-xl font-extrabold font-mono-num leading-tight" style={{ color: 'var(--hs-ink)' }}>{k.val}</div>
                    <div className="text-[10.5px] truncate mt-0.5" style={{ color: 'var(--hs-muted)' }}>{k.sub}</div>
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 h-[3px]" style={{ backgroundColor: k.color, opacity: 0.75 }} />
                </div>
              ))}
            </div>
          )}

          {/* Empty workspace banner */}
          {(s?.total_jobs ?? 0) === 0 && (s?.total_applications ?? 0) === 0 && (
            <EmptyState
              title="No hiring activity yet"
              description="Publish your first job posting to start tracking candidate views, funnel conversion, source effectiveness, and recruiter productivity in real time."
              action={<Button variant="saffron" onClick={() => nav('/jobs/new')}><Plus className="w-4 h-4" /> Post Your First Job</Button>}
            />
          )}

          {activeTab === 'overview' && (
            <>
              {/* Row 1: Equal-Height Funnel + Source */}
              <div className="grid lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-7">{funnelCard}</div>
                <div className="lg:col-span-5">{sourceCard}</div>
              </div>

              {/* Row 2: Equal-Height Pipeline Stages + Job Mix */}
              <div className="grid lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-8">{stageCard}</div>
                <div className="lg:col-span-4">{jobMixCard}</div>
              </div>

              {/* Row 3: Combined Tabbed Bottom Ledger (Zero Scroll + Pagination) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div
                    className="inline-flex items-center gap-1 p-1 rounded-xl border"
                    style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setLedgerTab('jobs')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition"
                      style={
                        ledgerTab === 'jobs'
                          ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 2px rgba(15,23,42,0.08)' }
                          : { color: 'var(--hs-muted)' }
                      }
                    >
                      <Briefcase className="w-3.5 h-3.5" /> Job Performance ({jobPerf.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLedgerTab('team')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition"
                      style={
                        ledgerTab === 'team'
                          ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 2px rgba(15,23,42,0.08)' }
                          : { color: 'var(--hs-muted)' }
                      }
                    >
                      <TrendingUp className="w-3.5 h-3.5" /> Recruiter &amp; Team ({recruiters.length})
                    </button>
                  </div>
                </div>
                {ledgerTab === 'jobs' ? jobsTableCard : teamTableCard}
              </div>
            </>
          )}

          {activeTab === 'pipeline' && (() => {
            const totalInStages = stages.reduce((a, b) => a + Number(b.count || 0), 0);
            const activeStageCount = stages.filter((st) => Number(st.count || 0) > 0).length;
            const totalApps = Number(s?.total_applications ?? 0);
            const offersCount = Number(s?.offers_released ?? 0);
            const hiresCount = Number(s?.hires ?? 0);
            const dropOffPct = totalApps > 0 ? Math.max(0, Math.round(((totalApps - hiresCount) / totalApps) * 100)) : 0;
            const selectedStageObj =
              stages.find((st) => (st.code || st.stage) === selectedPipelineStage) ||
              stages.find((st) => Number(st.count || 0) > 0) ||
              stages[0];

            return (
              <div className="space-y-4">
                {/* Pipeline-Focused Header KPIs */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    { label: 'Total Funnel Volume', val: totalApps, sub: `${s?.shortlisted ?? 0} shortlisted`, color: '#2563EB' },
                    { label: 'Active ATS Stages', val: `${activeStageCount} / ${stages.length}`, sub: `${totalInStages} candidates placed`, color: '#7C3AED' },
                    { label: 'Offer Conversion', val: `${totalApps > 0 ? Math.round((offersCount / totalApps) * 100) : 0}%`, sub: `${offersCount} offer(s) released`, color: '#059669' },
                    { label: 'Funnel Drop-off', val: `${dropOffPct}%`, sub: `${hiresCount} hired so far`, color: '#EA580C' },
                  ].map((m) => (
                    <Card key={m.label} className="p-4 space-y-1 relative overflow-hidden">
                      <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{m.label}</div>
                      <div className="text-2xl font-extrabold font-mono-num" style={{ color: 'var(--hs-ink)' }}>{m.val}</div>
                      <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{m.sub}</div>
                      <div className="absolute top-0 left-0 bottom-0 w-1" style={{ backgroundColor: m.color }} />
                    </Card>
                  ))}
                </div>

                {/* Interactive Horizontal Funnel Flow */}
                <Card className="p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-extrabold text-sm">Interactive Funnel Flow</h3>
                      <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>End-to-end step-by-step progression from application to hire</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => nav('/pipeline')}>
                      Open Kanban Pipeline →
                    </Button>
                  </div>

                  {funnel.length === 0 ? (
                    <div className="py-8 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>No funnel data yet.</div>
                  ) : (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                      {funnel.map((step, i) => {
                        const color = skinMeta.chartPalette[i % skinMeta.chartPalette.length];
                        const prev = i > 0 ? Number(funnel[i - 1]?.count || 0) : null;
                        const convFromPrev = prev && prev > 0 ? Math.round((Number(step.count || 0) / prev) * 100) : 100;
                        const dropped = prev !== null ? Math.max(0, prev - Number(step.count || 0)) : 0;
                        return (
                          <div
                            key={step.stage}
                            className="rounded-xl border p-3.5 flex flex-col justify-between gap-3 relative"
                            style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-mono-num font-extrabold px-1.5 py-0.5 rounded bg-white border" style={{ borderColor: 'var(--hs-border)', color }}>
                                STEP {i + 1}
                              </span>
                              <span className="text-[10px] font-mono-num font-bold" style={{ color: 'var(--hs-muted)' }}>
                                {step.pct}%
                              </span>
                            </div>
                            <div>
                              <div className="text-xs font-extrabold leading-tight" style={{ color: 'var(--hs-ink)' }}>{step.stage}</div>
                              <div className="text-2xl font-extrabold font-mono-num mt-1" style={{ color }}>{step.count}</div>
                            </div>
                            <div className="space-y-1">
                              <div className="h-1.5 rounded-full overflow-hidden bg-white">
                                <div className="h-full rounded-full" style={{ width: `${step.count > 0 ? Math.max(8, step.pct) : 0}%`, backgroundColor: color }} />
                              </div>
                              <div className="text-[10px] font-semibold" style={{ color: 'var(--hs-muted)' }}>
                                {i === 0 ? 'Entry volume' : `${convFromPrev}% kept · ${dropped} drop`}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>

                {/* Stage Inspector Split: Full Bar Chart + Stage Detail Ledger */}
                <div className="grid lg:grid-cols-12 gap-4 items-stretch">
                  <Card className="lg:col-span-7 p-5 flex flex-col gap-3.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <h3 className="font-extrabold text-sm">Stage Volume Chart</h3>
                        <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Click any stage on the right to inspect share &amp; pipeline status</p>
                      </div>
                      <div className="inline-flex p-0.5 rounded-lg border text-[11px] font-bold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                        <button
                          type="button"
                          onClick={() => setShowAllStages(false)}
                          className="px-2 py-1 rounded-md transition"
                          style={!showAllStages ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}
                        >
                          Active Only
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAllStages(true)}
                          className="px-2 py-1 rounded-md transition"
                          style={showAllStages ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}
                        >
                          All ({stages.length})
                        </button>
                      </div>
                    </div>

                    <div className="h-64 flex-1">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={displayedStages} margin={{ bottom: 28, left: -12, right: 8, top: 8 }}>
                          <XAxis dataKey="stage" tickFormatter={shortenStage} tick={{ fontSize: 10.5 }} interval={0} angle={-22} textAnchor="end" height={50} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                          <Tooltip formatter={(val: any) => [val, 'Candidates']} />
                          <Bar dataKey="count" radius={[8, 8, 0, 0]} maxBarSize={48}>
                            {displayedStages.map((st, i) => (
                              <Cell key={st.code || i} fill={st.color || skinMeta.chartPalette[i % skinMeta.chartPalette.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    {selectedStageObj && (
                      <div
                        className="p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs"
                        style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: selectedStageObj.color || '#2563EB' }} />
                          <div>
                            <div className="font-extrabold" style={{ color: 'var(--hs-ink)' }}>{selectedStageObj.stage}</div>
                            <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                              <strong className="font-mono-num" style={{ color: 'var(--hs-ink)' }}>{selectedStageObj.count}</strong> candidate(s) ·{' '}
                              {totalInStages > 0 ? Math.round((Number(selectedStageObj.count || 0) / totalInStages) * 100) : 0}% of active pipeline
                            </div>
                          </div>
                        </div>
                        <Link to="/pipeline">
                          <Button size="sm" variant="saffron">Inspect in Kanban →</Button>
                        </Link>
                      </div>
                    )}
                  </Card>

                  <Card className="lg:col-span-5 p-0 overflow-hidden flex flex-col">
                    <div className="px-4 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
                      <div>
                        <h3 className="font-extrabold text-sm">All ATS Stages ({stages.length})</h3>
                        <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Select a stage to inspect details</p>
                      </div>
                    </div>
                    <div className="divide-y flex-1 overflow-y-auto max-h-[360px]" style={{ borderColor: 'var(--hs-border)' }}>
                      {stages.map((st, i) => {
                        const key = st.code || st.stage;
                        const active = (selectedStageObj?.code || selectedStageObj?.stage) === key;
                        const count = Number(st.count || 0);
                        const share = totalInStages > 0 ? Math.round((count / totalInStages) * 100) : 0;
                        const color = st.color || skinMeta.chartPalette[i % skinMeta.chartPalette.length];
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setSelectedPipelineStage(key)}
                            className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left text-xs transition"
                            style={{
                              backgroundColor: active ? 'var(--hs-indigo-soft)' : 'transparent',
                            }}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                              <span className="font-bold truncate">{st.stage}</span>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <div className="w-16 h-1.5 rounded-full overflow-hidden hidden sm:block" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                                <div className="h-full rounded-full" style={{ width: count > 0 ? `${Math.max(10, share)}%` : '0%', backgroundColor: color }} />
                              </div>
                              <span className="font-mono-num text-[11px] w-9 text-right" style={{ color: 'var(--hs-muted)' }}>{share}%</span>
                              <span className="font-mono-num font-extrabold text-sm w-6 text-right">{count}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </Card>
                </div>

                {/* Source Effectiveness below */}
                <div className="grid lg:grid-cols-12 gap-4 items-stretch">
                  <div className="lg:col-span-6">{sourceCard}</div>
                  <div className="lg:col-span-6">{jobMixCard}</div>
                </div>
              </div>
            );
          })()}

          {activeTab === 'jobs' && (
            <div className="space-y-4">
              {jobsTableCard}
              {jobMixCard}
            </div>
          )}

          {activeTab === 'team' && teamTableCard}
        </>
      )}
    </div>
  );
};
