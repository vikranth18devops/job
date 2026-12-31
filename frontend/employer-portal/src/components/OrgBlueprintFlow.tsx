import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2, Eye, EyeOff, Minus, Plus, RotateCcw, Search, Trash2, UserPlus, X,
} from 'lucide-react';
import { api, Badge, Button, Input, Modal, Select, useAuth, useToast } from '@hiresphere/shared-ui';

interface AssignedEmployee {
  id: string;
  user_id?: string | null;
  name: string;
  email?: string | null;
  mobile?: string | null;
  location?: string | null;
  reports_to?: string | null;
}

interface BlueprintRole {
  id: string;
  name: string;
  enabled: boolean;
  assigned_employees?: AssignedEmployee[];
}

interface BlueprintDept {
  id: string;
  name: string;
  code: string;
  color: string;
  enabled: boolean;
  roles: BlueprintRole[];
}

const COLOR_SWATCHES = ['#4F46E5', '#10B981', '#2563EB', '#7C3AED', '#0891B2', '#0D9488', '#F97316', '#D97706', '#E11D48', '#0F172A'];

const RingGauge: React.FC<{ pct: number; color: string; label: string }> = ({ pct, color, label }) => {
  const r = 14;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = c - (clamped / 100) * c;
  return (
    <div className="relative w-9 h-9 shrink-0 flex items-center justify-center">
      <svg className="w-9 h-9 -rotate-90" viewBox="0 0 36 36">
        <circle cx="18" cy="18" r={r} fill="none" stroke="#E2E8F0" strokeWidth="3.5" />
        <circle
          cx="18" cy="18" r={r} fill="none" stroke={color} strokeWidth="3.5"
          strokeDasharray={c} strokeDashoffset={offset} strokeLinecap="round"
        />
      </svg>
      <span className="text-[8.5px] font-black font-mono-num text-slate-700 absolute">{label}</span>
    </div>
  );
};

export const OrgBlueprintFlow: React.FC<{
  ownerNode: React.ReactNode;
}> = ({ ownerNode }) => {
  const { toast } = useToast();
  const { user } = useAuth();
  const qc = useQueryClient();

  const [zoom, setZoom] = useState(1);
  const [drawerDeptId, setDrawerDeptId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showDisabled, setShowDisabled] = useState(true);
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [selectedEmpInfo, setSelectedEmpInfo] = useState<{
    emp: AssignedEmployee;
    role: BlueprintRole;
    dept: BlueprintDept;
  } | null>(null);

  const [deptDraft, setDeptDraft] = useState({ name: '', code: '', color: '#4F46E5' });
  const [roleDraft, setRoleDraft] = useState({ deptId: '', name: '' });
  const [mapDraft, setMapDraft] = useState({
    deptId: '',
    roleId: '',
    userId: '',
    employeeName: '',
    employeeEmail: '',
    employeeMobile: '',
    employeeLocation: '',
    reportsTo: '',
  });

  const bpQ = useQuery({
    queryKey: ['emp-org-blueprint'],
    queryFn: () => api.get('/employers/org-blueprint'),
  });
  const teamQ = useQuery({
    queryKey: ['emp-team'],
    queryFn: () => api.get('/employers/team'),
  });

  const departments: BlueprintDept[] = bpQ.data?.data?.departments || [];
  const teamMembers: any[] = teamQ.data?.data?.members || teamQ.data?.data || [];

  const refresh = () => qc.invalidateQueries({ queryKey: ['emp-org-blueprint'] });

  const createDeptMut = useMutation({
    mutationFn: () => api.post('/employers/org-blueprint/departments', deptDraft),
    onSuccess: (r: any) => {
      toast(r?.message || 'Department created', 'success');
      if (r?.data?.id) setDrawerDeptId(r.data.id);
      setDeptModalOpen(false);
      setDeptDraft({ name: '', code: '', color: '#4F46E5' });
      refresh();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const toggleDeptMut = useMutation({
    mutationFn: (d: BlueprintDept) =>
      api.put(`/employers/org-blueprint/departments/${d.id}`, { enabled: !d.enabled }),
    onSuccess: (r: any) => {
      toast(r?.message || 'Department updated', 'success');
      refresh();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const deleteDeptMut = useMutation({
    mutationFn: (deptId: string) => api.del(`/employers/org-blueprint/departments/${deptId}`),
    onSuccess: (r: any) => {
      toast(r?.message || 'Department deleted', 'info');
      setDrawerDeptId(null);
      refresh();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const createRoleMut = useMutation({
    mutationFn: () =>
      api.post(`/employers/org-blueprint/departments/${roleDraft.deptId}/roles`, { name: roleDraft.name }),
    onSuccess: (r: any) => {
      toast(r?.message || 'Role added', 'success');
      setDrawerDeptId(roleDraft.deptId);
      setRoleModalOpen(false);
      setRoleDraft({ deptId: '', name: '' });
      refresh();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const toggleRoleMut = useMutation({
    mutationFn: ({ deptId, role }: { deptId: string; role: BlueprintRole }) =>
      api.put(`/employers/org-blueprint/departments/${deptId}/roles/${role.id}`, { enabled: !role.enabled }),
    onSuccess: (r: any) => {
      toast(r?.message || 'Role updated', 'success');
      refresh();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const deleteRoleMut = useMutation({
    mutationFn: ({ deptId, roleId }: { deptId: string; roleId: string }) =>
      api.del(`/employers/org-blueprint/departments/${deptId}/roles/${roleId}`),
    onSuccess: (r: any) => {
      toast(r?.message || 'Role deleted', 'info');
      refresh();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const assignEmpMut = useMutation({
    mutationFn: () =>
      api.post(`/employers/org-blueprint/departments/${mapDraft.deptId}/roles/${mapDraft.roleId}/assign`, {
        user_id: mapDraft.userId || undefined,
        employee_name: mapDraft.employeeName.trim(),
        employee_email: mapDraft.employeeEmail.trim() || undefined,
        employee_mobile: mapDraft.employeeMobile.trim() || undefined,
        employee_location: mapDraft.employeeLocation.trim() || undefined,
        reports_to: mapDraft.reportsTo.trim() || undefined,
      }),
    onSuccess: (r: any) => {
      toast(r?.message || 'Employee mapped to role', 'success');
      setDrawerDeptId(mapDraft.deptId);
      setMapModalOpen(false);
      setMapDraft({ deptId: '', roleId: '', userId: '', employeeName: '', employeeEmail: '', employeeMobile: '', employeeLocation: '', reportsTo: '' });
      refresh();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const unassignEmpMut = useMutation({
    mutationFn: ({ deptId, roleId, assignId }: { deptId: string; roleId: string; assignId: string }) =>
      api.del(`/employers/org-blueprint/departments/${deptId}/roles/${roleId}/assign/${assignId}`),
    onSuccess: (r: any) => {
      toast(r?.message || 'Employee unmapped', 'info');
      refresh();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const visibleDepartments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return departments
      .filter((d) => showDisabled || d.enabled)
      .filter((d) => {
        if (!q) return true;
        return (
          d.name.toLowerCase().includes(q) ||
          d.code.toLowerCase().includes(q) ||
          (d.roles || []).some(
            (r) =>
              r.name.toLowerCase().includes(q) ||
              (r.assigned_employees || []).some((e) => e.name.toLowerCase().includes(q))
          )
        );
      });
  }, [departments, search, showDisabled]);

  const drawerDept = departments.find((d) => d.id === drawerDeptId) || null;
  const allRoleLabels = useMemo(() => {
    const list: string[] = ['Owner & Admin'];
    departments.forEach((d) => (d.roles || []).forEach((r) => list.push(`${r.name} (${d.code})`)));
    return list;
  }, [departments]);

  const directReportsCount = useMemo(() => {
    const map: Record<string, number> = {};
    departments.forEach((d) =>
      (d.roles || []).forEach((r) =>
        (r.assigned_employees || []).forEach((e) => {
          const mgr = (e.reports_to || '').trim();
          if (mgr) map[mgr] = (map[mgr] || 0) + 1;
        })
      )
    );
    return map;
  }, [departments]);

  const ownerReportsCount = directReportsCount['Owner & Admin'] || 0;

  const openAddRoleFor = (deptId?: string) => {
    setRoleDraft({ deptId: deptId || drawerDeptId || departments[0]?.id || '', name: '' });
    setRoleModalOpen(true);
  };

  const openMapEmployee = (deptId?: string, roleId?: string) => {
    const dId = deptId || drawerDeptId || departments[0]?.id || '';
    const dObj = departments.find((x) => x.id === dId);
    const rId = roleId || dObj?.roles?.[0]?.id || '';
    setMapDraft({
      deptId: dId,
      roleId: rId,
      userId: '',
      employeeName: '',
      employeeEmail: '',
      employeeMobile: '',
      employeeLocation: user?.company?.city || '',
      reportsTo: 'Owner & Admin',
    });
    setMapModalOpen(true);
  };

  const mapSelectedDept = departments.find((d) => d.id === mapDraft.deptId);

  return (
    <div className="space-y-4">
      {/* Interactive Org Chart Canvas with Floating Zoom & Toolbar */}
      <div
        className="relative rounded-3xl border border-slate-200 overflow-hidden shadow-inner min-h-[600px]"
        style={{
          backgroundColor: '#F6F8FB',
          backgroundImage: 'radial-gradient(rgba(15,23,42,0.08) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        {/* Floating Top-Left Search & View Controls */}
        <div className="absolute top-4 left-4 z-20 flex flex-wrap items-center gap-2">
          <div className="relative bg-white/95 backdrop-blur-md rounded-full border border-slate-200 shadow-sm">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find dept or role..."
              className="pl-8 pr-3 py-1.5 rounded-full bg-transparent text-xs outline-none w-44"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowDisabled((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 bg-white/95 backdrop-blur-md shadow-sm text-[11px] font-bold hover:bg-slate-50"
          >
            {showDisabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
            {showDisabled ? 'All' : 'Active'}
          </button>
        </div>

        {/* Floating Top-Right Actions */}
        <div className="absolute top-4 right-4 z-20 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setDeptModalOpen(true)}>
            <Building2 className="w-3.5 h-3.5" /> + Dept
          </Button>
          <Button size="sm" variant="saffron" onClick={() => openMapEmployee()} disabled={departments.length === 0}>
            <UserPlus className="w-3.5 h-3.5" /> Map Employee
          </Button>
        </div>

        {/* Floating Bottom-Right Zoom Pill */}
        <div className="absolute bottom-4 right-4 z-20 flex items-center gap-1 bg-white/95 backdrop-blur-md border border-slate-200 rounded-full p-1 shadow-md">
          <button type="button" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.1).toFixed(2)))} className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center" title="Zoom out">
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10.5px] font-mono font-bold px-1.5 text-slate-600">{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(1.3, +(z + 0.1).toFixed(2)))} className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center" title="Zoom in">
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => setZoom(1)} className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center" title="Reset zoom">
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>

        {/* Zoomable Flowchart Canvas */}
        <div className="overflow-auto px-6 pt-20 pb-16 flex justify-center">
          <div
            className="transition-transform duration-200 origin-top flex flex-col items-center"
            style={{ transform: `scale(${zoom})`, minWidth: 920 }}
          >
            {/* Top Root Node + Live Direct Reports Count */}
            <div className="relative z-10 flex flex-col items-center gap-1.5">
              {ownerNode}
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[10px] font-mono font-bold text-indigo-700 shadow-sm">
                {ownerReportsCount} direct {ownerReportsCount === 1 ? 'report' : 'reports'}
              </span>
            </div>

            {/* Always-Visible Single-Line Department Row + Below-Line Selected Tree Flow */}
            {(() => {
              const count = Math.max(1, visibleDepartments.length);
              const cardW = 142;
              const gap = 10;
              const totalW = count * cardW + (count - 1) * gap;
              const centerX = totalW / 2;
              const targets = visibleDepartments.map((_, i) => i * (cardW + gap) + cardW / 2);

              return (
                <>
                  {/* Owner → Single-Line Departments Connectors */}
                  {visibleDepartments.length > 0 && (
                    <svg width={totalW} height="48" viewBox={`0 0 ${totalW} 48`} className="overflow-visible pointer-events-none">
                      <path d={`M ${centerX} 0 L ${centerX} 18`} stroke="#CBD5E1" strokeWidth="2" fill="none" />
                      {targets.map((tx, i) => {
                        const d = visibleDepartments[i];
                        const isSel = drawerDept?.id === d?.id;
                        return (
                          <path
                            key={i}
                            d={`M ${centerX} 18 C ${centerX} 34, ${tx} 14, ${tx} 48`}
                            stroke={isSel ? d.color : d?.enabled ? `${d.color}66` : '#CBD5E1'}
                            strokeWidth={isSel ? 2.6 : 1.6}
                            fill="none"
                          />
                        );
                      })}
                    </svg>
                  )}

                  {/* Minimal Single-Line Department Grid */}
                  {bpQ.isLoading ? (
                    <div className="py-16 text-xs text-slate-500">Loading organization chart...</div>
                  ) : (
                    <div className="flex flex-nowrap items-stretch" style={{ width: totalW, gap }}>
                      {visibleDepartments.map((d) => {
                        const roles = d.roles || [];
                        const activeRoles = roles.filter((r) => r.enabled).length;
                        const mappedCount = roles.reduce((acc, r) => acc + (r.assigned_employees || []).length, 0);
                        const isSelected = drawerDept?.id === d.id;

                        return (
                          <div
                            key={d.id}
                            onClick={() => setDrawerDeptId(isSelected ? null : d.id)}
                            style={{
                              width: cardW,
                              borderColor: isSelected ? d.color : undefined,
                              boxShadow: isSelected ? `0 10px 24px -10px ${d.color}66` : undefined,
                            }}
                            className={`group shrink-0 cursor-pointer rounded-2xl bg-white border transition-all duration-200 overflow-hidden flex flex-col justify-between ${
                              isSelected ? 'border-2 -translate-y-1' : 'border-slate-200/90 shadow-sm hover:shadow-md hover:-translate-y-0.5'
                            } ${!d.enabled ? 'opacity-50' : ''}`}
                          >
                            <div className="h-1.5 w-full" style={{ backgroundColor: d.enabled ? d.color : '#94A3B8' }} />
                            <div className="p-3 space-y-2">
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className="text-[9px] font-mono font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full text-white"
                                  style={{ backgroundColor: d.enabled ? d.color : '#94A3B8' }}
                                >
                                  {d.code}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); toggleDeptMut.mutate(d); }}
                                  className={`w-6 h-3.5 rounded-full p-0.5 transition-colors ${d.enabled ? 'bg-emerald-500' : 'bg-slate-300'}`}
                                  title={d.enabled ? 'Disable' : 'Enable'}
                                >
                                  <span className={`block w-2.5 h-2.5 rounded-full bg-white shadow transition-transform ${d.enabled ? 'translate-x-2.5' : 'translate-x-0'}`} />
                                </button>
                              </div>

                              <h4 className={`font-extrabold text-[11px] leading-snug line-clamp-2 min-h-[1.95rem] ${!d.enabled ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                                {d.name.replace(/\s+Department$/i, '')}
                              </h4>

                              <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[9.5px] font-mono-num text-slate-500">
                                <span>{activeRoles} roles</span>
                                <span className="font-bold text-emerald-600">{mappedCount} map</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Inline Tree Flow Directly Below Selected Department */}
                  {drawerDept && (() => {
                    const selIdx = visibleDepartments.findIndex((x) => x.id === drawerDept.id);
                    const selX = selIdx >= 0 ? targets[selIdx] : centerX;
                    const roles = (drawerDept.roles || []).filter((r) => {
                      if (!showDisabled && !r.enabled) return false;
                      const ql = search.trim().toLowerCase();
                      if (!ql) return true;
                      return (
                        r.name.toLowerCase().includes(ql) ||
                        (r.assigned_employees || []).some((e) => e.name.toLowerCase().includes(ql))
                      );
                    });
                    const fanCols = Math.min(4, Math.max(1, roles.length));
                    const roleTargets =
                      fanCols === 1 ? [460]
                        : fanCols === 2 ? [240, 680]
                          : fanCols === 3 ? [160, 460, 760]
                            : [115, 345, 575, 805];

                    return (
                      <div className="flex flex-col items-center w-full">
                        {/* Curved Connector from Clicked Department Card Down to Focused Tree */}
                        <svg width={totalW} height="48" viewBox={`0 0 ${totalW} 48`} className="overflow-visible pointer-events-none">
                          <path
                            d={`M ${selX} 0 C ${selX} 26, ${centerX} 18, ${centerX} 48`}
                            stroke={drawerDept.enabled ? drawerDept.color : '#94A3B8'}
                            strokeWidth="2.5"
                            fill="none"
                          />
                          <circle cx={selX} cy="0" r="4" fill={drawerDept.enabled ? drawerDept.color : '#94A3B8'} />
                        </svg>

                        {/* Focused Department Header Pill */}
                        <div
                          className="w-[620px] rounded-2xl bg-white border-2 shadow-md px-4 py-3 flex items-center justify-between gap-3"
                          style={{ borderColor: drawerDept.enabled ? drawerDept.color : '#94A3B8' }}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="px-2.5 py-1 rounded-lg font-mono text-[11px] font-black text-white shrink-0"
                              style={{ backgroundColor: drawerDept.enabled ? drawerDept.color : '#94A3B8' }}
                            >
                              {drawerDept.code}
                            </span>
                            <div className="min-w-0">
                              <div className="font-extrabold text-sm text-slate-900 truncate">{drawerDept.name}</div>
                              <div className="text-[10.5px] font-mono text-slate-500">
                                {(drawerDept.roles || []).filter((r) => r.enabled).length}/{(drawerDept.roles || []).length} roles active
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button size="sm" variant="outline" onClick={() => openAddRoleFor(drawerDept.id)}>
                              <Plus className="w-3.5 h-3.5" /> Add Role
                            </Button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Delete department "${drawerDept.name}"?`)) deleteDeptMut.mutate(drawerDept.id);
                              }}
                              className="p-1.5 rounded-lg border border-slate-200 text-rose-500 hover:bg-rose-50"
                              title="Delete department"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDrawerDeptId(null)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100"
                              title="Close tree"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Curved Fan Connectors to Roles */}
                        {roles.length > 0 && (
                          <svg width="920" height="48" viewBox="0 0 920 48" className="overflow-visible pointer-events-none">
                            <path d="M 460 0 L 460 18" stroke={drawerDept.enabled ? `${drawerDept.color}99` : '#CBD5E1'} strokeWidth="2" fill="none" />
                            {roleTargets.map((tx, i) => (
                              <path
                                key={i}
                                d={`M 460 18 C 460 32, ${tx} 14, ${tx} 48`}
                                stroke={drawerDept.enabled ? `${drawerDept.color}88` : '#CBD5E1'}
                                strokeWidth="1.8"
                                fill="none"
                              />
                            ))}
                          </svg>
                        )}

                        {/* Role Tree Nodes + Mapped Employee Child Cards */}
                        {roles.length === 0 ? (
                          <div className="mt-5 px-8 py-6 rounded-2xl bg-white border border-dashed border-slate-300 text-xs text-slate-500 text-center">
                            No roles in this department yet. Click <strong>+ Add Role</strong> above.
                          </div>
                        ) : (
                          <div className="w-[920px] grid grid-cols-4 gap-4 items-start">
                            {roles.map((role) => {
                              const assigned = role.assigned_employees || [];
                              const isOff = !role.enabled || !drawerDept.enabled;
                              return (
                                <div key={role.id} className="flex flex-col items-center">
                                  <div
                                    className={`w-full rounded-2xl bg-white border shadow-sm overflow-hidden transition hover:shadow-md ${isOff ? 'opacity-60' : ''}`}
                                    style={{ borderColor: isOff ? '#CBD5E1' : `${drawerDept.color}66` }}
                                  >
                                    <div className="h-1 w-full" style={{ backgroundColor: isOff ? '#94A3B8' : drawerDept.color }} />
                                    <div className="p-3 space-y-2">
                                      <div className="flex items-start justify-between gap-1.5">
                                        <div className="min-w-0">
                                          <div className={`text-xs font-extrabold leading-snug ${isOff ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                                            {role.name}
                                          </div>
                                          {(() => {
                                            const rKey = `${role.name} (${drawerDept.code})`;
                                            const cnt = directReportsCount[rKey] || directReportsCount[role.name] || 0;
                                            return cnt > 0 ? (
                                              <span className="inline-block mt-1 px-1.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-100 text-[9px] font-mono font-bold text-indigo-700">
                                                {cnt} {cnt === 1 ? 'report' : 'reports'}
                                              </span>
                                            ) : null;
                                          })()}
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => toggleRoleMut.mutate({ deptId: drawerDept.id, role })}
                                            className={`w-6 h-3.5 rounded-full p-0.5 transition-colors ${role.enabled ? 'bg-emerald-500' : 'bg-slate-300'}`}
                                          >
                                            <span className={`block w-2.5 h-2.5 rounded-full bg-white shadow transition-transform ${role.enabled ? 'translate-x-2.5' : 'translate-x-0'}`} />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (window.confirm(`Delete role "${role.name}"?`)) {
                                                deleteRoleMut.mutate({ deptId: drawerDept.id, roleId: role.id });
                                              }
                                            }}
                                            className="p-0.5 text-slate-400 hover:text-rose-600"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        </div>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => openMapEmployee(drawerDept.id, role.id)}
                                        className="w-full py-1 rounded-lg border border-dashed border-slate-200 hover:border-indigo-400 hover:text-indigo-700 text-[10px] font-bold text-slate-500 inline-flex items-center justify-center gap-1 transition"
                                      >
                                        <UserPlus className="w-3 h-3" /> Map Employee
                                      </button>
                                    </div>
                                  </div>

                                  {assigned.map((emp) => {
                                    const initials = emp.name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
                                    const empReports = directReportsCount[emp.name] || directReportsCount[`${role.name} (${drawerDept.code})`] || 0;
                                    const tooltipText = `${emp.name}\nRole: ${role.name}\nDept: ${drawerDept.name}\nEmail: ${emp.email || '—'}\nReports To: ${emp.reports_to || '—'}\nDirect Reports: ${empReports}`;
                                    return (
                                      <React.Fragment key={emp.id}>
                                        <div className="w-0.5 h-3.5" style={{ backgroundColor: `${drawerDept.color}77` }} />
                                        <div
                                          onClick={() => setSelectedEmpInfo({ emp, role, dept: drawerDept })}
                                          title={tooltipText}
                                          className="group/emp relative w-full rounded-xl bg-white border border-slate-200 hover:border-indigo-400 hover:shadow-md shadow-sm p-2 flex items-center justify-between gap-2 cursor-pointer transition"
                                        >
                                          <div className="flex items-center gap-2 min-w-0">
                                            <span
                                              className="w-6 h-6 rounded-full text-[9px] font-black text-white flex items-center justify-center shrink-0"
                                              style={{ backgroundColor: drawerDept.color }}
                                            >
                                              {initials}
                                            </span>
                                            <div className="min-w-0">
                                              <div className="text-[10.5px] font-bold text-slate-900 truncate flex items-center gap-1">
                                                <span className="truncate">{emp.name}</span>
                                                {(directReportsCount[emp.name] || 0) > 0 && (
                                                  <span className="px-1 py-0 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[8.5px] font-mono shrink-0">
                                                    {directReportsCount[emp.name]}↑
                                                  </span>
                                                )}
                                              </div>
                                              <div className="text-[9px] text-slate-500 truncate">
                                                {emp.reports_to ? `↳ ${emp.reports_to}` : emp.email || '—'}
                                              </div>
                                            </div>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              unassignEmpMut.mutate({ deptId: drawerDept.id, roleId: role.id, assignId: emp.id });
                                            }}
                                            className="p-0.5 text-slate-400 hover:text-rose-600 shrink-0"
                                            title="Unmap employee"
                                          >
                                            <X className="w-3 h-3" />
                                          </button>

                                          {/* Hover Quick Info Popover */}
                                          <div className="pointer-events-none opacity-0 group-hover/emp:opacity-100 transition-opacity duration-150 absolute left-1/2 -translate-x-1/2 bottom-full mb-2 z-50 w-56 rounded-xl bg-slate-900 text-white p-2.5 shadow-xl text-[10px] space-y-1">
                                            <div className="font-extrabold text-[11px] truncate">{emp.name}</div>
                                            <div className="text-slate-300 truncate">{role.name}</div>
                                            <div className="text-slate-400 truncate font-mono">{emp.email || 'No email'}</div>
                                            <div className="pt-1 border-t border-white/10 flex items-center justify-between text-[9.5px]">
                                              <span className="text-amber-300 truncate">↳ {emp.reports_to || 'Owner & Admin'}</span>
                                              <span className="text-emerald-300 font-mono shrink-0 ml-1">{empReports} rep</span>
                                            </div>
                                          </div>
                                        </div>
                                      </React.Fragment>
                                    );
                                  })}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Employee Profile Modal on Click */}
      {selectedEmpInfo && (() => {
        const { emp, role, dept } = selectedEmpInfo;
        const matchedMember = teamMembers.find(
          (m: any) =>
            (emp.user_id && String(m.user_id || m.id) === String(emp.user_id)) ||
            (emp.email && String(m.email || '').toLowerCase() === emp.email.toLowerCase())
        );
        const roleKey = `${role.name} (${dept.code})`;
        const directReportsList = departments.flatMap((d) =>
          (d.roles || []).flatMap((r) =>
            (r.assigned_employees || [])
              .filter((e) => e.reports_to === roleKey || e.reports_to === role.name || e.reports_to === emp.name)
              .map((e) => ({ ...e, roleName: r.name, deptCode: d.code }))
          )
        );
        const initials = emp.name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
        return (
          <Modal open={true} onClose={() => setSelectedEmpInfo(null)} title="Employee Profile & Reporting">
            <div className="space-y-4 text-xs">
              <div className="flex items-center gap-3.5 pb-3 border-b" style={{ borderColor: 'var(--hs-border)' }}>
                <span
                  className="w-12 h-12 rounded-2xl text-white font-black text-sm flex items-center justify-center shrink-0 shadow-sm"
                  style={{ backgroundColor: dept.color }}
                >
                  {initials}
                </span>
                <div className="min-w-0">
                  <div className="text-base font-extrabold truncate">{emp.name}</div>
                  <div className="font-semibold" style={{ color: dept.color }}>{role.name}</div>
                  <div className="text-[11px] font-mono" style={{ color: 'var(--hs-muted)' }}>{emp.email || matchedMember?.email || 'No email'}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Mobile Number</div>
                  <div className="font-bold font-mono-num mt-0.5">{emp.mobile || matchedMember?.mobile || '—'}</div>
                </div>
                <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Location</div>
                  <div className="font-bold mt-0.5">{emp.location || matchedMember?.city || user?.company?.city || '—'}</div>
                </div>
                <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Department</div>
                  <div className="font-bold mt-0.5">{dept.name} ({dept.code})</div>
                </div>
                <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Reports To</div>
                  <div className="font-bold mt-0.5">{emp.reports_to || 'Owner & Admin'}</div>
                </div>
                <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="text-[10px] font-bold uppercase text-slate-400">System Role</div>
                  <div className="font-bold mt-0.5 capitalize">{String(matchedMember?.role_code || 'Blueprint Member').replace(/_/g, ' ')}</div>
                </div>
                <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Account Status</div>
                  <div className="mt-0.5">
                    <Badge tone={matchedMember?.is_active === false ? 'rose' : 'jade'} dot>
                      {matchedMember?.is_active === false ? 'Inactive' : 'Active'}
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
                  Direct Reports ({directReportsList.length})
                </div>
                {directReportsList.length === 0 ? (
                  <div className="p-3 rounded-xl border border-dashed text-center text-[11px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                    No direct reports mapped yet.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {directReportsList.map((rep) => (
                      <div key={rep.id} className="px-3 py-2 rounded-lg border flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
                        <div>
                          <div className="font-bold">{rep.name}</div>
                          <div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{rep.roleName} ({rep.deptCode})</div>
                        </div>
                        <span className="text-[10px] font-mono" style={{ color: 'var(--hs-muted)' }}>{rep.email || '—'}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-between items-center pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    unassignEmpMut.mutate({ deptId: dept.id, roleId: role.id, assignId: emp.id });
                    setSelectedEmpInfo(null);
                  }}
                >
                  Unmap from Role
                </Button>
                <Button size="sm" variant="outline" onClick={() => setSelectedEmpInfo(null)}>Close</Button>
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* Modals */}
      <Modal open={deptModalOpen} onClose={() => setDeptModalOpen(false)} title="Create New Department">
        <form onSubmit={(e) => { e.preventDefault(); if (deptDraft.name.trim()) createDeptMut.mutate(); }} className="space-y-4 text-xs">
          <Input label="Department Name" placeholder="e.g., Product Management Department" value={deptDraft.name} onChange={(e) => setDeptDraft({ ...deptDraft, name: e.target.value })} required />
          <Input label="Short Code (optional)" placeholder="e.g., PROD" value={deptDraft.code} onChange={(e) => setDeptDraft({ ...deptDraft, code: e.target.value.toUpperCase() })} />
          <div className="space-y-1.5">
            <div className="font-semibold">Accent Color</div>
            <div className="flex flex-wrap gap-2">
              {COLOR_SWATCHES.map((c) => (
                <button key={c} type="button" onClick={() => setDeptDraft({ ...deptDraft, color: c })} className={`w-7 h-7 rounded-full border-2 transition ${deptDraft.color === c ? 'border-slate-900 scale-110' : 'border-white'}`} style={{ backgroundColor: c }} />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
            <Button size="sm" variant="outline" type="button" onClick={() => setDeptModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="saffron" type="submit" loading={createDeptMut.isPending}>Create Department</Button>
          </div>
        </form>
      </Modal>

      <Modal open={roleModalOpen} onClose={() => setRoleModalOpen(false)} title="Add Role to Department">
        <form onSubmit={(e) => { e.preventDefault(); if (roleDraft.deptId && roleDraft.name.trim()) createRoleMut.mutate(); }} className="space-y-4 text-xs">
          <Select label="Department" value={roleDraft.deptId} onChange={(e) => setRoleDraft({ ...roleDraft, deptId: e.target.value })} options={departments.map((d) => ({ value: d.id, label: d.name }))} />
          <Input label="Role Title" placeholder="e.g., Staff Software Engineer" value={roleDraft.name} onChange={(e) => setRoleDraft({ ...roleDraft, name: e.target.value })} required />
          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
            <Button size="sm" variant="outline" type="button" onClick={() => setRoleModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="saffron" type="submit" loading={createRoleMut.isPending}>Add Role</Button>
          </div>
        </form>
      </Modal>

      <Modal open={mapModalOpen} onClose={() => setMapModalOpen(false)} title="Map Employee & Reporting Hierarchy">
        <form onSubmit={(e) => { e.preventDefault(); if (mapDraft.deptId && mapDraft.roleId && mapDraft.employeeName.trim()) assignEmpMut.mutate(); }} className="space-y-3.5 text-xs">
          <Select
            label="Department"
            value={mapDraft.deptId}
            onChange={(e) => {
              const newDeptId = e.target.value;
              const dObj = departments.find((x) => x.id === newDeptId);
              setMapDraft({ ...mapDraft, deptId: newDeptId, roleId: dObj?.roles?.[0]?.id || '' });
            }}
            options={departments.map((d) => ({ value: d.id, label: d.name }))}
          />
          <Select label="Role" value={mapDraft.roleId} onChange={(e) => setMapDraft({ ...mapDraft, roleId: e.target.value })} options={(mapSelectedDept?.roles || []).map((r) => ({ value: r.id, label: r.name }))} />
          {teamMembers.length > 0 && (
            <Select
              label="Pick Existing Team Member (optional)"
              value={mapDraft.userId}
              onChange={(e) => {
                const uid = e.target.value;
                const m = teamMembers.find((x: any) => String(x.user_id || x.id) === uid);
                setMapDraft({
                  ...mapDraft,
                  userId: uid,
                  employeeName: m ? (m.full_name || m.email) : mapDraft.employeeName,
                  employeeEmail: m ? (m.email || '') : mapDraft.employeeEmail,
                });
              }}
              options={[
                { value: '', label: 'Enter employee manually...' },
                ...teamMembers.map((m: any) => ({ value: String(m.user_id || m.id), label: `${m.full_name || m.email} (${m.email})` })),
              ]}
            />
          )}
          <div className="grid sm:grid-cols-2 gap-2.5">
            <Input label="Employee Name" placeholder="e.g., Priya Sharma" value={mapDraft.employeeName} onChange={(e) => setMapDraft({ ...mapDraft, employeeName: e.target.value })} required />
            <Input label="Work Email (optional)" placeholder="priya@company.com" value={mapDraft.employeeEmail} onChange={(e) => setMapDraft({ ...mapDraft, employeeEmail: e.target.value })} />
            <Input label="Mobile Number (optional)" placeholder="+91 98765 43210" value={mapDraft.employeeMobile} onChange={(e) => setMapDraft({ ...mapDraft, employeeMobile: e.target.value })} />
            <Input label="Location (optional)" placeholder="e.g., Hyderabad" value={mapDraft.employeeLocation} onChange={(e) => setMapDraft({ ...mapDraft, employeeLocation: e.target.value })} />
          </div>
          <Select label="Reports To (Reporting Manager / Role)" value={mapDraft.reportsTo} onChange={(e) => setMapDraft({ ...mapDraft, reportsTo: e.target.value })} options={allRoleLabels.map((lbl) => ({ value: lbl, label: lbl }))} />
          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
            <Button size="sm" variant="outline" type="button" onClick={() => setMapModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="saffron" type="submit" loading={assignEmpMut.isPending}>Map Employee</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
