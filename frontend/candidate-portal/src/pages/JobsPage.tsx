import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  Bookmark, BookmarkCheck, BellPlus, Clock, Columns, LayoutGrid, MapPin,
  Search, Send, ShieldCheck, Sparkles, Table2,
} from 'lucide-react';
import {
  api, Badge, Button, Card, CompanyLogo, EmptyState, Input, Modal, ProgressBar, Select,
  SkeletonCard, Textarea, formatSalary, useToast,
} from '@hiresphere/shared-ui';

function fmtPostedDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function fmtPostedAgo(iso?: string | null, nowMs: number = Date.now()): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (days < 30) return `${weeks}w ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}

/**
 * Candidate Job Marketplace with Master-Detail Split View (default):
 * Left scrollable role list + Right sticky live reading & instant apply pane.
 * Also supports Grid and Table views!
 */
export const JobsPage: React.FC = () => {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [location, setLocation] = useState('');
  const [workMode, setWorkMode] = useState('');
  const [empType, setEmpType] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sortBy, setSortBy] = useState('recent');
  const [displayMode, setDisplayMode] = useState<'split' | 'grid' | 'table'>('split');
  const [activeId, setActiveId] = useState<string>(params.get('highlight') || '');
  const [modalJob, setModalJob] = useState<any>(null);
  const [coverLetter, setCoverLetter] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [resumeId, setResumeId] = useState('');
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertTitle, setAlertTitle] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const { toast } = useToast();
  const qc = useQueryClient();

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const queryStr = new URLSearchParams({
    ...(q ? { q } : {}),
    ...(location ? { location } : {}),
    ...(workMode ? { work_mode: workMode } : {}),
    ...(empType ? { employment_type: empType } : {}),
    ...(verifiedOnly ? { verified_only: 'true' } : {}),
    sort_by: sortBy,
  }).toString();

  const jobsQ = useQuery({ queryKey: ['jobs', queryStr], queryFn: () => api.get(`/jobs?${queryStr}`) });
  const resumesQ = useQuery({ queryKey: ['cand-resumes'], queryFn: () => api.get('/candidates/resumes') });
  const jobs: any[] = jobsQ.data?.data || [];
  const resumes: any[] = resumesQ.data?.data || [];

  const highlightId = params.get('highlight');
  useEffect(() => {
    if (highlightId) setActiveId(highlightId);
  }, [highlightId]);

  useEffect(() => {
    if (!activeId && jobs.length > 0) setActiveId(jobs[0].id);
  }, [jobs, activeId]);

  const activeJob = jobs.find((j) => j.id === activeId) || jobs[0] || null;

  const saveMut = useMutation({
    mutationFn: (jobId: string) => api.post(`/candidates/saved-jobs/${jobId}`),
    onSuccess: (r) => { toast(r.message, 'success'); qc.invalidateQueries({ queryKey: ['jobs'] }); qc.invalidateQueries({ queryKey: ['cand-dash'] }); },
  });

  const applyMut = useMutation({
    mutationFn: (job: any) =>
      api.post('/applications', {
        job_id: job.id,
        resume_id: resumeId || undefined,
        cover_letter: coverLetter || undefined,
        answers: (job.questions || []).map((qq: any) => ({
          question_id: qq.id,
          question_text: qq.question_text,
          answer_text: answers[qq.id] || '',
        })),
      }),
    onSuccess: (r) => {
      toast(`Applied! Advisory skill fit: ${r.data.match_score}%`, 'success');
      setModalJob(null);
      setCoverLetter('');
      setAnswers({});
      qc.invalidateQueries({ queryKey: ['my-apps'] });
      qc.invalidateQueries({ queryKey: ['cand-dash'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const alertMut = useMutation({
    mutationFn: () => api.post('/candidates/alerts', { title: alertTitle || `${q || 'All'} jobs`, keywords: q, location }),
    onSuccess: () => { toast('Job alert created!', 'success'); setAlertOpen(false); setAlertTitle(''); },
  });

  return (
    <div className="space-y-5">
      {/* Compact Filter Strip */}
      <Card className="p-4">
        <div className="grid md:grid-cols-12 gap-2.5 items-center">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 absolute left-3.5 top-3" style={{ color: 'var(--hs-muted)' }} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search title, skill, or natural phrase..."
              className="w-full pl-10 pr-3 py-2 text-sm rounded-xl border outline-none"
              style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
            />
          </div>
          <div className="md:col-span-2"><Input placeholder="Location" value={location} onChange={(e) => setLocation(e.target.value)} /></div>
          <div className="md:col-span-2">
            <Select value={workMode} onChange={(e) => setWorkMode(e.target.value)} options={[
              { value: '', label: 'All Modes' }, { value: 'remote', label: 'Remote' },
              { value: 'hybrid', label: 'Hybrid' }, { value: 'office', label: 'On-Site' },
            ]} />
          </div>
          <div className="md:col-span-2">
            <Select value={empType} onChange={(e) => setEmpType(e.target.value)} options={[
              { value: '', label: 'All Employment Types' },
              { value: 'full_time', label: 'Full Time' },
              { value: 'part_time', label: 'Part Time' },
              { value: 'contract', label: 'Contract' },
              { value: 'internship', label: 'Internship' },
              { value: 'freelance', label: 'Freelance' },
              { value: 'temporary', label: 'Temporary' },
              { value: 'apprenticeship', label: 'Apprenticeship' },
            ]} />
          </div>
          <div className="md:col-span-2">
            <Select value={sortBy} onChange={(e) => setSortBy(e.target.value)} options={[
              { value: 'recent', label: 'Newest' }, { value: 'salary_desc', label: 'Top Salary' },
              { value: 'trending', label: 'Trending' },
            ]} />
          </div>
        </div>
        <div className="flex items-center justify-between flex-wrap gap-2 mt-3 pt-3 border-t text-xs" style={{ borderColor: 'var(--hs-border)' }}>
          <div className="flex items-center gap-2 flex-wrap">
            {([
              { id: '', label: 'All Modes' },
              { id: 'remote', label: 'Remote' },
              { id: 'hybrid', label: 'Hybrid' },
              { id: 'office', label: 'On-Site' },
            ]).map((pm) => {
              const active = workMode === pm.id;
              return (
                <button
                  key={pm.id || 'all'}
                  type="button"
                  onClick={() => setWorkMode(pm.id)}
                  className="px-2.5 py-1 rounded-full border text-[11px] font-bold transition"
                  style={
                    active
                      ? { backgroundColor: 'var(--hs-ink)', color: 'var(--hs-surface-solid)', borderColor: 'transparent' }
                      : { backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }
                  }
                >
                  {pm.label}
                </button>
              );
            })}
            <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold px-2.5 py-1 rounded-full border text-[11px]" style={{ borderColor: verifiedOnly ? 'var(--hs-jade)' : 'var(--hs-border)', backgroundColor: verifiedOnly ? 'var(--hs-jade-soft)' : 'var(--hs-surface-alt)', color: verifiedOnly ? 'var(--hs-jade)' : 'var(--hs-muted)' }}>
              <input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} className="sr-only" />
              <ShieldCheck className="w-3 h-3" /> Verified Only
            </label>
            {(q || location || workMode || empType || verifiedOnly) && (
              <button
                type="button"
                onClick={() => { setQ(''); setLocation(''); setWorkMode(''); setEmpType(''); setVerifiedOnly(false); }}
                className="text-[11px] font-bold underline px-1"
                style={{ color: 'var(--hs-saffron)' }}
              >
                Reset
              </button>
            )}
            <button onClick={() => setAlertOpen(true)} className="inline-flex items-center gap-1 font-bold text-[11px] ml-1" style={{ color: 'var(--hs-saffron)' }}>
              <BellPlus className="w-3.5 h-3.5" /> Save Alert
            </button>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg p-0.5 border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
              {([
                { id: 'split', icon: <Columns className="w-3.5 h-3.5" />, label: 'Split' },
                { id: 'grid', icon: <LayoutGrid className="w-3.5 h-3.5" />, label: 'Grid' },
                { id: 'table', icon: <Table2 className="w-3.5 h-3.5" />, label: 'Table' },
              ] as const).map((vm) => (
                <button
                  key={vm.id}
                  onClick={() => setDisplayMode(vm.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold"
                  style={displayMode === vm.id ? { backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)' } : { color: 'var(--hs-muted)' }}
                >
                  {vm.icon} {vm.label}
                </button>
              ))}
            </div>
            <span className="font-mono-num opacity-70">{jobs.length} roles</span>
          </div>
        </div>
      </Card>

      {jobsQ.isLoading ? (
        <div className="grid md:grid-cols-2 gap-4"><SkeletonCard rows={5} /><SkeletonCard rows={5} /></div>
      ) : jobs.length === 0 ? (
        <EmptyState title="No matching roles" description="Try broadening your search filters." />
      ) : displayMode === 'split' ? (
        /* ===================== MASTER-DETAIL SPLIT VIEW ===================== */
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 space-y-2.5 max-h-[76vh] overflow-y-auto pr-1">
            {jobs.map((job) => {
              const selected = activeJob?.id === job.id;
              return (
                <button
                  key={job.id}
                  onClick={() => setActiveId(job.id)}
                  className="w-full text-left p-4 hs-card transition-all"
                  style={selected ? { borderColor: 'var(--hs-saffron)', borderWidth: 2, backgroundColor: 'var(--hs-saffron-soft)' } : undefined}
                >
                  <div className="flex items-start gap-3">
                    <CompanyLogo name={job.company_name} logoUrl={job.company_logo_url} color={job.company_brand_color} size={40} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm truncate">{job.title}</span>
                        {job.compatibility && <Badge tone="orchid">{job.compatibility.score}%</Badge>}
                      </div>
                      <div className="text-[11px] flex items-center gap-1" style={{ color: 'var(--hs-muted)' }}>
                        <span>{job.company_name}</span>
                        {job.company_verified && <ShieldCheck className="w-3 h-3" style={{ color: 'var(--hs-saffron)' }} />}
                        <span>· {job.city}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-xs font-bold font-mono-num" style={{ color: 'var(--hs-ink)' }}>
                          {formatSalary(job.salary_min, job.salary_max, job.currency)}
                        </span>
                        {(job.published_at || job.created_at) && (
                          <span className="text-[10px] font-semibold font-mono-num whitespace-nowrap" style={{ color: 'var(--hs-jade)' }}>
                            {fmtPostedAgo(job.published_at || job.created_at, nowMs)}
                          </span>
                        )}
                      </div>
                      {(job.published_at || job.created_at) && (
                        <div className="text-[10px] font-mono-num inline-flex items-center gap-1" style={{ color: 'var(--hs-muted)' }}>
                          <Clock className="w-2.5 h-2.5 shrink-0" />
                          <span>{fmtPostedDateTime(job.published_at || job.created_at)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Pinned Full Detail & Apply Pane */}
          {activeJob && (
            <Card className="lg:col-span-7 lg:sticky lg:top-[132px] p-6 space-y-5 max-h-[78vh] overflow-y-auto">
              <div className="space-y-4 pb-5 border-b" style={{ borderColor: 'var(--hs-border)' }}>
                {/* Row 1: Company identity + Live "ago" badge | Bookmark + Apply CTA */}
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3 min-w-0">
                    <CompanyLogo name={activeJob.company_name} logoUrl={activeJob.company_logo_url} color={activeJob.company_brand_color} size={44} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold truncate" style={{ color: 'var(--hs-ink)' }}>
                          {activeJob.company_name}
                        </span>
                        {activeJob.company_verified && (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-1.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-jade-soft)', color: 'var(--hs-jade)' }}>
                            <ShieldCheck className="w-3 h-3" /> Verified
                          </span>
                        )}
                      </div>
                      {(activeJob.published_at || activeJob.created_at) && (
                        <div className="text-[11px] font-medium flex items-center gap-1.5 mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                          <span>Posted</span>
                          <span className="font-bold" style={{ color: 'var(--hs-jade)' }}>
                            {fmtPostedAgo(activeJob.published_at || activeJob.created_at, nowMs)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => saveMut.mutate(activeJob.id)}
                      className="w-9 h-9 rounded-xl border flex items-center justify-center hover:opacity-80 transition"
                      style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-solid)' }}
                      title={activeJob.is_saved ? 'Remove from saved' : 'Save job'}
                    >
                      {activeJob.is_saved ? <BookmarkCheck className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} /> : <Bookmark className="w-4 h-4" />}
                    </button>
                    <Button variant="saffron" size="sm" onClick={() => setModalJob(activeJob)}>
                      <Send className="w-3.5 h-3.5" /> Apply Now
                    </Button>
                  </div>
                </div>

                {/* Row 2: Role Title & Flags */}
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-2xl font-extrabold tracking-tight leading-snug" style={{ color: 'var(--hs-ink)' }}>
                    {activeJob.title}
                  </h2>
                  {activeJob.is_featured && <Badge tone="saffron">Featured</Badge>}
                  {activeJob.is_urgent && <Badge tone="rose">Urgent</Badge>}
                </div>

                {/* Row 3: Aligned 4-Column Metadata Strip (Salary, Location, Exp, Published Date & Time + Ago) */}
                <div
                  className="grid grid-cols-2 sm:grid-cols-4 rounded-xl border overflow-hidden divide-y sm:divide-y-0 sm:divide-x"
                  style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
                >
                  <div className="px-3 py-2.5" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Compensation</div>
                    <div className="text-sm font-extrabold font-mono-num mt-0.5 truncate" style={{ color: 'var(--hs-saffron)' }}>
                      {formatSalary(activeJob.salary_min, activeJob.salary_max, activeJob.currency)}
                    </div>
                  </div>
                  <div className="px-3 py-2.5" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Location</div>
                    <div className="text-xs font-bold mt-0.5 flex items-center gap-1 truncate" style={{ color: 'var(--hs-ink)' }}>
                      <MapPin className="w-3 h-3 shrink-0" style={{ color: 'var(--hs-muted)' }} />
                      <span className="truncate">{activeJob.city} · <span className="capitalize">{activeJob.work_mode}</span></span>
                    </div>
                  </div>
                  <div className="px-3 py-2.5" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Experience</div>
                    <div className="text-xs font-bold font-mono-num mt-0.5" style={{ color: 'var(--hs-ink)' }}>
                      {activeJob.min_experience}–{activeJob.max_experience} yrs
                    </div>
                  </div>
                  <div className="px-3 py-2.5" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1" style={{ color: 'var(--hs-muted)' }}>
                      <Clock className="w-2.5 h-2.5 shrink-0" /> Posted On
                    </div>
                    <div className="text-[11px] font-bold font-mono-num mt-0.5 truncate" style={{ color: 'var(--hs-ink)' }}>
                      {fmtPostedDateTime(activeJob.published_at || activeJob.created_at)}
                    </div>
                  </div>
                </div>
              </div>

              {activeJob.compatibility && (
                <div className="p-4 rounded-2xl space-y-2" style={{ backgroundColor: 'var(--hs-orchid-soft)' }}>
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--hs-orchid)' }}><Sparkles className="w-4 h-4" /> Advisory Skill Compatibility</span>
                    <span style={{ color: 'var(--hs-orchid)' }}>{activeJob.compatibility.score}%</span>
                  </div>
                  <ProgressBar value={activeJob.compatibility.score} color="var(--hs-orchid)" />
                  <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>{activeJob.compatibility.explanation}</p>
                </div>
              )}

              <div className="space-y-2">
                <h3 className="font-bold text-sm">About this Role</h3>
                <p className="text-sm leading-relaxed whitespace-pre-line" style={{ color: 'var(--hs-muted)' }}>{activeJob.description}</p>
              </div>

              {(() => {
                const respItems: string[] = Array.isArray(activeJob.responsibilities)
                  ? activeJob.responsibilities
                  : typeof activeJob.responsibilities === 'string'
                  ? activeJob.responsibilities.split(/\r?\n/).map((line: string) => line.replace(/^[•\-*]\s*/, '').trim()).filter(Boolean)
                  : [];
                return respItems.length > 0 ? (
                  <div className="space-y-2">
                    <h3 className="font-bold text-sm">Key Responsibilities</h3>
                    <ul className="list-disc pl-5 text-sm space-y-1" style={{ color: 'var(--hs-muted)' }}>
                      {respItems.map((r: string, i: number) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                ) : null;
              })()}

              <div className="space-y-2">
                <h3 className="font-bold text-sm">Skills & Tech Stack</h3>
                <div className="flex flex-wrap gap-1.5">
                  {(activeJob.skills || []).map((s: string) => <Badge key={s} tone="indigo">{s}</Badge>)}
                </div>
              </div>
            </Card>
          )}
        </div>
      ) : displayMode === 'grid' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {jobs.map((job) => (
            <Card key={job.id} hover className="flex flex-col justify-between gap-3">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <CompanyLogo name={job.company_name} logoUrl={job.company_logo_url} color={job.company_brand_color} size={40} />
                  {job.compatibility && <Badge tone="orchid">{job.compatibility.score}%</Badge>}
                </div>
                <h3 className="font-bold text-base leading-snug">{job.title}</h3>
                <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>{job.company_name} · {job.city}</div>
                <div className="font-mono-num font-bold text-sm" style={{ color: 'var(--hs-saffron)' }}>{formatSalary(job.salary_min, job.salary_max, job.currency)}</div>
                {(job.published_at || job.created_at) && (
                  <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>
                    <span className="inline-flex items-center gap-1 truncate">
                      <Clock className="w-3 h-3 shrink-0" />
                      {fmtPostedDateTime(job.published_at || job.created_at)}
                    </span>
                    <span className="font-semibold shrink-0" style={{ color: 'var(--hs-jade)' }}>
                      {fmtPostedAgo(job.published_at || job.created_at, nowMs)}
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap gap-1">{(job.skills || []).slice(0, 4).map((s: string) => <Badge key={s}>{s}</Badge>)}</div>
              </div>
              <Button size="sm" variant="saffron" onClick={() => setModalJob(job)}>Apply →</Button>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left border-b" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)' }}>
                <th className="p-3.5">Role & Company</th><th className="p-3.5">Location</th><th className="p-3.5">Salary</th><th className="p-3.5">Posted</th><th className="p-3.5">Fit</th><th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id} className="border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                  <td className="p-3.5">
                    <div className="flex items-center gap-2.5">
                      <CompanyLogo name={job.company_name} logoUrl={job.company_logo_url} color={job.company_brand_color} size={32} />
                      <div><div className="font-bold text-sm">{job.title}</div><div className="opacity-70">{job.company_name}</div></div>
                    </div>
                  </td>
                  <td className="p-3.5">{job.city} · <span className="capitalize">{job.work_mode}</span></td>
                  <td className="p-3.5 font-mono-num font-bold">{formatSalary(job.salary_min, job.salary_max, job.currency)}</td>
                  <td className="p-3.5 whitespace-nowrap">
                    {(job.published_at || job.created_at) ? (
                      <div>
                        <div className="font-mono-num font-medium">{fmtPostedDateTime(job.published_at || job.created_at)}</div>
                        <div className="text-[10.5px] font-semibold" style={{ color: 'var(--hs-jade)' }}>{fmtPostedAgo(job.published_at || job.created_at, nowMs)}</div>
                      </div>
                    ) : '—'}
                  </td>
                  <td className="p-3.5">{job.compatibility ? <Badge tone="orchid">{job.compatibility.score}%</Badge> : '—'}</td>
                  <td className="p-3.5 text-right"><Button variant="saffron" size="sm" onClick={() => setModalJob(job)}>Apply</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* Apply Modal */}
      <Modal open={!!modalJob} title={`Apply to ${modalJob?.title || ''}`} onClose={() => setModalJob(null)}>
        {modalJob && (
          <div className="space-y-4">
            <div className="text-xs p-3 rounded-xl" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>
              <strong style={{ color: 'var(--hs-ink)' }}>{modalJob.company_name}</strong> · {modalJob.city} · {formatSalary(modalJob.salary_min, modalJob.salary_max, modalJob.currency)}
            </div>
            {resumes.length > 0 && (
              <Select
                label="Select Resume"
                value={resumeId}
                onChange={(e) => setResumeId(e.target.value)}
                options={[{ value: '', label: 'Use Primary Resume' }, ...resumes.map((r: any) => ({ value: r.id, label: `${r.title} (${r.resume_score}/100)` }))]}
              />
            )}
            <Textarea label="Cover Note (optional)" value={coverLetter} onChange={(e) => setCoverLetter(e.target.value)} />
            {(modalJob.questions || []).map((qq: any) => (
              <Input key={qq.id} label={qq.question_text} value={answers[qq.id] || ''} onChange={(e) => setAnswers((p) => ({ ...p, [qq.id]: e.target.value }))} required={qq.is_required} />
            ))}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setModalJob(null)}>Cancel</Button>
              <Button variant="saffron" loading={applyMut.isPending} onClick={() => applyMut.mutate(modalJob)}>Submit Application</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={alertOpen} title="Create Job Alert" onClose={() => setAlertOpen(false)}>
        <div className="space-y-4">
          <Input label="Alert Name" placeholder="Bengaluru Full-Stack Roles" value={alertTitle} onChange={(e) => setAlertTitle(e.target.value)} />
          <Button variant="saffron" loading={alertMut.isPending} onClick={() => alertMut.mutate()} className="w-full">Save Alert</Button>
        </div>
      </Modal>
    </div>
  );
};
