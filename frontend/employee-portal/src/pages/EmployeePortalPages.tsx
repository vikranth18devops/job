import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  AlertTriangle, Banknote, Calendar, CalendarCheck2, ClipboardList, Clock, Eye, EyeOff,
  FileText, HelpCircle, Laptop, Lock, MapPin, Megaphone, Play, Plus, Printer,
  Receipt, Search, ShieldCheck, Square, Star, Target, Timer, Unlock, UserCheck, X,
} from 'lucide-react';
import {
  api, Badge, Button, Card, CompanyLogo, SkeletonCard, formatLabel, useAuth, useToast,
} from '@hiresphere/shared-ui';
import { TimesheetCalendar } from '../components/TimesheetCalendar';
import { BankPfPayrollSetupCard } from '../components/BankPfPayrollSetupCard';
import { OrgUpdatesCard } from '../components/OrgUpdatesCard';

const fmtINR = (n?: number | null) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(n || 0));

  const toneOf = (st?: string): 'jade' | 'indigo' | 'saffron' | 'rose' | 'neutral' => {
    if (['present', 'approved', 'paid', 'confirmed', 'reimbursed', 'completed', 'resolved', 'on_track', 'assigned'].includes(st || '')) return 'jade';
    if (['wfh', 'processed', 'active', 'submitted', 'in_progress', 'available'].includes(st || '')) return 'indigo';
    if (['half_day', 'pending', 'pending_manager', 'draft', 'probation', 'medium', 'at_risk', 'open'].includes(st || '')) return 'saffron';
    if (['absent', 'rejected', 'on_leave', 'high'].includes(st || '')) return 'rose';
    return 'neutral';
  };

/* Shared hook for all Employee HRMS pages */
function useEmpHrms() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['ess-hrms'], queryFn: () => api.get('/employers/hrms') });
  const d = q.data?.data;
  const me = (d?.employees || [])[0] || null;
  const refresh = () => qc.invalidateQueries({ queryKey: ['ess-hrms'] });
  return { q, d, me, refresh };
}

/* Shared Password-Gate Modal */
const UnlockModal: React.FC<{ open: boolean; onClose: () => void; onUnlocked: () => void }> = ({ open, onClose, onUnlocked }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);

  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/verify-compensation-access', { password: pw }),
    onSuccess: () => {
      setPw('');
      onUnlocked();
      onClose();
      toast('Compensation unlocked for this session.', 'success');
    },
    onError: (e: any) => toast(e.message || 'Incorrect password', 'error'),
  });

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden emp-fade-up" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }} onClick={(e) => e.stopPropagation()}>
        <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
          <h3 className="font-extrabold text-sm inline-flex items-center gap-2"><Lock className="w-4 h-4 text-teal-600" /> Verify Password</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-black/[0.06]"><X className="w-4 h-4" /></button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); mut.mutate(); }} className="p-5 space-y-3 text-xs">
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
            Enter your login password (<strong>{user?.email}</strong>) to reveal your encrypted <strong>Annual CTC &amp; Payslip</strong> figures.
          </div>
          <div className="relative">
            <input type={show ? 'text' : 'password'} autoFocus value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Account password" className="w-full px-3 pr-10 py-2.5 rounded-xl border outline-none" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 opacity-60">{show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" variant="jade" loading={mut.isPending} disabled={!pw}><Unlock className="w-3.5 h-3.5" /> Unlock</Button>
          </div>
        </form>
      </div>
    </div>
  );
};

const Modal: React.FC<{ title: string; wide?: boolean; onClose: () => void; children: React.ReactNode }> = ({ title, wide, onClose, children }) => (
  <div className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
    <div className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'} max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden emp-fade-up`} style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }} onClick={(e) => e.stopPropagation()}>
      <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
        <h3 className="font-extrabold text-sm">{title}</h3>
        <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-black/[0.06]"><X className="w-4 h-4" /></button>
      </div>
      <div className="p-5 overflow-y-auto">{children}</div>
    </div>
  </div>
);

/* ── 1. MY DASHBOARD (/me) ── */
export const MyDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const nav = useNavigate();
  const { q, d, me, refresh } = useEmpHrms();
  const myBankPfQ = useQuery({ queryKey: ['hrms-my-bank-pf'], queryFn: () => api.get('/employers/hrms/my-bank-pf') });
  const bankPfStatus = myBankPfQ.data?.data?.status || 'pending_submission';
  const jobReqsQ = useQuery({ queryKey: ['hrms-job-reqs'], queryFn: () => api.get('/employers/hrms/job-requisitions') });
  const [mode, setMode] = useState<'office' | 'wfh'>('office');
  const [celebTab, setCelebTab] = useState<'all' | 'birthday' | 'anniversary'>('all');
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const myClock = user?.id ? d?.clock_state?.[user.id] : null;
  const elapsed = useMemo(() => {
    if (!myClock?.clocked_in || !myClock?.clock_in_at) return '00:00:00';
    const diff = Math.max(0, Math.floor((now - new Date(myClock.clock_in_at).getTime()) / 1000));
    return [Math.floor(diff / 3600), Math.floor((diff % 3600) / 60), diff % 60].map((v) => String(v).padStart(2, '0')).join(':');
  }, [myClock, now]);

  const clockMut = useMutation({
    mutationFn: (action: 'clock_in' | 'clock_out') => api.post('/employers/hrms/clock', { action, mode }),
    onSuccess: (r) => { toast(r.message, 'success'); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  if (q.isLoading) return <div className="grid sm:grid-cols-3 gap-4"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const quotas = d?.leave_quotas || { casual: 12, sick: 10, earned: 18, comp_off: 4 };
  const leaves: any[] = d?.leaves || [];
  const holidays: any[] = d?.holidays || [];
  const anns: any[] = d?.announcements || [];
  const celebrations: any[] = d?.celebrations || [];
  const okrs: any[] = d?.okrs || [];
  const summary = d?.summary || {};

  return (
    <div className="space-y-5 w-full">
      {/* Payroll Bank & PF Action-Required Reminder Banner */}
      {(bankPfStatus === 'pending_submission' || bankPfStatus === 'correction_required') && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3 text-xs text-amber-950">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <div className="font-extrabold text-sm">Action Required: Complete Bank, PF &amp; Tax Details</div>
              <div className="text-amber-900">Your salary payout will only update to the Finance team after you save and submit your Bank, PF/UAN &amp; PAN details.</div>
            </div>
          </div>
          <Button size="sm" variant="saffron" onClick={() => nav('/payroll')}>
            Add Bank &amp; PF Details →
          </Button>
        </div>
      )}
      {/* Animated Executive Hero */}
      <section className="emp-hero-mesh rounded-3xl p-6 sm:p-7 text-white shadow-xl relative overflow-hidden emp-fade-up">
        <div className="absolute -right-20 -top-20 w-72 h-72 rounded-full bg-white/10 blur-3xl" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold px-3 py-1 rounded-full bg-white/15 backdrop-blur border border-white/20 flex-wrap">
              <span className="w-2 h-2 rounded-full bg-emerald-400 emp-live-ring" />
              {d?.company_name} · {me?.employee_code || 'EMP'} · {me?.department_name || 'Employee'}
              <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold uppercase ${me?.org_assignment_type === 'client_org' ? 'bg-amber-400/30 text-amber-100' : 'bg-emerald-400/25 text-emerald-100'}`}>
                {me?.org_assignment_type === 'client_org'
                  ? `Client: ${me?.client_org_name || 'Deployed'}`
                  : 'Main Org'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {greet}, {(user?.full_name || 'Employee').split(' ')[0]} 👋
            </h1>
            <p className="text-xs sm:text-sm text-white/80">
              {me?.title || 'Team Member'} · {me?.work_location || 'Hybrid'} · Shift: {me?.shift || 'General (9:30 AM – 6:30 PM)'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-3.5 shrink-0">
            <div className="pr-3 border-r border-white/20 text-center">
              <div className="text-[10px] uppercase tracking-wider text-teal-200 font-bold">Work Timer</div>
              <div className="font-mono-num text-2xl font-extrabold">{elapsed}</div>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="inline-flex bg-black/20 p-0.5 rounded-lg text-[10px] font-bold">
                {(['office', 'wfh'] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setMode(m)} className={`px-2 py-1 rounded-md transition ${mode === m ? 'bg-white text-slate-900' : 'text-white/75'}`}>
                    {m === 'office' ? 'Office' : 'WFH'}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                <Button size="sm" variant="jade" disabled={!!myClock?.clocked_in} loading={clockMut.isPending} onClick={() => clockMut.mutate('clock_in')}>
                  <Play className="w-3 h-3" /> In
                </Button>
                <Button size="sm" variant="danger" disabled={!myClock?.clocked_in} loading={clockMut.isPending} onClick={() => clockMut.mutate('clock_out')}>
                  <Square className="w-3 h-3" /> Out
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Friday EOD Timesheet Compliance Alert (Employee + Manager) */}
      {(() => {
        const myComp = d?.my_timesheet_compliance;
        const tsMeta = d?.timesheet_compliance;
        const teamLate: any[] = d?.team_late_timesheets || [];
        return (
          <div className="space-y-3 emp-fade-up emp-stagger-1">
            {myComp?.is_late && (
              <div className="rounded-2xl border border-rose-300 bg-rose-50 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-extrabold text-rose-800 uppercase tracking-wider">
                    ⚠ Late Timesheet — Friday EOD ({tsMeta?.friday_deadline}) Deadline Missed
                  </div>
                  <div className="text-xs text-rose-900">
                    {myComp.is_submission_late
                      ? <>You have logged <strong>{myComp.hours_logged}h / {myComp.target_hours}h</strong> this week (shortfall: <strong>{myComp.shortfall_hours}h</strong>). Please submit immediately.</>
                      : <>You have <strong>{myComp.pending_approval_count}</strong> submitted entry(ies) awaiting manager approval from <strong>{myComp.reporting_manager_name}</strong>.</>}
                  </div>
                </div>
                <Button size="sm" variant="danger" onClick={() => nav('/timesheets')}>
                  Log Timesheet Now →
                </Button>
              </div>
            )}

            {teamLate.length > 0 && (
              <Card className="p-0 overflow-hidden border-amber-300">
                <div className="px-5 py-3 border-b bg-amber-50 flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-xs font-extrabold text-amber-900">
                    ⚠ Manager Alert: {teamLate.length} Late / Unapproved Team Timesheet(s) (Due Friday EOD {tsMeta?.friday_deadline})
                  </div>
                  <Button size="sm" variant="outline" onClick={() => nav('/inbox')}>Review in Approvals Inbox →</Button>
                </div>
                <div className="divide-y max-h-48 overflow-y-auto" style={{ borderColor: 'var(--hs-border)' }}>
                  {teamLate.map((r) => (
                    <div key={r.member_id} className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <strong className="truncate">{r.full_name}</strong>{' '}
                        <span style={{ color: 'var(--hs-muted)' }}>({r.employee_code} · {r.department_name})</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num font-bold">{r.hours_logged}h / {r.target_hours}h</span>
                        <Badge tone={r.is_submission_late ? 'rose' : 'saffron'}>
                          {r.is_submission_late ? 'Late · Missing' : 'Approval Overdue'}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>
        );
      })()}

      {/* Quick Action Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 emp-fade-up emp-stagger-1">
        {[
          { label: 'Apply Leave', sub: `${quotas.casual + quotas.earned}d balance`, icon: <Clock className="w-4 h-4" />, to: '/leaves', col: '#EA580C' },
          { label: 'My Payslips', sub: 'Password gated', icon: <Banknote className="w-4 h-4" />, to: '/payroll', col: '#059669' },
          { label: 'Log Hours', sub: `${summary.timesheet_hours ?? 0}h logged`, icon: <Timer className="w-4 h-4" />, to: '/timesheets', col: '#0891B2' },
          { label: 'Claim Expense', sub: `${summary.pending_expenses ?? 0} pending`, icon: <Receipt className="w-4 h-4" />, to: '/expenses', col: '#7C3AED' },
          { label: 'My OKRs', sub: `${summary.avg_okr_progress ?? 0}% avg`, icon: <Target className="w-4 h-4" />, to: '/okrs', col: '#2563EB' },
          { label: 'Raise Ticket', sub: `${summary.open_tickets ?? 0} open`, icon: <HelpCircle className="w-4 h-4" />, to: '/helpdesk', col: '#DB2777' },
        ].map((item) => (
          <button key={item.label} type="button" onClick={() => nav(item.to)} className="emp-lift text-left rounded-2xl border p-4 space-y-2" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
            <span className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${item.col}18`, color: item.col }}>{item.icon}</span>
            <div>
              <div className="text-xs font-extrabold">{item.label}</div>
              <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{item.sub}</div>
            </div>
          </button>
        ))}
      </div>

      {/* Two-Layout Executive Dashboard: LEFT = Organization-Level Updates | RIGHT = Team-Level Updates */}
      <div className="grid lg:grid-cols-12 gap-5 items-start emp-fade-up emp-stagger-2">
        {/* ── LEFT COLUMN: ORGANIZATION-LEVEL UPDATES ── */}
        <div className="lg:col-span-6 space-y-4">
          <div
            className="relative overflow-hidden flex items-center justify-between px-5 py-3.5 rounded-2xl text-white shadow-lg"
            style={{ background: 'linear-gradient(135deg, #0F172A 0%, #1E3A8A 60%, #0284C7 100%)' }}
          >
            <div className="absolute inset-0 opacity-[0.08] pointer-events-none" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '14px 14px' }} />
            <div className="relative flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center"><Megaphone className="w-4 h-4 text-sky-300" /></span>
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider">Organization-Level Updates</div>
                <div className="text-[10.5px] text-sky-100/85">Company-wide news, hiring &amp; holidays</div>
              </div>
            </div>
            <span className="relative inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/15 border border-white/20 backdrop-blur-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" /> {d?.company_name || 'Company'}
            </span>
          </div>

          <OrgUpdatesCard
            companyName={d?.company_name || 'Company'}
            announcements={anns}
            onRefresh={refresh}
          />

          {/* Birthdays & Work Anniversaries Card */}
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="font-extrabold text-sm inline-flex items-center gap-1.5">
                <span>🎂</span> Birthdays &amp; Work Anniversaries
              </h3>
              <div className="flex items-center gap-1">
                {([
                  ['all', 'All'],
                  ['birthday', '🎂 Birthdays'],
                  ['anniversary', '🏆 Anniversaries'],
                ] as const).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setCelebTab(k)}
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border transition ${
                      celebTab === k ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-slate-600 border-slate-200 hover:border-amber-400'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
              {celebrations
                .filter((c) => celebTab === 'all' || c.type === celebTab)
                .slice(0, 8)
                .map((c) => {
                  const isBday = c.type === 'birthday';
                  return (
                    <div
                      key={c.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition hover:shadow-xs ${
                        isBday ? 'bg-amber-50/70 border-amber-200' : 'bg-indigo-50/70 border-indigo-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-extrabold text-white shrink-0 ${
                            isBday ? 'bg-gradient-to-br from-amber-500 to-orange-500' : 'bg-gradient-to-br from-indigo-600 to-purple-600'
                          }`}
                        >
                          {isBday ? '🎂' : '🏆'}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <strong className="text-xs text-slate-900 truncate">{c.full_name}</strong>
                            {c.is_today && (
                              <span className="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-full bg-rose-500 text-white animate-pulse">
                                TODAY
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600 truncate">{c.milestone} · {c.department_name || c.title}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toast(`Wishes sent to ${c.full_name}! 🎉`, 'success')}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-amber-400 text-[10.5px] font-bold text-slate-800 shrink-0 transition"
                      >
                        Wish 🎉
                      </button>
                    </div>
                  );
                })}
            </div>
          </Card>

          {/* Org Job Requisitions & Hiring Snapshot */}
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">Org Job Requisitions &amp; Hiring</h3>
              <button type="button" onClick={() => nav('/job-requisitions')} className="text-xs font-bold hover:underline" style={{ color: 'var(--hs-jade)' }}>Open →</button>
            </div>
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 rounded-xl border bg-slate-50" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-[10px] font-bold uppercase text-slate-500">Total Reqs</div>
                <div className="text-xl font-extrabold font-mono-num text-slate-900 mt-0.5">{jobReqsQ.data?.data?.stats?.total ?? 0}</div>
              </div>
              <div className="p-3 rounded-xl border bg-amber-50/70 border-amber-200">
                <div className="text-[10px] font-bold uppercase text-amber-800">Pending</div>
                <div className="text-xl font-extrabold font-mono-num text-amber-700 mt-0.5">{jobReqsQ.data?.data?.stats?.pending ?? 0}</div>
              </div>
              <div className="p-3 rounded-xl border bg-emerald-50/70 border-emerald-200">
                <div className="text-[10px] font-bold uppercase text-emerald-800">Live Posted</div>
                <div className="text-xl font-extrabold font-mono-num text-emerald-700 mt-0.5">{jobReqsQ.data?.data?.stats?.approved_posted ?? 0}</div>
              </div>
            </div>
            {(jobReqsQ.data?.data?.items || []).slice(0, 2).map((jr: any) => (
              <div key={jr.id} className="p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="min-w-0">
                  <div className="font-bold truncate">{jr.title}</div>
                  <div className="text-[10px] text-slate-500">{jr.req_code} · {jr.department}</div>
                </div>
                <Badge tone={jr.status === 'approved_posted' ? 'jade' : jr.status === 'rejected' ? 'rose' : 'saffron'}>
                  {jr.status === 'approved_posted' ? 'Live' : jr.status === 'rejected' ? 'Rejected' : 'Pending'}
                </Badge>
              </div>
            ))}
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">Upcoming Company Holidays</h3>
              <button type="button" onClick={() => nav('/policies')} className="text-xs font-bold hover:underline" style={{ color: 'var(--hs-jade)' }}>All →</button>
            </div>
            <div className="space-y-2">
              {holidays.slice(0, 5).map((h) => (
                <div key={h.id} className="p-2.5 rounded-xl border flex items-center justify-between text-xs" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="min-w-0">
                    <div className="font-bold truncate">{h.name}</div>
                    <div className="text-[10px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>{h.date}</div>
                  </div>
                  <Badge tone="neutral">{h.type}</Badge>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* ── RIGHT COLUMN: TEAM-LEVEL UPDATES ── */}
        <div className="lg:col-span-6 space-y-4">
          <div
            className="relative overflow-hidden flex items-center justify-between px-5 py-3.5 rounded-2xl text-white shadow-lg"
            style={{ background: 'linear-gradient(135deg, #134E4A 0%, #0F766E 55%, #059669 100%)' }}
          >
            <div className="absolute inset-0 opacity-[0.08] pointer-events-none" style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '14px 14px' }} />
            <div className="relative flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center"><Target className="w-4 h-4 text-emerald-200" /></span>
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider">Team-Level Updates</div>
                <div className="text-[10.5px] text-emerald-100/85">Leaves, OKRs &amp; daily execution</div>
              </div>
            </div>
            <span className="relative inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/15 border border-white/20 backdrop-blur-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-300 animate-pulse" /> {me?.department_name || 'My Team'}
            </span>
          </div>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">Leave Balances &amp; Time Off</h3>
              <button type="button" onClick={() => nav('/leaves')} className="text-xs font-bold hover:underline" style={{ color: 'var(--hs-jade)' }}>Apply →</button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {[
                { l: 'Casual Leave', v: quotas.casual, max: 12, c: '#2563EB' },
                { l: 'Sick Leave', v: quotas.sick, max: 10, c: '#059669' },
                { l: 'Earned Leave', v: quotas.earned, max: 18, c: '#7C3AED' },
                { l: 'Comp Off', v: quotas.comp_off, max: 4, c: '#EA580C' },
              ].map((b) => (
                <div key={b.l} className="space-y-1 text-xs p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="flex justify-between font-semibold"><span>{b.l}</span><span className="font-mono-num font-bold">{b.v} / {b.max}d</span></div>
                  <div className="h-2 rounded-full overflow-hidden bg-white">
                    <div className="h-full rounded-full emp-bar-grow" style={{ width: `${(b.v / b.max) * 100}%`, backgroundColor: b.c }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t flex items-center justify-between text-[11px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
              <span>{leaves.length} leave request(s) on record.</span>
              <button type="button" onClick={() => nav('/inbox')} className="font-bold text-teal-700 hover:underline">Approvals Inbox →</button>
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">Team &amp; My Quarterly OKRs</h3>
              <button type="button" onClick={() => nav('/okrs')} className="text-xs font-bold hover:underline" style={{ color: 'var(--hs-jade)' }}>Manage Goals →</button>
            </div>
            <div className="space-y-2.5">
              {okrs.slice(0, 4).map((o) => (
                <div key={o.id} className="p-3 rounded-xl border space-y-1.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="flex items-center justify-between gap-2"><Badge tone="indigo">{o.quarter}</Badge><span className="font-mono-num text-xs font-extrabold">{o.progress}%</span></div>
                  <div className="font-bold text-xs">{o.objective}</div>
                  <div className="h-2 rounded-full overflow-hidden bg-white"><div className="h-full rounded-full emp-bar-grow" style={{ width: `${o.progress}%`, backgroundColor: o.progress >= 50 ? '#059669' : '#EA580C' }} /></div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">Team Activity Snapshot</h3>
              <Badge tone="jade">Active</Badge>
            </div>
            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="p-3 rounded-xl border bg-slate-50" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-[10px] font-bold uppercase text-slate-500">Hours Logged</div>
                <div className="text-lg font-extrabold font-mono-num text-teal-700 mt-0.5">{summary.timesheet_hours ?? 0}h</div>
              </div>
              <div className="p-3 rounded-xl border bg-slate-50" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-[10px] font-bold uppercase text-slate-500">Avg OKR</div>
                <div className="text-lg font-extrabold font-mono-num text-indigo-700 mt-0.5">{summary.avg_okr_progress ?? 0}%</div>
              </div>
              <div className="p-3 rounded-xl border bg-slate-50" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-[10px] font-bold uppercase text-slate-500">Open Tickets</div>
                <div className="text-lg font-extrabold font-mono-num text-rose-600 mt-0.5">{summary.open_tickets ?? 0}</div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

/* ── 2. ATTENDANCE (/attendance) ── */
export const MyAttendancePage: React.FC = () => {
  const { d, me, refresh } = useEmpHrms();
  const { toast } = useToast();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const markMut = useMutation({
    mutationFn: (status: string) => api.post('/employers/hrms/attendance', { member_id: me?.member_id, work_date: date, status }),
    onSuccess: (r) => { toast(r.message, 'success'); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  const rows: any[] = (d?.attendance || []).filter((a: any) => !me || a.member_id === me.member_id);
  return (
    <div className="space-y-4 emp-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold">Attendance &amp; Shifts</h1><p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Assigned shift: {me?.shift || 'General (9:30 AM – 6:30 PM)'} · {me?.work_location}</p></div>
        <div className="flex items-center gap-2 flex-wrap">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-xl border px-3 py-1.5 text-xs font-mono-num font-bold" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }} />
          <Button size="sm" variant="jade" onClick={() => markMut.mutate('present')}>Check In (Office)</Button>
          <Button size="sm" variant="outline" onClick={() => markMut.mutate('wfh')}>Mark WFH</Button>
        </div>
      </div>
      <Card className="p-0 overflow-hidden">
        <table className="w-full table-fixed text-xs text-left border-collapse">
          <thead><tr className="border-b uppercase text-[10px] font-bold" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}><th className="px-4 py-2.5 w-[22%]">Date</th><th className="px-2 py-2.5 w-[20%]">Check-In</th><th className="px-2 py-2.5 w-[20%]">Check-Out</th><th className="px-2 py-2.5 w-[18%] text-center">Status</th><th className="px-4 py-2.5 w-[20%]">Note</th></tr></thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
            {rows.length === 0 ? <tr><td colSpan={5} className="p-8 text-center" style={{ color: 'var(--hs-muted)' }}>No attendance entries logged yet. Use the buttons above to log today!</td></tr> : rows.map((r) => (
              <tr key={r.id}><td className="px-4 py-3 font-mono-num font-bold">{r.work_date}</td><td className="px-2 py-3 font-mono-num">{r.check_in}</td><td className="px-2 py-3 font-mono-num">{r.check_out}</td><td className="px-2 py-3 text-center"><Badge tone={toneOf(r.status)}>{formatLabel(r.status)}</Badge></td><td className="px-4 py-3 truncate" style={{ color: 'var(--hs-muted)' }}>{r.note || '—'}</td></tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
};

/* ── 3. LEAVES (/leaves) — REPORTING MANAGER APPROVAL WORKFLOW ── */
export const MyLeavesPage: React.FC = () => {
  const { d, me, refresh } = useEmpHrms();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ leave_type: 'casual', start_date: today, end_date: today, reason: '' });

  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/leaves', { member_id: me?.member_id, ...form }),
    onSuccess: (r) => { toast(r.message, 'success'); setOpen(false); setForm({ ...form, reason: '' }); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const decideMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      api.post(`/employers/hrms/leaves/${id}/decision`, { status }),
    onSuccess: (r) => { toast(r.message, 'success'); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const quotas = d?.leave_quotas || { casual: 12, sick: 10, earned: 18, comp_off: 4 };
  const myBal = d?.my_leave_balances || {};
  const leaves: any[] = d?.leaves || [];
  const teamPending: any[] = d?.team_pending_leaves || [];
  const chain: any[] = me?.reporting_chain || [];

  const leaveLabel = (st: string) =>
    st === 'pending_manager' || st === 'pending'
      ? 'Pending Manager'
      : st === 'approved'
        ? 'Approved & Applied'
        : formatLabel(st);

  return (
    <div className="space-y-4 emp-fade-up">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-extrabold">Leave &amp; Time Off</h1>
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
            Leave requests go to your Reporting Manager — balance &amp; attendance update only after approval.
          </p>
        </div>
        <Button variant="jade" size="sm" onClick={() => setOpen(true)}><Plus className="w-4 h-4" /> Apply Leave</Button>
      </div>

      {/* Reporting Manager & Approval Chain Strip */}
      <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
        <div className="space-y-1">
          <div className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
            Reporting Structure &amp; Leave Approval Chain
          </div>
          <div className="flex items-center gap-2 flex-wrap text-xs font-bold">
            <span className="px-2.5 py-1 rounded-lg bg-teal-600 text-white">{me?.full_name || 'You'}</span>
            {chain.length === 0 ? (
              <span className="text-xs font-normal" style={{ color: 'var(--hs-muted)' }}>→ Top of Organization (HR Admin approves)</span>
            ) : (
              chain.map((mgr) => (
                <React.Fragment key={mgr.member_id}>
                  <span style={{ color: 'var(--hs-muted)' }}>→</span>
                  <span className="px-2.5 py-1 rounded-lg bg-white border" style={{ borderColor: 'var(--hs-border)' }}>
                    {mgr.full_name} <span className="font-normal text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>({mgr.title})</span>
                  </span>
                </React.Fragment>
              ))
            )}
          </div>
        </div>
        <Badge tone="indigo">Approval Required</Badge>
      </Card>

      {/* Real Leave Balances (Only Deducted AFTER Approval) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { k: 'casual', l: 'Casual', c: '#2563EB' },
          { k: 'sick', l: 'Sick', c: '#059669' },
          { k: 'earned', l: 'Earned', c: '#7C3AED' },
          { k: 'comp_off', l: 'Comp Off', c: '#EA580C' },
        ].map((qItem) => {
          const b = myBal[qItem.k] || { quota: quotas[qItem.k] || 0, used: 0, pending: 0, remaining: quotas[qItem.k] || 0 };
          return (
            <Card key={qItem.l} className="p-4 emp-lift space-y-1">
              <div className="text-[10.5px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>{qItem.l} Leave</div>
              <div className="text-2xl font-extrabold font-mono-num" style={{ color: qItem.c }}>{b.remaining} / {b.quota}d</div>
              <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>
                {b.used} used {b.pending > 0 ? `· ${b.pending} pending` : '· available'}
              </div>
              <div className="h-1.5 rounded-full overflow-hidden mt-1" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                <div className="h-full rounded-full emp-bar-grow" style={{ width: `${b.quota > 0 ? (b.remaining / b.quota) * 100 : 0}%`, backgroundColor: qItem.c }} />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Manager Approvals Queue (shown when logged-in employee has direct reports with pending leave) */}
      {teamPending.length > 0 && (
        <Card className="p-0 overflow-hidden border-amber-300">
          <div className="px-5 py-3 border-b bg-amber-50 flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
            <h3 className="font-extrabold text-sm text-amber-900">Pending Team Approvals — Action Required ({teamPending.length})</h3>
            <Badge tone="saffron">Reporting Manager</Badge>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
            {teamPending.map((lv) => (
              <div key={lv.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold">{lv.full_name} · {formatLabel(lv.leave_type)} ({lv.days}d)</div>
                  <div className="text-[11px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>{lv.start_date} → {lv.end_date} · {lv.reason}</div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <Button size="sm" variant="jade" loading={decideMut.isPending} onClick={() => decideMut.mutate({ id: lv.id, status: 'approved' })}>Approve &amp; Apply</Button>
                  <Button size="sm" variant="danger" loading={decideMut.isPending} onClick={() => decideMut.mutate({ id: lv.id, status: 'rejected' })}>Reject</Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* My Leave History */}
      <Card className="p-0 overflow-hidden">
        <div className="px-5 py-3 border-b font-extrabold text-sm" style={{ borderColor: 'var(--hs-border)' }}>My Leave History ({leaves.length})</div>
        <table className="w-full table-fixed text-xs text-left border-collapse">
          <thead>
            <tr className="border-b uppercase text-[10px] font-bold" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
              <th className="px-4 py-2.5 w-[15%]">Type</th>
              <th className="px-2 py-2.5 w-[23%]">Dates</th>
              <th className="px-2 py-2.5 w-[22%]">Reporting Manager</th>
              <th className="px-2 py-2.5 w-[22%]">Reason</th>
              <th className="px-4 py-2.5 w-[18%] text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
            {leaves.length === 0 ? (
              <tr><td colSpan={5} className="p-8 text-center" style={{ color: 'var(--hs-muted)' }}>No leave requests yet.</td></tr>
            ) : leaves.map((lv) => (
              <tr key={lv.id}>
                <td className="px-4 py-3 font-bold">{formatLabel(lv.leave_type)}</td>
                <td className="px-2 py-3 font-mono-num">{lv.start_date} → {lv.end_date} ({lv.days}d)</td>
                <td className="px-2 py-3 truncate">{lv.reporting_manager_name || 'Company Owner'}</td>
                <td className="px-2 py-3 truncate">{lv.reason}</td>
                <td className="px-4 py-3 text-center"><Badge tone={toneOf(lv.status)}>{leaveLabel(lv.status)}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {open && (
        <Modal title="Apply for Leave (Manager Approval Required)" onClose={() => setOpen(false)}>
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900">
              This request will be sent to <strong>{me?.reporting_manager_name || 'Company Owner / HR Admin'}</strong>. Your leave balance &amp; attendance will only update <strong>after approval</strong>.
            </div>
            <select value={form.leave_type} onChange={(e) => setForm({ ...form, leave_type: e.target.value })} className="w-full px-3 py-2 rounded-xl border font-bold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}><option value="casual">Casual Leave</option><option value="sick">Sick Leave</option><option value="earned">Earned Leave</option><option value="comp_off">Comp Off</option><option value="unpaid">Unpaid Leave</option></select>
            <div className="grid grid-cols-2 gap-2">
              <input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} className="px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
              <input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} className="px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            </div>
            <textarea rows={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Reason…" className="w-full px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button size="sm" variant="jade" loading={mut.isPending} onClick={() => mut.mutate()}>Submit for Approval</Button></div>
          </div>
        </Modal>
      )}
    </div>
  );
};

/* ── 4. MY PAY & TAX (/payroll) — PASSWORD PROTECTED ── */
export const MyPayrollPage: React.FC = () => {
  const { d, me } = useEmpHrms();
  const [unlocked, setUnlocked] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [viewSlip, setViewSlip] = useState<{ run: any; line: any } | null>(null);
  const money = (v?: number | null) => (unlocked ? fmtINR(v) : '₹ ••••••');
  const toggle = () => (unlocked ? setUnlocked(false) : setPwOpen(true));
  const runs: any[] = d?.payroll_runs || [];
  const latestRun = runs[0];
  const myLine = latestRun?.lines?.[0];

  const chartData = myLine
    ? [
        { name: 'Basic', value: myLine.basic, color: '#059669' },
        { name: 'HRA', value: myLine.hra, color: '#2563EB' },
        { name: 'Special', value: myLine.special_allowance, color: '#7C3AED' },
        { name: 'Deductions', value: myLine.total_deductions, color: '#EA580C' },
      ]
    : [];

  return (
    <div className="space-y-4 emp-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold">My Pay, Payslips &amp; Tax</h1><p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Encrypted compensation summary — enter your account password to unlock.</p></div>
        <Button size="sm" variant={unlocked ? 'jade' : 'outline'} onClick={toggle}>
          {unlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
          {unlocked ? 'Unlocked · Hide CTC' : 'Unlock Annual CTC & Payslips'}
        </Button>
      </div>

      <BankPfPayrollSetupCard />

      <div className="grid sm:grid-cols-4 gap-3">
        {[
          { l: 'Annual CTC', v: money(me?.base_salary_annual), c: '#0F172A' },
          { l: 'Monthly Gross', v: money(myLine?.monthly_gross), c: '#2563EB' },
          { l: 'Deductions (PF/TDS)', v: money(myLine?.total_deductions), c: '#EA580C' },
          { l: 'Net Take-Home', v: money(myLine?.net_pay), c: '#059669' },
        ].map((k) => (
          <Card key={k.l} className="p-4 emp-lift">
            <div className="flex items-center justify-between text-[10.5px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>
              {k.l}
              <button type="button" onClick={toggle}>{unlocked ? <Eye className="w-3.5 h-3.5 text-emerald-600" /> : <EyeOff className="w-3.5 h-3.5" />}</button>
            </div>
            <div className="text-2xl font-extrabold font-mono-num mt-1" style={{ color: k.c }}>{k.v}</div>
          </Card>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-4 items-stretch">
        <Card className="lg:col-span-5 p-5 flex flex-col justify-between">
          <h3 className="font-extrabold text-sm">Salary Structure</h3>
          {!unlocked ? (
            <div className="h-52 flex flex-col items-center justify-center gap-3 text-center">
              <Lock className="w-9 h-9 opacity-30" />
              <p className="text-xs max-w-xs" style={{ color: 'var(--hs-muted)' }}>Verify your password to view your detailed monthly earnings &amp; deduction breakdown.</p>
              <Button size="sm" variant="jade" onClick={() => setPwOpen(true)}>Verify Password</Button>
            </div>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={76} paddingAngle={4}>
                    {chartData.map((x) => <Cell key={x.name} fill={x.color} />)}
                  </Pie>
                  <Tooltip formatter={(val: any) => fmtINR(Number(val))} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-7 p-0 overflow-hidden">
          <div className="px-5 py-3.5 border-b font-extrabold text-sm" style={{ borderColor: 'var(--hs-border)' }}>My Payslips</div>
          <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
            {runs.length === 0 ? <div className="p-6 text-xs" style={{ color: 'var(--hs-muted)' }}>No payslips generated yet.</div> : runs.map((run) => {
              const ln = run.lines?.[0];
              if (!ln) return null;
              return (
                <div key={run.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-extrabold font-mono-num">{run.month} · <Badge tone={toneOf(run.status)}>{formatLabel(run.status)}</Badge></div>
                    <div className="text-[11px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>Net Pay: <strong>{money(ln.net_pay)}</strong> · Bank •••• {me?.bank_last4}</div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => (unlocked ? setViewSlip({ run, line: ln }) : setPwOpen(true))}>
                    <FileText className="w-3.5 h-3.5" /> {unlocked ? 'View Payslip' : 'Unlock'}
                  </Button>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <UnlockModal open={pwOpen} onClose={() => setPwOpen(false)} onUnlocked={() => setUnlocked(true)} />
      {viewSlip && (
        <Modal title={`Payslip · ${viewSlip.run.month}`} wide onClose={() => setViewSlip(null)}>
          <div className="space-y-4 text-xs">
            <div className="flex justify-between pb-2 border-b" style={{ borderColor: 'var(--hs-border)' }}>
              <div><strong className="text-base">{d?.company_name}</strong><div style={{ color: 'var(--hs-muted)' }}>{viewSlip.line.full_name} · {viewSlip.line.employee_code}</div></div>
              <Badge tone={toneOf(viewSlip.run.status)}>{formatLabel(viewSlip.run.status)}</Badge>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border space-y-1.5" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="font-bold uppercase text-[10px]" style={{ color: 'var(--hs-muted)' }}>Earnings</div>
                <div className="flex justify-between"><span>Basic</span><strong>{fmtINR(viewSlip.line.basic)}</strong></div>
                <div className="flex justify-between"><span>HRA</span><strong>{fmtINR(viewSlip.line.hra)}</strong></div>
                <div className="flex justify-between"><span>Special</span><strong>{fmtINR(viewSlip.line.special_allowance)}</strong></div>
                <div className="flex justify-between pt-1.5 border-t font-extrabold" style={{ borderColor: 'var(--hs-border)' }}><span>Gross</span><span>{fmtINR(viewSlip.line.monthly_gross)}</span></div>
              </div>
              <div className="p-3 rounded-xl border space-y-1.5" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="font-bold uppercase text-[10px]" style={{ color: 'var(--hs-muted)' }}>Deductions</div>
                <div className="flex justify-between"><span>PF</span><strong>{fmtINR(viewSlip.line.pf_deduction)}</strong></div>
                <div className="flex justify-between"><span>TDS</span><strong>{fmtINR(viewSlip.line.tds_deduction)}</strong></div>
                <div className="flex justify-between"><span>Prof. Tax</span><strong>{fmtINR(viewSlip.line.professional_tax)}</strong></div>
                <div className="flex justify-between pt-1.5 border-t font-extrabold text-rose-600" style={{ borderColor: 'var(--hs-border)' }}><span>Total</span><span>{fmtINR(viewSlip.line.total_deductions)}</span></div>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex justify-between items-center"><strong className="text-emerald-900">Net Take-Home</strong><strong className="text-xl font-mono-num text-emerald-800">{fmtINR(viewSlip.line.net_pay)}</strong></div>
            <div className="flex justify-end gap-2 no-print"><Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="w-3.5 h-3.5" /> Print</Button><Button size="sm" variant="jade" onClick={() => setViewSlip(null)}>Done</Button></div>
          </div>
        </Modal>
      )}
    </div>
  );
};

/* ── 5. TIMESHEETS (/timesheets) — PROJECT CODE ASSIGNED BY REPORTING MANAGER ── */
export const MyTimesheetsPage: React.FC = () => {
  const { d, me, refresh } = useEmpHrms();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [prjModal, setPrjModal] = useState(false);

  const myProjects: any[] = d?.my_projects || [];
  const directReports: any[] = d?.direct_reports || [];
  const items: any[] = d?.timesheets || [];

  const [form, setForm] = useState({ project_code: '', task: '', hours: '4' });
  const [prjForm, setPrjForm] = useState({ code: '', name: '', client_or_dept: 'Internal', billable: true });

  const selectedCode = form.project_code || myProjects[0]?.code || '';

  const mut = useMutation({
    mutationFn: () =>
      api.post('/employers/hrms/timesheets', {
        member_id: me?.member_id,
        project_code: selectedCode,
        task: form.task,
        work_date: new Date().toISOString().slice(0, 10),
        hours: Number(form.hours),
      }),
    onSuccess: (r) => { toast(r.message, 'success'); setOpen(false); setForm({ project_code: '', task: '', hours: '4' }); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const addPrjMut = useMutation({
    mutationFn: () =>
      api.post('/employers/hrms/projects', {
        ...prjForm,
        assigned_member_ids: directReports.map((r) => r.member_id),
      }),
    onSuccess: (r) => { toast(r.message, 'success'); setPrjModal(false); setPrjForm({ code: '', name: '', client_or_dept: 'Internal', billable: true }); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  return (
    <div className="space-y-4 emp-fade-up">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-extrabold">Timesheets</h1>
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
            Log hours strictly against Project Codes assigned by your Reporting Manager ({me?.reporting_manager_name || 'Company Owner'}). Total logged: <strong>{d?.summary?.timesheet_hours ?? 0} hrs</strong>
          </p>
        </div>
        <div className="flex gap-2">
          {directReports.length > 0 && (
            <Button size="sm" variant="outline" onClick={() => setPrjModal(true)}>
              <Plus className="w-3.5 h-3.5" /> Issue Project Code
            </Button>
          )}
          <Button size="sm" variant="jade" disabled={myProjects.length === 0} onClick={() => setOpen(true)}>
            <Plus className="w-4 h-4" /> Log Hours
          </Button>
        </div>
      </div>

      {/* Assigned Project Codes Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {myProjects.length === 0 ? (
          <Card className="p-4 text-xs sm:col-span-2 lg:col-span-3" style={{ color: 'var(--hs-muted)' }}>
            No project codes assigned yet. Ask your Reporting Manager (<strong>{me?.reporting_manager_name || 'Manager'}</strong>) to provide &amp; assign a project code before logging time.
          </Card>
        ) : (
          myProjects.map((p) => (
            <Card key={p.id} className="p-4 emp-lift space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-num text-xs font-extrabold px-2 py-0.5 rounded-lg" style={{ backgroundColor: 'var(--hs-indigo-soft)', color: 'var(--hs-indigo)' }}>
                  {p.code}
                </span>
                <Badge tone={p.billable ? 'jade' : 'neutral'}>{p.billable ? 'Billable' : 'Internal'}</Badge>
              </div>
              <div className="font-extrabold text-sm truncate">{p.name}</div>
              <div className="text-[11px] flex justify-between" style={{ color: 'var(--hs-muted)' }}>
                <span>Mgr: <strong>{p.manager_name}</strong></span>
                <span className="font-mono-num font-bold">{p.total_hours_logged ?? 0}h logged</span>
              </div>
            </Card>
          ))
        )}
      </div>

      <TimesheetCalendar
        memberId={me?.member_id}
        myProjects={myProjects}
        timesheets={items}
        onRefresh={refresh}
      />

      {open && (
        <Modal title="Log Work Hours by Project Code" onClose={() => setOpen(false)}>
          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-bold">Project Code (Assigned by Manager)</span>
              <select
                value={selectedCode}
                onChange={(e) => setForm({ ...form, project_code: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border font-bold"
                style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
              >
                {myProjects.map((p) => (
                  <option key={p.id} value={p.code}>{p.code} — {p.name}</option>
                ))}
              </select>
            </label>
            <input value={form.task} onChange={(e) => setForm({ ...form, task: e.target.value })} placeholder="Task description" className="w-full px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <input type="number" step="0.5" min="0.5" max="24" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} placeholder="Hours" className="w-full px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button size="sm" variant="jade" loading={mut.isPending} disabled={!selectedCode || !form.task} onClick={() => mut.mutate()}>Log Hours</Button>
            </div>
          </div>
        </Modal>
      )}

      {prjModal && (
        <Modal title="Issue Project Code to Direct Reports" onClose={() => setPrjModal(false)}>
          <div className="space-y-3 text-xs">
            <input value={prjForm.code} onChange={(e) => setPrjForm({ ...prjForm, code: e.target.value.toUpperCase() })} placeholder="Project Code (e.g. KAL1-AZP-305)" className="w-full px-3 py-2 rounded-xl border font-mono-num" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <input value={prjForm.name} onChange={(e) => setPrjForm({ ...prjForm, name: e.target.value })} placeholder="Project Name" className="w-full px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <input value={prjForm.client_or_dept} onChange={(e) => setPrjForm({ ...prjForm, client_or_dept: e.target.value })} placeholder="Client or Department" className="w-full px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={prjForm.billable} onChange={(e) => setPrjForm({ ...prjForm, billable: e.target.checked })} /> Billable project</label>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setPrjModal(false)}>Cancel</Button>
              <Button size="sm" variant="jade" loading={addPrjMut.isPending} onClick={() => addPrjMut.mutate()}>Issue Code</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

/* ── 6. EXPENSES (/expenses) ── */
export const MyExpensesPage: React.FC = () => {
  const { d, me, refresh } = useEmpHrms();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ category: 'Travel', title: '', amount: '1500', receipt_note: '' });
  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/expenses', { member_id: me?.member_id, ...form, amount: Number(form.amount), expense_date: new Date().toISOString().slice(0, 10) }),
    onSuccess: (r) => { toast(r.message, 'success'); setOpen(false); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  const items: any[] = d?.expenses || [];
  return (
    <div className="space-y-4 emp-fade-up">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div><h1 className="text-2xl font-extrabold">Expenses &amp; Claims</h1><p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Submit reimbursements &amp; track payouts.</p></div>
        <Button size="sm" variant="jade" onClick={() => setOpen(true)}><Plus className="w-4 h-4" /> New Claim</Button>
      </div>
      <Card className="p-0 overflow-hidden">
        <table className="w-full table-fixed text-xs text-left border-collapse">
          <thead><tr className="border-b uppercase text-[10px] font-bold" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}><th className="px-4 py-2.5 w-[20%]">Category</th><th className="px-2 py-2.5 w-[35%]">Description / Invoice</th><th className="px-2 py-2.5 w-[15%] text-right">Amount</th><th className="px-2 py-2.5 w-[15%]">Date</th><th className="px-4 py-2.5 w-[15%] text-center">Status</th></tr></thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
            {items.map((ex) => <tr key={ex.id}><td className="px-4 py-3"><Badge tone="indigo">{ex.category}</Badge></td><td className="px-2 py-3"><div className="font-bold truncate">{ex.title}</div><div className="text-[10px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>{ex.receipt_note}</div></td><td className="px-2 py-3 text-right font-mono-num font-bold">{fmtINR(ex.amount)}</td><td className="px-2 py-3 font-mono-num">{ex.expense_date}</td><td className="px-4 py-3 text-center"><Badge tone={toneOf(ex.status)}>{formatLabel(ex.status)}</Badge></td></tr>)}
          </tbody>
        </table>
      </Card>
      {open && (
        <Modal title="Submit Expense Claim" onClose={() => setOpen(false)}>
          <div className="space-y-3 text-xs">
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 rounded-xl border font-bold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>{['Travel', 'Internet', 'Food', 'Equipment', 'Certification'].map((c) => <option key={c} value={c}>{c}</option>)}</select>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Expense description" className="w-full px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="Amount INR" className="px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
              <input value={form.receipt_note} onChange={(e) => setForm({ ...form, receipt_note: e.target.value })} placeholder="Invoice #" className="px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            </div>
            <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button size="sm" variant="jade" loading={mut.isPending} onClick={() => mut.mutate()}>Submit</Button></div>
          </div>
        </Modal>
      )}
    </div>
  );
};

/* ── 7. OKRs (/okrs) — REPORTING MANAGER APPROVAL REQUIRED ── */
export const MyOkrsPage: React.FC = () => {
  const { d, me, refresh } = useEmpHrms();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ objective: '', key_result: '', progress: '25' });
  const addMut = useMutation({
    mutationFn: () => api.post('/employers/hrms/okrs', { member_id: me?.member_id, quarter: 'Q4 2026', objective: form.objective, key_result: form.key_result, progress: Number(form.progress), rating: 4 }),
    onSuccess: (r) => { toast(r.message, 'success'); setOpen(false); setForm({ objective: '', key_result: '', progress: '25' }); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  const updMut = useMutation({
    mutationFn: ({ id, progress }: { id: string; progress: number }) => api.put(`/employers/hrms/okrs/${id}`, { progress }),
    onSuccess: (r) => { toast(r.message, 'success'); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  const decMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' | 'revision_requested' }) =>
      api.post(`/employers/hrms/okrs/${id}/decision`, { status }),
    onSuccess: (r) => { toast(r.message, 'success'); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  const okrs: any[] = d?.okrs || [];
  const pOkrs: any[] = d?.team_pending_okrs || [];
  return (
    <div className="space-y-4 emp-fade-up">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-extrabold">Goals &amp; OKRs</h1>
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
            New Goals &amp; OKRs require Reporting Manager ({me?.reporting_manager_name || 'Company Owner'}) approval before activation.
          </p>
        </div>
        <Button size="sm" variant="jade" onClick={() => setOpen(true)}><Plus className="w-4 h-4" /> Submit Goal / OKR</Button>
      </div>

      {pOkrs.length > 0 && (
        <Card className="p-0 overflow-hidden border-amber-300">
          <div className="px-5 py-3 border-b bg-amber-50 flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-amber-900">Team Goals Awaiting Your Approval ({pOkrs.length})</h3>
            <Badge tone="saffron">Reporting Manager</Badge>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
            {pOkrs.map((o) => (
              <div key={o.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div><strong>{o.owner_name}</strong> · {o.objective}</div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="jade" onClick={() => decMut.mutate({ id: o.id, status: 'approved' })}>Approve</Button>
                  <Button size="sm" variant="outline" onClick={() => decMut.mutate({ id: o.id, status: 'revision_requested' })}>Revise</Button>
                  <Button size="sm" variant="danger" onClick={() => decMut.mutate({ id: o.id, status: 'rejected' })}>Reject</Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {okrs.map((o) => {
          const appr = o.approval_status || 'approved';
          return (
            <Card key={o.id} className="p-5 space-y-3 emp-lift">
              <div className="flex justify-between gap-2">
                <div className="flex gap-1.5 flex-wrap">
                  <Badge tone="indigo">{o.quarter}</Badge>
                  <Badge tone={appr === 'approved' ? 'jade' : appr === 'rejected' ? 'rose' : 'saffron'}>
                    {appr === 'pending_manager' ? 'Pending Manager' : formatLabel(appr)}
                  </Badge>
                  <Badge tone={toneOf(o.status)}>{formatLabel(o.status)}</Badge>
                </div>
                <div className="flex text-amber-500 shrink-0">{Array.from({ length: o.rating || 0 }).map((_, i) => <Star key={i} className="w-3.5 h-3.5 fill-current" />)}</div>
              </div>
              <div>
                <h3 className="font-extrabold text-sm">{o.objective}</h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>{o.key_result}</p>
                <div className="text-[10.5px] mt-1" style={{ color: 'var(--hs-muted)' }}>
                  Approver: <strong>{o.decided_by || o.reporting_manager_name || 'Company Owner'}</strong>
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs"><span>{o.owner_name}</span><strong className="font-mono-num">{o.progress}%</strong></div>
                <div className="h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}><div className="h-full rounded-full emp-bar-grow" style={{ width: `${o.progress}%`, backgroundColor: o.progress >= 50 ? '#059669' : '#EA580C' }} /></div>
                {appr === 'approved' && (
                  <div className="flex justify-end gap-1.5 pt-1">
                    <Button size="sm" variant="outline" onClick={() => updMut.mutate({ id: o.id, progress: Math.max(0, o.progress - 10) })}>-10%</Button>
                    <Button size="sm" variant="outline" onClick={() => updMut.mutate({ id: o.id, progress: Math.min(100, o.progress + 10) })}>+10%</Button>
                    <Button size="sm" variant="jade" onClick={() => updMut.mutate({ id: o.id, progress: 100 })}>Complete</Button>
                  </div>
                )}
              </div>
            </Card>
          );
        })}
      </div>
      {open && (
        <Modal title="Submit Goal / OKR for Manager Approval" onClose={() => setOpen(false)}>
          <div className="space-y-3 text-xs">
            <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900">
              Sent to <strong>{me?.reporting_manager_name || 'Company Owner'}</strong> for review before becoming active.
            </div>
            <input value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} placeholder="Objective" className="w-full px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <textarea rows={2} value={form.key_result} onChange={(e) => setForm({ ...form, key_result: e.target.value })} placeholder="Key Result" className="w-full px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <input type="number" min={0} max={100} value={form.progress} onChange={(e) => setForm({ ...form, progress: e.target.value })} className="w-full px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button size="sm" variant="jade" loading={addMut.isPending} onClick={() => addMut.mutate()}>Submit for Approval</Button></div>
          </div>
        </Modal>
      )}
    </div>
  );
};

/* ── 8. ASSETS (/assets) ── */
export const MyAssetsPage: React.FC = () => {
  const { d } = useEmpHrms();
  const nav = useNavigate();
  const assets: any[] = d?.assets || [];
  return (
    <div className="space-y-4 emp-fade-up">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div><h1 className="text-2xl font-extrabold">My Assets &amp; IT Inventory</h1><p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Company hardware &amp; equipment registered in IT inventory.</p></div>
        <Button size="sm" variant="outline" onClick={() => nav('/helpdesk')}><HelpCircle className="w-3.5 h-3.5" /> Report Asset Issue</Button>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {assets.map((a) => (
          <Card key={a.id} className="p-5 space-y-2.5 emp-lift">
            <div className="flex items-center justify-between"><span className="font-mono-num text-xs font-extrabold">{a.asset_tag}</span><Badge tone={toneOf(a.status)}>{formatLabel(a.status)}</Badge></div>
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl flex items-center justify-center bg-teal-50 text-teal-700"><Laptop className="w-5 h-5" /></span>
              <div className="min-w-0"><div className="font-extrabold text-sm truncate">{a.name}</div><div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{a.category} · {a.condition}</div></div>
            </div>
            <div className="pt-2 border-t text-[11px] flex justify-between" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
              <span>SN: {a.serial_number}</span><span>{a.assigned_to_name}</span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

/* ── 9. HELPDESK (/helpdesk) ── */
export const MyHelpdeskPage: React.FC = () => {
  const { d, me, refresh } = useEmpHrms();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ category: 'IT Support', subject: '', priority: 'medium' });
  const mut = useMutation({
    mutationFn: () => api.post('/employers/hrms/tickets', { member_id: me?.member_id, ...form }),
    onSuccess: (r) => { toast(r.message, 'success'); setOpen(false); setForm({ ...form, subject: '' }); refresh(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  const items: any[] = d?.tickets || [];
  return (
    <div className="space-y-4 emp-fade-up">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div><h1 className="text-2xl font-extrabold">Helpdesk &amp; Requests</h1><p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Raise Payroll, IT Support, Leave Correction, or Letter requests.</p></div>
        <Button size="sm" variant="jade" onClick={() => setOpen(true)}><Plus className="w-4 h-4" /> Raise Ticket</Button>
      </div>
      <Card className="p-0 overflow-hidden">
        <table className="w-full table-fixed text-xs text-left border-collapse">
          <thead><tr className="border-b uppercase text-[10px] font-bold" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}><th className="px-4 py-2.5 w-[16%]">Ticket #</th><th className="px-2 py-2.5 w-[18%]">Category</th><th className="px-2 py-2.5 w-[36%]">Subject</th><th className="px-2 py-2.5 w-[14%] text-center">Priority</th><th className="px-4 py-2.5 w-[16%] text-center">Status</th></tr></thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
            {items.map((t) => <tr key={t.id}><td className="px-4 py-3 font-mono-num font-bold">{t.ticket_no}</td><td className="px-2 py-3"><Badge tone="indigo">{t.category}</Badge></td><td className="px-2 py-3 truncate">{t.subject}</td><td className="px-2 py-3 text-center"><Badge tone={toneOf(t.priority)}>{formatLabel(t.priority)}</Badge></td><td className="px-4 py-3 text-center"><Badge tone={toneOf(t.status)}>{formatLabel(t.status)}</Badge></td></tr>)}
          </tbody>
        </table>
      </Card>
      {open && (
        <Modal title="Raise HR / IT Ticket" onClose={() => setOpen(false)}>
          <div className="space-y-3 text-xs">
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 rounded-xl border font-bold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>{['IT Support', 'Payroll Query', 'Leave Correction', 'Letter Request', 'Asset Issue'].map((c) => <option key={c} value={c}>{c}</option>)}</select>
            <textarea rows={3} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Describe your request…" className="w-full px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="w-full px-3 py-2 rounded-xl border font-bold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select>
            <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button size="sm" variant="jade" loading={mut.isPending} onClick={() => mut.mutate()}>Submit Ticket</Button></div>
          </div>
        </Modal>
      )}
    </div>
  );
};

/* ── 10. POLICIES & HOLIDAYS (/policies) ── */
export const MyPoliciesPage: React.FC = () => {
  const { d } = useEmpHrms();
  const [sq, setSq] = useState('');
  const policies: any[] = (d?.policies || []).filter((p: any) => !sq || `${p.title} ${p.category} ${p.summary}`.toLowerCase().includes(sq.toLowerCase()));
  const holidays: any[] = d?.holidays || [];
  return (
    <div className="space-y-4 emp-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold">Policies &amp; Holiday Calendar</h1>
        <div className="relative"><Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" /><input value={sq} onChange={(e) => setSq(e.target.value)} placeholder="Search policies…" className="pl-8 pr-3 py-1.5 rounded-xl border text-xs" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }} /></div>
      </div>
      <div className="grid lg:grid-cols-12 gap-4 items-start">
        <Card className="lg:col-span-7 p-5 space-y-2.5">{policies.map((p) => <div key={p.id} className="p-3.5 rounded-xl border space-y-1" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}><div className="flex items-center gap-2"><strong className="text-xs">{p.title}</strong><Badge tone="indigo">{p.category}</Badge></div><p className="text-[11.5px]" style={{ color: 'var(--hs-muted)' }}>{p.summary}</p></div>)}</Card>
        <Card className="lg:col-span-5 p-5 space-y-2"><h3 className="font-extrabold text-sm">2026 Holiday Calendar</h3><div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>{holidays.map((h) => <div key={h.id} className="py-2.5 flex justify-between text-xs"><div><strong>{h.name}</strong><div className="text-[10.5px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>{h.date}</div></div><Badge tone="neutral">{h.type}</Badge></div>)}</div></Card>
      </div>
    </div>
  );
};

/* ── 11. MY PROFILE (/profile) ── */
export const MyProfilePage: React.FC = () => {
  const { user } = useAuth();
  const { d, me } = useEmpHrms();
  const [unlocked, setUnlocked] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  return (
    <div className="space-y-4 emp-fade-up">
      <Card className="p-0 overflow-hidden">
        <div className="h-24 emp-hero-mesh" />
        <div className="px-6 pb-5 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="-mt-12 w-20 h-20 rounded-2xl border-4 border-white shadow-lg bg-white overflow-hidden flex items-center justify-center">
              <CompanyLogo name={me?.full_name || user?.full_name || 'EMP'} logoUrl={user?.company?.logo_url} color="#0F766E" size={72} />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold">{me?.full_name || user?.full_name}</h1>
              <div className="text-xs flex items-center gap-2 flex-wrap" style={{ color: 'var(--hs-muted)' }}>
                <strong style={{ color: 'var(--hs-ink)' }}>{me?.title}</strong> · {me?.department_name} · <MapPin className="w-3 h-3 inline" /> {me?.work_location}
              </div>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="w-3.5 h-3.5" /> Print ID Snapshot</Button>
        </div>
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card className="p-5 space-y-2.5 text-xs">
          <h3 className="font-extrabold text-sm">Employment Details</h3>
          {[
            ['Employee Code', me?.employee_code],
            ['Company', d?.company_name],
            ['Work Email', me?.email],
            ['Reporting Manager', me?.reporting_manager_name ? `${me.reporting_manager_name} (${me.reporting_manager_title || 'Manager'})` : 'Top of Organization'],
            ['Employment Type', me?.employment_type],
            ['Date of Joining', me?.date_of_joining],
            ['Shift Timing', me?.shift],
            ['Status', me?.probation_status],
          ].map(([k, v]) => (
            <div key={String(k)} className="flex justify-between py-1.5 border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
              <span style={{ color: 'var(--hs-muted)' }}>{k}</span><strong className="font-mono-num">{v || '—'}</strong>
            </div>
          ))}
        </Card>
        <Card className="p-5 space-y-2.5 text-xs">
          <h3 className="font-extrabold text-sm">KYC &amp; Compensation</h3>
          {[
            ['PAN (Masked)', me?.pan_masked],
            ['Bank Account', `•••• ${me?.bank_last4 || '0000'}`],
            ['Emergency Contact', me?.emergency_contact || 'Not set'],
          ].map(([k, v]) => (
            <div key={String(k)} className="flex justify-between py-1.5 border-b" style={{ borderColor: 'var(--hs-border)' }}>
              <span style={{ color: 'var(--hs-muted)' }}>{k}</span><strong className="font-mono-num">{v}</strong>
            </div>
          ))}
          <div className="flex items-center justify-between pt-2">
            <span style={{ color: 'var(--hs-muted)' }}>Annual CTC (Password Protected)</span>
            <button type="button" onClick={() => (unlocked ? setUnlocked(false) : setPwOpen(true))} className="inline-flex items-center gap-1.5 font-mono-num font-extrabold text-sm">
              {unlocked ? fmtINR(me?.base_salary_annual) : '₹ ••••••'}
              {unlocked ? <Eye className="w-4 h-4 text-emerald-600" /> : <EyeOff className="w-4 h-4" />}
            </button>
          </div>
        </Card>
      </div>
      <UnlockModal open={pwOpen} onClose={() => setPwOpen(false)} onUnlocked={() => setUnlocked(true)} />
    </div>
  );
};
