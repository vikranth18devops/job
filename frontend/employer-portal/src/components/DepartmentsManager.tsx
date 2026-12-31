import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase, Building2, Check, ChevronDown, ChevronUp, Crown, Pencil, Plus,
  ShieldCheck, Trash2, UserPlus, Users, X,
} from 'lucide-react';
import {
  api, Badge, Button, Card, Input, Modal, Select, Textarea, formatLabel, useToast,
} from '@hiresphere/shared-ui';

const DEPT_COLORS = ['#2563EB', '#059669', '#D97706', '#7C3AED', '#E11D48', '#0D9488', '#4F46E5', '#0F172A'];

interface RespItem {
  role_code: string;
  title: string;
  duties: string;
}

const PORTAL_ROLE_MATRIX = [
  {
    level: 'L1',
    role: 'Employer Owner',
    code: 'employer_owner',
    color: 'var(--hs-saffron)',
    scope: 'Full Company Governance',
    duties: 'Owns billing, licenses, company branding, verification, department creation/deletion, custom roles, and all hiring approvals.',
  },
  {
    level: 'L1',
    role: 'Employer Admin',
    code: 'employer_admin',
    color: 'var(--hs-saffron)',
    scope: 'Workspace Operations',
    duties: 'Manages team invites, department assignments, job moderation, integrations, and ATS stage templates.',
  },
  {
    level: 'L2',
    role: 'HR Manager',
    code: 'hr_manager',
    color: 'var(--hs-jade)',
    scope: 'Offers & Onboarding',
    duties: 'Releases offer letters, verifies candidate documents, manages onboarding checklists, and tracks department headcount goals.',
  },
  {
    level: 'L3',
    role: 'Hiring Manager',
    code: 'hiring_manager',
    color: 'var(--hs-orchid)',
    scope: 'Department Hiring Lead',
    duties: 'Approves department requisitions, reviews shortlisted profiles, leads calibration, and recommends final selections.',
  },
  {
    level: 'L4',
    role: 'Recruiter',
    code: 'recruiter',
    color: '#2563EB',
    scope: 'Sourcing & Pipeline',
    duties: 'Publishes jobs, screens resumes, advances pipeline stages, schedules interviews, and manages candidate communication.',
  },
  {
    level: 'L5',
    role: 'Interviewer',
    code: 'interviewer',
    color: 'var(--hs-ink)',
    scope: 'Evaluation Panel',
    duties: 'Conducts assigned technical or behavioral interviews and submits structured scorecards & hire recommendations.',
  },
];

export const DepartmentsManager: React.FC<{
  members: any[];
  customRoles: any[];
}> = ({ members, customRoles }) => {
  const qc = useQueryClient();
  const { toast } = useToast();

  const deptsQ = useQuery({
    queryKey: ['emp-departments'],
    queryFn: () => api.get('/employers/departments'),
  });

  const departments: any[] = deptsQ.data?.data || [];
  const unassigned = members.filter((m) => !m.department_id);

  const [expandedRespId, setExpandedRespId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<any | null>(null);
  const [draft, setDraft] = useState<{
    name: string;
    code: string;
    color: string;
    description: string;
    head_user_id: string;
    target_headcount: string;
    responsibilities: RespItem[];
  }>({
    name: '',
    code: '',
    color: '#2563EB',
    description: '',
    head_user_id: '',
    target_headcount: '',
    responsibilities: [],
  });

  // Assign members modal
  const [assignDept, setAssignDept] = useState<any | null>(null);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);

  // Delete department modal
  const [deleteDept, setDeleteDept] = useState<any | null>(null);
  const [reassignTarget, setReassignTarget] = useState<string>('');

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['emp-departments'] });
    qc.invalidateQueries({ queryKey: ['emp-team'] });
    qc.invalidateQueries({ queryKey: ['emp-team-sec'] });
    qc.invalidateQueries({ queryKey: ['emp-org-structure'] });
    qc.invalidateQueries({ queryKey: ['emp-comp'] });
    qc.invalidateQueries({ queryKey: ['emp-dash'] });
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        name: draft.name.trim(),
        code: draft.code.trim() || undefined,
        color: draft.color,
        description: draft.description.trim() || undefined,
        head_user_id: draft.head_user_id || undefined,
        target_headcount: draft.target_headcount ? Number(draft.target_headcount) : undefined,
        responsibilities: draft.responsibilities.filter((r) => r.title.trim() && r.duties.trim()),
      };
      return editingDept
        ? api.put(`/employers/departments/${editingDept.id}`, payload)
        : api.post('/employers/departments', payload);
    },
    onSuccess: (r) => {
      toast(r.message || 'Department saved!', 'success');
      setModalOpen(false);
      setEditingDept(null);
      invalidateAll();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const delMut = useMutation({
    mutationFn: () => {
      const qs =
        reassignTarget === '__REMOVE__'
          ? '?remove_members=true'
          : reassignTarget
            ? `?reassign_to=${encodeURIComponent(reassignTarget)}`
            : '';
      return api.del(`/employers/departments/${deleteDept.id}${qs}`);
    },
    onSuccess: (r) => {
      toast(r.message || 'Department removed', 'info');
      setDeleteDept(null);
      setReassignTarget('');
      invalidateAll();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const assignMut = useMutation({
    mutationFn: () =>
      api.post(`/employers/departments/${assignDept.id}/assign-members`, {
        member_ids: selectedMemberIds,
      }),
    onSuccess: (r) => {
      toast(r.message || 'Members assigned!', 'success');
      setAssignDept(null);
      setSelectedMemberIds([]);
      invalidateAll();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const removeFromDeptMut = useMutation({
    mutationFn: (memberId: string) =>
      api.post('/employers/departments/unassigned/assign-members', { member_ids: [memberId] }),
    onSuccess: () => {
      toast('Member moved to Unassigned', 'info');
      invalidateAll();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const openCreate = () => {
    setEditingDept(null);
    setDraft({
      name: '',
      code: '',
      color: DEPT_COLORS[departments.length % DEPT_COLORS.length],
      description: '',
      head_user_id: '',
      target_headcount: '6',
      responsibilities: [
        { role_code: 'hiring_manager', title: 'Department Hiring Lead', duties: 'Approve requisitions, shortlist candidates & own final hiring decisions.' },
        { role_code: 'recruiter', title: 'Department Talent Partner', duties: 'Publish roles, source profiles, manage pipeline stages & interview scheduling.' },
        { role_code: 'interviewer', title: 'Evaluation Panelist', duties: 'Conduct interviews and submit timely structured feedback scorecards.' },
      ],
    });
    setModalOpen(true);
  };

  const openEdit = (d: any) => {
    setEditingDept(d);
    setDraft({
      name: d.name || '',
      code: d.code || '',
      color: d.color || '#2563EB',
      description: d.description || '',
      head_user_id: d.head_user_id || '',
      target_headcount: d.target_headcount ? String(d.target_headcount) : '',
      responsibilities: Array.isArray(d.responsibilities) ? d.responsibilities.map((r: any) => ({ ...r })) : [],
    });
    setModalOpen(true);
  };

  const openAssign = (d: any) => {
    setAssignDept(d);
    setSelectedMemberIds((d.members || []).map((m: any) => m.id));
  };

  const roleOptions = [
    { value: 'employer_owner', label: 'Employer Owner' },
    { value: 'employer_admin', label: 'Employer Admin' },
    { value: 'hr_manager', label: 'HR Manager' },
    { value: 'hiring_manager', label: 'Hiring Manager' },
    { value: 'recruiter', label: 'Recruiter' },
    { value: 'interviewer', label: 'Interviewer' },
    ...customRoles.map((r) => ({ value: r.code, label: `Custom: ${r.name}` })),
  ];

  const assignedCount = members.length - unassigned.length;
  const openDeptJobs = departments.reduce((s, d) => s + Number(d.open_jobs_count || 0), 0);

  return (
    <div className="space-y-5">
      {/* Top Department KPI Strip & Add Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1">
          {[
            { label: 'Departments', val: departments.length, color: '#2563EB' },
            { label: 'Assigned Staff', val: assignedCount, color: '#059669' },
            { label: 'Unassigned', val: unassigned.length, color: '#D97706' },
            { label: 'Open Dept Jobs', val: openDeptJobs, color: '#7C3AED' },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-xl border px-3.5 py-2.5"
              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{k.label}</div>
              <div className="text-xl font-extrabold font-mono-num" style={{ color: k.color }}>{k.val}</div>
            </div>
          ))}
        </div>

        <Button variant="saffron" size="sm" onClick={openCreate} className="shrink-0">
          <Plus className="w-4 h-4" /> Add Department
        </Button>
      </div>

      {/* Department Cards Grid */}
      {deptsQ.isLoading ? (
        <Card className="p-8 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>Loading departments...</Card>
      ) : departments.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <Building2 className="w-8 h-8 mx-auto opacity-40" />
          <div className="text-sm font-bold">No departments configured yet</div>
          <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--hs-muted)' }}>
            Create departments like Engineering, Talent, Product, or Sales to assign department heads, team members, open jobs, and portal roles &amp; responsibilities.
          </p>
          <Button size="sm" variant="saffron" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" /> Create First Department
          </Button>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {departments.map((d: any) => {
            const accent = d.color || '#2563EB';
            const target = Number(d.target_headcount || 0);
            const pct = target > 0 ? Math.min(100, Math.round((d.members_count / target) * 100)) : 0;
            const respOpen = expandedRespId === d.id;
            const resps: RespItem[] = d.responsibilities || [];
            return (
              <Card key={d.id} className="p-0 overflow-hidden flex flex-col">
                <div className="h-1.5 w-full" style={{ backgroundColor: accent }} />
                <div className="p-4 space-y-3.5 flex-1 flex flex-col">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded"
                          style={{ backgroundColor: `${accent}1A`, color: accent }}
                        >
                          {d.code}
                        </span>
                        <h3 className="font-extrabold text-base truncate">{d.name}</h3>
                      </div>
                      {d.description && (
                        <p className="text-xs line-clamp-2" style={{ color: 'var(--hs-muted)' }}>{d.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openAssign(d)}
                        className="p-1.5 rounded-lg border hover:opacity-80"
                        style={{ borderColor: 'var(--hs-border)', color: accent }}
                        title="Assign or manage members"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(d)}
                        className="p-1.5 rounded-lg border hover:opacity-80"
                        style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-saffron)' }}
                        title="Edit department & responsibilities"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => { setDeleteDept(d); setReassignTarget(''); }}
                        className="p-1.5 rounded-lg border hover:opacity-80 text-rose-500"
                        style={{ borderColor: 'var(--hs-border)' }}
                        title="Remove department"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Head & Stats Row */}
                  <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] p-2.5 rounded-xl" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span style={{ color: 'var(--hs-muted)' }}>Head:</span>
                      <strong className="truncate">{d.head_name || 'Unassigned'}</strong>
                    </div>
                    <div className="flex items-center gap-3 font-mono-num shrink-0">
                      <span className="inline-flex items-center gap-1"><Users className="w-3 h-3" /> <strong>{d.active_members_count}</strong>/{d.members_count}</span>
                      <span className="inline-flex items-center gap-1"><Briefcase className="w-3 h-3" /> <strong>{d.open_jobs_count}</strong> open</span>
                    </div>
                  </div>

                  {/* Headcount Capacity Progress */}
                  {target > 0 && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10.5px] font-semibold">
                        <span style={{ color: 'var(--hs-muted)' }}>Staffing Goal</span>
                        <span className="font-mono-num">{d.members_count} / {target} ({pct}%)</span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: accent }} />
                      </div>
                    </div>
                  )}

                  {/* Assigned Members List */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-[10px]" style={{ color: 'var(--hs-muted)' }}>
                        Members ({d.members_count})
                      </span>
                      <button type="button" onClick={() => openAssign(d)} className="font-bold hover:underline" style={{ color: accent }}>
                        + Assign
                      </button>
                    </div>
                    {d.members_count === 0 ? (
                      <div className="text-[11px] py-2 px-3 rounded-lg border border-dashed" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                        No members assigned yet. Click <strong>+ Assign</strong> to add team members.
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {(d.members || []).map((m: any) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full border text-[11px]"
                            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                            title={`${m.full_name} · ${formatLabel(m.role_code)}`}
                          >
                            <span
                              className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-extrabold text-white"
                              style={{ backgroundColor: accent }}
                            >
                              {(m.full_name || 'M').slice(0, 1).toUpperCase()}
                            </span>
                            <span className="font-semibold truncate max-w-[120px]">{m.full_name}</span>
                            <button
                              type="button"
                              onClick={() => removeFromDeptMut.mutate(m.id)}
                              className="opacity-50 hover:opacity-100"
                              title="Remove from department"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Department Roles & Responsibilities Toggle */}
                  <div className="mt-auto pt-2.5 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                    <button
                      type="button"
                      onClick={() => setExpandedRespId(respOpen ? null : d.id)}
                      className="w-full flex items-center justify-between text-[11.5px] font-bold hover:opacity-80"
                      style={{ color: 'var(--hs-ink)' }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" style={{ color: accent }} />
                        Roles &amp; Responsibilities ({resps.length})
                      </span>
                      {respOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>

                    {respOpen && (
                      <div className="mt-2.5 space-y-2">
                        {resps.length === 0 ? (
                          <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>No responsibilities defined yet. Edit department to add.</div>
                        ) : resps.map((r, idx) => (
                          <div key={idx} className="p-2.5 rounded-lg border text-[11px] space-y-0.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                            <div className="flex items-center justify-between gap-2">
                              <strong style={{ color: 'var(--hs-ink)' }}>{r.title}</strong>
                              <Badge tone="indigo">{formatLabel(r.role_code)}</Badge>
                            </div>
                            <p style={{ color: 'var(--hs-muted)' }}>{r.duties}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Portal Roles & Responsibilities Reference Matrix */}
      <Card className="p-0 overflow-hidden">
        <div className="px-5 py-3.5 border-b flex items-center justify-between flex-wrap gap-2" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
          <div>
            <h3 className="font-extrabold text-sm flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} />
              Portal Roles &amp; Responsibilities Matrix
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Standard authority levels &amp; operational duties across this company workspace.</p>
          </div>
          <Badge tone="jade">{PORTAL_ROLE_MATRIX.length} Standard Roles</Badge>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px" style={{ backgroundColor: 'var(--hs-border)' }}>
          {PORTAL_ROLE_MATRIX.map((r) => {
            const count = members.filter((m) => m.role_code === r.code).length;
            return (
              <div key={r.code} className="p-4 space-y-1.5" style={{ backgroundColor: 'var(--hs-surface-solid)' }}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--hs-surface-alt)', color: r.color }}>
                      {r.level}
                    </span>
                    <strong className="text-xs truncate">{r.role}</strong>
                  </div>
                  <span className="font-mono-num text-[10.5px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>
                    {count}
                  </span>
                </div>
                <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: r.color }}>{r.scope}</div>
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--hs-muted)' }}>{r.duties}</p>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Add / Edit Department Modal */}
      <Modal
        open={modalOpen}
        onClose={() => { setModalOpen(false); setEditingDept(null); }}
        title={editingDept ? `Edit Department · ${editingDept.name}` : 'Create Department'}
      >
        <div className="space-y-4 text-xs">
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <Input label="Department Name *" placeholder="e.g. Engineering, Product, Talent" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </div>
            <Input label="Short Code" placeholder="ENG" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase().slice(0, 6) })} />
          </div>

          <div className="space-y-1.5">
            <span className="block font-semibold">Accent Color</span>
            <div className="flex items-center gap-2 flex-wrap">
              {DEPT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setDraft({ ...draft, color: hex })}
                  className="w-7 h-7 rounded-full flex items-center justify-center transition hover:scale-110"
                  style={{ backgroundColor: hex, outline: draft.color === hex ? `2.5px solid ${hex}` : 'none', outlineOffset: '2px' }}
                >
                  {draft.color === hex && <Check className="w-3.5 h-3.5 text-white" />}
                </button>
              ))}
            </div>
          </div>

          <Textarea label="Description" rows={2} placeholder="Scope, mission, and hiring focus of this department..." value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />

          <div className="grid sm:grid-cols-2 gap-3">
            <Select
              label="Department Head"
              value={draft.head_user_id}
              onChange={(e) => setDraft({ ...draft, head_user_id: e.target.value })}
              options={[
                { value: '', label: '— No Head Assigned —' },
                ...members.map((m) => ({ value: m.user_id, label: `${m.full_name} (${formatLabel(m.role_code)})` })),
              ]}
            />
            <Input label="Target Headcount" type="number" placeholder="e.g. 10" value={draft.target_headcount} onChange={(e) => setDraft({ ...draft, target_headcount: e.target.value })} />
          </div>

          {/* Roles & Responsibilities Builder */}
          <div className="space-y-2.5 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
            <div className="flex items-center justify-between">
              <strong className="text-xs">Department Roles &amp; Responsibilities</strong>
              <button
                type="button"
                onClick={() => setDraft((prev) => ({
                  ...prev,
                  responsibilities: [...prev.responsibilities, { role_code: 'recruiter', title: '', duties: '' }],
                }))}
                className="text-[11px] font-bold hover:underline inline-flex items-center gap-1"
                style={{ color: 'var(--hs-saffron)' }}
              >
                <Plus className="w-3 h-3" /> Add Responsibility
              </button>
            </div>
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {draft.responsibilities.map((resp, idx) => (
                <div key={idx} className="p-2.5 rounded-xl border space-y-2" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="flex gap-2 items-end">
                    <div className="flex-1">
                      <Select
                        label="Role"
                        value={resp.role_code}
                        onChange={(e) => setDraft((prev) => {
                          const next = [...prev.responsibilities];
                          next[idx] = { ...next[idx], role_code: e.target.value };
                          return { ...prev, responsibilities: next };
                        })}
                        options={roleOptions}
                      />
                    </div>
                    <div className="flex-1">
                      <Input
                        label="Title"
                        placeholder="e.g. Hiring Lead"
                        value={resp.title}
                        onChange={(e) => setDraft((prev) => {
                          const next = [...prev.responsibilities];
                          next[idx] = { ...next[idx], title: e.target.value };
                          return { ...prev, responsibilities: next };
                        })}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({
                        ...prev,
                        responsibilities: prev.responsibilities.filter((_, i) => i !== idx),
                      }))}
                      className="p-2 rounded-lg border text-rose-500 hover:bg-rose-50 shrink-0"
                      style={{ borderColor: 'var(--hs-border)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <Input
                    placeholder="Key responsibilities & portal duties..."
                    value={resp.duties}
                    onChange={(e) => setDraft((prev) => {
                      const next = [...prev.responsibilities];
                      next[idx] = { ...next[idx], duties: e.target.value };
                      return { ...prev, responsibilities: next };
                    })}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
            <Button size="sm" variant="outline" onClick={() => { setModalOpen(false); setEditingDept(null); }}>Cancel</Button>
            <Button
              size="sm"
              variant="saffron"
              loading={saveMut.isPending}
              onClick={() => draft.name.trim().length >= 2 ? saveMut.mutate() : toast('Department name must be at least 2 characters', 'info')}
            >
              {editingDept ? 'Save Department' : 'Create Department'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Assign Members Modal */}
      <Modal
        open={!!assignDept}
        onClose={() => setAssignDept(null)}
        title={assignDept ? `Assign Members · ${assignDept.name}` : 'Assign Members'}
      >
        {assignDept && (
          <div className="space-y-4 text-xs">
            <p style={{ color: 'var(--hs-muted)' }}>
              Select the team members who belong to <strong>{assignDept.name}</strong>. Unchecking a member won&apos;t remove them from your company.
            </p>
            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {members.map((m) => {
                const checked = selectedMemberIds.includes(m.id);
                return (
                  <label
                    key={m.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl border cursor-pointer hover:opacity-90"
                    style={{
                      backgroundColor: checked ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-alt)',
                      borderColor: checked ? 'var(--hs-saffron)' : 'var(--hs-border)',
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedMemberIds((prev) =>
                            prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id]
                          )
                        }
                      />
                      <div className="min-w-0">
                        <div className="font-bold truncate">{m.full_name}</div>
                        <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{m.email} · {formatLabel(m.role_code)}</div>
                      </div>
                    </div>
                    {m.department_name && m.department_id !== assignDept.id && (
                      <Badge tone="neutral">{m.department_name}</Badge>
                    )}
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
              <Button size="sm" variant="outline" onClick={() => setAssignDept(null)}>Cancel</Button>
              <Button size="sm" variant="saffron" loading={assignMut.isPending} onClick={() => assignMut.mutate()}>
                Assign Selected ({selectedMemberIds.length})
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Safe Delete Department Modal */}
      <Modal
        open={!!deleteDept}
        onClose={() => setDeleteDept(null)}
        title={deleteDept ? `Remove Department · ${deleteDept.name}` : 'Remove Department'}
      >
        {deleteDept && (
          <div className="space-y-4 text-xs">
            <p style={{ color: 'var(--hs-muted)' }}>
              Removing <strong>{deleteDept.name}</strong> affects <strong>{deleteDept.members_count}</strong> team member(s). Choose whether to leave them unassigned or move them to another department:
            </p>
            <Select
              label="What to do with members in Org Flow"
              value={reassignTarget}
              onChange={(e) => setReassignTarget(e.target.value)}
              options={[
                { value: '__REMOVE__', label: 'Remove department members from Org Flow & Team' },
                { value: '', label: 'Leave members unassigned in Org Flow' },
                ...departments.filter((x) => x.id !== deleteDept.id).map((x) => ({ value: x.id, label: `Move to ${x.name}` })),
              ]}
            />
            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
              <Button size="sm" variant="outline" onClick={() => setDeleteDept(null)}>Cancel</Button>
              <Button size="sm" variant="danger" loading={delMut.isPending} onClick={() => delMut.mutate()}>
                <Trash2 className="w-3.5 h-3.5" /> Remove Department
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
