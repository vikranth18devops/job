import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight, Briefcase, Building2, Calendar, Check, CheckCircle2, Clock,
  Eye, FileText, Gift, MapPin, Paperclip, Printer, Search, ShieldCheck, X,
} from 'lucide-react';
import {
  api, Badge, Button, CompanyLogo, EmptyState, SkeletonCard,
  formatLabel, statusTone, formatSalary, useToast,
} from '@hiresphere/shared-ui';

const formatINR = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Math.round(n || 0));

function formatAgo(iso?: string | null): string {
  if (!iso) return '';
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (Number.isNaN(diff) || diff < 0) return 'just now';
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function renderPlaceholders(text: string, vars: Record<string, string>) {
  return Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), text || '');
}

function buildVars(offer: any): Record<string, string> {
  const copy = offer?.offer_copy || {};
  return {
    '{{candidate_name}}': offer?.candidate_name || copy.candidate_name || 'Candidate',
    '{{job_title}}': offer?.designation || offer?.job_title || '',
    '{{company_name}}': offer?.company_name || copy.company_name || '',
    '{{ctc_annual}}': formatINR(Number(offer?.compensation_annual || copy.compensation_annual || 0)),
    '{{joining_date}}': offer?.joining_date || copy.joining_date || 'TBD',
    '{{work_location}}': copy.sent_offer_data?.work_location || offer?.company_city || 'Bengaluru (Hybrid)',
    '{{probation_months}}': String(copy.sent_offer_data?.probation_months ?? 6),
    '{{notice_period_days}}': String(copy.sent_offer_data?.notice_period_days ?? 60),
    '{{ref_id}}': (offer?.id || '0000').slice(0, 8).toUpperCase(),
    '{{today}}': offer?.released_at
      ? new Date(offer.released_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
  };
}

const ALL_14_STAGES = [
  'Shortlisted',
  'Recruitment Initiated',
  'Screening in Progress',
  'Screening Completed',
  'Interview Scheduled',
  'Interview Completed',
  'Under Evaluation',
  'Selected',
  'Rejected',
  'On Hold',
  'Cancelled',
  'Offer Released',
  'Offer Accepted',
  'Offer Confirmed',
] as const;

function normStageKey(s?: string | null): string {
  return (s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

const MILESTONES = [
  { key: 'applied', label: 'Submitted' },
  { key: 'shortlisted', label: 'Shortlisted' },
  { key: 'interview', label: 'Interview' },
  { key: 'offer', label: 'Offer' },
];

function getStepIndex(status: string): number {
  const s = (status || '').toLowerCase();
  if (['offer_released', 'offer_accepted', 'hired', 'selected'].includes(s)) return 3;
  if (s.includes('interview') || s.includes('assessment')) return 2;
  if (s === 'shortlisted') return 1;
  return 0;
}

type Selection =
  | { kind: 'offer'; id: string }
  | { kind: 'app'; id: string }
  | null;

export const ApplicationsPage: React.FC = () => {
  const { toast } = useToast();
  const qc = useQueryClient();
  const appsQ = useQuery({ queryKey: ['my-apps'], queryFn: () => api.get('/applications/mine'), refetchInterval: 15_000, refetchOnWindowFocus: true });
  const offersQ = useQuery({ queryKey: ['my-offers'], queryFn: () => api.get('/offers'), refetchInterval: 15_000, refetchOnWindowFocus: true });

  const [tab, setTab] = useState<'all' | 'offers' | 'active' | 'closed' | string>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Selection>(null);
  const [modalOffer, setModalOffer] = useState<any | null>(null);

  const withdrawMut = useMutation({
    mutationFn: (id: string) => api.post(`/applications/${id}/withdraw`, { reason: 'Withdrawn by candidate' }),
    onSuccess: () => { toast('Application withdrawn', 'info'); qc.invalidateQueries({ queryKey: ['my-apps'] }); },
  });

  const respondOfferMut = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: string }) => api.post(`/offers/${id}/respond`, { decision }),
    onSuccess: (r) => {
      toast(
        r.data?.copy_saved
          ? 'Offer accepted! Your permanent copy is saved in your portal.'
          : r.message,
        'success'
      );
      qc.invalidateQueries({ queryKey: ['my-offers'] });
      qc.invalidateQueries({ queryKey: ['my-apps'] });
    },
  });

  const apps: any[] = appsQ.data?.data || [];
  const offers: any[] = offersQ.data?.data || [];

  const filteredOffers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return offers;
    return offers.filter((o) =>
      (o.designation || '').toLowerCase().includes(q) ||
      (o.company_name || '').toLowerCase().includes(q)
    );
  }, [offers, search]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apps.filter((a) => {
      const closed = ['withdrawn', 'rejected', 'offer_rejected', 'closed', 'cancelled'].includes(normStageKey(a.status));
      if (tab === 'active' && closed) return false;
      if (tab === 'closed' && !closed) return false;
      if (tab === 'offers') return false;
      if (!['all', 'offers', 'active', 'closed'].includes(tab)) {
        const want = normStageKey(tab);
        const curA = normStageKey(a.status);
        const curL = normStageKey(a.lifecycle_status);
        const curS = normStageKey(a.current_stage_code);
        if (curA !== want && curL !== want && curS !== want) return false;
      }
      if (!q) return true;
      return (
        (a.job_title || '').toLowerCase().includes(q) ||
        (a.company_name || '').toLowerCase().includes(q) ||
        (a.city || '').toLowerCase().includes(q) ||
        (a.recruitment_request_id || '').toLowerCase().includes(q)
      );
    });
  }, [apps, search, tab]);

  const stageCounts = useMemo(() => {
    const map: Record<string, number> = {};
    ALL_14_STAGES.forEach((st) => {
      const want = normStageKey(st);
      map[st] = apps.filter(
        (a) =>
          normStageKey(a.status) === want ||
          normStageKey(a.lifecycle_status) === want ||
          normStageKey(a.current_stage_code) === want,
      ).length;
    });
    return map;
  }, [apps]);

  // Auto-select first item so the right reading pane is never empty
  useEffect(() => {
    if (selected) {
      if (selected.kind === 'offer' && offers.some((o) => o.id === selected.id)) return;
      if (selected.kind === 'app' && apps.some((a) => a.id === selected.id)) return;
    }
    if (tab === 'offers') {
      if (filteredOffers.length) setSelected({ kind: 'offer', id: filteredOffers[0].id });
      else setSelected(null);
    } else if (filteredOffers.length && tab === 'all') {
      setSelected({ kind: 'offer', id: filteredOffers[0].id });
    } else if (filteredApps.length) {
      setSelected({ kind: 'app', id: filteredApps[0].id });
    } else {
      setSelected(null);
    }
  }, [tab, offers, apps, filteredOffers, filteredApps, selected]);

  const activeOffer = selected?.kind === 'offer' ? offers.find((o) => o.id === selected.id) : null;
  const activeApp = selected?.kind === 'app' ? apps.find((a) => a.id === selected.id) : null;

  const stats = useMemo(() => ({
    total: apps.length,
    active: apps.filter((a) => !['withdrawn', 'rejected', 'closed'].includes(a.status)).length,
    interviews: apps.filter((a) => (a.status || '').includes('interview') || (a.status || '').includes('assessment')).length,
    offers: offers.length,
    accepted: offers.filter((o) => o.status === 'accepted').length,
  }), [apps, offers]);

  const openOfficialCopyPrint = (offer: any) => {
    const copy = offer?.offer_copy || {};
    const vars = buildVars(offer);
    const ctc = Number(offer?.compensation_annual || copy.compensation_annual || 0);
    const pages: any[] = Array.isArray(copy.pages) && copy.pages.length > 0
      ? copy.pages
      : [{ page_number: 1, section_code: 'OFFER', title: 'Formal Offer Letter', content: offer?.offer_letter_body || '' }];

    const pcts: any[] = Array.isArray(copy.sent_offer_data?.breakup) && copy.sent_offer_data.breakup.length
      ? copy.sent_offer_data.breakup.map((b: any) => ({ component: b.component, pct: b.pct }))
      : (copy.salary_breakup_pcts || []);
    const totalPct = pcts.reduce((s, r) => s + Number(r.pct || 0), 0);

    const salaryRowsHtml = pcts
      .map((r) => {
        const ann = (ctc * Number(r.pct || 0)) / 100;
        return `<tr><td>${r.component}</td><td style="text-align:right">${r.pct}%</td><td style="text-align:right">${formatINR(ann / 12)}</td><td style="text-align:right"><strong>${formatINR(ann)}</strong></td></tr>`;
      })
      .join('');

    const pagesHtml = pages
      .map((p, idx) => {
        const isLast = idx === pages.length - 1;
        const isSalary = p.section_code === 'ANNEXURE_B' || isLast;
        return `
        <section class="sheet">
          <header class="hdr">
            <div>
              <div class="brand">${offer.company_name}</div>
              <div class="sub">${copy.template_name || 'Official Offer Copy'} · ${offer.status === 'accepted' ? 'ACCEPTED COPY' : 'RELEASED OFFER'}</div>
            </div>
            <div class="pg">Page ${p.page_number} of ${pages.length}</div>
          </header>
          <h2>${p.title}</h2>
          <pre class="body">${renderPlaceholders(p.content, vars).replace(/</g, '&lt;')}</pre>
          ${
            isSalary && pcts.length
              ? `<table><thead><tr><th>Component</th><th style="text-align:right">% CTC</th><th style="text-align:right">Monthly (INR)</th><th style="text-align:right">Annual (INR)</th></tr></thead>
                <tbody>${salaryRowsHtml}<tr class="tot"><td>Total Annual CTC</td><td style="text-align:right">${totalPct}%</td><td style="text-align:right">${formatINR(ctc / 12)}</td><td style="text-align:right">${formatINR(ctc)}</td></tr></tbody></table>
                <div class="sigs">
                  <div>
                    <strong>HR Signatory</strong>
                    <div style="height:54px;display:flex;align-items:center;margin:6px 0">${copy.hr_signature_data_url ? `<img src="${copy.hr_signature_data_url}" style="max-height:50px;max-width:160px;object-fit:contain" />` : `<span style="color:#94a3b8">____________________</span>`}</div>
                    <strong>${copy.hr_signatory_name || 'HR Head'}</strong><br/>
                    <span style="color:#475569;font-size:11px">${copy.hr_signatory_title || 'People & Talent'}</span>
                  </div>
                  <div>
                    <strong>Company Owner</strong>
                    <div style="height:54px;display:flex;align-items:center;margin:6px 0">${copy.owner_signature_data_url ? `<img src="${copy.owner_signature_data_url}" style="max-height:50px;max-width:160px;object-fit:contain" />` : `<span style="color:#94a3b8">____________________</span>`}</div>
                    <strong>${copy.owner_signatory_name || 'Managing Director'}</strong><br/>
                    <span style="color:#475569;font-size:11px">${copy.owner_signatory_title || 'Company Owner'}</span>
                  </div>
                  <div>
                    <strong>Candidate Acceptance</strong>
                    <div style="height:54px;display:flex;align-items:center;margin:6px 0">${offer.status === 'accepted' ? `<span style="border:2px solid #059669;color:#059669;font-weight:900;padding:4px 10px;border-radius:6px;font-size:11px">ACCEPTED ✓</span>` : `<span style="color:#94a3b8">____________________</span>`}</div>
                    <strong>${offer.candidate_name}</strong><br/>
                    <span style="color:#475569;font-size:11px">${offer.responded_at ? new Date(offer.responded_at).toLocaleDateString('en-IN') : 'Pending Acceptance'}</span>
                  </div>
                </div>`
              : ''
          }
          <footer class="ftr">
            <span>Candidate Official Copy — ${offer.company_name}</span>
            <span>${offer.company_code || ''} · Page ${p.page_number}/${pages.length}</span>
          </footer>
        </section>`;
      })
      .join('');

    const html = `<!doctype html><html><head><title>Offer Copy — ${offer.designation} (${offer.company_name})</title>
    <style>
      body{margin:0;background:#e2e8f0;font-family:Inter,Arial,sans-serif;color:#0f172a}
      .bar{position:sticky;top:0;z-index:50;background:#0f172a;color:#fff;padding:10px 24px;display:flex;justify-content:space-between;align-items:center;font-size:13px}
      .sheet{width:210mm;min-height:275mm;margin:16px auto;background:#fff;padding:18mm 18mm 14mm;box-sizing:border-box;box-shadow:0 12px 30px rgba(0,0,0,0.12);page-break-after:always;display:flex;flex-direction:column}
      .hdr{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:16px}
      .brand{font-size:18px;font-weight:900}.sub{font-size:11px;color:#475569}.pg{font-size:11px;font-weight:800;background:#f1f5f9;padding:4px 10px;border-radius:999px}
      h2{font-size:16px;margin:0 0 12px}pre.body{white-space:pre-wrap;font-family:inherit;font-size:12px;line-height:1.62;margin:0}
      table{width:100%;border-collapse:collapse;margin-top:16px;font-size:12px}th,td{border:1px solid #cbd5e1;padding:7px 9px}th{background:#f1f5f9;text-align:left}
      .tot{font-weight:800;background:#ecfdf5}.sigs{display:grid;grid-template-columns:1fr 1fr 1fr;gap:18px;margin-top:28px;font-size:12px}
      .ftr{margin-top:auto;padding-top:10px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:10px;color:#64748b}
      @media print{body{background:#fff}.bar{display:none}.sheet{margin:0;box-shadow:none;min-height:auto}}
    </style></head><body>
    <div class="bar">
      <strong>Official Offer Copy — ${offer.designation} · ${offer.company_name} (${pages.length} Pages)</strong>
      <button onclick="window.print()" style="padding:7px 14px;font-weight:800;cursor:pointer;border-radius:8px;border:none;background:#10b981;color:#fff">Download / Print PDF</button>
    </div>
    ${pagesHtml}
    </body></html>`;
    const w = window.open('', '_blank');
    if (w) {
      w.document.write(html);
      w.document.close();
    } else {
      toast('Please allow popups to download your official PDF copy.', 'info');
    }
  };

  return (
    <div className="space-y-4 w-full">
      {/* Executive Header Strip */}
      <div
        className="rounded-2xl border px-5 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
      >
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>
            Applications &amp; Offers
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
            Select any application or offer letter on the left to review milestones, signatures, and official documents.
          </p>
        </div>

        <div className="inline-flex divide-x rounded-xl border overflow-hidden shrink-0" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
          {[
            ['Applied', stats.total, 'var(--hs-ink)'],
            ['Active', stats.active, '#2563EB'],
            ['Interviews', stats.interviews, '#7C3AED'],
            ['Offers', `${stats.accepted}/${stats.offers}`, '#059669'],
          ].map(([lbl, val, col]) => (
            <div key={String(lbl)} className="px-4 py-2 text-center" style={{ borderColor: 'var(--hs-border)' }}>
              <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{lbl}</div>
              <div className="text-base font-extrabold font-mono-num" style={{ color: String(col) }}>{val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Clean Underline Tabs + Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b pb-0" style={{ borderColor: 'var(--hs-border)' }}>
        <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
          {([
            ['all', `All (${stats.total + stats.offers})`],
            ['offers', `Offers (${stats.offers})`],
            ['active', `Active (${stats.active})`],
            ['closed', 'Closed'],
          ] as [typeof tab, string][]).map(([id, lbl]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="pb-2.5 text-xs font-extrabold whitespace-nowrap border-b-2 transition"
                style={{
                  borderColor: active ? 'var(--hs-saffron)' : 'transparent',
                  color: active ? 'var(--hs-ink)' : 'var(--hs-muted)',
                }}
              >
                {lbl}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72 mb-2">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--hs-muted)' }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search role, company, city, REQ-ID..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border outline-none"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
          />
        </div>
      </div>

      {/* All 14 Recruitment Stage Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {ALL_14_STAGES.map((st) => {
          const active = tab === st;
          const cnt = stageCounts[st] || 0;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setTab(active ? 'all' : st)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold transition"
              style={
                active
                  ? { backgroundColor: 'var(--hs-saffron)', color: '#FFFFFF', borderColor: 'transparent' }
                  : cnt > 0
                  ? { backgroundColor: 'var(--hs-indigo-soft)', color: 'var(--hs-indigo)', borderColor: 'color-mix(in srgb, var(--hs-indigo) 30%, transparent)' }
                  : { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-muted)', borderColor: 'var(--hs-border)' }
              }
            >
              <span>{st}</span>
              <span className="font-mono-num text-[10px] opacity-85">{cnt}</span>
            </button>
          );
        })}
      </div>

      {appsQ.isLoading ? (
        <SkeletonCard rows={6} />
      ) : (filteredOffers.length === 0 && filteredApps.length === 0) ? (
        <EmptyState title="Nothing here yet" description="Applications you submit and offer letters you receive appear in this workspace." />
      ) : (
        /* ── MASTER–DETAIL SPLIT WORKSPACE ── */
        <div className="grid lg:grid-cols-12 gap-4 items-start">
          {/* LEFT RAIL: Compact Hairline Master List */}
          <div
            className="lg:col-span-4 xl:col-span-4 rounded-2xl border overflow-hidden divide-y max-h-[74vh] overflow-y-auto"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            {/* Offer Rows */}
            {(tab === 'all' || tab === 'offers') && filteredOffers.map((o) => {
              const isSel = selected?.kind === 'offer' && selected.id === o.id;
              const accepted = o.status === 'accepted';
              return (
                <button
                  key={`o-${o.id}`}
                  type="button"
                  onClick={() => setSelected({ kind: 'offer', id: o.id })}
                  className="w-full text-left px-4 py-3.5 flex items-start gap-3 transition relative"
                  style={{
                    backgroundColor: isSel ? 'var(--hs-jade-soft)' : 'transparent',
                    borderLeft: isSel ? '3px solid var(--hs-jade)' : '3px solid transparent',
                  }}
                >
                  <CompanyLogo name={o.company_name || 'CO'} logoUrl={o.company_logo_url} color={o.company_brand_color} size={36} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider" style={{ color: '#059669' }}>
                        <Gift className="w-3 h-3" /> {accepted ? 'Accepted Offer' : 'Offer Letter'}
                      </span>
                      <span className="font-mono-num text-[10.5px] font-extrabold" style={{ color: '#059669' }}>
                        {formatSalary(o.compensation_annual, null, o.currency)}
                      </span>
                    </div>
                    <div className="font-extrabold text-[13px] truncate" style={{ color: 'var(--hs-ink)' }}>{o.designation}</div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>
                      {o.company_name} · Joining {o.joining_date || 'TBD'}
                    </div>
                  </div>
                </button>
              );
            })}

            {/* Application Rows */}
            {tab !== 'offers' && filteredApps.map((a) => {
              const isSel = selected?.kind === 'app' && selected.id === a.id;
              return (
                <button
                  key={`a-${a.id}`}
                  type="button"
                  onClick={() => setSelected({ kind: 'app', id: a.id })}
                  className="w-full text-left px-4 py-3.5 flex items-start gap-3 transition"
                  style={{
                    backgroundColor: isSel ? 'var(--hs-surface-alt)' : 'transparent',
                    borderLeft: isSel ? '3px solid var(--hs-saffron)' : '3px solid transparent',
                  }}
                >
                  <CompanyLogo name={a.company_name || 'CO'} logoUrl={a.company_logo_url} color={a.company_brand_color} size={36} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={statusTone(a.status)} dot>{formatLabel(a.status)}</Badge>
                      <span className="font-mono-num text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{formatAgo(a.created_at)}</span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-bold text-[13px] truncate" style={{ color: 'var(--hs-ink)' }}>{a.job_title}</span>
                      {a.recruitment_request_id && (
                        <span className="font-mono-num text-[9.5px] font-extrabold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 shrink-0">
                          {a.recruitment_request_id}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                      <span className="truncate">{a.company_name} · {a.city || 'India'}</span>
                      <span className="font-mono-num font-bold shrink-0" style={{ color: 'var(--hs-jade)' }}>{a.match_score}%</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* RIGHT PANE: Calm Executive Detail Canvas */}
          <div className="lg:col-span-8 xl:col-span-8 lg:sticky lg:top-[84px]">
            {activeOffer ? (() => {
              const copy = activeOffer.offer_copy || {};
              const pages: any[] = Array.isArray(copy.pages) && copy.pages.length ? copy.pages : [];
              const ctc = Number(activeOffer.compensation_annual || copy.compensation_annual || 0);
              const pcts: any[] = Array.isArray(copy.sent_offer_data?.breakup) && copy.sent_offer_data.breakup.length
                ? copy.sent_offer_data.breakup
                : (copy.salary_breakup_pcts || []);
              const atts: any[] = copy.sent_attachments || [];
              const accepted = activeOffer.status === 'accepted';
              return (
                <div
                  className="rounded-2xl border overflow-hidden shadow-sm"
                  style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                >
                  {/* Executive Dark Letterhead Banner */}
                  <div
                    className="p-6 text-white"
                    style={{
                      background: accepted
                        ? 'linear-gradient(125deg, #065F46 0%, #0F172A 80%)'
                        : 'linear-gradient(125deg, #1E3A8A 0%, #0F172A 80%)',
                    }}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="flex items-start gap-4 min-w-0">
                        <div className="rounded-xl p-1 bg-white shadow shrink-0">
                          <CompanyLogo name={activeOffer.company_name || 'CO'} logoUrl={activeOffer.company_logo_url} color={activeOffer.company_brand_color} size={48} />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap text-[10.5px] font-extrabold uppercase tracking-wider text-white/85">
                            <span>{activeOffer.company_name}</span>
                            {activeOffer.has_saved_copy && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 border border-white/25">
                                <ShieldCheck className="w-3 h-3" /> Permanent Copy
                              </span>
                            )}
                          </div>
                          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">{activeOffer.designation}</h2>
                          <div className="text-xs text-white/80">
                            {copy.template_name || 'Official Offer Pack'} · {pages.length || 1} page(s)
                            {activeOffer.responded_at && ` · ${formatLabel(activeOffer.status)} ${new Date(activeOffer.responded_at).toLocaleDateString('en-IN')}`}
                          </div>
                        </div>
                      </div>

                      <div className="text-left sm:text-right shrink-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-white/70">Annual CTC</div>
                        <div className="text-2xl font-extrabold font-mono-num">{formatINR(ctc)}</div>
                        <div className="text-[11px] text-white/80">Joining: {activeOffer.joining_date || 'TBD'}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap mt-5 pt-4 border-t border-white/15">
                      <button
                        type="button"
                        onClick={() => setModalOffer(activeOffer)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 hover:bg-slate-100 inline-flex items-center gap-1.5 transition"
                      >
                        <Eye className="w-3.5 h-3.5" /> Read Full Offer Copy
                      </button>
                      <button
                        type="button"
                        onClick={() => openOfficialCopyPrint(activeOffer)}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white/15 hover:bg-white/25 border border-white/25 inline-flex items-center gap-1.5 transition"
                      >
                        <Printer className="w-3.5 h-3.5" /> Download PDF
                      </button>
                      {activeOffer.status === 'released' && (
                        <>
                          <Button variant="jade" size="sm" onClick={() => respondOfferMut.mutate({ id: activeOffer.id, decision: 'accepted' })}>
                            <Check className="w-4 h-4" /> Accept &amp; Save Copy
                          </Button>
                          <Button variant="danger" size="sm" onClick={() => respondOfferMut.mutate({ id: activeOffer.id, decision: 'rejected' })}>
                            <X className="w-4 h-4" /> Decline
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Body: Breakup + Signatories + Attachments */}
                  <div className="p-6 space-y-5 text-xs">
                    {activeOffer.bonus_details && (
                      <div className="p-3.5 rounded-xl border text-[12px]" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                        <strong>Compensation Notes:</strong> {activeOffer.bonus_details}
                      </div>
                    )}

                    {pcts.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <h3 className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
                            Annexure B — Compensation Summary
                          </h3>
                          <button type="button" onClick={() => setModalOffer(activeOffer)} className="text-[11px] font-bold hover:underline inline-flex items-center gap-0.5" style={{ color: 'var(--hs-saffron)' }}>
                            All {pages.length} pages <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--hs-border)' }}>
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="text-left border-b" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                                <th className="px-3.5 py-2">Component</th>
                                <th className="px-3.5 py-2 text-right">%</th>
                                <th className="px-3.5 py-2 text-right">Monthly</th>
                                <th className="px-3.5 py-2 text-right">Annual</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                              {pcts.map((row: any, i: number) => {
                                const ann = row.annual != null ? Number(row.annual) : (ctc * Number(row.pct || 0)) / 100;
                                return (
                                  <tr key={i}>
                                    <td className="px-3.5 py-2 font-semibold">{row.component}</td>
                                    <td className="px-3.5 py-2 text-right font-mono-num">{row.pct}%</td>
                                    <td className="px-3.5 py-2 text-right font-mono-num">{formatINR(ann / 12)}</td>
                                    <td className="px-3.5 py-2 text-right font-mono-num font-bold">{formatINR(ann)}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Signatories Row */}
                    <div className="grid sm:grid-cols-3 gap-3">
                      <div className="p-3.5 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                        <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>HR Signatory</div>
                        <div className="h-12 flex items-center my-1">
                          {copy.hr_signature_data_url ? <img src={copy.hr_signature_data_url} alt="HR" className="max-h-10 object-contain" /> : <span className="opacity-40 text-[11px]">Digital verification</span>}
                        </div>
                        <div className="font-bold truncate">{copy.hr_signatory_name || 'HR Head'}</div>
                      </div>
                      <div className="p-3.5 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                        <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Company Owner</div>
                        <div className="h-12 flex items-center my-1">
                          {copy.owner_signature_data_url ? <img src={copy.owner_signature_data_url} alt="Owner" className="max-h-10 object-contain" /> : <span className="opacity-40 text-[11px]">Digital verification</span>}
                        </div>
                        <div className="font-bold truncate">{copy.owner_signatory_name || 'Managing Director'}</div>
                      </div>
                      <div className="p-3.5 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                        <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Your Status</div>
                        <div className="h-12 flex items-center my-1">
                          {accepted ? <Badge tone="jade"><CheckCircle2 className="w-3.5 h-3.5" /> Accepted</Badge> : <Badge tone="indigo">{formatLabel(activeOffer.status)}</Badge>}
                        </div>
                        <div className="font-bold truncate">{activeOffer.candidate_name}</div>
                      </div>
                    </div>

                    {atts.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Attached Original Files</div>
                        <div className="flex flex-wrap gap-2">
                          {atts.map((att: any) => (
                            <a key={att.stored_name} href={att.url} target="_blank" rel="noreferrer">
                              <Badge tone="indigo"><Paperclip className="w-3 h-3" /> {att.filename}</Badge>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })() : activeApp ? (() => {
              const stepIdx = getStepIndex(activeApp.status);
              const isClosed = ['withdrawn', 'rejected', 'offer_rejected', 'closed'].includes(activeApp.status);
              const timeline: any[] = activeApp.timeline || [];
              return (
                <div
                  className="rounded-2xl border p-6 space-y-6 shadow-sm"
                  style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                >
                  {/* Header */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="flex items-start gap-4 min-w-0">
                      <CompanyLogo name={activeApp.company_name || 'CO'} logoUrl={activeApp.company_logo_url} color={activeApp.company_brand_color} size={50} />
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge tone={statusTone(activeApp.status)} dot>{formatLabel(activeApp.status)}</Badge>
                          <Badge tone="orchid">{activeApp.match_score}% Match Fit</Badge>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-xl font-extrabold tracking-tight">{activeApp.job_title}</h2>
                          {activeApp.recruitment_request_id && (
                            <Badge tone="indigo">{activeApp.recruitment_request_id}</Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-3 flex-wrap text-xs" style={{ color: 'var(--hs-muted)' }}>
                          <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--hs-ink)' }}>
                            <Building2 className="w-3.5 h-3.5 opacity-60" /> {activeApp.company_name}
                          </span>
                          <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5 opacity-60" /> {activeApp.city || 'India'}</span>
                          <span className="inline-flex items-center gap-1 font-mono-num"><Clock className="w-3.5 h-3.5 opacity-60" /> Applied {formatAgo(activeApp.created_at)}</span>
                        </div>
                      </div>
                    </div>

                    {!['withdrawn', 'rejected', 'offer_accepted'].includes(activeApp.status) && (
                      <Button variant="outline" size="sm" onClick={() => withdrawMut.mutate(activeApp.id)}>
                        Withdraw
                      </Button>
                    )}
                  </div>

                  {/* Clean Horizontal Milestone Stepper */}
                  {!isClosed && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
                        Hiring Progress
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        {MILESTONES.map((m, idx) => {
                          const done = idx < stepIdx;
                          const curr = idx === stepIdx;
                          return (
                            <div key={m.key} className="space-y-1.5">
                              <div
                                className="h-2 rounded-full"
                                style={{
                                  backgroundColor: done ? 'var(--hs-jade)' : curr ? 'var(--hs-saffron)' : 'var(--hs-surface-alt)',
                                }}
                              />
                              <div className="text-[11px] font-bold flex items-center gap-1" style={{ color: done || curr ? 'var(--hs-ink)' : 'var(--hs-muted)' }}>
                                {done && <Check className="w-3 h-3" style={{ color: 'var(--hs-jade)' }} />}
                                {m.label}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Vertical Status Timeline */}
                  <div className="space-y-3">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
                      Activity Timeline
                    </div>
                    {timeline.length === 0 ? (
                      <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
                        Submitted on {new Date(activeApp.created_at).toLocaleString('en-IN')}. Waiting for recruiter review.
                      </p>
                    ) : (
                      <div className="space-y-3 border-l-2 pl-4 ml-1" style={{ borderColor: 'var(--hs-border)' }}>
                        {timeline.map((t: any, idx: number) => (
                          <div key={idx} className="relative space-y-0.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full absolute -left-[22px] top-1"
                              style={{ backgroundColor: idx === timeline.length - 1 ? 'var(--hs-saffron)' : 'var(--hs-jade)' }}
                            />
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <strong style={{ color: 'var(--hs-ink)' }}>{formatLabel(t.new_status)}</strong>
                              {t.at && (
                                <span className="font-mono-num text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>
                                  {new Date(t.at).toLocaleString('en-IN')}
                                </span>
                              )}
                            </div>
                            {t.note && <div className="text-[11.5px]" style={{ color: 'var(--hs-muted)' }}>{t.note}</div>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Metadata Footnote */}
                  <div className="pt-4 border-t grid sm:grid-cols-3 gap-3 text-xs" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                      <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Submitted Date</div>
                      <div className="font-mono-num font-bold mt-0.5">{new Date(activeApp.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
                    </div>
                    <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                      <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Skill Match Fit</div>
                      <div className="font-mono-num font-bold mt-0.5" style={{ color: 'var(--hs-jade)' }}>{activeApp.match_score}%</div>
                    </div>
                    <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                      <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Source</div>
                      <div className="font-bold mt-0.5">{formatLabel(activeApp.source || 'portal')}</div>
                    </div>
                  </div>
                </div>
              );
            })() : (
              <div className="rounded-2xl border p-14 text-center text-xs" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                <Briefcase className="w-8 h-8 mx-auto mb-2 opacity-30" />
                Select an application or offer on the left to view full details.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full 10-Page Offer Copy Modal */}
      {modalOffer && (() => {
        const copy = modalOffer.offer_copy || {};
        const vars = buildVars(modalOffer);
        const pages: any[] = Array.isArray(copy.pages) && copy.pages.length
          ? copy.pages
          : [{ page_number: 1, section_code: 'OFFER', title: 'Formal Offer Letter', content: modalOffer.offer_letter_body || '' }];
        const ctc = Number(modalOffer.compensation_annual || copy.compensation_annual || 0);
        const pcts: any[] = Array.isArray(copy.sent_offer_data?.breakup) && copy.sent_offer_data.breakup.length
          ? copy.sent_offer_data.breakup
          : (copy.salary_breakup_pcts || []);
        const totalPct = pcts.reduce((s, r) => s + Number(r.pct || 0), 0);

        return (
          <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={() => setModalOffer(null)}>
            <div
              className="w-full max-w-4xl max-h-[90vh] rounded-2xl border shadow-2xl overflow-hidden flex flex-col"
              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b flex items-center justify-between gap-3" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-extrabold text-base truncate">{modalOffer.designation} — {modalOffer.company_name}</h2>
                    {modalOffer.status === 'accepted' && <Badge tone="jade"><CheckCircle2 className="w-3 h-3" /> Accepted Copy</Badge>}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                    {copy.template_name || 'Offer Pack'} · {pages.length} page(s) · CTC: {formatINR(ctc)}/yr
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button size="sm" variant="saffron" onClick={() => openOfficialCopyPrint(modalOffer)}>
                    <Printer className="w-3.5 h-3.5" /> Download PDF
                  </Button>
                  <button type="button" onClick={() => setModalOffer(null)} className="w-8 h-8 rounded-full border flex items-center justify-center hover:opacity-80" style={{ borderColor: 'var(--hs-border)' }}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
                {pages.map((p: any, idx: number) => (
                  <div key={idx} className="p-5 rounded-xl border space-y-2.5" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-solid)' }}>
                    <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: 'var(--hs-border)' }}>
                      <h3 className="font-extrabold text-sm">{p.title}</h3>
                      <Badge tone={String(p.section_code).startsWith('ANNEXURE') ? 'jade' : 'neutral'}>Page {p.page_number}/{pages.length}</Badge>
                    </div>
                    <p className="whitespace-pre-line leading-relaxed text-[12px]">{renderPlaceholders(p.content, vars)}</p>
                  </div>
                ))}

                {pcts.length > 0 && (
                  <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="px-4 py-2.5 border-b font-extrabold text-xs" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                      Annexure B — Detailed Salary Breakup (INR)
                    </div>
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left border-b" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                          <th className="px-3 py-2">Component</th>
                          <th className="px-3 py-2 text-right">% CTC</th>
                          <th className="px-3 py-2 text-right">Monthly</th>
                          <th className="px-3 py-2 text-right">Annual</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                        {pcts.map((row: any, i: number) => {
                          const ann = row.annual != null ? Number(row.annual) : (ctc * Number(row.pct || 0)) / 100;
                          return (
                            <tr key={i}>
                              <td className="px-3 py-2 font-semibold">{row.component}</td>
                              <td className="px-3 py-2 text-right font-mono-num">{row.pct}%</td>
                              <td className="px-3 py-2 text-right font-mono-num">{formatINR(ann / 12)}</td>
                              <td className="px-3 py-2 text-right font-mono-num font-bold">{formatINR(ann)}</td>
                            </tr>
                          );
                        })}
                        <tr className="font-extrabold" style={{ backgroundColor: 'var(--hs-jade-soft)' }}>
                          <td className="px-3 py-2">Total Annual CTC</td>
                          <td className="px-3 py-2 text-right font-mono-num">{totalPct}%</td>
                          <td className="px-3 py-2 text-right font-mono-num">{formatINR(ctc / 12)}</td>
                          <td className="px-3 py-2 text-right font-mono-num">{formatINR(ctc)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="p-4 rounded-xl border grid sm:grid-cols-3 gap-4" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div>
                    <div className="font-bold text-[11px] uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>HR Signatory</div>
                    <div className="h-14 flex items-center my-1">
                      {copy.hr_signature_data_url ? <img src={copy.hr_signature_data_url} alt="HR Signature" className="max-h-12 object-contain" /> : <span className="opacity-40">Signed digitally</span>}
                    </div>
                    <div className="font-bold">{copy.hr_signatory_name || 'HR Head'}</div>
                  </div>
                  <div>
                    <div className="font-bold text-[11px] uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Company Owner</div>
                    <div className="h-14 flex items-center my-1">
                      {copy.owner_signature_data_url ? <img src={copy.owner_signature_data_url} alt="Owner Signature" className="max-h-12 object-contain" /> : <span className="opacity-40">Signed digitally</span>}
                    </div>
                    <div className="font-bold">{copy.owner_signatory_name || 'Managing Director'}</div>
                  </div>
                  <div>
                    <div className="font-bold text-[11px] uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Candidate Acceptance</div>
                    <div className="h-14 flex items-center my-1">
                      {modalOffer.status === 'accepted' ? <Badge tone="jade"><CheckCircle2 className="w-3.5 h-3.5" /> Accepted</Badge> : <span className="opacity-50">Pending</span>}
                    </div>
                    <div className="font-bold">{modalOffer.candidate_name}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
