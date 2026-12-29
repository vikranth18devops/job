import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote, Calendar, CalendarCheck2, Check, CheckCircle2, ClipboardList,
  Clock, Edit3, Eye, EyeOff, FileText, HelpCircle, Home, Laptop, Lock,
  Megaphone, Play, Plus, Printer, Receipt, RefreshCw, Search, ShieldCheck,
  Square, Star, Target, Timer, Trash2, Unlock, Users, X,
} from 'lucide-react';
import {
  api, Badge, Button, Card, SkeletonCard, formatLabel, useAuth, useToast,
} from '@hiresphere/shared-ui';

type HrmsTab =
  | 'home'
  | 'employees'
  | 'reporting'
  | 'attendance'
  | 'leaves'
  | 'payroll'
  | 'timesheets'
  | 'expenses'
  | 'assets'
  | 'okrs'
  | 'learning'
  | 'helpdesk'
  | 'policies';

const fmtINR = (n?: number | null) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(n || 0));

const statusBadgeTone = (st?: string): 'jade' | 'indigo' | 'saffron' | 'rose' | 'neutral' => {
  if (['present', 'approved', 'paid', 'confirmed', 'reimbursed', 'completed', 'resolved', 'on_track', 'assigned'].includes(st || '')) return 'jade';
  if (['wfh', 'processed', 'active', 'submitted', 'in_progress', 'available'].includes(st || '')) return 'indigo';
  if (['half_day', 'pending', 'pending_manager', 'draft', 'probation', 'medium', 'at_risk', 'open'].includes(st || '')) return 'saffron';
  if (['absent', 'rejected', 'on_leave', 'high'].includes(st || '')) return 'rose';
  return 'neutral';
};

export const HrmsPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const canManage = !!(
    user?.permissions?.includes('company:team_manage') ||
    user?.roles?.some((r: string) => ['employer_owner', 'employer_admin', 'ta_director', 'hr_manager', 'master_super_admin'].includes(r))
  );

  const [tab, setTab] = useState<HrmsTab>('home');
  const [empSearch, setEmpSearch] = useState('');
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payrollMonth, setPayrollMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [clockMode, setClockMode] = useState<'office' | 'wfh'>('office');
  const [nowTick, setNowTick] = useState(Date.now());

  // Password-protected compensation reveal state (hidden by default!)
  const [compUnlocked, setCompUnlocked] = useState(false);
  const [pwPromptOpen, setPwPromptOpen] = useState(false);

  // Modals
  const [editEmp, setEditEmp] = useState<any | null>(null);
  const [leaveModal, setLeaveModal] = useState(false);
  const [payslipLine, setPayslipLine] = useState<{ run: any; line: any } | null>(null);
  const [policyModal, setPolicyModal] = useState(false);
  const [holidayModal, setHolidayModal] = useState(false);
  const [expenseModal, setExpenseModal] = useState(false);
  const [assetModal, setAssetModal] = useState(false);
  const [okrModal, setOkrModal] = useState(false);
  const [tsModal, setTsModal] = useState(false);
  const [ticketModal, setTicketModal] = useState(false);
  const [annModal, setAnnModal] = useState(false);
  const [prjModal, setPrjModal] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const q = useQuery({
    queryKey: ['emp-hrms'],
    queryFn: () => api.get('/employers/hrms'),
  });

  const d = q.data?.data;
  const employees: any[] = d?.employees || [];
  const attendance: any[] = d?.attendance || [];
  const leaves: any[] = d?.leaves || [];
  const payrollRuns: any[] = d?.payroll_runs || [];
  const policies: any[] = d?.policies || [];
  const holidays: any[] = d?.holidays || [];
  const expenses: any[] = d?.expenses || [];
  const assets: any[] = d?.assets || [];
  const okrs: any[] = d?.okrs || [];
  const certifications: any[] = d?.certifications || [];
  const timesheets: any[] = d?.timesheets || [];
  const projects: any[] = d?.projects || [];
  const tickets: any[] = d?.tickets || [];
  const announcements: any[] = d?.announcements || [];
  const clockState = d?.clock_state || {};
  const myClock = user?.id ? clockState[user.id] : null;
  const summary = d?.summary || {};
  const quotas = d?.leave_quotas || { casual: 12, sick: 10, earned: 18, comp_off: 4 };

  const invalidate = () => qc.invalidateQueries({ queryKey: ['emp-hrms'] });

  const renderMoney = (amount?: number | null) =>
    compUnlocked ? fmtINR(amount) : '₹ ••••••';

  const handleToggleComp = () => {
    if (compUnlocked) {
      setCompUnlocked(false);
      toast('Compensation figures locked.', 'info');
    } else {
      setPwPromptOpen(true);
    }
  };

  const elapsedClockStr = useMemo(() => {
    if (!myClock?.clocked_in || !myClock?.clock_in_at) return '00:00:00';
    const diff = Math.max(0, Math.floor((nowTick - new Date(myClock.clock_in_at).getTime()) / 1000));
    const h = String(Math.floor(diff / 3600)).padStart(2, '0');
    const m = String(Math.floor((diff % 3600) / 60)).padStart(2, '0');
    const s = String(diff % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }, [myClock, nowTick]);

  const filteredEmps = useMemo(() => {
    const needle = empSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (!needle) return true;
      return [e.full_name, e.email, e.employee_code, e.department_name, e.title].some((v) =>
        String(v || '').toLowerCase().includes(needle)
      );
    });
  }, [employees, empSearch]);

  const attForDate = useMemo(() => {
    const map: Record<string, any> = {};
    for (const row of attendance) {
      if (row.work_date === attDate) map[row.member_id] = row;
    }
    return map;
  }, [attendance, attDate]);

  const selectedRun = payrollRuns.find((r) => r.month === payrollMonth) || payrollRuns[0] || null;

  // Mutations
  const clockMut = useMutation({
    mutationFn: (action: 'clock_in' | 'clock_out') =>
      api.post('/employers/hrms/clock', { action, mode: clockMode }),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const markAttMut = useMutation({
    mutationFn: (body: { member_id: string; work_date: string; status: string }) =>
      api.post('/employers/hrms/attendance', body),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const bulkAttMut = useMutation({
    mutationFn: (status: string) => api.post('/employers/hrms/attendance/bulk', { work_date: attDate, status }),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const leaveDecisionMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      api.post(`/employers/hrms/leaves/${id}/decision`, { status }),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const runPayrollMut = useMutation({
    mutationFn: () => api.post('/employers/hrms/payroll/run', { month: payrollMonth }),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const markPaidMut = useMutation({
    mutationFn: (runId: string) => api.post(`/employers/hrms/payroll/${runId}/mark-paid`, {}),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const expenseDecisionMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.post(`/employers/hrms/expenses/${id}/decision`, { status }),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const returnAssetMut = useMutation({
    mutationFn: (id: string) => api.post(`/employers/hrms/assets/${id}/return`, {}),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const updateOkrMut = useMutation({
    mutationFn: ({ id, progress }: { id: string; progress: number }) =>
      api.put(`/employers/hrms/okrs/${id}`, { progress }),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const approveTsMut = useMutation({
    mutationFn: (id: string) => api.post(`/employers/hrms/timesheets/${id}/approve`, {}),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const delPrjMut = useMutation({
    mutationFn: (id: string) => api.del(`/employers/hrms/projects/${id}`),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const decideOkrMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      api.post(`/employers/hrms/okrs/${id}/decision`, { status }),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const decideCertMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      api.post(`/employers/hrms/certifications/${id}/decision`, { status }),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const resolveTicketMut = useMutation({
    mutationFn: (id: string) => api.post(`/employers/hrms/tickets/${id}/resolve`, {}),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const delPolicyMut = useMutation({
    mutationFn: (id: string) => api.del(`/employers/hrms/policies/${id}`),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const delHolidayMut = useMutation({
    mutationFn: (id: string) => api.del(`/employers/hrms/holidays/${id}`),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const tabItems: { id: HrmsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Home', icon: <Home className="w-3.5 h-3.5" /> },
    { id: 'employees', label: `Employees (${employees.length})`, icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'reporting', label: 'Reporting Structure', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: 'attendance', label: 'Attendance', icon: <CalendarCheck2 className="w-3.5 h-3.5" /> },
    { id: 'leaves', label: `Leaves (${summary.pending_leaves ?? 0})`, icon: <Clock className="w-3.5 h-3.5" /> },
    { id: 'payroll', label: 'Payroll', icon: <Banknote className="w-3.5 h-3.5" /> },
    { id: 'timesheets', label: 'Timesheets', icon: <Timer className="w-3.5 h-3.5" /> },
    { id: 'expenses', label: `Expenses (${summary.pending_expenses ?? 0})`, icon: <Receipt className="w-3.5 h-3.5" /> },
    { id: 'assets', label: `Assets (${assets.length})`, icon: <Laptop className="w-3.5 h-3.5" /> },
    { id: 'okrs', label: `OKRs (${okrs.length})`, icon: <Target className="w-3.5 h-3.5" /> },
    { id: 'learning', label: `Learning & Certs (${certifications.length})`, icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: 'helpdesk', label: `Helpdesk (${summary.open_tickets ?? 0})`, icon: <HelpCircle className="w-3.5 h-3.5" /> },
    { id: 'policies', label: 'Policies', icon: <ClipboardList className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-4 w-full">
      {/* Header Banner */}
      <div
        className="rounded-2xl border px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-jade-soft)', color: '#047857' }}>
              <ShieldCheck className="w-3 h-3" /> {d?.is_self_service ? 'Employee Self-Service (ESS)' : 'Keka-Style HRMS Suite'}
            </span>
            {d?.company_code && <Badge tone="saffron">{d.company_code}</Badge>}
            <span className="text-[11px] font-semibold" style={{ color: 'var(--hs-muted)' }}>
              {d?.is_self_service ? 'Personal HRMS workspace' : 'Live synced to Master Super Admin → Employers'}
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>
            Human Resource Management System
          </h1>
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
            Web clock-in, attendance, leaves, password-protected payroll &amp; CTC, timesheets, expenses, IT assets, OKRs, helpdesk &amp; policies.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Button
            variant={compUnlocked ? 'jade' : 'outline'}
            size="sm"
            onClick={handleToggleComp}
            title={compUnlocked ? 'Click to hide salary figures' : 'Enter password to view CTC & payroll figures'}
          >
            {compUnlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            {compUnlocked ? 'CTC Unlocked · Lock' : 'Unlock CTC'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => q.refetch()}>
            <RefreshCw className={`w-3.5 h-3.5 ${q.isFetching ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          <Button variant="saffron" size="sm" onClick={() => setLeaveModal(true)}>
            <Plus className="w-3.5 h-3.5" /> Request Leave
          </Button>
        </div>
      </div>

      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: 'Employees', val: `${summary.active_employees ?? 0} / ${summary.total_employees ?? 0}`, sub: `${summary.present_today ?? 0} present today`, color: '#2563EB' },
          { label: 'Pending Leaves', val: summary.pending_leaves ?? 0, sub: `${summary.wfh_today ?? 0} WFH today`, color: '#EA580C' },
          { label: 'Monthly Payroll', val: renderMoney(summary.total_monthly_payroll), sub: formatLabel(summary.latest_payroll_status || 'draft'), color: '#7C3AED', isMoney: true },
          { label: 'Timesheets', val: `${summary.timesheet_hours ?? 0}h`, sub: `${summary.late_timesheets_count ?? 0} late (Fri EOD)`, color: (summary.late_timesheets_count ?? 0) > 0 ? '#E11D48' : '#0891B2' },
          { label: 'Expenses / Assets', val: `${summary.pending_expenses ?? 0} / ${summary.assigned_assets ?? 0}`, sub: 'Pending / Assigned', color: '#059669' },
          { label: 'OKRs / Tickets', val: `${summary.avg_okr_progress ?? 0}% / ${summary.open_tickets ?? 0}`, sub: 'Avg goal / Open', color: '#4F46E5' },
        ].map((k: any) => (
          <div key={k.label} className="rounded-2xl border p-3.5 relative overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
            <div className="flex items-center justify-between gap-1">
              <div className="text-[10px] font-bold uppercase tracking-wider truncate" style={{ color: 'var(--hs-muted)' }}>{k.label}</div>
              {k.isMoney && (
                <button type="button" onClick={handleToggleComp} className="opacity-70 hover:opacity-100" title={compUnlocked ? 'Hide' : 'Password required'}>
                  {compUnlocked ? <Eye className="w-3.5 h-3.5 text-emerald-600" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
            <div className="text-lg font-extrabold font-mono-num mt-0.5 truncate" style={{ color: 'var(--hs-ink)' }}>{k.val}</div>
            <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{k.sub}</div>
            <div className="absolute bottom-0 left-0 right-0 h-[3px]" style={{ backgroundColor: k.color, opacity: 0.75 }} />
          </div>
        ))}
      </div>

      {/* Late Timesheet SLA Alert Strip (Visible on ALL tabs for HR/Managers) */}
      {(d?.team_late_timesheets || []).length > 0 && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-extrabold text-rose-900">
            ⚠ Friday EOD ({d?.timesheet_compliance?.friday_deadline}) Timesheet Alert: {(d?.team_late_timesheets || []).length} employee(s) late or awaiting manager approval
          </div>
          <Button size="sm" variant="danger" onClick={() => setTab('timesheets')}>Review Late Timesheets →</Button>
        </div>
      )}

      {/* Horizontal Keka Navigation Bar */}
      <div className="flex items-center gap-1 p-1 rounded-xl border overflow-x-auto no-scrollbar" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
        {tabItems.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0"
            style={
              tab === t.id
                ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 3px rgba(15,23,42,0.10)' }
                : { color: 'var(--hs-muted)' }
            }
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {q.isLoading ? (
        <div className="grid sm:grid-cols-3 gap-4"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
      ) : tab === 'home' ? (
        /* ── TAB: KEKA-STYLE HOME (WEB CLOCK-IN, ANNOUNCEMENTS, QUICK ACTIONS) ── */
        <div className="grid lg:grid-cols-12 gap-4 items-stretch">
          {/* Web Clock-In Widget */}
          <Card className="lg:col-span-4 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-sm">Web Clock-In / Out</h3>
                <Badge tone={myClock?.clocked_in ? 'jade' : 'neutral'}>{myClock?.clocked_in ? 'Clocked In' : 'Off Duty'}</Badge>
              </div>
              <div className="p-4 rounded-2xl border text-center space-y-1" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Today's Working Timer</div>
                <div className="text-3xl font-extrabold font-mono-num" style={{ color: myClock?.clocked_in ? '#047857' : 'var(--hs-ink)' }}>
                  {elapsedClockStr}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                  {d?.today} · Shift: General (9:30 AM – 6:30 PM)
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['office', 'wfh'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setClockMode(m)}
                    className="py-2 rounded-xl border text-xs font-bold transition"
                    style={
                      clockMode === m
                        ? { backgroundColor: 'var(--hs-indigo-soft)', borderColor: 'var(--hs-indigo)', color: 'var(--hs-indigo)' }
                        : { backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }
                    }
                  >
                    {m === 'office' ? 'In Office' : 'Remote / WFH'}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="jade" size="sm" disabled={!!myClock?.clocked_in} loading={clockMut.isPending} onClick={() => clockMut.mutate('clock_in')}>
                <Play className="w-3.5 h-3.5" /> Clock In
              </Button>
              <Button variant="danger" size="sm" disabled={!myClock?.clocked_in} loading={clockMut.isPending} onClick={() => clockMut.mutate('clock_out')}>
                <Square className="w-3.5 h-3.5" /> Clock Out
              </Button>
            </div>
          </Card>

          {/* Announcements Feed */}
          <Card className="lg:col-span-5 p-5 flex flex-col justify-between gap-3">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-sm inline-flex items-center gap-1.5">
                  <Megaphone className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} /> Company Announcements
                </h3>
                {canManage && <Button size="sm" variant="outline" onClick={() => setAnnModal(true)}><Plus className="w-3 h-3" /> Post</Button>}
              </div>
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {announcements.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl border space-y-1" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs truncate">{a.title}</span>
                      {a.pinned && <Badge tone="saffron">Pinned</Badge>}
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{a.body}</p>
                    <div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>By <strong>{a.author}</strong> · {a.posted_at}</div>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          {/* Quick Keka Shortcuts */}
          <Card className="lg:col-span-3 p-5 flex flex-col justify-between gap-2">
            <h3 className="font-extrabold text-sm">Quick Actions</h3>
            {[
              { label: 'Apply Leave', sub: `${summary.pending_leaves ?? 0} pending`, icon: <Clock className="w-4 h-4" />, fn: () => setLeaveModal(true), c: '#EA580C' },
              { label: 'Log Timesheet', sub: `${summary.timesheet_hours ?? 0}h logged`, icon: <Timer className="w-4 h-4" />, fn: () => setTsModal(true), c: '#0891B2' },
              { label: 'Submit Expense', sub: `${summary.pending_expenses ?? 0} pending`, icon: <Receipt className="w-4 h-4" />, fn: () => setExpenseModal(true), c: '#059669' },
              { label: 'Raise HR/IT Ticket', sub: `${summary.open_tickets ?? 0} open`, icon: <HelpCircle className="w-4 h-4" />, fn: () => setTicketModal(true), c: '#7C3AED' },
              { label: 'Unlock CTC & Pay', sub: compUnlocked ? 'Unlocked' : 'Password gated', icon: compUnlocked ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />, fn: handleToggleComp, c: '#2563EB' },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.fn}
                className="w-full p-2.5 rounded-xl border flex items-center gap-2.5 text-left transition hover:shadow-sm"
                style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
              >
                <span className="w-8 h-8 rounded-lg flex items-center justify-center bg-white shrink-0" style={{ color: item.c }}>{item.icon}</span>
                <div className="min-w-0 leading-tight">
                  <div className="text-xs font-bold truncate">{item.label}</div>
                  <div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{item.sub}</div>
                </div>
              </button>
            ))}
          </Card>

          {/* Holidays + Active OKR snapshot */}
          <Card className="lg:col-span-6 p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">Upcoming Holidays</h3>
              <button type="button" onClick={() => setTab('policies')} className="text-xs font-bold hover:underline" style={{ color: 'var(--hs-saffron)' }}>View All →</button>
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {holidays.slice(0, 4).map((h) => (
                <div key={h.id} className="p-2.5 rounded-xl border flex items-center justify-between text-xs" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="min-w-0">
                    <div className="font-bold truncate">{h.name}</div>
                    <div className="text-[10px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>{h.date}</div>
                  </div>
                  <Badge tone="indigo">{h.type}</Badge>
                </div>
              ))}
            </div>
          </Card>

          <Card className="lg:col-span-6 p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">Team OKR Progress</h3>
              <button type="button" onClick={() => setTab('okrs')} className="text-xs font-bold hover:underline" style={{ color: 'var(--hs-saffron)' }}>Manage →</button>
            </div>
            <div className="space-y-2.5">
              {okrs.slice(0, 3).map((o) => (
                <div key={o.id} className="space-y-1 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="font-bold truncate">{o.objective}</span>
                    <span className="font-mono-num font-extrabold">{o.progress}%</span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                    <div className="h-full rounded-full" style={{ width: `${o.progress}%`, backgroundColor: o.progress >= 50 ? '#059669' : '#EA580C' }} />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : tab === 'employees' ? (
        <Card className="p-0 overflow-hidden">
          <div className="px-5 py-3.5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2" style={{ borderColor: 'var(--hs-border)' }}>
            <div>
              <h3 className="font-extrabold text-sm">Employee HRMS Directory</h3>
              <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                Annual CTC is password-protected by default. Click the eye icon to verify your password and reveal.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
                <input
                  value={empSearch}
                  onChange={(e) => setEmpSearch(e.target.value)}
                  placeholder="Search employee or ID…"
                  className="pl-8 pr-3 py-1.5 rounded-lg border text-xs outline-none w-48"
                  style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                />
              </div>
              <Button size="sm" variant={compUnlocked ? 'jade' : 'outline'} onClick={handleToggleComp}>
                {compUnlocked ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                {compUnlocked ? 'Hide CTC' : 'View CTC'}
              </Button>
            </div>
          </div>
          <div className="overflow-hidden">
            <table className="w-full table-fixed text-xs text-left border-collapse">
              <thead>
                <tr className="border-b uppercase text-[10px] font-bold tracking-wider" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                  <th className="px-4 py-2.5 w-[10%]">Emp ID</th>
                  <th className="px-2 py-2.5 w-[21%]">Employee</th>
                  <th className="px-2 py-2.5 w-[13%]">Department</th>
                  <th className="px-2 py-2.5 w-[12%]">Type / Joined</th>
                  <th className="px-2 py-2.5 w-[11%]">Location</th>
                  <th className="px-2 py-2.5 w-[15%] text-right">
                    <button type="button" onClick={handleToggleComp} className="inline-flex items-center gap-1 uppercase font-bold hover:text-slate-900">
                      Annual CTC {compUnlocked ? <Eye className="w-3 h-3 text-emerald-600" /> : <EyeOff className="w-3 h-3" />}
                    </button>
                  </th>
                  <th className="px-2 py-2.5 w-[10%] text-center">Status</th>
                  <th className="px-4 py-2.5 w-[8%] text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {filteredEmps.map((e) => (
                  <tr key={e.member_id} className="hover:bg-black/[0.02] align-middle">
                    <td className="px-4 py-3 font-mono-num font-bold text-[11px]">{e.employee_code}</td>
                    <td className="px-2 py-3 min-w-0">
                      <div className="font-bold truncate">{e.full_name}</div>
                      <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{e.title}</div>
                    </td>
                    <td className="px-2 py-3 truncate font-semibold">{e.department_name}</td>
                    <td className="px-2 py-3 min-w-0">
                      <div className="font-semibold truncate">{e.employment_type}</div>
                      <div className="text-[10px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>{e.date_of_joining}</div>
                    </td>
                    <td className="px-2 py-3 truncate">{e.work_location}</td>
                    <td className="px-2 py-3 text-right">
                      <button
                        type="button"
                        onClick={handleToggleComp}
                        className="inline-flex items-center gap-1.5 font-mono-num font-bold hover:opacity-80"
                        title={compUnlocked ? 'Click to lock CTC' : 'Enter password to reveal Annual CTC'}
                      >
                        <span>{renderMoney(e.base_salary_annual)}</span>
                        {!compUnlocked && <EyeOff className="w-3 h-3 opacity-60" />}
                      </button>
                    </td>
                    <td className="px-2 py-3 text-center"><Badge tone={statusBadgeTone(e.probation_status.toLowerCase())}>{e.probation_status}</Badge></td>
                    <td className="px-4 py-3 text-right">
                      {canManage ? (
                        <button type="button" onClick={() => setEditEmp(e)} className="p-1.5 rounded-lg border hover:bg-black/[0.04]" style={{ borderColor: 'var(--hs-border)' }}>
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      ) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : tab === 'reporting' ? (
        /* ── TAB: REPORTING STRUCTURE (ORG HIERARCHY & MANAGER ASSIGNMENT) ── */
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-extrabold text-sm">Reporting Structure &amp; Leave Approval Chain</h3>
              <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                Leave requests automatically route to each employee's Reporting Manager and only apply to attendance after approval.
              </p>
            </div>
            <Badge tone="indigo">{employees.length} employees in org</Badge>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            {employees.map((emp) => {
              const chainNames = (emp.reporting_chain || []).map((x: any) => x.full_name).join(' → ');
              return (
                <div key={emp.member_id} className="p-4 rounded-2xl border space-y-2.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs truncate">{emp.full_name}</div>
                      <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{emp.title} · {emp.department_name}</div>
                    </div>
                    <Badge tone="neutral">{emp.employee_code}</Badge>
                  </div>
                  <div className="text-[11px] flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold" style={{ color: 'var(--hs-muted)' }}>Reports to:</span>
                    <strong style={{ color: 'var(--hs-ink)' }}>{emp.reporting_manager_name || 'Top of Org (Owner)'}</strong>
                    {emp.direct_reports_count > 0 && <Badge tone="jade">{emp.direct_reports_count} report(s)</Badge>}
                  </div>
                  {chainNames && (
                    <div className="text-[10px] truncate" style={{ color: 'var(--hs-muted)' }} title={chainNames}>
                      Chain: {chainNames}
                    </div>
                  )}
                  {canManage && emp.role_code !== 'employer_owner' && (
                    <select
                      value={emp.reporting_manager_id || ''}
                      onChange={(e) => {
                        api
                          .put(`/employers/hrms/employees/${emp.member_id}`, { reporting_manager_id: e.target.value })
                          .then((r) => { toast(r.message || 'Reporting manager updated', 'success'); invalidate(); })
                          .catch((err: any) => toast(err.message, 'error'));
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold outline-none"
                      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                    >
                      <option value="">No Manager (Top of Org)</option>
                      {employees.filter((x) => x.member_id !== emp.member_id).map((m) => (
                        <option key={m.member_id} value={m.member_id}>Reports to: {m.full_name} ({m.title})</option>
                      ))}
                    </select>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      ) : tab === 'attendance' ? (
        <Card className="p-0 overflow-hidden">
          <div className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--hs-border)' }}>
            <div className="flex items-center gap-3 flex-wrap">
              <h3 className="font-extrabold text-sm">Daily Attendance Register</h3>
              <input type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} className="rounded-lg border px-2.5 py-1 text-xs font-mono-num font-bold outline-none" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }} />
            </div>
            {canManage && (
              <Button size="sm" variant="jade" loading={bulkAttMut.isPending} onClick={() => bulkAttMut.mutate('present')}>
                <Check className="w-3.5 h-3.5" /> Mark All Present
              </Button>
            )}
          </div>
          <table className="w-full table-fixed text-xs text-left border-collapse">
            <thead>
              <tr className="border-b uppercase text-[10px] font-bold tracking-wider" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <th className="px-4 py-2.5 w-[24%]">Employee</th>
                <th className="px-2 py-2.5 w-[15%]">Department</th>
                <th className="px-2 py-2.5 w-[16%]">Check-In / Out</th>
                <th className="px-2 py-2.5 w-[12%] text-center">Status</th>
                <th className="px-4 py-2.5 w-[33%] text-right">Quick Mark</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
              {employees.map((emp) => {
                const rec = attForDate[emp.member_id];
                const st = rec?.status || 'unmarked';
                return (
                  <tr key={emp.member_id} className="hover:bg-black/[0.02] align-middle">
                    <td className="px-4 py-3 min-w-0">
                      <div className="font-bold truncate">{emp.full_name}</div>
                      <div className="text-[10.5px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>{emp.employee_code}</div>
                    </td>
                    <td className="px-2 py-3 truncate">{emp.department_name}</td>
                    <td className="px-2 py-3 font-mono-num text-[11px]">{rec ? `${rec.check_in} – ${rec.check_out}` : '—'}</td>
                    <td className="px-2 py-3 text-center"><Badge tone={statusBadgeTone(st)}>{formatLabel(st)}</Badge></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1 flex-wrap justify-end">
                        {(['present', 'wfh', 'half_day', 'on_leave', 'absent'] as const).map((opt) => (
                          <button key={opt} type="button" onClick={() => markAttMut.mutate({ member_id: emp.member_id, work_date: attDate, status: opt })} className="px-2 py-1 rounded-md border text-[10px] font-bold transition" style={st === opt ? { backgroundColor: 'var(--hs-ink)', borderColor: 'var(--hs-ink)', color: '#fff' } : { backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}>
                            {opt === 'wfh' ? 'WFH' : formatLabel(opt).replace('On ', '')}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ) : tab === 'leaves' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Casual Leave', quota: quotas.casual, color: '#2563EB' },
              { label: 'Sick Leave', quota: quotas.sick, color: '#059669' },
              { label: 'Earned Leave', quota: quotas.earned, color: '#7C3AED' },
              { label: 'Comp Off', quota: quotas.comp_off, color: '#EA580C' },
            ].map((qItem) => (
              <Card key={qItem.label} className="p-4 flex items-center justify-between">
                <div>
                  <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{qItem.label}</div>
                  <div className="text-xl font-extrabold font-mono-num" style={{ color: qItem.color }}>{qItem.quota} days/yr</div>
                </div>
                <Calendar className="w-5 h-5 opacity-40" style={{ color: qItem.color }} />
              </Card>
            ))}
          </div>
          <Card className="p-0 overflow-hidden">
            <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
              <h3 className="font-extrabold text-sm">Leave Requests &amp; Approvals ({leaves.length})</h3>
              <Button size="sm" variant="saffron" onClick={() => setLeaveModal(true)}><Plus className="w-3.5 h-3.5" /> New Request</Button>
            </div>
            <table className="w-full table-fixed text-xs text-left border-collapse">
              <thead>
                <tr className="border-b uppercase text-[10px] font-bold tracking-wider" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                  <th className="px-4 py-2.5 w-[20%]">Employee</th>
                  <th className="px-2 py-2.5 w-[11%]">Type</th>
                  <th className="px-2 py-2.5 w-[18%]">Dates</th>
                  <th className="px-2 py-2.5 w-[17%]">Reporting Manager</th>
                  <th className="px-2 py-2.5 w-[14%] text-center">Status</th>
                  <th className="px-4 py-2.5 w-[20%] text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {leaves.map((lv) => {
                  const isPending = lv.status === 'pending' || lv.status === 'pending_manager';
                  return (
                    <tr key={lv.id} className="hover:bg-black/[0.02] align-middle">
                      <td className="px-4 py-3 min-w-0"><div className="font-bold truncate">{lv.full_name}</div><div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{lv.department_name}</div></td>
                      <td className="px-2 py-3 font-semibold">{formatLabel(lv.leave_type)}</td>
                      <td className="px-2 py-3 font-mono-num text-[11px]">{lv.start_date} → {lv.end_date} ({lv.days}d)</td>
                      <td className="px-2 py-3 truncate" title={lv.reporting_manager_name}>{lv.reporting_manager_name || 'Company Owner'}</td>
                      <td className="px-2 py-3 text-center"><Badge tone={statusBadgeTone(lv.status)}>{isPending ? 'Pending Mgr' : lv.status === 'approved' ? 'Applied' : formatLabel(lv.status)}</Badge></td>
                      <td className="px-4 py-3 text-right">
                        {canManage && isPending ? (
                          <div className="inline-flex gap-1">
                            <Button size="sm" variant="jade" onClick={() => leaveDecisionMut.mutate({ id: lv.id, status: 'approved' })}>Approve</Button>
                            <Button size="sm" variant="danger" onClick={() => leaveDecisionMut.mutate({ id: lv.id, status: 'rejected' })}>Reject</Button>
                          </div>
                        ) : <span className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{lv.decided_by || '—'}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </div>
      ) : tab === 'payroll' ? (
        <div className="space-y-4">
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <label className="text-xs font-bold">Payroll Cycle:</label>
              <input type="month" value={payrollMonth} onChange={(e) => setPayrollMonth(e.target.value)} className="rounded-lg border px-2.5 py-1.5 text-xs font-mono-num font-bold outline-none" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }} />
              {selectedRun && <Badge tone={statusBadgeTone(selectedRun.status)}>{formatLabel(selectedRun.status)}</Badge>}
              <Button size="sm" variant={compUnlocked ? 'jade' : 'outline'} onClick={handleToggleComp}>
                {compUnlocked ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                {compUnlocked ? 'Hide Amounts' : 'Unlock Amounts'}
              </Button>
            </div>
            {canManage && (
              <div className="flex gap-2">
                <Button size="sm" variant="outline" loading={runPayrollMut.isPending} onClick={() => runPayrollMut.mutate()}>Process {payrollMonth}</Button>
                {selectedRun && selectedRun.status !== 'paid' && (
                  <Button size="sm" variant="jade" loading={markPaidMut.isPending} onClick={() => markPaidMut.mutate(selectedRun.id)}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Mark Paid
                  </Button>
                )}
              </div>
            )}
          </Card>

          {selectedRun && (
            <>
              <div className="grid sm:grid-cols-3 gap-3">
                <Card className="p-4"><div className="text-[10.5px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Total Gross ({selectedRun.month})</div><div className="text-2xl font-extrabold font-mono-num">{renderMoney(selectedRun.total_gross)}</div></Card>
                <Card className="p-4"><div className="text-[10.5px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>PF / TDS / PT Deductions</div><div className="text-2xl font-extrabold font-mono-num text-rose-600">{renderMoney(selectedRun.total_deductions)}</div></Card>
                <Card className="p-4"><div className="text-[10.5px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Net Payable ({selectedRun.employee_count} emp)</div><div className="text-2xl font-extrabold font-mono-num" style={{ color: '#047857' }}>{renderMoney(selectedRun.total_net)}</div></Card>
              </div>
              <Card className="p-0 overflow-hidden">
                <table className="w-full table-fixed text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b uppercase text-[10px] font-bold tracking-wider" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                      <th className="px-4 py-2.5 w-[24%]">Employee</th>
                      <th className="px-2 py-2.5 w-[13%]">Department</th>
                      <th className="px-2 py-2.5 w-[13%] text-right">Basic</th>
                      <th className="px-2 py-2.5 w-[12%] text-right">HRA</th>
                      <th className="px-2 py-2.5 w-[13%] text-right">Deductions</th>
                      <th className="px-2 py-2.5 w-[14%] text-right">Net Pay</th>
                      <th className="px-4 py-2.5 w-[11%] text-right">Payslip</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                    {(selectedRun.lines || []).map((ln: any) => (
                      <tr key={ln.member_id} className="hover:bg-black/[0.02] align-middle">
                        <td className="px-4 py-3 min-w-0"><div className="font-bold truncate">{ln.full_name}</div><div className="text-[10.5px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>{ln.employee_code}</div></td>
                        <td className="px-2 py-3 truncate">{ln.department_name}</td>
                        <td className="px-2 py-3 text-right font-mono-num">{renderMoney(ln.basic)}</td>
                        <td className="px-2 py-3 text-right font-mono-num">{renderMoney(ln.hra)}</td>
                        <td className="px-2 py-3 text-right font-mono-num text-rose-600">{compUnlocked ? `-${fmtINR(ln.total_deductions)}` : '₹ ••••••'}</td>
                        <td className="px-2 py-3 text-right font-mono-num font-extrabold" style={{ color: '#047857' }}>{renderMoney(ln.net_pay)}</td>
                        <td className="px-4 py-3 text-right">
                          <Button size="sm" variant="outline" onClick={() => (compUnlocked ? setPayslipLine({ run: selectedRun, line: ln }) : setPwPromptOpen(true))}>
                            <FileText className="w-3 h-3" /> {compUnlocked ? 'View' : 'Lock'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </>
          )}
        </div>
      ) : tab === 'timesheets' ? (
        <div className="space-y-4">
          {/* Friday EOD Late Timesheets Alert Banner (Manager & HR Admin View) */}
          {(() => {
            const tc = d?.timesheet_compliance;
            const lateRows: any[] = d?.team_late_timesheets || [];
            if (!tc?.past_friday_eod && lateRows.length === 0) return null;
            return (
              <Card className="p-0 overflow-hidden border-rose-300">
                <div className="px-5 py-3 border-b bg-rose-50 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-rose-900">
                    ⚠ Late Timesheets Alert — Friday EOD ({tc?.friday_deadline}) · {lateRows.length} Employee(s) Non-Compliant
                  </div>
                  <div className="flex gap-1.5">
                    <Badge tone="rose">{tc?.late_submissions_count ?? 0} Late Submission(s)</Badge>
                    <Badge tone="saffron">{tc?.late_approvals_count ?? 0} Approval Overdue</Badge>
                  </div>
                </div>
                <div className="divide-y max-h-48 overflow-y-auto" style={{ borderColor: 'var(--hs-border)' }}>
                  {lateRows.map((r) => (
                    <div key={r.member_id} className="px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <strong>{r.full_name}</strong>{' '}
                        <span style={{ color: 'var(--hs-muted)' }}>({r.employee_code} · Mgr: {r.reporting_manager_name})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num font-bold">{r.hours_logged}h / {r.target_hours}h</span>
                        <Badge tone={r.is_submission_late ? 'rose' : 'saffron'}>
                          {r.is_submission_late ? `Short by ${r.shortfall_hours}h` : `${r.pending_approval_count} Pending Approval`}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            );
          })()}

          {/* Manager-Issued Project Codes */}
          <Card className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-extrabold text-sm">Project Codes (Issued by Reporting Managers)</h3>
                <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Employees can only log time against active project codes assigned to them by their Reporting Manager.</p>
              </div>
              {canManage && (
                <Button size="sm" variant="outline" onClick={() => setPrjModal(true)}>
                  <Plus className="w-3.5 h-3.5" /> Issue Project Code
                </Button>
              )}
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {projects.map((p) => (
                <div key={p.id} className="p-3.5 rounded-xl border space-y-1.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-xs font-extrabold px-2 py-0.5 rounded bg-white border" style={{ borderColor: 'var(--hs-border)' }}>{p.code}</span>
                    <div className="flex items-center gap-1">
                      <Badge tone={p.billable ? 'jade' : 'neutral'}>{p.billable ? 'Billable' : 'Internal'}</Badge>
                      {canManage && (
                        <button type="button" onClick={() => delPrjMut.mutate(p.id)} className="p-1 rounded hover:bg-rose-50 text-rose-600" title="Remove">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="font-bold text-xs truncate">{p.name}</div>
                  <div className="text-[10.5px] flex justify-between" style={{ color: 'var(--hs-muted)' }}>
                    <span>Mgr: <strong>{p.manager_name}</strong> · {(p.assigned_member_ids || []).length} emp</span>
                    <span className="font-mono-num font-bold">{p.total_hours_logged ?? 0}h</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-0 overflow-hidden">
            <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
              <div>
                <h3 className="font-extrabold text-sm">Timesheets &amp; Project Logs ({timesheets.length})</h3>
                <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Total logged: <strong>{summary.timesheet_hours ?? 0} hours</strong></p>
              </div>
              <Button size="sm" variant="saffron" onClick={() => setTsModal(true)}><Plus className="w-3.5 h-3.5" /> Log Hours</Button>
            </div>
            <table className="w-full table-fixed text-xs text-left border-collapse">
              <thead>
                <tr className="border-b uppercase text-[10px] font-bold tracking-wider" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                  <th className="px-4 py-2.5 w-[18%]">Employee</th>
                  <th className="px-2 py-2.5 w-[14%]">Project Code</th>
                  <th className="px-2 py-2.5 w-[20%]">Project</th>
                  <th className="px-2 py-2.5 w-[20%]">Task</th>
                  <th className="px-2 py-2.5 w-[8%] text-right">Hrs</th>
                  <th className="px-2 py-2.5 w-[10%] text-center">Status</th>
                  <th className="px-4 py-2.5 w-[10%] text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {timesheets.map((ts) => (
                  <tr key={ts.id}>
                    <td className="px-4 py-3 font-bold truncate">{ts.full_name}</td>
                    <td className="px-2 py-3"><span className="font-mono-num text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100">{ts.project_code || '—'}</span></td>
                    <td className="px-2 py-3 truncate">{ts.project}</td>
                    <td className="px-2 py-3 truncate" style={{ color: 'var(--hs-muted)' }}>{ts.task}</td>
                    <td className="px-2 py-3 text-right font-mono-num font-bold">{ts.hours}h</td>
                    <td className="px-2 py-3 text-center"><Badge tone={statusBadgeTone(ts.status)}>{formatLabel(ts.status)}</Badge></td>
                    <td className="px-4 py-3 text-right">
                      {canManage && ts.status !== 'approved' ? (
                        <Button size="sm" variant="jade" onClick={() => approveTsMut.mutate(ts.id)}>Approve</Button>
                      ) : <span className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{ts.work_date}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      ) : tab === 'expenses' ? (
        <Card className="p-0 overflow-hidden">
          <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
            <div>
              <h3 className="font-extrabold text-sm">Expenses &amp; Reimbursements ({expenses.length})</h3>
              <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Pending approval amount: <strong>{fmtINR(summary.pending_expenses_amount)}</strong></p>
            </div>
            <Button size="sm" variant="saffron" onClick={() => setExpenseModal(true)}><Plus className="w-3.5 h-3.5" /> Submit Claim</Button>
          </div>
          <table className="w-full table-fixed text-xs text-left border-collapse">
            <thead>
              <tr className="border-b uppercase text-[10px] font-bold tracking-wider" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <th className="px-4 py-2.5 w-[20%]">Employee</th>
                <th className="px-2 py-2.5 w-[13%]">Category</th>
                <th className="px-2 py-2.5 w-[25%]">Description / Receipt</th>
                <th className="px-2 py-2.5 w-[12%] text-right">Amount</th>
                <th className="px-2 py-2.5 w-[12%] text-center">Status</th>
                <th className="px-4 py-2.5 w-[18%] text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
              {expenses.map((ex) => (
                <tr key={ex.id}>
                  <td className="px-4 py-3 font-bold truncate">{ex.full_name}</td>
                  <td className="px-2 py-3"><Badge tone="indigo">{ex.category}</Badge></td>
                  <td className="px-2 py-3 min-w-0"><div className="font-semibold truncate">{ex.title}</div><div className="text-[10px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>{ex.receipt_note || ex.expense_date}</div></td>
                  <td className="px-2 py-3 text-right font-mono-num font-bold">{fmtINR(ex.amount)}</td>
                  <td className="px-2 py-3 text-center"><Badge tone={statusBadgeTone(ex.status)}>{formatLabel(ex.status)}</Badge></td>
                  <td className="px-4 py-3 text-right">
                    {canManage && ex.status === 'pending' ? (
                      <div className="inline-flex gap-1">
                        <Button size="sm" variant="jade" onClick={() => expenseDecisionMut.mutate({ id: ex.id, status: 'approved' })}>Approve</Button>
                        <Button size="sm" variant="danger" onClick={() => expenseDecisionMut.mutate({ id: ex.id, status: 'rejected' })}>Reject</Button>
                      </div>
                    ) : canManage && ex.status === 'approved' ? (
                      <Button size="sm" variant="outline" onClick={() => expenseDecisionMut.mutate({ id: ex.id, status: 'reimbursed' })}>Mark Paid</Button>
                    ) : <span className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{ex.decided_by || '—'}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : tab === 'assets' ? (
        <Card className="p-0 overflow-hidden">
          <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
            <h3 className="font-extrabold text-sm">Assets &amp; IT Inventory ({assets.length})</h3>
            {canManage && <Button size="sm" variant="saffron" onClick={() => setAssetModal(true)}><Plus className="w-3.5 h-3.5" /> Assign Asset</Button>}
          </div>
          <table className="w-full table-fixed text-xs text-left border-collapse">
            <thead>
              <tr className="border-b uppercase text-[10px] font-bold tracking-wider" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <th className="px-4 py-2.5 w-[15%]">Asset Tag</th>
                <th className="px-2 py-2.5 w-[24%]">Asset / Serial</th>
                <th className="px-2 py-2.5 w-[12%]">Category</th>
                <th className="px-2 py-2.5 w-[21%]">Assigned To</th>
                <th className="px-2 py-2.5 w-[13%] text-center">Status</th>
                <th className="px-4 py-2.5 w-[15%] text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
              {assets.map((ast) => (
                <tr key={ast.id}>
                  <td className="px-4 py-3 font-mono-num font-bold">{ast.asset_tag}</td>
                  <td className="px-2 py-3 min-w-0"><div className="font-bold truncate">{ast.name}</div><div className="text-[10px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>{ast.serial_number} · {ast.condition}</div></td>
                  <td className="px-2 py-3">{ast.category}</td>
                  <td className="px-2 py-3 font-semibold truncate">{ast.assigned_to_name}</td>
                  <td className="px-2 py-3 text-center"><Badge tone={statusBadgeTone(ast.status)}>{formatLabel(ast.status)}</Badge></td>
                  <td className="px-4 py-3 text-right">
                    {canManage && ast.status === 'assigned' ? (
                      <Button size="sm" variant="outline" onClick={() => returnAssetMut.mutate(ast.id)}>Return</Button>
                    ) : <span className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>In Stock</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : tab === 'okrs' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm">Performance &amp; OKRs ({okrs.length}) · Avg {summary.avg_okr_progress ?? 0}%</h3>
            <Button size="sm" variant="saffron" onClick={() => setOkrModal(true)}><Plus className="w-3.5 h-3.5" /> Add Goal / OKR</Button>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {okrs.map((o) => {
              const appr = o.approval_status || 'approved';
              return (
                <Card key={o.id} className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge tone="indigo">{o.quarter}</Badge>
                        <Badge tone={appr === 'approved' ? 'jade' : appr === 'rejected' ? 'rose' : 'saffron'}>
                          {appr === 'pending_manager' ? 'Pending Mgr' : formatLabel(appr)}
                        </Badge>
                        <Badge tone={statusBadgeTone(o.status)}>{formatLabel(o.status)}</Badge>
                      </div>
                      <h4 className="font-extrabold text-sm mt-1.5">{o.objective}</h4>
                      <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{o.key_result}</p>
                    </div>
                    <div className="flex items-center gap-0.5 text-amber-500 shrink-0">
                      {Array.from({ length: o.rating || 0 }).map((_, idx) => <Star key={idx} className="w-3.5 h-3.5 fill-current" />)}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span>Owner: <strong>{o.owner_name}</strong> · Mgr: <strong>{o.reporting_manager_name || 'Owner'}</strong></span>
                      <strong className="font-mono-num">{o.progress}%</strong>
                    </div>
                    <div className="h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                      <div className="h-full rounded-full transition-all" style={{ width: `${o.progress}%`, backgroundColor: o.progress >= 50 ? '#059669' : '#EA580C' }} />
                    </div>
                    <div className="flex justify-between items-center gap-1.5 pt-1 flex-wrap">
                      {canManage && appr === 'pending_manager' ? (
                        <div className="flex gap-1.5">
                          <Button size="sm" variant="jade" onClick={() => decideOkrMut.mutate({ id: o.id, status: 'approved' })}>Approve Goal</Button>
                          <Button size="sm" variant="danger" onClick={() => decideOkrMut.mutate({ id: o.id, status: 'rejected' })}>Reject</Button>
                        </div>
                      ) : <span className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{o.decided_by ? `Approved by ${o.decided_by}` : ''}</span>}
                      <div className="flex gap-1">
                        <Button size="sm" variant="outline" onClick={() => updateOkrMut.mutate({ id: o.id, progress: Math.max(0, o.progress - 10) })}>-10%</Button>
                        <Button size="sm" variant="outline" onClick={() => updateOkrMut.mutate({ id: o.id, progress: Math.min(100, o.progress + 10) })}>+10%</Button>
                        <Button size="sm" variant="jade" onClick={() => updateOkrMut.mutate({ id: o.id, progress: 100 })}>Complete</Button>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      ) : tab === 'learning' ? (
        <Card className="p-0 overflow-hidden">
          <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
            <div>
              <h3 className="font-extrabold text-sm">Certifications, Training &amp; Stipend Approvals ({certifications.length})</h3>
              <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Workday-style learning transcript verified by Reporting Managers.</p>
            </div>
          </div>
          <table className="w-full table-fixed text-xs text-left border-collapse">
            <thead>
              <tr className="border-b uppercase text-[10px] font-bold tracking-wider" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <th className="px-4 py-2.5 w-[18%]">Employee</th>
                <th className="px-2 py-2.5 w-[26%]">Certification / Training</th>
                <th className="px-2 py-2.5 w-[13%]">Issuer</th>
                <th className="px-2 py-2.5 w-[12%] text-right">Stipend</th>
                <th className="px-2 py-2.5 w-[14%] text-center">Status</th>
                <th className="px-4 py-2.5 w-[17%] text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
              {certifications.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-bold truncate">{c.full_name}</td>
                  <td className="px-2 py-3 min-w-0"><div className="font-bold truncate">{c.title}</div><div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{formatLabel(c.type)} · {c.credential_id || '—'}</div></td>
                  <td className="px-2 py-3 truncate">{c.issuer}</td>
                  <td className="px-2 py-3 text-right font-mono-num font-bold">{fmtINR(c.cost_inr)}</td>
                  <td className="px-2 py-3 text-center"><Badge tone={c.approval_status === 'approved' ? 'jade' : c.approval_status === 'rejected' ? 'rose' : 'saffron'}>{c.approval_status === 'pending_manager' ? 'Pending Mgr' : formatLabel(c.approval_status)}</Badge></td>
                  <td className="px-4 py-3 text-right">
                    {canManage && c.approval_status === 'pending_manager' ? (
                      <div className="inline-flex gap-1">
                        <Button size="sm" variant="jade" onClick={() => decideCertMut.mutate({ id: c.id, status: 'approved' })}>Approve</Button>
                        <Button size="sm" variant="danger" onClick={() => decideCertMut.mutate({ id: c.id, status: 'rejected' })}>Reject</Button>
                      </div>
                    ) : <span className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{c.decided_by || '—'}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : tab === 'helpdesk' ? (
        <Card className="p-0 overflow-hidden">
          <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
            <h3 className="font-extrabold text-sm">HR &amp; IT Helpdesk Tickets ({tickets.length})</h3>
            <Button size="sm" variant="saffron" onClick={() => setTicketModal(true)}><Plus className="w-3.5 h-3.5" /> Raise Ticket</Button>
          </div>
          <table className="w-full table-fixed text-xs text-left border-collapse">
            <thead>
              <tr className="border-b uppercase text-[10px] font-bold tracking-wider" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <th className="px-4 py-2.5 w-[14%]">Ticket #</th>
                <th className="px-2 py-2.5 w-[18%]">Requester</th>
                <th className="px-2 py-2.5 w-[14%]">Category</th>
                <th className="px-2 py-2.5 w-[28%]">Subject</th>
                <th className="px-2 py-2.5 w-[12%] text-center">Status</th>
                <th className="px-4 py-2.5 w-[14%] text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
              {tickets.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3 font-mono-num font-bold">{t.ticket_no}</td>
                  <td className="px-2 py-3 truncate font-semibold">{t.requester_name}</td>
                  <td className="px-2 py-3"><Badge tone="indigo">{t.category}</Badge></td>
                  <td className="px-2 py-3 truncate" title={t.subject}>{t.subject}</td>
                  <td className="px-2 py-3 text-center"><Badge tone={statusBadgeTone(t.status)}>{formatLabel(t.status)}</Badge></td>
                  <td className="px-4 py-3 text-right">
                    {canManage && t.status !== 'resolved' ? (
                      <Button size="sm" variant="jade" onClick={() => resolveTicketMut.mutate(t.id)}>Resolve</Button>
                    ) : <span className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{t.resolution_note || 'Done'}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <div className="grid lg:grid-cols-12 gap-4 items-start">
          <Card className="lg:col-span-7 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">HR Policies ({policies.length})</h3>
              {canManage && <Button size="sm" variant="saffron" onClick={() => setPolicyModal(true)}><Plus className="w-3.5 h-3.5" /> Add Policy</Button>}
            </div>
            <div className="space-y-2.5">
              {policies.map((p) => (
                <div key={p.id} className="p-3.5 rounded-xl border flex items-start justify-between gap-3" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-xs">{p.title}</span>
                      <Badge tone="indigo">{p.category}</Badge>
                      <span className="text-[10px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>Updated {p.updated_at}</span>
                    </div>
                    <p className="text-[11.5px]" style={{ color: 'var(--hs-muted)' }}>{p.summary}</p>
                  </div>
                  {canManage && (
                    <button type="button" onClick={() => delPolicyMut.mutate(p.id)} className="p-1.5 rounded-lg border hover:bg-rose-50 text-rose-600 shrink-0" style={{ borderColor: 'var(--hs-border)' }}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>
          <Card className="lg:col-span-5 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">Holiday Calendar ({holidays.length})</h3>
              {canManage && <Button size="sm" variant="outline" onClick={() => setHolidayModal(true)}><Plus className="w-3.5 h-3.5" /> Add</Button>}
            </div>
            <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
              {holidays.map((h) => (
                <div key={h.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold">{h.name}</div>
                    <div className="text-[10.5px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>{h.date} · {h.type}</div>
                  </div>
                  {canManage && (
                    <button type="button" onClick={() => delHolidayMut.mutate(h.id)} className="p-1.5 rounded-lg border hover:bg-rose-50 text-rose-600" style={{ borderColor: 'var(--hs-border)' }}>
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* ── PASSWORD GATE MODAL FOR ANNUAL CTC / PAYROLL ── */}
      {pwPromptOpen && (
        <ModalShell title="Verify Password to View Annual CTC & Payroll" onClose={() => setPwPromptOpen(false)}>
          <PasswordGateForm
            email={user?.email}
            onSuccess={() => {
              setCompUnlocked(true);
              setPwPromptOpen(false);
              toast('Annual CTC & payroll amounts unlocked.', 'success');
            }}
            onCancel={() => setPwPromptOpen(false)}
          />
        </ModalShell>
      )}

      {/* ── EXISTING & NEW MODALS ── */}
      {editEmp && <EditEmployeeModal emp={editEmp} employees={employees} onClose={() => setEditEmp(null)} onDone={() => { setEditEmp(null); invalidate(); }} />}
      {leaveModal && <LeaveRequestModal employees={employees} onClose={() => setLeaveModal(false)} onDone={() => { setLeaveModal(false); invalidate(); }} />}
      {policyModal && <AddPolicyModal onClose={() => setPolicyModal(false)} onDone={() => { setPolicyModal(false); invalidate(); }} />}
      {holidayModal && <AddHolidayModal onClose={() => setHolidayModal(false)} onDone={() => { setHolidayModal(false); invalidate(); }} />}
      {expenseModal && <AddExpenseModal employees={employees} onClose={() => setExpenseModal(false)} onDone={() => { setExpenseModal(false); invalidate(); }} />}
      {assetModal && <AddAssetModal employees={employees} onClose={() => setAssetModal(false)} onDone={() => { setAssetModal(false); invalidate(); }} />}
      {okrModal && <AddOkrModal employees={employees} onClose={() => setOkrModal(false)} onDone={() => { setOkrModal(false); invalidate(); }} />}
      {tsModal && <AddTimesheetModal employees={employees} projects={projects} onClose={() => setTsModal(false)} onDone={() => { setTsModal(false); invalidate(); }} />}
      {prjModal && <AddProjectCodeModal employees={employees} onClose={() => setPrjModal(false)} onDone={() => { setPrjModal(false); invalidate(); }} />}
      {ticketModal && <AddTicketModal employees={employees} onClose={() => setTicketModal(false)} onDone={() => { setTicketModal(false); invalidate(); }} />}
      {annModal && <AddAnnouncementModal onClose={() => setAnnModal(false)} onDone={() => { setAnnModal(false); invalidate(); }} />}

      {payslipLine && (
        <ModalShell title={`Payslip · ${payslipLine.line.full_name} (${payslipLine.run.month})`} wide onClose={() => setPayslipLine(null)}>
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: 'var(--hs-border)' }}>
              <div><div className="text-base font-extrabold">{d?.company_name}</div><div style={{ color: 'var(--hs-muted)' }}>Salary Statement for {payslipLine.run.month}</div></div>
              <Badge tone={statusBadgeTone(payslipLine.run.status)}>{formatLabel(payslipLine.run.status)}</Badge>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border space-y-1.5" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="font-extrabold uppercase text-[10px]" style={{ color: 'var(--hs-muted)' }}>Earnings</div>
                <div className="flex justify-between"><span>Basic</span><strong className="font-mono-num">{fmtINR(payslipLine.line.basic)}</strong></div>
                <div className="flex justify-between"><span>HRA</span><strong className="font-mono-num">{fmtINR(payslipLine.line.hra)}</strong></div>
                <div className="flex justify-between"><span>Special</span><strong className="font-mono-num">{fmtINR(payslipLine.line.special_allowance)}</strong></div>
                <div className="flex justify-between pt-1.5 border-t font-extrabold" style={{ borderColor: 'var(--hs-border)' }}><span>Gross</span><span className="font-mono-num">{fmtINR(payslipLine.line.monthly_gross)}</span></div>
              </div>
              <div className="p-3 rounded-xl border space-y-1.5" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="font-extrabold uppercase text-[10px]" style={{ color: 'var(--hs-muted)' }}>Deductions</div>
                <div className="flex justify-between"><span>PF</span><strong className="font-mono-num">{fmtINR(payslipLine.line.pf_deduction)}</strong></div>
                <div className="flex justify-between"><span>TDS</span><strong className="font-mono-num">{fmtINR(payslipLine.line.tds_deduction)}</strong></div>
                <div className="flex justify-between"><span>Prof Tax</span><strong className="font-mono-num">{fmtINR(payslipLine.line.professional_tax)}</strong></div>
                <div className="flex justify-between pt-1.5 border-t font-extrabold text-rose-600" style={{ borderColor: 'var(--hs-border)' }}><span>Total</span><span className="font-mono-num">{fmtINR(payslipLine.line.total_deductions)}</span></div>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
              <span className="font-extrabold text-emerald-900">Net Take-Home Pay</span>
              <span className="text-xl font-extrabold font-mono-num text-emerald-800">{fmtINR(payslipLine.line.net_pay)}</span>
            </div>
            <div className="flex justify-end gap-2 no-print">
              <Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="w-3.5 h-3.5" /> Print Payslip</Button>
              <Button size="sm" variant="saffron" onClick={() => setPayslipLine(null)}>Close</Button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────── */
/* Shared Modals                                                               */
/* ─────────────────────────────────────────────────────────────────────────── */

const PasswordGateForm: React.FC<{ email?: string; onSuccess: () => void; onCancel: () => void }> = ({ email, onSuccess, onCancel }) => {
  const { toast } = useToast();
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/verify-compensation-access', { password: pw }),
    onSuccess: () => onSuccess(),
    onError: (e: any) => toast(e.message || 'Incorrect password', 'error'),
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); mut.mutate(); }} className="space-y-3 text-xs">
      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-amber-900">
        <Lock className="w-4 h-4 shrink-0 mt-0.5" />
        <div>
          Sensitive compensation data is encrypted &amp; masked. Enter your account password (<strong>{email}</strong>) to unlock Annual CTC &amp; payroll amounts for this session.
        </div>
      </div>
      <div className="relative">
        <input
          type={show ? 'text' : 'password'}
          autoFocus
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          placeholder="Enter your password"
          className="w-full px-3 pr-10 py-2.5 rounded-xl border outline-none"
          style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}
        />
        <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100">
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="sm" variant="saffron" loading={mut.isPending} disabled={!pw}>
          <Unlock className="w-3.5 h-3.5" /> Verify &amp; Unlock
        </Button>
      </div>
    </form>
  );
};

const ModalShell: React.FC<{ title: string; wide?: boolean; onClose: () => void; children: React.ReactNode }> = ({ title, wide, onClose, children }) => (
  <div className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
    <div className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'} max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden`} style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }} onClick={(e) => e.stopPropagation()}>
      <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
        <h3 className="font-extrabold text-sm">{title}</h3>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-black/[0.06]"><X className="w-4 h-4" /></button>
      </div>
      <div className="p-5 overflow-y-auto">{children}</div>
    </div>
  </div>
);

const EditEmployeeModal: React.FC<{ emp: any; employees: any[]; onClose: () => void; onDone: () => void }> = ({ emp, employees, onClose, onDone }) => {
  const { toast } = useToast();
  const [form, setForm] = useState({
    employee_code: emp.employee_code || '',
    employment_type: emp.employment_type || 'Full-Time',
    date_of_joining: emp.date_of_joining || '',
    work_location: emp.work_location || '',
    shift: emp.shift || 'General (9:30 AM – 6:30 PM)',
    base_salary_annual: String(emp.base_salary_annual || 0),
    probation_status: emp.probation_status || 'Confirmed',
    reporting_manager_id: emp.reporting_manager_id || '',
    emergency_contact: emp.emergency_contact || '',
    pan_masked: emp.pan_masked || '',
    bank_last4: emp.bank_last4 || '',
  });
  const mut = useMutation({
    mutationFn: () => api.put(`/employers/hrms/employees/${emp.member_id}`, { ...form, base_salary_annual: Number(form.base_salary_annual || 0) }),
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  return (
    <ModalShell title={`Edit HRMS Profile · ${emp.full_name}`} wide onClose={onClose}>
      <div className="grid sm:grid-cols-2 gap-3 text-xs">
        {[
          { k: 'employee_code', label: 'Employee Code' },
          { k: 'date_of_joining', label: 'Date of Joining', type: 'date' },
          { k: 'work_location', label: 'Work Location' },
          { k: 'shift', label: 'Shift Timing' },
          { k: 'base_salary_annual', label: 'Annual CTC (INR)', type: 'number' },
          { k: 'emergency_contact', label: 'Emergency Contact' },
          { k: 'pan_masked', label: 'PAN (Masked)' },
          { k: 'bank_last4', label: 'Bank Account Last 4' },
        ].map((f) => (
          <label key={f.k} className="block">
            <span className="font-bold block mb-1">{f.label}</span>
            <input type={f.type || 'text'} value={(form as any)[f.k]} onChange={(e) => setForm((p) => ({ ...p, [f.k]: e.target.value }))} className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
          </label>
        ))}
        <label className="block">
          <span className="font-bold block mb-1">Employment Type</span>
          <select value={form.employment_type} onChange={(e) => setForm((p) => ({ ...p, employment_type: e.target.value }))} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
            {['Full-Time', 'Contract', 'Intern', 'Consultant'].map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="font-bold block mb-1">Probation / Status</span>
          <select value={form.probation_status} onChange={(e) => setForm((p) => ({ ...p, probation_status: e.target.value }))} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
            {['Confirmed', 'Active', 'Probation', 'Notice Period'].map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
        <label className="block sm:col-span-2">
          <span className="font-bold block mb-1">Reporting Manager</span>
          <select value={form.reporting_manager_id} onChange={(e) => setForm((p) => ({ ...p, reporting_manager_id: e.target.value }))} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
            <option value="">None / Top-level</option>
            {employees.filter((x) => x.member_id !== emp.member_id).map((x) => <option key={x.member_id} value={x.member_id}>{x.full_name} ({x.title})</option>)}
          </select>
        </label>
      </div>
      <div className="flex justify-end gap-2 pt-4">
        <Button size="sm" variant="outline" onClick={onClose}>Cancel</Button>
        <Button size="sm" variant="saffron" loading={mut.isPending} onClick={() => mut.mutate()}>Save HRMS Record</Button>
      </div>
    </ModalShell>
  );
};

const LeaveRequestModal: React.FC<{ employees: any[]; onClose: () => void; onDone: () => void }> = ({ employees, onClose, onDone }) => {
  const { toast } = useToast();
  const today = new Date().toISOString().slice(0, 10);
  const [memberId, setMemberId] = useState(employees[0]?.member_id || '');
  const [leaveType, setLeaveType] = useState('casual');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [reason, setReason] = useState('');
  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/leaves', { member_id: memberId, leave_type: leaveType, start_date: startDate, end_date: endDate, reason }),
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  return (
    <ModalShell title="Request Employee Leave" onClose={onClose}>
      <div className="space-y-3 text-xs">
        <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
          {employees.map((e) => <option key={e.member_id} value={e.member_id}>{e.full_name} ({e.employee_code})</option>)}
        </select>
        <select value={leaveType} onChange={(e) => setLeaveType(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
          <option value="casual">Casual Leave</option><option value="sick">Sick Leave</option><option value="earned">Earned Leave</option><option value="comp_off">Comp Off</option><option value="unpaid">Unpaid Leave</option>
        </select>
        <div className="grid grid-cols-2 gap-2">
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        </div>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="Reason…" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={onClose}>Cancel</Button><Button size="sm" variant="saffron" loading={mut.isPending} onClick={() => mut.mutate()}>Submit</Button></div>
      </div>
    </ModalShell>
  );
};

const AddExpenseModal: React.FC<{ employees: any[]; onClose: () => void; onDone: () => void }> = ({ employees, onClose, onDone }) => {
  const { toast } = useToast();
  const [memberId, setMemberId] = useState(employees[0]?.member_id || '');
  const [category, setCategory] = useState('Travel');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('1500');
  const [receipt, setReceipt] = useState('');
  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/expenses', { member_id: memberId, category, title, amount: Number(amount), expense_date: new Date().toISOString().slice(0, 10), receipt_note: receipt }),
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  return (
    <ModalShell title="Submit Expense Claim" onClose={onClose}>
      <div className="space-y-3 text-xs">
        <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>{employees.map((e) => <option key={e.member_id} value={e.member_id}>{e.full_name}</option>)}</select>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>{['Travel', 'Internet', 'Food', 'Equipment', 'Certification', 'Other'].map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Description" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <div className="grid grid-cols-2 gap-2">
          <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="INR Amount" className="px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
          <input value={receipt} onChange={(e) => setReceipt(e.target.value)} placeholder="Invoice / Ref #" className="px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        </div>
        <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={onClose}>Cancel</Button><Button size="sm" variant="saffron" loading={mut.isPending} onClick={() => mut.mutate()}>Submit Claim</Button></div>
      </div>
    </ModalShell>
  );
};

const AddAssetModal: React.FC<{ employees: any[]; onClose: () => void; onDone: () => void }> = ({ employees, onClose, onDone }) => {
  const { toast } = useToast();
  const [tag, setTag] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Laptop');
  const [serial, setSerial] = useState('');
  const [empId, setEmpId] = useState(employees[0]?.member_id || '');
  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/assets', { asset_tag: tag, name, category, serial_number: serial, assigned_to_id: empId || null }),
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  return (
    <ModalShell title="Add & Assign IT Asset" onClose={onClose}>
      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Tag (e.g. AST-109)" className="px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>{['Laptop', 'Monitor', 'Phone', 'Headset', 'Access Card'].map((c) => <option key={c} value={c}>{c}</option>)}</select>
        </div>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Model / Name" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <input value={serial} onChange={(e) => setSerial(e.target.value)} placeholder="Serial Number" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <select value={empId} onChange={(e) => setEmpId(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}><option value="">In Stock (Unassigned)</option>{employees.map((e) => <option key={e.member_id} value={e.member_id}>{e.full_name}</option>)}</select>
        <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={onClose}>Cancel</Button><Button size="sm" variant="saffron" loading={mut.isPending} onClick={() => mut.mutate()}>Save Asset</Button></div>
      </div>
    </ModalShell>
  );
};

const AddOkrModal: React.FC<{ employees: any[]; onClose: () => void; onDone: () => void }> = ({ employees, onClose, onDone }) => {
  const { toast } = useToast();
  const [empId, setEmpId] = useState(employees[0]?.member_id || '');
  const [objective, setObjective] = useState('');
  const [kr, setKr] = useState('');
  const [progress, setProgress] = useState('25');
  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/okrs', { member_id: empId, quarter: 'Q4 2026', objective, key_result: kr, progress: Number(progress), rating: 4 }),
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  return (
    <ModalShell title="Add Goal / OKR" onClose={onClose}>
      <div className="space-y-3 text-xs">
        <select value={empId} onChange={(e) => setEmpId(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>{employees.map((e) => <option key={e.member_id} value={e.member_id}>{e.full_name}</option>)}</select>
        <input value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="Objective" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <textarea value={kr} onChange={(e) => setKr(e.target.value)} rows={2} placeholder="Key Result / Measure" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <input type="number" min={0} max={100} value={progress} onChange={(e) => setProgress(e.target.value)} placeholder="Initial Progress %" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={onClose}>Cancel</Button><Button size="sm" variant="saffron" loading={mut.isPending} onClick={() => mut.mutate()}>Save OKR</Button></div>
      </div>
    </ModalShell>
  );
};

const AddTimesheetModal: React.FC<{ employees: any[]; projects: any[]; onClose: () => void; onDone: () => void }> = ({ employees, projects, onClose, onDone }) => {
  const { toast } = useToast();
  const [empId, setEmpId] = useState(employees[0]?.member_id || '');
  const [projectCode, setProjectCode] = useState(projects[0]?.code || '');
  const [task, setTask] = useState('');
  const [hours, setHours] = useState('4');
  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/timesheets', { member_id: empId, project_code: projectCode, task, work_date: new Date().toISOString().slice(0, 10), hours: Number(hours) }),
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  return (
    <ModalShell title="Log Timesheet Hours by Project Code" onClose={onClose}>
      <div className="space-y-3 text-xs">
        <select value={empId} onChange={(e) => setEmpId(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>{employees.map((e) => <option key={e.member_id} value={e.member_id}>{e.full_name}</option>)}</select>
        <select value={projectCode} onChange={(e) => setProjectCode(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>{projects.map((p) => <option key={p.id} value={p.code}>{p.code} — {p.name}</option>)}</select>
        <input value={task} onChange={(e) => setTask(e.target.value)} placeholder="Task description" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <input type="number" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="Hours" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={onClose}>Cancel</Button><Button size="sm" variant="saffron" loading={mut.isPending} disabled={!projectCode || !task} onClick={() => mut.mutate()}>Log Hours</Button></div>
      </div>
    </ModalShell>
  );
};

const AddProjectCodeModal: React.FC<{ employees: any[]; onClose: () => void; onDone: () => void }> = ({ employees, onClose, onDone }) => {
  const { toast } = useToast();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [dept, setDept] = useState('IT Team');
  const [billable, setBillable] = useState(true);
  const [assignedIds, setAssignedIds] = useState<string[]>(() => employees.map((e) => e.member_id));

  const toggle = (id: string) => setAssignedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/projects', { code, name, client_or_dept: dept, billable, assigned_member_ids: assignedIds }),
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  return (
    <ModalShell title="Issue New Project Code" onClose={onClose}>
      <div className="space-y-3 text-xs">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Project Code (e.g. KAL1-AZP-305)" className="w-full px-3 py-2 rounded-xl border font-mono-num outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Project Name" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <input value={dept} onChange={(e) => setDept(e.target.value)} placeholder="Client / Department" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={billable} onChange={(e) => setBillable(e.target.checked)} /> Billable project</label>
        <div className="space-y-1.5">
          <div className="font-bold">Assign Employees ({assignedIds.length})</div>
          <div className="max-h-36 overflow-y-auto p-2 rounded-xl border space-y-1" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
            {employees.map((e) => (
              <label key={e.member_id} className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={assignedIds.includes(e.member_id)} onChange={() => toggle(e.member_id)} />
                <span>{e.full_name} <span className="opacity-60">({e.department_name})</span></span>
              </label>
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={onClose}>Cancel</Button><Button size="sm" variant="saffron" loading={mut.isPending} disabled={!code || !name} onClick={() => mut.mutate()}>Issue Code</Button></div>
      </div>
    </ModalShell>
  );
};

const AddTicketModal: React.FC<{ employees: any[]; onClose: () => void; onDone: () => void }> = ({ employees, onClose, onDone }) => {
  const { toast } = useToast();
  const [empId, setEmpId] = useState(employees[0]?.member_id || '');
  const [category, setCategory] = useState('Payroll Query');
  const [subject, setSubject] = useState('');
  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/tickets', { member_id: empId, category, subject, priority: 'medium' }),
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  return (
    <ModalShell title="Raise HR / IT Helpdesk Ticket" onClose={onClose}>
      <div className="space-y-3 text-xs">
        <select value={empId} onChange={(e) => setEmpId(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>{employees.map((e) => <option key={e.member_id} value={e.member_id}>{e.full_name}</option>)}</select>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>{['Payroll Query', 'IT Support', 'Leave Correction', 'Letter Request', 'Asset Issue'].map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <textarea value={subject} onChange={(e) => setSubject(e.target.value)} rows={2} placeholder="Describe your request…" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={onClose}>Cancel</Button><Button size="sm" variant="saffron" loading={mut.isPending} onClick={() => mut.mutate()}>Raise Ticket</Button></div>
      </div>
    </ModalShell>
  );
};

const AddAnnouncementModal: React.FC<{ onClose: () => void; onDone: () => void }> = ({ onClose, onDone }) => {
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pinned, setPinned] = useState(false);
  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/announcements', { title, body, pinned }),
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  return (
    <ModalShell title="Post Company Announcement" onClose={onClose}>
      <div className="space-y-3 text-xs">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} placeholder="Message…" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /> Pin to top</label>
        <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={onClose}>Cancel</Button><Button size="sm" variant="saffron" loading={mut.isPending} onClick={() => mut.mutate()}>Post</Button></div>
      </div>
    </ModalShell>
  );
};

const AddPolicyModal: React.FC<{ onClose: () => void; onDone: () => void }> = ({ onClose, onDone }) => {
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Workplace');
  const [summary, setSummary] = useState('');
  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/policies', { title, category, summary }),
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  return (
    <ModalShell title="Add HR Policy" onClose={onClose}>
      <div className="space-y-3 text-xs">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Policy title" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} placeholder="Policy summary…" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={onClose}>Cancel</Button><Button size="sm" variant="saffron" loading={mut.isPending} onClick={() => mut.mutate()}>Add Policy</Button></div>
      </div>
    </ModalShell>
  );
};

const AddHolidayModal: React.FC<{ onClose: () => void; onDone: () => void }> = ({ onClose, onDone }) => {
  const { toast } = useToast();
  const [date, setDate] = useState('2026-12-31');
  const [name, setName] = useState('');
  const [type, setType] = useState('Public');
  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/holidays', { date, name, type }),
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  return (
    <ModalShell title="Add Company Holiday" onClose={onClose}>
      <div className="space-y-3 text-xs">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Holiday name" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        <select value={type} onChange={(e) => setType(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>{['Public', 'National', 'Festival', 'Regional', 'Optional'].map((t) => <option key={t} value={t}>{t}</option>)}</select>
        <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={onClose}>Cancel</Button><Button size="sm" variant="saffron" loading={mut.isPending} onClick={() => mut.mutate()}>Add Holiday</Button></div>
      </div>
    </ModalShell>
  );
};
