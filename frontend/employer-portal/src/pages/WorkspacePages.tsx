import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Building2, CalendarClock, Camera, CheckCircle2, CreditCard, GitFork, ImagePlus, KeyRound,
  LayoutGrid, List, Mail, MapPin, Pencil, Plus, Search, ShieldCheck, Sparkles,
  Trash2, Upload, UserPlus, Users,
} from 'lucide-react';
import {
  api, Badge, Button, Card, CompanyLogo, Input, Modal, PageHeader, ProgressBar, RadialGauge, Select, Textarea, formatLabel, formatSalary, statusTone, useAuth, useToast,
} from '@hiresphere/shared-ui';
import { DepartmentsManager } from '../components/DepartmentsManager';
import { CandidateDetailDrawer } from '../components/CandidateDetailDrawer';
import { CreateLicensedMemberModal } from '../components/CreateLicensedMemberModal';
import { CompanyOrgStructureTab } from '../components/CompanyOrgStructureTab';

export const CompanyProfilePage: React.FC = () => {
  const { toast } = useToast();
  const { refreshUser } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['emp-comp'], queryFn: () => api.get('/employers/company') });
  const teamQ = useQuery({ queryKey: ['emp-team'], queryFn: () => api.get('/employers/team') });
  const c = q.data?.data;
  const teamMembers: any[] = teamQ.data?.data?.members || [];
  const activeEmployeesCount = teamMembers.filter((m) => m.is_active !== false).length;
  const roleStrength = [
    { code: 'L1', label: 'Executive / Admin', count: teamMembers.filter((m) => ['employer_owner', 'employer_admin'].includes(m.role_code)).length, color: 'var(--hs-saffron)' },
    { code: 'L2', label: 'HR Leadership', count: teamMembers.filter((m) => m.role_code === 'hr_manager').length, color: 'var(--hs-jade)' },
    { code: 'L3', label: 'Hiring Managers', count: teamMembers.filter((m) => m.role_code === 'hiring_manager').length, color: 'var(--hs-orchid)' },
    { code: 'L4', label: 'Recruiters', count: teamMembers.filter((m) => m.role_code === 'recruiter').length, color: '#2563EB' },
    { code: 'L5', label: 'Interview Panel', count: teamMembers.filter((m) => m.role_code === 'interviewer').length, color: 'var(--hs-ink)' },
    { code: 'CR', label: 'Custom Roles', count: teamMembers.filter((m) => !['employer_owner', 'employer_admin', 'hr_manager', 'hiring_manager', 'recruiter', 'interviewer'].includes(m.role_code)).length, color: '#D97706' },
  ];

  const [tab, setTab] = useState<'overview' | 'owner' | 'employees' | 'org' | 'culture' | 'legal' | 'locations'>('overview');
  const [empSearch, setEmpSearch] = useState('');
  const [empRoleFilter, setEmpRoleFilter] = useState('');
  const [empDeptFilter, setEmpDeptFilter] = useState('');
  const [form, setForm] = useState<any>({});
  const [benefitInput, setBenefitInput] = useState('');
  const [benefits, setBenefits] = useState<string[]>([]);
  const [social, setSocial] = useState<Record<string, string>>({});
  const [branchForm, setBranchForm] = useState({ name: '', city: '', address: '', is_headquarters: false });
  const [deptForm, setDeptForm] = useState({ name: '', description: '' });
  const [docType, setDocType] = useState('gst');
  const [docFile, setDocFile] = useState<File | null>(null);

  useEffect(() => {
    if (!c) return;
    setForm({
      name: c.name || '',
      industry: c.industry || '',
      company_size: c.company_size || '51-200',
      founded_year: c.founded_year ?? '',
      email: c.email || '',
      phone: c.phone || '',
      tagline: c.tagline || '',
      description: c.description || '',
      culture: c.culture || '',
      city: c.city || '',
      address: c.address || '',
      website: c.website || '',
      logo_url: c.logo_url || '',
      brand_color: c.brand_color || '#0D9488',
      gst_number: c.gst_number || '',
      cin_number: c.cin_number || '',
    });
    setBenefits(c.benefits || []);
    setSocial(c.social_links || {});
  }, [c]);

  const mandatoryFields = [
    { key: 'name', label: 'Company Name' },
    { key: 'email', label: 'Official Email' },
    { key: 'phone', label: 'Phone Number' },
    { key: 'city', label: 'City / HQ' },
    { key: 'industry', label: 'Industry' },
    { key: 'company_size', label: 'Company Size' },
  ];
  const filledMandatory = mandatoryFields.filter((f) => String(form[f.key] || '').trim().length > 0);
  const completionPct = Math.round((filledMandatory.length / mandatoryFields.length) * 100);
  const missingMandatory = mandatoryFields.filter((f) => !String(form[f.key] || '').trim());

  const saveMut = useMutation({
    mutationFn: () => {
      if (!String(form.name || '').trim()) throw new Error('Company Name is mandatory.');
      if (!String(form.city || '').trim()) throw new Error('City / HQ is mandatory.');
      if (!String(form.email || '').trim()) throw new Error('Official Email is mandatory.');
      return api.put('/employers/company', {
        ...form,
        founded_year: form.founded_year ? Number(form.founded_year) : null,
        benefits,
        social_links: social,
      });
    },
    onSuccess: async () => {
      toast('Company profile & branding updated!', 'success');
      localStorage.setItem('hs_company_profile_changed', String(Date.now()));
      qc.invalidateQueries({ queryKey: ['emp-comp'] });
      qc.invalidateQueries({ queryKey: ['emp-dash'] });
      await refreshUser();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const logoMut = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return api.post('/employers/company/logo', fd);
    },
    onSuccess: async () => {
      toast('Company logo uploaded & applied across ATS!', 'success');
      localStorage.setItem('hs_company_profile_changed', String(Date.now()));
      qc.invalidateQueries({ queryKey: ['emp-comp'] });
      qc.invalidateQueries({ queryKey: ['emp-dash'] });
      await refreshUser();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const coverMut = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return api.post('/employers/company/cover', fd);
    },
    onSuccess: (r) => {
      toast(r.message || 'Background image updated!', 'success');
      localStorage.setItem('hs_company_profile_changed', String(Date.now()));
      qc.invalidateQueries({ queryKey: ['emp-comp'] });
      qc.invalidateQueries({ queryKey: ['emp-dash'] });
    },
    onError: (e: any) => toast(e.message || 'Background upload failed', 'error'),
  });

  const removeCoverMut = useMutation({
    mutationFn: () => api.del('/employers/company/cover'),
    onSuccess: () => {
      toast('Background image removed', 'info');
      localStorage.setItem('hs_company_profile_changed', String(Date.now()));
      qc.invalidateQueries({ queryKey: ['emp-comp'] });
      qc.invalidateQueries({ queryKey: ['emp-dash'] });
    },
  });

  const verifyMut = useMutation({
    mutationFn: () => api.post('/employers/company/submit-verification'),
    onSuccess: (r) => { toast(r.message, 'success'); qc.invalidateQueries({ queryKey: ['emp-comp'] }); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const docMut = useMutation({
    mutationFn: async () => {
      if (!docFile) throw new Error('Choose a document file first.');
      const fd = new FormData();
      fd.append('doc_type', docType);
      fd.append('file', docFile);
      return api.post('/employers/company/documents', fd);
    },
    onSuccess: () => { toast('Verification document uploaded!', 'success'); setDocFile(null); qc.invalidateQueries({ queryKey: ['emp-comp'] }); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const branchMut = useMutation({
    mutationFn: () => api.post('/employers/company/branches', branchForm),
    onSuccess: () => { toast('Branch added!', 'success'); setBranchForm({ name: '', city: '', address: '', is_headquarters: false }); qc.invalidateQueries({ queryKey: ['emp-comp'] }); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const deptMut = useMutation({
    mutationFn: () => api.post('/employers/company/departments', deptForm),
    onSuccess: () => { toast('Department added!', 'success'); setDeptForm({ name: '', description: '' }); qc.invalidateQueries({ queryKey: ['emp-comp'] }); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  if (!c) return null;
  const owner = c.owner;

  return (
    <div className="space-y-5 w-full">
      {/* Branded Company Identity Header + Custom Cover Photo + Fixed Overlapping Logo */}
      <section
        className="rounded-2xl border overflow-hidden"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
      >
        <div
          className="h-36 sm:h-44 w-full relative z-0 overflow-hidden"
          style={
            c.cover_url
              ? undefined
              : {
                  background: `radial-gradient(circle at 82% 20%, rgba(255,255,255,0.16), transparent 45%), linear-gradient(125deg, ${form.brand_color || '#0D9488'} 0%, #0F172A 82%)`,
                }
          }
        >
          {c.cover_url ? (
            <>
              <img src={c.cover_url} alt={`${c.name} cover`} className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/15 to-transparent" />
            </>
          ) : (
            <div
              className="absolute inset-0 opacity-15"
              style={{ backgroundImage: 'radial-gradient(circle at 24px 24px, #ffffff 1.2px, transparent 0)', backgroundSize: '28px 28px' }}
            />
          )}

          {/* Top bar floating over cover: Code + Status + Upload/Remove Cover */}
          <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              {c.company_code && (
                <span className="font-mono-num text-[11px] font-bold px-2.5 py-1 rounded-lg bg-black/40 text-white border border-white/25 backdrop-blur-md">
                  CODE: {c.company_code}
                </span>
              )}
              <Badge tone={statusTone(c.verification_status)} dot>{formatLabel(c.verification_status)}</Badge>
            </div>

            <div className="flex items-center gap-2">
              <label
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-black/40 hover:bg-black/60 text-white border border-white/25 backdrop-blur-md cursor-pointer transition"
                title="Upload background cover photo (PNG, JPG, WEBP)"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{coverMut.isPending ? 'Uploading...' : c.cover_url ? 'Change Cover' : 'Upload Cover'}</span>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) coverMut.mutate(f);
                    e.target.value = '';
                  }}
                />
              </label>
              {c.cover_url && (
                <button
                  type="button"
                  onClick={() => removeCoverMut.mutate()}
                  disabled={removeCoverMut.isPending}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-black/40 hover:bg-rose-600/85 text-white border border-white/25 backdrop-blur-md transition"
                  title="Remove background cover"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Identity Row — Logo sits cleanly ABOVE banner with z-20 (never clipped!) */}
        <div className="px-5 sm:px-6 pb-5 pt-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-20">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
            <div className="relative shrink-0 w-[88px] h-[88px] -mt-14 sm:-mt-16 z-20">
              <div
                className="w-full h-full rounded-2xl border-4 bg-white shadow-lg overflow-hidden flex items-center justify-center"
                style={{ borderColor: 'var(--hs-surface-solid)' }}
              >
                <CompanyLogo name={c.name} logoUrl={c.logo_url} color={form.brand_color || '#0D9488'} size={78} />
              </div>
              <label
                className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full border-2 flex items-center justify-center cursor-pointer hs-btn-accent shadow-md"
                style={{ borderColor: 'var(--hs-surface-solid)' }}
                title="Upload company logo"
              >
                <Camera className="w-3.5 h-3.5" />
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) logoMut.mutate(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <div className="min-w-0 space-y-1">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate" style={{ color: 'var(--hs-ink)' }}>
                {c.name}
              </h1>
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-medium" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}>
                  <MapPin className="w-3 h-3" style={{ color: 'var(--hs-saffron)' }} /> {form.city || 'Location unset'}
                </span>
                {form.industry && (
                  <span className="px-2 py-0.5 rounded-md border font-medium" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}>
                    {form.industry}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-bold" style={{ backgroundColor: 'var(--hs-jade-soft)', borderColor: 'var(--hs-border)', color: 'var(--hs-jade)' }}>
                  <Users className="w-3 h-3" />
                  <span className="font-mono-num">{c.members_count ?? teamMembers.length}</span> employees ({activeEmployeesCount} active)
                </span>
                {owner?.full_name && (
                  <span className="px-2 py-0.5 rounded-md border font-medium" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                    Owner: <strong style={{ color: 'var(--hs-ink)' }}>{owner.full_name}</strong>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap shrink-0">
            <div className="flex items-center gap-2.5 pr-1">
              <RadialGauge value={completionPct} size={46} stroke={5} color={completionPct === 100 ? 'var(--hs-jade)' : 'var(--hs-saffron)'} />
              <div className="leading-tight">
                <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Mandatory</div>
                <div className="text-sm font-extrabold font-mono-num" style={{ color: 'var(--hs-ink)' }}>{filledMandatory.length}/{mandatoryFields.length} Done</div>
              </div>
            </div>
            {c.verification_status !== 'verified' && (
              <Button size="sm" variant="jade" onClick={() => verifyMut.mutate()}><ShieldCheck className="w-3.5 h-3.5" /> Verify</Button>
            )}
            <Button size="sm" variant="saffron" loading={saveMut.isPending} onClick={() => saveMut.mutate()}>Save Profile</Button>
          </div>
        </div>

        {/* Multi-Tab Navigation */}
        <div className="px-5 border-t flex items-center gap-1 overflow-x-auto no-scrollbar" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
          {([
            ['overview', 'Overview & Mandatory *'],
            ['owner', 'Owner & Leadership'],
            ['employees', `Employees (${teamMembers.length})`],
            ['org', 'Roles · Channels · Levels'],
            ['culture', 'Culture & Benefits'],
            ['legal', `Legal & Verification (${(c.documents || []).length})`],
            ['locations', `Branches & Depts (${(c.branches || []).length + (c.departments || []).length})`],
          ] as [typeof tab, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className="px-3.5 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition"
              style={{
                borderColor: tab === id ? 'var(--hs-saffron)' : 'transparent',
                color: tab === id ? 'var(--hs-ink)' : 'var(--hs-muted)',
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* TAB 1: OVERVIEW & MANDATORY FIELDS */}
      {tab === 'overview' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <Card className="lg:col-span-8 p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-3 flex-wrap pb-3 border-b" style={{ borderColor: 'var(--hs-border)' }}>
              <div>
                <h2 className="font-bold text-base">Core Company Details</h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Fields marked with <strong className="text-rose-600">*</strong> are mandatory for verification &amp; publishing.</p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold px-3 py-1.5 rounded-lg border" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <span>Brand Color</span>
                <input type="color" value={form.brand_color || '#0D9488'} onChange={(e) => setForm({ ...form, brand_color: e.target.value })} className="w-6 h-5 rounded border-0 cursor-pointer bg-transparent" />
              </label>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <Input label="Company Name *" required value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <Input label="Official Company Email *" required type="email" placeholder="hr@company.in" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <Input label="Phone Number *" required placeholder="+91 98765 43210" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <Input label="City / Headquarters *" required value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              <Input label="Industry *" required placeholder="e.g. SaaS & Enterprise AI" value={form.industry || ''} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
              <Select label="Company Size *" value={form.company_size || '51-200'} onChange={(e) => setForm({ ...form, company_size: e.target.value })} options={[
                { value: '1-10', label: '1–10 employees' },
                { value: '11-50', label: '11–50 employees' },
                { value: '51-200', label: '51–200 employees' },
                { value: '201-500', label: '201–500 employees' },
                { value: '501-1000', label: '501–1,000 employees' },
                { value: '1000+', label: '1,000+ employees' },
              ]} />
              <Input label="Founded Year" type="number" placeholder="2019" value={form.founded_year ?? ''} onChange={(e) => setForm({ ...form, founded_year: e.target.value })} />
              <Input label="Website" placeholder="https://company.in" value={form.website || ''} onChange={(e) => setForm({ ...form, website: e.target.value })} />
              <Input label="Tagline" placeholder="Short elevator pitch..." value={form.tagline || ''} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
              <Input label="Logo URL (optional)" placeholder="https://.../logo.png" value={form.logo_url || ''} onChange={(e) => setForm({ ...form, logo_url: e.target.value })} />
            </div>
            <Input label="Registered Street Address" placeholder="Building, floor, street, postal code" value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <Textarea label="About Company" rows={4} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <div className="flex justify-end">
              <Button variant="saffron" loading={saveMut.isPending} onClick={() => saveMut.mutate()}>Save Company Details</Button>
            </div>
          </Card>

          <aside className="lg:col-span-4 space-y-4">
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">Mandatory Field Checklist</h3>
                <Badge tone={missingMandatory.length === 0 ? 'jade' : 'saffron'}>{filledMandatory.length}/{mandatoryFields.length}</Badge>
              </div>
              <div className="space-y-1.5 text-xs">
                {mandatoryFields.map((f) => {
                  const okField = String(form[f.key] || '').trim().length > 0;
                  return (
                    <div key={f.key} className="flex items-center justify-between py-1 border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                      <span className="font-medium">{f.label}</span>
                      <Badge tone={okField ? 'jade' : 'rose'}>{okField ? 'Done' : 'Required'}</Badge>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">Employee Strength</h3>
                <Badge tone="jade">{activeEmployeesCount} active / {c.members_count ?? teamMembers.length} total</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-center">
                <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="text-xl font-extrabold font-mono-num">{c.members_count ?? teamMembers.length}</div>
                  <div className="text-[10.5px] font-semibold" style={{ color: 'var(--hs-muted)' }}>Total Strength</div>
                </div>
                <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="text-xl font-extrabold font-mono-num">{c.jobs_count ?? 0}</div>
                  <div className="text-[10.5px] font-semibold" style={{ color: 'var(--hs-muted)' }}>Job Postings</div>
                </div>
              </div>
              <div className="space-y-1.5 pt-2 border-t text-xs" style={{ borderColor: 'var(--hs-border)' }}>
                {roleStrength.map((rs) => (
                  <div key={rs.code} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--hs-surface-alt)', color: rs.color }}>{rs.code}</span>
                      <span style={{ color: 'var(--hs-muted)' }}>{rs.label}</span>
                    </span>
                    <span className="font-mono-num font-bold" style={{ color: 'var(--hs-ink)' }}>{rs.count}</span>
                  </div>
                ))}
              </div>
            </Card>
          </aside>
        </div>
      )}

      {/* TAB 2: OWNER & LEADERSHIP */}
      {tab === 'owner' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-7 p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-base">Primary Company Owner</h2>
              <Badge tone="saffron">L1 · {formatLabel(owner?.role_code || 'employer_owner')}</Badge>
            </div>
            {owner ? (
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-2xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-xl font-extrabold text-white shrink-0" style={{ backgroundColor: form.brand_color || '#0D9488' }}>
                  {(owner.full_name || 'O').slice(0, 2).toUpperCase()}
                </div>
                <div className="space-y-1 min-w-0 flex-1 text-xs">
                  <div className="text-lg font-extrabold flex items-center gap-2 flex-wrap" style={{ color: 'var(--hs-ink)' }}>
                    {owner.full_name}
                    {owner.is_verified && <Badge tone="jade" dot>Email Verified</Badge>}
                  </div>
                  <div className="font-semibold" style={{ color: 'var(--hs-saffron)' }}>{owner.title || 'Company Owner'}</div>
                  <div style={{ color: 'var(--hs-muted)' }}>Email: <strong style={{ color: 'var(--hs-ink)' }}>{owner.email}</strong></div>
                  <div style={{ color: 'var(--hs-muted)' }}>Mobile: <strong style={{ color: 'var(--hs-ink)' }}>{owner.mobile || 'Not provided'}</strong></div>
                </div>
              </div>
            ) : (
              <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>No owner record linked yet.</p>
            )}
          </Card>

          <Card className="lg:col-span-5 p-6 space-y-4">
            <h3 className="font-bold text-base">Employee Strength &amp; Snapshot</h3>
            <div className="space-y-2 text-xs">
              {[
                ['Company Code', c.company_code || '—'],
                ['Company Size Band', form.company_size || '—'],
                ['Active Employees', String(activeEmployeesCount)],
                ['Total Employee Strength', String(c.members_count ?? teamMembers.length)],
                ['Total Job Postings', String(c.jobs_count ?? 0)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between py-1.5 border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                  <span style={{ color: 'var(--hs-muted)' }}>{k}</span>
                  <strong className="font-mono-num">{v}</strong>
                </div>
              ))}
            </div>
            <div className="pt-2 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Strength by Level</div>
              {roleStrength.map((rs) => {
                const denom = Math.max(1, teamMembers.length);
                const pct = Math.round((rs.count / denom) * 100);
                return (
                  <div key={rs.code} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{rs.code} · {rs.label}</span>
                      <span className="font-mono-num font-bold">{rs.count}</span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                      <div className="h-full rounded-full" style={{ width: `${rs.count > 0 ? Math.max(8, pct) : 0}%`, backgroundColor: rs.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: CULTURE & BENEFITS */}
      {tab === 'culture' && (
        <Card className="p-6 space-y-5">
          <Textarea label="Company Culture & Values" rows={4} placeholder="How your team works, engineering principles, learning culture..." value={form.culture || ''} onChange={(e) => setForm({ ...form, culture: e.target.value })} />
          <div className="space-y-2">
            <div className="text-xs font-bold">Employee Benefits &amp; Perks</div>
            <div className="flex gap-2 max-w-md">
              <Input placeholder="e.g. Health Insurance, Remote Stipend" value={benefitInput} onChange={(e) => setBenefitInput(e.target.value)} />
              <Button size="sm" variant="outline" onClick={() => {
                const v = benefitInput.trim();
                if (v && !benefits.includes(v)) { setBenefits([...benefits, v]); setBenefitInput(''); }
              }}>
                <Plus className="w-4 h-4" /> Add
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {benefits.map((b) => (
                <span key={b} className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  {b}
                  <button type="button" onClick={() => setBenefits(benefits.filter((x) => x !== b))} className="text-rose-500 font-bold">×</button>
                </span>
              ))}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
            {['linkedin', 'twitter', 'github', 'instagram', 'youtube'].map((net) => (
              <Input key={net} label={`${net[0].toUpperCase()}${net.slice(1)} URL`} placeholder={`https://${net}.com/...`} value={social[net] || ''} onChange={(e) => setSocial({ ...social, [net]: e.target.value })} />
            ))}
          </div>
          <div className="flex justify-end">
            <Button variant="saffron" loading={saveMut.isPending} onClick={() => saveMut.mutate()}>Save Culture &amp; Links</Button>
          </div>
        </Card>
      )}

      {/* TAB 4: LEGAL & VERIFICATION */}
      {tab === 'legal' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <Card className="lg:col-span-7 p-6 space-y-5">
            <h2 className="font-bold text-base">Registration &amp; Tax Identifiers</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <Input label="GST Number" placeholder="22AAAAA0000A1Z5" value={form.gst_number || ''} onChange={(e) => setForm({ ...form, gst_number: e.target.value })} />
              <Input label="CIN Number" placeholder="U72900KA2020PTC123456" value={form.cin_number || ''} onChange={(e) => setForm({ ...form, cin_number: e.target.value })} />
            </div>
            <div className="flex justify-end">
              <Button variant="saffron" size="sm" loading={saveMut.isPending} onClick={() => saveMut.mutate()}>Save Legal IDs</Button>
            </div>

            <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--hs-border)' }}>
              <h3 className="font-bold text-sm">Upload Verification Document</h3>
              <div className="grid sm:grid-cols-3 gap-2.5 items-end">
                <Select label="Document Type" value={docType} onChange={(e) => setDocType(e.target.value)} options={[
                  { value: 'gst', label: 'GST Certificate' },
                  { value: 'cin', label: 'CIN / Incorporation' },
                  { value: 'pan', label: 'Company PAN' },
                  { value: 'other', label: 'Other Proof' },
                ]} />
                <input type="file" onChange={(e) => setDocFile(e.target.files?.[0] || null)} className="text-xs pb-2" />
                <Button size="sm" variant="jade" loading={docMut.isPending} onClick={() => docMut.mutate()}>
                  <Upload className="w-3.5 h-3.5" /> Upload Doc
                </Button>
              </div>
              {(c.documents || []).length > 0 && (
                <div className="divide-y rounded-xl border overflow-hidden" style={{ borderColor: 'var(--hs-border)' }}>
                  {c.documents.map((d: any) => (
                    <div key={d.id} className="px-3.5 py-2.5 text-xs flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
                      <span className="font-semibold">{d.filename} <span className="uppercase opacity-60">({d.doc_type})</span></span>
                      <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>

          <Card className="lg:col-span-5 p-6 space-y-3">
            <h3 className="font-bold text-sm">Verification History</h3>
            {(c.verification_history || []).length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>No verification events recorded yet.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {c.verification_history.map((h: any, i: number) => (
                  <div key={i} className="p-3 rounded-xl border space-y-0.5" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                    <div className="font-bold">{formatLabel(h.previous_status || 'new')} → {formatLabel(h.new_status)}</div>
                    <div style={{ color: 'var(--hs-muted)' }}>{h.reason}</div>
                    <div className="font-mono-num text-[10px]" style={{ color: 'var(--hs-muted)' }}>{new Date(h.at).toLocaleString('en-IN')}</div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 5: BRANCHES & DEPARTMENTS */}
      {tab === 'locations' && (
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Office Branches ({(c.branches || []).length})</h3>
            </div>
            <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
              {(c.branches || []).map((b: any) => (
                <div key={b.id} className="py-2.5 text-xs flex items-center justify-between gap-2" style={{ borderColor: 'var(--hs-border)' }}>
                  <div>
                    <div className="font-bold">{b.name} {b.is_headquarters && <Badge tone="saffron">HQ</Badge>}</div>
                    <div style={{ color: 'var(--hs-muted)' }}>{b.city}{b.address ? ` · ${b.address}` : ''}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--hs-border)' }}>
              <div className="text-xs font-bold">Add Branch Office</div>
              <div className="grid sm:grid-cols-2 gap-2">
                <Input placeholder="Branch Name *" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} />
                <Input placeholder="City *" value={branchForm.city} onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })} />
              </div>
              <Input placeholder="Street Address (optional)" value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })} />
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input type="checkbox" checked={branchForm.is_headquarters} onChange={(e) => setBranchForm({ ...branchForm, is_headquarters: e.target.checked })} />
                  Mark as Headquarters
                </label>
                <Button size="sm" variant="saffron" loading={branchMut.isPending} onClick={() => branchForm.name && branchForm.city && branchMut.mutate()}>
                  <Plus className="w-3.5 h-3.5" /> Add Branch
                </Button>
              </div>
            </div>
          </Card>

          <Card className="p-5 space-y-4">
            <h3 className="font-bold text-base">Departments ({(c.departments || []).length})</h3>
            <div className="flex flex-wrap gap-2">
              {(c.departments || []).map((d: any) => (
                <div key={d.id} className="px-3 py-2 rounded-xl border text-xs" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="font-bold">{d.name}</div>
                  {d.description && <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{d.description}</div>}
                </div>
              ))}
            </div>
            <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--hs-border)' }}>
              <div className="text-xs font-bold">Add Department</div>
              <Input placeholder="Department Name *" value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} />
              <Input placeholder="Description (optional)" value={deptForm.description} onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })} />
              <Button size="sm" variant="saffron" loading={deptMut.isPending} onClick={() => deptForm.name && deptMut.mutate()}>
                <Plus className="w-3.5 h-3.5" /> Add Department
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* TAB: ROLES, CHANNELS, DEPARTMENTS & LEVELS */}
      {tab === 'org' && (
        <CompanyOrgStructureTab
          members={teamMembers}
          roleLicenses={teamQ.data?.data?.role_licenses}
        />
      )}

      {/* TAB: EMPLOYEES DIRECTORY */}
      {tab === 'employees' && (() => {
        const deptList: { id: string; name: string }[] = teamQ.data?.data?.departments || [];
        const needle = empSearch.trim().toLowerCase();
        const filteredEmps = teamMembers.filter((m) => {
          if (empRoleFilter && m.role_code !== empRoleFilter) return false;
          if (empDeptFilter && (m.department_id || '') !== empDeptFilter) return false;
          if (!needle) return true;
          return (
            (m.full_name || '').toLowerCase().includes(needle) ||
            (m.email || '').toLowerCase().includes(needle) ||
            (m.title || '').toLowerCase().includes(needle) ||
            (m.department_name || '').toLowerCase().includes(needle) ||
            (m.license_key || '').toLowerCase().includes(needle)
          );
        });
        const inactiveCount = teamMembers.length - activeEmployeesCount;
        const roleOptions = Array.from(new Set(teamMembers.map((m) => m.role_code).filter(Boolean)));
        return (
          <div className="space-y-4">
            {/* Compact KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'Total Employees', val: teamMembers.length, color: 'var(--hs-ink)' },
                { label: 'Active', val: activeEmployeesCount, color: '#059669' },
                { label: 'Inactive', val: inactiveCount, color: '#e11d48' },
                { label: 'Departments', val: deptList.length, color: '#2563EB' },
              ].map((k) => (
                <Card key={k.label} className="p-3.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{k.label}</div>
                  <div className="text-2xl font-extrabold font-mono-num mt-0.5" style={{ color: k.color }}>{k.val}</div>
                </Card>
              ))}
            </div>

            {/* Filter Toolbar */}
            <Card className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="grid sm:grid-cols-3 gap-2.5 flex-1">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--hs-muted)' }} />
                  <input
                    value={empSearch}
                    onChange={(e) => setEmpSearch(e.target.value)}
                    placeholder="Search name, email, title, key..."
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border outline-none"
                    style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                  />
                </div>
                <Select
                  value={empRoleFilter}
                  onChange={(e) => setEmpRoleFilter(e.target.value)}
                  options={[
                    { value: '', label: 'All Roles' },
                    ...roleOptions.map((r) => ({ value: r, label: formatLabel(r) })),
                  ]}
                />
                <Select
                  value={empDeptFilter}
                  onChange={(e) => setEmpDeptFilter(e.target.value)}
                  options={[
                    { value: '', label: 'All Departments' },
                    ...deptList.map((d) => ({ value: d.id, label: d.name })),
                  ]}
                />
              </div>
              <Link to="/team" className="shrink-0">
                <Button size="sm" variant="saffron">
                  <UserPlus className="w-3.5 h-3.5" /> Manage in Team Studio →
                </Button>
              </Link>
            </Card>

            {/* Zero-Scroll Single-Line Employees Table */}
            <Card className="p-0 overflow-hidden">
              <table className="w-full table-fixed text-xs border-collapse">
                <thead>
                  <tr className="border-b text-[10px] font-bold uppercase tracking-wider" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                    <th className="py-2.5 px-3 text-left w-[24%]">Employee</th>
                    <th className="py-2.5 px-3 text-left w-[18%]">Designation</th>
                    <th className="py-2.5 px-3 text-left w-[21%]">Email</th>
                    <th className="py-2.5 px-3 text-center w-[12%]">Role</th>
                    <th className="py-2.5 px-3 text-center w-[11%]">Department</th>
                    <th className="py-2.5 px-3 text-center w-[8%]">Status</th>
                    <th className="py-2.5 px-3 text-right w-[6%]">Lic</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                  {filteredEmps.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
                        No employees match the current filter.
                      </td>
                    </tr>
                  ) : filteredEmps.map((m: any) => (
                    <tr key={m.id} className="hover:bg-black/[0.02] transition align-middle">
                      <td className="py-2.5 px-3 text-left">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-extrabold text-white shrink-0" style={{ backgroundColor: form.brand_color || '#0D9488' }}>
                            {(m.full_name || 'E').slice(0, 2).toUpperCase()}
                          </div>
                          <span className="font-bold truncate">{m.full_name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-left truncate font-medium" title={m.title || ''}>{m.title || '—'}</td>
                      <td className="py-2.5 px-3 text-left font-mono-num text-[11px] truncate" style={{ color: 'var(--hs-muted)' }} title={m.email || ''}>{m.email}</td>
                      <td className="py-2.5 px-3 text-center truncate">
                        <Badge tone={m.role_code === 'employer_owner' ? 'saffron' : m.role_code === 'ta_director' ? 'orchid' : 'indigo'}>
                          {formatLabel(m.role_code)}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 text-center truncate text-[11px] font-semibold">
                        {m.department_name || <span style={{ color: 'var(--hs-muted)' }}>—</span>}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <Badge tone={m.is_active !== false ? 'jade' : 'rose'} dot>{m.is_active !== false ? 'Active' : 'Inactive'}</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {m.license_key ? (
                          <span className="font-mono-num text-[10px] font-bold" style={{ color: 'var(--hs-jade)' }} title={m.license_key}>
                            {String(m.license_key).slice(0, 6)}
                          </span>
                        ) : (
                          <span className="text-[10px] opacity-40">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        );
      })()}
    </div>
  );
};

export const CandidateSearchPage: React.FC = () => {
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [selectedCandId, setSelectedCandId] = useState<string | null>(null);
  const resQ = useQuery({
    queryKey: ['cand-search', q, city],
    queryFn: () => api.get(`/ats/candidates/search?${new URLSearchParams({ ...(q ? { q } : {}), ...(city ? { city } : {}) }).toString()}`),
  });
  const candidates: any[] = resQ.data?.data || [];

  return (
    <div className="space-y-5 w-full">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-saffron)' }}>Talent Discovery</div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>Candidate Search</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Privacy-preserving directory — private profiles are never exposed.</p>
        </div>
        <div className="inline-flex rounded-lg p-0.5 border shrink-0" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
          <button type="button" onClick={() => setViewMode('grid')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold" style={viewMode === 'grid' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}>
            <LayoutGrid className="w-3.5 h-3.5" /> Cards
          </button>
          <button type="button" onClick={() => setViewMode('table')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold" style={viewMode === 'table' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}>
            <List className="w-3.5 h-3.5" /> Table
          </button>
        </div>
      </header>

      <Card className="p-3 grid sm:grid-cols-12 gap-2.5 items-center">
        <div className="sm:col-span-6 relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--hs-muted)' }} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search skill, role, or headline..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border outline-none"
            style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
          />
        </div>
        <div className="sm:col-span-4 relative">
          <MapPin className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--hs-muted)' }} />
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Filter by city..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border outline-none"
            style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
          />
        </div>
        <div className="sm:col-span-2 text-right text-xs font-mono-num font-bold pr-1" style={{ color: 'var(--hs-muted)' }}>
          {candidates.length} profile(s)
        </div>
      </Card>

      {viewMode === 'grid' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {candidates.map((c: any) => (
            <Card key={c.id} hover onClick={() => setSelectedCandId(c.id)} className="p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold text-white shrink-0" style={{ background: 'linear-gradient(135deg, var(--hs-saffron), var(--hs-orchid))' }}>
                      {(c.full_name || 'C').slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm truncate" style={{ color: 'var(--hs-ink)' }}>{c.full_name}</h3>
                      <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>{c.city} · {c.total_experience_years} yrs</div>
                    </div>
                  </div>
                  <Badge tone="jade">{c.resume_score}/100</Badge>
                </div>
                <p className="text-xs line-clamp-2" style={{ color: 'var(--hs-muted)' }}>{c.headline || 'Open to relevant opportunities'}</p>
                <div className="flex flex-wrap gap-1">
                  {(c.skills || []).slice(0, 5).map((s: string) => (
                    <span key={s} className="text-[10.5px] font-medium px-2 py-0.5 rounded-md" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-ink)' }}>{s}</span>
                  ))}
                  {(c.skills || []).length > 5 && <span className="text-[10px] font-semibold px-1.5 py-0.5" style={{ color: 'var(--hs-muted)' }}>+{c.skills.length - 5}</span>}
                </div>
              </div>
              <div className="pt-2 border-t flex items-center justify-between text-[11px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                <span>Notice: <strong style={{ color: 'var(--hs-ink)' }}>{c.notice_period_days}d</strong></span>
                <span className="font-bold" style={{ color: 'var(--hs-saffron)' }}>View Full Profile →</span>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b uppercase text-[10.5px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)', backgroundColor: 'var(--hs-surface-alt)' }}>
                  <th className="px-4 py-2.5">Candidate</th>
                  <th className="px-4 py-2.5">Location &amp; Exp</th>
                  <th className="px-4 py-2.5">Top Skills</th>
                  <th className="px-4 py-2.5 text-center">Notice</th>
                  <th className="px-4 py-2.5 text-right">Resume Score</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {candidates.map((c: any) => (
                  <tr key={c.id} onClick={() => setSelectedCandId(c.id)} className="hover:bg-black/[0.03] cursor-pointer">
                    <td className="px-4 py-2.5">
                      <div className="font-bold hover:underline" style={{ color: 'var(--hs-ink)' }}>{c.full_name}</div>
                      <div className="text-[11px] truncate max-w-[260px]" style={{ color: 'var(--hs-muted)' }}>{c.headline}</div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{c.city} · {c.total_experience_years} yrs</td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1">{(c.skills || []).slice(0, 4).map((s: string) => <Badge key={s}>{s}</Badge>)}</div>
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono-num">{c.notice_period_days}d</td>
                    <td className="px-4 py-2.5 text-right"><Badge tone="jade">{c.resume_score}/100</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <CandidateDetailDrawer candidateId={selectedCandId} onClose={() => setSelectedCandId(null)} />
    </div>
  );
};

export const TalentCRMPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const q = useQuery({ queryKey: ['crm-pools'], queryFn: () => api.get('/talent-crm/pools') });
  const [name, setName] = useState('');
  const createMut = useMutation({ mutationFn: () => api.post('/talent-crm/pools', { name, segment: 'Engineering' }), onSuccess: () => { setName(''); toast('Pool created', 'success'); qc.invalidateQueries({ queryKey: ['crm-pools'] }); } });
  return (
    <div className="space-y-6">
      <PageHeader title="Talent CRM Pools" subtitle="Segment passive talent and rediscover strong past finalists." />
      <Card className="flex gap-3 p-4 max-w-md"><Input placeholder="New pool name..." value={name} onChange={(e) => setName(e.target.value)} /><Button variant="saffron" onClick={() => name && createMut.mutate()}><Plus className="w-4 h-4" /> Create</Button></Card>
      <div className="grid md:grid-cols-2 gap-4">
        {(q.data?.data || []).map((p: any) => (
          <Card key={p.id} className="space-y-3">
            <div className="flex justify-between"><h3 className="font-bold">{p.name}</h3><Badge tone="indigo">{p.segment}</Badge></div>
            <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>{p.description}</p>
            {(p.members || []).map((m: any) => (
              <div key={m.id} className="p-2.5 rounded-lg text-xs" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                <div className="flex justify-between font-bold"><span>{m.candidate_name}</span><Badge tone="saffron">{m.engagement_status}</Badge></div>
                <div style={{ color: 'var(--hs-muted)' }}>{m.note}</div>
              </div>
            ))}
          </Card>
        ))}
      </div>
    </div>
  );
};

export const EmployerInterviewsPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const q = useQuery({ queryKey: ['emp-ivs'], queryFn: () => api.get('/interviews') });
  const appsQ = useQuery({ queryKey: ['emp-apps'], queryFn: () => api.get('/applications/employer') });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ application_id: '', title: 'Technical Round', round_type: 'technical', scheduled_at: '2026-12-26T11:00:00Z', mode: 'google_meet' });
  const [fbIv, setFbIv] = useState<any>(null);
  const [fb, setFb] = useState({ technical_score: 4, communication_score: 4, problem_solving_score: 4, recommendation: 'hire', strengths: '' });
  const [aiQs, setAiQs] = useState<string[]>([]);

  const schedMut = useMutation({ mutationFn: () => api.post('/interviews', form), onSuccess: () => { toast('Interview scheduled!', 'success'); setOpen(false); qc.invalidateQueries({ queryKey: ['emp-ivs'] }); } });
  const fbMut = useMutation({ mutationFn: () => api.post(`/interviews/${fbIv.id}/feedback`, fb), onSuccess: () => { toast('Scorecard submitted!', 'success'); setFbIv(null); qc.invalidateQueries({ queryKey: ['emp-ivs'] }); } });

  return (
    <div className="space-y-6">
      <PageHeader title="Interviews & Scorecards" actions={<Button variant="saffron" onClick={() => setOpen(true)}>+ Schedule Interview</Button>} />
      <div className="space-y-3">
        {(q.data?.data || []).map((iv: any) => (
          <Card key={iv.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2"><h3 className="font-bold">{iv.title}</h3><Badge tone={statusTone(iv.status)}>{iv.status}</Badge></div>
              <div className="text-xs mt-1" style={{ color: 'var(--hs-muted)' }}>{iv.candidate_name} · {iv.job_title} · {new Date(iv.scheduled_at).toLocaleString('en-IN')} · {iv.mode}</div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={async () => { const r = await api.post('/ai/interview-questions', { job_title: iv.job_title, round_type: iv.round_type }); setAiQs(r.data.questions); }}><Sparkles className="w-3.5 h-3.5" /> Questions</Button>
              <Button size="sm" variant="primary" onClick={() => setFbIv(iv)}>Scorecard</Button>
            </div>
          </Card>
        ))}
      </div>
      {aiQs.length > 0 && (
        <Card>
          <h3 className="font-bold text-sm mb-2">Suggested Ethical Interview Prompts</h3>
          <ul className="list-disc pl-5 text-xs space-y-1">{aiQs.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </Card>
      )}
      <Modal open={open} title="Schedule Interview" onClose={() => setOpen(false)}>
        <div className="space-y-3">
          <Select label="Application" value={form.application_id} onChange={(e) => setForm({ ...form, application_id: e.target.value })} options={[{ value: '', label: 'Select candidate...' }, ...(appsQ.data?.data || []).map((a: any) => ({ value: a.id, label: `${a.candidate_name} — ${a.job_title}` }))]} />
          <Input label="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Input label="Date & Time (ISO UTC)" value={form.scheduled_at} onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })} />
          <Select label="Video Mode" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })} options={[{ value: 'google_meet', label: 'Google Meet' }, { value: 'teams', label: 'MS Teams' }, { value: 'onsite', label: 'On-Site' }]} />
          <Button variant="saffron" onClick={() => form.application_id && schedMut.mutate()}>Confirm & Invite</Button>
        </div>
      </Modal>
      <Modal open={!!fbIv} title={`Scorecard — ${fbIv?.candidate_name || ''}`} onClose={() => setFbIv(null)}>
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <Input label="Tech (1-5)" type="number" min={1} max={5} value={fb.technical_score} onChange={(e) => setFb({ ...fb, technical_score: Number(e.target.value) })} />
            <Input label="Comm (1-5)" type="number" min={1} max={5} value={fb.communication_score} onChange={(e) => setFb({ ...fb, communication_score: Number(e.target.value) })} />
            <Input label="Logic (1-5)" type="number" min={1} max={5} value={fb.problem_solving_score} onChange={(e) => setFb({ ...fb, problem_solving_score: Number(e.target.value) })} />
          </div>
          <Select label="Recommendation" value={fb.recommendation} onChange={(e) => setFb({ ...fb, recommendation: e.target.value })} options={[{ value: 'strong_hire', label: 'Strong Hire' }, { value: 'hire', label: 'Hire' }, { value: 'hold', label: 'Hold' }, { value: 'no_hire', label: 'No Hire' }]} />
          <Textarea label="Strengths" value={fb.strengths} onChange={(e) => setFb({ ...fb, strengths: e.target.value })} />
          <Button variant="jade" onClick={() => fbMut.mutate()}>Submit Evaluation</Button>
        </div>
      </Modal>
    </div>
  );
};

export const EmployerAssessmentsPage: React.FC = () => {
  const q = useQuery({ queryKey: ['emp-asmts'], queryFn: () => api.get('/assessments') });
  return (
    <div className="space-y-6">
      <PageHeader title="Assessment Platform" subtitle="Technical, coding, and aptitude evaluations assigned to shortlisted candidates." />
      <div className="grid md:grid-cols-2 gap-4">
        {(q.data?.data || []).map((a: any) => (
          <Card key={a.id} className="space-y-2">
            <div className="flex justify-between"><h3 className="font-bold">{a.title}</h3><Badge tone="orchid">{a.assessment_type}</Badge></div>
            <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>{a.description}</p>
            <div className="text-xs font-mono-num">{a.questions_count} Qs · {a.duration_minutes}m · Assigned: {a.assigned_count} · Completed: {a.completed_count}</div>
          </Card>
        ))}
      </div>
    </div>
  );
};

export const OffersAndOnboardingPage: React.FC<{ mode: 'offers' | 'onboarding' }> = ({ mode }) => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const offersQ = useQuery({ queryKey: ['emp-offers'], queryFn: () => api.get('/offers'), enabled: mode === 'offers' });
  const obQ = useQuery({ queryKey: ['emp-ob'], queryFn: () => api.get('/onboarding'), enabled: mode === 'onboarding' });
  const toggleMut = useMutation({ mutationFn: ({ id, is_completed }: { id: string; is_completed: boolean }) => api.patch(`/onboarding/tasks/${id}`, { is_completed }), onSuccess: () => qc.invalidateQueries({ queryKey: ['emp-ob'] }) });

  if (mode === 'offers') {
    return (
      <div className="space-y-6">
        <PageHeader title="Offer Management" subtitle="Track drafted, released, accepted, and declined compensation offers." />
        <div className="space-y-3">
          {(offersQ.data?.data || []).map((o: any) => (
            <Card key={o.id} className="flex justify-between items-center gap-4">
              <div>
                <div className="flex items-center gap-2"><h3 className="font-bold">{o.candidate_name} — {o.designation}</h3><Badge tone={statusTone(o.status)}>{o.status}</Badge></div>
                <div className="text-xs mt-1" style={{ color: 'var(--hs-muted)' }}>{formatSalary(o.compensation_annual, null, o.currency)}/yr · Joining: {o.joining_date || 'TBD'}</div>
              </div>
            </Card>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <PageHeader title="Onboarding Checklists" subtitle="Coordinate document verification, IT setup, and Day-1 orientation." />
      <div className="space-y-4">
        {(obQ.data?.data || []).map((ob: any) => (
          <Card key={ob.id} className="space-y-3">
            <div className="flex justify-between"><h3 className="font-bold">{ob.candidate_name}</h3><Badge tone="jade">{ob.progress_pct}% Complete</Badge></div>
            <ProgressBar value={ob.progress_pct} color="var(--hs-jade)" />
            <div className="space-y-2 pt-2">
              {ob.tasks.map((t: any) => (
                <label key={t.id} className="flex items-center gap-2.5 text-sm cursor-pointer">
                  <input type="checkbox" checked={t.is_completed} onChange={(e) => { toggleMut.mutate({ id: t.id, is_completed: e.target.checked }); toast('Task updated', 'success'); }} />
                  <span className={t.is_completed ? 'line-through opacity-60' : ''}>{t.title}</span>
                  <Badge tone="neutral">{t.category}</Badge>
                </label>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

export const TeamManagementPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const isOwner = !!user?.roles?.some((r: string) => ['employer_owner', 'master_super_admin', 'platform_admin'].includes(r));
  const q = useQuery({ queryKey: ['emp-team'], queryFn: () => api.get('/employers/team') });
  const customRolesQ = useQuery({ queryKey: ['emp-custom-roles'], queryFn: () => api.get('/employers/team/custom-roles') });
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('recruiter');
  const [createOpen, setCreateOpen] = useState(false);
  const [createRoleDefault, setCreateRoleDefault] = useState<'ta_director' | 'recruiter'>('recruiter');
  const [viewMode, setViewMode] = useState<'orgflow' | 'hierarchy' | 'departments' | 'table' | 'custom_roles'>('orgflow');
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  // Custom role create/edit modal state
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<any>(null);
  const [roleDraft, setRoleDraft] = useState<{ name: string; description: string; permission_codes: string[] }>({
    name: '', description: '', permission_codes: [],
  });

  // Member edit modal state
  const [editingMember, setEditingMember] = useState<any>(null);
  const [memberDraft, setMemberDraft] = useState({ title: '', role_code: 'recruiter', department_id: '', is_active: true });

  const customRoles: any[] = customRolesQ.data?.data?.roles || [];
  const availPerms: any[] = customRolesQ.data?.data?.available_permissions || [];
  const teamDepartments: any[] = q.data?.data?.departments || [];
  const roleLicenses = q.data?.data?.role_licenses;
  const isCompanyVerified: boolean = !!q.data?.data?.is_company_verified;
  const planName: string = q.data?.data?.plan_name || 'Free Tier';

  const inviteMut = useMutation({
    mutationFn: () => api.post('/employers/team/invite', { email, role_code: role }),
    onSuccess: () => { setEmail(''); toast('Invitation created!', 'success'); qc.invalidateQueries({ queryKey: ['emp-team'] }); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const saveCustomRoleMut = useMutation({
    mutationFn: () =>
      editingRole
        ? api.put(`/employers/team/custom-roles/${editingRole.id}`, roleDraft)
        : api.post('/employers/team/custom-roles', roleDraft),
    onSuccess: (r) => {
      toast(r.message || 'Custom role saved', 'success');
      setRoleModalOpen(false);
      setEditingRole(null);
      qc.invalidateQueries({ queryKey: ['emp-custom-roles'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const delCustomRoleMut = useMutation({
    mutationFn: (id: string) => api.del(`/employers/team/custom-roles/${id}`),
    onSuccess: () => {
      toast('Custom role deleted', 'info');
      qc.invalidateQueries({ queryKey: ['emp-custom-roles'] });
      qc.invalidateQueries({ queryKey: ['emp-team'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const updateMemberMut = useMutation({
    mutationFn: () => api.put(`/employers/team/${editingMember.id}`, memberDraft),
    onSuccess: () => {
      toast('Team member updated!', 'success');
      setEditingMember(null);
      qc.invalidateQueries({ queryKey: ['emp-team'] });
      qc.invalidateQueries({ queryKey: ['emp-departments'] });
      qc.invalidateQueries({ queryKey: ['emp-custom-roles'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleDraft({ name: '', description: '', permission_codes: ['jobs:create', 'company:view'] });
    setRoleModalOpen(true);
  };

  const openEditRole = (r: any) => {
    setEditingRole(r);
    setRoleDraft({
      name: r.name || '',
      description: r.description || '',
      permission_codes: [...(r.permission_codes || [])],
    });
    setRoleModalOpen(true);
  };

  const openEditMember = (m: any) => {
    setEditingMember(m);
    setMemberDraft({ title: m.title || '', role_code: m.role_code || 'recruiter', department_id: m.department_id || '', is_active: m.is_active !== false });
  };

  const togglePerm = (code: string) => {
    setRoleDraft((prev) => ({
      ...prev,
      permission_codes: prev.permission_codes.includes(code)
        ? prev.permission_codes.filter((x) => x !== code)
        : [...prev.permission_codes, code],
    }));
  };

  const roleLabel = (code: string) => {
    const cr = customRoles.find((r) => r.code === code);
    return cr ? cr.name : formatLabel(code);
  };

  const LEVELS: {
    id: string;
    code: string;
    name: string;
    positionDesc: string;
    roles: string[];
    defaultInviteRole: string;
    accent: string;
    soft: string;
  }[] = [
    {
      id: 'L1', code: 'L1', name: 'Executive Leadership',
      positionDesc: 'Owners & Workspace Admins · Full billing, seats, branding & RBAC control',
      roles: ['employer_owner', 'employer_admin'], defaultInviteRole: 'employer_admin',
      accent: 'var(--hs-saffron)', soft: 'var(--hs-saffron-soft)',
    },
    {
      id: 'L2', code: 'L2', name: 'People & HR Leadership',
      positionDesc: 'HR Managers · Offers, approvals, onboarding & compliance',
      roles: ['hr_manager'], defaultInviteRole: 'hr_manager',
      accent: 'var(--hs-jade)', soft: 'var(--hs-jade-soft)',
    },
    {
      id: 'L3', code: 'L3', name: 'Hiring Managers',
      positionDesc: 'Department Leads · Requisitions, shortlisting & final hiring decisions',
      roles: ['hiring_manager'], defaultInviteRole: 'hiring_manager',
      accent: 'var(--hs-orchid)', soft: 'var(--hs-orchid-soft)',
    },
    {
      id: 'L4', code: 'L4', name: 'Talent Acquisition',
      positionDesc: 'Recruiters · Job postings, sourcing, screening & pipeline management',
      roles: ['recruiter'], defaultInviteRole: 'recruiter',
      accent: '#2563EB', soft: 'rgba(37,99,235,0.10)',
    },
    {
      id: 'L5', code: 'L5', name: 'Interview Panel',
      positionDesc: 'Interviewers · Structured evaluations, feedback & scorecards',
      roles: ['interviewer'], defaultInviteRole: 'interviewer',
      accent: 'var(--hs-ink)', soft: 'var(--hs-surface-alt)',
    },
    ...(customRoles.length > 0
      ? [{
          id: 'CUSTOM', code: 'CR', name: 'Custom Roles',
          positionDesc: 'Tenant-defined positions with tailored permissions',
          roles: customRoles.map((r) => r.code),
          defaultInviteRole: customRoles[0].code,
          accent: '#D97706', soft: 'rgba(217,119,6,0.12)',
        }]
      : []),
  ];

  const getLevelMeta = (roleCode: string) =>
    LEVELS.find((l) => l.roles.includes(roleCode)) || LEVELS[LEVELS.length - 1];

  const members: any[] = q.data?.data?.members || [];
  const needle = search.trim().toLowerCase();
  const filteredMembers = members.filter((m) => {
    const lvl = getLevelMeta(m.role_code);
    if (levelFilter !== 'all' && lvl.id !== levelFilter) return false;
    if (!needle) return true;
    return (
      (m.full_name || '').toLowerCase().includes(needle) ||
      (m.email || '').toLowerCase().includes(needle) ||
      (m.title || '').toLowerCase().includes(needle) ||
      (m.role_code || '').toLowerCase().includes(needle)
    );
  });

  const visibleLevels = LEVELS.filter((l) => levelFilter === 'all' || l.id === levelFilter);

  return (
    <div className="space-y-5 w-full">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-saffron)' }}>Organization &amp; Access</div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>Team Management</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
            Structured by authority levels &amp; hiring positions (L1 Executive → L5 Interview Panel).
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-lg p-0.5 border shrink-0 overflow-x-auto no-scrollbar" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            <button
              type="button"
              onClick={() => setViewMode('orgflow')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap transition"
              style={viewMode === 'orgflow' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 2px rgba(0,0,0,0.08)' } : { color: 'var(--hs-muted)' }}
            >
              <GitFork className="w-3.5 h-3.5" /> Org Flow
            </button>
            <button
              type="button"
              onClick={() => setViewMode('hierarchy')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap transition"
              style={viewMode === 'hierarchy' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 2px rgba(0,0,0,0.08)' } : { color: 'var(--hs-muted)' }}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Levels
            </button>
            <button
              type="button"
              onClick={() => setViewMode('departments')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap transition"
              style={viewMode === 'departments' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 2px rgba(0,0,0,0.08)' } : { color: 'var(--hs-muted)' }}
            >
              <Building2 className="w-3.5 h-3.5" /> Departments ({teamDepartments.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition"
              style={viewMode === 'table' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 2px rgba(0,0,0,0.08)' } : { color: 'var(--hs-muted)' }}
            >
              <List className="w-3.5 h-3.5" /> Flat Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('custom_roles')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition"
              style={viewMode === 'custom_roles' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 2px rgba(0,0,0,0.08)' } : { color: 'var(--hs-muted)' }}
            >
              <KeyRound className="w-3.5 h-3.5" /> Custom Roles ({customRoles.length})
            </button>
          </div>
          <Button size="sm" variant="saffron" onClick={openCreateRole}>
            <Plus className="w-3.5 h-3.5" /> New Custom Role
          </Button>
        </div>
      </header>

      {/* Plan Role-Based License Quota Strip (Company Verified Gate + Create TA Director / Recruiter) */}
      <Card className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge tone={isCompanyVerified ? 'jade' : 'rose'} dot>
              {isCompanyVerified ? 'Verified by Master Admin — Creation Enabled' : 'Pending Master Admin Verification — Creation Locked'}
            </Badge>
            <Badge tone="indigo">{planName}</Badge>
          </div>
          {roleLicenses && (
            <div className="flex items-center gap-2.5 flex-wrap pt-0.5 text-[11px]">
              {(['company_owner', 'ta_director', 'recruiter'] as const).map((k) => {
                const rl = roleLicenses[k];
                if (!rl) return null;
                return (
                  <span
                    key={k}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold"
                    style={{
                      backgroundColor: rl.at_limit ? 'var(--hs-rose-soft)' : 'var(--hs-surface-alt)',
                      borderColor: rl.at_limit ? 'var(--hs-rose)' : 'var(--hs-border)',
                    }}
                  >
                    <span className="font-mono-num text-[9.5px] font-extrabold opacity-70">{rl.key_prefix}</span>
                    <span>{rl.label}:</span>
                    <strong className="font-mono-num">{rl.used_seats}/{rl.licensed_seats === -1 ? '∞' : rl.licensed_seats}</strong>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {isOwner && (
            <Button
              size="sm"
              variant="outline"
              disabled={!isCompanyVerified || !!roleLicenses?.ta_director?.at_limit}
              onClick={() => { setCreateRoleDefault('ta_director'); setCreateOpen(true); }}
              title={!isCompanyVerified ? 'Company must be verified by Master Admin first' : roleLicenses?.ta_director?.at_limit ? 'TA Director license limit reached — upgrade plan' : 'Create licensed TA Director account'}
            >
              <UserPlus className="w-3.5 h-3.5" /> + Create TA Director
            </Button>
          )}
          <Button
            size="sm"
            variant="saffron"
            disabled={!isCompanyVerified || !!roleLicenses?.recruiter?.at_limit}
            onClick={() => { setCreateRoleDefault('recruiter'); setCreateOpen(true); }}
            title={!isCompanyVerified ? 'Company must be verified by Master Admin first' : roleLicenses?.recruiter?.at_limit ? 'Recruiter license limit reached — upgrade plan' : 'Create licensed Recruiter account'}
          >
            <UserPlus className="w-3.5 h-3.5" /> + Create Recruiter
          </Button>
        </div>
      </Card>

      {/* Interactive Level Filter Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <button
          type="button"
          onClick={() => setLevelFilter('all')}
          className="p-3 rounded-xl border text-left transition"
          style={
            levelFilter === 'all'
              ? { backgroundColor: 'var(--hs-saffron-soft)', borderColor: 'var(--hs-saffron)' }
              : { backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }
          }
        >
          <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>All Levels</div>
          <div className="text-xl font-extrabold font-mono-num mt-0.5" style={{ color: 'var(--hs-ink)' }}>{members.length}</div>
        </button>
        {LEVELS.map((l) => {
          const count = members.filter((m) => l.roles.includes(m.role_code)).length;
          const active = levelFilter === l.id;
          return (
            <button
              key={l.id}
              type="button"
              onClick={() => setLevelFilter(active ? 'all' : l.id)}
              className="p-3 rounded-xl border text-left transition"
              style={
                active
                  ? { backgroundColor: l.soft, borderColor: l.accent }
                  : { backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }
              }
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded" style={{ backgroundColor: l.soft, color: l.accent }}>
                  {l.code}
                </span>
                <span className="text-lg font-extrabold font-mono-num" style={{ color: 'var(--hs-ink)' }}>{count}</span>
              </div>
              <div className="text-[11px] font-bold truncate mt-1" style={{ color: 'var(--hs-ink)' }}>{l.name}</div>
            </button>
          );
        })}
      </div>

      {/* Invite Bar + Search */}
      <Card className="p-4 grid lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-4">
          <Input label="Invite by Work Email" placeholder="teammate@company.in" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="lg:col-span-3">
          <Select label={`Position / Role (${getLevelMeta(role).code})`} value={role} onChange={(e) => setRole(e.target.value)} options={[
            { value: 'employer_admin', label: 'L1 · Employer Admin' },
            { value: 'hr_manager', label: 'L2 · HR Manager' },
            { value: 'hiring_manager', label: 'L3 · Hiring Manager' },
            { value: 'recruiter', label: 'L4 · Recruiter' },
            { value: 'interviewer', label: 'L5 · Interviewer' },
            ...customRoles.map((r) => ({ value: r.code, label: `CR · ${r.name}` })),
          ]} />
        </div>
        <div className="lg:col-span-2">
          <Button variant="saffron" className="w-full" loading={inviteMut.isPending} onClick={() => email && inviteMut.mutate()}>
            <UserPlus className="w-4 h-4" /> Invite
          </Button>
        </div>
        <div className="lg:col-span-3 relative">
          <label className="text-xs font-semibold block mb-1" style={{ color: 'var(--hs-ink)' }}>Search Team</label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--hs-muted)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, email, title..."
              className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border outline-none"
              style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
            />
          </div>
        </div>
      </Card>

      {viewMode === 'orgflow' ? (
        /* MICROSOFT TEAMS-STYLE ORG CHART FLOW */
        <Card className="p-6 overflow-x-auto" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
          {(() => {
            const rootLvl = LEVELS[0];
            const rootMembers = filteredMembers.filter((m) => rootLvl.roles.includes(m.role_code));
            const branchLevels = visibleLevels.filter((l) => l.id !== 'L1');
            const showRoot = levelFilter === 'all' || levelFilter === 'L1';

            const renderPersonNode = (m: any, lvl: typeof LEVELS[number], isRoot = false) => {
              const isCustom = customRoles.some((r) => r.code === m.role_code);
              const isActive = m.is_active !== false;
              return (
                <div
                  key={m.id}
                  className={`rounded-xl border text-left transition hover:shadow-md relative overflow-hidden ${isRoot ? 'w-72' : 'w-full min-w-[205px]'}`}
                  style={{
                    backgroundColor: 'var(--hs-surface-solid)',
                    borderColor: isRoot ? lvl.accent : 'var(--hs-border)',
                    boxShadow: isRoot ? '0 8px 24px -10px rgba(15,23,42,0.18)' : '0 1px 3px rgba(15,23,42,0.06)',
                  }}
                >
                  <div className="h-1 w-full" style={{ backgroundColor: lvl.accent }} />
                  <div className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          <div
                            className={`${isRoot ? 'w-11 h-11 text-sm' : 'w-9 h-9 text-xs'} rounded-full flex items-center justify-center font-extrabold text-white`}
                            style={{ backgroundColor: lvl.accent }}
                          >
                            {(m.full_name || 'M').slice(0, 2).toUpperCase()}
                          </div>
                          <span
                            className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2"
                            style={{
                              borderColor: 'var(--hs-surface-solid)',
                              backgroundColor: isActive ? '#10B981' : '#94A3B8',
                            }}
                            title={isActive ? 'Active' : 'Inactive'}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-[13px] truncate" style={{ color: 'var(--hs-ink)' }}>
                            {m.full_name}
                          </div>
                          <div className="text-[11px] font-semibold truncate" style={{ color: lvl.accent }}>
                            {m.title || roleLabel(m.role_code)}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditMember(m)}
                        className="p-1 rounded-md border hover:opacity-80 shrink-0"
                        style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
                        title="Edit position & role"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="text-[10.5px] flex items-center gap-1 truncate" style={{ color: 'var(--hs-muted)' }}>
                      <Mail className="w-3 h-3 shrink-0" />
                      <span className="truncate">{m.email}</span>
                    </div>
                    <div className="pt-1.5 border-t flex items-center justify-between gap-2 text-[10px]" style={{ borderColor: 'var(--hs-border)' }}>
                      <span className="font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: lvl.soft, color: lvl.accent }}>
                        {lvl.code} · {roleLabel(m.role_code)}
                      </span>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => {
                            const cr = customRoles.find((r) => r.code === m.role_code);
                            if (cr) openEditRole(cr);
                          }}
                          className="font-bold underline"
                          style={{ color: lvl.accent }}
                        >
                          Edit Role
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            };

            return (
              <div className="min-w-[680px] flex flex-col items-center py-2">
                {/* TOP ROOT LEADERSHIP TIER (L1) */}
                {showRoot && (
                  <div className="flex flex-col items-center">
                    <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest mb-2.5 px-2.5 py-0.5 rounded-full border" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: rootLvl.accent, color: rootLvl.accent }}>
                      {rootLvl.code} · {rootLvl.name}
                    </div>
                    {rootMembers.length > 0 ? (
                      <div className="flex items-center justify-center gap-4 flex-wrap">
                        {rootMembers.map((m) => renderPersonNode(m, rootLvl, true))}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRole(rootLvl.defaultInviteRole)}
                        className="w-72 p-4 rounded-xl border-2 border-dashed text-xs font-bold hover:opacity-80"
                        style={{ borderColor: rootLvl.accent, color: rootLvl.accent, backgroundColor: 'var(--hs-surface-solid)' }}
                      >
                        + Add Executive Lead (L1)
                      </button>
                    )}
                  </div>
                )}

                {/* VERTICAL TRUNK LINE FROM L1 TO BRANCHES */}
                {showRoot && branchLevels.length > 0 && (
                  <div className="flex flex-col items-center">
                    <div className="w-0.5 h-7" style={{ backgroundColor: 'var(--hs-border)' }} />
                    <div
                      className="w-6 h-6 rounded-full border flex items-center justify-center text-[10px] font-extrabold font-mono-num"
                      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                      title="Direct report groups"
                    >
                      {filteredMembers.length - rootMembers.length}
                    </div>
                    <div className="w-0.5 h-6" style={{ backgroundColor: 'var(--hs-border)' }} />
                  </div>
                )}

                {/* HORIZONTAL BRANCH RAIL & DIRECT REPORT COLUMNS */}
                {branchLevels.length > 0 && (
                  <div className="w-full relative">
                    {/* Horizontal connector bar spanning inner column centers */}
                    {branchLevels.length > 1 && (
                      <div
                        className="h-0.5 mx-auto"
                        style={{
                          width: `${((branchLevels.length - 1) / branchLevels.length) * 100}%`,
                          backgroundColor: 'var(--hs-border)',
                        }}
                      />
                    )}

                    <div
                      className="grid gap-4 items-start"
                      style={{ gridTemplateColumns: `repeat(${branchLevels.length}, minmax(210px, 1fr))` }}
                    >
                      {branchLevels.map((lvl) => {
                        const tierMembers = filteredMembers.filter((m) => lvl.roles.includes(m.role_code));
                        return (
                          <div key={lvl.id} className="flex flex-col items-center">
                            {/* Short vertical stem down into branch header */}
                            <div className="w-0.5 h-5" style={{ backgroundColor: 'var(--hs-border)' }} />

                            {/* Branch Header Node */}
                            <div
                              className="w-full rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2"
                              style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: lvl.accent }}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded" style={{ backgroundColor: lvl.soft, color: lvl.accent }}>
                                    {lvl.code}
                                  </span>
                                  <span className="text-xs font-extrabold truncate" style={{ color: 'var(--hs-ink)' }}>
                                    {lvl.name.split(' ')[0]}
                                  </span>
                                </div>
                                <div className="text-[10px] truncate mt-0.5 font-mono-num" style={{ color: 'var(--hs-muted)' }}>
                                  {tierMembers.filter((m) => m.is_active !== false).length} active / {tierMembers.length} total
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setRole(lvl.defaultInviteRole)}
                                className="w-6 h-6 rounded-full border flex items-center justify-center shrink-0 hover:opacity-80"
                                style={{ borderColor: lvl.accent, color: lvl.accent, backgroundColor: lvl.soft }}
                                title={`Pre-select ${lvl.name} in Invite bar`}
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>

                            {/* Vertical connector spine between members in this column */}
                            <div className="w-full flex flex-col items-center">
                              {tierMembers.map((m) => (
                                <React.Fragment key={m.id}>
                                  <div className="w-0.5 h-3" style={{ backgroundColor: 'var(--hs-border)' }} />
                                  {renderPersonNode(m, lvl)}
                                </React.Fragment>
                              ))}
                              {tierMembers.length === 0 && (
                                <>
                                  <div className="w-0.5 h-3" style={{ backgroundColor: 'var(--hs-border)' }} />
                                  <button
                                    type="button"
                                    onClick={() => setRole(lvl.defaultInviteRole)}
                                    className="w-full rounded-xl border border-dashed py-4 px-3 text-center text-[11px] font-semibold hover:opacity-80 transition"
                                    style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)', backgroundColor: 'var(--hs-surface-solid)' }}
                                  >
                                    No members yet<br />
                                    <span style={{ color: lvl.accent }}>+ Invite {lvl.code}</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </Card>
      ) : viewMode === 'hierarchy' ? (
        /* ORG HIERARCHY BY LEVEL & POSITION */
        <div className="relative pl-5 space-y-4">
          <span className="absolute left-[7px] top-4 bottom-4 w-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-border)' }} />
          {visibleLevels.map((lvl) => {
            const tierMembers = filteredMembers.filter((m) => lvl.roles.includes(m.role_code));
            return (
              <div key={lvl.id} className="relative">
                {/* Timeline connector node */}
                <span
                  className="absolute -left-[19px] top-5 w-3.5 h-3.5 rounded-full border-2"
                  style={{ backgroundColor: tierMembers.length > 0 ? lvl.accent : 'var(--hs-surface-solid)', borderColor: lvl.accent }}
                />
                <Card className="p-0 overflow-hidden">
                  <div
                    className="px-4 py-3 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    style={{ borderColor: 'var(--hs-border)', backgroundColor: lvl.soft }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="font-mono-num text-[11px] font-extrabold px-2 py-0.5 rounded-md border shrink-0"
                        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: lvl.accent, color: lvl.accent }}
                      >
                        {lvl.code}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold truncate" style={{ color: 'var(--hs-ink)' }}>
                          {lvl.name} <span className="font-mono-num text-xs font-bold" style={{ color: 'var(--hs-muted)' }}>({tierMembers.length})</span>
                        </div>
                        <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>{lvl.positionDesc}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRole(lvl.defaultInviteRole)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg border shrink-0 hover:opacity-85 transition"
                      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: lvl.accent }}
                    >
                      <Plus className="w-3 h-3" /> Add to {lvl.code}
                    </button>
                  </div>

                  {tierMembers.length === 0 ? (
                    <div className="px-4 py-4 text-xs flex items-center justify-between gap-2" style={{ color: 'var(--hs-muted)' }}>
                      <span>No members assigned to <strong>{lvl.name}</strong> yet.</span>
                      <button
                        type="button"
                        onClick={() => setRole(lvl.defaultInviteRole)}
                        className="font-bold hover:underline"
                        style={{ color: lvl.accent }}
                      >
                        Pre-select in invite →
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {tierMembers.map((m: any) => (
                        <div
                          key={m.id}
                          className="p-3.5 rounded-xl border flex items-start gap-3 transition hover:shadow-sm"
                          style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-solid)' }}
                        >
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-xs font-extrabold text-white shrink-0"
                            style={{ backgroundColor: lvl.accent }}
                          >
                            {(m.full_name || 'M').slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="font-bold text-sm truncate" style={{ color: 'var(--hs-ink)' }}>{m.full_name}</div>
                              <button
                                type="button"
                                onClick={() => openEditMember(m)}
                                className="p-1 rounded-md border hover:opacity-80 shrink-0"
                                style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
                                title="Edit position & role"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                            <div className="text-[11px] font-semibold truncate" style={{ color: lvl.accent }}>
                              {m.title || roleLabel(m.role_code)}
                            </div>
                            <div className="text-[11px] inline-flex items-center gap-1 truncate max-w-full" style={{ color: 'var(--hs-muted)' }}>
                              <Mail className="w-3 h-3 shrink-0" />
                              <span className="truncate">{m.email}</span>
                            </div>
                            <div className="pt-1 flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md" style={{ backgroundColor: lvl.soft, color: lvl.accent }}>
                                {roleLabel(m.role_code)}
                              </span>
                              {customRoles.some((r) => r.code === m.role_code) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const cr = customRoles.find((r) => r.code === m.role_code);
                                    if (cr) openEditRole(cr);
                                  }}
                                  className="text-[10px] font-bold underline"
                                  style={{ color: lvl.accent }}
                                >
                                  Edit Role
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'departments' ? (
        <DepartmentsManager members={members} customRoles={customRoles} />
      ) : viewMode === 'custom_roles' ? (
        /* CUSTOM ROLES MANAGEMENT VIEW */
        <div className="space-y-4">
          {customRoles.length === 0 ? (
            <Card className="p-8 text-center space-y-3">
              <KeyRound className="w-8 h-8 mx-auto opacity-40" />
              <div className="text-sm font-bold">No custom roles yet</div>
              <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--hs-muted)' }}>
                Create tailored roles (e.g., Campus Coordinator, Technical Lead, Sourcing Specialist) with exact permissions for your company.
              </p>
              <Button size="sm" variant="saffron" onClick={openCreateRole}><Plus className="w-3.5 h-3.5" /> Create Custom Role</Button>
            </Card>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {customRoles.map((r: any) => (
                <Card key={r.id} className="p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'rgba(217,119,6,0.14)', color: '#B45309' }}>CR</span>
                          <h3 className="font-bold text-sm truncate">{r.name}</h3>
                        </div>
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                          {r.members_count || 0} member(s) assigned
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button type="button" onClick={() => openEditRole(r)} className="p-1.5 rounded-lg border hover:opacity-80" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-saffron)' }} title="Edit custom role">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => delCustomRoleMut.mutate(r.id)} className="p-1.5 rounded-lg border hover:opacity-80 text-rose-500" style={{ borderColor: 'var(--hs-border)' }} title="Delete custom role">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {r.description && <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>{r.description}</p>}
                    <div className="flex flex-wrap gap-1 pt-1">
                      {(r.permission_codes || []).map((pc: string) => (
                        <span key={pc} className="text-[10px] font-mono-num font-semibold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-ink)' }}>
                          {pc}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="pt-2 border-t flex items-center justify-between text-[11px]" style={{ borderColor: 'var(--hs-border)' }}>
                    <button type="button" onClick={() => { setRole(r.code); setViewMode('hierarchy'); }} className="font-bold hover:underline" style={{ color: 'var(--hs-saffron)' }}>
                      Invite with this role →
                    </button>
                    <button type="button" onClick={() => openEditRole(r)} className="font-bold hover:underline" style={{ color: 'var(--hs-ink)' }}>
                      Edit permissions
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* FLAT TABLE VIEW */
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b uppercase text-[10.5px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)', backgroundColor: 'var(--hs-surface-alt)' }}>
                  <th className="px-4 py-2.5">Level</th>
                  <th className="px-4 py-2.5">Member</th>
                  <th className="px-4 py-2.5">Position / Title</th>
                  <th className="px-4 py-2.5">Department</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5 text-right">Role &amp; Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {filteredMembers.map((m: any) => {
                  const lvl = getLevelMeta(m.role_code);
                  return (
                    <tr key={m.id} className="hover:bg-black/[0.02]">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-mono-num text-[11px] font-extrabold px-2 py-0.5 rounded" style={{ backgroundColor: lvl.soft, color: lvl.accent }}>
                          {lvl.code}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-extrabold text-white shrink-0" style={{ backgroundColor: lvl.accent }}>
                            {(m.full_name || 'M').slice(0, 2).toUpperCase()}
                          </div>
                          <span className="font-bold text-sm">{m.full_name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold">{m.title || '—'}</td>
                      <td className="px-4 py-3">{m.department_name ? <Badge tone="jade">{m.department_name}</Badge> : <span style={{ color: 'var(--hs-muted)' }}>—</span>}</td>
                      <td className="px-4 py-3"><span className="inline-flex items-center gap-1" style={{ color: 'var(--hs-muted)' }}><Mail className="w-3 h-3" /> {m.email}</span></td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Badge tone="indigo">{roleLabel(m.role_code)}</Badge>
                          <button type="button" onClick={() => openEditMember(m)} className="p-1.5 rounded-md border hover:opacity-80" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-saffron)' }} title="Edit member">
                            <Pencil className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create / Edit Custom Role Modal */}
      <Modal open={roleModalOpen} onClose={() => { setRoleModalOpen(false); setEditingRole(null); }} title={editingRole ? `Edit Custom Role · ${editingRole.name}` : 'Create Custom Role'}>
        <div className="space-y-4 text-xs">
          <Input label="Role Name *" placeholder="e.g. Technical Sourcing Lead" value={roleDraft.name} onChange={(e) => setRoleDraft({ ...roleDraft, name: e.target.value })} />
          <Textarea label="Description (optional)" rows={2} placeholder="What responsibilities & access level this role covers..." value={roleDraft.description} onChange={(e) => setRoleDraft({ ...roleDraft, description: e.target.value })} />
          <div className="space-y-2">
            <div className="font-bold">Permissions ({roleDraft.permission_codes.length} selected)</div>
            <div className="max-h-56 overflow-y-auto grid sm:grid-cols-2 gap-1.5 p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
              {availPerms.map((perm: any) => {
                const checked = roleDraft.permission_codes.includes(perm.code);
                return (
                  <label key={perm.code} className="flex items-start gap-2 p-1.5 rounded-lg hover:bg-black/[0.03] cursor-pointer">
                    <input type="checkbox" checked={checked} onChange={() => togglePerm(perm.code)} className="mt-0.5" />
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{perm.name || perm.code}</div>
                      <div className="font-mono-num text-[10px]" style={{ color: 'var(--hs-muted)' }}>{perm.code}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
            <Button size="sm" variant="outline" onClick={() => { setRoleModalOpen(false); setEditingRole(null); }}>Cancel</Button>
            <Button size="sm" variant="saffron" loading={saveCustomRoleMut.isPending} onClick={() => roleDraft.name.trim().length >= 2 ? saveCustomRoleMut.mutate() : toast('Enter a role name (min 2 chars)', 'info')}>
              {editingRole ? 'Save Role Changes' : 'Create Custom Role'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Edit Team Member Position & Role Modal */}
      <Modal open={!!editingMember} onClose={() => setEditingMember(null)} title={editingMember ? `Edit Member · ${editingMember.full_name}` : 'Edit Member'}>
        {editingMember && (
          <div className="space-y-3 text-xs">
            <Input label="Position / Job Title" placeholder="e.g. Senior Technical Recruiter" value={memberDraft.title} onChange={(e) => setMemberDraft({ ...memberDraft, title: e.target.value })} />
            <Select
              label="Assigned Role / Level"
              value={memberDraft.role_code}
              onChange={(e) => setMemberDraft({ ...memberDraft, role_code: e.target.value })}
              options={[
                { value: 'employer_owner', label: 'L1 · Employer Owner' },
                { value: 'employer_admin', label: 'L1 · Employer Admin' },
                { value: 'hr_manager', label: 'L2 · HR Manager' },
                { value: 'hiring_manager', label: 'L3 · Hiring Manager' },
                { value: 'recruiter', label: 'L4 · Recruiter' },
                { value: 'interviewer', label: 'L5 · Interviewer' },
                ...customRoles.map((r) => ({ value: r.code, label: `CR · ${r.name}` })),
              ]}
            />
            <Select
              label="Assigned Department"
              value={memberDraft.department_id}
              onChange={(e) => setMemberDraft({ ...memberDraft, department_id: e.target.value })}
              options={[
                { value: '', label: '— Unassigned —' },
                ...teamDepartments.map((d: any) => ({ value: d.id, label: d.name })),
              ]}
            />
            <label className="flex items-center gap-2 font-semibold pt-1">
              <input type="checkbox" checked={memberDraft.is_active} onChange={(e) => setMemberDraft({ ...memberDraft, is_active: e.target.checked })} />
              Active workspace member
            </label>
            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
              <Button size="sm" variant="outline" onClick={() => setEditingMember(null)}>Cancel</Button>
              <Button size="sm" variant="saffron" loading={updateMemberMut.isPending} onClick={() => updateMemberMut.mutate()}>Save Changes</Button>
            </div>
          </div>
        )}
      </Modal>

      <CreateLicensedMemberModal
        open={createOpen}
        defaultRole={createRoleDefault}
        departments={teamDepartments}
        roleLicenses={roleLicenses}
        planName={planName}
        isOwner={isOwner}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  );
};

export const EmployerSettingsPage: React.FC = () => {
  const { user } = useAuth();
  const [section, setSection] = useState<'company' | 'scheduling' | 'access' | 'security'>('company');
  const policyQ = useQuery({ queryKey: ['emp-sched-policy'], queryFn: () => api.get('/jobs/employer/schedule-policy') });
  const policy = policyQ.data?.data;

  const navItems: { id: 'company' | 'scheduling' | 'access' | 'security'; label: string; desc: string; icon: React.ReactNode }[] = [
    { id: 'company', label: 'Company & Branding', desc: 'Logo, legal IDs & profile', icon: <Building2 className="w-4 h-4" /> },
    { id: 'scheduling', label: 'Publishing & Schedule Plan', desc: 'Plan limits & go-live rules', icon: <CalendarClock className="w-4 h-4" /> },
    { id: 'access', label: 'Roles & Team Access', desc: 'RBAC seat overview', icon: <Users className="w-4 h-4" /> },
    { id: 'security', label: 'Account Security', desc: 'MFA & workspace controls', icon: <KeyRound className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-5 w-full">
      <header>
        <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-saffron)' }}>Employer ATS</div>
        <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>Workspace Settings</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Manage organization branding, plan-based scheduling rules, access controls, and security.</p>
      </header>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-[84px]">
          <Card className="p-2 space-y-0.5">
            {navItems.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setSection(n.id)}
                className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition"
                style={section === n.id ? { backgroundColor: 'var(--hs-saffron-soft)', color: 'var(--hs-saffron)' } : { color: 'var(--hs-ink)' }}
              >
                <span className="shrink-0">{n.icon}</span>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{n.label}</div>
                  <div className="text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{n.desc}</div>
                </div>
              </button>
            ))}
          </Card>
        </aside>

        <div className="lg:col-span-8 xl:col-span-9">
          {section === 'company' && <CompanyProfilePage />}
          {section === 'scheduling' && (
            <Card className="p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h2 className="font-bold text-base">Plan-Based Job Scheduling Policy</h2>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Enforced automatically on Job Postings and Create Job.</p>
                </div>
                {policy && <Badge tone="orchid">{policy.plan_name}</Badge>}
              </div>
              {policy ? (
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    { label: 'Max Schedule Ahead', val: `${policy.max_schedule_days} days` },
                    { label: 'Default Duration', val: `${policy.default_duration_days} days` },
                    { label: 'Max Live Duration', val: `${policy.max_duration_days} days` },
                    { label: 'Auto-Close Deadline', val: policy.auto_close_enabled ? 'Enabled' : 'Upgrade Plan' },
                  ].map((s) => (
                    <div key={s.label} className="p-4 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                      <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>{s.label}</div>
                      <div className="text-lg font-extrabold font-mono-num mt-1" style={{ color: 'var(--hs-ink)' }}>{s.val}</div>
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>
                Allowed active durations on your plan:{' '}
                <strong style={{ color: 'var(--hs-ink)' }}>
                  {(policy?.duration_options || []).map((d: number) => `${d}d`).join(', ') || '—'}
                </strong>
              </div>
            </Card>
          )}
          {section === 'access' && <TeamManagementPage />}
          {section === 'security' && (
            <Card className="p-6 space-y-3">
              <h2 className="font-bold text-base flex items-center gap-2"><ShieldCheck className="w-4 h-4" style={{ color: 'var(--hs-jade)' }} /> Workspace Security</h2>
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="p-4 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="font-bold">Signed-in Account</div>
                  <div className="mt-1" style={{ color: 'var(--hs-muted)' }}>{user?.email}</div>
                </div>
                <div className="p-4 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="font-bold">Two-Factor Auth (MFA)</div>
                  <div className="mt-1"><Badge tone={user?.mfa_enabled ? 'jade' : 'neutral'}>{user?.mfa_enabled ? 'Enabled' : 'Disabled'}</Badge></div>
                </div>
              </div>
              <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>All employer portal endpoints enforce RBAC, company-level tenant isolation, and immutable audit logging. Visual theme controls are centrally governed by Master Super Admin.</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};

export const EmployerBillingPage: React.FC = () => {
  const { toast } = useToast();
  const ovQ = useQuery({ queryKey: ['emp-bill'], queryFn: () => api.get('/billing/overview') });
  const plansQ = useQuery({ queryKey: ['bill-plans'], queryFn: () => api.get('/billing/plans') });
  const [coupon, setCoupon] = useState('');

  const checkoutPlan = async (plan_code: string) => {
    try {
      const r = await api.post('/billing/checkout/subscription', { plan_code, provider: 'razorpay', currency: 'INR', coupon_code: coupon || undefined });
      toast(r.data?.gateway?.message || r.message, r.data?.gateway?.status === 'requires_credentials' ? 'info' : 'success');
    } catch (e: any) { toast(e.message, 'error'); }
  };

  const buyCredit = async (credit_type: string) => {
    try {
      const r = await api.post('/billing/checkout/credits', { credit_type, quantity: 1, provider: 'razorpay', coupon_code: coupon || undefined });
      toast(r.data?.gateway?.message || r.message, 'info');
    } catch (e: any) { toast(e.message, 'error'); }
  };

  const ents = ovQ.data?.data?.entitlements;
  const models = plansQ.data?.data?.monetization_models;
  const plans = plansQ.data?.data?.plans || [];

  return (
    <div className="space-y-6">
      <PageHeader title="Billing, Plans & Job Credits" subtitle="All four HireSphere monetization models (Freemium, Free, Pay-Per-Job, Enterprise) powered by one entitlement engine." />

      <div className="grid md:grid-cols-3 gap-4">
        <Card><div className="text-xs opacity-60">Active Tier</div><div className="text-xl font-extrabold mt-1">{ents?.plan_name || 'Free Tier'}</div><Badge tone="jade" className="mt-2">{ents?.source}</Badge></Card>
        <Card><div className="text-xs opacity-60">Job Credits Remaining</div><div className="text-xl font-extrabold font-mono-num mt-1">{ents?.total_credits ?? 0}</div><p className="text-xs mt-1" style={{ color: 'var(--hs-muted)' }}>Used automatically when plan limit is full.</p></Card>
        <Card><div className="text-xs opacity-60">Promo Coupon</div><Input placeholder="e.g. LAUNCH25" value={coupon} onChange={(e) => setCoupon(e.target.value)} className="mt-1" /></Card>
      </div>

      <div className="grid md:grid-cols-3 lg:grid-cols-5 gap-4">
        {plans.map((p: any) => (
          <Card key={p.id} className="flex flex-col justify-between gap-3">
            <div>
              {p.is_featured && <Badge tone="saffron" className="mb-2">Popular</Badge>}
              <h3 className="font-bold text-base">{p.name}</h3>
              <div className="text-xl font-extrabold font-mono-num mt-2">₹{p.price_inr.toLocaleString('en-IN')}<span className="text-xs font-normal opacity-60">/{p.billing_cycle}</span></div>
              <div className="text-[11px] mt-2 space-y-1" style={{ color: 'var(--hs-muted)' }}>
                <div>Jobs: {p.entitlements.job_postings === -1 ? 'Unlimited' : p.entitlements.job_postings}</div>
                <div>Seats: {p.entitlements.recruiter_seats === -1 ? 'Unlimited' : p.entitlements.recruiter_seats}</div>
              </div>
            </div>
            <Button size="sm" variant={p.is_featured ? 'saffron' : 'outline'} onClick={() => checkoutPlan(p.code)}>Select</Button>
          </Card>
        ))}
      </div>

      {models?.model_c_pay_per_job_enabled && (
        <Card>
          <h3 className="font-bold text-sm mb-3 flex items-center gap-2"><CreditCard className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} /> Pay-Per-Job Posting Credits (Model C)</h3>
          <div className="grid sm:grid-cols-3 gap-3">
            {[
              { type: 'standard', label: 'Standard Job Credit', price: models.single_job_price_inr },
              { type: 'urgent', label: 'Urgent Hiring Credit', price: models.urgent_hiring_price_inr },
              { type: 'featured', label: 'Featured Job Credit', price: models.featured_job_price_inr },
            ].map((item) => (
              <div key={item.type} className="p-4 rounded-xl border flex justify-between items-center" style={{ borderColor: 'var(--hs-border)' }}>
                <div><div className="font-bold text-xs">{item.label}</div><div className="font-mono-num text-sm font-extrabold">₹{item.price}</div></div>
                <Button size="sm" variant="outline" onClick={() => buyCredit(item.type)}>Buy</Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <h3 className="font-bold text-sm mb-3">Invoices</h3>
        {(ovQ.data?.data?.invoices || []).map((i: any) => (
          <div key={i.id} className="flex justify-between items-center py-2 border-b last:border-0 text-xs" style={{ borderColor: 'var(--hs-border)' }}>
            <span><strong>{i.invoice_number}</strong> · {i.description}</span>
            <span className="flex items-center gap-2 font-mono-num">₹{i.total_amount.toLocaleString('en-IN')} <Badge tone={statusTone(i.status)}>{i.status}</Badge></span>
          </div>
        ))}
      </Card>
    </div>
  );
};

export const EmployerIntegrationsPage: React.FC = () => {
  const aiQ = useQuery({ queryKey: ['ai-stat'], queryFn: () => api.get('/ai/status') });
  return (
    <div className="space-y-6">
      <PageHeader title="Integrations & AI Providers" subtitle="Live credential readiness check — HireSphere never fakes unconfigured integrations." />
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {(aiQ.data?.data?.providers || []).map((p: any) => (
          <Card key={p.code} className="space-y-2">
            <div className="flex justify-between"><h3 className="font-bold">{p.name}</h3><Badge tone={p.credentials_configured ? 'jade' : 'saffron'}>{p.credentials_configured ? 'Live Ready' : 'Fallback Active'}</Badge></div>
            <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>{p.credentials_configured ? 'API credentials detected.' : 'Configure env keys to activate live LLM calls.'}</div>
          </Card>
        ))}
      </div>
      <Card>
        <div className="flex items-center gap-2 text-sm font-bold"><CheckCircle2 className="w-4 h-4" style={{ color: 'var(--hs-jade)' }} /> Active Safety Guarantee</div>
        <p className="text-xs mt-1" style={{ color: 'var(--hs-muted)' }}>Google Meet, MS Teams, Razorpay, Stripe, WhatsApp, and SMTP adapters use strict environment-variable secrets and report missing credentials honestly.</p>
      </Card>
    </div>
  );
};
