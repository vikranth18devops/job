import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Copy, FileText, Plus, Printer, Save, ShieldCheck, Star, Trash2,
} from 'lucide-react';
import {
  api, Badge, Button, Card, Input, Textarea, useToast,
} from '@hiresphere/shared-ui';
import { SignatureField } from '../components/SignatureField';

interface TemplatePage {
  page_number: number;
  section_code: string;
  title: string;
  content: string;
}

interface BreakupRow {
  component: string;
  pct: number;
  taxable?: boolean;
  notes?: string;
}

const PLACEHOLDERS = [
  '{{candidate_name}}',
  '{{job_title}}',
  '{{company_name}}',
  '{{ctc_annual}}',
  '{{joining_date}}',
  '{{work_location}}',
  '{{probation_months}}',
  '{{notice_period_days}}',
  '{{ref_id}}',
  '{{today}}',
];

const formatINR = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Math.round(n || 0));

function renderPlaceholders(text: string, vars: Record<string, string>) {
  return Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), text || '');
}

export const OfferTemplatesPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();

  const tplsQ = useQuery({ queryKey: ['offer-templates'], queryFn: () => api.get('/employers/offer-templates') });
  const compQ = useQuery({ queryKey: ['emp-comp'], queryFn: () => api.get('/employers/company') });
  const templates: any[] = tplsQ.data?.data || [];
  const company = compQ.data?.data;
  const companyName = company?.name || 'HireSphere Partner';

  const [selectedId, setSelectedId] = useState<string>('');
  const [activePage, setActivePage] = useState<number>(1);
  const [draft, setDraft] = useState<any | null>(null);

  useEffect(() => {
    if (!templates.length) return;
    const found = templates.find((t) => t.id === selectedId) || templates.find((t) => t.is_default) || templates[0];
    if (found && (!draft || draft.id !== found.id)) {
      setSelectedId(found.id);
      setDraft(JSON.parse(JSON.stringify(found)));
      setActivePage(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templates, selectedId]);

  const saveMut = useMutation({
    mutationFn: (payload: any) => api.put(`/employers/offer-templates/${payload.id}`, payload),
    onSuccess: (r) => {
      toast(r.message || 'Template saved!', 'success');
      qc.invalidateQueries({ queryKey: ['offer-templates'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const createMut = useMutation({
    mutationFn: (payload: any) => api.post('/employers/offer-templates', payload),
    onSuccess: (r) => {
      toast(r.message || 'Template created!', 'success');
      qc.invalidateQueries({ queryKey: ['offer-templates'] });
      if (r.data?.id) {
        setSelectedId(r.data.id);
        setDraft(JSON.parse(JSON.stringify(r.data)));
        setActivePage(1);
      }
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.del(`/employers/offer-templates/${id}`),
    onSuccess: () => {
      toast('Template deleted', 'info');
      setSelectedId('');
      setDraft(null);
      qc.invalidateQueries({ queryKey: ['offer-templates'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const duplicateTemplate = () => {
    if (!draft) return;
    createMut.mutate({
      ...draft,
      name: `${draft.name} (Copy)`,
      is_default: false,
      version: 'v1.0',
    });
  };

  const openFull10PagePrint = (watermarked: boolean) => {
    if (!draft) return;
    const ctc = Number(draft.default_ctc_annual || 1800000);
    const vars: Record<string, string> = {
      '{{candidate_name}}': 'Aarav Sharma (Sample)',
      '{{job_title}}': 'Senior Software Engineer',
      '{{company_name}}': companyName,
      '{{ctc_annual}}': formatINR(ctc),
      '{{joining_date}}': '2027-01-15',
      '{{work_location}}': `${company?.city || 'Bengaluru'} (Hybrid)`,
      '{{probation_months}}': String(draft.default_probation_months ?? 6),
      '{{notice_period_days}}': String(draft.default_notice_period_days ?? 60),
      '{{ref_id}}': '2026-0042',
      '{{today}}': new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    };
    const pcts: BreakupRow[] = draft.salary_breakup_pcts || [];
    const totalPct = pcts.reduce((s, r) => s + Number(r.pct || 0), 0);
    const salaryRowsHtml = pcts
      .map((r) => {
        const ann = (ctc * Number(r.pct || 0)) / 100;
        return `<tr><td>${r.component}<div style="font-size:10px;color:#64748b">${r.notes || ''}</div></td><td style="text-align:right">${r.pct}%</td><td style="text-align:right">${formatINR(ann / 12)}</td><td style="text-align:right"><strong>${formatINR(ann)}</strong></td></tr>`;
      })
      .join('');

    const pages: TemplatePage[] = draft.pages || [];
    const wmText = `DRAFT · PREVIEW ONLY — ${companyName.toUpperCase()}`;
    const pagesHtml = pages
      .map((p, idx) => {
        const isLast = idx === pages.length - 1;
        const isSalaryPage = p.section_code === 'ANNEXURE_B' || isLast;
        return `
        <section class="sheet">
          ${watermarked ? `<div class="wm-layer">${Array.from({ length: 10 }).map(() => `<span>${wmText.replace(/</g, '&lt;')}</span>`).join('')}</div>` : ''}
          <div class="sheet-inner">
            <header class="hdr">
              <div>
                <div class="brand">${companyName}</div>
                <div class="sub">${draft.name} · ${draft.version || 'v1.0'} · ${company?.city || ''}</div>
              </div>
              <div class="pg">Page ${p.page_number} of ${pages.length}</div>
            </header>
            <h2>${p.title}</h2>
            <pre class="body">${renderPlaceholders(p.content, vars).replace(/</g, '&lt;')}</pre>
            ${
              isSalaryPage && pcts.length
                ? `<table><thead><tr><th>Salary Component</th><th style="text-align:right">% CTC</th><th style="text-align:right">Monthly (INR)</th><th style="text-align:right">Annual (INR)</th></tr></thead>
                  <tbody>${salaryRowsHtml}<tr class="tot"><td>Total Annual CTC</td><td style="text-align:right">${totalPct}%</td><td style="text-align:right">${formatINR(ctc / 12)}</td><td style="text-align:right">${formatINR(ctc)}</td></tr></tbody></table>
                  <div class="sigs">
                    <div>
                      <strong>HR Signatory</strong>
                      <div style="height:56px;display:flex;align-items:center;margin:6px 0">${draft.hr_signature_data_url ? `<img src="${draft.hr_signature_data_url}" style="max-height:52px;max-width:170px;object-fit:contain" />` : `<span style="color:#94a3b8;font-size:11px">______________________</span>`}</div>
                      <strong>${draft.hr_signatory_name || draft.signatory_name || 'HR Head'}</strong><br/>
                      <span style="font-size:11px;color:#475569">${draft.hr_signatory_title || draft.signatory_title || 'People & Talent Acquisition'}</span>
                    </div>
                    <div>
                      <strong>Company Owner</strong>
                      <div style="height:56px;display:flex;align-items:center;margin:6px 0">${draft.owner_signature_data_url ? `<img src="${draft.owner_signature_data_url}" style="max-height:52px;max-width:170px;object-fit:contain" />` : `<span style="color:#94a3b8;font-size:11px">______________________</span>`}</div>
                      <strong>${draft.owner_signatory_name || company?.owner?.full_name || 'Managing Director'}</strong><br/>
                      <span style="font-size:11px;color:#475569">${draft.owner_signatory_title || 'Company Owner'}</span>
                    </div>
                    <div>
                      <strong>Candidate Acceptance</strong>
                      <div style="height:56px;display:flex;align-items:flex-end;margin:6px 0"><span style="color:#94a3b8;font-size:11px">______________________</span></div>
                      <strong>${vars['{{candidate_name}}']}</strong><br/>
                      <span style="font-size:11px;color:#475569">Date: _______________</span>
                    </div>
                  </div>`
                : ''
            }
            <footer class="ftr">
              <span>${watermarked ? 'WATERMARKED DRAFT PREVIEW — Clean original sent on dispatch' : 'Confidential — Official Employment Offer Pack'}</span>
              <span>${company?.company_code || ''} · Page ${p.page_number}/${pages.length}</span>
            </footer>
          </div>
        </section>`;
      })
      .join('');

    const html = `<!doctype html><html><head><title>${watermarked ? '[PREVIEW] ' : ''}${draft.name}</title>
    <style>
      body{margin:0;background:#e2e8f0;font-family:Inter,Arial,sans-serif;color:#0f172a}
      .bar{position:sticky;top:0;z-index:50;background:#0f172a;color:#fff;padding:10px 24px;display:flex;justify-content:space-between;align-items:center;font-size:13px}
      .sheet{width:210mm;min-height:275mm;margin:16px auto;background:#fff;padding:18mm 18mm 14mm;box-sizing:border-box;position:relative;overflow:hidden;box-shadow:0 12px 30px rgba(0,0,0,0.12);page-break-after:always}
      .sheet-inner{position:relative;z-index:2;display:flex;flex-direction:column;min-height:242mm}
      .wm-layer{position:absolute;inset:0;z-index:1;pointer-events:none;display:grid;grid-template-columns:1fr 1fr;gap:58px 24px;place-items:center;transform:rotate(-28deg) scale(1.25);opacity:0.08}
      .wm-layer span{font-size:16px;font-weight:900;letter-spacing:0.14em;white-space:nowrap}
      .hdr{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid ${draft.accent_color || '#0f172a'};padding-bottom:8px;margin-bottom:16px}
      .brand{font-size:18px;font-weight:900;color:${draft.accent_color || '#0f172a'}}.sub{font-size:11px;color:#475569}.pg{font-size:11px;font-weight:800;background:${draft.secondary_color || '#2563eb'};color:#fff;padding:4px 10px;border-radius:999px}
      h2{font-size:16px;margin:0 0 12px;color:#0f172a}
      pre.body{white-space:pre-wrap;font-family:inherit;font-size:12px;line-height:1.62;margin:0}
      table{width:100%;border-collapse:collapse;margin-top:16px;font-size:12px}
      th,td{border:1px solid #cbd5e1;padding:7px 9px}th{background:#f1f5f9;text-align:left}
      .tot{font-weight:800;background:#ecfdf5}
      .sigs{display:flex;justify-content:space-between;gap:24px;margin-top:28px;font-size:12px}
      .ftr{margin-top:auto;padding-top:10px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:10px;color:#64748b}
      @media print{body{background:#fff}.bar{display:none}.sheet{margin:0;box-shadow:none;min-height:auto;height:auto}}
    </style></head><body>
    <div class="bar">
      <strong>${companyName} — ${draft.name} (${pages.length} Pages) ${watermarked ? '· DRAFT WATERMARK' : '· CLEAN ORIGINAL'}</strong>
      <button onclick="window.print()" style="padding:7px 14px;font-weight:800;cursor:pointer;border-radius:8px;border:none;background:#f97316;color:#fff">Print / Save ${pages.length}-Page PDF</button>
    </div>
    ${pagesHtml}
    </body></html>`;
    const w = window.open('', '_blank');
    if (w) {
      w.document.write(html);
      w.document.close();
    } else {
      toast('Please allow popups to preview & print the 10-page pack.', 'info');
    }
  };

  const pages: TemplatePage[] = draft?.pages || [];
  const currentPage = pages.find((p) => p.page_number === activePage) || pages[0];
  const breakup: BreakupRow[] = draft?.salary_breakup_pcts || [];
  const totalPct = breakup.reduce((s, r) => s + Number(r.pct || 0), 0);
  const sampleCtc = Number(draft?.default_ctc_annual || 1800000);

  const updateCurrentPage = (patch: Partial<TemplatePage>) => {
    if (!draft || !currentPage) return;
    setDraft({
      ...draft,
      pages: draft.pages.map((p: TemplatePage) => (p.page_number === currentPage.page_number ? { ...p, ...patch } : p)),
    });
  };

  const insertPlaceholder = (ph: string) => {
    if (!currentPage) return;
    updateCurrentPage({ content: `${currentPage.content} ${ph}` });
    toast(`Inserted ${ph}`, 'info');
  };

  return (
    <div className="space-y-5 w-full">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-saffron)' }}>
            Company Legal &amp; HR Studio
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>
            Templates — 12-Page MNC Offer Pack
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
            Choose from {templates.length} MNC-standard template designs (Corporate Navy, Executive Gold, Tech Indigo, Global Remote Teal &amp; Early-Career Saffron) with Annexures A–D.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button size="sm" variant="outline" onClick={() => openFull10PagePrint(true)}>
            <Printer className="w-3.5 h-3.5" /> Preview PDF (Watermarked)
          </Button>
          <Button size="sm" variant="outline" onClick={() => openFull10PagePrint(false)}>
            <FileText className="w-3.5 h-3.5" /> Clean Original PDF
          </Button>
          <Button size="sm" variant="saffron" loading={saveMut.isPending} onClick={() => draft && saveMut.mutate(draft)}>
            <Save className="w-3.5 h-3.5" /> Save Template
          </Button>
        </div>
      </header>

      {/* Interactive 5-Design Template Gallery Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {templates.map((t) => {
          const isSel = t.id === draft?.id;
          const accent = t.accent_color || '#0F172A';
          const secondary = t.secondary_color || '#2563EB';
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSelectedId(t.id);
                setDraft(JSON.parse(JSON.stringify(t)));
                setActivePage(1);
              }}
              className={`rounded-2xl border overflow-hidden text-left bg-white transition hover:-translate-y-0.5 hover:shadow-md ${
                isSel ? 'ring-2 shadow-md' : 'border-slate-200'
              }`}
              style={{ borderColor: isSel ? secondary : '#E2E8F0' }}
            >
              <div
                className="h-14 px-3 py-2 flex flex-col justify-between text-white"
                style={{ background: `linear-gradient(135deg, ${accent} 0%, ${secondary} 100%)` }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/20 truncate">
                    {t.header_badge || t.design_label || 'MNC PACK'}
                  </span>
                  {t.is_default && <Star className="w-3 h-3 fill-amber-300 text-amber-300 shrink-0" />}
                </div>
                <span className="text-[10px] font-mono-num opacity-90">{(t.pages || []).length} Pages · {t.version || 'v2.0'}</span>
              </div>
              <div className="p-3 space-y-1">
                <div className="text-xs font-extrabold text-slate-900 line-clamp-1">{t.name}</div>
                <div className="text-[10.5px] text-slate-500 line-clamp-2">{t.design_label || 'Custom Design'} · Default CTC ₹{Math.round(Number(t.default_ctc_annual || 1800000) / 100000)}L</div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar: Company Templates List */}
        <aside className="lg:col-span-3 space-y-3">
          <Card className="p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
                Templates ({templates.length})
              </span>
              <button
                type="button"
                onClick={duplicateTemplate}
                className="text-[11px] font-bold inline-flex items-center gap-1 hover:underline"
                style={{ color: 'var(--hs-saffron)' }}
                title="Duplicate active template"
              >
                <Plus className="w-3 h-3" /> Clone
              </button>
            </div>
            <div className="space-y-1.5">
              {templates.map((t) => {
                const active = t.id === draft?.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => { setSelectedId(t.id); setDraft(JSON.parse(JSON.stringify(t))); setActivePage(1); }}
                    className="w-full text-left p-3 rounded-xl border transition space-y-1"
                    style={{
                      backgroundColor: active ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-alt)',
                      borderColor: active ? 'var(--hs-saffron)' : 'var(--hs-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-xs truncate">{t.name}</span>
                      {t.is_default && <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />}
                    </div>
                    <div className="text-[10.5px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>
                      {(t.pages || []).length} pages · {t.version || 'v1.0'}
                    </div>
                  </button>
                );
              })}
            </div>
            {draft && (
              <div className="flex gap-1.5 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <Button size="sm" variant="outline" className="flex-1" onClick={duplicateTemplate}>
                  <Copy className="w-3 h-3" /> Duplicate
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={templates.length <= 1}
                  onClick={() => deleteMut.mutate(draft.id)}
                  title={templates.length <= 1 ? 'At least one template is required' : 'Delete template'}
                >
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>
            )}
          </Card>

          <Card className="p-3.5 space-y-2 text-[11px]">
            <div className="font-extrabold flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--hs-jade)' }} />
              Merge Placeholders
            </div>
            <p style={{ color: 'var(--hs-muted)' }}>Click any tag to insert into Page {activePage}:</p>
            <div className="flex flex-wrap gap-1">
              {PLACEHOLDERS.map((ph) => (
                <button
                  key={ph}
                  type="button"
                  onClick={() => insertPlaceholder(ph)}
                  className="font-mono-num text-[10px] font-bold px-2 py-0.5 rounded border hover:opacity-80"
                  style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                >
                  {ph}
                </button>
              ))}
            </div>
          </Card>
        </aside>

        {/* Main 9 Columns: Template Metadata + 10-Page Interactive Editor */}
        {draft && (
          <div className="lg:col-span-9 space-y-4">
            {/* Metadata Card */}
            <Card className="p-4 grid sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <Input label="Template Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <Input label="Version" value={draft.version || 'v1.0'} onChange={(e) => setDraft({ ...draft, version: e.target.value })} />
              </div>
              <div className="sm:col-span-3">
                <Input label="Default CTC (INR)" type="number" value={draft.default_ctc_annual} onChange={(e) => setDraft({ ...draft, default_ctc_annual: Number(e.target.value) })} />
              </div>
              <div className="sm:col-span-2 flex items-center h-10">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                  <input type="checkbox" checked={!!draft.is_default} onChange={(e) => setDraft({ ...draft, is_default: e.target.checked })} />
                  Default
                </label>
              </div>
              <div className="sm:col-span-4">
                <Input label="Signatory Name" value={draft.signatory_name || ''} onChange={(e) => setDraft({ ...draft, signatory_name: e.target.value })} />
              </div>
              <div className="sm:col-span-4">
                <Input label="Signatory Title" value={draft.signatory_title || ''} onChange={(e) => setDraft({ ...draft, signatory_title: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <Input label="Probation (mo)" type="number" value={draft.default_probation_months ?? 6} onChange={(e) => setDraft({ ...draft, default_probation_months: Number(e.target.value) })} />
              </div>
              <div className="sm:col-span-2">
                <Input label="Notice (days)" type="number" value={draft.default_notice_period_days ?? 60} onChange={(e) => setDraft({ ...draft, default_notice_period_days: Number(e.target.value) })} />
              </div>
              <div className="sm:col-span-12 grid md:grid-cols-2 gap-3 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <SignatureField
                  label="HR Signature"
                  name={draft.hr_signatory_name ?? draft.signatory_name ?? ''}
                  title={draft.hr_signatory_title ?? draft.signatory_title ?? 'HR Head'}
                  signatureDataUrl={draft.hr_signature_data_url}
                  onChange={(p) => setDraft({
                    ...draft,
                    ...(p.name !== undefined ? { hr_signatory_name: p.name, signatory_name: p.name } : {}),
                    ...(p.title !== undefined ? { hr_signatory_title: p.title, signatory_title: p.title } : {}),
                    ...(p.signatureDataUrl !== undefined ? { hr_signature_data_url: p.signatureDataUrl } : {}),
                  })}
                />
                <SignatureField
                  label="Company Owner Signature"
                  name={draft.owner_signatory_name ?? company?.owner?.full_name ?? ''}
                  title={draft.owner_signatory_title ?? 'Company Owner / Managing Director'}
                  signatureDataUrl={draft.owner_signature_data_url}
                  onChange={(p) => setDraft({
                    ...draft,
                    ...(p.name !== undefined ? { owner_signatory_name: p.name } : {}),
                    ...(p.title !== undefined ? { owner_signatory_title: p.title } : {}),
                    ...(p.signatureDataUrl !== undefined ? { owner_signature_data_url: p.signatureDataUrl } : {}),
                  })}
                />
              </div>
            </Card>

            {/* 10-Page Horizontal Pill Switcher */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {pages.map((p) => {
                const active = p.page_number === activePage;
                const isAnnex = p.section_code === 'ANNEXURE_A' || p.section_code === 'ANNEXURE_B';
                return (
                  <button
                    key={p.page_number}
                    type="button"
                    onClick={() => setActivePage(p.page_number)}
                    className="px-3 py-2 rounded-xl border text-left shrink-0 transition"
                    style={{
                      backgroundColor: active ? 'var(--hs-saffron)' : 'var(--hs-surface-solid)',
                      borderColor: active ? 'var(--hs-saffron)' : isAnnex ? 'var(--hs-jade)' : 'var(--hs-border)',
                      color: active ? '#fff' : 'var(--hs-ink)',
                    }}
                  >
                    <div className="text-[10px] font-mono-num font-extrabold opacity-80">
                      P{p.page_number}{p.section_code === 'ANNEXURE_A' ? ' · Annex A' : p.section_code === 'ANNEXURE_B' ? ' · Annex B' : ''}
                    </div>
                    <div className="text-[11px] font-bold max-w-[140px] truncate">{p.title}</div>
                  </button>
                );
              })}
            </div>

            {/* Active Page Editor */}
            {currentPage && (
              <Card className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Badge tone={currentPage.section_code.startsWith('ANNEXURE') ? 'jade' : 'indigo'}>
                      Page {currentPage.page_number} of {pages.length}
                    </Badge>
                    <span className="text-[11px] font-mono-num font-bold" style={{ color: 'var(--hs-muted)' }}>
                      {currentPage.section_code}
                    </span>
                  </div>
                  <span className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                    Watermark applies only during Preview; clean original dispatched on Send.
                  </span>
                </div>

                <Input
                  label="Page Heading"
                  value={currentPage.title}
                  onChange={(e) => updateCurrentPage({ title: e.target.value })}
                />

                <Textarea
                  label="Page Content"
                  rows={14}
                  value={currentPage.content}
                  onChange={(e) => updateCurrentPage({ content: e.target.value })}
                  className="font-mono text-xs leading-relaxed"
                />

                {/* Editable Annexure B Salary Breakup Table on Page 10 */}
                {currentPage.section_code === 'ANNEXURE_B' && (
                  <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="px-4 py-2.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                      <strong className="text-xs">Annexure B — Default Salary Breakup Structure (INR)</strong>
                      <Badge tone={totalPct === 100 ? 'jade' : 'rose'}>Total: {totalPct}%</Badge>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-left border-b" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                            <th className="px-3 py-2">Component</th>
                            <th className="px-3 py-2 w-24 text-right">% of CTC</th>
                            <th className="px-3 py-2 text-right">Sample Monthly</th>
                            <th className="px-3 py-2 text-right">Sample Annual</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                          {breakup.map((row, idx) => {
                            const ann = (sampleCtc * Number(row.pct || 0)) / 100;
                            return (
                              <tr key={idx}>
                                <td className="px-3 py-2">
                                  <input
                                    value={row.component}
                                    onChange={(e) => {
                                      const next = [...breakup];
                                      next[idx] = { ...next[idx], component: e.target.value };
                                      setDraft({ ...draft, salary_breakup_pcts: next });
                                    }}
                                    className="w-full font-semibold bg-transparent outline-none"
                                  />
                                </td>
                                <td className="px-3 py-2 text-right">
                                  <input
                                    type="number"
                                    value={row.pct}
                                    onChange={(e) => {
                                      const next = [...breakup];
                                      next[idx] = { ...next[idx], pct: Number(e.target.value) };
                                      setDraft({ ...draft, salary_breakup_pcts: next });
                                    }}
                                    className="w-16 text-right font-mono-num px-1.5 py-0.5 rounded border"
                                    style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}
                                  />
                                </td>
                                <td className="px-3 py-2 text-right font-mono-num">{formatINR(ann / 12)}</td>
                                <td className="px-3 py-2 text-right font-mono-num font-bold">{formatINR(ann)}</td>
                              </tr>
                            );
                          })}
                          <tr className="font-extrabold" style={{ backgroundColor: 'var(--hs-jade-soft)' }}>
                            <td className="px-3 py-2">Total Annual CTC</td>
                            <td className="px-3 py-2 text-right font-mono-num">{totalPct}%</td>
                            <td className="px-3 py-2 text-right font-mono-num">{formatINR(sampleCtc / 12)}</td>
                            <td className="px-3 py-2 text-right font-mono-num">{formatINR(sampleCtc)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
