import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, AuthUser, clearSession, getAccessToken, getStoredUser, setSession } from '../lib/api';

export type SkinId = 'nokri-azure' | 'aurora-teal' | 'velvet-rose' | 'midnight-copper' | 'pearl-coral' | 'obsidian-gold' | 'botanical-sage' | 'royal-sapphire' | 'cyber-violet' | 'swiss-mono';
export type LayoutId = 'topnav' | 'sidebar' | 'rail' | 'dock' | 'launchpad';
export type StyleId = 'glass' | 'crisp' | 'bold';

export interface SkinMeta {
  id: SkinId;
  name: string;
  tagline: string;
  swatches: [string, string, string];
  defaultDark?: boolean;
  primary: string;
  primaryEnd: string;
  secondary: string;
  ai: string;
  chartPalette: string[];
}

export const SKINS: SkinMeta[] = [
  {
    id: 'nokri-azure',
    name: 'Nokri Azure Classic',
    tagline: 'Vibrant blue, crisp Poppins & pastel tags',
    swatches: ['#0095EB', '#2563EB', '#10B981'],
    primary: '#0095EB',
    primaryEnd: '#2563EB',
    secondary: '#10B981',
    ai: '#6366F1',
    chartPalette: ['#0095EB', '#2563EB', '#10B981', '#F59E0B', '#1E293B', '#EC4899'],
  },
  {
    id: 'aurora-teal',
    name: 'Aurora Teal & Ember',
    tagline: 'Deep Pacific Teal, Ember Amber & Iris',
    swatches: ['#0D9488', '#F97316', '#4F46E5'],
    primary: '#0D9488',
    primaryEnd: '#0F766E',
    secondary: '#F97316',
    ai: '#4F46E5',
    chartPalette: ['#0D9488', '#4F46E5', '#F97316', '#10B981', '#0F172A', '#0EA5E9'],
  },
  {
    id: 'velvet-rose',
    name: 'Velvet Rose',
    tagline: 'Crimson rose, warm amber & espresso',
    swatches: ['#BE123C', '#F59E0B', '#1E1B24'],
    primary: '#BE123C',
    primaryEnd: '#F43F5E',
    secondary: '#F59E0B',
    ai: '#9333EA',
    chartPalette: ['#BE123C', '#F59E0B', '#9333EA', '#0D9488', '#1E1B24', '#FB7185'],
  },
  {
    id: 'midnight-copper',
    name: 'Midnight Copper',
    tagline: 'Brushed bronze, deep petrol & slate',
    swatches: ['#D97706', '#0E2433', '#14B8A6'],
    defaultDark: true,
    primary: '#EA8C2A',
    primaryEnd: '#F59E0B',
    secondary: '#14B8A6',
    ai: '#60A5FA',
    chartPalette: ['#EA8C2A', '#14B8A6', '#60A5FA', '#F59E0B', '#94A3B8', '#F43F5E'],
  },
  {
    id: 'pearl-coral',
    name: 'Pearl & Coral',
    tagline: 'Sunlit frosted glass & warm vermilion',
    swatches: ['#F45D48', '#5B6AF0', '#10B981'],
    primary: '#F45D48',
    primaryEnd: '#FF8A65',
    secondary: '#10B981',
    ai: '#5B6AF0',
    chartPalette: ['#F45D48', '#5B6AF0', '#10B981', '#F59E0B', '#182230', '#EC4899'],
  },
  {
    id: 'obsidian-gold',
    name: 'Obsidian & Gold',
    tagline: 'Executive luxury dark & champagne',
    swatches: ['#D4A017', '#141418', '#10B981'],
    defaultDark: true,
    primary: '#D4A017',
    primaryEnd: '#F5C84B',
    secondary: '#10B981',
    ai: '#C084FC',
    chartPalette: ['#D4A017', '#F5C84B', '#10B981', '#94A3B8', '#E11D48', '#C084FC'],
  },
  {
    id: 'botanical-sage',
    name: 'Botanical Sage',
    tagline: 'Calm organic pine, oat & terracotta',
    swatches: ['#1F4E3D', '#C96A4B', '#6A9B83'],
    primary: '#1F4E3D',
    primaryEnd: '#2F6F58',
    secondary: '#C96A4B',
    ai: '#5B8A72',
    chartPalette: ['#1F4E3D', '#C96A4B', '#5B8A72', '#D4A373', '#264653', '#84A98C'],
  },
  {
    id: 'royal-sapphire',
    name: 'Royal Sapphire',
    tagline: 'Crisp enterprise blue & sky azure',
    swatches: ['#1D4ED8', '#0EA5E9', '#0F172A'],
    primary: '#1D4ED8',
    primaryEnd: '#3B82F6',
    secondary: '#059669',
    ai: '#0284C7',
    chartPalette: ['#1D4ED8', '#0EA5E9', '#059669', '#0F172A', '#6366F1', '#F59E0B'],
  },
  {
    id: 'cyber-violet',
    name: 'Cyber Violet',
    tagline: 'Electric violet, cyan & magenta AI',
    swatches: ['#7C3AED', '#06B6D4', '#EC4899'],
    defaultDark: true,
    primary: '#7C3AED',
    primaryEnd: '#A855F7',
    secondary: '#06B6D4',
    ai: '#EC4899',
    chartPalette: ['#7C3AED', '#06B6D4', '#EC4899', '#22D3EE', '#A855F7', '#10B981'],
  },
  {
    id: 'swiss-mono',
    name: 'Swiss Mono',
    tagline: 'Architectural B&W + vermilion accent',
    swatches: ['#111111', '#E11D48', '#737373'],
    primary: '#111111',
    primaryEnd: '#2B2B2B',
    secondary: '#E11D48',
    ai: '#525252',
    chartPalette: ['#111111', '#E11D48', '#525252', '#A3A3A3', '#262626', '#F43F5E'],
  },
];

interface ToastItem {
  id: string;
  title: string;
  type: 'success' | 'error' | 'info';
}

interface WelcomeBanner {
  id: string;
  name: string;
  subtitle: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string, mfaCode?: string) => Promise<any>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hasPermission: (perm: string) => boolean;
}

export type ThemeModePref = 'light' | 'dark' | 'system';

export interface PersonalThemePref {
  use_org_default: boolean;
  skin: SkinId;
  mode: ThemeModePref;
  style_mode: StyleId;
}

interface ThemeContextValue {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  setThemeMode: (m: 'light' | 'dark') => void;
  skin: SkinId;
  setSkin: (s: SkinId) => void;
  skinMeta: SkinMeta;
  layout: LayoutId;
  setLayout: (l: LayoutId) => void;
  styleMode: StyleId;
  setStyleMode: (st: StyleId) => void;
  globalThemeEnforced: boolean;
  syncFromGlobal: (cfg: any) => void;
  personalTheme: PersonalThemePref | null;
  applyPersonalTheme: (pref: PersonalThemePref | null) => void;
  clearPersonalTheme: () => void;
}

interface ToastContextValue {
  toast: (title: string, type?: 'success' | 'error' | 'info') => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  toggleTheme: () => {},
  setThemeMode: () => {},
  skin: 'aurora-teal',
  setSkin: () => {},
  skinMeta: SKINS[0],
  layout: 'sidebar',
  setLayout: () => {},
  styleMode: 'crisp',
  setStyleMode: () => {},
  globalThemeEnforced: false,
  syncFromGlobal: () => {},
  personalTheme: null,
  applyPersonalTheme: () => {},
  clearPersonalTheme: () => {},
});
const ToastContext = createContext<ToastContextValue>({ toast: () => {} });

function resolveMode(mode: ThemeModePref): 'light' | 'dark' {
  if (mode === 'system') {
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  return mode;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('hs_theme_v4') === 'dark' ? 'dark' : 'light'
  );
  const [skin, setSkinState] = useState<SkinId>(() => {
    const s = localStorage.getItem('hs_skin_v4') as SkinId;
    return SKINS.some((x) => x.id === s) ? s : 'nokri-azure';
  });
  const [layout, setLayoutState] = useState<LayoutId>(() => {
    const l = localStorage.getItem('hs_layout_v4') as LayoutId;
    return ['topnav', 'sidebar', 'rail', 'dock', 'launchpad'].includes(l) ? l : 'sidebar';
  });
  const [styleMode, setStyleModeState] = useState<StyleId>(() => {
    const st = localStorage.getItem('hs_style_v4') as StyleId;
    return ['glass', 'crisp', 'bold'].includes(st) ? st : 'crisp';
  });
  const [globalThemeEnforced, setGlobalThemeEnforced] = useState(false);
  const [personalTheme, setPersonalTheme] = useState<PersonalThemePref | null>(null);
  const personalActiveRef = React.useRef(false);
  const globalCfgRef = React.useRef<any>(null);

  const applyGlobalConfig = useCallback((cfg: any) => {
    if (!cfg || typeof cfg !== 'object') return;
    if (!cfg.enforce_global_theme) return;
    if (cfg.skin && SKINS.some((x) => x.id === cfg.skin)) setSkinState(cfg.skin);
    if (cfg.theme === 'light' || cfg.theme === 'dark') setTheme(cfg.theme);
    if (cfg.layout && ['topnav', 'sidebar', 'rail', 'dock', 'launchpad'].includes(cfg.layout)) setLayoutState(cfg.layout);
    if (cfg.style_mode && ['glass', 'crisp', 'bold'].includes(cfg.style_mode)) setStyleModeState(cfg.style_mode);
  }, []);

  const syncFromGlobal = useCallback((cfg: any) => {
    if (!cfg || typeof cfg !== 'object') return;
    globalCfgRef.current = cfg;
    setGlobalThemeEnforced(!!cfg.enforce_global_theme);
    // Do not clobber a logged-in candidate's personal Outlook-style theme override
    if (personalActiveRef.current) return;
    applyGlobalConfig(cfg);
  }, [applyGlobalConfig]);

  const applyPersonalTheme = useCallback((pref: PersonalThemePref | null) => {
    if (!pref || pref.use_org_default) {
      personalActiveRef.current = false;
      setPersonalTheme(null);
      if (globalCfgRef.current?.enforce_global_theme) {
        applyGlobalConfig(globalCfgRef.current);
      } else {
        setSkinState('nokri-azure');
        setTheme('light');
        setStyleModeState('crisp');
      }
      return;
    }
    personalActiveRef.current = true;
    setPersonalTheme(pref);
    if (SKINS.some((x) => x.id === pref.skin)) setSkinState(pref.skin);
    if (['glass', 'crisp', 'bold'].includes(pref.style_mode)) setStyleModeState(pref.style_mode);
    setTheme(resolveMode(pref.mode));
  }, [applyGlobalConfig]);

  const clearPersonalTheme = useCallback(() => {
    applyPersonalTheme(null);
  }, [applyPersonalTheme]);

  // Listen to OS dark/light changes when candidate selects "Use system setting"
  useEffect(() => {
    if (!personalTheme || personalTheme.use_org_default || personalTheme.mode !== 'system') return;
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setTheme(e.matches ? 'dark' : 'light');
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [personalTheme]);

  // Poll/sync Master Admin global theme so changes propagate across all portals & origins
  useEffect(() => {
    let active = true;
    const pull = () => {
      api.get('/jobs/global-theme').then((r) => {
        if (active && r?.data) syncFromGlobal(r.data);
      }).catch(() => {});
    };
    pull();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') pull();
    }, 8000);
    const onFocus = () => pull();
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'hs_global_theme_changed') pull();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('storage', onStorage);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('storage', onStorage);
    };
  }, [syncFromGlobal]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    root.setAttribute('data-skin', skin);
    root.setAttribute('data-style', styleMode);
    if (!personalActiveRef.current) {
      localStorage.setItem('hs_theme_v4', theme);
      localStorage.setItem('hs_skin_v4', skin);
      localStorage.setItem('hs_layout_v4', layout);
      localStorage.setItem('hs_style_v4', styleMode);
    }
  }, [theme, skin, layout, styleMode]);

  const toggleTheme = useCallback(() => setTheme((t) => (t === 'light' ? 'dark' : 'light')), []);
  const setThemeMode = useCallback((m: 'light' | 'dark') => setTheme(m), []);
  const setSkin = useCallback((s: SkinId) => {
    setSkinState(s);
    const meta = SKINS.find((x) => x.id === s);
    if (meta?.defaultDark) setTheme('dark');
    else setTheme('light');
  }, []);
  const setLayout = useCallback((l: LayoutId) => setLayoutState(l), []);
  const setStyleMode = useCallback((st: StyleId) => setStyleModeState(st), []);

  const skinMeta = SKINS.find((x) => x.id === skin) || SKINS[0];

  return (
    <ThemeContext.Provider
      value={{
        theme, toggleTheme, setThemeMode, skin, setSkin, skinMeta, layout, setLayout,
        styleMode, setStyleMode, globalThemeEnforced, syncFromGlobal,
        personalTheme, applyPersonalTheme, clearPersonalTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toast = useCallback((title: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = String(Date.now() + Math.random());
    setToasts((prev) => [...prev.slice(-3), { id, title, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 3600);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto rounded-xl px-4 py-3 text-sm font-medium shadow-lg border backdrop-blur-md transition-all"
            style={{
              backgroundColor:
                t.type === 'success'
                  ? 'var(--hs-jade-soft)'
                  : t.type === 'error'
                  ? 'var(--hs-rose-soft)'
                  : 'var(--hs-surface-solid)',
              borderColor:
                t.type === 'success'
                  ? 'var(--hs-jade)'
                  : t.type === 'error'
                  ? 'var(--hs-rose)'
                  : 'var(--hs-border)',
              color: 'var(--hs-ink)',
            }}
          >
            {t.title}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());
  const [loading, setLoading] = useState<boolean>(!!getAccessToken());
  const [welcome, setWelcome] = useState<WelcomeBanner | null>(null);
  const welcomeTimerRef = React.useRef<number | null>(null);

  const showWelcome = useCallback((u: AuthUser) => {
    const first = (u.full_name || 'User').split(' ')[0];
    const roleLabel = u.roles?.includes('master_super_admin')
      ? 'Master Super Admin'
      : u.user_type === 'admin'
      ? 'Platform Administrator'
      : u.company?.name
      ? `${u.company.name}${u.company.member_title ? ` · ${u.company.member_title}` : ''}`
      : 'Candidate Studio · Free';
    if (welcomeTimerRef.current) window.clearTimeout(welcomeTimerRef.current);
    setWelcome({ id: String(Date.now()), name: first, subtitle: roleLabel });
    welcomeTimerRef.current = window.setTimeout(() => {
      setWelcome(null);
    }, 5000);
  }, []);

  useEffect(() => {
    return () => {
      if (welcomeTimerRef.current) window.clearTimeout(welcomeTimerRef.current);
    };
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getAccessToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      if (res?.data) {
        setUser(res.data);
        localStorage.setItem('hs_user', JSON.stringify(res.data));
      }
    } catch {
      clearSession();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string, mfaCode?: string) => {
    const res = await api.post('/auth/login', { email, password, mfa_code: mfaCode || undefined });
    if (res?.data?.mfa_required) return res.data;
    setSession(res.data.access_token, res.data.refresh_token, res.data.user);
    setUser(res.data.user);
    if (res.data.user) showWelcome(res.data.user);
    return res.data;
  }, [showWelcome]);

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout'); } catch {}
    clearSession();
    setUser(null);
    setWelcome(null);
  }, []);

  const hasPermission = useCallback(
    (perm: string) =>
      !!user && (user.roles.includes('master_super_admin') || user.permissions.includes(perm)),
    [user]
  );

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser, hasPermission }}>
      {children}
      {welcome && (
        <div
          key={welcome.id}
          className="fixed top-5 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-2rem)] max-w-md rounded-2xl border shadow-2xl overflow-hidden backdrop-blur-xl hs-animate-pop"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--hs-surface-solid) 95%, transparent)',
            borderColor: 'var(--hs-saffron)',
            color: 'var(--hs-ink)',
          }}
          role="status"
          aria-live="polite"
        >
          <div className="px-5 py-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-extrabold truncate">
                Welcome back, <span style={{ color: 'var(--hs-saffron)' }}>{welcome.name}</span>!
              </div>
              <div className="text-[11.5px] truncate mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                Signed in to {welcome.subtitle}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setWelcome(null)}
              className="w-7 h-7 rounded-full border flex items-center justify-center text-xs hover:opacity-80 shrink-0"
              style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
              title="Dismiss"
            >
              ×
            </button>
          </div>
          <div className="h-1 w-full" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
            <div
              className="h-full"
              style={{
                background: 'linear-gradient(90deg, var(--hs-saffron), var(--hs-jade))',
                animation: 'hsWelcomeCountdown 5s linear forwards',
              }}
            />
          </div>
          <style>{`@keyframes hsWelcomeCountdown { from { width: 100%; } to { width: 0%; } }`}</style>
        </div>
      )}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
