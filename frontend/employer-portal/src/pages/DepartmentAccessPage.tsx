import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2, Check, CheckCircle2, Copy, Edit3, Eye, EyeOff, KeyRound, Lock,
  Plus, RefreshCw, Search, Shield, ShieldCheck, ShieldOff, Trash2, UserPlus,
  Users, X,
} from 'lucide-react';
import {
  api, Badge, Button, Card, SkeletonCard, formatLabel, useAuth, useToast,
} from '@hiresphere/shared-ui';

type PageTab = 'hierarchy' | 'credentials' | 'matrix';

const DEPT_COLORS = ['#2563EB', '#059669', '#7C3AED', '#EA580C', '#0891B2', '#DB2777', '#4F46E5'];

const fmtDate = (iso?: string | null) => {
  if (!iso) return 'Never';
  try {
    return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
};

function genPassword(len = 12) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%&*';
  const all = upper + lower + digits + special;
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
  const arr = [pick(upper), pick(lower), pick(digits), pick(special)];
  while (arr.length < len) arr.push(pick(all));
  return arr.sort(() => Math.random() - 0.5).join('');
}

function initials(name?: string) {
  return (name || 'TM').trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('');
}

export const DepartmentAccessPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const canManage = !!(user?.permissions?.includes('company:team_manage') || user?.roles?.some((r: string) => ['employer_owner', 'employer_admin', 'ta_director', 'master_super_admin'].includes(r)));

  const [tab, setTab] = useState<PageTab>('hierarchy');
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);

  // Filters on credentials tab
  const [searchQ, setSearchQ] = useState('');
  const [filterDept, setFilterDept] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Session-only newly generated / reset passwords (never persisted to backend plaintext)
  const [sessionPasswords, setSessionPasswords] = useState<Record<string, string>>({});
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Modals
  const [deptModal, setDeptModal] = useState<{ mode: 'create' | 'edit'; dept?: any } | null>(null);
  const [subteamModal, setSubteamModal] = useState<{ mode: 'create' | 'edit'; deptId: string; subteam?: any } | null>(null);
  const [createLoginModal, setCreateLoginModal] = useState<{ deptId?: string; subteamId?: string } | null>(null);
  const [createdCreds, setCreatedCreds] = useState<any | null>(null);
  const [editAccModal, setEditAccModal] = useState<any | null>(null);
  const [resetPwModal, setResetPwModal] = useState<any | null>(null);
  const [assignModal, setAssignModal] = useState<{ deptId: string; subteamId?: string } | null>(null);

  const q = useQuery({
    queryKey: ['emp-dept-access'],
    queryFn: () => api.get('/employers/dept-access'),
  });

  const data = q.data?.data;
  const departments: any[] = data?.departments || [];
  const accounts: any[] = data?.accounts || [];
  const permCatalog: any[] = data?.permission_catalog || [];
  const rolePresets: any[] = data?.role_presets || [];
  const roleLicenses = data?.role_licenses || {};
  const summary = data?.summary || {};

  const activeDept = departments.find((d) => d.id === selectedDeptId) || departments[0] || null;

  const permGroups = useMemo(() => {
    const groups: Record<string, any[]> = {};
    for (const p of permCatalog) {
      groups[p.group] = groups[p.group] || [];
      groups[p.group].push(p);
    }
    return groups;
  }, [permCatalog]);

  const filteredAccounts = useMemo(() => {
    const needle = searchQ.trim().toLowerCase();
    return accounts.filter((a) => {
      if (filterDept !== 'all' && a.department_id !== filterDept) return false;
      if (filterStatus === 'active' && !a.is_active) return false;
      if (filterStatus === 'disabled' && a.is_active) return false;
      if (!needle) return true;
      return [a.full_name, a.email, a.department_name, a.subteam_name, a.role_label, a.license_key].some((v) =>
        String(v || '').toLowerCase().includes(needle)
      );
    });
  }, [accounts, searchQ, filterDept, filterStatus]);

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['emp-dept-access'] });
    qc.invalidateQueries({ queryKey: ['emp-team'] });
    qc.invalidateQueries({ queryKey: ['emp-depts'] });
    qc.invalidateQueries({ queryKey: ['emp-dash'] });
  };

  const copy = (text: string, msg: string) =>
    navigator.clipboard?.writeText(text).then(() => toast(msg, 'success'), () => toast(text, 'info'));

  // Mutations
  const deleteDeptMut = useMutation({
    mutationFn: (id: string) => api.del(`/employers/dept-access/departments/${id}`),
    onSuccess: (r) => { toast(r.message, 'success'); setSelectedDeptId(null); invalidateAll(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const deleteSubteamMut = useMutation({
    mutationFn: (id: string) => api.del(`/employers/dept-access/subteams/${id}`),
    onSuccess: (r) => { toast(r.message, 'success'); invalidateAll(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const toggleStatusMut = useMutation({
    mutationFn: (memberId: string) => api.post(`/employers/dept-access/accounts/${memberId}/toggle-status`, {}),
    onSuccess: (r) => { toast(r.message, 'success'); invalidateAll(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const revokeMut = useMutation({
    mutationFn: (memberId: string) => api.del(`/employers/dept-access/accounts/${memberId}`),
    onSuccess: (r) => { toast(r.message, 'success'); invalidateAll(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const renderMemberRow = (a: any) => (
    <div
      key={a.member_id}
      className="p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition hover:shadow-sm"
      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span
          className="w-9 h-9 rounded-full text-xs font-extrabold text-white flex items-center justify-center shrink-0"
          style={{ backgroundColor: a.department_color || '#2563EB' }}
        >
          {initials(a.full_name)}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-bold text-xs truncate">{a.full_name}</span>
            <Badge tone={a.is_active ? 'jade' : 'rose'}>{a.is_active ? 'Active' : 'Disabled'}</Badge>
            {a.license_key && <Badge tone="saffron">{a.license_key}</Badge>}
            {a.is_department_login && <Badge tone="indigo">Dept Login</Badge>}
          </div>
          <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>
            {a.email} · <strong style={{ color: 'var(--hs-ink)' }}>{a.role_label}</strong> · {a.permissions_count} perms
          </div>
        </div>
      </div>

      {canManage && (
        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          <Button size="sm" variant="outline" onClick={() => setEditAccModal(a)}>
            <Shield className="w-3 h-3" /> Permissions
          </Button>
          <Button size="sm" variant="outline" onClick={() => setResetPwModal(a)}>
            <KeyRound className="w-3 h-3" /> Reset PW
          </Button>
          {a.role_code !== 'employer_owner' && (
            <>
              <button
                type="button"
                onClick={() => toggleStatusMut.mutate(a.member_id)}
                title={a.is_active ? 'Disable Login' : 'Activate Login'}
                className="p-1.5 rounded-lg border transition hover:bg-black/[0.04]"
                style={{ borderColor: 'var(--hs-border)', color: a.is_active ? '#EA580C' : '#059669' }}
              >
                {a.is_active ? <ShieldOff className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Revoke access and remove ${a.full_name} (${a.email})?`)) revokeMut.mutate(a.member_id);
                }}
                title="Remove / Revoke Access"
                className="p-1.5 rounded-lg border transition hover:bg-rose-50 text-rose-600"
                style={{ borderColor: 'var(--hs-border)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4 w-full">
      {/* Header Banner */}
      <div
        className="rounded-2xl border px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-indigo-soft)', color: 'var(--hs-indigo)' }}>
              <ShieldCheck className="w-3 h-3" /> Department Access Control
            </span>
            {data?.company_code && <Badge tone="saffron">{data.company_code}</Badge>}
            <span className="text-[11px] font-semibold" style={{ color: 'var(--hs-muted)' }}>
              Synced live to Master Super Admin → Employers
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>
            Departments, Subteams &amp; Access
          </h1>
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
            Organize IT Team, HR Team (licensed recruiters &amp; TA Directors), and custom subteams with separate login credentials, roles, and security permissions.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Button variant="outline" size="sm" onClick={() => q.refetch()}>
            <RefreshCw className={`w-3.5 h-3.5 ${q.isFetching ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          {canManage && (
            <>
              <Button variant="outline" size="sm" onClick={() => setDeptModal({ mode: 'create' })}>
                <Building2 className="w-3.5 h-3.5" /> New Department
              </Button>
              <Button variant="saffron" size="sm" onClick={() => setCreateLoginModal({ deptId: activeDept?.id })}>
                <UserPlus className="w-3.5 h-3.5" /> Create Dept Login
              </Button>
            </>
          )}
        </div>
      </div>

      {/* KPI Strip + Role License Quotas */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: 'Departments', val: summary.total_departments ?? 0, sub: 'IT · HR · Custom', color: '#2563EB' },
          { label: 'Subteams', val: summary.total_subteams ?? 0, sub: 'Active units', color: '#7C3AED' },
          { label: 'Dept Logins', val: `${summary.active_accounts ?? 0} / ${summary.total_accounts ?? 0}`, sub: 'Active / total', color: '#059669' },
          { label: 'IT Team', val: summary.it_members ?? 0, sub: 'Infra · IAM · Desk', color: '#0891B2' },
          { label: 'HR Team', val: summary.hr_members ?? 0, sub: 'TA · Ops · Payroll', color: '#EA580C' },
          {
            label: 'TA / Rec Seats',
            val: `${roleLicenses.ta_director?.used_seats ?? 0}/${roleLicenses.ta_director?.licensed_seats === -1 ? '∞' : roleLicenses.ta_director?.licensed_seats ?? 0} · ${roleLicenses.recruiter?.used_seats ?? 0}/${roleLicenses.recruiter?.licensed_seats === -1 ? '∞' : roleLicenses.recruiter?.licensed_seats ?? 0}`,
            sub: data?.plan_name || 'Plan quota',
            color: '#4F46E5',
          },
        ].map((k) => (
          <div
            key={k.label}
            className="rounded-2xl border p-3.5 relative overflow-hidden"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{k.label}</div>
            <div className="text-lg font-extrabold font-mono-num mt-0.5 truncate" style={{ color: 'var(--hs-ink)' }}>{k.val}</div>
            <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{k.sub}</div>
            <div className="absolute bottom-0 left-0 right-0 h-[3px]" style={{ backgroundColor: k.color, opacity: 0.75 }} />
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
          {([
            { id: 'hierarchy', label: 'Hierarchy & Subteams', icon: <Building2 className="w-3.5 h-3.5" /> },
            { id: 'credentials', label: `Logins & Credentials (${accounts.length})`, icon: <KeyRound className="w-3.5 h-3.5" /> },
            { id: 'matrix', label: 'Roles & Security Matrix', icon: <Shield className="w-3.5 h-3.5" /> },
          ] as { id: PageTab; label: string; icon: React.ReactNode }[]).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap"
                style={
                  active
                    ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 3px rgba(15,23,42,0.10)' }
                    : { color: 'var(--hs-muted)' }
                }
              >
                {t.icon} {t.label}
              </button>
            );
          })}
        </div>
        {!canManage && (
          <Badge tone="saffron"><Lock className="w-3 h-3" /> View Only (Company Admin required to modify)</Badge>
        )}
      </div>

      {q.isLoading ? (
        <div className="grid sm:grid-cols-3 gap-4"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
      ) : tab === 'hierarchy' ? (
        /* ── TAB 1: SPLIT HIERARCHY (IT / HR / CUSTOM -> SUBTEAMS -> ACCOUNTS) ── */
        <div className="grid lg:grid-cols-12 gap-4 items-start">
          {/* Left Rail: Departments */}
          <Card className="lg:col-span-4 p-3 space-y-2">
            <div className="px-2 py-1 flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
                Departments ({departments.length})
              </span>
              {canManage && (
                <button
                  type="button"
                  onClick={() => setDeptModal({ mode: 'create' })}
                  className="text-[11px] font-bold hover:underline"
                  style={{ color: 'var(--hs-saffron)' }}
                >
                  + Add
                </button>
              )}
            </div>
            <div className="space-y-1.5">
              {departments.map((d) => {
                const selected = activeDept?.id === d.id;
                return (
                  <div
                    key={d.id}
                    onClick={() => setSelectedDeptId(d.id)}
                    className="w-full p-3 rounded-xl border text-left transition flex items-start justify-between gap-2 cursor-pointer"
                    style={
                      selected
                        ? { backgroundColor: 'var(--hs-indigo-soft)', borderColor: d.color || 'var(--hs-indigo)' }
                        : { backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }
                    }
                  >
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: d.color || '#2563EB' }} />
                        <span className="font-extrabold text-sm truncate">{d.name}</span>
                        <span className="font-mono-num text-[9.5px] font-extrabold px-1.5 py-0.5 rounded bg-white border" style={{ borderColor: 'var(--hs-border)' }}>
                          {d.code}
                        </span>
                        {d.kind === 'it' && <Badge tone="indigo">IT</Badge>}
                        {d.kind === 'hr' && <Badge tone="jade">HR · Licensed</Badge>}
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                        {d.subteams_count} subteam(s) · <strong style={{ color: 'var(--hs-ink)' }}>{d.members_count}</strong> member(s)
                      </div>
                    </div>
                    {canManage && (
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setDeptModal({ mode: 'edit', dept: d })}
                          title={`Edit ${d.name}`}
                          className="p-1 rounded-lg border bg-white hover:bg-slate-50"
                          style={{ borderColor: 'var(--hs-border)' }}
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Delete department '${d.name}'? Its members will become unassigned.`)) {
                              deleteDeptMut.mutate(d.id);
                            }
                          }}
                          title={`Delete ${d.name}`}
                          className="p-1 rounded-lg border bg-white hover:bg-rose-50 text-rose-600"
                          style={{ borderColor: 'var(--hs-border)' }}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Right Workspace: Selected Department Subteams & Members */}
          <div className="lg:col-span-8 space-y-4">
            {!activeDept ? (
              <Card className="p-8 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>Select or create a department to manage subteams.</Card>
            ) : (
              <>
                <Card className="p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: activeDept.color }} />
                        <h2 className="text-xl font-extrabold">{activeDept.name}</h2>
                        <Badge tone="neutral">{activeDept.code}</Badge>
                        {activeDept.kind === 'hr' && <Badge tone="jade">License-Controlled TA Subteams</Badge>}
                        {activeDept.kind === 'it' && <Badge tone="indigo">Security &amp; IAM Governance</Badge>}
                      </div>
                      <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>{activeDept.description || 'Manage subteams, employees, separate login credentials, and security permissions.'}</p>
                    </div>
                    {canManage && (
                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        <Button size="sm" variant="outline" onClick={() => setSubteamModal({ mode: 'create', deptId: activeDept.id })}>
                          <Plus className="w-3.5 h-3.5" /> Add Subteam
                        </Button>
                        <Button size="sm" variant="saffron" onClick={() => setCreateLoginModal({ deptId: activeDept.id })}>
                          <UserPlus className="w-3.5 h-3.5" /> Add Login
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setDeptModal({ mode: 'edit', dept: activeDept })} title="Edit Department">
                          <Edit3 className="w-3.5 h-3.5" /> Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          title="Delete Department"
                          onClick={() => {
                            if (window.confirm(`Delete department '${activeDept.name}'? Members will become unassigned.`)) {
                              deleteDeptMut.mutate(activeDept.id);
                            }
                          }}
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>

                {/* Subteams */}
                <div className="space-y-3">
                  {(activeDept.subteams || []).map((st: any) => (
                    <Card key={st.id} className="p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-extrabold text-sm">{st.name}</h3>
                            <span className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                              {st.code}
                            </span>
                            {st.is_licensed_ta && <Badge tone="saffron">License Seat Required (HS-TAD / HS-REC)</Badge>}
                            <Badge tone="neutral">{st.members_count} member(s)</Badge>
                          </div>
                          {st.description && <p className="text-[11.5px]" style={{ color: 'var(--hs-muted)' }}>{st.description}</p>}
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {(st.default_permissions || []).slice(0, 6).map((pc: string) => (
                              <span key={pc} className="text-[10px] font-mono-num px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>
                                {pc}
                              </span>
                            ))}
                            {(st.default_permissions || []).length > 6 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                                +{st.default_permissions.length - 6} more
                              </span>
                            )}
                          </div>
                        </div>

                        {canManage && (
                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                            <Button size="sm" variant="outline" onClick={() => setAssignModal({ deptId: activeDept.id, subteamId: st.id })}>
                              <Users className="w-3 h-3" /> Assign
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setCreateLoginModal({ deptId: activeDept.id, subteamId: st.id })}>
                              <UserPlus className="w-3 h-3" /> New Login
                            </Button>
                            <button
                              type="button"
                              onClick={() => setSubteamModal({ mode: 'edit', deptId: activeDept.id, subteam: st })}
                              className="p-1.5 rounded-lg border hover:bg-black/[0.03]"
                              style={{ borderColor: 'var(--hs-border)' }}
                              title="Edit Subteam"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Delete subteam '${st.name}'?`)) deleteSubteamMut.mutate(st.id);
                              }}
                              className="p-1.5 rounded-lg border hover:bg-rose-50 text-rose-600"
                              style={{ borderColor: 'var(--hs-border)' }}
                              title="Delete Subteam"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                        {(st.members || []).length === 0 ? (
                          <div className="text-[11.5px] py-2" style={{ color: 'var(--hs-muted)' }}>
                            No employees or department logins assigned to this subteam yet.
                          </div>
                        ) : (
                          st.members.map((m: any) => renderMemberRow(m))
                        )}
                      </div>
                    </Card>
                  ))}

                  {(activeDept.unassigned_in_dept || []).length > 0 && (
                    <Card className="p-4 space-y-2">
                      <h4 className="font-bold text-xs uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
                        Other Members in {activeDept.name}
                      </h4>
                      {activeDept.unassigned_in_dept.map((m: any) => renderMemberRow(m))}
                    </Card>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      ) : tab === 'credentials' ? (
        /* ── TAB 2: ALL DEPARTMENT LOGIN CREDENTIALS (ZERO SCROLL) ── */
        <Card className="p-0 overflow-hidden">
          <div className="px-5 py-3.5 border-b flex flex-col md:flex-row md:items-center justify-between gap-3" style={{ borderColor: 'var(--hs-border)' }}>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
                <input
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Search name, email, license…"
                  className="pl-8 pr-3 py-1.5 rounded-lg border text-xs outline-none w-56"
                  style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                />
              </div>
              <select
                value={filterDept}
                onChange={(e) => setFilterDept(e.target.value)}
                className="rounded-lg border px-2.5 py-1.5 text-xs font-bold outline-none"
                style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              >
                <option value="all">All Departments</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="rounded-lg border px-2.5 py-1.5 text-xs font-bold outline-none"
                style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              >
                <option value="all">All Status</option>
                <option value="active">Active Only</option>
                <option value="disabled">Disabled Only</option>
              </select>
            </div>
            {canManage && (
              <Button size="sm" variant="saffron" onClick={() => setCreateLoginModal({})}>
                <UserPlus className="w-3.5 h-3.5" /> Create Dept Login
              </Button>
            )}
          </div>

          <div className="overflow-hidden">
            <table className="w-full table-fixed text-xs text-left border-collapse">
              <thead>
                <tr className="border-b uppercase text-[10px] font-bold tracking-wider" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                  <th className="px-4 py-2.5 w-[22%]">Account &amp; Email</th>
                  <th className="px-2 py-2.5 w-[16%]">Department / Subteam</th>
                  <th className="px-2 py-2.5 w-[15%]">Role &amp; License</th>
                  <th className="px-2 py-2.5 w-[14%]">Password</th>
                  <th className="px-2 py-2.5 w-[8%] text-center">Perms</th>
                  <th className="px-2 py-2.5 w-[9%] text-center">Status</th>
                  <th className="px-4 py-2.5 w-[16%] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {filteredAccounts.map((a) => {
                  const pw = sessionPasswords[a.member_id];
                  const shown = !!revealedIds[a.member_id];
                  return (
                    <tr key={a.member_id} className="hover:bg-black/[0.02] align-middle">
                      <td className="px-4 py-3 min-w-0">
                        <div className="font-bold truncate">{a.full_name}</div>
                        <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{a.email}</div>
                      </td>
                      <td className="px-2 py-3 min-w-0">
                        <div className="flex items-center gap-1.5 font-bold truncate">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: a.department_color }} />
                          <span className="truncate">{a.department_name}</span>
                        </div>
                        <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{a.subteam_name || '—'}</div>
                      </td>
                      <td className="px-2 py-3 min-w-0">
                        <div className="font-semibold truncate">{a.role_label}</div>
                        {a.license_key && <div className="font-mono-num text-[10px] font-bold truncate" style={{ color: 'var(--hs-saffron)' }}>{a.license_key}</div>}
                      </td>
                      <td className="px-2 py-3 min-w-0">
                        {pw ? (
                          <div className="inline-flex items-center gap-1 font-mono-num text-[10.5px] bg-slate-100 px-2 py-0.5 rounded-lg">
                            <span>{shown ? pw : '••••••••'}</span>
                            <button type="button" onClick={() => setRevealedIds((prev) => ({ ...prev, [a.member_id]: !prev[a.member_id] }))}>
                              {shown ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            </button>
                            <button type="button" onClick={() => copy(pw, 'Password copied!')}>
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }} title="Stored as one-way bcrypt hash">
                            Encrypted · Reset
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => setEditAccModal(a)}
                          className="font-mono-num font-bold text-[11px] px-2 py-0.5 rounded-full hover:underline"
                          style={{ backgroundColor: 'var(--hs-indigo-soft)', color: 'var(--hs-indigo)' }}
                        >
                          {a.permissions_count}
                        </button>
                      </td>
                      <td className="px-2 py-3 text-center">
                        <Badge tone={a.is_active ? 'jade' : 'rose'}>{a.is_active ? 'Active' : 'Off'}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canManage ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setResetPwModal(a)}
                              className="p-1.5 rounded-lg border hover:bg-black/[0.03]"
                              style={{ borderColor: 'var(--hs-border)' }}
                              title="Reset Password"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditAccModal(a)}
                              className="p-1.5 rounded-lg border hover:bg-black/[0.03]"
                              style={{ borderColor: 'var(--hs-border)' }}
                              title="Edit Role & Security Permissions"
                            >
                              <Shield className="w-3.5 h-3.5" />
                            </button>
                            {a.role_code !== 'employer_owner' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => toggleStatusMut.mutate(a.member_id)}
                                  className="p-1.5 rounded-lg border hover:bg-black/[0.03]"
                                  style={{ borderColor: 'var(--hs-border)', color: a.is_active ? '#EA580C' : '#059669' }}
                                  title={a.is_active ? 'Disable Account' : 'Enable Account'}
                                >
                                  {a.is_active ? <ShieldOff className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm(`Revoke access and remove ${a.email}?`)) revokeMut.mutate(a.member_id);
                                  }}
                                  className="p-1.5 rounded-lg border hover:bg-rose-50 text-rose-600"
                                  style={{ borderColor: 'var(--hs-border)' }}
                                  title="Revoke & Remove"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{fmtDate(a.last_login_at)}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        /* ── TAB 3: ROLES & SECURITY PERMISSIONS MATRIX ── */
        <div className="space-y-4">
          <Card className="p-5 space-y-3">
            <h3 className="font-extrabold text-sm">Security Permission Presets by Role</h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {rolePresets.map((rp) => (
                <div key={rp.code} className="p-3 rounded-xl border space-y-1.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-xs truncate">{rp.label}</span>
                    {rp.license_bucket && <Badge tone="saffron">Licensed</Badge>}
                  </div>
                  <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{rp.permissions.length} permission(s) granted by default</div>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {rp.permissions.slice(0, 4).map((p: string) => (
                      <span key={p} className="font-mono-num text-[9.5px] px-1.5 py-0.5 rounded bg-white border" style={{ borderColor: 'var(--hs-border)' }}>
                        {p}
                      </span>
                    ))}
                    {rp.permissions.length > 4 && <span className="text-[9.5px] font-bold">+{rp.permissions.length - 4}</span>}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-0 overflow-hidden">
            <div className="px-5 py-3.5 border-b" style={{ borderColor: 'var(--hs-border)' }}>
              <h3 className="font-extrabold text-sm">Account Security Permissions Overview</h3>
              <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Click any account's Edit button to toggle Workspace, Hiring/ATS, IT &amp; Security, or HR &amp; People Ops permissions.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b text-[10px] uppercase font-bold tracking-wider" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                    <th className="px-4 py-2.5">Account</th>
                    <th className="px-2 py-2.5">Dept / Subteam</th>
                    <th className="px-2 py-2.5 text-center">Workspace</th>
                    <th className="px-2 py-2.5 text-center">Hiring / ATS</th>
                    <th className="px-2 py-2.5 text-center">IT &amp; Security</th>
                    <th className="px-2 py-2.5 text-center">HR &amp; People</th>
                    <th className="px-4 py-2.5 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                  {accounts.map((a) => {
                    const countGroup = (g: string) => {
                      const all = permGroups[g] || [];
                      const granted = all.filter((p) => (a.security_permissions || []).includes(p.code)).length;
                      return `${granted}/${all.length}`;
                    };
                    return (
                      <tr key={a.member_id} className="hover:bg-black/[0.02]">
                        <td className="px-4 py-3">
                          <div className="font-bold">{a.full_name}</div>
                          <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{a.role_label}</div>
                        </td>
                        <td className="px-2 py-3 text-[11px]">{a.department_name} · {a.subteam_name || '—'}</td>
                        <td className="px-2 py-3 text-center font-mono-num font-bold">{countGroup('Workspace')}</td>
                        <td className="px-2 py-3 text-center font-mono-num font-bold">{countGroup('Hiring & ATS')}</td>
                        <td className="px-2 py-3 text-center font-mono-num font-bold">{countGroup('IT & Security')}</td>
                        <td className="px-2 py-3 text-center font-mono-num font-bold">{countGroup('HR & People Ops')}</td>
                        <td className="px-4 py-3 text-right">
                          {canManage && <Button size="sm" variant="outline" onClick={() => setEditAccModal(a)}>Configure</Button>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ── MODAL: CREATE / EDIT DEPARTMENT ── */}
      {deptModal && (
        <DeptFormModal
          mode={deptModal.mode}
          dept={deptModal.dept}
          onClose={() => setDeptModal(null)}
          onDone={() => { setDeptModal(null); invalidateAll(); }}
        />
      )}

      {/* ── MODAL: CREATE / EDIT SUBTEAM ── */}
      {subteamModal && (
        <SubteamFormModal
          mode={subteamModal.mode}
          deptId={subteamModal.deptId}
          subteam={subteamModal.subteam}
          rolePresets={rolePresets}
          onClose={() => setSubteamModal(null)}
          onDone={() => { setSubteamModal(null); invalidateAll(); }}
        />
      )}

      {/* ── MODAL: CREATE DEPARTMENT LOGIN ── */}
      {createLoginModal && (
        <CreateDeptLoginModal
          departments={departments}
          rolePresets={rolePresets}
          permGroups={permGroups}
          roleLicenses={roleLicenses}
          initialDeptId={createLoginModal.deptId}
          initialSubteamId={createLoginModal.subteamId}
          onClose={() => setCreateLoginModal(null)}
          onCreated={(res) => {
            setCreateLoginModal(null);
            setCreatedCreds(res);
            if (res?.member_id && res?.temporary_password) {
              setSessionPasswords((prev) => ({ ...prev, [res.member_id]: res.temporary_password }));
            }
            invalidateAll();
          }}
        />
      )}

      {/* ── MODAL: CREATED CREDENTIALS CARD ── */}
      {createdCreds && (
        <ModalShell title="Department Login Created" onClose={() => setCreatedCreds(null)}>
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-emerald-800 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Account provisioned and synced to Master Super Admin → Employers.
            </div>
            <div className="p-4 rounded-xl border space-y-2 font-mono-num" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
              <div><span className="opacity-60">Portal:</span> <strong>http://127.0.0.1:5194/login</strong></div>
              <div><span className="opacity-60">Name:</span> <strong>{createdCreds.full_name}</strong></div>
              <div><span className="opacity-60">Email:</span> <strong>{createdCreds.email}</strong></div>
              <div><span className="opacity-60">Password:</span> <strong>{createdCreds.temporary_password}</strong></div>
              <div><span className="opacity-60">Department:</span> <strong>{createdCreds.department_name} / {createdCreds.subteam_name || 'Core'}</strong></div>
              {createdCreds.license_key && <div><span className="opacity-60">License Key:</span> <strong style={{ color: 'var(--hs-saffron)' }}>{createdCreds.license_key}</strong></div>}
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  copy(
                    `Portal: http://127.0.0.1:5194/login\nEmail: ${createdCreds.email}\nPassword: ${createdCreds.temporary_password}\nDepartment: ${createdCreds.department_name} / ${createdCreds.subteam_name || 'Core'}${createdCreds.license_key ? `\nLicense: ${createdCreds.license_key}` : ''}`,
                    'Login card copied!'
                  )
                }
              >
                <Copy className="w-3.5 h-3.5" /> Copy Login Card
              </Button>
              <Button variant="saffron" size="sm" onClick={() => setCreatedCreds(null)}>Done</Button>
            </div>
          </div>
        </ModalShell>
      )}

      {/* ── MODAL: EDIT ACCOUNT & SECURITY PERMISSIONS ── */}
      {editAccModal && (
        <EditAccountModal
          account={editAccModal}
          departments={departments}
          rolePresets={rolePresets}
          permGroups={permGroups}
          onClose={() => setEditAccModal(null)}
          onDone={() => { setEditAccModal(null); invalidateAll(); }}
        />
      )}

      {/* ── MODAL: RESET PASSWORD ── */}
      {resetPwModal && (
        <ResetPasswordModal
          account={resetPwModal}
          onClose={() => setResetPwModal(null)}
          onReset={(res) => {
            if (res?.member_id && res?.temporary_password) {
              setSessionPasswords((prev) => ({ ...prev, [res.member_id]: res.temporary_password }));
              setRevealedIds((prev) => ({ ...prev, [res.member_id]: true }));
            }
            setResetPwModal(null);
            toast('Password reset! Visible in Logins tab for this session.', 'success');
            invalidateAll();
          }}
        />
      )}

      {/* ── MODAL: ASSIGN EXISTING EMPLOYEE ── */}
      {assignModal && (
        <AssignEmployeeModal
          accounts={accounts}
          deptId={assignModal.deptId}
          subteamId={assignModal.subteamId}
          onClose={() => setAssignModal(null)}
          onDone={() => { setAssignModal(null); invalidateAll(); }}
        />
      )}
    </div>
  );
};

/* ─────────────────────────────────────────────────────────────────────────── */
/* Reusable Modal Shell & Form Modals                                          */
/* ─────────────────────────────────────────────────────────────────────────── */

const ModalShell: React.FC<{ title: string; onClose: () => void; wide?: boolean; children: React.ReactNode }> = ({ title, onClose, wide, children }) => (
  <div className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
    <div
      className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'} max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden`}
      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
        <h3 className="font-extrabold text-sm">{title}</h3>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-black/[0.06]"><X className="w-4 h-4" /></button>
      </div>
      <div className="p-5 overflow-y-auto">{children}</div>
    </div>
  </div>
);

const DeptFormModal: React.FC<{ mode: 'create' | 'edit'; dept?: any; onClose: () => void; onDone: () => void }> = ({ mode, dept, onClose, onDone }) => {
  const { toast } = useToast();
  const [name, setName] = useState(dept?.name || '');
  const [code, setCode] = useState(dept?.code || '');
  const [kind, setKind] = useState(dept?.kind || 'custom');
  const [color, setColor] = useState(dept?.color || DEPT_COLORS[0]);
  const [description, setDescription] = useState(dept?.description || '');

  const mut = useMutation({
    mutationFn: () =>
      mode === 'create'
        ? api.post('/employers/dept-access/departments', { name, code, kind, color, description })
        : api.put(`/employers/dept-access/departments/${dept.id}`, { name, code, kind, color, description }),
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  return (
    <ModalShell title={mode === 'create' ? 'Create Department' : `Edit ${dept.name}`} onClose={onClose}>
      <div className="space-y-3 text-xs">
        <div>
          <label className="font-bold block mb-1">Department Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Finance, Operations, Legal" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-bold block mb-1">Code</label>
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="FIN" className="w-full px-3 py-2 rounded-xl border font-mono-num outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
          </div>
          <div>
            <label className="font-bold block mb-1">Department Type</label>
            <select value={kind} onChange={(e) => setKind(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
              <option value="custom">Custom Department</option>
              <option value="it">IT Team</option>
              <option value="hr">HR Team</option>
            </select>
          </div>
        </div>
        <div>
          <label className="font-bold block mb-1">Color</label>
          <div className="flex gap-2">
            {DEPT_COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)} className="w-7 h-7 rounded-full border-2 flex items-center justify-center" style={{ backgroundColor: c, borderColor: color === c ? '#0F172A' : 'transparent' }}>
                {color === c && <Check className="w-3.5 h-3.5 text-white" />}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="font-bold block mb-1">Description</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button variant="saffron" size="sm" loading={mut.isPending} onClick={() => mut.mutate()}>
            {mode === 'create' ? 'Create' : 'Save Changes'}
          </Button>
        </div>
      </div>
    </ModalShell>
  );
};

const SubteamFormModal: React.FC<{ mode: 'create' | 'edit'; deptId: string; subteam?: any; rolePresets: any[]; onClose: () => void; onDone: () => void }> = ({ mode, deptId, subteam, rolePresets, onClose, onDone }) => {
  const { toast } = useToast();
  const [name, setName] = useState(subteam?.name || '');
  const [code, setCode] = useState(subteam?.code || '');
  const [description, setDescription] = useState(subteam?.description || '');
  const [defaultRole, setDefaultRole] = useState(subteam?.default_role_code || 'employee');
  const [isLicensedTa, setIsLicensedTa] = useState(!!subteam?.is_licensed_ta);

  const mut = useMutation({
    mutationFn: () => {
      const preset = rolePresets.find((r) => r.code === defaultRole);
      const body = { name, code, description, is_licensed_ta: isLicensedTa, default_role_code: defaultRole, default_permissions: preset?.permissions || ['company:view'] };
      return mode === 'create'
        ? api.post(`/employers/dept-access/departments/${deptId}/subteams`, body)
        : api.put(`/employers/dept-access/subteams/${subteam.id}`, body);
    },
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  return (
    <ModalShell title={mode === 'create' ? 'Add Subteam' : `Edit ${subteam.name}`} onClose={onClose}>
      <div className="space-y-3 text-xs">
        <div>
          <label className="font-bold block mb-1">Subteam Name</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Technical Recruiting, Cloud Ops" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-bold block mb-1">Subteam Code</label>
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="TREC" className="w-full px-3 py-2 rounded-xl border font-mono-num outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
          </div>
          <div>
            <label className="font-bold block mb-1">Default Role</label>
            <select value={defaultRole} onChange={(e) => setDefaultRole(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
              {rolePresets.map((rp) => <option key={rp.code} value={rp.code}>{rp.label}</option>)}
            </select>
          </div>
        </div>
        <label className="flex items-center gap-2 font-semibold">
          <input type="checkbox" checked={isLicensedTa} onChange={(e) => setIsLicensedTa(e.target.checked)} />
          License-controlled TA / Recruiter subteam (HS-TAD / HS-REC)
        </label>
        <div>
          <label className="font-bold block mb-1">Description</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button variant="saffron" size="sm" loading={mut.isPending} onClick={() => mut.mutate()}>
            {mode === 'create' ? 'Add Subteam' : 'Save'}
          </Button>
        </div>
      </div>
    </ModalShell>
  );
};

const CreateDeptLoginModal: React.FC<{
  departments: any[];
  rolePresets: any[];
  permGroups: Record<string, any[]>;
  roleLicenses: any;
  initialDeptId?: string;
  initialSubteamId?: string;
  onClose: () => void;
  onCreated: (res: any) => void;
}> = ({ departments, rolePresets, permGroups, roleLicenses, initialDeptId, initialSubteamId, onClose, onCreated }) => {
  const { toast } = useToast();
  const [deptId, setDeptId] = useState(initialDeptId || departments[0]?.id || '');
  const selectedDept = departments.find((d) => d.id === deptId);
  const [subteamId, setSubteamId] = useState(initialSubteamId || selectedDept?.subteams?.[0]?.id || '');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState(() => genPassword(12));
  const [roleCode, setRoleCode] = useState('it_admin');
  const [title, setTitle] = useState('');
  const [accessLevel, setAccessLevel] = useState('member');
  const [perms, setPerms] = useState<string[]>(() => rolePresets.find((r) => r.code === 'it_admin')?.permissions || ['company:view']);

  const applyRolePreset = (code: string) => {
    setRoleCode(code);
    const preset = rolePresets.find((r) => r.code === code);
    if (preset) setPerms(preset.permissions);
  };

  const togglePerm = (code: string) =>
    setPerms((prev) => (prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]));

  const mut = useMutation({
    mutationFn: () =>
      api.post('/employers/dept-access/accounts', {
        full_name: fullName, email, password, department_id: deptId, subteam_id: subteamId || null,
        role_code: roleCode, title, access_level: accessLevel, security_permissions: perms,
      }),
    onSuccess: (r) => { toast(r.message, 'success'); onCreated(r.data); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const quota = roleCode === 'ta_director' ? roleLicenses.ta_director : roleCode === 'recruiter' ? roleLicenses.recruiter : null;

  return (
    <ModalShell title="Create Separate Department Login" wide onClose={onClose}>
      <div className="space-y-4 text-xs">
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="font-bold block mb-1">Full Name</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Rohan Verma" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
          </div>
          <div>
            <label className="font-bold block mb-1">Login Email</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="it-lead@company.com" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
          </div>
          <div>
            <label className="font-bold block mb-1">Department</label>
            <select
              value={deptId}
              onChange={(e) => {
                setDeptId(e.target.value);
                const nextD = departments.find((d) => d.id === e.target.value);
                const firstSt = nextD?.subteams?.[0];
                setSubteamId(firstSt?.id || '');
                if (firstSt?.default_role_code) applyRolePreset(firstSt.default_role_code);
              }}
              className="w-full px-3 py-2 rounded-xl border font-bold outline-none"
              style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}
            >
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="font-bold block mb-1">Subteam</label>
            <select
              value={subteamId}
              onChange={(e) => {
                setSubteamId(e.target.value);
                const st = selectedDept?.subteams?.find((s: any) => s.id === e.target.value);
                if (st?.default_role_code) applyRolePreset(st.default_role_code);
              }}
              className="w-full px-3 py-2 rounded-xl border font-bold outline-none"
              style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}
            >
              {(selectedDept?.subteams || []).map((st: any) => <option key={st.id} value={st.id}>{st.name}</option>)}
            </select>
          </div>
          <div>
            <label className="font-bold block mb-1">Role Preset</label>
            <select value={roleCode} onChange={(e) => applyRolePreset(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
              {rolePresets.map((rp) => <option key={rp.code} value={rp.code}>{rp.label}</option>)}
            </select>
            {quota && (
              <div className="text-[10.5px] mt-1 font-semibold" style={{ color: quota.at_limit ? 'var(--hs-rose)' : 'var(--hs-jade)' }}>
                Seat quota: {quota.used_seats} / {quota.licensed_seats === -1 ? '∞' : quota.licensed_seats} ({quota.key_prefix})
              </div>
            )}
          </div>
          <div>
            <label className="font-bold block mb-1">Temporary Password</label>
            <div className="flex gap-1.5">
              <input value={password} onChange={(e) => setPassword(e.target.value)} className="flex-1 px-3 py-2 rounded-xl border font-mono-num outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
              <Button size="sm" variant="outline" onClick={() => setPassword(genPassword(12))}>Gen</Button>
            </div>
          </div>
          <div>
            <label className="font-bold block mb-1">Designation / Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. IT Security Lead" className="w-full px-3 py-2 rounded-xl border outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
          </div>
          <div>
            <label className="font-bold block mb-1">Access Level</label>
            <select value={accessLevel} onChange={(e) => setAccessLevel(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
              <option value="lead">Department / Subteam Lead</option>
              <option value="admin">Department Admin</option>
              <option value="member">Member</option>
              <option value="viewer">Read-Only Viewer</option>
            </select>
          </div>
        </div>

        {/* Security Permissions Picker */}
        <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-xs">Security Permissions ({perms.length} selected)</span>
            <button type="button" onClick={() => setPerms([])} className="text-[11px] font-bold hover:underline" style={{ color: 'var(--hs-muted)' }}>Clear</button>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 max-h-52 overflow-y-auto pr-1">
            {Object.entries(permGroups).map(([group, items]) => (
              <div key={group} className="p-2.5 rounded-xl border space-y-1.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{group}</div>
                {items.map((p) => (
                  <label key={p.code} className="flex items-start gap-2 cursor-pointer text-[11px]">
                    <input type="checkbox" checked={perms.includes(p.code)} onChange={() => togglePerm(p.code)} className="mt-0.5" />
                    <span><strong>{p.label}</strong> <span className="font-mono-num opacity-60">({p.code})</span></span>
                  </label>
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button variant="saffron" size="sm" loading={mut.isPending} onClick={() => mut.mutate()}>
            Create Login &amp; Assign Permissions
          </Button>
        </div>
      </div>
    </ModalShell>
  );
};

const EditAccountModal: React.FC<{ account: any; departments: any[]; rolePresets: any[]; permGroups: Record<string, any[]>; onClose: () => void; onDone: () => void }> = ({ account, departments, rolePresets, permGroups, onClose, onDone }) => {
  const { toast } = useToast();
  const [deptId, setDeptId] = useState(account.department_id || departments[0]?.id || '');
  const selectedDept = departments.find((d) => d.id === deptId);
  const [subteamId, setSubteamId] = useState(account.subteam_id || '');
  const [roleCode, setRoleCode] = useState(account.role_code || 'employee');
  const [accessLevel, setAccessLevel] = useState(account.access_level || 'member');
  const [perms, setPerms] = useState<string[]>(account.security_permissions || []);

  const togglePerm = (code: string) =>
    setPerms((prev) => (prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]));

  const mut = useMutation({
    mutationFn: () =>
      api.put(`/employers/dept-access/accounts/${account.member_id}`, {
        department_id: deptId, subteam_id: subteamId || '', role_code: roleCode,
        access_level: accessLevel, security_permissions: perms,
      }),
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  return (
    <ModalShell title={`Edit Access & Permissions · ${account.full_name}`} wide onClose={onClose}>
      <div className="space-y-4 text-xs">
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="font-bold block mb-1">Department</label>
            <select value={deptId} onChange={(e) => { setDeptId(e.target.value); setSubteamId(''); }} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="font-bold block mb-1">Subteam</label>
            <select value={subteamId} onChange={(e) => setSubteamId(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
              <option value="">Core / Unassigned</option>
              {(selectedDept?.subteams || []).map((st: any) => <option key={st.id} value={st.id}>{st.name}</option>)}
            </select>
          </div>
          <div>
            <label className="font-bold block mb-1">Role</label>
            <select value={roleCode} disabled={account.role_code === 'employer_owner'} onChange={(e) => setRoleCode(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none disabled:opacity-60" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
              {account.role_code === 'employer_owner' && <option value="employer_owner">Company Owner</option>}
              {rolePresets.map((rp) => <option key={rp.code} value={rp.code}>{rp.label}</option>)}
            </select>
          </div>
          <div>
            <label className="font-bold block mb-1">Access Level</label>
            <select value={accessLevel} onChange={(e) => setAccessLevel(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
              <option value="lead">Lead</option>
              <option value="admin">Admin</option>
              <option value="member">Member</option>
              <option value="viewer">Viewer</option>
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 max-h-60 overflow-y-auto pr-1 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
          {Object.entries(permGroups).map(([group, items]) => (
            <div key={group} className="p-2.5 rounded-xl border space-y-1.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
              <div className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{group}</div>
              {items.map((p) => (
                <label key={p.code} className="flex items-start gap-2 cursor-pointer text-[11px]">
                  <input type="checkbox" checked={perms.includes(p.code)} onChange={() => togglePerm(p.code)} className="mt-0.5" />
                  <span><strong>{p.label}</strong></span>
                </label>
              ))}
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button variant="saffron" size="sm" loading={mut.isPending} onClick={() => mut.mutate()}>Save Access &amp; Permissions</Button>
        </div>
      </div>
    </ModalShell>
  );
};

const ResetPasswordModal: React.FC<{ account: any; onClose: () => void; onReset: (res: any) => void }> = ({ account, onClose, onReset }) => {
  const { toast } = useToast();
  const [password, setPassword] = useState(() => genPassword(12));
  const mut = useMutation({
    mutationFn: () => api.post(`/employers/dept-access/accounts/${account.member_id}/reset-password`, { password }),
    onSuccess: (r) => onReset(r.data),
    onError: (e: any) => toast(e.message, 'error'),
  });
  return (
    <ModalShell title={`Reset Password · ${account.email}`} onClose={onClose}>
      <div className="space-y-3 text-xs">
        <p style={{ color: 'var(--hs-muted)' }}>Active sessions for this account will be revoked immediately. Plaintext passwords are never stored in the database.</p>
        <div className="flex gap-2">
          <input value={password} onChange={(e) => setPassword(e.target.value)} className="flex-1 px-3 py-2 rounded-xl border font-mono-num outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }} />
          <Button size="sm" variant="outline" onClick={() => setPassword(genPassword(12))}>Generate</Button>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button variant="saffron" size="sm" loading={mut.isPending} onClick={() => mut.mutate()}>Reset Password</Button>
        </div>
      </div>
    </ModalShell>
  );
};

const AssignEmployeeModal: React.FC<{ accounts: any[]; deptId: string; subteamId?: string; onClose: () => void; onDone: () => void }> = ({ accounts, deptId, subteamId, onClose, onDone }) => {
  const { toast } = useToast();
  const [memberId, setMemberId] = useState(accounts[0]?.member_id || '');
  const mut = useMutation({
    mutationFn: () => api.post('/employers/dept-access/assign-employee', { member_id: memberId, department_id: deptId, subteam_id: subteamId || null }),
    onSuccess: (r) => { toast(r.message, 'success'); onDone(); },
    onError: (e: any) => toast(e.message, 'error'),
  });
  return (
    <ModalShell title="Assign Employee to Subteam" onClose={onClose}>
      <div className="space-y-3 text-xs">
        <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className="w-full px-3 py-2 rounded-xl border font-bold outline-none" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
          {accounts.map((a) => (
            <option key={a.member_id} value={a.member_id}>
              {a.full_name} ({a.email}) — {formatLabel(a.role_code)}
            </option>
          ))}
        </select>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button variant="saffron" size="sm" loading={mut.isPending} onClick={() => mut.mutate()}>Assign</Button>
        </div>
      </div>
    </ModalShell>
  );
};
