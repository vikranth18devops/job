import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
} from 'recharts';
import {
  Award, Briefcase, Clock, Download, Eye, Plus, RefreshCw, Sparkles, TrendingUp, Users,
} from 'lucide-react';
import {
  api, Badge, Button, Card, EmptyState, PageHeader, SkeletonCard, StatCard,
  formatLabel, statusTone, useTheme,
} from '@hiresphere/shared-ui';

export const EmployerAnalyticsPage: React.FC = () => {
  const { skinMeta } = useTheme();
  const nav = useNavigate();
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

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Recruitment Intelligence${d?.company_name ? ` · ${d.company_name}` : ''}${d?.mock_data_enabled === false ? ' · Live Data Only' : ''}`}
        title="Recruitment Analytics"
        subtitle="Live database metrics for hiring funnel conversion, source effectiveness, recruiter productivity, and job performance."
        actions={
          <>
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
          </>
        }
      />

      {q.isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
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
          {/* Primary KPI Strip */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Job Views" value={s?.total_views ?? 0} sub={`${s?.view_to_apply_pct ?? 0}% view → apply`} icon={<Eye className="w-5 h-5" />} accent="indigo" />
            <StatCard label="Applications" value={s?.total_applications ?? 0} sub={`${s?.shortlisted ?? 0} shortlisted`} icon={<Users className="w-5 h-5" />} accent="saffron" />
            <StatCard label="Avg Match Score" value={`${s?.avg_match_score ?? 0}%`} sub={`${s?.interviews_total ?? 0} interviews (${s?.interviews_completed ?? 0} done)`} icon={<Sparkles className="w-5 h-5" />} accent="orchid" />
            <StatCard label="Offers / Hires" value={`${s?.offers_released ?? 0} / ${s?.hires ?? 0}`} sub={`${s?.conversion_rate_pct ?? 0}% hire rate`} icon={<Award className="w-5 h-5" />} accent="jade" />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <Card className="p-4 flex items-center justify-between">
              <div>
                <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>Active / Total Jobs</div>
                <div className="text-xl font-extrabold font-mono-num">{s?.published_jobs ?? 0} / {s?.total_jobs ?? 0}</div>
              </div>
              <Briefcase className="w-6 h-6 opacity-60" style={{ color: 'var(--hs-saffron)' }} />
            </Card>
            <Card className="p-4 flex items-center justify-between">
              <div>
                <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>Avg Time to Offer/Hire</div>
                <div className="text-xl font-extrabold font-mono-num">
                  {s?.avg_time_to_hire_days !== null && s?.avg_time_to_hire_days !== undefined ? `${s.avg_time_to_hire_days} days` : 'No hires yet'}
                </div>
              </div>
              <Clock className="w-6 h-6 opacity-60" style={{ color: 'var(--hs-indigo)' }} />
            </Card>
            <Card className="p-4 flex items-center justify-between">
              <div>
                <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>Draft / Pending Approval</div>
                <div className="text-xl font-extrabold font-mono-num">{s?.draft_jobs ?? 0} / {s?.pending_jobs ?? 0}</div>
              </div>
              <TrendingUp className="w-6 h-6 opacity-60" style={{ color: 'var(--hs-jade)' }} />
            </Card>
          </div>

          {/* Empty workspace banner */}
          {(s?.total_jobs ?? 0) === 0 && (s?.total_applications ?? 0) === 0 && (
            <EmptyState
              title="No hiring activity yet"
              description="Publish your first job posting to start tracking candidate views, funnel conversion, source effectiveness, and recruiter productivity in real time."
              action={<Button variant="saffron" onClick={() => nav('/jobs/new')}><Plus className="w-4 h-4" /> Post Your First Job</Button>}
            />
          )}

          {/* Hiring Funnel + Source Effectiveness */}
          <div className="grid lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">Hiring Funnel Conversion</h3>
                <Badge tone="saffron">Live DB</Badge>
              </div>
              {(s?.total_applications ?? 0) === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-center rounded-xl border border-dashed" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                  No applications received yet — funnel steps populate automatically once candidates apply.
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  {funnel.map((step, i) => (
                    <div key={step.stage} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>{step.stage}</span>
                        <span className="font-mono-num">
                          {step.count} <span style={{ color: 'var(--hs-muted)' }}>({step.pct}%)</span>
                        </span>
                      </div>
                      <div className="h-3 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${step.count > 0 ? Math.max(6, step.pct) : 0}%`,
                            backgroundColor: skinMeta.chartPalette[i % skinMeta.chartPalette.length],
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="lg:col-span-5 space-y-3">
              <h3 className="font-bold text-sm">Source Effectiveness</h3>
              {sources.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-center rounded-xl border border-dashed" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                  No source attribution data yet.
                </div>
              ) : (
                <>
                  <div className="h-44">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={sources} dataKey="count" nameKey="source" cx="50%" cy="50%" innerRadius={44} outerRadius={72} paddingAngle={4}>
                          {sources.map((_, i) => <Cell key={i} fill={skinMeta.chartPalette[i % skinMeta.chartPalette.length]} />)}
                        </Pie>
                        <Tooltip formatter={(val: any, name: any) => [val, formatLabel(String(name))]} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left border-b" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)' }}>
                        <th className="py-1.5">Source</th><th className="py-1.5 text-right">Apps</th><th className="py-1.5 text-right">Shortlisted</th><th className="py-1.5 text-right">Hired %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sources.map((src, i) => (
                        <tr key={src.source} className="border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                          <td className="py-2 font-semibold inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: skinMeta.chartPalette[i % skinMeta.chartPalette.length] }} />
                            {formatLabel(src.source)}
                          </td>
                          <td className="py-2 text-right font-mono-num">{src.count}</td>
                          <td className="py-2 text-right font-mono-num">{src.shortlisted}</td>
                          <td className="py-2 text-right font-mono-num font-bold">{src.conversion_pct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </Card>
          </div>

          {/* Pipeline Stages + Work Mode & Category Mix */}
          <div className="grid lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-8 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">ATS Pipeline Stage Distribution</h3>
                <Link to="/pipeline" className="text-xs font-semibold" style={{ color: 'var(--hs-saffron)' }}>Open Pipeline →</Link>
              </div>
              {stages.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs" style={{ color: 'var(--hs-muted)' }}>No stages configured.</div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stages}>
                      <XAxis dataKey="stage" tickFormatter={(v) => String(v).split(' ')[0]} tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                        {stages.map((st, i) => <Cell key={st.code || i} fill={st.color || skinMeta.chartPalette[i % skinMeta.chartPalette.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card className="lg:col-span-4 space-y-4">
              <h3 className="font-bold text-sm">Job Mix Breakdown</h3>
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>By Work Mode</div>
                {workModes.length === 0 ? (
                  <p className="text-xs opacity-60">No jobs yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {workModes.map((wm) => (
                      <Badge key={wm.mode} tone="indigo">{formatLabel(wm.mode)}: {wm.count}</Badge>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>By Category</div>
                {categories.length === 0 ? (
                  <p className="text-xs opacity-60">No jobs yet.</p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {categories.map((cat) => (
                      <div key={cat.category} className="flex justify-between">
                        <span className="truncate">{cat.category}</span>
                        <strong className="font-mono-num">{cat.count}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* Recruiter Productivity */}
          <Card className="p-0 overflow-x-auto">
            <div className="p-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
              <h3 className="font-bold text-sm">Recruiter &amp; Team Productivity ({recruiters.length})</h3>
              <Link to="/team" className="text-xs font-semibold" style={{ color: 'var(--hs-saffron)' }}>Manage Team →</Link>
            </div>
            {recruiters.length === 0 ? (
              <p className="p-6 text-xs text-center opacity-60">No active team members found.</p>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left border-b" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)' }}>
                    <th className="p-3.5">Member</th><th className="p-3.5">Role</th><th className="p-3.5 text-right">Jobs Owned</th><th className="p-3.5 text-right">Assigned Apps</th><th className="p-3.5 text-right">Shortlisted</th><th className="p-3.5 text-right">Interviews</th><th className="p-3.5 text-right">Hires</th>
                  </tr>
                </thead>
                <tbody>
                  {recruiters.map((r) => (
                    <tr key={r.user_id} className="border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                      <td className="p-3.5"><div className="font-bold">{r.full_name}</div><div className="opacity-65">{r.email}</div></td>
                      <td className="p-3.5"><Badge tone="neutral">{formatLabel(r.role_code)}</Badge></td>
                      <td className="p-3.5 text-right font-mono-num">{r.jobs_owned}</td>
                      <td className="p-3.5 text-right font-mono-num">{r.applications_assigned}</td>
                      <td className="p-3.5 text-right font-mono-num">{r.shortlisted}</td>
                      <td className="p-3.5 text-right font-mono-num">{r.interviews_scheduled}</td>
                      <td className="p-3.5 text-right font-mono-num font-bold" style={{ color: 'var(--hs-jade)' }}>{r.hires}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          {/* Job Performance */}
          <Card className="p-0 overflow-x-auto">
            <div className="p-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
              <h3 className="font-bold text-sm">Job Performance Breakdown ({jobPerf.length})</h3>
              <Link to="/jobs" className="text-xs font-semibold" style={{ color: 'var(--hs-saffron)' }}>All Jobs →</Link>
            </div>
            {jobPerf.length === 0 ? (
              <p className="p-6 text-xs text-center opacity-60">No jobs created yet.</p>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left border-b" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)' }}>
                    <th className="p-3.5">Role</th><th className="p-3.5">Status</th><th className="p-3.5 text-right">Views</th><th className="p-3.5 text-right">Applicants</th><th className="p-3.5 text-right">View→Apply</th><th className="p-3.5 text-right">Shortlisted</th><th className="p-3.5 text-right">Offers</th>
                  </tr>
                </thead>
                <tbody>
                  {jobPerf.map((j) => (
                    <tr key={j.id} className="border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                      <td className="p-3.5">
                        <div className="font-bold">{j.title}</div>
                        <div className="opacity-60 font-mono-num">{j.reference_id} · {j.city} · {formatLabel(j.work_mode)}</div>
                      </td>
                      <td className="p-3.5"><Badge tone={statusTone(j.status)}>{formatLabel(j.status)}</Badge></td>
                      <td className="p-3.5 text-right font-mono-num">{j.views}</td>
                      <td className="p-3.5 text-right font-mono-num font-bold">{j.applications}</td>
                      <td className="p-3.5 text-right font-mono-num">{j.view_to_apply_pct}%</td>
                      <td className="p-3.5 text-right font-mono-num">{j.shortlisted}</td>
                      <td className="p-3.5 text-right font-mono-num font-bold" style={{ color: 'var(--hs-jade)' }}>{j.offers}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}
    </div>
  );
};
