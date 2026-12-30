import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, ArrowRight, Award, Briefcase, Check, CheckCircle2, Gift, Linkedin, Mail, MapPin,
  Phone, Search, Send, Sparkles, UserPlus, Users, X,
} from 'lucide-react';
import {
  api, Badge, Button, Card, Input, Select, Textarea, useAuth, useToast,
} from '@hiresphere/shared-ui';

const STATUS_TONE: Record<string, 'saffron' | 'indigo' | 'jade' | 'rose' | 'neutral'> = {
  invited: 'saffron',
  candidate_submitted: 'indigo',
  submitted: 'indigo',
  screening: 'saffron',
  interviewing: 'indigo',
  offered: 'jade',
  hired: 'jade',
  bonus_paid: 'jade',
  rejected: 'rose',
};

const STEP_INDEX: Record<string, number> = {
  invited: 0,
  candidate_submitted: 1,
  submitted: 1,
  screening: 1,
  interviewing: 2,
  offered: 3,
  hired: 3,
  bonus_paid: 3,
  rejected: -1,
};

const EMPTY_REF = {
  job_id: '',
  job_title: '',
  candidate_name: '',
  candidate_email: '',
  candidate_phone: '',
  current_location: '',
  preferred_location: '',
  experience_years: 4,
  current_company: '',
  current_ctc_lpa: '',
  expected_ctc_lpa: '',
  qualification: '',
  earliest_joining_date: '',
  notice_period_days: 30,
  linkedin_url: '',
  portfolio_url: '',
  skills_text: '',
  relationship: 'Former Colleague',
  notes: '',
  consent_confirmed: true,
};

/**
 * Employee HRMS — External Candidate Referral Studio.
 * Split-Cockpit layout: Sticky Open Roles Bounty Board (Left) + Referral Tracker (Right).
 */
export const ReferralsPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [open, setOpen] = useState(false);
  const [drawerStep, setDrawerStep] = useState<1 | 2 | 3>(1);
  const [lockedJob, setLockedJob] = useState<any | null>(null);
  const [form, setForm] = useState({ ...EMPTY_REF });
  const [search, setSearch] = useState('');
  const [roleSearch, setRoleSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const isHrOrAdmin = Boolean(
    user?.roles?.some((r: string) =>
      ['hr_manager', 'employer_owner', 'employer_admin', 'recruiter', 'ta_director', 'master_super_admin', 'platform_admin'].includes(r),
    ),
  );

  const q = useQuery({
    queryKey: ['hrms-referrals'],
    queryFn: () => api.get('/employers/hrms/referrals'),
  });

  const data = q.data?.data;
  const items: any[] = data?.items || [];
  const openJobs: any[] = data?.open_jobs || [];
  const stats = data?.stats || { total: 0, active: 0, hired: 0, total_bonus: 0 };

  const submitMut = useMutation({
    mutationFn: () => {
      const matchedJob = openJobs.find((j) => j.id === form.job_id);
      return api.post('/employers/hrms/referrals', {
        job_id: form.job_id || null,
        job_title: form.job_title.trim() || matchedJob?.title || 'Open Role',
        candidate_name: form.candidate_name.trim(),
        candidate_email: form.candidate_email.trim(),
        candidate_phone: form.candidate_phone.trim(),
        current_location: form.current_location.trim(),
        preferred_location: form.preferred_location.trim(),
        experience_years: Number(form.experience_years || 0),
        current_company: form.current_company.trim(),
        current_ctc_lpa: form.current_ctc_lpa === '' ? null : Number(form.current_ctc_lpa),
        expected_ctc_lpa: form.expected_ctc_lpa === '' ? null : Number(form.expected_ctc_lpa),
        qualification: form.qualification.trim(),
        earliest_joining_date: form.earliest_joining_date || null,
        notice_period_days: Number(form.notice_period_days || 30),
        linkedin_url: form.linkedin_url.trim(),
        portfolio_url: form.portfolio_url.trim(),
        skills: form.skills_text.split(',').map((s) => s.trim()).filter(Boolean),
        relationship: form.relationship,
        notes: form.notes.trim(),
      });
    },
    onSuccess: (r) => {
      toast(r.message || 'Referral submitted!', 'success');
      setOpen(false);
      setLockedJob(null);
      setForm({ ...EMPTY_REF });
      qc.invalidateQueries({ queryKey: ['hrms-referrals'] });
    },
    onError: (e: any) => toast(e.message || 'Could not submit referral', 'error'),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.post(`/employers/hrms/referrals/${id}/status`, { status }),
    onSuccess: (r) => {
      toast(r.message || 'Referral status updated!', 'success');
      qc.invalidateQueries({ queryKey: ['hrms-referrals'] });
    },
    onError: (e: any) => toast(e.message || 'Could not update status', 'error'),
  });

  const visibleJobs = openJobs.filter((j) => {
    const n = roleSearch.trim().toLowerCase();
    if (!n) return true;
    return `${j.title} ${j.department_name || ''} ${j.city || ''}`.toLowerCase().includes(n);
  });

  const visible = items.filter((r) => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    const n = search.trim().toLowerCase();
    if (!n) return true;
    return `${r.ref_code} ${r.candidate_name} ${r.candidate_email} ${r.job_title} ${r.referred_by_name} ${(r.skills || []).join(' ')}`
      .toLowerCase()
      .includes(n);
  });

  return (
    <div className="space-y-5 emp-fade-up">
      {/* Crisp Editorial Header Strip (Airy Light Layout) */}
      <div className="rounded-3xl border bg-white p-5 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4" style={{ borderColor: '#E2E8F0' }}>
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10.5px] font-extrabold uppercase tracking-wider">
              <Gift className="w-3 h-3" /> External Referral Studio
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10.5px] font-extrabold font-mono-num">
              <Award className="w-3 h-3" /> ₹25,000 Bonus / Hire
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Refer a Friend &amp; Earn Rewards</h1>
          <p className="text-xs text-slate-500 max-w-2xl">
            Pick an open role on the left bounty board or submit any external talent directly — track every stage from submission to reward payout.
          </p>
        </div>

        <Button
          variant="saffron"
          onClick={() => {
            setLockedJob(null);
            setDrawerStep(1);
            setForm({ ...EMPTY_REF });
            setOpen(true);
          }}
        >
          <UserPlus className="w-4 h-4" /> Refer External Candidate
        </Button>
      </div>

      {/* 2-Column Split Studio: Sticky Bounty Board (4 cols) + Referral Tracker (8 cols) */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Open Roles Bounty Board */}
        <aside className="lg:col-span-4 lg:sticky lg:top-4">
          <Card className="p-0 overflow-hidden shadow-sm">
            <div className="p-4 border-b bg-slate-50 space-y-2.5" style={{ borderColor: '#E2E8F0' }}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800 inline-flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-indigo-600" /> Open Roles ({openJobs.length})
                </span>
                <Badge tone="jade">₹25k each</Badge>
              </div>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border bg-white" style={{ borderColor: '#E2E8F0' }}>
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  value={roleSearch}
                  onChange={(e) => setRoleSearch(e.target.value)}
                  placeholder="Filter open roles..."
                  className="flex-1 text-xs bg-transparent outline-none"
                />
              </div>
            </div>

            <div className="divide-y max-h-[62vh] overflow-y-auto" style={{ borderColor: '#F1F5F9' }}>
              {visibleJobs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">No open roles match your search.</div>
              ) : (
                visibleJobs.map((j) => (
                  <div key={j.id} className="p-3.5 hover:bg-indigo-50/40 transition flex items-start justify-between gap-2.5 group">
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-extrabold text-slate-900 line-clamp-1">{j.title}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap">
                        <span>{j.department_name || 'General'}</span>
                        <span className="inline-flex items-center gap-0.5"><MapPin className="w-3 h-3" /> {j.city}</span>
                      </div>
                      <span className="inline-block text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 uppercase">
                        {j.work_mode || 'hybrid'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLockedJob(j);
                        setDrawerStep(1);
                        setForm({ ...EMPTY_REF, job_id: j.id, job_title: j.title, preferred_location: j.city || '' });
                        setOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 group-hover:bg-indigo-600 text-white text-[10.5px] font-extrabold shrink-0 transition"
                    >
                      Refer <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </Card>
        </aside>

        {/* RIGHT COLUMN: Stats + Live Referral Tracker */}
        <div className="lg:col-span-8 space-y-4">
          {/* 3 Clean Metric Tiles */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Total Referrals', val: stats.total, color: '#0F172A', bg: '#F8FAFC', icon: <Users className="w-4 h-4" /> },
              { label: 'In Pipeline', val: stats.active, color: '#4F46E5', bg: '#EEF2FF', icon: <Sparkles className="w-4 h-4" /> },
              { label: 'Hired & Rewarded', val: stats.hired, color: '#059669', bg: '#ECFDF5', icon: <CheckCircle2 className="w-4 h-4" /> },
            ].map((k) => (
              <div key={k.label} className="rounded-2xl border p-4 flex items-center justify-between gap-2 bg-white shadow-xs" style={{ borderColor: '#E2E8F0' }}>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{k.label}</div>
                  <div className="text-2xl font-black font-mono-num mt-0.5" style={{ color: k.color }}>{k.val}</div>
                </div>
                <span className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0" style={{ backgroundColor: k.bg, color: k.color }}>
                  {k.icon}
                </span>
              </div>
            ))}
          </div>

          {/* Search & Status Filter Pills */}
          <Card className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(['all', 'invited', 'candidate_submitted', 'screening', 'interviewing', 'offered', 'hired', 'rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border capitalize transition ${
                    statusFilter === st ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border bg-slate-50 sm:w-52" style={{ borderColor: '#E2E8F0' }}>
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search referrals..." className="flex-1 text-xs bg-transparent outline-none" />
            </div>
          </Card>

          {/* Referral Cards with Live 4-Step Progress Bar */}
          {visible.length === 0 ? (
            <Card className="p-10 text-center space-y-2 border-dashed">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 mx-auto flex items-center justify-center">
                <UserPlus className="w-6 h-6" />
              </div>
              <div className="text-sm font-extrabold text-slate-900">No referrals submitted yet</div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Click <strong>Refer →</strong> beside any open role on the left, or click <strong>Refer External Candidate</strong> above to recommend someone outside the company.
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {visible.map((r) => {
                const sIdx = STEP_INDEX[r.status] ?? 0;
                const steps = ['Submitted', 'Screening', 'Interview', 'Hired'];
                return (
                  <Card key={r.id} className="p-4 sm:p-5 space-y-3 hover:shadow-md transition">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono-num text-[10.5px] font-extrabold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                            {r.ref_code}
                          </span>
                          <Badge tone={STATUS_TONE[r.status] || 'neutral'}>{r.status.replace('_', ' ')}</Badge>
                          <span className="text-[10.5px] font-semibold text-slate-500">by {r.referred_by_name}</span>
                        </div>
                        <h3 className="text-base font-extrabold text-slate-900">{r.candidate_name}</h3>
                        <div className="text-xs font-semibold text-slate-600">Role: {r.job_title}</div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono-num font-extrabold px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 shrink-0">
                        <Gift className="w-3.5 h-3.5" /> ₹{Number(r.referral_bonus || 25000).toLocaleString('en-IN')}
                      </span>
                    </div>

                    {/* 4-Step Mini Progress Track */}
                    {sIdx >= 0 && (
                      <div className="grid grid-cols-4 gap-1.5">
                        {steps.map((lbl, idx) => (
                          <div key={lbl} className="space-y-1">
                            <div className="h-1.5 rounded-full" style={{ backgroundColor: idx <= sIdx ? '#10B981' : '#E2E8F0' }} />
                            <div className={`text-[9.5px] font-bold ${idx <= sIdx ? 'text-emerald-700' : 'text-slate-400'}`}>{lbl}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1"><Mail className="w-3 h-3" /> {r.candidate_email}</span>
                      {r.candidate_phone && <span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" /> {r.candidate_phone}</span>}
                      <span>{r.experience_years} yrs · {r.current_company || '—'} · Notice {r.notice_period_days}d</span>
                      {r.linkedin_url && (
                        <a href={r.linkedin_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-700 font-bold hover:underline">
                          <Linkedin className="w-3 h-3" /> Profile
                        </a>
                      )}
                    </div>

                    {(r.skills || []).length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {r.skills.map((sk: string) => <Badge key={sk} tone="indigo">{sk}</Badge>)}
                      </div>
                    )}

                    {r.apply_url && (
                      <div className="pt-2 border-t flex items-center justify-between gap-2 text-[11px] flex-wrap" style={{ borderColor: '#F1F5F9' }}>
                        <span className="text-slate-500">
                          {r.status === 'invited' ? '✉️ Email invite sent — awaiting candidate submission' : '✅ Candidate submitted full details — synced to HR Portal'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(r.apply_url);
                            toast('Candidate application link copied!', 'success');
                          }}
                          className="font-bold text-indigo-700 hover:underline"
                        >
                          Copy Candidate Apply Link
                        </button>
                      </div>
                    )}

                    {isHrOrAdmin && (
                      <div className="pt-2.5 border-t flex items-center justify-between gap-2 text-[11px]" style={{ borderColor: '#F1F5F9' }}>
                        <span className="font-bold text-slate-500">HR Stage Update</span>
                        <select
                          value={r.status}
                          onChange={(e) => statusMut.mutate({ id: r.id, status: e.target.value })}
                          className="px-2.5 py-1 rounded-lg border bg-white text-[11px] font-bold"
                          style={{ borderColor: '#CBD5E1' }}
                        >
                          {['submitted', 'screening', 'interviewing', 'offered', 'hired', 'bonus_paid', 'rejected'].map((s) => (
                            <option key={s} value={s}>{s.replace('_', ' ').toUpperCase()}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Spacious 3-Step Right-to-Left Slide-Over Drawer for External Referral */}
      {open && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9990] flex justify-end bg-slate-950/45 backdrop-blur-xs"
          onClick={() => { setOpen(false); setLockedJob(null); }}
        >
          <div
            className="w-full max-w-2xl h-full bg-white shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Drawer Header */}
            <div className="px-6 py-5 border-b bg-white flex items-start justify-between gap-4 shrink-0" style={{ borderColor: '#E2E8F0' }}>
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-extrabold uppercase tracking-wider">
                    <Gift className="w-3 h-3" /> {lockedJob ? 'Locked Role Referral' : 'External Referral'}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold font-mono-num">
                    ₹25,000 Bonus on Hire
                  </span>
                </div>
                <h2 className="text-xl font-extrabold tracking-tight text-slate-900 truncate">
                  {lockedJob ? lockedJob.title : 'Refer an External Candidate'}
                </h2>
                {lockedJob && (
                  <p className="text-xs text-slate-500">
                    {lockedJob.department_name || 'General'} · {lockedJob.city} ({lockedJob.work_mode || 'hybrid'})
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => { setOpen(false); setLockedJob(null); }}
                className="w-9 h-9 rounded-full border border-slate-200 hover:bg-slate-100 flex items-center justify-center shrink-0 transition"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4 text-slate-600" />
              </button>
            </div>

            {/* Interactive 3-Step Pill Bar */}
            <div className="px-6 py-3 bg-slate-50 border-b grid grid-cols-3 gap-2 shrink-0" style={{ borderColor: '#E2E8F0' }}>
              {([
                { num: 1 as const, label: 'Role & Contact' },
                { num: 2 as const, label: 'Experience & CTC' },
                { num: 3 as const, label: 'Links & Endorse' },
              ]).map((s) => {
                const isAct = drawerStep === s.num;
                const isDone = drawerStep > s.num;
                return (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => setDrawerStep(s.num)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left text-xs font-extrabold transition ${
                      isAct
                        ? 'bg-white border-indigo-500 text-indigo-800 shadow-xs ring-2 ring-indigo-500/10'
                        : isDone
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-white/60 border-slate-200 text-slate-500 hover:bg-white'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[10.5px] font-black shrink-0 ${
                        isAct ? 'bg-indigo-600 text-white' : isDone ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5" /> : s.num}
                    </span>
                    <span className="truncate">{s.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Spacious Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-xs">
              {drawerStep === 1 && (
                <div className="space-y-4">
                  {!lockedJob && (
                    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                      <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-indigo-800">Select Target Role</div>
                      <div className="grid sm:grid-cols-2 gap-3">
                        <Select
                          label="Open Role *"
                          value={form.job_id}
                          onChange={(e) => {
                            const hit = openJobs.find((j) => j.id === e.target.value);
                            setForm({ ...form, job_id: e.target.value, job_title: hit ? hit.title : form.job_title, preferred_location: hit?.city || form.preferred_location });
                          }}
                          options={[
                            { value: '', label: 'Choose an open role...' },
                            ...openJobs.map((j) => ({ value: j.id, label: `${j.title} — ${j.city}` })),
                          ]}
                        />
                        <Input label="Or Custom Role Title *" value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} placeholder="e.g. Senior QA Automation Engineer" />
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Candidate Identity &amp; Contact</div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <Input label="Candidate Full Name *" value={form.candidate_name} onChange={(e) => setForm({ ...form, candidate_name: e.target.value })} placeholder="Full legal name" />
                      <Input label="Candidate Email *" type="email" value={form.candidate_email} onChange={(e) => setForm({ ...form, candidate_email: e.target.value })} placeholder="friend@email.com" />
                      <Input label="Phone / WhatsApp *" value={form.candidate_phone} onChange={(e) => setForm({ ...form, candidate_phone: e.target.value })} placeholder="+91 98XXXXXXXX" />
                      <Input label="Highest Qualification" value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} placeholder="e.g. B.Tech / MCA / M.Sc" />
                      <Input label="Current Location" value={form.current_location} onChange={(e) => setForm({ ...form, current_location: e.target.value })} placeholder="e.g. Hyderabad" />
                      <Input label="Preferred Location" value={form.preferred_location} onChange={(e) => setForm({ ...form, preferred_location: e.target.value })} placeholder="e.g. Hyderabad / Hybrid" />
                    </div>
                  </div>
                </div>
              )}

              {drawerStep === 2 && (() => {
                const cur = Number(form.current_ctc_lpa || 0);
                const exp = Number(form.expected_ctc_lpa || 0);
                const hikePct = cur > 0 && exp > 0 ? Math.round(((exp - cur) / cur) * 100) : null;
                return (
                  <div className="space-y-4">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Experience, Compensation &amp; Availability</div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <Input label="Current Company" value={form.current_company} onChange={(e) => setForm({ ...form, current_company: e.target.value })} placeholder="e.g. Infosys / TCS" />
                      <Input label="Total Experience (yrs)" type="number" value={form.experience_years} onChange={(e) => setForm({ ...form, experience_years: Number(e.target.value) })} />
                      <Input label="Notice Period (days)" type="number" value={form.notice_period_days} onChange={(e) => setForm({ ...form, notice_period_days: Number(e.target.value) })} />
                      <Input label="Earliest Joining Date" type="date" value={form.earliest_joining_date} onChange={(e) => setForm({ ...form, earliest_joining_date: e.target.value })} />
                      <Input label="Current CTC (LPA)" type="number" value={form.current_ctc_lpa} onChange={(e) => setForm({ ...form, current_ctc_lpa: e.target.value })} placeholder="e.g. 16" />
                      <Input label="Expected CTC (LPA)" type="number" value={form.expected_ctc_lpa} onChange={(e) => setForm({ ...form, expected_ctc_lpa: e.target.value })} placeholder="e.g. 22" />
                    </div>
                    {hikePct !== null && (
                      <div className={`rounded-2xl border p-4 flex items-center justify-between ${hikePct > 45 ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200'}`}>
                        <div>
                          <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-600">Expected Hike Calculation (Auto)</div>
                          <div className="text-xs text-slate-700 mt-0.5">
                            From <strong>₹{cur} LPA</strong> → <strong>₹{exp} LPA</strong> (+₹{(exp - cur).toFixed(1)} LPA)
                          </div>
                        </div>
                        <span className={`text-xl font-black font-mono-num ${hikePct > 45 ? 'text-amber-700' : 'text-emerald-700'}`}>
                          {hikePct > 0 ? `+${hikePct}%` : `${hikePct}%`}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {drawerStep === 3 && (
                <div className="space-y-4">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Profile Links, Skills &amp; Your Endorsement</div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Input label="LinkedIn Profile URL" value={form.linkedin_url} onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })} placeholder="https://linkedin.com/in/..." />
                    <Input label="Resume / Portfolio Link" value={form.portfolio_url} onChange={(e) => setForm({ ...form, portfolio_url: e.target.value })} placeholder="https://drive.google.com/..." />
                    <Select
                      label="How Do You Know Them?"
                      value={form.relationship}
                      onChange={(e) => setForm({ ...form, relationship: e.target.value })}
                      options={[
                        { value: 'Former Colleague', label: 'Former Colleague' },
                        { value: 'College Alumni', label: 'College Alumni' },
                        { value: 'Friend / Network', label: 'Friend / Network' },
                        { value: 'Industry Contact', label: 'Industry Contact' },
                      ]}
                    />
                    <Input label="Key Skills (comma-separated)" value={form.skills_text} onChange={(e) => setForm({ ...form, skills_text: e.target.value })} placeholder="Playwright, Azure DevOps, Python" />
                  </div>
                  <Textarea label="Why Are They a Great Fit?" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Highlight their strengths, projects, and cultural fit..." />
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 text-[11px] text-indigo-900">
                    <strong>What happens next:</strong> Submitting automatically sends a styled invitation email to <strong>{form.candidate_email || 'the candidate'}</strong> with a private link to confirm their details. Once submitted, HR receives it live inside <strong>Referral Applications</strong>.
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.consent_confirmed}
                      onChange={(e) => setForm({ ...form, consent_confirmed: e.target.checked })}
                    />
                    <span>I confirm I have the candidate’s consent to share their profile with HR.</span>
                  </label>
                </div>
              )}
            </div>

            {/* Sticky Drawer Footer */}
            <div className="px-6 py-4 border-t bg-slate-50 flex items-center justify-between gap-3 shrink-0" style={{ borderColor: '#E2E8F0' }}>
              <span className="text-[11px] font-bold text-slate-500">Step {drawerStep} of 3</span>
              <div className="flex items-center gap-2">
                {drawerStep > 1 && (
                  <Button variant="outline" onClick={() => setDrawerStep((s) => (s - 1) as any)}>
                    <ArrowLeft className="w-3.5 h-3.5" /> Back
                  </Button>
                )}
                {drawerStep < 3 ? (
                  <Button
                    variant="primary"
                    disabled={drawerStep === 1 && (!form.candidate_name.trim() || !form.candidate_email.trim())}
                    onClick={() => setDrawerStep((s) => (s + 1) as any)}
                  >
                    Continue <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                ) : (
                  <Button
                    variant="saffron"
                    loading={submitMut.isPending}
                    disabled={!form.candidate_name.trim() || !form.candidate_email.trim() || !form.consent_confirmed}
                    onClick={() => submitMut.mutate()}
                  >
                    <Send className="w-3.5 h-3.5" /> Submit &amp; Email Invite
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
};
