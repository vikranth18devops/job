import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Activity, ArrowUpRight, Building2, CheckCircle2, Cpu, Eye, EyeOff,
  Fingerprint, KeyRound, Lock, Mail, ShieldCheck, Sparkles, Wallet, Zap,
} from 'lucide-react';
import {
  api, CompanyLogo, HireSphereLogo, setSession, useAuth, useToast,
} from '@hiresphere/shared-ui';

const LIGHT_STAGE_CSS = `
@keyframes hsLightAurora1 {
  0%, 100% { transform: translate(0px, 0px) scale(1); }
  50% { transform: translate(60px, -40px) scale(1.14); }
}
@keyframes hsLightAurora2 {
  0%, 100% { transform: translate(0px, 0px) scale(1); }
  50% { transform: translate(-55px, 45px) scale(1.1); }
}
@keyframes hsLightAurora3 {
  0%, 100% { transform: translate(0px, 0px) scale(1); }
  50% { transform: translate(35px, 50px) scale(1.08); }
}
@keyframes hsLightPrismSpin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
@keyframes hsLightSheen {
  0% { transform: translateX(-140%) skewX(-18deg); opacity: 0; }
  35% { opacity: 0.65; }
  100% { transform: translateX(220%) skewX(-18deg); opacity: 0; }
}
@keyframes hsLightFloat {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-7px); }
}
@keyframes hsLightGridDrift {
  0% { background-position: 0px 0px; }
  100% { background-position: 44px 44px; }
}
@keyframes hsLightEnter {
  0% { opacity: 0; transform: translateY(20px) scale(0.975); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes hsLightTextFlow {
  0% { background-position: 0% 50%; }
  100% { background-position: 200% 50%; }
}
@keyframes hsLightOrbit {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
@keyframes hsLightBubble {
  0% { transform: translateY(0) scale(0.95); opacity: 0.35; }
  50% { transform: translateY(-28px) scale(1.06); opacity: 0.65; }
  100% { transform: translateY(0) scale(0.95); opacity: 0.35; }
}
.hs-light-aurora-1 { animation: hsLightAurora1 14s ease-in-out infinite; }
.hs-light-aurora-2 { animation: hsLightAurora2 17s ease-in-out infinite; }
.hs-light-aurora-3 { animation: hsLightAurora3 15s ease-in-out infinite; }
.hs-light-grid {
  background-image:
    linear-gradient(to right, rgba(99, 102, 241, 0.06) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(14, 165, 233, 0.06) 1px, transparent 1px);
  background-size: 44px 44px;
  animation: hsLightGridDrift 12s linear infinite;
}
.hs-light-prism::before {
  content: '';
  position: absolute;
  inset: -135%;
  background: conic-gradient(
    from 0deg,
    rgba(14, 165, 233, 0.12) 0deg,
    rgba(99, 102, 241, 0.12) 190deg,
    #06b6d4 240deg,
    #6366f1 285deg,
    #ec4899 325deg,
    #10b981 350deg,
    rgba(14, 165, 233, 0.12) 360deg
  );
  animation: hsLightPrismSpin 7s linear infinite;
}
.hs-light-sheen {
  animation: hsLightSheen 6.5s ease-in-out infinite;
}
.hs-light-float-1 { animation: hsLightFloat 4.8s ease-in-out infinite; }
.hs-light-float-2 { animation: hsLightFloat 5.6s ease-in-out 0.6s infinite; }
.hs-light-float-3 { animation: hsLightFloat 5.2s ease-in-out 1.2s infinite; }
.hs-light-enter-1 { animation: hsLightEnter 0.65s cubic-bezier(0.16, 1, 0.3, 1) both; }
.hs-light-enter-2 { animation: hsLightEnter 0.78s cubic-bezier(0.16, 1, 0.3, 1) 0.1s both; }
.hs-light-grad-text {
  background-size: 200% auto;
  animation: hsLightTextFlow 4.8s linear infinite;
}
.hs-light-orbit { animation: hsLightOrbit 16s linear infinite; }
.hs-light-bubble { animation: hsLightBubble ease-in-out infinite; }
@keyframes hsBeamGlide {
  0% { transform: translateX(-120%) rotate(-18deg); opacity: 0; }
  20% { opacity: 0.7; }
  80% { opacity: 0.55; }
  100% { transform: translateX(220%) rotate(-18deg); opacity: 0; }
}
@keyframes hsHaloExpand {
  0% { transform: translate(-50%, -50%) scale(0.72); opacity: 0.5; }
  100% { transform: translate(-50%, -50%) scale(1.42); opacity: 0; }
}
.hs-beam-glide-1 { animation: hsBeamGlide 9s ease-in-out infinite; }
.hs-beam-glide-2 { animation: hsBeamGlide 12s ease-in-out 3.5s infinite; }
.hs-beam-glide-3 { animation: hsBeamGlide 10.5s ease-in-out 6s infinite; }
.hs-halo-1 { animation: hsHaloExpand 6s ease-out infinite; }
.hs-halo-2 { animation: hsHaloExpand 6s ease-out 2s infinite; }
.hs-halo-3 { animation: hsHaloExpand 6s ease-out 4s infinite; }
.hs-light-input:-webkit-autofill,
.hs-light-input:-webkit-autofill:hover,
.hs-light-input:-webkit-autofill:focus {
  -webkit-text-fill-color: #0f172a !important;
  -webkit-box-shadow: 0 0 0px 1000px #ffffff inset !important;
  box-shadow: 0 0 0px 1000px #ffffff inset !important;
}
`;

const Candy3DBadge: React.FC<{
  children: React.ReactNode;
  bg: string;
  glow: string;
  size?: 'sm' | 'md';
}> = ({ children, bg, glow, size = 'md' }) => (
  <span
    className={`relative inline-flex items-center justify-center shrink-0 text-white overflow-hidden transition-transform duration-200 hover:scale-110 hover:-rotate-3 ${
      size === 'sm' ? 'w-8 h-8 rounded-[10px] [&>svg]:w-4 [&>svg]:h-4' : 'w-11 h-11 rounded-[14px] [&>svg]:w-5 [&>svg]:h-5'
    }`}
    style={{
      background: bg,
      boxShadow: `0 10px 20px -6px ${glow}, inset 0 1.5px 1px rgba(255,255,255,0.68), inset 0 -2px 3px rgba(0,0,0,0.2)`,
    }}
  >
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-[1.5px] left-[2.5px] right-[2.5px] h-[44%] rounded-t-[10px] opacity-70"
      style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0.06) 100%)' }}
    />
    <span className="relative z-10 inline-flex items-center justify-center drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.26)]">
      {children}
    </span>
  </span>
);

const ORBS = [
  { left: '8%', top: '20%', size: 54, dur: '9s', delay: '0s', border: 'rgba(14,165,233,0.26)' },
  { left: '46%', top: '12%', size: 36, dur: '11s', delay: '1.2s', border: 'rgba(168,85,247,0.25)' },
  { left: '86%', top: '24%', size: 64, dur: '12s', delay: '0.6s', border: 'rgba(16,185,129,0.26)' },
  { left: '22%', bottom: '18%', size: 42, dur: '10s', delay: '2s', border: 'rgba(236,72,153,0.24)' },
  { left: '72%', bottom: '16%', size: 48, dur: '13s', delay: '1.5s', border: 'rgba(99,102,241,0.25)' },
];

/**
 * Lightweight 60fps HTML5 canvas neural-network constellation for the light futuristic canvas.
 * Connects drifting pastel-neon nodes with glowing lines & responds subtly to pointer motion.
 */
const AmbientNetworkCanvas: React.FC<{ accent?: string }> = ({ accent = '#0EA5E9' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let w = (canvas.width = window.innerWidth);
    let h = (canvas.height = window.innerHeight);
    const pointer = { x: -9999, y: -9999 };
    const palette = [accent, '#6366F1', '#D946EF', '#10B981', '#0EA5E9'];

    const count = Math.min(56, Math.max(26, Math.floor((w * h) / 26000)));
    const nodes = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.55,
      vy: (Math.random() - 0.5) * 0.55,
      r: 2.2 + Math.random() * 2.6,
      color: palette[i % palette.length],
    }));

    const onResize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    };
    const onMove = (e: MouseEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };
    const onLeave = () => {
      pointer.x = -9999;
      pointer.y = -9999;
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseleave', onLeave);

    const draw = () => {
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        a.x += a.vx;
        a.y += a.vy;
        if (a.x < -12) a.x = w + 12;
        if (a.x > w + 12) a.x = -12;
        if (a.y < -12) a.y = h + 12;
        if (a.y > h + 12) a.y = -12;

        // Subtle pointer attraction
        const pdx = pointer.x - a.x;
        const pdy = pointer.y - a.y;
        const pdist = Math.hypot(pdx, pdy);
        if (pdist < 170 && pdist > 1) {
          a.x += (pdx / pdist) * 0.35;
          a.y += (pdy / pdist) * 0.35;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(pointer.x, pointer.y);
          ctx.strokeStyle = `rgba(99, 102, 241, ${(1 - pdist / 170) * 0.28})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Pairwise glowing constellation edges
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 145) {
            const alpha = (1 - dist / 145) * 0.24;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = `rgba(14, 165, 233, ${alpha})`;
            ctx.lineWidth = 1.05;
            ctx.stroke();
          }
        }

        // Glowing node core
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r * 2.2, 0, Math.PI * 2);
        ctx.fillStyle = `${a.color}22`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fillStyle = a.color;
        ctx.globalAlpha = 0.72;
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseleave', onLeave);
    };
  }, [accent]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] w-full h-full"
    />
  );
};

export const EmployerAuthPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [licenseKey, setLicenseKey] = useState('');
  const [licenseRequired, setLicenseRequired] = useState(false);
  const [busy, setBusy] = useState(false);

  const { refreshUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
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

  const accent = tenant?.brand_color || '#0EA5E9';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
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

  const DEPT_DOT_PALETTE = ['#10B981', '#0EA5E9', '#F59E0B', '#3B82F6', '#F97316', '#8B5CF6', '#EC4899', '#14B8A6'];
  const dockRoles = tenant?.company_code === 'KAL1' || !tenant
    ? [
        { label: 'Owner', email: 'employer@kalaveda.example.in', dot: '#6366F1' },
        { label: 'HR Mgr', email: 'hr@kalaveda.example.in', dot: '#10B981' },
        { label: 'Recruiter', email: 'recruiter@kalaveda.example.in', dot: '#0EA5E9' },
        { label: 'Finance', email: 'finance@kalaveda.example.in', dot: '#F59E0B' },
        { label: 'IT Assets', email: 'it@kalaveda.example.in', dot: '#3B82F6' },
        { label: 'Facilities', email: 'facilities@kalaveda.example.in', dot: '#F97316' },
      ]
    : [
        {
          label: 'Owner',
          email: tenant.owner_email || `admin@${tenant.slug.split('-')[0]}.com`,
          dot: '#6366F1',
        },
        ...((tenant.department_logins || []).map((d: any, idx: number) => ({
          label: d.department_name || 'Dept Admin',
          email: d.email,
          dot: DEPT_DOT_PALETTE[idx % DEPT_DOT_PALETTE.length],
        }))),
      ];

  const inputCls =
    'hs-light-input w-full px-3.5 py-2.5 rounded-xl bg-white/90 border border-slate-200/90 text-slate-900 placeholder-slate-400 text-sm outline-none focus:bg-white focus:border-sky-500 focus:ring-4 focus:ring-sky-500/15 shadow-sm transition';

  const featureTiles = [
    {
      floatCls: 'hs-light-float-1',
      icon: (
        <Candy3DBadge
          bg="radial-gradient(circle at 28% 22%, #67E8F9 0%, #06B6D4 52%, #0E7490 100%)"
          glow="rgba(6, 182, 212, 0.55)"
        >
          <Cpu />
        </Candy3DBadge>
      ),
      title: 'AI Talent Pipeline',
      desc: 'Automated screening, referral sync & smart shortlisting in real time.',
    },
    {
      floatCls: 'hs-light-float-2',
      icon: (
        <Candy3DBadge
          bg="radial-gradient(circle at 28% 22%, #F5A3FF 0%, #D946EF 50%, #A21CAF 100%)"
          glow="rgba(217, 70, 239, 0.5)"
        >
          <ShieldCheck />
        </Candy3DBadge>
      ),
      title: 'BGV & Exit Clearances',
      desc: '5-stage sequence across Manager, IT, Admin, HR & Finance.',
    },
    {
      floatCls: 'hs-light-float-3',
      icon: (
        <Candy3DBadge
          bg="radial-gradient(circle at 28% 22%, #6EE7B7 0%, #10B981 52%, #047857 100%)"
          glow="rgba(16, 185, 129, 0.5)"
        >
          <Wallet />
        </Candy3DBadge>
      ),
      title: 'Payroll & Finance Sync',
      desc: 'Weekly timesheet-to-ledger updates with full audit trails.',
    },
  ];

  return (
    <div
      className="min-h-screen relative text-slate-900 overflow-hidden flex flex-col justify-between"
      style={{
        background: 'linear-gradient(135deg, #F6FAFF 0%, #EEF4FF 42%, #FBF4FF 78%, #F0FDF9 100%)',
      }}
    >
      <style>{LIGHT_STAGE_CSS}</style>

      {/* Soft Animated Drifting Grid */}
      <div className="pointer-events-none fixed inset-0 hs-light-grid opacity-80" />

      {/* Interactive 60fps Neural Constellation Canvas */}
      <AmbientNetworkCanvas accent={accent} />

      {/* Pulsing Concentric Prism Halo Rings */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-[1]">
        <span className="absolute left-1/2 top-1/2 w-[520px] h-[520px] rounded-full border border-sky-400/35 hs-halo-1" />
        <span className="absolute left-1/2 top-1/2 w-[520px] h-[520px] rounded-full border border-indigo-400/35 hs-halo-2" />
        <span className="absolute left-1/2 top-1/2 w-[520px] h-[520px] rounded-full border border-fuchsia-400/30 hs-halo-3" />
      </div>

      {/* Diagonal Sweeping Light-Prism Ribbons */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-[1]">
        <div
          className="absolute top-[18%] -left-1/3 w-[65vw] h-[3px] rounded-full blur-[1px] hs-beam-glide-1"
          style={{ background: 'linear-gradient(90deg, transparent, rgba(14,165,233,0.65), rgba(99,102,241,0.55), transparent)' }}
        />
        <div
          className="absolute top-[52%] -left-1/3 w-[70vw] h-[4px] rounded-full blur-[1.5px] hs-beam-glide-2"
          style={{ background: 'linear-gradient(90deg, transparent, rgba(217,70,239,0.5), rgba(14,165,233,0.6), transparent)' }}
        />
        <div
          className="absolute top-[78%] -left-1/3 w-[60vw] h-[3px] rounded-full blur-[1px] hs-beam-glide-3"
          style={{ background: 'linear-gradient(90deg, transparent, rgba(16,185,129,0.55), rgba(99,102,241,0.5), transparent)' }}
        />
      </div>

      {/* Pastel Futuristic Aurora Blobs */}
      <div
        className="pointer-events-none fixed -top-36 -left-24 w-[520px] h-[520px] rounded-full blur-[95px] opacity-55 hs-light-aurora-1"
        style={{ background: `radial-gradient(circle, ${accent}55 0%, #93C5FD 55%, transparent 80%)` }}
      />
      <div
        className="pointer-events-none fixed -bottom-32 -right-24 w-[560px] h-[560px] rounded-full blur-[105px] opacity-50 hs-light-aurora-2"
        style={{ background: 'radial-gradient(circle, #F5D0FE 0%, #C4B5FD 55%, transparent 80%)' }}
      />
      <div
        className="pointer-events-none fixed top-1/3 right-1/4 w-[380px] h-[380px] rounded-full blur-[100px] opacity-45 hs-light-aurora-3"
        style={{ background: 'radial-gradient(circle, #A7F3D0 0%, #BAE6FD 55%, transparent 80%)' }}
      />

      {/* Floating Glass Orb Rings */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {ORBS.map((o, i) => (
          <span
            key={i}
            className="absolute rounded-full bg-white/30 backdrop-blur-sm hs-light-bubble"
            style={{
              left: o.left,
              top: o.top,
              bottom: o.bottom,
              width: o.size,
              height: o.size,
              border: `1.5px solid ${o.border}`,
              boxShadow: 'inset 0 2px 6px rgba(255,255,255,0.85), 0 12px 28px -12px rgba(99,102,241,0.2)',
              animationDuration: o.dur,
              animationDelay: o.delay,
            }}
          />
        ))}
      </div>

      {/* Top Floating Frosted Glass Navbar */}
      <header className="relative z-20 px-4 sm:px-8 pt-4">
        <div className="max-w-7xl mx-auto px-4 py-2.5 rounded-2xl bg-white/75 border border-white/90 backdrop-blur-xl shadow-[0_8px_30px_rgb(15,23,42,0.06)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {tenant ? (
              <>
                <div className="bg-white rounded-xl p-0.5 shadow-sm border border-slate-100 shrink-0">
                  <CompanyLogo name={tenant.name} logoUrl={tenant.logo_url} color={accent} size={30} />
                </div>
                <div className="min-w-0">
                  <div className="font-extrabold text-sm text-slate-900 truncate">{tenant.name}</div>
                  <div className="text-[10px] text-sky-600 font-mono-num font-bold uppercase tracking-wider truncate">
                    {tenant.company_code || 'TENANT'} · ATS Portal
                  </div>
                </div>
              </>
            ) : (
              <HireSphereLogo subtitle="ATS" />
            )}
          </div>

          <div className="hidden md:flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-[10.5px] font-bold tracking-wider uppercase text-emerald-700">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            {tenant ? `NODE /c/${tenant.slug}` : 'SYSTEM ONLINE · TLS 1.3'}
          </div>

          <a
            href={tenant?.hrms_url || 'http://127.0.0.1:5196/login'}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 border border-slate-200/90 hover:border-sky-300 text-[11px] font-bold text-slate-800 shadow-sm transition shrink-0"
          >
            Employee HRMS <ArrowUpRight className="w-3.5 h-3.5 text-sky-600" />
          </a>
        </div>
      </header>

      {/* Main Split Command Console */}
      <main className="relative z-20 flex-1 flex items-center justify-center px-4 sm:px-8 py-6">
        <div className="w-full max-w-6xl grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* LEFT: Luminous Showcase */}
          <section className="lg:col-span-7 space-y-6 hs-light-enter-1 hidden lg:block">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/85 border border-sky-200/80 shadow-sm text-[11px] font-extrabold uppercase tracking-[0.16em] text-sky-700">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              {tenant ? `${tenant.company_code || 'DEDICATED'} · Private Command Node` : 'Next-Gen Enterprise Talent OS'}
            </div>

            <div className="space-y-3">
              <h1 className="text-5xl font-black tracking-tight leading-[1.06] text-slate-900">
                <span className="block">{tenant ? tenant.name : 'Command Your'}</span>
                <span className="bg-clip-text text-transparent bg-gradient-to-r from-sky-600 via-indigo-600 to-fuchsia-600 hs-light-grad-text">
                  {tenant ? 'Talent Command Center' : 'Hiring Universe'}
                </span>
              </h1>
              <p className="text-sm text-slate-600 max-w-xl leading-relaxed font-medium">
                {tenant?.tagline ||
                  'One luminous, zero-trust workspace for AI sourcing, structured interviews, BGV clearance, onboarding, exits, and real-time payroll sync.'}
              </p>
            </div>

            {/* 3 Levitating White Glass 3D Feature Cards */}
            <div className="grid sm:grid-cols-3 gap-4 pt-2">
              {featureTiles.map((f) => (
                <div
                  key={f.title}
                  className={`${f.floatCls} group relative rounded-2xl p-4 bg-white/80 hover:bg-white border border-white shadow-[0_14px_34px_-14px_rgba(79,70,229,0.18)] backdrop-blur-xl transition-all duration-300 hover:-translate-y-1.5`}
                >
                  <div className="mb-3">{f.icon}</div>
                  <div className="text-xs font-extrabold text-slate-900 mb-1">{f.title}</div>
                  <div className="text-[11px] text-slate-500 leading-snug">{f.desc}</div>
                </div>
              ))}
            </div>

            {/* Clean Light Telemetry Pills */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {[
                { icon: <Activity className="w-3.5 h-3.5 text-emerald-600" />, text: '99.98% Uptime SLA' },
                { icon: <Zap className="w-3.5 h-3.5 text-amber-500" />, text: 'Real-Time Referral Sync' },
                { icon: <Fingerprint className="w-3.5 h-3.5 text-indigo-600" />, text: 'Role-Isolated RBAC' },
              ].map((s) => (
                <span
                  key={s.text}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/80 border border-slate-200/80 shadow-sm text-[11px] font-bold text-slate-700"
                >
                  {s.icon} {s.text}
                </span>
              ))}
            </div>
          </section>

          {/* RIGHT: Frosted White Prism Access Card */}
          <section className="lg:col-span-5 w-full max-w-md mx-auto hs-light-enter-2">
            <div className="lg:hidden text-center mb-5 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 border border-sky-200 text-[10px] font-extrabold uppercase tracking-widest text-sky-700 shadow-sm">
                <Sparkles className="w-3 h-3 text-amber-500" />
                {tenant ? `${tenant.company_code || 'TENANT'} · ATS` : 'Next-Gen Hiring OS'}
              </div>
              <h1 className="text-3xl font-black tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-slate-900 via-indigo-600 to-sky-600 hs-light-grad-text">
                {tenant ? tenant.name : 'HireSphere ATS'}
              </h1>
            </div>

            {/* Animated Prism Conic Border */}
            <div className="relative rounded-[30px] p-[2px] overflow-hidden hs-light-prism shadow-[0_24px_60px_-20px_rgba(79,70,229,0.28)]">
              <div className="relative rounded-[28px] bg-white/90 backdrop-blur-2xl p-6 sm:p-7 space-y-5 overflow-hidden">
                {/* Glossy diagonal shimmer sweep */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/70 to-transparent hs-light-sheen"
                />

                {/* Card Header */}
                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-mono-num font-bold uppercase tracking-[0.18em] text-indigo-600">
                      Access Portal
                    </div>
                    <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                      Sign In to Workspace
                    </h2>
                  </div>
                  <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
                    <span className="absolute inset-0 rounded-full border border-dashed border-sky-400/70 hs-light-orbit" />
                    <Candy3DBadge
                      size="sm"
                      bg="radial-gradient(circle at 28% 22%, #7DD3FC 0%, #0EA5E9 52%, #4F46E5 100%)"
                      glow="rgba(14, 165, 233, 0.5)"
                    >
                      <Fingerprint />
                    </Candy3DBadge>
                  </div>
                </div>

                <form onSubmit={submit} className="relative z-10 space-y-3.5">

                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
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
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                    <input
                      type={showPw ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      className={`${inputCls} pl-10 pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 transition z-10"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {(licenseRequired || tenant?.license_pending === true) ? (
                    <div className="space-y-1.5 p-3 rounded-xl bg-amber-50 border border-amber-300/80">
                      <label className="text-[10.5px] font-extrabold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-amber-600" /> Employer License Key Required (First Login)
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-amber-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                        <input
                          type="text"
                          required
                          value={licenseKey}
                          onChange={(e) => setLicenseKey(e.target.value.toUpperCase())}
                          placeholder="e.g. HS-LIC-XXXX-XXXX"
                          className={`${inputCls} pl-10 font-mono-num uppercase border-amber-300 focus:border-amber-500 focus:ring-amber-500/20`}
                        />
                      </div>
                    </div>
                  ) : tenant?.license_activated ? (
                    <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200/90 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> License Active
                      </span>
                      <span className="text-emerald-800/80 font-mono-num text-[10.5px]">
                        {tenant.license_renews_at
                          ? `Renews ${new Date(tenant.license_renews_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`
                          : tenant.license_activated_at
                            ? `Activated ${new Date(tenant.license_activated_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`
                            : 'Verified Workspace'}
                      </span>
                    </div>
                  ) : null}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 rounded-xl font-extrabold text-sm text-white bg-gradient-to-r from-sky-500 via-indigo-600 to-fuchsia-600 hover:brightness-110 active:scale-[0.98] transition-all shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 disabled:opacity-60 inline-flex items-center justify-center gap-2"
                  >
                    {busy ? 'Signing in...' : 'Launch Command Center'}
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="relative z-10 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Role-Isolated Session
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-sky-500" /> Multi-Tenant
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Bottom Floating Frosted Role Quick-Fill Dock */}
      <footer className="relative z-20 px-4 pb-5 flex flex-col items-center gap-2">
        <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 inline-flex items-center gap-1.5">
          <KeyRound className="w-3.5 h-3.5 text-indigo-500" /> Quick Fill Demo Role
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 p-2 rounded-2xl bg-white/80 border border-white backdrop-blur-xl shadow-[0_12px_32px_-12px_rgba(15,23,42,0.12)]">
          {dockRoles.map((r) => (
            <button
              key={r.email}
              type="button"
              onClick={() => {
                setEmail(r.email);
                setPassword('HireSphere@2026!');
              }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 border border-slate-200/90 hover:border-sky-300 text-[11px] font-bold text-slate-800 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:scale-105"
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
