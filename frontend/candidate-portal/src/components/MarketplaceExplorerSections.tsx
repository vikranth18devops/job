import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Filter, LayoutGrid,
  List, MapPin, RotateCcw, ShieldCheck, Star, Table2,
} from 'lucide-react';
import {
  api, Badge, Button, Card, CompanyLogo, SkeletonCard, TechStackLogo, formatSalary,
} from '@hiresphere/shared-ui';

type StackCat = 'All' | 'Frontend' | 'Backend' | 'Cloud & DevOps' | 'Data & AI' | 'Design & QA';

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

function classifyStack(name: string): Exclude<StackCat, 'All'> {
  const k = (name || '').toLowerCase();
  if (/react|typescript|javascript|tailwind|next|vue|angular/.test(k)) return 'Frontend';
  if (/kubernetes|docker|aws|azure|terraform|cloud|git/.test(k)) return 'Cloud & DevOps';
  if (/machine learning|llm|rag|sql|postgres|mongo|data/.test(k)) return 'Data & AI';
  if (/figma|design|product|playwright|pytest|qa|selenium|cypress|jmeter|appium/.test(k)) return 'Design & QA';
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
 * Logged-in Candidate Dashboard Explorer Sections matching the Marketplace design:
 * 1) Open Opportunities (left Refine Jobs facet rail + Cards/Rows/Table + Pagination)
 * 2) Popular Tech Stacks (Ecosystem filter pills + demand % bars)
 * 3) Top Hiring Companies (Verified company cards with open role counts)
 */
export const MarketplaceExplorerSections: React.FC<{ excludeJobIds?: string[] }> = ({ excludeJobIds = [] }) => {
  const nav = useNavigate();
  const [selectedStack, setSelectedStack] = useState('');
  const [stackCat, setStackCat] = useState<StackCat>('All');
  const [showAllStacks, setShowAllStacks] = useState(false);
  const [selectedCompany, setSelectedCompany] = useState('');
  const [workMode, setWorkMode] = useState('');
  const [empType, setEmpType] = useState('');
  const [listView, setListView] = useState<'cards' | 'rows' | 'table'>('cards');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  const catalogQ = useQuery({
    queryKey: ['public-catalog'],
    queryFn: () => api.get('/jobs/public-catalog'),
  });
  const jobsQ = useQuery({
    queryKey: ['cand-all-jobs-sal'],
    queryFn: () => api.get('/jobs?limit=100'),
  });

  const cat = catalogQ.data?.data;
  const allCatalogJobs: any[] = cat?.jobs || [];
  const stacks: any[] = cat?.by_tech_stack || [];
  const companies: any[] = cat?.by_company || [];

  // Enrich catalog jobs with unlocked salary info from authenticated /jobs endpoint
  const salaryMap = new Map<string, any>();
  const authedJobs: any[] = Array.isArray(jobsQ.data?.data) ? jobsQ.data.data : (jobsQ.data?.data?.items || []);
  authedJobs.forEach((j) => salaryMap.set(j.id, j));

  const allJobs = allCatalogJobs.map((j) => {
    const full = salaryMap.get(j.id);
    return full
      ? { ...j, salary_min: full.salary_min, salary_max: full.salary_max, currency: full.currency, employment_type: full.employment_type || j.employment_type }
      : j;
  });

  const visibleStacks = stacks.filter((st) => stackCat === 'All' || classifyStack(st.tech) === stackCat);
  const displayedStacks = showAllStacks ? visibleStacks : visibleStacks.slice(0, 12);
  const totalOpenRoles = Math.max(1, cat?.total_jobs || allJobs.length || 1);

  const excludeSet = new Set(excludeJobIds);
  const filtered = allJobs.filter((j) => {
    if (excludeSet.has(j.id)) return false;
    if (selectedStack && !(j.skills || []).includes(selectedStack)) return false;
    if (selectedCompany && j.company_id !== selectedCompany) return false;
    if (workMode && j.work_mode !== workMode) return false;
    if (empType && String(j.employment_type || '').toLowerCase() !== empType) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pagedJobs = filtered.slice(startIdx, startIdx + pageSize);

  const hasFilters = !!(selectedStack || selectedCompany || workMode || empType);
  const clearAll = () => {
    setSelectedStack('');
    setSelectedCompany('');
    setWorkMode('');
    setEmpType('');
    setPage(1);
  };

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const openJob = (j: any) => nav(`/jobs?highlight=${j.id}`);
  const activeCompanyObj = companies.find((c) => c.company_id === selectedCompany);

  if (catalogQ.isLoading) {
    return (
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
        <SkeletonCard /><SkeletonCard /><SkeletonCard />
      </div>
    );
  }

  return (
    <div className="space-y-10 pt-2">
      {/* ── 1. OPEN OPPORTUNITIES (Refine Jobs rail + Cards/Rows/Table + Pagination) ── */}
      <section id="dash-listings" className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start scroll-mt-20 min-w-0">
        {/* Left Sticky Facet Filter Rail */}
        <aside className="lg:col-span-3 lg:sticky lg:top-24 min-w-0 w-full">
          <Card className="p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm inline-flex items-center gap-2" style={{ color: 'var(--hs-ink)' }}>
                <Filter className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} /> Refine Jobs
              </h3>
              {hasFilters && (
                <button
                  type="button"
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
                      type="button"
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

            {/* Employment Type */}
            <div className="space-y-2 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
              <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Employment Type</div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: '', label: 'Any Type' },
                  { id: 'full_time', label: 'Full Time' },
                  { id: 'part_time', label: 'Part Time' },
                  { id: 'contract', label: 'Contract' },
                  { id: 'internship', label: 'Internship' },
                  { id: 'freelance', label: 'Freelance' },
                ].map((et) => {
                  const active = empType === et.id;
                  return (
                    <button
                      key={et.id || 'any-type'}
                      type="button"
                      onClick={() => { setEmpType(et.id); setPage(1); }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition"
                      style={
                        active
                          ? { backgroundColor: '#0F766E', color: '#FFFFFF', borderColor: 'transparent' }
                          : { backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }
                      }
                    >
                      {et.label}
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
                      type="button"
                      onClick={() => { setSelectedCompany(active ? '' : c.company_id); setPage(1); }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs transition hover:bg-black/[0.02]"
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

            {/* Tech Stack Chips */}
            <div className="space-y-2 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
              <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Tech Stack</div>
              <div className="flex flex-wrap gap-1.5">
                {stacks.slice(0, 12).map((st) => {
                  const active = selectedStack === st.tech;
                  return (
                    <button
                      key={st.tech}
                      type="button"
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
              <h2 className="text-2xl font-extrabold" style={{ color: 'var(--hs-ink)' }}>Open Opportunities ({filtered.length})</h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                Showing {filtered.length === 0 ? 0 : startIdx + 1}–{Math.min(startIdx + pageSize, filtered.length)} of {filtered.length} · Full salary &amp; one-click apply unlocked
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
                    type="button"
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
                style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              >
                {[4, 6, 8, 12].map((n) => <option key={n} value={n}>{n} / page</option>)}
              </select>
            </div>
          </div>

          {hasFilters && (
            <div className="flex items-center gap-2 flex-wrap text-xs">
              {selectedStack && <Badge tone="saffron">Stack: {selectedStack}</Badge>}
              {activeCompanyObj && <Badge tone="jade">Company: {activeCompanyObj.company_name}</Badge>}
              {workMode && <Badge tone="orchid">Mode: {workMode}</Badge>}
              {empType && <Badge tone="jade">Type: {empType.replace(/_/g, ' ')}</Badge>}
              <button type="button" onClick={clearAll} className="font-semibold underline ml-1" style={{ color: 'var(--hs-saffron)' }}>Clear all</button>
            </div>
          )}

          {pagedJobs.length === 0 ? (
            <Card className="p-12 text-center space-y-2">
              <div className="font-bold text-sm">No openings match your filters</div>
              <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Try clearing filters or selecting another tech stack.</p>
              {hasFilters && <Button size="sm" variant="saffron" onClick={clearAll}>Reset Filters</Button>}
            </Card>
          ) : listView === 'cards' ? (
            <div className="grid sm:grid-cols-2 gap-4">
              {pagedJobs.map((j) => (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => openJob(j)}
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
                        <h3 className="font-extrabold text-base leading-snug group-hover:text-[var(--hs-saffron)] transition" style={{ color: 'var(--hs-ink)' }}>
                          {j.title}
                        </h3>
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

                    <div className="pt-3 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--hs-border)' }}>
                      <span className="text-xs font-extrabold font-mono-num" style={{ color: 'var(--hs-ink)' }}>
                        {(j.salary_min || j.salary_max) ? formatSalary(j.salary_min, j.salary_max, j.currency) : 'Competitive CTC'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-bold shrink-0" style={{ color: 'var(--hs-saffron)' }}>
                        View &amp; Apply <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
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
                    <th className="p-3.5">Role &amp; Company</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Type</th>
                    <th className="p-3.5">Tech Stack</th>
                    <th className="p-3.5">Location</th>
                    <th className="p-3.5">CTC</th>
                    <th className="p-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedJobs.map((j) => (
                    <tr key={j.id} className="border-b last:border-0 hover:bg-black/[0.02] cursor-pointer" style={{ borderColor: 'var(--hs-border)' }} onClick={() => openJob(j)}>
                      <td className="p-3.5">
                        <div className="flex items-center gap-2.5">
                          <CompanyLogo name={j.company_name} logoUrl={j.company_logo_url} color={j.company_brand_color} size={34} />
                          <div><div className="font-bold text-sm" style={{ color: 'var(--hs-ink)' }}>{j.title}</div><div className="opacity-70">{j.company_name}</div></div>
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
                      <td className="p-3.5 font-mono-num font-bold">{(j.salary_min || j.salary_max) ? formatSalary(j.salary_min, j.salary_max, j.currency) : '—'}</td>
                      <td className="p-3.5 text-right"><Button size="sm" variant="saffron" onClick={(e) => { e.stopPropagation(); openJob(j); }}>Apply</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          ) : (
            <div className="space-y-3">
              {pagedJobs.map((j) => (
                <Card key={j.id} hover onClick={() => openJob(j)} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5">
                  <div className="flex items-start gap-4 min-w-0">
                    <CompanyLogo name={j.company_name} logoUrl={j.company_logo_url} color={j.company_brand_color} size={48} />
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-base" style={{ color: 'var(--hs-ink)' }}>{j.title}</h3>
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
                        {(j.salary_min || j.salary_max) && (
                          <>
                            <span>·</span>
                            <span className="font-extrabold font-mono-num" style={{ color: 'var(--hs-ink)' }}>{formatSalary(j.salary_min, j.salary_max, j.currency)}</span>
                          </>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {(j.skills || []).slice(0, 5).map((sk: string) => <Badge key={sk} tone="indigo">{sk}</Badge>)}
                      </div>
                    </div>
                  </div>
                  <Button size="sm" variant="saffron" onClick={(e) => { e.stopPropagation(); openJob(j); }}>
                    View Details <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Card>
              ))}
            </div>
          )}

          {/* Working Pill Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-1.5 pt-2 flex-wrap">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => { setPage(safePage - 1); scrollTo('dash-listings'); }}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border text-xs font-semibold disabled:opacity-40"
                style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              {Array.from({ length: totalPages }).map((_, i) => {
                const p = i + 1;
                const active = p === safePage;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => { setPage(p); scrollTo('dash-listings'); }}
                    className="w-8 h-8 rounded-full text-xs font-bold border transition"
                    style={
                      active
                        ? { backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)', borderColor: 'transparent' }
                        : { backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }
                    }
                  >
                    {p}
                  </button>
                );
              })}
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => { setPage(safePage + 1); scrollTo('dash-listings'); }}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border text-xs font-semibold disabled:opacity-40"
                style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* ── 2. POPULAR TECH STACKS (Ecosystem pills + demand % bars) ── */}
      <section className="rounded-3xl border p-6 sm:p-7 space-y-5 shadow-sm" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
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
            <h2 className="text-2xl font-extrabold" style={{ color: 'var(--hs-ink)' }}>Popular Tech Stacks</h2>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {(['All', 'Frontend', 'Backend', 'Cloud & DevOps', 'Data & AI', 'Design & QA'] as StackCat[]).map((catName) => {
              const count = catName === 'All' ? stacks.length : stacks.filter((s) => classifyStack(s.tech) === catName).length;
              if (catName !== 'All' && count === 0) return null;
              const active = stackCat === catName;
              return (
                <button
                  key={catName}
                  type="button"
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {displayedStacks.map((st, idx) => {
            const active = selectedStack === st.tech;
            const meta = classifyStack(st.tech);
            const palette = STACK_CAT_STYLE[meta];
            const pct = Math.min(100, Math.round((st.count / totalOpenRoles) * 100));
            return (
              <button
                key={st.tech}
                type="button"
                onClick={() => { setSelectedStack(active ? '' : st.tech); setPage(1); scrollTo('dash-listings'); }}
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
                    <span className="font-bold text-sm truncate" style={{ color: 'var(--hs-ink)' }}>{st.tech}</span>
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
              type="button"
              onClick={() => setShowAllStacks((v) => !v)}
              className="px-4 py-1.5 rounded-full text-xs font-semibold border transition hover:opacity-80"
              style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
            >
              {showAllStacks ? 'Show Top 12 Stacks' : `View All ${visibleStacks.length} Tech Stacks`}
            </button>
          </div>
        )}
      </section>

      {/* ── 3. TOP HIRING COMPANIES ── */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--hs-saffron)' }}>
              Verified &amp; Licensed
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold" style={{ color: 'var(--hs-ink)' }}>Top Hiring Companies</h2>
          </div>
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Tap any company to filter its open roles</p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {companies.map((c) => {
            const active = selectedCompany === c.company_id;
            return (
              <button
                key={c.company_id}
                type="button"
                onClick={() => { setSelectedCompany(active ? '' : c.company_id); setPage(1); scrollTo('dash-listings'); }}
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
                    <div className="font-bold text-sm truncate flex items-center gap-1.5" style={{ color: 'var(--hs-ink)' }}>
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
      </section>
    </div>
  );
};
