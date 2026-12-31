import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, Calendar, CheckCircle2, ClipboardCheck, Copy, ExternalLink,
  RefreshCw, Save, Trash2, Video,
} from 'lucide-react';
import { api, API_BASE, Badge, Button, Card, SkeletonCard, useToast } from '@hiresphere/shared-ui';

function resolveAsset(url?: string | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  if (url.startsWith('/api/')) return `${API_BASE.replace(/\/api\/v1\/?$/, '')}${url}`;
  return url;
}

const CHECKLIST_ITEMS = [
  { key: 'identity_verified', label: 'Candidate identity & contact verified' },
  { key: 'skills_confirmed', label: 'Core technical skills confirmed' },
  { key: 'ctc_aligned', label: 'Current & expected CTC aligned with budget' },
  { key: 'notice_confirmed', label: 'Notice period & joining timeline confirmed' },
  { key: 'location_aligned', label: 'Work location / hybrid-remote mode aligned' },
];

export const ScreeningPage: React.FC = () => {
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [tab, setTab] = useState<'in_screening' | 'completed' | 'scheduled' | 'iv_completed' | 'evaluation' | 'selected' | 'on_hold' | 'rejected' | 'all'>('in_screening');
  const [selectedRid, setSelectedRid] = useState<string>(params.get('req') || '');
  const [queueSearch, setQueueSearch] = useState('');
  const [recruiterFilter, setRecruiterFilter] = useState('ALL');
  const [pane, setPane] = useState<'intake' | 'zoom' | 'paneling' | 'scorecard' | 'history'>('intake');

  const defaultPaneForStatus = (st?: string): typeof pane => {
    if (!st || ['Shortlisted', 'Recruitment Initiated', 'Screening in Progress'].includes(st)) return 'intake';
    if (['Screening Completed', 'Interview Scheduled', 'Interview Completed'].includes(st)) return 'zoom';
    if (['Under Evaluation', 'Selected'].includes(st)) return 'scorecard';
    return 'history';
  };

  const tabForStatus = (st?: string): typeof tab => {
    if (!st || ['Shortlisted', 'Recruitment Initiated', 'Screening in Progress'].includes(st)) return 'in_screening';
    if (st === 'Screening Completed') return 'completed';
    if (st === 'Interview Scheduled') return 'scheduled';
    if (st === 'Interview Completed') return 'iv_completed';
    if (st === 'Under Evaluation') return 'evaluation';
    if (['Selected', 'Offer Released', 'Offer Accepted', 'Offer Confirmed'].includes(st)) return 'selected';
    if (st === 'On Hold') return 'on_hold';
    if (['Rejected', 'Cancelled'].includes(st)) return 'rejected';
    return 'all';
  };

  // Screening intake form
  const [form, setForm] = useState({
    current_ctc_lpa: '',
    expected_ctc_lpa: '',
    notice_period_days: '',
    preferred_location: '',
    work_mode_pref: 'hybrid',
    availability_slot: '',
    communication_rating: 4,
    technical_rating: 4,
    checklist: {} as Record<string, boolean>,
    candidate_notes: '',
    internal_notes: '',
  });

  // L1 / Next-Round Zoom interview form
  const [zoomForm, setZoomForm] = useState({
    round_label: 'L1',
    title: 'Level 1 Technical & Screening Interview',
    scheduled_at: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 16),
    duration_minutes: 45,
    interviewer_name: '',
    interviewer_email: '',
    panel_name: '',
    candidate_notes: '',
    internal_notes: '',
  });

  // Confidential Interviewer Feedback & Next-Level Decision state
  const [fbOpenId, setFbOpenId] = useState<string | null>(null);
  const [reschedOpenId, setReschedOpenId] = useState<string | null>(null);
  const [reschedForm, setReschedForm] = useState({
    scheduled_at: '',
    duration_minutes: 45,
    interviewer_name: '',
    interviewer_email: '',
    reason: '',
  });
  const [fbForm, setFbForm] = useState({
    technical_score: 4,
    communication_score: 4,
    problem_solving_score: 4,
    recommendation: 'hire',
    strengths: '',
    concerns: '',
    internal_comments: '',
    next_action: 'move_to_l2',
    candidate_message: '',
  });
  const [hrDiscForm, setHrDiscForm] = useState({
    offered_ctc_lpa: '',
    fixed_ctc_lpa: '',
    variable_pay_lpa: '',
    joining_bonus_lpa: '',
    joining_date: '',
    work_location: '',
    probation_months: 3,
    notice_period_days: 60,
    offer_validity_days: 7,
    benefits: 'Health Insurance (Family Floater), PF & Gratuity, Hybrid WFH, Annual Learning Budget',
    notes: '',
  });
  const BENEFIT_PRESETS = [
    'Health Insurance (₹10L Family Floater)',
    'PF & Gratuity',
    'Hybrid WFH Flexibility',
    'Annual Learning Budget',
    'ESOP / Stock Options',
    'Relocation Assistance',
    'Performance Bonus',
    'Meal & Wellness Card',
  ];

  const rescheduleMut = useMutation({
    mutationFn: (ivId: string) =>
      api.put(`/employers/lifecycle/requests/${active.id}/interviews/${ivId}/reschedule`, {
        ...reschedForm,
        duration_minutes: Number(reschedForm.duration_minutes),
      }),
    onSuccess: (r) => {
      toast(r.message, 'success');
      setReschedOpenId(null);
      invalidate();
      qc.invalidateQueries({ queryKey: ['cand-ivs'] });
      qc.invalidateQueries({ queryKey: ['emp-interviews'] });
    },
    onError: (e: any) => toast(e.message || 'Could not reschedule interview', 'error'),
  });

  const feedbackMut = useMutation({
    mutationFn: ({ ivId, isHr }: { ivId: string; isHr: boolean }) =>
      api.post(`/employers/lifecycle/requests/${active.id}/interviews/${ivId}/feedback`, {
        ...fbForm,
        technical_score: Number(fbForm.technical_score),
        communication_score: Number(fbForm.communication_score),
        problem_solving_score: Number(fbForm.problem_solving_score),
        hr_discussion: isHr
          ? {
              offered_ctc_lpa: hrDiscForm.offered_ctc_lpa === '' ? null : Number(hrDiscForm.offered_ctc_lpa),
              fixed_ctc_lpa: hrDiscForm.fixed_ctc_lpa === '' ? null : Number(hrDiscForm.fixed_ctc_lpa),
              variable_pay_lpa: hrDiscForm.variable_pay_lpa === '' ? null : Number(hrDiscForm.variable_pay_lpa),
              joining_bonus_lpa: hrDiscForm.joining_bonus_lpa === '' ? null : Number(hrDiscForm.joining_bonus_lpa),
              joining_date: hrDiscForm.joining_date,
              work_location: hrDiscForm.work_location,
              probation_months: Number(hrDiscForm.probation_months || 0),
              notice_period_days: Number(hrDiscForm.notice_period_days || 0),
              offer_validity_days: Number(hrDiscForm.offer_validity_days || 7),
              benefits: hrDiscForm.benefits,
              notes: hrDiscForm.notes,
            }
          : undefined,
      }),
    onSuccess: (r) => {
      toast(r.message, 'success');
      setFbOpenId(null);
      if (r.data?.request?.status) setTab(tabForStatus(r.data.request.status));
      invalidate();
      qc.invalidateQueries({ queryKey: ['cand-ivs'] });
    },
    onError: (e: any) => toast(e.message || 'Could not submit feedback', 'error'),
  });

  const q = useQuery({
    queryKey: ['emp-lifecycle-bgv'],
    queryFn: () => api.get('/employers/lifecycle'),
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'hs_avatar_changed') qc.invalidateQueries({ queryKey: ['emp-lifecycle-bgv'] });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [qc]);
  const zoomQ = useQuery({
    queryKey: ['emp-zoom-integration'],
    queryFn: () => api.get('/employers/lifecycle/integrations/zoom'),
  });

  const allRequests: any[] = q.data?.data?.requests || [];
  const recruiterOptions: string[] = Array.from(
    new Set(
      (q.data?.data?.recruiters || allRequests.map((r: any) => r.recruiter_name || r.initiated_by).filter(Boolean)) as string[],
    ),
  ).sort();
  const requests: any[] = recruiterFilter === 'ALL'
    ? allRequests
    : allRequests.filter((r) => (r.recruiter_name || r.initiated_by || 'HR Team') === recruiterFilter);
  const zoom = zoomQ.data?.data || { connected: false };

  const inScreening = requests.filter((r) => ['Shortlisted', 'Recruitment Initiated', 'Screening in Progress'].includes(r.status));
  const completed = requests.filter((r) => r.status === 'Screening Completed');
  const scheduled = requests.filter((r) => r.status === 'Interview Scheduled');
  const ivCompleted = requests.filter((r) => r.status === 'Interview Completed');
  const evaluation = requests.filter((r) => r.status === 'Under Evaluation');
  const selectedList = requests.filter((r) => ['Selected', 'Offer Released', 'Offer Accepted', 'Offer Confirmed'].includes(r.status));
  const onHoldList = requests.filter((r) => r.status === 'On Hold');
  const rejectedList = requests.filter((r) => ['Rejected', 'Cancelled'].includes(r.status));

  const visibleList =
    tab === 'in_screening' ? inScreening
      : tab === 'completed' ? completed
        : tab === 'scheduled' ? scheduled
          : tab === 'iv_completed' ? ivCompleted
            : tab === 'evaluation' ? evaluation
              : tab === 'selected' ? selectedList
                : tab === 'on_hold' ? onHoldList
                  : tab === 'rejected' ? rejectedList
                    : requests;

  useEffect(() => {
    const reqParam = params.get('req');
    if (!reqParam) return;
    setSelectedRid(reqParam);
    const match = requests.find((r) => r.recruitment_request_id === reqParam || r.id === reqParam);
    if (match) setTab(tabForStatus(match.status));
  }, [params, requests.length]);

  const active =
    requests.find((r) => r.recruitment_request_id === selectedRid || r.id === selectedRid) ||
    visibleList[0] ||
    null;

  useEffect(() => {
    if (!active) return;
    setPane(defaultPaneForStatus(active.status));
    const sc = active.screening || {};
    const cp = active.candidate_profile || {};
    const hasSaved = !!active.screening;
    const expLpa =
      sc.expected_ctc_lpa ??
      (cp.expected_salary_max ? Math.round((Number(cp.expected_salary_max) / 100000) * 10) / 10 : '');
    const defaultMode =
      sc.work_mode_pref ||
      (Array.isArray(cp.work_modes) && cp.work_modes[0] ? String(cp.work_modes[0]).toLowerCase() : 'hybrid');
    setForm({
      current_ctc_lpa: sc.current_ctc_lpa ?? '',
      expected_ctc_lpa: expLpa,
      notice_period_days: sc.notice_period_days ?? cp.notice_period_days ?? '',
      preferred_location: sc.preferred_location || cp.city || (Array.isArray(cp.desired_locations) && cp.desired_locations[0]) || '',
      work_mode_pref: ['hybrid', 'remote', 'office'].includes(defaultMode) ? defaultMode : 'hybrid',
      availability_slot: sc.availability_slot || '',
      communication_rating: sc.communication_rating ?? 4,
      technical_rating: sc.technical_rating ?? 4,
      checklist: sc.checklist || {},
      candidate_notes: sc.candidate_notes || '',
      internal_notes: sc.internal_notes || '',
    });
    if (active?.id) {
      setZoomForm((prev) => ({
        ...prev,
        title: `${active.job_title || 'Job Role'}`,
      }));
    }
  }, [active?.id, active?.job_title, active?.screening?.updated_at]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['emp-lifecycle-bgv'] });
    qc.invalidateQueries({ queryKey: ['ats-pipeline'] });
    qc.invalidateQueries({ queryKey: ['cand-lifecycle-me'] });
    qc.invalidateQueries({ queryKey: ['my-apps'] });
  };

  const buildScreeningPayload = (markCompleted: boolean) => ({
    current_ctc_lpa: form.current_ctc_lpa === '' ? null : Number(form.current_ctc_lpa),
    expected_ctc_lpa: form.expected_ctc_lpa === '' ? null : Number(form.expected_ctc_lpa),
    notice_period_days: form.notice_period_days === '' ? null : Number(form.notice_period_days),
    preferred_location: form.preferred_location,
    work_mode_pref: form.work_mode_pref,
    availability_slot: form.availability_slot,
    communication_rating: Number(form.communication_rating),
    technical_rating: Number(form.technical_rating),
    checklist: form.checklist,
    candidate_notes: form.candidate_notes,
    internal_notes: form.internal_notes,
    mark_completed: markCompleted,
  });

  const saveScreeningMut = useMutation({
    mutationFn: (markCompleted: boolean) =>
      api.put(`/employers/lifecycle/requests/${active.id}/screening`, buildScreeningPayload(markCompleted)),
    onSuccess: (r) => {
      toast(r.message, 'success');
      if (r.data?.status) setTab(tabForStatus(r.data.status));
      invalidate();
    },
    onError: (e: any) => toast(e.message || 'Could not save screening details', 'error'),
  });

  const stageActionMut = useMutation({
    mutationFn: ({ status, candidate_remarks, internal_remarks }: { status: string; candidate_remarks: string; internal_remarks: string }) =>
      api.post(`/employers/lifecycle/requests/${active.id}/stage`, { status, candidate_remarks, internal_remarks }),
    onSuccess: (r) => {
      toast(r.message, 'success');
      if (r.data?.status) setTab(tabForStatus(r.data.status));
      invalidate();
    },
    onError: (e: any) => toast(e.message || 'Could not update stage', 'error'),
  });

  const scheduleZoomMut = useMutation({
    mutationFn: () =>
      api.post(`/employers/lifecycle/requests/${active.id}/schedule-l1-zoom`, {
        ...zoomForm,
        duration_minutes: Number(zoomForm.duration_minutes),
      }),
    onSuccess: (r) => {
      toast(r.message, 'success');
      setTab('scheduled');
      invalidate();
      qc.invalidateQueries({ queryKey: ['emp-interviews'] });
    },
    onError: (e: any) => toast(e.message || 'Could not schedule Zoom interview', 'error'),
  });

  const roundStatusMut = useMutation({
    mutationFn: ({ ivId, status }: { ivId: string; status: string }) =>
      api.put(`/employers/lifecycle/requests/${active.id}/interviews/${ivId}/status`, { status }),
    onSuccess: (r) => {
      toast(r.message, 'success');
      if (r.data?.request?.status) setTab(tabForStatus(r.data.request.status));
      invalidate();
      qc.invalidateQueries({ queryKey: ['cand-ivs'] });
    },
    onError: (e: any) => toast(e.message || 'Could not update interview status', 'error'),
  });

  const deleteReqMut = useMutation({
    mutationFn: () => api.del(`/employers/lifecycle/requests/${active.id}`),
    onSuccess: (r) => {
      toast(r.message, 'success');
      setSelectedRid('');
      invalidate();
      qc.invalidateQueries({ queryKey: ['cand-ivs'] });
      qc.invalidateQueries({ queryKey: ['emp-interviews'] });
    },
    onError: (e: any) => toast(e.message || 'Could not delete request', 'error'),
  });

  const connectDemoZoomMut = useMutation({
    mutationFn: () =>
      api.put('/employers/lifecycle/integrations/zoom', {
        account_id: 'DEMO_SANDBOX_ACCT_01',
        client_id: 'DEMO_SANDBOX_CLIENT_01',
        client_secret: 'DemoSandboxSecret2026',
        host_email: 'demo-sandbox@kalaveda.example.in',
        passcode_required: true,
        waiting_room: true,
      }),
    onSuccess: () => {
      toast('Demo / Sandbox Zoom connected for testing!', 'success');
      qc.invalidateQueries({ queryKey: ['emp-zoom-integration'] });
    },
    onError: (e: any) => toast(e.message || 'Could not enable Demo Zoom', 'error'),
  });

  const allChecklistDone = CHECKLIST_ITEMS.every((c) => !!form.checklist[c.key]);
  const hasSavedScreening = Boolean(active?.screening?.updated_at);
  const isScreeningDirty = (() => {
    if (!hasSavedScreening) return false;
    const sc = active.screening || {};
    const normNum = (v: any) => (v === '' || v === null || v === undefined ? '' : String(Number(v)));
    const checksEqual = CHECKLIST_ITEMS.every((c) => Boolean(form.checklist[c.key]) === Boolean(sc.checklist?.[c.key]));
    return (
      normNum(form.current_ctc_lpa) !== normNum(sc.current_ctc_lpa) ||
      normNum(form.expected_ctc_lpa) !== normNum(sc.expected_ctc_lpa) ||
      normNum(form.notice_period_days) !== normNum(sc.notice_period_days) ||
      (form.preferred_location || '') !== (sc.preferred_location || '') ||
      (form.work_mode_pref || 'hybrid') !== (sc.work_mode_pref || 'hybrid') ||
      (form.availability_slot || '') !== (sc.availability_slot || '') ||
      Number(form.communication_rating) !== Number(sc.communication_rating ?? 4) ||
      Number(form.technical_rating) !== Number(sc.technical_rating ?? 4) ||
      (form.candidate_notes || '') !== (sc.candidate_notes || '') ||
      (form.internal_notes || '') !== (sc.internal_notes || '') ||
      !checksEqual
    );
  })();
  const canScheduleZoom = Boolean(zoom.connected && hasSavedScreening && !isScreeningDirty);

  return (
    <div className="space-y-3.5 w-full">
      {/* Minimal Editorial Command Header Ribbon */}
      <div
        className="rounded-2xl border bg-white px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-sm"
        style={{ borderColor: '#E2E8F0', borderLeft: '4px solid #EA580C' }}
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 flex-wrap">
            <span>Evaluate</span>
            <span className="opacity-40">/</span>
            <span className="text-orange-600">Screening Workbench</span>
            <span className="opacity-40">·</span>
            <span className={`inline-flex items-center gap-1 normal-case tracking-normal font-bold ${zoom.connected ? 'text-emerald-700' : 'text-amber-700'}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${zoom.connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
              {zoom.connected ? `Zoom Ready (${zoom.host_email})` : 'Zoom Not Connected'}
            </span>
          </div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Candidate Screening &amp; Interview Scheduling</h1>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <select
            value={recruiterFilter}
            onChange={(e) => setRecruiterFilter(e.target.value)}
            aria-label="Filter by recruiter"
            className="px-2.5 py-1.5 rounded-xl border text-xs font-bold bg-slate-50 text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20"
            style={{ borderColor: '#E2E8F0' }}
          >
            <option value="ALL">All Recruiters ({allRequests.length})</option>
            {recruiterOptions.map((rec) => (
              <option key={rec} value={rec}>
                {rec} ({allRequests.filter((r) => (r.recruiter_name || r.initiated_by || 'HR Team') === rec).length})
              </option>
            ))}
          </select>
          {!zoom.connected && (
            <Button size="sm" variant="jade" loading={connectDemoZoomMut.isPending} onClick={() => connectDemoZoomMut.mutate()}>
              <Video className="w-3.5 h-3.5" /> Enable Demo Zoom
            </Button>
          )}
          <Link to="/integrations">
            <Button size="sm" variant={zoom.connected ? 'outline' : 'saffron'}>
              <Video className="w-3.5 h-3.5" /> {zoom.connected ? 'Zoom Settings' : 'Connect Zoom'}
            </Button>
          </Link>
          <Button size="sm" variant="outline" onClick={() => { q.refetch(); zoomQ.refetch(); }}>
            <RefreshCw className={`w-3.5 h-3.5 ${q.isFetching ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Employer-Only Zoom Guard Notice (only when disconnected) */}
      {!zoom.connected && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
            <span><strong>Zoom required:</strong> Connect your company Zoom account or click <strong>Enable Demo Zoom</strong> to unlock interview scheduling.</span>
          </div>
          <Link to="/integrations" className="font-extrabold text-amber-800 underline inline-flex items-center gap-1 shrink-0">
            Integrations <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
      )}

      {/* UNIFIED Interactive Stage-Filter Ribbon (replaces separate KPI row + tab bar — puts workbench above the fold!) */}
      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-1.5">
        {([
          { id: 'in_screening', label: 'Screening', count: inScreening.length, accent: '#EA580C' },
          { id: 'completed', label: 'Screen Done', count: completed.length, accent: '#4F46E5' },
          { id: 'scheduled', label: 'IV Scheduled', count: scheduled.length, accent: '#0284C7' },
          { id: 'iv_completed', label: 'IV Done', count: ivCompleted.length, accent: '#0891B2' },
          { id: 'evaluation', label: 'Evaluation', count: evaluation.length, accent: '#7C3AED' },
          { id: 'selected', label: 'Selected', count: selectedList.length, accent: '#059669' },
          { id: 'on_hold', label: 'On Hold', count: onHoldList.length, accent: '#D97706' },
          { id: 'rejected', label: 'Rejected', count: rejectedList.length, accent: '#E11D48' },
          { id: 'all', label: 'All Reqs', count: requests.length, accent: '#0F172A' },
        ] as const).map((t) => {
          const isAct = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`group text-left rounded-xl border px-3 py-2 transition relative overflow-hidden ${
                isAct
                  ? 'bg-white border-slate-900 shadow-sm ring-1 ring-slate-900/10'
                  : 'bg-white/75 border-slate-200 hover:bg-white hover:border-slate-300'
              }`}
            >
              <div
                className="h-0.5 absolute top-0 left-0 right-0 transition-opacity"
                style={{ backgroundColor: t.accent, opacity: isAct ? 1 : t.count > 0 ? 0.55 : 0.15 }}
              />
              <div className="text-[10px] font-bold uppercase tracking-wider truncate" style={{ color: isAct ? t.accent : '#64748B' }}>
                {t.label}
              </div>
              <div className="text-lg font-extrabold font-mono-num leading-tight mt-0.5 text-slate-900">
                {t.count}
              </div>
            </button>
          );
        })}
      </div>

      {q.isLoading ? (
        <div className="grid md:grid-cols-3 gap-4"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-4 items-start">
          {/* Left Candidate Queue with Search */}
          <Card className="lg:col-span-4 p-0 overflow-hidden lg:sticky lg:top-4">
            <div className="px-3.5 py-2.5 border-b space-y-2" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
              <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
                <span>Candidate Queue ({visibleList.length})</span>
                {tab !== 'all' && <button type="button" onClick={() => setTab('all')} className="text-indigo-700 hover:underline normal-case">View All</button>}
              </div>
              <input
                value={queueSearch}
                onChange={(e) => setQueueSearch(e.target.value)}
                placeholder="Search name, REQ-ID, role…"
                className="w-full px-2.5 py-1.5 rounded-lg border bg-white text-[11px] outline-none focus:ring-2 focus:ring-indigo-500/20"
                style={{ borderColor: 'var(--hs-border)' }}
              />
            </div>
            {visibleList.filter((r) => !queueSearch.trim() || `${r.candidate_name} ${r.recruitment_request_id} ${r.job_title}`.toLowerCase().includes(queueSearch.trim().toLowerCase())).length === 0 ? (
              <div className="p-6 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
                No profiles match. Start screening from <Link to="/candidates" className="underline font-bold">Candidate Search</Link>.
              </div>
            ) : (
              <div className="divide-y max-h-[70vh] overflow-y-auto" style={{ borderColor: 'var(--hs-border)' }}>
                {visibleList
                  .filter((r) => !queueSearch.trim() || `${r.candidate_name} ${r.recruitment_request_id} ${r.job_title}`.toLowerCase().includes(queueSearch.trim().toLowerCase()))
                  .map((r) => {
                  const sel = active?.id === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedRid(r.recruitment_request_id)}
                      className="w-full text-left px-4 py-3 space-y-1 transition hover:bg-slate-50"
                      style={sel ? { backgroundColor: 'var(--hs-indigo-soft)', borderLeft: '3px solid var(--hs-indigo)' } : { borderLeft: '3px solid transparent' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num text-[10.5px] font-extrabold text-indigo-700">{r.recruitment_request_id}</span>
                        <div className="flex items-center gap-1 flex-wrap justify-end">
                          {(() => {
                            const ivs = r.interviews || [];
                            const latest = ivs[ivs.length - 1];
                            return latest ? (
                              <span className="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-800">
                                {latest.round}
                              </span>
                            ) : null;
                          })()}
                          <Badge tone={r.status === 'Interview Scheduled' ? 'jade' : r.status === 'Screening Completed' ? 'indigo' : 'saffron'}>{r.status}</Badge>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        {resolveAsset(r.avatar_url) ? (
                          <img
                            src={resolveAsset(r.avatar_url)!}
                            alt={r.candidate_name}
                            className="w-9 h-9 rounded-full object-cover object-top border shrink-0"
                            style={{ borderColor: 'var(--hs-border)' }}
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full flex items-center justify-center text-[11px] font-extrabold text-white shrink-0" style={{ background: 'linear-gradient(135deg, var(--hs-saffron), var(--hs-orchid))' }}>
                            {(r.candidate_name || 'C').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-extrabold text-xs truncate" style={{ color: 'var(--hs-ink)' }}>{r.candidate_name}</div>
                          <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>{r.job_title}</div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Right Tabbed Candidate Evaluation Studio */}
          {active && (
            <div className="lg:col-span-8 space-y-3">
              {/* Persistent Candidate Header Card + 4-Tab Workspace Switcher */}
              <Card className="p-0 overflow-hidden">
                <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {resolveAsset(active.avatar_url) ? (
                      <img
                        src={resolveAsset(active.avatar_url)!}
                        alt={active.candidate_name}
                        className="w-12 h-12 rounded-xl object-cover object-top border shadow-sm shrink-0"
                        style={{ borderColor: 'var(--hs-border)' }}
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl flex items-center justify-center text-sm font-extrabold text-white shadow-sm shrink-0" style={{ background: 'linear-gradient(135deg, var(--hs-saffron), var(--hs-orchid))' }}>
                        {(active.candidate_name || 'C').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono-num text-[11px] font-extrabold text-indigo-700">{active.recruitment_request_id}</span>
                        {active.pan_id && (
                          <span className="font-mono-num text-[10.5px] font-extrabold px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700" title="Unique HireSphere Platform Candidate PAN ID">
                            PAN: {active.pan_id}
                          </span>
                        )}
                        {(active.recruiter_name || active.initiated_by) && (
                          <span className="text-[10.5px] font-bold px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
                            Recruiter: {active.recruiter_name || active.initiated_by}
                          </span>
                        )}
                        <Badge tone={active.status === 'Interview Scheduled' ? 'jade' : active.status === 'Screening Completed' ? 'indigo' : 'saffron'}>{active.status}</Badge>
                        {(() => {
                          const ivs = active.interviews || [];
                          const latest = ivs[ivs.length - 1];
                          if (!latest) return null;
                          return (
                            <Badge tone={latest.status === 'in_progress' ? 'saffron' : latest.status === 'completed' ? 'jade' : latest.status === 'rescheduled' ? 'orchid' : 'indigo'}>
                              {latest.round} · {String(latest.status || 'scheduled').replace(/_/g, ' ').toUpperCase()}
                            </Badge>
                          );
                        })()}
                      </div>
                      <h2 className="text-base font-extrabold mt-0.5 truncate">{active.candidate_name}</h2>
                      <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>{active.job_title} · {active.candidate_email}</div>
                    </div>
                  </div>
                  <div className="flex gap-1.5 flex-wrap items-center">
                    {active.screening?.updated_at && !isScreeningDirty ? (
                      <Badge tone="jade">Saved</Badge>
                    ) : (
                      <Badge tone="saffron">{isScreeningDirty ? 'Unsaved' : 'Not Saved'}</Badge>
                    )}
                    <Button size="sm" variant="outline" loading={saveScreeningMut.isPending} onClick={() => saveScreeningMut.mutate(false)}>
                      <Save className="w-3.5 h-3.5" /> Save
                    </Button>
                    {['Shortlisted', 'Recruitment Initiated', 'Screening in Progress'].includes(active.status) && (
                      <Button size="sm" variant="jade" loading={saveScreeningMut.isPending} onClick={() => saveScreeningMut.mutate(true)}>
                        <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                      </Button>
                    )}
                    {['Selected', 'Offer Released', 'Offer Accepted', 'Offer Confirmed'].includes(active.status) && (
                      <Link to="/lifecycle-bgv">
                        <Button size="sm" variant="jade">Onboarding <ExternalLink className="w-3.5 h-3.5" /></Button>
                      </Link>
                    )}
                    {!active.employee_id && !active.bgv && (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={deleteReqMut.isPending}
                        onClick={() => {
                          if (window.confirm(`Delete ${active.recruitment_request_id} (${active.candidate_name}) from both Employer & Candidate Portals so you can start screening again?`)) {
                            deleteReqMut.mutate();
                          }
                        }}
                        title="Delete & reset screening"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                      </Button>
                    )}
                  </div>
                </div>

                {/* Focused 5-Pane Workspace Tabs (Paneling auto-enables when panel name is added & disables once done!) */}
                {(() => {
                  const allIvs: any[] = active.interviews || [];
                  const paneledIvs = allIvs.filter((iv) => Boolean((iv.panel_name || '').trim()));
                  const activePaneledIvs = paneledIvs.filter((iv) => !['completed', 'cancelled'].includes(iv.status));
                  const panelingEnabled = activePaneledIvs.length > 0;
                  const panelingDone = paneledIvs.length > 0 && activePaneledIvs.length === 0;
                  const tabsList: Array<{ id: typeof pane; label: string; badge: string; disabled?: boolean; title?: string }> = [
                    { id: 'intake', label: '1. Intake & Hike %', badge: active.screening?.updated_at ? '✓' : '!' },
                    { id: 'zoom', label: '2. Zoom Interviews', badge: String(allIvs.length) },
                    {
                      id: 'paneling',
                      label: '3. Paneling',
                      badge: panelingEnabled ? `${activePaneledIvs.length} live` : panelingDone ? 'Done' : 'Locked',
                      disabled: !panelingEnabled,
                      title: panelingEnabled
                        ? 'Active interview panel assigned — click to coordinate'
                        : panelingDone
                          ? 'Interview is done — Paneling tab is automatically disabled'
                          : 'Add an Interview Panel Name in Zoom Interviews to enable Paneling',
                    },
                    { id: 'scorecard', label: '4. Panel Scorecard', badge: `${allIvs.filter((iv: any) => iv.feedback).length} rated` },
                    { id: 'history', label: '5. Timeline & Audit', badge: String((active.history || []).length) },
                  ];
                  return (
                    <div className="px-4 border-t flex items-center gap-5 overflow-x-auto" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                      {tabsList.map((p) => {
                        const isAct = pane === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            disabled={Boolean(p.disabled)}
                            title={p.title}
                            onClick={() => { if (!p.disabled) setPane(p.id); }}
                            className={`inline-flex items-center gap-1.5 py-2.5 text-xs font-extrabold border-b-2 transition whitespace-nowrap -mb-[1px] ${
                              p.disabled
                                ? 'border-transparent text-slate-400 opacity-60 cursor-not-allowed'
                                : isAct
                                  ? 'border-indigo-600 text-indigo-800'
                                  : 'border-transparent text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            <span>{p.label}</span>
                            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono-num ${
                              p.disabled
                                ? 'bg-slate-200/70 text-slate-500'
                                : isAct
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : p.id === 'paneling'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-200/80 text-slate-600'
                            }`}>
                              {p.badge}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </Card>

              {/* PANE 1: Screening Intake & Hike % */}
              <Card className={`p-5 space-y-4 ${pane === 'intake' ? '' : 'hidden'}`}>

                {/* Unsaved screening info alert */}
                {!active.screening && (
                  <div className="rounded-xl border px-3.5 py-2.5 text-[11.5px] bg-amber-50 border-amber-300 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span>
                      <strong>Screening info is not saved in the database yet.</strong>{' '}
                      {active.candidate_profile?.notice_period_days != null || active.candidate_profile?.city
                        ? 'Known fields (Notice Period, Location) were pre-filled from the candidate profile — enter Current & Expected CTC and click Save Info.'
                        : 'Enter Current CTC, Expected CTC, Notice Period, and checklist items, then click Save Info.'}
                    </span>
                    <Button size="sm" variant="saffron" loading={saveScreeningMut.isPending} onClick={() => saveScreeningMut.mutate(false)}>
                      <Save className="w-3 h-3" /> Save Now
                    </Button>
                  </div>
                )}

                {/* Structured Candidate Screening Intake */}
                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  <label className="space-y-1"><span className="font-bold">Current CTC (LPA)</span><input type="number" step="0.5" value={form.current_ctc_lpa} onChange={(e) => setForm({ ...form, current_ctc_lpa: e.target.value })} placeholder="e.g. 18" className={inputCls} style={inputStyle} /></label>
                  <label className="space-y-1"><span className="font-bold">Expected CTC (LPA)</span><input type="number" step="0.5" value={form.expected_ctc_lpa} onChange={(e) => setForm({ ...form, expected_ctc_lpa: e.target.value })} placeholder="e.g. 26" className={inputCls} style={inputStyle} /></label>
                  {(() => {
                    const cur = form.current_ctc_lpa === '' ? NaN : Number(form.current_ctc_lpa);
                    const exp = form.expected_ctc_lpa === '' ? NaN : Number(form.expected_ctc_lpa);
                    const valid = Number.isFinite(cur) && Number.isFinite(exp) && cur > 0;
                    const diff = valid ? Math.round((exp - cur) * 100) / 100 : null;
                    const pct = valid ? Math.round(((exp - cur) / cur) * 1000) / 10 : null;
                    const maxBudgetLpa = active.job_budget?.salary_max ? Math.round((Number(active.job_budget.salary_max) / 100000) * 10) / 10 : null;
                    const minBudgetLpa = active.job_budget?.salary_min ? Math.round((Number(active.job_budget.salary_min) / 100000) * 10) / 10 : null;
                    const overBudget = valid && maxBudgetLpa != null && exp > maxBudgetLpa;
                    const toneCls =
                      !valid ? 'border-slate-200 bg-slate-50 text-slate-500'
                        : (pct ?? 0) > 50 || overBudget ? 'border-rose-300 bg-rose-50 text-rose-800'
                          : (pct ?? 0) > 30 ? 'border-amber-300 bg-amber-50 text-amber-800'
                            : 'border-emerald-300 bg-emerald-50 text-emerald-800';
                    return (
                      <div className="space-y-1">
                        <span className="font-bold block">Hike % Asked (Auto)</span>
                        <div className={`w-full px-3 py-1.5 rounded-xl border min-h-[34px] flex items-center justify-between gap-2 ${toneCls}`}>
                          {valid ? (
                            <>
                              <span className="font-extrabold font-mono-num text-xs">
                                {(pct ?? 0) >= 0 ? `+${pct}%` : `${pct}%`}
                              </span>
                              <span className="text-[10.5px] font-bold font-mono-num whitespace-nowrap">
                                {(diff ?? 0) >= 0 ? `+₹${diff}L` : `-₹${Math.abs(diff ?? 0)}L`}
                              </span>
                            </>
                          ) : (
                            <span className="text-[11px] font-medium">Enter both CTCs</span>
                          )}
                        </div>
                        {maxBudgetLpa != null && (
                          <div className={`text-[10px] font-bold ${overBudget ? 'text-rose-700' : 'text-emerald-700'}`}>
                            {valid
                              ? overBudget
                                ? `Above budget (₹${minBudgetLpa}–${maxBudgetLpa}L)`
                                : `Within budget (₹${minBudgetLpa}–${maxBudgetLpa}L)`
                              : `Role budget: ₹${minBudgetLpa}–${maxBudgetLpa} LPA`}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  <label className="space-y-1"><span className="font-bold">Notice Period (days)</span><input type="number" value={form.notice_period_days} onChange={(e) => setForm({ ...form, notice_period_days: e.target.value })} placeholder="e.g. 30" className={inputCls} style={inputStyle} /></label>
                  <label className="space-y-1"><span className="font-bold">Preferred Location</span><input value={form.preferred_location} onChange={(e) => setForm({ ...form, preferred_location: e.target.value })} placeholder="e.g. Hyderabad" className={inputCls} style={inputStyle} /></label>
                  <label className="space-y-1"><span className="font-bold">Work Mode Preference</span>
                    <select value={form.work_mode_pref} onChange={(e) => setForm({ ...form, work_mode_pref: e.target.value })} className={inputCls} style={inputStyle}>
                      <option value="hybrid">Hybrid</option>
                      <option value="remote">Remote</option>
                      <option value="office">On-Site</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">Availability for L1 (Date &amp; Time)</span>
                    <input
                      type="datetime-local"
                      value={form.availability_slot}
                      onChange={(e) => {
                        const v = e.target.value;
                        setForm({ ...form, availability_slot: v });
                        if (v) setZoomForm((zf) => ({ ...zf, scheduled_at: v }));
                      }}
                      className={inputCls}
                      style={inputStyle}
                    />
                  </label>
                  <label className="space-y-1"><span className="font-bold">Communication (1–5)</span>
                    <select value={form.communication_rating} onChange={(e) => setForm({ ...form, communication_rating: Number(e.target.value) })} className={inputCls} style={inputStyle}>
                      {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
                    </select>
                  </label>
                  <label className="space-y-1"><span className="font-bold">Technical Basics (1–5)</span>
                    <select value={form.technical_rating} onChange={(e) => setForm({ ...form, technical_rating: Number(e.target.value) })} className={inputCls} style={inputStyle}>
                      {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
                    </select>
                  </label>
                </div>

                {/* Screening Verification Checklist */}
                <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-extrabold">Screening Checklist</span>
                    <Badge tone={allChecklistDone ? 'jade' : 'neutral'}>{CHECKLIST_ITEMS.filter((i) => form.checklist[i.key]).length}/{CHECKLIST_ITEMS.length} verified</Badge>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-1.5 text-xs">
                    {CHECKLIST_ITEMS.map((item) => (
                      <label key={item.key} className="flex items-center gap-2 p-2 rounded-xl border cursor-pointer" style={{ backgroundColor: form.checklist[item.key] ? 'var(--hs-jade-soft)' : 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                        <input
                          type="checkbox"
                          checked={!!form.checklist[item.key]}
                          onChange={(e) => setForm({ ...form, checklist: { ...form.checklist, [item.key]: e.target.checked } })}
                        />
                        <span className="font-semibold">{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1"><span className="font-bold">Candidate-Visible Note</span><textarea rows={2} value={form.candidate_notes} onChange={(e) => setForm({ ...form, candidate_notes: e.target.value })} placeholder="Visible in Candidate Portal & notifications…" className={inputCls} style={inputStyle} /></label>
                  <label className="space-y-1"><span className="font-bold text-rose-700">Internal Recruiter Notes (Hidden)</span><textarea rows={2} value={form.internal_notes} onChange={(e) => setForm({ ...form, internal_notes: e.target.value })} placeholder="Confidential evaluation notes…" className={inputCls} style={inputStyle} /></label>
                </div>
              </Card>

              {/* PANE 3: Consolidated Final Evaluation Decision Scorecard */}
              {pane === 'scorecard' && (() => {
                const sc = active.screening || {};
                const cp = active.candidate_profile || {};
                const jb = active.job_budget || {};
                const curCtc = sc.current_ctc_lpa != null ? Number(sc.current_ctc_lpa) : null;
                const expCtc = sc.expected_ctc_lpa != null ? Number(sc.expected_ctc_lpa) : null;
                const hikePct = curCtc && expCtc && curCtc > 0 ? Math.round(((expCtc - curCtc) / curCtc) * 100) : null;
                const budgetMinLpa = jb.salary_min ? Math.round((Number(jb.salary_min) / 100000) * 10) / 10 : null;
                const budgetMaxLpa = jb.salary_max ? Math.round((Number(jb.salary_max) / 100000) * 10) / 10 : null;
                const withinBudget = expCtc != null && budgetMaxLpa != null ? expCtc <= budgetMaxLpa : null;
                const ratedIvs = (active.interviews || []).filter((iv: any) => iv.feedback?.overall_rating != null);
                const panelAvg = ratedIvs.length
                  ? (ratedIvs.reduce((s: number, iv: any) => s + Number(iv.feedback.overall_rating), 0) / ratedIvs.length).toFixed(2)
                  : null;
                const missingChecks = CHECKLIST_ITEMS.filter((c) => !sc.checklist?.[c.key]);
                const missingComp = curCtc == null || expCtc == null || sc.notice_period_days == null;

                return (
                  <Card className="p-5 space-y-4 border-2" style={{ borderColor: 'color-mix(in srgb, var(--hs-indigo) 35%, transparent)' }}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-indigo-soft)', color: 'var(--hs-indigo)' }}>
                            Panel Decision Scorecard
                          </span>
                          {panelAvg && <Badge tone="jade">Combined Panel Avg: {panelAvg} / 5</Badge>}
                          {missingComp && <Badge tone="rose">Missing Compensation / Notice Info</Badge>}
                          {!missingComp && withinBudget === true && <Badge tone="jade">Within Role Budget</Badge>}
                          {!missingComp && withinBudget === false && <Badge tone="saffron">Above Role Budget</Badge>}
                        </div>
                        <h3 className="text-sm font-extrabold">Under Evaluation — What to Consider Before Final Decision</h3>
                      </div>
                      <Link to="/lifecycle-bgv" className="text-[11px] font-extrabold text-indigo-700 hover:underline inline-flex items-center gap-1">
                        Onboarding &amp; BGV <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>

                    {/* 1. Swiss Editorial Split Ledger — Compensation vs Logistics */}
                    <div className="rounded-3xl border border-stone-300 bg-[#FAF9F6] p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                      <div className="lg:col-span-5 flex items-center gap-4">
                        <div className="w-20 h-20 rounded-full border-4 border-teal-600 bg-white flex flex-col items-center justify-center shrink-0 shadow-sm">
                          <span className="font-mono-num text-xl font-black leading-none text-stone-900">{panelAvg ?? '—'}</span>
                          <span className="text-[9px] font-extrabold uppercase tracking-widest text-teal-700 mt-0.5">/ 5 AVG</span>
                        </div>
                        <div className="space-y-1 min-w-0">
                          <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-stone-500">Compensation Snapshot</div>
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="text-2xl font-black font-mono-num text-stone-900">{expCtc != null ? `₹${expCtc}L` : '—'}</span>
                            <span className="text-[11px] font-semibold text-stone-500">from {curCtc != null ? `₹${curCtc}L` : '—'}</span>
                            {hikePct != null && <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black">+{hikePct}%</span>}
                          </div>
                          <div className="text-[11px] font-semibold text-stone-600">
                            Budget: <strong className="font-mono-num text-teal-800">{budgetMinLpa != null && budgetMaxLpa != null ? `₹${budgetMinLpa}–${budgetMaxLpa} LPA` : 'Open'}</strong>
                            {' · '}{sc.notice_period_days ?? cp.notice_period_days ?? '—'}d notice · {cp.total_experience_years ?? '—'}y · {sc.preferred_location || cp.city || '—'}
                          </div>
                        </div>
                      </div>

                      {/* 2. Unique Interview Round Dial Strips */}
                      <div className="lg:col-span-7 divide-y divide-stone-200 border-t lg:border-t-0 lg:border-l border-stone-200 pt-3 lg:pt-0 lg:pl-5">
                        {(active.interviews || []).length === 0 ? (
                          <div className="text-xs text-stone-400 py-4 text-center">No interview rounds recorded yet.</div>
                        ) : (active.interviews || []).map((iv: any) => {
                          const rUpper = String(iv.round || '').toUpperCase();
                          const rec = iv.feedback?.recommendation;
                          const rating = Number(iv.feedback?.overall_rating || 0);
                          const pct = Math.min(100, Math.round((rating / 5) * 100));
                          const ringColor = !iv.feedback
                            ? '#D97706'
                            : rec === 'no_hire'
                              ? '#E11D48'
                              : rec === 'hold'
                                ? '#EA580C'
                                : '#0D9488';
                          const circ = 2 * Math.PI * 16;
                          const dashOffset = circ - (pct / 100) * circ;
                          return (
                            <div key={iv.id} className="py-2.5 flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
                              <div className="flex items-center gap-3 min-w-0">
                                <svg width="42" height="42" viewBox="0 0 42 42" className="shrink-0 -rotate-90">
                                  <circle cx="21" cy="21" r="16" fill="none" stroke="#E7E5E4" strokeWidth="3.5" />
                                  <circle
                                    cx="21"
                                    cy="21"
                                    r="16"
                                    fill="none"
                                    stroke={ringColor}
                                    strokeWidth="3.5"
                                    strokeDasharray={circ}
                                    strokeDashoffset={iv.feedback ? dashOffset : circ * 0.75}
                                    strokeLinecap="round"
                                  />
                                  <text
                                    x="21"
                                    y="24"
                                    textAnchor="middle"
                                    className="rotate-90 origin-center fill-stone-900 font-mono-num"
                                    style={{ fontSize: '9px', fontWeight: 900 }}
                                  >
                                    {iv.feedback ? rating.toFixed(1) : '•••'}
                                  </text>
                                </svg>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[10px] font-black uppercase tracking-[0.14em] px-2 py-0.5 rounded bg-stone-900 text-stone-50">
                                      {rUpper || 'ROUND'}
                                    </span>
                                    <span className="text-xs font-extrabold text-stone-900 truncate">{iv.interviewer_name || 'Unassigned'}</span>
                                  </div>
                                  {iv.feedback ? (
                                    <div className="text-[10.5px] font-mono-num text-stone-500 mt-0.5">
                                      T <strong>{iv.feedback.technical_score}</strong> · C <strong>{iv.feedback.communication_score}</strong> · PS <strong>{iv.feedback.problem_solving_score}</strong>
                                      {iv.feedback.strengths ? <span className="font-sans text-teal-800 ml-2">✓ {iv.feedback.strengths}</span> : null}
                                      {iv.feedback.concerns ? <span className="font-sans text-rose-700 ml-2">! {iv.feedback.concerns}</span> : null}
                                    </div>
                                  ) : (
                                    <div className="text-[10.5px] text-amber-700 font-semibold mt-0.5">Pending evaluation</div>
                                  )}
                                </div>
                              </div>
                              <span
                                className="shrink-0 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border"
                                style={{
                                  color: ringColor,
                                  borderColor: `${ringColor}40`,
                                  backgroundColor: `${ringColor}12`,
                                }}
                              >
                                {iv.feedback ? String(rec).replace(/_/g, ' ') : iv.status}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 3. Missing Items Warning */}
                    {missingChecks.length > 0 && (
                      <div className="text-[11px] rounded-xl px-3 py-2 border bg-amber-50/70 border-amber-200 text-amber-900">
                        <strong>Pending Screening Checklist ({missingChecks.length} left):</strong>{' '}
                        {missingChecks.map((m) => m.label).join(' · ')}
                      </div>
                    )}

                    {/* 4. Final Decision Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                      <span className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                        Confirm CTC, notice period, panel alignment &amp; checklist before releasing an offer.
                      </span>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setZoomForm((z) => ({ ...z, round_label: 'Managerial', title: `${active.job_title || 'Job Role'}` }));
                            setPane('zoom');
                            toast('Switched to Zoom Interviews — pick date, time & panel for Managerial / HR round.', 'info');
                          }}
                        >
                          + Schedule Managerial / HR
                        </Button>
                        {active.status !== 'On Hold' && (
                          <Button
                            size="sm"
                            variant="outline"
                            loading={stageActionMut.isPending}
                            onClick={() => stageActionMut.mutate({
                              status: 'On Hold',
                              candidate_remarks: 'Your application is currently on hold while the hiring team completes final decisions.',
                              internal_remarks: 'Moved to On Hold from Evaluation Scorecard.',
                            })}
                          >
                            Put On Hold
                          </Button>
                        )}
                        {active.status !== 'Selected' && (
                          <Button
                            size="sm"
                            variant="jade"
                            loading={stageActionMut.isPending}
                            onClick={() => stageActionMut.mutate({
                              status: 'Selected',
                              candidate_remarks: 'Congratulations! You have cleared final evaluation and have been selected. Our HR team will share your offer next.',
                              internal_remarks: `Approved from Evaluation Scorecard. Panel Avg: ${panelAvg || 'N/A'}.`,
                            })}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Select &amp; Proceed to Offer
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })()}

              {/* PANE 2: Schedule & Manage Zoom Interviews */}
              <Card className={`p-5 space-y-4 ${pane === 'zoom' ? '' : 'hidden'}`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Video className="w-4 h-4 text-blue-600" />
                    <h3 className="text-sm font-extrabold">Schedule Level 1 Interview (Zoom)</h3>
                  </div>
                  {zoom.connected ? <Badge tone="jade">Host: {zoom.host_email}</Badge> : <Badge tone="rose">Employer Zoom Required</Badge>}
                </div>

                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  <label className="space-y-1"><span className="font-bold">Round</span>
                    <select value={zoomForm.round_label} onChange={(e) => setZoomForm({ ...zoomForm, round_label: e.target.value, title: `${active.job_title || 'Job Role'}` })} className={inputCls} style={inputStyle}>
                      <option value="L1">L1 (Technical)</option>
                      <option value="L2">L2 (Deep Dive / Arch)</option>
                      <option value="Managerial">Managerial</option>
                      <option value="HR">HR Final</option>
                    </select>
                  </label>
                  <label className="space-y-1"><span className="font-bold">Interview Title</span><input value={zoomForm.title} onChange={(e) => setZoomForm({ ...zoomForm, title: e.target.value })} className={inputCls} style={inputStyle} /></label>
                  <label className="space-y-1"><span className="font-bold">Duration</span>
                    <select value={zoomForm.duration_minutes} onChange={(e) => setZoomForm({ ...zoomForm, duration_minutes: Number(e.target.value) })} className={inputCls} style={inputStyle}>
                      {[30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} mins</option>)}
                    </select>
                  </label>
                  <label className="space-y-1"><span className="font-bold">Date &amp; Time</span><input type="datetime-local" value={zoomForm.scheduled_at} onChange={(e) => setZoomForm({ ...zoomForm, scheduled_at: e.target.value })} className={inputCls} style={inputStyle} /></label>
                  <label className="space-y-1"><span className="font-bold">Interviewer Name</span><input value={zoomForm.interviewer_name} onChange={(e) => setZoomForm({ ...zoomForm, interviewer_name: e.target.value })} placeholder="e.g. Divya Krishnan" className={inputCls} style={inputStyle} /></label>
                  <label className="space-y-1"><span className="font-bold">Interviewer Email</span><input value={zoomForm.interviewer_email} onChange={(e) => setZoomForm({ ...zoomForm, interviewer_email: e.target.value })} placeholder="hm@company.in" className={inputCls} style={inputStyle} /></label>
                  <label className="space-y-1 sm:col-span-3">
                    <span className="font-bold">Interview Panel Name <span className="font-normal text-slate-500">(Adding a panel name auto-enables the Paneling tab until the interview is done)</span></span>
                    <input value={zoomForm.panel_name} onChange={(e) => setZoomForm({ ...zoomForm, panel_name: e.target.value })} placeholder="e.g. QA Automation Architecture Panel A" className={inputCls} style={inputStyle} />
                  </label>
                </div>

                <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
                  <span
                    className={`text-[11px] font-semibold ${!canScheduleZoom ? 'text-amber-700' : ''}`}
                    style={canScheduleZoom ? { color: 'var(--hs-muted)' } : undefined}
                  >
                    {!zoom.connected
                      ? 'Connect your company Zoom account under Integrations to enable scheduling.'
                      : !hasSavedScreening
                        ? 'Save candidate screening details above (click Save Info) to enable Zoom scheduling.'
                        : isScreeningDirty
                          ? 'You have unsaved screening changes — click Save Info first to enable scheduling.'
                          : 'Scheduling automatically updates status to Interview Scheduled & sends the Zoom invite to the Candidate Portal.'}
                  </span>
                  <Button
                    size="sm"
                    variant="saffron"
                    disabled={!canScheduleZoom}
                    loading={scheduleZoomMut.isPending}
                    onClick={() => scheduleZoomMut.mutate()}
                    title={
                      !zoom.connected
                        ? 'Connect Zoom first'
                        : !hasSavedScreening
                          ? 'Save candidate screening info first'
                          : isScreeningDirty
                            ? 'Save your latest screening changes first'
                            : `Schedule ${zoomForm.round_label} via Zoom`
                    }
                  >
                    <Calendar className="w-3.5 h-3.5" /> Schedule {zoomForm.round_label} via Zoom
                  </Button>
                </div>

                {/* Scheduled Zoom Interviews + Confidential Feedback & Next-Level Decision */}
                {(active.interviews || []).length > 0 && (
                  <div className="pt-3 border-t space-y-3" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="text-xs font-extrabold">Scheduled Zoom Interviews ({active.interviews.length})</div>
                    {active.interviews.map((iv: any) => {
                      const fb = iv.feedback;
                      const isOpen = fbOpenId === iv.id;
                      return (
                        <div key={iv.id} className="rounded-2xl border overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                          <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-extrabold">{iv.title}</span>
                                <Badge tone="indigo">{iv.round}</Badge>
                                <Badge tone={iv.status === 'completed' ? 'jade' : 'saffron'}>{iv.status}</Badge>
                                {iv.candidate_outcome_label && <Badge tone="jade">{iv.candidate_outcome_label}</Badge>}
                              </div>
                              <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                                {iv.scheduled_at.replace('T', ' ')} ({iv.duration_minutes}m) · Meeting ID <strong className="font-mono-num">{iv.meeting_id}</strong>{iv.passcode ? ` · Passcode ${iv.passcode}` : ''}
                              </div>
                              <div className="text-[11px] font-mono-num truncate text-blue-700">{iv.meeting_link}</div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                              <select
                                value={iv.status || 'scheduled'}
                                disabled={roundStatusMut.isPending}
                                onChange={(e) => roundStatusMut.mutate({ ivId: iv.id, status: e.target.value })}
                                className="px-2 py-1.5 rounded-lg border bg-white text-[11px] font-bold outline-none"
                                style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                                title="Update round status live (syncs to Candidate Portal)"
                              >
                                <option value="scheduled">Scheduled</option>
                                <option value="in_progress">● In Progress</option>
                                <option value="rescheduled">Rescheduled</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Cancelled</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => navigator.clipboard?.writeText(iv.meeting_link).then(() => toast('Zoom link copied!', 'success'))}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border bg-white text-[11px] font-bold hover:bg-slate-50"
                                style={{ borderColor: 'var(--hs-border)' }}
                              >
                                <Copy className="w-3 h-3" /> Copy Link
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (reschedOpenId === iv.id) {
                                    setReschedOpenId(null);
                                  } else {
                                    setFbOpenId(null);
                                    setReschedForm({
                                      scheduled_at: iv.scheduled_at || '',
                                      duration_minutes: iv.duration_minutes || 45,
                                      interviewer_name: iv.interviewer_name || '',
                                      interviewer_email: iv.interviewer_email || '',
                                      reason: '',
                                    });
                                    setReschedOpenId(iv.id);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border bg-white text-[11px] font-bold hover:bg-indigo-50 hover:border-indigo-300 shrink-0"
                                style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-indigo)' }}
                              >
                                <Calendar className="w-3 h-3" /> {reschedOpenId === iv.id ? 'Cancel' : 'Reschedule'}
                              </button>
                              <Button
                                size="sm"
                                variant={isOpen ? 'outline' : 'saffron'}
                                onClick={() => {
                                  if (isOpen) {
                                    setFbOpenId(null);
                                  } else {
                                    setReschedOpenId(null);
                                    setFbForm({
                                      technical_score: fb?.technical_score ?? 4,
                                      communication_score: fb?.communication_score ?? 4,
                                      problem_solving_score: fb?.problem_solving_score ?? 4,
                                      recommendation: fb?.recommendation || 'hire',
                                      strengths: fb?.strengths || '',
                                      concerns: fb?.concerns || '',
                                      internal_comments: fb?.internal_comments || '',
                                      next_action: fb?.next_action || (iv.round === 'HR' ? 'selected' : 'move_to_l2'),
                                      candidate_message: '',
                                    });
                                    if (iv.round === 'HR') {
                                      const hd = fb?.hr_discussion || active.hr_terms || {};
                                      const sc = active.screening || {};
                                      const cp = active.candidate_profile || {};
                                      setHrDiscForm({
                                        offered_ctc_lpa: hd.offered_ctc_lpa ?? sc.expected_ctc_lpa ?? '',
                                        fixed_ctc_lpa: hd.fixed_ctc_lpa ?? '',
                                        variable_pay_lpa: hd.variable_pay_lpa ?? '',
                                        joining_bonus_lpa: hd.joining_bonus_lpa ?? '',
                                        joining_date: hd.joining_date || new Date(Date.now() + Number(sc.notice_period_days ?? cp.notice_period_days ?? 30) * 86400000).toISOString().slice(0, 10),
                                        work_location: hd.work_location || sc.preferred_location || cp.city || '',
                                        probation_months: hd.probation_months ?? 3,
                                        notice_period_days: hd.notice_period_days ?? 60,
                                        offer_validity_days: hd.offer_validity_days ?? 7,
                                        benefits: hd.benefits || 'Health Insurance (₹10L Family Floater), PF & Gratuity, Hybrid WFH Flexibility, Annual Learning Budget',
                                        notes: hd.notes || '',
                                      });
                                    }
                                    setFbOpenId(iv.id);
                                  }
                                }}
                              >
                                {isOpen ? 'Close' : fb ? 'Edit Feedback & Next Step' : 'Give Feedback & Next Step'}
                              </Button>
                            </div>
                          </div>

                          {/* Inline Reschedule Panel */}
                          {reschedOpenId === iv.id && (
                            <div className="border-t bg-indigo-50/40 p-4 space-y-3 text-xs" style={{ borderColor: 'var(--hs-border)' }}>
                              <div className="font-extrabold text-indigo-800">Reschedule {iv.round} Zoom Interview (Auto-notifies Candidate)</div>
                              <div className="grid sm:grid-cols-3 gap-2.5">
                                <label className="space-y-1"><span className="font-bold">New Date &amp; Time</span>
                                  <input type="datetime-local" value={reschedForm.scheduled_at} onChange={(e) => setReschedForm({ ...reschedForm, scheduled_at: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none" style={{ borderColor: 'var(--hs-border)' }} />
                                </label>
                                <label className="space-y-1"><span className="font-bold">Duration</span>
                                  <select value={reschedForm.duration_minutes} onChange={(e) => setReschedForm({ ...reschedForm, duration_minutes: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none" style={{ borderColor: 'var(--hs-border)' }}>
                                    {[30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} mins</option>)}
                                  </select>
                                </label>
                                <label className="space-y-1"><span className="font-bold">Interviewer Name</span>
                                  <input value={reschedForm.interviewer_name} onChange={(e) => setReschedForm({ ...reschedForm, interviewer_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none" style={{ borderColor: 'var(--hs-border)' }} />
                                </label>
                              </div>
                              <input value={reschedForm.reason} onChange={(e) => setReschedForm({ ...reschedForm, reason: e.target.value })} placeholder="Reason for rescheduling (sent to candidate, e.g. Panelist conflict)…" className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none" style={{ borderColor: 'var(--hs-border)' }} />
                              <div className="flex justify-end gap-2">
                                <Button size="sm" variant="outline" onClick={() => setReschedOpenId(null)}>Cancel</Button>
                                <Button size="sm" variant="jade" disabled={!reschedForm.scheduled_at} loading={rescheduleMut.isPending} onClick={() => rescheduleMut.mutate(iv.id)}>
                                  <Calendar className="w-3.5 h-3.5" /> Confirm Reschedule &amp; Notify
                                </Button>
                              </div>
                            </div>
                          )}

                          {/* Saved Confidential Feedback Summary (Employer Only) */}
                          {fb && !isOpen && (
                            <div className="border-t bg-white px-3.5 py-2.5 text-[11px] space-y-1" style={{ borderColor: 'var(--hs-border)' }}>
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="font-extrabold text-rose-700">🔒 Confidential Feedback (Hidden from Candidate)</span>
                                <span className="font-mono-num font-bold">
                                  Avg {fb.overall_rating}/5 (Tech {fb.technical_score} · Comm {fb.communication_score} · PS {fb.problem_solving_score}) · {String(fb.recommendation).replace(/_/g, ' ').toUpperCase()}
                                </span>
                              </div>
                              {fb.strengths && <div><strong>Strengths:</strong> {fb.strengths}</div>}
                              {fb.concerns && <div><strong>Concerns:</strong> {fb.concerns}</div>}
                              {fb.internal_comments && <div><strong>Notes:</strong> {fb.internal_comments}</div>}
                              {fb.hr_discussion && (
                                <div className="mt-2 rounded-xl border p-2.5 space-y-1" style={{ backgroundColor: 'var(--hs-indigo-soft)', borderColor: 'color-mix(in srgb, var(--hs-indigo) 30%, transparent)' }}>
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <span className="font-extrabold text-indigo-800">💼 HR Discussion Terms (Synced to Offer / Appointment Letter)</span>
                                    <Link to="/lifecycle-bgv" className="font-extrabold text-indigo-700 hover:underline">Release Offer →</Link>
                                  </div>
                                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[10.5px]">
                                    {fb.hr_discussion.offered_ctc_lpa != null && <span><strong>Offered CTC:</strong> ₹{fb.hr_discussion.offered_ctc_lpa} LPA</span>}
                                    {fb.hr_discussion.fixed_ctc_lpa != null && <span><strong>Fixed:</strong> ₹{fb.hr_discussion.fixed_ctc_lpa} LPA</span>}
                                    {fb.hr_discussion.variable_pay_lpa != null && <span><strong>Variable:</strong> ₹{fb.hr_discussion.variable_pay_lpa} LPA</span>}
                                    {fb.hr_discussion.joining_bonus_lpa != null && <span><strong>Joining Bonus:</strong> ₹{fb.hr_discussion.joining_bonus_lpa} LPA</span>}
                                    {fb.hr_discussion.joining_date && <span><strong>Joining Date:</strong> {fb.hr_discussion.joining_date}</span>}
                                    {fb.hr_discussion.work_location && <span><strong>Location:</strong> {fb.hr_discussion.work_location}</span>}
                                    {fb.hr_discussion.probation_months != null && <span><strong>Probation:</strong> {fb.hr_discussion.probation_months} mos</span>}
                                    {fb.hr_discussion.notice_period_days != null && <span><strong>Notice:</strong> {fb.hr_discussion.notice_period_days}d</span>}
                                  </div>
                                  {fb.hr_discussion.benefits && <div className="text-[10.5px]"><strong>Benefits:</strong> {fb.hr_discussion.benefits}</div>}
                                </div>
                              )}
                              <div className="flex items-center justify-between pt-1">
                                <span style={{ color: 'var(--hs-muted)' }}>By {fb.submitted_by} · Candidate sees: <strong>{fb.candidate_outcome_label}</strong></span>
                                {fb.next_action === 'move_to_l2' && (
                                  <button
                                    type="button"
                                    onClick={() => setZoomForm((z) => ({ ...z, round_label: 'L2', title: `L2 Technical & Architecture Interview — ${active.job_title}` }))}
                                    className="font-extrabold text-indigo-700 hover:underline"
                                  >
                                    + Pre-fill L2 Zoom Schedule ↑
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Expandable Confidential Feedback & Next-Level Decision Form */}
                          {isOpen && (
                            <div className="border-t bg-white p-4 space-y-3 text-xs" style={{ borderColor: 'var(--hs-border)' }}>
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="font-extrabold text-rose-700">🔒 Confidential Interviewer Feedback (Never Shown to Candidate)</span>
                                <Badge tone="rose">Internal Only</Badge>
                              </div>
                              <div className="grid sm:grid-cols-4 gap-2.5">
                                <label className="space-y-1"><span className="font-bold">Technical (1–5)</span>
                                  <select value={fbForm.technical_score} onChange={(e) => setFbForm({ ...fbForm, technical_score: Number(e.target.value) })} className={inputCls} style={inputStyle}>
                                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
                                  </select>
                                </label>
                                <label className="space-y-1"><span className="font-bold">Communication</span>
                                  <select value={fbForm.communication_score} onChange={(e) => setFbForm({ ...fbForm, communication_score: Number(e.target.value) })} className={inputCls} style={inputStyle}>
                                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
                                  </select>
                                </label>
                                <label className="space-y-1"><span className="font-bold">Problem Solving</span>
                                  <select value={fbForm.problem_solving_score} onChange={(e) => setFbForm({ ...fbForm, problem_solving_score: Number(e.target.value) })} className={inputCls} style={inputStyle}>
                                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
                                  </select>
                                </label>
                                <label className="space-y-1"><span className="font-bold">Recommendation</span>
                                  <select value={fbForm.recommendation} onChange={(e) => setFbForm({ ...fbForm, recommendation: e.target.value })} className={inputCls} style={inputStyle}>
                                    <option value="strong_hire">Strong Hire</option>
                                    <option value="hire">Hire</option>
                                    <option value="hold">Hold</option>
                                    <option value="no_hire">No Hire</option>
                                  </select>
                                </label>
                              </div>
                              <div className="grid sm:grid-cols-2 gap-2.5">
                                <input value={fbForm.strengths} onChange={(e) => setFbForm({ ...fbForm, strengths: e.target.value })} placeholder="Strengths (internal only)…" className={inputCls} style={inputStyle} />
                                <input value={fbForm.concerns} onChange={(e) => setFbForm({ ...fbForm, concerns: e.target.value })} placeholder="Concerns / gaps (internal only)…" className={inputCls} style={inputStyle} />
                              </div>
                              <textarea rows={2} value={fbForm.internal_comments} onChange={(e) => setFbForm({ ...fbForm, internal_comments: e.target.value })} placeholder="Confidential panel evaluation comments (hidden from candidate)…" className={inputCls} style={inputStyle} />

                              {/* HR Round Discussion Terms: Auto-Synced to Offer / Appointment Letter */}
                              {iv.round === 'HR' && (
                                <div className="rounded-xl border-2 p-3.5 space-y-3" style={{ backgroundColor: 'var(--hs-indigo-soft)', borderColor: 'color-mix(in srgb, var(--hs-indigo) 35%, transparent)' }}>
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div>
                                      <div className="font-extrabold text-xs text-indigo-900">💼 HR Discussion — CTC, Benefits &amp; Joining Confirmation</div>
                                      <div className="text-[10.5px] text-indigo-800/80">These values automatically pre-fill the Offer Letter &amp; Appointment Letter (stays internal until the offer is released).</div>
                                    </div>
                                    <Badge tone="indigo">Auto-Syncs to Offer</Badge>
                                  </div>

                                  <div className="grid sm:grid-cols-4 gap-2.5">
                                    <label className="space-y-1"><span className="font-bold">Fixed CTC (LPA)</span>
                                      <input
                                        type="number"
                                        step="0.5"
                                        value={hrDiscForm.fixed_ctc_lpa}
                                        onChange={(e) => {
                                          const fixedVal = e.target.value;
                                          const total = (parseFloat(fixedVal) || 0) + (parseFloat(hrDiscForm.variable_pay_lpa) || 0);
                                          setHrDiscForm({
                                            ...hrDiscForm,
                                            fixed_ctc_lpa: fixedVal,
                                            offered_ctc_lpa: total > 0 ? String(Math.round(total * 100) / 100) : '',
                                          });
                                        }}
                                        placeholder="e.g. 25"
                                        className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none"
                                        style={{ borderColor: 'var(--hs-border)' }}
                                      />
                                    </label>
                                    <label className="space-y-1"><span className="font-bold">Variable Pay (LPA)</span>
                                      <input
                                        type="number"
                                        step="0.5"
                                        value={hrDiscForm.variable_pay_lpa}
                                        onChange={(e) => {
                                          const varVal = e.target.value;
                                          const total = (parseFloat(hrDiscForm.fixed_ctc_lpa) || 0) + (parseFloat(varVal) || 0);
                                          setHrDiscForm({
                                            ...hrDiscForm,
                                            variable_pay_lpa: varVal,
                                            offered_ctc_lpa: total > 0 ? String(Math.round(total * 100) / 100) : '',
                                          });
                                        }}
                                        placeholder="e.g. 3"
                                        className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none"
                                        style={{ borderColor: 'var(--hs-border)' }}
                                      />
                                    </label>
                                    <label className="space-y-1"><span className="font-bold">Offered Total CTC (LPA) <span className="text-[10px] font-semibold text-indigo-600">(Auto)</span></span>
                                      <input
                                        type="number"
                                        readOnly
                                        value={hrDiscForm.offered_ctc_lpa}
                                        placeholder="Fixed + Variable"
                                        className="w-full px-3 py-2 rounded-xl border text-xs font-mono-num font-black bg-indigo-50/70 text-indigo-950 outline-none cursor-not-allowed"
                                        style={{ borderColor: '#C7D2FE' }}
                                      />
                                    </label>
                                    <label className="space-y-1"><span className="font-bold">Joining Bonus (LPA)</span>
                                      <input type="number" step="0.5" value={hrDiscForm.joining_bonus_lpa} onChange={(e) => setHrDiscForm({ ...hrDiscForm, joining_bonus_lpa: e.target.value })} placeholder="e.g. 1" className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none" style={{ borderColor: 'var(--hs-border)' }} />
                                    </label>
                                  </div>

                                  <div className="grid sm:grid-cols-4 gap-2.5">
                                    <label className="space-y-1"><span className="font-bold">Confirmed Joining Date</span>
                                      <input type="date" value={hrDiscForm.joining_date} onChange={(e) => setHrDiscForm({ ...hrDiscForm, joining_date: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none" style={{ borderColor: 'var(--hs-border)' }} />
                                    </label>
                                    <label className="space-y-1"><span className="font-bold">Work Location</span>
                                      <input value={hrDiscForm.work_location} onChange={(e) => setHrDiscForm({ ...hrDiscForm, work_location: e.target.value })} placeholder="e.g. Hyderabad (Hybrid)" className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none" style={{ borderColor: 'var(--hs-border)' }} />
                                    </label>
                                    <label className="space-y-1"><span className="font-bold">Probation (Months)</span>
                                      <input type="number" min={0} max={24} value={hrDiscForm.probation_months} onChange={(e) => setHrDiscForm({ ...hrDiscForm, probation_months: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none" style={{ borderColor: 'var(--hs-border)' }} />
                                    </label>
                                    <label className="space-y-1"><span className="font-bold">Notice / Validity (Days)</span>
                                      <div className="grid grid-cols-2 gap-1.5">
                                        <input type="number" min={0} value={hrDiscForm.notice_period_days} onChange={(e) => setHrDiscForm({ ...hrDiscForm, notice_period_days: Number(e.target.value) })} title="Notice Period (days)" placeholder="Notice" className="w-full px-2 py-2 rounded-xl border text-xs bg-white outline-none" style={{ borderColor: 'var(--hs-border)' }} />
                                        <input type="number" min={1} value={hrDiscForm.offer_validity_days} onChange={(e) => setHrDiscForm({ ...hrDiscForm, offer_validity_days: Number(e.target.value) })} title="Offer Validity (days)" placeholder="Valid" className="w-full px-2 py-2 rounded-xl border text-xs bg-white outline-none" style={{ borderColor: 'var(--hs-border)' }} />
                                      </div>
                                    </label>
                                  </div>

                                  <div className="space-y-1.5">
                                    <span className="font-bold block">Benefits &amp; Perks (Click chips to add/remove)</span>
                                    <div className="flex flex-wrap gap-1.5">
                                      {BENEFIT_PRESETS.map((b) => {
                                        const activeChip = hrDiscForm.benefits.includes(b);
                                        return (
                                          <button
                                            key={b}
                                            type="button"
                                            onClick={() => {
                                              const parts = hrDiscForm.benefits.split(',').map((s) => s.trim()).filter(Boolean);
                                              const next = activeChip ? parts.filter((p) => p !== b) : [...parts, b];
                                              setHrDiscForm({ ...hrDiscForm, benefits: next.join(', ') });
                                            }}
                                            className={`px-2 py-1 rounded-full border text-[10.5px] font-bold transition ${activeChip ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-400'}`}
                                          >
                                            {activeChip ? '✓ ' : '+ '}{b}
                                          </button>
                                        );
                                      })}
                                    </div>
                                    <textarea rows={2} value={hrDiscForm.benefits} onChange={(e) => setHrDiscForm({ ...hrDiscForm, benefits: e.target.value })} placeholder="List benefits, perks, insurance, bonus terms…" className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none" style={{ borderColor: 'var(--hs-border)' }} />
                                  </div>

                                  <input value={hrDiscForm.notes} onChange={(e) => setHrDiscForm({ ...hrDiscForm, notes: e.target.value })} placeholder="Internal HR negotiation notes (e.g. buy-out approved, relocation capped at ₹50k)…" className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none" style={{ borderColor: 'var(--hs-border)' }} />
                                </div>
                              )}

                              <div className="p-3 rounded-xl border space-y-2" style={{ backgroundColor: 'var(--hs-jade-soft)', borderColor: 'color-mix(in srgb, var(--hs-jade) 35%, transparent)' }}>
                                <div className="font-extrabold text-[11px]" style={{ color: 'var(--hs-ink)' }}>
                                  Next Level Option <span className="font-semibold" style={{ color: 'var(--hs-jade)' }}>(Only this clean status is sent to the Candidate Portal)</span>
                                </div>
                                <div className="grid sm:grid-cols-2 gap-2.5">
                                  <select value={fbForm.next_action} onChange={(e) => setFbForm({ ...fbForm, next_action: e.target.value })} className="w-full px-3 py-2 rounded-xl border text-xs font-bold bg-white outline-none" style={{ borderColor: 'var(--hs-border)' }}>
                                    <option value="move_to_l2">
                                      {iv.round === 'L1'
                                        ? 'Move to Next Level (L2) → Interview Completed'
                                        : iv.round === 'L2'
                                          ? 'Move to Next Round (Managerial / HR) → Interview Completed'
                                          : 'Move to Next Round → Interview Completed'}
                                    </option>
                                    <option value="under_evaluation">Under Evaluation (Panel Reviewing)</option>
                                    <option value="selected">Selected (Move to Offer Stage)</option>
                                    <option value="on_hold">On Hold (Keep Warm)</option>
                                    <option value="rejected">Dropped / Not Moving Forward → Rejected</option>
                                  </select>
                                  <input value={fbForm.candidate_message} onChange={(e) => setFbForm({ ...fbForm, candidate_message: e.target.value })} placeholder="Optional safe message (auto-generated if blank)…" className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none" style={{ borderColor: 'var(--hs-border)' }} />
                                </div>
                              </div>

                              <div className="flex justify-end gap-2">
                                <Button size="sm" variant="outline" onClick={() => setFbOpenId(null)}>Cancel</Button>
                                <Button size="sm" variant="jade" loading={feedbackMut.isPending} onClick={() => feedbackMut.mutate({ ivId: iv.id, isHr: iv.round === 'HR' })}>
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Submit Feedback &amp; Update Status
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              {/* PANE 4: Timeline & Audit History */}
              {/* PANE 3: Dynamic Interview Paneling (Enabled while paneled interview is active; Disabled once done) */}
              {pane === 'paneling' && (() => {
                const activePaneledIvs = (active.interviews || []).filter(
                  (iv: any) => Boolean((iv.panel_name || '').trim()) && !['completed', 'cancelled'].includes(iv.status),
                );
                return (
                  <Card className="p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">Active Interview Paneling</h3>
                        <p className="text-[11px] text-slate-500">
                          Auto-enabled because a panel name is assigned. Once the interview is marked <strong>Completed</strong> or <strong>Cancelled</strong>, this tab automatically disables.
                        </p>
                      </div>
                      <Badge tone="jade">{activePaneledIvs.length} Active Panel(s)</Badge>
                    </div>
                    {activePaneledIvs.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500 border border-dashed rounded-xl">
                        No active paneled interviews remain. This tab is now disabled.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {activePaneledIvs.map((iv: any) => (
                          <div key={iv.id} className="rounded-2xl border p-4 bg-slate-50/70 space-y-2.5" style={{ borderColor: '#E2E8F0' }}>
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-extrabold text-sm text-slate-900">{iv.panel_name}</span>
                                  <Badge tone="indigo">{iv.round}</Badge>
                                  <Badge tone="saffron">{String(iv.status || 'scheduled').replace(/_/g, ' ').toUpperCase()}</Badge>
                                </div>
                                <div className="text-xs text-slate-600">
                                  {iv.title} · Lead Interviewer: <strong>{iv.interviewer_name}</strong> ({iv.interviewer_email})
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono-num">
                                  {String(iv.scheduled_at || '').replace('T', ' ')} ({iv.duration_minutes}m) · Zoom: <span className="text-blue-700">{iv.meeting_link}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                <Button
                                  size="sm"
                                  variant="jade"
                                  onClick={async () => {
                                    await api.patch(`/employers/lifecycle/requests/${active.id}/interviews/${iv.id}/status`, { status: 'completed' });
                                    toast(`Interview "${iv.panel_name}" marked done — Paneling tab disabled!`, 'success');
                                    setPane('scorecard');
                                    invalidate();
                                  }}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Mark Interview Done
                                </Button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                );
              })()}

              {/* PANE 5: Timeline & Audit */}
              {pane === 'history' && (
                <Card className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold">Lifecycle Timeline &amp; Audit ({(active.history || []).length})</h3>
                    <Badge tone="neutral">Live Synced</Badge>
                  </div>
                  {(active.history || []).length === 0 ? (
                    <div className="text-xs text-slate-500 py-4 text-center">No status transitions recorded yet.</div>
                  ) : (
                    <div className="space-y-2.5">
                      {[...(active.history || [])].reverse().map((h: any, i: number) => (
                        <div key={i} className="flex items-start gap-3 text-xs">
                          <div className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${i === 0 ? 'bg-indigo-600 ring-4 ring-indigo-100' : 'bg-slate-300'}`} />
                          <div className="flex-1 min-w-0 rounded-xl border p-3 space-y-1" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <strong>{h.previous_status} → {h.current_status}</strong>
                              <span className="text-[10px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>
                                {h.updated_by ? `${h.updated_by} · ` : ''}{String(h.updated_at || '').slice(0, 16).replace('T', ' ')}
                              </span>
                            </div>
                            {h.candidate_remarks && <div className="text-[11px] text-emerald-800"><strong>Candidate Sees:</strong> {h.candidate_remarks}</div>}
                            {h.internal_remarks && <div className="text-[11px] text-rose-700"><strong>Internal Note:</strong> {h.internal_remarks}</div>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const inputCls = 'w-full px-3 py-2 rounded-xl border text-xs outline-none focus:ring-2 focus:ring-indigo-500/20';
const inputStyle = { backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' };
