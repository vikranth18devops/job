import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Eye, EyeOff, KeyRound, LayoutGrid, List, Lock, Plus, RotateCcw, Search, Shield, ShieldOff, Sparkles, Star, Trash2, X } from 'lucide-react';
import { api, Badge, Button, Card, CompanyLogo, Input, Modal, PageHeader, Select, Textarea, formatLabel, statusTone, useAuth, useToast } from '@hiresphere/shared-ui';
import { AdminCompanyCredentialsModal } from '../components/AdminCompanyCredentialsModal';
import { AdminCompanyDetailModal } from '../components/AdminCompanyDetailModal';
import { MasterAuthModal } from '../components/MasterAuthModal';

export const AdminEntitiesPage: React.FC<{ tab: 'candidates' | 'employers' | 'jobs' }> = ({ tab }) => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const isMaster = !!user?.roles?.includes('master_super_admin');
  const q = useQuery({ queryKey: [`adm-${tab}`], queryFn: () => api.get(`/admin/${tab}`) });
  const [onboardOpen, setOnboardOpen] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [credsCompanyId, setCredsCompanyId] = useState<string | null>(null);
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
                variant="saffron"
                size="sm"
                disabled={!isMaster}
                onClick={() => navigate('/employers/onboard')}
              >
                <Plus className="w-4 h-4" /> Onboard Company
              </Button>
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

          {/* Zero-Scroll Single-Line Fixed-Width Company Table */}
          <div
            className="rounded-xl border overflow-hidden"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            <table className="w-full table-fixed text-xs border-collapse">
              <thead>
                <tr
                  className="border-b text-[10px] font-bold uppercase tracking-wider whitespace-nowrap"
                  style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
                >
                  <th className="py-2.5 px-2 text-left w-[8%]">Code</th>
                  <th className="py-2.5 px-2 text-left w-[20%]">Company</th>
                  <th className="py-2.5 px-2 text-left w-[19%]">Owner Email</th>
                  <th className="py-2.5 px-2 text-left w-[9%]">City</th>
                  <th className="py-2.5 px-2 text-center w-[8%]">License</th>
                  <th className="py-2.5 px-2 text-center w-[7%]">J / T</th>
                  <th className="py-2.5 px-2 text-center w-[10%]">Status</th>
                  <th className="py-2.5 px-2 text-right w-[19%]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
                      No companies match the current filter.
                    </td>
                  </tr>
                ) : rows.map((r: any) => (
                  <tr key={r.id} className="hover:bg-black/[0.02] transition align-middle">
                    <td className="py-2 px-2 text-left">
                      <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-700 inline-block truncate max-w-full">
                        {r.company_code || '—'}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-left">
                      <button
                        type="button"
                        onClick={() => setSelectedCompanyId(r.id)}
                        className="flex items-center gap-1.5 text-left group w-full min-w-0"
                        title={`${r.name}${r.industry ? ` · ${r.industry}` : ''}${r.gst_number ? ` · GST: ${r.gst_number}` : ''}`}
                      >
                        <CompanyLogo name={r.name} logoUrl={r.logo_url} color={r.brand_color} size={22} />
                        <span className="font-bold text-[12px] group-hover:underline truncate flex-1">{r.name}</span>
                        {r.is_suspended && <span className="text-[8.5px] font-bold px-1 rounded bg-rose-500/10 text-rose-600 shrink-0">S</span>}
                      </button>
                    </td>
                    <td className="py-2 px-2 text-left font-mono-num text-[11px] truncate" style={{ color: 'var(--hs-muted)' }} title={r.owner_email || r.owner_name || ''}>
                      {r.owner_email || r.owner_name || '—'}
                    </td>
                    <td className="py-2 px-2 text-left text-[11px] font-semibold truncate" style={{ color: 'var(--hs-ink)' }} title={`${r.city || ''}${r.industry ? ` · ${r.industry}` : ''}`}>
                      {r.city || '—'}
                    </td>
                    <td className="py-2 px-2 text-center truncate">
                      {r.active_license_tier ? (
                        <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 inline-block truncate max-w-full">
                          {r.active_license_tier.replace('company_', '').slice(0, 6).toUpperCase()}
                        </span>
                      ) : (
                        <span className="text-[10px] opacity-50">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-center font-mono-num text-[11px] whitespace-nowrap">
                      <strong>{r.jobs_count}</strong>/{r.members_count ?? 0}
                    </td>
                    <td className="py-2 px-2 text-center whitespace-nowrap">
                      <Badge tone={statusTone(r.verification_status)} dot>{formatLabel(r.verification_status).slice(0, 8)}</Badge>
                    </td>
                    <td className="py-2 px-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1 flex-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedCompanyId(r.id)}
                          className="p-1 rounded-md border hover:bg-black/5"
                          style={{ borderColor: 'var(--hs-border)' }}
                          title="View Details & Credentials"
                        >
                          <Eye className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={!isMaster}
                          onClick={() => requireMasterConfirm(`Manage Login Credentials for ${r.name} (${r.company_code || ''})`, () => setCredsCompanyId(r.id))}
                          className="p-1 rounded-md border hover:bg-amber-500/10 disabled:opacity-35"
                          style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-saffron)' }}
                          title={isMaster ? 'Login Credentials' : 'MASTER only'}
                        >
                          <KeyRound className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={!isMaster}
                          onClick={() => requireMasterConfirm(`Verify ${r.name} (${r.company_code || ''})`, () => verifyMut.mutate({ id: r.id, decision: 'verified' }))}
                          className="p-1 rounded-md text-white disabled:opacity-35 hover:opacity-90"
                          style={{ backgroundColor: 'var(--hs-jade)' }}
                          title={isMaster ? 'Verify' : 'MASTER only'}
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={!isMaster}
                          onClick={() => requireMasterConfirm(`Reject ${r.name} (${r.company_code || ''})`, () => verifyMut.mutate({ id: r.id, decision: 'rejected' }))}
                          className="p-1 rounded-md text-white disabled:opacity-35 hover:opacity-90"
                          style={{ backgroundColor: 'var(--hs-rose)' }}
                          title={isMaster ? 'Reject' : 'MASTER only'}
                        >
                          <X className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={!isMaster}
                          onClick={() => requireMasterConfirm(`Revoke Verification & Licenses for ${r.name} (${r.company_code || ''})`, () => revokeCompanyMut.mutate(r.id))}
                          className="p-1 rounded-md border hover:bg-amber-500/10 disabled:opacity-35"
                          style={{ borderColor: 'var(--hs-border)', color: '#d97706' }}
                          title={isMaster ? 'Revoke' : 'MASTER only'}
                        >
                          <ShieldOff className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={!isMaster}
                          onClick={() => requireMasterConfirm(`DELETE ${r.name} (${r.company_code || ''}) — revokes all licenses & sessions`, () => deleteCompanyMut.mutate(r.id))}
                          className="p-1 rounded-md border hover:bg-rose-500/10 disabled:opacity-35 text-rose-600"
                          style={{ borderColor: 'var(--hs-border)' }}
                          title={isMaster ? 'Delete' : 'MASTER only'}
                        >
                          <Trash2 className="w-3 h-3" />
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

      {tab === 'candidates' && (
        <Card className="p-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-5 relative">
              <span className="block text-[11px] font-semibold mb-1.5" style={{ color: 'var(--hs-muted)' }}>Search Candidates</span>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5" style={{ color: 'var(--hs-muted)' }} />
                <input
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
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
                onChange={(e) => setExpFilter(e.target.value)}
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
                onChange={(e) => setTechFilter(e.target.value)}
                options={[
                  { value: '', label: `All Tech Stacks (${techOptions.length})` },
                  ...techOptions.map((sk) => ({ value: sk, label: sk })),
                ]}
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 mt-3 pt-3 border-t text-xs" style={{ borderColor: 'var(--hs-border)' }}>
            <span style={{ color: 'var(--hs-muted)' }}>
              Showing <strong style={{ color: 'var(--hs-ink)' }}>{rows.length}</strong> of {allRows.length} candidates
            </span>
            {hasFilters && (
              <button onClick={clearFilters} className="inline-flex items-center gap-1 font-semibold hover:underline" style={{ color: 'var(--hs-saffron)' }}>
                <RotateCcw className="w-3.5 h-3.5" /> Clear Filters
              </button>
            )}
          </div>
        </Card>
      )}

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

      {tab === 'candidates' && (
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs border-b" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)' }}>
              <th className="p-4">Name</th><th className="p-4">Tech Stack</th><th className="p-4">City / Exp</th><th className="p-4">Completion</th><th className="p-4">Status</th><th className="p-4">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
                  No records match the current filters.
                </td>
              </tr>
            ) : rows.map((r: any) => (
              <tr key={r.id} className="border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                <td className="p-4">
                  <div className="font-bold">{r.full_name}</div>
                  <div className="text-xs opacity-60">{r.email}</div>
                  {r.headline && <div className="text-[11px] opacity-55 truncate max-w-[240px]">{r.headline}</div>}
                </td>
                <td className="p-4">
                  <div className="flex flex-wrap gap-1 max-w-[240px]">
                    {(r.skills || []).slice(0, 4).map((sk: string) => (
                      <button key={sk} type="button" onClick={() => setTechFilter(sk)} className="text-left">
                        <Badge tone={techFilter === sk ? 'saffron' : 'indigo'}>{sk}</Badge>
                      </button>
                    ))}
                    {(r.skills || []).length > 4 && <Badge tone="neutral">+{r.skills.length - 4}</Badge>}
                    {(r.skills || []).length === 0 && <span className="text-xs opacity-50">—</span>}
                  </div>
                </td>
                <td className="p-4 text-xs">{r.city || '—'} · <strong>{r.total_experience_years} yrs</strong></td>
                <td className="p-4 font-mono-num">{r.completion_percentage}%</td>
                <td className="p-4"><Badge tone={r.is_suspended ? 'rose' : 'jade'}>{r.is_suspended ? 'Suspended' : 'Active'}</Badge></td>
                <td className="p-4"><Button size="sm" variant={r.is_suspended ? 'jade' : 'danger'} onClick={() => suspendMut.mutate({ user_id: r.user_id, suspended: !r.is_suspended })}>{r.is_suspended ? 'Reactivate' : 'Suspend'}</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      )}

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
            <Input label="Logo URL (optional)" placeholder="https://.../logo.png" value={ob.logo_url} onChange={(e) => setOb({ ...ob, logo_url: e.target.value })} />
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

      <AdminCompanyDetailModal companyId={selectedCompanyId} onClose={() => setSelectedCompanyId(null)} />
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

  if (section === 'taxonomy') {
    return (
      <div className="space-y-6">
        <PageHeader title="Categories, Skills & Locations Taxonomy" />
        <Card className="flex gap-3 max-w-md"><Input placeholder="New skill name..." value={skillName} onChange={(e) => setSkillName(e.target.value)} /><Button variant="saffron" onClick={async () => { if (!skillName) return; await api.post('/admin/taxonomy/skills', { name: skillName }); setSkillName(''); toast('Skill added', 'success'); qc.invalidateQueries({ queryKey: ['adm-taxonomy'] }); }}>Add Skill</Button></Card>
        <div className="grid md:grid-cols-3 gap-4">
          <Card><h3 className="font-bold text-sm mb-2">Categories</h3><div className="flex flex-wrap gap-1.5">{(d?.categories || []).map((c: any) => <Badge key={c.id} tone="indigo">{c.name}</Badge>)}</div></Card>
          <Card><h3 className="font-bold text-sm mb-2">Skills</h3><div className="flex flex-wrap gap-1.5">{(d?.skills || []).map((s: any) => <Badge key={s.id} tone="saffron">{s.name}</Badge>)}</div></Card>
          <Card><h3 className="font-bold text-sm mb-2">Locations</h3><div className="flex flex-wrap gap-1.5">{(d?.locations || []).map((l: any) => <Badge key={l.id} tone="jade">{l.city}</Badge>)}</div></Card>
        </div>
      </div>
    );
  }

  if (section === 'integrations') {
    return (
      <div className="space-y-6">
        <PageHeader title="External Integrations" subtitle="Real credential detection for OAuth, payments, video conferencing, email, and WhatsApp." />
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {(d || []).map((i: any) => (
            <Card key={i.id} className="space-y-2">
              <div className="flex justify-between"><strong>{i.name}</strong><Badge tone={i.credentials_status === 'configured' ? 'jade' : 'saffron'}>{i.credentials_status.replace(/_/g, ' ')}</Badge></div>
              <div className="text-[11px] font-mono-num" style={{ color: 'var(--hs-muted)' }}>Env: {(i.required_env_vars || []).join(', ')}</div>
            </Card>
          ))}
        </div>
      </div>
    );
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
