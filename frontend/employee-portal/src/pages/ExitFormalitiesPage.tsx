import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle, Building2, Calendar, CheckCircle2, Clock, FileCheck2,
  LogOut, ShieldCheck, Undo2,
} from 'lucide-react';
import { api } from '@hiresphere/shared-ui';

const STEPS = [
  { key: 'pending_manager_approval', label: 'Submitted' },
  { key: 'pending_hr_review', label: 'Mgr Approved' },
  { key: 'notice_period', label: 'Notice Period' },
  { key: 'clearance_in_progress', label: 'Clearance' },
  { key: 'fnf_pending', label: 'FnF Settlement' },
  { key: 'completed', label: 'Completed' },
];

const REASON_CATEGORIES = [
  'Better Opportunity', 'Career Growth', 'Relocation', 'Higher Studies',
  'Compensation', 'Personal Reasons', 'Other',
];

function stepIndex(status?: string) {
  if (status === 'initiated' || status === 'manager_rejected') return 0;
  const idx = STEPS.findIndex((s) => s.key === status);
  return idx >= 0 ? idx : 0;
}

export const ExitFormalitiesPage: React.FC = () => {
  const qc = useQueryClient();
  const [toast, setToast] = useState<string | null>(null);
  const [tab, setTab] = useState<'mine' | 'manager' | 'team'>('mine');
  const [handoverDraft, setHandoverDraft] = useState('');
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [mgrRemarks, setMgrRemarks] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    exit_type: 'Resignation',
    resignation_date: new Date().toISOString().slice(0, 10),
    notice_period_days: 60,
    reason_category: 'Better Opportunity',
    reason_details: '',
    handover_to_name: '',
    exit_interview_notes: '',
  });

  const exitsQ = useQuery({
    queryKey: ['hrms-my-exits'],
    queryFn: () => api.get('/employers/hrms/exits'),
    staleTime: 10_000,
  });

  const items: any[] = exitsQ.data?.data?.items || [];
  const colleagues: any[] = exitsQ.data?.data?.colleagues || [];
  const canManage: boolean = Boolean(exitsQ.data?.data?.can_manage);
  const isManager: boolean = Boolean(exitsQ.data?.data?.is_manager);
  const managerPendingCount: number = Number(exitsQ.data?.data?.manager_pending_count || 0);

  const mgrExitsQ = useQuery({
    queryKey: ['hrms-manager-exits'],
    queryFn: () => api.get('/employers/hrms/exits?scope=manager'),
    enabled: isManager,
    staleTime: 10_000,
  });
  const mgrItems: any[] = mgrExitsQ.data?.data?.items || [];

  const myExitQ = useQuery({
    queryKey: ['hrms-my-own-exit'],
    queryFn: () => api.get('/employers/hrms/exits?scope=mine'),
    staleTime: 10_000,
  });

  const myItems: any[] = myExitQ.data?.data?.items || [];
  const activeMine = useMemo(
    () => myItems.find((x) => x.status !== 'withdrawn') || null,
    [myItems],
  );

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const createMut = useMutation({
    mutationFn: (payload: any) => api.post('/employers/hrms/exits', payload),
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ['hrms-my-exits'] });
      qc.invalidateQueries({ queryKey: ['hrms-my-own-exit'] });
      qc.invalidateQueries({ queryKey: ['hrms-manager-exits'] });
      flash(res?.message || 'Resignation & exit formalities submitted.');
    },
    onError: (err: any) => flash(err?.message || 'Could not submit resignation.'),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => api.patch(`/employers/hrms/exits/${id}`, payload),
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ['hrms-my-exits'] });
      qc.invalidateQueries({ queryKey: ['hrms-my-own-exit'] });
      qc.invalidateQueries({ queryKey: ['hrms-manager-exits'] });
      flash(res?.message || 'Updated.');
    },
    onError: (err: any) => flash(err?.message || 'Update failed.'),
  });

  const mgrDecisionMut = useMutation({
    mutationFn: ({ id, decision, remark }: { id: string; decision: 'approve' | 'reject'; remark: string }) =>
      api.post(`/employers/hrms/exits/${id}/manager-decision`, { decision, remark }),
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ['hrms-my-exits'] });
      qc.invalidateQueries({ queryKey: ['hrms-my-own-exit'] });
      qc.invalidateQueries({ queryKey: ['hrms-manager-exits'] });
      flash(res?.message || 'Decision saved.');
    },
    onError: (err: any) => flash(err?.message || 'Could not process decision.'),
  });

  const mgrKtClearMut = useMutation({
    mutationFn: ({ id, status, remark }: { id: string; status: 'cleared' | 'hold'; remark: string }) =>
      api.post(`/employers/hrms/exits/${id}/clearance`, { item_id: 'clr_mgr', status, remark }),
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ['hrms-my-exits'] });
      qc.invalidateQueries({ queryKey: ['hrms-my-own-exit'] });
      qc.invalidateQueries({ queryKey: ['hrms-manager-exits'] });
      flash(res?.message || 'KT clearance updated.');
    },
    onError: (err: any) => flash(err?.message || 'Could not update KT clearance.'),
  });

  const estLwd = useMemo(() => {
    try {
      const d = new Date(form.resignation_date + 'T00:00:00');
      d.setDate(d.getDate() + Number(form.notice_period_days || 0));
      return d.toISOString().slice(0, 10);
    } catch {
      return form.resignation_date;
    }
  }, [form.resignation_date, form.notice_period_days]);

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 right-5 z-[9999] px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-600 flex items-center justify-center">
              <LogOut className="w-5 h-5" />
            </span>
            Exit Formalities & Offboarding
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            2-stage workflow: Employee submits → Reporting Manager approves → HR completes clearances, FnF settlement & relieving letter.
          </p>
        </div>
        {(canManage || isManager) && (
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => setTab('mine')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${tab === 'mine' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
            >
              My Exit
            </button>
            {isManager && (
              <button
                type="button"
                onClick={() => setTab('manager')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 ${tab === 'manager' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
              >
                Manager Approvals
                {managerPendingCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white">
                    {managerPendingCount}
                  </span>
                )}
              </button>
            )}
            {canManage && (
              <button
                type="button"
                onClick={() => setTab('team')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${tab === 'team' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
              >
                Org Exits ({items.length})
              </button>
            )}
          </div>
        )}
      </div>

      {tab === 'mine' ? (
        activeMine ? (
          <div className="space-y-4">
            {/* Active Exit Hero Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200">
                      {activeMine.exit_code}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold bg-slate-100 text-slate-700 capitalize">
                      {activeMine.status.replace(/_/g, ' ')}
                    </span>
                    {activeMine.org_assignment_type === 'client_org' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        <Building2 className="w-3 h-3" /> Client: {activeMine.client_org_name || 'Deployed'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Main Org
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-900 mt-2">
                    {activeMine.exit_type} · {activeMine.reason_category}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" /> Resignation: <strong>{activeMine.resignation_date}</strong> · Last Working Day: <strong>{activeMine.last_working_day}</strong>
                  </p>
                </div>
                {['pending_manager_approval', 'pending_hr_review', 'initiated', 'notice_period'].includes(activeMine.status) && (
                  <button
                    type="button"
                    disabled={updateMut.isPending}
                    onClick={() => updateMut.mutate({ id: activeMine.id, payload: { status: 'withdrawn' } })}
                    className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Undo2 className="w-3.5 h-3.5" /> Withdraw Resignation
                  </button>
                )}
              </div>

              {/* Manager Approval Stage Banner */}
              <div
                className={`p-3 rounded-xl border text-xs ${
                  activeMine.status === 'pending_manager_approval'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : activeMine.status === 'manager_rejected'
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                {activeMine.status === 'pending_manager_approval' ? (
                  <span>
                    <strong>Stage 1 — Awaiting Manager Approval:</strong> Sent to{' '}
                    <strong>{activeMine.reporting_manager_name || 'Reporting Manager'}</strong>. HR offboarding will begin only after Manager approval.
                  </span>
                ) : activeMine.status === 'manager_rejected' ? (
                  <span>
                    <strong>Returned by Manager ({activeMine.manager_decided_by || activeMine.reporting_manager_name}):</strong>{' '}
                    {activeMine.manager_remark || 'Please discuss with your manager.'}
                  </span>
                ) : (
                  <span>
                    <strong>Manager Approved</strong>{' '}
                    {activeMine.manager_decided_by ? `by ${activeMine.manager_decided_by}` : ''} — Routed to HR Exit Formalities.
                    {activeMine.manager_remark ? ` Remark: ${activeMine.manager_remark}` : ''}
                  </span>
                )}
              </div>

              {/* 6-Step Progress Stepper */}
              <div className="grid grid-cols-3 md:grid-cols-6 gap-2 pt-2">
                {STEPS.map((s, idx) => {
                  const current = stepIndex(activeMine.status);
                  const done = activeMine.status !== 'manager_rejected' && idx <= current;
                  return (
                    <div key={s.key} className="space-y-1.5">
                      <div className={`h-2 rounded-full ${done ? 'bg-teal-600' : activeMine.status === 'manager_rejected' && idx === 0 ? 'bg-rose-500' : 'bg-slate-100'}`} />
                      <div className={`text-[10.5px] font-bold ${done ? 'text-teal-700' : activeMine.status === 'manager_rejected' && idx === 0 ? 'text-rose-700' : 'text-slate-400'}`}>
                        {s.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Clearance & Handover */}
            <div className="grid lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-teal-600" /> Department Clearance Tracker
                  </h3>
                  <span className="text-xs font-extrabold text-teal-700">
                    {activeMine.clearance_done}/{activeMine.clearance_total} ({activeMine.clearance_pct}%)
                  </span>
                </div>
                <div className="space-y-2">
                  {(activeMine.clearance_checklist || []).map((c: any, idx: number) => {
                    const stepNum = c.step_order || idx + 1;
                    const badgeCls =
                      c.status === 'cleared'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : c.status === 'requested'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : c.status === 'hold'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200';
                    const badgeLabel =
                      c.status === 'requested'
                        ? 'Awaiting Team'
                        : c.status === 'pending'
                          ? 'Waiting'
                          : c.status.replace('_', ' ');
                    return (
                      <div
                        key={c.id}
                        className={`p-3 rounded-xl border flex items-start justify-between gap-3 text-xs ${
                          c.status === 'requested'
                            ? 'bg-blue-50/40 border-blue-300'
                            : c.status === 'cleared'
                              ? 'bg-emerald-50/40 border-emerald-200'
                              : 'bg-slate-50/60 border-slate-200'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`w-6 h-6 rounded-lg text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5 ${
                              c.status === 'cleared'
                                ? 'bg-emerald-600 text-white'
                                : c.status === 'requested'
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {stepNum}
                          </span>
                          <div>
                            <div className="font-bold text-slate-900">{c.department}</div>
                            <div className="text-[11px] text-slate-500">{c.task}</div>
                            {c.remark && <div className="text-[10.5px] text-slate-600 mt-1 italic">Remark: {c.remark}</div>}
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 capitalize border ${badgeCls}`}>
                          {badgeLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2 text-xs">
                  <h3 className="font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4 text-amber-600" /> FnF & Relieving Letter
                  </h3>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">FnF Settlement Status</span>
                    <span className="font-extrabold capitalize text-slate-900">{activeMine.fnf_status || 'pending'}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Settlement Amount</span>
                    <span className="font-extrabold text-slate-900">
                      {activeMine.fnf_amount_inr != null ? `₹${Number(activeMine.fnf_amount_inr).toLocaleString('en-IN')}` : 'Under Calculation'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span className="text-slate-500">Relieving & Experience Letter</span>
                    <span className={`font-extrabold ${activeMine.relieving_letter_issued ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {activeMine.relieving_letter_issued ? 'Ready / Issued' : 'Pending Completion'}
                    </span>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3 text-xs">
                  <h3 className="font-extrabold uppercase tracking-wider text-slate-800">Update Handover Notes</h3>
                  <textarea
                    rows={3}
                    value={handoverDraft || activeMine.handover_notes || ''}
                    onChange={(e) => setHandoverDraft(e.target.value)}
                    placeholder="List repos, docs, client KT links, or pending tasks handed over..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                  />
                  <textarea
                    rows={2}
                    value={feedbackDraft || activeMine.exit_interview_notes || ''}
                    onChange={(e) => setFeedbackDraft(e.target.value)}
                    placeholder="Optional confidential exit feedback for HR..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                  />
                  <button
                    type="button"
                    disabled={updateMut.isPending}
                    onClick={() => updateMut.mutate({
                      id: activeMine.id,
                      payload: {
                        handover_notes: handoverDraft || activeMine.handover_notes || '',
                        exit_interview_notes: feedbackDraft || activeMine.exit_interview_notes || '',
                      },
                    })}
                    className="w-full py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold"
                  >
                    Save Handover & Feedback
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm max-w-3xl space-y-5">
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>2-Stage Exit Approval:</strong> Submitting this form sends your resignation to your <strong>Reporting Manager</strong> first. Once approved, it automatically routes to HR for offboarding clearances & FnF settlement.
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Exit Type</label>
                <select
                  value={form.exit_type}
                  onChange={(e) => setForm({ ...form, exit_type: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                >
                  <option value="Resignation">Resignation</option>
                  <option value="Contract End">Contract End</option>
                  <option value="Retirement">Retirement</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Primary Reason</label>
                <select
                  value={form.reason_category}
                  onChange={(e) => setForm({ ...form, reason_category: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                >
                  {REASON_CATEGORIES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Resignation Date</label>
                <input
                  type="date"
                  value={form.resignation_date}
                  onChange={(e) => setForm({ ...form, resignation_date: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Notice Period (Days)</label>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={form.notice_period_days}
                  onChange={(e) => setForm({ ...form, notice_period_days: Number(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                />
                <div className="text-[10.5px] text-slate-500 mt-1 inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Estimated Last Working Day: <strong>{estLwd}</strong>
                </div>
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">Preferred Handover Colleague / Manager</label>
              <select
                value={form.handover_to_name}
                onChange={(e) => setForm({ ...form, handover_to_name: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 outline-none"
              >
                <option value="">Select reporting manager or team member...</option>
                {colleagues.some((c) => c.relation === 'reporting_manager') && (
                  <optgroup label="Reporting Manager">
                    {colleagues
                      .filter((c) => c.relation === 'reporting_manager')
                      .map((c) => (
                        <option key={c.user_id} value={`${c.full_name} (${c.employee_code})`}>
                          {c.full_name} ({c.employee_code}) · {c.title}
                        </option>
                      ))}
                  </optgroup>
                )}
                {colleagues.some((c) => c.relation === 'team_member') && (
                  <optgroup label="Team Members">
                    {colleagues
                      .filter((c) => c.relation === 'team_member')
                      .map((c) => (
                        <option key={c.user_id} value={`${c.full_name} (${c.employee_code})`}>
                          {c.full_name} ({c.employee_code}) · {c.title} · {c.department_name}
                        </option>
                      ))}
                  </optgroup>
                )}
                {colleagues.some((c) => c.relation === 'other') && (
                  <optgroup label="Other Organization Members">
                    {colleagues
                      .filter((c) => c.relation === 'other')
                      .map((c) => (
                        <option key={c.user_id} value={`${c.full_name} (${c.employee_code})`}>
                          {c.full_name} ({c.employee_code}) · {c.title} · {c.department_name}
                        </option>
                      ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div className="text-xs">
              <div className="flex items-center justify-between mb-1">
                <label className="block font-bold text-slate-700">
                  Reason Details & Message to HR <span className="text-rose-600">*</span>
                </label>
                <span
                  className={`text-[10.5px] font-bold ${
                    form.reason_details.trim().length >= 30 ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                >
                  {form.reason_details.trim().length} / 30 min chars
                </span>
              </div>
              <textarea
                rows={4}
                required
                minLength={30}
                value={form.reason_details}
                onChange={(e) => {
                  setForm({ ...form, reason_details: e.target.value });
                  if (reasonError && e.target.value.trim().length >= 30) setReasonError('');
                }}
                placeholder="Required (min 30 characters): provide detailed reasons for leaving, notice period preference, and message to HR..."
                className={`w-full px-3 py-2.5 rounded-xl border bg-slate-50 focus:bg-white outline-none ${
                  reasonError ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-teal-500'
                }`}
              />
              {form.reason_details.trim().length < 30 ? (
                <p className="text-[11px] font-medium text-amber-700 mt-1">
                  Enter at least {30 - form.reason_details.trim().length} more character(s) describing your detailed reason & message to HR to enable submission.
                </p>
              ) : (
                <p className="text-[11px] font-semibold text-emerald-700 mt-1">
                  Detailed reason provided — ready to submit.
                </p>
              )}
              {reasonError && <p className="text-[11px] font-bold text-rose-600 mt-1">{reasonError}</p>}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={createMut.isPending || form.reason_details.trim().length < 30}
                onClick={() => {
                  if (form.reason_details.trim().length < 30) {
                    setReasonError('Please provide detailed Reason Details & Message to HR (minimum 30 characters).');
                    return;
                  }
                  setReasonError('');
                  createMut.mutate(form);
                }}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-sm disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                {createMut.isPending ? 'Submitting...' : 'Submit Resignation & Send to Manager'}
              </button>
            </div>
          </div>
        )
      ) : tab === 'manager' ? (
        <div className="space-y-3">
          {mgrItems.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
              No direct-report resignations pending your approval right now.
            </div>
          ) : (
            mgrItems.map((req) => (
              <div key={req.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-900">{req.employee_name}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">{req.exit_code}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border capitalize ${
                          req.status === 'pending_manager_approval'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : req.status === 'manager_rejected'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {req.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {req.title} · {req.department_name} · LWD: <strong>{req.last_working_day}</strong> · Handover: <strong>{req.handover_to_name || 'Not selected'}</strong>
                    </div>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700">
                  <div className="text-[10px] font-extrabold uppercase text-slate-400 mb-1">Reason ({req.reason_category})</div>
                  {req.reason_details}
                </div>
                {req.status === 'pending_manager_approval' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={mgrRemarks[req.id] || ''}
                      onChange={(e) => setMgrRemarks({ ...mgrRemarks, [req.id]: e.target.value })}
                      placeholder="Add manager remark (optional for approve, recommended for reject)..."
                      className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                    />
                    <button
                      type="button"
                      disabled={mgrDecisionMut.isPending}
                      onClick={() => mgrDecisionMut.mutate({ id: req.id, decision: 'approve', remark: mgrRemarks[req.id] || '' })}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold"
                    >
                      Approve & Route to HR
                    </button>
                    <button
                      type="button"
                      disabled={mgrDecisionMut.isPending}
                      onClick={() => mgrDecisionMut.mutate({ id: req.id, decision: 'reject', remark: mgrRemarks[req.id] || '' })}
                      className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold"
                    >
                      Reject
                    </button>
                  </div>
                )}
                {req.status !== 'pending_manager_approval' && req.status !== 'manager_rejected' && req.status !== 'withdrawn' && (() => {
                  const kt = (req.clearance_checklist || []).find((c: any) => c.id === 'clr_mgr');
                  if (!kt) return null;
                  return (
                    <div className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-blue-900">
                          Step #1: Manager / KT Clearance
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-blue-200 text-blue-800 capitalize">
                          {kt.status === 'requested' ? 'Awaiting Your Approval' : kt.status.replace('_', ' ')}
                        </span>
                      </div>
                      {kt.status !== 'cleared' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            value={mgrRemarks[`kt_${req.id}`] ?? kt.remark ?? ''}
                            onChange={(e) => setMgrRemarks({ ...mgrRemarks, [`kt_${req.id}`]: e.target.value })}
                            placeholder="KT & handover verification remark..."
                            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-blue-200 bg-white outline-none text-[11px]"
                          />
                          <button
                            type="button"
                            disabled={mgrKtClearMut.isPending}
                            onClick={() => mgrKtClearMut.mutate({ id: req.id, status: 'cleared', remark: mgrRemarks[`kt_${req.id}`] ?? kt.remark ?? '' })}
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold"
                          >
                            Approve KT & Route to IT
                          </button>
                          <button
                            type="button"
                            disabled={mgrKtClearMut.isPending}
                            onClick={() => mgrKtClearMut.mutate({ id: req.id, status: 'hold', remark: mgrRemarks[`kt_${req.id}`] ?? kt.remark ?? '' })}
                            className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold"
                          >
                            Hold
                          </button>
                        </div>
                      ) : (
                        <div className="text-[11px] text-emerald-700 font-semibold">
                          Cleared by {kt.updated_by || 'Manager'} — automatically routed to IT & Assets (#2).
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          {items.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">No organization exit requests yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-3">Org Tag</th>
                    <th className="py-3 px-3">Exit Type</th>
                    <th className="py-3 px-3">LWD</th>
                    <th className="py-3 px-3">Clearance</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((x) => (
                    <tr key={x.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{x.employee_name}</div>
                        <div className="text-[10.5px] text-slate-500">{x.exit_code} · {x.department_name}</div>
                      </td>
                      <td className="py-3 px-3">
                        {x.org_assignment_type === 'client_org'
                          ? <span className="text-indigo-700 font-bold">Client: {x.client_org_name || 'Deployed'}</span>
                          : <span className="text-emerald-700 font-bold">Main Org</span>}
                      </td>
                      <td className="py-3 px-3">{x.exit_type}</td>
                      <td className="py-3 px-3 font-bold">{x.last_working_day}</td>
                      <td className="py-3 px-3">{x.clearance_done}/{x.clearance_total} ({x.clearance_pct}%)</td>
                      <td className="py-3 px-4 capitalize font-bold text-slate-700">{x.status.replace(/_/g, ' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
