import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  Banknote, BarChart3, CheckCircle2, Clock, Download, Eye, Landmark, Printer, Receipt, Search, ShieldCheck, Wallet, XCircle,
} from 'lucide-react';
import { api, Badge, Button, Card, Modal, Textarea, useToast } from '@hiresphere/shared-ui';

const fmtINR = (n?: number | null) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(n || 0));

/**
 * Dedicated Finance & Payroll Command Tower (Finance Team ONLY).
 * Accessible strictly to users holding the `finance_executive` role.
 */
export const FinancePortalPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [tab, setTab] = useState<'dashboard' | 'pay_master' | 'weekly_ts' | 'bank_pf' | 'payroll' | 'expenses'>('dashboard');
  const [target, setTarget] = useState<{ rec: any; action: 'verify' | 'request_correction' } | null>(null);
  const [remarks, setRemarks] = useState('');
  const [pmSearch, setPmSearch] = useState('');
  const [pmDept, setPmDept] = useState('ALL');
  const [pmBank, setPmBank] = useState('ALL');
  const [pmSort, setPmSort] = useState<'ctc_desc' | 'ctc_asc' | 'hrs_desc' | 'name_asc'>('ctc_desc');
  const [viewEmp, setViewEmp] = useState<any | null>(null);

  const downloadCsv = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    toast(`Exported ${filename}`, 'success');
  };

  const exportPayMasterCsv = () => {
    downloadCsv(
      `finance-employee-pay-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Employee ID', 'Name', 'Email', 'Title', 'Department', 'Annual CTC', 'Monthly Gross', 'Est Net Monthly', 'Hourly Rate', 'Approved Hours', 'Pending Hours', 'Computed Weekly Pay', 'Bank/PF Status', 'Masked Account', 'PAN'],
      filteredPayMaster.map((e) => [
        e.employee_code, e.full_name, e.email, e.title, e.department_name,
        e.annual_ctc, e.monthly_gross, e.monthly_net_est, e.hourly_rate,
        e.approved_hours, e.pending_hours, e.computed_weekly_pay, e.bank_status,
        e.bank_masked || '', e.pan_number || '',
      ]),
    );
  };

  const exportWeeklyCsv = () => {
    downloadCsv(
      `finance-weekly-timesheet-payouts-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Week Key', 'Week Range', 'Employee ID', 'Name', 'Department', 'Approved Hours', 'Pending Hours', 'Hourly Rate', 'Approved Payout', 'Bank Status'],
      weeklyTs.map((w) => [
        w.week_key, w.week_label, w.employee_code, w.employee_name, w.department_name,
        w.approved_hours, w.pending_hours, w.hourly_rate, w.approved_payout, w.bank_status,
      ]),
    );
  };

  const q = useQuery({
    queryKey: ['finance-overview'],
    queryFn: () => api.get('/employers/hrms/finance-overview'),
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });

  const data = q.data?.data;
  const canVerify = Boolean(data?.can_verify);
  const payMaster: any[] = data?.employee_pay_master || [];
  const weeklyTs: any[] = data?.weekly_timesheets || [];
  const bankPfList: any[] = data?.bank_pf_submissions || [];
  const payrollRuns: any[] = data?.payroll_runs || [];
  const expenses: any[] = data?.expenses || [];
  const stats = data?.stats || {};

  const deptOptions = useMemo(
    () => Array.from(new Set(payMaster.map((e) => e.department_name).filter(Boolean))).sort() as string[],
    [payMaster],
  );

  const filteredPayMaster = useMemo(() => {
    const qStr = pmSearch.trim().toLowerCase();
    const list = payMaster.filter((e) => {
      if (pmDept !== 'ALL' && e.department_name !== pmDept) return false;
      if (pmBank !== 'ALL' && e.bank_status !== pmBank) return false;
      if (qStr && !`${e.full_name} ${e.employee_code} ${e.title} ${e.department_name} ${e.email}`.toLowerCase().includes(qStr)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (pmSort === 'ctc_asc') return (a.annual_ctc || 0) - (b.annual_ctc || 0);
      if (pmSort === 'hrs_desc') return (b.approved_hours || 0) - (a.approved_hours || 0);
      if (pmSort === 'name_asc') return String(a.full_name).localeCompare(String(b.full_name));
      return (b.annual_ctc || 0) - (a.annual_ctc || 0);
    });
  }, [payMaster, pmSearch, pmDept, pmBank, pmSort]);

  const deptCtcData = useMemo(() => {
    const map: Record<string, number> = {};
    payMaster.forEach((e) => {
      const k = e.department_name || 'Unassigned';
      map[k] = (map[k] || 0) + Number(e.annual_ctc || 0);
    });
    return Object.entries(map).map(([name, val]) => ({ name: name.length > 14 ? `${name.slice(0, 12)}…` : name, ctcL: Number((val / 100000).toFixed(1)) }));
  }, [payMaster]);

  const bankPieData = useMemo(() => {
    const counts: Record<string, number> = { verified: 0, submitted_to_finance: 0, correction_required: 0, not_submitted: 0 };
    payMaster.forEach((e) => { counts[e.bank_status || 'not_submitted'] = (counts[e.bank_status || 'not_submitted'] || 0) + 1; });
    return [
      { name: 'Verified', value: counts.verified, color: '#059669' },
      { name: 'In Review', value: counts.submitted_to_finance, color: '#4F46E5' },
      { name: 'Fix Req', value: counts.correction_required, color: '#E11D48' },
      { name: 'Not Submitted', value: counts.not_submitted, color: '#F59E0B' },
    ].filter((x) => x.value > 0);
  }, [payMaster]);

  const verifyMut = useMutation({
    mutationFn: () =>
      api.post(`/employers/hrms/bank-pf/${target!.rec.user_id}/verify`, {
        action: target!.action,
        remarks,
      }),
    onSuccess: (r) => {
      toast(r.message || 'Finance decision saved!', 'success');
      setTarget(null);
      setRemarks('');
      qc.invalidateQueries({ queryKey: ['finance-overview'] });
    },
    onError: (e: any) => toast(e.message || 'Only Finance Team can verify payroll details', 'error'),
  });

  return (
    <div className="space-y-5 w-full">
      {/* Executive Finance Hero */}
      <div
        className="relative overflow-hidden rounded-3xl p-6 text-white shadow-xl"
        style={{ background: 'linear-gradient(135deg, #064E3B 0%, #0F766E 55%, #0F172A 100%)' }}
      >
        <div className="absolute -top-20 -right-16 w-72 h-72 rounded-full bg-emerald-400/20 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[10.5px] font-bold uppercase tracking-wider text-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5" /> {canVerify ? 'Finance Team · Verify Mode' : 'Executive View-Only · Read Access'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Finance &amp; Payroll Control Tower</h1>
            <p className="text-xs text-emerald-100/90 max-w-2xl">
              Verify employee Bank, PF/UAN, PAN &amp; Tax submissions to release salary payouts, monitor monthly payroll runs, and track expense reimbursements.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={exportPayMasterCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-extrabold text-white transition"
            >
              <Download className="w-3.5 h-3.5" /> Export Pay CSV
            </button>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 border border-white/20 text-xs font-bold">
              <Landmark className="w-3.5 h-3.5 text-amber-300" /> {data?.company_name || 'Company'}
            </span>
          </div>
        </div>
      </div>

      {/* 4 Interactive Finance KPI Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { k: 'pay_master', label: 'Annual CTC Committed', val: fmtINR(stats.total_annual_ctc ?? 0), sub: `${stats.total_employees ?? 0} employees`, icon: <Wallet className="w-4 h-4" />, col: '#0F766E' },
          { k: 'weekly_ts', label: 'Weekly Payout Ready', val: fmtINR(stats.weekly_payout_ready ?? 0), sub: `${stats.approved_weekly_hours ?? 0}h approved`, icon: <CheckCircle2 className="w-4 h-4" />, col: '#059669' },
          { k: 'bank_pf', label: 'Pending Bank/PF Review', val: stats.pending_bank_pf ?? 0, sub: `${stats.verified_bank_pf ?? 0} verified`, icon: <Clock className="w-4 h-4" />, col: '#EA580C' },
          { k: 'expenses', label: 'Pending Expenses', val: fmtINR(stats.pending_expenses_amount ?? 0), sub: `${stats.pending_expenses_count ?? 0} claim(s)`, icon: <Receipt className="w-4 h-4" />, col: '#7C3AED' },
        ].map((c) => (
          <button
            key={c.label}
            type="button"
            onClick={() => setTab(c.k as any)}
            className="rounded-2xl border bg-white p-4 text-left hover:shadow-md transition relative overflow-hidden"
            style={{ borderColor: '#E2E8F0' }}
          >
            <div className="h-1 absolute top-0 left-0 right-0" style={{ backgroundColor: c.col }} />
            <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              <span>{c.label}</span>
              <span style={{ color: c.col }}>{c.icon}</span>
            </div>
            <div className="text-2xl font-extrabold font-mono-num mt-1 text-slate-900">{c.val}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{c.sub}</div>
          </button>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b pb-2 overflow-x-auto" style={{ borderColor: '#E2E8F0' }}>
        {([
          ['dashboard', 'Finance Dashboard'],
          ['pay_master', `All Employees Pay Data (${payMaster.length})`],
          ['weekly_ts', `Weekly Timesheet Payouts (${weeklyTs.length})`],
          ['bank_pf', `Bank, PF & Tax Queue (${bankPfList.length})`],
          ['payroll', `Payroll Runs (${payrollRuns.length})`],
          ['expenses', `Expense Claims (${expenses.length})`],
        ] as const).map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition ${
              tab === id ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* TAB: Finance Analytics Dashboard */}
      {tab === 'dashboard' && (
        <div className="grid lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-7 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm inline-flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-emerald-600" /> Annual CTC by Department (₹ Lakhs)
              </h3>
              <Badge tone="jade">{deptCtcData.length} dept(s)</Badge>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deptCtcData} margin={{ top: 8, right: 12, left: 0, bottom: 16 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} />
                  <YAxis tick={{ fontSize: 10 }} unit="L" />
                  <Tooltip formatter={(val: any) => [`₹${val} L`, 'Annual CTC']} />
                  <Bar dataKey="ctcL" radius={[8, 8, 0, 0]} fill="#0F766E" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="lg:col-span-5 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">Bank &amp; PF Readiness</h3>
              <button type="button" onClick={() => setTab('pay_master')} className="text-xs font-bold text-indigo-700 hover:underline">
                View Ledger →
              </button>
            </div>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={bankPieData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3}>
                    {bankPieData.map((item) => <Cell key={item.name} fill={item.color} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap justify-center gap-3 text-[11px] font-bold">
              {bankPieData.map((item) => (
                <span key={item.name} className="inline-flex items-center gap-1.5 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.name} ({item.value})
                </span>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 0A: All Employees Pay Master (With Full Filter Controls) */}
      {tab === 'pay_master' && (
        <Card className="p-0 overflow-hidden">
          <div className="px-4 py-3 border-b bg-slate-50 space-y-2.5" style={{ borderColor: '#E2E8F0' }}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <strong className="text-slate-800">Complete Employee Compensation &amp; Weekly Sync Ledger</strong>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="font-mono-num font-bold text-emerald-700">
                  Showing {filteredPayMaster.length}/{payMaster.length} · Filtered CTC: {fmtINR(filteredPayMaster.reduce((s, x) => s + Number(x.annual_ctc || 0), 0))}
                </span>
                <Button size="sm" variant="outline" onClick={exportPayMasterCsv}>
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </Button>
              </div>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border bg-white lg:col-span-2" style={{ borderColor: '#E2E8F0' }}>
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  value={pmSearch}
                  onChange={(e) => setPmSearch(e.target.value)}
                  placeholder="Search name, Emp ID, title, email..."
                  className="flex-1 text-xs bg-transparent outline-none"
                />
              </div>
              <select value={pmDept} onChange={(e) => setPmDept(e.target.value)} className="px-2.5 py-1.5 rounded-xl border bg-white text-xs font-semibold" style={{ borderColor: '#E2E8F0' }}>
                <option value="ALL">All Departments</option>
                {deptOptions.map((dname) => <option key={dname} value={dname}>{dname}</option>)}
              </select>
              <select value={pmBank} onChange={(e) => setPmBank(e.target.value)} className="px-2.5 py-1.5 rounded-xl border bg-white text-xs font-semibold" style={{ borderColor: '#E2E8F0' }}>
                <option value="ALL">All Bank/PF Statuses</option>
                <option value="verified">Verified</option>
                <option value="submitted_to_finance">In Review</option>
                <option value="correction_required">Fix Required</option>
                <option value="not_submitted">Not Submitted</option>
              </select>
              <select value={pmSort} onChange={(e) => setPmSort(e.target.value as any)} className="px-2.5 py-1.5 rounded-xl border bg-white text-xs font-semibold" style={{ borderColor: '#E2E8F0' }}>
                <option value="ctc_desc">Sort: Highest CTC</option>
                <option value="ctc_asc">Sort: Lowest CTC</option>
                <option value="hrs_desc">Sort: Most Approved Hrs</option>
                <option value="name_asc">Sort: Name (A–Z)</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-white border-b text-[10.5px] font-bold uppercase tracking-wider text-slate-500" style={{ borderColor: '#E2E8F0' }}>
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3 text-right">Annual CTC</th>
                  <th className="px-4 py-3 text-right">Monthly Gross / Est. Net</th>
                  <th className="px-4 py-3 text-right">Approved Hrs (Live)</th>
                  <th className="px-4 py-3 text-right">Computed Weekly Pay</th>
                  <th className="px-4 py-3 text-right">Bank / PF Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: '#E2E8F0' }}>
                {filteredPayMaster.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      No employees match your active filters.
                    </td>
                  </tr>
                ) : filteredPayMaster.map((emp) => (
                  <tr key={emp.member_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-extrabold text-slate-900">{emp.full_name}</div>
                      <div className="text-[11px] text-slate-500 font-mono-num">{emp.employee_code} · {emp.title}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{emp.department_name || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono-num font-bold">{fmtINR(emp.annual_ctc)}</td>
                    <td className="px-4 py-3 text-right font-mono-num">
                      <div>{fmtINR(emp.monthly_gross)}</div>
                      <div className="text-[10.5px] text-emerald-700">Est. {fmtINR(emp.monthly_net_est)}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num">
                      <span className="font-extrabold text-emerald-700">{emp.approved_hours}h</span>
                      {emp.pending_hours > 0 && <div className="text-[10px] text-amber-700">{emp.pending_hours}h pending</div>}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-extrabold text-indigo-700">{fmtINR(emp.computed_weekly_pay)}</td>
                    <td className="px-4 py-3 text-right">
                      <Badge tone={emp.bank_status === 'verified' ? 'jade' : emp.bank_status === 'submitted_to_finance' ? 'indigo' : 'saffron'}>
                        {emp.bank_status === 'verified' ? 'Verified' : emp.bank_status === 'submitted_to_finance' ? 'In Review' : emp.bank_status === 'correction_required' ? 'Fix Req' : 'Not Submitted'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="outline" onClick={() => setViewEmp(emp)}>
                        <Eye className="w-3.5 h-3.5" /> View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 0B: Weekly Timesheet Payouts (Auto-Synced When Approved) */}
      {tab === 'weekly_ts' && (
        <Card className="p-0 overflow-hidden">
          <div className="px-4 py-3 border-b bg-emerald-50/70 flex items-center justify-between gap-2 text-xs" style={{ borderColor: '#A7F3D0' }}>
            <strong className="text-emerald-900">Weekly Timesheet → Finance Auto-Sync</strong>
            <div className="flex items-center gap-2.5">
              <span className="hidden sm:inline text-emerald-800 font-semibold">Approved hours automatically calculate weekly payout</span>
              <Button size="sm" variant="outline" onClick={exportWeeklyCsv}>
                <Download className="w-3.5 h-3.5" /> Export Weekly CSV
              </Button>
            </div>
          </div>
          {weeklyTs.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No weekly timesheets submitted yet. Once employees submit and managers approve timesheets, they appear here automatically.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b text-[10.5px] font-bold uppercase tracking-wider text-slate-500" style={{ borderColor: '#E2E8F0' }}>
                  <tr>
                    <th className="px-4 py-3">Week</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3 text-right">Approved Hrs</th>
                    <th className="px-4 py-3 text-right">Pending Hrs</th>
                    <th className="px-4 py-3 text-right">Rate / Hr</th>
                    <th className="px-4 py-3 text-right">Weekly Payout</th>
                    <th className="px-4 py-3 text-right">Payout Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: '#E2E8F0' }}>
                  {weeklyTs.map((wk) => (
                    <tr key={wk.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-mono-num font-extrabold text-slate-900">{wk.week_key}</div>
                        <div className="text-[10.5px] text-slate-500">{wk.week_label}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{wk.employee_name}</div>
                        <div className="text-[10.5px] text-slate-500">{wk.employee_code} · {wk.department_name}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-extrabold text-emerald-700">{wk.approved_hours}h</td>
                      <td className="px-4 py-3 text-right font-mono-num text-amber-700">{wk.pending_hours}h</td>
                      <td className="px-4 py-3 text-right font-mono-num">{fmtINR(wk.hourly_rate)}</td>
                      <td className="px-4 py-3 text-right font-mono-num font-extrabold text-slate-900">{fmtINR(wk.approved_payout)}</td>
                      <td className="px-4 py-3 text-right">
                        <Badge tone={wk.approved_hours > 0 && wk.pending_hours === 0 ? 'jade' : wk.approved_hours > 0 ? 'indigo' : 'saffron'}>
                          {wk.approved_hours > 0 && wk.pending_hours === 0 ? 'Ready for Payout' : wk.approved_hours > 0 ? 'Partially Approved' : 'Awaiting Approval'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 1: Bank, PF & Tax Verification Queue */}
      {tab === 'bank_pf' && (
        <Card className="p-0 overflow-hidden">
          {bankPfList.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 space-y-1">
              <Wallet className="w-8 h-8 mx-auto opacity-30" />
              <div className="font-bold text-slate-700">No Bank &amp; PF submissions yet</div>
              <p>Once employees submit their Bank, PF/UAN &amp; PAN details from the Employee HRMS Portal, they appear here for Finance verification.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b text-[10.5px] font-bold uppercase tracking-wider text-slate-500" style={{ borderColor: '#E2E8F0' }}>
                  <tr>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Bank Account</th>
                    <th className="px-4 py-3">PF / UAN &amp; PAN</th>
                    <th className="px-4 py-3">Tax Regime</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Finance Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: '#E2E8F0' }}>
                  {bankPfList.map((rec) => (
                    <tr key={rec.user_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-extrabold text-slate-900">{rec.employee_name}</div>
                        <div className="text-[11px] text-slate-500">{rec.employee_code || 'EMP'} · {rec.employee_email}</div>
                      </td>
                      <td className="px-4 py-3 font-mono-num">
                        <div className="font-bold text-slate-900">{rec.bank_name}</div>
                        <div className="text-[11px] text-slate-500">A/C {rec.account_masked} · {rec.ifsc_code}</div>
                      </td>
                      <td className="px-4 py-3 font-mono-num">
                        <div>PAN: <strong>{rec.pan_number}</strong></div>
                        <div className="text-[11px] text-slate-500">UAN: {rec.uan_number || '—'} · VPF {rec.vpf_pct || 0}%</div>
                      </td>
                      <td className="px-4 py-3 uppercase font-bold text-indigo-700">{rec.tax_regime || 'new'}</td>
                      <td className="px-4 py-3">
                        <Badge tone={rec.status === 'verified' ? 'jade' : rec.status === 'correction_required' ? 'rose' : 'saffron'}>
                          {rec.status === 'verified' ? 'Verified' : rec.status === 'correction_required' ? 'Correction Req' : 'Pending Review'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canVerify ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button size="sm" variant="jade" onClick={() => setTarget({ rec, action: 'verify' })}>
                              <CheckCircle2 className="w-3.5 h-3.5" /> Verify
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setTarget({ rec, action: 'request_correction' })}>
                              <XCircle className="w-3.5 h-3.5 text-rose-600" /> Return
                            </Button>
                          </div>
                        ) : (
                          <Badge tone="neutral">Finance Only</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 2: Payroll Runs */}
      {tab === 'payroll' && (
        <div className="space-y-3">
          {payrollRuns.map((pr) => (
            <Card key={pr.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <strong className="text-sm">{pr.month} Payroll Run</strong>
                  <Badge tone={pr.status === 'paid' ? 'jade' : 'indigo'}>{pr.status}</Badge>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Employees: {pr.employee_count || (pr.lines || []).length} · Gross: {fmtINR(pr.total_gross)} · Deductions: {fmtINR(pr.total_deductions)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase text-slate-500">Total Net Payout</div>
                <div className="text-xl font-extrabold font-mono-num text-emerald-700">{fmtINR(pr.total_net)}</div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* TAB 3: Expenses */}
      {tab === 'expenses' && (
        <Card className="p-0 overflow-hidden">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b text-[10.5px] font-bold uppercase tracking-wider text-slate-500" style={{ borderColor: '#E2E8F0' }}>
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Category &amp; Claim</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: '#E2E8F0' }}>
              {expenses.map((ex) => (
                <tr key={ex.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-bold text-slate-900">{ex.full_name} <div className="text-[10.5px] font-normal text-slate-500">{ex.department_name}</div></td>
                  <td className="px-4 py-3"><strong>{ex.title}</strong><div className="text-[10.5px] text-slate-500">{ex.category} · {ex.receipt_note || '—'}</div></td>
                  <td className="px-4 py-3 font-mono-num">{ex.expense_date}</td>
                  <td className="px-4 py-3 text-right font-mono-num font-extrabold">{fmtINR(ex.amount)}</td>
                  <td className="px-4 py-3 text-right"><Badge tone={ex.status === 'approved' || ex.status === 'reimbursed' ? 'jade' : 'saffron'}>{ex.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* View Employee Compensation Detail Modal */}
      <Modal
        open={!!viewEmp}
        title={viewEmp ? `Pay Statement — ${viewEmp.full_name} (${viewEmp.employee_code})` : ''}
        onClose={() => setViewEmp(null)}
      >
        {viewEmp && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl p-4 text-white" style={{ background: 'linear-gradient(135deg,#064E3B,#0F766E)' }}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-200">{viewEmp.department_name || 'Department'}</div>
                  <div className="text-lg font-extrabold">{viewEmp.full_name}</div>
                  <div className="text-emerald-100">{viewEmp.title} · {viewEmp.email}</div>
                </div>
                <span className="font-mono-num text-xs font-extrabold px-2.5 py-1 rounded-full bg-white/15">{viewEmp.employee_code}</span>
              </div>
            </div>
            <div className="grid sm:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl border bg-slate-50"><div className="text-[10px] font-bold uppercase text-slate-500">Annual CTC</div><div className="text-sm font-extrabold font-mono-num mt-0.5">{fmtINR(viewEmp.annual_ctc)}</div></div>
              <div className="p-3 rounded-xl border bg-slate-50"><div className="text-[10px] font-bold uppercase text-slate-500">Monthly Gross</div><div className="text-sm font-extrabold font-mono-num mt-0.5">{fmtINR(viewEmp.monthly_gross)}</div></div>
              <div className="p-3 rounded-xl border bg-emerald-50 border-emerald-200"><div className="text-[10px] font-bold uppercase text-emerald-800">Est. Net / Month</div><div className="text-sm font-extrabold font-mono-num text-emerald-900 mt-0.5">{fmtINR(viewEmp.monthly_net_est)}</div></div>
              <div className="p-3 rounded-xl border bg-slate-50"><div className="text-[10px] font-bold uppercase text-slate-500">Hourly Rate</div><div className="text-sm font-extrabold font-mono-num mt-0.5">{fmtINR(viewEmp.hourly_rate)}/hr</div></div>
              <div className="p-3 rounded-xl border bg-slate-50"><div className="text-[10px] font-bold uppercase text-slate-500">Approved Hours</div><div className="text-sm font-extrabold font-mono-num text-emerald-700 mt-0.5">{viewEmp.approved_hours}h</div></div>
              <div className="p-3 rounded-xl border bg-indigo-50 border-indigo-200"><div className="text-[10px] font-bold uppercase text-indigo-800">Weekly Pay Ready</div><div className="text-sm font-extrabold font-mono-num text-indigo-900 mt-0.5">{fmtINR(viewEmp.computed_weekly_pay)}</div></div>
            </div>
            <div className="p-3 rounded-xl border bg-white flex items-center justify-between gap-2">
              <div className="font-mono-num">
                <strong>Bank / PF:</strong> {viewEmp.bank_masked || 'Not Submitted'} · PAN: {viewEmp.pan_number || '—'}
              </div>
              <Badge tone={viewEmp.bank_status === 'verified' ? 'jade' : viewEmp.bank_status === 'submitted_to_finance' ? 'indigo' : 'saffron'}>
                {viewEmp.bank_status}
              </Badge>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => window.print()}><Printer className="w-3.5 h-3.5" /> Print</Button>
              <Button variant="primary" onClick={() => setViewEmp(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Verify / Return Modal */}
      <Modal
        open={!!target}
        title={target?.action === 'verify' ? `Verify Payout Account — ${target.rec.employee_name}` : `Request Correction — ${target?.rec.employee_name}`}
        onClose={() => { setTarget(null); setRemarks(''); }}
      >
        <div className="space-y-3 text-xs">
          <div className="rounded-xl border bg-slate-50 p-3 font-mono-num">
            {target?.rec.bank_name} · A/C {target?.rec.account_masked} · IFSC {target?.rec.ifsc_code} · PAN {target?.rec.pan_number}
          </div>
          <Textarea label="Finance Remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Add verification reference or correction reason..." />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTarget(null)}>Cancel</Button>
            <Button variant={target?.action === 'verify' ? 'jade' : 'saffron'} loading={verifyMut.isPending} onClick={() => verifyMut.mutate()}>
              {target?.action === 'verify' ? 'Confirm & Enable Salary Payout' : 'Return for Correction'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
