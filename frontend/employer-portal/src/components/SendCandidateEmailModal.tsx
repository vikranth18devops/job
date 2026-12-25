import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2, FileText, History, Mail, Paperclip, Printer, Send,
  ShieldAlert, Trash2, X,
} from 'lucide-react';
import {
  API_BASE, api, Badge, Button, Input, Select, Textarea, formatLabel, useToast,
} from '@hiresphere/shared-ui';

interface TargetApplication {
  id: string;
  candidate_name: string;
  candidate_email?: string;
  job_title: string;
  current_stage_code?: string;
  stage?: string;
}

interface BreakupRow {
  component: string;
  pct: number;
  annual: number;
}

const DEFAULT_PCTS = [
  { component: 'Basic Salary', pct: 40 },
  { component: 'House Rent Allowance (HRA)', pct: 20 },
  { component: 'Special Allowance', pct: 25 },
  { component: 'Performance Variable / Bonus', pct: 10 },
  { component: 'Employer PF Contribution', pct: 5 },
];

const formatINR = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Math.round(n || 0));

export const SendCandidateEmailModal: React.FC<{
  application: TargetApplication | null;
  companyName?: string;
  onClose: () => void;
}> = ({ application, companyName = 'HireSphere Partner', onClose }) => {
  const { toast } = useToast();
  const qc = useQueryClient();

  const [tab, setTab] = useState<'compose' | 'preview' | 'history'>('compose');
  const [template, setTemplate] = useState<'status_update' | 'offer_pack' | 'interview' | 'assessment' | 'rejection' | 'custom'>('offer_pack');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const [includeOfferLetter, setIncludeOfferLetter] = useState(true);
  const [includeAnnexure, setIncludeAnnexure] = useState(true);
  const [includeSalaryBreakup, setIncludeSalaryBreakup] = useState(true);

  const [ctcAnnual, setCtcAnnual] = useState(1800000);
  const [joiningDate, setJoiningDate] = useState('2027-01-15');
  const [workLocation, setWorkLocation] = useState('Bengaluru (Hybrid)');
  const [probationMonths, setProbationMonths] = useState(3);
  const [noticePeriodDays, setNoticePeriodDays] = useState(60);
  const [signatoryName, setSignatoryName] = useState('HR & Talent Leadership');
  const [annexureTerms, setAnnexureTerms] = useState(
    '1. Standard working hours are 40 hrs/week across Mon–Fri.\n2. Employment is subject to satisfactory background & reference verification.\n3. Confidentiality, IP assignment, and Code of Conduct policies apply from day one.\n4. Leaves include 18 earned leaves, 12 sick/casual leaves, and declared public holidays.\n5. Health insurance covers self, spouse, and up to 2 dependent children.'
  );
  const [pcts, setPcts] = useState(DEFAULT_PCTS);
  const [selectedTplId, setSelectedTplId] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [filePreviews, setFilePreviews] = useState<{ name: string; type: string; url: string }[]>([]);

  const tplsQ = useQuery({
    queryKey: ['offer-templates'],
    queryFn: () => api.get('/employers/offer-templates'),
    enabled: !!application,
  });
  const offerTemplates: any[] = tplsQ.data?.data || [];
  const activeOfferTpl = offerTemplates.find((t) => t.id === selectedTplId) || offerTemplates.find((t) => t.is_default) || offerTemplates[0] || null;

  useEffect(() => {
    if (!offerTemplates.length || selectedTplId) return;
    const def = offerTemplates.find((t) => t.is_default) || offerTemplates[0];
    if (def) {
      setSelectedTplId(def.id);
      if (Array.isArray(def.salary_breakup_pcts) && def.salary_breakup_pcts.length) {
        setPcts(def.salary_breakup_pcts.map((r: any) => ({ component: r.component, pct: Number(r.pct) })));
      }
      if (def.default_ctc_annual) setCtcAnnual(Number(def.default_ctc_annual));
      if (def.default_probation_months != null) setProbationMonths(Number(def.default_probation_months));
      if (def.default_notice_period_days != null) setNoticePeriodDays(Number(def.default_notice_period_days));
      if (def.signatory_name) setSignatoryName(def.signatory_name);
    }
  }, [offerTemplates, selectedTplId]);

  useEffect(() => {
    const urls = files.map((f) => ({ name: f.name, type: f.type, url: URL.createObjectURL(f) }));
    setFilePreviews(urls);
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u.url));
    };
  }, [files]);

  const historyQ = useQuery({
    queryKey: ['app-emails', application?.id],
    queryFn: () => api.get(`/applications/${application!.id}/emails`),
    enabled: !!application?.id,
  });

  const stageCode = application?.current_stage_code || application?.stage || '';

  const applyTemplate = (tpl: typeof template, app: TargetApplication | null) => {
    const name = app?.candidate_name || 'Candidate';
    const role = app?.job_title || 'the position';
    if (tpl === 'offer_pack') {
      setSubject(`Offer of Employment — ${role} at ${companyName}`);
      setBody(
        `Dear ${name},\n\nCongratulations! We are delighted to extend a formal offer for the position of ${role} at ${companyName}.\n\nPlease find attached:\n• Formal Offer Letter\n• Annexure A — Employment Terms & Conditions\n• Annexure B — Detailed Annual & Monthly Salary Breakup\n\nKindly review the enclosed documents and confirm your acceptance at your earliest convenience. We look forward to welcoming you to the team!\n\nWarm regards,\n${signatoryName}\n${companyName}`
      );
      setIncludeOfferLetter(true);
      setIncludeAnnexure(true);
      setIncludeSalaryBreakup(true);
    } else if (tpl === 'interview') {
      setSubject(`Interview Invitation — ${role} at ${companyName}`);
      setBody(
        `Dear ${name},\n\nThank you for your interest in ${role} at ${companyName}. We would like to invite you to the next interview round.\n\nPlease reply with your preferred availability so we can send your calendar invite and meeting link.\n\nBest regards,\n${signatoryName}\n${companyName}`
      );
      setIncludeOfferLetter(false);
      setIncludeAnnexure(false);
      setIncludeSalaryBreakup(false);
    } else if (tpl === 'assessment') {
      setSubject(`Assessment Link & Next Steps — ${role}`);
      setBody(
        `Dear ${name},\n\nYour application for ${role} has progressed to the Assessment stage. Please complete your evaluation within the next 48 hours.\n\nReach out if you need any accommodations or technical assistance.\n\nRegards,\n${companyName}`
      );
      setIncludeOfferLetter(false);
      setIncludeAnnexure(false);
      setIncludeSalaryBreakup(false);
    } else if (tpl === 'rejection') {
      setSubject(`Update on your application for ${role}`);
      setBody(
        `Dear ${name},\n\nThank you for taking the time to speak with our team regarding ${role} at ${companyName}. While we were impressed with your background, we have decided to move forward with other candidates whose experience more closely aligns with our current needs.\n\nWe will keep your profile in mind for future opportunities and wish you the very best.\n\nKind regards,\n${companyName}`
      );
      setIncludeOfferLetter(false);
      setIncludeAnnexure(false);
      setIncludeSalaryBreakup(false);
    } else if (tpl === 'status_update') {
      const stageLbl = stageCode ? formatLabel(stageCode) : 'Under Review';
      setSubject(`Application Status Update: ${stageLbl} — ${role}`);
      setBody(
        `Dear ${name},\n\nWe wanted to let you know that your application for ${role} at ${companyName} has been updated to "${stageLbl}".\n\nWe will share the next steps shortly.\n\nBest regards,\n${signatoryName}\n${companyName}`
      );
      setIncludeOfferLetter(false);
      setIncludeAnnexure(false);
      setIncludeSalaryBreakup(false);
    }
  };

  useEffect(() => {
    if (!application) return;
    setTab('compose');
    setFiles([]);
    const st = application.current_stage_code || application.stage || '';
    const defaultTpl: typeof template =
      st === 'offer_released' || st === 'hired'
        ? 'offer_pack'
        : st.includes('interview')
        ? 'interview'
        : st === 'assessment'
        ? 'assessment'
        : st === 'rejected'
        ? 'rejection'
        : 'status_update';
    setTemplate(defaultTpl);
    applyTemplate(defaultTpl, application);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [application?.id]);

  const breakup: BreakupRow[] = useMemo(
    () => pcts.map((p) => ({ component: p.component, pct: p.pct, annual: (Number(ctcAnnual || 0) * p.pct) / 100 })),
    [pcts, ctcAnnual]
  );
  const totalPct = pcts.reduce((s, p) => s + Number(p.pct || 0), 0);
  const totalAnnual = breakup.reduce((s, b) => s + b.annual, 0);

  const sendMut = useMutation({
    mutationFn: async () => {
      const token = localStorage.getItem('hs_access_token');
      const fd = new FormData();
      fd.append('subject', subject.trim());
      fd.append('body', body.trim());
      fd.append('template', template);
      fd.append('include_offer_letter', String(includeOfferLetter));
      fd.append('include_annexure', String(includeAnnexure));
      fd.append('include_salary_breakup', String(includeSalaryBreakup));
      fd.append(
        'offer_payload_json',
        JSON.stringify({
          template_id: activeOfferTpl?.id || null,
          template_name: activeOfferTpl?.name || null,
          template_pages_count: activeOfferTpl?.pages?.length || 0,
          hr_signatory_name: activeOfferTpl?.hr_signatory_name || signatoryName,
          hr_signatory_title: activeOfferTpl?.hr_signatory_title || 'HR Head',
          hr_signature_data_url: activeOfferTpl?.hr_signature_data_url || null,
          owner_signatory_name: activeOfferTpl?.owner_signatory_name || 'Company Owner',
          owner_signatory_title: activeOfferTpl?.owner_signatory_title || 'Managing Director',
          owner_signature_data_url: activeOfferTpl?.owner_signature_data_url || null,
          ctc_annual: Number(ctcAnnual || 0),
          joining_date: joiningDate,
          work_location: workLocation,
          probation_months: Number(probationMonths || 0),
          notice_period_days: Number(noticePeriodDays || 0),
          signatory_name: signatoryName,
          annexure_terms: annexureTerms,
          breakup,
          watermarked: false,
          document_mode: 'original_clean',
        })
      );
      files.forEach((f) => fd.append('files', f));

      const res = await fetch(`${API_BASE}/applications/${application!.id}/send-email`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || json?.message || 'Failed to send email');
      return json;
    },
    onSuccess: (r) => {
      toast(r.message || 'Email & document pack sent!', r.data?.smtp_configured ? 'success' : 'info');
      qc.invalidateQueries({ queryKey: ['app-emails', application?.id] });
      setFiles([]);
      setTab('history');
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const openDocumentWindow = (watermarked: boolean, override?: { body?: string; offer?: any; docs?: string[] }) => {
    if (!application) return;
    const activeBody = override?.body ?? body;
    const o = override?.offer;
    const activeCtc = o?.ctc_annual ?? ctcAnnual;
    const activeJoining = o?.joining_date ?? joiningDate;
    const activeLoc = o?.work_location ?? workLocation;
    const activeProb = o?.probation_months ?? probationMonths;
    const activeNotice = o?.notice_period_days ?? noticePeriodDays;
    const activeSig = o?.signatory_name ?? signatoryName;
    const activeTerms = o?.annexure_terms ?? annexureTerms;
    const activeBreakup: BreakupRow[] = Array.isArray(o?.breakup) ? o.breakup : breakup;
    const activeTotalPct = activeBreakup.reduce((s, b) => s + Number(b.pct || 0), 0);
    const activeTotalAnnual = activeBreakup.reduce((s, b) => s + Number(b.annual || 0), 0);
    const showOffer = override?.docs ? override.docs.includes('Offer Letter') : includeOfferLetter;
    const showAnnex = override?.docs ? override.docs.some((d) => d.includes('Annexure A')) : includeAnnexure;
    const showSal = override?.docs ? override.docs.some((d) => d.includes('Salary Breakup')) : includeSalaryBreakup;

    const wmText = `DRAFT · PREVIEW ONLY — ${companyName.toUpperCase()}`;
    const wmOverlay = watermarked
      ? `<div class="wm-layer" aria-hidden="true">${Array.from({ length: 18 }).map(() => `<span>${wmText.replace(/</g, '&lt;')}</span>`).join('')}</div>`
      : '';
    const wmBanner = watermarked
      ? `<div class="wm-banner">PREVIEW COPY (WATERMARKED) — Original clean, un-watermarked document is transmitted on Send.</div>`
      : '';

    const rowsHtml = activeBreakup
      .map(
        (b) =>
          `<tr><td>${b.component}</td><td style="text-align:right">${b.pct}%</td><td style="text-align:right">${formatINR(b.annual / 12)}</td><td style="text-align:right">${formatINR(b.annual)}</td></tr>`
      )
      .join('');
    const html = `<!doctype html><html><head><title>${watermarked ? '[PREVIEW] ' : ''}Offer Pack — ${application.candidate_name}</title>
    <style>body{font-family:Inter,Arial,sans-serif;color:#0f172a;padding:36px;max-width:820px;margin:auto;line-height:1.55;position:relative;overflow-x:hidden}
    .page-content{position:relative;z-index:2}
    .wm-layer{position:fixed;inset:0;pointer-events:none;z-index:1;display:grid;grid-template-columns:repeat(2,1fr);gap:84px 40px;align-content:center;justify-items:center;transform:rotate(-28deg) scale(1.25);opacity:0.095}
    .wm-layer span{font-size:20px;font-weight:900;letter-spacing:0.14em;color:#0f172a;white-space:nowrap}
    .wm-banner{background:#fef3c7;border:1px solid #f59e0b;color:#92400e;font-size:12px;font-weight:700;padding:8px 12px;border-radius:8px;margin-bottom:16px;text-align:center}
    h1{margin:0;color:#0f172a}h2{margin-top:28px;border-bottom:2px solid #e2e8f0;padding-bottom:6px;font-size:16px}
    .meta{display:grid;grid-template-columns:1fr 1fr;gap:8px;background:#f8fafc;border:1px solid #e2e8f0;padding:14px;border-radius:10px;margin:16px 0;font-size:13px}
    table{width:100%;border-collapse:collapse;margin-top:10px;font-size:13px}
    th,td{border:1px solid #cbd5e1;padding:8px 10px}th{background:#f1f5f9;text-align:left}
    .tot{font-weight:800;background:#ecfdf5}pre{white-space:pre-wrap;font-family:inherit;font-size:13px}
    @media print{.noprint{display:none}.wm-layer{opacity:0.08}}</style></head><body>
    ${wmOverlay}
    <div class="page-content">
    ${wmBanner}
    <div style="display:flex;justify-content:space-between;align-items:center">
      <div><h1>${companyName}</h1><div style="color:#475569;font-size:12px">${watermarked ? 'Watermarked Draft Preview' : 'Official Original Document Pack'}</div></div>
      <button class="noprint" onclick="window.print()" style="padding:8px 14px;font-weight:700;cursor:pointer">${watermarked ? 'Print Preview' : 'Print / Save Original PDF'}</button>
    </div>
    <div class="meta">
      <div><strong>Candidate:</strong> ${application.candidate_name}</div>
      <div><strong>Role:</strong> ${application.job_title}</div>
      <div><strong>Email:</strong> ${application.candidate_email || '—'}</div>
      <div><strong>Annual CTC:</strong> ${formatINR(activeCtc)}</div>
      <div><strong>Joining Date:</strong> ${activeJoining}</div>
      <div><strong>Location:</strong> ${activeLoc}</div>
      <div><strong>Probation:</strong> ${activeProb} month(s)</div>
      <div><strong>Notice Period:</strong> ${activeNotice} days</div>
    </div>
    ${showOffer ? `<h2>Formal Offer Letter</h2><pre>${activeBody.replace(/</g, '&lt;')}</pre>` : ''}
    ${showAnnex ? `<h2>Annexure A — Terms &amp; Conditions</h2><pre>${activeTerms.replace(/</g, '&lt;')}</pre>` : ''}
    ${showSal ? `<h2>Annexure B — Salary Breakup (INR)</h2>
      <table><thead><tr><th>Component</th><th style="text-align:right">% of CTC</th><th style="text-align:right">Monthly</th><th style="text-align:right">Annual</th></tr></thead>
      <tbody>${rowsHtml}<tr class="tot"><td>Total Cost to Company (CTC)</td><td style="text-align:right">${activeTotalPct}%</td><td style="text-align:right">${formatINR(activeTotalAnnual / 12)}</td><td style="text-align:right">${formatINR(activeTotalAnnual)}</td></tr></tbody></table>` : ''}
    <div style="margin-top:40px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px;font-size:12.5px">
      <div>
        <strong>HR Signatory</strong>
        <div style="height:54px;display:flex;align-items:center;margin:6px 0">${(o?.hr_signature_data_url ?? activeOfferTpl?.hr_signature_data_url) ? `<img src="${o?.hr_signature_data_url ?? activeOfferTpl?.hr_signature_data_url}" style="max-height:50px;max-width:160px;object-fit:contain" />` : `<span style="color:#94a3b8">____________________</span>`}</div>
        <strong>${o?.hr_signatory_name ?? activeOfferTpl?.hr_signatory_name ?? activeSig}</strong><br/>
        <span style="color:#475569;font-size:11px">${o?.hr_signatory_title ?? activeOfferTpl?.hr_signatory_title ?? 'HR Head'}</span>
      </div>
      <div>
        <strong>Company Owner</strong>
        <div style="height:54px;display:flex;align-items:center;margin:6px 0">${(o?.owner_signature_data_url ?? activeOfferTpl?.owner_signature_data_url) ? `<img src="${o?.owner_signature_data_url ?? activeOfferTpl?.owner_signature_data_url}" style="max-height:50px;max-width:160px;object-fit:contain" />` : `<span style="color:#94a3b8">____________________</span>`}</div>
        <strong>${o?.owner_signatory_name ?? activeOfferTpl?.owner_signatory_name ?? 'Managing Director'}</strong><br/>
        <span style="color:#475569;font-size:11px">${o?.owner_signatory_title ?? activeOfferTpl?.owner_signatory_title ?? 'Company Owner'}</span>
      </div>
      <div>
        <strong>Candidate Acceptance</strong>
        <div style="height:54px;display:flex;align-items:flex-end;margin:6px 0"><span style="color:#94a3b8">____________________</span></div>
        <strong>${application.candidate_name}</strong><br/>
        <span style="color:#475569;font-size:11px">Date: _______________</span>
      </div>
    </div>
    </div>
    </body></html>`;
    const w = window.open('', '_blank');
    if (w) {
      w.document.write(html);
      w.document.close();
    } else {
      toast('Please allow popups to preview & print the document pack.', 'info');
    }
  };

  if (!application) return null;

  const smtpConfigured = !!historyQ.data?.data?.smtp_configured;
  const history: any[] = historyQ.data?.data?.history || [];
  const showOfferBuilder = includeOfferLetter || includeAnnexure || includeSalaryBreakup;

  return (
    <div
      className="fixed inset-0 z-[96] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] rounded-2xl border shadow-2xl overflow-hidden flex flex-col"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b flex items-center justify-between gap-3" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center hs-btn-accent shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold truncate">Email &amp; Document Pack — {application.candidate_name}</h2>
              <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>
                {application.job_title} · To: <span className="font-mono-num">{application.candidate_email || 'candidate on file'}</span>
                {stageCode && <> · Stage: <strong>{formatLabel(stageCode)}</strong></>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex p-0.5 rounded-lg border text-[11px] font-bold" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-solid)' }}>
              <button
                type="button"
                onClick={() => setTab('compose')}
                className="px-2.5 py-1 rounded-md"
                style={tab === 'compose' ? { backgroundColor: 'var(--hs-saffron)', color: '#fff' } : { color: 'var(--hs-muted)' }}
              >
                Compose
              </button>
              <button
                type="button"
                onClick={() => setTab('preview')}
                className="px-2.5 py-1 rounded-md inline-flex items-center gap-1"
                style={tab === 'preview' ? { backgroundColor: 'var(--hs-saffron)', color: '#fff' } : { color: 'var(--hs-muted)' }}
              >
                <Printer className="w-3 h-3" /> Preview
              </button>
              <button
                type="button"
                onClick={() => setTab('history')}
                className="px-2.5 py-1 rounded-md inline-flex items-center gap-1"
                style={tab === 'history' ? { backgroundColor: 'var(--hs-saffron)', color: '#fff' } : { color: 'var(--hs-muted)' }}
              >
                <History className="w-3 h-3" /> Sent ({history.length})
              </button>
            </div>
            <button type="button" onClick={onClose} className="w-8 h-8 rounded-full border flex items-center justify-center hover:opacity-80" style={{ borderColor: 'var(--hs-border)' }}>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {!smtpConfigured && (
            <div className="p-3 rounded-xl border flex items-start gap-2.5 text-[11.5px]" style={{ backgroundColor: 'rgba(245,158,11,0.10)', borderColor: 'rgba(245,158,11,0.35)' }}>
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>SMTP Not Configured:</strong> Sending delivers the complete document pack as a tracked in-app notification &amp; audit record (and lets you print/save PDF immediately). Set <code>SMTP_HOST</code> in <code>.env</code> for live external email dispatch.
              </div>
            </div>
          )}

          {tab === 'compose' ? (
            <>
              {/* Template selector */}
              <div className="grid sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
                  <Select
                    label="Email Template"
                    value={template}
                    onChange={(e) => {
                      const next = e.target.value as typeof template;
                      setTemplate(next);
                      applyTemplate(next, application);
                    }}
                    options={[
                      { value: 'offer_pack', label: 'Offer Pack (Letter + Annexure + Salary Breakup)' },
                      { value: 'status_update', label: 'Stage / Status Update' },
                      { value: 'interview', label: 'Interview Invitation' },
                      { value: 'assessment', label: 'Assessment Notice' },
                      { value: 'rejection', label: 'Respectful Rejection' },
                      { value: 'custom', label: 'Custom Email' },
                    ]}
                  />
                </div>
                <div className="sm:col-span-7">
                  <Input label="Subject *" value={subject} onChange={(e) => setSubject(e.target.value)} />
                </div>
              </div>

              <Textarea label="Message Body *" rows={5} value={body} onChange={(e) => setBody(e.target.value)} />

              {/* Generated Documents Toggles */}
              <div className="p-3.5 rounded-2xl border space-y-3" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <strong className="flex items-center gap-1.5 text-xs">
                    <FileText className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} />
                    Include Generated Document Pack
                  </strong>
                  {showOfferBuilder && (
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" onClick={() => setTab('preview')}>
                        <Printer className="w-3.5 h-3.5" /> Watermarked Preview
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => openDocumentWindow(true)}>
                        Open Draft PDF
                      </Button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-4 flex-wrap font-semibold">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={includeOfferLetter} onChange={(e) => setIncludeOfferLetter(e.target.checked)} />
                    Offer Letter
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={includeAnnexure} onChange={(e) => setIncludeAnnexure(e.target.checked)} />
                    Annexure A (Terms &amp; Conditions)
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={includeSalaryBreakup} onChange={(e) => setIncludeSalaryBreakup(e.target.checked)} />
                    Annexure B (Salary Breakup)
                  </label>
                </div>

                {showOfferBuilder && (
                  <div className="space-y-4 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                    {offerTemplates.length > 0 && (
                      <div className="grid sm:grid-cols-12 gap-3 items-end p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
                        <div className="sm:col-span-8">
                          <Select
                            label="Company Offer Letter Template (10-Page MNC Pack)"
                            value={selectedTplId}
                            onChange={(e) => {
                              const id = e.target.value;
                              setSelectedTplId(id);
                              const chosen = offerTemplates.find((t) => t.id === id);
                              if (chosen) {
                                if (Array.isArray(chosen.salary_breakup_pcts) && chosen.salary_breakup_pcts.length) {
                                  setPcts(chosen.salary_breakup_pcts.map((r: any) => ({ component: r.component, pct: Number(r.pct) })));
                                }
                                if (chosen.default_ctc_annual) setCtcAnnual(Number(chosen.default_ctc_annual));
                                if (chosen.default_probation_months != null) setProbationMonths(Number(chosen.default_probation_months));
                                if (chosen.default_notice_period_days != null) setNoticePeriodDays(Number(chosen.default_notice_period_days));
                                if (chosen.signatory_name) setSignatoryName(chosen.signatory_name);
                                const annexA = (chosen.pages || []).find((p: any) => p.section_code === 'ANNEXURE_A');
                                if (annexA?.content) setAnnexureTerms(annexA.content);
                              }
                            }}
                            options={offerTemplates.map((t) => ({
                              value: t.id,
                              label: `${t.name} (${(t.pages || []).length} pages)${t.is_default ? ' · Default' : ''}`,
                            }))}
                          />
                        </div>
                        <div className="sm:col-span-4 text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                          <Badge tone="jade">{activeOfferTpl?.pages?.length || 10} Pages Linked</Badge>
                          <div className="mt-1">Manage pages in <strong>Offer Templates</strong>.</div>
                        </div>
                      </div>
                    )}
                    <div className="grid sm:grid-cols-3 gap-3">
                      <Input label="Annual CTC (INR)" type="number" value={ctcAnnual} onChange={(e) => setCtcAnnual(Number(e.target.value))} />
                      <Input label="Joining Date" type="date" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} />
                      <Input label="Work Location" value={workLocation} onChange={(e) => setWorkLocation(e.target.value)} />
                      <Input label="Probation (Months)" type="number" value={probationMonths} onChange={(e) => setProbationMonths(Number(e.target.value))} />
                      <Input label="Notice Period (Days)" type="number" value={noticePeriodDays} onChange={(e) => setNoticePeriodDays(Number(e.target.value))} />
                      <Input label="Authorized Signatory" value={signatoryName} onChange={(e) => setSignatoryName(e.target.value)} />
                    </div>

                    {includeSalaryBreakup && (
                      <div className="rounded-xl border overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
                        <div className="px-3.5 py-2 border-b flex items-center justify-between text-[11px] font-extrabold" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                          <span>Salary Breakup (INR)</span>
                          <Badge tone={totalPct === 100 ? 'jade' : 'rose'}>Total: {totalPct}%</Badge>
                        </div>
                        <table className="w-full text-[11.5px]">
                          <thead>
                            <tr className="text-left border-b" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                              <th className="px-3 py-1.5">Component</th>
                              <th className="px-3 py-1.5 w-20 text-right">% CTC</th>
                              <th className="px-3 py-1.5 text-right">Monthly</th>
                              <th className="px-3 py-1.5 text-right">Annual</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                            {pcts.map((p, idx) => (
                              <tr key={p.component}>
                                <td className="px-3 py-1.5 font-semibold">{p.component}</td>
                                <td className="px-3 py-1.5 text-right">
                                  <input
                                    type="number"
                                    value={p.pct}
                                    onChange={(e) => {
                                      const val = Number(e.target.value);
                                      setPcts((prev) => prev.map((row, i) => (i === idx ? { ...row, pct: val } : row)));
                                    }}
                                    className="w-16 text-right font-mono-num px-1.5 py-0.5 rounded border"
                                    style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}
                                  />
                                </td>
                                <td className="px-3 py-1.5 text-right font-mono-num">{formatINR(breakup[idx].annual / 12)}</td>
                                <td className="px-3 py-1.5 text-right font-mono-num font-bold">{formatINR(breakup[idx].annual)}</td>
                              </tr>
                            ))}
                            <tr className="font-extrabold" style={{ backgroundColor: 'var(--hs-jade-soft)' }}>
                              <td className="px-3 py-2">Total Annual CTC</td>
                              <td className="px-3 py-2 text-right font-mono-num">{totalPct}%</td>
                              <td className="px-3 py-2 text-right font-mono-num">{formatINR(totalAnnual / 12)}</td>
                              <td className="px-3 py-2 text-right font-mono-num">{formatINR(totalAnnual)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}

                    {includeAnnexure && (
                      <Textarea
                        label="Annexure A — Terms & Conditions"
                        rows={4}
                        value={annexureTerms}
                        onChange={(e) => setAnnexureTerms(e.target.value)}
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Additional Custom File Attachments */}
              <div className="space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <strong className="flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5" /> Additional File Attachments (PDF, DOCX, Images)
                  </strong>
                  <label className="cursor-pointer px-3 py-1.5 rounded-lg border text-[11px] font-bold hover:opacity-80" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                    + Attach Files
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt"
                      className="hidden"
                      onChange={(e) => {
                        const picked = Array.from(e.target.files || []);
                        if (picked.length) setFiles((prev) => [...prev, ...picked]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                {files.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {files.map((f, idx) => (
                      <span key={`${f.name}-${idx}`} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px]" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                        <Paperclip className="w-3 h-3" />
                        <span className="font-semibold truncate max-w-[180px]">{f.name}</span>
                        <span className="font-mono-num opacity-60">{Math.max(1, Math.round(f.size / 1024))} KB</span>
                        <button type="button" onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-500 hover:opacity-80">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : tab === 'preview' ? (
            /* WATERMARKED DRAFT PREVIEW TAB (originals are untouched and sent clean) */
            <div className="space-y-4">
              <div
                className="p-3 rounded-xl border flex items-center justify-between gap-3 flex-wrap text-[11.5px]"
                style={{ backgroundColor: 'rgba(245,158,11,0.12)', borderColor: 'rgba(245,158,11,0.4)' }}
              >
                <span>
                  <strong>Watermarked Draft Preview:</strong> Watermark appears <em>only</em> in preview. Clicking <strong>Send Email &amp; Documents</strong> transmits the <strong>clean, original, un-watermarked</strong> document pack and original uploaded files.
                </span>
                <Button size="sm" variant="outline" onClick={() => openDocumentWindow(true)}>
                  <Printer className="w-3.5 h-3.5" /> Print Watermarked Draft
                </Button>
              </div>

              <div
                className="relative rounded-2xl border p-6 overflow-hidden shadow-inner space-y-5 select-none"
                style={{ backgroundColor: '#FFFFFF', borderColor: '#cbd5e1', color: '#0f172a' }}
              >
                {/* Repeating diagonal watermark layer */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 grid grid-cols-2 gap-y-20 gap-x-10 place-items-center -rotate-[26deg] scale-125 opacity-[0.09] z-10"
                >
                  {Array.from({ length: 12 }).map((_, idx) => (
                    <span key={idx} className="text-lg font-black tracking-[0.16em] text-slate-900 whitespace-nowrap uppercase">
                      DRAFT · PREVIEW ONLY
                    </span>
                  ))}
                </div>

                {/* Actual Document Preview Content */}
                <div className="relative z-0 space-y-4">
                  <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                    <div>
                      <div className="text-xl font-extrabold text-slate-900">{companyName}</div>
                      <div className="text-[11px] text-slate-500">Draft Offer &amp; Recruitment Document Pack · Subject: <strong>{subject}</strong></div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300">
                      PREVIEW · WATERMARKED
                    </span>
                  </div>

                  {showOfferBuilder && (
                    <div className="grid sm:grid-cols-4 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px]">
                      <div><span className="text-slate-500 block">Candidate</span><strong>{application.candidate_name}</strong></div>
                      <div><span className="text-slate-500 block">Role</span><strong>{application.job_title}</strong></div>
                      <div><span className="text-slate-500 block">Annual CTC</span><strong className="font-mono-num">{formatINR(ctcAnnual)}</strong></div>
                      <div><span className="text-slate-500 block">Joining Date</span><strong className="font-mono-num">{joiningDate}</strong></div>
                    </div>
                  )}

                  {includeOfferLetter && (
                    <div className="space-y-1.5">
                      <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1">Offer Letter</h4>
                      <div className="whitespace-pre-line text-[12px] leading-relaxed text-slate-800">{body}</div>
                    </div>
                  )}

                  {!includeOfferLetter && (
                    <div className="space-y-1.5">
                      <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1">Email Message</h4>
                      <div className="whitespace-pre-line text-[12px] leading-relaxed text-slate-800">{body}</div>
                    </div>
                  )}

                  {includeAnnexure && (
                    <div className="space-y-1.5">
                      <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1">Annexure A — Terms &amp; Conditions</h4>
                      <div className="whitespace-pre-line text-[11.5px] leading-relaxed text-slate-700">{annexureTerms}</div>
                    </div>
                  )}

                  {includeSalaryBreakup && (
                    <div className="space-y-1.5">
                      <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1">Annexure B — Detailed Salary Breakup (INR)</h4>
                      <table className="w-full text-[11.5px] border-collapse border border-slate-300">
                        <thead>
                          <tr className="bg-slate-100 text-slate-700">
                            <th className="border border-slate-300 px-3 py-1.5 text-left">Component</th>
                            <th className="border border-slate-300 px-3 py-1.5 text-right">% CTC</th>
                            <th className="border border-slate-300 px-3 py-1.5 text-right">Monthly</th>
                            <th className="border border-slate-300 px-3 py-1.5 text-right">Annual</th>
                          </tr>
                        </thead>
                        <tbody>
                          {breakup.map((b) => (
                            <tr key={b.component}>
                              <td className="border border-slate-300 px-3 py-1.5 font-medium">{b.component}</td>
                              <td className="border border-slate-300 px-3 py-1.5 text-right font-mono-num">{b.pct}%</td>
                              <td className="border border-slate-300 px-3 py-1.5 text-right font-mono-num">{formatINR(b.annual / 12)}</td>
                              <td className="border border-slate-300 px-3 py-1.5 text-right font-mono-num font-bold">{formatINR(b.annual)}</td>
                            </tr>
                          ))}
                          <tr className="bg-emerald-50 font-extrabold">
                            <td className="border border-slate-300 px-3 py-2">Total Cost to Company (CTC)</td>
                            <td className="border border-slate-300 px-3 py-2 text-right font-mono-num">{totalPct}%</td>
                            <td className="border border-slate-300 px-3 py-2 text-right font-mono-num">{formatINR(totalAnnual / 12)}</td>
                            <td className="border border-slate-300 px-3 py-2 text-right font-mono-num">{formatINR(totalAnnual)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}

                  {showOfferBuilder && (
                    <div className="pt-4 border-t border-slate-200 grid sm:grid-cols-3 gap-4 text-[11px]">
                      <div>
                        <div className="font-bold text-slate-700">HR Signatory</div>
                        <div className="h-12 flex items-center my-1">
                          {activeOfferTpl?.hr_signature_data_url ? (
                            <img src={activeOfferTpl.hr_signature_data_url} alt="HR Signature" className="max-h-11 max-w-full object-contain" />
                          ) : (
                            <span className="text-slate-400">__________________</span>
                          )}
                        </div>
                        <div className="font-bold">{activeOfferTpl?.hr_signatory_name || signatoryName}</div>
                        <div className="text-slate-500">{activeOfferTpl?.hr_signatory_title || 'HR Head'}</div>
                      </div>
                      <div>
                        <div className="font-bold text-slate-700">Company Owner</div>
                        <div className="h-12 flex items-center my-1">
                          {activeOfferTpl?.owner_signature_data_url ? (
                            <img src={activeOfferTpl.owner_signature_data_url} alt="Owner Signature" className="max-h-11 max-w-full object-contain" />
                          ) : (
                            <span className="text-slate-400">__________________</span>
                          )}
                        </div>
                        <div className="font-bold">{activeOfferTpl?.owner_signatory_name || 'Managing Director'}</div>
                        <div className="text-slate-500">{activeOfferTpl?.owner_signatory_title || 'Company Owner'}</div>
                      </div>
                      <div>
                        <div className="font-bold text-slate-700">Candidate Acceptance</div>
                        <div className="h-12 flex items-end my-1"><span className="text-slate-400">__________________</span></div>
                        <div className="font-bold">{application.candidate_name}</div>
                        <div className="text-slate-500">Date: ___________</div>
                      </div>
                    </div>
                  )}

                  {filePreviews.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-700 border-b border-slate-200 pb-1">
                        Attached Original Files ({filePreviews.length}) — Shown With Preview Watermark Only
                      </h4>
                      <div className="grid sm:grid-cols-2 gap-3">
                        {filePreviews.map((fp, i) => (
                          <div key={i} className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50 relative">
                            <div className="px-3 py-1.5 border-b border-slate-200 text-[11px] font-bold flex items-center justify-between gap-2">
                              <span className="truncate">{fp.name}</span>
                              <span className="text-[9.5px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded shrink-0">Original on send</span>
                            </div>
                            {fp.type.startsWith('image/') ? (
                              <div className="relative h-44 bg-white flex items-center justify-center overflow-hidden">
                                <img src={fp.url} alt={fp.name} className="max-h-full max-w-full object-contain" />
                                <div className="pointer-events-none absolute inset-0 flex items-center justify-center -rotate-24">
                                  <span className="text-sm font-black tracking-widest text-slate-900/25 uppercase border-2 border-slate-900/20 px-3 py-1">PREVIEW ONLY</span>
                                </div>
                              </div>
                            ) : fp.type === 'application/pdf' ? (
                              <div className="relative h-44 bg-white">
                                <iframe src={fp.url} title={fp.name} className="w-full h-full border-0" />
                                <div className="pointer-events-none absolute inset-0 flex items-center justify-center -rotate-24">
                                  <span className="text-sm font-black tracking-widest text-slate-900/25 uppercase bg-white/40 border-2 border-slate-900/25 px-3 py-1">PREVIEW ONLY</span>
                                </div>
                              </div>
                            ) : (
                              <div className="p-4 text-[11px] text-slate-600 flex items-center gap-2">
                                <Paperclip className="w-4 h-4 shrink-0" />
                                <span>Original file will be sent unmodified ({fp.name}).</span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Sent Email History */
            <div className="space-y-3">
              {history.length === 0 ? (
                <div className="py-12 text-center" style={{ color: 'var(--hs-muted)' }}>No emails or document packs sent to this candidate yet.</div>
              ) : (
                history.map((h: any) => (
                  <div key={h.id} className="p-4 rounded-xl border space-y-2" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div>
                        <div className="font-extrabold text-sm">{h.subject}</div>
                        <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                          {new Date(h.sent_at).toLocaleString('en-IN')} · By {h.sent_by_name} · To {h.to_email}
                        </div>
                      </div>
                      <Badge tone={h.smtp_configured ? 'jade' : 'saffron'}>
                        <CheckCircle2 className="w-3 h-3" /> {h.smtp_configured ? 'SMTP Sent' : 'In-App Logged'}
                      </Badge>
                    </div>
                    <p className="text-[11.5px] whitespace-pre-line">{h.body}</p>
                    {((h.generated_docs || []).length > 0 || (h.attachments || []).length > 0) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {(h.generated_docs || []).map((doc: string) => (
                          <Badge key={doc} tone="indigo"><FileText className="w-3 h-3" /> {doc}</Badge>
                        ))}
                        {(h.attachments || []).map((att: any) => (
                          <a key={att.stored_name} href={att.url} target="_blank" rel="noreferrer" title="Download clean original file">
                            <Badge tone="jade"><Paperclip className="w-3 h-3" /> {att.filename} (Original)</Badge>
                          </a>
                        ))}
                        {(h.generated_docs || []).length > 0 && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openDocumentWindow(false, { body: h.body, offer: h.offer_data, docs: h.generated_docs })}
                          >
                            <Printer className="w-3 h-3" /> Print Clean Original
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {(tab === 'compose' || tab === 'preview') && (
          <div className="px-5 py-3.5 border-t flex items-center justify-between gap-3 flex-wrap" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
            <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
              {tab === 'preview' ? (
                <strong style={{ color: 'var(--hs-jade)' }}>Clean un-watermarked originals will be sent</strong>
              ) : (
                [
                  includeOfferLetter && 'Offer Letter',
                  includeAnnexure && 'Annexure A',
                  includeSalaryBreakup && 'Salary Breakup',
                  files.length > 0 && `${files.length} original file(s)`,
                ].filter(Boolean).join(' · ') || 'Text email only'
              )}
            </div>
            <div className="flex items-center gap-2">
              {tab === 'compose' ? (
                <Button size="sm" variant="outline" onClick={() => setTab('preview')}>
                  <Printer className="w-3.5 h-3.5" /> Preview (Watermarked)
                </Button>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setTab('compose')}>
                  Back to Edit
                </Button>
              )}
              <Button
                size="sm"
                variant="saffron"
                loading={sendMut.isPending}
                onClick={() => (subject.trim() && body.trim() ? sendMut.mutate() : toast('Subject and body are required', 'info'))}
              >
                <Send className="w-3.5 h-3.5" /> Send Originals
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
