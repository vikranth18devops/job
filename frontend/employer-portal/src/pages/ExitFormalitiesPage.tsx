import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle, Building2, Calendar, CheckCircle2, Clock, FileCheck2,
  LogOut, Plus, RefreshCw, Search, ShieldCheck, UserX, X,
} from 'lucide-react';
import { api, useAuth } from '@hiresphere/shared-ui';

const STATUS_META: Record<string, { label: string; bg: string; text: string; border: string }> = {
  pending_manager_approval: { label: 'Awaiting Mgr', bg: '#FEF9C3', text: '#854D0E', border: '#FDE047' },
  manager_rejected: { label: 'Mgr Rejected', bg: '#FFE4E6', text: '#BE123C', border: '#FDA4AF' },
  pending_hr_review: { label: 'Pending HR', bg: '#DBEAFE', text: '#1E40AF', border: '#93C5FD' },
  initiated: { label: 'Initiated', bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE' },
  notice_period: { label: 'Notice Period', bg: '#FEF3C7', text: '#B45309', border: '#FDE68A' },
  clearance_in_progress: { label: 'Clearance', bg: '#F3E8FF', text: '#7E22CE', border: '#DDD6FE' },
  fnf_pending: { label: 'FnF Pending', bg: '#FFEDD5', text: '#C2410C', border: '#FED7AA' },
  completed: { label: 'Completed', bg: '#ECFDF5', text: '#047857', border: '#A7F3D0' },
  withdrawn: { label: 'Withdrawn', bg: '#F1F5F9', text: '#475569', border: '#CBD5E1' },
};

const CLEARANCE_STYLES: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Waiting', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  requested: { label: 'Awaiting Team', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  cleared: { label: 'Cleared', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  hold: { label: 'On Hold', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  not_applicable: { label: 'N/A', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const EXIT_TYPES = ['Resignation', 'Contract End', 'Mutual Separation', 'Retirement', 'Termination'];
const REASON_CATEGORIES = [
  'Better Opportunity', 'Career Growth', 'Relocation', 'Higher Studies',
  'Compensation', 'Personal Reasons', 'Performance', 'Role Redundancy', 'Other',
];

function formatDate(d?: string | null) {
  if (!d) return '—';
  return d.slice(0, 10);
}

export const ExitFormalitiesPage: React.FC = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showInitiate, setShowInitiate] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [form, setForm] = useState({
    employee_user_id: '',
    exit_type: 'Resignation',
    resignation_date: new Date().toISOString().slice(0, 10),
    notice_period_days: 60,
    notice_waived: false,
    reason_category: 'Better Opportunity',
    reason_details: '',
    handover_to_name: '',
    exit_interview_notes: '',
  });

  const [clearanceRemarks, setClearanceRemarks] = useState<Record<string, string>>({});
  const [fnfAmount, setFnfAmount] = useState('');
  const [hrRemark, setHrRemark] = useState('');
  const [mgrDecisionRemark, setMgrDecisionRemark] = useState('');

  const exitsQ = useQuery({
    queryKey: ['hrms-exits', statusFilter, search],
    queryFn: () => api.get(`/employers/hrms/exits?status=${encodeURIComponent(statusFilter)}&q=${encodeURIComponent(search)}`),
    staleTime: 10_000,
  });

  const items: any[] = exitsQ.data?.data?.items || [];
  const summary = exitsQ.data?.data?.summary || {};
  const employees: any[] = exitsQ.data?.data?.employees || [];

  const selected = useMemo(
    () => items.find((x) => x.id === selectedId) || null,
    [items, selectedId],
  );

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const createMut = useMutation({
    mutationFn: (payload: any) => api.post('/employers/hrms/exits', payload),
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ['hrms-exits'] });
      setShowInitiate(false);
      setForm({
        employee_user_id: '',
        exit_type: 'Resignation',
        resignation_date: new Date().toISOString().slice(0, 10),
        notice_period_days: 60,
        notice_waived: false,
        reason_category: 'Better Opportunity',
        reason_details: '',
        handover_to_name: '',
        exit_interview_notes: '',
      });
      flash(res?.message || 'Exit formalities initiated.');
      if (res?.data?.id) setSelectedId(res.data.id);
    },
    onError: (err: any) => flash(err?.message || 'Could not initiate exit.'),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => api.patch(`/employers/hrms/exits/${id}`, payload),
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ['hrms-exits'] });
      flash(res?.message || 'Updated.');
    },
    onError: (err: any) => flash(err?.message || 'Update failed.'),
  });

  const clearanceMut = useMutation({
    mutationFn: ({ id, item_id, status, remark }: { id: string; item_id: string; status: string; remark: string }) =>
      api.post(`/employers/hrms/exits/${id}/clearance`, { item_id, status, remark }),
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ['hrms-exits'] });
      flash(res?.message || 'Clearance updated.');
    },
    onError: (err: any) => flash(err?.message || 'Clearance update failed.'),
  });

  const completeMut = useMutation({
    mutationFn: (id: string) => api.post(`/employers/hrms/exits/${id}/complete`, {}),
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ['hrms-exits'] });
      flash(res?.message || 'Exit completed & relieving letter issued.');
    },
    onError: (err: any) => flash(err?.message || 'Could not complete exit.'),
  });

  const mgrDecisionMut = useMutation({
    mutationFn: ({ id, decision, remark }: { id: string; decision: 'approve' | 'reject'; remark: string }) =>
      api.post(`/employers/hrms/exits/${id}/manager-decision`, { decision, remark }),
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ['hrms-exits'] });
      flash(res?.message || 'Manager decision recorded.');
    },
    onError: (err: any) => flash(err?.message || 'Decision failed.'),
  });

  const statCards = [
    { label: 'Awaiting Mgr', value: summary.pending_manager_approval || 0, color: '#CA8A04', sub: 'Not yet routed to HR' },
    { label: 'Pending HR', value: (summary.pending_hr_review || 0) + (summary.notice_period || 0) + (summary.initiated || 0), color: '#2563EB', sub: 'Manager approved / Notice' },
    { label: 'Clearance Active', value: summary.clearance_in_progress || 0, color: '#7C3AED', sub: 'Dept sign-offs pending' },
    { label: 'FnF Pending', value: summary.fnf_pending || 0, color: '#EA580C', sub: 'Ready for settlement' },
    { label: 'Completed', value: summary.completed || 0, color: '#059669', sub: 'Relieving letter issued' },
  ];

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
            Manage employee resignations, department clearances (IT, Manager, Finance, Admin & Client Org), FnF settlement, and relieving letters.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exitsQ.refetch()}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowInitiate(true)}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-sm inline-flex items-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" /> Initiate Exit
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-sm relative overflow-hidden"
            style={{ borderLeft: `4px solid ${card.color}` }}
          >
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">{card.label}</div>
            <div className="text-2xl font-display font-extrabold mt-1" style={{ color: card.color }}>{card.value}</div>
            <div className="text-[10.5px] text-slate-400 mt-0.5">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by employee, ID, exit code, department, client org..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { k: 'all', l: 'HR Queue' },
            { k: 'pending_hr_review', l: 'Pending HR' },
            { k: 'pending_manager_approval', l: `Awaiting Mgr${summary.pending_manager_approval ? ` (${summary.pending_manager_approval})` : ''}` },
            { k: 'notice_period', l: 'Notice' },
            { k: 'clearance_in_progress', l: 'Clearance' },
            { k: 'fnf_pending', l: 'FnF Pending' },
            { k: 'completed', l: 'Completed' },
            { k: 'manager_rejected', l: 'Mgr Rejected' },
            { k: 'withdrawn', l: 'Withdrawn' },
          ].map((tab) => (
            <button
              key={tab.k}
              type="button"
              onClick={() => setStatusFilter(tab.k)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                statusFilter === tab.k
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.l}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        {exitsQ.isLoading ? (
          <div className="p-10 text-center text-xs text-slate-500">Loading exit formalities...</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <UserX className="w-6 h-6" />
            </div>
            <div className="text-sm font-extrabold text-slate-800">No exit records found</div>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              When an employee submits resignation from HRMS or HR initiates an offboarding case here, it will appear with full department clearance tracking.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Employee & Code</th>
                  <th className="py-3 px-3">Org Tag</th>
                  <th className="py-3 px-3">Exit Type</th>
                  <th className="py-3 px-3">Last Working Day</th>
                  <th className="py-3 px-3">Clearance Progress</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const st = STATUS_META[item.status] || STATUS_META.initiated;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-4">
                        <div className="font-extrabold text-slate-900">{item.employee_name}</div>
                        <div className="text-[10.5px] text-slate-500">
                          {item.exit_code} · {item.employee_code} · {item.department_name}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {item.org_assignment_type === 'client_org' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            <Building2 className="w-3 h-3" /> Client: {item.client_org_name || 'Deployed'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Main Org
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-800">{item.exit_type}</div>
                        <div className="text-[10.5px] text-slate-400">{item.reason_category}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-800 inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" /> {formatDate(item.last_working_day)}
                        </div>
                        <div className="text-[10.5px] text-slate-400">
                          {item.notice_waived ? 'Notice waived' : `${item.notice_period_days}d notice`}
                        </div>
                      </td>
                      <td className="py-3 px-3 min-w-[140px]">
                        <div className="flex items-center justify-between text-[10.5px] font-bold mb-1">
                          <span className="text-slate-600">{item.clearance_done}/{item.clearance_total} cleared</span>
                          <span className="text-slate-900">{item.clearance_pct}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${item.clearance_pct}%`,
                              backgroundColor: item.clearance_pct === 100 ? '#10B981' : '#7C3AED',
                            }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className="inline-flex items-center px-2.5 py-1 rounded-full text-[10.5px] font-extrabold border"
                          style={{ backgroundColor: st.bg, color: st.text, borderColor: st.border }}
                        >
                          {st.label}
                        </span>
                        {item.status === 'pending_manager_approval' && item.reporting_manager_name && (
                          <div className="text-[10px] text-amber-700 font-semibold mt-1">
                            Mgr: {item.reporting_manager_name}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(item.id);
                            setFnfAmount(item.fnf_amount_inr != null ? String(item.fnf_amount_inr) : '');
                            setHrRemark(item.hr_remarks || '');
                            setMgrDecisionRemark('');
                          }}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                            item.status === 'pending_manager_approval'
                              ? 'bg-amber-600 hover:bg-amber-700 text-white'
                              : 'bg-slate-900 hover:bg-slate-800 text-white'
                          }`}
                        >
                          {item.status === 'pending_manager_approval' ? 'View & Decide' : 'Manage Exit'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Initiate Exit Drawer */}
      {showInitiate && createPortal(
        <div className="fixed inset-0 z-[9990] flex justify-end bg-slate-900/40 backdrop-blur-[2px]">
          <div className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900">Initiate Exit Formalities</h2>
                <p className="text-xs text-slate-500">Auto-generates IT, Manager, Finance, Admin & Client Org clearance checklist.</p>
              </div>
              <button type="button" onClick={() => setShowInitiate(false)} className="p-2 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Select Employee *</label>
                <select
                  value={form.employee_user_id}
                  onChange={(e) => setForm({ ...form, employee_user_id: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-rose-400 outline-none"
                >
                  <option value="">Choose employee...</option>
                  {employees.map((e) => (
                    <option key={e.user_id} value={e.user_id}>
                      {e.full_name} ({e.employee_code}) · {e.department_name} {e.org_assignment_type === 'client_org' ? `[Client: ${e.client_org_name}]` : '[Main Org]'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Exit Type</label>
                  <select
                    value={form.exit_type}
                    onChange={(e) => setForm({ ...form, exit_type: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                  >
                    {EXIT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Reason Category</label>
                  <select
                    value={form.reason_category}
                    onChange={(e) => setForm({ ...form, reason_category: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 outline-none"
                  >
                    {REASON_CATEGORIES.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Resignation / Notice Date</label>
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
                    disabled={form.notice_waived}
                    value={form.notice_period_days}
                    onChange={(e) => setForm({ ...form, notice_period_days: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 p-3 rounded-xl border border-amber-200 bg-amber-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.notice_waived}
                  onChange={(e) => setForm({ ...form, notice_waived: e.target.checked })}
                />
                <span className="font-bold text-amber-800">Waive notice period (immediate exit)</span>
              </label>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Knowledge Transfer / Handover To</label>
                {(() => {
                  const targetEmp = employees.find((e) => e.user_id === form.employee_user_id);
                  const candidates = employees.filter((e) => e.user_id !== form.employee_user_id);
                  const mgrs = candidates.filter(
                    (e) => targetEmp?.reporting_manager_id && (e.member_id === targetEmp.reporting_manager_id || e.user_id === targetEmp.reporting_manager_id),
                  );
                  const team = candidates.filter(
                    (e) => !mgrs.includes(e) && targetEmp && (
                      (e.department_name || '').toLowerCase() === (targetEmp.department_name || '').toLowerCase() ||
                      e.reporting_manager_id === targetEmp.member_id ||
                      e.reporting_manager_id === targetEmp.user_id
                    ),
                  );
                  const others = candidates.filter((e) => !mgrs.includes(e) && !team.includes(e));
                  return (
                    <select
                      value={form.handover_to_name}
                      onChange={(e) => setForm({ ...form, handover_to_name: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-rose-400 outline-none"
                    >
                      <option value="">Select reporting manager or team member...</option>
                      {mgrs.length > 0 && (
                        <optgroup label="Reporting Manager">
                          {mgrs.map((e) => (
                            <option key={e.user_id} value={`${e.full_name} (${e.employee_code})`}>
                              {e.full_name} ({e.employee_code}) · {e.title}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {team.length > 0 && (
                        <optgroup label="Team Members">
                          {team.map((e) => (
                            <option key={e.user_id} value={`${e.full_name} (${e.employee_code})`}>
                              {e.full_name} ({e.employee_code}) · {e.title} · {e.department_name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {others.length > 0 && (
                        <optgroup label="Other Organization Members">
                          {others.map((e) => (
                            <option key={e.user_id} value={`${e.full_name} (${e.employee_code})`}>
                              {e.full_name} ({e.employee_code}) · {e.title} · {e.department_name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  );
                })()}
              </div>

              <div>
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
                  onChange={(e) => setForm({ ...form, reason_details: e.target.value })}
                  placeholder="Required (min 30 characters): provide detailed reason, buyout terms, or exit notes..."
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-rose-400 outline-none"
                />
                {form.reason_details.trim().length < 30 && (
                  <p className="text-[11px] font-medium text-amber-700 mt-1">
                    Enter at least {30 - form.reason_details.trim().length} more character(s) to enable Create Exit Case.
                  </p>
                )}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50">
              <button type="button" onClick={() => setShowInitiate(false)} className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold">
                Cancel
              </button>
              <button
                type="button"
                disabled={!form.employee_user_id || form.reason_details.trim().length < 30 || createMut.isPending}
                onClick={() => createMut.mutate(form)}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                {createMut.isPending ? 'Initiating...' : 'Create Exit Case'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* Exit Detail & Clearance Drawer */}
      {selected && createPortal(
        <div className="fixed inset-0 z-[9990] flex justify-end bg-slate-900/40 backdrop-blur-[2px]">
          <div className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-extrabold text-slate-900">{selected.employee_name}</h2>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">{selected.exit_code}</span>
                  {selected.org_assignment_type === 'client_org' ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700">
                      Client: {selected.client_org_name || 'Deployed'}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">Main Org</span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selected.title} · {selected.department_name} · LWD: <strong>{formatDate(selected.last_working_day)}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} className="p-2 rounded-lg hover:bg-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {/* Manager Approval Gate / Decision Details */}
              {selected.status === 'pending_manager_approval' ? (
                <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 space-y-3">
                  <div>
                    <div className="font-extrabold text-amber-900 text-xs">
                      Stage 1: Awaiting Reporting Manager Approval ({selected.reporting_manager_name || 'Assigned Manager'})
                    </div>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      Review the full resignation details below. Clearance and completion remain locked until approved and routed to HR.
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-white border border-amber-200 space-y-1.5 text-[11px] text-slate-700">
                    <div>
                      <strong>Reason Category:</strong> {selected.reason_category} · <strong>Resignation Date:</strong> {formatDate(selected.resignation_date)} · <strong>Handover To:</strong> {selected.handover_to_name || 'Not selected'}
                    </div>
                    <div>
                      <strong>Reason Details & Message to HR:</strong>
                      <p className="mt-1 text-slate-800 whitespace-pre-wrap">{selected.reason_details || '—'}</p>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={mgrDecisionRemark}
                    onChange={(e) => setMgrDecisionRemark(e.target.value)}
                    placeholder="Enter approval/rejection remark (sent to employee)..."
                    className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white text-[11px] outline-none"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={mgrDecisionMut.isPending}
                      onClick={() => {
                        mgrDecisionMut.mutate({
                          id: selected.id,
                          decision: 'approve',
                          remark: mgrDecisionRemark.trim() || 'Approved and routed to HR',
                        });
                        setMgrDecisionRemark('');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold"
                    >
                      Approve & Route to HR
                    </button>
                    <button
                      type="button"
                      disabled={mgrDecisionMut.isPending}
                      onClick={() => {
                        mgrDecisionMut.mutate({
                          id: selected.id,
                          decision: 'reject',
                          remark: mgrDecisionRemark.trim() || 'Rejected upon review',
                        });
                        setMgrDecisionRemark('');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ) : selected.manager_approval_status && selected.manager_approval_status !== 'not_assigned' ? (
                <div
                  className={`p-3 rounded-xl border text-[11px] ${
                    selected.manager_approval_status === 'rejected'
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <strong>
                    Manager {selected.manager_approval_status === 'rejected' ? 'Rejected' : 'Approved'}
                  </strong>
                  {selected.manager_decided_by ? ` by ${selected.manager_decided_by}` : ''}
                  {selected.manager_decided_at ? ` · ${formatDate(selected.manager_decided_at)}` : ''}
                  {selected.manager_remark ? <div className="mt-0.5 italic">Remark: {selected.manager_remark}</div> : null}
                </div>
              ) : null}

              {/* Summary row */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Exit Type</div>
                  <div className="font-extrabold text-slate-900 mt-0.5">{selected.exit_type}</div>
                  <div className="text-[10.5px] text-slate-500">{selected.reason_category}</div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Clearance</div>
                  <div className="font-extrabold text-slate-900 mt-0.5">{selected.clearance_done}/{selected.clearance_total} ({selected.clearance_pct}%)</div>
                  <div className="text-[10.5px] text-slate-500">Handover: {selected.handover_to_name || 'TBD'}</div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] font-bold uppercase text-slate-400">FnF & Letter</div>
                  <div className="font-extrabold text-slate-900 mt-0.5 capitalize">{selected.fnf_status || 'pending'}</div>
                  <div className="text-[10.5px] text-slate-500">
                    {selected.relieving_letter_issued ? 'Relieving Letter Issued' : 'Letter Pending'}
                  </div>
                </div>
              </div>

              {/* Department Clearance Checklist (Strict Sequential Order) */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <h3 className="font-extrabold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-purple-600" /> Department Clearance Checklist
                  </h3>
                  {selected.current_clearance_dept && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200">
                      Active: {selected.current_clearance_dept}
                    </span>
                  )}
                </div>
                <div className="space-y-2.5">
                  {(selected.clearance_checklist || []).map((c: any, idx: number) => {
                    const cs = CLEARANCE_STYLES[c.status] || CLEARANCE_STYLES.pending;
                    const stepNum = c.step_order || idx + 1;
                    const unlocked = c.unlocked !== false;
                    // Strict respective-team approval:
                    // - HR owns #4 (clr_hr) and optional #6 (clr_client)
                    // - Assigned Reporting Manager (e.g. Priya Menon for Aarvik) owns #1 (clr_mgr)
                    const isAssignedMgrForExit = Boolean(
                      user?.id &&
                      selected.reporting_manager_user_id &&
                      user.id === selected.reporting_manager_user_id,
                    );
                    const canActOnStep =
                      c.id === 'clr_hr' ||
                      c.id === 'clr_client' ||
                      (c.id === 'clr_mgr' && isAssignedMgrForExit);
                    const isHrOwnedStep = canActOnStep;
                    const ownerLabelMap: Record<string, string> = {
                      clr_mgr: 'Reporting Manager (HRMS → Manager Approvals)',
                      clr_it: 'IT & Assets Portal (it@kalaveda.example.in)',
                      clr_adm: 'Admin & Facilities Portal (facilities@kalaveda.example.in)',
                      clr_hr: 'HR Portal',
                      clr_fin: 'Finance & Payroll Portal (finance@kalaveda.example.in)',
                      clr_client: 'HR / Client Offboarding',
                    };
                    const ownerLabel = ownerLabelMap[c.id] || 'Respective Team';
                    return (
                      <div
                        key={c.id}
                        className={`p-3.5 rounded-xl border space-y-2 transition ${
                          c.status === 'cleared'
                            ? 'bg-emerald-50/40 border-emerald-200'
                            : c.status === 'requested'
                              ? 'bg-blue-50/40 border-blue-300 shadow-sm'
                              : unlocked
                                ? 'bg-white border-slate-200'
                                : 'bg-slate-50/70 border-slate-200 opacity-75'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5">
                            <span
                              className={`w-6 h-6 rounded-lg text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5 ${
                                c.status === 'cleared'
                                  ? 'bg-emerald-600 text-white'
                                  : c.status === 'requested'
                                    ? 'bg-blue-600 text-white'
                                    : unlocked
                                      ? 'bg-slate-900 text-white'
                                      : 'bg-slate-200 text-slate-500'
                              }`}
                            >
                              {stepNum}
                            </span>
                            <div>
                              <div className="font-extrabold text-slate-900 flex flex-wrap items-center gap-2">
                                {c.department}
                                {!isHrOwnedStep && (
                                  <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                    View Only
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500">{c.task}</div>
                              {!isHrOwnedStep && (
                                <div className="text-[10px] font-semibold text-indigo-700 mt-0.5">
                                  Approved via: {ownerLabel}
                                </div>
                              )}
                              {!unlocked && (
                                <div className="text-[10px] font-bold text-amber-700 mt-0.5">
                                  Locked — auto-requests after Step {stepNum - 1} clears.
                                </div>
                              )}
                              {c.remark && (
                                <div className="text-[10.5px] text-slate-600 mt-0.5 italic">
                                  Remark: {c.remark}
                                </div>
                              )}
                              {c.updated_by && (
                                <div className="text-[10px] text-slate-400 mt-0.5">
                                  Updated by {c.updated_by} · {formatDate(c.updated_at)}
                                </div>
                              )}
                            </div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${cs.cls}`}>
                            {cs.label}
                          </span>
                        </div>
                        {isHrOwnedStep && (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              disabled={!unlocked}
                              value={clearanceRemarks[c.id] ?? c.remark ?? ''}
                              onChange={(e) => setClearanceRemarks({ ...clearanceRemarks, [c.id]: e.target.value })}
                              placeholder={unlocked ? 'Add HR exit interview / clearance remark...' : 'Waiting for previous department approval...'}
                              className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] outline-none disabled:bg-slate-100 disabled:text-slate-400"
                            />
                            {(['cleared', 'hold', 'pending'] as const).map((st) => (
                              <button
                                key={st}
                                type="button"
                                disabled={!unlocked || clearanceMut.isPending}
                                onClick={() => clearanceMut.mutate({
                                  id: selected.id,
                                  item_id: c.id,
                                  status: st,
                                  remark: clearanceRemarks[c.id] ?? c.remark ?? '',
                                })}
                                className={`px-2.5 py-1.5 rounded-lg text-[10.5px] font-bold border transition disabled:opacity-40 disabled:cursor-not-allowed ${
                                  st === 'cleared'
                                    ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                                    : st === 'hold'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                      : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                                }`}
                              >
                                {st === 'cleared' ? 'Approve' : st === 'hold' ? 'Hold' : 'Reset'}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* FnF & HR Remarks */}
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 space-y-3">
                <h3 className="font-extrabold text-amber-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-amber-600" /> FnF Settlement & HR Notes
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-700 mb-1">FnF Amount (INR)</label>
                    <input
                      type="number"
                      value={fnfAmount}
                      onChange={(e) => setFnfAmount(e.target.value)}
                      placeholder="e.g. 145000"
                      className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-700 mb-1">Exit Status</label>
                    <select
                      value={selected.status}
                      onChange={(e) => updateMut.mutate({ id: selected.id, payload: { status: e.target.value } })}
                      className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white outline-none"
                    >
                      <option value="initiated">Initiated</option>
                      <option value="notice_period">Notice Period</option>
                      <option value="clearance_in_progress">Clearance in Progress</option>
                      <option value="fnf_pending">FnF Pending</option>
                      <option value="completed">Completed</option>
                      <option value="withdrawn">Withdrawn</option>
                    </select>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={hrRemark}
                  onChange={(e) => setHrRemark(e.target.value)}
                  placeholder="HR remarks / exit interview summary..."
                  className="w-full px-3 py-2 rounded-lg border border-amber-200 bg-white outline-none"
                />
                <button
                  type="button"
                  onClick={() => updateMut.mutate({
                    id: selected.id,
                    payload: {
                      fnf_amount_inr: fnfAmount ? Number(fnfAmount) : undefined,
                      hr_remarks: hrRemark,
                    },
                  })}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold"
                >
                  Save FnF & HR Remarks
                </button>
              </div>

              {/* Handover / Employee Feedback */}
              {(selected.reason_details || selected.handover_notes || selected.exit_interview_notes) && (
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <div className="font-extrabold text-slate-800">Employee Notes & Handover</div>
                  {selected.reason_details && <p className="text-slate-600"><strong>Reason:</strong> {selected.reason_details}</p>}
                  {selected.handover_notes && <p className="text-slate-600"><strong>Handover Notes:</strong> {selected.handover_notes}</p>}
                  {selected.exit_interview_notes && <p className="text-slate-600"><strong>Exit Feedback:</strong> {selected.exit_interview_notes}</p>}
                </div>
              )}

              {/* History */}
              <div>
                <h3 className="font-extrabold text-slate-700 text-[10.5px] uppercase tracking-wider mb-2 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> Activity Timeline
                </h3>
                <div className="space-y-1.5">
                  {(selected.history || []).map((h: any, idx: number) => (
                    <div key={idx} className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-100 flex items-start justify-between gap-2 text-[11px]">
                      <div>
                        <span className="font-bold text-slate-800">{h.action}</span>
                        {h.note && <span className="text-slate-500"> — {h.note}</span>}
                        <div className="text-[10px] text-slate-400">by {h.by}</div>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">{formatDate(h.at)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                {selected.status === 'completed' ? (
                  <span className="text-emerald-700 font-bold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" /> Completed · Relieving Letter Issued
                  </span>
                ) : selected.clearance_total > 0 && selected.clearance_done === selected.clearance_total ? (
                  <span className="text-emerald-700 font-bold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" /> All {selected.clearance_total} clearance stages approved — ready to complete!
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                    {selected.clearance_done || 0}/{selected.clearance_total || 5} stages approved — complete all clearances to enable exit completion.
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setSelectedId(null)} className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold">
                  Close
                </button>
                {selected.status !== 'completed' && selected.status !== 'withdrawn' && selected.status !== 'pending_manager_approval' && selected.status !== 'manager_rejected' && (
                  <button
                    type="button"
                    disabled={
                      completeMut.isPending ||
                      !(selected.clearance_total > 0 && selected.clearance_done === selected.clearance_total)
                    }
                    onClick={() => completeMut.mutate(selected.id)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    {completeMut.isPending ? 'Completing...' : 'Complete Exit & Issue Letter'}
                  </button>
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
