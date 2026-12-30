import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2, Calendar, CheckCircle2, KeyRound, Laptop, Lock,
  RefreshCw, Search, ShieldAlert,
} from 'lucide-react';
import { api } from '@hiresphere/shared-ui';

interface Props {
  mode: 'it' | 'facilities' | 'finance';
}

const MODE_CFG = {
  it: {
    itemId: 'clr_it',
    stepNum: 2,
    prevLabel: 'Manager / KT (#1)',
    nextLabel: 'Admin & Facilities (#3)',
    title: 'IT & Assets Clearance Portal',
    subtitle: 'Manage laptop/device recovery, SSO, email, VPN & Git access revocation. Approving automatically routes Step #3 to Admin & Facilities.',
    accent: '#0284C7',
    accentBg: 'bg-sky-500/15 text-sky-700',
    btnBg: 'bg-sky-600 hover:bg-sky-700',
    badgeLabel: 'IT & Assets',
    checklistHints: [
      'Laptop, charger & assigned peripherals returned in good condition',
      'Corporate email, SSO, Slack & VPN access scheduled for revocation',
      'GitHub / Cloud / Jira repository & admin tokens revoked',
    ],
  },
  facilities: {
    itemId: 'clr_adm',
    stepNum: 3,
    prevLabel: 'IT & Assets (#2)',
    nextLabel: 'HR & Exit Interview (#4)',
    title: 'Admin & Facilities Clearance Portal',
    subtitle: 'Collect employee ID cards, access badges, locker keys & parking passes. Approving automatically routes Step #4 to HR & Exit Interview.',
    accent: '#D97706',
    accentBg: 'bg-amber-500/15 text-amber-700',
    btnBg: 'bg-amber-600 hover:bg-amber-700',
    badgeLabel: 'Admin & Facilities',
    checklistHints: [
      'Physical employee ID card & building access badge collected',
      'Desk/locker keys & biometric access deactivated',
      'Parking pass / cab transport roster updated',
    ],
  },
  finance: {
    itemId: 'clr_fin',
    stepNum: 5,
    prevLabel: 'HR & Exit Interview (#4)',
    nextLabel: 'FnF Complete',
    title: 'Finance & FnF Exit Clearance',
    subtitle: 'Verify expense claims, notice recovery, leave encashment & FnF settlement. Approving completes all department clearances.',
    accent: '#059669',
    accentBg: 'bg-emerald-500/15 text-emerald-700',
    btnBg: 'bg-emerald-600 hover:bg-emerald-700',
    badgeLabel: 'Finance & FnF',
    checklistHints: [
      'All pending expense claims & corporate advances reconciled',
      'Notice period recovery / buyout & leave encashment computed',
      'Final FnF settlement amount ready for payroll payout',
    ],
  },
};

export const DepartmentClearancePortalPage: React.FC<Props> = ({ mode }) => {
  const cfg = MODE_CFG[mode];
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'actionable' | 'cleared' | 'hold' | 'locked'>('all');
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const exitsQ = useQuery({
    queryKey: ['hrms-dept-exits', mode, search],
    queryFn: () => api.get(`/employers/hrms/exits?status=all&q=${encodeURIComponent(search)}`),
    staleTime: 10_000,
    refetchInterval: 20_000,
  });

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const rows = useMemo(() => {
    const items: any[] = exitsQ.data?.data?.items || [];
    return items
      .filter((x) => !['withdrawn', 'manager_rejected', 'pending_manager_approval'].includes(x.status))
      .map((x) => {
        const cl: any[] = x.clearance_checklist || [];
        const step = cl.find((c) => c.id === cfg.itemId) || null;
        return { exit: x, step };
      })
      .filter((r) => r.step !== null);
  }, [exitsQ.data, cfg.itemId]);

  const counts = useMemo(() => {
    return {
      total: rows.length,
      actionable: rows.filter((r) => r.step.unlocked && r.step.status !== 'cleared' && r.step.status !== 'hold').length,
      cleared: rows.filter((r) => r.step.status === 'cleared').length,
      hold: rows.filter((r) => r.step.status === 'hold').length,
      locked: rows.filter((r) => !r.step.unlocked).length,
    };
  }, [rows]);

  const filtered = useMemo(() => {
    if (filter === 'actionable') return rows.filter((r) => r.step.unlocked && r.step.status !== 'cleared' && r.step.status !== 'hold');
    if (filter === 'cleared') return rows.filter((r) => r.step.status === 'cleared');
    if (filter === 'hold') return rows.filter((r) => r.step.status === 'hold');
    if (filter === 'locked') return rows.filter((r) => !r.step.unlocked);
    return rows;
  }, [rows, filter]);

  const clearanceMut = useMutation({
    mutationFn: ({ exitId, status, remark }: { exitId: string; status: 'cleared' | 'hold' | 'pending'; remark: string }) =>
      api.post(`/employers/hrms/exits/${exitId}/clearance`, {
        item_id: cfg.itemId,
        status,
        remark,
      }),
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ['hrms-dept-exits'] });
      qc.invalidateQueries({ queryKey: ['hrms-exits'] });
      flash(res?.message || 'Clearance updated & routed.');
    },
    onError: (err: any) => flash(err?.message || 'Could not update clearance.'),
  });

  const Icon = mode === 'it' ? Laptop : KeyRound;

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 right-5 z-[9999] px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 flex items-center gap-2.5">
            <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${cfg.accentBg}`}>
              <Icon className="w-5 h-5" />
            </span>
            {cfg.title}
          </h1>
          <p className="text-xs text-slate-500 mt-1">{cfg.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => exitsQ.refetch()}
          className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Queue
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: `Awaiting ${cfg.badgeLabel}`, value: counts.actionable, color: cfg.accent, sub: `Step #${cfg.stepNum} unlocked` },
          { label: 'Cleared', value: counts.cleared, color: '#059669', sub: `Routed to ${cfg.nextLabel}` },
          { label: 'On Hold', value: counts.hold, color: '#E11D48', sub: 'Pending recovery / action' },
          { label: `Waiting on ${cfg.prevLabel}`, value: counts.locked, color: '#64748B', sub: 'Sequential lock active' },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-sm"
            style={{ borderLeft: `4px solid ${card.color}` }}
          >
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">{card.label}</div>
            <div className="text-2xl font-display font-extrabold mt-1" style={{ color: card.color }}>{card.value}</div>
            <div className="text-[10.5px] text-slate-400 mt-0.5">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Verification Checklist Guide */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center gap-4 text-xs">
        <div className="font-extrabold text-slate-800 uppercase tracking-wider text-[10.5px] shrink-0">
          Step #{cfg.stepNum} Verification Guide:
        </div>
        <div className="flex flex-wrap gap-2">
          {cfg.checklistHints.map((hint, idx) => (
            <span key={idx} className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 text-[11px] font-medium">
              • {hint}
            </span>
          ))}
        </div>
      </div>

      {/* Search & Filter */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employee, exit code, department, client org..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { k: 'all', l: `All (${counts.total})` },
            { k: 'actionable', l: `Action Required (${counts.actionable})` },
            { k: 'cleared', l: `Cleared (${counts.cleared})` },
            { k: 'hold', l: `On Hold (${counts.hold})` },
            { k: 'locked', l: `Waiting Prev (${counts.locked})` },
          ].map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setFilter(t.k as any)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                filter === t.k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>
      </div>

      {/* Queue Cards */}
      {exitsQ.isLoading ? (
        <div className="p-10 text-center text-xs text-slate-500">Loading {cfg.badgeLabel} clearance queue...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
          <div className="text-sm font-extrabold text-slate-800">No clearances in this view</div>
          <p className="text-xs text-slate-500">
            Requests automatically appear here after <strong>{cfg.prevLabel}</strong> clears their step.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(({ exit, step }) => {
            const unlocked = step.unlocked !== false;
            const isCleared = step.status === 'cleared';
            const isHold = step.status === 'hold';
            const isRequested = step.status === 'requested';
            return (
              <div
                key={exit.id}
                className={`bg-white rounded-2xl border p-5 shadow-sm space-y-3 text-xs transition ${
                  isCleared
                    ? 'border-emerald-200 bg-emerald-50/20'
                    : isRequested
                      ? 'border-sky-300 ring-1 ring-sky-200/60'
                      : isHold
                        ? 'border-rose-200 bg-rose-50/20'
                        : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-900">{exit.employee_name}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">{exit.exit_code}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">{exit.employee_code}</span>
                      {exit.org_assignment_type === 'client_org' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          <Building2 className="w-3 h-3" /> Client: {exit.client_org_name || 'Deployed'}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Main Org
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-3">
                      <span>{exit.title} · {exit.department_name}</span>
                      <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" /> LWD: {exit.last_working_day}
                      </span>
                      <span>Overall Progress: <strong>{exit.clearance_done}/{exit.clearance_total} ({exit.clearance_pct}%)</strong></span>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-extrabold border inline-flex items-center gap-1 ${
                      isCleared
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : isHold
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : isRequested
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : !unlocked
                              ? 'bg-slate-100 text-slate-500 border-slate-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    {!unlocked && <Lock className="w-3 h-3" />}
                    {isHold && <ShieldAlert className="w-3 h-3" />}
                    {isCleared ? 'Cleared' : isHold ? 'On Hold' : isRequested ? 'Awaiting Team Action' : !unlocked ? `Locked · Wait ${cfg.prevLabel}` : 'Pending'}
                  </span>
                </div>

                {!unlocked ? (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    Waiting for <strong>{cfg.prevLabel}</strong> to approve first. Actions unlock automatically once completed.
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={remarks[exit.id] ?? step.remark ?? ''}
                      onChange={(e) => setRemarks({ ...remarks, [exit.id]: e.target.value })}
                      placeholder={
                        mode === 'it'
                          ? 'Enter asset serial number, SSO/Git revocation note...'
                          : 'Enter ID badge, locker key, parking pass receipt note...'
                      }
                      className="flex-1 min-w-[240px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white outline-none"
                    />
                    <button
                      type="button"
                      disabled={clearanceMut.isPending}
                      onClick={() => clearanceMut.mutate({
                        exitId: exit.id,
                        status: 'cleared',
                        remark: remarks[exit.id] ?? step.remark ?? '',
                      })}
                      className={`px-4 py-2 rounded-xl text-white font-extrabold transition disabled:opacity-50 ${cfg.btnBg}`}
                    >
                      Approve & Route to {cfg.nextLabel.split(' (')[0]}
                    </button>
                    <button
                      type="button"
                      disabled={clearanceMut.isPending}
                      onClick={() => clearanceMut.mutate({
                        exitId: exit.id,
                        status: 'hold',
                        remark: remarks[exit.id] ?? step.remark ?? '',
                      })}
                      className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold"
                    >
                      Hold
                    </button>
                    {(isCleared || isHold) && (
                      <button
                        type="button"
                        disabled={clearanceMut.isPending}
                        onClick={() => clearanceMut.mutate({
                          exitId: exit.id,
                          status: 'pending',
                          remark: remarks[exit.id] ?? step.remark ?? '',
                        })}
                        className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                )}

                {step.updated_by && (
                  <div className="text-[10.5px] text-slate-400">
                    Last updated by <strong>{step.updated_by}</strong> on {String(step.updated_at || '').slice(0, 10)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
