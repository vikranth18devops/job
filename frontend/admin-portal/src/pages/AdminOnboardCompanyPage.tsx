import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, ArrowRight, Building2, Check, CheckCircle2, Copy, Eye, EyeOff,
  FileCheck2, Globe, KeyRound, Lock, MapPin, Plus, RefreshCw, ShieldCheck,
  Sparkles, UserCheck, X,
} from 'lucide-react';
import {
  api, Badge, Button, CompanyLogo, Input, Select, Textarea, useAuth, useToast,
} from '@hiresphere/shared-ui';
import { MasterAuthModal } from '../components/MasterAuthModal';

type StepId = 'identity' | 'locations' | 'owner' | 'license';

const STEPS: { id: StepId; label: string; desc: string; icon: React.ReactNode }[] = [
  { id: 'identity', label: 'Identity & Brand', desc: 'Name, code & visual branding', icon: <Building2 className="w-4 h-4" /> },
  { id: 'locations', label: 'HQ, Culture & Legal', desc: 'Address, GST/CIN & teams', icon: <Globe className="w-4 h-4" /> },
  { id: 'owner', label: 'Owner Account', desc: 'Primary ATS login credentials', icon: <UserCheck className="w-4 h-4" /> },
  { id: 'license', label: 'Verify & License', desc: 'Plan tier, seats & launch', icon: <KeyRound className="w-4 h-4" /> },
];

const BRAND_SWATCHES = ['#0095EB', '#0F172A', '#4F46E5', '#059669', '#D97706', '#E11D48', '#7C3AED', '#0D9488'];

const BENEFIT_PRESETS = ['Health Insurance', 'ESOPs', 'Hybrid Work', 'Learning Budget', 'Flexible Hours', 'Annual Bonus', 'Wellness Stipend', 'Parental Leave'];

const TIER_CARDS = [
  {
    id: 'company_starter',
    name: 'Starter',
    badge: 'Small Teams',
    seats: 5,
    jobs: 10,
    days: 365,
    desc: 'For emerging startups & single-team hiring.',
  },
  {
    id: 'company_growth',
    name: 'Growth',
    badge: 'Recommended',
    seats: 15,
    jobs: 40,
    days: 365,
    desc: 'Balanced ATS scale for growing product orgs.',
  },
  {
    id: 'company_enterprise',
    name: 'Enterprise',
    badge: 'Unlimited',
    seats: -1,
    jobs: -1,
    days: 365,
    desc: 'Unlimited recruiters, active jobs & SLA support.',
  },
];

function generateStrongPassword(length = 14) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%&*';
  const pool = upper + lower + digits + special;
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(special)];
  while (chars.length < length) chars.push(pick(pool));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export const AdminOnboardCompanyPage: React.FC = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const isMaster = !!user?.roles?.includes('master_super_admin');

  const [step, setStep] = useState<StepId>('identity');
  const [showOwnerPw, setShowOwnerPw] = useState(true);
  const [deptInput, setDeptInput] = useState('');
  const [benefitInput, setBenefitInput] = useState('');
  const [masterGate, setMasterGate] = useState<{ label: string; run: () => void } | null>(null);
  const [createdResult, setCreatedResult] = useState<any | null>(null);

  const [liveTiers, setLiveTiers] = useState<any[]>(TIER_CARDS);
  useEffect(() => {
    api.get('/licenses/pricing-catalog')
      .then((r) => {
        if (Array.isArray(r?.data) && r.data.length > 0) setLiveTiers(r.data);
      })
      .catch(() => {});
  }, []);

  const [ob, setOb] = useState({
    company_name: '',
    company_code: '',
    industry: 'SaaS & Enterprise',
    city: 'Bengaluru',
    country: 'India',
    company_size: '50-250',
    founded_year: '',
    phone: '',
    address: '',
    website: '',
    tagline: '',
    description: '',
    culture: '',
    benefits: ['Health Insurance', 'Hybrid Work'] as string[],
    departments: ['Engineering', 'Talent'] as string[],
    branch_name: '',
    logo_url: '',
    brand_color: '#0095EB',
    gst_number: '',
    cin_number: '',
    verification_notes: '',
    license_notes: '',
    owner_full_name: '',
    owner_email: '',
    owner_mobile: '',
    owner_password: 'HireSphere@2026!',
    verify_immediately: false,
    issue_license: false,
    license_tier: 'company_growth',
    billing_cycle: 'quarterly' as 'monthly' | 'quarterly' | 'half_yearly' | 'annual',
    max_recruiter_seats: 15,
    max_active_jobs: 40,
    validity_days: 90,
    payment_method: 'upi',
    payment_amount_inr: 16999,
    payment_reference: '',
    payment_payer: '',
  });

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  const checks = useMemo(() => ({
    identity: ob.company_name.trim().length >= 2,
    locations: ob.city.trim().length >= 2 && ob.country.trim().length >= 2,
    owner: ob.owner_full_name.trim().length >= 2 && ob.owner_email.includes('@') && ob.owner_password.length >= 8,
    license: !ob.issue_license || !!ob.license_tier,
  }), [ob]);

  const completedCount = Object.values(checks).filter(Boolean).length;
  const readyToSubmit = checks.identity && checks.owner;

  const onboardMut = useMutation({
    mutationFn: () =>
      api.post('/admin/employers/onboard', {
        company_name: ob.company_name.trim(),
        company_code: ob.company_code.trim() || undefined,
        industry: ob.industry,
        city: ob.city,
        country: ob.country,
        company_size: ob.company_size,
        founded_year: ob.founded_year ? Number(ob.founded_year) : undefined,
        phone: ob.phone || undefined,
        address: ob.address || undefined,
        website: ob.website || undefined,
        tagline: ob.tagline || undefined,
        description: ob.description || undefined,
        culture: ob.culture || undefined,
        benefits: ob.benefits,
        initial_departments: ob.departments,
        branch_name: ob.branch_name || undefined,
        logo_url: ob.logo_url || undefined,
        brand_color: ob.brand_color,
        gst_number: ob.gst_number || undefined,
        cin_number: ob.cin_number || undefined,
        verification_notes: ob.verification_notes || undefined,
        license_notes: ob.license_notes || undefined,
        owner_full_name: ob.owner_full_name.trim(),
        owner_email: ob.owner_email.trim(),
        owner_mobile: ob.owner_mobile || undefined,
        owner_password: ob.owner_password,
        verify_immediately: ob.verify_immediately,
        issue_license: ob.issue_license,
        license_tier: ob.license_tier,
        max_recruiter_seats: ob.max_recruiter_seats,
        max_active_jobs: ob.max_active_jobs,
        validity_days: ob.validity_days,
      }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['adm-employers'] });
      qc.invalidateQueries({ queryKey: ['adm-dash'] });
      qc.invalidateQueries({ queryKey: ['adm-licenses'] });
      setCreatedResult({
        ...r.data,
        message: r.message,
        owner_email: ob.owner_email.trim(),
        owner_password: ob.owner_password,
        company_name: ob.company_name.trim(),
        brand_color: ob.brand_color,
        logo_url: ob.logo_url,
      });
      toast('Company onboarded successfully!', 'success');
    },
    onError: (e: any) => toast(e.message || 'Onboarding failed', 'error'),
  });

  const handleLaunch = () => {
    if (!isMaster) {
      toast('MASTER Super Admin credentials are required for this action.', 'error');
      return;
    }
    if (!checks.identity) {
      setStep('identity');
      toast('Please enter a valid Company Name first.', 'info');
      return;
    }
    if (!checks.owner) {
      setStep('owner');
      toast('Please complete Owner name, email, and password (min 8 chars).', 'info');
      return;
    }
    setMasterGate({
      label: `Onboard ${ob.company_name.trim()}`,
      run: () => onboardMut.mutate(),
    });
  };

  const addChip = (field: 'benefits' | 'departments', raw: string, clear: () => void) => {
    const val = raw.trim();
    if (!val) return;
    if (!ob[field].some((x) => x.toLowerCase() === val.toLowerCase())) {
      setOb((prev) => ({ ...prev, [field]: [...prev[field], val] }));
    }
    clear();
  };

  const removeChip = (field: 'benefits' | 'departments', val: string) => {
    setOb((prev) => ({ ...prev, [field]: prev[field].filter((x) => x !== val) }));
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(
      () => toast(label, 'success'),
      () => toast(text, 'info')
    );
  };

  if (createdResult) {
    const atsUrl = createdResult.ats_url || `http://127.0.0.1:5194/c/${createdResult.slug || ''}`;
    const hrmsUrl = createdResult.hrms_url || `http://127.0.0.1:5196/c/${createdResult.slug || ''}`;
    const loginCard = `HireSphere Employer Login\nCompany: ${createdResult.company_name}\nCode: ${createdResult.company_code || '—'}\nATS Portal: ${atsUrl}\nEmployee HRMS Portal: ${hrmsUrl}\nEmail: ${createdResult.owner_email}\nPassword: ${createdResult.owner_password}${createdResult.license_key ? `\nLicense Key: ${createdResult.license_key}` : ''}`;
    return (
      <div className="max-w-3xl mx-auto py-8 space-y-6">
        <div
          className="rounded-3xl border overflow-hidden shadow-lg"
          style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
        >
          <div
            className="h-24 w-full relative"
            style={{ background: `linear-gradient(120deg, ${createdResult.brand_color} 0%, #0f172a 100%)` }}
          >
            <div className="absolute -bottom-8 left-7 p-1.5 rounded-2xl shadow-md" style={{ backgroundColor: 'var(--hs-surface-solid)' }}>
              <CompanyLogo name={createdResult.company_name} logoUrl={createdResult.logo_url} color={createdResult.brand_color} size={64} />
            </div>
          </div>

          <div className="pt-12 px-7 pb-7 space-y-6">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-jade)' }}>
                  <CheckCircle2 className="w-4 h-4" /> Company Provisioned
                </div>
                <h1 className="text-2xl font-extrabold mt-1" style={{ color: 'var(--hs-ink)' }}>
                  {createdResult.company_name}
                </h1>
                <p className="text-xs mt-1" style={{ color: 'var(--hs-muted)' }}>
                  {createdResult.message}
                </p>
              </div>
              {createdResult.company_code && (
                <span className="font-mono-num text-sm font-extrabold px-3 py-1.5 rounded-xl bg-sky-500/15 text-sky-700">
                  CODE: {createdResult.company_code}
                </span>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="p-4 rounded-2xl border space-y-1.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="font-bold uppercase tracking-wider text-[10px]" style={{ color: 'var(--hs-muted)' }}>Owner Login</div>
                <div className="font-mono-num font-bold text-sm">{createdResult.owner_email}</div>
                <div className="font-mono-num text-[11px]" style={{ color: 'var(--hs-muted)' }}>Password: <strong>{createdResult.owner_password}</strong></div>
              </div>
              <div className="p-4 rounded-2xl border space-y-1.5" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="font-bold uppercase tracking-wider text-[10px]" style={{ color: 'var(--hs-muted)' }}>License Key</div>
                <div className="font-mono-num font-bold text-sm truncate">{createdResult.license_key || 'No license issued'}</div>
                <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                  Status: <strong style={{ color: 'var(--hs-jade)' }}>{ob.verify_immediately ? 'Verified & Ready' : 'Pending Review'}</strong>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
              <Button variant="saffron" onClick={() => copyText(loginCard, 'Full onboarding login card copied!')}>
                <Copy className="w-4 h-4" /> Copy Login &amp; License Card
              </Button>
              <Button variant="outline" onClick={() => navigate('/employers')}>
                Go to Employers Queue
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setCreatedResult(null);
                  setStep('identity');
                  setOb((p) => ({
                    ...p,
                    company_name: '',
                    company_code: '',
                    owner_full_name: '',
                    owner_email: '',
                    owner_mobile: '',
                    tagline: '',
                    description: '',
                  }));
                }}
              >
                <Plus className="w-4 h-4" /> Onboard Another
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Studio Top Bar */}
      <div
        className="rounded-2xl border px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
      >
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => navigate('/employers')}
            className="w-9 h-9 rounded-xl border flex items-center justify-center hover:opacity-80 transition shrink-0"
            style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
            title="Back to Employers Queue"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em]" style={{ color: 'var(--hs-saffron)' }}>
                Master Command · Provisioning Studio
              </span>
              <Badge tone={isMaster ? 'jade' : 'rose'} dot>
                <Lock className="w-3 h-3" /> {isMaster ? 'MASTER Authorized' : 'MASTER Required'}
              </Badge>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>
              Onboard New Company
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Setup Readiness</div>
            <div className="font-mono-num text-sm font-extrabold" style={{ color: 'var(--hs-ink)' }}>
              {completedCount}/4 sections
            </div>
          </div>
          <div className="w-24 h-2 rounded-full overflow-hidden hidden sm:block" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${(completedCount / 4) * 100}%`, backgroundColor: completedCount === 4 ? 'var(--hs-jade)' : 'var(--hs-saffron)' }}
            />
          </div>
          <Button variant="saffron" size="sm" loading={onboardMut.isPending} disabled={!isMaster} onClick={handleLaunch}>
            <ShieldCheck className="w-4 h-4" /> Authorize &amp; Onboard
          </Button>
        </div>
      </div>

      {/* Horizontal Stepper */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {STEPS.map((s, idx) => {
          const active = s.id === step;
          const done = checks[s.id];
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className="text-left p-3.5 rounded-2xl border transition-all flex items-center gap-3"
              style={{
                backgroundColor: active ? 'var(--hs-surface-solid)' : 'var(--hs-surface-alt)',
                borderColor: active ? 'var(--hs-saffron)' : 'var(--hs-border)',
                boxShadow: active ? '0 8px 24px -14px rgba(0,0,0,0.22)' : 'none',
              }}
            >
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-bold"
                style={
                  active
                    ? { backgroundColor: 'var(--hs-saffron)', color: '#fff' }
                    : done
                    ? { backgroundColor: 'var(--hs-jade-soft)', color: 'var(--hs-jade)' }
                    : { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-muted)', border: '1px solid var(--hs-border)' }
                }
              >
                {done && !active ? <Check className="w-4 h-4" /> : s.icon}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
                  Step {idx + 1}
                </div>
                <div className="text-xs sm:text-sm font-extrabold truncate" style={{ color: 'var(--hs-ink)' }}>
                  {s.label}
                </div>
                <div className="text-[11px] truncate hidden sm:block" style={{ color: 'var(--hs-muted)' }}>
                  {s.desc}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main 2-Column Studio Workspace */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left 8 Columns: Active Form Step */}
        <div
          className="lg:col-span-8 rounded-2xl border p-6 space-y-6"
          style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
        >
          {step === 'identity' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-extrabold" style={{ color: 'var(--hs-ink)' }}>Company Identity &amp; Brand</h2>
                <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Define how this organization appears across Candidate Marketplace and Employer ATS.</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <Input
                  label="Company Name *"
                  placeholder="e.g. Kalaveda Technologies"
                  value={ob.company_name}
                  onChange={(e) => setOb({ ...ob, company_name: e.target.value })}
                  required
                />
                <Input
                  label="Unique Code Prefix (3 letters + no., optional)"
                  placeholder="Auto-generated (e.g. KAL1, ACN2)"
                  value={ob.company_code}
                  onChange={(e) => setOb({ ...ob, company_code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) })}
                />
                <Input label="Industry" value={ob.industry} onChange={(e) => setOb({ ...ob, industry: e.target.value })} />
                <Select
                  label="Company Size"
                  value={ob.company_size}
                  onChange={(e) => setOb({ ...ob, company_size: e.target.value })}
                  options={[
                    { value: '1-10', label: '1–10 employees (Seed)' },
                    { value: '11-50', label: '11–50 employees (Startup)' },
                    { value: '50-250', label: '50–250 employees (Growth)' },
                    { value: '250-1000', label: '250–1,000 employees (Mid-Market)' },
                    { value: '1000+', label: '1,000+ employees (Enterprise)' },
                  ]}
                />
                <Input label="Founded Year" type="number" placeholder="2021" value={ob.founded_year} onChange={(e) => setOb({ ...ob, founded_year: e.target.value })} />
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold" style={{ color: 'var(--hs-ink)' }}>Company Logo (optional)</span>
                  <div className="flex items-center gap-2.5">
                    {ob.logo_url && (
                      <img src={ob.logo_url} alt="Logo preview" className="w-10 h-10 rounded-xl object-cover border shrink-0 bg-white" style={{ borderColor: 'var(--hs-border)' }} />
                    )}
                    <label className="flex-1 cursor-pointer px-3 py-2 rounded-xl border border-dashed border-slate-300 hover:border-sky-500 hover:bg-sky-50/40 text-xs font-bold text-slate-700 text-center transition">
                      <span>{ob.logo_url ? 'Change Logo File' : 'Upload Logo (PNG / JPG / SVG)'}</span>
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
                      <button
                        type="button"
                        onClick={() => setOb({ ...ob, logo_url: '' })}
                        className="px-2.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Brand Color Swatch Picker */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold" style={{ color: 'var(--hs-ink)' }}>Brand Accent Color</span>
                <div className="flex items-center gap-2 flex-wrap">
                  {BRAND_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setOb({ ...ob, brand_color: hex })}
                      className="w-8 h-8 rounded-full transition-transform hover:scale-110 flex items-center justify-center"
                      style={{
                        backgroundColor: hex,
                        outline: ob.brand_color.toLowerCase() === hex.toLowerCase() ? `3px solid ${hex}` : 'none',
                        outlineOffset: '2px',
                      }}
                      title={hex}
                    >
                      {ob.brand_color.toLowerCase() === hex.toLowerCase() && <Check className="w-3.5 h-3.5 text-white" />}
                    </button>
                  ))}
                  <label className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border text-xs cursor-pointer" style={{ borderColor: 'var(--hs-border)' }}>
                    <input type="color" value={ob.brand_color} onChange={(e) => setOb({ ...ob, brand_color: e.target.value })} className="w-5 h-5 border-0 bg-transparent cursor-pointer" />
                    <span className="font-mono-num font-bold">{ob.brand_color.toUpperCase()}</span>
                  </label>
                </div>
              </div>

              <Input
                label="Tagline"
                placeholder="One-line mission shown beneath the company name"
                value={ob.tagline}
                onChange={(e) => setOb({ ...ob, tagline: e.target.value })}
              />
              <Textarea
                label="About / Description"
                placeholder="Share what this company builds, its engineering culture, and growth story..."
                value={ob.description}
                onChange={(e) => setOb({ ...ob, description: e.target.value })}
                rows={3}
              />
            </div>
          )}

          {step === 'locations' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-extrabold" style={{ color: 'var(--hs-ink)' }}>HQ Location, Culture &amp; Legal</h2>
                <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Capture compliance details (GST/CIN), office address, initial departments, and perks.</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <Input label="City *" value={ob.city} onChange={(e) => setOb({ ...ob, city: e.target.value })} required />
                <Input label="Country *" value={ob.country} onChange={(e) => setOb({ ...ob, country: e.target.value })} required />
                <Input label="HQ Branch Name" placeholder="Bengaluru HQ" value={ob.branch_name} onChange={(e) => setOb({ ...ob, branch_name: e.target.value })} />
                <Input label="Corporate Phone" placeholder="+91 80 4123 4567" value={ob.phone} onChange={(e) => setOb({ ...ob, phone: e.target.value })} />
                <Input label="Website" placeholder="https://company.in" value={ob.website} onChange={(e) => setOb({ ...ob, website: e.target.value })} />
                <Input label="Culture Summary" placeholder="Builder-first, remote-friendly..." value={ob.culture} onChange={(e) => setOb({ ...ob, culture: e.target.value })} />
                <div className="sm:col-span-2">
                  <Input label="Registered / HQ Address" placeholder="Floor, Building, Tech Park, Pin Code" value={ob.address} onChange={(e) => setOb({ ...ob, address: e.target.value })} />
                </div>
                <Input label="GST Number (India)" placeholder="29AABCU9603R1ZM" value={ob.gst_number} onChange={(e) => setOb({ ...ob, gst_number: e.target.value.toUpperCase() })} />
                <Input label="CIN Number (India)" placeholder="U72200KA2021PTC..." value={ob.cin_number} onChange={(e) => setOb({ ...ob, cin_number: e.target.value.toUpperCase() })} />
              </div>

              {/* Initial Departments Chips */}
              <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <span className="block text-xs font-semibold" style={{ color: 'var(--hs-ink)' }}>Initial Departments</span>
                <div className="flex flex-wrap gap-1.5">
                  {ob.departments.map((d) => (
                    <span key={d} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                      {d}
                      <button type="button" onClick={() => removeChip('departments', d)} className="opacity-60 hover:opacity-100"><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2 max-w-md">
                  <Input placeholder="Add department (e.g. Product)" value={deptInput} onChange={(e) => setDeptInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addChip('departments', deptInput, () => setDeptInput('')); } }} />
                  <Button size="sm" variant="outline" onClick={() => addChip('departments', deptInput, () => setDeptInput(''))}><Plus className="w-3.5 h-3.5" /> Add</Button>
                </div>
              </div>

              {/* Benefits Chips + Presets */}
              <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <span className="block text-xs font-semibold" style={{ color: 'var(--hs-ink)' }}>Employee Benefits</span>
                <div className="flex flex-wrap gap-1.5">
                  {ob.benefits.map((b) => (
                    <span key={b} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold" style={{ backgroundColor: 'var(--hs-jade-soft)', color: '#047857' }}>
                      {b}
                      <button type="button" onClick={() => removeChip('benefits', b)} className="opacity-70 hover:opacity-100"><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {BENEFIT_PRESETS.filter((p) => !ob.benefits.includes(p)).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => addChip('benefits', p, () => {})}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-full border hover:opacity-80"
                      style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
                    >
                      + {p}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 max-w-md pt-1">
                  <Input placeholder="Custom benefit..." value={benefitInput} onChange={(e) => setBenefitInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addChip('benefits', benefitInput, () => setBenefitInput('')); } }} />
                  <Button size="sm" variant="outline" onClick={() => addChip('benefits', benefitInput, () => setBenefitInput(''))}><Plus className="w-3.5 h-3.5" /> Add</Button>
                </div>
              </div>

              <Textarea label="Internal Verification / Onboarding Notes" placeholder="Notes visible to Master Super Admin team..." value={ob.verification_notes} onChange={(e) => setOb({ ...ob, verification_notes: e.target.value })} rows={2} />
            </div>
          )}

          {step === 'owner' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-extrabold" style={{ color: 'var(--hs-ink)' }}>Primary Company Owner Login</h2>
                <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>This user receives the <code>employer_owner</code> role with full access to jobs, team, company profile &amp; billing.</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <Input label="Owner Full Name *" placeholder="e.g. Kavya Sundaram" value={ob.owner_full_name} onChange={(e) => setOb({ ...ob, owner_full_name: e.target.value })} required />
                <Input label="Owner Work Email *" type="email" placeholder="owner@company.in" value={ob.owner_email} onChange={(e) => setOb({ ...ob, owner_email: e.target.value })} required />
                <Input label="Owner Mobile (optional)" placeholder="+91 98765 43210" value={ob.owner_mobile} onChange={(e) => setOb({ ...ob, owner_mobile: e.target.value })} />

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold" style={{ color: 'var(--hs-ink)' }}>Initial Password * (min 8 chars)</span>
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <input
                        type={showOwnerPw ? 'text' : 'password'}
                        value={ob.owner_password}
                        onChange={(e) => setOb({ ...ob, owner_password: e.target.value })}
                        className="w-full px-3.5 py-2.5 pr-9 text-sm font-mono-num rounded-2xl border outline-none"
                        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: ob.owner_password.length < 8 ? 'var(--hs-rose)' : 'var(--hs-border)', color: 'var(--hs-ink)' }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowOwnerPw((v) => !v)}
                        className="absolute right-3 top-3 opacity-60 hover:opacity-100"
                        title={showOwnerPw ? 'Hide password' : 'Show password'}
                      >
                        {showOwnerPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => { const pw = generateStrongPassword(14); setOb({ ...ob, owner_password: pw }); setShowOwnerPw(true); toast('Strong password generated', 'success'); }}
                      title="Generate strong password"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => copyText(ob.owner_password, 'Password copied!')}
                      title="Copy password"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl border text-xs flex items-start gap-3" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--hs-jade)' }} />
                <div className="space-y-1">
                  <div className="font-bold">Secure Credential Handling</div>
                  <p style={{ color: 'var(--hs-muted)' }}>
                    The owner account is auto-verified for immediate Employer ATS login at <code>http://127.0.0.1:5194/login</code>. You can rotate, resend, or revoke credentials anytime from the Employers Queue.
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 'license' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-extrabold" style={{ color: 'var(--hs-ink)' }}>Plan &amp; Payment Details</h2>
                <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
                  Select the plan tier and record payment details. Once payment is confirmed by Master Admin, the company is verified, the License Key is generated, and the Welcome &amp; Module Tutorials email is sent.
                </p>
              </div>

              <div className="p-4 rounded-2xl border-2 border-amber-200 bg-amber-50/70 flex items-start gap-3 text-xs text-amber-900">
                <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Payment-First Verification &amp; License Gate:</strong> No immediate verification or license key is issued on submit. After onboarding, Master Admin verifies payment inside <strong>Employers &amp; Verification Queue → Confirm Payment &amp; Issue Key</strong>.
                </div>
              </div>

              {(
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Billing Cycle</span>
                    <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                      {([
                        { id: 'monthly', label: 'Monthly (30d)', pKey: 'monthly_price_inr', dKey: 'monthly_days', defAmt: 5999, defDays: 30 },
                        { id: 'quarterly', label: 'Quarterly (90d)', pKey: 'quarterly_price_inr', dKey: 'quarterly_days', defAmt: 16999, defDays: 90 },
                        { id: 'half_yearly', label: 'Half-Yearly (180d)', pKey: 'half_yearly_price_inr', dKey: 'half_yearly_days', defAmt: 31999, defDays: 180 },
                        { id: 'annual', label: 'Annual (365d)', pKey: 'annual_price_inr', dKey: 'annual_days', defAmt: 59999, defDays: 365 },
                      ] as const).map((cyc) => {
                        const sel = ob.billing_cycle === cyc.id;
                        return (
                          <button
                            key={cyc.id}
                            type="button"
                            onClick={() => {
                              const t = liveTiers.find((x) => x.id === ob.license_tier) || liveTiers[1] || liveTiers[0];
                              const amt = Number(t?.[cyc.pKey] ?? cyc.defAmt);
                              const days = Number(t?.[cyc.dKey] ?? cyc.defDays);
                              setOb((prev) => ({ ...prev, billing_cycle: cyc.id, validity_days: days, payment_amount_inr: amt }));
                            }}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition ${sel ? 'bg-sky-600 text-white shadow-sm' : 'opacity-70 hover:opacity-100'}`}
                          >
                            {cyc.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-3">
                    {liveTiers.map((t) => {
                      const active = ob.license_tier === t.id;
                      const amt = ob.billing_cycle === 'monthly'
                        ? Number(t.monthly_price_inr ?? 5999)
                        : ob.billing_cycle === 'quarterly'
                          ? Number(t.quarterly_price_inr ?? 16999)
                          : ob.billing_cycle === 'half_yearly'
                            ? Number(t.half_yearly_price_inr ?? 31999)
                            : Number(t.annual_price_inr ?? 59999);
                      const days = ob.billing_cycle === 'monthly'
                        ? Number(t.monthly_days ?? 30)
                        : ob.billing_cycle === 'quarterly'
                          ? Number(t.quarterly_days ?? 90)
                          : ob.billing_cycle === 'half_yearly'
                            ? Number(t.half_yearly_days ?? 180)
                            : Number(t.annual_days ?? 365);
                      const unit = ob.billing_cycle === 'monthly' ? 'mo' : ob.billing_cycle === 'quarterly' ? 'qtr' : ob.billing_cycle === 'half_yearly' ? '6mo' : 'yr';
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setOb({
                            ...ob,
                            license_tier: t.id,
                            max_recruiter_seats: t.seats,
                            max_active_jobs: t.jobs,
                            validity_days: days,
                            payment_amount_inr: amt,
                          })}
                          className="text-left p-4 rounded-2xl border-2 transition space-y-2"
                          style={{
                            borderColor: active ? 'var(--hs-saffron)' : 'var(--hs-border)',
                            backgroundColor: active ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-solid)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-sm">{t.name}</span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-surface-solid)', color: active ? 'var(--hs-saffron)' : 'var(--hs-muted)' }}>
                              {t.badge}
                            </span>
                          </div>
                          <div className="text-lg font-black font-mono-num">
                            ₹{amt.toLocaleString('en-IN')}
                            <span className="text-[10.5px] font-semibold opacity-70">/{unit}</span>
                            <span className="block text-[10px] font-bold text-amber-700">+ 18% GST (Total: ₹{Math.round(amt * 1.18).toLocaleString('en-IN')})</span>
                          </div>
                          <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{t.desc}</p>
                          {Array.isArray(t.features) && t.features.length > 0 && (
                            <ul className="pt-2 border-t space-y-1 text-[10.5px]" style={{ borderColor: 'var(--hs-border)' }}>
                              {t.features.map((ft: any) => (
                                <li key={ft.label} className={`flex items-start gap-1.5 ${ft.included ? 'font-semibold' : 'opacity-45 line-through'}`}>
                                  <span className={ft.included ? 'text-emerald-600 font-black' : 'text-rose-500 font-black'}>
                                    {ft.included ? '✓' : '✕'}
                                  </span>
                                  <span>{ft.label}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          <div className="pt-2 border-t text-[11px] font-mono-num space-y-0.5" style={{ borderColor: 'var(--hs-border)' }}>
                            <div>Seats: <strong>{t.seats === -1 ? 'Unlimited' : t.seats}</strong></div>
                            <div>Jobs: <strong>{t.jobs === -1 ? 'Unlimited' : t.jobs}</strong></div>
                            <div className="pt-1 font-sans">
                              <span className="inline-flex text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                                ATS + HRMS · {t.max_employees === -1 || t.id === 'company_enterprise' ? 'Unlimited Employees' : `Up to ${t.max_employees ?? (t.id === 'company_starter' ? 20 : 100)} Employees`}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3">
                    <Input label="Recruiter Seats (-1 = ∞)" type="number" value={ob.max_recruiter_seats} onChange={(e) => setOb({ ...ob, max_recruiter_seats: Number(e.target.value) })} />
                    <Input label="Active Job Limit (-1 = ∞)" type="number" value={ob.max_active_jobs} onChange={(e) => setOb({ ...ob, max_active_jobs: Number(e.target.value) })} />
                    <Input label="Validity (Days)" type="number" value={ob.validity_days} onChange={(e) => setOb({ ...ob, validity_days: Number(e.target.value) })} />
                  </div>

                  <Input label="License Notes (optional)" placeholder="e.g. Annual contract #HS-2026-014" value={ob.license_notes} onChange={(e) => setOb({ ...ob, license_notes: e.target.value })} />

                  {/* Payment Options (Dummy / Sandbox Billing) */}
                  <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-900">
                          Payment Options (Dummy / Test Details)
                        </div>
                        <p className="text-[11px] text-emerald-800/80 mt-0.5">
                          License key is generated <strong>only after Master Admin confirms payment</strong> in the Employers Queue.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOb((prev) => ({
                          ...prev,
                          payment_reference: `UTR${new Date().toISOString().slice(0, 10).replace(/-/g, '')}${Math.floor(100000 + Math.random() * 899999)}`,
                          payment_payer: prev.payment_payer || `${prev.company_name || 'Company'} Corp · HDFC ****4821`,
                          payment_amount_inr: prev.license_tier === 'company_enterprise' ? 149999 : prev.license_tier === 'company_starter' ? 24999 : 59999,
                        }))}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold transition"
                      >
                        Fill Dummy Payment
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { id: 'upi', label: 'UPI' },
                        { id: 'neft', label: 'NEFT / RTGS' },
                        { id: 'card', label: 'Corp Card' },
                        { id: 'po', label: 'Cheque / PO' },
                      ].map((pm) => (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => setOb({ ...ob, payment_method: pm.id })}
                          className={`px-3 py-2 rounded-xl border text-xs font-extrabold transition ${
                            ob.payment_method === pm.id
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                              : 'bg-white text-slate-700 border-emerald-200 hover:bg-emerald-50'
                          }`}
                        >
                          {pm.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3">
                      <Input
                        label="Amount (INR)"
                        type="number"
                        value={ob.payment_amount_inr}
                        onChange={(e) => setOb({ ...ob, payment_amount_inr: Number(e.target.value) })}
                      />
                      <Input
                        label="Dummy UTR / Txn Ref"
                        placeholder="e.g. UTR20261230881234"
                        value={ob.payment_reference}
                        onChange={(e) => setOb({ ...ob, payment_reference: e.target.value })}
                      />
                      <Input
                        label="Payer / Bank / UPI ID"
                        placeholder="e.g. HDFC ****4821"
                        value={ob.payment_payer}
                        onChange={(e) => setOb({ ...ob, payment_payer: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step Footer Navigation */}
          <div className="pt-5 border-t flex items-center justify-between gap-3" style={{ borderColor: 'var(--hs-border)' }}>
            <Button
              variant="outline"
              disabled={stepIndex === 0}
              onClick={() => setStep(STEPS[Math.max(0, stepIndex - 1)].id)}
            >
              <ArrowLeft className="w-4 h-4" /> Previous
            </Button>

            {stepIndex < STEPS.length - 1 ? (
              <Button variant="saffron" onClick={() => setStep(STEPS[stepIndex + 1].id)}>
                Continue to {STEPS[stepIndex + 1].label} <ArrowRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button variant="saffron" loading={onboardMut.isPending} disabled={!isMaster} onClick={handleLaunch}>
                <Lock className="w-4 h-4" /> Authorize &amp; Onboard Company
              </Button>
            )}
          </div>
        </div>

        {/* Right 4 Columns: Sticky Live Company Preview & Provisioning Checklist */}
        <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          {/* Live Company Card */}
          <div
            className="rounded-2xl border overflow-hidden shadow-sm"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            <div
              className="h-24 w-full relative p-3 flex justify-end items-start gap-1.5"
              style={{ background: `linear-gradient(125deg, ${ob.brand_color} 0%, #0f172a 100%)` }}
            >
              <span className="text-[10px] font-mono-num font-extrabold px-2 py-0.5 rounded-full bg-black/40 text-white backdrop-blur">
                {ob.company_code || 'AUTO CODE'}
              </span>
              {ob.verify_immediately && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                  ● Verified
                </span>
              )}
            </div>

            <div className="px-5 pb-5">
              <div className="relative z-10 -mt-9 mb-3 inline-flex p-1 rounded-2xl shadow-md" style={{ backgroundColor: 'var(--hs-surface-solid)' }}>
                <CompanyLogo name={ob.company_name || 'Company'} logoUrl={ob.logo_url} color={ob.brand_color} size={56} />
              </div>

              <div className="space-y-1">
                <h3 className="font-extrabold text-base truncate" style={{ color: 'var(--hs-ink)' }}>
                  {ob.company_name || 'New Company Name'}
                </h3>
                <p className="text-xs line-clamp-2" style={{ color: 'var(--hs-muted)' }}>
                  {ob.tagline || 'Tagline preview appears here as you type.'}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap mt-3 text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" /> {ob.city || 'City'}, {ob.country || 'Country'}</span>
                <span>·</span>
                <span>{ob.industry}</span>
                <span>·</span>
                <span>{ob.company_size}</span>
              </div>

              {(ob.departments.length > 0 || ob.benefits.length > 0) && (
                <div className="mt-3 pt-3 border-t space-y-2" style={{ borderColor: 'var(--hs-border)' }}>
                  {ob.departments.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {ob.departments.slice(0, 4).map((d) => <Badge key={d} tone="indigo">{d}</Badge>)}
                      {ob.departments.length > 4 && <Badge tone="neutral">+{ob.departments.length - 4}</Badge>}
                    </div>
                  )}
                  {ob.benefits.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {ob.benefits.slice(0, 3).map((b) => <Badge key={b} tone="jade">{b}</Badge>)}
                      {ob.benefits.length > 3 && <Badge tone="neutral">+{ob.benefits.length - 3}</Badge>}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Provisioning Checklist */}
          <div
            className="rounded-2xl border p-4 space-y-3"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                <FileCheck2 className="w-3.5 h-3.5" style={{ color: 'var(--hs-saffron)' }} /> Provisioning Checklist
              </h4>
              <span className="text-[11px] font-mono-num font-bold" style={{ color: readyToSubmit ? 'var(--hs-jade)' : 'var(--hs-muted)' }}>
                {readyToSubmit ? 'Ready' : 'Incomplete'}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              {[
                { id: 'identity' as StepId, label: 'Company Name & Brand', ok: checks.identity, val: ob.company_name || 'Required' },
                { id: 'locations' as StepId, label: 'HQ Location & Legal', ok: checks.locations, val: `${ob.city || '—'}${ob.gst_number ? ' · GST' : ''}` },
                { id: 'owner' as StepId, label: 'Owner ATS Credentials', ok: checks.owner, val: ob.owner_email || 'Required' },
                { id: 'license' as StepId, label: 'License & Verification', ok: checks.license, val: ob.issue_license ? ob.license_tier.replace('company_', '').toUpperCase() : 'No license' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStep(item.id)}
                  className="w-full flex items-center justify-between gap-2 p-2 rounded-xl hover:opacity-85 transition text-left"
                  style={{ backgroundColor: 'var(--hs-surface-alt)' }}
                >
                  <span className="inline-flex items-center gap-2 font-semibold truncate">
                    {item.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--hs-jade)' }} />
                    ) : (
                      <span className="w-3.5 h-3.5 rounded-full border-2 shrink-0" style={{ borderColor: 'var(--hs-border)' }} />
                    )}
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="text-[10px] font-mono-num truncate max-w-[110px]" style={{ color: 'var(--hs-muted)' }}>
                    {item.val}
                  </span>
                </button>
              ))}
            </div>

            <Button variant="saffron" loading={onboardMut.isPending} disabled={!isMaster} onClick={handleLaunch} className="w-full">
              <Sparkles className="w-4 h-4" /> Authorize &amp; Onboard Company
            </Button>
          </div>
        </div>
      </div>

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
