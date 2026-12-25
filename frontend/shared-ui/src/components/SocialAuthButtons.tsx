import React, { useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import { api } from '../lib/api';

const GoogleGlyph: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24z" />
    <path fill="#FBBC05" d="M5.29 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4.01-3.1z" />
    <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75z" />
  </svg>
);

const LinkedInGlyph: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <rect width="24" height="24" rx="4" fill="#0A66C2" />
    <path
      fill="#FFFFFF"
      d="M7.5 9.5H5V19h2.5V9.5zM6.25 5.4a1.45 1.45 0 1 0 0 2.9 1.45 1.45 0 0 0 0-2.9zM19 19h-2.5v-4.9c0-1.17-.02-2.67-1.63-2.67-1.63 0-1.88 1.27-1.88 2.58V19H10.5V9.5h2.4v1.3h.03c.33-.63 1.15-1.3 2.37-1.3 2.53 0 3 1.67 3 3.84V19z"
    />
  </svg>
);

export const SocialAuthButtons: React.FC<{
  mode: 'login' | 'register';
  nextPath?: string;
  onNotice?: (message: string) => void;
}> = ({ mode, nextPath, onNotice }) => {
  const [providers, setProviders] = useState<Record<string, any> | null>(null);
  const [setupHint, setSetupHint] = useState<{ provider: string; env: string[]; redirect: string } | null>(null);

  useEffect(() => {
    api.get('/auth/oauth/providers').then((r) => setProviders(r.data)).catch(() => {});
  }, []);

  const handleClick = (prov: 'google' | 'linkedin') => {
    const cfg = providers?.[prov];
    if (cfg?.configured && cfg?.authorize_url) {
      if (cfg.state) sessionStorage.setItem(`hs_oauth_state_${prov}`, cfg.state);
      if (nextPath) sessionStorage.setItem('hs_oauth_next', nextPath);
      window.location.href = cfg.authorize_url;
      return;
    }
    const envVars = cfg?.required_env || (
      prov === 'google'
        ? ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI']
        : ['LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET', 'LINKEDIN_REDIRECT_URI']
    );
    const redirect = cfg?.redirect_uri || `${window.location.origin}/auth/callback/${prov}`;
    setSetupHint({ provider: prov === 'google' ? 'Google' : 'LinkedIn', env: envVars, redirect });
    onNotice?.(`${prov === 'google' ? 'Google' : 'LinkedIn'} OAuth requires API credentials in backend .env`);
  };

  const verb = mode === 'register' ? 'Sign up with' : 'Continue with';

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => handleClick('google')}
          className="h-11 px-4 rounded-xl border bg-white text-slate-800 text-xs font-bold flex items-center justify-center gap-2.5 shadow-sm transition hover:bg-slate-50 hover:shadow"
          style={{ borderColor: '#E2E8F0' }}
        >
          <GoogleGlyph />
          <span>{verb} Google</span>
        </button>
        <button
          type="button"
          onClick={() => handleClick('linkedin')}
          className="h-11 px-4 rounded-xl border bg-white text-slate-800 text-xs font-bold flex items-center justify-center gap-2.5 shadow-sm transition hover:bg-slate-50 hover:shadow"
          style={{ borderColor: '#E2E8F0' }}
        >
          <LinkedInGlyph />
          <span>{verb} LinkedIn</span>
        </button>
      </div>

      {setupHint && (
        <div
          className="p-3 rounded-xl border text-[11.5px] flex items-start gap-2.5 leading-relaxed"
          style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
        >
          <Info className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--hs-saffron)' }} />
          <div className="space-y-1 min-w-0">
            <div className="font-bold">{setupHint.provider} OAuth Setup Required</div>
            <p style={{ color: 'var(--hs-muted)' }}>
              Add these keys in <code>backend/.env</code> and restart the API to activate real {setupHint.provider} sign-up/login:
            </p>
            <div className="font-mono-num text-[10.5px] break-all" style={{ color: 'var(--hs-saffron)' }}>
              {setupHint.env.join(', ')}
            </div>
            <div className="text-[10.5px] break-all" style={{ color: 'var(--hs-muted)' }}>
              Callback URI: <code>{setupHint.redirect}</code>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
