import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban, Briefcase, Building2, Check, CheckCircle2, Circle, Clock, Copy, CreditCard,
  ExternalLink, Eye, EyeOff, FileText, Globe, KeyRound, Lock, Mail, MapPin, Phone, ScrollText,
  ShieldCheck, SlidersHorizontal, UserCheck, Users, X,
} from 'lucide-react';
import {
  api, Badge, Button, Card, CompanyLogo, ProgressBar, formatLabel, statusTone, useAuth, useToast,
} from '@hiresphere/shared-ui';
import { MasterAuthModal } from './MasterAuthModal';
import { AdminCompanyCredentialsModal } from './AdminCompanyCredentialsModal';
import { AdminCompanyPortalTabsPanel } from './AdminCompanyPortalTabsPanel';

type DetailTab = 'overview' | 'portal_tabs' | 'dept_access' | 'hrms' | 'credentials' | 'compliance' | 'team' | 'billing' | 'hiring';

const fmtDate = (iso?: string | null) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

export const AdminCompanyDetailModal: React.FC<{
  companyId: string | null;
  initialTab?: DetailTab;
  onClose: () => void;
}> = ({ companyId, initialTab, onClose }) => {
  const [tab, setTab] = useState<DetailTab>(initialTab || 'overview');
  useEffect(() => {
    if (companyId) setTab(initialTab || 'overview');
  }, [companyId, initialTab]);
  const [masterGate, setMasterGate] = useState<{ label: string; run: () => void } | null>(null);
  const [credsOpen, setCredsOpen] = useState(false);
  const [hrmsCompUnlocked, setHrmsCompUnlocked] = useState(false);
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const isMaster = !!user?.roles?.includes('master_super_admin');

  const requireMaster = (label: string, run: () => void) => {
    if (!isMaster) {
      toast('MASTER Super Admin credentials are required for this action.', 'error');
      return;
    }
    setMasterGate({ label, run });
  };

  const detailQ = useQuery({
    queryKey: ['adm-company-detail', companyId],
    queryFn: () => api.get(`/admin/employers/${companyId}`),
    enabled: !!companyId,
  });

  const verifyMut = useMutation({
    mutationFn: (decision: 'verified' | 'rejected') =>
      api.post(`/admin/employers/${companyId}/verify`, {
        decision,
        reason: decision === 'verified' ? 'Approved after Master Admin onboarding review' : 'Rejected: incomplete onboarding details',
      }),
    onSuccess: (r) => {
      toast(r.message, 'success');
      qc.invalidateQueries({ queryKey: ['adm-company-detail', companyId] });
      qc.invalidateQueries({ queryKey: ['adm-employers'] });
      qc.invalidateQueries({ queryKey: ['adm-dash'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const suspendMut = useMutation({
    mutationFn: (suspended: boolean) =>
      api.patch(`/admin/employers/${companyId}/suspend`, {
        suspended,
        reason: suspended ? 'Suspended by Master Super Admin' : 'Reactivated by Master Super Admin',
      }),
    onSuccess: (r) => {
      toast(r.message, 'success');
      qc.invalidateQueries({ queryKey: ['adm-company-detail', companyId] });
      qc.invalidateQueries({ queryKey: ['adm-employers'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  if (!companyId) return null;

  const data = detailQ.data?.data;
  const c = data?.company;
  const ob = data?.onboarding;
  const owner = data?.owner;
  const stats = data?.stats;

  const tabs: { id: DetailTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'overview', label: 'Overview & Onboarding', icon: <Building2 className="w-3.5 h-3.5" /> },
    { id: 'portal_tabs', label: 'Portal Tabs', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
    { id: 'dept_access', label: 'Dept Teams & Access', icon: <ShieldCheck className="w-3.5 h-3.5" />, count: (data?.department_access?.departments || []).length },
    { id: 'hrms', label: 'HRMS & Employees', icon: <UserCheck className="w-3.5 h-3.5" />, count: (data?.hrms?.employees || []).length },
    { id: 'credentials', label: 'Login Credentials', icon: <KeyRound className="w-3.5 h-3.5" />, count: (data?.members || []).length },
    { id: 'compliance', label: 'Compliance & Docs', icon: <FileText className="w-3.5 h-3.5" />, count: (data?.documents || []).length },
    { id: 'team', label: 'Team & Org', icon: <Users className="w-3.5 h-3.5" />, count: (data?.members || []).length },
    { id: 'billing', label: 'Licenses & Billing', icon: <CreditCard className="w-3.5 h-3.5" />, count: (data?.licenses || []).length },
    { id: 'hiring', label: 'Hiring & Audit', icon: <Briefcase className="w-3.5 h-3.5" />, count: stats?.total_jobs },
  ];

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="p-5 border-b space-y-4 shrink-0"
          style={{ background: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
        >
          {detailQ.isLoading || !c ? (
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold" style={{ color: 'var(--hs-muted)' }}>
                Loading complete company &amp; onboarding details...
              </div>
              <button onClick={onClose} className="p-2 rounded-xl border" style={{ borderColor: 'var(--hs-border)' }}>
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  <CompanyLogo name={c.name} logoUrl={c.logo_url} color={c.brand_color} size={58} />
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-xl font-extrabold truncate">{c.name}</h2>
                      {c.company_code && <Badge tone="saffron">{c.company_code}</Badge>}
                      <Badge tone={statusTone(c.verification_status)} dot>{formatLabel(c.verification_status)}</Badge>
                      {c.is_enterprise && <Badge tone="orchid">Enterprise</Badge>}
                      {c.is_suspended && <Badge tone="rose">Suspended</Badge>}
                    </div>
                    <div className="text-xs flex items-center gap-2 flex-wrap" style={{ color: 'var(--hs-muted)' }}>
                      <span>{c.industry || 'General'}</span>
                      <span>·</span>
                      <span>{c.company_size || 'Size unset'} employees</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" /> {c.city || '—'}, {c.country}</span>
                      <span>·</span>
                      <Badge tone="indigo">{ob?.source || 'Registered'}</Badge>
                    </div>
                    {c.tagline && <p className="text-xs italic pt-0.5" style={{ color: 'var(--hs-muted)' }}>{c.tagline}</p>}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <Button size="sm" variant="jade" disabled={!isMaster} loading={verifyMut.isPending} onClick={() => requireMaster(`Verify ${c.name}`, () => verifyMut.mutate('verified'))}>
                    <Check className="w-3.5 h-3.5" /> Verify
                  </Button>
                  <Button size="sm" variant="danger" disabled={!isMaster} loading={verifyMut.isPending} onClick={() => requireMaster(`Reject ${c.name}`, () => verifyMut.mutate('rejected'))}>
                    <X className="w-3.5 h-3.5" /> Reject
                  </Button>
                  <Button size="sm" variant="outline" disabled={!isMaster} loading={suspendMut.isPending} onClick={() => requireMaster(`${c.is_suspended ? 'Reactivate' : 'Suspend'} ${c.name}`, () => suspendMut.mutate(!c.is_suspended))}>
                    <Ban className="w-3.5 h-3.5" /> {c.is_suspended ? 'Reactivate' : 'Suspend'}
                  </Button>
                  <button
                    onClick={onClose}
                    className="p-2 rounded-xl border hover:opacity-80"
                    style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                    title="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Onboarding Readiness Progress Strip */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                <div className="flex-1 space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold">
                    <span>Onboarding Readiness Checklist</span>
                    <span className="font-mono-num" style={{ color: ob.completion_pct >= 80 ? 'var(--hs-jade)' : 'var(--hs-saffron)' }}>
                      {ob.completed_count}/{ob.total_count} complete ({ob.completion_pct}%)
                    </span>
                  </div>
                  <ProgressBar value={ob.completion_pct} color={ob.completion_pct >= 80 ? 'var(--hs-jade)' : 'var(--hs-saffron)'} />
                </div>
                <div className="text-[11px] shrink-0" style={{ color: 'var(--hs-muted)' }}>
                  Registered: <strong style={{ color: 'var(--hs-ink)' }}>{fmtDate(ob.registered_at)}</strong>
                </div>
              </div>

              {/* Navigation Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
                {tabs.map((t) => {
                  const active = tab === t.id;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setTab(t.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition"
                      style={
                        active
                          ? { backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)' }
                          : { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-muted)' }
                      }
                    >
                      {t.icon} {t.label}
                      {t.count !== undefined && <span className="opacity-75 font-mono-num">({t.count})</span>}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {detailQ.isError && (
            <div className="p-4 rounded-xl text-xs text-rose-600 bg-rose-50 border border-rose-200">
              Failed to load company details.
            </div>
          )}

          {data && tab === 'dept_access' && (() => {
            const da = data.department_access;
            const depts: any[] = da?.departments || [];
            const sm = da?.summary || {};
            const rl = da?.role_licenses || {};
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {[
                    { label: 'Departments', val: sm.total_departments ?? 0, color: '#2563EB' },
                    { label: 'Subteams', val: sm.total_subteams ?? 0, color: '#7C3AED' },
                    { label: 'IT Team', val: sm.it_members ?? 0, color: '#0891B2' },
                    { label: 'HR Team', val: sm.hr_members ?? 0, color: '#059669' },
                    { label: 'Active Logins', val: `${sm.active_accounts ?? 0}/${sm.total_accounts ?? 0}`, color: '#EA580C' },
                  ].map((k) => (
                    <div key={k.label} className="rounded-xl border p-3 text-center" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                      <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{k.label}</div>
                      <div className="text-lg font-extrabold font-mono-num" style={{ color: k.color }}>{k.val}</div>
                    </div>
                  ))}
                </div>

                {data.enterprise_hierarchy && (
                  <Card className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                    <span className="font-bold inline-flex items-center gap-1.5"><Globe className="w-3.5 h-3.5 text-blue-600" /> Global Enterprise Hierarchy:</span>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone="indigo">{data.enterprise_hierarchy.summary?.subsidiaries_count ?? 0} Subsidiaries</Badge>
                      <Badge tone="indigo">{data.enterprise_hierarchy.summary?.hubs_count ?? 0} City Hubs</Badge>
                      <Badge tone="orchid">{data.enterprise_hierarchy.summary?.business_units_count ?? 0} Business Units</Badge>
                      <Badge tone="jade">{data.enterprise_hierarchy.summary?.departments_count ?? 0} Depts</Badge>
                      <Badge tone="saffron">{data.enterprise_hierarchy.summary?.reporting_levels_count ?? 0} Reporting Tiers</Badge>
                    </div>
                  </Card>
                )}

                {rl.ta_director && rl.recruiter && (
                  <Card className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                    <span className="font-bold">Licensed HR Seat Utilization ({da?.plan_name || 'Plan'}):</span>
                    <div className="flex flex-wrap gap-2">
                      <Badge tone="indigo">HS-OWN: {rl.company_owner?.used_seats ?? 0}/{rl.company_owner?.licensed_seats === -1 ? '∞' : rl.company_owner?.licensed_seats ?? 0}</Badge>
                      <Badge tone="saffron">HS-TAD: {rl.ta_director?.used_seats ?? 0}/{rl.ta_director?.licensed_seats === -1 ? '∞' : rl.ta_director?.licensed_seats ?? 0}</Badge>
                      <Badge tone="jade">HS-REC: {rl.recruiter?.used_seats ?? 0}/{rl.recruiter?.licensed_seats === -1 ? '∞' : rl.recruiter?.licensed_seats ?? 0}</Badge>
                    </div>
                  </Card>
                )}

                <div className="space-y-3">
                  {depts.map((dept: any) => (
                    <Card key={dept.id} className="p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: dept.color || '#2563EB' }} />
                          <h4 className="font-extrabold text-sm">{dept.name}</h4>
                          <Badge tone="neutral">{dept.code}</Badge>
                          {dept.kind === 'it' && <Badge tone="indigo">IT Team</Badge>}
                          {dept.kind === 'hr' && <Badge tone="jade">HR Team · Licensed</Badge>}
                        </div>
                        <span className="text-[11px] font-semibold" style={{ color: 'var(--hs-muted)' }}>
                          {dept.subteams_count} subteam(s) · {dept.members_count} account(s)
                        </span>
                      </div>

                      <div className="space-y-2">
                        {(dept.subteams || []).map((st: any) => (
                          <div key={st.id} className="rounded-xl border p-3 space-y-2" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-wrap text-xs">
                                <span className="font-extrabold">{st.name}</span>
                                <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-white border" style={{ borderColor: 'var(--hs-border)' }}>{st.code}</span>
                                {st.is_licensed_ta && <Badge tone="saffron">Licensed TA</Badge>}
                              </div>
                              <span className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{st.members_count} member(s)</span>
                            </div>

                            {(st.members || []).length === 0 ? (
                              <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>No logins/employees assigned to this subteam yet.</div>
                            ) : (
                              <div className="space-y-1.5">
                                {st.members.map((m: any) => (
                                  <div key={m.member_id} className="rounded-lg bg-white border px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs" style={{ borderColor: 'var(--hs-border)' }}>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <strong className="truncate">{m.full_name}</strong>
                                        <span style={{ color: 'var(--hs-muted)' }}>({m.email})</span>
                                        <Badge tone={m.is_active ? 'jade' : 'rose'}>{m.is_active ? 'Active' : 'Disabled'}</Badge>
                                        {m.license_key && <Badge tone="saffron">{m.license_key}</Badge>}
                                        {m.is_department_login && <Badge tone="indigo">Dept Login</Badge>}
                                      </div>
                                      <div className="flex flex-wrap gap-1 mt-1">
                                        <span className="text-[10px] font-bold mr-1" style={{ color: 'var(--hs-ink)' }}>{m.role_label} ·</span>
                                        {(m.security_permissions || []).slice(0, 6).map((pc: string) => (
                                          <span key={pc} className="font-mono-num text-[9.5px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">{pc}</span>
                                        ))}
                                        {(m.security_permissions || []).length > 6 && (
                                          <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-slate-100">+{m.security_permissions.length - 6}</span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="text-[10px] shrink-0 text-right" style={{ color: 'var(--hs-muted)' }}>
                                      <div>Last login: {fmtDate(m.last_login_at)}</div>
                                      <div>{m.permissions_count} perms</div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            );
          })()}

          {data && tab === 'hrms' && (() => {
            const hrms = data.hrms;
            const hs = hrms?.summary || {};
            const emps: any[] = hrms?.employees || [];
            const leaves: any[] = hrms?.leaves || [];
            const runs: any[] = hrms?.payroll_runs || [];
            const pols: any[] = hrms?.policies || [];
            const hols: any[] = hrms?.holidays || [];
            const fmtINR = (n?: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(n || 0));
            const maskMoney = (n?: number) => (hrmsCompUnlocked ? fmtINR(n) : '₹ ••••••');
            const toggleAdminCtc = () => {
              if (hrmsCompUnlocked) {
                setHrmsCompUnlocked(false);
              } else {
                requireMaster(`Reveal Annual CTC & Payroll for ${c.name}`, () => setHrmsCompUnlocked(true));
              }
            };
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {[
                    { label: 'Employees', val: `${hs.active_employees ?? 0}/${hs.total_employees ?? 0}`, color: '#2563EB' },
                    { label: 'Present Today', val: `${hs.present_today ?? 0} (${hs.wfh_today ?? 0} WFH)`, color: '#059669' },
                    { label: 'Pending Leaves', val: hs.pending_leaves ?? 0, color: '#EA580C' },
                    { label: 'Monthly Payroll', val: maskMoney(hs.total_monthly_payroll), color: '#7C3AED', isMoney: true },
                    { label: 'Assets / OKRs', val: `${hs.assigned_assets ?? 0} / ${hs.avg_okr_progress ?? 0}%`, color: '#0891B2' },
                  ].map((k: any) => (
                    <div key={k.label} className="rounded-xl border p-3 text-center" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                      <div className="text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1" style={{ color: 'var(--hs-muted)' }}>
                        {k.label}
                        {k.isMoney && (
                          <button type="button" onClick={toggleAdminCtc}>{hrmsCompUnlocked ? <Eye className="w-3 h-3 text-emerald-600" /> : <EyeOff className="w-3 h-3" />}</button>
                        )}
                      </div>
                      <div className="text-sm sm:text-base font-extrabold font-mono-num truncate mt-0.5" style={{ color: k.color }}>{k.val}</div>
                    </div>
                  ))}
                </div>

                {/* Employee HRMS Table */}
                <Card className="p-0 overflow-hidden">
                  <div className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--hs-border)' }}>
                    <h4 className="font-extrabold text-sm">Employee HRMS Records ({emps.length})</h4>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--hs-muted)' }}>CTC Pool: {maskMoney(hs.total_annual_ctc)}</span>
                      <Button size="sm" variant={hrmsCompUnlocked ? 'jade' : 'outline'} onClick={toggleAdminCtc}>
                        {hrmsCompUnlocked ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        {hrmsCompUnlocked ? 'Hide CTC' : 'Unlock CTC'}
                      </Button>
                    </div>
                  </div>
                  <table className="w-full table-fixed text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b uppercase text-[10px] font-bold" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                        <th className="px-3 py-2 w-[12%]">Emp ID</th>
                        <th className="px-2 py-2 w-[25%]">Employee</th>
                        <th className="px-2 py-2 w-[16%]">Department</th>
                        <th className="px-2 py-2 w-[14%]">Type / Joined</th>
                        <th className="px-2 py-2 w-[17%] text-right">
                          <button type="button" onClick={toggleAdminCtc} className="inline-flex items-center gap-1 uppercase font-bold">
                            Annual CTC {hrmsCompUnlocked ? <Eye className="w-3 h-3 text-emerald-600" /> : <EyeOff className="w-3 h-3" />}
                          </button>
                        </th>
                        <th className="px-3 py-2 w-[16%] text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                      {emps.map((e: any) => (
                        <tr key={e.member_id}>
                          <td className="px-3 py-2.5 font-mono-num font-bold">{e.employee_code}</td>
                          <td className="px-2 py-2.5 min-w-0">
                            <div className="font-bold truncate">{e.full_name}</div>
                            <div className="text-[10px] truncate" style={{ color: 'var(--hs-muted)' }}>
                              {e.title}{e.reporting_manager_name ? ` · Reports to: ${e.reporting_manager_name}` : ' · Top of Org'}
                            </div>
                          </td>
                          <td className="px-2 py-2.5 truncate">{e.department_name}</td>
                          <td className="px-2 py-2.5">
                            <div className="truncate">{e.employment_type}</div>
                            <div className="text-[10px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>{e.date_of_joining}</div>
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono-num font-bold">
                            <button type="button" onClick={toggleAdminCtc} className="inline-flex items-center gap-1">
                              <span>{maskMoney(e.base_salary_annual)}</span>
                              {!hrmsCompUnlocked && <EyeOff className="w-3 h-3 opacity-60" />}
                            </button>
                          </td>
                          <td className="px-3 py-2.5 text-center"><Badge tone={e.is_active ? 'jade' : 'rose'}>{e.probation_status}</Badge></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Card>

                {/* Keka Summary Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <Card className="p-3 text-center"><div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Expenses Pending</div><div className="font-mono-num font-extrabold text-sm">{hs.pending_expenses ?? 0} ({fmtINR(hs.pending_expenses_amount)})</div></Card>
                  <Card className="p-3 text-center"><div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Timesheet Hours</div><div className="font-mono-num font-extrabold text-sm">{hs.timesheet_hours ?? 0} hrs</div></Card>
                  <Card className="p-3 text-center"><div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Open HR/IT Tickets</div><div className="font-mono-num font-extrabold text-sm">{hs.open_tickets ?? 0}</div></Card>
                  <Card className="p-3 text-center"><div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>OKRs / Goals</div><div className="font-mono-num font-extrabold text-sm">{hs.total_okrs ?? 0} ({hs.avg_okr_progress ?? 0}%)</div></Card>
                </div>

                {/* Leave Requests + Payroll Summary */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <Card className="p-4 space-y-2.5">
                    <h4 className="font-extrabold text-sm">Recent Leave Requests ({leaves.length})</h4>
                    {leaves.length === 0 ? (
                      <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>No leave requests recorded.</div>
                    ) : (
                      <div className="space-y-2">
                        {leaves.slice(0, 5).map((lv: any) => (
                          <div key={lv.id} className="p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                            <div className="min-w-0">
                              <div className="font-bold truncate">{lv.full_name} · {formatLabel(lv.leave_type)}</div>
                              <div className="text-[10.5px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>{lv.start_date} → {lv.end_date} ({lv.days}d)</div>
                            </div>
                            <Badge tone={lv.status === 'approved' ? 'jade' : lv.status === 'rejected' ? 'rose' : 'saffron'}>{formatLabel(lv.status)}</Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>

                  <Card className="p-4 space-y-2.5">
                    <h4 className="font-extrabold text-sm">Payroll Runs ({runs.length})</h4>
                    {runs.length === 0 ? (
                      <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>No payroll runs generated yet.</div>
                    ) : (
                      <div className="space-y-2">
                        {runs.slice(0, 4).map((r: any) => (
                          <div key={r.id} className="p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                            <div>
                              <div className="font-extrabold font-mono-num">{r.month} · {r.employee_count} emp</div>
                              <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>Net: <strong>{maskMoney(r.total_net)}</strong> · Deductions: {maskMoney(r.total_deductions)}</div>
                            </div>
                            <Badge tone={r.status === 'paid' ? 'jade' : r.status === 'processed' ? 'indigo' : 'saffron'}>{formatLabel(r.status)}</Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </div>

                {/* Policies & Holidays */}
                <div className="grid sm:grid-cols-2 gap-4 text-xs">
                  <Card className="p-4 space-y-2">
                    <h4 className="font-extrabold text-sm">Active HR Policies ({pols.length})</h4>
                    {pols.map((p: any) => (
                      <div key={p.id} className="flex items-center justify-between gap-2 py-1 border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                        <span className="font-semibold truncate">{p.title}</span>
                        <Badge tone="indigo">{p.category}</Badge>
                      </div>
                    ))}
                  </Card>
                  <Card className="p-4 space-y-2">
                    <h4 className="font-extrabold text-sm">Holiday Calendar ({hols.length})</h4>
                    {hols.slice(0, 6).map((h: any) => (
                      <div key={h.id} className="flex items-center justify-between gap-2 py-1 border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                        <span className="font-semibold truncate">{h.name}</span>
                        <span className="font-mono-num text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{h.date}</span>
                      </div>
                    ))}
                  </Card>
                </div>
              </div>
            );
          })()}

          {data && tab === 'credentials' && (() => {
            const loginUrl = data.employer_login_url || 'http://127.0.0.1:5194/login';
            const members: any[] = data.members || [];
            const copy = (text: string, msg: string) =>
              navigator.clipboard?.writeText(text).then(() => toast(msg, 'success'), () => toast(text, 'info'));
            return (
              <div className="space-y-4">
                <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                  <div className="space-y-1 min-w-0">
                    <div className="text-[10.5px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-saffron)' }}>
                      Employer ATS Login Portal
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <code className="font-mono-num text-sm font-extrabold" style={{ color: 'var(--hs-ink)' }}>{loginUrl}</code>
                      <button type="button" onClick={() => copy(loginUrl, 'Employer login URL copied!')} className="p-1 rounded hover:bg-black/5">
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <a href={loginUrl} target="_blank" rel="noreferrer" className="text-[11px] font-bold hover:underline inline-flex items-center gap-1" style={{ color: 'var(--hs-saffron)' }}>
                        Open Portal <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                      {members.length} login account(s) registered under <strong>{c.name}</strong> ({c.company_code || '—'}).
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="saffron"
                    disabled={!isMaster}
                    onClick={() => requireMaster(`Manage Passwords & Sessions for ${c.name}`, () => setCredsOpen(true))}
                  >
                    <Lock className="w-3.5 h-3.5" /> Manage Passwords &amp; Sessions
                  </Button>
                </Card>

                <Card className="p-0 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b uppercase text-[10.5px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)', backgroundColor: 'var(--hs-surface-alt)' }}>
                          <th className="p-3.5">Account / Name</th>
                          <th className="p-3.5">Login Email</th>
                          <th className="p-3.5">Role &amp; License</th>
                          <th className="p-3.5 text-center">Sessions</th>
                          <th className="p-3.5">Last Login</th>
                          <th className="p-3.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                        {members.map((m: any) => (
                          <tr key={m.id} className="hover:bg-black/[0.02]">
                            <td className="p-3.5">
                              <div className="font-bold">{m.full_name}</div>
                              <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{m.title || '—'}</div>
                            </td>
                            <td className="p-3.5">
                              <div className="inline-flex items-center gap-1.5 font-mono-num font-semibold">
                                <span>{m.email}</span>
                                <button type="button" onClick={() => copy(m.email, 'Email copied!')} className="opacity-60 hover:opacity-100">
                                  <Copy className="w-3 h-3" />
                                </button>
                              </div>
                            </td>
                            <td className="p-3.5 space-y-1">
                              <Badge tone={m.role_code === 'employer_owner' ? 'saffron' : 'indigo'}>{formatLabel(m.role_code)}</Badge>
                              {m.license_key && (
                                <div className="font-mono-num text-[10px] font-bold" style={{ color: 'var(--hs-jade)' }}>{m.license_key}</div>
                              )}
                            </td>
                            <td className="p-3.5 text-center font-mono-num font-bold">{m.active_sessions ?? 0}</td>
                            <td className="p-3.5 font-mono-num text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                              {m.last_login_at ? fmtDate(m.last_login_at) : 'Never'}
                            </td>
                            <td className="p-3.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {m.mfa_enabled && <Badge tone="orchid">MFA</Badge>}
                                <Badge tone={m.is_suspended ? 'rose' : 'jade'} dot>{m.is_suspended ? 'Suspended' : 'Active'}</Badge>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>

                <div className="text-[11px] flex items-center gap-2 px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                  <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--hs-jade)' }} />
                  <span>Passwords are stored as one-way bcrypt hashes. Click <strong>Manage Passwords &amp; Sessions</strong> to generate/view a temporary password, set a custom password, resend a 24h reset link, or force-logout active sessions.</span>
                </div>
              </div>
            );
          })()}

          {data && tab === 'overview' && (
            <div className="grid lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 space-y-4">
                <Card className="p-4 space-y-3">
                  <h3 className="font-bold text-sm">Company Profile &amp; Contact</h3>
                  <div className="grid sm:grid-cols-2 gap-3 text-xs">
                    <InfoField label="Legal / Display Name" value={c.name} />
                    <InfoField label="Workspace Slug" value={c.slug} mono />
                    <InfoField label="Corporate Email" value={c.email} icon={<Mail className="w-3 h-3" />} />
                    <InfoField label="Phone" value={c.phone} icon={<Phone className="w-3 h-3" />} />
                    <InfoField label="Founded Year" value={c.founded_year ? String(c.founded_year) : null} />
                    <InfoField label="Company Size" value={c.company_size} />
                    <InfoField label="HQ Address" value={c.address || `${c.city || ''}, ${c.country || ''}`} />
                    <div>
                      <div className="text-[10.5px] font-semibold uppercase tracking-wider mb-0.5" style={{ color: 'var(--hs-muted)' }}>Website</div>
                      {c.website ? (
                        <a href={c.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold hover:underline" style={{ color: 'var(--hs-saffron)' }}>
                          <Globe className="w-3 h-3" /> {c.website} <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : <span className="text-xs opacity-60">—</span>}
                    </div>
                  </div>
                  {c.description && (
                    <div className="pt-2 border-t space-y-1" style={{ borderColor: 'var(--hs-border)' }}>
                      <div className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>About Company</div>
                      <p className="text-xs leading-relaxed whitespace-pre-line">{c.description}</p>
                    </div>
                  )}
                  {c.culture && (
                    <div className="space-y-1">
                      <div className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Culture &amp; Values</div>
                      <p className="text-xs leading-relaxed">{c.culture}</p>
                    </div>
                  )}
                  {(c.benefits || []).length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Perks &amp; Benefits</div>
                      <div className="flex flex-wrap gap-1.5">
                        {c.benefits.map((b: string) => <Badge key={b} tone="jade">{b}</Badge>)}
                      </div>
                    </div>
                  )}
                  {c.social_links && Object.keys(c.social_links).length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Social Links</div>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(c.social_links).map(([k, v]: any) => v ? (
                          <a key={k} href={String(v)} target="_blank" rel="noreferrer" className="text-xs font-semibold inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border hover:underline" style={{ borderColor: 'var(--hs-border)' }}>
                            {formatLabel(k)} <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : null)}
                      </div>
                    </div>
                  )}
                </Card>

                {/* Primary Owner Account Card */}
                <Card className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm inline-flex items-center gap-2"><UserCheck className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} /> Primary Owner / Registrant Account</h3>
                    {owner && <Badge tone={owner.is_suspended ? 'rose' : 'jade'}>{owner.is_suspended ? 'Suspended' : 'Active'}</Badge>}
                  </div>
                  {owner ? (
                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      <InfoField label="Full Name" value={owner.full_name} />
                      <InfoField label="Login Email" value={owner.email} mono />
                      <InfoField label="Mobile" value={owner.mobile} />
                      <InfoField label="Last Login" value={fmtDate(owner.last_login_at)} />
                      <InfoField label="Terms Accepted" value={fmtDate(owner.terms_accepted_at)} />
                      <InfoField label="Privacy Accepted" value={fmtDate(owner.privacy_accepted_at)} />
                      <div className="sm:col-span-2 flex flex-wrap gap-2 pt-1">
                        <Badge tone={owner.email_verified ? 'jade' : 'saffron'}>{owner.email_verified ? 'Email Verified' : 'Email Unverified'}</Badge>
                        <Badge tone={owner.mobile_verified ? 'jade' : 'neutral'}>{owner.mobile_verified ? 'Mobile Verified' : 'Mobile Unverified'}</Badge>
                        <Badge tone={owner.mfa_enabled ? 'jade' : 'neutral'}>{owner.mfa_enabled ? 'MFA Enabled' : 'MFA Off'}</Badge>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs opacity-60">No owner user account linked.</p>
                  )}
                </Card>
              </div>

              {/* Right Column: Onboarding Checklist */}
              <div className="lg:col-span-5 space-y-4">
                <Card className="p-4 space-y-3">
                  <h3 className="font-bold text-sm inline-flex items-center gap-2"><ShieldCheck className="w-4 h-4" style={{ color: 'var(--hs-jade)' }} /> Onboarding Checklist</h3>
                  <ul className="space-y-2">
                    {(ob?.checklist || []).map((item: any) => (
                      <li key={item.key} className="flex items-center gap-2.5 text-xs p-2 rounded-lg" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                        {item.done ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--hs-jade)' }} />
                        ) : (
                          <Circle className="w-4 h-4 shrink-0 opacity-40" />
                        )}
                        <span className={item.done ? 'font-semibold' : 'opacity-70'}>{item.label}</span>
                      </li>
                    ))}
                  </ul>
                </Card>

                <Card className="p-4 space-y-2 text-xs">
                  <h3 className="font-bold text-sm">Brand Identity Preview</h3>
                  <div className="flex items-center gap-3 p-3 rounded-xl border" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                    <CompanyLogo name={c.name} logoUrl={c.logo_url} color={c.brand_color} size={46} />
                    <div className="min-w-0">
                      <div className="font-bold truncate">{c.name}</div>
                      <div className="flex items-center gap-2 pt-0.5">
                        <span className="inline-block w-3.5 h-3.5 rounded-full border" style={{ backgroundColor: c.brand_color, borderColor: 'var(--hs-border)' }} />
                        <span className="font-mono-num opacity-75">{c.brand_color}</span>
                      </div>
                    </div>
                  </div>
                </Card>
              </div>
            </div>
          )}

          {data && tab === 'compliance' && (
            <div className="space-y-4">
              <Card className="p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <InfoField label="GST Number" value={c.gst_number} mono />
                <InfoField label="CIN Number" value={c.cin_number} mono />
                <InfoField label="Verified By" value={c.verified_by ? `${c.verified_by.name} (${c.verified_by.email})` : null} />
                <InfoField label="Verified At" value={fmtDate(c.verified_at)} />
                <div className="sm:col-span-2 lg:col-span-4 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                  <InfoField label="Verification / Onboarding Notes" value={c.verification_notes} />
                </div>
              </Card>

              <Card className="p-4 space-y-3">
                <h3 className="font-bold text-sm">Uploaded Corporate Documents ({(data.documents || []).length})</h3>
                {(data.documents || []).length === 0 ? (
                  <p className="text-xs opacity-60">No verification documents uploaded yet.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left border-b" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)' }}>
                        <th className="py-2">Type</th><th className="py-2">Filename</th><th className="py-2">Status</th><th className="py-2">Uploaded</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.documents.map((d: any) => (
                        <tr key={d.id} className="border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                          <td className="py-2.5 font-semibold uppercase">{d.doc_type}</td>
                          <td className="py-2.5">{d.filename}</td>
                          <td className="py-2.5"><Badge tone={statusTone(d.status)}>{formatLabel(d.status)}</Badge></td>
                          <td className="py-2.5 opacity-70">{fmtDate(d.uploaded_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Card>

              <Card className="p-4 space-y-3">
                <h3 className="font-bold text-sm inline-flex items-center gap-2"><Clock className="w-4 h-4" /> Verification History Timeline</h3>
                {(data.verification_history || []).length === 0 ? (
                  <p className="text-xs opacity-60">No verification history yet.</p>
                ) : (
                  <div className="space-y-3">
                    {data.verification_history.map((h: any) => (
                      <div key={h.id} className="flex items-start justify-between gap-3 p-3 rounded-xl border text-xs" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                        <div className="space-y-0.5">
                          <div className="font-bold flex items-center gap-2">
                            {h.previous_status ? `${formatLabel(h.previous_status)} → ` : ''}{formatLabel(h.new_status)}
                            <Badge tone={statusTone(h.new_status)}>{formatLabel(h.new_status)}</Badge>
                          </div>
                          <div className="opacity-80">{h.reason || '—'}</div>
                          <div className="text-[11px] opacity-60">By {h.actor_name}{h.actor_email ? ` (${h.actor_email})` : ''}</div>
                        </div>
                        <span className="text-[11px] font-mono-num opacity-60 shrink-0">{fmtDate(h.at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}

          {data && tab === 'team' && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <Card className="p-4 space-y-2">
                  <h3 className="font-bold text-sm">Office Branches ({(data.branches || []).length})</h3>
                  {(data.branches || []).length === 0 ? (
                    <p className="text-xs opacity-60">No branches added.</p>
                  ) : data.branches.map((b: any) => (
                    <div key={b.id} className="text-xs p-2.5 rounded-lg border flex justify-between gap-2" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                      <div>
                        <div className="font-bold">{b.name} {b.is_headquarters && <Badge tone="saffron">HQ</Badge>}</div>
                        <div className="opacity-70">{b.address || `${b.city}, ${b.country}`}</div>
                      </div>
                      <span className="opacity-60 shrink-0">{b.city}</span>
                    </div>
                  ))}
                </Card>

                <Card className="p-4 space-y-2">
                  <h3 className="font-bold text-sm">Departments ({(data.departments || []).length})</h3>
                  {(data.departments || []).length === 0 ? (
                    <p className="text-xs opacity-60">No departments configured.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {data.departments.map((d: any) => <Badge key={d.id} tone="indigo">{d.name}</Badge>)}
                    </div>
                  )}
                </Card>
              </div>

              <Card className="p-0 overflow-x-auto">
                <div className="p-4 border-b font-bold text-sm" style={{ borderColor: 'var(--hs-border)' }}>
                  Employees &amp; Hiring Team ({(data.members || []).length})
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left border-b" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)' }}>
                      <th className="p-3.5">Employee</th><th className="p-3.5">Role / Title</th><th className="p-3.5">Department</th><th className="p-3.5">Status</th><th className="p-3.5">Last Login</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.members || []).map((m: any) => (
                      <tr key={m.id} className="border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                        <td className="p-3.5"><div className="font-bold">{m.full_name}</div><div className="opacity-65">{m.email}</div></td>
                        <td className="p-3.5"><div>{formatLabel(m.role_code)}</div><div className="opacity-65">{m.title || '—'}</div></td>
                        <td className="p-3.5">{m.department_name || '—'}</td>
                        <td className="p-3.5"><Badge tone={m.is_active ? 'jade' : 'rose'}>{m.is_active ? 'Active' : 'Inactive'}</Badge></td>
                        <td className="p-3.5 opacity-70">{fmtDate(m.last_login_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>

              {(data.invitations || []).length > 0 && (
                <Card className="p-4 space-y-2 text-xs">
                  <h3 className="font-bold text-sm">Invitations ({data.invitations.length})</h3>
                  {data.invitations.map((inv: any) => (
                    <div key={inv.id} className="flex justify-between py-1.5 border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                      <span>{inv.email} · <span className="opacity-70">{formatLabel(inv.role_code)}</span></span>
                      <Badge tone={statusTone(inv.status)}>{formatLabel(inv.status)}</Badge>
                    </div>
                  ))}
                </Card>
              )}
            </div>
          )}

          {data && tab === 'billing' && (
            <div className="space-y-4">
              <Card className="p-4 space-y-3">
                <h3 className="font-bold text-sm inline-flex items-center gap-2"><KeyRound className="w-4 h-4" /> Issued Licenses ({(data.licenses || []).length})</h3>
                {(data.licenses || []).length === 0 ? (
                  <p className="text-xs opacity-60">No license keys assigned yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {data.licenses.map((l: any) => (
                      <div key={l.id} className="p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono-num font-bold text-sm">{l.license_key}</span>
                            <Badge tone={statusTone(l.status)} dot>{formatLabel(l.status)}</Badge>
                            <Badge tone="indigo">{formatLabel(l.tier)}</Badge>
                          </div>
                          <div className="opacity-75">
                            Seats: <strong>{l.max_recruiter_seats === -1 ? '∞' : l.max_recruiter_seats}</strong> · Jobs: <strong>{l.max_active_jobs === -1 ? '∞' : l.max_active_jobs}</strong> · Cycle: {l.billing_cycle}
                          </div>
                          {l.notes && <div className="opacity-60">{l.notes}</div>}
                        </div>
                        <div className="text-[11px] opacity-70 sm:text-right shrink-0">
                          <div>Expires: {fmtDate(l.expires_at)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <div className="grid sm:grid-cols-2 gap-4">
                <Card className="p-4 space-y-2 text-xs">
                  <h3 className="font-bold text-sm inline-flex items-center gap-2"><CreditCard className="w-4 h-4" /> Subscriptions ({(data.subscriptions || []).length})</h3>
                  {(data.subscriptions || []).length === 0 ? <p className="opacity-60">None</p> : data.subscriptions.map((s: any) => (
                    <div key={s.id} className="flex justify-between py-1.5 border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                      <div><strong>{s.plan_name}</strong> · {s.billing_cycle}</div>
                      <Badge tone={statusTone(s.status)}>{formatLabel(s.status)}</Badge>
                    </div>
                  ))}
                </Card>

                <Card className="p-4 space-y-2 text-xs">
                  <h3 className="font-bold text-sm">Enterprise Contracts ({(data.enterprise_contracts || []).length})</h3>
                  {(data.enterprise_contracts || []).length === 0 ? <p className="opacity-60">None</p> : data.enterprise_contracts.map((ec: any) => (
                    <div key={ec.id} className="space-y-0.5 py-1.5 border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                      <div className="font-bold">{ec.contract_number} · {ec.sla_tier}</div>
                      <div className="opacity-70">{ec.start_date} → {ec.end_date} · {ec.currency} {ec.annual_value.toLocaleString('en-IN')}</div>
                    </div>
                  ))}
                </Card>
              </div>
            </div>
          )}

          {data && tab === 'hiring' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {[
                  { label: 'Total Jobs', value: stats?.total_jobs ?? 0 },
                  { label: 'Published', value: stats?.published_jobs ?? 0 },
                  { label: 'Applications', value: stats?.total_applications ?? 0 },
                  { label: 'Hires', value: stats?.hires ?? 0 },
                ].map((k) => (
                  <Card key={k.label} className="p-3.5 text-center">
                    <div className="text-2xl font-extrabold font-mono-num">{k.value}</div>
                    <div className="opacity-65 mt-0.5">{k.label}</div>
                  </Card>
                ))}
              </div>

              <Card className="p-0 overflow-x-auto">
                <div className="p-4 border-b font-bold text-sm" style={{ borderColor: 'var(--hs-border)' }}>
                  Posted Jobs ({(data.jobs || []).length})
                </div>
                {(data.jobs || []).length === 0 ? (
                  <p className="p-4 text-xs opacity-60">No jobs posted by this company yet.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left border-b" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)' }}>
                        <th className="p-3.5">Title</th><th className="p-3.5">Location</th><th className="p-3.5">Status</th><th className="p-3.5">Apps</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.jobs.map((j: any) => (
                        <tr key={j.id} className="border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                          <td className="p-3.5"><div className="font-bold">{j.title}</div><div className="font-mono-num opacity-60">{j.reference_id}</div></td>
                          <td className="p-3.5">{j.city} · {formatLabel(j.work_mode)}</td>
                          <td className="p-3.5"><Badge tone={statusTone(j.status)}>{formatLabel(j.status)}</Badge></td>
                          <td className="p-3.5 font-mono-num">{j.applications_count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Card>

              <Card className="p-4 space-y-2.5">
                <h3 className="font-bold text-sm inline-flex items-center gap-2"><ScrollText className="w-4 h-4" /> Company Audit Trail ({(data.audit_logs || []).length})</h3>
                {(data.audit_logs || []).length === 0 ? (
                  <p className="text-xs opacity-60">No audit events recorded for this company yet.</p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {data.audit_logs.map((al: any) => (
                      <div key={al.id} className="flex items-center justify-between gap-2 py-1.5 border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                        <span><strong className="font-mono-num">{al.action}</strong> <span className="opacity-65">({al.resource_type})</span></span>
                        <span className="font-mono-num opacity-60 shrink-0">{fmtDate(al.at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}

          {tab === 'portal_tabs' && companyId && (
            <AdminCompanyPortalTabsPanel companyId={companyId} isMaster={isMaster} />
          )}
        </div>
      </div>
      <MasterAuthModal
        open={!!masterGate}
        actionLabel={masterGate?.label || ''}
        onCancel={() => setMasterGate(null)}
        onVerified={() => {
          const fn = masterGate?.run;
          setMasterGate(null);
          fn?.();
        }}
      />
      <AdminCompanyCredentialsModal
        companyId={credsOpen ? companyId : null}
        onClose={() => {
          setCredsOpen(false);
          qc.invalidateQueries({ queryKey: ['adm-company-detail', companyId] });
        }}
      />
    </div>
  );
};

const InfoField: React.FC<{ label: string; value?: string | null; mono?: boolean; icon?: React.ReactNode }> = ({
  label, value, mono, icon,
}) => (
  <div>
    <div className="text-[10.5px] font-semibold uppercase tracking-wider mb-0.5" style={{ color: 'var(--hs-muted)' }}>
      {label}
    </div>
    <div className={`font-semibold inline-flex items-center gap-1 break-words ${mono ? 'font-mono-num' : ''}`}>
      {icon}
      <span>{value || '—'}</span>
    </div>
  </div>
);
