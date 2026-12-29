import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award, CheckCircle2, Gift, GraduationCap, HeartPulse, Inbox, Plus,
  ShieldCheck, Sparkles, Target, X,
} from 'lucide-react';
import { api, Badge, Button, Card, SkeletonCard, formatLabel, useToast } from '@hiresphere/shared-ui';

const fmtINR = (n?: number | null) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(n || 0));

const approvalTone = (st?: string): 'jade' | 'saffron' | 'rose' | 'indigo' | 'neutral' => {
  if (st === 'approved' || st === 'enrolled' || st === 'active') return 'jade';
  if (st === 'pending_manager' || st === 'pending' || st === 'revision_requested') return 'saffron';
  if (st === 'rejected') return 'rose';
  if (st === 'eligible') return 'indigo';
  return 'neutral';
};

function useWorkdayData() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['ess-hrms'], queryFn: () => api.get('/employers/hrms') });
  const d = q.data?.data;
  const me = (d?.employees || [])[0] || null;
  const refresh = () => qc.invalidateQueries({ queryKey: ['ess-hrms'] });
  return { q, d, me, refresh };
}

/* ── WORKDAY UNIFIED APPROVALS INBOX (/inbox) ── */
export const MyInboxPage: React.FC = () => {
  const { q, d, refresh } = useWorkdayData();
  const { toast } = useToast();

  const leaveMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      api.post(`/employers/hrms/leaves/${id}/decision`, { status }),
    onSuccess: (r) => { toast(r.message, 'success'); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const okrMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' | 'revision_requested' }) =>
      api.post(`/employers/hrms/okrs/${id}/decision`, { status }),
    onSuccess: (r) => { toast(r.message, 'success'); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const certMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      api.post(`/employers/hrms/certifications/${id}/decision`, { status }),
    onSuccess: (r) => { toast(r.message, 'success'); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const tsApproveMut = useMutation({
    mutationFn: (id: string) => api.post(`/employers/hrms/timesheets/${id}/approve`, {}),
    onSuccess: (r) => { toast(r.message, 'success'); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  if (q.isLoading) return <div className="grid sm:grid-cols-2 gap-4"><SkeletonCard /><SkeletonCard /></div>;

  const pLeaves: any[] = d?.team_pending_leaves || [];
  const pOkrs: any[] = d?.team_pending_okrs || [];
  const pCerts: any[] = d?.team_pending_certs || [];
  const pTimesheets: any[] = d?.team_pending_timesheets || [];
  const lateTeam: any[] = d?.team_late_timesheets || [];
  const total = pLeaves.length + pOkrs.length + pCerts.length + pTimesheets.length;

  return (
    <div className="space-y-4 emp-fade-up">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-extrabold inline-flex items-center gap-2">
            <Inbox className="w-6 h-6 text-teal-600" /> Workday Approvals Inbox
          </h1>
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
            Unified manager action queue for your direct reports' Leaves, Goals &amp; OKRs, and Certifications.
          </p>
        </div>
        <Badge tone={total > 0 ? 'saffron' : 'jade'}>{total} pending task(s)</Badge>
      </div>

      {total === 0 ? (
        <Card className="p-12 text-center space-y-2">
          <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500" />
          <div className="font-extrabold text-base">You're all caught up!</div>
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
            No pending Leaves, Goals/OKRs, or Certifications require your Reporting Manager approval right now.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {pLeaves.length > 0 && (
            <Card className="p-0 overflow-hidden">
              <div className="px-5 py-3 border-b font-extrabold text-sm flex justify-between" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <span>Leave Requests ({pLeaves.length})</span>
                <Badge tone="saffron">Attendance Gate</Badge>
              </div>
              <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {pLeaves.map((lv) => (
                  <div key={lv.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold">{lv.full_name} · {formatLabel(lv.leave_type)} ({lv.days}d)</div>
                      <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{lv.start_date} → {lv.end_date} · {lv.reason}</div>
                    </div>
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="jade" onClick={() => leaveMut.mutate({ id: lv.id, status: 'approved' })}>Approve &amp; Apply</Button>
                      <Button size="sm" variant="danger" onClick={() => leaveMut.mutate({ id: lv.id, status: 'rejected' })}>Reject</Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {pOkrs.length > 0 && (
            <Card className="p-0 overflow-hidden">
              <div className="px-5 py-3 border-b font-extrabold text-sm flex justify-between" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <span>Goals &amp; OKRs ({pOkrs.length})</span>
                <Badge tone="indigo">Performance</Badge>
              </div>
              <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {pOkrs.map((o) => (
                  <div key={o.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold">{o.owner_name} · {o.quarter}</div>
                      <div className="text-[11.5px]">{o.objective}</div>
                    </div>
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="jade" onClick={() => okrMut.mutate({ id: o.id, status: 'approved' })}>Approve</Button>
                      <Button size="sm" variant="outline" onClick={() => okrMut.mutate({ id: o.id, status: 'revision_requested' })}>Revise</Button>
                      <Button size="sm" variant="danger" onClick={() => okrMut.mutate({ id: o.id, status: 'rejected' })}>Reject</Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {pCerts.length > 0 && (
            <Card className="p-0 overflow-hidden">
              <div className="px-5 py-3 border-b font-extrabold text-sm flex justify-between" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <span>Certifications &amp; Training ({pCerts.length})</span>
                <Badge tone="jade">Learning</Badge>
              </div>
              <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {pCerts.map((c) => (
                  <div key={c.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold">{c.full_name} · {c.title}</div>
                      <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{c.issuer} · {formatLabel(c.type)} · Stipend: {fmtINR(c.cost_inr)}</div>
                    </div>
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="jade" onClick={() => certMut.mutate({ id: c.id, status: 'approved' })}>Approve</Button>
                      <Button size="sm" variant="danger" onClick={() => certMut.mutate({ id: c.id, status: 'rejected' })}>Reject</Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {pTimesheets.length > 0 && (
            <Card className="p-0 overflow-hidden border-rose-300">
              <div className="px-5 py-3 border-b bg-rose-50 font-extrabold text-sm flex justify-between">
                <span className="text-rose-900">Pending Timesheet Approvals ({pTimesheets.length})</span>
                <Badge tone="rose">Friday EOD SLA</Badge>
              </div>
              <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {pTimesheets.map((ts) => (
                  <div key={ts.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold">{ts.full_name} · {ts.project_code} ({ts.hours}h)</div>
                      <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{ts.work_date} · {ts.task}</div>
                    </div>
                    <Button size="sm" variant="jade" onClick={() => tsApproveMut.mutate(ts.id)}>Approve Timesheet</Button>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {lateTeam.length > 0 && (
            <Card className="p-0 overflow-hidden border-amber-300">
              <div className="px-5 py-3 border-b bg-amber-50 font-extrabold text-sm flex justify-between">
                <span className="text-amber-900">Late Team Timesheets ({lateTeam.length})</span>
                <Badge tone="saffron">Past Friday EOD</Badge>
              </div>
              <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {lateTeam.map((r) => (
                  <div key={r.member_id} className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div><strong>{r.full_name}</strong> <span style={{ color: 'var(--hs-muted)' }}>({r.department_name})</span></div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num font-bold">{r.hours_logged}h / {r.target_hours}h</span>
                      <Badge tone={r.is_submission_late ? 'rose' : 'saffron'}>{r.is_submission_late ? 'Missing' : 'Approval Late'}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
};

/* ── WORKDAY LEARNING & CERTIFICATIONS (/learning) ── */
export const MyLearningPage: React.FC = () => {
  const { d, me, refresh } = useWorkdayData();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: '', type: 'certification', issuer: '', credential_id: '', cost_inr: '0', expiry_date: '',
  });

  const addMut = useMutation({
    mutationFn: () =>
      api.post('/employers/hrms/certifications', {
        member_id: me?.member_id,
        ...form,
        cost_inr: Number(form.cost_inr || 0),
      }),
    onSuccess: (r) => {
      toast(r.message, 'success');
      setOpen(false);
      setForm({ title: '', type: 'certification', issuer: '', credential_id: '', cost_inr: '0', expiry_date: '' });
      refresh();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const decideMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      api.post(`/employers/hrms/certifications/${id}/decision`, { status }),
    onSuccess: (r) => { toast(r.message, 'success'); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const certs: any[] = d?.certifications || [];
  const pCerts: any[] = d?.team_pending_certs || [];

  return (
    <div className="space-y-4 emp-fade-up">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-extrabold inline-flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-teal-600" /> Learning &amp; Certifications
          </h1>
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
            Track certifications, training &amp; stipend claims — all submissions route to your Reporting Manager for approval.
          </p>
        </div>
        <Button size="sm" variant="jade" onClick={() => setOpen(true)}>
          <Plus className="w-4 h-4" /> Submit Certification
        </Button>
      </div>

      {pCerts.length > 0 && (
        <Card className="p-0 overflow-hidden border-amber-300">
          <div className="px-5 py-3 border-b bg-amber-50 flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-amber-900">Team Certifications Awaiting Approval ({pCerts.length})</h3>
            <Badge tone="saffron">Manager Action</Badge>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
            {pCerts.map((c) => (
              <div key={c.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <strong>{c.full_name}</strong> · {c.title} <span style={{ color: 'var(--hs-muted)' }}>({c.issuer} · {fmtINR(c.cost_inr)})</span>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="jade" onClick={() => decideMut.mutate({ id: c.id, status: 'approved' })}>Approve</Button>
                  <Button size="sm" variant="danger" onClick={() => decideMut.mutate({ id: c.id, status: 'rejected' })}>Reject</Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {certs.map((c) => (
          <Card key={c.id} className="p-5 space-y-2.5 emp-lift">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge tone="indigo">{formatLabel(c.type)}</Badge>
                <Badge tone={approvalTone(c.approval_status)}>
                  {c.approval_status === 'pending_manager' ? 'Pending Manager' : formatLabel(c.approval_status)}
                </Badge>
              </div>
              <Award className="w-5 h-5 text-teal-600 shrink-0" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm">{c.title}</h3>
              <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
                {c.issuer} · {c.full_name} {c.credential_id ? `· ID: ${c.credential_id}` : ''}
              </p>
            </div>
            <div className="pt-2 border-t flex flex-wrap justify-between gap-2 text-[11px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
              <span>Approver: <strong>{c.decided_by || c.reporting_manager_name || 'Manager'}</strong></span>
              <span className="font-mono-num font-bold">{c.cost_inr > 0 ? `Stipend: ${fmtINR(c.cost_inr)}` : 'No reimbursement'}</span>
            </div>
          </Card>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }} onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-3.5 border-b flex justify-between items-center" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
              <h3 className="font-extrabold text-sm">Submit Certification / Training</h3>
              <button type="button" onClick={() => setOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900">
                Routed to <strong>{me?.reporting_manager_name || 'Company Owner'}</strong> for approval before adding to your verified Workday transcript.
              </div>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Certification / Course Title" className="w-full px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
              <div className="grid grid-cols-2 gap-2">
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="px-3 py-2 rounded-xl border font-bold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <option value="certification">Certification</option>
                  <option value="training">Training</option>
                  <option value="workshop">Workshop</option>
                  <option value="degree">Degree / Program</option>
                </select>
                <input value={form.issuer} onChange={(e) => setForm({ ...form, issuer: e.target.value })} placeholder="Issuer (AWS, MSFT…)" className="px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input value={form.credential_id} onChange={(e) => setForm({ ...form, credential_id: e.target.value })} placeholder="Credential ID" className="px-3 py-2 rounded-xl border font-mono-num" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
                <input type="number" value={form.cost_inr} onChange={(e) => setForm({ ...form, cost_inr: e.target.value })} placeholder="Fee INR (optional)" className="px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
              </div>
              <input type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button size="sm" variant="jade" loading={addMut.isPending} disabled={!form.title || !form.issuer} onClick={() => addMut.mutate()}>Submit for Approval</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ── WORKDAY TOTAL REWARDS, BENEFITS & CAREER (/benefits) ── */
export const MyBenefitsPage: React.FC = () => {
  const { d, me } = useWorkdayData();
  const benefits: any[] = d?.benefits || [];
  return (
    <div className="space-y-4 emp-fade-up">
      <div>
        <h1 className="text-2xl font-extrabold inline-flex items-center gap-2">
          <Gift className="w-6 h-6 text-teal-600" /> Benefits, Rewards &amp; Career
        </h1>
        <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
          Workday-style total rewards, insurance coverage, learning stipends &amp; career progression snapshot.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {benefits.map((b) => (
          <Card key={b.id} className="p-5 space-y-2.5 emp-lift">
            <div className="flex items-center justify-between">
              <Badge tone="indigo">{b.category}</Badge>
              <Badge tone={approvalTone(b.status)}>{formatLabel(b.status)}</Badge>
            </div>
            <div className="flex items-start gap-2.5">
              <HeartPulse className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-extrabold text-sm">{b.name}</h3>
                <div className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>{b.provider}</div>
              </div>
            </div>
            <div className="pt-2 border-t font-mono-num font-extrabold text-sm text-emerald-700" style={{ borderColor: 'var(--hs-border)' }}>
              {b.value}
            </div>
          </Card>
        ))}
      </div>

      <Card className="p-5 grid sm:grid-cols-3 gap-4 text-xs">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 font-extrabold text-sm"><Sparkles className="w-4 h-4 text-indigo-600" /> Current Role</div>
          <div className="font-bold">{me?.title || 'Team Member'}</div>
          <div style={{ color: 'var(--hs-muted)' }}>{me?.department_name} · {me?.employment_type}</div>
        </div>
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 font-extrabold text-sm"><ShieldCheck className="w-4 h-4 text-emerald-600" /> Reporting Manager</div>
          <div className="font-bold">{me?.reporting_manager_name || 'Top of Org'}</div>
          <div style={{ color: 'var(--hs-muted)' }}>{me?.reporting_manager_title || 'Executive Leadership'}</div>
        </div>
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 font-extrabold text-sm"><Target className="w-4 h-4 text-orange-500" /> Next Appraisal Cycle</div>
          <div className="font-bold">April 2027 (Annual Review)</div>
          <div style={{ color: 'var(--hs-muted)' }}>Based on approved Goals, OKRs &amp; Certifications</div>
        </div>
      </Card>
    </div>
  );
};
