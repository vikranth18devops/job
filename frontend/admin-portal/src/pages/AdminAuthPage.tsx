import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Moon, Sun, ArrowRight, Palette } from 'lucide-react';
import { api, AppFooter, Badge, Button, Card, HireSphereLogo, Input, ThemeStudioDrawer, useAuth, useTheme, useToast } from '@hiresphere/shared-ui';

export const AdminAuthPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const nav = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email, password);
      toast('Authenticated to Master Admin Command', 'success');
      nav('/');
    } catch (err: any) {
      toast(err.message || 'Access denied', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen hs-hero-aurora flex flex-col">
      <header className="px-6 py-4 flex justify-between items-center max-w-6xl w-full mx-auto">
        <HireSphereLogo subtitle="Master Command" />
        <div className="flex items-center gap-2">
          <button onClick={() => setStudioOpen(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold hs-btn-accent">
            <Palette className="w-3.5 h-3.5" /> Themes
          </button>
          <button onClick={toggleTheme} className="p-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface)', borderColor: 'var(--hs-border)' }}>
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} />}
          </button>
        </div>
      </header>
      <ThemeStudioDrawer open={studioOpen} onClose={() => setStudioOpen(false)} />
      <div className="flex-1 flex items-center justify-center p-6">
        <Card className="w-full max-w-md p-8 shadow-2xl space-y-5">
          <div className="space-y-2">
            <Badge tone="indigo" dot>Enterprise Governance</Badge>
            <h1 className="text-2xl font-extrabold">Master Admin Sign In</h1>
            <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Restricted to Platform Admin, Finance, Support, Moderator & Super Admin roles.</p>
          </div>
          <form onSubmit={submit} className="space-y-4">
            <Input label="Administrator Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Input label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <Button type="submit" variant="primary" size="lg" loading={busy} className="w-full">
              <ShieldCheck className="w-4 h-4" /> Enter Command Center <ArrowRight className="w-4 h-4" />
            </Button>
          </form>
          <div className="pt-4 border-t space-y-2 text-xs" style={{ borderColor: 'var(--hs-border)' }}>
            <div className="font-semibold uppercase tracking-wider text-[10px]" style={{ color: 'var(--hs-muted)' }}>Development Admin Credentials</div>
            {[
              { label: 'Master Super Admin', email: 'admin@hiresphere.in' },
              { label: 'Finance Admin', email: 'finance@hiresphere.in' },
              { label: 'Content Moderator', email: 'moderator@hiresphere.in' },
            ].map((a) => (
              <button key={a.email} type="button" onClick={() => { setEmail(a.email); setPassword('HireSphere@2026!'); }} className="w-full flex justify-between px-3 py-2 rounded-lg" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                <span>{a.label}</span>
                <span className="font-mono-num" style={{ color: 'var(--hs-saffron)' }}>Fill</span>
              </button>
            ))}
          </div>
        </Card>
      </div>

      <AppFooter
        portalLabel="Master Command"
        variant="compact"
        quickLinks={[
          { label: 'Job Marketplace', href: window.location.port === '5195' ? 'http://127.0.0.1:5193/' : '/' },
          { label: 'Employer ATS', href: window.location.port === '5195' ? 'http://127.0.0.1:5194/' : '/employer/' },
        ]}
      />
    </div>
  );
};
