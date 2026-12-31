import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Briefcase, Building2, Calendar, CheckCircle2, Clock, Download, ExternalLink, Eye,
  LayoutGrid, List, MapPin, Plus, Search, ShieldCheck, Sparkles, UserPlus, Users, Wallet, XCircle,
} from 'lucide-react';
import {
  api, Badge, Button, Card, Input, Modal, PageHeader,
  Select, Textarea, formatSalary, useGlobalSearch, useToast,
} from '@hiresphere/shared-ui';

const EMPTY_FORM = {
  title: '',
  department: 'Engineering',
  city: 'Hyderabad',
  country: 'India',
  work_mode: 'hybrid',
  employment_type: 'full_time',
  openings: 1,
  min_experience: 3,
  max_experience: 7,
  salary_min: 1800000,
  salary_max: 2800000,
  currency: 'INR',
  skills_text: '',
  urgency: 'normal',
  target_start_date: '',
  justification: '',
  description: '',
};

/**
 * Employee HRMS — Job Requisition Requests & Multi-Level Approval Workflow.
 * Only VP, Sr Director, Director, Sr Manager & Manager can raise requests.
 * On final approval, the backend automatically publishes the role to Job Postings!
 */
export const JobRequisitionsPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [globalSearch] = useGlobalSearch();
  const [localSearch, setLocalSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [urgencyFilter, setUrgencyFilter] = useState('ALL');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [decisionTarget, setDecisionTarget] = useState<{ req: any; action: 'approve' | 'reject' } | null>(null);
  const [remarks, setRemarks] = useState('');
  const [finalDept, setFinalDept] = useState('');
  const [finalHrId, setFinalHrId] = useState('');
  const [assignTarget, setAssignTarget] = useState<any | null>(null);
  const [recruiterId, setRecruiterId] = useState('');
  const [recruiterNotes, setRecruiterNotes] = useState('');
  const [viewReq, setViewReq] = useState<any | null>(null);

  const q = useQuery({
    queryKey: ['hrms-job-reqs'],
    queryFn: () => api.get('/employers/hrms/job-requisitions'),
  });
  const bpQ = useQuery({
    queryKey: ['emp-org-blueprint'],
    queryFn: () => api.get('/employers/org-blueprint'),
  });
  const bpDepts: any[] = (bpQ.data?.data?.departments || []).filter((d: any) => d.enabled);
  const selectedBpDept = bpDepts.find(
    (d: any) => d.name.toLowerCase() === (form.department || '').trim().toLowerCase()
  );
  const bpRoles: any[] = selectedBpDept
    ? (selectedBpDept.roles || []).filter((r: any) => r.enabled)
    : bpDepts.flatMap((d: any) => (d.roles || []).filter((r: any) => r.enabled));

  const data = q.data?.data;
  const items: any[] = data?.items || [];
  const deptOptions: string[] = data?.departments || ['Engineering', 'Product Engineering', 'Quality Assurance', 'Human Resources', 'Operations'];
  const hrManagers: any[] = data?.hr_managers || [];
  const recruiterList: any[] = data?.recruiters || [];
  const stats = data?.stats || { total: 0, pending: 0, approved_posted: 0, rejected: 0 };
  const canRaise = Boolean(data?.can_raise);
  const isApprover = Boolean(data?.is_final_approver || (data?.my_level ?? 0) >= 3);

  const createMut = useMutation({
    mutationFn: () =>
      api.post('/employers/hrms/job-requisitions', {
        title: form.title,
        department: form.department,
        city: form.city,
        country: form.country,
        work_mode: form.work_mode,
        employment_type: form.employment_type,
        openings: Number(form.openings) || 1,
        min_experience: Number(form.min_experience) || 0,
        max_experience: Number(form.max_experience) || 0,
        salary_min: form.salary_min ? Number(form.salary_min) : null,
        salary_max: form.salary_max ? Number(form.salary_max) : null,
        currency: form.currency,
        skills: form.skills_text.split(',').map((s) => s.trim()).filter(Boolean),
        urgency: form.urgency,
        target_start_date: form.target_start_date || null,
        justification: form.justification,
        description: form.description || form.justification,
      }),
    onSuccess: (r) => {
      toast(r.message || 'Job requisition submitted!', 'success');
      setOpen(false);
      setForm({ ...EMPTY_FORM });
      qc.invalidateQueries({ queryKey: ['hrms-job-reqs'] });
    },
    onError: (e: any) => toast(e.message || 'Failed to submit requisition', 'error'),
  });

  const isFinalStep = Boolean(
    decisionTarget &&
    decisionTarget.action === 'approve' &&
    decisionTarget.req.current_stage_index + 1 >= (decisionTarget.req.approval_chain || []).length,
  );

  const decideMut = useMutation({
    mutationFn: () => {
      const hrHit = hrManagers.find((h) => h.user_id === finalHrId);
      return api.post(`/employers/hrms/job-requisitions/${decisionTarget!.req.id}/decision`, {
        action: decisionTarget!.action,
        remarks,
        ...(isFinalStep
          ? {
              department: finalDept || decisionTarget!.req.department,
              hr_manager_id: finalHrId || undefined,
              hr_manager_name: hrHit?.full_name || undefined,
            }
          : {}),
      });
    },
    onSuccess: (r) => {
      toast(r.message || 'Decision recorded!', 'success');
      setDecisionTarget(null);
      setRemarks('');
      setFinalDept('');
      setFinalHrId('');
      qc.invalidateQueries({ queryKey: ['hrms-job-reqs'] });
      qc.invalidateQueries({ queryKey: ['emp-jobs'] });
    },
    onError: (e: any) => toast(e.message || 'Could not record decision', 'error'),
  });

  const assignRecMut = useMutation({
    mutationFn: () => {
      const rec = recruiterList.find((x) => x.user_id === recruiterId);
      return api.post(`/employers/hrms/job-requisitions/${assignTarget.id}/assign-recruiter`, {
        recruiter_id: recruiterId,
        recruiter_name: rec?.full_name || undefined,
        notes: recruiterNotes,
      });
    },
    onSuccess: (r) => {
      toast(r.message || 'Recruiter assigned!', 'success');
      setAssignTarget(null);
      setRecruiterId('');
      setRecruiterNotes('');
      qc.invalidateQueries({ queryKey: ['hrms-job-reqs'] });
    },
    onError: (e: any) => toast(e.message || 'Could not assign recruiter', 'error'),
  });

  const needle = (localSearch || globalSearch || '').trim().toLowerCase();
  const visible = items.filter((it) => {
    if (tab === 'pending' && it.status !== 'pending_approval') return false;
    if (tab === 'approved' && it.status !== 'approved_posted') return false;
    if (tab === 'rejected' && it.status !== 'rejected') return false;
    if (deptFilter !== 'ALL' && (it.assigned_department || it.department) !== deptFilter) return false;
    if (urgencyFilter !== 'ALL' && (it.urgency || 'normal') !== urgencyFilter) return false;
    if (!needle) return true;
    return `${it.req_code} ${it.title} ${it.department} ${it.city} ${it.requested_by_name} ${(it.skills || []).join(' ')}`
      .toLowerCase()
      .includes(needle);
  });

  const exportCsv = () => {
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['Req Code', 'Title', 'Department', 'City', 'Work Mode', 'Openings', 'Exp Min', 'Exp Max', 'Salary Min', 'Salary Max', 'Urgency', 'Status', 'Requested By', 'HR Manager', 'Recruiter'];
    const rows = visible.map((r) => [
      r.req_code, r.title, r.assigned_department || r.department, r.city, r.work_mode, r.openings,
      r.min_experience, r.max_experience, r.salary_min || '', r.salary_max || '',
      r.urgency, r.status, r.requested_by_name, r.assigned_hr_manager_name || '', r.assigned_recruiter_name || '',
    ]);
    const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `job-requisitions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Exported job requisitions CSV!', 'success');
  };

  return (
    <div className="space-y-5 emp-fade-up">
      {/* Executive Gradient Hero Banner */}
      <div
        className="relative overflow-hidden rounded-3xl p-6 text-white shadow-xl"
        style={{ background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 42%, #0F766E 100%)' }}
      >
        <div className="absolute -top-20 -right-16 w-72 h-72 rounded-full bg-teal-400/20 blur-3xl pointer-events-none" />
        <div className="absolute inset-0 opacity-[0.07] pointer-events-none" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '18px 18px' }} />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10.5px] font-bold uppercase tracking-wider text-teal-200">
              <Sparkles className="w-3 h-3" /> Hiring Governance · Employee HRMS
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Job Requisitions &amp; Approval</h1>
            <p className="text-xs text-slate-200 max-w-2xl">
              VP, Sr Director, Director, Sr Manager &amp; Manager raise hiring requests. Review complete job details before approving — final approval auto-posts live and routes to HR to assign a recruiter.
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 border border-white/20 text-xs font-bold backdrop-blur-sm">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" /> {data?.my_level_label || 'Employee'}
            </span>
            <Link
              to="/referrals"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-extrabold text-white transition"
            >
              <UserPlus className="w-3.5 h-3.5 text-amber-300" /> Refer Candidate
            </Link>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-extrabold text-white transition"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <Button
              variant="saffron"
              disabled={!canRaise}
              onClick={() => setOpen(true)}
              title={canRaise ? 'Raise a new job requisition request' : 'Only VP, Sr Director, Director, Sr Manager, and Manager can raise requests'}
            >
              <Plus className="w-4 h-4" /> Raise Job Request
            </Button>
          </div>
        </div>
      </div>

      {!canRaise && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <strong>Role Access Note:</strong> Only <strong>VP, Sr Director, Director, Sr Manager, and Manager</strong> roles can raise new job requisition requests. You can still view approved openings below.
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { key: 'all', label: 'Total Requests', val: stats.total, color: '#0F172A', icon: <Briefcase className="w-4 h-4" /> },
          { key: 'pending', label: 'Pending Approval', val: stats.pending, color: '#EA580C', icon: <Clock className="w-4 h-4" /> },
          { key: 'approved', label: 'Approved & Live Posted', val: stats.approved_posted, color: '#059669', icon: <CheckCircle2 className="w-4 h-4" /> },
          { key: 'rejected', label: 'Rejected', val: stats.rejected, color: '#E11D48', icon: <XCircle className="w-4 h-4" /> },
        ].map((k) => {
          const active = tab === k.key;
          return (
            <button
              key={k.key}
              type="button"
              onClick={() => setTab(k.key as any)}
              className={`rounded-2xl border p-4 text-left transition relative overflow-hidden ${
                active ? 'bg-white ring-2 shadow-sm' : 'bg-white hover:border-slate-300'
              }`}
              style={{ borderColor: active ? k.color : '#E2E8F0' }}
            >
              <div className="h-1 absolute top-0 left-0 right-0" style={{ backgroundColor: k.color }} />
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <span>{k.label}</span>
                <span style={{ color: k.color }}>{k.icon}</span>
              </div>
              <div className="text-2xl font-extrabold font-mono-num mt-1" style={{ color: k.color }}>{k.val}</div>
            </button>
          );
        })}
      </div>

      {/* Advanced Filter, Search & View-Toggle Command Strip */}
      <Card className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {([
            ['all', `All (${stats.total})`],
            ['pending', `Pending (${stats.pending})`],
            ['approved', `Live Posted (${stats.approved_posted})`],
            ['rejected', `Rejected (${stats.rejected})`],
          ] as const).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                tab === k ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="px-2.5 py-1.5 rounded-xl border bg-slate-50 text-xs font-semibold" style={{ borderColor: '#E2E8F0' }}>
            <option value="ALL">All Departments</option>
            {deptOptions.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select value={urgencyFilter} onChange={(e) => setUrgencyFilter(e.target.value)} className="px-2.5 py-1.5 rounded-xl border bg-slate-50 text-xs font-semibold" style={{ borderColor: '#E2E8F0' }}>
            <option value="ALL">All Urgencies</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="normal">Normal</option>
          </select>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border bg-white sm:w-52" style={{ borderColor: '#E2E8F0' }}>
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search role, code..."
              className="flex-1 text-xs bg-transparent outline-none"
            />
          </div>
          <div className="flex rounded-xl p-0.5 border bg-slate-100" style={{ borderColor: '#E2E8F0' }}>
            <button type="button" onClick={() => setViewMode('cards')} className={`px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 ${viewMode === 'cards' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>
              <LayoutGrid className="w-3.5 h-3.5" /> Cards
            </button>
            <button type="button" onClick={() => setViewMode('table')} className={`px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 ${viewMode === 'table' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>
              <List className="w-3.5 h-3.5" /> Table
            </button>
          </div>
        </div>
      </Card>

      {/* Requisition Cards / Table View */}
      {visible.length === 0 ? (
        <Card className="p-8 text-center text-xs text-slate-500">No job requisitions match your current filter.</Card>
      ) : viewMode === 'table' ? (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b text-[10.5px] font-bold uppercase tracking-wider text-slate-500" style={{ borderColor: '#E2E8F0' }}>
                <tr>
                  <th className="px-4 py-3">Req Code &amp; Role</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Location / Mode</th>
                  <th className="px-4 py-3">Budget</th>
                  <th className="px-4 py-3">HR / Recruiter</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: '#E2E8F0' }}>
                {visible.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-mono-num text-[10.5px] font-extrabold text-teal-700">{req.req_code}</div>
                      <button type="button" onClick={() => setViewReq(req)} className="font-extrabold text-slate-900 hover:text-teal-700 text-left">
                        {req.title}
                      </button>
                    </td>
                    <td className="px-4 py-3">{req.assigned_department || req.department}</td>
                    <td className="px-4 py-3">{req.city} ({req.work_mode})</td>
                    <td className="px-4 py-3 font-mono-num font-bold">{req.salary_min || req.salary_max ? formatSalary(req.salary_min, req.salary_max, req.currency || 'INR') : '—'}</td>
                    <td className="px-4 py-3 text-[11px]">
                      <div>HR: {req.assigned_hr_manager_name || '—'}</div>
                      <div className="text-emerald-700 font-semibold">Rec: {req.assigned_recruiter_name || 'Unassigned'}</div>
                    </td>
                    <td className="px-4 py-3"><Badge tone={req.status === 'approved_posted' ? 'jade' : req.status === 'rejected' ? 'rose' : 'saffron'}>{req.status === 'approved_posted' ? 'Live' : req.status === 'rejected' ? 'Rejected' : 'Pending'}</Badge></td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Button size="sm" variant="outline" onClick={() => setViewReq(req)}><Eye className="w-3.5 h-3.5" /> Review</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {visible.map((req) => {
            const chain: any[] = req.approval_chain || [];
            const isPending = req.status === 'pending_approval';
            const curStage = chain[req.current_stage_index] || null;
            return (
              <Card
                key={req.id}
                className="p-5 space-y-4 border-l-4 transition hover:shadow-md"
                style={{ borderLeftColor: req.urgency === 'critical' ? '#E11D48' : req.urgency === 'high' ? '#EA580C' : '#0F766E' }}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono-num text-xs font-extrabold text-teal-700">{req.req_code}</span>
                      <Badge tone={req.status === 'approved_posted' ? 'jade' : req.status === 'rejected' ? 'rose' : 'saffron'}>
                        {req.status === 'approved_posted' ? 'Approved & Posted Live' : req.status === 'rejected' ? 'Rejected' : 'Pending Approval'}
                      </Badge>
                      <Badge tone={req.urgency === 'critical' ? 'rose' : req.urgency === 'high' ? 'saffron' : 'neutral'}>
                        {String(req.urgency || 'normal').toUpperCase()}
                      </Badge>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewReq(req)}
                      className="text-left text-lg font-extrabold text-slate-900 hover:text-teal-700 transition"
                    >
                      {req.title}
                    </button>
                    <div className="flex items-center gap-3 flex-wrap text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" /> {req.department} · {req.openings} opening(s)</span>
                      <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {req.city} ({req.work_mode})</span>
                      <span className="font-mono-num">{req.min_experience}–{req.max_experience} yrs</span>
                      {(req.salary_min || req.salary_max) && (
                        <span className="font-mono-num font-bold text-slate-700">
                          {formatSalary(req.salary_min, req.salary_max, req.currency || 'INR')}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 pt-0.5">
                      Requested by <strong className="text-slate-800">{req.requested_by_name}</strong> ({req.requested_by_level}) · Justification: <em>{req.justification}</em>
                    </div>
                    {(req.assigned_hr_manager_name || req.assigned_recruiter_name) && (
                      <div className="flex items-center gap-2 flex-wrap pt-1 text-[11px]">
                        {req.assigned_department && <Badge tone="neutral">Dept: {req.assigned_department}</Badge>}
                        {req.assigned_hr_manager_name && <Badge tone="indigo">HR Manager: {req.assigned_hr_manager_name}</Badge>}
                        {req.assigned_recruiter_name ? (
                          <Badge tone="jade">Recruiter: {req.assigned_recruiter_name}</Badge>
                        ) : req.status === 'approved_posted' ? (
                          <Badge tone="saffron">Pending Recruiter Assignment</Badge>
                        ) : null}
                      </div>
                    )}
                    {(req.skills || []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {req.skills.map((sk: string) => <Badge key={sk} tone="indigo">{sk}</Badge>)}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <Button size="sm" variant="outline" onClick={() => setViewReq(req)}>
                      <Eye className="w-3.5 h-3.5" /> View Job Details
                    </Button>
                    {req.status === 'approved_posted' && (
                      <a
                        href="http://127.0.0.1:5194/jobs"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        View Live Job Posting <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {req.status === 'approved_posted' && isApprover && (
                      <Button
                        size="sm"
                        variant={req.assigned_recruiter_name ? 'outline' : 'saffron'}
                        onClick={() => {
                          setAssignTarget(req);
                          setRecruiterId(req.assigned_recruiter_id || recruiterList[0]?.user_id || '');
                          setRecruiterNotes(req.recruiter_notes || '');
                        }}
                      >
                        <Users className="w-3.5 h-3.5" />
                        {req.assigned_recruiter_name ? 'Reassign Recruiter' : 'Assign Recruiter'}
                      </Button>
                    )}
                    {isPending && isApprover && (
                      <>
                        <Button
                          size="sm"
                          variant="jade"
                          onClick={() => {
                            setDecisionTarget({ req, action: 'approve' });
                            setFinalDept(req.department || deptOptions[0] || '');
                            setFinalHrId(hrManagers[0]?.user_id || '');
                          }}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {req.current_stage_index + 1 >= chain.length ? 'Final Approve & Auto-Post Job' : 'Approve Stage'}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setDecisionTarget({ req, action: 'reject' })}>
                          <XCircle className="w-3.5 h-3.5 text-rose-600" /> Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {/* Multi-Stage Approval Stepper */}
                <div className="grid sm:grid-cols-2 gap-2.5 pt-3 border-t" style={{ borderColor: '#E2E8F0' }}>
                  {chain.map((st, idx) => {
                    const isCurrent = isPending && idx === req.current_stage_index;
                    const toneCls =
                      st.status === 'approved'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : st.status === 'rejected'
                          ? 'bg-rose-50 border-rose-200 text-rose-900'
                          : isCurrent
                            ? 'bg-amber-50 border-amber-300 text-amber-900'
                            : 'bg-slate-50 border-slate-200 text-slate-600';
                    return (
                      <div key={st.stage} className={`rounded-xl border px-3.5 py-2.5 text-xs ${toneCls}`}>
                        <div className="flex items-center justify-between gap-2 font-extrabold">
                          <span>Step {st.stage}: {st.label}</span>
                          <span className="uppercase text-[10px] tracking-wider">{st.status}</span>
                        </div>
                        <div className="text-[11px] mt-0.5 opacity-85">
                          {st.decided_by ? `By ${st.decided_by}` : `Awaiting: ${st.role_hint}`}
                          {st.remarks ? ` · "${st.remarks}"` : ''}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {isPending && curStage && (
                  <div className="text-[11px] text-amber-700 font-semibold">
                    Currently waiting on <strong>{curStage.label}</strong>. Once final approval completes, this role will automatically be published to Job Postings &amp; Candidate Marketplace.
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Raise Job Request Modal */}
      <Modal open={open} title="Raise New Job Requisition Request" onClose={() => setOpen(false)}>
        <div className="space-y-3 text-xs">
          <div className="space-y-1">
            <label className="text-xs font-semibold block" style={{ color: 'var(--hs-ink)' }}>Job Title / Role (from Org Flow) *</label>
            <input
              list="hrms-org-blueprint-roles"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Select or type role (e.g. QA Automation Engineer)"
              className="w-full px-3 py-2 text-xs rounded-xl border outline-none bg-white"
              style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
            />
            <datalist id="hrms-org-blueprint-roles">
              {bpRoles.map((r: any) => (
                <option key={r.id} value={r.name} />
              ))}
            </datalist>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {bpDepts.length > 0 ? (
              <Select
                label="Department (from Org Flow)"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                options={[
                  { value: '', label: 'Select department...' },
                  ...bpDepts.map((d: any) => ({ value: d.name, label: `${d.code} · ${d.name}` })),
                ]}
              />
            ) : (
              <Input label="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
            )}
            <Input label="Openings" type="number" min={1} max={50} value={form.openings} onChange={(e) => setForm({ ...form, openings: Number(e.target.value) })} />
            <Input label="City / Location" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            <Select
              label="Work Mode"
              value={form.work_mode}
              onChange={(e) => setForm({ ...form, work_mode: e.target.value })}
              options={[
                { value: 'hybrid', label: 'Hybrid' },
                { value: 'remote', label: 'Remote' },
                { value: 'onsite', label: 'On-Site' },
              ]}
            />
            <Input label="Min Exp (yrs)" type="number" value={form.min_experience} onChange={(e) => setForm({ ...form, min_experience: Number(e.target.value) })} />
            <Input label="Max Exp (yrs)" type="number" value={form.max_experience} onChange={(e) => setForm({ ...form, max_experience: Number(e.target.value) })} />
            <Input label="Salary Min (Annual)" type="number" value={form.salary_min} onChange={(e) => setForm({ ...form, salary_min: Number(e.target.value) })} />
            <Input label="Salary Max (Annual)" type="number" value={form.salary_max} onChange={(e) => setForm({ ...form, salary_max: Number(e.target.value) })} />
            <Select
              label="Urgency"
              value={form.urgency}
              onChange={(e) => setForm({ ...form, urgency: e.target.value })}
              options={[
                { value: 'normal', label: 'Normal' },
                { value: 'high', label: 'High' },
                { value: 'critical', label: 'Critical (Urgent Hiring)' },
              ]}
            />
            <Input label="Target Joining Date" type="date" value={form.target_start_date} onChange={(e) => setForm({ ...form, target_start_date: e.target.value })} />
          </div>
          <Input label="Required Skills (comma-separated)" value={form.skills_text} onChange={(e) => setForm({ ...form, skills_text: e.target.value })} placeholder="Playwright, Python, FastAPI, AWS" />
          <Textarea label="Business Justification *" value={form.justification} onChange={(e) => setForm({ ...form, justification: e.target.value })} placeholder="Why is this headcount required?" />
          <Textarea label="Role Description (shown once auto-posted)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Key responsibilities and impact..." />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              variant="saffron"
              loading={createMut.isPending}
              disabled={!form.title.trim() || form.justification.trim().length < 8}
              onClick={() => createMut.mutate()}
            >
              Submit for Approval
            </Button>
          </div>
        </div>
      </Modal>

      {/* Full Job Details & Executive Approval Review Modal */}
      <Modal
        open={!!viewReq}
        title={viewReq ? `${viewReq.req_code} — Full Job Requisition Review` : ''}
        onClose={() => setViewReq(null)}
      >
        {viewReq && (() => {
          const vChain: any[] = viewReq.approval_chain || [];
          const vPending = viewReq.status === 'pending_approval';
          const vIsFinal = vPending && viewReq.current_stage_index + 1 >= vChain.length;
          return (
            <div className="space-y-4 text-xs max-h-[75vh] overflow-y-auto pr-1">
              <div className="rounded-2xl p-4 text-white space-y-1.5" style={{ background: 'linear-gradient(135deg, #0F172A, #0F766E)' }}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono-num text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/15">{viewReq.req_code}</span>
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20">
                    {viewReq.urgency || 'normal'} priority
                  </span>
                  <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-emerald-400/25 text-emerald-100">
                    {viewReq.status === 'approved_posted' ? 'Approved & Live Posted' : viewReq.status === 'rejected' ? 'Rejected' : 'Pending Approval'}
                  </span>
                </div>
                <h2 className="text-lg font-extrabold">{viewReq.title}</h2>
                <div className="text-slate-200 flex items-center gap-3 flex-wrap">
                  <span className="inline-flex items-center gap-1"><Building2 className="w-3.5 h-3.5" /> {viewReq.assigned_department || viewReq.department}</span>
                  <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {viewReq.city}, {viewReq.country || 'India'} ({viewReq.work_mode})</span>
                  <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" /> {viewReq.openings} opening(s)</span>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl border bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1"><Wallet className="w-3 h-3" /> Budget / CTC</div>
                  <div className="font-extrabold text-sm text-slate-900 mt-0.5 font-mono-num">
                    {viewReq.salary_min || viewReq.salary_max ? formatSalary(viewReq.salary_min, viewReq.salary_max, viewReq.currency || 'INR') : 'As per band'}
                  </div>
                </div>
                <div className="rounded-xl border bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1"><Briefcase className="w-3 h-3" /> Experience</div>
                  <div className="font-extrabold text-sm text-slate-900 mt-0.5 font-mono-num">{viewReq.min_experience}–{viewReq.max_experience} Years</div>
                </div>
                <div className="rounded-xl border bg-slate-50 p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1"><Calendar className="w-3 h-3" /> Target Start</div>
                  <div className="font-extrabold text-sm text-slate-900 mt-0.5 font-mono-num">{viewReq.target_start_date || 'Immediate / ASAP'}</div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-extrabold text-slate-900">Business Justification</div>
                <div className="rounded-xl border bg-amber-50/60 border-amber-200 p-3 text-slate-800 leading-relaxed">{viewReq.justification}</div>
              </div>

              <div className="space-y-2">
                <div className="font-extrabold text-slate-900">Full Role Description</div>
                <div className="rounded-xl border bg-white p-3 text-slate-700 leading-relaxed whitespace-pre-line">
                  {viewReq.description || viewReq.justification}
                </div>
              </div>

              {(viewReq.skills || []).length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-extrabold text-slate-900">Required Skills</div>
                  <div className="flex flex-wrap gap-1.5">
                    {viewReq.skills.map((sk: string) => <Badge key={sk} tone="indigo">{sk}</Badge>)}
                  </div>
                </div>
              )}

              <div className="rounded-xl border bg-slate-50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">Requested By</div>
                  <div className="font-extrabold text-slate-900">{viewReq.requested_by_name} · {viewReq.requested_by_level}</div>
                  <div className="text-[11px] text-slate-500">{viewReq.requested_by_title}</div>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {viewReq.assigned_hr_manager_name && <Badge tone="indigo">HR: {viewReq.assigned_hr_manager_name}</Badge>}
                  {viewReq.assigned_recruiter_name && <Badge tone="jade">Recruiter: {viewReq.assigned_recruiter_name}</Badge>}
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-extrabold text-slate-900">Approval Trail</div>
                <div className="space-y-2">
                  {vChain.map((st) => (
                    <div key={st.stage} className="rounded-xl border p-2.5 flex items-center justify-between gap-2 bg-white">
                      <div>
                        <div className="font-bold text-slate-900">Step {st.stage}: {st.label}</div>
                        <div className="text-[11px] text-slate-500">
                          {st.decided_by ? `By ${st.decided_by}` : `Awaiting: ${st.role_hint}`}
                          {st.remarks ? ` · "${st.remarks}"` : ''}
                        </div>
                      </div>
                      <Badge tone={st.status === 'approved' ? 'jade' : st.status === 'rejected' ? 'rose' : 'saffron'}>{st.status}</Badge>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t" style={{ borderColor: '#E2E8F0' }}>
                <Button variant="outline" onClick={() => setViewReq(null)}>Close</Button>
                {vPending && isApprover && (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => {
                        const target = viewReq;
                        setViewReq(null);
                        setDecisionTarget({ req: target, action: 'reject' });
                      }}
                    >
                      <XCircle className="w-3.5 h-3.5 text-rose-600" /> Reject Request
                    </Button>
                    <Button
                      variant="jade"
                      onClick={() => {
                        const target = viewReq;
                        setViewReq(null);
                        setDecisionTarget({ req: target, action: 'approve' });
                        setFinalDept(target.department || deptOptions[0] || '');
                        setFinalHrId(hrManagers[0]?.user_id || '');
                      }}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {vIsFinal ? 'Final Approve & Assign HR' : 'Everything OK — Approve Stage'}
                    </Button>
                  </>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Approve / Reject Modal */}
      <Modal
        open={!!decisionTarget}
        title={
          isFinalStep
            ? `Final Approval & Hand-Off to HR — ${decisionTarget?.req.req_code}`
            : decisionTarget?.action === 'approve'
              ? `Approve ${decisionTarget.req.req_code}`
              : `Reject ${decisionTarget?.req.req_code}`
        }
        onClose={() => { setDecisionTarget(null); setRemarks(''); setFinalDept(''); setFinalHrId(''); }}
      >
        <div className="space-y-3 text-xs">
          <div className="rounded-xl border bg-slate-50 p-3">
            <div className="font-extrabold text-slate-900">{decisionTarget?.req.title}</div>
            <div className="text-slate-600 mt-0.5">{decisionTarget?.req.department} · {decisionTarget?.req.openings} opening(s) · {decisionTarget?.req.city}</div>
          </div>
          {isFinalStep && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-3">
              <div className="text-[11px] font-extrabold text-indigo-900">
                Final Stage Assignment (Required) — Once approved, the selected HR Manager will assign a Recruiter.
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <Select
                  label="Department *"
                  value={finalDept}
                  onChange={(e) => setFinalDept(e.target.value)}
                  options={deptOptions.map((d) => ({ value: d, label: d }))}
                />
                <Select
                  label="HR Manager *"
                  value={finalHrId}
                  onChange={(e) => setFinalHrId(e.target.value)}
                  options={[
                    { value: '', label: 'Select HR Manager...' },
                    ...hrManagers.map((h) => ({ value: h.user_id, label: `${h.full_name} (${h.title || h.role_code})` })),
                  ]}
                />
              </div>
            </div>
          )}
          <Textarea label="Approval / Rejection Remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Add budget confirmation or comments..." />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => { setDecisionTarget(null); setRemarks(''); }}>Cancel</Button>
            <Button
              variant={decisionTarget?.action === 'approve' ? 'jade' : 'primary'}
              disabled={isFinalStep && (!finalDept || !finalHrId)}
              loading={decideMut.isPending}
              onClick={() => decideMut.mutate()}
            >
              {isFinalStep ? 'Final Approve, Post Job & Route to HR' : decisionTarget?.action === 'approve' ? 'Confirm Approval' : 'Confirm Rejection'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* HR Manager Assign Recruiter Modal */}
      <Modal
        open={!!assignTarget}
        title={`Assign Recruiter — ${assignTarget?.req_code || ''}`}
        onClose={() => { setAssignTarget(null); setRecruiterId(''); setRecruiterNotes(''); }}
      >
        <div className="space-y-3 text-xs">
          <div className="rounded-xl border bg-slate-50 p-3">
            <div className="font-extrabold text-slate-900">{assignTarget?.title}</div>
            <div className="text-slate-600 mt-0.5">
              Dept: {assignTarget?.assigned_department || assignTarget?.department} · HR Manager: {assignTarget?.assigned_hr_manager_name || '—'}
            </div>
          </div>
          <Select
            label="Select Recruiter *"
            value={recruiterId}
            onChange={(e) => setRecruiterId(e.target.value)}
            options={[
              { value: '', label: 'Choose recruiter...' },
              ...recruiterList.map((r) => ({ value: r.user_id, label: `${r.full_name} (${r.title || r.role_code})` })),
            ]}
          />
          <Textarea
            label="Hiring Notes / SLA Instructions"
            value={recruiterNotes}
            onChange={(e) => setRecruiterNotes(e.target.value)}
            placeholder="e.g. Prioritize immediate joiners with Playwright & API automation..."
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAssignTarget(null)}>Cancel</Button>
            <Button variant="saffron" disabled={!recruiterId} loading={assignRecMut.isPending} onClick={() => assignRecMut.mutate()}>
              Confirm &amp; Assign Recruiter
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
