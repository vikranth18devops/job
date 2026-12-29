import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import {
  api, AppFooter, Button, Card, HireSphereLogo, Input, Badge, SocialAuthButtons, setSession, useAuth, useToast,
} from '@hiresphere/shared-ui';

export const AuthPage: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const { login, refreshUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') {
        const res = await login(email, password, mfaRequired ? mfaCode : undefined);
        if (res?.mfa_required) {
          setMfaRequired(true);
          toast('Enter your authenticator code to finish signing in.', 'info');
          return;
        }
        toast('Welcome back to HireSphere!', 'success');
        navigate('/');
      } else {
        const res = await api.post('/auth/register/candidate', {
          full_name: fullName, email, mobile: mobile || undefined, password, accept_terms: true, accept_privacy: true,
        });
        setSession(res.data.access_token, res.data.refresh_token, res.data.user);
        await refreshUser();
        toast('Account created! Browse jobs freely — complete your profile & photo anytime.', 'success');
        navigate('/jobs');
      }
    } catch (err: any) {
      toast(err.message || 'Authentication failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen hs-hero-aurora flex flex-col">
      <header className="px-6 py-4 flex items-center justify-between max-w-7xl w-full mx-auto">
        <HireSphereLogo subtitle="Candidate Studio" />
      </header>

      <div className="flex-1 grid lg:grid-cols-12 gap-8 items-center max-w-7xl w-full mx-auto px-6 py-8">
        <div className="lg:col-span-7 space-y-6">
          <Badge tone="saffron" dot>India & Global Career Marketplace</Badge>
          <h1 className="text-4xl sm:text-6xl font-bold leading-[1.06] tracking-tight" style={{ color: 'var(--hs-ink)' }}>
            Find work built for your{' '}
            <span className="bg-clip-text text-transparent" style={{ backgroundImage: 'linear-gradient(135deg, var(--hs-saffron) 0%, var(--hs-orchid) 100%)' }}>next leap.</span>
          </h1>
          <p className="text-base sm:text-lg max-w-xl leading-relaxed" style={{ color: 'var(--hs-muted)' }}>
            Verified employers, transparent INR & USD compensation bands, explainable skill matching, and a built-in resume & interview studio.
          </p>
          <div className="grid sm:grid-cols-3 gap-4 pt-2 max-w-xl">
            {[
              { k: 'Verified', v: 'Zero spam listings' },
              { k: 'Explainable', v: 'Human-first AI match' },
              { k: 'DPDP Ready', v: 'Full privacy control' },
            ].map((item) => (
              <div key={item.k} className="hs-card p-4">
                <div className="font-display font-bold text-sm" style={{ color: 'var(--hs-indigo)' }}>{item.k}</div>
                <div className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>{item.v}</div>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-4 text-xs" style={{ color: 'var(--hs-muted)' }}>
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4" style={{ color: 'var(--hs-jade)' }} /> End-to-end encrypted sessions</span>
            <span className="inline-flex items-center gap-1.5"><Sparkles className="w-4 h-4" style={{ color: 'var(--hs-orchid)' }} /> Transparent salary ranges</span>
          </div>
        </div>

        <div className="lg:col-span-5">
          <Card className="p-7 shadow-xl">
            <div className="flex rounded-xl p-1 mb-6" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
              {(['login', 'register'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => { setMode(tab); setMfaRequired(false); }}
                  className="flex-1 py-2 text-sm font-semibold rounded-lg transition"
                  style={mode === tab ? { backgroundColor: 'var(--hs-surface)', color: 'var(--hs-ink)', boxShadow: 'var(--hs-shadow)' } : { color: 'var(--hs-muted)' }}
                >
                  {tab === 'login' ? 'Sign In' : 'Create Account'}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <>
                  <Input label="Full Name" placeholder="Isha Chatterjee" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                  <Input label="Mobile Number (optional)" placeholder="+91 98111 00001" value={mobile} onChange={(e) => setMobile(e.target.value)} />
                </>
              )}
              <Input label="Email Address" type="email" placeholder="you@example.in" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <Input label="Password" type="password" placeholder="Min. 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} required />
              {mfaRequired && (
                <Input label="Authenticator Code (MFA)" placeholder="123456" value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} required />
              )}

              <Button type="submit" variant="saffron" size="lg" loading={busy} className="w-full">
                {mode === 'login' ? (mfaRequired ? 'Verify & Sign In' : 'Sign In to Studio') : 'Join HireSphere'}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>

            {mode === 'login' && (
              <div className="mt-5 pt-4 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-[11px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--hs-muted)' }}>
                  Demo Seed Accounts (Development)
                </div>
                <div className="space-y-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full justify-between"
                    onClick={() => { setEmail('candidate@hiresphere.in'); setPassword('HireSphere@2026!'); }}
                  >
                    <span className="truncate text-left">candidate@hiresphere.in</span>
                    <span className="shrink-0 ml-2" style={{ color: 'var(--hs-saffron)' }}>Fill</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full justify-between h-auto py-2"
                    onClick={() => { setEmail('aarvik.sunkarpally@hiresphere.in'); setPassword('HireSphere@2026!'); }}
                  >
                    <span className="flex flex-col items-start text-left min-w-0">
                      <span className="truncate font-bold">aarvik.sunkarpally@hiresphere.in</span>
                      <span className="text-[10px] font-normal truncate" style={{ color: 'var(--hs-muted)' }}>
                        Aarvik Siddesh Sunkarpally · QA Automation
                      </span>
                    </span>
                    <span className="shrink-0 ml-2" style={{ color: 'var(--hs-saffron)' }}>Fill</span>
                  </Button>
                </div>
              </div>
            )}

            <div className="my-5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
              <span className="h-px flex-1" style={{ backgroundColor: 'var(--hs-border)' }} />
              <span>or {mode === 'register' ? 'sign up with' : 'continue with'}</span>
              <span className="h-px flex-1" style={{ backgroundColor: 'var(--hs-border)' }} />
            </div>

            <SocialAuthButtons mode={mode} onNotice={(m) => toast(m, 'info')} />
          </Card>
        </div>
      </div>

      <AppFooter
        portalLabel="Candidate Access"
        variant="compact"
        quickLinks={[
          { label: 'Explore Jobs', to: '/explore' },
        ]}
      />
    </div>
  );
};
