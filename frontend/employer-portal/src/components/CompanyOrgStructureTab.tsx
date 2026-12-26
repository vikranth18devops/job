import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2, Hash, Layers, Lock, Pencil, Plus, ShieldCheck, Trash2, Users,
} from 'lucide-react';
import {
  api, Badge, Button, Card, Input, Modal, Select, Textarea, formatLabel, useToast,
} from '@hiresphere/shared-ui';

const BUILT_IN_ROLES = [
  { code: 'employer_owner', name: 'Company Owner', prefix: 'HS-OWN', tone: 'saffron' as const, desc: 'Billing, licenses, verification, branding, TA Director & Recruiter provisioning.' },
  { code: 'ta_director', name: 'TA Director', prefix: 'HS-TAD', tone: 'orchid' as const, desc: 'Creates Recruiter seats, oversees departments, pipelines, offers & hiring velocity.' },
  { code: 'employer_admin', name: 'Employer Admin', prefix: 'HS-TAD', tone: 'indigo' as const, desc: 'Workspace configuration, integrations, team operations & stage templates.' },
  { code: 'hr_manager', name: 'HR Manager', prefix: 'HS-TAD', tone: 'jade' as const, desc: 'Offers, Annexures A/B, employee onboarding & compliance verification.' },
  { code: 'hiring_manager', name: 'Hiring Manager', prefix: 'HS-TAD', tone: 'indigo' as const, desc: 'Department requisitions, shortlisting & final hiring recommendations.' },
  { code: 'recruiter', name: 'Recruiter', prefix: 'HS-REC', tone: 'indigo' as const, desc: 'Publishes jobs, sources talent, advances pipeline & sends offer packs.' },
  { code: 'interviewer', name: 'Interviewer', prefix: 'PANEL', tone: 'neutral' as const, desc: 'Conducts structured rounds & submits rubric scorecards.' },
];

const LEVEL_COLORS = ['#F97316', '#059669', '#7C3AED', '#2563EB', '#0F172A', '#E11D48', '#D97706', '#0D9488'];

export const CompanyOrgStructureTab: React.FC<{
  members: any[];
  roleLicenses?: any;
}> = ({ members, roleLicenses }) => {
  const qc = useQueryClient();
  const { toast } = useToast();

  const [subTab, setSubTab] = useState<'roles' | 'channels' | 'departments' | 'levels'>('roles');

  const orgQ = useQuery({ queryKey: ['emp-org-structure'], queryFn: () => api.get('/employers/company/org-structure') });
  const deptsQ = useQuery({ queryKey: ['emp-departments'], queryFn: () => api.get('/employers/departments') });
  const customRolesQ = useQuery({ queryKey: ['emp-custom-roles'], queryFn: () => api.get('/employers/team/custom-roles') });

  const channels: any[] = orgQ.data?.data?.channels || [];
  const levels: any[] = orgQ.data?.data?.levels || [];
  const departments: any[] = deptsQ.data?.data || [];
  const customRoles: any[] = customRolesQ.data?.data?.roles || [];

  // Channel modal state
  const [chModalOpen, setChModalOpen] = useState(false);
  const [editingChId, setEditingChId] = useState<string | null>(null);
  const [chDraft, setChDraft] = useState({
    name: '', channel_type: 'hiring', visibility: 'public', department_name: '', description: '', member_count: 0,
  });

  // Level modal state
  const [lvModalOpen, setLvModalOpen] = useState(false);
  const [editingLvId, setEditingLvId] = useState<string | null>(null);
  const [lvDraft, setLvDraft] = useState({
    code: '', name: '', description: '', color: '#2563EB', role_codes_text: '',
  });

  const saveOrgMut = useMutation({
    mutationFn: (payload: { channels?: any[]; levels?: any[] }) => api.put('/employers/company/org-structure', payload),
    onSuccess: (r) => {
      toast(r.message || 'Saved!', 'success');
      qc.invalidateQueries({ queryKey: ['emp-org-structure'] });
      setChModalOpen(false);
      setLvModalOpen(false);
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const openAddChannel = () => {
    setEditingChId(null);
    setChDraft({ name: '#', channel_type: 'hiring', visibility: 'public', department_name: '', description: '', member_count: 0 });
    setChModalOpen(true);
  };

  const openEditChannel = (ch: any) => {
    setEditingChId(ch.id);
    setChDraft({
      name: ch.name || '',
      channel_type: ch.channel_type || 'hiring',
      visibility: ch.visibility || 'public',
      department_name: ch.department_name || '',
      description: ch.description || '',
      member_count: Number(ch.member_count || 0),
    });
    setChModalOpen(true);
  };

  const submitChannel = () => {
    const cleanName = chDraft.name.trim().startsWith('#') ? chDraft.name.trim().toLowerCase().replace(/\s+/g, '-') : `#${chDraft.name.trim().toLowerCase().replace(/\s+/g, '-')}`;
    if (cleanName.length < 3) {
      toast('Channel name must be at least 2 characters.', 'info');
      return;
    }
    const next = editingChId
      ? channels.map((c) => (c.id === editingChId ? { ...c, ...chDraft, name: cleanName } : c))
      : [...channels, { id: `ch_${Date.now()}`, ...chDraft, name: cleanName }];
    saveOrgMut.mutate({ channels: next });
  };

  const deleteChannel = (id: string) => {
    saveOrgMut.mutate({ channels: channels.filter((c) => c.id !== id) });
  };

  const openAddLevel = () => {
    setEditingLvId(null);
    setLvDraft({ code: `L${levels.length + 1}`, name: '', description: '', color: LEVEL_COLORS[levels.length % LEVEL_COLORS.length], role_codes_text: '' });
    setLvModalOpen(true);
  };

  const openEditLevel = (lv: any) => {
    setEditingLvId(lv.id);
    setLvDraft({
      code: lv.code || '',
      name: lv.name || '',
      description: lv.description || '',
      color: lv.color || '#2563EB',
      role_codes_text: (lv.role_codes || []).join(', '),
    });
    setLvModalOpen(true);
  };

  const submitLevel = () => {
    if (!lvDraft.code.trim() || !lvDraft.name.trim()) {
      toast('Level code and name are required.', 'info');
      return;
    }
    const role_codes = lvDraft.role_codes_text.split(',').map((s) => s.trim()).filter(Boolean);
    const entry = {
      id: editingLvId || `lv_${Date.now()}`,
      code: lvDraft.code.trim().toUpperCase(),
      name: lvDraft.name.trim(),
      description: lvDraft.description.trim(),
      color: lvDraft.color,
      role_codes,
    };
    const next = editingLvId ? levels.map((l) => (l.id === editingLvId ? entry : l)) : [...levels, entry];
    saveOrgMut.mutate({ levels: next });
  };

  const deleteLevel = (id: string) => {
    saveOrgMut.mutate({ levels: levels.filter((l) => l.id !== id) });
  };

  return (
    <div className="space-y-4">
      {/* Sub-Section Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-xl border gap-1 overflow-x-auto no-scrollbar" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
          {([
            ['roles', `Roles (${BUILT_IN_ROLES.length + customRoles.length})`, <ShieldCheck className="w-3.5 h-3.5" />],
            ['channels', `Channels (${channels.length})`, <Hash className="w-3.5 h-3.5" />],
            ['departments', `Departments (${departments.length})`, <Building2 className="w-3.5 h-3.5" />],
            ['levels', `Levels (${levels.length})`, <Layers className="w-3.5 h-3.5" />],
          ] as [typeof subTab, string, React.ReactNode][]).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition"
              style={
                subTab === id
                  ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 2px rgba(0,0,0,0.08)' }
                  : { color: 'var(--hs-muted)' }
              }
            >
              {icon} {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {subTab === 'channels' && (
            <Button size="sm" variant="saffron" onClick={openAddChannel}>
              <Plus className="w-3.5 h-3.5" /> Add Channel
            </Button>
          )}
          {subTab === 'levels' && (
            <Button size="sm" variant="saffron" onClick={openAddLevel}>
              <Plus className="w-3.5 h-3.5" /> Add Level
            </Button>
          )}
          {(subTab === 'roles' || subTab === 'departments') && (
            <Link to="/team">
              <Button size="sm" variant="outline">
                Manage in Team Studio →
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* SUB-TAB 1: ROLES */}
      {subTab === 'roles' && (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {BUILT_IN_ROLES.map((r) => {
              const count = members.filter((m) => m.role_code === r.code).length;
              const quotaKey = r.prefix === 'HS-OWN' ? 'company_owner' : r.prefix === 'HS-TAD' ? 'ta_director' : r.prefix === 'HS-REC' ? 'recruiter' : null;
              const quota = quotaKey && roleLicenses ? roleLicenses[quotaKey] : null;
              return (
                <Card key={r.code} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-sm">{r.name}</div>
                      <span className="font-mono-num text-[10px] font-bold opacity-65">{r.prefix}</span>
                    </div>
                    <Badge tone={r.tone}>{count} active</Badge>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--hs-muted)' }}>{r.desc}</p>
                  {quota && (
                    <div className="pt-2 border-t text-[10.5px] font-mono-num flex justify-between" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                      <span>Plan Seat Quota</span>
                      <strong>{quota.used_seats} / {quota.licensed_seats === -1 ? '∞' : quota.licensed_seats}</strong>
                    </div>
                  )}
                </Card>
              );
            })}
            {customRoles.map((cr: any) => (
              <Card key={cr.id} className="p-4 space-y-2 border-dashed">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-sm">{cr.name}</div>
                    <span className="font-mono-num text-[10px] font-bold" style={{ color: '#d97706' }}>CUSTOM</span>
                  </div>
                  <Badge tone="saffron">{cr.members_count || 0} active</Badge>
                </div>
                <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>{cr.description || 'Custom tenant-defined role.'}</p>
                <div className="text-[10.5px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>
                  {(cr.permission_codes || []).length} permission(s)
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CHANNELS */}
      {subTab === 'channels' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {channels.map((ch: any) => (
            <Card key={ch.id} className="p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm font-mono-num truncate flex items-center gap-1">
                      {ch.visibility === 'private' && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}
                      <span className="truncate">{ch.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <Badge tone={ch.visibility === 'private' ? 'saffron' : 'jade'}>{formatLabel(ch.visibility)}</Badge>
                      <Badge tone="indigo">{formatLabel(ch.channel_type)}</Badge>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" onClick={() => openEditChannel(ch)} className="p-1.5 rounded-lg border hover:opacity-80" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-saffron)' }}>
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button type="button" onClick={() => deleteChannel(ch.id)} className="p-1.5 rounded-lg border hover:opacity-80 text-rose-500" style={{ borderColor: 'var(--hs-border)' }}>
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                {ch.description && <p className="text-xs leading-relaxed" style={{ color: 'var(--hs-muted)' }}>{ch.description}</p>}
              </div>
              <div className="pt-2 border-t flex items-center justify-between text-[11px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                <span className="font-semibold">{ch.department_name || 'All Company'}</span>
                <span className="inline-flex items-center gap-1 font-mono-num"><Users className="w-3 h-3" /> {ch.member_count || members.length}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* SUB-TAB 3: DEPARTMENTS */}
      {subTab === 'departments' && (
        departments.length === 0 ? (
          <Card className="p-8 text-center space-y-2">
            <Building2 className="w-7 h-7 mx-auto opacity-40" />
            <div className="text-sm font-bold">No departments yet</div>
            <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Create departments with heads &amp; responsibilities inside Team Management → Departments.</p>
            <Link to="/team"><Button size="sm" variant="saffron">Open Departments →</Button></Link>
          </Card>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {departments.map((d: any) => (
              <Card key={d.id} className="p-0 overflow-hidden">
                <div className="h-1.5 w-full" style={{ backgroundColor: d.color || '#2563EB' }} />
                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded" style={{ backgroundColor: `${d.color || '#2563EB'}1A`, color: d.color || '#2563EB' }}>{d.code}</span>
                      <strong className="text-sm truncate">{d.name}</strong>
                    </div>
                    <Badge tone="jade">{d.members_count} staff</Badge>
                  </div>
                  {d.description && <p className="text-xs line-clamp-2" style={{ color: 'var(--hs-muted)' }}>{d.description}</p>}
                  <div className="pt-2 border-t flex items-center justify-between text-[11px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                    <span>Head: <strong style={{ color: 'var(--hs-ink)' }}>{d.head_name || 'Unassigned'}</strong></span>
                    <span className="font-mono-num">{d.open_jobs_count} open jobs</span>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )
      )}

      {/* SUB-TAB 4: LEVELS */}
      {subTab === 'levels' && (
        <div className="space-y-3">
          {levels.map((lv: any) => {
            const count = members.filter((m) => (lv.role_codes || []).includes(m.role_code)).length;
            return (
              <Card key={lv.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3.5 min-w-0">
                  <span
                    className="font-mono-num text-xs font-extrabold px-2.5 py-1.5 rounded-xl text-white shrink-0"
                    style={{ backgroundColor: lv.color || '#2563EB' }}
                  >
                    {lv.code}
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-sm">{lv.name}</strong>
                      <Badge tone="jade">{count} member(s)</Badge>
                    </div>
                    <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>{lv.description}</p>
                    {(lv.role_codes || []).length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {lv.role_codes.map((rc: string) => (
                          <span key={rc} className="font-mono-num text-[10px] font-semibold px-2 py-0.5 rounded" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                            {formatLabel(rc)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button type="button" onClick={() => openEditLevel(lv)} className="p-1.5 rounded-lg border hover:opacity-80" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-saffron)' }}>
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => deleteLevel(lv.id)} className="p-1.5 rounded-lg border hover:opacity-80 text-rose-500" style={{ borderColor: 'var(--hs-border)' }}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Channel Add/Edit Modal */}
      <Modal open={chModalOpen} onClose={() => setChModalOpen(false)} title={editingChId ? 'Edit Channel' : 'Create Company Channel'}>
        <div className="space-y-3 text-xs">
          <Input label="Channel Name *" placeholder="#design-hiring" value={chDraft.name} onChange={(e) => setChDraft({ ...chDraft, name: e.target.value })} />
          <div className="grid sm:grid-cols-2 gap-3">
            <Select
              label="Type"
              value={chDraft.channel_type}
              onChange={(e) => setChDraft({ ...chDraft, channel_type: e.target.value })}
              options={[
                { value: 'hiring', label: 'Hiring' },
                { value: 'leadership', label: 'Leadership' },
                { value: 'operations', label: 'Operations' },
                { value: 'campus', label: 'Campus Drives' },
                { value: 'announcements', label: 'Announcements' },
              ]}
            />
            <Select
              label="Visibility"
              value={chDraft.visibility}
              onChange={(e) => setChDraft({ ...chDraft, visibility: e.target.value })}
              options={[
                { value: 'public', label: 'Public (All Company)' },
                { value: 'private', label: 'Private (Invite Only)' },
              ]}
            />
          </div>
          <Input label="Linked Department" placeholder="e.g. Engineering, Talent" value={chDraft.department_name} onChange={(e) => setChDraft({ ...chDraft, department_name: e.target.value })} />
          <Textarea label="Description" rows={2} value={chDraft.description} onChange={(e) => setChDraft({ ...chDraft, description: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
            <Button size="sm" variant="outline" onClick={() => setChModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="saffron" loading={saveOrgMut.isPending} onClick={submitChannel}>Save Channel</Button>
          </div>
        </div>
      </Modal>

      {/* Level Add/Edit Modal */}
      <Modal open={lvModalOpen} onClose={() => setLvModalOpen(false)} title={editingLvId ? 'Edit Level' : 'Add Authority / Career Level'}>
        <div className="space-y-3 text-xs">
          <div className="grid sm:grid-cols-3 gap-3">
            <Input label="Level Code *" placeholder="L6" value={lvDraft.code} onChange={(e) => setLvDraft({ ...lvDraft, code: e.target.value.toUpperCase().slice(0, 6) })} />
            <div className="sm:col-span-2">
              <Input label="Level Name *" placeholder="e.g. Senior Associate / IC3" value={lvDraft.name} onChange={(e) => setLvDraft({ ...lvDraft, name: e.target.value })} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            {LEVEL_COLORS.map((hex) => (
              <button key={hex} type="button" onClick={() => setLvDraft({ ...lvDraft, color: hex })} className="w-6 h-6 rounded-full" style={{ backgroundColor: hex, outline: lvDraft.color === hex ? `2.5px solid ${hex}` : 'none', outlineOffset: '2px' }} />
            ))}
          </div>
          <Textarea label="Description & Authority" rows={2} value={lvDraft.description} onChange={(e) => setLvDraft({ ...lvDraft, description: e.target.value })} />
          <Input label="Mapped Role Codes (comma-separated)" placeholder="recruiter, interviewer" value={lvDraft.role_codes_text} onChange={(e) => setLvDraft({ ...lvDraft, role_codes_text: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
            <Button size="sm" variant="outline" onClick={() => setLvModalOpen(false)}>Cancel</Button>
            <Button size="sm" variant="saffron" loading={saveOrgMut.isPending} onClick={submitLevel}>Save Level</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
