import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle, CheckCircle2, Clock, Eye, FileCheck2, FileLock2, Mail, Play, Plus, RefreshCw,
  Save, ShieldAlert, ShieldCheck, Unlock, UserCheck, X,
} from 'lucide-react';
import { api, API_BASE, Badge, Button, Card, getAccessToken, OfferPackViewerModal, SkeletonCard, useAuth, useToast } from '@hiresphere/shared-ui';
import { ManualOnboardDrawer } from '../components/ManualOnboardDrawer';

type LTab = 'pipeline' | 'docs' | 'bgv' | 'config';

const formatDate = (s?: string | null) => {
  if (!s) return '—';
  try {
    return new Date(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return s.slice(0, 10);
  }
};

const toneForStage = (st: string): 'indigo' | 'saffron' | 'jade' | 'orchid' | 'rose' | 'neutral' => {
  if (['Offer Confirmed', 'Documents Approved', 'BGV Cleared', 'Forwarded to Background Verification'].includes(st)) return 'jade';
  if (['Rejected', 'Cancelled', 'BGV Discrepancy', 'Overdue'].includes(st)) return 'rose';
  if (['Offer Accepted', 'Offer Released', 'Selected', 'Due Soon', 'Resubmission Required'].includes(st)) return 'saffron';
  if (['Interview Scheduled', 'Interview Completed', 'Employer Document Verification', 'Verification in Progress'].includes(st)) return 'indigo';
  if (['Under Evaluation', 'Initial Report Received', 'Final Report Under Review'].includes(st)) return 'orchid';
  return 'neutral';
};

const BGV_VENDORS = [
  { name: 'AuthBridge Background Checks', officer: 'Rohan Kulkarni (BGV Lead)', email: 'ops@authbridge.example.in' },
  { name: 'First Advantage India', officer: 'Meera Nair (Account Manager)', email: 'india.bgv@fadv.example.in' },
  { name: 'SpringVerify Enterprise', officer: 'Karthik Reddy (Verification Lead)', email: 'verify@springverify.example.in' },
  { name: 'IDfy Trust & Compliance', officer: 'Ananya Sen (BGV Desk)', email: 'bgv@idfy.example.in' },
  { name: 'OnGrid Background Checks', officer: 'Siddharth Rao (Ops Officer)', email: 'support@ongrid.example.in' },
  { name: 'HireSphere Trust & BGV Partner', officer: 'Vikram Joshi (BGV Executive)', email: 'bgv@hiresphere.in' },
];

const BGV_CHECK_OPTS = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'verified', label: 'Verified / Clear' },
  { value: 'discrepancy', label: 'Discrepancy (Amber)' },
  { value: 'adverse', label: 'Adverse (Red)' },
  { value: 'unable_to_verify', label: 'Unable to Verify' },
];

export const LifecycleBgvPage: React.FC<{ mode?: 'onboarding' | 'bgv' | 'all'; initialManualOnboard?: boolean }> = ({ mode = 'all', initialManualOnboard = false }) => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const isBgvEditor = Boolean(user?.roles?.some((r: string) => r === 'bgv_executive' || r === 'master_super_admin'));
  const isBgvOnly = Boolean(user?.roles?.includes('bgv_executive')) && !Boolean(user?.roles?.some((r: string) => ['employer_owner', 'employer_admin', 'hr_manager', 'recruiter', 'hiring_manager', 'master_super_admin', 'platform_admin'].includes(r)));
  const [tab, setTab] = useState<LTab>(mode === 'bgv' ? 'bgv' : 'pipeline');
  const [bgvFilter, setBgvFilter] = useState<'all' | 'initial_due' | 'final_due' | 'overdue' | 'cleared'>('all');
  const [selectedBgvId, setSelectedBgvId] = useState<string>('');

  useEffect(() => {
    setTab(mode === 'bgv' ? 'bgv' : 'pipeline');
  }, [mode]);
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [manualOnboardOpen, setManualOnboardOpen] = useState(Boolean(initialManualOnboard));

  useEffect(() => {
    if (initialManualOnboard) setManualOnboardOpen(true);
  }, [initialManualOnboard]);

  // Modals / forms
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [offerForm, setOfferForm] = useState({
    template_id: '',
    designation: '',
    compensation_annual: 2400000,
    fixed_ctc_annual: '' as string | number,
    variable_pay_annual: '' as string | number,
    joining_bonus_annual: '' as string | number,
    currency: 'INR',
    joining_date: '',
    work_location: 'Bengaluru (Hybrid)',
    validity_date: '',
    probation_months: 3,
    notice_period_days: 60,
    benefits: '',
    employment_terms: '',
  });
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [showOfferPreview, setShowOfferPreview] = useState(false);
  const [showLetterModal, setShowLetterModal] = useState(false);
  const [showNewReqModal, setShowNewReqModal] = useState(false);
  const [newReqForm, setNewReqForm] = useState({ candidate_name: '', candidate_email: '', job_title: '', remarks: '' });
  const [initReportModal, setInitReportModal] = useState(false);
  const [initReport, setInitReport] = useState({
    preliminary_outcome: 'Green – Preliminary Clear',
    risk_rating: 'low',
    preliminary_findings: '',
    discrepancies: '',
    evidence_ref: '',
    agency_ref: '',
    verifier_name: '',
    expected_completion_date: '',
    remarks: '',
    completed_checks: ['IDENTITY'] as string[],
    pending_checks: [] as string[],
  });
  const [finReportModal, setFinReportModal] = useState(false);
  const [finReport, setFinReport] = useState({
    outcome: 'Green – Successfully Verified',
    risk_rating: 'low',
    joining_recommendation: 'cleared_to_join',
    completed_checks: ['IDENTITY', 'ADDRESS', 'EDUCATION', 'EMPLOYMENT'] as string[],
    findings_summary: '',
    discrepancies: '',
    evidence_ref: '',
    agency_name: '',
    agency_ref: '',
    completion_date: new Date().toISOString().slice(0, 10),
    verifier_name: '',
    remarks: '',
  });
  const [uploadingBgvType, setUploadingBgvType] = useState<'initial' | 'final' | null>(null);
  const [reportTargetReq, setReportTargetReq] = useState<any | null>(null);

  const uploadBgvReportFiles = async (rid: string, reportType: 'initial' | 'final', fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadingBgvType(reportType);
    try {
      const fd = new FormData();
      Array.from(fileList).forEach((f) => fd.append('files', f));
      const res = await api.post(`/employers/lifecycle/requests/${rid}/bgv/reports/${reportType}/upload`, fd);
      toast(res.message || `Uploaded ${fileList.length} report file(s)!`, 'success');
      if (res.data) setReportTargetReq(res.data);
      invalidate();
    } catch (e: any) {
      toast(e.message || 'Report upload failed (PDF/PNG/JPG/WEBP max 15 MB).', 'error');
    } finally {
      setUploadingBgvType(null);
    }
  };

  const openBgvReportFile = async (rid: string, fileId: string, fileName: string) => {
    try {
      const token = getAccessToken();
      const resp = await fetch(`${API_BASE}/employers/lifecycle/requests/${rid}/bgv/reports/files/${fileId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) throw new Error('Report file unavailable');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank');
      if (!win) {
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e: any) {
      toast(e.message || 'Could not open report file', 'error');
    }
  };
  const [docRemark, setDocRemark] = useState<Record<string, string>>({});
  const [cfgDraft, setCfgDraft] = useState<any>({});
  const [bgvAssignModal, setBgvAssignModal] = useState<{ open: boolean; mode: 'assign' | 'reassign'; req: any | null }>({ open: false, mode: 'assign', req: null });
  const [bgvForm, setBgvForm] = useState({
    assignee_type: 'vendor' as 'vendor' | 'internal',
    vendor_name: BGV_VENDORS[0].name,
    assigned_team: 'Internal HR & Compliance Team',
    responsible_officer: BGV_VENDORS[0].officer,
    assignee_email: BGV_VENDORS[0].email,
    priority: 'standard',
    verification_type: 'Comprehensive MNC Pre-Employment Package',
    selected_categories: ['IDENTITY', 'ADDRESS', 'EDUCATION', 'EMPLOYMENT', 'CRIMINAL', 'REFERENCE', 'CUSTOM'] as string[],
    instructions: '',
    reason: '',
    skip_doc_gate: false,
  });
  const [catDraft, setCatDraft] = useState<Record<string, { status: string; result_note: string }>>({});
  const [decisionNote, setDecisionNote] = useState<Record<string, string>>({});

  const q = useQuery({
    queryKey: ['emp-lifecycle-bgv'],
    queryFn: () => api.get('/employers/lifecycle'),
  });
  const tplQ = useQuery({
    queryKey: ['emp-offer-templates'],
    queryFn: () => api.get('/employers/offer-templates'),
  });
  const offerTemplates: any[] = tplQ.data?.data || [];

  const getSelectedOfferTemplate = (templateId?: string) =>
    offerTemplates.find((t) => String(t.id) === String(templateId ?? offerForm.template_id)) || offerTemplates[0] || null;

  const openSelectedTemplatePdf = (reqObj: any, selTpl: any) => {
    if (!reqObj) return;
    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const fmtINR = (n: number) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;
    const accent = selTpl?.accent_color || '#1E40AF';
    const totalInr = Number(offerForm.compensation_annual || 0);
    const fixedInr = offerForm.fixed_ctc_annual === '' ? Math.round(totalInr * 0.9) : Number(offerForm.fixed_ctc_annual);
    const varInr = offerForm.variable_pay_annual === '' ? Math.max(0, totalInr - fixedInr) : Number(offerForm.variable_pay_annual);
    const bonusInr = offerForm.joining_bonus_annual === '' ? 0 : Number(offerForm.joining_bonus_annual);
    const compName = user?.company?.name || 'Hiring Organization';
    const todayStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const refId = reqObj.recruitment_request_id;
    const designation = offerForm.designation || reqObj.job_title || '';
    const workLoc = offerForm.work_location || '';
    const joiningDt = offerForm.joining_date || '';
    const validityDt = offerForm.validity_date || '—';
    const benefitsTxt = offerForm.benefits || 'As per Company Policy';
    const empTerms = offerForm.employment_terms || 'Standard full-time employment subject to document verification and background verification clearance.';

    const replacements: Record<string, string> = {
      '{{today}}': todayStr,
      '{{ref_id}}': refId,
      '{{candidate_name}}': reqObj.candidate_name || '',
      '{{company_name}}': compName,
      '{{job_title}}': designation,
      '{{work_location}}': workLoc,
      '{{joining_date}}': joiningDt,
      '{{validity_date}}': validityDt,
      '{{ctc_annual}}': `${fmtINR(totalInr)} (${(totalInr / 100000).toFixed(2)} LPA)`,
      '{{fixed_ctc}}': `${fmtINR(fixedInr)} (${(fixedInr / 100000).toFixed(2)} LPA)`,
      '{{variable_pay}}': `${fmtINR(varInr)} (${(varInr / 100000).toFixed(2)} LPA)`,
      '{{joining_bonus}}': bonusInr > 0 ? `${fmtINR(bonusInr)} (${(bonusInr / 100000).toFixed(2)} LPA)` : 'Not Applicable',
      '{{probation_months}}': String(offerForm.probation_months ?? 6),
      '{{notice_period_days}}': String(offerForm.notice_period_days ?? 60),
      '{{benefits}}': benefitsTxt,
      '{{employment_terms}}': empTerms,
    };
    const renderTxt = (txt?: string) => {
      let out = String(txt ?? '');
      for (const [k, v] of Object.entries(replacements)) {
        out = out.split(k).join(v);
      }
      return out;
    };

    const rawPages: any[] = selTpl?.pages || [];
    const pages: { page_number: number; section_code: string; title: string; content: string }[] = rawPages.map((p: any, i: number) => ({
      page_number: p.page_number || i + 1,
      section_code: p.section_code || `SEC_${i + 1}`,
      title: renderTxt(p.title || `Page ${i + 1}`),
      content: renderTxt(p.content || ''),
    }));
    const secCodes = new Set(pages.map((p) => p.section_code));
    if (pages.length > 0 && !secCodes.has('ANNEXURE_C')) {
      pages.push({
        page_number: pages.length + 1,
        section_code: 'ANNEXURE_C',
        title: 'Annexure C — Benefits, Perks, Insurance & Allowances',
        content: renderTxt(
          'ANNEXURE C — TOTAL REWARDS, BENEFITS & PERKS SCHEDULE\n\n' +
          'In addition to your annual cash compensation of {{ctc_annual}}, {{company_name}} provides:\n\n' +
          '11.1 Agreed Offer-Specific Benefits & Perks\n{{benefits}}\n\n' +
          '11.2 Statutory & Core MNC Benefits\n' +
          '• Employees\' Provident Fund (EPF) & Gratuity as per statutory norms.\n' +
          '• Group Medical Insurance (Employee + Spouse + up to 2 dependent children).\n' +
          '• Group Term Life & Personal Accident Cover from Day 1.\n' +
          '• Annual Preventive Health Checkup & Employee Assistance Program (EAP).\n\n' +
          '11.3 Additional Employment Terms\n{{employment_terms}}'
        ),
      });
    }
    if (pages.length > 0 && !secCodes.has('ANNEXURE_D')) {
      pages.push({
        page_number: pages.length + 1,
        section_code: 'ANNEXURE_D',
        title: 'Annexure D — BGV Consent, Asset Undertaking & Signatures',
        content: renderTxt(
          'ANNEXURE D — BACKGROUND VERIFICATION CONSENT, ASSET UNDERTAKING & FINAL ACCEPTANCE\n\n' +
          '12.1 Background Verification Authorization\n' +
          'I authorize {{company_name}} and its accredited verification partners to verify my identity, address, education, prior employment, references, and legally permitted background checks (initial report in 2–3 days, final report in 30–45 days).\n\n' +
          '12.2 Document Integrity & Lock Policy\n' +
          'All submitted onboarding documents are genuine and remain locked post-submission unless HR authorizes controlled resubmission.\n\n' +
          '12.3 Formal Acceptance\n' +
          'I, {{candidate_name}}, accept all pages of this Offer & Appointment Pack for {{job_title}} at {{work_location}} and confirm my joining date of {{joining_date}}.'
        ),
      });
    }

    const pctRows: any[] = selTpl?.salary_breakup_pcts || [];
    const breakupRows = pctRows.map((r: any) => {
      const pct = Number(r.pct || 0);
      const annual = Math.round(totalInr * (pct / 100));
      return {
        component: r.component || 'Component',
        pct,
        annual_inr: annual,
        monthly_inr: Math.round(annual / 12),
        notes: r.notes || '',
      };
    });
    const salaryTableHtml = breakupRows.length > 0
      ? `<table>
          <thead>
            <tr>
              <th>Component</th>
              <th style="text-align:right">%</th>
              <th style="text-align:right">Monthly (INR)</th>
              <th style="text-align:right">Annual (INR)</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            ${breakupRows.map((r) => `<tr>
              <td style="font-weight:600">${esc(r.component)}</td>
              <td style="text-align:right">${esc(r.pct)}%</td>
              <td style="text-align:right">${esc(fmtINR(r.monthly_inr))}</td>
              <td style="text-align:right;font-weight:600">${esc(fmtINR(r.annual_inr))}</td>
              <td style="color:#475569">${esc(r.notes)}</td>
            </tr>`).join('')}
            <tr class="total">
              <td>Total Annual Cost to Company (CTC)</td>
              <td style="text-align:right">100%</td>
              <td style="text-align:right">${esc(fmtINR(breakupRows.reduce((s, r) => s + r.monthly_inr, 0)))}</td>
              <td style="text-align:right">${esc(fmtINR(totalInr))}</td>
              <td></td>
            </tr>
          </tbody>
        </table>`
      : `<table>
          <thead><tr><th>Compensation Component</th><th style="text-align:right;">Annual (INR)</th></tr></thead>
          <tbody>
            <tr><td>Fixed Annual CTC</td><td style="text-align:right;">${esc(fmtINR(fixedInr))}</td></tr>
            <tr><td>Variable Pay</td><td style="text-align:right;">${esc(fmtINR(varInr))}</td></tr>
            ${bonusInr > 0 ? `<tr><td>Joining Bonus</td><td style="text-align:right;">${esc(fmtINR(bonusInr))}</td></tr>` : ''}
            <tr class="total"><td>Total Annual CTC</td><td style="text-align:right;">${esc(fmtINR(totalInr))}</td></tr>
          </tbody>
        </table>`;

    const hrName = selTpl?.hr_signatory_name || selTpl?.signatory_name || 'VP — People & Talent Acquisition';
    const hrTitle = selTpl?.hr_signatory_title || 'HR Authorized Signatory';
    const ownerName = selTpl?.owner_signatory_name || 'Company Owner / Managing Director';
    const ownerTitle = selTpl?.owner_signatory_title || 'Company Owner';
    const sigHrImg = selTpl?.hr_signature_data_url
      ? `<img src="${selTpl.hr_signature_data_url}" style="max-height:44px;max-width:150px;object-fit:contain" />`
      : `<span style="color:#94a3b8">____________________</span>`;
    const sigOwnerImg = selTpl?.owner_signature_data_url
      ? `<img src="${selTpl.owner_signature_data_url}" style="max-height:44px;max-width:150px;object-fit:contain" />`
      : `<span style="color:#94a3b8">____________________</span>`;
    const sigHrMini = selTpl?.hr_signature_data_url
      ? `<img src="${selTpl.hr_signature_data_url}" style="max-height:24px;max-width:100px;object-fit:contain" />`
      : `<span style="color:#94a3b8">____________</span>`;
    const sigOwnerMini = selTpl?.owner_signature_data_url
      ? `<img src="${selTpl.owner_signature_data_url}" style="max-height:24px;max-width:100px;object-fit:contain" />`
      : `<span style="color:#94a3b8">____________</span>`;

    const totalPages = pages.length || 1;
    const tplLabel = selTpl ? `${selTpl.name} · ${totalPages} Pages (${selTpl.version || 'v2.0'})` : 'MNC Standard Offer Pack';

    const pagesHtml = pages.length > 0
      ? pages.map((p, idx) => {
          const isLast = idx === pages.length - 1;
          const isAnnB = p.section_code === 'ANNEXURE_B';
          return `<div class="sheet${isLast ? ' last-sheet' : ''}">
            <div>
              <div class="hdr">
                <div>
                  <div class="co">${esc(compName)}</div>
                  <div class="sub">Ref: ${esc(refId)} · Template: ${esc(selTpl?.name || 'MNC Standard Offer Pack')} (${esc(selTpl?.version || 'v2.0')})</div>
                </div>
                <div class="hdr-r">
                  <div class="conf">CONFIDENTIAL · DRAFT PREVIEW</div>
                  <div>Page ${idx + 1} of ${totalPages}</div>
                </div>
              </div>
              <h2>${esc(p.page_number || idx + 1)}. ${esc(p.title)}</h2>
              <div class="body-txt">${esc(p.content)}</div>
              ${isAnnB ? salaryTableHtml : ''}
            </div>
            <div class="ftr-wrap">
              ${isLast ? `
                <div class="sigs-full">
                  <div><div class="meta">HR Authorized Signatory</div><div class="sig-slot">${sigHrImg}</div><strong>${esc(hrName)}</strong><div class="sub">${esc(hrTitle)}</div></div>
                  <div><div class="meta">Company Owner / Director</div><div class="sig-slot">${sigOwnerImg}</div><strong>${esc(ownerName)}</strong><div class="sub">${esc(ownerTitle)}</div></div>
                  <div><div class="meta">Candidate Acceptance</div><div class="sig-slot"><span style="color:#94a3b8;font-size:11px">Pending E-Signature</span></div><strong>${esc(reqObj.candidate_name)}</strong><div class="sub">Candidate</div></div>
                </div>` : `
                <div class="sigs-mini">
                  <div><div class="sig-mini-slot">${sigHrMini}</div><div><strong>HR:</strong> ${esc(hrName)}</div></div>
                  <div><div class="sig-mini-slot">${sigOwnerMini}</div><div><strong>Owner:</strong> ${esc(ownerName)}</div></div>
                  <div style="text-align:right"><div class="sig-mini-slot" style="justify-content:flex-end"><span style="color:#94a3b8">Pending Sign</span></div><div><strong>Candidate:</strong> ${esc(reqObj.candidate_name)}</div></div>
                </div>`}
              <div class="ftr">
                <span>${esc(compName)} — ${esc(selTpl?.name || 'Offer & Appointment Letter Pack')}</span>
                <span>Candidate: ${esc(reqObj.candidate_name)} · Page ${idx + 1} of ${totalPages}</span>
              </div>
            </div>
          </div>`;
        }).join('')
      : `<div class="sheet last-sheet">
          <div class="meta">${esc(compName)} · ${esc(tplLabel)}</div>
          <h1>Offer &amp; Appointment Letter</h1>
          <span class="req">${esc(refId)}</span>
          <p style="margin-top:20px;">Dear <strong>${esc(reqObj.candidate_name)}</strong>,</p>
          <p>We are pleased to offer you the position of <strong>${esc(designation)}</strong>${workLoc ? ` based in <strong>${esc(workLoc)}</strong>` : ''}.${joiningDt ? ` Your expected date of joining is <strong>${esc(joiningDt)}</strong>.` : ''}</p>
          ${salaryTableHtml}
          <div class="grid">
            <div class="box"><div class="meta">Probation</div><strong>${esc(offerForm.probation_months)} months</strong></div>
            <div class="box"><div class="meta">Notice Period</div><strong>${esc(offerForm.notice_period_days)} days</strong></div>
            <div class="box"><div class="meta">Valid Until</div><strong>${esc(validityDt)}</strong></div>
          </div>
          ${offerForm.benefits ? `<div class="meta" style="margin-top:16px;">Benefits &amp; Perks</div><p>${esc(offerForm.benefits).replace(/\n/g, '<br/>')}</p>` : ''}
          ${offerForm.employment_terms ? `<div class="meta" style="margin-top:16px;">Employment Terms</div><p>${esc(offerForm.employment_terms).replace(/\n/g, '<br/>')}</p>` : ''}
          <div class="sigs-full">
            <div><div class="meta">HR Authorized Signatory</div><div class="sig-slot">${sigHrImg}</div><strong>${esc(hrName)}</strong></div>
            <div><div class="meta">Company Owner / Director</div><div class="sig-slot">${sigOwnerImg}</div><strong>${esc(ownerName)}</strong></div>
            <div><div class="meta">Candidate Acceptance</div><div class="sig-slot"><span style="color:#94a3b8;font-size:11px">Pending E-Signature</span></div><strong>${esc(reqObj.candidate_name)}</strong></div>
          </div>
        </div>`;

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(selTpl?.name || 'Offer Letter')} (${totalPages} Pages) — ${esc(reqObj.candidate_name)}</title>
  <style>
    @page { size: A4; margin: 14mm 15mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 20px; background: #e2e8f0; }
    .toolbar { position: sticky; top: 10px; z-index: 20; max-width: 820px; margin: 0 auto 14px; display: flex; justify-content: space-between; align-items: center; gap: 12px; background: #0f172a; color: #fff; padding: 10px 16px; border-radius: 10px; box-shadow: 0 8px 24px rgba(15,23,42,0.22); }
    .btn { background: ${accent}; color: #fff; border: 0; padding: 8px 16px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 12.5px; white-space: nowrap; }
    .sheet { max-width: 820px; min-height: 1060px; margin: 0 auto 22px; background: #fff; border-top: 6px solid ${accent}; border-radius: 6px; padding: 34px 40px 26px; box-shadow: 0 10px 28px rgba(15,23,42,0.10); display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; }
    .last-sheet { page-break-after: auto; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 18px; }
    .co { font-size: 17px; font-weight: 800; color: #0f172a; }
    .sub { font-size: 10px; color: #475569; margin-top: 2px; }
    .hdr-r { text-align: right; font-size: 10px; color: #475569; }
    .conf { font-weight: 800; color: ${accent}; letter-spacing: .04em; }
    h1 { font-size: 22px; margin: 4px 0; }
    h2 { font-size: 14.5px; font-weight: 800; color: #0f172a; margin: 0 0 12px; }
    .meta { font-size: 10px; color: #64748b; text-transform: uppercase; letter-spacing: .06em; font-weight: 700; }
    .req { display: inline-block; margin-top: 6px; padding: 3px 10px; background: #eef2ff; color: #3730a3; border-radius: 99px; font-size: 11px; font-weight: 700; }
    .body-txt { font-size: 12px; line-height: 1.68; color: #1e293b; white-space: pre-line; }
    p { font-size: 12.5px; line-height: 1.65; color: #334155; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 11px; }
    th, td { padding: 7px 9px; border: 1px solid #cbd5e1; text-align: left; }
    th { background: #0f172a; color: #fff; font-size: 10.5px; text-transform: uppercase; letter-spacing: .04em; }
    .total td { background: #eef2ff; font-weight: 800; color: #1e1b4b; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 16px 0; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; font-size: 12px; }
    .ftr-wrap { margin-top: 22px; }
    .sigs-full { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 18px; padding-top: 14px; border-top: 2px solid #e2e8f0; font-size: 11px; }
    .sig-slot { height: 48px; display: flex; align-items: center; margin: 6px 0; }
    .sigs-mini { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; padding-top: 10px; border-top: 1px dashed #cbd5e1; font-size: 9.5px; color: #334155; align-items: end; }
    .sig-mini-slot { height: 26px; display: flex; align-items: center; }
    .ftr { margin-top: 8px; padding-top: 6px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 9.5px; color: #64748b; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
      .sheet { box-shadow: none; border-radius: 0; margin: 0; padding: 0; min-height: 92vh; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span style="font-size:12px;font-weight:700;">${esc(tplLabel)} · ${esc(reqObj.candidate_name)}</span>
    <button class="btn" onclick="window.print()">Print / Save ${totalPages}-Page PDF</button>
  </div>
  ${pagesHtml}
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank');
    if (!win) {
      URL.revokeObjectURL(url);
      toast('Popup blocked — please allow popups to preview PDF in a new tab.', 'error');
      return;
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const data = q.data?.data;
  const allRequests: any[] = data?.requests || [];
  const ONBOARDING_ELIGIBLE_STATUSES = new Set([
    'Selected',
    'Offer Released',
    'Offer Accepted',
    'Offer Confirmed',
    'Joining Confirmed',
    'Onboarded',
    'BGV In Progress',
    'BGV Completed',
  ]);
  const requests: any[] = mode === 'onboarding'
    ? allRequests.filter((r) => ONBOARDING_ELIGIBLE_STATUSES.has(r.status) || Boolean(r.offer) || Boolean(r.employee_id))
    : allRequests;
  const teamMembers: any[] = data?.team_members || [];
  const metrics = data?.metrics || {};
  const stages = data?.stages || { recruitment: [], documents: [], bgv: [], bgv_outcomes: [] };
  const activeReq = requests.find((r) => r.id === selectedId) || requests[0] || null;

  useEffect(() => {
    if (data?.config) setCfgDraft(data.config);
  }, [data?.config]);

  useEffect(() => {
    if (!selectedId && requests.length > 0) setSelectedId(requests[0].id);
  }, [requests, selectedId]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['emp-lifecycle-bgv'] });
    qc.invalidateQueries({ queryKey: ['ats-pipeline'] });
  };

  const newReqMut = useMutation({
    mutationFn: () => api.post('/employers/lifecycle/requests', newReqForm),
    onSuccess: (r) => { toast(r.message, 'success'); setShowNewReqModal(false); setNewReqForm({ candidate_name: '', candidate_email: '', job_title: '', remarks: '' }); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const releaseOfferMut = useMutation({
    mutationFn: ({ rid, body }: { rid: string; body: any }) => api.post(`/employers/lifecycle/requests/${rid}/offer/release`, body),
    onSuccess: (r) => { toast(r.message, 'success'); setShowOfferModal(false); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const confirmOfferMut = useMutation({
    mutationFn: (rid: string) => api.post(`/employers/lifecycle/requests/${rid}/confirm-offer`, {}),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const verifyDocMut = useMutation({
    mutationFn: ({ rid, code, decision, remarks }: { rid: string; code: string; decision: string; remarks: string }) =>
      api.post(`/employers/lifecycle/requests/${rid}/documents/${code}/verify`, { decision, remarks }),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const initBgvMut = useMutation({
    mutationFn: ({ rid, body }: { rid: string; body: any }) => api.post(`/employers/lifecycle/requests/${rid}/bgv/initiate`, body),
    onSuccess: (r) => {
      toast(r.message, 'success');
      setBgvAssignModal({ open: false, mode: 'assign', req: null });
      if (mode === 'onboarding') {
        navigate('/bgv-control');
      } else {
        setTab('bgv');
      }
      invalidate();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const resetVerifyMut = useMutation({
    mutationFn: ({ rid, code, reason }: { rid: string; code: string; reason: string }) =>
      api.post(`/employers/lifecycle/requests/${rid}/documents/${code}/reset-verification`, { reason }),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const reassignBgvMut = useMutation({
    mutationFn: ({ rid, body }: { rid: string; body: any }) => api.put(`/employers/lifecycle/requests/${rid}/bgv/reassign`, body),
    onSuccess: (r) => {
      toast(r.message, 'success');
      setBgvAssignModal({ open: false, mode: 'assign', req: null });
      invalidate();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const recallBgvMut = useMutation({
    mutationFn: (rid: string) => api.del(`/employers/lifecycle/requests/${rid}/bgv/assignment`),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const updateCatMut = useMutation({
    mutationFn: ({ rid, cat_code, status, result_note }: { rid: string; cat_code: string; status: string; result_note: string }) =>
      api.put(`/employers/lifecycle/requests/${rid}/bgv/categories/${cat_code}`, { status, result_note }),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const bgvDecisionMut = useMutation({
    mutationFn: ({ rid, action, remarks }: { rid: string; action: string; remarks: string }) =>
      api.post(`/employers/lifecycle/requests/${rid}/bgv/decision`, { action, remarks }),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const openBgvAssign = (reqObj: any, assignMode: 'assign' | 'reassign') => {
    const existing = reqObj?.bgv;
    setBgvForm({
      assignee_type: (existing?.assignee_type || 'vendor') as 'vendor' | 'internal',
      vendor_name: existing?.vendor_name || BGV_VENDORS[0].name,
      assigned_team: existing?.assigned_team || 'Internal HR & Compliance Team',
      responsible_officer: existing?.responsible_officer || BGV_VENDORS[0].officer,
      assignee_email: existing?.assignee_email || BGV_VENDORS[0].email,
      priority: existing?.priority || 'standard',
      verification_type: existing?.verification_type || 'Comprehensive MNC Pre-Employment Package',
      selected_categories: existing?.categories?.map((c: any) => c.code) || ['IDENTITY', 'ADDRESS', 'EDUCATION', 'EMPLOYMENT', 'CRIMINAL', 'REFERENCE', 'CUSTOM'],
      instructions: existing?.instructions || '',
      reason: '',
      skip_doc_gate: false,
    });
    setBgvAssignModal({ open: true, mode: assignMode, req: reqObj });
  };

  const printBgvDossier = (reqObj: any) => {
    const bgv = reqObj.bgv;
    if (!bgv) return;
    const win = window.open('', '_blank', 'width=900,height=780');
    if (!win) return;
    const esc = (s: any) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const rows = (bgv.categories || [])
      .map(
        (c: any) => `<tr><td style="padding:7px;border:1px solid #cbd5e1;font-weight:700">${esc(c.label)}</td><td style="padding:7px;border:1px solid #cbd5e1">${esc(c.status)}</td><td style="padding:7px;border:1px solid #cbd5e1">${esc(c.result_note || c.legal_note || '—')}</td><td style="padding:7px;border:1px solid #cbd5e1">${esc(c.updated_by || '—')}</td></tr>`
      )
      .join('');
    win.document.write(`<!doctype html><html><head><title>BGV Dossier — ${esc(reqObj.candidate_name)}</title><style>body{font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;padding:24px;color:#0f172a}table{width:100%;border-collapse:collapse;margin-top:12px;font-size:12px}</style></head><body>
      <h2 style="margin:0">${esc(data?.company_name || 'Company')} — Background Verification Compliance Dossier</h2>
      <p style="font-size:12px;color:#475569">BGV ID: <strong>${esc(bgv.bgv_request_id)}</strong> · Candidate: <strong>${esc(reqObj.candidate_name)}</strong> · EMP ID: <strong>${esc(bgv.employee_id)}</strong> · Status: <strong>${esc(bgv.status)}</strong></p>
      <p style="font-size:12px">Assignee: <strong>${esc(bgv.assigned_team)}</strong> (${esc(bgv.responsible_officer)} · ${esc(bgv.assignee_email)}) · Priority: <strong>${esc(String(bgv.priority || 'standard').toUpperCase())}</strong></p>
      <p style="font-size:12px">Initial Report SLA: ${esc(bgv.initial_target_date)} / Max ${esc(bgv.initial_due_date)} (${esc(bgv.initial_sla_status)}) · Final Report SLA: ${esc(bgv.final_target_date)} / Max ${esc(bgv.final_due_date)} (${esc(bgv.final_sla_status)})</p>
      <table><thead><tr style="background:#0f172a;color:#fff"><th style="padding:7px;border:1px solid #cbd5e1;text-align:left">Check / Norm</th><th style="padding:7px;border:1px solid #cbd5e1;text-align:left">Status</th><th style="padding:7px;border:1px solid #cbd5e1;text-align:left">Remarks</th><th style="padding:7px;border:1px solid #cbd5e1;text-align:left">Verified By</th></tr></thead><tbody>${rows}</tbody></table>
      ${bgv.initial_report ? `<h3>Initial Report</h3><p style="font-size:12px">${esc(bgv.initial_report.preliminary_findings)}</p>` : ''}
      ${bgv.final_report ? `<h3>Final Report (${esc(bgv.final_outcome)})</h3><p style="font-size:12px">${esc(bgv.final_report.findings_summary)}</p>` : ''}
    </body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  const bgvStatusMut = useMutation({
    mutationFn: ({ rid, status }: { rid: string; status: string }) =>
      api.post(`/employers/lifecycle/requests/${rid}/bgv/status`, { status }),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const initReportMut = useMutation({
    mutationFn: (rid: string) => api.post(`/employers/lifecycle/requests/${rid}/bgv/initial-report`, initReport),
    onSuccess: (r) => { toast(r.message, 'success'); setInitReportModal(false); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const finReportMut = useMutation({
    mutationFn: (rid: string) => api.post(`/employers/lifecycle/requests/${rid}/bgv/final-report`, finReport),
    onSuccess: (r) => { toast(r.message, 'success'); setFinReportModal(false); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const cfgMut = useMutation({
    mutationFn: () => api.put('/employers/lifecycle/config', cfgDraft),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const schedMut = useMutation({
    mutationFn: () => api.post('/employers/lifecycle/run-scheduler', {}),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const nextEmpPreview = `${(cfgDraft.company_code || 'HS').toUpperCase()}${String((data?.sequences?.emp || 0) + 1).padStart(6, '0')}`;
  const allBgvReqs = requests.filter((r) => r.bgv);
  const bgvInitialDue = allBgvReqs.filter((r) => !r.bgv?.initial_report).length;
  const bgvFinalDue = allBgvReqs.filter((r) => !r.bgv?.final_report).length;
  const bgvOverdue = allBgvReqs.filter((r) => r.bgv?.initial_overdue || r.bgv?.final_overdue).length;
  const bgvCleared = allBgvReqs.filter((r) => r.bgv?.status === 'BGV Cleared').length;
  const filteredBgvReqs = allBgvReqs.filter((r) => {
    if (bgvFilter === 'initial_due') return !r.bgv?.initial_report;
    if (bgvFilter === 'final_due') return !r.bgv?.final_report;
    if (bgvFilter === 'overdue') return Boolean(r.bgv?.initial_overdue || r.bgv?.final_overdue);
    if (bgvFilter === 'cleared') return r.bgv?.status === 'BGV Cleared';
    return true;
  });
  const activeBgvReq = filteredBgvReqs.find((r) => r.id === selectedBgvId) || filteredBgvReqs[0] || null;

  return (
    <div className="space-y-3.5 w-full">
      {/* Crisp Editorial Command Ribbon (color-keyed left rail per submenu & role) */}
      <div
        className="rounded-2xl border bg-white px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-sm"
        style={{ borderColor: '#E2E8F0', borderLeft: `4px solid ${mode === 'bgv' || isBgvOnly ? '#059669' : '#4F46E5'}` }}
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 flex-wrap">
            <span>{isBgvOnly ? 'BGV Officer Portal' : 'Evaluate'}</span>
            <span className="opacity-40">/</span>
            <span className={mode === 'bgv' || isBgvOnly ? 'text-emerald-700' : 'text-indigo-700'}>
              {mode === 'bgv' || isBgvOnly ? 'Background Verification' : 'Onboarding & Docs'}
            </span>
            {!isBgvOnly && (
              <>
                <span className="opacity-40">·</span>
                <span className="font-mono-num normal-case tracking-normal text-slate-700">
                  Next Emp ID: <strong>{nextEmpPreview}</strong>
                </span>
              </>
            )}
            {isBgvOnly && (
              <>
                <span className="opacity-40">·</span>
                <span className="normal-case tracking-normal font-bold text-emerald-700">
                  Signed in as {user?.full_name} (BGV Officer)
                </span>
              </>
            )}
          </div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            {mode === 'bgv' || isBgvOnly ? 'BGV Control Tower' : mode === 'onboarding' ? 'Onboarding & Docs Control Tower' : 'Onboarding & BGV Control Tower'}
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {!isBgvOnly && mode === 'onboarding' && (
            <Link to="/bgv-control" className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100 inline-flex items-center gap-1 transition">
              BGV Tower →
            </Link>
          )}
          {!isBgvOnly && mode === 'bgv' && (
            <Link to="/lifecycle-bgv" className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-extrabold text-indigo-800 hover:bg-indigo-100 inline-flex items-center gap-1 transition">
              ← Onboarding
            </Link>
          )}
          {!isBgvOnly && (
            <Button size="sm" variant="outline" loading={schedMut.isPending} onClick={() => schedMut.mutate()}>
              <Play className="w-3.5 h-3.5" /> Run SLA
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => q.refetch()}>
            <RefreshCw className={`w-3.5 h-3.5 ${q.isFetching ? 'animate-spin' : ''}`} /> {isBgvOnly ? 'Refresh Queue' : ''}
          </Button>
          {!isBgvOnly && (
            <>
              <Button size="sm" variant="jade" onClick={() => setManualOnboardOpen(true)}>
                <UserCheck className="w-3.5 h-3.5" /> Manual Onboard
              </Button>
              <Button size="sm" variant="saffron" onClick={() => setShowNewReqModal(true)}>
                <Plus className="w-3.5 h-3.5" /> New REQ-ID
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Role-Specific Interactive Metric-Action Cards */}
      {isBgvOnly ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {([
            { id: 'all', l: 'Assigned Cases', v: allBgvReqs.length, sub: 'All BGV requests', accent: '#0F172A' },
            { id: 'initial_due', l: 'Initial Due (2–3d)', v: bgvInitialDue, sub: 'Report pending', accent: '#0284C7' },
            { id: 'final_due', l: 'Final Due (30–45d)', v: bgvFinalDue, sub: 'Awaiting closure', accent: '#4F46E5' },
            { id: 'overdue', l: 'SLA Overdue', v: bgvOverdue, sub: bgvOverdue > 0 ? 'Escalate now' : 'All on track', accent: bgvOverdue > 0 ? '#DC2626' : '#64748B' },
            { id: 'cleared', l: 'Cleared / Green', v: bgvCleared, sub: 'Verified cases', accent: '#059669' },
          ] as const).map((k) => {
            const isAct = bgvFilter === k.id;
            return (
              <button
                key={k.id}
                type="button"
                onClick={() => setBgvFilter(k.id)}
                className={`text-left rounded-xl border bg-white px-3.5 py-2.5 transition relative overflow-hidden ${
                  isAct ? 'border-slate-900 ring-1 ring-slate-900/10 shadow-sm' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="w-1 absolute top-0 bottom-0 left-0" style={{ backgroundColor: k.accent }} />
                <div className="flex items-center justify-between gap-2 pl-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate">{k.l}</div>
                  <div className="text-lg font-extrabold font-mono-num leading-none" style={{ color: k.id === 'overdue' && k.v > 0 ? '#DC2626' : '#0F172A' }}>{k.v}</div>
                </div>
                <div className="text-[10px] text-slate-400 pl-1.5 mt-1">{k.sub}</div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
          {([
            {
              l: 'Recruitment Reqs',
              v: metrics.total_requests ?? 0,
              sub: 'View all',
              accent: '#2563EB',
              onClick: () => { if (mode !== 'bgv') { setTab('pipeline'); setStageFilter('ALL'); } },
            },
            {
              l: 'Offers to Confirm',
              v: metrics.offer_pending_confirmation ?? 0,
              sub: 'Awaiting Emp ID',
              accent: '#EA580C',
              onClick: () => { if (mode !== 'bgv') { setTab('pipeline'); setStageFilter('Offer Accepted'); } },
            },
            {
              l: 'Employee IDs',
              v: metrics.employee_ids_generated ?? 0,
              sub: `Next ${nextEmpPreview}`,
              accent: '#059669',
              onClick: () => { if (mode !== 'bgv') { setTab('pipeline'); setStageFilter('Offer Confirmed'); } },
            },
            {
              l: 'Docs Verification',
              v: metrics.docs_pending_verification ?? 0,
              sub: 'Review files',
              accent: '#7C3AED',
              onClick: () => { if (mode !== 'bgv') setTab('docs'); },
            },
            {
              l: 'Active BGV',
              v: metrics.bgv_active ?? 0,
              sub: 'In progress',
              accent: '#0891B2',
              onClick: () => (mode === 'onboarding' ? navigate('/bgv-control') : setTab('bgv')),
            },
            {
              l: 'SLA Overdue',
              v: metrics.sla_overdue_count ?? 0,
              sub: (metrics.sla_overdue_count ?? 0) > 0 ? 'Action needed' : 'All on track',
              accent: (metrics.sla_overdue_count ?? 0) > 0 ? '#DC2626' : '#64748B',
              onClick: () => (mode === 'onboarding' ? navigate('/bgv-control') : setTab('bgv')),
            },
          ]).map((k) => (
            <button
              key={k.l}
              type="button"
              onClick={k.onClick}
              className="text-left rounded-xl border bg-white px-3.5 py-2.5 hover:shadow-sm hover:border-slate-300 transition relative overflow-hidden group"
              style={{ borderColor: '#E2E8F0' }}
            >
              <div className="w-1 absolute top-0 bottom-0 left-0" style={{ backgroundColor: k.accent }} />
              <div className="flex items-center justify-between gap-2 pl-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate">{k.l}</div>
                <div className="text-lg font-extrabold font-mono-num leading-none" style={{ color: k.l === 'SLA Overdue' && k.v > 0 ? '#DC2626' : '#0F172A' }}>{k.v}</div>
              </div>
              <div className="text-[10px] text-slate-400 pl-1.5 mt-1 group-hover:text-slate-600 transition">{k.sub}</div>
            </button>
          ))}
        </div>
      )}

      {/* Minimal Underline Workspace Sub-Tabs (hidden for BGV-only officers since they only need BGV Queue) */}
      {!isBgvOnly && (
        <div className="border-b flex items-center gap-5 px-1" style={{ borderColor: '#E2E8F0' }}>
          {([
            { id: 'pipeline', label: `Pipeline & Offers (${requests.length})`, icon: <UserCheck className="w-3.5 h-3.5" /> },
            { id: 'docs', label: 'Document Verification', icon: <FileLock2 className="w-3.5 h-3.5" /> },
            { id: 'bgv', label: `BGV Workbench (${allBgvReqs.length})`, icon: <ShieldAlert className="w-3.5 h-3.5" /> },
            { id: 'config', label: `Config, Emails & Audit (${(data?.emails || []).length})`, icon: <Mail className="w-3.5 h-3.5" /> },
          ] as { id: LTab; label: string; icon: React.ReactNode }[])
            .filter((t) =>
              mode === 'onboarding'
                ? t.id === 'pipeline' || t.id === 'docs'
                : mode === 'bgv'
                  ? t.id === 'bgv' || t.id === 'config'
                  : true
            )
            .map((t) => {
              const isAct = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 pb-2.5 pt-1 text-xs font-extrabold border-b-2 transition whitespace-nowrap -mb-[1px] ${
                    isAct
                      ? mode === 'bgv'
                        ? 'border-emerald-600 text-emerald-800'
                        : 'border-indigo-600 text-indigo-800'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.icon} {t.label}
                </button>
              );
            })}
        </div>
      )}

      {q.isLoading ? (
        <div className="grid sm:grid-cols-3 gap-4"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
      ) : tab === 'pipeline' ? (
        <div className="space-y-3">
          {/* All 14 Recruitment Stage Tabs with live counts */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStageFilter('ALL')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-extrabold transition"
              style={
                stageFilter === 'ALL'
                  ? { backgroundColor: 'var(--hs-ink)', color: '#FFFFFF', borderColor: 'transparent' }
                  : { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-muted)', borderColor: 'var(--hs-border)' }
              }
            >
              <span>All Stages</span>
              <span className="font-mono-num text-[10px] opacity-85">{requests.length}</span>
            </button>
            {(stages.recruitment || []).map((st: string) => {
              const cnt = requests.filter((r) => r.status === st).length;
              const active = stageFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStageFilter(active ? 'ALL' : st)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-bold transition"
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

          <div className="grid xl:grid-cols-12 gap-4 items-start">
          {/* Request Table */}
          <Card className="xl:col-span-7 overflow-hidden">
            <table className="w-full table-fixed text-xs">
              <thead className="border-b text-[10px] uppercase tracking-wider" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                <tr>
                  <th className="text-left px-3 py-2.5 w-[24%]">Request ID</th>
                  <th className="text-left px-3 py-2.5 w-[28%]">Candidate &amp; Role</th>
                  <th className="text-left px-3 py-2.5 w-[24%]">Stage</th>
                  <th className="text-left px-3 py-2.5 w-[24%]">Emp ID / BGV</th>
                </tr>
              </thead>
              <tbody>
                {requests
                  .filter((r) => stageFilter === 'ALL' || r.status === stageFilter)
                  .map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => { setSelectedId(r.id); setHistoryExpanded(false); }}
                    className={`border-b cursor-pointer transition hover:bg-slate-50 ${activeReq?.id === r.id ? 'bg-indigo-50/50' : ''}`}
                    style={{ borderColor: 'var(--hs-border)' }}
                  >
                    <td className="px-3 py-2.5 font-mono-num font-bold text-[11px] truncate">{r.recruitment_request_id}</td>
                    <td className="px-3 py-2.5 min-w-0">
                      <div className="font-bold truncate">{r.candidate_name}</div>
                      <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{r.job_title}</div>
                    </td>
                    <td className="px-3 py-2.5"><Badge tone={toneForStage(r.status)}>{r.status}</Badge></td>
                    <td className="px-3 py-2.5 space-y-0.5">
                      <div className="font-mono-num font-bold text-[10.5px]">{r.employee_id || <span className="opacity-40">Not generated</span>}</div>
                      {r.bgv && <div className="font-mono-num text-[10px] text-indigo-700 truncate">{r.bgv.bgv_request_id}</div>}
                    </td>
                  </tr>
                ))}
                {requests.filter((r) => stageFilter === 'ALL' || r.status === stageFilter).length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
                      No candidates currently in <strong>{stageFilter}</strong>.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Card>

          {/* Active Request Inspector */}
          {activeReq && (
            <Card className="xl:col-span-5 p-4 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono-num text-[10.5px] font-extrabold text-indigo-700">{activeReq.recruitment_request_id}</div>
                  <h3 className="text-base font-extrabold truncate">{activeReq.candidate_name}</h3>
                  <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{activeReq.job_title} · {activeReq.candidate_email}</p>
                </div>
                <Badge tone={toneForStage(activeReq.status)}>{activeReq.status}</Badge>
              </div>

              {/* Offer Confirmation & Employee ID Gate */}
              <div className="rounded-xl border p-3 space-y-2" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-extrabold">Offer &amp; Employee ID</span>
                  {activeReq.employee_id ? (
                    <Badge tone="jade">EMP ID: {activeReq.employee_id}</Badge>
                  ) : activeReq.offer ? (
                    <Badge tone="saffron">{activeReq.offer.status}</Badge>
                  ) : (
                    <Badge tone="neutral">No Offer Yet</Badge>
                  )}
                </div>
                {activeReq.offer && (
                  <div className="text-[11px] space-y-1" style={{ color: 'var(--hs-muted)' }}>
                    <div>
                      <strong>{activeReq.offer.designation}</strong> · ₹{(activeReq.offer.compensation_annual / 100000).toFixed(1)}L/yr · Join {activeReq.offer.joining_date} · {activeReq.offer.work_location}
                    </div>
                    {(activeReq.offer.fixed_ctc_annual != null || activeReq.offer.variable_pay_annual != null || activeReq.offer.joining_bonus_annual != null) && (
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10.5px]">
                        {activeReq.offer.fixed_ctc_annual != null && <span>Fixed: ₹{(activeReq.offer.fixed_ctc_annual / 100000).toFixed(1)}L</span>}
                        {activeReq.offer.variable_pay_annual != null && <span>Variable: ₹{(activeReq.offer.variable_pay_annual / 100000).toFixed(1)}L</span>}
                        {activeReq.offer.joining_bonus_annual != null && <span>Joining Bonus: ₹{(activeReq.offer.joining_bonus_annual / 100000).toFixed(1)}L</span>}
                        {activeReq.offer.probation_months != null && <span>Probation: {activeReq.offer.probation_months}m</span>}
                        {activeReq.offer.notice_period_days != null && <span>Notice: {activeReq.offer.notice_period_days}d</span>}
                      </div>
                    )}
                    {activeReq.offer.benefits && <div className="text-[10.5px]"><strong>Benefits:</strong> {activeReq.offer.benefits}</div>}
                    {activeReq.offer.signature_hash && (
                      <div className="flex items-center gap-2 pt-1 flex-wrap">
                        {activeReq.offer.signature_data_url && (
                          <img src={activeReq.offer.signature_data_url} alt="Candidate signature" className="h-7 max-w-[110px] object-contain bg-white rounded border px-1.5" style={{ borderColor: 'var(--hs-border)' }} />
                        )}
                        <span>
                          Signed by <strong>{activeReq.offer.signature_name}</strong> ({activeReq.offer.signature_mode || 'typed'}) · Hash <span className="font-mono-num">{activeReq.offer.signature_hash}</span>
                        </span>
                      </div>
                    )}
                  </div>
                )}
                {!activeReq.offer && activeReq.hr_terms && (
                  <div className="rounded-lg border px-2.5 py-2 text-[10.5px] bg-indigo-50/70 border-indigo-200 text-indigo-900 space-y-0.5">
                    <div className="font-extrabold">HR Discussion Terms Ready to Auto-Fill Offer Letter</div>
                    <div>
                      {activeReq.hr_terms.offered_ctc_lpa != null && `CTC ₹${activeReq.hr_terms.offered_ctc_lpa}L · `}
                      {activeReq.hr_terms.joining_date && `Join ${activeReq.hr_terms.joining_date} · `}
                      {activeReq.hr_terms.work_location || ''}
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  {!activeReq.offer && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const ht = activeReq.hr_terms || {};
                        const sc = activeReq.screening || {};
                        const lpaToInr = (v: any) => (v != null && v !== '' ? Math.round(Number(v) * 100000) : '');
                        const totalInr = ht.offered_ctc_lpa != null
                          ? Math.round(Number(ht.offered_ctc_lpa) * 100000)
                          : sc.expected_ctc_lpa != null
                            ? Math.round(Number(sc.expected_ctc_lpa) * 100000)
                            : 2400000;
                        const validDays = Number(ht.offer_validity_days || 7);
                        const defTpl = offerTemplates.find((t) => t.is_default) || offerTemplates[0];
                        setOfferForm({
                          template_id: defTpl?.id || '',
                          designation: activeReq.job_title,
                          compensation_annual: totalInr,
                          fixed_ctc_annual: lpaToInr(ht.fixed_ctc_lpa),
                          variable_pay_annual: lpaToInr(ht.variable_pay_lpa),
                          joining_bonus_annual: lpaToInr(ht.joining_bonus_lpa),
                          currency: 'INR',
                          joining_date: ht.joining_date || new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
                          work_location: ht.work_location || sc.preferred_location || 'Bengaluru (Hybrid)',
                          validity_date: new Date(Date.now() + validDays * 86400000).toISOString().slice(0, 10),
                          probation_months: ht.probation_months ?? defTpl?.default_probation_months ?? 3,
                          notice_period_days: ht.notice_period_days ?? defTpl?.default_notice_period_days ?? 60,
                          benefits: ht.benefits || 'Health Insurance (₹10L Family Floater), PF & Gratuity, Hybrid WFH Flexibility',
                          employment_terms: ht.notes ? '' : 'Standard full-time employment subject to background verification clearance.',
                        });
                        setShowOfferModal(true);
                      }}
                    >
                      Release Offer Letter
                    </Button>
                  )}
                  {activeReq.offer && (
                    <Button size="sm" variant="outline" onClick={() => setShowLetterModal(true)}>
                      View / Print {activeReq.offer.total_pages ? `${activeReq.offer.total_pages}-Page ` : ''}Letter
                    </Button>
                  )}
                  {activeReq.offer && !activeReq.employee_id && (
                    <Button size="sm" variant="jade" loading={confirmOfferMut.isPending} onClick={() => confirmOfferMut.mutate(activeReq.id)}>
                      <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Offer &amp; Generate Employee ID
                    </Button>
                  )}
                  {activeReq.employee_id && (
                    <Button size="sm" variant="outline" onClick={() => setTab('docs')}>
                      <FileCheck2 className="w-3.5 h-3.5" /> Open Document Queue
                    </Button>
                  )}
                </div>
              </div>

              {/* Auto-Tracked Onboarding Readiness Checklist */}
              {(() => {
                const reqDocs: any[] = activeReq.documents || [];
                const mandDocs = reqDocs.filter((x) => x.mandatory);
                const mandUploaded = mandDocs.filter((x) => (x.files || []).length > 0 || x.current_version).length;
                const mandApproved = mandDocs.filter((x) => x.status === 'approved').length;
                const checks = [
                  { label: 'Offer Letter Released (12-Page Pack)', done: Boolean(activeReq.offer) },
                  { label: 'Candidate Accepted & E-Signed', done: Boolean(activeReq.offer?.accepted_at) },
                  { label: `Employee ID Generated${activeReq.employee_id ? ` (${activeReq.employee_id})` : ''}`, done: Boolean(activeReq.employee_id) },
                  { label: `Mandatory Docs Uploaded (${mandUploaded}/${mandDocs.length})`, done: mandDocs.length > 0 && mandUploaded === mandDocs.length },
                  { label: `Documents Locked & HR Verified (${mandApproved}/${mandDocs.length})`, done: Boolean(activeReq.documents_locked && mandDocs.length > 0 && mandApproved === mandDocs.length) },
                  { label: `BGV Assigned${activeReq.bgv ? ` (${activeReq.bgv.bgv_request_id})` : ''}`, done: Boolean(activeReq.bgv) },
                ];
                return (
                  <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold">Onboarding Readiness (Auto-Tracked)</span>
                      <Badge tone={checks.every((c) => c.done) ? 'jade' : 'indigo'}>
                        {checks.filter((c) => c.done).length}/{checks.length} Complete
                      </Badge>
                    </div>
                    <div className="space-y-1">
                      {checks.map((c) => (
                        <div
                          key={c.label}
                          className="flex items-center gap-2 text-[11px] px-2.5 py-1.5 rounded-lg border"
                          style={{
                            backgroundColor: c.done ? 'var(--hs-jade-soft)' : 'var(--hs-surface-alt)',
                            borderColor: 'var(--hs-border)',
                          }}
                        >
                          <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${c.done ? 'text-emerald-600' : 'text-slate-300'}`} />
                          <span className={c.done ? 'font-bold text-emerald-900' : 'text-slate-500 font-medium'}>{c.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Collapsible Audit History */}
              {(() => {
                const revHist = [...(activeReq.history || [])].reverse();
                const shownHist = historyExpanded ? revHist : revHist.slice(0, 3);
                return (
                  <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-extrabold">Lifecycle History ({revHist.length})</div>
                      {revHist.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setHistoryExpanded((v) => !v)}
                          className="text-[11px] font-bold text-indigo-700 hover:underline"
                        >
                          {historyExpanded ? 'Show Latest 3' : `Show All (${revHist.length})`}
                        </button>
                      )}
                    </div>
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {shownHist.map((h: any, i: number) => (
                        <div key={i} className="p-2.5 rounded-lg border text-[11px] space-y-0.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                          <div className="flex items-center justify-between gap-2">
                            <strong>{h.previous_status} → {h.current_status}</strong>
                            <span className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{formatDate(h.updated_at)}</span>
                          </div>
                          {h.candidate_remarks && <div className="text-emerald-800">Public: {h.candidate_remarks}</div>}
                          {h.internal_remarks && <div className="text-rose-700">Internal: {h.internal_remarks}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </Card>
          )}
          </div>
        </div>
      ) : tab === 'docs' ? (
        <div className="space-y-4">
          {/* Request Selector Strip */}
          <div className="flex gap-2 flex-wrap">
            {requests.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`px-3 py-2 rounded-xl border text-xs font-bold transition ${activeReq?.id === r.id ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200'}`}
              >
                {r.candidate_name} {r.employee_id ? `· ${r.employee_id}` : '(No Emp ID)'}
              </button>
            ))}
          </div>

          {activeReq && (
            <Card className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-extrabold">{activeReq.candidate_name}</h3>
                    {activeReq.employee_id && <Badge tone="jade">{activeReq.employee_id}</Badge>}
                    {activeReq.documents_locked && <Badge tone="indigo">Documents Locked</Badge>}
                    {activeReq.documents_stage && <Badge tone={toneForStage(activeReq.documents_stage)}>{activeReq.documents_stage}</Badge>}
                  </div>
                  <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
                    Request ID: {activeReq.recruitment_request_id} · Deadline: {activeReq.documents_deadline || 'Generated after Employee ID'}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {activeReq.bgv ? (
                    <>
                      <Button size="sm" variant="outline" onClick={() => openBgvAssign(activeReq, 'reassign')}>
                        Reassign BGV Vendor / Person
                      </Button>
                      <Button size="sm" variant="jade" onClick={() => (mode === 'onboarding' ? navigate('/bgv-control') : setTab('bgv'))}>
                        <ShieldCheck className="w-3.5 h-3.5" /> View BGV ({activeReq.bgv.bgv_request_id})
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      variant="jade"
                      disabled={!activeReq.employee_id}
                      onClick={() => openBgvAssign(activeReq, 'assign')}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" /> Assign &amp; Forward to BGV Vendor / Person
                    </Button>
                  )}
                </div>
              </div>

              {(activeReq.documents || []).length === 0 ? (
                <div className="p-6 rounded-xl border border-dashed text-center text-xs" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                  Confirm the signed offer in <strong>Pipeline &amp; Offers</strong> to generate an Employee ID and automatically initialize the document checklist &amp; request email.
                </div>
              ) : (
                <table className="w-full table-fixed text-xs">
                  <thead className="border-b text-[10px] uppercase tracking-wider" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                    <tr>
                      <th className="text-left px-3 py-2.5 w-[24%]">Document</th>
                      <th className="text-left px-2 py-2.5 w-[11%]">Status</th>
                      <th className="text-left px-2 py-2.5 w-[17%]">File(s)</th>
                      <th className="text-left px-2 py-2.5 w-[19%]">HR Remarks</th>
                      <th className="text-right px-3 py-2.5 w-[29%]">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeReq.documents.map((d: any) => (
                      <tr key={d.code} className="border-b align-middle hover:bg-slate-50/70 transition" style={{ borderColor: 'var(--hs-border)' }}>
                        <td className="px-3 py-2.5">
                          <div className="font-bold truncate" title={d.name}>{d.name}</div>
                          <div className="text-[10px] truncate" style={{ color: 'var(--hs-muted)' }}>{d.code} · {d.mandatory ? 'Mandatory' : 'Optional'} · {d.max_mb}MB</div>
                        </td>
                        <td className="px-2 py-2.5 whitespace-nowrap">
                          <Badge tone={d.status === 'approved' ? 'jade' : d.status === 'rejected' ? 'rose' : d.status === 'resubmission_required' ? 'saffron' : 'neutral'}>
                            {d.status === 'resubmission_required' ? 'resubmit' : d.status.replace(/_/g, ' ')}
                          </Badge>
                          {d.unlocked_for_resubmission && <div className="text-[9.5px] text-amber-700 font-bold mt-0.5 inline-flex items-center gap-0.5"><Unlock className="w-2.5 h-2.5" /> Unlocked</div>}
                        </td>
                        <td className="px-2 py-2.5 text-[11px]">
                          {(() => {
                            const filesList: any[] = d.files || (d.current_version ? [d.current_version] : []);
                            if (filesList.length === 0) return <span className="opacity-50 text-[10.5px]">Not uploaded</span>;
                            return (
                              <div className="space-y-1">
                                {filesList.map((f: any, fi: number) => (
                                  <div key={f.file_id || fi} className="flex items-center justify-between gap-1.5 min-w-0">
                                    <div className="min-w-0">
                                      <div className="font-semibold truncate text-[11px]" title={f.file_name}>{f.file_name}</div>
                                      <div className="text-[9.5px] truncate" style={{ color: 'var(--hs-muted)' }}>
                                        v{f.version} · {f.file_size_kb ? `${f.file_size_kb}KB` : ''}{f.sha256 ? ` · ${f.sha256.slice(0, 6)}` : ''}
                                      </div>
                                    </div>
                                    {f.file_id && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            const token = getAccessToken();
                                            const resp = await fetch(`${API_BASE}/employers/lifecycle/requests/${activeReq.id}/documents/files/${f.file_id}`, {
                                              headers: token ? { Authorization: `Bearer ${token}` } : {},
                                            });
                                            if (!resp.ok) throw new Error('File preview unavailable');
                                            const blob = await resp.blob();
                                            const url = URL.createObjectURL(blob);
                                            window.open(url, '_blank');
                                            setTimeout(() => URL.revokeObjectURL(url), 60000);
                                          } catch (e: any) {
                                            toast(e.message || 'Could not open file', 'error');
                                          }
                                        }}
                                        className="px-1.5 py-0.5 rounded border text-[9.5px] font-bold text-indigo-700 bg-white hover:bg-indigo-50 shrink-0"
                                        style={{ borderColor: 'var(--hs-border)' }}
                                      >
                                        View
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="px-2 py-2.5">
                          <input
                            value={docRemark[d.code] ?? d.hr_remarks ?? ''}
                            onChange={(e) => setDocRemark({ ...docRemark, [d.code]: e.target.value })}
                            placeholder="Remarks…"
                            className="w-full px-2 py-1.5 rounded-lg border text-[11px] outline-none"
                            style={inputStyle}
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-end gap-1 flex-nowrap whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => verifyDocMut.mutate({ rid: activeReq.id, code: d.code, decision: 'approve', remarks: docRemark[d.code] || 'Approved clear' })}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold transition shrink-0"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => verifyDocMut.mutate({ rid: activeReq.id, code: d.code, decision: 'request_resubmission', remarks: docRemark[d.code] || 'Please re-upload legible copy' })}
                              title="Unlock & Request Resubmission"
                              className="px-2 py-1.5 rounded-lg border bg-white hover:bg-amber-50 hover:border-amber-300 text-slate-700 text-[10.5px] font-bold transition shrink-0"
                              style={{ borderColor: 'var(--hs-border)' }}
                            >
                              Unlock
                            </button>
                            <button
                              type="button"
                              onClick={() => verifyDocMut.mutate({ rid: activeReq.id, code: d.code, decision: 'reject', remarks: docRemark[d.code] || 'Rejected' })}
                              className="px-2 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10.5px] font-bold transition shrink-0"
                            >
                              Reject
                            </button>
                            {['approved', 'rejected', 'resubmission_required'].includes(d.status) && (
                              <button
                                type="button"
                                disabled={resetVerifyMut.isPending}
                                title="Remove HR verification & reset for BGV vendor re-check"
                                onClick={() => resetVerifyMut.mutate({
                                  rid: activeReq.id,
                                  code: d.code,
                                  reason: docRemark[d.code] || 'Verification removed by HR for BGV vendor re-verification.',
                                })}
                                className="px-2 py-1.5 rounded-lg border bg-slate-50 hover:bg-slate-200 text-slate-700 text-[10.5px] font-bold transition shrink-0"
                                style={{ borderColor: 'var(--hs-border)' }}
                              >
                                Reset
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          )}
        </div>
      ) : tab === 'bgv' ? (
        <div className="space-y-3.5">
          {!isBgvEditor && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-indigo-950">
              <span>
                <strong>View-Only Mode (HR / Hiring Team):</strong> Only the assigned <strong>BGV Officer</strong> can edit checks, upload Initial/Final reports, or change BGV statuses. Login details are automatically emailed upon assignment.
              </span>
              <Badge tone="indigo">Read-Only for HR</Badge>
            </div>
          )}
          {filteredBgvReqs.length === 0 ? (
            <Card className="p-8 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
              {bgvFilter === 'all'
                ? 'No active BGV cases assigned yet.'
                : 'No BGV cases match this filter. Click Assigned Cases above to view all.'}
            </Card>
          ) : (
            <div className="grid lg:grid-cols-12 gap-4 items-start">
              {/* Left Compact BGV Case Queue */}
              <Card className="lg:col-span-4 p-0 overflow-hidden lg:sticky lg:top-4">
                <div className="px-4 py-2.5 border-b flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                  <span>BGV Queue ({filteredBgvReqs.length})</span>
                  {bgvFilter !== 'all' && (
                    <button type="button" onClick={() => setBgvFilter('all')} className="text-indigo-700 hover:underline normal-case">Reset</button>
                  )}
                </div>
                <div className="divide-y max-h-[70vh] overflow-y-auto" style={{ borderColor: 'var(--hs-border)' }}>
                  {filteredBgvReqs.map((item) => {
                    const ib = item.bgv;
                    const icats: any[] = ib.categories || [];
                    const iclear = icats.filter((c) => c.status === 'verified').length;
                    const ipct = icats.length ? Math.round((iclear / icats.length) * 100) : 0;
                    const isSel = activeBgvReq?.id === item.id;
                    const isOver = Boolean(ib.initial_overdue || ib.final_overdue);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedBgvId(item.id)}
                        className="w-full text-left px-4 py-3 space-y-1.5 transition hover:bg-slate-50"
                        style={isSel ? { backgroundColor: '#ECFDF5', borderLeft: '3px solid #059669' } : { borderLeft: '3px solid transparent' }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-num text-[10.5px] font-extrabold text-emerald-700">{ib.bgv_request_id}</span>
                          <div className="flex items-center gap-1">
                            {isOver && <Badge tone="rose">Overdue</Badge>}
                            <Badge tone={toneForStage(ib.status)}>{ib.status === 'Initial Report Pending' ? 'Initial Due' : ib.status}</Badge>
                          </div>
                        </div>
                        <div>
                          <div className="font-extrabold text-xs text-slate-900 truncate">{item.candidate_name}</div>
                          <div className="text-[10.5px] text-slate-500 truncate">
                            EMP {ib.employee_id} · {ib.assigned_team}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div className="h-full rounded-full" style={{ width: `${ipct}%`, backgroundColor: ipct === 100 ? '#059669' : '#0284C7' }} />
                          </div>
                          <span className="text-[10px] font-mono-num font-bold text-slate-600">{iclear}/{icats.length}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>

              {/* Right Active BGV Case Workspace */}
              {activeBgvReq && (() => {
                const r = activeBgvReq;
                const bgv = r.bgv;
                const cats: any[] = bgv.categories || [];
                const clearedCount = cats.filter((c) => c.status === 'verified').length;
                const progressPct = cats.length ? Math.round((clearedCount / cats.length) * 100) : 0;
                const uploadedDocs = (r.documents || []).flatMap((d: any) =>
                  (d.files || (d.current_version ? [d.current_version] : [])).map((f: any) => ({ ...f, doc_name: d.name, doc_code: d.code }))
                );
                return (
                <Card className="lg:col-span-8 p-5 space-y-4">
                  {/* Top Header & Primary Actions */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono-num text-sm font-extrabold text-indigo-700">{bgv.bgv_request_id}</span>
                        <Badge tone={toneForStage(bgv.status)}>{bgv.status}</Badge>
                        <Badge tone={bgv.assignee_type === 'vendor' ? 'indigo' : 'orchid'}>
                          {bgv.assignee_type === 'vendor' ? 'External BGV Vendor' : 'Internal Officer'}
                        </Badge>
                        <Badge tone={bgv.priority === 'express' ? 'saffron' : 'neutral'}>
                          {String(bgv.priority || 'standard').toUpperCase()} SLA
                        </Badge>
                        {bgv.delegated_without_hr_precheck && <Badge tone="saffron">Delegated Directly</Badge>}
                        {bgv.escalated && <Badge tone="rose"><AlertTriangle className="w-3 h-3" /> Escalated</Badge>}
                      </div>
                      <div className="text-xs mt-1" style={{ color: 'var(--hs-muted)' }}>
                        <strong>{r.candidate_name}</strong> · Employee ID <strong>{bgv.employee_id}</strong> · Request ID <strong>{bgv.recruitment_request_id}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {isBgvEditor ? (
                        <>
                          <select value={bgv.status} onChange={(e) => bgvStatusMut.mutate({ rid: r.id, status: e.target.value })} className="px-2.5 py-1.5 rounded-lg border text-xs font-bold" style={inputStyle}>
                            {(stages.bgv || []).map((st: string) => <option key={st} value={st}>{st}</option>)}
                          </select>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              const ir = bgv.initial_report || {};
                              setReportTargetReq(r);
                              setSelectedId(r.id);
                              setInitReport({
                                preliminary_outcome: ir.preliminary_outcome || 'Green – Preliminary Clear',
                                risk_rating: ir.risk_rating || 'low',
                                preliminary_findings: ir.preliminary_findings || '',
                                discrepancies: ir.discrepancies || '',
                                evidence_ref: ir.evidence_ref || '',
                                agency_ref: ir.agency_ref || '',
                                verifier_name: ir.verifier_name || user?.full_name || '',
                                expected_completion_date: ir.expected_completion_date || bgv.final_target_date || '',
                                remarks: ir.remarks || '',
                                completed_checks: ir.completed_checks || ['IDENTITY'],
                                pending_checks: ir.pending_checks || [],
                              });
                              setInitReportModal(true);
                            }}
                          >
                            Initial Report
                          </Button>
                          <Button
                            size="sm"
                            variant="saffron"
                            onClick={() => {
                              const fr = bgv.final_report || {};
                              setReportTargetReq(r);
                              setSelectedId(r.id);
                              setFinReport({
                                outcome: fr.outcome || 'Green – Successfully Verified',
                                risk_rating: fr.risk_rating || 'low',
                                joining_recommendation: fr.joining_recommendation || 'cleared_to_join',
                                completed_checks: fr.completed_checks || (bgv.categories || []).map((c: any) => c.code),
                                findings_summary: fr.findings_summary || '',
                                discrepancies: fr.discrepancies || '',
                                evidence_ref: fr.evidence_ref || '',
                                agency_name: fr.agency_name || bgv.vendor_name || bgv.assigned_team || '',
                                agency_ref: fr.agency_ref || '',
                                completion_date: fr.completion_date || new Date().toISOString().slice(0, 10),
                                verifier_name: fr.verifier_name || user?.full_name || '',
                                remarks: fr.remarks || '',
                              });
                              setFinReportModal(true);
                            }}
                          >
                            Final Report
                          </Button>
                        </>
                      ) : (
                        <Badge tone="neutral">BGV Edit Locked (View Only)</Badge>
                      )}
                      <Button size="sm" variant="outline" onClick={() => printBgvDossier(r)}>
                        Print Dossier
                      </Button>
                    </div>
                  </div>

                  {/* Assigned BGV Vendor / Selected Person Banner */}
                  <div className="rounded-xl border p-3.5 bg-indigo-50/50 border-indigo-200 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="font-extrabold text-indigo-950">
                        Assigned to: {bgv.assigned_team} · Officer: {bgv.responsible_officer}
                      </div>
                      <div className="text-[11px] text-indigo-900/80">
                        Email: <strong>{bgv.assignee_email || '—'}</strong> · Package: {bgv.verification_type}
                        {bgv.instructions ? ` · Notes: ${bgv.instructions}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <Button size="sm" variant="outline" onClick={() => openBgvAssign(r, 'reassign')}>
                        Reassign Vendor / Person
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        loading={recallBgvMut.isPending}
                        onClick={() => {
                          if (window.confirm(`Recall / remove BGV assignment ${bgv.bgv_request_id} for ${r.candidate_name} and return to Document Verification?`)) {
                            recallBgvMut.mutate(r.id);
                          }
                        }}
                      >
                        Remove / Recall BGV
                      </Button>
                    </div>
                  </div>

                  {/* Norms Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span>Verification Norms Progress ({clearedCount}/{cats.length} Checks Verified Clear)</span>
                      <span className="font-mono-num text-indigo-700">{progressPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full rounded-full transition-all" style={{ width: `${progressPct}%`, background: progressPct === 100 ? '#059669' : '#4f46e5' }} />
                    </div>
                  </div>

                  {/* SLA Countdowns + Uploaded Report File Chips */}
                  <div className="grid md:grid-cols-2 gap-3">
                    <div className={`rounded-xl border p-3 space-y-1.5 ${bgv.initial_overdue ? 'bg-rose-50 border-rose-300' : 'bg-slate-50 border-slate-200'}`}>
                      <div className="flex items-center justify-between text-xs font-extrabold">
                        <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Initial Report SLA (2–3 days)</span>
                        <Badge tone={toneForStage(bgv.initial_sla_status)}>{bgv.initial_sla_status}</Badge>
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                        Target: {bgv.initial_target_date} · Max: {bgv.initial_due_date} · {bgv.initial_days_remaining < 0 ? `${Math.abs(bgv.initial_days_remaining)}d OVERDUE` : `${bgv.initial_days_remaining}d left`}
                      </div>
                      {bgv.initial_report && (
                        <div className="text-[11px] space-y-1 pt-1 border-t border-slate-200/80">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {bgv.initial_report.preliminary_outcome && <Badge tone="jade">{bgv.initial_report.preliminary_outcome}</Badge>}
                            {bgv.initial_report.risk_rating && <Badge tone={bgv.initial_report.risk_rating === 'high' ? 'rose' : bgv.initial_report.risk_rating === 'medium' ? 'saffron' : 'neutral'}>Risk: {bgv.initial_report.risk_rating}</Badge>}
                          </div>
                          {bgv.initial_report.preliminary_findings && <div className="font-semibold text-emerald-900">{bgv.initial_report.preliminary_findings}</div>}
                          {(bgv.initial_report.files || []).length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {bgv.initial_report.files.map((f: any) => (
                                <button key={f.file_id} type="button" onClick={() => openBgvReportFile(r.id, f.file_id, f.file_name)} className="px-2 py-0.5 rounded border bg-white text-[10px] font-bold text-indigo-700 hover:bg-indigo-50">
                                  📄 {f.file_name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    <div className={`rounded-xl border p-3 space-y-1.5 ${bgv.final_overdue ? 'bg-rose-50 border-rose-300' : 'bg-slate-50 border-slate-200'}`}>
                      <div className="flex items-center justify-between text-xs font-extrabold">
                        <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Final Report SLA (30–45 days)</span>
                        <Badge tone={toneForStage(bgv.final_sla_status)}>{bgv.final_sla_status}</Badge>
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                        Target: {bgv.final_target_date} · Max: {bgv.final_due_date} · {bgv.final_days_remaining < 0 ? `${Math.abs(bgv.final_days_remaining)}d OVERDUE` : `${bgv.final_days_remaining}d left`}
                      </div>
                      {bgv.final_report && (
                        <div className="text-[11px] space-y-1 pt-1 border-t border-slate-200/80">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Badge tone="indigo">{bgv.final_outcome || bgv.final_report.outcome}</Badge>
                            {bgv.final_report.risk_rating && <Badge tone={bgv.final_report.risk_rating === 'high' ? 'rose' : bgv.final_report.risk_rating === 'medium' ? 'saffron' : 'neutral'}>Risk: {bgv.final_report.risk_rating}</Badge>}
                            {bgv.final_report.joining_recommendation && <Badge tone={bgv.final_report.joining_recommendation === 'do_not_proceed' ? 'rose' : 'jade'}>{String(bgv.final_report.joining_recommendation).replace(/_/g, ' ')}</Badge>}
                          </div>
                          {bgv.final_report.findings_summary && <div className="font-semibold text-indigo-900">{bgv.final_report.findings_summary}</div>}
                          {(bgv.final_report.files || []).length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {bgv.final_report.files.map((f: any) => (
                                <button key={f.file_id} type="button" onClick={() => openBgvReportFile(r.id, f.file_id, f.file_name)} className="px-2 py-0.5 rounded border bg-white text-[10px] font-bold text-indigo-700 hover:bg-indigo-50">
                                  📄 {f.file_name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Interactive 7-Norm Verification Matrix */}
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {cats.map((cat: any) => {
                      const dKey = `${r.id}:${cat.code}`;
                      const draft = catDraft[dKey] || { status: cat.status || 'pending', result_note: cat.result_note || '' };
                      return (
                        <div key={cat.code} className="rounded-xl border p-3 text-[11px] space-y-2" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <strong className="block truncate">{cat.label}</strong>
                              <span className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{cat.legal_note}{cat.updated_by ? ` · By ${cat.updated_by}` : ''}</span>
                            </div>
                            <Badge tone={cat.status === 'verified' ? 'jade' : cat.status === 'adverse' ? 'rose' : cat.status === 'discrepancy' ? 'saffron' : 'neutral'}>
                              {String(cat.status).replace(/_/g, ' ')}
                            </Badge>
                          </div>
                          {isBgvEditor ? (
                            <div className="flex gap-1.5 items-center">
                              <select
                                value={draft.status}
                                onChange={(e) => setCatDraft((prev) => ({ ...prev, [dKey]: { ...draft, status: e.target.value } }))}
                                className="px-2 py-1 rounded-lg border bg-white text-[10.5px] font-bold"
                                style={{ borderColor: 'var(--hs-border)' }}
                              >
                                {BGV_CHECK_OPTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                              </select>
                              <input
                                value={draft.result_note}
                                onChange={(e) => setCatDraft((prev) => ({ ...prev, [dKey]: { ...draft, result_note: e.target.value } }))}
                                placeholder="Check remarks / ref #…"
                                className="flex-1 min-w-0 px-2 py-1 rounded-lg border bg-white text-[10.5px]"
                                style={{ borderColor: 'var(--hs-border)' }}
                              />
                              <Button
                                size="sm"
                                variant="outline"
                                loading={updateCatMut.isPending}
                                onClick={() => updateCatMut.mutate({ rid: r.id, cat_code: cat.code, status: draft.status, result_note: draft.result_note })}
                              >
                                Save
                              </Button>
                            </div>
                          ) : (
                            <div className="text-[10.5px] text-slate-600">
                              {cat.result_note ? <span><strong>Note:</strong> {cat.result_note}</span> : <span className="opacity-60">Awaiting BGV Officer verification</span>}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Proceed as per Norms — BGV Officer Decision Controls (View-Only for HR / Hiring) */}
                  <div className="rounded-xl border p-3.5 space-y-2.5" style={{ backgroundColor: 'var(--hs-jade-soft)', borderColor: 'color-mix(in srgb, var(--hs-jade) 30%, transparent)' }}>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-extrabold">
                        {isBgvEditor ? 'Proceed as per Norms — Final BGV Officer Decision' : 'BGV Compliance Outcome (View Only)'}
                      </span>
                      {bgv.final_outcome ? <Badge tone="indigo">{bgv.final_outcome}</Badge> : <Badge tone="neutral">Pending BGV Officer</Badge>}
                    </div>
                    {isBgvEditor ? (
                      <>
                        <input
                          value={decisionNote[r.id] || ''}
                          onChange={(e) => setDecisionNote((prev) => ({ ...prev, [r.id]: e.target.value }))}
                          placeholder="Compliance remarks / decision justification (logged in audit trail)…"
                          className="w-full px-3 py-1.5 rounded-lg border bg-white text-xs"
                          style={{ borderColor: 'var(--hs-border)' }}
                        />
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="jade" loading={bgvDecisionMut.isPending} onClick={() => bgvDecisionMut.mutate({ rid: r.id, action: 'clear', remarks: decisionNote[r.id] || 'All norms cleared.' })}>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Clear &amp; Confirm Joining
                          </Button>
                          <Button size="sm" variant="saffron" loading={bgvDecisionMut.isPending} onClick={() => bgvDecisionMut.mutate({ rid: r.id, action: 'clarification', remarks: decisionNote[r.id] || 'Clarification requested.' })}>
                            Request Clarification
                          </Button>
                          <Button size="sm" variant="danger" loading={bgvDecisionMut.isPending} onClick={() => bgvDecisionMut.mutate({ rid: r.id, action: 'discrepancy', remarks: decisionNote[r.id] || 'Flagged for compliance review.' })}>
                            Flag Discrepancy
                          </Button>
                          <Button size="sm" variant="outline" loading={bgvDecisionMut.isPending} onClick={() => bgvDecisionMut.mutate({ rid: r.id, action: 'close', remarks: decisionNote[r.id] || 'BGV case closed.' })}>
                            Close Case
                          </Button>
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] text-slate-700">
                        {bgv.decision_remarks
                          ? <><strong>Decision Remarks:</strong> {bgv.decision_remarks} {bgv.decision_by ? `(by ${bgv.decision_by})` : ''}</>
                          : 'Assigned BGV Officer will submit the final compliance decision after verifying all norms. Login details were emailed to the assigned officer.'}
                      </div>
                    )}
                  </div>

                  {/* Auto-Provisioned Employee HRMS Account Card */}
                  {r.hrms_account && (
                    <div className="rounded-xl border border-emerald-300 bg-emerald-50/90 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <div className="font-extrabold text-emerald-950 inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Employee HRMS Account Active (Auto-Created on BGV Clear)
                        </div>
                        <div className="text-[11px] text-emerald-900 font-mono-num">
                          EMP ID: <strong>{r.hrms_account.employee_id}</strong> · Login: <strong>{r.hrms_account.work_email}</strong> · Password: <strong>{r.hrms_account.default_password}</strong>
                        </div>
                        <div className="text-[10.5px] text-emerald-800/80">
                          Joining: {r.hrms_account.date_of_joining} · Synced to Employee HRMS, Team Management &amp; Master Admin
                        </div>
                      </div>
                      <a
                        href={r.hrms_account.portal_url || 'http://127.0.0.1:5196/'}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition"
                      >
                        Open HRMS Portal ↗
                      </a>
                    </div>
                  )}

                  {/* Candidate Uploaded Documents (Read-Only View for BGV Inspection) */}
                  {uploadedDocs.length > 0 && (
                    <div className="border-t pt-3 space-y-2" style={{ borderColor: 'var(--hs-border)' }}>
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                        Submitted Candidate Documents ({uploadedDocs.length} files — Read-Only Inspection)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {uploadedDocs.map((f: any, fi: number) => (
                          <button
                            key={f.file_id || fi}
                            type="button"
                            onClick={async () => {
                              if (!f.file_id) return;
                              try {
                                const token = getAccessToken();
                                const resp = await fetch(`${API_BASE}/employers/lifecycle/requests/${r.id}/documents/files/${f.file_id}`, {
                                  headers: token ? { Authorization: `Bearer ${token}` } : {},
                                });
                                if (!resp.ok) throw new Error('File preview unavailable');
                                const blob = await resp.blob();
                                const url = URL.createObjectURL(blob);
                                window.open(url, '_blank');
                                setTimeout(() => URL.revokeObjectURL(url), 60000);
                              } catch (e: any) {
                                toast(e.message || 'Could not open file', 'error');
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border bg-white text-[11px] font-semibold hover:border-emerald-400 hover:bg-emerald-50 transition"
                            style={{ borderColor: 'var(--hs-border)' }}
                          >
                            <span className="font-bold text-slate-800">{f.doc_code}:</span>
                            <span className="truncate max-w-[150px] text-indigo-700">{f.file_name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Assignment / Reassignment Audit Trail */}
                  {(bgv.reassignment_history || []).length > 0 && (
                    <div className="border-t pt-2.5 space-y-1 text-[10.5px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                      <div className="font-extrabold uppercase tracking-wider text-[10px]">Assignment &amp; Reassignment History</div>
                      {bgv.reassignment_history.slice(0, 4).map((rh: any, idx: number) => (
                        <div key={idx}>
                          <strong className="capitalize">{rh.action}</strong> → <strong>{rh.assigned_team}</strong> ({rh.responsible_officer}) by {rh.by} · {formatDate(rh.at)}{rh.reason ? ` — ${rh.reason}` : ''}
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
                );
              })()}
            </div>
          )}
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-4">
          {/* Config */}
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Company Code, Employee ID Sequence &amp; BGV SLAs</h3>
              <Button size="sm" variant="jade" loading={cfgMut.isPending} onClick={() => cfgMut.mutate()}><Save className="w-3.5 h-3.5" /> Save</Button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1"><span className="font-bold">Company Code Prefix</span><input value={cfgDraft.company_code || ''} onChange={(e) => setCfgDraft({ ...cfgDraft, company_code: e.target.value.toUpperCase() })} className={`${inputCls} font-mono-num`} style={inputStyle} /></label>
              <label className="space-y-1"><span className="font-bold">Next Employee ID Preview</span><div className="px-3 py-2 rounded-xl border font-mono-num font-extrabold text-emerald-700 bg-emerald-50 border-emerald-200">{nextEmpPreview}</div></label>
              <label className="space-y-1"><span className="font-bold">SLA Calculation Mode</span>
                <select value={cfgDraft.sla_mode || 'calendar_days'} onChange={(e) => setCfgDraft({ ...cfgDraft, sla_mode: e.target.value })} className={inputCls} style={inputStyle}>
                  <option value="calendar_days">Calendar Days</option>
                  <option value="working_days">Working Days (Mon–Fri)</option>
                </select>
              </label>
              <label className="space-y-1"><span className="font-bold">Doc Submission Deadline (days)</span><input type="number" value={cfgDraft.doc_submission_days ?? 7} onChange={(e) => setCfgDraft({ ...cfgDraft, doc_submission_days: Number(e.target.value) })} className={inputCls} style={inputStyle} /></label>
              <label className="space-y-1"><span className="font-bold">Initial BGV Target / Max (days)</span><div className="flex gap-2"><input type="number" value={cfgDraft.initial_target_days ?? 2} onChange={(e) => setCfgDraft({ ...cfgDraft, initial_target_days: Number(e.target.value) })} className={inputCls} style={inputStyle} /><input type="number" value={cfgDraft.initial_max_days ?? 3} onChange={(e) => setCfgDraft({ ...cfgDraft, initial_max_days: Number(e.target.value) })} className={inputCls} style={inputStyle} /></div></label>
              <label className="space-y-1"><span className="font-bold">Final BGV Target / Max (days)</span><div className="flex gap-2"><input type="number" value={cfgDraft.final_target_days ?? 30} onChange={(e) => setCfgDraft({ ...cfgDraft, final_target_days: Number(e.target.value) })} className={inputCls} style={inputStyle} /><input type="number" value={cfgDraft.final_max_days ?? 45} onChange={(e) => setCfgDraft({ ...cfgDraft, final_max_days: Number(e.target.value) })} className={inputCls} style={inputStyle} /></div></label>
            </div>
            <div className="pt-2 border-t text-xs space-y-1" style={{ borderColor: 'var(--hs-border)' }}>
              <div className="font-extrabold">Document Checklist ({(cfgDraft.doc_checklist || []).length}) — Toggle Mandatory</div>
              <div className="grid sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto">
                {(cfgDraft.doc_checklist || []).map((dc: any, idx: number) => (
                  <label key={dc.code} className="flex items-center gap-2 p-1.5 rounded-lg border text-[11px]" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <input type="checkbox" checked={!!dc.mandatory} onChange={(e) => {
                      const next = [...cfgDraft.doc_checklist];
                      next[idx] = { ...next[idx], mandatory: e.target.checked };
                      setCfgDraft({ ...cfgDraft, doc_checklist: next });
                    }} />
                    <span className="truncate font-semibold">{dc.name}</span>
                  </label>
                ))}
              </div>
            </div>
          </Card>

          {/* Emails & Audit Logs */}
          <div className="space-y-4">
            <Card className="p-5 space-y-2 max-h-72 overflow-y-auto">
              <div className="flex items-center justify-between"><h3 className="text-sm font-extrabold">Queued Notification Emails ({(data?.emails || []).length})</h3><span className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>Last scheduler: {data?.scheduler_last_run ? formatDate(data.scheduler_last_run) : 'Never'}</span></div>
              {(data?.emails || []).map((em: any) => (
                <div key={em.id} className="p-2.5 rounded-xl border text-[11px] space-y-0.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="flex items-center justify-between gap-2"><strong className="truncate">{em.subject}</strong><Badge tone="neutral">{em.ref_id}</Badge></div>
                  <div style={{ color: 'var(--hs-muted)' }}>To: {em.to_email} · {em.status}</div>
                </div>
              ))}
            </Card>
            <Card className="p-5 space-y-2 max-h-72 overflow-y-auto">
              <h3 className="text-sm font-extrabold">Immutable Audit Logs ({(data?.audit_logs || []).length})</h3>
              {(data?.audit_logs || []).map((a: any) => (
                <div key={a.id} className="p-2 rounded-lg border text-[11px] flex items-start justify-between gap-2" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div><strong>{a.action}</strong> — {a.summary}<div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>By {a.actor} · Ref {a.entity_id}</div></div>
                  <span className="text-[10px] shrink-0" style={{ color: 'var(--hs-muted)' }}>{formatDate(a.timestamp)}</span>
                </div>
              ))}
            </Card>
          </div>
        </div>
      )}

      {/* Modal: New Request ID */}
      {showNewReqModal && (
        <Modal title="Initiate Recruitment Request ID" onClose={() => setShowNewReqModal(false)}>
          <div className="space-y-3 text-xs">
            <input value={newReqForm.candidate_name} onChange={(e) => setNewReqForm({ ...newReqForm, candidate_name: e.target.value })} placeholder="Candidate Full Name" className={inputCls} style={inputStyle} />
            <input value={newReqForm.candidate_email} onChange={(e) => setNewReqForm({ ...newReqForm, candidate_email: e.target.value })} placeholder="Candidate Email" className={inputCls} style={inputStyle} />
            <input value={newReqForm.job_title} onChange={(e) => setNewReqForm({ ...newReqForm, job_title: e.target.value })} placeholder="Job Opening Title" className={inputCls} style={inputStyle} />
            <input value={newReqForm.remarks} onChange={(e) => setNewReqForm({ ...newReqForm, remarks: e.target.value })} placeholder="Candidate-visible initiation remarks" className={inputCls} style={inputStyle} />
            <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setShowNewReqModal(false)}>Cancel</Button><Button size="sm" variant="saffron" loading={newReqMut.isPending} onClick={() => newReqMut.mutate()}>Generate Request ID</Button></div>
          </div>
        </Modal>
      )}

      {/* Modal: Release Offer */}
      {showOfferModal && activeReq && (
        <Modal title={`Release Offer / Appointment Letter — ${activeReq.candidate_name}`} onClose={() => setShowOfferModal(false)}>
          <div className="space-y-3 text-xs max-h-[75vh] overflow-y-auto pr-1">
            {/* Employer Template Selector (10–15 Page MNC Format) */}
            <div className="rounded-xl border p-3 space-y-1.5" style={{ backgroundColor: 'var(--hs-indigo-soft)', borderColor: 'color-mix(in srgb, var(--hs-indigo) 35%, transparent)' }}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-extrabold text-indigo-900">Select Offer Letter Template (10–15 Page MNC Standard)</span>
                <Link to="/offer-templates" className="text-[10.5px] font-extrabold text-indigo-700 hover:underline">
                  Manage Templates →
                </Link>
              </div>
              <select
                value={offerForm.template_id}
                onChange={(e) => setOfferForm({ ...offerForm, template_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border text-xs font-bold bg-white outline-none"
                style={{ borderColor: 'var(--hs-border)' }}
              >
                {offerTemplates.length === 0 ? (
                  <option value="">MNC Standard 12-Page Offer Pack (Auto-Default)</option>
                ) : (
                  offerTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} — {(t.pages || []).length} Pages ({t.version || 'v2.0'}){t.is_default ? ' · Default' : ''}
                    </option>
                  ))
                )}
              </select>
              {(() => {
                const sel = offerTemplates.find((t) => t.id === offerForm.template_id) || offerTemplates[0];
                if (!sel) return null;
                return (
                  <div className="text-[10.5px] text-indigo-800/90 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                      <span><strong>Pages:</strong> {(sel.pages || []).length} (incl. Annexures A–D)</span>
                      <span><strong>HR Sig:</strong> {sel.hr_signature_data_url ? '✓ Uploaded' : 'Not set'}</span>
                      <span><strong>Owner Sig:</strong> {sel.owner_signature_data_url ? '✓ Uploaded' : 'Not set'}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openSelectedTemplatePdf(activeReq, sel)}
                        className="font-extrabold text-emerald-700 hover:underline"
                      >
                        Open {(sel.pages || []).length}-Page PDF ↗
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowOfferPreview(true)}
                        className="font-extrabold text-indigo-700 hover:underline"
                      >
                        Preview Selected Template →
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
            {activeReq.hr_terms && (
              <div className="rounded-xl border px-3 py-2 bg-emerald-50 border-emerald-200 text-emerald-900 text-[11px]">
                <strong>Pre-filled from HR Interview Discussion</strong> ({activeReq.hr_terms.updated_by || 'HR'}). You can review or adjust before releasing.
              </div>
            )}
            <label className="block space-y-1"><span className="font-bold">Designation</span>
              <input value={offerForm.designation} onChange={(e) => setOfferForm({ ...offerForm, designation: e.target.value })} placeholder="Designation" className={inputCls} style={inputStyle} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1"><span className="font-bold">Total Annual CTC (INR)</span>
                <input type="number" value={offerForm.compensation_annual} onChange={(e) => setOfferForm({ ...offerForm, compensation_annual: Number(e.target.value) })} className={inputCls} style={inputStyle} />
              </label>
              <label className="space-y-1"><span className="font-bold">Fixed CTC (INR)</span>
                <input type="number" value={offerForm.fixed_ctc_annual} onChange={(e) => setOfferForm({ ...offerForm, fixed_ctc_annual: e.target.value })} placeholder="Optional" className={inputCls} style={inputStyle} />
              </label>
              <label className="space-y-1"><span className="font-bold">Variable Pay (INR)</span>
                <input type="number" value={offerForm.variable_pay_annual} onChange={(e) => setOfferForm({ ...offerForm, variable_pay_annual: e.target.value })} placeholder="Optional" className={inputCls} style={inputStyle} />
              </label>
              <label className="space-y-1"><span className="font-bold">Joining Bonus (INR)</span>
                <input type="number" value={offerForm.joining_bonus_annual} onChange={(e) => setOfferForm({ ...offerForm, joining_bonus_annual: e.target.value })} placeholder="Optional" className={inputCls} style={inputStyle} />
              </label>
              <label className="space-y-1"><span className="font-bold">Joining Date</span><input type="date" value={offerForm.joining_date} onChange={(e) => setOfferForm({ ...offerForm, joining_date: e.target.value })} className={inputCls} style={inputStyle} /></label>
              <label className="space-y-1"><span className="font-bold">Validity Date</span><input type="date" value={offerForm.validity_date} onChange={(e) => setOfferForm({ ...offerForm, validity_date: e.target.value })} className={inputCls} style={inputStyle} /></label>
              <label className="space-y-1"><span className="font-bold">Work Location</span><input value={offerForm.work_location} onChange={(e) => setOfferForm({ ...offerForm, work_location: e.target.value })} placeholder="Work Location" className={inputCls} style={inputStyle} /></label>
              <div className="grid grid-cols-2 gap-1.5">
                <label className="space-y-1"><span className="font-bold">Probation (m)</span><input type="number" value={offerForm.probation_months} onChange={(e) => setOfferForm({ ...offerForm, probation_months: Number(e.target.value) })} className={inputCls} style={inputStyle} /></label>
                <label className="space-y-1"><span className="font-bold">Notice (d)</span><input type="number" value={offerForm.notice_period_days} onChange={(e) => setOfferForm({ ...offerForm, notice_period_days: Number(e.target.value) })} className={inputCls} style={inputStyle} /></label>
              </div>
            </div>
            <label className="block space-y-1"><span className="font-bold">Benefits &amp; Perks</span>
              <textarea rows={2} value={offerForm.benefits} onChange={(e) => setOfferForm({ ...offerForm, benefits: e.target.value })} placeholder="Health insurance, PF, gratuity, hybrid WFH, learning budget…" className={inputCls} style={inputStyle} />
            </label>
            <label className="block space-y-1"><span className="font-bold">Employment Terms</span>
              <textarea rows={2} value={offerForm.employment_terms} onChange={(e) => setOfferForm({ ...offerForm, employment_terms: e.target.value })} placeholder="Offer contingent upon successful document & BGV verification." className={inputCls} style={inputStyle} />
            </label>
            <div className="flex flex-wrap justify-between items-center gap-2 pt-1">
              <Button size="sm" variant="outline" onClick={() => setShowOfferPreview(true)}>
                <Eye className="w-3.5 h-3.5" /> Preview Offer
              </Button>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setShowOfferModal(false)}>Cancel</Button>
                <Button
                  size="sm"
                  variant="jade"
                  loading={releaseOfferMut.isPending}
                  onClick={() => releaseOfferMut.mutate({
                  rid: activeReq.id,
                  body: {
                    ...offerForm,
                    fixed_ctc_annual: offerForm.fixed_ctc_annual === '' ? null : Number(offerForm.fixed_ctc_annual),
                    variable_pay_annual: offerForm.variable_pay_annual === '' ? null : Number(offerForm.variable_pay_annual),
                    joining_bonus_annual: offerForm.joining_bonus_annual === '' ? null : Number(offerForm.joining_bonus_annual),
                    probation_months: Number(offerForm.probation_months),
                    notice_period_days: Number(offerForm.notice_period_days),
                  },
                })}
              >
                Release Offer Letter
              </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal: Live Offer Letter Preview */}
      {showOfferPreview && activeReq && (() => {
        const selTpl = getSelectedOfferTemplate();
        const accent = selTpl?.accent_color || '#1E40AF';
        const totalInr = Number(offerForm.compensation_annual || 0);
        const fixedInr = offerForm.fixed_ctc_annual === '' ? Math.round(totalInr * 0.9) : Number(offerForm.fixed_ctc_annual);
        const varInr = offerForm.variable_pay_annual === '' ? Math.max(0, totalInr - fixedInr) : Number(offerForm.variable_pay_annual);
        const bonusInr = offerForm.joining_bonus_annual === '' ? 0 : Number(offerForm.joining_bonus_annual);
        const rawLen = (selTpl?.pages || []).length;
        const secSet = new Set((selTpl?.pages || []).map((p: any) => p.section_code));
        const pdfPageCount = rawLen > 0 ? rawLen + (secSet.has('ANNEXURE_C') ? 0 : 1) + (secSet.has('ANNEXURE_D') ? 0 : 1) : 1;
        return (
          <Modal title={`Offer Preview — ${activeReq.candidate_name}`} onClose={() => setShowOfferPreview(false)}>
            <div className="space-y-4 text-xs max-h-[78vh] overflow-y-auto pr-1">
              {offerTemplates.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 bg-slate-50" style={{ borderColor: 'var(--hs-border)' }}>
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">Selected Template</span>
                  <select
                    value={offerForm.template_id || selTpl?.id || ''}
                    onChange={(e) => setOfferForm({ ...offerForm, template_id: e.target.value })}
                    className="px-2.5 py-1.5 rounded-lg border text-xs font-bold bg-white outline-none max-w-full"
                    style={{ borderColor: 'var(--hs-border)' }}
                  >
                    {offerTemplates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} — {(t.pages || []).length} Pages ({t.version || 'v2.0'}){t.is_default ? ' · Default' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="rounded-2xl border overflow-hidden bg-white shadow-sm" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="h-2 w-full" style={{ backgroundColor: accent }} />
                <div className="p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--hs-border)' }}>
                    <div>
                      <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                        {selTpl ? `${selTpl.name} · ${(selTpl.pages || []).length} Pages (${selTpl.version || 'v2.0'})` : 'MNC Standard 12-Page Offer Pack'}
                      </div>
                      <h3 className="text-lg font-black text-slate-900 mt-0.5">Offer &amp; Appointment Letter</h3>
                      <div className="text-[11px] font-mono-num text-indigo-700 font-bold">{activeReq.recruitment_request_id}</div>
                    </div>
                    <Badge tone="jade">Draft Preview</Badge>
                  </div>

                  <div className="space-y-1.5 text-slate-700 leading-relaxed">
                    <p>Dear <strong>{activeReq.candidate_name}</strong>,</p>
                    <p>
                      We are pleased to offer you the position of <strong>{offerForm.designation || activeReq.job_title}</strong>
                      {offerForm.work_location ? <> based in <strong>{offerForm.work_location}</strong></> : null}.
                      {offerForm.joining_date ? <> Your expected date of joining is <strong>{offerForm.joining_date}</strong>.</> : null}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-600">
                      Compensation Summary (Annual INR)
                    </div>
                    <div className="divide-y divide-slate-100 font-mono-num">
                      <div className="px-3 py-2 flex justify-between"><span className="font-sans text-slate-600">Fixed Annual CTC</span><strong>₹{fixedInr.toLocaleString('en-IN')}</strong></div>
                      <div className="px-3 py-2 flex justify-between"><span className="font-sans text-slate-600">Variable Pay</span><strong>₹{varInr.toLocaleString('en-IN')}</strong></div>
                      {bonusInr > 0 && (
                        <div className="px-3 py-2 flex justify-between"><span className="font-sans text-slate-600">Joining Bonus</span><strong>₹{bonusInr.toLocaleString('en-IN')}</strong></div>
                      )}
                      <div className="px-3 py-2.5 flex justify-between bg-indigo-50/70 text-indigo-950 font-black">
                        <span className="font-sans">Total Annual CTC</span>
                        <span>₹{totalInr.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[9.5px] uppercase font-bold text-slate-400">Probation</div>
                      <div className="font-extrabold text-slate-900">{offerForm.probation_months} months</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[9.5px] uppercase font-bold text-slate-400">Notice Period</div>
                      <div className="font-extrabold text-slate-900">{offerForm.notice_period_days} days</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-[9.5px] uppercase font-bold text-slate-400">Valid Until</div>
                      <div className="font-extrabold text-slate-900">{offerForm.validity_date || '—'}</div>
                    </div>
                  </div>

                  {offerForm.benefits && (
                    <div>
                      <div className="text-[10px] uppercase font-extrabold text-slate-400 mb-0.5">Benefits &amp; Perks</div>
                      <p className="text-[11px] text-slate-600 whitespace-pre-wrap">{offerForm.benefits}</p>
                    </div>
                  )}
                  {offerForm.employment_terms && (
                    <div>
                      <div className="text-[10px] uppercase font-extrabold text-slate-400 mb-0.5">Employment Terms</div>
                      <p className="text-[11px] text-slate-600 whitespace-pre-wrap">{offerForm.employment_terms}</p>
                    </div>
                  )}

                  {selTpl && (selTpl.hr_signature_data_url || selTpl.owner_signature_data_url) && (
                    <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-200">
                      <div>
                        {selTpl.hr_signature_data_url && (
                          <img src={selTpl.hr_signature_data_url} alt="HR Signature" className="h-10 object-contain mb-1" />
                        )}
                        <div className="text-[10px] font-bold text-slate-500">HR Authorized Signatory</div>
                      </div>
                      <div>
                        {selTpl.owner_signature_data_url && (
                          <img src={selTpl.owner_signature_data_url} alt="Owner Signature" className="h-10 object-contain mb-1" />
                        )}
                        <div className="text-[10px] font-bold text-slate-500">Company Authorized Signatory</div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap justify-between items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openSelectedTemplatePdf(activeReq, selTpl)}
                >
                  Open {pdfPageCount}-Page PDF in New Tab ↗
                </Button>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setShowOfferPreview(false)}>Back to Edit</Button>
                  <Button
                    size="sm"
                    variant="jade"
                    loading={releaseOfferMut.isPending}
                    onClick={() => {
                      setShowOfferPreview(false);
                      releaseOfferMut.mutate({
                        rid: activeReq.id,
                        body: {
                          ...offerForm,
                          fixed_ctc_annual: offerForm.fixed_ctc_annual === '' ? null : Number(offerForm.fixed_ctc_annual),
                          variable_pay_annual: offerForm.variable_pay_annual === '' ? null : Number(offerForm.variable_pay_annual),
                          joining_bonus_annual: offerForm.joining_bonus_annual === '' ? null : Number(offerForm.joining_bonus_annual),
                          probation_months: Number(offerForm.probation_months),
                          notice_period_days: Number(offerForm.notice_period_days),
                        },
                      });
                    }}
                  >
                    Confirm &amp; Release Offer
                  </Button>
                </div>
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* Modal: Multi-Page MNC Offer / Appointment Letter Pack Viewer & PDF Print */}
      {showLetterModal && activeReq?.offer && (
        <OfferPackViewerModal
          offer={activeReq.offer}
          candidateName={activeReq.candidate_name}
          requestId={activeReq.recruitment_request_id}
          employeeId={activeReq.employee_id}
          companyName={data?.company_name}
          onClose={() => setShowLetterModal(false)}
        />
      )}

      {/* Modal: Initial BGV Report (Full Options + Real Multi-File Upload) */}
      {initReportModal && (reportTargetReq || activeReq) && (() => {
        const tgt = reportTargetReq || activeReq;
        const initFiles: any[] = tgt?.bgv?.initial_report?.files || [];
        return (
          <Modal title={`Initial BGV Report (2–3d SLA) — ${tgt.candidate_name}`} onClose={() => setInitReportModal(false)}>
            <div className="space-y-3 text-xs max-h-[75vh] overflow-y-auto pr-1">
              <div className="grid sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-bold">Preliminary Outcome</span>
                  <select value={initReport.preliminary_outcome} onChange={(e) => setInitReport({ ...initReport, preliminary_outcome: e.target.value })} className={inputCls} style={inputStyle}>
                    <option value="Green – Preliminary Clear">Green – Preliminary Clear</option>
                    <option value="Amber – Clarification / Pending Check">Amber – Clarification / Pending Check</option>
                    <option value="Red – Preliminary Discrepancy Found">Red – Preliminary Discrepancy Found</option>
                    <option value="In Progress – Partial Checks Done">In Progress – Partial Checks Done</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold">Risk Rating</span>
                  <select value={initReport.risk_rating} onChange={(e) => setInitReport({ ...initReport, risk_rating: e.target.value })} className={inputCls} style={inputStyle}>
                    <option value="low">Low Risk</option>
                    <option value="medium">Medium Risk</option>
                    <option value="high">High Risk</option>
                  </select>
                </label>
              </div>

              <div className="space-y-1">
                <span className="font-bold block">Completed Initial Checks ({initReport.completed_checks.length})</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {(tgt?.bgv?.categories || []).map((c: any) => {
                    const checked = initReport.completed_checks.includes(c.code);
                    return (
                      <label key={c.code} className="flex items-center gap-1.5 p-1.5 rounded-lg border cursor-pointer text-[10.5px]" style={{ backgroundColor: checked ? 'var(--hs-jade-soft)' : 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setInitReport((r) => ({
                            ...r,
                            completed_checks: e.target.checked ? [...r.completed_checks, c.code] : r.completed_checks.filter((x) => x !== c.code),
                          }))}
                        />
                        <span className="truncate font-semibold">{c.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1"><span className="font-bold">Preliminary Findings Summary</span>
                <textarea rows={2} value={initReport.preliminary_findings} onChange={(e) => setInitReport({ ...initReport, preliminary_findings: e.target.value })} placeholder="Summary across completed identity, address, education checks…" className={inputCls} style={inputStyle} />
              </label>
              <label className="block space-y-1"><span className="font-bold">Discrepancies / Clarifications</span>
                <input value={initReport.discrepancies} onChange={(e) => setInitReport({ ...initReport, discrepancies: e.target.value })} placeholder="None / details of any discrepancy…" className={inputCls} style={inputStyle} />
              </label>

              <div className="grid sm:grid-cols-2 gap-2.5">
                <label className="space-y-1"><span className="font-bold">Expected Final Completion Date</span>
                  <input type="date" value={initReport.expected_completion_date} onChange={(e) => setInitReport({ ...initReport, expected_completion_date: e.target.value })} className={inputCls} style={inputStyle} />
                </label>
                <label className="space-y-1"><span className="font-bold">Authorized Verifier Name</span>
                  <input value={initReport.verifier_name} onChange={(e) => setInitReport({ ...initReport, verifier_name: e.target.value })} placeholder="Verifier Name" className={inputCls} style={inputStyle} />
                </label>
                <label className="space-y-1"><span className="font-bold">Agency / Case Ref #</span>
                  <input value={initReport.agency_ref} onChange={(e) => setInitReport({ ...initReport, agency_ref: e.target.value })} placeholder="e.g. AB-2026-8812" className={inputCls} style={inputStyle} />
                </label>
                <label className="space-y-1"><span className="font-bold">Supporting Evidence Ref</span>
                  <input value={initReport.evidence_ref} onChange={(e) => setInitReport({ ...initReport, evidence_ref: e.target.value })} placeholder="Portal link or doc ID" className={inputCls} style={inputStyle} />
                </label>
              </div>

              <label className="block space-y-1"><span className="font-bold">Internal Compliance Remarks</span>
                <input value={initReport.remarks} onChange={(e) => setInitReport({ ...initReport, remarks: e.target.value })} placeholder="Internal notes for HR & audit…" className={inputCls} style={inputStyle} />
              </label>

              {/* Real Multi-File Upload */}
              <div className="rounded-xl border border-dashed border-indigo-300 bg-indigo-50/50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-extrabold text-indigo-900">Upload Initial Report PDF / Evidence File(s)</span>
                  <label className={`px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-[11px] font-bold cursor-pointer hover:bg-indigo-700 ${uploadingBgvType === 'initial' ? 'opacity-60 pointer-events-none' : ''}`}>
                    {uploadingBgvType === 'initial' ? 'Uploading…' : 'Choose File(s)'}
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      className="hidden"
                      onChange={(e) => {
                        uploadBgvReportFiles(tgt.id, 'initial', e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                {initFiles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {initFiles.map((f: any) => (
                      <button key={f.file_id} type="button" onClick={() => openBgvReportFile(tgt.id, f.file_id, f.file_name)} className="px-2 py-1 rounded border bg-white text-[10.5px] font-semibold text-indigo-700 hover:bg-indigo-50">
                        📄 {f.file_name} ({f.file_size_kb}KB)
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button size="sm" variant="outline" onClick={() => setInitReportModal(false)}>Cancel</Button>
                <Button size="sm" variant="jade" loading={initReportMut.isPending} onClick={() => initReportMut.mutate(tgt.id)}>Submit Initial Report</Button>
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* Modal: Final BGV Report (Expanded Options + Real Multi-File Upload) */}
      {finReportModal && (reportTargetReq || activeReq) && (() => {
        const tgt = reportTargetReq || activeReq;
        const finFiles: any[] = tgt?.bgv?.final_report?.files || [];
        return (
          <Modal title={`Final BGV Report (30–45d SLA) — ${tgt.candidate_name}`} onClose={() => setFinReportModal(false)}>
            <div className="space-y-3 text-xs max-h-[75vh] overflow-y-auto pr-1">
              <div className="grid sm:grid-cols-3 gap-2.5">
                <label className="space-y-1 sm:col-span-3">
                  <span className="font-bold">Final Verification Outcome</span>
                  <select value={finReport.outcome} onChange={(e) => setFinReport({ ...finReport, outcome: e.target.value })} className={inputCls} style={inputStyle}>
                    {(stages.bgv_outcomes || []).map((o: string) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold">Overall Risk Rating</span>
                  <select value={finReport.risk_rating} onChange={(e) => setFinReport({ ...finReport, risk_rating: e.target.value })} className={inputCls} style={inputStyle}>
                    <option value="low">Low Risk</option>
                    <option value="medium">Medium Risk</option>
                    <option value="high">High Risk</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold">Joining Recommendation</span>
                  <select value={finReport.joining_recommendation} onChange={(e) => setFinReport({ ...finReport, joining_recommendation: e.target.value })} className={inputCls} style={inputStyle}>
                    <option value="cleared_to_join">Cleared to Join</option>
                    <option value="conditional">Conditional Clearance</option>
                    <option value="hold_review">Hold Pending Review</option>
                    <option value="do_not_proceed">Do Not Proceed</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold">Completion Date</span>
                  <input type="date" value={finReport.completion_date} onChange={(e) => setFinReport({ ...finReport, completion_date: e.target.value })} className={inputCls} style={inputStyle} />
                </label>
              </div>

              <div className="space-y-1">
                <span className="font-bold block">Verified / Cleared Checks ({finReport.completed_checks.length})</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {(tgt?.bgv?.categories || []).map((c: any) => {
                    const checked = finReport.completed_checks.includes(c.code);
                    return (
                      <label key={c.code} className="flex items-center gap-1.5 p-1.5 rounded-lg border cursor-pointer text-[10.5px]" style={{ backgroundColor: checked ? 'var(--hs-jade-soft)' : 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setFinReport((r) => ({
                            ...r,
                            completed_checks: e.target.checked ? [...r.completed_checks, c.code] : r.completed_checks.filter((x) => x !== c.code),
                          }))}
                        />
                        <span className="truncate font-semibold">{c.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1"><span className="font-bold">Final Findings Summary</span>
                <textarea rows={2} value={finReport.findings_summary} onChange={(e) => setFinReport({ ...finReport, findings_summary: e.target.value })} placeholder="Comprehensive verification results across all checks…" className={inputCls} style={inputStyle} />
              </label>
              <label className="block space-y-1"><span className="font-bold">Discrepancies / Clarifications</span>
                <textarea rows={2} value={finReport.discrepancies} onChange={(e) => setFinReport({ ...finReport, discrepancies: e.target.value })} placeholder="None / details of any amber or red findings…" className={inputCls} style={inputStyle} />
              </label>

              <div className="grid sm:grid-cols-2 gap-2.5">
                <label className="space-y-1"><span className="font-bold">Authorized Verifier Name</span>
                  <input value={finReport.verifier_name} onChange={(e) => setFinReport({ ...finReport, verifier_name: e.target.value })} placeholder="Verifier Name" className={inputCls} style={inputStyle} />
                </label>
                <label className="space-y-1"><span className="font-bold">Agency / Partner Name</span>
                  <input value={finReport.agency_name} onChange={(e) => setFinReport({ ...finReport, agency_name: e.target.value })} placeholder="e.g. AuthBridge / Internal BGV" className={inputCls} style={inputStyle} />
                </label>
                <label className="space-y-1"><span className="font-bold">Agency Case Ref #</span>
                  <input value={finReport.agency_ref} onChange={(e) => setFinReport({ ...finReport, agency_ref: e.target.value })} placeholder="e.g. FIN-2026-9901" className={inputCls} style={inputStyle} />
                </label>
                <label className="space-y-1"><span className="font-bold">Supporting Evidence Ref</span>
                  <input value={finReport.evidence_ref} onChange={(e) => setFinReport({ ...finReport, evidence_ref: e.target.value })} placeholder="Court / university / HR ref #" className={inputCls} style={inputStyle} />
                </label>
              </div>

              <label className="block space-y-1"><span className="font-bold">Sign-Off Remarks</span>
                <input value={finReport.remarks} onChange={(e) => setFinReport({ ...finReport, remarks: e.target.value })} placeholder="Final sign-off notes…" className={inputCls} style={inputStyle} />
              </label>

              {/* Real Multi-File Report & Evidence Upload */}
              <div className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50/60 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-extrabold text-emerald-900">Upload Final Report PDF &amp; Evidence File(s)</span>
                  <label className={`px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer hover:bg-emerald-700 ${uploadingBgvType === 'final' ? 'opacity-60 pointer-events-none' : ''}`}>
                    {uploadingBgvType === 'final' ? 'Uploading…' : 'Choose File(s)'}
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      className="hidden"
                      onChange={(e) => {
                        uploadBgvReportFiles(tgt.id, 'final', e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                {finFiles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {finFiles.map((f: any) => (
                      <button key={f.file_id} type="button" onClick={() => openBgvReportFile(tgt.id, f.file_id, f.file_name)} className="px-2 py-1 rounded border bg-white text-[10.5px] font-semibold text-emerald-800 hover:bg-emerald-50">
                        📄 {f.file_name} ({f.file_size_kb}KB)
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button size="sm" variant="outline" onClick={() => setFinReportModal(false)}>Cancel</Button>
                <Button size="sm" variant="saffron" loading={finReportMut.isPending} onClick={() => finReportMut.mutate(tgt.id)}>Submit Final Report</Button>
              </div>
            </div>
          </Modal>
        );
      })()}
      {/* Modal: Assign / Reassign BGV Vendor or Selected Person */}
      {bgvAssignModal.open && bgvAssignModal.req && (
        <Modal
          title={`${bgvAssignModal.mode === 'reassign' ? 'Reassign' : 'Assign & Forward to'} BGV Vendor / Person — ${bgvAssignModal.req.candidate_name}`}
          onClose={() => setBgvAssignModal({ open: false, mode: 'assign', req: null })}
        >
          <div className="space-y-3 text-xs max-h-[75vh] overflow-y-auto pr-1">
            {/* Assignee Type Toggle */}
            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'vendor', label: 'External BGV Vendor' },
                { id: 'internal', label: 'Selected Internal Person' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    const bgvMember = teamMembers.find((m) => m.is_bgv_member) || teamMembers[0];
                    setBgvForm((f) => ({
                      ...f,
                      assignee_type: opt.id,
                      ...(opt.id === 'vendor'
                        ? { vendor_name: BGV_VENDORS[0].name, responsible_officer: BGV_VENDORS[0].officer, assignee_email: BGV_VENDORS[0].email }
                        : {
                            vendor_name: bgvMember ? `${bgvMember.department_name || 'HR Team'} / ${bgvMember.subteam_name || 'BGV'}` : 'HR Team / Background Verification (BGV)',
                            assigned_team: bgvMember ? `${bgvMember.department_name || 'HR Team'} — ${bgvMember.subteam_name || 'Background Verification (BGV)'}` : 'HR Team — Background Verification (BGV)',
                            responsible_officer: bgvMember ? `${bgvMember.full_name} (${bgvMember.title || 'BGV Officer'})` : '',
                            assignee_email: bgvMember?.email || '',
                          }),
                    }));
                  }}
                  className={`px-3 py-2 rounded-xl border text-xs font-extrabold transition ${
                    bgvForm.assignee_type === opt.id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {bgvForm.assignee_type === 'vendor' ? (
              <label className="block space-y-1">
                <span className="font-bold">Select BGV Vendor Partner</span>
                <select
                  value={bgvForm.vendor_name}
                  onChange={(e) => {
                    const hit = BGV_VENDORS.find((v) => v.name === e.target.value);
                    setBgvForm((f) => ({
                      ...f,
                      vendor_name: e.target.value,
                      responsible_officer: hit?.officer || f.responsible_officer,
                      assignee_email: hit?.email || f.assignee_email,
                    }));
                  }}
                  className={inputCls}
                  style={inputStyle}
                >
                  {BGV_VENDORS.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
                </select>
              </label>
            ) : (
              <div className="space-y-2.5">
                {teamMembers.length > 0 && (
                  <label className="block space-y-1">
                    <span className="font-bold">Select Team Member (BGV Subteam Officers Listed First)</span>
                    <select
                      value={teamMembers.find((m) => m.email === bgvForm.assignee_email)?.email || ''}
                      onChange={(e) => {
                        const hit = teamMembers.find((m) => m.email === e.target.value);
                        if (!hit) return;
                        setBgvForm((f) => ({
                          ...f,
                          assigned_team: `${hit.department_name || 'HR Team'} — ${hit.subteam_name || 'Background Verification (BGV)'}`,
                          vendor_name: `${hit.department_name || 'HR Team'} / ${hit.subteam_name || 'BGV'}`,
                          responsible_officer: `${hit.full_name} (${hit.title || 'BGV Officer'})`,
                          assignee_email: hit.email,
                        }));
                      }}
                      className={inputCls}
                      style={inputStyle}
                    >
                      <option value="">Choose an employee…</option>
                      {teamMembers.map((m) => (
                        <option key={m.user_id} value={m.email}>
                          {m.is_bgv_member ? '★ [BGV] ' : ''}{m.full_name} — {m.title || m.role_code} ({m.department_name || 'Org'}{m.subteam_name ? ` / ${m.subteam_name}` : ''})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="block space-y-1">
                  <span className="font-bold">Internal Department / Subteam</span>
                  <input
                    value={bgvForm.assigned_team}
                    onChange={(e) => setBgvForm({ ...bgvForm, assigned_team: e.target.value })}
                    placeholder="e.g. HR Team — Background Verification (BGV)"
                    className={inputCls}
                    style={inputStyle}
                  />
                </label>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="font-bold">{bgvForm.assignee_type === 'vendor' ? 'Vendor SPOC / Officer Name' : 'Selected Person Name'}</span>
                <input
                  value={bgvForm.responsible_officer}
                  onChange={(e) => setBgvForm({ ...bgvForm, responsible_officer: e.target.value })}
                  placeholder="e.g. Priya Menon (HR Lead)"
                  className={inputCls}
                  style={inputStyle}
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Notification Email</span>
                <input
                  value={bgvForm.assignee_email}
                  onChange={(e) => setBgvForm({ ...bgvForm, assignee_email: e.target.value })}
                  placeholder="officer@company.in"
                  className={inputCls}
                  style={inputStyle}
                />
              </label>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="font-bold">SLA Norm Priority</span>
                <select value={bgvForm.priority} onChange={(e) => setBgvForm({ ...bgvForm, priority: e.target.value })} className={inputCls} style={inputStyle}>
                  <option value="standard">Standard (2–3d Initial / 30–45d Final)</option>
                  <option value="express">Express Priority (1–2d Initial / 15–20d Final)</option>
                  <option value="executive">Executive Screen (2–3d Initial / 30d Final)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">Verification Package</span>
                <input value={bgvForm.verification_type} onChange={(e) => setBgvForm({ ...bgvForm, verification_type: e.target.value })} className={inputCls} style={inputStyle} />
              </label>
            </div>

            {bgvAssignModal.mode === 'assign' && (
              <>
                <div className="space-y-1.5">
                  <span className="font-bold block">Select Applicable Verification Norms ({bgvForm.selected_categories.length}/7)</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { code: 'IDENTITY', label: 'Identity Verification' },
                      { code: 'ADDRESS', label: 'Address Verification' },
                      { code: 'EDUCATION', label: 'Education Verification' },
                      { code: 'EMPLOYMENT', label: 'Previous Employment' },
                      { code: 'CRIMINAL', label: 'Criminal Record Check' },
                      { code: 'REFERENCE', label: 'Reference Verification' },
                      { code: 'CUSTOM', label: 'Other Authorized Checks' },
                    ].map((cat) => {
                      const checked = bgvForm.selected_categories.includes(cat.code);
                      return (
                        <label key={cat.code} className="flex items-center gap-2 p-2 rounded-lg border cursor-pointer text-[11px]" style={{ backgroundColor: checked ? 'var(--hs-indigo-soft)' : 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => setBgvForm((f) => ({
                              ...f,
                              selected_categories: e.target.checked
                                ? [...f.selected_categories, cat.code]
                                : f.selected_categories.filter((c) => c !== cat.code),
                            }))}
                          />
                          <span className="font-semibold truncate">{cat.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <label className="flex items-start gap-2 p-2.5 rounded-xl border border-amber-300 bg-amber-50 text-[11px] text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bgvForm.skip_doc_gate}
                    onChange={(e) => setBgvForm({ ...bgvForm, skip_doc_gate: e.target.checked })}
                    className="mt-0.5"
                  />
                  <span>
                    <strong>Delegate verification directly to BGV vendor / person</strong> (skip HR pre-approval gate on unapproved mandatory documents). Logged in audit trail.
                  </span>
                </label>
              </>
            )}

            {bgvAssignModal.mode === 'reassign' && (
              <label className="block space-y-1">
                <span className="font-bold">Reason for Reassignment</span>
                <input value={bgvForm.reason} onChange={(e) => setBgvForm({ ...bgvForm, reason: e.target.value })} placeholder="e.g. Vendor SLA breach, specialized international check…" className={inputCls} style={inputStyle} />
              </label>
            )}

            <label className="block space-y-1">
              <span className="font-bold">Instructions for Vendor / Officer</span>
              <textarea rows={2} value={bgvForm.instructions} onChange={(e) => setBgvForm({ ...bgvForm, instructions: e.target.value })} placeholder="Special checks, urgency notes, previous employer contacts…" className={inputCls} style={inputStyle} />
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <Button size="sm" variant="outline" onClick={() => setBgvAssignModal({ open: false, mode: 'assign', req: null })}>Cancel</Button>
              <Button
                size="sm"
                variant="jade"
                disabled={!bgvForm.responsible_officer.trim() || !bgvForm.assignee_email.trim()}
                loading={initBgvMut.isPending || reassignBgvMut.isPending}
                onClick={() => {
                  if (bgvAssignModal.mode === 'reassign') {
                    reassignBgvMut.mutate({ rid: bgvAssignModal.req.id, body: bgvForm });
                  } else {
                    initBgvMut.mutate({ rid: bgvAssignModal.req.id, body: bgvForm });
                  }
                }}
              >
                <ShieldCheck className="w-3.5 h-3.5" /> {bgvAssignModal.mode === 'reassign' ? 'Confirm Reassignment' : 'Assign & Start BGV'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
      <ManualOnboardDrawer
        open={manualOnboardOpen}
        onClose={() => setManualOnboardOpen(false)}
        onSuccess={() => q.refetch()}
      />
    </div>
  );
};

const inputCls = 'w-full px-3 py-2 rounded-xl border text-xs outline-none focus:ring-2 focus:ring-blue-500/20';
const inputStyle = { backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' };

const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-[95] bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
    <div className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }} onClick={(e) => e.stopPropagation()}>
      <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
        <h3 className="text-sm font-extrabold">{title}</h3>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-200/70"><X className="w-4 h-4" /></button>
      </div>
      <div className="p-5">{children}</div>
    </div>
  </div>
);
