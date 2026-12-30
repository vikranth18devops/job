import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight, Award, Briefcase, CheckCircle2, Columns3, Copy, Eye, Gift,
  Inbox, Linkedin, Mail, Phone, RefreshCw, Search, TrendingUp, UserCheck,
} from 'lucide-react';
import { api, Modal, useToast } from '@hiresphere/shared-ui';

const STAGE_LIST = [
  { key: 'invited', label: 'Invited', dot: '#F59E0B', soft: '#FFFBEB', text: '#B45309', border: '#FDE68A' },
  { key: 'candidate_submitted', label: 'Submitted', dot: '#4F46E5', soft: '#EEF2FF', text: '#4338CA', border: '#C7D2FE' },
  { key: 'screening', label: 'Screening', dot: '#0284C7', soft: '#F0F9FF', text: '#0369A1', border: '#BAE6FD' },
  { key: 'interviewing', label: 'Interviewing', dot: '#7C3AED', soft: '#F5F3FF', text: '#6D28D9', border: '#DDD6FE' },
  { key: 'offered', label: 'Offered', dot: '#0D9488', soft: '#F0FDFA', text: '#0F766E', border: '#99F6E4' },
  { key: 'hired', label: 'Hired', dot: '#059669', soft: '#ECFDF5', text: '#047857', border: '#A7F3D0' },
  { key: 'bonus_paid', label: 'Bonus Paid', dot: '#16A34A', soft: '#F0FDF4', text: '#15803D', border: '#BBF7D0' },
  { key: 'rejected', label: 'Rejected', dot: '#E11D48', soft: '#FFF1F2', text: '#BE123C', border: '#FECDD3' },
];

const STAGE_MAP: Record<string, (typeof STAGE_LIST)[number]> = Object.fromEntries(
  STAGE_LIST.map((s) => [s.key, s]),
);
STAGE_MAP.submitted = STAGE_MAP.candidate_submitted;

const NEXT_STAGE: Record<string, string | null> = {
  invited: 'candidate_submitted',
  candidate_submitted: 'screening',
  submitted: 'screening',
  screening: 'interviewing',
  interviewing: 'offered',
  offered: 'hired',
  hired: 'bonus_paid',
  bonus_paid: null,
  rejected: null,
};

function initials(name?: string) {
  return (name || 'RC')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

function hikePct(cur?: number | string | null, exp?: number | string | null) {
  const c = Number(cur);
  const e = Number(exp);
  if (!c || !e || c <= 0) return null;
  return Math.round(((e - c) / c) * 100);
}

/**
 * Referral Applications — Split Master-Detail Inbox + Kanban Board Layout.
 * Crisp executive workspace inspired by Linear / Superhuman.
 */
export const EmployerReferralsPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [layout, setLayout] = useState<'inbox' | 'board'>('inbox');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [previewRef, setPreviewRef] = useState<any | null>(null);

  const q = useQuery({
    queryKey: ['ats-referrals'],
    queryFn: () => api.get('/employers/hrms/referrals'),
    refetchInterval: 15_000,
  });

  const items: any[] = q.data?.data?.items || [];

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.post(`/employers/hrms/referrals/${id}/status`, { status }),
    onSuccess: (r) => {
      toast(r.message || 'Referral status updated!', 'success');
      qc.invalidateQueries({ queryKey: ['ats-referrals'] });
      qc.invalidateQueries({ queryKey: ['emp-lifecycle-bgv'] });
    },
    onError: (e: any) => toast(e.message || 'Could not update referral status', 'error'),
  });

  const visible = useMemo(() => {
    const n = search.trim().toLowerCase();
    return items.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!n) return true;
      return `${r.ref_code} ${r.candidate_name} ${r.candidate_email} ${r.job_title} ${r.referred_by_name} ${r.current_company || ''}`
        .toLowerCase()
        .includes(n);
    });
  }, [items, statusFilter, search]);

  const activeItem = useMemo(() => {
    if (!visible.length) return null;
    return visible.find((x) => x.id === selectedId) || visible[0];
  }, [visible, selectedId]);

  const count = (s: string) => items.filter((x) => x.status === s).length;

  return (
    <div className="space-y-4 w-full">
      {/* Compact Minimalist Top Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 px-5 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-sm shrink-0">
            <Gift className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">Referral Applications</h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Live
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 mt-0.5 font-semibold">
              <span><strong className="text-slate-900">{items.length}</strong> Total</span>
              <span>· <strong className="text-amber-700">{count('invited')}</strong> Invited</span>
              <span>· <strong className="text-indigo-700">{count('candidate_submitted') + count('submitted')}</strong> Submitted</span>
              <span>· <strong className="text-emerald-700">{count('hired') + count('bonus_paid')}</strong> Hired</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus-within:bg-white focus-within:border-slate-400 transition w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search referrals..."
              className="flex-1 text-xs bg-transparent outline-none"
            />
          </div>
          <div className="flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => setLayout('inbox')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition ${
                layout === 'inbox' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Inbox className="w-3.5 h-3.5" /> Split Inbox
            </button>
            <button
              type="button"
              onClick={() => setLayout('board')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition ${
                layout === 'board' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" /> Board
            </button>
          </div>
          <button
            type="button"
            onClick={() => q.refetch()}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${q.isFetching ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Slim Stage Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`px-3 py-1.5 rounded-full text-[11px] font-bold border shrink-0 transition ${
            statusFilter === 'all'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
          }`}
        >
          All ({items.length})
        </button>
        {STAGE_LIST.map((st) => {
          const active = statusFilter === st.key;
          return (
            <button
              key={st.key}
              type="button"
              onClick={() => setStatusFilter(st.key)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border shrink-0 transition"
              style={
                active
                  ? { backgroundColor: st.soft, color: st.text, borderColor: st.dot }
                  : { backgroundColor: '#FFFFFF', color: '#475569', borderColor: '#E2E8F0' }
              }
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: st.dot }} />
              {st.label} ({count(st.key)})
            </button>
          );
        })}
      </div>

      {/* Empty State */}
      {visible.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-16 text-center space-y-2">
          <Gift className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-extrabold text-slate-800">No referral applications in this view</div>
          <p className="text-xs text-slate-500">Employee referrals from HRMS appear here automatically.</p>
        </div>
      ) : layout === 'inbox' ? (
        /* ── SPLIT MASTER-DETAIL INBOX LAYOUT ── */
        <div className="grid lg:grid-cols-12 gap-4 items-start">
          {/* Left Queue Rail */}
          <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center justify-between">
              <span>Queue ({visible.length})</span>
              <span>Click to inspect</span>
            </div>
            <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
              {visible.map((r) => {
                const st = STAGE_MAP[r.status] || STAGE_MAP.invited;
                const isActive = activeItem?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedId(r.id)}
                    className={`w-full text-left px-4 py-3.5 flex items-start gap-3 transition relative ${
                      isActive ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-0 bottom-0 w-1 bg-indigo-600" />
                    )}
                    <div className="w-9 h-9 rounded-xl bg-slate-900 text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                      {initials(r.candidate_name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900 truncate">{r.candidate_name}</span>
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: st.dot }} title={st.label} />
                      </div>
                      <div className="text-[11px] text-slate-600 truncate mt-0.5">{r.job_title}</div>
                      <div className="flex items-center justify-between gap-2 mt-1 text-[10px]">
                        <span className="font-mono-num font-bold text-indigo-600">{r.ref_code}</span>
                        <span className="font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: st.soft, color: st.text }}>
                          {st.label}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Dossier Inspector Panel */}
          {activeItem && (() => {
            const st = STAGE_MAP[activeItem.status] || STAGE_MAP.invited;
            const nextKey = NEXT_STAGE[activeItem.status];
            const nextMeta = nextKey ? STAGE_MAP[nextKey] : null;
            const hike = hikePct(activeItem.current_ctc_lpa, activeItem.expected_ctc_lpa);
            const activeStageIdx = STAGE_LIST.findIndex((s) => s.key === (activeItem.status === 'submitted' ? 'candidate_submitted' : activeItem.status));

            return (
              <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                {/* Top Header */}
                <div className="px-6 py-5 border-b border-slate-200 flex flex-wrap items-start justify-between gap-4 bg-slate-50/60">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-700 text-white font-extrabold text-lg flex items-center justify-center shadow-md shrink-0">
                      {initials(activeItem.candidate_name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono-num text-[11px] font-extrabold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                          {activeItem.ref_code}
                        </span>
                        <span
                          className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border"
                          style={{ backgroundColor: st.soft, color: st.text, borderColor: st.border }}
                        >
                          {st.label}
                        </span>
                      </div>
                      <h2 className="text-xl font-extrabold text-slate-900 mt-1 truncate">{activeItem.candidate_name}</h2>
                      <div className="text-xs text-slate-500 font-semibold flex items-center gap-1.5 mt-0.5">
                        <Briefcase className="w-3.5 h-3.5" /> {activeItem.job_title}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {activeItem.apply_url && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(activeItem.apply_url);
                          toast('Invite link copied!', 'success');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy Link
                      </button>
                    )}
                    {activeItem.invite_email_html && (
                      <button
                        type="button"
                        onClick={() => setPreviewRef(activeItem)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
                      >
                        <Eye className="w-3.5 h-3.5" /> Email
                      </button>
                    )}
                    {nextMeta && (
                      <button
                        type="button"
                        onClick={() => statusMut.mutate({ id: activeItem.id, status: nextMeta.key })}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-sm transition"
                      >
                        Move to {nextMeta.label} <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="p-6 space-y-6">
                  {/* Horizontal Interactive Stage Stepper */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400">Pipeline Stage</span>
                      <select
                        value={activeItem.status}
                        onChange={(e) => statusMut.mutate({ id: activeItem.id, status: e.target.value })}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700"
                      >
                        {STAGE_LIST.map((s) => (
                          <option key={s.key} value={s.key}>{s.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                      {STAGE_LIST.slice(0, 7).map((s, idx) => {
                        const done = activeItem.status !== 'rejected' && idx <= activeStageIdx;
                        return (
                          <button
                            key={s.key}
                            type="button"
                            onClick={() => statusMut.mutate({ id: activeItem.id, status: s.key })}
                            className="text-left space-y-1 group"
                          >
                            <div className="h-2 rounded-full transition-all" style={{ backgroundColor: done ? s.dot : '#E2E8F0' }} />
                            <div className={`text-[10px] font-bold truncate ${done ? 'text-slate-800' : 'text-slate-400 group-hover:text-slate-600'}`}>
                              {s.label}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2x2 Clean Detail Bento */}
                  <div className="grid sm:grid-cols-2 gap-3.5 text-xs">
                    <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1">
                        <Mail className="w-3 h-3" /> Contact & Links
                      </div>
                      <div className="font-bold text-slate-900">{activeItem.candidate_email}</div>
                      {activeItem.candidate_phone && (
                        <div className="text-slate-600 inline-flex items-center gap-1"><Phone className="w-3 h-3" /> {activeItem.candidate_phone}</div>
                      )}
                      {activeItem.linkedin_url && (
                        <div>
                          <a href={activeItem.linkedin_url} target="_blank" rel="noreferrer" className="text-blue-700 font-bold inline-flex items-center gap-1 hover:underline">
                            <Linkedin className="w-3.5 h-3.5" /> View LinkedIn Profile
                          </a>
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1">
                        <UserCheck className="w-3 h-3" /> Referred By
                      </div>
                      <div className="text-sm font-extrabold text-slate-900">{activeItem.referred_by_name}</div>
                      <div className="text-slate-500">Internal Employee Referral · Bonus Eligible</div>
                    </div>

                    <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1">
                        <TrendingUp className="w-3 h-3" /> Compensation & Hike
                      </div>
                      <div className="text-sm font-extrabold font-mono-num text-emerald-700">
                        {activeItem.current_ctc_lpa || activeItem.expected_ctc_lpa
                          ? `${activeItem.current_ctc_lpa ?? '—'} → ${activeItem.expected_ctc_lpa ?? '—'} LPA`
                          : 'Not provided yet'}
                      </div>
                      {hike !== null && (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {hike > 0 ? `+${hike}% Hike Asked` : `${hike}%`}
                        </span>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1">
                        <Award className="w-3 h-3" /> Experience & Notice
                      </div>
                      <div className="text-sm font-extrabold text-slate-900">
                        {activeItem.experience_years ?? 0} yrs · {activeItem.current_company || 'Company TBD'}
                      </div>
                      <div className="text-slate-600">Notice Period: <strong>{activeItem.notice_period_days ?? 0} days</strong></div>
                    </div>
                  </div>

                  {/* Skills */}
                  {(activeItem.skills || []).length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400">Skills & Tech Stack</div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeItem.skills.map((sk: string) => (
                          <span key={sk} className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs font-bold text-slate-800">
                            {sk}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            );
          })()}
        </div>
      ) : (
        /* ── HORIZONTAL PIPELINE BOARD (KANBAN) ── */
        <div className="flex gap-3 overflow-x-auto pb-3">
          {STAGE_LIST.slice(0, 6).map((col) => {
            const colItems = visible.filter((r) => (r.status === 'submitted' ? 'candidate_submitted' : r.status) === col.key);
            return (
              <div key={col.key} className="w-72 shrink-0 rounded-2xl bg-slate-100/80 border border-slate-200 flex flex-col max-h-[680px]">
                <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between bg-white rounded-t-2xl">
                  <span className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-900">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: col.dot }} />
                    {col.label}
                  </span>
                  <span className="text-[10.5px] font-mono-num font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {colItems.length}
                  </span>
                </div>
                <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                  {colItems.length === 0 ? (
                    <div className="text-[11px] text-slate-400 text-center py-6">No candidates</div>
                  ) : (
                    colItems.map((r) => {
                      const nxt = NEXT_STAGE[r.status];
                      return (
                        <div key={r.id} className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm hover:shadow-md transition space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-num text-[10px] font-extrabold text-indigo-700">{r.ref_code}</span>
                            <span className="text-[10px] text-slate-400">{r.experience_years ?? 0}y</span>
                          </div>
                          <div>
                            <div className="text-xs font-extrabold text-slate-900">{r.candidate_name}</div>
                            <div className="text-[11px] text-slate-500 truncate">{r.job_title}</div>
                          </div>
                          <div className="text-[10px] text-slate-500">by <strong>{r.referred_by_name}</strong></div>
                          <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => { setSelectedId(r.id); setLayout('inbox'); }}
                              className="text-[10.5px] font-bold text-slate-600 hover:text-slate-900"
                            >
                              Inspect
                            </button>
                            {nxt && (
                              <button
                                type="button"
                                onClick={() => statusMut.mutate({ id: r.id, status: nxt })}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-indigo-700 text-white text-[10px] font-bold transition"
                              >
                                Advance <CheckCircle2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={!!previewRef} title={`Invitation Email — ${previewRef?.ref_code || ''}`} onClose={() => setPreviewRef(null)}>
        {previewRef?.invite_email_html && (
          <div className="rounded-xl border overflow-hidden" dangerouslySetInnerHTML={{ __html: previewRef.invite_email_html }} />
        )}
      </Modal>
    </div>
  );
};
