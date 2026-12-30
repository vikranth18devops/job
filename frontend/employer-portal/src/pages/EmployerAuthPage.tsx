import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowUpRight, Building2, CheckCircle2, KeyRound, Lock, Mail, Sparkles,
} from 'lucide-react';
import {
  api, CompanyLogo, HireSphereLogo, setSession, useAuth, useToast,
} from '@hiresphere/shared-ui';

const STAGE_CSS = `
@keyframes hsGridScroll {
  0% { background-position: 0px 0px; }
  100% { background-position: 0px 64px; }
}
@keyframes hsSpinBeam {
  0% { transform: translate(-50%, -50%) rotate(0deg); }
  100% { transform: translate(-50%, -50%) rotate(360deg); }
}
@keyframes hsBorderSweep {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
@keyframes hsCardDrop {
  0% { opacity: 0; transform: translateY(28px) scale(0.96); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes hsParticleDrift {
  0% { transform: translateY(0) scale(1); opacity: 0; }
  15% { opacity: 0.7; }
  85% { opacity: 0.5; }
  100% { transform: translateY(-220px) scale(0.6); opacity: 0; }
}
@keyframes hsTextShimmer {
  0% { background-position: 0% 50%; }
  100% { background-position: 200% 50%; }
}
.hs-grid-floor {
  background-image:
    linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px);
  background-size: 64px 64px;
  transform: perspective(500px) rotateX(62deg);
  transform-origin: center bottom;
  animation: hsGridScroll 6s linear infinite;
}
.hs-beam-rotator {
  animation: hsSpinBeam 22s linear infinite;
}
.hs-border-ring::before {
  content: '';
  position: absolute;
  inset: -120%;
  background: conic-gradient(from 0deg, transparent 0deg, transparent 220deg, #38bdf8 265deg, #a855f7 310deg, #10b981 345deg, transparent 360deg);
  animation: hsBorderSweep 7s linear infinite;
}
.hs-card-enter {
  animation: hsCardDrop 0.65s cubic-bezier(0.16, 1, 0.3, 1) both;
}
.hs-shimmer-text {
  background-size: 200% auto;
  animation: hsTextShimmer 5s linear infinite;
}
.hs-particle {
  animation: hsParticleDrift linear infinite;
}
.hs-dark-input {
  color: #ffffff !important;
  caret-color: #ffffff !important;
}
.hs-dark-input:-webkit-autofill,
.hs-dark-input:-webkit-autofill:hover,
.hs-dark-input:-webkit-autofill:focus,
.hs-dark-input:-webkit-autofill:active {
  -webkit-text-fill-color: #ffffff !important;
  -webkit-box-shadow: 0 0 0px 1000px #162033 inset !important;
  box-shadow: 0 0 0px 1000px #162033 inset !important;
  transition: background-color 5000s ease-in-out 0s;
}
`;

const PARTICLES = [
  { left: '12%', bottom: '8%', size: 4, dur: '8s', delay: '0s', color: '#38bdf8' },
  { left: '24%', bottom: '4%', size: 3, dur: '10s', delay: '2s', color: '#a855f7' },
  { left: '38%', bottom: '12%', size: 5, dur: '9s', delay: '1s', color: '#34d399' },
  { left: '62%', bottom: '6%', size: 4, dur: '11s', delay: '3s', color: '#fbbf24' },
  { left: '76%', bottom: '10%', size: 3, dur: '8.5s', delay: '0.5s', color: '#38bdf8' },
  { left: '88%', bottom: '5%', size: 5, dur: '10.5s', delay: '1.5s', color: '#f472b6' },
];

export const EmployerAuthPage: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [licenseKey, setLicenseKey] = useState('');
  const [licenseRequired, setLicenseRequired] = useState(false);
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [companySize, setCompanySize] = useState('10-50');
  const [city, setCity] = useState('Bengaluru');
  const [industry, setIndustry] = useState('SaaS & Enterprise');
  const [brandColor, setBrandColor] = useState('#0D9488');
  const [departments, setDepartments] = useState('Engineering, Talent');
  const [busy, setBusy] = useState(false);

  const { refreshUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { slug } = useParams();
  const [tenant, setTenant] = useState<any | null>(null);

  useEffect(() => {
    if (!slug) {
      setTenant(null);
      return;
    }
    api.get(`/auth/company-portal/${encodeURIComponent(slug)}`)
      .then((r) => setTenant(r.data))
      .catch(() => setTenant(null));
  }, [slug]);

  const accent = tenant?.brand_color || '#0EA5E9';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') {
        const res = await api.post('/auth/login', {
          email: email.trim(),
          password,
          ...(licenseKey.trim() ? { license_key: licenseKey.trim().toUpperCase() } : {}),
        });
        if (res.data?.access_token) {
          setSession(res.data.access_token, res.data.refresh_token, res.data.user);
          await refreshUser();
        }
        toast(`Welcome to ${tenant?.name || 'your Employer ATS Studio'}!`, 'success');
        navigate('/');
      } else {
        const r = await api.post('/auth/register/employer', {
          full_name: fullName, email, mobile: mobile || undefined, password,
          company_name: companyName, company_size: companySize,
          city, industry, brand_color: brandColor,
          initial_departments: departments.split(',').map((s) => s.trim()).filter(Boolean),
          accept_terms: true,
        });
        setSession(r.data.access_token, r.data.refresh_token, r.data.user);
        await refreshUser();
        toast(`Workspace created! ATS: ${r.data?.company?.ats_url || ''}`, 'success');
        navigate('/company');
      }
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'LICENSE_KEY_REQUIRED' || code === 'INVALID_LICENSE_KEY' || String(err?.message || '').toLowerCase().includes('license key')) {
        setLicenseRequired(true);
      }
      toast(err.message || 'Sign in failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const dockRoles = tenant?.company_code === 'KAL1' || !tenant
    ? [
        { label: 'Owner', email: 'employer@kalaveda.example.in', dot: '#818CF8' },
        { label: 'HR Mgr', email: 'hr@kalaveda.example.in', dot: '#34D399' },
        { label: 'Recruiter', email: 'recruiter@kalaveda.example.in', dot: '#38BDF8' },
        { label: 'Finance', email: 'finance@kalaveda.example.in', dot: '#FBBF24' },
        { label: 'IT Assets', email: 'it@kalaveda.example.in', dot: '#60A5FA' },
        { label: 'Facilities', email: 'facilities@kalaveda.example.in', dot: '#FB923C' },
      ]
    : [
        { label: 'Owner', email: `employer@${tenant.slug.split('-')[0]}.example.in`, dot: '#818CF8' },
      ];

  const inputCls =
    'hs-dark-input w-full px-3.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-white placeholder-slate-400 text-sm outline-none focus:bg-white/[0.1] focus:border-sky-400/70 focus:ring-2 focus:ring-sky-400/20 transition';

  return (
    <div className="min-h-screen relative bg-[#030712] text-white overflow-hidden flex flex-col justify-between">
      <style>{STAGE_CSS}</style>

      {/* Rotating Conic Spotlight behind Center Stage */}
      <div
        className="pointer-events-none fixed left-1/2 top-1/2 w-[900px] h-[900px] rounded-full opacity-30 blur-3xl hs-beam-rotator"
        style={{
          background: `conic-gradient(from 90deg, ${accent}, #4F46E5, #7C3AED, #0F766E, ${accent})`,
        }}
      />

      {/* Animated 3D Perspective Grid Floor */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 h-[48vh] overflow-hidden opacity-60">
        <div className="absolute inset-0 hs-grid-floor" />
        <div className="absolute inset-0 bg-gradient-to-t from-transparent via-[#030712]/30 to-[#030712]" />
      </div>

      {/* Drifting Floating Micro-Particles */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {PARTICLES.map((p, i) => (
          <span
            key={i}
            className="absolute rounded-full hs-particle"
            style={{
              left: p.left,
              bottom: p.bottom,
              width: p.size,
              height: p.size,
              backgroundColor: p.color,
              boxShadow: `0 0 12px ${p.color}`,
              animationDuration: p.dur,
              animationDelay: p.delay,
            }}
          />
        ))}
      </div>

      {/* Top Floating Pill Navbar */}
      <header className="relative z-20 px-4 sm:px-8 pt-5">
        <div className="max-w-6xl mx-auto px-4 py-2.5 rounded-full bg-white/[0.06] border border-white/15 backdrop-blur-xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {tenant ? (
              <>
                <div className="bg-white rounded-xl p-0.5 shrink-0">
                  <CompanyLogo name={tenant.name} logoUrl={tenant.logo_url} color={accent} size={28} />
                </div>
                <span className="font-extrabold text-sm truncate">{tenant.name}</span>
              </>
            ) : (
              <div className="bg-white/95 rounded-xl px-2 py-0.5">
                <HireSphereLogo subtitle="ATS" />
              </div>
            )}
          </div>

          <div className="hidden md:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10.5px] font-bold text-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            {tenant ? `/c/${tenant.slug}` : 'Enterprise ATS'}
          </div>

          <a
            href={tenant?.hrms_url || 'http://127.0.0.1:5196/login'}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-bold transition shrink-0"
          >
            Employee HRMS <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </header>

      {/* Center Stage Card with Rotating Conic Border Sweep */}
      <main className="relative z-20 flex-1 flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-md hs-card-enter">
          {/* Crest & Headline above Card */}
          <div className="text-center mb-6 space-y-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.08] border border-white/15 text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-sky-200 backdrop-blur">
              <Sparkles className="w-3 h-3 text-amber-300" />
              {tenant ? `${tenant.company_code || 'TENANT'} · Dedicated Portal` : 'Next-Gen Hiring OS'}
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-white via-sky-200 to-teal-200 hs-shimmer-text">
                {tenant ? tenant.name : 'HireSphere ATS'}
              </span>
            </h1>
            <p className="text-xs text-white/90 font-medium">
              {tenant?.tagline || 'Sign in to manage talent pipelines, interviews, BGV, exits & payroll.'}
            </p>
          </div>

          {/* Animated Border Ring Wrapper */}
          <div className="relative rounded-[28px] p-[1.5px] overflow-hidden hs-border-ring shadow-2xl shadow-black/60">
            <div className="relative rounded-[26.5px] bg-[#0B1120]/90 backdrop-blur-2xl p-6 sm:p-7 space-y-5">
              {/* Mode Toggle */}
              <div className="grid grid-cols-2 p-1 rounded-2xl bg-white/[0.06] border border-white/10">
                {(['login', 'register'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setMode(t)}
                    className={`py-2 rounded-xl text-xs font-extrabold transition-all ${
                      mode === t
                        ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-lg shadow-indigo-900/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t === 'login' ? 'Sign In' : 'Register Company'}
                  </button>
                ))}
              </div>

              <form onSubmit={submit} className="space-y-3.5">
                {mode === 'register' && (
                  <div className="space-y-3 max-h-[280px] overflow-y-auto pr-1">
                    <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.05] border border-white/10">
                      <CompanyLogo name={companyName || 'New'} color={brandColor} size={36} />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">{companyName || 'Your Company Name'}</div>
                        <div className="text-[10px] text-slate-400">{industry} · {city}</div>
                      </div>
                    </div>
                    <input className={inputCls} placeholder="Your Full Name *" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                    <input className={inputCls} placeholder="Mobile (optional)" value={mobile} onChange={(e) => setMobile(e.target.value)} />
                    <input className={inputCls} placeholder="Company Name *" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
                    <div className="grid grid-cols-2 gap-2.5">
                      <input className={inputCls} placeholder="Industry" value={industry} onChange={(e) => setIndustry(e.target.value)} />
                      <input className={inputCls} placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} />
                    </div>
                    <div className="grid grid-cols-12 gap-2.5 items-center">
                      <input className={`col-span-9 ${inputCls}`} placeholder="Departments (comma-sep.)" value={departments} onChange={(e) => setDepartments(e.target.value)} />
                      <input type="color" value={brandColor} onChange={(e) => setBrandColor(e.target.value)} className="col-span-3 w-full h-10 rounded-xl bg-transparent border border-white/20 cursor-pointer" />
                    </div>
                    <input className={inputCls} placeholder="Company Size (e.g. 50-250)" value={companySize} onChange={(e) => setCompanySize(e.target.value)} />
                  </div>
                )}

                <div className="relative">
                  <Mail className="w-4 h-4 text-white/90 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Work email address"
                    className={`${inputCls} pl-10`}
                  />
                </div>

                <div className="relative">
                  <Lock className="w-4 h-4 text-white/90 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className={`${inputCls} pl-10`}
                  />
                </div>

                {mode === 'login' && ((licenseRequired || tenant?.license_pending === true) ? (
                  <div className="space-y-1.5 p-3 rounded-xl bg-amber-500/15 border border-amber-400/40">
                    <label className="text-[10.5px] font-extrabold uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-amber-300" /> Employer License Key Required (First Login)
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-amber-200 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                      <input
                        type="text"
                        required
                        value={licenseKey}
                        onChange={(e) => setLicenseKey(e.target.value.toUpperCase())}
                        placeholder="e.g. HS-LIC-XXXX-XXXX"
                        className={`${inputCls} pl-10 font-mono-num uppercase`}
                      />
                    </div>
                  </div>
                ) : tenant?.license_activated ? (
                  <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-400/25 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-emerald-200 font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> License Active
                    </span>
                    <span className="text-white/75 font-mono-num text-[10.5px]">
                      {tenant.license_renews_at
                        ? `Renews ${new Date(tenant.license_renews_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`
                        : tenant.license_activated_at
                          ? `Activated ${new Date(tenant.license_activated_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`
                          : 'Verified Workspace'}
                    </span>
                  </div>
                ) : null)}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 rounded-xl font-extrabold text-sm text-white bg-gradient-to-r from-sky-500 via-indigo-600 to-teal-500 hover:brightness-110 active:scale-[0.98] transition-all shadow-lg shadow-indigo-950/60 disabled:opacity-60 inline-flex items-center justify-center gap-2"
                >
                  {busy ? 'Signing in...' : mode === 'login' ? 'Launch Workspace' : 'Create Dedicated Portal'}
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </form>

              <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-white/80">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Role-Isolated Session
                </span>
                <span className="inline-flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-sky-400" /> Multi-Tenant
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Floating Role Quick-Fill Dock */}
      <footer className="relative z-20 px-4 pb-6 flex flex-col items-center gap-2.5">
        <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/80 inline-flex items-center gap-1.5">
          <KeyRound className="w-3.5 h-3.5 text-white" /> Quick Fill Demo Role
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 p-2 rounded-2xl bg-white/[0.05] border border-white/10 backdrop-blur-xl">
          {dockRoles.map((r) => (
            <button
              key={r.email}
              type="button"
              onClick={() => {
                setMode('login');
                setEmail(r.email);
                setPassword('HireSphere@2026!');
              }}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.16] active:bg-white/[0.2] focus:bg-white/[0.16] border border-white/10 text-[11px] font-bold text-white hover:text-white focus:text-white active:text-white transition-all duration-200 hover:-translate-y-1 hover:scale-105"
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: r.dot, boxShadow: `0 0 8px ${r.dot}` }} />
              {r.label}
            </button>
          ))}
        </div>
      </footer>
    </div>
  );
};
