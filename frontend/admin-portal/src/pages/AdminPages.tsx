import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Eye, EyeOff, KeyRound, LayoutGrid, Link2, List, Lock, Plus, RotateCcw, Search, Shield, ShieldOff, SlidersHorizontal, Sparkles, Star, Trash2, X } from 'lucide-react';
import { api, Badge, Button, Card, CompanyLogo, Input, Modal, PageHeader, Select, Textarea, formatLabel, statusTone, useAuth, useToast } from '@hiresphere/shared-ui';
import { AdminCompanyCredentialsModal } from '../components/AdminCompanyCredentialsModal';
import { AdminCompanyDetailModal } from '../components/AdminCompanyDetailModal';
import { MasterAuthModal } from '../components/MasterAuthModal';
import { SendOnboardingLinkModal } from '../components/SendOnboardingLinkModal';
import { AdminCmsPanel, AdminSettingsPanel, AdminTaxonomyPanel } from '../components/AdminSystemPanels';

export const AdminEntitiesPage: React.FC<{ tab: 'candidates' | 'employers' | 'jobs' }> = ({ tab }) => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const isMaster = !!user?.roles?.includes('master_super_admin');
  const q = useQuery({ queryKey: [`adm-${tab}`], queryFn: () => api.get(`/admin/${tab}`) });
  const [onboardOpen, setOnboardOpen] = useState(false);
  const [sendLinkOpen, setSendLinkOpen] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [selectedCompanyTab, setSelectedCompanyTab] = useState<'overview' | 'portal_tabs'>('overview');
  const [credsCompanyId, setCredsCompanyId] = useState<string | null>(null);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [activeEmpId, setActiveEmpId] = useState<string | null>(null);
  const [empView, setEmpView] = useState<'table' | 'cards' | 'board'>('table');
  const [empSort, setEmpSort] = useState<'default' | 'jobs' | 'members' | 'name'>('default');
  const [candView, setCandView] = useState<'table' | 'cards'>('table');
  const [candStatusFilter, setCandStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [candPage, setCandPage] = useState(1);
  const [candPageSize, setCandPageSize] = useState(10);
  const [viewCand, setViewCand] = useState<any | null>(null);
  const deleteCandMut = useMutation({
    mutationFn: (userId: string) => api.del(`/admin/candidates/${userId}`),
    onSuccess: (r: any) => {
      toast(r?.message || 'Candidate deleted.', 'info');
      setViewCand(null);
      qc.invalidateQueries({ queryKey: ['adm-candidates'] });
    },
    onError: (e: any) => toast(e?.message || 'Could not delete candidate', 'error'),
  });
  const [payModalComp, setPayModalComp] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [payForm, setPayForm] = useState({
    payment_reference: '',
    amount_inr: 59999,
    plan_name: 'Growth Company License',
    tier: 'company_growth',
    validity_days: 365,
  });
  const confirmPaymentMut = useMutation({
    mutationFn: () => api.post(`/admin/employers/${payModalComp.id}/confirm-payment-and-issue-license`, payForm),
    onSuccess: (r: any) => {
      toast(r.message || 'Payment confirmed & license issued!', 'success');
      if (payModalComp?.id) setRevealedKeys((prev) => ({ ...prev, [payModalComp.id]: true }));
      setPayModalComp(null);
      setRejectReason('');
      setPayForm({ payment_reference: '', amount_inr: 59999, plan_name: 'Growth Company License', tier: 'company_growth', validity_days: 365 });
      qc.invalidateQueries({ queryKey: ['adm-emps'] });
      qc.invalidateQueries({ queryKey: ['adm-licenses'] });
    },
    onError: (e: any) => toast(e.message || 'Could not confirm payment', 'error'),
  });
  const rejectUpgradeMut = useMutation({
    mutationFn: () => api.post(`/admin/employers/${payModalComp.id}/reject-upgrade`, { reason: rejectReason.trim() || 'Payment could not be verified. Please resubmit with a valid UTR/reference.' }),
    onSuccess: (r: any) => {
      toast(r.message || 'Upgrade request declined and employer notified.', 'info');
      setPayModalComp(null);
      setRejectReason('');
      qc.invalidateQueries({ queryKey: ['adm-emps'] });
    },
    onError: (e: any) => toast(e.message || 'Could not decline upgrade request', 'error'),
  });
  const regenLicenseMut = useMutation({
    mutationFn: (companyId: string) => api.post(`/admin/employers/${companyId}/license/regenerate`, {}),
    onSuccess: (r: any, companyId: string) => {
      toast(r.message || 'License key regenerated!', 'success');
      setRevealedKeys((prev) => ({ ...prev, [companyId]: true }));
      qc.invalidateQueries({ queryKey: ['adm-emps'] });
    },
    onError: (e: any) => toast(e.message || 'Failed to regenerate license key', 'error'),
  });
  const [showMasterPw, setShowMasterPw] = useState(false);
  const [copiedMasterPw, setCopiedMasterPw] = useState(false);
  const [masterGate, setMasterGate] = useState<{ label: string; run: () => void } | null>(null);
  const masterDevPw = import.meta.env.DEV ? 'HireSphere@2026!' : '';

  const requireMasterConfirm = (label: string, run: () => void) => {
    if (!isMaster) {
      toast('MASTER Super Admin credentials are required for this action.', 'error');
      return;
    }
    setMasterGate({ label, run });
  };

  // Filters for Jobs (company, tech stack, status, search) & Candidates (experience, tech stack, search)
  const [searchQ, setSearchQ] = useState('');
  const [jobCompanyFilter, setJobCompanyFilter] = useState('');
  const [techFilter, setTechFilter] = useState('');
  const [jobStatusFilter, setJobStatusFilter] = useState('');
  const [empStatusFilter, setEmpStatusFilter] = useState('');
  const [expFilter, setExpFilter] = useState('');
  const [jobView, setJobView] = useState<'queue' | 'cards' | 'table'>('queue');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [jobPage, setJobPage] = useState(1);
  const [jobPageSize, setJobPageSize] = useState(8);

  useEffect(() => {
    setSearchQ('');
    setJobCompanyFilter('');
    setTechFilter('');
    setJobStatusFilter('');
    setEmpStatusFilter('');
    setExpFilter('');
    setJobPage(1);
  }, [tab]);

  useEffect(() => {
    setJobPage(1);
  }, [searchQ, jobCompanyFilter, techFilter, jobStatusFilter, jobPageSize]);
  const [ob, setOb] = useState({
    company_name: '', company_code: '', industry: 'SaaS & Enterprise', city: 'Bengaluru', country: 'India',
    company_size: '50-250', founded_year: '', phone: '', address: '',
    website: '', tagline: '', description: '', culture: '',
    benefits_text: '', departments_text: 'Engineering, Talent', branch_name: '',
    logo_url: '', brand_color: '#0095EB', gst_number: '', cin_number: '',
    verification_notes: '', license_notes: '',
    owner_full_name: '', owner_email: '', owner_mobile: '', owner_password: 'HireSphere@2026!',
    verify_immediately: true, issue_license: true, license_tier: 'company_growth',
    max_recruiter_seats: 10, max_active_jobs: 30, validity_days: 365,
  });

  const onboardMut = useMutation({
    mutationFn: () => api.post('/admin/employers/onboard', {
      ...ob,
      founded_year: ob.founded_year ? Number(ob.founded_year) : undefined,
      benefits: ob.benefits_text.split(',').map((s) => s.trim()).filter(Boolean),
      initial_departments: ob.departments_text.split(',').map((s) => s.trim()).filter(Boolean),
    }),
    onSuccess: (r) => {
      const licMsg = r.data?.license_key ? ` · License: ${r.data.license_key}` : '';
      toast(`${r.message}${licMsg}`, 'success');
      setOnboardOpen(false);
      qc.invalidateQueries({ queryKey: ['adm-employers'] });
      qc.invalidateQueries({ queryKey: ['adm-dash'] });
      qc.invalidateQueries({ queryKey: ['adm-licenses'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const suspendMut = useMutation({
    mutationFn: ({ user_id, suspended }: { user_id: string; suspended: boolean }) => api.patch(`/admin/users/${user_id}/suspend`, { suspended, reason: 'Admin moderation action' }),
    onSuccess: () => { toast('User status updated', 'success'); qc.invalidateQueries({ queryKey: ['adm-candidates'] }); },
  });
  const verifyMut = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: string }) => api.post(`/admin/employers/${id}/verify`, { decision, reason: decision === 'verified' ? 'GST & profile verified' : 'Incomplete documentation' }),
    onSuccess: (r) => { toast(r.message, 'success'); qc.invalidateQueries({ queryKey: ['adm-employers'] }); qc.invalidateQueries({ queryKey: ['adm-dash'] }); },
  });
  const revokeCompanyMut = useMutation({
    mutationFn: (id: string) => api.post(`/admin/employers/${id}/revoke`, {}),
    onSuccess: (r) => {
      toast(r.message, 'info');
      qc.invalidateQueries({ queryKey: ['adm-employers'] });
      qc.invalidateQueries({ queryKey: ['adm-licenses'] });
      qc.invalidateQueries({ queryKey: ['adm-dash'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });
  const deleteCompanyMut = useMutation({
    mutationFn: (id: string) => api.del(`/admin/employers/${id}`),
    onSuccess: (r) => {
      toast(r.message, 'info');
      qc.invalidateQueries({ queryKey: ['adm-employers'] });
      qc.invalidateQueries({ queryKey: ['adm-licenses'] });
      qc.invalidateQueries({ queryKey: ['adm-dash'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });
  const modJobMut = useMutation({
    mutationFn: ({ id, status, is_featured }: { id: string; status: string; is_featured?: boolean }) => api.patch(`/admin/jobs/${id}/moderate`, { status, is_featured }),
    onSuccess: (r) => { toast(r.message, 'success'); qc.invalidateQueries({ queryKey: ['adm-jobs'] }); },
  });

  const allRows: any[] = q.data?.data || [];

  const companyOptions = useMemo(() => {
    if (tab !== 'jobs') return [];
    const map = new Map<string, string>();
    allRows.forEach((r) => {
      if (r.company_id && r.company_name) map.set(r.company_id, r.company_name);
    });
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [allRows, tab]);

  const techOptions = useMemo(() => {
    if (tab === 'employers') return [];
    const set = new Set<string>();
    allRows.forEach((r) => (r.skills || []).forEach((s: string) => { if (s) set.add(s); }));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allRows, tab]);

  const rows = useMemo(() => {
    const ql = searchQ.trim().toLowerCase();
    return allRows.filter((r) => {
      if (tab === 'jobs') {
        if (jobCompanyFilter && r.company_id !== jobCompanyFilter) return false;
        if (jobStatusFilter && r.status !== jobStatusFilter) return false;
        if (techFilter && !(r.skills || []).includes(techFilter)) return false;
        if (ql && !(
          (r.title || '').toLowerCase().includes(ql) ||
          (r.reference_id || '').toLowerCase().includes(ql) ||
          (r.company_name || '').toLowerCase().includes(ql) ||
          (r.city || '').toLowerCase().includes(ql) ||
          (r.skills || []).some((s: string) => s.toLowerCase().includes(ql))
        )) return false;
      } else if (tab === 'employers') {
        if (empStatusFilter === 'suspended' && !r.is_suspended) return false;
        if (empStatusFilter && empStatusFilter !== 'suspended' && r.verification_status !== empStatusFilter) return false;
        if (ql && !(
          (r.name || '').toLowerCase().includes(ql) ||
          (r.company_code || '').toLowerCase().includes(ql) ||
          (r.owner_email || '').toLowerCase().includes(ql) ||
          (r.owner_name || '').toLowerCase().includes(ql) ||
          (r.city || '').toLowerCase().includes(ql) ||
          (r.industry || '').toLowerCase().includes(ql) ||
          (r.gst_number || '').toLowerCase().includes(ql)
        )) return false;
      } else if (tab === 'candidates') {
        const exp = Number(r.total_experience_years || 0);
        if (expFilter === '0-1' && exp > 1) return false;
        if (expFilter === '1-3' && (exp < 1 || exp > 3)) return false;
        if (expFilter === '3-5' && (exp < 3 || exp > 5)) return false;
        if (expFilter === '5-8' && (exp < 5 || exp > 8)) return false;
        if (expFilter === '8+' && exp < 8) return false;
        if (techFilter && !(r.skills || []).includes(techFilter)) return false;
        if (ql && !(
          (r.full_name || '').toLowerCase().includes(ql) ||
          (r.email || '').toLowerCase().includes(ql) ||
          (r.city || '').toLowerCase().includes(ql) ||
          (r.headline || '').toLowerCase().includes(ql) ||
          (r.skills || []).some((s: string) => s.toLowerCase().includes(ql))
        )) return false;
      }
      return true;
    });
  }, [allRows, tab, searchQ, jobCompanyFilter, jobStatusFilter, techFilter, expFilter]);

  const hasFilters = !!(searchQ || jobCompanyFilter || techFilter || jobStatusFilter || empStatusFilter || expFilter);
  const clearFilters = () => {
    setSearchQ('');
    setJobCompanyFilter('');
    setTechFilter('');
    setJobStatusFilter('');
    setEmpStatusFilter('');
    setExpFilter('');
  };

  return (
    <div className={tab === 'employers' ? 'space-y-3' : 'space-y-6'}>
      <PageHeader
        eyebrow="Marketplace Governance"
        title={tab === 'candidates' ? 'Candidate Administration' : tab === 'employers' ? 'Employers & Verification Queue' : 'Job Moderation & Featured Control'}
        actions={
          tab === 'employers' ? (
            <div className="flex items-center gap-2 flex-wrap">
              <Badge tone={isMaster ? 'jade' : 'rose'} dot>
                <Lock className="w-3 h-3" /> {isMaster ? 'MASTER Authorized' : 'MASTER Required'}
              </Badge>
              {isMaster && masterDevPw && (
                <div
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono-num"
                  style={{
                    backgroundColor: 'var(--hs-surface-alt)',
                    borderColor: 'var(--hs-border)',
                    color: '#94a3b8',
                  }}
                >
                  <span className="select-all">
                    {showMasterPw ? masterDevPw : '••••••••••••'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowMasterPw((v) => !v)}
                    className="p-0.5 rounded hover:opacity-80 transition"
                    style={{ color: '#94a3b8' }}
                    title={showMasterPw ? 'Hide Master password' : 'Show Master password'}
                    aria-label={showMasterPw ? 'Hide Master password' : 'Show Master password'}
                  >
                    {showMasterPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(masterDevPw).then(
                        () => {
                          setCopiedMasterPw(true);
                          toast('MASTER password copied!', 'success');
                          setTimeout(() => setCopiedMasterPw(false), 1800);
                        },
                        () => toast(masterDevPw, 'info')
                      );
                    }}
                    className="p-0.5 rounded hover:opacity-80 transition"
                    style={{ color: copiedMasterPw ? 'var(--hs-jade)' : '#94a3b8' }}
                    title="Copy Master password"
                    aria-label="Copy Master password"
                  >
                    {copiedMasterPw ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  q.refetch().then(() => toast('Employers queue refreshed!', 'success'));
                }}
              >
                <RotateCcw className={`w-3.5 h-3.5 ${q.isFetching ? 'animate-spin' : ''}`} /> Refresh
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!isMaster}
                onClick={() => setSendLinkOpen(true)}
              >
                <Link2 className="w-4 h-4" /> Send Onboarding Link
              </Button>
              <Button
                variant="saffron"
                size="sm"
                disabled={!isMaster}
                onClick={() => navigate('/employers/onboard')}
              >
                <Plus className="w-4 h-4" /> Onboard Company
              </Button>
              <SendOnboardingLinkModal open={sendLinkOpen} onClose={() => setSendLinkOpen(false)} />
            </div>
          ) : undefined
        }
      />

      {tab === 'employers' && (
        <div className="space-y-2">
          {/* Compact Inline Filter & Summary Strip */}
          <div
            className="rounded-xl border px-3 py-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
              {[
                { id: '', label: `All (${allRows.length})` },
                { id: 'verified', label: `Verified (${allRows.filter((x) => x.verification_status === 'verified').length})` },
                { id: 'submitted', label: `Submitted (${allRows.filter((x) => x.verification_status === 'submitted').length})` },
                { id: 'pending', label: `Pending (${allRows.filter((x) => x.verification_status === 'pending').length})` },
                { id: 'rejected', label: `Rejected (${allRows.filter((x) => x.verification_status === 'rejected').length})` },
                { id: 'suspended', label: `Suspended (${allRows.filter((x) => x.is_suspended).length})` },
              ].map((st) => {
                const active = empStatusFilter === st.id;
                return (
                  <button
                    key={st.id || 'all'}
                    onClick={() => setEmpStatusFilter(st.id)}
                    className="px-2.5 py-1 rounded-full font-semibold border transition"
                    style={
                      active
                        ? { backgroundColor: 'var(--hs-ink)', color: 'var(--hs-surface-solid)', borderColor: 'transparent' }
                        : { backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }
                    }
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-64">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2" style={{ color: 'var(--hs-muted)' }} />
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search code, company, owner, GST..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border outline-none"
                style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              />
            </div>
          </div>

          {/* Live KPI Telemetry Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {[
              { id: '', label: 'Total Tenants', val: allRows.length, color: '#2563EB', sub: 'All employers' },
              { id: 'verified', label: 'Verified', val: allRows.filter((x) => x.verification_status === 'verified').length, color: '#059669', sub: 'Live publishing' },
              { id: 'submitted', label: 'Submitted / Review', val: allRows.filter((x) => x.verification_status === 'submitted' || x.verification_status === 'pending').length, color: '#4F46E5', sub: 'Needs review' },
              { id: '__lic_pending__', label: 'License Pending', val: allRows.filter((x) => x.license_pending).length, color: '#D97706', sub: '1st login locked' },
              { id: 'suspended', label: 'Suspended', val: allRows.filter((x) => x.is_suspended).length, color: '#E11D48', sub: 'Restricted' },
            ].map((k) => {
              const active = empStatusFilter === k.id;
              return (
                <button
                  key={k.label}
                  type="button"
                  onClick={() => setEmpStatusFilter(k.id === '__lic_pending__' ? '' : k.id)}
                  className={`rounded-2xl border p-3.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-md ${active ? 'ring-2 ring-indigo-300' : ''}`}
                  style={{
                    backgroundColor: 'var(--hs-surface-solid)',
                    borderColor: 'var(--hs-border)',
                    borderLeft: `4px solid ${k.color}`,
                  }}
                >
                  <div className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{k.label}</div>
                  <div className="text-2xl font-extrabold font-mono-num mt-0.5" style={{ color: k.color }}>{k.val}</div>
                  <div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{k.sub}</div>
                </button>
              );
            })}
          </div>

          {/* Power Control Bar: Sort, Export CSV, 3-Way View Switcher */}
          <div
            className="rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            <div className="flex items-center gap-1.5 p-1 rounded-lg bg-slate-100 border border-slate-200">
              {([
                { id: 'table', label: 'Table' },
                { id: 'cards', label: 'Cards' },
                { id: 'board', label: 'Board' },
              ] as const).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setEmpView(v.id)}
                  className={`px-3 py-1 rounded-md text-[11px] font-extrabold transition ${
                    empView === v.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={empSort}
                onChange={(e) => setEmpSort(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold outline-none"
                style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              >
                <option value="default">Sort: Default</option>
                <option value="jobs">Sort: Most Jobs</option>
                <option value="members">Sort: Most Members</option>
                <option value="name">Sort: Name (A–Z)</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  const header = ['Code', 'Company', 'Owner Email', 'City', 'Status', 'Jobs', 'Members', 'Plan', 'ATS URL', 'HRMS URL'];
                  const csv = [
                    header.join(','),
                    ...rows.map((x: any) => [
                      x.company_code || '',
                      `"${String(x.name || '').replace(/"/g, '""')}"`,
                      x.owner_email || '',
                      x.city || '',
                      x.verification_status || '',
                      x.jobs_count || 0,
                      x.members_count || 0,
                      x.active_license_tier || '',
                      x.ats_url || '',
                      x.hrms_url || '',
                    ].join(',')),
                  ].join('\n');
                  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'hiresphere-employers.csv';
                  a.click();
                  URL.revokeObjectURL(url);
                  toast('Exported employers CSV!', 'success');
                }}
                className="px-3 py-1.5 rounded-lg border bg-white hover:bg-slate-50 text-[11px] font-extrabold text-slate-700"
                style={{ borderColor: 'var(--hs-border)' }}
              >
                Export CSV
              </button>
              <Button size="sm" variant="outline" onClick={() => navigate('/licenses')}>
                <KeyRound className="w-3.5 h-3.5" /> Licenses Hub
              </Button>
            </div>
          </div>

          {/* Pending Plan Upgrade Requests Alert */}
          {(() => {
            const pendingUpgrades = rows.filter((x: any) => x.payment_status === 'awaiting_upgrade_payment');
            if (pendingUpgrades.length === 0) return null;
            return (
              <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-amber-950">
                    {pendingUpgrades.length} Pending Plan Upgrade Request{pendingUpgrades.length > 1 ? 's' : ''} — Verification Required
                  </div>
                  <Badge tone="saffron" dot>Action Needed</Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  {pendingUpgrades.map((u: any) => (
                    <div key={u.id} className="inline-flex items-center gap-2 rounded-xl bg-white border border-amber-200 px-3 py-1.5 text-[11px]">
                      <span className="font-extrabold text-slate-900">{u.name}</span>
                      <span className="text-slate-500">
                        {String(u.active_license_tier || '').replace('company_', '').toUpperCase() || 'FREE'} → <strong className="text-indigo-700">{u.selected_plan_name}</strong>
                      </span>
                      <span className="font-mono-num font-bold text-emerald-700">₹{Number(u.selected_amount_inr || 0).toLocaleString('en-IN')}</span>
                      <button
                        type="button"
                        disabled={!isMaster}
                        onClick={() => {
                          setRejectReason('');
                          setPayForm({
                            payment_reference: u.payment_reference || '',
                            amount_inr: Number(u.selected_amount_inr || 59999),
                            plan_name: u.selected_plan_name || 'Growth Company License',
                            tier: u.selected_plan_tier || 'company_growth',
                            validity_days: Number(u.selected_validity_days || 365),
                          });
                          setPayModalComp(u);
                        }}
                        className="px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-[10px] disabled:opacity-40"
                      >
                        Verify &amp; Approve
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Multi-View Content: Cards / Accordion Ledger / Kanban Verification Board */}
          {(() => {
            const sortedRows = [...rows].sort((a: any, b: any) => {
              if (empSort === 'jobs') return (b.jobs_count || 0) - (a.jobs_count || 0);
              if (empSort === 'members') return (b.members_count || 0) - (a.members_count || 0);
              if (empSort === 'name') return String(a.name || '').localeCompare(String(b.name || ''));
              return 0;
            });

            if (sortedRows.length === 0) {
              return (
                <div className="rounded-2xl border border-dashed p-12 text-center text-xs" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                  No companies match the current filter.
                </div>
              );
            }

            if (empView === 'board') {
              const cols = [
                { key: 'pending', label: 'Pending', color: '#D97706' },
                { key: 'submitted', label: 'Submitted', color: '#4F46E5' },
                { key: 'verified', label: 'Verified', color: '#059669' },
                { key: 'rejected', label: 'Rejected', color: '#E11D48' },
              ];
              return (
                <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3.5">
                  {cols.map((col) => {
                    const colItems = sortedRows.filter((x: any) => x.verification_status === col.key);
                    return (
                      <div key={col.key} className="rounded-2xl bg-slate-100/80 border border-slate-200 flex flex-col max-h-[680px]">
                        <div className="px-3.5 py-2.5 bg-white border-b border-slate-200 rounded-t-2xl flex items-center justify-between">
                          <span className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-900">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: col.color }} />
                            {col.label}
                          </span>
                          <span className="font-mono-num text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{colItems.length}</span>
                        </div>
                        <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                          {colItems.length === 0 ? (
                            <div className="text-[11px] text-slate-400 text-center py-6">Empty</div>
                          ) : colItems.map((r: any) => (
                            <div key={r.id} className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm hover:shadow-md transition space-y-2">
                              <div className="flex items-center gap-2.5">
                                <CompanyLogo name={r.name} logoUrl={r.logo_url} color={r.brand_color} size={32} />
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-slate-900 truncate">{r.name}</div>
                                  <div className="text-[10px] font-mono-num text-sky-700 font-bold">{r.company_code}</div>
                                </div>
                              </div>
                              <div className="text-[10.5px] text-slate-500 truncate">{r.owner_email || r.city || '—'}</div>
                              <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                                <span>{r.jobs_count}J · {r.members_count ?? 0}M</span>
                                <span className={r.license_activated ? 'text-emerald-700' : 'text-amber-700'}>
                                  {r.license_activated ? 'Lic Active' : 'Lic Pending'}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 pt-1.5 border-t border-slate-100">
                                {Boolean(r.active_license_key_masked) && r.payment_status !== 'awaiting_payment' ? (
                                  <>
                                    {r.ats_url && <a href={r.ats_url} target="_blank" rel="noreferrer" className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">ATS ↗</a>}
                                    {r.hrms_url && <a href={r.hrms_url} target="_blank" rel="noreferrer" className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-teal-50 text-teal-700">HRMS ↗</a>}
                                  </>
                                ) : (
                                  <>
                                    <span title="Locked — confirm payment & issue license key" className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed">ATS</span>
                                    <span title="Locked — confirm payment & issue license key" className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed">HRMS</span>
                                  </>
                                )}
                                <button type="button" onClick={() => setSelectedCompanyId(r.id)} className="ml-auto text-[10px] font-bold text-slate-600 hover:text-slate-900">Inspect</button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            }

            if (empView === 'cards') {
              return (
                <div className="grid xl:grid-cols-2 gap-4">
                  {sortedRows.map((r: any) => {
                    const statusColor = r.verification_status === 'verified' ? '#059669' : r.verification_status === 'rejected' ? '#E11D48' : r.verification_status === 'submitted' ? '#4F46E5' : '#D97706';
                    return (
                      <div
                        key={r.id}
                        className="rounded-2xl border shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all overflow-hidden flex flex-col justify-between"
                        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', borderTop: `4px solid ${statusColor}` }}
                      >
                        <div className="p-4 sm:p-5 space-y-3.5">
                          <div className="flex items-start justify-between gap-3">
                            <button type="button" onClick={() => setSelectedCompanyId(r.id)} className="flex items-center gap-3 text-left group min-w-0">
                              <CompanyLogo name={r.name} logoUrl={r.logo_url} color={r.brand_color} size={44} />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-extrabold text-base group-hover:underline truncate" style={{ color: 'var(--hs-ink)' }}>{r.name}</span>
                                  <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-700">{r.company_code || '—'}</span>
                                </div>
                                <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                                  {r.owner_email || '—'} · {r.city || 'India'}{r.industry ? ` · ${r.industry}` : ''}
                                </div>
                              </div>
                            </button>
                            <Badge tone={statusTone(r.verification_status)} dot>{formatLabel(r.verification_status)}</Badge>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            <div className="rounded-xl border p-2.5 flex items-center justify-between gap-1" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                              <span className="font-bold text-slate-500">Portals</span>
                              <div className="flex items-center gap-1">
                                {Boolean(r.active_license_key_masked) && r.payment_status !== 'awaiting_payment' ? (
                                  <>
                                    {r.ats_url && <a href={r.ats_url} target="_blank" rel="noreferrer" className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">ATS ↗</a>}
                                    {r.hrms_url && <a href={r.hrms_url} target="_blank" rel="noreferrer" className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200">HRMS ↗</a>}
                                  </>
                                ) : (
                                  <>
                                    <span title="Locked — confirm payment & issue license key" className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed">ATS</span>
                                    <span title="Locked — confirm payment & issue license key" className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed">HRMS</span>
                                  </>
                                )}
                              </div>
                            </div>
                            <div className="rounded-xl border p-2.5 flex items-center justify-between gap-1" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                              <span className="font-bold text-slate-500">Stats</span>
                              <span className="font-mono-num font-extrabold">{r.jobs_count}J · {r.members_count ?? 0}M</span>
                            </div>
                          </div>

                          <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-[10.5px]">
                              <span className="font-extrabold uppercase tracking-wider text-indigo-900 inline-flex items-center gap-1.5">
                                <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                                {r.active_license_tier ? r.active_license_tier.replace('company_', '').toUpperCase() : 'NO'} License
                              </span>
                              <span className={`font-bold ${r.license_activated ? 'text-emerald-700' : 'text-amber-700'}`}>
                                {r.license_activated ? 'Activated' : r.license_pending ? 'Pending 1st Login' : 'Ready'}
                              </span>
                            </div>
                            {r.active_license_key_masked && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono-num text-[11px] font-extrabold px-2 py-1 rounded-lg bg-white border border-indigo-200 flex-1 min-w-[140px] truncate">
                                  {revealedKeys[r.id] ? r.active_license_key_full : r.active_license_key_masked}
                                </span>
                                <button type="button" onClick={() => setRevealedKeys((prev) => ({ ...prev, [r.id]: !prev[r.id] }))} className="px-2 py-1 rounded-lg bg-white border border-sky-200 text-sky-700 text-[10.5px] font-extrabold">
                                  {revealedKeys[r.id] ? 'Hide' : 'View'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { navigator.clipboard?.writeText(r.active_license_key_full || ''); toast('License key copied!', 'success'); }}
                                  className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-[10.5px] font-bold"
                                >
                                  Copy
                                </button>
                                <button
                                  type="button"
                                  disabled={!isMaster || regenLicenseMut.isPending}
                                  onClick={() => requireMasterConfirm(`Regenerate License Key for ${r.name}?`, () => regenLicenseMut.mutate(r.id))}
                                  className="px-2 py-1 rounded-lg bg-amber-600 text-white text-[10.5px] font-extrabold disabled:opacity-40"
                                >
                                  Regen
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                          <div className="flex items-center gap-1.5">
                            <button type="button" onClick={() => setSelectedCompanyId(r.id)} className="px-2.5 py-1 rounded-lg border bg-white text-[11px] font-bold inline-flex items-center gap-1" style={{ borderColor: 'var(--hs-border)' }}><Eye className="w-3 h-3" /> Details</button>
                            <button type="button" disabled={!isMaster} onClick={() => requireMasterConfirm(`Manage Login Credentials for ${r.name}`, () => setCredsCompanyId(r.id))} className="px-2.5 py-1 rounded-lg border bg-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-saffron)' }}><KeyRound className="w-3 h-3" /> Creds</button>
                          </div>
                          <div className="flex items-center gap-1">
                            <button type="button" disabled={!isMaster} onClick={() => requireMasterConfirm(`Verify ${r.name}`, () => verifyMut.mutate({ id: r.id, decision: 'verified' }))} className="px-2.5 py-1 rounded-lg text-white text-[11px] font-bold disabled:opacity-40" style={{ backgroundColor: 'var(--hs-jade)' }}>Verify</button>
                            <button type="button" disabled={!isMaster} onClick={() => requireMasterConfirm(`Reject ${r.name}`, () => verifyMut.mutate({ id: r.id, decision: 'rejected' }))} className="p-1.5 rounded-lg text-white disabled:opacity-40" style={{ backgroundColor: 'var(--hs-rose)' }} title="Reject"><X className="w-3 h-3" /></button>
                            <button type="button" disabled={!isMaster} onClick={() => requireMasterConfirm(`Revoke ${r.name}`, () => revokeCompanyMut.mutate(r.id))} className="p-1.5 rounded-lg border bg-white disabled:opacity-40" style={{ borderColor: 'var(--hs-border)', color: '#d97706' }} title="Revoke"><ShieldOff className="w-3 h-3" /></button>
                            <button type="button" disabled={!isMaster} onClick={() => requireMasterConfirm(`DELETE ${r.name}`, () => deleteCompanyMut.mutate(r.id))} className="p-1.5 rounded-lg border bg-white text-rose-600 disabled:opacity-40" style={{ borderColor: 'var(--hs-border)' }} title="Delete"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            }

            // Default: Clean Spreadsheet Data Table
            return (
              <div
                className="rounded-2xl border shadow-sm overflow-hidden"
                style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs min-w-[1060px]">
                    <thead>
                      <tr
                        className="border-b text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap"
                        style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
                      >
                        <th className="py-3 px-3">Code</th>
                        <th
                          className="py-3 px-3 cursor-pointer hover:text-indigo-700"
                          onClick={() => setEmpSort(empSort === 'name' ? 'default' : 'name')}
                        >
                          Company {empSort === 'name' ? '▲' : ''}
                        </th>
                        <th className="py-3 px-3">Owner &amp; City</th>
                        <th className="py-3 px-3">Portals</th>
                        <th className="py-3 px-3">Company &amp; Recruiter License</th>
                        <th
                          className="py-3 px-3 text-center cursor-pointer hover:text-indigo-700"
                          onClick={() => setEmpSort(empSort === 'jobs' ? 'members' : 'jobs')}
                        >
                          J / M {empSort === 'jobs' ? '▼' : empSort === 'members' ? '▼' : ''}
                        </th>
                        <th className="py-3 px-3 text-center whitespace-nowrap">Expires In</th>
                        <th className="py-3 px-3 text-center">Status</th>
                        <th className="py-3 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                      {sortedRows.map((r: any, idx: number) => (
                        <tr
                          key={r.id}
                          className={`transition hover:bg-indigo-50/40 ${idx % 2 === 1 ? 'bg-slate-50/40' : ''}`}
                        >
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-700">
                              {r.company_code || '—'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() => setSelectedCompanyId(r.id)}
                              className="flex items-center gap-2 text-left group min-w-0"
                            >
                              <CompanyLogo name={r.name} logoUrl={r.logo_url} color={r.brand_color} size={28} />
                              <div className="min-w-0">
                                <div className="font-extrabold text-[12px] group-hover:underline truncate" style={{ color: 'var(--hs-ink)' }}>
                                  {r.name}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate">{r.industry || 'Enterprise'}</div>
                              </div>
                            </button>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="text-[11px] font-medium text-slate-800 truncate max-w-[180px]">{r.owner_email || '—'}</div>
                            <div className="text-[10px] text-slate-500">{r.city || 'India'}</div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {Boolean(r.active_license_key_masked) && r.payment_status !== 'awaiting_payment' ? (
                                <>
                                  {r.ats_url && (
                                    <a href={r.ats_url} target="_blank" rel="noreferrer" className="text-[10px] font-extrabold px-2 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition">
                                      ATS ↗
                                    </a>
                                  )}
                                  {r.hrms_url && (
                                    <a href={r.hrms_url} target="_blank" rel="noreferrer" className="text-[10px] font-extrabold px-2 py-1 rounded-md bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 transition">
                                      HRMS ↗
                                    </a>
                                  )}
                                </>
                              ) : (
                                <>
                                  <span title="Locked — confirm payment & issue license key to enable" className="text-[10px] font-bold px-2 py-1 rounded-md bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed select-none">
                                    ATS
                                  </span>
                                  <span title="Locked — confirm payment & issue license key to enable" className="text-[10px] font-bold px-2 py-1 rounded-md bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed select-none">
                                    HRMS
                                  </span>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {r.active_license_tier && (
                                <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-indigo-600 text-white uppercase">
                                  {r.active_license_tier.replace('company_', '').slice(0, 6)}
                                </span>
                              )}
                              {r.active_license_key_masked ? (
                                <>
                                  <span className="font-mono-num text-[10.5px] font-bold px-2 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-800 select-all min-w-[132px] inline-block text-center">
                                    {revealedKeys[r.id] ? r.active_license_key_full : r.active_license_key_masked}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setRevealedKeys((prev) => ({ ...prev, [r.id]: !prev[r.id] }))}
                                    className="w-6 h-6 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-700 inline-flex items-center justify-center shrink-0 transition"
                                    title={revealedKeys[r.id] ? 'Hide key' : 'View full key'}
                                    aria-label={revealedKeys[r.id] ? 'Hide key' : 'View full key'}
                                  >
                                    {revealedKeys[r.id] ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => { navigator.clipboard?.writeText(r.active_license_key_full || ''); toast('License key copied!', 'success'); }}
                                    className="w-6 h-6 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center shrink-0 transition"
                                    title="Copy full key"
                                    aria-label="Copy full key"
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!isMaster || regenLicenseMut.isPending}
                                    onClick={() => requireMasterConfirm(`Regenerate License Key for ${r.name}?`, () => regenLicenseMut.mutate(r.id))}
                                    className="w-6 h-6 rounded-md border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-700 inline-flex items-center justify-center shrink-0 disabled:opacity-40 transition"
                                    title="Regenerate license key"
                                    aria-label="Regenerate license key"
                                  >
                                    <RotateCcw className={`w-3 h-3 ${regenLicenseMut.isPending ? 'animate-spin' : ''}`} />
                                  </button>
                                  {r.payment_status === 'awaiting_upgrade_payment' && (
                                    <button
                                      type="button"
                                      disabled={!isMaster}
                                      onClick={() => {
                                        setRejectReason('');
                                        setPayForm({
                                          payment_reference: r.payment_reference || '',
                                          amount_inr: Number(r.selected_amount_inr || 59999),
                                          plan_name: r.selected_plan_name || 'Growth Company License',
                                          tier: r.selected_plan_tier || 'company_growth',
                                          validity_days: Number(r.selected_validity_days || 365),
                                        });
                                        setPayModalComp(r);
                                      }}
                                      className="text-[10px] font-extrabold px-2 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-40 whitespace-nowrap"
                                    >
                                      Approve Upgrade → {String(r.selected_plan_tier || '').replace('company_', '').toUpperCase()}
                                    </button>
                                  )}
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!isMaster}
                                  onClick={() => {
                                    setPayForm({
                                      payment_reference: r.payment_reference || '',
                                      amount_inr: Number(r.selected_amount_inr || 59999),
                                      plan_name: r.selected_plan_name || 'Growth Company License',
                                      tier: r.selected_plan_tier || 'company_growth',
                                      validity_days: Number(r.selected_validity_days || 365),
                                    });
                                    setPayModalComp(r);
                                  }}
                                  className="text-[10px] font-extrabold px-2 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-40"
                                >
                                  Confirm Payment &amp; Issue Key
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono-num text-[11px] whitespace-nowrap">
                            <strong>{r.jobs_count}</strong> / {r.members_count ?? 0}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            {(() => {
                              if (!r.active_license_expires_at) {
                                return <span className="text-[10.5px] font-semibold text-slate-400">Pending</span>;
                              }
                              const expMs = new Date(r.active_license_expires_at).getTime();
                              const daysLeft = Math.ceil((expMs - Date.now()) / (1000 * 60 * 60 * 24));
                              const shortDate = new Date(r.active_license_expires_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
                              const badgeCls = daysLeft <= 0
                                ? 'bg-rose-100 text-rose-700 border-rose-200'
                                : daysLeft <= 30
                                  ? 'bg-amber-100 text-amber-800 border-amber-200'
                                  : 'bg-emerald-100 text-emerald-700 border-emerald-200';
                              return (
                                <div className="inline-flex flex-col items-center leading-tight">
                                  <span className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold font-mono-num ${badgeCls}`}>
                                    {daysLeft <= 0 ? `Expired (${Math.abs(daysLeft)}d ago)` : `${daysLeft}d left`}
                                  </span>
                                  <span className="text-[9.5px] text-slate-400 font-mono-num mt-0.5">{shortDate}</span>
                                </div>
                              );
                            })()}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <Badge tone={statusTone(r.verification_status)} dot>{formatLabel(r.verification_status)}</Badge>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button type="button" onClick={() => { setSelectedCompanyTab('overview'); setSelectedCompanyId(r.id); }} className="p-1.5 rounded-md border bg-white hover:bg-slate-100" style={{ borderColor: 'var(--hs-border)' }} title="Details"><Eye className="w-3.5 h-3.5" /></button>
                              <button type="button" onClick={() => { setSelectedCompanyTab('portal_tabs'); setSelectedCompanyId(r.id); }} className="p-1.5 rounded-md border bg-white hover:bg-indigo-50 text-indigo-600" style={{ borderColor: 'var(--hs-border)' }} title="Enable / Disable Portal Tabs"><SlidersHorizontal className="w-3.5 h-3.5" /></button>
                              <button type="button" disabled={!isMaster} onClick={() => requireMasterConfirm(`Manage Login Credentials for ${r.name}`, () => setCredsCompanyId(r.id))} className="p-1.5 rounded-md border bg-white hover:bg-amber-50 disabled:opacity-40" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-saffron)' }} title="Creds"><KeyRound className="w-3.5 h-3.5" /></button>
                              <button type="button" disabled={!isMaster} onClick={() => requireMasterConfirm(`Verify ${r.name}`, () => verifyMut.mutate({ id: r.id, decision: 'verified' }))} className="p-1.5 rounded-md text-white disabled:opacity-40" style={{ backgroundColor: 'var(--hs-jade)' }} title="Verify"><Check className="w-3.5 h-3.5" /></button>
                              <button type="button" disabled={!isMaster} onClick={() => requireMasterConfirm(`Reject ${r.name}`, () => verifyMut.mutate({ id: r.id, decision: 'rejected' }))} className="p-1.5 rounded-md text-white disabled:opacity-40" style={{ backgroundColor: 'var(--hs-rose)' }} title="Reject"><X className="w-3.5 h-3.5" /></button>
                              <button type="button" disabled={!isMaster} onClick={() => requireMasterConfirm(`Revoke ${r.name}`, () => revokeCompanyMut.mutate(r.id))} className="p-1.5 rounded-md border bg-white hover:bg-amber-50 disabled:opacity-40" style={{ borderColor: 'var(--hs-border)', color: '#d97706' }} title="Revoke"><ShieldOff className="w-3.5 h-3.5" /></button>
                              <button type="button" disabled={!isMaster} onClick={() => requireMasterConfirm(`DELETE ${r.name}`, () => deleteCompanyMut.mutate(r.id))} className="p-1.5 rounded-md border bg-white hover:bg-rose-50 text-rose-600 disabled:opacity-40" style={{ borderColor: 'var(--hs-border)' }} title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {tab === 'jobs' && (
        <Card className="p-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-4 relative">
              <span className="block text-[11px] font-semibold mb-1.5" style={{ color: 'var(--hs-muted)' }}>Search Jobs</span>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5" style={{ color: 'var(--hs-muted)' }} />
                <input
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Title, ref ID, city, skill..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border outline-none"
                  style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                />
              </div>
            </div>
            <div className="lg:col-span-3">
              <Select
                label="Company"
                value={jobCompanyFilter}
                onChange={(e) => setJobCompanyFilter(e.target.value)}
                options={[
                  { value: '', label: `All Companies (${companyOptions.length})` },
                  ...companyOptions.map(([id, name]) => ({ value: id, label: name })),
                ]}
              />
            </div>
            <div className="lg:col-span-3">
              <Select
                label="Tech Stack"
                value={techFilter}
                onChange={(e) => setTechFilter(e.target.value)}
                options={[
                  { value: '', label: `All Tech Stacks (${techOptions.length})` },
                  ...techOptions.map((sk) => ({ value: sk, label: sk })),
                ]}
              />
            </div>
            <div className="lg:col-span-2">
              <Select
                label="Status"
                value={jobStatusFilter}
                onChange={(e) => setJobStatusFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Statuses' },
                  { value: 'published', label: 'Published' },
                  { value: 'pending_approval', label: 'Pending Approval' },
                  { value: 'draft', label: 'Draft' },
                  { value: 'paused', label: 'Paused' },
                  { value: 'rejected', label: 'Rejected' },
                  { value: 'closed', label: 'Closed' },
                ]}
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 mt-3 pt-3 border-t text-xs" style={{ borderColor: 'var(--hs-border)' }}>
            <span style={{ color: 'var(--hs-muted)' }}>
              Showing <strong style={{ color: 'var(--hs-ink)' }}>{rows.length}</strong> of {allRows.length} jobs
            </span>
            {hasFilters && (
              <button onClick={clearFilters} className="inline-flex items-center gap-1 font-semibold hover:underline" style={{ color: 'var(--hs-saffron)' }}>
                <RotateCcw className="w-3.5 h-3.5" /> Clear Filters
              </button>
            )}
          </div>
        </Card>
      )}

      {tab === 'candidates' && (() => {
        const filteredCands = rows.filter((c: any) => {
          if (candStatusFilter === 'active' && c.is_suspended) return false;
          if (candStatusFilter === 'suspended' && !c.is_suspended) return false;
          return true;
        });
        const totalPages = Math.max(1, Math.ceil(filteredCands.length / candPageSize));
        const safePage = Math.min(candPage, totalPages);
        const startIdx = (safePage - 1) * candPageSize;
        const pageRows = filteredCands.slice(startIdx, startIdx + candPageSize);
        const activeCount = allRows.filter((x: any) => !x.is_suspended).length;
        const suspCount = allRows.filter((x: any) => x.is_suspended).length;
        const avgPct = allRows.length
          ? Math.round(allRows.reduce((acc: number, x: any) => acc + Number(x.completion_percentage || 0), 0) / allRows.length)
          : 0;

        return (
          <div className="space-y-4">
            {/* Live KPI Telemetry Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'Total Candidates', val: allRows.length, color: '#2563EB', sub: 'Registered job seekers', filter: 'all' as const },
                { label: 'Active Profiles', val: activeCount, color: '#059669', sub: 'Eligible to apply', filter: 'active' as const },
                { label: 'Suspended', val: suspCount, color: '#E11D48', sub: 'Blocked accounts', filter: 'suspended' as const },
                { label: 'Avg Completion', val: `${avgPct}%`, color: '#7C3AED', sub: 'Profile readiness', filter: 'all' as const },
              ].map((k) => (
                <button
                  key={k.label}
                  type="button"
                  onClick={() => { setCandStatusFilter(k.filter); setCandPage(1); }}
                  className="rounded-2xl border p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-md"
                  style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', borderLeft: `4px solid ${k.color}` }}
                >
                  <div className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{k.label}</div>
                  <div className="text-2xl font-extrabold font-mono-num mt-1" style={{ color: k.color }}>{k.val}</div>
                  <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{k.sub}</div>
                </button>
              ))}
            </div>

            {/* Control Bar */}
            <Card className="p-4 space-y-3">
              <div className="grid sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                <div className="lg:col-span-5 relative">
                  <span className="block text-[11px] font-semibold mb-1.5" style={{ color: 'var(--hs-muted)' }}>Search Candidates</span>
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3 top-2.5" style={{ color: 'var(--hs-muted)' }} />
                    <input
                      value={searchQ}
                      onChange={(e) => { setSearchQ(e.target.value); setCandPage(1); }}
                      placeholder="Name, email, city, headline, skill..."
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border outline-none"
                      style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                    />
                  </div>
                </div>
                <div className="lg:col-span-3">
                  <Select
                    label="Experience"
                    value={expFilter}
                    onChange={(e) => { setExpFilter(e.target.value); setCandPage(1); }}
                    options={[
                      { value: '', label: 'All Experience Levels' },
                      { value: '0-1', label: 'Fresher (0–1 yrs)' },
                      { value: '1-3', label: 'Junior (1–3 yrs)' },
                      { value: '3-5', label: 'Mid-Level (3–5 yrs)' },
                      { value: '5-8', label: 'Senior (5–8 yrs)' },
                      { value: '8+', label: 'Lead / Staff (8+ yrs)' },
                    ]}
                  />
                </div>
                <div className="lg:col-span-4">
                  <Select
                    label="Tech Stack / Skill"
                    value={techFilter}
                    onChange={(e) => { setTechFilter(e.target.value); setCandPage(1); }}
                    options={[
                      { value: '', label: `All Tech Stacks (${techOptions.length})` },
                      ...techOptions.map((sk) => ({ value: sk, label: sk })),
                    ]}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-xs" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(['all', 'active', 'suspended'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => { setCandStatusFilter(st); setCandPage(1); }}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold capitalize border transition ${
                        candStatusFilter === st
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                  {hasFilters && (
                    <button onClick={clearFilters} className="inline-flex items-center gap-1 font-semibold hover:underline ml-2" style={{ color: 'var(--hs-saffron)' }}>
                      <RotateCcw className="w-3.5 h-3.5" /> Clear Filters
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <span style={{ color: 'var(--hs-muted)' }}>
                    <strong style={{ color: 'var(--hs-ink)' }}>{filteredCands.length}</strong> candidates
                  </span>
                  <div className="flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200">
                    {(['table', 'cards'] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setCandView(v)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold capitalize transition ${
                          candView === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <select
                    value={candPageSize}
                    onChange={(e) => { setCandPageSize(Number(e.target.value)); setCandPage(1); }}
                    className="px-2 py-1 rounded-lg border text-[11px] font-bold bg-white"
                    style={{ borderColor: 'var(--hs-border)' }}
                  >
                    {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n} / page</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const header = ['Name', 'Email', 'City', 'Experience (yrs)', 'Completion %', 'Status', 'Skills'];
                      const csv = [
                        header.join(','),
                        ...filteredCands.map((x: any) => [
                          `"${String(x.full_name || '').replace(/"/g, '""')}"`,
                          x.email || '',
                          x.city || '',
                          x.total_experience_years ?? 0,
                          x.completion_percentage ?? 0,
                          x.is_suspended ? 'Suspended' : 'Active',
                          `"${(x.skills || []).join('; ')}"`,
                        ].join(',')),
                      ].join('\n');
                      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'hiresphere-candidates.csv';
                      a.click();
                      URL.revokeObjectURL(url);
                      toast('Exported candidates CSV!', 'success');
                    }}
                    className="px-3 py-1 rounded-lg border bg-white hover:bg-slate-50 text-[11px] font-extrabold text-slate-700"
                    style={{ borderColor: 'var(--hs-border)' }}
                  >
                    Export CSV
                  </button>
                </div>
              </div>
            </Card>

            {/* Content: Table or Cards */}
            {pageRows.length === 0 ? (
              <Card className="p-10 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
                No candidates match the current filters.
              </Card>
            ) : candView === 'cards' ? (
              <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {pageRows.map((r: any) => (
                  <div
                    key={r.id}
                    className="rounded-2xl border p-4 shadow-sm hover:shadow-lg transition-all space-y-3"
                    style={{
                      backgroundColor: 'var(--hs-surface-solid)',
                      borderColor: 'var(--hs-border)',
                      borderTop: `3px solid ${r.is_suspended ? '#E11D48' : '#059669'}`,
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white font-extrabold text-xs flex items-center justify-center shrink-0">
                          {(r.full_name || 'C').split(/\s+/).slice(0, 2).map((p: string) => p[0]?.toUpperCase()).join('')}
                        </div>
                        <div className="min-w-0">
                          <div className="font-extrabold text-sm truncate" style={{ color: 'var(--hs-ink)' }}>{r.full_name}</div>
                          <div className="text-[11px] text-slate-500 truncate">{r.email}</div>
                        </div>
                      </div>
                      <Badge tone={r.is_suspended ? 'rose' : 'jade'} dot>{r.is_suspended ? 'Suspended' : 'Active'}</Badge>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {r.city || '—'} · <strong>{r.total_experience_years ?? 0} yrs</strong>{r.headline ? ` · ${r.headline}` : ''}
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] font-bold">
                        <span className="text-slate-500">Profile Completion</span>
                        <span className="font-mono-num text-slate-800">{r.completion_percentage ?? 0}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${Math.min(100, r.completion_percentage || 0)}%`, backgroundColor: (r.completion_percentage || 0) >= 80 ? '#059669' : '#4F46E5' }} />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(r.skills || []).slice(0, 4).map((sk: string) => (
                        <button key={sk} type="button" onClick={() => { setTechFilter(sk); setCandPage(1); }}>
                          <Badge tone={techFilter === sk ? 'saffron' : 'indigo'}>{sk}</Badge>
                        </button>
                      ))}
                      {(r.skills || []).length > 4 && <Badge tone="neutral">+{r.skills.length - 4}</Badge>}
                    </div>
                    <div className="pt-2 border-t flex items-center justify-end gap-1.5" style={{ borderColor: 'var(--hs-border)' }}>
                      <button
                        type="button"
                        onClick={() => setViewCand(r)}
                        className="p-1.5 rounded-lg border bg-white hover:bg-slate-100 text-slate-700"
                        style={{ borderColor: 'var(--hs-border)' }}
                        title="View Candidate"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <Button size="sm" variant={r.is_suspended ? 'jade' : 'danger'} onClick={() => suspendMut.mutate({ user_id: r.user_id, suspended: !r.is_suspended })}>
                        {r.is_suspended ? 'Reactivate' : 'Suspend'}
                      </Button>
                      <button
                        type="button"
                        disabled={!isMaster || deleteCandMut.isPending}
                        onClick={() => requireMasterConfirm(`DELETE candidate ${r.full_name}`, () => deleteCandMut.mutate(r.user_id))}
                        className="p-1.5 rounded-lg border bg-white hover:bg-rose-50 text-rose-600 disabled:opacity-40"
                        style={{ borderColor: 'var(--hs-border)' }}
                        title="Delete Candidate"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border shadow-sm overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs min-w-[900px]">
                    <thead>
                      <tr className="text-[10px] font-extrabold uppercase tracking-wider border-b" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                        <th className="py-3 px-4">Candidate</th>
                        <th className="py-3 px-3">Tech Stack</th>
                        <th className="py-3 px-3">City &amp; Exp</th>
                        <th className="py-3 px-3">Completion</th>
                        <th className="py-3 px-3 text-center">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                      {pageRows.map((r: any, idx: number) => (
                        <tr key={r.id} className={`hover:bg-indigo-50/40 transition ${idx % 2 === 1 ? 'bg-slate-50/40' : ''}`}>
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-sky-500 text-white font-extrabold text-[10px] flex items-center justify-center shrink-0">
                                {(r.full_name || 'C').split(/\s+/).slice(0, 2).map((p: string) => p[0]?.toUpperCase()).join('')}
                              </div>
                              <div className="min-w-0">
                                <div className="font-extrabold text-[12px] truncate" style={{ color: 'var(--hs-ink)' }}>{r.full_name}</div>
                                <div className="text-[10.5px] text-slate-500 truncate">{r.email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap gap-1 max-w-[260px]">
                              {(r.skills || []).slice(0, 4).map((sk: string) => (
                                <button key={sk} type="button" onClick={() => { setTechFilter(sk); setCandPage(1); }}>
                                  <Badge tone={techFilter === sk ? 'saffron' : 'indigo'}>{sk}</Badge>
                                </button>
                              ))}
                              {(r.skills || []).length > 4 && <Badge tone="neutral">+{r.skills.length - 4}</Badge>}
                              {(r.skills || []).length === 0 && <span className="text-slate-400">—</span>}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {r.city || '—'} · <strong>{r.total_experience_years ?? 0} yrs</strong>
                          </td>
                          <td className="py-2.5 px-3 min-w-[130px]">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                <div className="h-full rounded-full" style={{ width: `${Math.min(100, r.completion_percentage || 0)}%`, backgroundColor: (r.completion_percentage || 0) >= 80 ? '#059669' : '#4F46E5' }} />
                              </div>
                              <span className="font-mono-num text-[11px] font-bold w-8 text-right">{r.completion_percentage ?? 0}%</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <Badge tone={r.is_suspended ? 'rose' : 'jade'} dot>{r.is_suspended ? 'Suspended' : 'Active'}</Badge>
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setViewCand(r)}
                                className="p-1.5 rounded-md border bg-white hover:bg-slate-100 text-slate-700"
                                style={{ borderColor: 'var(--hs-border)' }}
                                title="View Candidate"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <Button size="sm" variant={r.is_suspended ? 'jade' : 'danger'} onClick={() => suspendMut.mutate({ user_id: r.user_id, suspended: !r.is_suspended })}>
                                {r.is_suspended ? 'Reactivate' : 'Suspend'}
                              </Button>
                              <button
                                type="button"
                                disabled={!isMaster || deleteCandMut.isPending}
                                onClick={() => requireMasterConfirm(`DELETE candidate ${r.full_name}`, () => deleteCandMut.mutate(r.user_id))}
                                className="p-1.5 rounded-md border bg-white hover:bg-rose-50 text-rose-600 disabled:opacity-40"
                                style={{ borderColor: 'var(--hs-border)' }}
                                title="Delete Candidate"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Pagination Footer */}
            {filteredCands.length > candPageSize && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                <span style={{ color: 'var(--hs-muted)' }}>
                  Showing <strong>{startIdx + 1}</strong>–<strong>{Math.min(startIdx + candPageSize, filteredCands.length)}</strong> of <strong>{filteredCands.length}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCandPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg border bg-white font-bold disabled:opacity-40"
                    style={{ borderColor: 'var(--hs-border)' }}
                  >
                    ← Prev
                  </button>
                  <span className="px-2.5 py-1.5 font-mono-num font-bold">
                    Page {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCandPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 rounded-lg border bg-white font-bold disabled:opacity-40"
                    style={{ borderColor: 'var(--hs-border)' }}
                  >
                    Next →
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {tab === 'jobs' && (() => {
        const totalJobs = rows.length;
        const totalPages = Math.max(1, Math.ceil(totalJobs / jobPageSize));
        const safePage = Math.min(jobPage, totalPages);
        const start = (safePage - 1) * jobPageSize;
        const pagedJobs = rows.slice(start, start + jobPageSize);
        const publishedCnt = allRows.filter((j) => j.status === 'published').length;
        const pendingCnt = allRows.filter((j) => j.status === 'pending_approval').length;
        const featuredCnt = allRows.filter((j) => j.is_featured).length;
        const flaggedCnt = allRows.filter((j) => j.is_suspicious).length;

        return (
          <div className="space-y-4">
            {/* Compact KPI Strip + View Switcher */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 flex-1">
                {[
                  { label: 'Total', val: allRows.length, color: 'var(--hs-ink)' },
                  { label: 'Published', val: publishedCnt, color: '#059669' },
                  { label: 'Pending', val: pendingCnt, color: '#d97706' },
                  { label: 'Featured', val: featuredCnt, color: 'var(--hs-saffron)' },
                  { label: 'Flagged', val: flaggedCnt, color: '#e11d48' },
                ].map((k) => (
                  <div key={k.label} className="rounded-xl border px-3 py-2" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
                    <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{k.label}</div>
                    <div className="text-lg font-extrabold font-mono-num" style={{ color: k.color }}>{k.val}</div>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="inline-flex p-0.5 rounded-lg border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <button
                    type="button"
                    onClick={() => setJobView('queue')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold"
                    style={jobView === 'queue' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Queue
                  </button>
                  <button
                    type="button"
                    onClick={() => setJobView('cards')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold"
                    style={jobView === 'cards' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" /> Cards
                  </button>
                  <button
                    type="button"
                    onClick={() => setJobView('table')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-bold"
                    style={jobView === 'table' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}
                  >
                    <List className="w-3.5 h-3.5" /> Table
                  </button>
                </div>
                <select
                  value={jobPageSize}
                  onChange={(e) => setJobPageSize(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-lg border text-xs font-bold"
                  style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                >
                  <option value={8}>8 / page</option>
                  <option value={12}>12 / page</option>
                  <option value={20}>20 / page</option>
                </select>
              </div>
            </div>

            {pagedJobs.length === 0 ? (
              <Card className="p-10 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>No jobs match the current filters.</Card>
            ) : jobView === 'queue' ? (() => {
              const activeJob = pagedJobs.find((j) => j.id === selectedJobId) || pagedJobs[0];
              return (
                <div className="grid lg:grid-cols-12 gap-4 items-start">
                  {/* Left Compact Queue List */}
                  <div
                    className="lg:col-span-5 rounded-2xl border overflow-hidden divide-y"
                    style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                  >
                    {pagedJobs.map((j: any) => {
                      const sel = activeJob?.id === j.id;
                      return (
                        <button
                          key={j.id}
                          type="button"
                          onClick={() => setSelectedJobId(j.id)}
                          className="w-full text-left px-4 py-3 flex items-center gap-3 transition"
                          style={{
                            backgroundColor: sel ? 'var(--hs-surface-alt)' : 'transparent',
                            borderLeft: sel ? '3px solid var(--hs-saffron)' : '3px solid transparent',
                          }}
                        >
                          <CompanyLogo name={j.company_name || 'CO'} logoUrl={j.company_logo_url} color={j.company_brand_color} size={34} />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[13px] truncate">{j.title}</span>
                              {j.is_featured && <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />}
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                              <span className="truncate">{j.company_name} · {j.city || 'India'}</span>
                              <span className="font-mono-num shrink-0">{j.reference_id}</span>
                            </div>
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <Badge tone={statusTone(j.status)} dot>{formatLabel(j.status)}</Badge>
                              {j.is_suspicious ? <Badge tone="rose">Flagged</Badge> : <Badge tone="jade">Clean</Badge>}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Right Sticky Moderation Review Console */}
                  {activeJob && (
                    <div
                      className="lg:col-span-7 lg:sticky lg:top-[84px] rounded-2xl border overflow-hidden shadow-sm"
                      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                    >
                      <div
                        className="px-6 py-4 border-b flex items-start justify-between gap-4"
                        style={{
                          background: activeJob.is_suspicious
                            ? 'linear-gradient(125deg, #9f1239 0%, #0f172a 85%)'
                            : activeJob.is_featured
                            ? 'linear-gradient(125deg, #b45309 0%, #0f172a 85%)'
                            : 'linear-gradient(125deg, #1e3a8a 0%, #0f172a 85%)',
                          color: '#fff',
                        }}
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="rounded-xl p-1 bg-white shadow shrink-0">
                            <CompanyLogo name={activeJob.company_name || 'CO'} logoUrl={activeJob.company_logo_url} color={activeJob.company_brand_color} size={46} />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap text-[10.5px] font-bold uppercase tracking-wider text-white/85">
                              <span className="font-mono-num">{activeJob.reference_id}</span>
                              <span>·</span>
                              <span>{activeJob.company_name}</span>
                              {activeJob.is_featured && <span className="px-2 py-0.5 rounded-full bg-amber-400/25 border border-amber-300/40 text-amber-100">★ Featured</span>}
                            </div>
                            <h2 className="text-xl font-extrabold truncate">{activeJob.title}</h2>
                            <div className="text-xs text-white/80">
                              {activeJob.city || 'India'} · {formatLabel(activeJob.work_mode || 'hybrid')}
                            </div>
                          </div>
                        </div>
                        <Badge tone={statusTone(activeJob.status)} dot>{formatLabel(activeJob.status)}</Badge>
                      </div>

                      <div className="p-6 space-y-5 text-xs">
                        <div className="grid sm:grid-cols-3 gap-3">
                          <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                            <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Safety Status</div>
                            <div className="font-extrabold mt-0.5" style={{ color: activeJob.is_suspicious ? '#e11d48' : '#059669' }}>
                              {activeJob.is_suspicious ? 'Flagged for Review' : 'Passed Safety Scan'}
                            </div>
                          </div>
                          <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                            <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Featured Slot</div>
                            <div className="font-extrabold mt-0.5">{activeJob.is_featured ? 'Active Featured' : 'Standard Listing'}</div>
                          </div>
                          <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                            <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>Applications</div>
                            <div className="font-mono-num font-extrabold mt-0.5">{activeJob.applications_count ?? 0}</div>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Tech Stack &amp; Skills</div>
                          <div className="flex flex-wrap gap-1.5">
                            {(activeJob.skills || []).length === 0 ? (
                              <span style={{ color: 'var(--hs-muted)' }}>No skills tagged.</span>
                            ) : (activeJob.skills || []).map((sk: string) => (
                              <button key={sk} type="button" onClick={() => setTechFilter(sk)}>
                                <Badge tone={techFilter === sk ? 'saffron' : 'indigo'}>{sk}</Badge>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="pt-4 border-t flex items-center gap-2.5 flex-wrap" style={{ borderColor: 'var(--hs-border)' }}>
                          <Button variant="jade" onClick={() => modJobMut.mutate({ id: activeJob.id, status: 'published' })}>
                            <Check className="w-4 h-4" /> Approve &amp; Publish
                          </Button>
                          <Button variant="saffron" onClick={() => modJobMut.mutate({ id: activeJob.id, status: activeJob.status, is_featured: !activeJob.is_featured })}>
                            <Star className="w-4 h-4" /> {activeJob.is_featured ? 'Remove Featured' : 'Mark Featured'}
                          </Button>
                          <Button variant="outline" onClick={() => modJobMut.mutate({ id: activeJob.id, status: 'paused' })}>
                            Pause
                          </Button>
                          <Button variant="danger" onClick={() => modJobMut.mutate({ id: activeJob.id, status: 'rejected' })}>
                            <X className="w-4 h-4" /> Reject
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })() : jobView === 'cards' ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {pagedJobs.map((r: any) => (
                  <div
                    key={r.id}
                    className="rounded-2xl border overflow-hidden flex flex-col justify-between transition hover:shadow-md"
                    style={{
                      backgroundColor: 'var(--hs-surface-solid)',
                      borderColor: r.is_suspicious ? 'var(--hs-rose)' : r.is_featured ? 'var(--hs-saffron)' : 'var(--hs-border)',
                    }}
                  >
                    <div
                      className="h-1.5 w-full"
                      style={{ backgroundColor: r.is_suspicious ? '#e11d48' : r.is_featured ? 'var(--hs-saffron)' : r.status === 'published' ? '#059669' : '#94a3b8' }}
                    />
                    <div className="p-4 space-y-3 flex-1 flex flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CompanyLogo name={r.company_name || 'CO'} logoUrl={r.company_logo_url} color={r.company_brand_color} size={36} />
                          <div className="min-w-0">
                            <div className="font-extrabold text-sm truncate">{r.title}</div>
                            <button type="button" onClick={() => setJobCompanyFilter(r.company_id || '')} className="text-[11px] font-semibold hover:underline truncate block" style={{ color: 'var(--hs-muted)' }}>
                              {r.company_name}
                            </button>
                          </div>
                        </div>
                        {r.is_featured && <Star className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0" />}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                        <span className="font-mono-num font-bold">{r.reference_id}</span>
                        <span>·</span>
                        <span>{r.city || 'India'}</span>
                        {r.work_mode && <><span>·</span><span>{formatLabel(r.work_mode)}</span></>}
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {(r.skills || []).slice(0, 4).map((sk: string) => (
                          <button key={sk} type="button" onClick={() => setTechFilter(sk)}>
                            <Badge tone={techFilter === sk ? 'saffron' : 'indigo'}>{sk}</Badge>
                          </button>
                        ))}
                        {(r.skills || []).length > 4 && <Badge tone="neutral">+{r.skills.length - 4}</Badge>}
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <Badge tone={statusTone(r.status)} dot>{formatLabel(r.status)}</Badge>
                        {r.is_suspicious ? <Badge tone="rose">Flagged</Badge> : <Badge tone="jade">Clean</Badge>}
                      </div>

                      <div className="mt-auto pt-3 border-t flex items-center gap-1.5" style={{ borderColor: 'var(--hs-border)' }}>
                        <Button size="sm" variant="jade" className="flex-1" onClick={() => modJobMut.mutate({ id: r.id, status: 'published' })}>Approve</Button>
                        <Button size="sm" variant="outline" onClick={() => modJobMut.mutate({ id: r.id, status: r.status, is_featured: !r.is_featured })}>
                          {r.is_featured ? 'Unstar' : 'Feature'}
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => modJobMut.mutate({ id: r.id, status: 'rejected' })}>Reject</Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <Card className="overflow-x-auto p-0">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs border-b" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                      <th className="p-4">Job</th><th className="p-4">Company</th><th className="p-4">Tech Stack</th><th className="p-4">Status</th><th className="p-4">Safety</th><th className="p-4">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedJobs.map((r: any) => (
                      <tr key={r.id} className="border-b last:border-0 hover:bg-black/[0.02]" style={{ borderColor: 'var(--hs-border)' }}>
                        <td className="p-4">
                          <div className="font-bold flex items-center gap-1.5 flex-wrap">
                            {r.title} {r.is_featured && <Badge tone="saffron">Featured</Badge>}
                          </div>
                          <div className="text-[11px] font-mono-num opacity-60">{r.reference_id} · {r.city}{r.work_mode ? ` · ${formatLabel(r.work_mode)}` : ''}</div>
                        </td>
                        <td className="p-4 text-xs">
                          <button type="button" onClick={() => setJobCompanyFilter(r.company_id || '')} className="inline-flex items-center gap-2 hover:underline text-left">
                            <CompanyLogo name={r.company_name || 'CO'} logoUrl={r.company_logo_url} color={r.company_brand_color} size={28} />
                            <span className="font-semibold">{r.company_name}</span>
                          </button>
                        </td>
                        <td className="p-4">
                          <div className="flex flex-wrap gap-1 max-w-[220px]">
                            {(r.skills || []).slice(0, 3).map((sk: string) => (
                              <button key={sk} type="button" onClick={() => setTechFilter(sk)} className="text-left">
                                <Badge tone={techFilter === sk ? 'saffron' : 'indigo'}>{sk}</Badge>
                              </button>
                            ))}
                            {(r.skills || []).length > 3 && <Badge tone="neutral">+{r.skills.length - 3}</Badge>}
                          </div>
                        </td>
                        <td className="p-4"><Badge tone={statusTone(r.status)}>{formatLabel(r.status)}</Badge></td>
                        <td className="p-4">{r.is_suspicious ? <Badge tone="rose">Flagged</Badge> : <Badge tone="jade">Clean</Badge>}</td>
                        <td className="p-4 flex gap-1.5 flex-wrap">
                          <Button size="sm" variant="jade" onClick={() => modJobMut.mutate({ id: r.id, status: 'published' })}>Approve</Button>
                          <Button size="sm" variant="outline" onClick={() => modJobMut.mutate({ id: r.id, status: r.status, is_featured: !r.is_featured })}>{r.is_featured ? 'Unfeature' : 'Feature'}</Button>
                          <Button size="sm" variant="danger" onClick={() => modJobMut.mutate({ id: r.id, status: 'rejected' })}>Reject</Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}

            {/* Pagination Footer */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 rounded-xl border text-xs" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
              <span style={{ color: 'var(--hs-muted)' }}>
                Showing <strong style={{ color: 'var(--hs-ink)' }}>{totalJobs === 0 ? 0 : start + 1}–{Math.min(start + jobPageSize, totalJobs)}</strong> of <strong style={{ color: 'var(--hs-ink)' }}>{totalJobs}</strong> jobs
              </span>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="outline" disabled={safePage <= 1} onClick={() => setJobPage((p) => Math.max(1, p - 1))}>Prev</Button>
                {Array.from({ length: totalPages }).slice(0, 7).map((_, i) => {
                  const pnum = i + 1;
                  return (
                    <button
                      key={pnum}
                      type="button"
                      onClick={() => setJobPage(pnum)}
                      className="w-8 h-8 rounded-lg text-xs font-bold font-mono-num border transition"
                      style={
                        pnum === safePage
                          ? { backgroundColor: 'var(--hs-saffron)', borderColor: 'var(--hs-saffron)', color: '#fff' }
                          : { backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }
                      }
                    >
                      {pnum}
                    </button>
                  );
                })}
                <Button size="sm" variant="outline" disabled={safePage >= totalPages} onClick={() => setJobPage((p) => Math.min(totalPages, p + 1))}>Next</Button>
              </div>
            </div>
          </div>
        );
      })()}



      <Modal open={onboardOpen} title="Onboard New Company (Master Admin)" onClose={() => setOnboardOpen(false)}>
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            <CompanyLogo name={ob.company_name || 'Company'} logoUrl={ob.logo_url} color={ob.brand_color} size={44} />
            <div className="min-w-0">
              <div className="font-bold text-sm truncate">{ob.company_name || 'New Company'}</div>
              <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>{ob.industry} · {ob.city}</div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Company Name" value={ob.company_name} onChange={(e) => setOb({ ...ob, company_name: e.target.value })} required />
            <Input
              label="Company Code Prefix (3 letters + no., opt.)"
              placeholder="Auto (e.g. KAL1, ACN2)"
              value={ob.company_code}
              onChange={(e) => setOb({ ...ob, company_code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) })}
            />
            <Input label="Industry" value={ob.industry} onChange={(e) => setOb({ ...ob, industry: e.target.value })} />
            <Input label="Company Size" placeholder="50-250" value={ob.company_size} onChange={(e) => setOb({ ...ob, company_size: e.target.value })} />
            <Input label="Founded Year" type="number" placeholder="2021" value={ob.founded_year} onChange={(e) => setOb({ ...ob, founded_year: e.target.value })} />
            <Input label="City" value={ob.city} onChange={(e) => setOb({ ...ob, city: e.target.value })} />
            <Input label="Country" value={ob.country} onChange={(e) => setOb({ ...ob, country: e.target.value })} />
            <Input label="HQ Branch Name" placeholder="Bengaluru HQ" value={ob.branch_name} onChange={(e) => setOb({ ...ob, branch_name: e.target.value })} />
            <Input label="Corporate Phone" placeholder="+91 80 ..." value={ob.phone} onChange={(e) => setOb({ ...ob, phone: e.target.value })} />
            <Input label="Website" placeholder="https://company.in" value={ob.website} onChange={(e) => setOb({ ...ob, website: e.target.value })} />
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold" style={{ color: 'var(--hs-muted)' }}>Company Logo (optional)</span>
              <div className="flex items-center gap-2">
                {ob.logo_url && (
                  <img src={ob.logo_url} alt="Logo preview" className="w-10 h-10 rounded-lg object-cover border shrink-0 bg-white" style={{ borderColor: 'var(--hs-border)' }} />
                )}
                <label className="flex-1 cursor-pointer px-3 py-2 rounded-lg border border-dashed border-slate-300 hover:border-sky-500 text-xs font-bold text-slate-700 text-center transition">
                  {ob.logo_url ? 'Change Logo' : 'Upload Logo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 2 * 1024 * 1024) {
                        toast('Logo image must be under 2 MB.', 'error');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => setOb((prev) => ({ ...prev, logo_url: String(reader.result || '') }));
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                {ob.logo_url && (
                  <button type="button" onClick={() => setOb({ ...ob, logo_url: '' })} className="px-2 py-2 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
                    Remove
                  </button>
                )}
              </div>
            </div>
            <label className="block">
              <span className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--hs-muted)' }}>Brand Color</span>
              <input type="color" value={ob.brand_color} onChange={(e) => setOb({ ...ob, brand_color: e.target.value })} className="w-full h-10 rounded-lg border cursor-pointer" style={{ borderColor: 'var(--hs-border)' }} />
            </label>
            <Input label="GST Number (opt.)" value={ob.gst_number} onChange={(e) => setOb({ ...ob, gst_number: e.target.value })} />
            <Input label="CIN Number (opt.)" value={ob.cin_number} onChange={(e) => setOb({ ...ob, cin_number: e.target.value })} />
            <Input label="Tagline" value={ob.tagline} onChange={(e) => setOb({ ...ob, tagline: e.target.value })} />
            <div className="sm:col-span-2"><Input label="Registered / HQ Address" value={ob.address} onChange={(e) => setOb({ ...ob, address: e.target.value })} /></div>
            <div className="sm:col-span-2"><Textarea label="About / Description" value={ob.description} onChange={(e) => setOb({ ...ob, description: e.target.value })} /></div>
            <Input label="Culture (opt.)" value={ob.culture} onChange={(e) => setOb({ ...ob, culture: e.target.value })} />
            <Input label="Benefits (comma-separated)" placeholder="Health Cover, ESOP, Hybrid" value={ob.benefits_text} onChange={(e) => setOb({ ...ob, benefits_text: e.target.value })} />
            <Input label="Initial Departments (comma-sep.)" value={ob.departments_text} onChange={(e) => setOb({ ...ob, departments_text: e.target.value })} />
            <Input label="Onboarding / Verification Notes" value={ob.verification_notes} onChange={(e) => setOb({ ...ob, verification_notes: e.target.value })} />
          </div>

          <div className="pt-3 border-t space-y-3" style={{ borderColor: 'var(--hs-border)' }}>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Primary Company Owner Login</div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Input label="Owner Full Name" value={ob.owner_full_name} onChange={(e) => setOb({ ...ob, owner_full_name: e.target.value })} required />
              <Input label="Owner Email" type="email" value={ob.owner_email} onChange={(e) => setOb({ ...ob, owner_email: e.target.value })} required />
              <Input label="Owner Mobile (opt.)" placeholder="+91 98..." value={ob.owner_mobile} onChange={(e) => setOb({ ...ob, owner_mobile: e.target.value })} />
              <Input label="Initial Password" value={ob.owner_password} onChange={(e) => setOb({ ...ob, owner_password: e.target.value })} required />
            </div>
          </div>

          <div className="pt-3 border-t space-y-2.5 text-xs" style={{ borderColor: 'var(--hs-border)' }}>
            <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={ob.verify_immediately} onChange={(e) => setOb({ ...ob, verify_immediately: e.target.checked })} /> Verify company immediately (can publish jobs right away)</label>
            <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={ob.issue_license} onChange={(e) => setOb({ ...ob, issue_license: e.target.checked })} /> Auto-issue active Company License key</label>
            {ob.issue_license && (
              <div className="grid sm:grid-cols-3 gap-2 pt-1">
                <Select label="Tier" value={ob.license_tier} onChange={(e) => setOb({ ...ob, license_tier: e.target.value })} options={[
                  { value: 'company_starter', label: 'Starter' },
                  { value: 'company_growth', label: 'Growth' },
                  { value: 'company_enterprise', label: 'Enterprise' },
                ]} />
                <Input label="Seats (-1=∞)" type="number" value={ob.max_recruiter_seats} onChange={(e) => setOb({ ...ob, max_recruiter_seats: Number(e.target.value) })} />
                <Input label="Jobs (-1=∞)" type="number" value={ob.max_active_jobs} onChange={(e) => setOb({ ...ob, max_active_jobs: Number(e.target.value) })} />
              </div>
            )}
          </div>

          <Button
            variant="saffron"
            loading={onboardMut.isPending}
            onClick={() => requireMasterConfirm(`Onboard ${ob.company_name || 'new company'}`, () => onboardMut.mutate())}
            className="w-full"
          >
            <Lock className="w-3.5 h-3.5" /> Authorize &amp; Onboard Company
          </Button>
        </div>
      </Modal>

      {payModalComp && (() => {
        const isUpgrade = payModalComp.payment_status === 'awaiting_upgrade_payment';
        return (
          <Modal
            open={Boolean(payModalComp)}
            title={isUpgrade ? `Verify & Approve Plan Upgrade — ${payModalComp.name}` : `Confirm Payment & Issue License — ${payModalComp.name}`}
            onClose={() => { setPayModalComp(null); setRejectReason(''); }}
          >
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                {isUpgrade ? (
                  <>
                    Approving this upgrade will immediately unlock <strong>{payModalComp.selected_plan_name}</strong> inside <strong>{payModalComp.name}</strong>&apos;s ATS &amp; HRMS portals without resetting their license key, and notify the owner.
                  </>
                ) : (
                  <>
                    Confirming payment will <strong>generate the License Key</strong>, mark <strong>{payModalComp.name}</strong> as Verified, and email the owner with login URLs, license key, features &amp; module tutorials.
                  </>
                )}
              </div>
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-700">
                    {isUpgrade ? 'Requested Upgrade Plan' : 'Employer Selected Plan'}
                  </div>
                  <div className="font-extrabold">
                    {isUpgrade && payModalComp.active_license_tier ? (
                      <span className="text-slate-500 font-semibold mr-1.5 uppercase">{String(payModalComp.active_license_tier).replace('company_', '')} →</span>
                    ) : null}
                    {payModalComp.selected_plan_name || payForm.plan_name} · <span className="capitalize">{String(payModalComp.selected_billing_cycle || 'annual').replace('_', '-')}</span>
                  </div>
                  {payModalComp.payment_method && (
                    <div className="text-[10px] text-sky-700 mt-0.5">Method: <strong>{payModalComp.payment_method}</strong>{payModalComp.requested_by ? ` · By ${payModalComp.requested_by}` : ''}</div>
                  )}
                </div>
                <div className="text-right font-mono-num">
                  <div className="font-black text-sky-950">₹{Number(payModalComp.selected_amount_inr || payForm.amount_inr).toLocaleString('en-IN')}</div>
                  {payModalComp.selected_coupon_code && (
                    <div className="text-[10px] font-bold text-emerald-700">Coupon {payModalComp.selected_coupon_code} (−₹{Number(payModalComp.selected_discount_inr || 0).toLocaleString('en-IN')})</div>
                  )}
                </div>
              </div>
              <Input
                label="Payment Reference / UTR / Transaction ID *"
                placeholder="e.g. UTR20261230881234"
                value={payForm.payment_reference}
                onChange={(e) => setPayForm({ ...payForm, payment_reference: e.target.value })}
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Amount Received (INR)"
                  type="number"
                  value={payForm.amount_inr}
                  onChange={(e) => setPayForm({ ...payForm, amount_inr: Number(e.target.value) })}
                />
                <Input
                  label="Validity (Days)"
                  type="number"
                  value={payForm.validity_days}
                  onChange={(e) => setPayForm({ ...payForm, validity_days: Number(e.target.value) })}
                />
              </div>
              <Select
                label="License Plan"
                value={payForm.tier}
                onChange={(e) => setPayForm({
                  ...payForm,
                  tier: e.target.value,
                  plan_name:
                    e.target.value === 'company_enterprise'
                      ? 'Enterprise Company License'
                      : e.target.value === 'company_starter'
                        ? 'Starter Company License'
                        : 'Growth Company License',
                })}
                options={[
                  { value: 'company_starter', label: 'Starter Company License (ATS + HRMS · 20 Emp)' },
                  { value: 'company_growth', label: 'Growth Company License (ATS + HRMS · 100 Emp)' },
                  { value: 'company_enterprise', label: 'Enterprise Company License (ATS + HRMS · Unlimited)' },
                ]}
              />
              {isUpgrade && (
                <Input
                  label="Rejection Reason (only if declining)"
                  placeholder="e.g. UTR not found in bank statement"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                />
              )}
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => { setPayModalComp(null); setRejectReason(''); }}>Cancel</Button>
                {isUpgrade && (
                  <Button
                    variant="outline"
                    className="!text-rose-700 !border-rose-300 hover:!bg-rose-50"
                    loading={rejectUpgradeMut.isPending}
                    onClick={() => rejectUpgradeMut.mutate()}
                  >
                    Decline Upgrade
                  </Button>
                )}
                <Button
                  variant="saffron"
                  loading={confirmPaymentMut.isPending}
                  disabled={payForm.payment_reference.trim().length < 3}
                  onClick={() => confirmPaymentMut.mutate()}
                >
                  {isUpgrade ? 'Verify & Approve Upgrade' : 'Confirm Payment, Issue License & Email'}
                </Button>
              </div>
            </div>
          </Modal>
        );
      })()}

      <AdminCompanyDetailModal
        companyId={selectedCompanyId}
        initialTab={selectedCompanyTab}
        onClose={() => { setSelectedCompanyId(null); setSelectedCompanyTab('overview'); }}
      />

      {viewCand && (
        <Modal
          open={Boolean(viewCand)}
          title={`Candidate Profile — ${viewCand.full_name}`}
          onClose={() => setViewCand(null)}
        >
          <div className="space-y-4 text-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-sky-500 text-white font-extrabold text-base flex items-center justify-center shrink-0">
                  {(viewCand.full_name || 'C').split(/\s+/).slice(0, 2).map((p: string) => p[0]?.toUpperCase()).join('')}
                </div>
                <div>
                  <div className="text-base font-extrabold text-slate-900">{viewCand.full_name}</div>
                  <div className="text-slate-500">{viewCand.email}</div>
                  {viewCand.headline && <div className="text-indigo-700 font-semibold mt-0.5">{viewCand.headline}</div>}
                </div>
              </div>
              <Badge tone={viewCand.is_suspended ? 'rose' : 'jade'} dot>
                {viewCand.is_suspended ? 'Suspended' : 'Active'}
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-400">City</div>
                <div className="font-bold text-slate-900 mt-0.5">{viewCand.city || '—'}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-400">Experience</div>
                <div className="font-bold font-mono-num text-slate-900 mt-0.5">{viewCand.total_experience_years ?? 0} yrs</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold uppercase text-slate-400">Completion</div>
                <div className="font-bold font-mono-num text-slate-900 mt-0.5">{viewCand.completion_percentage ?? 0}%</div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">Skills</div>
              <div className="flex flex-wrap gap-1.5">
                {(viewCand.skills || []).length > 0
                  ? (viewCand.skills || []).map((sk: string) => <Badge key={sk} tone="indigo">{sk}</Badge>)
                  : <span className="text-slate-400">No skills added yet.</span>}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
              <Button
                size="sm"
                variant="outline"
                className="!text-rose-700 !border-rose-200 hover:!bg-rose-50"
                disabled={!isMaster || deleteCandMut.isPending}
                onClick={() => requireMasterConfirm(`DELETE candidate ${viewCand.full_name}`, () => deleteCandMut.mutate(viewCand.user_id))}
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Candidate
              </Button>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => setViewCand(null)}>Close</Button>
                <Button
                  size="sm"
                  variant={viewCand.is_suspended ? 'jade' : 'danger'}
                  onClick={() => {
                    suspendMut.mutate({ user_id: viewCand.user_id, suspended: !viewCand.is_suspended });
                    setViewCand({ ...viewCand, is_suspended: !viewCand.is_suspended });
                  }}
                >
                  {viewCand.is_suspended ? 'Reactivate' : 'Suspend'}
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}
      <AdminCompanyCredentialsModal companyId={credsCompanyId} onClose={() => setCredsCompanyId(null)} />
      <MasterAuthModal
        open={!!masterGate}
        actionLabel={masterGate?.label || ''}
        onCancel={() => setMasterGate(null)}
        onVerified={() => {
          const fn = masterGate?.run;
          setMasterGate(null);
          fn?.();
        }}
      />
    </div>
  );
};

export const AdminMonetizationPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const q = useQuery({ queryKey: ['adm-monetization'], queryFn: () => api.get('/admin/monetization') });
  const txQ = useQuery({ queryKey: ['adm-txns'], queryFn: () => api.get('/admin/transactions') });
  const catalogQ = useQuery({ queryKey: ['pricing-catalog'], queryFn: () => api.get('/licenses/pricing-catalog') });
  const [catalogDraft, setCatalogDraft] = useState<any[] | null>(null);
  const liveCatalog: any[] = catalogDraft || catalogQ.data?.data || [];
  const saveCatalogMut = useMutation({
    mutationFn: () => api.put('/licenses/pricing-catalog', { tiers: liveCatalog }),
    onSuccess: (r: any) => {
      toast(r?.message || 'Quarterly & annual pricing synced across all payment modules!', 'success');
      setCatalogDraft(null);
      qc.invalidateQueries({ queryKey: ['pricing-catalog'] });
    },
    onError: (e: any) => toast(e?.message || 'Failed to save pricing catalog', 'error'),
  });
  const updateTierField = (idx: number, field: string, value: any) => {
    const next = liveCatalog.map((t, i) => (i === idx ? { ...t, [field]: value } : t));
    setCatalogDraft(next);
  };
  const [couponCode, setCouponCode] = useState('');
  const [couponVal, setCouponVal] = useState(15);
  const [hoveredPlanId, setHoveredPlanId] = useState<string | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<any | null>(null);
  const [planDraft, setPlanDraft] = useState<any | null>(null);

  const openPlanModal = (p: any) => {
    setSelectedPlan(p);
    setPlanDraft({
      name: p.name,
      description: p.description || '',
      billing_cycle: p.billing_cycle,
      price_inr: p.price_inr,
      price_usd: p.price_usd,
      trial_days: p.trial_days ?? 0,
      entitlements: { ...(p.entitlements || {}) },
    });
  };

  const savePlanMut = useMutation({
    mutationFn: () => api.put(`/admin/plans/${selectedPlan.id}`, planDraft),
    onSuccess: (r) => {
      toast(r.message || 'Plan updated!', 'success');
      setSelectedPlan(null);
      qc.invalidateQueries({ queryKey: ['adm-monetization'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const toggleModel = async (key: string, val: boolean) => {
    await api.put('/admin/monetization', { [key]: val });
    toast('Monetization policy updated live!', 'success');
    qc.invalidateQueries({ queryKey: ['adm-monetization'] });
  };
  const addCoupon = async () => {
    await api.post('/admin/coupons', { code: couponCode, discount_type: 'percent', discount_value: couponVal, max_uses: 200 });
    setCouponCode(''); toast('Coupon created', 'success'); qc.invalidateQueries({ queryKey: ['adm-monetization'] });
  };

  const cfg = q.data?.data?.config;
  const plans = q.data?.data?.plans || [];
  const contracts = q.data?.data?.enterprise_contracts || [];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Revenue Engine" title="Monetization Console (Models A, B, C & D)" subtitle="Independently enable, disable, and combine all four business models without redeployment." />

      {/* Single Source of Truth: Quarterly & Annual Pricing Catalog */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-extrabold text-sm">Monthly, Quarterly, Half-Yearly &amp; Annual Pricing (+ 18% GST)</h3>
            <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
              All base prices are exclusive of GST (+ 18% GST applied at checkout). Synced live to <code>/onboard</code>, Master Admin Onboarding &amp; Payment Verification.
            </p>
          </div>
          <Button variant="saffron" size="sm" disabled={saveCatalogMut.isPending || !liveCatalog.length} onClick={() => saveCatalogMut.mutate()}>
            {saveCatalogMut.isPending ? 'Saving...' : 'Save & Sync All Modules'}
          </Button>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {liveCatalog.map((tier: any, idx: number) => {
            const mEqAnnual = Number(tier.monthly_price_inr || 0) * 12;
            const annualSavePct = mEqAnnual > 0 ? Math.max(0, Math.round((1 - Number(tier.annual_price_inr || 0) / mEqAnnual) * 100)) : 0;
            return (
              <div
                key={tier.id}
                className="p-4 rounded-2xl border space-y-3"
                style={{
                  backgroundColor: 'var(--hs-surface-alt)',
                  borderColor: tier.recommended ? 'var(--hs-saffron)' : 'var(--hs-border)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-sm">{tier.name}</div>
                    <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{tier.plan_name}</div>
                  </div>
                  {annualSavePct > 0 && <Badge tone="jade">Save {annualSavePct}%/yr</Badge>}
                </div>
                <div>
                  <Badge tone="jade">
                    ATS + HRMS · {tier.max_employees === -1 || tier.id === 'company_enterprise' ? 'Unlimited Employees' : `Up to ${tier.max_employees ?? (tier.id === 'company_starter' ? 20 : 100)} Employees`}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <Input
                    label="Monthly (₹ / 30d)"
                    type="number"
                    value={tier.monthly_price_inr ?? 0}
                    onChange={(e) => updateTierField(idx, 'monthly_price_inr', Number(e.target.value))}
                  />
                  <Input
                    label="Quarterly (₹ / 90d)"
                    type="number"
                    value={tier.quarterly_price_inr}
                    onChange={(e) => updateTierField(idx, 'quarterly_price_inr', Number(e.target.value))}
                  />
                  <Input
                    label="Half-Yearly (₹ / 180d)"
                    type="number"
                    value={tier.half_yearly_price_inr ?? 0}
                    onChange={(e) => updateTierField(idx, 'half_yearly_price_inr', Number(e.target.value))}
                  />
                  <Input
                    label="Annual (₹ / 365d)"
                    type="number"
                    value={tier.annual_price_inr}
                    onChange={(e) => updateTierField(idx, 'annual_price_inr', Number(e.target.value))}
                  />
                  <Input
                    label="Seats (-1 = ∞)"
                    type="number"
                    value={tier.seats}
                    onChange={(e) => updateTierField(idx, 'seats', Number(e.target.value))}
                  />
                  <Input
                    label="Jobs (-1 = ∞)"
                    type="number"
                    value={tier.jobs}
                    onChange={(e) => updateTierField(idx, 'jobs', Number(e.target.value))}
                  />
                  <div className="col-span-2">
                    <Input
                      label="HRMS Max Employees (-1 = Unlimited)"
                      type="number"
                      value={tier.max_employees ?? (tier.id === 'company_starter' ? 20 : tier.id === 'company_enterprise' ? -1 : 100)}
                      onChange={(e) => updateTierField(idx, 'max_employees', Number(e.target.value))}
                    />
                  </div>
                </div>
                {Array.isArray(tier.features) && tier.features.length > 0 && (
                  <ul className="pt-2.5 border-t space-y-1 text-[11px]" style={{ borderColor: 'var(--hs-border)' }}>
                    {tier.features.map((ft: any) => (
                      <li key={ft.label} className={`flex items-start gap-1.5 ${ft.included ? 'font-semibold' : 'opacity-45 line-through'}`}>
                        <span className={ft.included ? 'text-emerald-600 font-black' : 'text-rose-500 font-black'}>
                          {ft.included ? '✓' : '✕'}
                        </span>
                        <span>{ft.label}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {cfg && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { key: 'model_a_subscriptions_enabled', label: 'Model A: Paid Subscriptions', desc: 'Recurring tiers & seat/job entitlements' },
            { key: 'model_b_free_mode_enabled', label: 'Model B: Completely Free Mode', desc: `Allow ${cfg.free_job_posting_limit} free jobs per employer` },
            { key: 'model_c_pay_per_job_enabled', label: 'Model C: Pay-Per-Job Credits', desc: `₹${cfg.single_job_price_inr} standard / ₹${cfg.featured_job_price_inr} featured` },
            { key: 'model_d_enterprise_enabled', label: 'Model D: Enterprise Licensing', desc: 'Custom contracts, SSO & white-label' },
          ].map((m) => {
            const on = !!cfg[m.key];
            return (
              <Card key={m.key} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-sm">{m.label}</div>
                  <button
                    onClick={() => toggleModel(m.key, !on)}
                    className="px-3 py-1 rounded-full text-[11px] font-bold text-white"
                    style={{ backgroundColor: on ? 'var(--hs-jade)' : 'var(--hs-muted)' }}
                  >
                    {on ? 'ON' : 'OFF'}
                  </button>
                </div>
                <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>{m.desc}</p>
              </Card>
            );
          })}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="font-bold text-sm">Subscription Plans &amp; Role-Based Licenses ({plans.length})</h3>
              <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Hover any plan for quick details · Click any plan to view full specs &amp; edit pricing/limits.</p>
            </div>
            <Badge tone="jade">HS-OWN · HS-TAD · HS-REC</Badge>
          </div>

          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {plans.map((p: any) => {
              const rl = p.role_licenses || {};
              const ents = p.entitlements || {};
              const sp = p.schedule_policy || {};
              const fmtLim = (v: any) => (v === -1 ? '∞' : (v ?? 0));
              const isHover = hoveredPlanId === p.id;
              return (
                <div
                  key={p.id}
                  onMouseEnter={() => setHoveredPlanId(p.id)}
                  onMouseLeave={() => setHoveredPlanId(null)}
                  onClick={() => openPlanModal(p)}
                  className="relative p-3.5 rounded-xl border cursor-pointer transition hover:shadow-md flex flex-col justify-between gap-2.5"
                  style={{
                    backgroundColor: 'var(--hs-surface-alt)',
                    borderColor: isHover || p.is_featured ? 'var(--hs-saffron)' : 'var(--hs-border)',
                  }}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-sm truncate">{p.name}</strong>
                      {p.is_featured && <Badge tone="saffron">Popular</Badge>}
                    </div>
                    <div className="font-mono-num text-base font-extrabold" style={{ color: 'var(--hs-ink)' }}>
                      ₹{Number(p.price_inr || 0).toLocaleString('en-IN')} <span className="text-[10.5px] font-semibold opacity-65">/ {p.billing_cycle}</span>
                    </div>
                    <div className="text-[10.5px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>
                      ${p.price_usd} USD · {p.trial_days || 0}d trial
                    </div>
                  </div>

                  {/* Role License Mini Pills */}
                  <div className="grid grid-cols-3 gap-1 text-center text-[10px] font-mono-num">
                    <div className="p-1.5 rounded-lg border" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
                      <div className="opacity-60 font-bold">OWN</div>
                      <div className="font-extrabold">{fmtLim(rl.company_owner_seats)}</div>
                    </div>
                    <div className="p-1.5 rounded-lg border" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
                      <div className="opacity-60 font-bold">TA DIR</div>
                      <div className="font-extrabold">{fmtLim(rl.ta_director_seats)}</div>
                    </div>
                    <div className="p-1.5 rounded-lg border" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
                      <div className="opacity-60 font-bold">REC</div>
                      <div className="font-extrabold">{fmtLim(rl.recruiter_seats)}</div>
                    </div>
                  </div>

                  <div className="text-[10.5px] flex items-center justify-between pt-1.5 border-t" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                    <span>Jobs: <strong>{fmtLim(ents.job_postings)}</strong></span>
                    <span className="font-bold" style={{ color: 'var(--hs-saffron)' }}>View &amp; Edit →</span>
                  </div>

                  {/* Hover Quick Details Popover */}
                  {isHover && (
                    <div
                      className="absolute left-0 right-0 bottom-full mb-2 z-30 p-3 rounded-xl border shadow-xl text-[11px] space-y-1.5 pointer-events-none"
                      style={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f8fafc' }}
                    >
                      <div className="font-extrabold flex justify-between">
                        <span>{p.name}</span>
                        <span className="text-amber-400">Click to edit</span>
                      </div>
                      <div className="text-slate-300 text-[10.5px]">{p.description}</div>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 pt-1 border-t border-slate-700 font-mono-num text-[10px]">
                        <span>Jobs: <strong>{fmtLim(ents.job_postings)}</strong></span>
                        <span>AI Credits: <strong>{fmtLim(ents.ai_credits)}</strong></span>
                        <span>Owner: <strong>{fmtLim(rl.company_owner_seats)}</strong></span>
                        <span>TA Dir: <strong>{fmtLim(rl.ta_director_seats)}</strong></span>
                        <span>Recruiter: <strong>{fmtLim(rl.recruiter_seats)}</strong></span>
                        <span>Sched: <strong>{sp.max_schedule_days || 7}d</strong></span>
                        <span>API: <strong>{ents.api_access ? 'Yes' : 'No'}</strong></span>
                        <span>SSO: <strong>{ents.sso ? 'Yes' : 'No'}</strong></span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-4 space-y-3">
          <h3 className="font-bold text-sm">Coupons & Promotions</h3>
          <div className="flex gap-2">
            <Input placeholder="NEWYEAR20" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} />
            <Input type="number" value={couponVal} onChange={(e) => setCouponVal(Number(e.target.value))} className="w-24" />
            <Button variant="saffron" size="sm" onClick={() => couponCode && addCoupon()}>Add %</Button>
          </div>
          {(q.data?.data?.coupons || []).map((c: any) => (
            <div key={c.id} className="flex justify-between text-xs p-2 rounded-lg" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
              <strong className="font-mono-num">{c.code}</strong>
              <span>{c.discount_value}{c.discount_type === 'percent' ? '%' : ' INR'} · Used {c.used_count}/{c.max_uses}</span>
            </div>
          ))}
        </Card>
      </div>

      {/* Complete Plan Details & Live Edit Modal */}
      <Modal
        open={!!selectedPlan}
        title={selectedPlan ? `Plan Details & Edit — ${selectedPlan.name}` : 'Plan Details'}
        onClose={() => setSelectedPlan(null)}
      >
        {selectedPlan && planDraft && (() => {
          const rl = selectedPlan.role_licenses || {};
          const sp = selectedPlan.schedule_policy || {};
          const fmt = (v: any) => (v === -1 ? 'Unlimited' : (v ?? 0));
          return (
            <div className="space-y-4 text-xs">
              <div className="grid sm:grid-cols-2 gap-3">
                <Input label="Plan Name" value={planDraft.name} onChange={(e) => setPlanDraft({ ...planDraft, name: e.target.value })} />
                <Select
                  label="Billing Cycle"
                  value={planDraft.billing_cycle}
                  onChange={(e) => setPlanDraft({ ...planDraft, billing_cycle: e.target.value })}
                  options={[
                    { value: 'monthly', label: 'Monthly' },
                    { value: 'quarterly', label: 'Quarterly' },
                    { value: 'annual', label: 'Annual' },
                  ]}
                />
                <Input label="Price (INR)" type="number" value={planDraft.price_inr} onChange={(e) => setPlanDraft({ ...planDraft, price_inr: Number(e.target.value) })} />
                <Input label="Price (USD)" type="number" value={planDraft.price_usd} onChange={(e) => setPlanDraft({ ...planDraft, price_usd: Number(e.target.value) })} />
              </div>
              <Textarea label="Description" rows={2} value={planDraft.description} onChange={(e) => setPlanDraft({ ...planDraft, description: e.target.value })} />

              <div className="p-3.5 rounded-xl border space-y-2" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="font-extrabold uppercase tracking-wider text-[10.5px]" style={{ color: 'var(--hs-saffron)' }}>Role-Based Seat Licenses</div>
                <div className="grid grid-cols-3 gap-2 font-mono-num">
                  <div><strong>HS-OWN:</strong> {fmt(rl.company_owner_seats)}</div>
                  <div><strong>HS-TAD:</strong> {fmt(rl.ta_director_seats)}</div>
                  <div><strong>HS-REC:</strong> {fmt(rl.recruiter_seats)}</div>
                </div>
                <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                  Schedule ahead: <strong>{sp.max_schedule_days || 7}d</strong> · Max live: <strong>{sp.max_duration_days || 30}d</strong> · Trial: <strong>{planDraft.trial_days}d</strong>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-2.5">
                {['job_postings', 'recruiter_seats', 'resume_db_views', 'ai_credits', 'api_access', 'sso'].map((fk) => (
                  <Input
                    key={fk}
                    label={`${formatLabel(fk)} (-1=∞)`}
                    type="number"
                    value={planDraft.entitlements?.[fk] ?? 0}
                    onChange={(e) => setPlanDraft({
                      ...planDraft,
                      entitlements: { ...planDraft.entitlements, [fk]: Number(e.target.value) },
                    })}
                  />
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <Button size="sm" variant="outline" onClick={() => setSelectedPlan(null)}>Cancel</Button>
                <Button size="sm" variant="saffron" loading={savePlanMut.isPending} onClick={() => savePlanMut.mutate()}>Save Plan Changes</Button>
              </div>
            </div>
          );
        })()}
      </Modal>

      <Card>
        <h3 className="font-bold text-sm mb-3">Enterprise Contracts ({contracts.length})</h3>
        {contracts.map((ec: any) => (
          <div key={ec.id} className="flex justify-between items-center py-2 border-b last:border-0 text-xs" style={{ borderColor: 'var(--hs-border)' }}>
            <span><strong>{ec.contract_number}</strong> · {ec.company_name} ({ec.sla_tier})</span>
            <span className="font-mono-num">₹{ec.annual_value.toLocaleString('en-IN')}/yr · <Badge tone="jade">{ec.status}</Badge></span>
          </div>
        ))}
      </Card>

      <Card>
        <h3 className="font-bold text-sm mb-3">Recent Transactions</h3>
        {(txQ.data?.data?.payments || []).map((p: any) => (
          <div key={p.id} className="flex justify-between py-2 border-b last:border-0 text-xs" style={{ borderColor: 'var(--hs-border)' }}>
            <span>{p.provider} · {p.purpose}</span>
            <span className="font-mono-num">{p.currency} {p.amount.toLocaleString('en-IN')} <Badge tone={statusTone(p.status)}>{p.status}</Badge></span>
          </div>
        ))}
      </Card>


    </div>
  );
};

export const AdminAIPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const q = useQuery({ queryKey: ['ai-stat'], queryFn: () => api.get('/ai/status') });
  const logsQ = useQuery({ queryKey: ['ai-logs'], queryFn: () => api.get('/ai/usage-logs') });

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="AI Governance" title="AI Providers, Routing & Safety Logs" subtitle="Configure OpenAI, Azure OpenAI, Anthropic, Gemini, or Local LLMs. Deterministic fallback runs honestly when credentials are unset." />
      <div className="grid md:grid-cols-3 lg:grid-cols-5 gap-4">
        {(q.data?.data?.providers || []).map((p: any) => (
          <Card key={p.code} className="space-y-2">
            <div className="flex justify-between items-center"><strong className="text-sm">{p.name}</strong><Sparkles className="w-4 h-4" style={{ color: 'var(--hs-orchid)' }} /></div>
            <Badge tone={p.credentials_configured ? 'jade' : 'saffron'}>{p.credentials_configured ? 'Credentials OK' : 'Missing Key'}</Badge>
          </Card>
        ))}
      </div>
      <Card>
        <h3 className="font-bold text-sm mb-3">Feature Routing</h3>
        {(q.data?.data?.features || []).map((f: any) => (
          <div key={f.feature_key} className="flex justify-between items-center py-2.5 border-b last:border-0 text-xs" style={{ borderColor: 'var(--hs-border)' }}>
            <strong className="font-mono-num">{f.feature_key}</strong>
            <span>Primary: {f.primary_provider} ({f.primary_model}) · Fallback: {f.fallback_provider}</span>
            <Button size="sm" variant="outline" onClick={async () => { await api.put(`/ai/config/${f.feature_key}`, { is_enabled: !f.is_enabled }); toast('Feature toggled', 'success'); qc.invalidateQueries({ queryKey: ['ai-stat'] }); }}>
              {f.is_enabled ? 'Enabled' : 'Disabled'}
            </Button>
          </div>
        ))}
      </Card>
      <Card>
        <h3 className="font-bold text-sm mb-3">Recent AI Invocation Logs</h3>
        {(logsQ.data?.data || []).slice(0, 15).map((l: any) => (
          <div key={l.id} className="flex justify-between py-1.5 border-b last:border-0 text-xs" style={{ borderColor: 'var(--hs-border)' }}>
            <span><strong>{l.feature_key}</strong> · {l.provider} ({l.model_name})</span>
            <span className="flex gap-2">{l.injection_flagged && <Badge tone="rose">Injection Blocked</Badge>}<Badge tone="indigo">{l.mode}</Badge></span>
          </div>
        ))}
      </Card>


    </div>
  );
};

export const AdminGovernancePage: React.FC<{ section: 'roles' | 'audit' | 'support' | 'cms' | 'taxonomy' | 'integrations' | 'notifications' | 'settings' }> = ({ section }) => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const endpointMap: Record<string, string> = {
    roles: '/admin/roles', audit: '/admin/audit-logs', support: '/admin/support',
    cms: '/admin/cms', taxonomy: '/admin/taxonomy', integrations: '/admin/integrations',
    notifications: '/admin/notifications-admin', settings: '/admin/settings',
  };
  const q = useQuery({ queryKey: [`adm-${section}`], queryFn: () => api.get(endpointMap[section]) });
  const [skillName, setSkillName] = useState('');
  const d = q.data?.data;

  if (section === 'roles') {
    return (
      <div className="space-y-6">
        <PageHeader title="Roles & RBAC Permission Matrix" subtitle="All 12 built-in system roles plus tenant-scoped custom roles." />
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(d?.roles || []).map((r: any) => (
            <Card key={r.id} className="space-y-2">
              <div className="flex justify-between"><strong className="flex items-center gap-1.5"><Shield className="w-4 h-4" style={{ color: 'var(--hs-indigo)' }} /> {r.name}</strong><Badge tone={r.is_system ? 'indigo' : 'saffron'}>{r.is_system ? 'System' : 'Custom'}</Badge></div>
              <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>{r.description}</p>
              <div className="text-[11px] font-mono-num">{r.permissions.length} permission(s)</div>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'audit') {
    return (
      <div className="space-y-6">
        <PageHeader title="Immutable Audit Logs" subtitle="Append-only record of sensitive actions, RBAC updates, moderation, and billing events." />
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-xs">
            <thead><tr className="text-left border-b" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}><th className="p-3">Time</th><th className="p-3">Actor</th><th className="p-3">Action</th><th className="p-3">Resource</th><th className="p-3">Outcome</th></tr></thead>
            <tbody>
              {(d || []).map((a: any) => (
                <tr key={a.id} className="border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                  <td className="p-3 font-mono-num whitespace-nowrap">{new Date(a.created_at).toLocaleString('en-IN')}</td>
                  <td className="p-3">{a.actor_email || 'system'} <span className="opacity-60">({a.actor_role || ''})</span></td>
                  <td className="p-3 font-mono-num font-semibold">{a.action}</td>
                  <td className="p-3">{a.resource_type}</td>
                  <td className="p-3"><Badge tone={a.outcome === 'success' ? 'jade' : 'rose'}>{a.outcome}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    );
  }

  if (section === 'support') {
    return (
      <div className="space-y-6">
        <PageHeader title="Support Tickets & Moderation Cases" />
        <div className="grid lg:grid-cols-2 gap-6">
          <Card className="space-y-3">
            <h3 className="font-bold text-sm">Support Queue</h3>
            {(d?.tickets || []).map((t: any) => (
              <div key={t.id} className="p-3 rounded-xl border text-xs space-y-1.5" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="flex justify-between"><strong>{t.ticket_number}: {t.subject}</strong><Badge tone={statusTone(t.status)}>{t.status}</Badge></div>
                <p style={{ color: 'var(--hs-muted)' }}>{t.description}</p>
                {t.status !== 'resolved' && <Button size="sm" variant="jade" onClick={async () => { await api.patch(`/admin/support/tickets/${t.id}`, { status: 'resolved', resolution_notes: 'Resolved via Master Admin' }); toast('Resolved', 'success'); qc.invalidateQueries({ queryKey: ['adm-support'] }); }}>Mark Resolved</Button>}
              </div>
            ))}
          </Card>
          <Card className="space-y-3">
            <h3 className="font-bold text-sm">Moderation Cases</h3>
            {(d?.moderation_cases || []).map((m: any) => (
              <div key={m.id} className="p-3 rounded-xl border text-xs space-y-1.5" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="flex justify-between"><strong className="capitalize">{m.resource_type} Report</strong><Badge tone={statusTone(m.status)}>{m.status}</Badge></div>
                <p style={{ color: 'var(--hs-muted)' }}>{m.reason}</p>
                {m.status === 'open' && <Button size="sm" variant="outline" onClick={async () => { await api.patch(`/admin/moderation/${m.id}?status=action_taken`); toast('Case updated', 'success'); qc.invalidateQueries({ queryKey: ['adm-support'] }); }}>Close Case</Button>}
              </div>
            ))}
          </Card>
        </div>
      </div>
    );
  }

  if (section === 'cms') {
    return <AdminCmsPanel data={d} onChanged={() => qc.invalidateQueries({ queryKey: ['adm-cms'] })} />;
  }

  if (section === 'taxonomy') {
    return <AdminTaxonomyPanel data={d} onChanged={() => qc.invalidateQueries({ queryKey: ['adm-taxonomy'] })} />;
  }

  if (section === 'settings') {
    return <AdminSettingsPanel data={d} onChanged={() => qc.invalidateQueries({ queryKey: ['adm-settings'] })} />;
  }

  if (section === 'integrations') {
    return <AdminIntegrationsPanel rows={d || []} onChanged={() => qc.invalidateQueries({ queryKey: ['adm-integrations'] })} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader title={formatLabel(section)} />
      <Card>
        <pre className="text-xs overflow-x-auto max-h-[520px] font-mono-num">{JSON.stringify(d, null, 2)}</pre>
      </Card>


    </div>
  );
};

const isSecretEnvKey = (key: string) => /SECRET|KEY|TOKEN|PASSWORD|PASS|SID/i.test(key);

const AdminIntegrationsPanel: React.FC<{ rows: any[]; onChanged: () => void }> = ({ rows, onChanged }) => {
  const { toast } = useToast();
  const [editing, setEditing] = useState<any | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [isEnabled, setIsEnabled] = useState(false);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  const openEditor = (item: any) => {
    setEditing(item);
    setValues({});
    setRevealed({});
    setIsEnabled(Boolean(item.is_enabled));
  };

  const handleSave = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const r = await api.put(`/admin/integrations/${editing.id}`, {
        is_enabled: isEnabled,
        values,
      });
      toast(r?.message || `${editing.name} updated!`, 'success');
      setEditing(null);
      onChanged();
    } catch (e: any) {
      toast(e?.message || 'Failed to save integration values', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const r = await api.del(`/admin/integrations/${editing.id}/values`);
      toast(r?.message || 'Cleared saved values', 'info');
      setEditing(null);
      onChanged();
    } catch (e: any) {
      toast(e?.message || 'Failed to clear values', 'error');
    } finally {
      setSaving(false);
    }
  };

  const configuredCount = rows.filter((x) => x.credentials_status === 'configured').length;
  const partialCount = rows.filter((x) => x.credentials_status === 'partial').length;
  const missingCount = Math.max(0, rows.length - configuredCount - partialCount);

  return (
    <div className="space-y-6">
      <PageHeader
        title="External Integrations"
        subtitle="Add and manage credentials for OAuth, payments, video conferencing, email, and WhatsApp."
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">Configured</div>
            <div className="text-2xl font-black font-mono-num text-emerald-700">{configuredCount}</div>
          </div>
          <Badge tone="jade" dot>Ready</Badge>
        </Card>
        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">Partial</div>
            <div className="text-2xl font-black font-mono-num text-amber-700">{partialCount}</div>
          </div>
          <Badge tone="saffron" dot>Incomplete</Badge>
        </Card>
        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">Missing Values</div>
            <div className="text-2xl font-black font-mono-num text-rose-700">{missingCount}</div>
          </div>
          <Badge tone="rose" dot>Action</Badge>
        </Card>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {rows.map((i: any) => {
          const keysInfo: any[] = Array.isArray(i.keys) && i.keys.length > 0
            ? i.keys
            : (i.required_env_vars || []).map((k: string) => ({ key: k, is_set: false, source: 'missing', masked_value: '' }));
          const tone = i.credentials_status === 'configured' ? 'jade' : i.credentials_status === 'partial' ? 'saffron' : 'neutral';
          return (
            <Card key={i.id} className="p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <strong className="text-sm font-extrabold text-slate-900">{i.name}</strong>
                    <div className="text-[10.5px] uppercase tracking-wider text-slate-400 font-bold mt-0.5">{i.category}</div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge tone={tone} dot>{String(i.credentials_status || 'missing_credentials').replace(/_/g, ' ')}</Badge>
                    <span className={`text-[10px] font-bold ${i.is_enabled ? 'text-emerald-700' : 'text-slate-400'}`}>
                      {i.is_enabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                  {keysInfo.length === 0 ? (
                    <div className="text-[11px] text-slate-400">No required keys defined.</div>
                  ) : keysInfo.map((ki: any) => (
                    <div key={ki.key} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono-num text-slate-600 truncate" title={ki.key}>
                        <span className={ki.is_set ? 'text-emerald-600 font-black mr-1' : 'text-slate-300 font-black mr-1'}>
                          {ki.is_set ? '✓' : '○'}
                        </span>
                        {ki.key}
                      </span>
                      <span className="font-mono-num text-[10px] shrink-0 text-slate-400">
                        {ki.is_set ? ki.masked_value : 'Not set'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <span className="text-[10px] text-slate-400">
                  {i.values_set_count ?? 0}/{keysInfo.length} keys set
                </span>
                <Button size="sm" variant={i.credentials_status === 'configured' ? 'outline' : 'saffron'} onClick={() => openEditor(i)}>
                  {i.credentials_status === 'configured' ? 'Edit Values' : 'Add Values'}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {editing && (
        <Modal
          open={Boolean(editing)}
          title={`Configure ${editing.name}`}
          onClose={() => setEditing(null)}
        >
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-600">
              Enter credential values below. Existing saved secrets are masked — leave a field blank to keep its current value unchanged.
            </div>

            {(editing.keys && editing.keys.length > 0
              ? editing.keys
              : (editing.required_env_vars || []).map((k: string) => ({ key: k, is_set: false, source: 'missing', masked_value: '' }))
            ).map((ki: any) => {
              const secret = isSecretEnvKey(ki.key);
              const showText = !secret || Boolean(revealed[ki.key]);
              return (
                <div key={ki.key} className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-mono-num font-bold text-[11px] text-slate-800">{ki.key}</label>
                    {ki.is_set && (
                      <span className="text-[10px] font-bold text-emerald-700">
                        Saved ({ki.source}): {ki.masked_value}
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type={showText ? 'text' : 'password'}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono-num bg-white outline-none focus:border-indigo-400"
                      placeholder={ki.is_set ? 'Leave blank to keep saved value' : `Enter ${ki.key}`}
                      value={values[ki.key] || ''}
                      onChange={(e) => setValues((prev) => ({ ...prev, [ki.key]: e.target.value }))}
                    />
                    {secret && (
                      <button
                        type="button"
                        onClick={() => setRevealed((prev) => ({ ...prev, [ki.key]: !prev[ki.key] }))}
                        className="px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
                        title={showText ? 'Hide' : 'Show'}
                      >
                        {showText ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            <label className="flex items-center gap-2 pt-1 font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => setIsEnabled(e.target.checked)}
              />
              Enable {editing.name} integration
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
              <div>
                {(editing.values_set_count || 0) > 0 && (
                  <Button size="sm" variant="outline" className="!text-rose-700 !border-rose-200 hover:!bg-rose-50" disabled={saving} onClick={handleClear}>
                    Clear Saved Values
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                <Button size="sm" variant="saffron" loading={saving} onClick={handleSave}>
                  Save Values
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
