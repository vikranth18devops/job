import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowDown, ArrowUp, Building2, Check, ChevronDown, ChevronUp, Copy, ExternalLink, GitBranch, Globe,
  Layers, MapPin, Plus, RefreshCw, RotateCcw, Save, ShieldCheck, Trash2, Users, X,
} from 'lucide-react';
import { api, Badge, Button, Card, SkeletonCard, useToast } from '@hiresphere/shared-ui';

type HTab = 'tree' | 'subsidiaries' | 'bus' | 'departments' | 'reporting';
type DrawerTarget =
  | { kind: 'parent' }
  | { kind: 'subsidiary'; id: string; highlightHub?: string }
  | { kind: 'bu'; id: string }
  | { kind: 'department'; id: string }
  | { kind: 'reporting'; id: string }
  | null;

const SWATCHES = ['#0F172A', '#2563EB', '#0891B2', '#059669', '#10B981', '#7C3AED', '#4F46E5', '#EA580C', '#D97706', '#DC2626'];

export const EnterpriseHierarchyPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();

  const [tab, setTab] = useState<HTab>('tree');
  const [flowOpen, setFlowOpen] = useState(true);
  const flowRef = useRef<HTMLDivElement | null>(null);
  const [parent, setParent] = useState<any>({});
  const [subs, setSubs] = useState<any[]>([]);
  const [bus, setBus] = useState<any[]>([]);
  const [depts, setDepts] = useState<any[]>([]);
  const [levels, setLevels] = useState<any[]>([]);
  const [allEmployees, setAllEmployees] = useState<any[]>([]);
  const [dirty, setDirty] = useState(false);

  // Interactive Detail Drawer
  const [drawer, setDrawer] = useState<DrawerTarget>(null);
  const [draft, setDraft] = useState<any>({});
  const [hubInput, setHubInput] = useState('');
  const [assignPick, setAssignPick] = useState<Record<string, string>>({});

  // Quick-add inputs
  const [newSubName, setNewSubName] = useState('');
  const [newBuName, setNewBuName] = useState('');
  const [newDeptName, setNewDeptName] = useState('');
  const [newLevelTitle, setNewLevelTitle] = useState('');

  const q = useQuery({
    queryKey: ['emp-enterprise-hierarchy'],
    queryFn: () => api.get('/employers/enterprise-hierarchy'),
  });

  useEffect(() => {
    const d = q.data?.data;
    if (!d) return;
    setParent(d.parent_company || {});
    setSubs(d.subsidiaries || []);
    setBus(d.business_units || []);
    setDepts(d.departments || []);
    setLevels(d.reporting_levels || []);
    setAllEmployees(d.all_employees || []);
    setDirty(false);
    // Keep open reporting drawer in sync with refreshed live team member lists
    setDrawer((curr) => {
      if (curr && curr.kind === 'reporting') {
        const refreshed = (d.reporting_levels || []).find((x: any) => x.id === curr.id);
        if (refreshed) {
          setDraft((prev: any) => ({ ...prev, members: refreshed.members, members_count: refreshed.members_count }));
        }
      }
      return curr;
    });
  }, [q.data]);

  const assignManagerMut = useMutation({
    mutationFn: ({ employeeId, managerId }: { employeeId: string; managerId: string }) =>
      api.put(`/employers/hrms/employees/${employeeId}`, { reporting_manager_id: managerId }),
    onSuccess: (_r, vars) => {
      toast('Reporting manager updated — team list refreshed.', 'success');
      setAssignPick((p) => ({ ...p, [vars.managerId]: '' }));
      qc.invalidateQueries({ queryKey: ['emp-enterprise-hierarchy'] });
      qc.invalidateQueries({ queryKey: ['emp-hrms'] });
    },
    onError: (e: any) => toast(e.message || 'Could not update reporting manager.', 'error'),
  });

  const getEligibleReports = (managerId: string) => {
    // Walk up manager's own reporting chain to prevent circular assignments
    const blocked = new Set<string>([managerId]);
    const byId = new Map(allEmployees.map((e) => [e.member_id, e]));
    let cur = byId.get(managerId)?.reporting_manager_id;
    while (cur && !blocked.has(cur)) {
      blocked.add(cur);
      cur = byId.get(cur)?.reporting_manager_id;
    }
    return allEmployees.filter(
      (e) => !blocked.has(e.member_id) && e.reporting_manager_id !== managerId,
    );
  };

  const getReportingChain = (memberId: string) => {
    const byId = new Map(allEmployees.map((e) => [e.member_id, e]));
    const chain: any[] = [];
    const seen = new Set<string>([memberId]);
    let cur = byId.get(memberId)?.reporting_manager_id;
    while (cur && !seen.has(cur)) {
      const m = byId.get(cur);
      if (!m) break;
      seen.add(cur);
      chain.unshift(m);
      cur = m.reporting_manager_id;
    }
    return chain;
  };

  const openTierByTitle = (tierTitle?: string) => {
    if (!tierTitle) return;
    const lv = levels.find((x) => x.title === tierTitle);
    if (lv) openDrawer({ kind: 'reporting', id: lv.id });
  };

  const showReportingFlow = () => {
    setTab('reporting');
    setFlowOpen(true);
    window.setTimeout(() => {
      flowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const persist = async (next: { parent?: any; subs?: any[]; bus?: any[]; depts?: any[]; levels?: any[] }, msg?: string) => {
    const payload = {
      parent_company: next.parent ?? parent,
      subsidiaries: next.subs ?? subs,
      business_units: next.bus ?? bus,
      departments: next.depts ?? depts,
      reporting_levels: (next.levels ?? levels).map(({ members, members_count, ...rest }: any) => rest),
    };
    const r = await api.put('/employers/enterprise-hierarchy', payload);
    toast(msg || r.message || 'Global Enterprise Hierarchy saved.', 'success');
    setDirty(false);
    qc.invalidateQueries({ queryKey: ['emp-enterprise-hierarchy'] });
  };

  const saveMut = useMutation({
    mutationFn: () => persist({}),
    onError: (e: any) => toast(e.message, 'error'),
  });

  const resetMut = useMutation({
    mutationFn: () => api.post('/employers/enterprise-hierarchy/reset', {}),
    onSuccess: (r) => {
      toast(r.message, 'success');
      setDirty(false);
      setDrawer(null);
      qc.invalidateQueries({ queryKey: ['emp-enterprise-hierarchy'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const openDrawer = (target: DrawerTarget) => {
    if (!target) return setDrawer(null);
    setHubInput('');
    if (target.kind === 'parent') setDraft({ ...parent });
    if (target.kind === 'subsidiary') {
      const s = subs.find((x) => x.id === target.id);
      if (s) setDraft({ ...s, hubs: [...(s.hubs || [])] });
    }
    if (target.kind === 'bu') {
      const b = bus.find((x) => x.id === target.id);
      if (b) setDraft({ ...b });
    }
    if (target.kind === 'department') {
      const d = depts.find((x) => x.id === target.id);
      if (d) setDraft({ ...d });
    }
    if (target.kind === 'reporting') {
      const l = levels.find((x) => x.id === target.id);
      if (l) setDraft({ ...l });
    }
    setDrawer(target);
  };

  const handleDrawerSave = async () => {
    if (!drawer) return;
    try {
      if (drawer.kind === 'parent') {
        setParent(draft);
        await persist({ parent: draft }, 'Parent company details updated & saved.');
      } else if (drawer.kind === 'subsidiary') {
        const next = subs.map((x) => (x.id === drawer.id ? draft : x));
        setSubs(next);
        await persist({ subs: next }, `Subsidiary '${draft.name}' updated & saved.`);
      } else if (drawer.kind === 'bu') {
        const next = bus.map((x) => (x.id === drawer.id ? draft : x));
        setBus(next);
        await persist({ bus: next }, `Business Unit '${draft.name}' updated & saved.`);
      } else if (drawer.kind === 'department') {
        const next = depts.map((x) => (x.id === drawer.id ? draft : x));
        setDepts(next);
        await persist({ depts: next }, `Department '${draft.name}' updated & saved.`);
      } else if (drawer.kind === 'reporting') {
        const next = levels.map((x) => (x.id === drawer.id ? { ...x, ...draft } : x));
        setLevels(next);
        await persist({ levels: next }, `Reporting tier '${draft.title}' updated & saved.`);
      }
      setDrawer(null);
    } catch (err: any) {
      toast(err.message || 'Save failed', 'error');
    }
  };

  const handleDrawerDelete = async () => {
    if (!drawer || drawer.kind === 'parent') return;
    if (!window.confirm('Delete this node from the Global Hierarchy?')) return;
    try {
      if (drawer.kind === 'subsidiary') {
        const next = subs.filter((x) => x.id !== drawer.id);
        setSubs(next);
        await persist({ subs: next }, 'Subsidiary removed.');
      } else if (drawer.kind === 'bu') {
        const next = bus.filter((x) => x.id !== drawer.id);
        setBus(next);
        await persist({ bus: next }, 'Business unit removed.');
      } else if (drawer.kind === 'department') {
        const next = depts.filter((x) => x.id !== drawer.id);
        setDepts(next);
        await persist({ depts: next }, 'Department removed.');
      } else if (drawer.kind === 'reporting') {
        const next = levels.filter((x) => x.id !== drawer.id);
        setLevels(next);
        await persist({ levels: next }, 'Reporting tier removed.');
      }
      setDrawer(null);
    } catch (err: any) {
      toast(err.message || 'Delete failed', 'error');
    }
  };

  const handleDuplicate = async () => {
    if (!drawer || drawer.kind === 'parent') return;
    try {
      if (drawer.kind === 'subsidiary') {
        const copy = { ...draft, id: `sub_${Date.now()}`, name: `${draft.name} (Copy)`, code: `${(draft.code || 'SUB').slice(0, 2)}C` };
        const next = [...subs, copy];
        setSubs(next);
        await persist({ subs: next }, `Duplicated subsidiary '${draft.name}'.`);
      } else if (drawer.kind === 'bu') {
        const copy = { ...draft, id: `bu_${Date.now()}`, name: `${draft.name} (Copy)`, code: `${draft.code}-2` };
        const next = [...bus, copy];
        setBus(next);
        await persist({ bus: next }, `Duplicated BU '${draft.name}'.`);
      } else if (drawer.kind === 'department') {
        const copy = { ...draft, id: `ed_${Date.now()}`, name: `${draft.name} (Copy)`, code: `${draft.code}2` };
        const next = [...depts, copy];
        setDepts(next);
        await persist({ depts: next }, `Duplicated department '${draft.name}'.`);
      } else if (drawer.kind === 'reporting') {
        const { members, members_count, ...rest } = draft;
        const copy = { ...rest, id: `rl_${Date.now()}`, title: `${draft.title} II`, code: `L${levels.length + 1}` };
        const next = [...levels, copy];
        setLevels(next);
        await persist({ levels: next }, `Duplicated reporting tier '${draft.title}'.`);
      }
      setDrawer(null);
    } catch (err: any) {
      toast(err.message || 'Duplicate failed', 'error');
    }
  };

  const moveItem = async (arr: any[], id: string, dir: -1 | 1, kind: 'subsidiary' | 'bu' | 'department' | 'reporting') => {
    const idx = arr.findIndex((x) => x.id === id);
    const swap = idx + dir;
    if (idx < 0 || swap < 0 || swap >= arr.length) return;
    const next = [...arr];
    const tmp = next[idx];
    next[idx] = next[swap];
    next[swap] = tmp;
    if (kind === 'subsidiary') { setSubs(next); await persist({ subs: next }, 'Subsidiary order updated.'); }
    if (kind === 'bu') { setBus(next); await persist({ bus: next }, 'Business unit order updated.'); }
    if (kind === 'department') { setDepts(next); await persist({ depts: next }, 'Department order updated.'); }
    if (kind === 'reporting') { setLevels(next); await persist({ levels: next }, 'Reporting hierarchy reordered.'); }
  };

  const copySummary = () => {
    const text = JSON.stringify(draft, null, 2);
    navigator.clipboard?.writeText(text).then(() => toast('Details copied to clipboard!', 'success'), () => toast('Copy unavailable', 'error'));
  };

  const summary = q.data?.data?.summary || {};
  const totalHubs = subs.reduce((acc, s) => acc + (s.hubs || []).length, 0);

  return (
    <div className="space-y-4 w-full">
      {/* Header Banner */}
      <div className="rounded-2xl border px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-indigo-soft)', color: 'var(--hs-indigo)' }}>
              <Globe className="w-3 h-3" /> Global Enterprise Architecture
            </span>
            {parent.code && <Badge tone="saffron">{parent.code}</Badge>}
            <span className="text-[11px] font-semibold" style={{ color: 'var(--hs-muted)' }}>
              Click any node or card to inspect, edit, reorder, duplicate &amp; manage
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>Global Hierarchy</h1>
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
            Global Parent Company → Subsidiaries &amp; City Hubs → Business Units → Departments → Reporting Hierarchy (CEO → Employee).
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Button size="sm" variant="outline" onClick={() => q.refetch()}>
            <RefreshCw className={`w-3.5 h-3.5 ${q.isFetching ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          <Button size="sm" variant="outline" loading={resetMut.isPending} onClick={() => {
            if (window.confirm('Reset Global Hierarchy back to the default MNC blueprint?')) resetMut.mutate();
          }}>
            <RotateCcw className="w-3.5 h-3.5" /> Reset Default
          </Button>
          <Button size="sm" variant={dirty ? 'saffron' : 'jade'} loading={saveMut.isPending} onClick={() => saveMut.mutate()}>
            <Save className="w-3.5 h-3.5" /> {dirty ? 'Save Changes*' : 'Saved'}
          </Button>
        </div>
      </div>

      {/* KPI Strip (Clickable to jump straight into tabs!) */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { l: 'Subsidiaries', v: subs.length, sub: 'Countries · click to open', c: '#2563EB', t: 'subsidiaries' as HTab },
          { l: 'City Hubs', v: totalHubs, sub: 'Office locations', c: '#0891B2', t: 'subsidiaries' as HTab },
          { l: 'Business Units', v: bus.length, sub: 'Delivery lines', c: '#7C3AED', t: 'bus' as HTab },
          { l: 'Departments', v: depts.length, sub: 'Global functions', c: '#059669', t: 'departments' as HTab },
          { l: 'Reporting Tiers', v: levels.length, sub: `${summary.total_employees ?? 0} employees`, c: '#EA580C', t: 'reporting' as HTab },
        ].map((k) => (
          <button
            key={k.l}
            type="button"
            onClick={() => (k.t === 'reporting' ? showReportingFlow() : setTab(k.t))}
            className="text-left rounded-2xl border p-3.5 relative overflow-hidden transition hover:shadow-md hover:-translate-y-0.5"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{k.l}</div>
            <div className="text-xl font-extrabold font-mono-num mt-0.5">{k.v}</div>
            <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{k.sub}</div>
            <div className="absolute bottom-0 left-0 right-0 h-[3px]" style={{ backgroundColor: k.c, opacity: 0.75 }} />
          </button>
        ))}
      </div>

      {/* Tabs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl border flex-wrap" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
        {([
          { id: 'tree', label: 'Visual Tree', icon: <GitBranch className="w-3.5 h-3.5" /> },
          { id: 'subsidiaries', label: `Subsidiaries & Hubs (${subs.length})`, icon: <Globe className="w-3.5 h-3.5" /> },
          { id: 'bus', label: `Business Units (${bus.length})`, icon: <Layers className="w-3.5 h-3.5" /> },
          { id: 'departments', label: `Departments (${depts.length})`, icon: <Building2 className="w-3.5 h-3.5" /> },
          { id: 'reporting', label: `Reporting Hierarchy (${levels.length})`, icon: <Users className="w-3.5 h-3.5" /> },
        ] as { id: HTab; label: string; icon: React.ReactNode }[]).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => (t.id === 'reporting' ? showReportingFlow() : setTab(t.id))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap"
            style={
              tab === t.id
                ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 2px rgba(15,23,42,0.1)' }
                : { color: 'var(--hs-muted)' }
            }
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {q.isLoading ? (
        <div className="grid sm:grid-cols-3 gap-4"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
      ) : tab === 'tree' ? (
        /* ── VISUAL INTERACTIVE ENTERPRISE TREE ── */
        <Card className="p-6 space-y-6">
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={() => openDrawer({ kind: 'parent' })}
              className="rounded-2xl border-2 px-6 py-4 text-center shadow-md max-w-md w-full transition hover:scale-[1.02] hover:shadow-xl"
              style={{ background: 'linear-gradient(135deg, #0F172A, #1E3A8A)', borderColor: '#3B82F6', color: '#fff' }}
            >
              <div className="text-[10px] font-bold uppercase tracking-widest text-sky-300">Global Parent Company · Click to Edit</div>
              <div className="text-xl font-extrabold mt-0.5">{parent.name}</div>
              <div className="text-xs text-white/80 mt-0.5">{parent.headquarters} · {parent.industry}</div>
            </button>
            <div className="w-0.5 h-7 bg-slate-300" />
          </div>

          <div className="grid lg:grid-cols-4 gap-4 items-stretch border-t-2 border-slate-300 pt-5">
            {/* Branch 1: Subsidiaries */}
            <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: '#2563EB' }}>
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm text-blue-700 inline-flex items-center gap-1.5"><Globe className="w-4 h-4" /> Subsidiaries</span>
                <Badge tone="indigo">{subs.length}</Badge>
              </div>
              <div className="space-y-2 text-xs">
                {subs.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => openDrawer({ kind: 'subsidiary', id: s.id })}
                    className="p-2.5 rounded-xl bg-white border space-y-1.5 cursor-pointer transition hover:border-blue-500 hover:shadow-sm"
                    style={{ borderColor: 'var(--hs-border)' }}
                  >
                    <div className="flex items-center justify-between">
                      <strong className="truncate">{s.name}</strong>
                      <span className="font-mono-num text-[10px] font-bold opacity-60">{s.code}</span>
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{s.legal_entity} · {s.currency}</div>
                    {(s.hubs || []).length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {s.hubs.map((h: string) => (
                          <button
                            key={h}
                            type="button"
                            onClick={(e) => { e.stopPropagation(); openDrawer({ kind: 'subsidiary', id: s.id, highlightHub: h }); }}
                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 hover:bg-sky-100 inline-flex items-center gap-0.5"
                          >
                            <MapPin className="w-2.5 h-2.5" /> {h}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Branch 2: Business Units */}
            <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: '#7C3AED' }}>
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm text-violet-700 inline-flex items-center gap-1.5"><Layers className="w-4 h-4" /> Business Units</span>
                <Badge tone="orchid">{bus.length}</Badge>
              </div>
              <div className="space-y-2 text-xs">
                {bus.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => openDrawer({ kind: 'bu', id: b.id })}
                    className="w-full text-left p-2.5 rounded-xl bg-white border flex items-center justify-between gap-2 transition hover:border-violet-500 hover:shadow-sm"
                    style={{ borderColor: 'var(--hs-border)' }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: b.color || '#7C3AED' }} />
                      <strong className="truncate">{b.name}</strong>
                    </div>
                    <span className="font-mono-num text-[10px] opacity-60 shrink-0">{b.code}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Branch 3: Departments */}
            <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: '#059669' }}>
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm text-emerald-700 inline-flex items-center gap-1.5"><Building2 className="w-4 h-4" /> Departments</span>
                <Badge tone="jade">{depts.length}</Badge>
              </div>
              <div className="space-y-1.5 text-xs">
                {depts.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => openDrawer({ kind: 'department', id: d.id })}
                    className="w-full text-left p-2 rounded-xl bg-white border flex items-center justify-between gap-2 transition hover:border-emerald-500 hover:shadow-sm"
                    style={{ borderColor: 'var(--hs-border)' }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: d.color || '#059669' }} />
                      <strong className="truncate">{d.name}</strong>
                    </div>
                    <span className="font-mono-num text-[10px] opacity-60">{d.code}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Branch 4: Reporting Hierarchy */}
            <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: '#EA580C' }}>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={showReportingFlow}
                  className="font-extrabold text-sm text-orange-700 hover:underline inline-flex items-center gap-1.5 text-left"
                  title="Open Live Hierarchy Reporting Flow"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" /> Reporting Hierarchy
                </button>
                <Badge tone="saffron">{levels.length}</Badge>
              </div>
              <div className="space-y-1.5 text-xs">
                {levels.map((lv, idx) => (
                  <div key={lv.id} className="flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => openDrawer({ kind: 'reporting', id: lv.id })}
                      className="w-full p-2 rounded-xl bg-white border flex items-center justify-between gap-2 transition hover:border-orange-500 hover:shadow-sm"
                      style={{ borderColor: 'var(--hs-border)' }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-num text-[9.5px] font-extrabold px-1.5 py-0.5 rounded text-white shrink-0" style={{ backgroundColor: lv.color || '#0F172A' }}>
                          {lv.code}
                        </span>
                        <strong className="truncate">{lv.title}</strong>
                      </div>
                      <span className="font-mono-num text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-slate-100">{lv.members_count ?? 0}</span>
                    </button>
                    {idx < levels.length - 1 && <div className="w-0.5 h-1.5 bg-slate-300" />}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live Top-Down Employee Reporting Flow */}
          <div className="pt-5 border-t" style={{ borderColor: 'var(--hs-border)' }}>
            <LiveReportingFlow
              employees={allEmployees}
              levels={levels}
              parentName={parent.name || 'Global Parent'}
              open={flowOpen}
              onToggleOpen={() => setFlowOpen((v) => !v)}
              onNodeClick={(emp) => openTierByTitle(emp.tier)}
            />
          </div>
        </Card>
      ) : tab === 'subsidiaries' ? (
        <div className="space-y-3">
          <Card className="p-4 flex flex-wrap gap-2 items-center">
            <input value={newSubName} onChange={(e) => setNewSubName(e.target.value)} placeholder="Add Country / Subsidiary (e.g. Germany, Australia)…" className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border text-xs outline-none" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <Button size="sm" variant="saffron" onClick={() => {
              if (!newSubName.trim()) return;
              setSubs((p) => [...p, { id: `sub_${Date.now()}`, name: newSubName.trim(), code: newSubName.trim().slice(0, 3).toUpperCase(), legal_entity: `${newSubName.trim()} Entity`, currency: 'USD', region: 'Global', hubs: [], is_active: true }]);
              setNewSubName(''); setDirty(true);
            }}><Plus className="w-3.5 h-3.5" /> Add Subsidiary</Button>
          </Card>

          <div className="grid md:grid-cols-2 gap-4">
            {subs.map((s) => (
              <div
                key={s.id}
                onClick={() => openDrawer({ kind: 'subsidiary', id: s.id })}
                className="hs-card p-4 space-y-3 cursor-pointer transition hover:border-blue-500 hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2"><strong className="text-sm">{s.name}</strong><Badge tone="indigo">{s.code}</Badge><Badge tone="neutral">{s.currency}</Badge></div>
                    <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{s.legal_entity} · {s.region}</div>
                  </div>
                  <span className="text-[10.5px] font-bold text-blue-600">Inspect →</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(s.hubs || []).map((h: string) => (
                    <span key={h} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 text-xs font-semibold">
                      <MapPin className="w-3 h-3" /> {h}
                    </span>
                  ))}
                  {(s.hubs || []).length === 0 && <span className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>No city hubs yet — click to add</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'bus' ? (
        <div className="space-y-3">
          <Card className="p-4 flex gap-2">
            <input value={newBuName} onChange={(e) => setNewBuName(e.target.value)} placeholder="Add Business Unit (e.g. AI Solutions)…" className="flex-1 px-3 py-2 rounded-xl border text-xs outline-none" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <Button size="sm" variant="saffron" onClick={() => {
              if (!newBuName.trim()) return;
              setBus((p) => [...p, { id: `bu_${Date.now()}`, code: `BU-${newBuName.trim().slice(0, 2).toUpperCase()}`, name: newBuName.trim(), color: '#7C3AED', description: '', is_active: true }]);
              setNewBuName(''); setDirty(true);
            }}><Plus className="w-3.5 h-3.5" /> Add BU</Button>
          </Card>
          <div className="grid md:grid-cols-2 gap-3">
            {bus.map((b) => (
              <div
                key={b.id}
                onClick={() => openDrawer({ kind: 'bu', id: b.id })}
                className="hs-card p-4 flex items-start justify-between gap-3 cursor-pointer transition hover:border-violet-500 hover:shadow-md"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ backgroundColor: b.color }} /><strong className="text-sm">{b.name}</strong><Badge tone="orchid">{b.code}</Badge></div>
                  <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>{b.description || 'Enterprise business unit'}</p>
                </div>
                <span className="text-[10.5px] font-bold text-violet-600 shrink-0">Edit →</span>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'departments' ? (
        <div className="space-y-3">
          <Card className="p-4 flex gap-2">
            <input value={newDeptName} onChange={(e) => setNewDeptName(e.target.value)} placeholder="Add Department (e.g. Legal, Customer Success)…" className="flex-1 px-3 py-2 rounded-xl border text-xs outline-none" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <Button size="sm" variant="saffron" onClick={() => {
              if (!newDeptName.trim()) return;
              setDepts((p) => [...p, { id: `ed_${Date.now()}`, code: newDeptName.trim().slice(0, 3).toUpperCase(), name: newDeptName.trim(), color: '#059669', description: '' }]);
              setNewDeptName(''); setDirty(true);
            }}><Plus className="w-3.5 h-3.5" /> Add Department</Button>
          </Card>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {depts.map((d) => (
              <div
                key={d.id}
                onClick={() => openDrawer({ kind: 'department', id: d.id })}
                className="hs-card p-4 flex items-start justify-between gap-2 cursor-pointer transition hover:border-emerald-500 hover:shadow-md"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }} /><strong className="text-sm">{d.name}</strong><Badge tone="jade">{d.code}</Badge></div>
                  <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{d.description || 'Global functional department'}</p>
                </div>
                <span className="text-[10.5px] font-bold text-emerald-600 shrink-0">Details →</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div ref={flowRef} className="scroll-mt-4">
            <Card className="p-5">
              <LiveReportingFlow
                employees={allEmployees}
                levels={levels}
                parentName={parent.name || 'Global Parent'}
                open={flowOpen}
                onToggleOpen={() => setFlowOpen((v) => !v)}
                onNodeClick={(emp) => openTierByTitle(emp.tier)}
              />
            </Card>
          </div>

          <Card className="p-4 flex gap-2">
            <input value={newLevelTitle} onChange={(e) => setNewLevelTitle(e.target.value)} placeholder="Add Reporting Tier (e.g. Principal, Intern)…" className="flex-1 px-3 py-2 rounded-xl border text-xs outline-none" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
            <Button size="sm" variant="saffron" onClick={() => {
              if (!newLevelTitle.trim()) return;
              setLevels((p) => [...p, { id: `rl_${Date.now()}`, order: p.length + 1, code: `L${p.length + 1}`, title: newLevelTitle.trim(), description: 'Custom reporting tier', color: '#475569', members: [], members_count: 0 }]);
              setNewLevelTitle(''); setDirty(true);
            }}><Plus className="w-3.5 h-3.5" /> Add Tier</Button>
          </Card>

          <div className="space-y-2.5">
            {levels.map((lv) => (
              <div
                key={lv.id}
                onClick={() => openDrawer({ kind: 'reporting', id: lv.id })}
                className="hs-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer transition hover:border-orange-500 hover:shadow-md"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="font-mono-num text-xs font-extrabold px-2.5 py-1 rounded-lg text-white shrink-0" style={{ backgroundColor: lv.color || '#0F172A' }}>{lv.code}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <strong className="text-sm">{lv.title}</strong>
                      <Badge tone="neutral">{lv.members_count ?? 0} employee(s)</Badge>
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{lv.description}</p>
                    {(lv.members || []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {lv.members.map((m: any) => (
                          <span key={m.member_id} className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 inline-flex items-center gap-1">
                            {m.full_name} <span className="opacity-60">({m.title})</span>
                            <span className={`px-1.5 py-0 rounded-full text-[9.5px] font-bold ${(m.direct_reports_count ?? 0) > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                              {m.direct_reports_count ?? 0} team
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <span className="text-[10.5px] font-bold text-orange-600 shrink-0">Inspect →</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── INTERACTIVE SLIDE-OVER DETAIL & EDIT DRAWER ── */}
      {drawer && (
        <div className="fixed inset-0 z-[95] bg-slate-950/55 backdrop-blur-sm flex justify-end" onClick={() => setDrawer(null)}>
          <div
            className="w-full max-w-lg h-full flex flex-col border-l shadow-2xl overflow-hidden"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="px-5 py-4 border-b flex items-center justify-between gap-2" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-saffron)' }}>
                  {drawer.kind === 'parent' ? 'Global Parent Company' : drawer.kind === 'subsidiary' ? 'Subsidiary & City Hubs' : drawer.kind === 'bu' ? 'Business Unit' : drawer.kind === 'department' ? 'Global Department' : 'Reporting Hierarchy Tier'}
                </div>
                <h3 className="text-lg font-extrabold truncate">{draft.name || draft.title || 'Details'}</h3>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button type="button" onClick={copySummary} className="p-2 rounded-lg border bg-white hover:bg-slate-50" style={{ borderColor: 'var(--hs-border)' }} title="Copy JSON details">
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => setDrawer(null)} className="p-2 rounded-lg border bg-white hover:bg-slate-50" style={{ borderColor: 'var(--hs-border)' }}>
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {drawer.kind === 'parent' && (
                <>
                  <FieldLabel label="Company Name"><input value={draft.name || ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inputCls} style={inputStyle} /></FieldLabel>
                  <div className="grid grid-cols-2 gap-3">
                    <FieldLabel label="Entity Code"><input value={draft.code || ''} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} className={`${inputCls} font-mono-num`} style={inputStyle} /></FieldLabel>
                    <FieldLabel label="Headquarters"><input value={draft.headquarters || ''} onChange={(e) => setDraft({ ...draft, headquarters: e.target.value })} className={inputCls} style={inputStyle} /></FieldLabel>
                  </div>
                  <FieldLabel label="Industry"><input value={draft.industry || ''} onChange={(e) => setDraft({ ...draft, industry: e.target.value })} className={inputCls} style={inputStyle} /></FieldLabel>
                  <FieldLabel label="Website"><input value={draft.website || ''} onChange={(e) => setDraft({ ...draft, website: e.target.value })} className={inputCls} style={inputStyle} /></FieldLabel>
                  <FieldLabel label="Tagline"><textarea rows={2} value={draft.tagline || ''} onChange={(e) => setDraft({ ...draft, tagline: e.target.value })} className={inputCls} style={inputStyle} /></FieldLabel>
                </>
              )}

              {drawer.kind === 'subsidiary' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <FieldLabel label="Country / Subsidiary"><input value={draft.name || ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inputCls} style={inputStyle} /></FieldLabel>
                    <FieldLabel label="ISO Code"><input value={draft.code || ''} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} className={`${inputCls} font-mono-num`} style={inputStyle} /></FieldLabel>
                  </div>
                  <FieldLabel label="Legal Entity Name"><input value={draft.legal_entity || ''} onChange={(e) => setDraft({ ...draft, legal_entity: e.target.value })} className={inputCls} style={inputStyle} /></FieldLabel>
                  <div className="grid grid-cols-2 gap-3">
                    <FieldLabel label="Region">
                      <select value={draft.region || 'APAC'} onChange={(e) => setDraft({ ...draft, region: e.target.value })} className={`${inputCls} font-bold`} style={inputStyle}>
                        {['APAC', 'AMER', 'EMEA', 'Global'].map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </FieldLabel>
                    <FieldLabel label="Currency">
                      <select value={draft.currency || 'USD'} onChange={(e) => setDraft({ ...draft, currency: e.target.value })} className={`${inputCls} font-bold`} style={inputStyle}>
                        {['INR', 'USD', 'GBP', 'SGD', 'EUR', 'AUD'].map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </FieldLabel>
                  </div>
                  <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="font-extrabold">City Hubs ({(draft.hubs || []).length})</div>
                    <div className="flex flex-wrap gap-1.5">
                      {(draft.hubs || []).map((h: string) => (
                        <span
                          key={h}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold ${drawer.highlightHub === h ? 'bg-amber-100 border-amber-400 text-amber-900' : 'bg-sky-50 border-sky-200 text-sky-800'}`}
                        >
                          <MapPin className="w-3 h-3" /> {h}
                          <button type="button" onClick={() => setDraft({ ...draft, hubs: draft.hubs.filter((x: string) => x !== h) })} className="ml-0.5 hover:text-rose-600">×</button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input value={hubInput} onChange={(e) => setHubInput(e.target.value)} placeholder="Add new city hub (e.g. Mumbai)…" className={`flex-1 ${inputCls}`} style={inputStyle} />
                      <Button size="sm" variant="outline" onClick={() => {
                        const v = hubInput.trim();
                        if (!v) return;
                        setDraft({ ...draft, hubs: [...(draft.hubs || []), v] });
                        setHubInput('');
                      }}>+ Add Hub</Button>
                    </div>
                  </div>
                </>
              )}

              {(drawer.kind === 'bu' || drawer.kind === 'department') && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <FieldLabel label="Name"><input value={draft.name || ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inputCls} style={inputStyle} /></FieldLabel>
                    <FieldLabel label="Code"><input value={draft.code || ''} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} className={`${inputCls} font-mono-num`} style={inputStyle} /></FieldLabel>
                  </div>
                  <FieldLabel label="Description"><textarea rows={3} value={draft.description || ''} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className={inputCls} style={inputStyle} /></FieldLabel>
                  <ColorPicker value={draft.color || '#2563EB'} onChange={(c) => setDraft({ ...draft, color: c })} />
                  <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="font-extrabold">Quick Workspace Links</div>
                    <div className="flex flex-wrap gap-2">
                      <Link to="/department-teams"><Button size="sm" variant="outline"><ExternalLink className="w-3 h-3" /> Logins &amp; Permissions</Button></Link>
                      <Link to="/hrms"><Button size="sm" variant="outline"><ExternalLink className="w-3 h-3" /> HRMS Employees</Button></Link>
                      <Link to="/jobs/new"><Button size="sm" variant="outline"><ExternalLink className="w-3 h-3" /> Post Job Here</Button></Link>
                    </div>
                  </div>
                </>
              )}

              {drawer.kind === 'reporting' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <FieldLabel label="Tier Title"><input value={draft.title || ''} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className={inputCls} style={inputStyle} /></FieldLabel>
                    <FieldLabel label="Tier Code"><input value={draft.code || ''} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} className={`${inputCls} font-mono-num`} style={inputStyle} /></FieldLabel>
                  </div>
                  <FieldLabel label="Authority & Scope"><textarea rows={2} value={draft.description || ''} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className={inputCls} style={inputStyle} /></FieldLabel>
                  <ColorPicker value={draft.color || '#0F172A'} onChange={(c) => setDraft({ ...draft, color: c })} />

                  <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold">Employees Mapped to {draft.title} ({(draft.members || []).length})</span>
                      <Link to="/hrms" className="text-[11px] font-bold hover:underline" style={{ color: 'var(--hs-saffron)' }}>Manage in HRMS →</Link>
                    </div>
                    {(draft.members || []).length === 0 ? (
                      <div className="p-3 rounded-xl border border-dashed text-center" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                        No employees currently mapped to this tier.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {draft.members.map((m: any) => {
                          const team: any[] = m.direct_reports || [];
                          const chain = getReportingChain(m.member_id);
                          const eligible = getEligibleReports(m.member_id);
                          const selectedEmpId = assignPick[m.member_id] || '';
                          const fallbackMgrId = m.reporting_manager_id || allEmployees.find((e) => e.role_code === 'employer_owner' && e.member_id !== m.member_id)?.member_id || '';
                          return (
                            <div key={m.member_id} className="rounded-xl border overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                              <div className="p-3 flex items-start justify-between gap-2">
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-extrabold text-[12.5px]">{m.full_name}</span>
                                    {m.employee_code && (
                                      <span className="font-mono-num text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-white border" style={{ borderColor: 'var(--hs-border)' }}>
                                        {m.employee_code}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] font-medium" style={{ color: 'var(--hs-muted)' }}>
                                    {m.title} · {m.department_name || 'General'}{m.work_location ? ` · ${m.work_location}` : ''}
                                  </div>
                                  <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>
                                    {m.email}
                                    {m.reporting_manager_name && (
                                      <span> · Reports to <strong className="text-slate-700">{m.reporting_manager_name}</strong></span>
                                    )}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => navigator.clipboard?.writeText(m.email).then(() => toast('Email copied!', 'success'))}
                                  className="p-1.5 rounded-lg border bg-white hover:bg-slate-50 shrink-0"
                                  style={{ borderColor: 'var(--hs-border)' }}
                                  title="Copy Email"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                              </div>

                              {/* Visual Reporting Flow Chain */}
                              <div className="border-t bg-slate-50/90 px-3 py-2 flex items-center gap-1.5 flex-wrap" style={{ borderColor: 'var(--hs-border)' }}>
                                <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-slate-500 mr-0.5">Flow:</span>
                                {chain.map((anc) => (
                                  <React.Fragment key={anc.member_id}>
                                    <button
                                      type="button"
                                      onClick={() => openTierByTitle(anc.tier)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border text-[10px] font-semibold text-slate-700 hover:border-blue-400 hover:text-blue-700 transition"
                                      style={{ borderColor: 'var(--hs-border)' }}
                                      title={`Jump to ${anc.tier} tier`}
                                    >
                                      <span>{anc.full_name}</span>
                                      <span className="opacity-60">({anc.tier})</span>
                                    </button>
                                    <span className="text-[10px] text-slate-400 font-bold">→</span>
                                  </React.Fragment>
                                ))}
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold text-white"
                                  style={{ backgroundColor: draft.color || '#059669' }}
                                >
                                  {m.full_name} ({draft.title})
                                </span>
                                <span className="text-[10px] text-slate-400 font-bold">→</span>
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${team.length > 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-dashed border-slate-300 text-slate-500'}`}>
                                  {team.length > 0 ? `${team.length} direct report${team.length === 1 ? '' : 's'}` : '0 direct reports'}
                                </span>
                              </div>

                              {/* Nested Team Members / Direct Reports */}
                              <div className="border-t bg-white px-3 py-2.5 space-y-2" style={{ borderColor: 'var(--hs-border)' }}>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-slate-800">
                                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                                    {m.full_name.split(' ')[0]}&apos;s Team Members ({team.length})
                                  </span>
                                  {(m.all_team_count ?? 0) > team.length && (
                                    <Badge tone="jade">{m.all_team_count} total incl. indirect</Badge>
                                  )}
                                </div>

                                {team.length === 0 ? (
                                  <div className="text-[11px] px-2.5 py-2 rounded-lg border border-dashed" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                                    No team members currently report to {m.full_name}. Use the selector below to assign existing employees under {m.full_name.split(' ')[0]}.
                                  </div>
                                ) : (
                                  <div className="space-y-1.5">
                                    {team.map((tm: any) => (
                                      <div
                                        key={tm.member_id}
                                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border"
                                        style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
                                      >
                                        <div className="min-w-0">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="font-bold text-[11.5px] truncate">{tm.full_name}</span>
                                            {tm.employee_code && (
                                              <span className="font-mono-num text-[9px] font-semibold px-1.5 py-0.5 rounded bg-white border" style={{ borderColor: 'var(--hs-border)' }}>
                                                {tm.employee_code}
                                              </span>
                                            )}
                                          </div>
                                          <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>
                                            {tm.title} · {tm.department_name || 'General'} · {tm.email}
                                          </div>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => navigator.clipboard?.writeText(tm.email).then(() => toast('Email copied!', 'success'))}
                                            className="p-1.5 rounded-lg border bg-white hover:bg-slate-50"
                                            style={{ borderColor: 'var(--hs-border)' }}
                                            title="Copy Email"
                                          >
                                            <Copy className="w-3 h-3" />
                                          </button>
                                          {fallbackMgrId && fallbackMgrId !== tm.member_id && (
                                            <button
                                              type="button"
                                              disabled={assignManagerMut.isPending}
                                              onClick={() => assignManagerMut.mutate({ employeeId: tm.member_id, managerId: fallbackMgrId })}
                                              className="p-1.5 rounded-lg border bg-white hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200"
                                              style={{ borderColor: 'var(--hs-border)' }}
                                              title={`Remove from ${m.full_name}'s direct team (reassign upward)`}
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {eligible.length > 0 && (
                                  <div className="flex items-center gap-2 pt-1">
                                    <select
                                      value={selectedEmpId}
                                      onChange={(e) => setAssignPick((p) => ({ ...p, [m.member_id]: e.target.value }))}
                                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium outline-none"
                                      style={inputStyle}
                                    >
                                      <option value="">+ Assign employee to {m.full_name.split(' ')[0]}&apos;s team…</option>
                                      {eligible.map((emp) => (
                                        <option key={emp.member_id} value={emp.member_id}>
                                          {emp.full_name} ({emp.title} · {emp.department_name})
                                        </option>
                                      ))}
                                    </select>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={!selectedEmpId || assignManagerMut.isPending}
                                      onClick={() => assignManagerMut.mutate({ employeeId: selectedEmpId, managerId: m.member_id })}
                                    >
                                      Assign
                                    </Button>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Reorder + Duplicate Tools */}
              {drawer.kind !== 'parent' && (
                <div className="pt-3 border-t flex items-center justify-between gap-2 flex-wrap" style={{ borderColor: 'var(--hs-border)' }}>
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => {
                      const arr = drawer.kind === 'subsidiary' ? subs : drawer.kind === 'bu' ? bus : drawer.kind === 'department' ? depts : levels;
                      moveItem(arr, drawer.id, -1, drawer.kind);
                    }}><ArrowUp className="w-3 h-3" /> Move Up</Button>
                    <Button size="sm" variant="outline" onClick={() => {
                      const arr = drawer.kind === 'subsidiary' ? subs : drawer.kind === 'bu' ? bus : drawer.kind === 'department' ? depts : levels;
                      moveItem(arr, drawer.id, 1, drawer.kind);
                    }}><ArrowDown className="w-3 h-3" /> Move Down</Button>
                  </div>
                  <Button size="sm" variant="outline" onClick={handleDuplicate}>
                    <Copy className="w-3 h-3" /> Duplicate
                  </Button>
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="px-5 py-3.5 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
              {drawer.kind !== 'parent' ? (
                <Button size="sm" variant="danger" onClick={handleDrawerDelete}>
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </Button>
              ) : <span />}
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setDrawer(null)}>Cancel</Button>
                <Button size="sm" variant="jade" onClick={handleDrawerSave}>
                  <Save className="w-3.5 h-3.5" /> Save &amp; Sync
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const inputCls = 'w-full px-3 py-2 rounded-xl border text-xs outline-none focus:ring-2 focus:ring-blue-500/25';
const inputStyle = { backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' };

const FieldLabel: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="block space-y-1">
    <span className="font-bold text-[11px]">{label}</span>
    {children}
  </label>
);

const ColorPicker: React.FC<{ value: string; onChange: (c: string) => void }> = ({ value, onChange }) => (
  <div className="space-y-1.5">
    <span className="font-bold text-[11px] block">Accent Color</span>
    <div className="flex flex-wrap gap-2">
      {SWATCHES.map((c) => (
        <button key={c} type="button" onClick={() => onChange(c)} className="w-7 h-7 rounded-full border-2 flex items-center justify-center transition hover:scale-110" style={{ backgroundColor: c, borderColor: value === c ? '#0F172A' : 'transparent' }}>
          {value === c && <Check className="w-3.5 h-3.5 text-white" />}
        </button>
      ))}
    </div>
  </div>
);

const LiveReportingFlow: React.FC<{
  employees: any[];
  levels: any[];
  parentName: string;
  open: boolean;
  onToggleOpen: () => void;
  onNodeClick: (emp: any) => void;
}> = ({ employees, levels, parentName, open, onToggleOpen, onNodeClick }) => {
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());

  const tierColorMap = new Map<string, { color: string; code: string }>();
  levels.forEach((lv) => tierColorMap.set(lv.title, { color: lv.color || '#475569', code: lv.code || 'L?' }));

  const empIds = new Set(employees.map((e) => e.member_id));
  const childrenByMgr = new Map<string, any[]>();
  const roots: any[] = [];

  employees.forEach((e) => {
    const mid = e.reporting_manager_id;
    if (!mid || !empIds.has(mid) || mid === e.member_id) {
      roots.push(e);
    } else {
      const list = childrenByMgr.get(mid) || [];
      list.push(e);
      childrenByMgr.set(mid, list);
    }
  });

  const managerNodeIds = Array.from(childrenByMgr.keys());
  const toggleNode = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const collapseAllBranches = () => setCollapsedIds(new Set(managerNodeIds));
  const expandAllBranches = () => setCollapsedIds(new Set());

  const renderNode = (emp: any, visited: Set<string>): React.ReactNode => {
    if (visited.has(emp.member_id)) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(emp.member_id);
    const kids = (childrenByMgr.get(emp.member_id) || []).filter((k) => !nextVisited.has(k.member_id));
    const isCollapsed = collapsedIds.has(emp.member_id);
    const meta = tierColorMap.get(emp.tier) || { color: '#475569', code: 'L?' };
    const isManagerTier = ['CEO', 'VP', 'Director', 'Senior Manager', 'Manager', 'Team Lead'].includes(emp.tier);

    return (
      <div key={emp.member_id} className="flex flex-col items-center">
        <button
          type="button"
          onClick={() => onNodeClick(emp)}
          className="group text-left min-w-[205px] max-w-[235px] rounded-xl border bg-white px-3 py-2.5 shadow-sm transition hover:shadow-md hover:-translate-y-0.5 hover:border-blue-500"
          style={{ borderColor: 'var(--hs-border)' }}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-mono-num text-[9.5px] font-extrabold px-1.5 py-0.5 rounded text-white" style={{ backgroundColor: meta.color }}>
              {meta.code} · {emp.tier}
            </span>
            <span className={`font-mono-num text-[9.5px] font-bold px-1.5 py-0.5 rounded-full ${kids.length > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
              {kids.length} team
            </span>
          </div>
          <div className="text-xs font-extrabold truncate" style={{ color: 'var(--hs-ink)' }}>{emp.full_name}</div>
          <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{emp.title}</div>
          <div className="text-[10px] truncate mt-0.5 font-medium" style={{ color: 'var(--hs-muted)' }}>
            {emp.employee_code ? `${emp.employee_code} · ` : ''}{emp.department_name || 'General'}
          </div>
        </button>

        {kids.length > 0 ? (
          <div className="flex flex-col items-center">
            {/* Collapse / Expand toggle pill on stem */}
            <div className="w-0.5 h-2.5 bg-slate-300" />
            <button
              type="button"
              onClick={() => toggleNode(emp.member_id)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9.5px] font-extrabold transition shadow-sm ${
                isCollapsed
                  ? 'bg-orange-50 border-orange-300 text-orange-700 hover:bg-orange-100'
                  : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
              }`}
              title={isCollapsed ? `Expand ${kids.length} direct report(s)` : 'Collapse branch'}
            >
              {isCollapsed ? (
                <>
                  <ChevronDown className="w-3 h-3" /> +{kids.length} hidden
                </>
              ) : (
                <>
                  <ChevronUp className="w-3 h-3" /> Hide
                </>
              )}
            </button>

            {!isCollapsed && (
              <>
                <div className="w-0.5 h-3 bg-slate-300" />
                {/* Children row with horizontal bus line */}
                <div className="flex items-start gap-4 relative">
                  {kids.map((child, idx) => (
                    <div key={child.member_id} className="flex flex-col items-center relative">
                      {kids.length > 1 && (
                        <div
                          className="h-0.5 bg-slate-300 absolute top-0"
                          style={{
                            left: idx === 0 ? '50%' : '-8px',
                            right: idx === kids.length - 1 ? '50%' : '-8px',
                          }}
                        />
                      )}
                      <div className="w-0.5 h-5 bg-slate-300" />
                      {renderNode(child, nextVisited)}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : isManagerTier ? (
          <div className="flex flex-col items-center">
            <div className="w-0.5 h-3 border-l border-dashed border-slate-300" />
            <button
              type="button"
              onClick={() => onNodeClick(emp)}
              className="text-[9.5px] font-semibold px-2 py-0.5 rounded-full border border-dashed border-slate-300 text-slate-500 hover:border-orange-400 hover:text-orange-600 transition"
            >
              No direct reports yet · + Assign
            </button>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={onToggleOpen}
          className="text-left group"
          title={open ? 'Collapse Live Hierarchy Reporting Flow' : 'Expand Live Hierarchy Reporting Flow'}
        >
          <div className="inline-flex items-center gap-1.5 text-sm font-extrabold group-hover:text-orange-700 transition" style={{ color: 'var(--hs-ink)' }}>
            <GitBranch className="w-4 h-4 text-orange-600" /> Live Hierarchy Reporting Flow ({parentName})
          </div>
          <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
            Real-time top-down reporting lines across {employees.length} employee(s). Click any card to inspect tier details or assign team members.
          </p>
        </button>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Badge tone="saffron">{employees.length} mapped</Badge>
          {open && managerNodeIds.length > 0 && (
            <>
              <button
                type="button"
                onClick={expandAllBranches}
                className="px-2.5 py-1 rounded-lg border text-[11px] font-bold bg-white hover:bg-slate-50 transition"
                style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              >
                Expand All
              </button>
              <button
                type="button"
                onClick={collapseAllBranches}
                className="px-2.5 py-1 rounded-lg border text-[11px] font-bold bg-white hover:bg-slate-50 transition"
                style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              >
                Collapse Branches
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onToggleOpen}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold bg-white hover:bg-slate-50 transition"
            style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
          >
            {open ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" /> Collapse
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" /> Expand
              </>
            )}
          </button>
        </div>
      </div>

      {open && (
        employees.length === 0 ? (
          <div className="p-6 rounded-xl border border-dashed text-center text-xs" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
            No employees found to build the reporting flow.
          </div>
        ) : (
          <div className="rounded-2xl border p-5 overflow-x-auto" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            <div className="min-w-fit flex justify-center gap-8">
              {roots.map((r) => renderNode(r, new Set()))}
            </div>
          </div>
        )
      )}
    </div>
  );
};
