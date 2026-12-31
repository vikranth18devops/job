import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Building2, CalendarClock, Camera, CheckCircle2, CreditCard, Eye, EyeOff, Filter, GitFork, ImagePlus, KeyRound,
  LayoutGrid, List, Mail, MapPin, Pencil, Plus, Search, ShieldCheck, Sparkles,
  Trash2, Upload, UserPlus, Users,
} from 'lucide-react';
import {
  api, API_BASE, Badge, Button, Card, CompanyLogo, Input, Modal, PageHeader, ProgressBar, RadialGauge, Select, Textarea, formatLabel, formatSalary, statusTone, useAuth, useToast,
} from '@hiresphere/shared-ui';
import { DepartmentsManager } from '../components/DepartmentsManager';
import { CandidateDetailDrawer } from '../components/CandidateDetailDrawer';
import { CreateLicensedMemberModal } from '../components/CreateLicensedMemberModal';
import { CompanyOrgStructureTab } from '../components/CompanyOrgStructureTab';
import { PlanUpgradeSection } from '../components/PlanUpgradeSection';
import { OrgBlueprintFlow } from '../components/OrgBlueprintFlow';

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
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold" style={{ color: 'var(--hs-ink)' }}>Company Logo (optional)</span>
                <div className="flex items-center gap-2.5">
                  {form.logo_url && (
                    <img src={form.logo_url} alt="Logo preview" className="w-10 h-10 rounded-xl object-cover border shrink-0 bg-white" style={{ borderColor: 'var(--hs-border)' }} />
                  )}
                  <label className="flex-1 cursor-pointer px-3 py-2 rounded-xl border border-dashed border-slate-300 hover:border-teal-500 text-xs font-bold text-slate-700 text-center transition">
                    {form.logo_url ? 'Change Logo File' : 'Upload Logo (PNG / JPG / SVG)'}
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
                        reader.onload = () => setForm((prev: any) => ({ ...prev, logo_url: String(reader.result || '') }));
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                  {form.logo_url && (
                    <button type="button" onClick={() => setForm({ ...form, logo_url: '' })} className="px-2.5 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
                      Remove
                    </button>
                  )}
                </div>
              </div>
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
  const [country, setCountry] = useState('');
  const [employer, setEmployer] = useState('');
  const [skillInput, setSkillInput] = useState('');
  const [skillMode, setSkillMode] = useState<'any' | 'all'>('any');
  const [skillProf, setSkillProf] = useState('');
  const [minExp, setMinExp] = useState('');
  const [maxExp, setMaxExp] = useState('');
  const [maxNotice, setMaxNotice] = useState('');
  const [qualification, setQualification] = useState('');
  const [certification, setCertification] = useState('');
  const [language, setLanguage] = useState('');
  const [workMode, setWorkMode] = useState('');
  const [empType, setEmpType] = useState('');
  const [openRelocate, setOpenRelocate] = useState(false);
  const [maxSalaryLpa, setMaxSalaryLpa] = useState('');
  const [minScore, setMinScore] = useState('');
  const [minCompletion, setMinCompletion] = useState('');
  const [updatedWithin, setUpdatedWithin] = useState('');
  const [visibility, setVisibility] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [hasResume, setHasResume] = useState(false);
  const [hasGithub, setHasGithub] = useState(false);
  const [hasLinkedin, setHasLinkedin] = useState(false);
  const [excludeApplied, setExcludeApplied] = useState(false);
  const [sortBy, setSortBy] = useState('score_desc');
  const [showFilters, setShowFilters] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [selectedCandId, setSelectedCandId] = useState<string | null>(null);
  const [screenCand, setScreenCand] = useState<any>(null);
  const [screenJobId, setScreenJobId] = useState('');
  const [screenStage, setScreenStage] = useState('Screening in Progress');
  const [screenNotePreset, setScreenNotePreset] = useState('We loved your profile! Starting initial screening for this role.');
  const [screenNote, setScreenNote] = useState('We loved your profile! Starting initial screening for this role.');
  const [screenInternalPreset, setScreenInternalPreset] = useState('Strong technical skill fit — assign recruiter screening call.');
  const [screenInternalNote, setScreenInternalNote] = useState('Strong technical skill fit — assign recruiter screening call.');
  const [lastReqBanner, setLastReqBanner] = useState<{ reqId: string; name: string; stage: string } | null>(null);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const qc = useQueryClient();
  const { toast } = useToast();
  const nav = useNavigate();

  const jobsListQ = useQuery({
    queryKey: ['emp-jobs-for-screening'],
    queryFn: () => api.get('/employers/jobs'),
  });
  const empJobs: any[] = (jobsListQ.data?.data || []).filter((j: any) => j.status === 'published' || j.status === 'draft');

  const startScreeningMut = useMutation({
    mutationFn: async () => {
      const targetJob = empJobs.find((j) => j.id === screenJobId) || empJobs[0];
      if (!screenCand) throw new Error('No candidate selected');
      const created = await api.post('/employers/lifecycle/requests', {
        candidate_name: screenCand.full_name,
        candidate_email: screenCand.email || `${(screenCand.full_name || 'candidate').toLowerCase().replace(/\s+/g, '.')}@example.in`,
        job_title: targetJob?.title || screenCand.headline || 'Open Role',
        remarks: screenNote.trim() || `Profile shortlisted for ${targetJob?.title || 'role'} — screening started.`,
      });
      const rec = created.data;
      if (rec?.id && screenStage && screenStage !== 'Recruitment Initiated') {
        await api.post(`/employers/lifecycle/requests/${rec.id}/stage`, {
          status: screenStage,
          candidate_remarks: screenNote.trim() || `Moved to ${screenStage}.`,
          internal_remarks: screenInternalNote.trim(),
        });
      }
      return { reqId: rec?.recruitment_request_id, name: screenCand.full_name, stage: screenStage };
    },
    onSuccess: (res) => {
      toast(`Started ${res.stage} for ${res.name} (${res.reqId})! Opening Evaluate → Screening…`, 'success');
      setLastReqBanner(res);
      setScreenCand(null);
      qc.invalidateQueries({ queryKey: ['emp-lifecycle-bgv'] });
      qc.invalidateQueries({ queryKey: ['cand-lifecycle-me'] });
      nav(`/screening?req=${encodeURIComponent(res.reqId || '')}`);
    },
    onError: (e: any) => toast(e.message || 'Could not start screening', 'error'),
  });

  const openStartScreening = (cand: any) => {
    setScreenCand(cand);
    setScreenJobId(empJobs.find((j) => j.status === 'published')?.id || empJobs[0]?.id || '');
    setScreenStage('Screening in Progress');
    setScreenNotePreset('We loved your profile! Starting initial screening for this role.');
    setScreenNote('We loved your profile! Starting initial screening for this role.');
    setScreenInternalPreset('Strong technical skill fit — assign recruiter screening call.');
    setScreenInternalNote('Strong technical skill fit — assign recruiter screening call.');
  };

  const CANDIDATE_MSG_PRESETS = [
    'We loved your profile! Starting initial screening for this role.',
    'Thank you for your interest — our recruiting team is reviewing your experience and will reach out shortly.',
    'Congratulations! You have been shortlisted. Please watch your portal and email for scheduling details.',
    'We are initiating your screening call. Please keep your updated resume ready.',
    'Your profile is moving forward to the Hiring Manager evaluation stage.',
    '__custom__',
  ];

  const INTERNAL_REMARK_PRESETS = [
    'Strong technical skill fit — assign recruiter screening call.',
    'Matches core stack & notice period — fast-track for HM review.',
    'Good experience; verify hands-on depth during screening round.',
    'Check compensation expectations & location/relocation flexibility.',
    'Strong past employer pedigree — keep high priority.',
    '__custom__',
  ];

  const savedFiltersQ = useQuery({
    queryKey: ['ats-saved-filters'],
    queryFn: () => api.get('/ats/candidates/saved-filters'),
  });
  const savedFilters: any[] = savedFiltersQ.data?.data || [];

  const saveFilterMut = useMutation({
    mutationFn: () =>
      api.post('/ats/candidates/saved-filters', {
        name: customName.trim(),
        description: customDesc.trim(),
        filters: {
          q, city, country, employer, skill: skillInput, skill_mode: skillMode, skill_proficiency: skillProf,
          min_exp: minExp, max_exp: maxExp, max_notice_days: maxNotice, qualification,
          certification, language, work_mode: workMode, employment_type: empType,
          open_to_relocate: openRelocate, expected_salary_max: maxSalaryLpa,
          min_resume_score: minScore, min_completion: minCompletion, updated_within_days: updatedWithin,
          visibility, verified_only: verifiedOnly, featured_only: featuredOnly,
          has_resume: hasResume, has_github: hasGithub, has_linkedin: hasLinkedin,
          exclude_applied: excludeApplied, sort_by: sortBy,
        },
      }),
    onSuccess: (r) => {
      toast(r.message || 'Custom filter saved!', 'success');
      setSaveModalOpen(false);
      setCustomName('');
      setCustomDesc('');
      setActivePresetId(r.data?.id || null);
      qc.invalidateQueries({ queryKey: ['ats-saved-filters'] });
    },
    onError: (e: any) => toast(e.message || 'Could not save filter', 'error'),
  });

  const deleteFilterMut = useMutation({
    mutationFn: (id: string) => api.del(`/ats/candidates/saved-filters/${id}`),
    onSuccess: (r, id) => {
      toast(r.message || 'Custom filter removed', 'info');
      if (activePresetId === id) setActivePresetId(null);
      qc.invalidateQueries({ queryKey: ['ats-saved-filters'] });
    },
    onError: (e: any) => toast(e.message || 'Could not delete filter', 'error'),
  });

  const applySavedFilter = (preset: any) => {
    const f = preset.filters || {};
    setQ(f.q || '');
    setCity(f.city || '');
    setCountry(f.country || '');
    setEmployer(f.employer || '');
    setSkillInput(f.skill || '');
    setSkillMode(f.skill_mode === 'all' ? 'all' : 'any');
    setSkillProf(f.skill_proficiency || '');
    setMinExp(f.min_exp !== undefined && f.min_exp !== null ? String(f.min_exp) : '');
    setMaxExp(f.max_exp !== undefined && f.max_exp !== null ? String(f.max_exp) : '');
    setMaxNotice(f.max_notice_days !== undefined && f.max_notice_days !== null ? String(f.max_notice_days) : '');
    setQualification(f.qualification || '');
    setCertification(f.certification || '');
    setLanguage(f.language || '');
    setWorkMode(f.work_mode || '');
    setEmpType(f.employment_type || '');
    setOpenRelocate(!!f.open_to_relocate);
    setMaxSalaryLpa(f.expected_salary_max ? String(f.expected_salary_max) : '');
    setMinScore(f.min_resume_score !== undefined && f.min_resume_score !== null ? String(f.min_resume_score) : '');
    setMinCompletion(f.min_completion ? String(f.min_completion) : '');
    setUpdatedWithin(f.updated_within_days ? String(f.updated_within_days) : '');
    setVisibility(f.visibility || '');
    setVerifiedOnly(!!f.verified_only);
    setFeaturedOnly(!!f.featured_only);
    setHasResume(!!f.has_resume);
    setHasGithub(!!f.has_github);
    setHasLinkedin(!!f.has_linkedin);
    setExcludeApplied(!!f.exclude_applied);
    setSortBy(f.sort_by || 'score_desc');
    setActivePresetId(preset.id);
    toast(`Applied filter: ${preset.name}`, 'success');
  };

  const paramsObj: Record<string, string> = { sort_by: sortBy, skill_mode: skillMode };
  if (q.trim()) paramsObj.q = q.trim();
  if (city.trim()) paramsObj.city = city.trim();
  if (country.trim()) paramsObj.country = country.trim();
  if (employer.trim()) paramsObj.employer = employer.trim();
  if (skillInput.trim()) paramsObj.skill = skillInput.trim();
  if (skillProf) paramsObj.skill_proficiency = skillProf;
  if (minExp !== '') paramsObj.min_exp = minExp;
  if (maxExp !== '') paramsObj.max_exp = maxExp;
  if (maxNotice !== '') paramsObj.max_notice_days = maxNotice;
  if (qualification) paramsObj.qualification = qualification;
  if (certification.trim()) paramsObj.certification = certification.trim();
  if (language.trim()) paramsObj.language = language.trim();
  if (workMode) paramsObj.work_mode = workMode;
  if (empType) paramsObj.employment_type = empType;
  if (openRelocate) paramsObj.open_to_relocate = 'true';
  if (maxSalaryLpa !== '') paramsObj.expected_salary_max = String(Number(maxSalaryLpa) * 100000);
  if (minScore !== '') paramsObj.min_resume_score = minScore;
  if (minCompletion !== '') paramsObj.min_completion = minCompletion;
  if (updatedWithin !== '') paramsObj.updated_within_days = updatedWithin;
  if (visibility) paramsObj.visibility = visibility;
  if (verifiedOnly) paramsObj.verified_only = 'true';
  if (featuredOnly) paramsObj.featured_only = 'true';
  if (hasResume) paramsObj.has_resume = 'true';
  if (hasGithub) paramsObj.has_github = 'true';
  if (hasLinkedin) paramsObj.has_linkedin = 'true';
  if (excludeApplied) paramsObj.exclude_applied = 'true';

  const resolveAsset = (url?: string | null) => {
    if (!url) return null;
    if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
    if (url.startsWith('/api/')) return `${API_BASE.replace(/\/api\/v1\/?$/, '')}${url}`;
    return url;
  };

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'hs_avatar_changed') {
        qc.invalidateQueries({ queryKey: ['cand-search'] });
        qc.invalidateQueries({ queryKey: ['ats-cand-detail'] });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [qc]);

  const qs = new URLSearchParams(paramsObj).toString();
  const resQ = useQuery({
    queryKey: ['cand-search', qs],
    queryFn: () => api.get(`/ats/candidates/search?${qs}`),
    refetchOnWindowFocus: true,
  });
  const candidates: any[] = resQ.data?.data || [];

  const activeFilterCount = [
    city.trim(), country.trim(), employer.trim(), skillInput.trim(), skillProf,
    minExp, maxExp, maxNotice, qualification, certification.trim(), language.trim(),
    workMode, empType, openRelocate ? '1' : '', maxSalaryLpa, minScore, minCompletion,
    updatedWithin, visibility, verifiedOnly ? '1' : '', featuredOnly ? '1' : '',
    hasResume ? '1' : '', hasGithub ? '1' : '', hasLinkedin ? '1' : '', excludeApplied ? '1' : '',
  ].filter(Boolean).length;

  const resetAll = () => {
    setQ(''); setCity(''); setCountry(''); setEmployer(''); setSkillInput(''); setSkillMode('any'); setSkillProf('');
    setMinExp(''); setMaxExp(''); setMaxNotice(''); setQualification(''); setCertification(''); setLanguage('');
    setWorkMode(''); setEmpType(''); setOpenRelocate(false); setMaxSalaryLpa('');
    setMinScore(''); setMinCompletion(''); setUpdatedWithin(''); setVisibility('');
    setVerifiedOnly(false); setFeaturedOnly(false); setHasResume(false); setHasGithub(false);
    setHasLinkedin(false); setExcludeApplied(false); setSortBy('score_desc');
    setActivePresetId(null);
  };

  const toggleQuickSkill = (sk: string) => {
    const parts = skillInput.split(',').map((s) => s.trim()).filter(Boolean);
    const exists = parts.some((p) => p.toLowerCase() === sk.toLowerCase());
    const next = exists ? parts.filter((p) => p.toLowerCase() !== sk.toLowerCase()) : [...parts, sk];
    setSkillInput(next.join(', '));
  };

  const POPULAR_SKILLS = ['QA Automation', 'Playwright', 'Selenium', 'React', 'TypeScript', 'Python', 'FastAPI', 'AWS', 'Kubernetes', 'Machine Learning', 'SQL'];
  const QUICK_CITIES = ['Hyderabad', 'Bengaluru', 'Mumbai', 'Pune', 'Chennai', 'Remote'];

  return (
    <div className="space-y-4 w-full">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-saffron)' }}>Talent Discovery</div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>Candidate Search</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
            Filter by skills (ANY/ALL), experience, notice period, location, qualification, resume score &amp; verification status.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => setSaveModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition hover:opacity-90"
            style={{ backgroundColor: 'var(--hs-saffron)', borderColor: 'transparent', color: '#FFFFFF' }}
          >
            <Plus className="w-3.5 h-3.5" /> Save Custom Filter
          </button>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition"
            style={{ backgroundColor: showFilters ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-solid)', borderColor: showFilters ? 'var(--hs-saffron)' : 'var(--hs-border)', color: 'var(--hs-ink)' }}
          >
            <Filter className="w-3.5 h-3.5" /> Filters {activeFilterCount > 0 && `(${activeFilterCount})`}
          </button>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border text-xs font-bold outline-none"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
          >
            <option value="score_desc">Sort: Resume Score ↓</option>
            <option value="exp_desc">Sort: Experience ↓</option>
            <option value="exp_asc">Sort: Experience ↑</option>
            <option value="notice_asc">Sort: Notice Period ↑</option>
            <option value="recent">Sort: Recently Updated</option>
          </select>
          <div className="inline-flex rounded-lg p-0.5 border shrink-0" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            <button type="button" onClick={() => setViewMode('grid')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold" style={viewMode === 'grid' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}>
              <LayoutGrid className="w-3.5 h-3.5" /> Cards
            </button>
            <button type="button" onClick={() => setViewMode('table')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold" style={viewMode === 'table' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}>
              <List className="w-3.5 h-3.5" /> Table
            </button>
          </div>
        </div>
      </header>

      {/* Top Search & Recruiter Quick Presets */}
      <Card className="p-3 space-y-2.5">
        <div className="grid sm:grid-cols-12 gap-2.5 items-center">
          <div className="sm:col-span-9 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--hs-muted)' }} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search candidate name, skill, role, employer, or headline..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border outline-none"
              style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
            />
          </div>
          <div className="sm:col-span-3 flex items-center justify-end gap-2">
            <span className="text-xs font-mono-num font-bold" style={{ color: 'var(--hs-muted)' }}>
              {candidates.length} match(es)
            </span>
            {(q || activeFilterCount > 0) && (
              <button type="button" onClick={resetAll} className="text-[11px] font-bold underline" style={{ color: 'var(--hs-saffron)' }}>
                Reset All
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className="font-bold mr-1" style={{ color: 'var(--hs-muted)' }}>Team Saved Filters:</span>
          <button type="button" onClick={resetAll} className="px-2.5 py-1 rounded-full border font-semibold hover:opacity-80" style={{ backgroundColor: activeFilterCount === 0 && !q && !activePresetId ? 'var(--hs-ink)' : 'var(--hs-surface-alt)', color: activeFilterCount === 0 && !q && !activePresetId ? '#fff' : 'var(--hs-ink)', borderColor: 'var(--hs-border)' }}>
            All Candidates
          </button>
          {savedFilters.map((sf) => {
            const active = activePresetId === sf.id;
            return (
              <span
                key={sf.id}
                className="inline-flex items-center rounded-full border overflow-hidden transition"
                style={{
                  backgroundColor: active ? 'var(--hs-indigo-soft)' : 'var(--hs-surface-alt)',
                  borderColor: active ? 'var(--hs-indigo)' : 'var(--hs-border)',
                  color: active ? 'var(--hs-indigo)' : 'var(--hs-ink)',
                }}
                title={sf.description ? `${sf.description} (by ${sf.created_by})` : `Saved by ${sf.created_by}`}
              >
                <button
                  type="button"
                  onClick={() => applySavedFilter(sf)}
                  className="px-2.5 py-1 font-bold hover:opacity-80"
                >
                  {sf.name}
                </button>
                <button
                  type="button"
                  onClick={() => deleteFilterMut.mutate(sf.id)}
                  className="pr-2 pl-1 py-1 opacity-60 hover:opacity-100 hover:text-rose-600"
                  title="Remove saved filter"
                >
                  ×
                </button>
              </span>
            );
          })}
        </div>
      </Card>

      {/* Success Banner after initiating screening */}
      {lastReqBanner && (
        <div
          className="rounded-xl border px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
          style={{ backgroundColor: 'var(--hs-jade-soft)', borderColor: 'var(--hs-jade)', color: 'var(--hs-ink)' }}
        >
          <div className="flex items-center gap-2 flex-wrap">
            <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--hs-jade)' }} />
            <span>
              <strong>{lastReqBanner.name}</strong> moved to <strong>{lastReqBanner.stage}</strong> · Request ID{' '}
              <span className="font-mono-num font-extrabold">{lastReqBanner.reqId}</span> (synced to Candidate Portal).
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link to="/lifecycle-bgv" className="font-bold underline" style={{ color: 'var(--hs-jade)' }}>
              Open Onboarding &amp; BGV →
            </Link>
            <button type="button" onClick={() => setLastReqBanner(null)} className="opacity-60 hover:opacity-100 font-bold">×</button>
          </div>
        </div>
      )}

      <div className={`grid gap-4 items-start ${showFilters ? 'lg:grid-cols-12' : 'grid-cols-1'}`}>
        {/* Recruiter Filter Rail */}
        {showFilters && (
          <aside className="lg:col-span-3 lg:sticky lg:top-20">
            <Card className="p-4 space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-extrabold inline-flex items-center gap-1.5" style={{ color: 'var(--hs-ink)' }}>
                  <Filter className="w-3.5 h-3.5" style={{ color: 'var(--hs-saffron)' }} /> Refine Candidates
                </span>
                {activeFilterCount > 0 && (
                  <button type="button" onClick={resetAll} className="text-[11px] font-bold hover:underline" style={{ color: 'var(--hs-saffron)' }}>
                    Clear ({activeFilterCount})
                  </button>
                )}
              </div>

              {/* Location */}
              <div className="space-y-1.5">
                <label className="text-[10.5px] font-bold uppercase tracking-wider block" style={{ color: 'var(--hs-muted)' }}>Location / City</label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--hs-muted)' }} />
                  <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Hyderabad, Bengaluru" className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border outline-none" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }} />
                </div>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {QUICK_CITIES.map((ct) => (
                    <button key={ct} type="button" onClick={() => setCity(city === ct ? '' : ct)} className="px-2 py-0.5 rounded-md border text-[10px] font-semibold" style={{ backgroundColor: city === ct ? 'var(--hs-saffron-soft)' : 'transparent', borderColor: city === ct ? 'var(--hs-saffron)' : 'var(--hs-border)', color: 'var(--hs-ink)' }}>
                      {ct}
                    </button>
                  ))}
                </div>
              </div>

              {/* Multi-Skill Filter */}
              <div className="space-y-1.5 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="flex items-center justify-between">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Skills (comma-sep)</label>
                  <div className="inline-flex rounded-md border overflow-hidden text-[10px] font-bold" style={{ borderColor: 'var(--hs-border)' }}>
                    <button type="button" onClick={() => setSkillMode('any')} className="px-1.5 py-0.5" style={{ backgroundColor: skillMode === 'any' ? 'var(--hs-ink)' : 'transparent', color: skillMode === 'any' ? '#fff' : 'var(--hs-muted)' }}>ANY</button>
                    <button type="button" onClick={() => setSkillMode('all')} className="px-1.5 py-0.5" style={{ backgroundColor: skillMode === 'all' ? 'var(--hs-ink)' : 'transparent', color: skillMode === 'all' ? '#fff' : 'var(--hs-muted)' }}>ALL</button>
                  </div>
                </div>
                <input value={skillInput} onChange={(e) => setSkillInput(e.target.value)} placeholder="Playwright, Selenium, AWS" className="w-full px-2.5 py-1.5 rounded-lg border outline-none" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }} />
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {POPULAR_SKILLS.map((sk) => {
                    const active = skillInput.split(',').map((s) => s.trim().toLowerCase()).includes(sk.toLowerCase());
                    return (
                      <button key={sk} type="button" onClick={() => toggleQuickSkill(sk)} className="px-2 py-0.5 rounded-md border text-[10px] font-semibold" style={{ backgroundColor: active ? 'var(--hs-indigo-soft)' : 'transparent', borderColor: active ? 'var(--hs-indigo)' : 'var(--hs-border)', color: active ? 'var(--hs-indigo)' : 'var(--hs-muted)' }}>
                        {sk}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Experience Range */}
              <div className="space-y-1.5 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <label className="text-[10.5px] font-bold uppercase tracking-wider block" style={{ color: 'var(--hs-muted)' }}>Experience (Years)</label>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" min={0} placeholder="Min" value={minExp} onChange={(e) => setMinExp(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border outline-none font-mono-num" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
                  <input type="number" min={0} placeholder="Max" value={maxExp} onChange={(e) => setMaxExp(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border outline-none font-mono-num" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
                </div>
              </div>

              {/* Notice Period */}
              <div className="space-y-1.5 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <label className="text-[10.5px] font-bold uppercase tracking-wider block" style={{ color: 'var(--hs-muted)' }}>Max Notice Period</label>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { v: '', l: 'Any' },
                    { v: '0', l: 'Imm.' },
                    { v: '15', l: '≤15d' },
                    { v: '30', l: '≤30d' },
                    { v: '60', l: '≤60d' },
                    { v: '90', l: '≤90d' },
                  ].map((np) => (
                    <button key={np.l} type="button" onClick={() => setMaxNotice(np.v)} className="py-1 rounded-lg border text-[10.5px] font-bold" style={{ backgroundColor: maxNotice === np.v ? 'var(--hs-saffron)' : 'var(--hs-surface-alt)', color: maxNotice === np.v ? '#fff' : 'var(--hs-ink)', borderColor: 'transparent' }}>
                      {np.l}
                    </button>
                  ))}
                </div>
              </div>

              {/* Qualification & Resume Score */}
              <div className="grid grid-cols-2 gap-2 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider block" style={{ color: 'var(--hs-muted)' }}>Qualification</span>
                  <select value={qualification} onChange={(e) => setQualification(e.target.value)} className="w-full px-2 py-1.5 rounded-lg border outline-none font-semibold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <option value="">Any</option>
                    <option value="B.Tech">B.Tech</option>
                    <option value="M.Tech">M.Tech</option>
                    <option value="MCA">MCA</option>
                    <option value="MBA">MBA</option>
                    <option value="B.Sc">B.Sc</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider block" style={{ color: 'var(--hs-muted)' }}>Min Score</span>
                  <select value={minScore} onChange={(e) => setMinScore(e.target.value)} className="w-full px-2 py-1.5 rounded-lg border outline-none font-semibold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <option value="">Any</option>
                    <option value="70">70+</option>
                    <option value="80">80+</option>
                    <option value="85">85+</option>
                    <option value="90">90+</option>
                  </select>
                </label>
              </div>

              {/* Visibility, Quality & Sourcing Toggles */}
              <div className="space-y-2.5 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Country, Employer &amp; Certs</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <input value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Country (India)" className="px-2 py-1.5 rounded-lg border outline-none" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
                  <input value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="Language (Telugu)" className="px-2 py-1.5 rounded-lg border outline-none" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
                </div>
                <input value={employer} onChange={(e) => setEmployer(e.target.value)} placeholder="Current / Past Company…" className="w-full px-2.5 py-1.5 rounded-lg border outline-none" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
                <input value={certification} onChange={(e) => setCertification(e.target.value)} placeholder="Certification (ISTQB, AWS…)" className="w-full px-2.5 py-1.5 rounded-lg border outline-none" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
              </div>

              {/* Skill Proficiency & Job Preferences */}
              <div className="space-y-2 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Proficiency &amp; Preferences</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select value={skillProf} onChange={(e) => setSkillProf(e.target.value)} className="px-2 py-1.5 rounded-lg border outline-none font-semibold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <option value="">Any Level</option>
                    <option value="expert">Expert</option>
                    <option value="advanced">Advanced</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="beginner">Beginner</option>
                  </select>
                  <select value={workMode} onChange={(e) => setWorkMode(e.target.value)} className="px-2 py-1.5 rounded-lg border outline-none font-semibold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <option value="">Any Mode</option>
                    <option value="remote">Remote</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="office">On-Site</option>
                  </select>
                  <select value={empType} onChange={(e) => setEmpType(e.target.value)} className="px-2 py-1.5 rounded-lg border outline-none font-semibold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <option value="">Any Type</option>
                    <option value="full_time">Full-Time</option>
                    <option value="contract">Contract</option>
                    <option value="part_time">Part-Time</option>
                    <option value="internship">Internship</option>
                  </select>
                  <input type="number" min={0} placeholder="Max CTC (L)" value={maxSalaryLpa} onChange={(e) => setMaxSalaryLpa(e.target.value)} className="px-2 py-1.5 rounded-lg border outline-none font-mono-num" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }} />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select value={minCompletion} onChange={(e) => setMinCompletion(e.target.value)} className="px-2 py-1.5 rounded-lg border outline-none font-semibold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <option value="">Any Profile %</option>
                    <option value="70">Profile 70%+</option>
                    <option value="90">Profile 90%+</option>
                    <option value="100">100% Complete</option>
                  </select>
                  <select value={updatedWithin} onChange={(e) => setUpdatedWithin(e.target.value)} className="px-2 py-1.5 rounded-lg border outline-none font-semibold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <option value="">Updated Any Time</option>
                    <option value="7">Last 7 Days</option>
                    <option value="15">Last 15 Days</option>
                    <option value="30">Last 30 Days</option>
                    <option value="90">Last 90 Days</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <select value={visibility} onChange={(e) => setVisibility(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border outline-none font-semibold" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <option value="">All Visible Profiles</option>
                  <option value="public">Public Profiles Only</option>
                  <option value="recruiters_only">Recruiters-Only Profiles</option>
                </select>
                <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px] font-semibold">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} /> Verified</label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={featuredOnly} onChange={(e) => setFeaturedOnly(e.target.checked)} /> Featured</label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={openRelocate} onChange={(e) => setOpenRelocate(e.target.checked)} /> Relocate</label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={hasResume} onChange={(e) => setHasResume(e.target.checked)} /> Has Resume</label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={hasGithub} onChange={(e) => setHasGithub(e.target.checked)} /> GitHub</label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={hasLinkedin} onChange={(e) => setHasLinkedin(e.target.checked)} /> LinkedIn</label>
                </div>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-indigo-700 pt-1">
                  <input type="checkbox" checked={excludeApplied} onChange={(e) => setExcludeApplied(e.target.checked)} /> Exclude already applied here
                </label>
              </div>
            </Card>
          </aside>
        )}

        {/* Results Panel */}
        <div className={showFilters ? 'lg:col-span-9 space-y-4' : 'space-y-4'}>
          {candidates.length === 0 ? (
            <Card className="p-10 text-center space-y-2">
              <div className="text-sm font-bold" style={{ color: 'var(--hs-ink)' }}>No candidates match these filters</div>
              <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Try switching skill matching from ALL to ANY, widening experience range, or resetting filters.</p>
              <Button size="sm" variant="saffron" onClick={resetAll}>Reset Filters</Button>
            </Card>
          ) : viewMode === 'grid' ? (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {candidates.map((c: any) => (
                <Card key={c.id} hover onClick={() => setSelectedCandId(c.id)} className="p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {resolveAsset(c.avatar_url) ? (
                          <img
                            src={resolveAsset(c.avatar_url)!}
                            alt={c.full_name}
                            className="w-9 h-9 rounded-full object-cover border shrink-0"
                            style={{ borderColor: 'var(--hs-border)' }}
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold text-white shrink-0" style={{ background: 'linear-gradient(135deg, var(--hs-saffron), var(--hs-orchid))' }}>
                            {(c.full_name || 'C').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="font-bold text-sm truncate" style={{ color: 'var(--hs-ink)' }}>{c.full_name}</h3>
                          <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>
                            {c.city} · {c.total_experience_years} yrs{c.qualification ? ` · ${c.qualification}` : ''}
                          </div>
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
                  <div className="pt-2 border-t flex items-center justify-between gap-2 text-[11px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                    <span>Notice: <strong style={{ color: 'var(--hs-ink)' }}>{c.notice_period_days}d</strong></span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); openStartScreening(c); }}
                        className="px-2.5 py-1 rounded-lg font-extrabold text-[10.5px] text-white transition hover:opacity-90"
                        style={{ backgroundColor: 'var(--hs-saffron)' }}
                      >
                        Start Screening
                      </button>
                      <span className="font-bold" style={{ color: 'var(--hs-ink)' }}>Profile →</span>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full table-fixed text-xs text-left">
                  <thead>
                    <tr className="border-b uppercase text-[10.5px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)', backgroundColor: 'var(--hs-surface-alt)' }}>
                      <th className="px-4 py-2.5 w-[24%]">Candidate</th>
                      <th className="px-4 py-2.5 w-[18%]">Location &amp; Exp</th>
                      <th className="px-4 py-2.5 w-[26%]">Top Skills</th>
                      <th className="px-4 py-2.5 w-[9%] text-center">Notice</th>
                      <th className="px-4 py-2.5 w-[9%] text-right">Score</th>
                      <th className="px-4 py-2.5 w-[14%] text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                    {candidates.map((c: any) => (
                      <tr key={c.id} onClick={() => setSelectedCandId(c.id)} className="hover:bg-black/[0.03] cursor-pointer">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {resolveAsset(c.avatar_url) ? (
                              <img
                                src={resolveAsset(c.avatar_url)!}
                                alt={c.full_name}
                                className="w-8 h-8 rounded-full object-cover border shrink-0"
                                style={{ borderColor: 'var(--hs-border)' }}
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full flex items-center justify-center text-[10.5px] font-extrabold text-white shrink-0" style={{ background: 'linear-gradient(135deg, var(--hs-saffron), var(--hs-orchid))' }}>
                                {(c.full_name || 'C').slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-bold truncate hover:underline" style={{ color: 'var(--hs-ink)' }}>{c.full_name}</div>
                              <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>{c.headline}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 truncate">{c.city} · {c.total_experience_years} yrs</td>
                        <td className="px-4 py-2.5">
                          <div className="flex flex-wrap gap-1">{(c.skills || []).slice(0, 3).map((s: string) => <Badge key={s}>{s}</Badge>)}</div>
                        </td>
                        <td className="px-4 py-2.5 text-center font-mono-num">{c.notice_period_days}d</td>
                        <td className="px-4 py-2.5 text-right"><Badge tone="jade">{c.resume_score}/100</Badge></td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); openStartScreening(c); }}
                            className="px-2.5 py-1 rounded-lg font-extrabold text-[10.5px] text-white transition hover:opacity-90 whitespace-nowrap"
                            style={{ backgroundColor: 'var(--hs-saffron)' }}
                          >
                            Start Screening
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      </div>

      <CandidateDetailDrawer
        candidateId={selectedCandId}
        onClose={() => setSelectedCandId(null)}
        onStartScreening={(cand) => { setSelectedCandId(null); openStartScreening(cand); }}
      />

      {/* Right-to-Left Animated Slide-Over Drawer for Start Screening */}
      {screenCand && (
        <div
          className="fixed inset-0 z-[98] bg-slate-950/50 backdrop-blur-sm flex justify-end"
          onClick={() => setScreenCand(null)}
        >
          <style>{`
            @keyframes hsDrawerSlideLeft {
              from { transform: translateX(100%); opacity: 0.7; }
              to { transform: translateX(0); opacity: 1; }
            }
          `}</style>
          <div
            className="w-full max-w-lg h-full border-l shadow-2xl flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--hs-surface-solid)',
              borderColor: 'var(--hs-border)',
              color: 'var(--hs-ink)',
              animation: 'hsDrawerSlideLeft 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Drawer Header */}
            <div
              className="px-6 py-4 border-b flex items-center justify-between gap-3 shrink-0"
              style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
            >
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-saffron)' }}>
                  Initiate Recruitment &amp; Generate REQ-ID
                </div>
                <h3 className="text-lg font-extrabold truncate">Start Screening — {screenCand.full_name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setScreenCand(null)}
                className="w-8 h-8 rounded-full border bg-white hover:bg-slate-100 flex items-center justify-center shrink-0 font-bold"
                style={{ borderColor: 'var(--hs-border)' }}
                title="Close panel"
              >
                ×
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              {/* Candidate Summary Card */}
              <div className="p-3.5 rounded-2xl border flex items-center justify-between gap-3" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="flex items-center gap-3 min-w-0">
                  {resolveAsset(screenCand.avatar_url) ? (
                    <img
                      src={resolveAsset(screenCand.avatar_url)!}
                      alt={screenCand.full_name}
                      className="w-11 h-11 rounded-full object-cover border shrink-0"
                      style={{ borderColor: 'var(--hs-border)' }}
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full flex items-center justify-center text-xs font-extrabold text-white shrink-0" style={{ background: 'linear-gradient(135deg, var(--hs-saffron), var(--hs-orchid))' }}>
                      {(screenCand.full_name || 'C').slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm truncate" style={{ color: 'var(--hs-ink)' }}>{screenCand.full_name}</div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>
                      {screenCand.city} · {screenCand.total_experience_years} yrs · Notice {screenCand.notice_period_days}d
                    </div>
                  </div>
                </div>
                <Badge tone="jade">{screenCand.resume_score}/100</Badge>
              </div>

              <Select
                label="Target Job Opening"
                value={screenJobId}
                onChange={(e) => setScreenJobId(e.target.value)}
                options={
                  empJobs.length > 0
                    ? empJobs.map((j) => ({ value: j.id, label: `${j.title} (${j.city || 'Hybrid'} · ${j.status})` }))
                    : [{ value: '', label: screenCand.headline || 'General Talent Pipeline' }]
                }
              />

              <Select
                label="Initial Recruitment Stage"
                value={screenStage}
                onChange={(e) => setScreenStage(e.target.value)}
                options={[
                  { value: 'Shortlisted', label: 'Shortlisted' },
                  { value: 'Recruitment Initiated', label: 'Recruitment Initiated (Generate REQ-ID)' },
                  { value: 'Screening in Progress', label: 'Screening in Progress (Recommended)' },
                  { value: 'Interview Scheduled', label: 'Interview Scheduled' },
                ]}
              />

              {/* Candidate-Visible Message: Preset Dropdown + Custom Input */}
              <div className="space-y-2 p-3.5 rounded-2xl border" style={{ backgroundColor: 'var(--hs-jade-soft)', borderColor: 'color-mix(in srgb, var(--hs-jade) 35%, transparent)' }}>
                <label className="font-extrabold text-[11px] block" style={{ color: 'var(--hs-ink)' }}>
                  Candidate-Visible Message <span className="font-semibold" style={{ color: 'var(--hs-jade)' }}>(synced to Candidate Portal)</span>
                </label>
                <select
                  value={screenNotePreset}
                  onChange={(e) => {
                    const v = e.target.value;
                    setScreenNotePreset(v);
                    setScreenNote(v === '__custom__' ? '' : v);
                  }}
                  className="w-full px-3 py-2 rounded-xl border text-xs font-semibold bg-white outline-none"
                  style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                >
                  {CANDIDATE_MSG_PRESETS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt === '__custom__' ? '✎ Write a custom message…' : opt}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  value={screenNote}
                  onChange={(e) => {
                    setScreenNote(e.target.value);
                    if (screenNotePreset !== '__custom__' && e.target.value !== screenNotePreset) {
                      setScreenNotePreset('__custom__');
                    }
                  }}
                  placeholder="Type or customize the message sent to the candidate..."
                  className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none focus:ring-2 focus:ring-emerald-500/20"
                  style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                />
              </div>

              {/* Internal Recruiter Remarks: Preset Dropdown + Custom Input */}
              <div className="space-y-2 p-3.5 rounded-2xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <label className="font-extrabold text-[11px] block" style={{ color: 'var(--hs-ink)' }}>
                  Internal Recruiter Remarks <span className="font-semibold text-rose-700">(hidden from candidate)</span>
                </label>
                <select
                  value={screenInternalPreset}
                  onChange={(e) => {
                    const v = e.target.value;
                    setScreenInternalPreset(v);
                    setScreenInternalNote(v === '__custom__' ? '' : v);
                  }}
                  className="w-full px-3 py-2 rounded-xl border text-xs font-semibold bg-white outline-none"
                  style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                >
                  {INTERNAL_REMARK_PRESETS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt === '__custom__' ? '✎ Write custom internal remarks…' : opt}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  value={screenInternalNote}
                  onChange={(e) => {
                    setScreenInternalNote(e.target.value);
                    if (screenInternalPreset !== '__custom__' && e.target.value !== screenInternalPreset) {
                      setScreenInternalPreset('__custom__');
                    }
                  }}
                  placeholder="Confidential notes for recruiters & hiring managers only..."
                  className="w-full px-3 py-2 rounded-xl border text-xs bg-white outline-none focus:ring-2 focus:ring-indigo-500/20"
                  style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                />
              </div>

              <div className="text-[11px] px-3 py-2.5 rounded-xl border" style={{ backgroundColor: 'var(--hs-indigo-soft)', borderColor: 'var(--hs-border)', color: 'var(--hs-indigo)' }}>
                Automatically generates a unique <strong>Recruitment Request ID</strong>, prevents duplicates, sends an instant notification &amp; status update to the <strong>Candidate Portal</strong>, and adds them to <strong>Onboarding &amp; BGV</strong>.
              </div>
            </div>

            {/* Sticky Drawer Footer */}
            <div
              className="px-6 py-4 border-t flex items-center justify-end gap-2 shrink-0"
              style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
            >
              <Button variant="outline" size="sm" onClick={() => setScreenCand(null)}>Cancel</Button>
              <Button variant="saffron" size="sm" loading={startScreeningMut.isPending} onClick={() => startScreeningMut.mutate()}>
                <CheckCircle2 className="w-3.5 h-3.5" /> Start Screening &amp; Create REQ-ID
              </Button>
            </div>
          </div>
        </div>
      )}

      <Modal open={saveModalOpen} title="Save Custom Filter for Hiring Team" onClose={() => setSaveModalOpen(false)}>
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-xl border space-y-1" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            <div className="font-bold" style={{ color: 'var(--hs-ink)' }}>Current Filter Criteria Snapshot</div>
            <div className="flex flex-wrap gap-1.5" style={{ color: 'var(--hs-muted)' }}>
              {q && <Badge tone="indigo">Query: {q}</Badge>}
              {city && <Badge tone="jade">City: {city}</Badge>}
              {skillInput && <Badge tone="saffron">Skills ({skillMode.toUpperCase()}): {skillInput}</Badge>}
              {(minExp || maxExp) && <Badge tone="neutral">Exp: {minExp || 0}–{maxExp || '∞'}y</Badge>}
              {maxNotice && <Badge tone="orchid">Notice ≤{maxNotice}d</Badge>}
              {qualification && <Badge tone="neutral">{qualification}</Badge>}
              {minScore && <Badge tone="jade">Score ≥{minScore}</Badge>}
              {verifiedOnly && <Badge tone="jade">Verified Only</Badge>}
              {visibility && <Badge tone="neutral">{visibility}</Badge>}
              {!q && activeFilterCount === 0 && <span>No active constraints (saves default view)</span>}
            </div>
          </div>
          <Input label="Custom Filter Name" placeholder="e.g. Senior QA Leads — Hyderabad" value={customName} onChange={(e) => setCustomName(e.target.value)} required />
          <Input label="Description (optional)" placeholder="Who should use this saved view?" value={customDesc} onChange={(e) => setCustomDesc(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setSaveModalOpen(false)}>Cancel</Button>
            <Button variant="saffron" size="sm" disabled={customName.trim().length < 2} loading={saveFilterMut.isPending} onClick={() => saveFilterMut.mutate()}>
              Save &amp; Share with Team
            </Button>
          </div>
        </div>
      </Modal>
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
  const bpQ = useQuery({ queryKey: ['emp-org-blueprint'], queryFn: () => api.get('/employers/org-blueprint') });
  const bpDepartments: any[] = bpQ.data?.data?.departments || [];
  const bpDeptCount = bpDepartments.length;
  const bpDeptEnabled = bpDepartments.filter((d: any) => d.enabled).length;
  const bpRoleCount = bpDepartments.reduce((s: number, d: any) => s + (d.roles || []).length, 0);
  const bpRoleEnabled = bpDepartments.reduce((s: number, d: any) => s + (d.enabled ? (d.roles || []).filter((r: any) => r.enabled).length : 0), 0);
  const bpMappedCount = bpDepartments.reduce((s: number, d: any) => s + (d.roles || []).reduce((s2: number, r: any) => s2 + (r.assigned_employees || []).length, 0), 0);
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

  const deleteMemberMut = useMutation({
    mutationFn: (memberId: string) => api.del(`/employers/team/${memberId}`),
    onSuccess: (r: any) => {
      toast(r?.message || 'Role removed from Org Flow', 'info');
      qc.invalidateQueries({ queryKey: ['emp-team'] });
      qc.invalidateQueries({ queryKey: ['emp-team-sec'] });
      qc.invalidateQueries({ queryKey: ['emp-departments'] });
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
      id: 'L2', code: 'L2', name: 'HR & TA Leadership',
      positionDesc: 'TA Directors & HR Managers · Offers, approvals, onboarding & compliance',
      roles: ['ta_director', 'hr_manager'], defaultInviteRole: 'hr_manager',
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
    {
      id: 'DEPT', code: 'ORG', name: 'IT, Ops & All Employees',
      positionDesc: 'IT Team, Security/IAM, Helpdesk, HR Ops & all other department employees',
      roles: ['it_admin', 'it_security', 'it_helpdesk', 'hr_ops', 'employee'], defaultInviteRole: 'it_admin',
      accent: '#0891B2', soft: 'rgba(8,145,178,0.12)',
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
    LEVELS.find((l) => l.roles.includes(roleCode)) ||
    LEVELS.find((l) => l.id === 'DEPT') ||
    LEVELS[LEVELS.length - 1];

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

      {/* Plan Role-Based License Quota & Org Counts Grid */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge tone={isCompanyVerified ? 'jade' : 'rose'} dot>
              {isCompanyVerified ? 'Verified by Master Admin — Creation Enabled' : 'Pending Master Admin Verification — Creation Locked'}
            </Badge>
            <Badge tone="indigo">{planName}</Badge>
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
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {/* Org Blueprint Live Counts */}
          <div className="rounded-xl border p-3 space-y-0.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Departments</div>
            <div className="text-xl font-black font-mono-num" style={{ color: '#4F46E5' }}>{bpDeptCount}</div>
            <div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{bpDeptEnabled} active</div>
          </div>
          <div className="rounded-xl border p-3 space-y-0.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Roles</div>
            <div className="text-xl font-black font-mono-num" style={{ color: '#0EA5E9' }}>{bpRoleCount}</div>
            <div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{bpRoleEnabled} enabled</div>
          </div>
          <div className="rounded-xl border p-3 space-y-0.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Employees</div>
            <div className="text-xl font-black font-mono-num" style={{ color: '#10B981' }}>{members.length}</div>
            <div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{bpMappedCount} mapped in tree</div>
          </div>

          {/* License Seat Quotas */}
          {(['company_owner', 'ta_director', 'recruiter'] as const).map((k) => {
            const rl = roleLicenses?.[k];
            if (!rl) return null;
            return (
              <div
                key={k}
                className="rounded-xl border p-3 space-y-0.5"
                style={{
                  backgroundColor: rl.at_limit ? 'var(--hs-rose-soft)' : 'var(--hs-surface-alt)',
                  borderColor: rl.at_limit ? 'var(--hs-rose)' : 'var(--hs-border)',
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider truncate" style={{ color: 'var(--hs-muted)' }}>{rl.label}</span>
                  <span className="font-mono-num text-[9px] font-extrabold opacity-70 shrink-0">{rl.key_prefix}</span>
                </div>
                <div className="text-xl font-black font-mono-num">
                  {rl.used_seats}/{rl.licensed_seats === -1 ? '∞' : rl.licensed_seats}
                </div>
                <div className="text-[10px]" style={{ color: rl.at_limit ? 'var(--hs-rose)' : 'var(--hs-muted)' }}>
                  {rl.at_limit ? 'Limit reached' : 'Seats used'}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {viewMode !== 'orgflow' && (
        <>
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
          const count = members.filter((m) => getLevelMeta(m.role_code).id === l.id).length;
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
        </>
      )}

      {viewMode === 'orgflow' ? (
        /* DYNAMIC DEPARTMENT & ROLES BLUEPRINT ORG FLOW */
        (() => {
          const rootLvl = LEVELS[0];
          const rootMembers = filteredMembers.filter((m) => rootLvl.roles.includes(m.role_code));
          const ownerNode = (
            <div className="flex flex-col items-center">
              <div
                className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest mb-2 px-2.5 py-0.5 rounded-full border"
                style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: rootLvl.accent, color: rootLvl.accent }}
              >
                {rootLvl.code} · {rootLvl.name}
              </div>
              {rootMembers.length > 0 ? (
                <div className="flex items-center justify-center gap-3 flex-wrap">
                  {rootMembers.map((m) => (
                    <div
                      key={m.id}
                      className="w-72 rounded-xl border p-3.5 flex items-center justify-between gap-2 shadow-sm"
                      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: rootLvl.accent }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center font-extrabold text-xs text-white shrink-0"
                          style={{ backgroundColor: rootLvl.accent }}
                        >
                          {(m.full_name || 'O').slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-xs truncate">{m.full_name}</div>
                          <div className="text-[10.5px] font-semibold truncate" style={{ color: rootLvl.accent }}>
                            {m.title || roleLabel(m.role_code)}
                          </div>
                          <div className="text-[10px] truncate" style={{ color: 'var(--hs-muted)' }}>{m.email}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditMember(m)}
                        className="p-1.5 rounded-md border hover:opacity-80 shrink-0"
                        style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
                        title="Edit Owner / Admin"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-5 py-3 rounded-xl border border-dashed text-xs font-semibold" style={{ borderColor: rootLvl.accent, color: rootLvl.accent }}>
                  Owner &amp; Admin
                </div>
              )}
            </div>
          );
          return <OrgBlueprintFlow ownerNode={ownerNode} />;
        })()
      ) : viewMode === 'hierarchy' ? (
        /* ORG HIERARCHY BY LEVEL & POSITION */
        <div className="relative pl-5 space-y-4">
          <span className="absolute left-[7px] top-4 bottom-4 w-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-border)' }} />
          {visibleLevels.map((lvl) => {
            const tierMembers = filteredMembers.filter((m) => getLevelMeta(m.role_code).id === lvl.id);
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
  const roles: string[] = user?.roles || [];
  const canResetOthers = roles.some((r) => ['employer_owner', 'employer_admin', 'hr_manager', 'master_super_admin', 'platform_admin'].includes(r));
  const [section, setSection] = useState<'company' | 'scheduling' | 'access' | 'security' | 'change_password' | 'reset_team_passwords'>('company');
  const policyQ = useQuery({ queryKey: ['emp-sched-policy'], queryFn: () => api.get('/jobs/employer/schedule-policy') });
  const policy = policyQ.data?.data;

  const navItems: { id: 'company' | 'scheduling' | 'access' | 'security' | 'change_password' | 'reset_team_passwords'; label: string; desc: string; icon: React.ReactNode }[] = [
    { id: 'company', label: 'Company & Branding', desc: 'Logo, legal IDs & profile', icon: <Building2 className="w-4 h-4" /> },
    { id: 'scheduling', label: 'Publishing & Schedule Plan', desc: 'Plan limits & go-live rules', icon: <CalendarClock className="w-4 h-4" /> },
    { id: 'access', label: 'Roles & Team Access', desc: 'RBAC seat overview', icon: <Users className="w-4 h-4" /> },
    { id: 'security', label: 'Account Security', desc: 'Account status & MFA', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'change_password', label: 'Change My Password', desc: 'Update your login password', icon: <KeyRound className="w-4 h-4" /> },
    ...(canResetOthers
      ? [{ id: 'reset_team_passwords' as const, label: 'Reset Team Passwords', desc: 'Manage dept admin logins', icon: <Users className="w-4 h-4" /> }]
      : []),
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
          {section === 'security' && <AccountSecuritySection mode="overview" />}
          {section === 'change_password' && <AccountSecuritySection mode="change_password" />}
          {section === 'reset_team_passwords' && canResetOthers && <AccountSecuritySection mode="reset_team" />}
        </div>
      </div>
    </div>
  );
};

const AccountSecuritySection: React.FC<{ mode: 'overview' | 'change_password' | 'reset_team' }> = ({ mode }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const roles: string[] = user?.roles || [];
  const canResetOthers = roles.some((r) => ['employer_owner', 'employer_admin', 'hr_manager', 'master_super_admin', 'platform_admin'].includes(r));

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const [teamSearch, setTeamSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [rowPasswords, setRowPasswords] = useState<Record<string, string>>({});
  const [rowVisible, setRowVisible] = useState<Record<string, boolean>>({});
  const [rowSavingId, setRowSavingId] = useState<string | null>(null);

  const teamQ = useQuery({
    queryKey: ['emp-team-sec'],
    queryFn: () => api.get('/employers/team'),
    enabled: canResetOthers,
  });
  const members: any[] = teamQ.data?.data?.members || teamQ.data?.data || [];
  const departmentOptions = Array.from(
    new Set(
      members
        .map((m: any) => String(m.department_name || m.department || '').trim())
        .filter(Boolean)
    )
  ).sort();
  const filteredMembers = members.filter((m: any) => {
    const dept = String(m.department_name || m.department || '').trim();
    if (deptFilter !== 'all' && dept !== deptFilter) return false;
    const q = teamSearch.trim().toLowerCase();
    if (!q) return true;
    return [m.full_name, m.email, m.role_code, dept]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw.length < 8) {
      toast('New password must be at least 8 characters.', 'error');
      return;
    }
    if (newPw !== confirmPw) {
      toast('New password and confirm password do not match.', 'error');
      return;
    }
    setSavingPw(true);
    try {
      const r = await api.post('/auth/change-password', { current_password: currentPw, new_password: newPw });
      toast(r?.message || 'Password updated successfully!', 'success');
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
    } catch (err: any) {
      toast(err?.message || 'Could not change password.', 'error');
    } finally {
      setSavingPw(false);
    }
  };

  const handleResetRowPassword = async (uid: string, label: string) => {
    const pw = rowPasswords[uid] || '';
    if (pw.length < 8) {
      toast('New password must be at least 8 characters.', 'error');
      return;
    }
    setRowSavingId(uid);
    try {
      const r = await api.post(`/employers/members/${uid}/reset-password`, { new_password: pw });
      toast(r?.message || `Password reset for ${label}. Email notification sent.`, 'success');
      setRowPasswords((prev) => ({ ...prev, [uid]: '' }));
    } catch (err: any) {
      toast(err?.message || 'Could not reset password.', 'error');
    } finally {
      setRowSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {mode === 'overview' && (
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
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>All employer portal endpoints enforce RBAC, company-level tenant isolation, and immutable audit logging.</p>
        </Card>
      )}

      {mode === 'change_password' && (
        <Card className="p-6 space-y-4">
          <div>
            <h3 className="font-bold text-sm flex items-center gap-2"><KeyRound className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} /> Change My Password</h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Update the password for your account ({user?.email}).</p>
          </div>
          <form onSubmit={handleChangeOwnPassword} className="grid sm:grid-cols-3 gap-3 text-xs items-end">
            <Input label="Current Password" type="password" placeholder="Enter current password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} required />
            <Input label="New Password (min 8)" type="password" placeholder="Enter new password" value={newPw} onChange={(e) => setNewPw(e.target.value)} required />
            <Input label="Confirm New Password" type="password" placeholder="Re-enter new password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} required />
            <div className="sm:col-span-3 flex justify-end">
              <Button size="sm" variant="saffron" type="submit" loading={savingPw}>Update My Password</Button>
            </div>
          </form>
        </Card>
      )}

      {mode === 'reset_team' && canResetOthers && (
        <Card className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2.5">
            <div className="min-w-0">
              <h3 className="font-bold text-sm flex items-center gap-2"><Users className="w-4 h-4 text-indigo-600 shrink-0" /> Reset Department Admin / Team Password</h3>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                Reset logins for any team member. Existing passwords are one-way hashed (encrypted) and cannot be revealed.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                aria-label="Filter by department"
                className="px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold bg-white outline-none max-w-[165px]"
                style={{ borderColor: 'var(--hs-border)' }}
              >
                <option value="all">All Departments</option>
                {departmentOptions.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={teamSearch}
                  onChange={(e) => setTeamSearch(e.target.value)}
                  placeholder="Search member..."
                  className="pl-7 pr-2.5 py-1.5 rounded-lg border text-[11px] bg-white outline-none w-40 sm:w-44"
                  style={{ borderColor: 'var(--hs-border)' }}
                />
              </div>
              <Badge tone="indigo">{filteredMembers.length}</Badge>
            </div>
          </div>

          <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--hs-border)' }}>
            <table className="w-full table-fixed text-[11px]">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-wider font-extrabold" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>
                  <th className="py-2 px-2.5 border-b w-[28%]" style={{ borderColor: 'var(--hs-border)' }}>Member / Email</th>
                  <th className="py-2 px-2 border-b w-[15%]" style={{ borderColor: 'var(--hs-border)' }}>Role</th>
                  <th className="py-2 px-2 border-b w-[14%]" style={{ borderColor: 'var(--hs-border)' }}>Department</th>
                  <th className="py-2 px-2 border-b w-[13%]" style={{ borderColor: 'var(--hs-border)' }}>Existing</th>
                  <th className="py-2 px-2 border-b w-[20%]" style={{ borderColor: 'var(--hs-border)' }}>New Password</th>
                  <th className="py-2 px-2.5 border-b w-[10%] text-right" style={{ borderColor: 'var(--hs-border)' }}>Action</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {teamQ.isLoading ? (
                  <tr><td colSpan={6} className="py-6 text-center" style={{ color: 'var(--hs-muted)' }}>Loading team members...</td></tr>
                ) : filteredMembers.length === 0 ? (
                  <tr><td colSpan={6} className="py-6 text-center" style={{ color: 'var(--hs-muted)' }}>No matching team members found.</td></tr>
                ) : (
                  filteredMembers.map((m: any) => {
                    const uid = String(m.user_id || m.id);
                    const name = m.full_name || m.email || 'Member';
                    const initials = name.split(' ').filter(Boolean).slice(0, 2).map((w: string) => w[0].toUpperCase()).join('');
                    const pwVal = rowPasswords[uid] || '';
                    const isVis = !!rowVisible[uid];
                    const roleLabel = String(m.role_code || '').replace(/_/g, ' ') || 'Member';
                    const deptLabel = m.department_name || m.department || '—';
                    return (
                      <tr key={uid} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2 px-2.5 align-middle">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 font-extrabold text-[9.5px] inline-flex items-center justify-center shrink-0">
                              {initials}
                            </span>
                            <div className="min-w-0">
                              <div className="font-bold truncate leading-tight">{name}</div>
                              <div className="font-mono-num text-[10px] truncate" style={{ color: 'var(--hs-muted)' }} title={m.email}>{m.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2 px-2 align-middle">
                          <Badge tone={m.role_code === 'employer_owner' ? 'saffron' : m.role_code === 'employer_admin' ? 'indigo' : 'neutral'}>
                            <span className="truncate block max-w-full">{roleLabel}</span>
                          </Badge>
                        </td>
                        <td className="py-2 px-2 align-middle truncate" style={{ color: 'var(--hs-muted)' }} title={deptLabel}>
                          {deptLabel}
                        </td>
                        <td className="py-2 px-2 align-middle">
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-mono-num text-[10px] border border-slate-200"
                            title="Passwords are stored as one-way encrypted hashes and cannot be viewed in plain text."
                          >
                            ••••••••
                          </span>
                        </td>
                        <td className="py-2 px-2 align-middle">
                          <div className="relative">
                            <input
                              type={isVis ? 'text' : 'password'}
                              value={pwVal}
                              onChange={(e) => setRowPasswords((prev) => ({ ...prev, [uid]: e.target.value }))}
                              placeholder="Min 8 chars"
                              className="w-full pr-6 pl-2 py-1 rounded-md border text-[11px] bg-white outline-none focus:border-indigo-400"
                              style={{ borderColor: 'var(--hs-border)' }}
                            />
                            <button
                              type="button"
                              onClick={() => setRowVisible((prev) => ({ ...prev, [uid]: !prev[uid] }))}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                              title={isVis ? 'Hide password' : 'Show password'}
                            >
                              {isVis ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            </button>
                          </div>
                        </td>
                        <td className="py-2 px-2.5 align-middle text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            loading={rowSavingId === uid}
                            disabled={pwVal.length < 8 || rowSavingId === uid}
                            onClick={() => handleResetRowPassword(uid, name)}
                          >
                            Reset
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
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
      <PageHeader title="Billing & Plans" subtitle="Manage your active ATS + HRMS plan, upgrades, and invoices." />

      <PlanUpgradeSection />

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
  const qc = useQueryClient();
  const { toast } = useToast();
  const aiQ = useQuery({ queryKey: ['ai-stat'], queryFn: () => api.get('/ai/status') });
  const zoomQ = useQuery({ queryKey: ['emp-zoom-integration'], queryFn: () => api.get('/employers/lifecycle/integrations/zoom') });
  const zoom = zoomQ.data?.data || { connected: false };

  const [zForm, setZForm] = useState({
    account_id: '',
    client_id: '',
    client_secret: '',
    host_email: '',
    passcode_required: true,
    waiting_room: true,
  });

  useEffect(() => {
    if (zoom.connected) {
      setZForm((p) => ({
        ...p,
        account_id: zoom.account_id || '',
        client_id: zoom.client_id || '',
        host_email: zoom.host_email || '',
        passcode_required: zoom.passcode_required !== false,
        waiting_room: zoom.waiting_room !== false,
        client_secret: '',
      }));
    }
  }, [zoom.connected, zoom.account_id, zoom.client_id, zoom.host_email]);

  const saveZoomMut = useMutation({
    mutationFn: () => api.put('/employers/lifecycle/integrations/zoom', zForm),
    onSuccess: (r) => {
      toast(r.message, 'success');
      setZForm((p) => ({ ...p, client_secret: '' }));
      qc.invalidateQueries({ queryKey: ['emp-zoom-integration'] });
    },
    onError: (e: any) => toast(e.message || 'Could not connect Zoom', 'error'),
  });

  const disconnectZoomMut = useMutation({
    mutationFn: () => api.del('/employers/lifecycle/integrations/zoom'),
    onSuccess: (r) => {
      toast(r.message, 'info');
      qc.invalidateQueries({ queryKey: ['emp-zoom-integration'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Integrations & AI Providers" subtitle="Employer-only integrations (Zoom Video Conferencing) and live credential readiness checks." />

      {/* Employer-Only Zoom Video Integration */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold" style={{ color: 'var(--hs-ink)' }}>Zoom Video Conferencing (Employer Only)</h2>
              <Badge tone={zoom.connected ? 'jade' : 'saffron'}>
                {zoom.connected ? 'Connected' : 'Not Connected'}
              </Badge>
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
              Required to schedule Level 1 Zoom interviews from <strong>Evaluate → Screening</strong>. Credentials are encrypted/masked and strictly restricted to Employer Admins.
            </p>
          </div>
          {zoom.connected && (
            <Button size="sm" variant="danger" loading={disconnectZoomMut.isPending} onClick={() => disconnectZoomMut.mutate()}>
              Disconnect Zoom
            </Button>
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <Input label="Zoom Account ID" placeholder="e.g. Acct_KAL1_9x2K" value={zForm.account_id} onChange={(e) => setZForm({ ...zForm, account_id: e.target.value })} />
          <Input label="OAuth Client ID" placeholder="e.g. Client_8a3f92" value={zForm.client_id} onChange={(e) => setZForm({ ...zForm, client_id: e.target.value })} />
          <Input
            label={`Client Secret ${zoom.has_secret ? `(${zoom.secret_masked})` : ''}`}
            type="password"
            placeholder={zoom.has_secret ? 'Leave blank to keep saved secret' : 'Enter Zoom Client Secret'}
            value={zForm.client_secret}
            onChange={(e) => setZForm({ ...zForm, client_secret: e.target.value })}
          />
          <Input label="Default Host Email" placeholder="recruiting@company.in" value={zForm.host_email} onChange={(e) => setZForm({ ...zForm, host_email: e.target.value })} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
              <input type="checkbox" checked={zForm.passcode_required} onChange={(e) => setZForm({ ...zForm, passcode_required: e.target.checked })} />
              Require meeting passcode
            </label>
            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
              <input type="checkbox" checked={zForm.waiting_room} onChange={(e) => setZForm({ ...zForm, waiting_room: e.target.checked })} />
              Enable waiting room
            </label>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Link to="/screening"><Button size="sm" variant="outline">Open Screening Workbench →</Button></Link>
            {!zoom.connected && (
              <Button
                size="sm"
                variant="saffron"
                loading={saveZoomMut.isPending}
                onClick={() => {
                  const demoPayload = {
                    account_id: 'DEMO_SANDBOX_ACCT_01',
                    client_id: 'DEMO_SANDBOX_CLIENT_01',
                    client_secret: 'DemoSandboxSecret2026',
                    host_email: 'demo-sandbox@kalaveda.example.in',
                    passcode_required: true,
                    waiting_room: true,
                  };
                  setZForm(demoPayload);
                  api.put('/employers/lifecycle/integrations/zoom', demoPayload).then((r) => {
                    toast('Demo / Sandbox Zoom connected for testing!', 'success');
                    qc.invalidateQueries({ queryKey: ['emp-zoom-integration'] });
                  }).catch((e: any) => toast(e.message || 'Could not enable Demo Zoom', 'error'));
                }}
              >
                Use Demo Zoom (Test Mode)
              </Button>
            )}
            <Button
              size="sm"
              variant="jade"
              disabled={!zForm.account_id.trim() || !zForm.client_id.trim() || !zForm.host_email.trim()}
              loading={saveZoomMut.isPending}
              onClick={() => saveZoomMut.mutate()}
            >
              {zoom.connected ? 'Update Zoom Config' : 'Connect Zoom Account'}
            </Button>
          </div>
        </div>
      </Card>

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
