import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity, ArrowRight, ArrowUpRight, Briefcase, Building2, CheckCircle2,
  Eye, EyeOff, Lock, Mail, Moon, Palette, Shield, ShieldCheck, Sun, Users,
} from 'lucide-react';
import {
  HireSphereLogo, ThemeStudioDrawer, useAuth, useTheme, useToast,
} from '@hiresphere/shared-ui';

const QUICK_ROLES = [
  { label: 'Super Admin', initials: 'SA', email: 'admin@hiresphere.in', color: '#0F172A' },
  { label: 'Finance', initials: 'FA', email: 'finance@hiresphere.in', color: '#B45309' },
  { label: 'Moderator', initials: 'CM', email: 'moderator@hiresphere.in', color: '#0369A1' },
];

export const AdminAuthPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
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

  const candUrl = window.location.port === '5195' ? 'http://127.0.0.1:5193/' : '/';
  const empUrl = window.location.port === '5195' ? 'http://127.0.0.1:5194/' : '/employer/';
  const hrmsUrl = window.location.port === '5195' ? 'http://127.0.0.1:5196/' : '/employee/';

  return (
    <div
      className={`min-h-screen flex flex-col relative overflow-x-clip transition-colors duration-300 ${isDark ? 'text-slate-100' : 'text-slate-900'}`}
      style={{
        backgroundColor: isDark ? '#070B14' : '#F8FAFC',
        backgroundImage: isDark
          ? 'radial-gradient(rgba(148,163,184,0.14) 1px, transparent 1px)'
          : 'radial-gradient(rgba(15,23,42,0.09) 1px, transparent 1px)',
        backgroundSize: '26px 26px',
      }}
    >
      <ThemeStudioDrawer open={studioOpen} onClose={() => setStudioOpen(false)} />

      {/* Ambient Abstract Motion Background */}
      <style>{`
        @keyframes hsBlobDriftA {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          50% { transform: translate3d(52px, 34px, 0) scale(1.12); }
        }
        @keyframes hsBlobDriftB {
          0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
          50% { transform: translate3d(-44px, -30px, 0) scale(1.14); }
        }
        @keyframes hsSpinSlow {
          from { transform: translate(-50%, -50%) rotate(0deg); }
          to { transform: translate(-50%, -50%) rotate(360deg); }
        }
        @keyframes hsSpinReverse {
          from { transform: translate(-50%, -50%) rotate(360deg); }
          to { transform: translate(-50%, -50%) rotate(0deg); }
        }
        @keyframes hsParticleRise {
          0% { transform: translateY(0) scale(0.8); opacity: 0; }
          20% { opacity: 0.7; }
          80% { opacity: 0.5; }
          100% { transform: translateY(-220px) scale(1.15); opacity: 0; }
        }
        @keyframes hsRingPulse {
          0% { transform: translate(-50%, -50%) scale(0.9); opacity: 0.45; }
          100% { transform: translate(-50%, -50%) scale(1.3); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .hs-bg-anim { animation: none !important; }
        }
      `}</style>
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
        {/* Soft Breathing Aurora Mesh Blobs */}
        <div
          className="hs-bg-anim absolute -top-32 -left-24 w-[540px] h-[540px] rounded-full blur-3xl opacity-60"
          style={{ background: 'radial-gradient(circle, rgba(99,102,241,0.34), rgba(56,189,248,0.20), transparent 70%)', animation: 'hsBlobDriftA 13s ease-in-out infinite' }}
        />
        <div
          className="hs-bg-anim absolute -bottom-36 -right-24 w-[580px] h-[580px] rounded-full blur-3xl opacity-60"
          style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.30), rgba(251,191,36,0.18), transparent 70%)', animation: 'hsBlobDriftB 15s ease-in-out infinite' }}
        />
        <div
          className="hs-bg-anim absolute top-1/3 left-1/2 -translate-x-1/2 w-[420px] h-[420px] rounded-full blur-3xl opacity-35"
          style={{ background: 'radial-gradient(circle, rgba(59,130,246,0.24), transparent 70%)', animation: 'hsBlobDriftA 18s ease-in-out infinite reverse' }}
        />

        {/* Delicate Rotating Orbital Rings + Traveling Nodes */}
        <svg
          className="hs-bg-anim absolute left-1/2 top-1/2 w-[760px] h-[760px] opacity-40"
          viewBox="0 0 760 760"
          style={{ animation: 'hsSpinSlow 42s linear infinite' }}
        >
          <circle cx="380" cy="380" r="340" fill="none" stroke="rgba(79,70,229,0.25)" strokeWidth="1" strokeDasharray="6 10" />
          <circle cx="380" cy="40" r="5" fill="#4F46E5" />
          <circle cx="720" cy="380" r="4" fill="#10B981" />
        </svg>
        <svg
          className="hs-bg-anim absolute left-1/2 top-1/2 w-[580px] h-[580px] opacity-35"
          viewBox="0 0 580 580"
          style={{ animation: 'hsSpinReverse 30s linear infinite' }}
        >
          <circle cx="290" cy="290" r="250" fill="none" stroke="rgba(16,185,129,0.28)" strokeWidth="1" strokeDasharray="4 14" />
          <circle cx="290" cy="40" r="4.5" fill="#0284C7" />
          <circle cx="40" cy="290" r="3.5" fill="#F59E0B" />
        </svg>

        {/* Soft Expanding Pulse Rings Behind Center Vault */}
        <div
          className="hs-bg-anim absolute left-1/2 top-1/2 w-[480px] h-[480px] rounded-full border border-indigo-400/20"
          style={{ animation: 'hsRingPulse 6.5s ease-out infinite' }}
        />
        <div
          className="hs-bg-anim absolute left-1/2 top-1/2 w-[480px] h-[480px] rounded-full border border-emerald-400/20"
          style={{ animation: 'hsRingPulse 6.5s ease-out 3.25s infinite' }}
        />

        {/* Subtle Rising Luminous Particles */}
        {[
          { left: '12%', bottom: '8%', size: 6, color: '#4F46E5', dur: '9s', delay: '0s' },
          { left: '22%', bottom: '18%', size: 4, color: '#0EA5E9', dur: '11s', delay: '1.5s' },
          { left: '34%', bottom: '6%', size: 5, color: '#10B981', dur: '10s', delay: '3s' },
          { left: '66%', bottom: '10%', size: 5, color: '#4F46E5', dur: '12s', delay: '0.8s' },
          { left: '78%', bottom: '16%', size: 6, color: '#10B981', dur: '9.5s', delay: '2.2s' },
          { left: '88%', bottom: '8%', size: 4, color: '#F59E0B', dur: '11.5s', delay: '4s' },
        ].map((p, i) => (
          <span
            key={i}
            className="hs-bg-anim absolute rounded-full blur-[0.5px]"
            style={{
              left: p.left,
              bottom: p.bottom,
              width: p.size,
              height: p.size,
              backgroundColor: p.color,
              animation: `hsParticleRise ${p.dur} ease-in-out ${p.delay} infinite`,
            }}
          />
        ))}
      </div>

      {/* Centered Floating Pill Topbar */}
      <header className="relative z-20 pt-5 px-4 flex justify-center">
        <div
          className={`w-full max-w-4xl flex items-center justify-between gap-3 px-4 py-2 rounded-full backdrop-blur-xl border transition-colors ${
            isDark
              ? 'bg-slate-900/80 border-white/10 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.6)]'
              : 'bg-white/80 border-white shadow-[0_8px_30px_-12px_rgba(15,23,42,0.12)]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <HireSphereLogo subtitle="Master Admin" />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase tracking-wider ${
                isDark
                  ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                  : 'bg-emerald-50 border-emerald-200/80 text-emerald-700'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live
            </span>
            <button
              type="button"
              onClick={() => setStudioOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition ${
                isDark
                  ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Themes</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition ${
                isDark
                  ? 'bg-white/10 hover:bg-white/20 text-amber-300'
                  : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
              }`}
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Bento-Orbit Main Canvas */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div className="w-full max-w-6xl grid lg:grid-cols-12 gap-5 items-center">
          {/* Left Bento Orbit Stack */}
          <div className="hidden lg:flex lg:col-span-3 flex-col gap-4">
            <div
              className={`rounded-3xl backdrop-blur-xl border p-5 space-y-3 transition-colors ${
                isDark
                  ? 'bg-slate-900/75 border-white/10 shadow-[0_14px_40px_-18px_rgba(0,0,0,0.65)]'
                  : 'bg-white/80 border-white shadow-[0_14px_40px_-18px_rgba(15,23,42,0.14)]'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Connected Portals
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Candidate', port: ':5193', icon: Users, tint: '#0284C7', bg: isDark ? 'rgba(14,165,233,0.15)' : '#E0F2FE' },
                  { label: 'Employer', port: ':5194', icon: Briefcase, tint: '#6366F1', bg: isDark ? 'rgba(99,102,241,0.15)' : '#EEF2FF' },
                  { label: 'HRMS', port: ':5196', icon: Building2, tint: '#10B981', bg: isDark ? 'rgba(16,185,129,0.15)' : '#D1FAE5' },
                  { label: 'Master', port: ':5195', icon: Shield, tint: '#F59E0B', bg: isDark ? 'rgba(245,158,11,0.15)' : '#FEF3C7' },
                ].map((p) => {
                  const Icon = p.icon;
                  return (
                    <div
                      key={p.label}
                      className={`p-2.5 rounded-2xl border space-y-1 ${
                        isDark ? 'bg-slate-950/60 border-white/10' : 'bg-slate-50/90 border-slate-100'
                      }`}
                    >
                      <span
                        className="w-7 h-7 rounded-xl inline-flex items-center justify-center"
                        style={{ backgroundColor: p.bg, color: p.tint }}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <div className={`text-[11px] font-bold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>{p.label}</div>
                      <div className="text-[9.5px] font-mono text-slate-400">{p.port}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div
              className={`rounded-3xl backdrop-blur-xl border p-5 space-y-2.5 transition-colors ${
                isDark
                  ? 'bg-slate-900/75 border-white/10 shadow-[0_14px_40px_-18px_rgba(0,0,0,0.65)]'
                  : 'bg-white/80 border-white shadow-[0_14px_40px_-18px_rgba(15,23,42,0.14)]'
              }`}
            >
              <div className={`flex items-center gap-2 text-xs font-bold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                <Activity className="w-4 h-4 text-emerald-500" />
                Governance Layer
              </div>
              <div className={`space-y-1.5 text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                <div className="flex items-center justify-between">
                  <span>RBAC Scope</span>
                  <span className={`font-mono font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>Level 0</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Tenant Isolation</span>
                  <span className="font-semibold text-emerald-500">Strict</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Audit Stream</span>
                  <span className="font-semibold text-sky-500">Active</span>
                </div>
              </div>
            </div>
          </div>

          {/* Centerpiece Hero Sign-In Vault */}
          <div className="lg:col-span-6 w-full max-w-md mx-auto">
            <div
              className={`rounded-[32px] backdrop-blur-2xl border p-7 sm:p-9 space-y-6 transition-colors ${
                isDark
                  ? 'bg-slate-900/88 border-white/15 shadow-[0_30px_80px_-24px_rgba(0,0,0,0.8)]'
                  : 'bg-white/95 border-white shadow-[0_30px_80px_-24px_rgba(15,23,42,0.22)]'
              }`}
            >
              {/* Centered Shield Crest */}
              <div className="flex flex-col items-center text-center space-y-3">
                <div
                  className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-[0_12px_28px_-10px_rgba(15,23,42,0.55)] ring-8 ${
                    isDark
                      ? 'bg-indigo-600 text-white ring-indigo-500/20'
                      : 'bg-slate-900 text-white ring-slate-100'
                  }`}
                >
                  <ShieldCheck className="w-7 h-7 text-emerald-300" />
                </div>
                <div className="space-y-1">
                  <h1 className={`text-2xl sm:text-[26px] font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Master Admin Sign In
                  </h1>
                  <p className={`text-xs max-w-xs mx-auto ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    Unified command console for employers, candidates, billing, licenses &amp; security.
                  </p>
                </div>
              </div>

              <form onSubmit={submit} className="space-y-4">
                <label className="block space-y-1.5">
                  <span className={`text-[11px] font-bold pl-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Administrator Email</span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@hiresphere.in"
                      required
                      className={`w-full pl-10 pr-4 py-3 rounded-2xl border text-sm placeholder:text-slate-400 outline-none transition ${
                        isDark
                          ? 'bg-slate-950/75 border-white/10 text-white focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/20'
                          : 'bg-slate-50 border-slate-200/90 text-slate-900 focus:bg-white focus:border-slate-900 focus:ring-4 focus:ring-slate-900/5'
                      }`}
                    />
                  </div>
                </label>

                <label className="block space-y-1.5">
                  <span className={`text-[11px] font-bold pl-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Password</span>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      required
                      className={`w-full pl-10 pr-11 py-3 rounded-2xl border text-sm placeholder:text-slate-400 outline-none transition ${
                        isDark
                          ? 'bg-slate-950/75 border-white/10 text-white focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/20'
                          : 'bg-slate-50 border-slate-200/90 text-slate-900 focus:bg-white focus:border-slate-900 focus:ring-4 focus:ring-slate-900/5'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? 'Hide password' : 'Show password'}
                      className={`absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 transition ${isDark ? 'hover:text-white' : 'hover:text-slate-700'}`}
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className={`w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-2xl text-sm font-bold text-white hover:brightness-110 transition disabled:opacity-60 ${
                    isDark
                      ? 'bg-gradient-to-r from-indigo-600 via-indigo-500 to-emerald-500 shadow-[0_14px_30px_-12px_rgba(79,70,229,0.65)]'
                      : 'bg-gradient-to-r from-slate-900 via-slate-800 to-blue-900 shadow-[0_14px_30px_-12px_rgba(15,23,42,0.5)]'
                  }`}
                >
                  {busy ? 'Authenticating...' : 'Enter Command Center'}
                  {!busy && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>

              {/* Quick Fill Avatar Chips */}
              <div className={`pt-4 border-t space-y-2.5 ${isDark ? 'border-white/10' : 'border-slate-100'}`}>
                <div className="text-center text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
                  Quick Fill Role
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {QUICK_ROLES.map((r) => {
                    const active = email.toLowerCase() === r.email.toLowerCase();
                    return (
                      <button
                        key={r.email}
                        type="button"
                        onClick={() => {
                          setEmail(r.email);
                          setPassword('HireSphere@2026!');
                        }}
                        className={`flex flex-col items-center gap-1.5 py-2.5 px-2 rounded-2xl border transition ${
                          active
                            ? isDark
                              ? 'bg-indigo-600 text-white border-indigo-400 shadow-sm'
                              : 'bg-slate-900 text-white border-slate-900 shadow-sm'
                            : isDark
                              ? 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                              : 'bg-slate-50 text-slate-700 border-slate-200/80 hover:bg-white hover:border-slate-300'
                        }`}
                      >
                        <span
                          className="w-7 h-7 rounded-full text-[10px] font-black text-white inline-flex items-center justify-center"
                          style={{ backgroundColor: active ? '#10B981' : r.color }}
                        >
                          {r.initials}
                        </span>
                        <span className="text-[10.5px] font-bold truncate max-w-full">{r.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Right Bento Orbit Stack */}
          <div className="hidden lg:flex lg:col-span-3 flex-col gap-4">
            <div
              className={`rounded-3xl backdrop-blur-xl border p-5 space-y-3 transition-colors ${
                isDark
                  ? 'bg-slate-900/75 border-white/10 shadow-[0_14px_40px_-18px_rgba(0,0,0,0.65)]'
                  : 'bg-white/80 border-white shadow-[0_14px_40px_-18px_rgba(15,23,42,0.14)]'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Security Posture
              </div>
              <div className="flex items-center gap-3">
                <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                  <svg className="w-12 h-12 -rotate-90" viewBox="0 0 36 36">
                    <circle cx="18" cy="18" r="15.5" fill="none" stroke={isDark ? '#1E293B' : '#E2E8F0'} strokeWidth="3.5" />
                    <circle
                      cx="18" cy="18" r="15.5" fill="none" stroke="#10B981" strokeWidth="3.5"
                      strokeDasharray="97.4" strokeDashoffset="0" strokeLinecap="round"
                    />
                  </svg>
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 absolute" />
                </div>
                <div>
                  <div className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>100% Enforced</div>
                  <div className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Hashed auth &amp; RBAC gates</div>
                </div>
              </div>
            </div>

            <div
              className={`rounded-3xl backdrop-blur-xl border p-5 space-y-2.5 transition-colors ${
                isDark
                  ? 'bg-slate-900/75 border-white/10 shadow-[0_14px_40px_-18px_rgba(0,0,0,0.65)]'
                  : 'bg-white/80 border-white shadow-[0_14px_40px_-18px_rgba(15,23,42,0.14)]'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Switch Portal
              </div>
              <div className="space-y-1.5">
                {[
                  { label: 'Candidate Hub', href: candUrl },
                  { label: 'Employer ATS', href: empUrl },
                  { label: 'Employee HRMS', href: hrmsUrl },
                ].map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                      isDark
                        ? 'bg-slate-950/60 hover:bg-white/10 border-white/10 text-slate-200 hover:text-white'
                        : 'bg-slate-50/90 hover:bg-slate-100 border-slate-100 text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    <span>{link.label}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Compact Mobile Switcher Footer */}
      <footer className={`lg:hidden relative z-10 pb-6 px-4 flex flex-wrap items-center justify-center gap-4 text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
        <a href={candUrl} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-0.5 ${isDark ? 'hover:text-white' : 'hover:text-slate-900'}`}>Candidate <ArrowUpRight className="w-3 h-3" /></a>
        <a href={empUrl} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-0.5 ${isDark ? 'hover:text-white' : 'hover:text-slate-900'}`}>Employer ATS <ArrowUpRight className="w-3 h-3" /></a>
        <a href={hrmsUrl} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-0.5 ${isDark ? 'hover:text-white' : 'hover:text-slate-900'}`}>Employee HRMS <ArrowUpRight className="w-3 h-3" /></a>
      </footer>
    </div>
  );
};
