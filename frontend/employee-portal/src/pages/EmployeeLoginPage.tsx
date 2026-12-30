import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight, Banknote, CalendarCheck2, Clock, Eye, EyeOff, Laptop,
  ShieldCheck, Sparkles, Target,
} from 'lucide-react';
import { api, Button, CompanyLogo, useAuth, useToast } from '@hiresphere/shared-ui';

export const EmployeeLoginPage: React.FC = () => {
  const { login, logout } = useAuth();
  const { toast } = useToast();
  const nav = useNavigate();
  const { slug } = useParams();
  const pathSlug = window.location.pathname.match(/^\/c\/([^/]+)/)?.[1] || '';
  const activeSlug = slug || pathSlug;
  const [tenant, setTenant] = useState<any | null>(null);

  useEffect(() => {
    if (!activeSlug) {
      setTenant(null);
      return;
    }
    api.get(`/auth/company-portal/${encodeURIComponent(activeSlug)}`)
      .then((r) => setTenant(r.data))
      .catch(() => setTenant(null));
  }, [activeSlug]);

  const [email, setEmail] = useState(activeSlug ? '' : 'vikranth.sunkarpally@kalaveda.example.in');
  const [password, setPassword] = useState(activeSlug ? '' : 'HireSphere@2026!');
  const [authError, setAuthError] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setBusy(true);
    try {
      const res = await login(email.trim(), password);
      const loggedUser = res?.user;
      const roles: string[] = loggedUser?.roles || [];
      const isMasterOrPlatform = roles.some((r: string) => ['master_super_admin', 'platform_admin'].includes(r));
      const userSlug = String(loggedUser?.company?.slug || '').toLowerCase();
      if (activeSlug && !isMasterOrPlatform && userSlug !== activeSlug.toLowerCase()) {
        await logout();
        const msg = `You are not authorized to access ${tenant?.name || activeSlug}'s HRMS portal. Your account belongs to ${loggedUser?.company?.name || 'another organization'}.`;
        setAuthError(msg);
        toast(msg, 'error');
        return;
      }
      toast('Welcome to your Employee HRMS Portal!', 'success');
      nav('/me', { replace: true });
    } catch (err: any) {
      toast(err?.message || 'Invalid email or password', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12" style={{ backgroundColor: 'var(--hs-bg)', color: 'var(--hs-ink)' }}>
      {/* Left Animated MNC Brand Showcase */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 emp-hero-mesh text-white p-12 flex-col justify-between relative overflow-hidden">
        <div className="absolute -top-28 -right-28 w-96 h-96 rounded-full bg-white/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-teal-300/15 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-white/95 rounded-2xl p-1 shadow-lg">
              <CompanyLogo name={tenant?.name || 'HireSphere People'} logoUrl={tenant?.logo_url} color={tenant?.brand_color || '#0F766E'} size={34} />
            </div>
            <div>
              <div className="font-display font-extrabold text-xl tracking-tight">{tenant?.name || 'HireSphere People'}</div>
              <div className="text-[10.5px] uppercase tracking-[0.18em] text-teal-200 font-bold">
                {tenant ? `Employee HRMS · /c/${tenant.slug}` : 'Employee Self-Service HRMS'}
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1.5 rounded-full bg-white/15 backdrop-blur border border-white/20">
            <span className="w-2 h-2 rounded-full bg-emerald-400 emp-live-ring" />
            {tenant ? `${tenant.company_code || 'TENANT'} · Live` : 'Dedicated Employee URL'}
          </span>
        </div>

        <div className="relative z-10 space-y-6 max-w-xl emp-fade-up">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" /> Enterprise Self-Service Experience
          </div>
          <h1 className="text-4xl xl:text-5xl font-extrabold leading-[1.1] tracking-tight">
            Your Workday, Pay, Leaves &amp; Growth — All in One Place.
          </h1>
          <p className="text-sm text-white/80 leading-relaxed">
            Built exclusively for employees. Web clock-in, attendance tracking, leave balances, password-protected payslips &amp; CTC, timesheets, expenses, IT assets, OKRs, and HR helpdesk — separate from the HR Admin &amp; ATS console.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            {[
              { icon: <CalendarCheck2 className="w-4 h-4" />, label: 'Web Clock-In & Shifts' },
              { icon: <Banknote className="w-4 h-4" />, label: 'Password-Gated Payslips' },
              { icon: <Clock className="w-4 h-4" />, label: 'Leaves & Holiday Hub' },
              { icon: <Target className="w-4 h-4" />, label: 'OKRs & Growth Tracking' },
              { icon: <Laptop className="w-4 h-4" />, label: 'IT Assets & Helpdesk' },
              { icon: <ShieldCheck className="w-4 h-4" />, label: 'Encrypted Self-Service' },
            ].map((f) => (
              <div key={f.label} className="flex items-center gap-2.5 p-3 rounded-xl bg-white/10 border border-white/15 backdrop-blur-sm text-xs font-semibold">
                <span className="text-teal-200">{f.icon}</span>
                {f.label}
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-white/70">
          <span>© 2026 HireSphere People · ESS Portal</span>
          <a href={tenant?.ats_url || 'http://127.0.0.1:5194/login'} className="font-bold text-white hover:underline inline-flex items-center gap-1">
            HR Admin / ATS Studio <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Right Sign-In Form */}
      <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6 emp-fade-up">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold uppercase tracking-wider" style={{ backgroundColor: 'var(--hs-jade-soft)', color: '#047857' }}>
              Employee Login · Port 5196
            </div>
            <h2 className="text-3xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>
              Sign in to My HRMS
            </h2>
            <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
              Enter your corporate email and password provided by your HR or IT team.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-3xl border p-6 sm:p-7 space-y-4 shadow-lg"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            {authError && (
              <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 text-xs font-semibold">
                {authError}
              </div>
            )}
            <label className="block space-y-1.5">
              <span className="text-xs font-bold">Work Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-4 py-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-teal-500/30"
                style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold">Password</span>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 pr-11 py-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-teal-500/30"
                  style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            <Button type="submit" variant="jade" size="lg" loading={busy} className="w-full">
              Enter Employee HRMS <ArrowRight className="w-4 h-4" />
            </Button>
          </form>

          {/* Quick Demo Account Card */}
          <div
            className="rounded-2xl border p-4 space-y-2 text-xs"
            style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
          >
            <div className="font-extrabold text-[10.5px] uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
              Quick Employee Demo Account
            </div>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="font-bold">Vikranth Sunkarpally · Azure DevOps Manager</div>
                <div className="font-mono-num text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                  vikranth.sunkarpally@kalaveda.example.in · HireSphere@2026!
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEmail('vikranth.sunkarpally@kalaveda.example.in');
                  setPassword('HireSphere@2026!');
                }}
              >
                Use
              </Button>
            </div>
          </div>

          <div className="text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
            Are you an HR Admin, Owner, or Recruiter?{' '}
            <a href={tenant?.ats_url || 'http://127.0.0.1:5194/login'} className="font-bold hover:underline" style={{ color: 'var(--hs-jade)' }}>
              Open Employer Admin Portal →
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
