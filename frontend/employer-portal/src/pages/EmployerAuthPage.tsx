import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Building2 } from 'lucide-react';
import { api, AppFooter, Badge, Button, Card, CompanyLogo, HireSphereLogo, Input, Textarea, setSession, useAuth, useToast } from '@hiresphere/shared-ui';

export const EmployerAuthPage: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [companySize, setCompanySize] = useState('10-50');
  const [foundedYear, setFoundedYear] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [address, setAddress] = useState('');
  const [industry, setIndustry] = useState('SaaS & Enterprise');
  const [website, setWebsite] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [brandColor, setBrandColor] = useState('#0D9488');
  const [gst, setGst] = useState('');
  const [cin, setCin] = useState('');
  const [departments, setDepartments] = useState('Engineering, Talent');
  const [busy, setBusy] = useState(false);
  const { login, refreshUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        toast('Welcome to your Employer ATS Studio', 'success');
        navigate('/');
      } else {
        const r = await api.post('/auth/register/employer', {
          full_name: fullName, email, mobile: mobile || undefined, password,
          company_name: companyName, company_size: companySize,
          founded_year: foundedYear ? Number(foundedYear) : undefined,
          city, address: address || undefined, industry,
          website: website || undefined, tagline: tagline || undefined,
          description: description || undefined, logo_url: logoUrl || undefined,
          brand_color: brandColor, gst_number: gst || undefined, cin_number: cin || undefined,
          initial_departments: departments.split(',').map((s) => s.trim()).filter(Boolean),
          accept_terms: true,
        });
        setSession(r.data.access_token, r.data.refresh_token, r.data.user);
        await refreshUser();
        toast('Workspace created! Submit verification docs to publish jobs.', 'success');
        navigate('/company');
      }
    } catch (err: any) {
      toast(err.message || 'Sign in failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen hs-hero-aurora flex flex-col">
      <header className="px-6 py-4 flex items-center justify-between max-w-7xl w-full mx-auto">
        <HireSphereLogo subtitle="Employer ATS Studio" />
      </header>

      <div className="flex-1 grid lg:grid-cols-12 gap-8 items-center max-w-7xl w-full mx-auto px-6 py-8">
        <div className="lg:col-span-6 space-y-5">
          <Badge tone="jade" dot>Multi-Tenant Enterprise ATS</Badge>
          <h1 className="text-4xl sm:text-5xl font-bold leading-[1.08]">
            Build high-trust teams with{' '}
            <span className="bg-clip-text text-transparent" style={{ backgroundImage: 'linear-gradient(135deg, var(--hs-saffron) 0%, var(--hs-orchid) 100%)' }}>precision hiring.</span>
          </h1>
          <p className="text-base" style={{ color: 'var(--hs-muted)' }}>
            Kanban recruitment pipelines, structured scorecards, Talent CRM, AI-assisted JDs, campus drives, and flexible subscriptions or pay-per-job credits.
          </p>
          <div className="hs-card p-4 space-y-2 text-xs">
            <div className="font-bold flex items-center gap-2"><Building2 className="w-4 h-4" style={{ color: 'var(--hs-indigo)' }} /> Development Seed Workspaces</div>
            {[
              { label: 'Employer Owner (Enterprise)', email: 'employer@kalaveda.example.in' },
              { label: 'Recruiter (ATS Pipeline)', email: 'recruiter@kalaveda.example.in' },
              { label: 'Employer Owner (Pro Plan)', email: 'employer@vayupay.example.in' },
            ].map((a) => (
              <button key={a.email} type="button" onClick={() => { setMode('login'); setEmail(a.email); setPassword('HireSphere@2026!'); }} className="w-full flex justify-between px-3 py-2 rounded-lg hover:opacity-80" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                <span className="font-medium">{a.label}</span>
                <span className="font-mono-num" style={{ color: 'var(--hs-saffron)' }}>Fill →</span>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 max-w-md w-full mx-auto">
          <Card className="p-7 shadow-xl">
            <div className="flex rounded-xl p-1 mb-6" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
              {(['login', 'register'] as const).map((t) => (
                <button key={t} type="button" onClick={() => setMode(t)} className="flex-1 py-2 text-sm font-semibold rounded-lg" style={mode === t ? { backgroundColor: 'var(--hs-surface)', color: 'var(--hs-ink)' } : { color: 'var(--hs-muted)' }}>
                  {t === 'login' ? 'Sign In' : 'Register Company'}
                </button>
              ))}
            </div>
            <form onSubmit={submit} className="space-y-4">
              {mode === 'register' && (
                <>
                  <div className="flex items-center gap-3 p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                    <CompanyLogo name={companyName || 'Company'} logoUrl={logoUrl} color={brandColor} size={44} />
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">{companyName || 'Your Company Name'}</div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>{industry} · {city || 'City'}</div>
                    </div>
                  </div>
                  <Input label="Your Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                  <Input label="Mobile / Contact Number" placeholder="+91 98..." value={mobile} onChange={(e) => setMobile(e.target.value)} />
                  <Input label="Company Name" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
                  <div className="grid grid-cols-2 gap-3">
                    <Input label="Industry" value={industry} onChange={(e) => setIndustry(e.target.value)} />
                    <Input label="Company Size" placeholder="50-250" value={companySize} onChange={(e) => setCompanySize(e.target.value)} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} />
                    <Input label="Founded Year" type="number" placeholder="2022" value={foundedYear} onChange={(e) => setFoundedYear(e.target.value)} />
                  </div>
                  <Input label="HQ Address (optional)" placeholder="Street, area, postal code" value={address} onChange={(e) => setAddress(e.target.value)} />
                  <Input label="Company Website (optional)" placeholder="https://company.in" value={website} onChange={(e) => setWebsite(e.target.value)} />
                  <Input label="Tagline (optional)" placeholder="One-line company mission" value={tagline} onChange={(e) => setTagline(e.target.value)} />
                  <Textarea label="About Company (optional)" placeholder="What does your company build?" value={description} onChange={(e) => setDescription(e.target.value)} />
                  <div className="grid grid-cols-12 gap-3 items-end">
                    <div className="col-span-9"><Input label="Company Logo URL (or upload after signup)" placeholder="https://.../logo.png" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} /></div>
                    <label className="col-span-3 block">
                      <span className="block text-[11px] font-semibold mb-1.5" style={{ color: 'var(--hs-muted)' }}>Color</span>
                      <input type="color" value={brandColor} onChange={(e) => setBrandColor(e.target.value)} className="w-full h-10 rounded-lg border cursor-pointer" style={{ borderColor: 'var(--hs-border)' }} />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Input label="GST Number (opt.)" value={gst} onChange={(e) => setGst(e.target.value)} />
                    <Input label="CIN Number (opt.)" value={cin} onChange={(e) => setCin(e.target.value)} />
                  </div>
                  <Input label="Initial Departments (comma-sep.)" value={departments} onChange={(e) => setDepartments(e.target.value)} />
                </>
              )}
              <Input label="Work Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <Input label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full">
                {mode === 'login' ? 'Enter ATS Studio' : 'Create Employer Workspace'} <ArrowRight className="w-4 h-4" />
              </Button>
            </form>
          </Card>
        </div>
      </div>

      <AppFooter
        portalLabel="Employer ATS Studio"
        variant="compact"
        quickLinks={[
          { label: 'Job Marketplace', href: window.location.port === '5194' ? 'http://127.0.0.1:5193/' : '/' },
          { label: 'Admin Console', href: window.location.port === '5194' ? 'http://127.0.0.1:5195/' : '/admin/' },
        ]}
      />
    </div>
  );
};
