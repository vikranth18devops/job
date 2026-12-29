import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, FileText, Printer, ShieldCheck, X } from 'lucide-react';
import { Badge, Button } from './primitives';

export interface OfferPackPage {
  page_number: number;
  section_code: string;
  title: string;
  content: string;
}

export interface SalaryBreakupRow {
  component: string;
  pct: number;
  annual_inr: number;
  monthly_inr: number;
  taxable?: boolean;
  notes?: string;
}

export interface OfferPackData {
  template_name?: string;
  template_version?: string;
  total_pages?: number;
  company_name?: string;
  company_code?: string;
  reference_id?: string;
  pages?: OfferPackPage[];
  salary_breakup_rows?: SalaryBreakupRow[];
  hr_signatory_name?: string;
  hr_signatory_title?: string;
  hr_signature_data_url?: string | null;
  owner_signatory_name?: string;
  owner_signatory_title?: string;
  owner_signature_data_url?: string | null;
}

const fmtINR = (n?: number | null) =>
  n == null ? '—' : `₹${Math.round(n).toLocaleString('en-IN')}`;

export const OfferPackViewerModal: React.FC<{
  offer: any;
  candidateName: string;
  requestId: string;
  employeeId?: string | null;
  companyName?: string;
  onClose: () => void;
}> = ({ offer, candidateName, requestId, employeeId, companyName, onClose }) => {
  const pack: OfferPackData = offer?.offer_pack || {};
  const pages: OfferPackPage[] = pack.pages || [];
  const salaryRows: SalaryBreakupRow[] = pack.salary_breakup_rows || [];
  const totalPages = pages.length || 1;

  const [viewAll, setViewAll] = useState(false);
  const [pageIdx, setPageIdx] = useState(0);

  const visiblePages = viewAll ? pages : pages.slice(pageIdx, pageIdx + 1);
  const compName = pack.company_name || companyName || 'Company';
  const refId = pack.reference_id || requestId;

  const handlePrintPdf = () => {
    const win = window.open('', '_blank', 'width=960,height=800');
    if (!win) {
      window.print();
      return;
    }
    const esc = (s: any) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    const totalAnnual = salaryRows.reduce((s, r) => s + (r.annual_inr || 0), 0);
    const totalMonthly = salaryRows.reduce((s, r) => s + (r.monthly_inr || 0), 0);

    const salaryTableHtml = salaryRows.length
      ? `<table style="width:100%;border-collapse:collapse;margin-top:16px;font-size:11px">
          <thead>
            <tr style="background:#0f172a;color:#fff">
              <th style="text-align:left;padding:7px 9px;border:1px solid #cbd5e1">Component</th>
              <th style="text-align:right;padding:7px 9px;border:1px solid #cbd5e1">%</th>
              <th style="text-align:right;padding:7px 9px;border:1px solid #cbd5e1">Monthly (INR)</th>
              <th style="text-align:right;padding:7px 9px;border:1px solid #cbd5e1">Annual (INR)</th>
              <th style="text-align:left;padding:7px 9px;border:1px solid #cbd5e1">Notes</th>
            </tr>
          </thead>
          <tbody>
            ${salaryRows
              .map(
                (r) => `<tr>
                  <td style="padding:6px 9px;border:1px solid #cbd5e1;font-weight:600">${esc(r.component)}</td>
                  <td style="padding:6px 9px;border:1px solid #cbd5e1;text-align:right">${esc(r.pct)}%</td>
                  <td style="padding:6px 9px;border:1px solid #cbd5e1;text-align:right">${esc(fmtINR(r.monthly_inr))}</td>
                  <td style="padding:6px 9px;border:1px solid #cbd5e1;text-align:right;font-weight:600">${esc(fmtINR(r.annual_inr))}</td>
                  <td style="padding:6px 9px;border:1px solid #cbd5e1;color:#475569">${esc(r.notes || '')}</td>
                </tr>`
              )
              .join('')}
            <tr style="background:#f1f5f9;font-weight:800">
              <td style="padding:7px 9px;border:1px solid #cbd5e1">Total Annual Cost to Company (CTC)</td>
              <td style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right">100%</td>
              <td style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right">${esc(fmtINR(totalMonthly))}</td>
              <td style="padding:7px 9px;border:1px solid #cbd5e1;text-align:right">${esc(fmtINR(totalAnnual || offer?.compensation_annual))}</td>
              <td style="padding:7px 9px;border:1px solid #cbd5e1"></td>
            </tr>
          </tbody>
        </table>`
      : '';

    const sigBlockHtml = `
      <div style="margin-top:26px;padding-top:16px;border-top:2px solid #e2e8f0;display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;font-size:11px">
        <div>
          <div style="font-size:10px;text-transform:uppercase;color:#64748b;font-weight:700">HR Authorized Signatory</div>
          <div style="height:52px;display:flex;align-items:center;margin:6px 0">
            ${pack.hr_signature_data_url ? `<img src="${pack.hr_signature_data_url}" style="max-height:48px;max-width:160px;object-fit:contain" />` : `<span style="color:#94a3b8">____________________</span>`}
          </div>
          <div style="font-weight:800">${esc(pack.hr_signatory_name || 'HR Head')}</div>
          <div style="color:#475569">${esc(pack.hr_signatory_title || 'Authorized Signatory')}</div>
        </div>
        <div>
          <div style="font-size:10px;text-transform:uppercase;color:#64748b;font-weight:700">Company Owner / Director</div>
          <div style="height:52px;display:flex;align-items:center;margin:6px 0">
            ${pack.owner_signature_data_url ? `<img src="${pack.owner_signature_data_url}" style="max-height:48px;max-width:160px;object-fit:contain" />` : `<span style="color:#94a3b8">____________________</span>`}
          </div>
          <div style="font-weight:800">${esc(pack.owner_signatory_name || 'Company Owner')}</div>
          <div style="color:#475569">${esc(pack.owner_signatory_title || 'Managing Director')}</div>
        </div>
        <div>
          <div style="font-size:10px;text-transform:uppercase;color:#64748b;font-weight:700">Candidate Acceptance</div>
          <div style="height:52px;display:flex;align-items:center;margin:6px 0;font-family:Georgia,serif;font-style:italic;font-size:16px;color:#065f46">
            ${
              offer?.signature_data_url
                ? `<img src="${offer.signature_data_url}" style="max-height:48px;max-width:160px;object-fit:contain" />`
                : offer?.signature_name
                  ? esc(offer.signature_name)
                  : '<span style="color:#94a3b8;font-style:normal;font-size:11px">Pending E-Signature</span>'
            }
          </div>
          <div style="font-weight:800">${esc(candidateName)}</div>
          <div style="color:#475569">${offer?.signature_hash ? `Hash: ${esc(offer.signature_hash)}` : 'Candidate'}</div>
        </div>
      </div>
    `;

    const pagesHtml = pages
      .map((p, idx) => {
        const isLast = idx === pages.length - 1;
        const isAnnB = p.section_code === 'ANNEXURE_B';
        return `
          <div style="page-break-after:${isLast ? 'auto' : 'always'};min-height:92vh;display:flex;flex-direction:column;justify-content:space-between;padding:4px 0">
            <div>
              <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:18px">
                <div>
                  <div style="font-size:18px;font-weight:800;color:#0f172a">${esc(compName)}</div>
                  <div style="font-size:10px;color:#475569">Ref: ${esc(refId)}${employeeId ? ` · EMP ID: ${esc(employeeId)}` : ''} · Template: ${esc(pack.template_name || 'MNC Standard Offer Pack')}</div>
                </div>
                <div style="text-align:right;font-size:10px;color:#475569">
                  <div style="font-weight:800;color:#1d4ed8">CONFIDENTIAL</div>
                  <div>Page ${idx + 1} of ${pages.length}</div>
                </div>
              </div>
              <h2 style="font-size:15px;font-weight:800;color:#0f172a;margin:0 0 12px">${esc(p.page_number || idx + 1)}. ${esc(p.title)}</h2>
              <div style="font-size:12px;line-height:1.68;color:#1e293b;white-space:pre-line">${esc(p.content)}</div>
              ${isAnnB ? salaryTableHtml : ''}
            </div>
            <div>
              ${
                isLast
                  ? sigBlockHtml
                  : `<div style="margin-top:20px;padding-top:10px;border-top:1px dashed #cbd5e1;display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;font-size:9.5px;align-items:end">
                      <div>
                        <div style="height:28px;display:flex;align-items:center">${pack.hr_signature_data_url ? `<img src="${pack.hr_signature_data_url}" style="max-height:26px;max-width:110px;object-fit:contain" />` : `<span style="color:#94a3b8">_____________</span>`}</div>
                        <div style="font-weight:700;color:#334155">HR: ${esc(pack.hr_signatory_name || 'HR Head')}</div>
                      </div>
                      <div>
                        <div style="height:28px;display:flex;align-items:center">${pack.owner_signature_data_url ? `<img src="${pack.owner_signature_data_url}" style="max-height:26px;max-width:110px;object-fit:contain" />` : `<span style="color:#94a3b8">_____________</span>`}</div>
                        <div style="font-weight:700;color:#334155">Owner: ${esc(pack.owner_signatory_name || 'Company Owner')}</div>
                      </div>
                      <div style="text-align:right">
                        <div style="height:28px;display:flex;align-items:center;justify-content:flex-end;font-family:Georgia,serif;font-style:italic;font-size:12px;color:#065f46">${offer?.signature_data_url ? `<img src="${offer.signature_data_url}" style="max-height:26px;max-width:110px;object-fit:contain" />` : offer?.signature_name ? esc(offer.signature_name) : '<span style="color:#94a3b8;font-style:normal">Pending Sign</span>'}</div>
                        <div style="font-weight:700;color:#334155">Candidate: ${esc(candidateName)}</div>
                      </div>
                    </div>`
              }
              <div style="margin-top:10px;padding-top:6px;border-top:1px solid #cbd5e1;display:flex;justify-content:space-between;font-size:9.5px;color:#64748b">
                <span>${esc(compName)} — Offer &amp; Appointment Letter Pack</span>
                <span>Candidate: ${esc(candidateName)} · Page ${idx + 1} of ${pages.length}</span>
              </div>
            </div>
          </div>`;
      })
      .join('');

    win.document.write(`<!doctype html><html><head><title>${esc(candidateName)} — Offer Letter (${pages.length} Pages)</title>
      <style>
        @page { size: A4; margin: 14mm 15mm; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; }
      </style></head><body>${pagesHtml}</body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
  };

  const modalContent = (
    <div className="fixed inset-0 z-[9999] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5" onClick={onClose}>
      <div
        className="w-full max-w-5xl max-h-[92vh] rounded-2xl border shadow-2xl overflow-hidden flex flex-col"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Toolbar */}
        <div className="px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-extrabold truncate">
                {pack.template_name || 'Offer & Appointment Letter'} — {candidateName}
              </div>
              <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>
                Ref: {refId}{employeeId ? ` · EMP ID: ${employeeId}` : ''} · {totalPages} Pages · MNC Standard Format
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {pages.length > 1 && (
              <Button size="sm" variant="outline" onClick={() => setViewAll((v) => !v)}>
                {viewAll ? `Single Page View` : `View All ${totalPages} Pages`}
              </Button>
            )}
            <Button size="sm" variant="saffron" onClick={handlePrintPdf}>
              <Printer className="w-3.5 h-3.5" /> Print / Save {totalPages}-Page PDF
            </Button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-200/70">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Page Jump Pills */}
        {pages.length > 1 && !viewAll && (
          <div className="px-5 py-2 border-b flex items-center gap-1.5 overflow-x-auto" style={{ borderColor: 'var(--hs-border)' }}>
            {pages.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setPageIdx(idx)}
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold whitespace-nowrap border transition ${
                  idx === pageIdx
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                }`}
              >
                P{idx + 1} · {p.section_code.replace(/_/g, ' ')}
              </button>
            ))}
          </div>
        )}

        {/* Document Body */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6 space-y-5">
          {pages.length === 0 ? (
            <div className="bg-white rounded-xl border p-8 max-w-3xl mx-auto shadow-sm space-y-3 text-xs">
              <div className="text-lg font-extrabold">{compName}</div>
              <p>
                Offer Letter for <strong>{candidateName}</strong> — <strong>{offer?.designation}</strong> · CTC ₹{((offer?.compensation_annual || 0) / 100000).toFixed(2)} LPA · Joining {offer?.joining_date} · Location {offer?.work_location}.
              </p>
              {offer?.benefits && <p><strong>Benefits:</strong> {offer.benefits}</p>}
              <p className="text-slate-500">This offer was issued before multi-page template packs were linked. Release a new offer selecting a 12-page template to generate the full MNC pack.</p>
            </div>
          ) : (
            visiblePages.map((p) => {
              const globalIdx = pages.indexOf(p);
              const isAnnB = p.section_code === 'ANNEXURE_B';
              const isLast = globalIdx === pages.length - 1;
              const totalAnnual = salaryRows.reduce((s, r) => s + (r.annual_inr || 0), 0);
              const totalMonthly = salaryRows.reduce((s, r) => s + (r.monthly_inr || 0), 0);

              return (
                <div
                  key={globalIdx}
                  className="bg-white rounded-xl border border-slate-200 shadow-sm max-w-3xl mx-auto p-6 sm:p-10 space-y-5"
                >
                  {/* A4 Page Header */}
                  <div className="flex items-start justify-between gap-3 border-b-2 border-slate-900 pb-3">
                    <div>
                      <div className="text-lg font-extrabold text-slate-900">{compName}</div>
                      <div className="text-[10.5px] text-slate-500">
                        Ref: {refId}{employeeId ? ` · EMP ID: ${employeeId}` : ''} · {pack.template_version || 'v2.0'}
                      </div>
                    </div>
                    <div className="text-right space-y-1">
                      <Badge tone="indigo">Page {globalIdx + 1} of {totalPages}</Badge>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Confidential</div>
                    </div>
                  </div>

                  {/* Section Title & Body */}
                  <div className="space-y-3">
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                      {p.page_number || globalIdx + 1}. {p.title}
                    </h3>
                    <div className="text-xs leading-relaxed text-slate-800 whitespace-pre-line">{p.content}</div>
                  </div>

                  {/* Live INR Salary Breakup Table on Annexure B */}
                  {isAnnB && salaryRows.length > 0 && (
                    <div className="overflow-x-auto rounded-xl border border-slate-300">
                      <table className="w-full text-[11px]">
                        <thead className="bg-slate-900 text-white">
                          <tr>
                            <th className="text-left py-2 px-3">Component</th>
                            <th className="text-right py-2 px-2">%</th>
                            <th className="text-right py-2 px-3">Monthly (INR)</th>
                            <th className="text-right py-2 px-3">Annual (INR)</th>
                            <th className="text-left py-2 px-3">Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {salaryRows.map((row, ri) => (
                            <tr key={ri}>
                              <td className="py-1.5 px-3 font-semibold text-slate-900">{row.component}</td>
                              <td className="py-1.5 px-2 text-right font-mono-num">{row.pct}%</td>
                              <td className="py-1.5 px-3 text-right font-mono-num">{fmtINR(row.monthly_inr)}</td>
                              <td className="py-1.5 px-3 text-right font-mono-num font-bold">{fmtINR(row.annual_inr)}</td>
                              <td className="py-1.5 px-3 text-slate-500">{row.notes || ''}</td>
                            </tr>
                          ))}
                          <tr className="bg-slate-100 font-extrabold">
                            <td className="py-2 px-3">Total Annual Cost to Company (CTC)</td>
                            <td className="py-2 px-2 text-right font-mono-num">100%</td>
                            <td className="py-2 px-3 text-right font-mono-num">{fmtINR(totalMonthly)}</td>
                            <td className="py-2 px-3 text-right font-mono-num">{fmtINR(totalAnnual || offer?.compensation_annual)}</td>
                            <td className="py-2 px-3" />
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Signatures at the Bottom of EVERY Page (Full Block on Last Page, Compact Strip on Pages 1..N-1) */}
                  {isLast ? (
                    <div className="pt-5 mt-4 border-t-2 border-slate-200 grid sm:grid-cols-3 gap-4 text-xs">
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold uppercase text-slate-500">HR Authorized Signatory</div>
                        <div className="h-14 flex items-center">
                          {pack.hr_signature_data_url ? (
                            <img src={pack.hr_signature_data_url} alt="HR Signature" className="max-h-12 max-w-[160px] object-contain" />
                          ) : (
                            <span className="text-slate-300 font-mono-num">________________</span>
                          )}
                        </div>
                        <div className="font-extrabold text-slate-900">{pack.hr_signatory_name || 'HR Head'}</div>
                        <div className="text-[10.5px] text-slate-500">{pack.hr_signatory_title || 'Authorized Signatory'}</div>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold uppercase text-slate-500">Company Owner / Director</div>
                        <div className="h-14 flex items-center">
                          {pack.owner_signature_data_url ? (
                            <img src={pack.owner_signature_data_url} alt="Owner Signature" className="max-h-12 max-w-[160px] object-contain" />
                          ) : (
                            <span className="text-slate-300 font-mono-num">________________</span>
                          )}
                        </div>
                        <div className="font-extrabold text-slate-900">{pack.owner_signatory_name || 'Company Owner'}</div>
                        <div className="text-[10.5px] text-slate-500">{pack.owner_signatory_title || 'Managing Director'}</div>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold uppercase text-slate-500">Candidate E-Signature</div>
                        <div className="h-14 flex items-center">
                          {offer?.signature_data_url ? (
                            <img src={offer.signature_data_url} alt="Candidate Signature" className="max-h-12 max-w-[160px] object-contain" />
                          ) : offer?.signature_name ? (
                            <span className="inline-flex items-center gap-1.5 font-serif italic text-base text-emerald-700 font-bold">
                              <ShieldCheck className="w-4 h-4 not-italic" /> {offer.signature_name}
                            </span>
                          ) : (
                            <span className="text-[11px] text-amber-700 font-semibold">Pending Acceptance</span>
                          )}
                        </div>
                        <div className="font-extrabold text-slate-900">{candidateName}</div>
                        <div className="text-[10.5px] text-slate-500 font-mono-num">
                          {offer?.signature_hash ? `Hash: ${offer.signature_hash}` : 'Candidate'}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-4 mt-4 border-t border-dashed border-slate-300 grid grid-cols-3 gap-3 items-end text-[10px]">
                      <div className="space-y-0.5">
                        <div className="h-8 flex items-center">
                          {pack.hr_signature_data_url ? (
                            <img src={pack.hr_signature_data_url} alt="HR Signature" className="max-h-7 max-w-[120px] object-contain" />
                          ) : (
                            <span className="text-slate-300 font-mono-num">____________</span>
                          )}
                        </div>
                        <div className="font-bold text-slate-700 truncate">HR: {pack.hr_signatory_name || 'HR Head'}</div>
                      </div>
                      <div className="space-y-0.5">
                        <div className="h-8 flex items-center">
                          {pack.owner_signature_data_url ? (
                            <img src={pack.owner_signature_data_url} alt="Owner Signature" className="max-h-7 max-w-[120px] object-contain" />
                          ) : (
                            <span className="text-slate-300 font-mono-num">____________</span>
                          )}
                        </div>
                        <div className="font-bold text-slate-700 truncate">Owner: {pack.owner_signatory_name || 'Company Owner'}</div>
                      </div>
                      <div className="space-y-0.5 text-right">
                        <div className="h-8 flex items-center justify-end">
                          {offer?.signature_data_url ? (
                            <img src={offer.signature_data_url} alt="Candidate Signature" className="max-h-7 max-w-[120px] object-contain" />
                          ) : offer?.signature_name ? (
                            <span className="font-serif italic text-xs text-emerald-700 font-bold truncate">{offer.signature_name}</span>
                          ) : (
                            <span className="text-amber-700 font-semibold">Pending Sign</span>
                          )}
                        </div>
                        <div className="font-bold text-slate-700 truncate">Candidate: {candidateName}</div>
                      </div>
                    </div>
                  )}

                  {/* A4 Footer */}
                  <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-400">
                    <span>{compName} — Offer &amp; Appointment Letter Pack</span>
                    <span>Page {globalIdx + 1} of {totalPages}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Prev / Next Footer */}
        {!viewAll && pages.length > 1 && (
          <div className="px-5 py-2.5 border-t flex items-center justify-between text-xs" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
            <Button size="sm" variant="outline" disabled={pageIdx === 0} onClick={() => setPageIdx((i) => Math.max(0, i - 1))}>
              <ChevronLeft className="w-3.5 h-3.5" /> Previous Page
            </Button>
            <span className="font-bold">Page {pageIdx + 1} of {totalPages}</span>
            <Button size="sm" variant="outline" disabled={pageIdx >= totalPages - 1} onClick={() => setPageIdx((i) => Math.min(totalPages - 1, i + 1))}>
              Next Page <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
