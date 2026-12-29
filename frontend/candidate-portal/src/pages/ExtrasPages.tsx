import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpRight, Bookmark, BookmarkCheck, Building2, Calendar, CheckCircle2, Download, History,
  KeyRound, Laptop, MapPin, MessageSquare, Palette, Search, Send, Shield, ShieldCheck, Sparkles, Star, Trash2, Users,
} from 'lucide-react';
import {
  api, API_BASE, Badge, Button, Card, CompanyLogo, EmptyState, Input, Modal, PageHeader, ProgressBar, Select, Textarea, formatSalary, statusTone, useAuth, useToast,
} from '@hiresphere/shared-ui';
import { OutlookThemePanel } from '../components/CandidateThemeDrawer';

export const RecommendedPage: React.FC = () => {
  const nav = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [applyJob, setApplyJob] = useState<any>(null);
  const [resumeId, setResumeId] = useState('');
  const [coverLetter, setCoverLetter] = useState('');

  const q = useQuery({ queryKey: ['cand-rec'], queryFn: () => api.get('/jobs/recommended') });
  const resumesQ = useQuery({ queryKey: ['cand-resumes'], queryFn: () => api.get('/candidates/resumes') });
  const resumes: any[] = resumesQ.data?.data || [];

  const saveMut = useMutation({
    mutationFn: (jobId: string) => api.post(`/candidates/saved-jobs/${jobId}`),
    onSuccess: (r) => {
      toast(r.message, 'success');
      qc.invalidateQueries({ queryKey: ['cand-rec'] });
      qc.invalidateQueries({ queryKey: ['cand-dash'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const applyMut = useMutation({
    mutationFn: (job: any) =>
      api.post('/applications', {
        job_id: job.id,
        resume_id: resumeId || undefined,
        cover_letter: coverLetter || undefined,
        answers: [],
      }),
    onSuccess: (r) => {
      toast(`Applied! Advisory skill fit: ${r.data?.match_score ?? ''}%`, 'success');
      setApplyJob(null);
      setCoverLetter('');
      qc.invalidateQueries({ queryKey: ['cand-rec'] });
      qc.invalidateQueries({ queryKey: ['cand-dash'] });
    },
    onError: (e: any) => toast(e.message || 'Could not submit application', 'error'),
  });

  const list: any[] = q.data?.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Explainable Matching"
        title={`Recommended For You (${list.length})`}
        subtitle="Ranked by transparent skill & experience alignment — inspect full job details, bookmark, or apply directly."
      />
      {list.length === 0 ? (
        <EmptyState title="No recommended roles yet" description="Add skills to your career profile to unlock personalized matches." />
      ) : (
        <div className="space-y-4">
          {list.map((j: any) => {
            const expanded = expandedId === j.id;
            const respItems: string[] = Array.isArray(j.responsibilities)
              ? j.responsibilities
              : typeof j.responsibilities === 'string'
              ? j.responsibilities.split(/\r?\n/).map((s: string) => s.replace(/^[•\-*]\s*/, '').trim()).filter(Boolean)
              : [];
            return (
              <Card key={j.id} className="overflow-hidden p-0">
                <div className="h-1 w-full" style={{ backgroundColor: j.company_brand_color || '#4F46E5' }} />
                <div className="p-5 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <CompanyLogo name={j.company_name} logoUrl={j.company_logo_url} color={j.company_brand_color} size={46} />
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-extrabold text-lg leading-snug" style={{ color: 'var(--hs-ink)' }}>{j.title}</h3>
                          <Badge tone="orchid"><Sparkles className="w-3 h-3" /> {j.compatibility?.score ?? 0}% Match</Badge>
                          {j.is_featured && <Badge tone="saffron">Featured</Badge>}
                          {j.is_urgent && <Badge tone="rose">Urgent</Badge>}
                        </div>
                        <div className="text-xs flex items-center gap-2 flex-wrap" style={{ color: 'var(--hs-muted)' }}>
                          <span className="font-semibold" style={{ color: 'var(--hs-ink)' }}>{j.company_name}</span>
                          {j.company_verified && <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />}
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5"><MapPin className="w-3 h-3" /> {j.city}</span>
                          <span>·</span>
                          <span className="capitalize">{j.work_mode}</span>
                          <span>·</span>
                          <span>{j.min_experience}–{j.max_experience} yrs</span>
                          <span>·</span>
                          <span className="font-extrabold font-mono-num" style={{ color: 'var(--hs-saffron)' }}>
                            {formatSalary(j.salary_min, j.salary_max, j.currency)}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--hs-muted)' }}>{j.compatibility?.explanation}</p>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {(j.compatibility?.matched_skills || []).map((s: string) => <Badge key={s} tone="jade">✓ {s}</Badge>)}
                          {(j.compatibility?.missing_skills || []).map((s: string) => <Badge key={s} tone="saffron">Gap: {s}</Badge>)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <button
                        type="button"
                        onClick={() => saveMut.mutate(j.id)}
                        className="w-9 h-9 rounded-xl border flex items-center justify-center hover:opacity-80 transition"
                        style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-solid)' }}
                        title={j.is_saved ? 'Remove bookmark' : 'Save job'}
                      >
                        {j.is_saved ? <BookmarkCheck className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} /> : <Bookmark className="w-4 h-4" />}
                      </button>
                      <Button size="sm" variant="outline" onClick={() => setExpandedId(expanded ? null : j.id)}>
                        {expanded ? 'Hide Details' : 'View Details'}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => nav(`/jobs?highlight=${j.id}`)}>
                        Open Full Page <ArrowUpRight className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="sm" variant="saffron" onClick={() => setApplyJob(j)}>
                        <Send className="w-3.5 h-3.5" /> Apply Now
                      </Button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="pt-4 border-t space-y-4" style={{ borderColor: 'var(--hs-border)' }}>
                      {j.compatibility && (
                        <div className="p-3.5 rounded-xl space-y-1.5" style={{ backgroundColor: 'var(--hs-orchid-soft)' }}>
                          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--hs-orchid)' }}>
                            <span>Skill &amp; Experience Alignment</span>
                            <span className="font-mono-num">{j.compatibility.score}%</span>
                          </div>
                          <ProgressBar value={j.compatibility.score} color="var(--hs-orchid)" />
                        </div>
                      )}
                      {j.description && (
                        <div className="space-y-1">
                          <div className="text-xs font-extrabold" style={{ color: 'var(--hs-ink)' }}>About this Role</div>
                          <p className="text-xs leading-relaxed whitespace-pre-line" style={{ color: 'var(--hs-muted)' }}>{j.description}</p>
                        </div>
                      )}
                      {respItems.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-xs font-extrabold" style={{ color: 'var(--hs-ink)' }}>Key Responsibilities</div>
                          <ul className="list-disc pl-5 text-xs space-y-1" style={{ color: 'var(--hs-muted)' }}>
                            {respItems.map((r: string, i: number) => <li key={i}>{r}</li>)}
                          </ul>
                        </div>
                      )}
                      {(j.skills || []).length > 0 && (
                        <div className="space-y-1">
                          <div className="text-xs font-extrabold" style={{ color: 'var(--hs-ink)' }}>Required Tech Stack</div>
                          <div className="flex flex-wrap gap-1.5">
                            {j.skills.map((s: string) => <Badge key={s} tone="indigo">{s}</Badge>)}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={!!applyJob} title={`Apply to ${applyJob?.title || ''}`} onClose={() => setApplyJob(null)}>
        {applyJob && (
          <div className="space-y-4">
            <div className="text-xs p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
              <strong style={{ color: 'var(--hs-ink)' }}>{applyJob.company_name}</strong> · {applyJob.city} · {formatSalary(applyJob.salary_min, applyJob.salary_max, applyJob.currency)}
            </div>
            <Select
              label="Select Resume"
              value={resumeId}
              onChange={(e) => setResumeId(e.target.value)}
              options={[
                { value: '', label: 'Use primary resume' },
                ...resumes.map((r) => ({ value: r.id, label: `${r.title} (Score ${r.resume_score}%)` })),
              ]}
            />
            <Textarea
              label="Cover Note (optional)"
              rows={3}
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
              placeholder="Briefly highlight why you're a strong match for this role..."
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setApplyJob(null)}>Cancel</Button>
              <Button variant="saffron" size="sm" loading={applyMut.isPending} onClick={() => applyMut.mutate(applyJob)}>
                <Send className="w-3.5 h-3.5" /> Submit Application
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export const SavedJobsPage: React.FC = () => {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['saved-jobs'], queryFn: () => api.get('/candidates/saved-jobs') });
  const rm = useMutation({ mutationFn: (id: string) => api.post(`/candidates/saved-jobs/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['saved-jobs'] }) });
  const items = q.data?.data || [];
  return (
    <div className="space-y-6">
      <PageHeader title="Saved Jobs" subtitle="Shortlisted roles you want to revisit." />
      {items.length === 0 ? <EmptyState title="No saved roles" description="Bookmark jobs from the marketplace to keep them here." /> : (
        <div className="grid md:grid-cols-2 gap-4">
          {items.map((s: any) => (
            <Card key={s.saved_id} className="flex justify-between items-center gap-3">
              <div>
                <h3 className="font-bold">{s.title}</h3>
                <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>{s.company_name} · {s.city} · {formatSalary(s.salary_min, s.salary_max, s.currency)}</div>
              </div>
              <Button size="sm" variant="outline" onClick={() => rm.mutate(s.job_id)}>Remove</Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export const InterviewsPage: React.FC = () => {
  const { toast } = useToast();
  const q = useQuery({
    queryKey: ['cand-ivs'],
    queryFn: () => api.get('/interviews'),
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });
  const items: any[] = q.data?.data || [];
  return (
    <div className="space-y-6">
      <PageHeader title="My Interviews" subtitle="Join scheduled Zoom / video rounds and review meeting ID, passcode, interviewer & Request ID details." />
      {items.length === 0 ? (
        <EmptyState title="No interviews scheduled" description="Once an employer schedules a round, full Zoom meeting details will appear here automatically." />
      ) : (
        <div className="space-y-4">
          {items.map((iv: any) => (
            <Card key={iv.id} className="p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-extrabold text-base">{iv.title}</h3>
                    <Badge tone={statusTone(iv.status)}>{iv.status}</Badge>
                    {iv.round_type && <Badge tone="indigo">{String(iv.round_type).replace(/_/g, ' ').toUpperCase()}</Badge>}
                    {iv.candidate_outcome_label && (
                      <Badge tone={String(iv.candidate_outcome_label).toLowerCase().includes('not moving') ? 'rose' : String(iv.candidate_outcome_label).toLowerCase().includes('hold') ? 'saffron' : 'jade'}>
                        {iv.candidate_outcome_label}
                      </Badge>
                    )}
                    {iv.recruitment_request_id && <Badge tone="saffron">{iv.recruitment_request_id}</Badge>}
                  </div>
                  <div className="text-xs flex items-center gap-2 flex-wrap" style={{ color: 'var(--hs-muted)' }}>
                    <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--hs-ink)' }}>
                      <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                      {iv.scheduled_at ? new Date(iv.scheduled_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'TBD'}
                    </span>
                    <span>· {iv.duration_minutes || 45} mins</span>
                    <span>· {iv.company_name}</span>
                    {iv.job_title && <span>· {iv.job_title}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {iv.meeting_link && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigator.clipboard?.writeText(iv.meeting_link).then(() => toast('Meeting link copied!', 'success'))}
                      >
                        Copy Link
                      </Button>
                      <a href={iv.meeting_link} target="_blank" rel="noreferrer">
                        <Button variant="jade" size="sm">Join {iv.mode === 'zoom' ? 'Zoom' : 'Meeting'}</Button>
                      </a>
                    </>
                  )}
                </div>
              </div>

              {(iv.meeting_id || iv.passcode || iv.interviewer_name || iv.provider || iv.meeting_link) && (
                <div
                  className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-xl border text-xs"
                  style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
                >
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Platform</div>
                    <div className="font-bold mt-0.5">{iv.provider || (iv.mode === 'zoom' ? 'Zoom Video' : iv.mode || 'Video Call')}</div>
                  </div>
                  {iv.meeting_id && (
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Meeting ID</div>
                      <div className="font-mono-num font-extrabold mt-0.5">{iv.meeting_id}</div>
                    </div>
                  )}
                  {iv.passcode && (
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Passcode</div>
                      <div className="font-mono-num font-extrabold mt-0.5">{iv.passcode}</div>
                    </div>
                  )}
                  {iv.interviewer_name && (
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Interviewer</div>
                      <div className="font-bold mt-0.5 truncate">{iv.interviewer_name}</div>
                    </div>
                  )}
                  {iv.meeting_link && (
                    <div className="sm:col-span-2 lg:col-span-4 pt-2 border-t flex items-center gap-2 min-w-0" style={{ borderColor: 'var(--hs-border)' }}>
                      <span className="text-[10.5px] font-bold shrink-0" style={{ color: 'var(--hs-muted)' }}>Link:</span>
                      <a href={iv.meeting_link} target="_blank" rel="noreferrer" className="font-mono-num text-[11px] text-blue-700 hover:underline truncate">
                        {iv.meeting_link}
                      </a>
                    </div>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export const AssessmentsPage: React.FC = () => {
  const { toast } = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['cand-asmts'], queryFn: () => api.get('/assessments') });
  const [active, setActive] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const submitMut = useMutation({
    mutationFn: () => api.post(`/assessments/assignments/${active.assignment_id}/submit`, { answers }),
    onSuccess: (r) => {
      toast(`Scored ${r.data.score}/${r.data.max_score} (${r.data.percentage}%)`, r.data.passed ? 'success' : 'info');
      setActive(null); setAnswers({});
      qc.invalidateQueries({ queryKey: ['cand-asmts'] });
    },
  });

  const list = q.data?.data || [];
  return (
    <div className="space-y-6">
      <PageHeader title="Skill Assessments" subtitle="Complete assigned technical, aptitude, and coding evaluations." />
      {active ? (
        <Card className="space-y-5">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-lg">{active.title}</h3>
            <Badge tone="saffron">{active.duration_minutes} min</Badge>
          </div>
          {active.questions.map((qq: any, idx: number) => (
            <div key={qq.id} className="p-4 rounded-xl border space-y-2" style={{ borderColor: 'var(--hs-border)' }}>
              <div className="font-semibold text-sm">{idx + 1}. {qq.prompt} <span className="text-xs opacity-60">({qq.points} pts)</span></div>
              <div className="grid sm:grid-cols-2 gap-2">
                {(qq.options || []).map((opt: string) => (
                  <label key={opt} className="flex items-center gap-2 p-2.5 rounded-lg border text-sm cursor-pointer" style={{ borderColor: answers[qq.id] === opt ? 'var(--hs-saffron)' : 'var(--hs-border)' }}>
                    <input type="radio" name={qq.id} checked={answers[qq.id] === opt} onChange={() => setAnswers({ ...answers, [qq.id]: opt })} />
                    {opt}
                  </label>
                ))}
              </div>
            </div>
          ))}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setActive(null)}>Cancel</Button>
            <Button variant="jade" loading={submitMut.isPending} onClick={() => submitMut.mutate()}>Submit Assessment</Button>
          </div>
        </Card>
      ) : list.length === 0 ? (
        <EmptyState title="No assessments assigned" description="Employers will assign skill challenges directly to your portal." />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {list.map((a: any) => (
            <Card key={a.assignment_id} className="space-y-3">
              <div className="flex justify-between"><h3 className="font-bold">{a.title}</h3><Badge tone={statusTone(a.status)}>{a.status}</Badge></div>
              <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>{a.description}</p>
              {a.result ? (
                <div className="flex items-center gap-2 text-sm font-bold" style={{ color: a.result.passed ? 'var(--hs-jade)' : 'var(--hs-rose)' }}>
                  <CheckCircle2 className="w-4 h-4" /> Score: {a.result.score}/{a.result.max_score} ({a.result.percentage}%)
                </div>
              ) : (
                <Button variant="saffron" size="sm" onClick={() => setActive(a)}>Start Assessment</Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export const CareerResourcesPage: React.FC = () => {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [hubTab, setHubTab] = useState<'companies' | 'referrals' | 'reviews' | 'campus'>('companies');
  const [search, setSearch] = useState('');
  const compQ = useQuery({ queryKey: ['dir-companies'], queryFn: () => api.get('/employers/directory') });
  const refQ = useQuery({ queryKey: ['my-refs'], queryFn: () => api.get('/candidates/referrals') });
  const campusQ = useQuery({ queryKey: ['campus-list'], queryFn: () => api.get('/employers/campus-campaigns') });
  const [refEmail, setRefEmail] = useState('');
  const [revForm, setRevForm] = useState({ company_id: '', rating: 5, title: '', pros: '', cons: '' });

  const refMut = useMutation({
    mutationFn: () => api.post('/candidates/referrals', { referred_email: refEmail }),
    onSuccess: () => { setRefEmail(''); toast('Referral invite sent!', 'success'); qc.invalidateQueries({ queryKey: ['my-refs'] }); },
  });
  const revMut = useMutation({
    mutationFn: () => api.post('/employers/reviews', revForm),
    onSuccess: () => { setRevForm({ company_id: '', rating: 5, title: '', pros: '', cons: '' }); toast('Review published!', 'success'); qc.invalidateQueries({ queryKey: ['dir-companies'] }); },
  });

  const companies: any[] = compQ.data?.data || [];
  const referrals: any[] = refQ.data?.data || [];
  const campusDrives: any[] = campusQ.data?.data || [];
  const needle = search.trim().toLowerCase();
  const filteredCompanies = companies.filter((c) =>
    !needle || (c.name || '').toLowerCase().includes(needle) || (c.industry || '').toLowerCase().includes(needle) || (c.city || '').toLowerCase().includes(needle)
  );
  const logoSrc = (u?: string | null) =>
    !u ? undefined : /^https?:\/\//i.test(u) ? u : u.startsWith('/api/') ? `${API_BASE.replace(/\/api\/v1\/?$/, '')}${u}` : u;

  return (
    <div className="space-y-5 w-full">
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-saffron)' }}>
            Career Hub
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>
            Companies, Reviews, Referrals &amp; Drives
          </h1>
          <p className="text-xs sm:text-[13px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>
            Research verified employers, share anonymous feedback, refer peers, and explore campus drives.
          </p>
        </div>

        <div className="inline-flex rounded-xl p-1 border overflow-x-auto no-scrollbar shrink-0" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
          {([
            { id: 'companies', label: `Companies (${companies.length})`, icon: <Building2 className="w-3.5 h-3.5" /> },
            { id: 'referrals', label: `Referrals (${referrals.length})`, icon: <Users className="w-3.5 h-3.5" /> },
            { id: 'reviews', label: 'Write Review', icon: <MessageSquare className="w-3.5 h-3.5" /> },
            { id: 'campus', label: `Campus (${campusDrives.length})`, icon: <Calendar className="w-3.5 h-3.5" /> },
          ] as { id: 'companies' | 'referrals' | 'reviews' | 'campus'; label: string; icon: React.ReactNode }[]).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setHubTab(t.id)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition"
              style={hubTab === t.id ? { backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)' } : { color: 'var(--hs-muted)' }}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>
      </header>

      {hubTab === 'companies' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--hs-muted)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, industry, or city..."
              className="w-full pl-10 pr-3 py-2 text-xs rounded-xl border outline-none"
              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
            />
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCompanies.map((c: any) => (
              <Card key={c.id} hover className="p-5 flex flex-col justify-between gap-3">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <CompanyLogo name={c.name} logoUrl={logoSrc(c.logo_url)} color={c.brand_color} size={42} />
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate flex items-center gap-1.5" style={{ color: 'var(--hs-ink)' }}>
                          <span>{c.name}</span>
                          {c.verification_status === 'verified' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--hs-jade)' }} />}
                        </div>
                        <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>{c.industry} · {c.city}</div>
                      </div>
                    </div>
                    <Badge tone="saffron"><Star className="w-3 h-3 fill-current" /> {c.rating_avg || 'New'}</Badge>
                  </div>
                  <p className="text-xs leading-relaxed line-clamp-2" style={{ color: 'var(--hs-muted)' }}>
                    {c.tagline || 'Verified employer hiring on HireSphere.'}
                  </p>
                </div>
                <div className="pt-2 border-t flex items-center justify-between text-[11px]" style={{ borderColor: 'var(--hs-border)' }}>
                  <span style={{ color: 'var(--hs-muted)' }}>{c.company_size || 'Growing team'}</span>
                  <button
                    type="button"
                    onClick={() => { setRevForm((f) => ({ ...f, company_id: c.id })); setHubTab('reviews'); }}
                    className="font-bold hover:underline"
                    style={{ color: 'var(--hs-saffron)' }}
                  >
                    Write review →
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {hubTab === 'referrals' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <Card className="lg:col-span-5 p-5 space-y-4">
            <div>
              <h3 className="font-bold text-base">Invite a Peer</h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Share HireSphere with friends and track referral invites.</p>
            </div>
            <Input label="Friend's Email" placeholder="friend@example.in" value={refEmail} onChange={(e) => setRefEmail(e.target.value)} />
            <Button variant="saffron" className="w-full" loading={refMut.isPending} onClick={() => refEmail.trim() && refMut.mutate()}>
              <Send className="w-4 h-4" /> Send Referral Invite
            </Button>
          </Card>

          <Card className="lg:col-span-7 p-0 overflow-hidden">
            <div className="px-5 py-3.5 border-b font-bold text-sm" style={{ borderColor: 'var(--hs-border)' }}>
              Your Referral Tracker ({referrals.length})
            </div>
            {referrals.length === 0 ? (
              <div className="p-8 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>No referrals sent yet.</div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {referrals.map((r: any) => (
                  <div key={r.id} className="px-5 py-3 flex items-center justify-between text-xs" style={{ borderColor: 'var(--hs-border)' }}>
                    <span className="font-semibold" style={{ color: 'var(--hs-ink)' }}>{r.referred_email}</span>
                    <Badge tone="indigo">{r.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {hubTab === 'reviews' && (
        <Card className="p-6 max-w-2xl space-y-4">
          <div>
            <h3 className="font-bold text-base">Share an Anonymous Company Review</h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Help other job seekers with honest workplace insights.</p>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold" style={{ color: 'var(--hs-ink)' }}>Company</label>
            <select
              value={revForm.company_id}
              onChange={(e) => setRevForm({ ...revForm, company_id: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border"
              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
            >
              <option value="">Choose company...</option>
              {companies.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold" style={{ color: 'var(--hs-ink)' }}>Rating</label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRevForm({ ...revForm, rating: n })}
                  className="w-9 h-9 rounded-lg border flex items-center justify-center transition"
                  style={
                    revForm.rating >= n
                      ? { backgroundColor: 'var(--hs-saffron-soft)', borderColor: 'var(--hs-saffron)', color: 'var(--hs-saffron)' }
                      : { borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }
                  }
                >
                  <Star className={`w-4 h-4 ${revForm.rating >= n ? 'fill-current' : ''}`} />
                </button>
              ))}
            </div>
          </div>
          <Input label="Review Headline" placeholder="Great engineering culture and mentorship" value={revForm.title} onChange={(e) => setRevForm({ ...revForm, title: e.target.value })} />
          <Textarea label="Pros & Culture Highlights" rows={3} placeholder="What stood out positively?" value={revForm.pros} onChange={(e) => setRevForm({ ...revForm, pros: e.target.value })} />
          <Textarea label="Areas to Improve (optional)" rows={2} placeholder="Any balanced feedback..." value={revForm.cons} onChange={(e) => setRevForm({ ...revForm, cons: e.target.value })} />
          <Button variant="saffron" loading={revMut.isPending} onClick={() => revForm.company_id && revForm.title && revMut.mutate()}>
            Post Anonymous Review
          </Button>
        </Card>
      )}

      {hubTab === 'campus' && (
        campusDrives.length === 0 ? (
          <EmptyState title="No campus drives listed" description="Upcoming college hiring campaigns appear here." />
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {campusDrives.map((d: any) => (
              <Card key={d.id} className="p-5 space-y-2">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 shrink-0" style={{ color: 'var(--hs-saffron)' }} />
                  <h4 className="font-bold text-sm truncate">{d.title}</h4>
                </div>
                <div className="text-xs font-semibold" style={{ color: 'var(--hs-ink)' }}>{d.company_name}</div>
                <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>{d.college_name} · Drive: {d.drive_date}</div>
              </Card>
            ))}
          </div>
        )
      )}
    </div>
  );
};

export const NotificationsPage: React.FC = () => {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['notifs'], queryFn: () => api.get('/notifications') });
  const readAll = useMutation({ mutationFn: () => api.post('/notifications/read-all'), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifs'] }) });
  const items = q.data?.data?.items || [];
  return (
    <div className="space-y-6">
      <PageHeader title="Notifications" actions={<Button variant="outline" size="sm" onClick={() => readAll.mutate()}>Mark all read</Button>} />
      {items.length === 0 ? <EmptyState title="All caught up" description="Updates about interviews, shortlists, and offers appear here." /> : (
        <div className="space-y-3">
          {items.map((n: any) => (
            <Card key={n.id} className="flex justify-between gap-4">
              <div>
                <div className="flex items-center gap-2"><span className="font-bold text-sm">{n.title}</span>{!n.is_read && <Badge tone="saffron">New</Badge>}</div>
                <p className="text-xs mt-1" style={{ color: 'var(--hs-muted)' }}>{n.body}</p>
              </div>
              <span className="text-[11px] shrink-0" style={{ color: 'var(--hs-muted)' }}>{new Date(n.created_at).toLocaleDateString('en-IN')}</span>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [section, setSection] = useState<'appearance' | 'security' | 'sessions' | 'history' | 'privacy'>('appearance');
  const [mfaSetupData, setMfaSetupData] = useState<any>(null);
  const [code, setCode] = useState('');
  const sessQ = useQuery({ queryKey: ['sessions'], queryFn: () => api.get('/auth/sessions') });
  const histQ = useQuery({ queryKey: ['login-hist'], queryFn: () => api.get('/auth/login-history') });

  const exportData = async () => {
    const r = await api.get('/auth/data-export');
    const blob = new Blob([JSON.stringify(r.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'hiresphere-my-data.json'; a.click();
    toast('DPDP data export downloaded', 'success');
  };

  const navItems: { id: 'appearance' | 'security' | 'sessions' | 'history' | 'privacy'; label: string; desc: string; icon: React.ReactNode }[] = [
    { id: 'appearance', label: 'Appearance & Theme', desc: 'Outlook-style personal look', icon: <Palette className="w-4 h-4" /> },
    { id: 'security', label: 'Security & MFA', desc: 'Two-factor authenticator', icon: <Shield className="w-4 h-4" /> },
    { id: 'sessions', label: 'Active Sessions', desc: 'Signed-in devices', icon: <Laptop className="w-4 h-4" /> },
    { id: 'history', label: 'Login History', desc: 'Recent account access', icon: <History className="w-4 h-4" /> },
    { id: 'privacy', label: 'Privacy & DPDP', desc: 'Export or delete data', icon: <ShieldCheck className="w-4 h-4" /> },
  ];

  const sessions: any[] = sessQ.data?.data || [];
  const history: any[] = histQ.data?.data || [];

  return (
    <div className="space-y-5 w-full">
      <header className="pt-1">
        <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-saffron)' }}>
          Account Preferences
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>
          Settings, Theme &amp; Privacy
        </h1>
        <p className="text-xs sm:text-[13px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>
          Manage your Outlook-style theme preference, two-factor authentication, sessions, and India DPDP data rights.
        </p>
      </header>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Outlook-style Settings Navigation Rail */}
        <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-[128px]">
          <Card className="p-2 space-y-0.5">
            {navItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition"
                  style={
                    active
                      ? { backgroundColor: 'var(--hs-saffron-soft)', color: 'var(--hs-saffron)' }
                      : { color: 'var(--hs-ink)' }
                  }
                >
                  <span className="shrink-0">{item.icon}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{item.label}</div>
                    <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{item.desc}</div>
                  </div>
                </button>
              );
            })}
          </Card>
        </aside>

        {/* Settings Main Content Pane */}
        <div className="lg:col-span-8 xl:col-span-9">
          {section === 'appearance' && (
            <Card className="p-6 space-y-4">
              <div>
                <h2 className="font-bold text-base">Appearance &amp; Theme Preferences</h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                  Personalize your HireSphere workspace mode, color palette, and display surface — saved to your account only.
                </p>
              </div>
              <OutlookThemePanel />
            </Card>
          )}

          {section === 'security' && (
            <Card className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold text-base flex items-center gap-2">
                    <KeyRound className="w-4 h-4" style={{ color: 'var(--hs-jade)' }} /> Two-Factor Authentication (TOTP)
                  </h2>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                    Protect your candidate account with a 6-digit authenticator code on login.
                  </p>
                </div>
                <Badge tone={user?.mfa_enabled ? 'jade' : 'neutral'} dot>
                  {user?.mfa_enabled ? 'Enabled' : 'Not Enabled'}
                </Badge>
              </div>
              {!user?.mfa_enabled && !mfaSetupData && (
                <Button variant="saffron" size="sm" onClick={async () => { const r = await api.post('/auth/mfa/setup'); setMfaSetupData(r.data); }}>
                  Set up Authenticator MFA
                </Button>
              )}
              {mfaSetupData && (
                <div className="space-y-3 p-4 rounded-xl border text-xs max-w-md" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="font-semibold">Secret Key: <code className="font-mono-num px-2 py-0.5 rounded bg-black/5">{mfaSetupData.secret}</code></div>
                  <Input label="Enter 6-digit code" placeholder="123456" value={code} onChange={(e) => setCode(e.target.value)} />
                  <Button size="sm" variant="jade" onClick={async () => { await api.post('/auth/mfa/verify', { code }); toast('MFA enabled!', 'success'); setMfaSetupData(null); refreshUser(); }}>
                    Confirm &amp; Enable
                  </Button>
                </div>
              )}
            </Card>
          )}

          {section === 'sessions' && (
            <Card className="p-0 overflow-hidden">
              <div className="px-5 py-4 border-b" style={{ borderColor: 'var(--hs-border)' }}>
                <h2 className="font-bold text-base">Active Sessions ({sessions.length})</h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Review devices signed into your account and revoke unused sessions.</p>
              </div>
              <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {sessions.slice(0, 10).map((s: any) => (
                  <div key={s.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="flex items-center gap-3 min-w-0">
                      <Laptop className="w-4 h-4 shrink-0" style={{ color: 'var(--hs-muted)' }} />
                      <div className="min-w-0">
                        <div className="font-bold truncate flex items-center gap-2">
                          <span>{s.device_label}</span>
                          {s.is_current && <Badge tone="jade" dot>Current</Badge>}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{s.ip_address || 'local'}</div>
                      </div>
                    </div>
                    {!s.is_revoked && !s.is_current && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => { await api.del(`/auth/sessions/${s.id}`); qc.invalidateQueries({ queryKey: ['sessions'] }); toast('Session revoked', 'info'); }}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {section === 'history' && (
            <Card className="p-0 overflow-hidden">
              <div className="px-5 py-4 border-b" style={{ borderColor: 'var(--hs-border)' }}>
                <h2 className="font-bold text-base">Recent Login History</h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Audit log of recent sign-in attempts.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b uppercase text-[10.5px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)', backgroundColor: 'var(--hs-surface-alt)' }}>
                      <th className="px-5 py-2.5">Date &amp; Time</th>
                      <th className="px-5 py-2.5">Method</th>
                      <th className="px-5 py-2.5 text-right">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                    {history.slice(0, 12).map((h: any) => (
                      <tr key={h.id}>
                        <td className="px-5 py-3 font-mono-num">{new Date(h.created_at).toLocaleString('en-IN')}</td>
                        <td className="px-5 py-3 capitalize font-medium">{h.auth_method}</td>
                        <td className="px-5 py-3 text-right">
                          <Badge tone={h.success ? 'jade' : 'rose'}>{h.success ? 'Success' : h.failure_reason || 'Failed'}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {section === 'privacy' && (
            <div className="grid sm:grid-cols-2 gap-4">
              <Card className="p-5 space-y-3">
                <div className="font-bold text-sm flex items-center gap-2"><Download className="w-4 h-4" style={{ color: 'var(--hs-jade)' }} /> Export My Data (DPDP)</div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--hs-muted)' }}>
                  Download a portable JSON copy of your profile, applications, preferences, and account history.
                </p>
                <Button size="sm" variant="outline" onClick={exportData}>
                  <Download className="w-3.5 h-3.5" /> Download JSON Export
                </Button>
              </Card>

              <Card className="p-5 space-y-3 border-rose-200">
                <div className="font-bold text-sm flex items-center gap-2 text-rose-600"><Trash2 className="w-4 h-4" /> Account Deletion Request</div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--hs-muted)' }}>
                  Submit a formal data erasure request under India&apos;s Digital Personal Data Protection Act.
                </p>
                <Button size="sm" variant="danger" onClick={async () => { await api.post('/auth/data-deletion-request', { reason: 'User requested via settings' }); toast('Deletion request submitted', 'info'); }}>
                  Request Deletion
                </Button>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
