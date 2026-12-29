import React, { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle, Building2, Calendar, Check, CheckCircle2, Clock, ExternalLink,
  FileCheck2, FileLock2, FileText, Lock, MapPin, PenTool, ShieldCheck,
  Sparkles, Trash2, Type, Unlock, Upload, UploadCloud, Wallet,
} from 'lucide-react';
import { API_BASE, api, Badge, Button, Card, getAccessToken, OfferPackViewerModal, SkeletonCard, useToast } from '@hiresphere/shared-ui';

type DocFilter = 'all' | 'pending' | 'uploaded' | 'mandatory' | 'optional';

const fmtDate = (s?: string | null) => {
  if (!s) return '—';
  try {
    return new Date(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return s.slice(0, 10);
  }
};

const fmtLpa = (val?: number | null) => (val == null ? null : `₹${(val / 100000).toFixed(2)} LPA`);

export const CandidateOnboardingPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [selectedReqId, setSelectedReqId] = useState<string>('');
  const [docFilter, setDocFilter] = useState<DocFilter>('all');
  const [sigName, setSigName] = useState<Record<string, string>>({});
  const [sigMode, setSigMode] = useState<Record<string, 'typed' | 'drawn' | 'uploaded'>>({});
  const [sigDataUrl, setSigDataUrl] = useState<Record<string, string>>({});
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [viewOfferReq, setViewOfferReq] = useState<any | null>(null);
  const canvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});
  const drawingRef = useRef<Record<string, boolean>>({});

  const getCanvasPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (e.currentTarget.width / rect.width),
      y: (e.clientY - rect.top) * (e.currentTarget.height / rect.height),
    };
  };

  const handleSigFile = (rid: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('Please upload a PNG, JPG, or WEBP signature image.', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast('Signature image must be under 2 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSigDataUrl((prev) => ({ ...prev, [rid]: String(reader.result || '') }));
      toast('Signature image attached!', 'success');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const q = useQuery({
    queryKey: ['cand-lifecycle-me'],
    queryFn: () => api.get('/employers/lifecycle/candidate/me'),
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['cand-lifecycle-me'] });

  const offerMut = useMutation({
    mutationFn: ({
      cid, rid, signature_name, signature_mode, signature_data_url, accepted,
    }: {
      cid: string; rid: string; signature_name: string; signature_mode?: string; signature_data_url?: string | null; accepted: boolean;
    }) =>
      api.post(`/employers/lifecycle/candidate/requests/${cid}/${rid}/offer-response`, {
        signature_name,
        signature_mode: signature_mode || 'typed',
        signature_data_url: signature_data_url || null,
        accepted,
      }),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message || 'Offer response failed', 'error'),
  });

  const lockMut = useMutation({
    mutationFn: ({ cid, rid }: { cid: string; rid: string }) =>
      api.post(`/employers/lifecycle/candidate/requests/${cid}/${rid}/documents/final-submit`, {}),
    onSuccess: (r) => { toast(r.message, 'success'); invalidate(); },
    onError: (e: any) => toast(e.message || 'Final submission failed', 'error'),
  });

  const uploadFiles = async (cid: string, rid: string, docCode: string, fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const key = `${rid}:${docCode}`;
    setUploadingKey(key);
    try {
      const fd = new FormData();
      fd.append('doc_code', docCode);
      Array.from(fileList).forEach((f) => fd.append('files', f));
      const res = await api.post(`/employers/lifecycle/candidate/requests/${cid}/${rid}/documents/upload-files`, fd);
      toast(res.message || `Uploaded ${fileList.length} file(s)!`, 'success');
      invalidate();
    } catch (e: any) {
      toast(e.message || 'Upload failed — check file format and size limit.', 'error');
    } finally {
      setUploadingKey(null);
    }
  };

  const openUploadedFile = async (cid: string, rid: string, fileId: string, fileName: string) => {
    try {
      const token = getAccessToken();
      const resp = await fetch(`${API_BASE}/employers/lifecycle/candidate/requests/${cid}/${rid}/documents/files/${fileId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) throw new Error('File preview unavailable');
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
      toast(e.message || 'Could not open file', 'error');
    }
  };

  const requests: any[] = q.data?.data?.onboarding_requests || [];
  const active = requests.find((x) => x.id === selectedReqId) || requests[0] || null;

  if (q.isLoading) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <div className="grid lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4"><SkeletonCard /></div>
          <div className="lg:col-span-8"><SkeletonCard /></div>
        </div>
      </div>
    );
  }

  if (!active) {
    return (
      <Card className="p-10 text-center space-y-2.5 max-w-2xl mx-auto">
        <div className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center bg-indigo-50 text-indigo-600">
          <FileLock2 className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-extrabold">Onboarding Hub Locked Until Offer Release</h2>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--hs-muted)' }}>
          Once an employer releases an official Offer Letter, your 12-page appointment pack, e-signature studio, Employee ID, document locker, and BGV tracker will unlock automatically right here.
        </p>
      </Card>
    );
  }

  const r = active;
  const docs: any[] = r.documents || [];
  const mandatoryDocs = docs.filter((d) => d.mandatory);
  const mandatoryDone = mandatoryDocs.filter((d) => (d.files || []).length > 0 || d.current_version).length;
  const totalUploaded = docs.filter((d) => (d.files || []).length > 0 || d.current_version).length;
  const pctDone = mandatoryDocs.length ? Math.round((mandatoryDone / mandatoryDocs.length) * 100) : (docs.length ? Math.round((totalUploaded / docs.length) * 100) : 0);

  const filteredDocs = docs.filter((d) => {
    const hasFiles = (d.files || []).length > 0 || Boolean(d.current_version);
    if (docFilter === 'pending') return !hasFiles;
    if (docFilter === 'uploaded') return hasFiles;
    if (docFilter === 'mandatory') return d.mandatory;
    if (docFilter === 'optional') return !d.mandatory;
    return true;
  });

  // 5-Step Journey State
  const steps = [
    { key: 'offer', label: 'Offer Letter', done: Boolean(r.offer) },
    { key: 'esign', label: 'E-Signature', done: Boolean(r.offer?.accepted_at) },
    { key: 'empid', label: 'Employee ID', done: Boolean(r.employee_id) },
    { key: 'docs', label: 'Documents', done: Boolean(r.documents_locked) },
    { key: 'bgv', label: 'BGV Clearance', done: Boolean(r.bgv && String(r.bgv.status || '').toLowerCase().includes('clear')) },
  ];
  const currentStepIdx = steps.findIndex((s) => !s.done);

  return (
    <div className="space-y-5 w-full">
      {/* Multi-Company Offer Switcher (when candidate holds multiple offers) */}
      {requests.length > 1 && (
        <div className="flex items-center gap-2 flex-wrap">
          {requests.map((item) => {
            const sel = item.id === r.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => { setSelectedReqId(item.id); setDocFilter('all'); }}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition flex items-center gap-2 ${
                  sel ? 'bg-slate-900 text-white border-slate-900 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-400'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>{item.company_name}</span>
                <span className="font-mono-num text-[10px] opacity-75">{item.recruitment_request_id}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Executive Hero Banner + 5-Step Journey Stepper */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white p-6 shadow-xl">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />

        <div className="relative space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10.5px] font-bold tracking-wide uppercase">
                  <Sparkles className="w-3 h-3 text-amber-300" /> Onboarding Studio
                </span>
                <span className="font-mono-num text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-500/30 border border-indigo-300/30 text-indigo-100">
                  {r.recruitment_request_id}
                </span>
                {r.pan_id && (
                  <span className="font-mono-num text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sky-500/25 border border-sky-300/35 text-sky-100" title="Unique HireSphere Platform Candidate PAN ID">
                    PAN: {r.pan_id}
                  </span>
                )}
                {r.employee_id && (
                  <span className="font-mono-num text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-300/40 text-emerald-200">
                    EMP ID: {r.employee_id}
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight truncate">{r.job_title}</h1>
              <div className="flex items-center gap-3 text-xs text-slate-300 flex-wrap">
                <span className="inline-flex items-center gap-1"><Building2 className="w-3.5 h-3.5" /> {r.company_name}</span>
                {r.offer?.work_location && <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {r.offer.work_location}</span>}
                <span className="px-2 py-0.5 rounded-full bg-white/10 text-amber-200 font-bold text-[10.5px]">{r.status}</span>
              </div>
            </div>

            {/* Hero Quick KPI Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-2.5 shrink-0">
              <div className="rounded-2xl bg-white/10 backdrop-blur border border-white/15 px-3.5 py-2.5">
                <div className="text-[10px] text-slate-300 font-semibold flex items-center gap-1"><Wallet className="w-3 h-3" /> Annual CTC</div>
                <div className="text-sm font-extrabold mt-0.5">{fmtLpa(r.offer?.compensation_annual) || '—'}</div>
              </div>
              <div className="rounded-2xl bg-white/10 backdrop-blur border border-white/15 px-3.5 py-2.5">
                <div className="text-[10px] text-slate-300 font-semibold flex items-center gap-1"><Calendar className="w-3 h-3" /> Joining Date</div>
                <div className="text-sm font-extrabold mt-0.5">{fmtDate(r.offer?.joining_date)}</div>
              </div>
              <div className="rounded-2xl bg-white/10 backdrop-blur border border-white/15 px-3.5 py-2.5">
                <div className="text-[10px] text-slate-300 font-semibold flex items-center gap-1"><FileCheck2 className="w-3 h-3" /> Mandatory Docs</div>
                <div className="text-sm font-extrabold mt-0.5">{mandatoryDone}/{mandatoryDocs.length || 0} ({pctDone}%)</div>
              </div>
              <div className="rounded-2xl bg-white/10 backdrop-blur border border-white/15 px-3.5 py-2.5">
                <div className="text-[10px] text-slate-300 font-semibold flex items-center gap-1"><Clock className="w-3 h-3" /> Doc Deadline</div>
                <div className="text-sm font-extrabold mt-0.5">{fmtDate(r.documents_deadline)}</div>
              </div>
            </div>
          </div>

          {/* 5-Step Onboarding Journey Stepper */}
          <div className="grid grid-cols-5 gap-2 pt-3 border-t border-white/15">
            {steps.map((st, idx) => {
              const isCurrent = idx === currentStepIdx;
              return (
                <div key={st.key} className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-extrabold shrink-0 border transition ${
                      st.done
                        ? 'bg-emerald-500 border-emerald-400 text-white shadow-lg shadow-emerald-500/30'
                        : isCurrent
                          ? 'bg-amber-400 border-amber-300 text-slate-950 shadow-lg shadow-amber-400/30'
                          : 'bg-white/10 border-white/20 text-slate-300'
                    }`}
                  >
                    {st.done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                  </div>
                  <div className="min-w-0">
                    <div className={`text-[10.5px] font-extrabold truncate ${st.done ? 'text-emerald-200' : isCurrent ? 'text-amber-200' : 'text-slate-300'}`}>
                      {st.label}
                    </div>
                    <div className="text-[9.5px] text-slate-400 hidden sm:block">
                      {st.done ? 'Completed' : isCurrent ? 'In Progress' : 'Upcoming'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main 2-Column Split Cockpit */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* LEFT STICKY RAIL: Offer Pack + E-Sign + BGV */}
        <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-4">
          {r.offer && (
            <Card className="p-5 space-y-4 overflow-hidden">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">Official Offer Pack</div>
                  <h2 className="text-base font-extrabold mt-0.5">{r.offer.designation}</h2>
                </div>
                {r.offer.total_pages && <Badge tone="indigo">{r.offer.total_pages} Pages</Badge>}
              </div>

              {/* Compensation Grid */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl p-2.5 border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Total CTC</div>
                  <div className="font-extrabold mt-0.5">{fmtLpa(r.offer.compensation_annual)}</div>
                </div>
                <div className="rounded-xl p-2.5 border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Fixed CTC</div>
                  <div className="font-extrabold mt-0.5">{fmtLpa(r.offer.fixed_ctc_annual) || 'Annexure B'}</div>
                </div>
                {r.offer.variable_pay_annual != null && (
                  <div className="rounded-xl p-2.5 border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Variable Pay</div>
                    <div className="font-extrabold mt-0.5">{fmtLpa(r.offer.variable_pay_annual)}</div>
                  </div>
                )}
                {r.offer.joining_bonus_annual != null && (
                  <div className="rounded-xl p-2.5 border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Joining Bonus</div>
                    <div className="font-extrabold mt-0.5">{fmtLpa(r.offer.joining_bonus_annual)}</div>
                  </div>
                )}
              </div>

              {/* Key Offer Metadata */}
              <div className="text-[11.5px] space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="flex justify-between"><span style={{ color: 'var(--hs-muted)' }}>Joining Date</span><strong>{fmtDate(r.offer.joining_date)}</strong></div>
                <div className="flex justify-between"><span style={{ color: 'var(--hs-muted)' }}>Offer Valid Until</span><strong>{fmtDate(r.offer.validity_date)}</strong></div>
                {r.offer.probation_months != null && <div className="flex justify-between"><span style={{ color: 'var(--hs-muted)' }}>Probation</span><strong>{r.offer.probation_months} months</strong></div>}
                {r.offer.notice_period_days != null && <div className="flex justify-between"><span style={{ color: 'var(--hs-muted)' }}>Notice Period</span><strong>{r.offer.notice_period_days} days</strong></div>}
              </div>

              {r.offer.benefits && (
                <div className="rounded-xl p-3 bg-indigo-50/70 border border-indigo-100 text-[11px] space-y-1">
                  <div className="font-extrabold text-indigo-900">Benefits &amp; Perks</div>
                  <div className="text-indigo-900/85 leading-relaxed">{r.offer.benefits}</div>
                </div>
              )}

              <Button size="md" variant="saffron" className="w-full justify-center" onClick={() => setViewOfferReq(r)}>
                <FileText className="w-4 h-4" /> Open Full {r.offer.total_pages ? `${r.offer.total_pages}-Page ` : ''}Offer Letter
              </Button>
            </Card>
          )}

          {/* E-Signature Studio / Verified Stamp */}
          {r.offer && (
            r.offer.accepted_at ? (
              <Card className="p-4 border-emerald-200 bg-emerald-50/70 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-emerald-900 inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" /> Offer E-Signed
                  </span>
                  <Badge tone="jade">{r.offer.signature_mode || 'typed'}</Badge>
                </div>
                <div className="rounded-xl bg-white border border-emerald-200 p-3 flex items-center justify-center min-h-[56px]">
                  {r.offer.signature_data_url ? (
                    <img src={r.offer.signature_data_url} alt="Candidate Signature" className="max-h-12 max-w-[180px] object-contain" />
                  ) : (
                    <span className="font-serif italic text-lg font-bold text-emerald-800">{r.offer.signature_name}</span>
                  )}
                </div>
                <div className="text-[10.5px] text-emerald-900/80 space-y-0.5 font-mono-num">
                  <div><strong>Signed by:</strong> {r.offer.signature_name}</div>
                  {r.offer.signature_hash && <div className="truncate"><strong>Hash:</strong> {r.offer.signature_hash}</div>}
                  <div><strong>Status:</strong> {r.offer.status}</div>
                </div>
              </Card>
            ) : (() => {
              const mode = sigMode[r.id] || 'typed';
              const legalName = sigName[r.id] ?? r.candidate_name ?? '';
              const imgData = sigDataUrl[r.id] || '';
              const ready = legalName.trim().length >= 2 && (mode === 'typed' || !!imgData);
              return (
                <Card className="p-4 space-y-3 border-indigo-200">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold">Accept &amp; E-Sign</span>
                    <div className="inline-flex rounded-lg border p-0.5 bg-slate-50" style={{ borderColor: 'var(--hs-border)' }}>
                      {([
                        { id: 'typed', label: 'Type', icon: Type },
                        { id: 'drawn', label: 'Draw', icon: PenTool },
                        { id: 'uploaded', label: 'Upload', icon: Upload },
                      ] as const).map((m) => {
                        const Icon = m.icon;
                        const isAct = mode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setSigMode((prev) => ({ ...prev, [r.id]: m.id }))}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-bold transition ${
                              isAct ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <Icon className="w-3 h-3" /> {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <input
                    value={legalName}
                    onChange={(e) => setSigName((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    placeholder="Full legal name…"
                    className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none focus:ring-2 focus:ring-indigo-500/20"
                    style={{ borderColor: 'var(--hs-border)' }}
                  />

                  {mode === 'typed' && (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-center">
                      <div className="font-serif italic text-xl font-bold text-slate-900 min-h-[28px]">{legalName.trim() || 'Your Signature'}</div>
                    </div>
                  )}

                  {mode === 'drawn' && (
                    <div className="space-y-1.5">
                      <canvas
                        ref={(el) => { canvasRefs.current[r.id] = el; }}
                        width={420}
                        height={110}
                        onPointerDown={(e) => {
                          const ctx = canvasRefs.current[r.id]?.getContext('2d');
                          if (!ctx) return;
                          e.currentTarget.setPointerCapture(e.pointerId);
                          const { x, y } = getCanvasPos(e);
                          ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0f172a';
                          ctx.beginPath(); ctx.moveTo(x, y);
                          drawingRef.current[r.id] = true;
                        }}
                        onPointerMove={(e) => {
                          if (!drawingRef.current[r.id]) return;
                          const ctx = canvasRefs.current[r.id]?.getContext('2d');
                          if (!ctx) return;
                          const { x, y } = getCanvasPos(e);
                          ctx.lineTo(x, y); ctx.stroke();
                        }}
                        onPointerUp={() => {
                          drawingRef.current[r.id] = false;
                          const c = canvasRefs.current[r.id];
                          if (c) setSigDataUrl((prev) => ({ ...prev, [r.id]: c.toDataURL('image/png') }));
                        }}
                        onPointerLeave={() => {
                          if (!drawingRef.current[r.id]) return;
                          drawingRef.current[r.id] = false;
                          const c = canvasRefs.current[r.id];
                          if (c) setSigDataUrl((prev) => ({ ...prev, [r.id]: c.toDataURL('image/png') }));
                        }}
                        className="w-full h-24 rounded-xl border border-slate-300 bg-white touch-none cursor-crosshair block"
                      />
                      <div className="flex justify-between text-[10.5px]">
                        <span style={{ color: 'var(--hs-muted)' }}>{imgData ? '✓ Captured' : 'Draw signature'}</span>
                        <button type="button" onClick={() => { const c = canvasRefs.current[r.id]; c?.getContext('2d')?.clearRect(0, 0, c.width, c.height); setSigDataUrl((prev) => ({ ...prev, [r.id]: '' })); }} className="font-bold text-rose-600 hover:underline">Clear</button>
                      </div>
                    </div>
                  )}

                  {mode === 'uploaded' && (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 flex items-center justify-between gap-2">
                      {imgData ? (
                        <div className="flex items-center gap-2 min-w-0">
                          <img src={imgData} alt="Uploaded" className="h-9 max-w-[110px] object-contain bg-white rounded border px-1" />
                          <button type="button" onClick={() => setSigDataUrl((prev) => ({ ...prev, [r.id]: '' }))} className="text-rose-600 hover:underline text-[10.5px] font-bold"><Trash2 className="w-3 h-3" /></button>
                        </div>
                      ) : (
                        <span className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>PNG / JPG / WEBP</span>
                      )}
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border bg-white text-[11px] font-bold cursor-pointer hover:border-indigo-400">
                        <Upload className="w-3 h-3 text-indigo-600" /> Choose
                        <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => handleSigFile(r.id, e)} />
                      </label>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    <Button size="sm" variant="danger" onClick={() => offerMut.mutate({ cid: r.company_id, rid: r.id, signature_name: legalName || 'Declined', accepted: false })}>
                      Decline
                    </Button>
                    <Button
                      size="sm"
                      variant="jade"
                      className="col-span-2 justify-center"
                      disabled={!ready}
                      loading={offerMut.isPending}
                      onClick={() => offerMut.mutate({
                        cid: r.company_id, rid: r.id, signature_name: legalName.trim(),
                        signature_mode: mode, signature_data_url: mode === 'typed' ? null : imgData, accepted: true,
                      })}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Accept &amp; Sign
                    </Button>
                  </div>
                </Card>
              );
            })()
          )}

          {/* Background Verification Status Card */}
          {r.bgv && (
            <Card className="p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" /> Background Verification
                </span>
                <Badge tone="indigo">{r.bgv.bgv_request_id}</Badge>
              </div>
              <div className="text-xs font-bold text-indigo-700">{r.bgv.status}</div>
              <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>
                Initiated {fmtDate(r.bgv.initiated_at)} · Target completion {fmtDate(r.bgv.expected_completion)}
              </div>
            </Card>
          )}

          {/* Auto-Provisioned Employee HRMS Portal Account Card (unlocked on BGV Clear!) */}
          {r.hrms_account && (
            <Card className="p-4 border-emerald-300 bg-gradient-to-br from-emerald-50 to-teal-50/70 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-emerald-950 inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-600" /> Employee HRMS Account Ready
                </span>
                <Badge tone="jade">Active</Badge>
              </div>
              <div className="rounded-xl bg-white border border-emerald-200 p-2.5 text-[11px] space-y-1 font-mono-num">
                <div><span className="text-slate-500 font-sans">Employee ID:</span> <strong>{r.hrms_account.employee_id}</strong></div>
                <div className="break-all"><span className="text-slate-500 font-sans">Work Email:</span> <strong>{r.hrms_account.work_email}</strong></div>
                <div><span className="text-slate-500 font-sans">Temp Password:</span> <strong>{r.hrms_account.default_password}</strong></div>
              </div>
              <a
                href={r.hrms_account.portal_url || 'http://127.0.0.1:5196/'}
                target="_blank"
                rel="noreferrer"
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition shadow-sm"
              >
                Launch Employee HRMS Portal <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </Card>
          )}
        </div>

        {/* RIGHT PRIMARY WORKSPACE: Document Vault & Progress */}
        <div className="lg:col-span-8 space-y-4">
          {docs.length === 0 ? (
            <Card className="p-8 text-center space-y-2">
              <div className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center bg-slate-100 text-slate-500">
                <FileLock2 className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-extrabold">Document Checklist Opens After Employer Confirmation</h3>
              <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
                Accept &amp; E-Sign your offer letter on the left. Once HR confirms and generates your Employee ID, your onboarding document vault will open here.
              </p>
            </Card>
          ) : (
            <Card className="p-0 overflow-hidden">
              {/* Vault Header + Progress Bar */}
              <div className="p-5 border-b space-y-3" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-extrabold">Document Submission Vault</h2>
                      <Badge tone={r.documents_locked ? 'jade' : 'saffron'}>{r.documents_stage}</Badge>
                      <Badge tone="indigo">Multiple Files Allowed</Badge>
                    </div>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                      Deadline: <strong>{fmtDate(r.documents_deadline)}</strong> · {mandatoryDone} of {mandatoryDocs.length} mandatory documents uploaded
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-extrabold font-mono-num text-indigo-700">{pctDone}%</div>
                    <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Completed</div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${pctDone}%`,
                      background: pctDone === 100 ? 'linear-gradient(90deg, #10b981, #059669)' : 'linear-gradient(90deg, #4f46e5, #0ea5e9)',
                    }}
                  />
                </div>

                {/* Prominent Caution Banner */}
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-[11px] leading-relaxed">
                    <strong>Caution: Once documents are uploaded, they cannot be replaced or deleted.</strong> Verify each file carefully and select <strong>all required files together</strong> for multi-file items (e.g., 3 salary slips, degree marksheets, front &amp; back ID proofs). Contact HR if controlled resubmission is needed.
                  </div>
                </div>

                {/* Filter Tabs */}
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  {([
                    { id: 'all', label: 'All', count: docs.length },
                    { id: 'pending', label: 'Pending', count: docs.length - totalUploaded },
                    { id: 'uploaded', label: 'Uploaded', count: totalUploaded },
                    { id: 'mandatory', label: 'Mandatory', count: mandatoryDocs.length },
                    { id: 'optional', label: 'Optional', count: docs.length - mandatoryDocs.length },
                  ] as const).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setDocFilter(f.id)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold border transition ${
                        docFilter === f.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      {f.label} <span className="font-mono-num opacity-75">{f.count}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Clean Full-Width Document Rows */}
              <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {filteredDocs.map((d: any) => {
                  const key = `${r.id}:${d.code}`;
                  const filesList: any[] = d.files || (d.current_version ? [d.current_version] : []);
                  const hasFiles = filesList.length > 0;
                  const canUpload = (!r.documents_locked && !hasFiles) || Boolean(d.unlocked_for_resubmission);
                  const acceptAttr = (d.formats || ['pdf', 'jpg', 'jpeg', 'png']).map((ext: string) => `.${ext}`).join(',');
                  const isUploading = uploadingKey === key;

                  return (
                    <div key={d.code} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60 transition">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                            d.status === 'approved'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                              : d.unlocked_for_resubmission
                                ? 'bg-amber-50 border-amber-300 text-amber-600'
                                : hasFiles
                                  ? 'bg-indigo-50 border-indigo-200 text-indigo-600'
                                  : 'bg-slate-100 border-slate-200 text-slate-500'
                          }`}
                        >
                          {d.status === 'approved' ? <CheckCircle2 className="w-4 h-4" /> : d.unlocked_for_resubmission ? <Unlock className="w-4 h-4" /> : hasFiles ? <Lock className="w-4 h-4" /> : <UploadCloud className="w-4 h-4" />}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-xs">{d.name}</span>
                            <Badge tone={d.mandatory ? 'rose' : 'neutral'}>{d.mandatory ? 'Mandatory' : 'Optional'}</Badge>
                            <Badge tone={d.status === 'approved' ? 'jade' : d.status === 'resubmission_required' ? 'saffron' : d.status === 'rejected' ? 'rose' : hasFiles ? 'indigo' : 'neutral'}>
                              {d.status === 'pending_upload' && hasFiles ? `${filesList.length} uploaded` : d.status.replace(/_/g, ' ')}
                            </Badge>
                          </div>
                          <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>
                            {(d.formats || []).join(' / ').toUpperCase()} · Max {d.max_mb} MB each · Multiple files supported
                          </div>
                          {d.hr_remarks && (
                            <div className="text-[10.5px] font-semibold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded inline-block">
                              HR: {d.hr_remarks}
                            </div>
                          )}

                          {/* Attached File Chips (Read-Only View, No Delete) */}
                          {hasFiles && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {filesList.map((f: any, fi: number) => (
                                <button
                                  key={f.file_id || `${f.file_name}-${fi}`}
                                  type="button"
                                  onClick={() => f.file_id && openUploadedFile(r.company_id, r.id, f.file_id, f.file_name)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border bg-white text-[10.5px] font-semibold hover:border-indigo-400 hover:bg-indigo-50 transition max-w-[260px]"
                                  style={{ borderColor: 'var(--hs-border)' }}
                                  title="Click to View / Download"
                                >
                                  <FileText className="w-3 h-3 text-indigo-600 shrink-0" />
                                  <span className="truncate">{f.file_name}</span>
                                  <ExternalLink className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right Action Column */}
                      <div className="shrink-0 sm:pl-2">
                        {canUpload ? (
                          <label
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-bold cursor-pointer transition shadow-sm ${
                              isUploading ? 'opacity-60 pointer-events-none bg-slate-200 text-slate-600' : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                            }`}
                          >
                            <Upload className="w-3.5 h-3.5" />
                            {isUploading ? 'Uploading…' : d.unlocked_for_resubmission ? 'Re-Upload File(s)' : 'Choose File(s)'}
                            <input
                              type="file"
                              multiple
                              accept={acceptAttr}
                              className="hidden"
                              onChange={(e) => {
                                const selected = e.target.files;
                                if (selected && selected.length > 0) {
                                  if (window.confirm(`Once uploaded, ${selected.length} file(s) for "${d.name}" cannot be replaced or deleted. Confirm upload?`)) {
                                    uploadFiles(r.company_id, r.id, d.code, selected);
                                  }
                                }
                                e.target.value = '';
                              }}
                            />
                          </label>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-[10.5px] font-bold">
                            <Lock className="w-3 h-3" /> {r.documents_locked ? 'Locked' : 'Uploaded · Locked'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
                {filteredDocs.length === 0 && (
                  <div className="p-8 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
                    No documents match this filter.
                  </div>
                )}
              </div>

              {/* Sticky Bottom Final Submit & Lock Bar */}
              <div className="p-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <div className="text-xs">
                  <strong>{mandatoryDone}/{mandatoryDocs.length} mandatory documents uploaded.</strong>{' '}
                  <span style={{ color: 'var(--hs-muted)' }}>
                    {r.documents_locked
                      ? 'Submitted & permanently locked for HR and BGV verification.'
                      : 'Review all files carefully before final submission.'}
                  </span>
                </div>
                {r.documents_locked ? (
                  <Badge tone="jade"><Lock className="w-3 h-3" /> Documents Submitted &amp; Locked</Badge>
                ) : (
                  <Button
                    size="sm"
                    variant="saffron"
                    loading={lockMut.isPending}
                    onClick={() => {
                      if (window.confirm('After final submission, all submitted documents will be LOCKED against edits. Continue?')) {
                        lockMut.mutate({ cid: r.company_id, rid: r.id });
                      }
                    }}
                  >
                    <Lock className="w-3.5 h-3.5" /> Final Submit &amp; Lock Documents
                  </Button>
                )}
              </div>
            </Card>
          )}

          {/* Candidate-Safe Onboarding Timeline */}
          <Card className="p-5 space-y-3">
            <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
              Recruitment &amp; Onboarding Timeline
            </div>
            <div className="space-y-2.5">
              {[...(r.history || [])].reverse().map((h: any, i: number) => (
                <div key={i} className="flex items-start gap-3 text-xs">
                  <div className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${i === 0 ? 'bg-indigo-600 ring-4 ring-indigo-100' : 'bg-slate-300'}`} />
                  <div className="min-w-0 flex-1 pb-2 border-b last:border-b-0" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <strong className="text-slate-900">{h.current_status}</strong>
                      <span className="text-[10.5px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>{fmtDate(h.updated_at)}</span>
                    </div>
                    {h.candidate_remarks && <div className="text-[11px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>{h.candidate_remarks}</div>}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {viewOfferReq?.offer && (
        <OfferPackViewerModal
          offer={viewOfferReq.offer}
          candidateName={viewOfferReq.candidate_name || 'Candidate'}
          requestId={viewOfferReq.recruitment_request_id}
          employeeId={viewOfferReq.employee_id}
          companyName={viewOfferReq.company_name}
          onClose={() => setViewOfferReq(null)}
        />
      )}
    </div>
  );
};
