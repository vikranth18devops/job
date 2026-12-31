import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight, Briefcase, Calendar, CheckCircle2, Clock, CreditCard, ExternalLink,
  Kanban, LayoutGrid, Mail, MessageSquare, Phone, PhoneCall, Plus, RefreshCw,
  RotateCcw, Search, Send, Sparkles, Table2, TrendingUp, Users, X,
} from 'lucide-react';
import {
  api, Badge, Button, Card, EmptyState, Input, Modal, Textarea, useToast,
} from '@hiresphere/shared-ui';

type ViewMode = 'board' | 'table' | 'grid';
type Tone = 'indigo' | 'orchid' | 'saffron' | 'jade' | 'rose' | 'neutral';

const MODULE_STYLE: Record<string, { label: string; badge: Tone; icon: React.ReactNode; bar: string }> = {
  ATS: { label: 'ATS Tool', badge: 'indigo', icon: <Briefcase className="w-3 h-3" />, bar: 'bg-indigo-500' },
  Payroll: { label: 'Payroll', badge: 'jade', icon: <CreditCard className="w-3 h-3" />, bar: 'bg-emerald-500' },
  HRMS: { label: 'HRMS', badge: 'orchid', icon: <Users className="w-3 h-3" />, bar: 'bg-violet-500' },
};

const STAGE_META = {
  new: { title: 'New Requests', statuses: ['open'], accent: 'border-t-amber-500', dot: 'bg-amber-500', pill: 'saffron' as Tone },
  active: { title: 'Scheduled / Active', statuses: ['in_progress', 'escalated'], accent: 'border-t-indigo-500', dot: 'bg-indigo-500', pill: 'indigo' as Tone },
  done: { title: 'Completed', statuses: ['resolved', 'closed'], accent: 'border-t-emerald-500', dot: 'bg-emerald-500', pill: 'jade' as Tone },
} as const;

function getStage(status: string): 'new' | 'active' | 'done' {
  if (status === 'resolved' || status === 'closed') return 'done';
  if (status === 'in_progress' || status === 'escalated') return 'active';
  return 'new';
}

function fmtDate(iso?: string | null): string {
  if (!iso) return 'Flexible';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function initials(name?: string): string {
  const parts = String(name || 'CO').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase() || 'CO';
}

export const AdminDemoRequestsPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();

  const [view, setView] = useState<ViewMode>('board');
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState<'all' | 'ATS' | 'Payroll' | 'HRMS'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [outreachChannel, setOutreachChannel] = useState<'call' | 'email' | 'chat'>('call');
  const [outreachBody, setOutreachBody] = useState('');
  const [callDuration, setCallDuration] = useState('15');
  const [callOutcome, setCallOutcome] = useState('connected');

  const [showCreate, setShowCreate] = useState(false);
  const [leadForm, setLeadForm] = useState({
    full_name: '',
    company_name: '',
    work_email: '',
    phone: '',
    company_size: '51-200',
    modules: ['ATS', 'Payroll', 'HRMS'] as string[],
    preferred_date: '',
    preferred_channel: 'call' as 'call' | 'email' | 'chat',
    notes: '',
  });

  const q = useQuery({
    queryKey: ['admin-support'],
    queryFn: () => api.get('/admin/support'),
    refetchInterval: 4_000,
    refetchOnWindowFocus: true,
  });

  const allTickets: any[] = q.data?.data?.tickets || [];
  const demoRequests: any[] = useMemo(
    () => q.data?.data?.demo_requests || allTickets.filter((t) => t.is_demo_request),
    [q.data, allTickets],
  );

  const filtered = useMemo(() => {
    const ql = search.trim().toLowerCase();
    return demoRequests.filter((d) => {
      if (moduleFilter !== 'all' && !(d.demo_modules || []).includes(moduleFilter)) return false;
      if (ql) {
        const hay = `${d.ticket_number} ${d.company_name} ${d.contact_name} ${d.contact_email} ${d.contact_phone} ${(d.demo_modules || []).join(' ')}`.toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      return true;
    });
  }, [demoRequests, search, moduleFilter]);

  const byStage = useMemo(() => ({
    new: filtered.filter((d) => getStage(d.status) === 'new'),
    active: filtered.filter((d) => getStage(d.status) === 'active'),
    done: filtered.filter((d) => getStage(d.status) === 'done'),
  }), [filtered]);

  const kpis = useMemo(() => {
    const total = demoRequests.length;
    const pending = demoRequests.filter((d) => getStage(d.status) === 'new').length;
    const active = demoRequests.filter((d) => getStage(d.status) === 'active').length;
    const done = demoRequests.filter((d) => getStage(d.status) === 'done').length;
    const rate = total > 0 ? Math.round((done / total) * 100) : 0;
    const modCount = { ATS: 0, Payroll: 0, HRMS: 0 };
    for (const d of demoRequests) {
      for (const m of d.demo_modules || []) {
        if (m in modCount) modCount[m as keyof typeof modCount] += 1;
      }
    }
    return { total, pending, active, done, rate, modCount };
  }, [demoRequests]);

  const activeLead = useMemo(
    () => (selectedId ? demoRequests.find((d) => d.id === selectedId) || null : null),
    [demoRequests, selectedId],
  );

  const stageMut = useMutation({
    mutationFn: (vars: { id: string; status: string; notes?: string }) =>
      api.patch(`/admin/support/tickets/${vars.id}`, {
        status: vars.status,
        resolution_notes: vars.notes,
      }),
    onSuccess: () => {
      toast('Demo stage updated', 'success');
      qc.invalidateQueries({ queryKey: ['admin-support'] });
    },
    onError: (err: any) => toast(err?.message || 'Failed to update stage', 'error'),
  });

  const outreachMut = useMutation({
    mutationFn: (vars: { id: string; body: Record<string, any> }) =>
      api.post(`/admin/support/tickets/${vars.id}/message`, vars.body),
    onSuccess: (res: any) => {
      toast(res?.message || 'Outreach logged', 'success');
      setOutreachBody('');
      qc.invalidateQueries({ queryKey: ['admin-support'] });
    },
    onError: (err: any) => toast(err?.message || 'Failed to send outreach', 'error'),
  });

  const createLeadMut = useMutation({
    mutationFn: (body: typeof leadForm) => api.post('/public/demo-requests', body),
    onSuccess: (res: any) => {
      toast(res?.message || 'Demo lead added', 'success');
      setShowCreate(false);
      setLeadForm({
        full_name: '', company_name: '', work_email: '', phone: '',
        company_size: '51-200', modules: ['ATS', 'Payroll', 'HRMS'],
        preferred_date: '', preferred_channel: 'call', notes: '',
      });
      qc.invalidateQueries({ queryKey: ['admin-support'] });
    },
    onError: (err: any) => toast(err?.message || 'Failed to add demo lead', 'error'),
  });

  const openLead = (d: any) => {
    setSelectedId(d.id);
    setOutreachChannel(d.preferred_channel === 'email' ? 'email' : d.preferred_channel === 'chat' ? 'chat' : 'call');
  };

  const renderLeadCard = (d: any, compact = false) => {
    const stage = getStage(d.status);
    return (
      <div
        key={d.id}
        onClick={() => openLead(d)}
        className="group cursor-pointer rounded-2xl border bg-white dark:bg-slate-900/80 p-3.5 shadow-sm hover:shadow-md hover:border-indigo-400/70 transition-all space-y-3"
        style={{ borderColor: 'var(--hs-border)' }}
      >
        <div className="flex items-start gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 via-blue-600 to-violet-600 text-white font-display font-black text-xs flex items-center justify-center shrink-0 shadow-sm">
            {initials(d.company_name)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-[10.5px] font-bold text-indigo-600">{d.ticket_number}</span>
              <span className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{fmtDate(d.created_at)}</span>
            </div>
            <h4 className="font-display font-extrabold text-sm truncate group-hover:text-indigo-600 transition" style={{ color: 'var(--hs-ink)' }}>
              {d.company_name}
            </h4>
            <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>
              {d.contact_name}{d.company_size ? ` · ${d.company_size} emp` : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          {(d.demo_modules || []).map((m: string) => {
            const ms = MODULE_STYLE[m] || { label: m, badge: 'neutral' as Tone, icon: null };
            return (
              <Badge key={m} tone={ms.badge}>
                <span className="inline-flex items-center gap-1">{ms.icon}{ms.label}</span>
              </Badge>
            );
          })}
        </div>

        {!compact && (
          <div className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60" style={{ color: 'var(--hs-muted)' }}>
            <span className="inline-flex items-center gap-1 font-semibold">
              <Calendar className="w-3 h-3 text-indigo-500" />
              {fmtDate(d.preferred_date)}
            </span>
            <span className="uppercase font-bold text-[10px] tracking-wide">
              via {d.preferred_channel || 'call'}
            </span>
          </div>
        )}

        <div
          className="flex items-center justify-between gap-1.5 pt-2 border-t"
          style={{ borderColor: 'var(--hs-border)' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1">
            {d.contact_phone && (
              <a
                href={`tel:${d.contact_phone}`}
                title="Call prospect"
                className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 hover:bg-emerald-600 hover:text-white flex items-center justify-center transition"
              >
                <Phone className="w-3.5 h-3.5" />
              </a>
            )}
            {d.contact_email && (
              <a
                href={`mailto:${d.contact_email}`}
                title="Email prospect"
                className="w-7 h-7 rounded-lg bg-violet-500/10 text-violet-600 hover:bg-violet-600 hover:text-white flex items-center justify-center transition"
              >
                <Mail className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={() => openLead(d)}
              title="Open details"
              className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 hover:bg-blue-600 hover:text-white flex items-center justify-center transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          {stage === 'new' && (
            <button
              type="button"
              onClick={() => stageMut.mutate({ id: d.id, status: 'in_progress' })}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10.5px] font-bold transition"
            >
              Schedule <ArrowRight className="w-3 h-3" />
            </button>
          )}
          {stage === 'active' && (
            <button
              type="button"
              onClick={() => stageMut.mutate({ id: d.id, status: 'resolved', notes: 'Live product demo completed.' })}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold transition"
            >
              <CheckCircle2 className="w-3 h-3" /> Complete
            </button>
          )}
          {stage === 'done' && (
            <button
              type="button"
              onClick={() => stageMut.mutate({ id: d.id, status: 'open' })}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 text-[10.5px] font-bold transition"
              style={{ color: 'var(--hs-ink)' }}
            >
              <RotateCcw className="w-3 h-3" /> Reopen
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Executive Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-5 sm:p-6 shadow-lg" style={{ borderColor: 'rgba(99,102,241,0.28)' }}>
        <div className="absolute -top-20 -right-16 w-64 h-64 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 left-1/3 w-64 h-64 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10.5px] font-bold uppercase tracking-wider text-indigo-200">
              <Sparkles className="w-3 h-3" /> Live Marketplace Lead Pipeline
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-black tracking-tight">
              Product Demo Requests
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
              Track, schedule, and follow up on inbound <strong>ATS</strong>, <strong>Payroll</strong>, and <strong>HRMS</strong> demo bookings submitted from the Candidate Marketplace.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => q.refetch()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold transition"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Sync
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-400 hover:to-violet-400 text-xs font-extrabold shadow-md transition"
            >
              <Plus className="w-3.5 h-3.5" /> Log Demo Lead
            </button>
          </div>
        </div>

        {/* KPI Row inside Hero */}
        <div className="relative grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3 mt-5 pt-5 border-t border-white/10">
          {[
            { label: 'Total Requests', value: kpis.total, sub: 'All time', color: 'text-white' },
            { label: 'Awaiting Contact', value: kpis.pending, sub: 'Needs outreach', color: 'text-amber-300' },
            { label: 'Scheduled / Active', value: kpis.active, sub: 'In pipeline', color: 'text-indigo-300' },
            { label: 'Completed Demos', value: kpis.done, sub: `${kpis.rate}% completion`, color: 'text-emerald-300' },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl bg-white/5 border border-white/10 px-3.5 py-2.5">
              <div className="text-[10.5px] uppercase tracking-wider text-slate-300 font-semibold">{k.label}</div>
              <div className={`text-2xl font-display font-black leading-tight mt-0.5 ${k.color}`}>{k.value}</div>
              <div className="text-[10.5px] text-slate-400 mt-0.5">{k.sub}</div>
            </div>
          ))}

          {/* Demand Mix */}
          <div className="col-span-2 sm:col-span-4 lg:col-span-1 rounded-2xl bg-white/5 border border-white/10 px-3.5 py-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[10.5px] uppercase tracking-wider text-slate-300 font-semibold">
              <span>Module Demand</span>
              <TrendingUp className="w-3.5 h-3.5 text-emerald-300" />
            </div>
            <div className="space-y-1.5 mt-1.5">
              {(['ATS', 'Payroll', 'HRMS'] as const).map((m) => {
                const pct = kpis.total > 0 ? Math.round((kpis.modCount[m] / kpis.total) * 100) : 0;
                return (
                  <div key={m} className="flex items-center gap-2 text-[10.5px]">
                    <span className="w-12 font-bold text-slate-200">{m}</span>
                    <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div className={`h-full rounded-full ${MODULE_STYLE[m].bar}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-5 text-right font-mono text-slate-300">{kpis.modCount[m]}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Filter & View Switcher Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border bg-white dark:bg-slate-900/70 p-3" style={{ borderColor: 'var(--hs-border)' }}>
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, contact, ref..."
              className="w-full h-9 pl-8 pr-3 rounded-xl border text-xs bg-slate-50 dark:bg-slate-800/70"
              style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {(['all', 'ATS', 'Payroll', 'HRMS'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModuleFilter(m)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  moduleFilter === m
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {m === 'all' ? 'All Modules' : m}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start md:self-auto">
          {([
            { k: 'board', icon: <Kanban className="w-3.5 h-3.5" />, label: 'Pipeline' },
            { k: 'table', icon: <Table2 className="w-3.5 h-3.5" />, label: 'Table' },
            { k: 'grid', icon: <LayoutGrid className="w-3.5 h-3.5" />, label: 'Cards' },
          ] as const).map((v) => (
            <button
              key={v.k}
              type="button"
              onClick={() => setView(v.k)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                view === v.k
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {v.icon} {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            title="No demo requests match"
            description="Submit a booking from the Candidate Portal or click Log Demo Lead above."
            action={<Button size="sm" onClick={() => setShowCreate(true)}><Plus className="w-3.5 h-3.5 mr-1" /> Log Demo Lead</Button>}
          />
        </Card>
      ) : view === 'board' ? (
        /* KANBAN PIPELINE VIEW */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {(['new', 'active', 'done'] as const).map((stageKey) => {
            const meta = STAGE_META[stageKey];
            const items = byStage[stageKey];
            return (
              <div
                key={stageKey}
                className={`rounded-2xl border border-t-4 ${meta.accent} bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-3`}
                style={{ borderColor: 'var(--hs-border)' }}
              >
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
                    <span className="font-display font-extrabold text-xs uppercase tracking-wider" style={{ color: 'var(--hs-ink)' }}>
                      {meta.title}
                    </span>
                  </div>
                  <Badge tone={meta.pill}>{items.length}</Badge>
                </div>
                {items.length === 0 ? (
                  <div className="rounded-xl border border-dashed py-8 text-center text-xs" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                    No leads in this stage
                  </div>
                ) : (
                  <div className="space-y-2.5">{items.map((d) => renderLeadCard(d))}</div>
                )}
              </div>
            );
          })}
        </div>
      ) : view === 'grid' ? (
        /* MODERN CARD GRID VIEW */
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filtered.map((d) => renderLeadCard(d))}
        </div>
      ) : (
        /* COMPACT EXECUTIVE TABLE VIEW */
        <Card className="!p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b bg-slate-50/80 dark:bg-slate-900/70 text-left" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                  <th className="py-3 px-4 font-bold uppercase text-[10px]">Company &amp; Ref</th>
                  <th className="py-3 px-3 font-bold uppercase text-[10px]">Contact</th>
                  <th className="py-3 px-3 font-bold uppercase text-[10px]">Modules</th>
                  <th className="py-3 px-3 font-bold uppercase text-[10px]">Preferred Slot</th>
                  <th className="py-3 px-3 font-bold uppercase text-[10px]">Stage</th>
                  <th className="py-3 px-4 text-right font-bold uppercase text-[10px]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {filtered.map((d) => {
                  const stage = getStage(d.status);
                  return (
                    <tr
                      key={d.id}
                      onClick={() => openLead(d)}
                      className="cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 transition"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                            {initials(d.company_name)}
                          </div>
                          <div>
                            <div className="font-bold" style={{ color: 'var(--hs-ink)' }}>{d.company_name}</div>
                            <div className="font-mono text-[10px] text-indigo-600">{d.ticket_number}{d.company_size ? ` · ${d.company_size} emp` : ''}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold" style={{ color: 'var(--hs-ink)' }}>{d.contact_name}</div>
                        <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{d.contact_email || d.contact_phone || '—'}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1 flex-wrap">
                          {(d.demo_modules || []).map((m: string) => (
                            <Badge key={m} tone={MODULE_STYLE[m]?.badge || 'neutral'}>{m}</Badge>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3" style={{ color: 'var(--hs-muted)' }}>
                        <div>{fmtDate(d.preferred_date)}</div>
                        <div className="text-[10px] uppercase font-semibold">via {d.preferred_channel || 'call'}</div>
                      </td>
                      <td className="py-3 px-3">
                        <Badge tone={STAGE_META[stage].pill}>{STAGE_META[stage].title}</Badge>
                      </td>
                      <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <Button size="sm" variant="outline" onClick={() => openLead(d)}>Open</Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Slide-over Prospect Detail Drawer */}
      {activeLead && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[2px]" onClick={() => setSelectedId(null)}>
          <div
            className="w-full max-w-lg h-full bg-white dark:bg-slate-950 border-l shadow-2xl flex flex-col overflow-hidden"
            style={{ borderColor: 'var(--hs-border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b bg-gradient-to-r from-indigo-600 to-violet-600 text-white flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono text-[11px] text-indigo-100">{activeLead.ticket_number}</div>
                <h3 className="font-display font-black text-lg truncate">{activeLead.company_name}</h3>
                <div className="text-xs text-indigo-100">
                  {activeLead.contact_name}{activeLead.company_size ? ` · ${activeLead.company_size} employees` : ''}
                </div>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Quick Actions */}
              <div className="grid grid-cols-2 gap-2">
                {activeLead.contact_phone && (
                  <a
                    href={`tel:${activeLead.contact_phone}`}
                    className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                  >
                    <PhoneCall className="w-3.5 h-3.5" /> {activeLead.contact_phone}
                  </a>
                )}
                {activeLead.contact_email && (
                  <a
                    href={`mailto:${activeLead.contact_email}`}
                    className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold transition truncate px-2"
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{activeLead.contact_email}</span>
                  </a>
                )}
              </div>

              {/* Modules + Slot + Stage */}
              <div className="rounded-xl border p-3.5 space-y-2.5 bg-slate-50/60 dark:bg-slate-900/50" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--hs-muted)' }}>Requested Modules</span>
                  <div className="flex gap-1 flex-wrap">
                    {(activeLead.demo_modules || []).map((m: string) => (
                      <Badge key={m} tone={MODULE_STYLE[m]?.badge || 'neutral'}>{m}</Badge>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span style={{ color: 'var(--hs-muted)' }}><Clock className="w-3 h-3 inline mr-1" />Preferred Slot</span>
                  <span className="font-bold" style={{ color: 'var(--hs-ink)' }}>{fmtDate(activeLead.preferred_date)}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span style={{ color: 'var(--hs-muted)' }}>Pipeline Stage</span>
                  <select
                    value={activeLead.status}
                    onChange={(e) => stageMut.mutate({ id: activeLead.id, status: e.target.value })}
                    className="h-8 px-2.5 rounded-lg border text-xs font-bold bg-white dark:bg-slate-900"
                    style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                  >
                    <option value="open">New Request</option>
                    <option value="in_progress">Scheduled / Active</option>
                    <option value="escalated">High Priority / Escalated</option>
                    <option value="resolved">Completed</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
              </div>

              {/* Description */}
              <div className="rounded-xl border p-3.5 text-xs whitespace-pre-wrap leading-relaxed" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}>
                {activeLead.description}
              </div>

              {/* Activity Timeline */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--hs-muted)' }}>
                  Follow-up History ({(activeLead.messages || []).length})
                </div>
                {(activeLead.messages || []).map((m: any) => (
                  <div key={m.id} className="rounded-xl border p-3 text-xs bg-slate-50 dark:bg-slate-900" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold uppercase text-[10px] text-indigo-600">{m.channel} · {m.sender_name || m.sender_role}</span>
                      <span className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{fmtDate(m.created_at)}</span>
                    </div>
                    <p className="whitespace-pre-wrap" style={{ color: 'var(--hs-ink)' }}>{m.body}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Outreach Composer */}
            <div className="p-4 border-t bg-slate-50 dark:bg-slate-900 space-y-2.5" style={{ borderColor: 'var(--hs-border)' }}>
              <div className="flex items-center gap-1.5">
                {(['call', 'email', 'chat'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setOutreachChannel(ch)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition capitalize ${
                      outreachChannel === ch
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {ch === 'call' ? 'Log Call' : ch === 'email' ? 'Send Email' : 'Chat Note'}
                  </button>
                ))}
              </div>
              {outreachChannel === 'call' && (
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={callOutcome}
                    onChange={(e) => setCallOutcome(e.target.value)}
                    className="h-8 px-2 rounded-lg border text-xs bg-white dark:bg-slate-800"
                    style={{ borderColor: 'var(--hs-border)' }}
                  >
                    <option value="connected">Connected</option>
                    <option value="resolved_on_call">Demo Scheduled</option>
                    <option value="callback_requested">Callback Requested</option>
                    <option value="no_answer">No Answer</option>
                  </select>
                  <Input type="number" min={0} placeholder="Mins" value={callDuration} onChange={(e) => setCallDuration(e.target.value)} />
                </div>
              )}
              <Textarea
                rows={2}
                placeholder={`Write ${outreachChannel} follow-up notes...`}
                value={outreachBody}
                onChange={(e) => setOutreachBody(e.target.value)}
              />
              <Button
                size="sm"
                className="w-full"
                disabled={!outreachBody.trim() || outreachMut.isPending}
                onClick={() => outreachMut.mutate({
                  id: activeLead.id,
                  body: {
                    channel: outreachChannel,
                    body: outreachBody.trim(),
                    subject: outreachChannel === 'email' ? `HireSphere Demo Follow-Up — ${activeLead.company_name}` : undefined,
                    call_duration_min: outreachChannel === 'call' ? Number(callDuration || 0) : undefined,
                    call_outcome: outreachChannel === 'call' ? callOutcome : undefined,
                  },
                })}
              >
                <Send className="w-3.5 h-3.5 mr-1.5" /> Save {outreachChannel === 'call' ? 'Call Log' : outreachChannel === 'email' ? 'Email' : 'Message'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Log New Demo Lead */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Log New Demo Lead">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <Input label="Contact Name" value={leadForm.full_name} onChange={(e) => setLeadForm((s) => ({ ...s, full_name: e.target.value }))} />
            <Input label="Company Name" value={leadForm.company_name} onChange={(e) => setLeadForm((s) => ({ ...s, company_name: e.target.value }))} />
            <Input label="Work Email" value={leadForm.work_email} onChange={(e) => setLeadForm((s) => ({ ...s, work_email: e.target.value }))} />
            <Input label="Phone" value={leadForm.phone} onChange={(e) => setLeadForm((s) => ({ ...s, phone: e.target.value }))} />
          </div>
          <div className="flex items-center gap-2">
            {(['ATS', 'Payroll', 'HRMS'] as const).map((m) => {
              const on = leadForm.modules.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setLeadForm((s) => ({
                    ...s,
                    modules: on ? (s.modules.length > 1 ? s.modules.filter((x) => x !== m) : s.modules) : [...s.modules, m],
                  }))}
                  className={`flex-1 py-1.5 rounded-lg border text-xs font-bold transition ${
                    on ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-slate-900 border-slate-200'
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>
          <Textarea rows={2} placeholder="Notes or preferred timing..." value={leadForm.notes} onChange={(e) => setLeadForm((s) => ({ ...s, notes: e.target.value }))} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button
              size="sm"
              disabled={!leadForm.full_name.trim() || !leadForm.company_name.trim() || !leadForm.work_email.trim() || createLeadMut.isPending}
              onClick={() => createLeadMut.mutate(leadForm)}
            >
              Add Lead
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
