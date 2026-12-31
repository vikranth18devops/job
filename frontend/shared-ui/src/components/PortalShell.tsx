import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, ChevronDown, ChevronLeft, ChevronRight, Command, Grip, LogOut, Menu, Moon, Palette, PanelLeftClose, PanelLeftOpen, RefreshCw, Search, Sun, X } from 'lucide-react';
import { HireSphereLogo, cn } from './primitives';
import { api, API_BASE } from '../lib/api';
import { useAuth, useTheme, useToast } from '../lib/context';
import { ThemeStudioDrawer } from './ThemeStudio';
import { AppFooter } from './AppFooter';

export interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  badge?: string | number;
  group?: string;
}

/** Hook for any portal module page to react to the global top-bar search query in real time. */
export function useGlobalSearch(): [string, (q: string) => void] {
  const [query, setQuery] = useState<string>(() => {
    try { return sessionStorage.getItem('hs_global_search') || ''; } catch { return ''; }
  });
  useEffect(() => {
    const handler = (e: Event) => {
      const val = (e as CustomEvent<string>).detail ?? '';
      setQuery(val);
    };
    window.addEventListener('hs-global-search', handler as EventListener);
    return () => window.removeEventListener('hs-global-search', handler as EventListener);
  }, []);
  const update = (next: string) => {
    try { sessionStorage.setItem('hs_global_search', next); } catch {}
    setQuery(next);
    window.dispatchEvent(new CustomEvent('hs-global-search', { detail: next }));
  };
  return [query, update];
}

/**
 * Multi-Layout Creative PortalShell:
 *  - 'sidebar' : Categorized vertical studio menu (default)
 *  - 'topnav'  : Floating frosted pill top navigation bar
 *  - 'rail'    : Ultra-compact icon rail with hover tooltips
 *  - 'dock'    : Creative macOS-style floating bottom glass dock
 * Plus built-in ⌘K / Ctrl+K Command Palette & Design Studio drawer!
 */
export const PortalShell: React.FC<{
  portalLabel: string;
  accentColor?: string;
  navItems: NavItem[];
  unreadCount?: number;
  notificationPath?: string;
  brandSlot?: React.ReactNode;
  brandCompactSlot?: React.ReactNode;
  allowThemeControls?: boolean;
  children: React.ReactNode;
}> = ({ portalLabel, navItems, unreadCount = 0, notificationPath = '/notifications', brandSlot, brandCompactSlot, allowThemeControls = false, children }) => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme, layout, skin, styleMode, skinMeta, syncFromGlobal } = useTheme();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const handleGlobalRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await qc.invalidateQueries();
      await qc.refetchQueries({ type: 'active' });
      window.dispatchEvent(new CustomEvent('hs-global-refresh'));
      toast('Page data refreshed', 'success');
    } catch {
      toast('Could not refresh data', 'error');
    } finally {
      window.setTimeout(() => setRefreshing(false), 450);
    }
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [launchpadOpen, setLaunchpadOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem('hs_sidebar_collapsed') === '1'; } catch { return false; }
  });
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('hs_nav_groups_collapsed') || '{}') || {}; } catch { return {}; }
  });
  const toggleGroup = (gname: string) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [gname]: !prev[gname] };
      try { localStorage.setItem('hs_nav_groups_collapsed', JSON.stringify(next)); } catch {}
      return next;
    });
  };
  const [globalSearch, setGlobalSearch] = useState<string>(() => {
    try { return sessionStorage.getItem('hs_global_search') || ''; } catch { return ''; }
  });
  const [searchFocused, setSearchFocused] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const activeItem = navItems.find((n) => n.to === location.pathname) || navItems[0];

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem('hs_sidebar_collapsed', next ? '1' : '0'); } catch {}
      return next;
    });
  };

  const applyGlobalSearch = (val: string) => {
    setGlobalSearch(val);
    try { sessionStorage.setItem('hs_global_search', val); } catch {}
    window.dispatchEvent(new CustomEvent('hs-global-search', { detail: val }));
  };

  // Universal live page-content filter helper so typing in the top search box works in ALL modules
  useEffect(() => {
    const q = globalSearch.trim().toLowerCase();
    const timer = window.setTimeout(() => {
      const main = document.querySelector('main');
      if (!main) return;
      const rows = main.querySelectorAll<HTMLElement>('tbody tr');
      rows.forEach((tr) => {
        if (!q) {
          tr.style.display = '';
          return;
        }
        const txt = (tr.innerText || '').toLowerCase();
        tr.style.display = txt.includes(q) ? '' : 'none';
      });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [globalSearch, location.pathname]);

  // Global ⌘K / Ctrl+K shortcut for instant module jumping
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const groupedNav = useMemo(() => {
    const groups: { name: string; items: NavItem[] }[] = [];
    navItems.forEach((item) => {
      const gname = item.group || 'Menu';
      let g = groups.find((x) => x.name === gname);
      if (!g) {
        g = { name: gname, items: [] };
        groups.push(g);
      }
      g.items.push(item);
    });
    return groups;
  }, [navItems]);

  const cmdMatches = navItems.filter((n) =>
    n.label.toLowerCase().includes(cmdQuery.trim().toLowerCase())
  );

  const footerQuickLinks = navItems.slice(0, 5).map((n) => ({ label: n.label, to: n.to }));

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const commandPalette = cmdOpen ? (
    <div className="fixed inset-0 z-[95] flex items-start justify-center pt-20 bg-black/45 backdrop-blur-sm p-4" onClick={() => setCmdOpen(false)}>
      <div
        className="hs-card w-full max-w-lg p-3 shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'var(--hs-surface-solid)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-3 py-2 border-b" style={{ borderColor: 'var(--hs-border)' }}>
          <Search className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} />
          <input
            autoFocus
            value={cmdQuery}
            onChange={(e) => setCmdQuery(e.target.value)}
            placeholder={`Jump to any module in ${portalLabel}...`}
            className="flex-1 text-sm bg-transparent outline-none"
            style={{ color: 'var(--hs-ink)' }}
          />
          <button onClick={() => setCmdOpen(false)} className="text-[10px] font-bold px-2 py-0.5 rounded-md" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>ESC</button>
        </div>
        <div className="max-h-72 overflow-y-auto py-2 space-y-0.5">
          {cmdMatches.length === 0 ? (
            <div className="py-6 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>No matching module found.</div>
          ) : (
            cmdMatches.map((item) => (
              <button
                key={item.to}
                onClick={() => { navigate(item.to); setCmdOpen(false); setCmdQuery(''); }}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium hover:opacity-85 transition text-left"
                style={{ backgroundColor: 'transparent', color: 'var(--hs-ink)' }}
              >
                <span className="flex items-center gap-3">
                  <span style={{ color: 'var(--hs-saffron)' }}>{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>
                  {item.group || 'Module'}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  ) : null;

  const topSearchMatches = navItems.filter((n) =>
    globalSearch.trim() && (
      n.label.toLowerCase().includes(globalSearch.trim().toLowerCase()) ||
      (n.group || '').toLowerCase().includes(globalSearch.trim().toLowerCase())
    )
  );

  const cmdTrigger = (
    <div className="relative hidden md:block w-64 lg:w-80">
      <div
        className="flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-[var(--hs-saffron)]"
        style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
      >
        <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--hs-muted)' }} />
        <input
          value={globalSearch}
          onChange={(e) => applyGlobalSearch(e.target.value)}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => window.setTimeout(() => setSearchFocused(false), 160)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && topSearchMatches.length > 0) {
              navigate(topSearchMatches[0].to);
              setSearchFocused(false);
            } else if (e.key === 'Escape') {
              applyGlobalSearch('');
              setSearchFocused(false);
            }
          }}
          placeholder="Search modules, candidates, jobs..."
          className="flex-1 bg-transparent outline-none text-xs placeholder:opacity-70"
          style={{ color: 'var(--hs-ink)' }}
        />
        {globalSearch ? (
          <button
            type="button"
            onClick={() => applyGlobalSearch('')}
            className="p-0.5 rounded hover:bg-black/10"
            title="Clear search"
          >
            <X className="w-3 h-3" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            title="Open Command Palette (⌘K)"
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0"
            style={{ backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-muted)' }}
          >
            <Command className="w-2.5 h-2.5" />K
          </button>
        )}
      </div>
      {searchFocused && globalSearch.trim().length > 0 && (
        <div
          className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl border shadow-xl overflow-hidden py-1.5"
          style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
        >
          <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider flex items-center justify-between" style={{ color: 'var(--hs-muted)' }}>
            <span>Filtering current page + Modules</span>
            <button type="button" onMouseDown={(e) => { e.preventDefault(); applyGlobalSearch(''); }} className="text-indigo-600 hover:underline normal-case">Reset</button>
          </div>
          {topSearchMatches.length === 0 ? (
            <div className="px-3 py-2 text-[11px]" style={{ color: 'var(--hs-muted)' }}>
              No module named &ldquo;{globalSearch}&rdquo; — filtering table rows on this page.
            </div>
          ) : (
            topSearchMatches.slice(0, 6).map((item) => (
              <button
                key={item.to}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  navigate(item.to);
                  setSearchFocused(false);
                }}
                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-black/[0.04] transition text-left"
                style={{ color: 'var(--hs-ink)' }}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span style={{ color: 'var(--hs-saffron)' }}>{item.icon}</span>
                  <span className="font-semibold truncate">{item.label}</span>
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>
                  {item.group || 'Module'}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );

  const handleQuickToggleTheme = async () => {
    const nextMode: 'light' | 'dark' = theme === 'light' ? 'dark' : 'light';
    toggleTheme();
    if (allowThemeControls) {
      try {
        const res = await api.put('/admin/global-theme', {
          enforce_global_theme: true,
          skin,
          theme: nextMode,
          layout,
          style_mode: styleMode,
        });
        localStorage.setItem('hs_global_theme_changed', String(Date.now()));
        if (res?.data) syncFromGlobal(res.data);
        toast(`Global ${nextMode} mode applied to all modules!`, 'success');
      } catch {}
    }
  };

  const actionControls = (
    <div className="flex items-center gap-2 shrink-0">
      {allowThemeControls && (
        <>
          <button
            onClick={() => setStudioOpen(true)}
            title="Open Global Design Studio (applies to all modules)"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition hover:scale-[1.03] hs-btn-accent"
          >
            <Palette className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Design</span>
          </button>
          <button
            onClick={handleQuickToggleTheme}
            title="Toggle global light/dark mode"
            className="w-9 h-9 rounded-full flex items-center justify-center border hover:opacity-80 transition"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} />}
          </button>
        </>
      )}
      <button
        type="button"
        onClick={handleGlobalRefresh}
        disabled={refreshing}
        className="w-9 h-9 rounded-full flex items-center justify-center border hover:opacity-80 transition disabled:opacity-60"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
        title="Refresh page data"
        aria-label="Refresh page data"
      >
        <RefreshCw className={cn('w-4 h-4', refreshing && 'animate-spin')} />
      </button>
      <button
        onClick={() => navigate(notificationPath)}
        className="relative w-9 h-9 rounded-full flex items-center justify-center border hover:opacity-80 transition"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
        title="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center hs-btn-accent">
            {unreadCount}
          </span>
        )}
      </button>
      <div className="hidden sm:flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
        {user?.avatar_url ? (
          <img
            src={
              /^https?:\/\//i.test(user.avatar_url) || user.avatar_url.startsWith('data:')
                ? user.avatar_url
                : user.avatar_url.startsWith('/api/')
                  ? `${API_BASE.replace(/\/api\/v1\/?$/, '')}${user.avatar_url}`
                  : user.avatar_url
            }
            alt={user?.full_name || 'User'}
            className="w-7 h-7 rounded-full object-cover object-top border border-black/10 shrink-0"
          />
        ) : (
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0"
            style={{ background: `linear-gradient(135deg, ${skinMeta.primary}, ${skinMeta.ai})` }}
          >
            {(user?.full_name || 'U').slice(0, 2).toUpperCase()}
          </div>
        )}
        <span className="text-xs font-semibold max-w-[100px] truncate">{user?.full_name?.split(' ')[0]}</span>
      </div>
      <button
        onClick={handleLogout}
        title="Sign Out"
        className="w-9 h-9 rounded-full flex items-center justify-center border hover:opacity-80 transition"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
      >
        <LogOut className="w-4 h-4" />
      </button>
    </div>
  );

  /* ===================== LAYOUT 0 (NEW INTERACTIVE DEFAULT): OS LAUNCHPAD ===================== */
  if (layout === 'launchpad') {
    return (
      <div className="min-h-screen flex flex-col" style={{ color: 'var(--hs-ink)' }}>
        <header className="sticky top-0 z-30 px-4 sm:px-6 pt-3 pb-2 no-print">
          <div
            className="max-w-[1440px] mx-auto rounded-2xl px-4 h-16 flex items-center justify-between gap-3 border backdrop-blur-xl"
            style={{ backgroundColor: 'color-mix(in srgb, var(--hs-surface) 90%, transparent)', borderColor: 'var(--hs-border)', boxShadow: 'var(--hs-shadow)' }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={() => setLaunchpadOpen(true)}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold hs-btn-accent shadow-sm hover:scale-[1.03] transition"
                title="Open App Launchpad"
              >
                <Grip className="w-4 h-4" />
                <span>Apps</span>
              </button>
              {brandSlot || <HireSphereLogo size={28} />}
              <div className="hidden sm:flex items-center gap-1.5 pl-2 ml-1 border-l text-xs font-semibold truncate" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                {location.pathname !== '/' && (
                  <button onClick={() => navigate(-1)} className="p-1 rounded-lg hover:bg-black/5" title="Back">
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                )}
                <span style={{ color: 'var(--hs-ink)' }} className="truncate">{activeItem?.label || portalLabel}</span>
              </div>
            </div>

            {cmdTrigger}
            {actionControls}
          </div>
        </header>

        <main key={location.pathname} className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto hs-animate-page">
          {children}
        </main>

        <AppFooter portalLabel={portalLabel} variant="compact" quickLinks={footerQuickLinks} />

        {/* Full-screen Interactive Springboard App Launchpad */}
        {launchpadOpen && (
          <div
            className="fixed inset-0 z-[92] flex items-center justify-center bg-slate-950/55 backdrop-blur-md p-4 sm:p-8"
            onClick={() => setLaunchpadOpen(false)}
          >
            <div
              className="hs-card hs-animate-pop w-full max-w-5xl max-h-[86vh] overflow-y-auto p-6 sm:p-8 shadow-2xl space-y-6"
              style={{ backgroundColor: 'var(--hs-surface-solid)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b pb-4" style={{ borderColor: 'var(--hs-border)' }}>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--hs-saffron)' }}>{portalLabel}</div>
                  <h2 className="text-2xl font-extrabold">Interactive Module Launchpad</h2>
                </div>
                <button
                  onClick={() => setLaunchpadOpen(false)}
                  className="w-9 h-9 rounded-full flex items-center justify-center border"
                  style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-6">
                {groupedNav.map((grp) => (
                  <div key={grp.name} className="space-y-2.5">
                    <div className="text-[10.5px] font-bold uppercase tracking-[0.16em]" style={{ color: 'var(--hs-muted)' }}>{grp.name}</div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {grp.items.map((item) => {
                        const active = location.pathname === item.to;
                        return (
                          <button
                            key={item.to}
                            onClick={() => { navigate(item.to); setLaunchpadOpen(false); }}
                            className="p-4 rounded-2xl border text-left flex items-center gap-3 transition hover:-translate-y-0.5 hover:shadow-md group"
                            style={{
                              borderColor: active ? 'var(--hs-saffron)' : 'var(--hs-border)',
                              backgroundColor: active ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-alt)',
                            }}
                          >
                            <div
                              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-110"
                              style={active ? { backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)' } : { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-saffron)' }}
                            >
                              {item.icon}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate" style={{ color: 'var(--hs-ink)' }}>{item.label}</div>
                              {item.badge !== undefined && Number(item.badge) > 0 && (
                                <div className="text-[10px] font-semibold" style={{ color: 'var(--hs-saffron)' }}>{item.badge} unread</div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {commandPalette}
        {allowThemeControls && <ThemeStudioDrawer open={studioOpen} onClose={() => setStudioOpen(false)} publishGlobal />}
      </div>
    );
  }

  /* ===================== LAYOUT 1: CREATIVE FLOATING BOTTOM DOCK ===================== */
  if (layout === 'dock') {
    return (
      <div className="min-h-screen flex flex-col pb-24" style={{ color: 'var(--hs-ink)' }}>
        <header className="sticky top-0 z-20 px-4 sm:px-6 py-3 border-b backdrop-blur-xl no-print" style={{ backgroundColor: 'color-mix(in srgb, var(--hs-surface) 88%, transparent)', borderColor: 'var(--hs-border)' }}>
          <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
            {brandSlot || <HireSphereLogo size={30} subtitle={portalLabel} />}
            {cmdTrigger}
            {actionControls}
          </div>
        </header>

        <main className="flex-1 px-3 py-4 sm:px-6 lg:px-8 sm:py-6 max-w-[1440px] w-full min-w-0 mx-auto overflow-x-clip">{children}</main>

        <AppFooter portalLabel={portalLabel} variant="compact" quickLinks={footerQuickLinks} />

        {/* Centered floating glass dock */}
        <div className="fixed bottom-4 inset-x-4 z-40 flex justify-center pointer-events-none no-print">
          <nav
            className="pointer-events-auto flex items-center gap-1 px-2.5 py-2 rounded-2xl border shadow-2xl backdrop-blur-2xl max-w-full overflow-x-auto no-scrollbar"
            style={{ backgroundColor: 'color-mix(in srgb, var(--hs-surface-solid) 86%, transparent)', borderColor: 'var(--hs-border)' }}
          >
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end
                title={item.label}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl min-w-[60px] transition-all hover:-translate-y-0.5',
                    isActive ? 'hs-btn-accent shadow-md scale-[1.04]' : 'hover:opacity-80'
                  )
                }
                style={({ isActive }) => (isActive ? {} : { color: 'var(--hs-muted)' })}
              >
                <span className="shrink-0">{item.icon}</span>
                <span className="text-[9.5px] font-semibold truncate max-w-[62px]">{item.label.split(' ')[0]}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        {commandPalette}
        {allowThemeControls && <ThemeStudioDrawer open={studioOpen} onClose={() => setStudioOpen(false)} publishGlobal />}
      </div>
    );
  }

  /* ===================== LAYOUT 2: GROUPED SIDEBAR OR SLIM ICON RAIL ===================== */
  if (layout === 'sidebar' || layout === 'rail') {
    const isRail = layout === 'rail' || sidebarCollapsed;
    return (
      <div className="min-h-screen flex" style={{ color: 'var(--hs-ink)' }}>
        {menuOpen && <div className="fixed inset-0 bg-black/45 z-30 lg:hidden" onClick={() => setMenuOpen(false)} />}

        <aside
          className={cn(
            'fixed lg:sticky top-0 left-0 z-40 h-screen shrink-0 flex flex-col border-r transition-all duration-200 no-print',
            isRail ? 'w-[76px]' : 'w-[260px] max-w-[85vw]',
            menuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          )}
          style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
        >
          <div className={cn('h-16 flex items-center border-b', isRail ? 'justify-center px-2' : 'justify-between px-4')} style={{ borderColor: 'var(--hs-border)' }}>
            {isRail ? (brandCompactSlot || <HireSphereLogo size={30} />) : (brandSlot || <HireSphereLogo size={30} subtitle={portalLabel} />)}
            <div className="flex items-center gap-1">
              {layout === 'sidebar' && !isRail && (
                <button
                  type="button"
                  onClick={toggleSidebarCollapsed}
                  title="Collapse menu bar"
                  className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-lg hover:bg-black/[0.06] transition"
                  style={{ color: 'var(--hs-muted)' }}
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              )}
              {!isRail && <button className="lg:hidden p-1" onClick={() => setMenuOpen(false)}><X className="w-5 h-5" /></button>}
            </div>
          </div>

          {layout === 'sidebar' && isRail && (
            <div className="hidden lg:flex justify-center pt-2">
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                title="Expand menu bar"
                className="inline-flex items-center justify-center w-10 h-8 rounded-xl border hover:bg-black/[0.04] transition"
                style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            </div>
          )}

          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
            {groupedNav.map((grp) => {
              const isGroupCollapsed = !isRail && Boolean(collapsedGroups[grp.name]);
              return (
              <div key={grp.name} className="space-y-1">
                {!isRail && groupedNav.length > 1 && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(grp.name)}
                    className="w-full px-3 py-1 rounded-lg flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] hover:bg-black/[0.04] transition"
                    style={{ color: 'var(--hs-muted)' }}
                    title={isGroupCollapsed ? `Expand ${grp.name}` : `Collapse ${grp.name}`}
                  >
                    <span>{grp.name}</span>
                    {isGroupCollapsed ? <ChevronRight className="w-3.5 h-3.5 opacity-70" /> : <ChevronDown className="w-3.5 h-3.5 opacity-70" />}
                  </button>
                )}
                {!isGroupCollapsed && grp.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end
                    title={isRail ? item.label : undefined}
                    onClick={() => setMenuOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center rounded-xl text-[13px] font-semibold transition-all',
                        isRail ? 'justify-center p-3' : 'justify-between gap-2.5 px-3 py-2',
                        isActive ? 'hs-btn-accent shadow-sm' : 'hover:bg-black/[0.04]'
                      )
                    }
                    style={({ isActive }) => (isActive ? {} : { color: 'var(--hs-muted)' })}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span className="shrink-0">{item.icon}</span>
                      {!isRail && <span className="truncate">{item.label}</span>}
                    </span>
                    {!isRail && item.badge !== undefined && Number(item.badge) > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white/25">{item.badge}</span>
                    )}
                  </NavLink>
                ))}
              </div>
            );})}
          </nav>

          {!isRail && (() => {
            const comp = user?.company;
            const isCand = user?.user_type === 'candidate';
            const isAdmin = user?.user_type === 'admin' || user?.roles?.some((r: string) => ['master_super_admin', 'platform_admin', 'content_moderator'].includes(r));
            let title = 'Free Plan';
            let sub = '';
            let dotColor = 'var(--hs-saffron)';
            let bgColor = 'var(--hs-saffron-soft)';
            if (isCand) {
              title = 'Free Forever Plan';
              sub = 'Candidate Account';
              dotColor = 'var(--hs-jade)';
              bgColor = 'var(--hs-jade-soft)';
            } else if (isAdmin) {
              title = user?.roles?.includes('master_super_admin') ? 'Master Super Admin' : 'Platform Admin License';
              sub = 'Full Governance Access';
              dotColor = 'var(--hs-indigo)';
              bgColor = 'var(--hs-indigo-soft)';
            } else if (comp) {
              title = comp.plan_name || (comp.is_enterprise ? 'Enterprise License' : 'Licensed Workspace');
              sub = comp.user_license_key || comp.license_key || (comp.license_tier ? `${String(comp.license_tier).toUpperCase()} Tier` : 'Company Plan');
              dotColor = comp.license_status === 'active' || comp.is_enterprise ? 'var(--hs-jade)' : 'var(--hs-saffron)';
              bgColor = comp.license_status === 'active' || comp.is_enterprise ? 'var(--hs-jade-soft)' : 'var(--hs-saffron-soft)';
            }
            return (
              <div className="p-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="p-3 rounded-xl flex items-center gap-2.5" style={{ backgroundColor: bgColor }}>
                  <div className="w-2 h-2 rounded-full animate-pulse shrink-0" style={{ backgroundColor: dotColor }} />
                  <div className="min-w-0 leading-tight">
                    <div className="text-[11px] font-extrabold truncate" style={{ color: 'var(--hs-ink)' }} title={title}>
                      {title}
                    </div>
                    {sub && (
                      <div className="text-[9.5px] font-mono-num font-semibold truncate opacity-75 mt-0.5" style={{ color: 'var(--hs-ink)' }} title={sub}>
                        {sub}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </aside>

        <div className="flex-1 flex flex-col min-w-0 max-w-full overflow-x-clip">
          <header
            className="sticky top-0 z-20 h-16 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 border-b backdrop-blur-md no-print min-w-0"
            style={{ backgroundColor: 'color-mix(in srgb, var(--hs-surface) 92%, transparent)', borderColor: 'var(--hs-border)' }}
          >
            <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
              <button className="lg:hidden p-2 rounded-xl border" style={{ borderColor: 'var(--hs-border)' }} onClick={() => setMenuOpen(true)}>
                <Menu className="w-4 h-4" />
              </button>
              {layout === 'sidebar' && (
                <button
                  type="button"
                  onClick={toggleSidebarCollapsed}
                  title={sidebarCollapsed ? 'Expand sidebar menu' : 'Minimize sidebar menu'}
                  className="hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-xl border hover:bg-black/[0.04] transition shrink-0"
                  style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)', backgroundColor: 'var(--hs-surface-solid)' }}
                >
                  {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
                </button>
              )}
              {cmdTrigger}
            </div>
            {actionControls}
          </header>

          <main className="flex-1 px-3 py-4 sm:p-6 lg:p-8 max-w-[1440px] w-full min-w-0 mx-auto overflow-x-clip">{children}</main>

          <AppFooter portalLabel={portalLabel} variant="compact" quickLinks={footerQuickLinks} />
        </div>

        {commandPalette}
        {allowThemeControls && <ThemeStudioDrawer open={studioOpen} onClose={() => setStudioOpen(false)} publishGlobal />}
      </div>
    );
  }

  /* ===================== LAYOUT 3: FLOATING TOP PILL BAR ===================== */
  return (
    <div className="min-h-screen flex flex-col" style={{ color: 'var(--hs-ink)' }}>
      <header className="sticky top-0 z-30 px-4 sm:px-6 pt-3 pb-2 no-print">
        <div
          className="max-w-[1420px] mx-auto rounded-full px-4 sm:px-5 h-14 flex items-center justify-between gap-4 border backdrop-blur-xl"
          style={{ backgroundColor: 'var(--hs-surface)', borderColor: 'var(--hs-border)', boxShadow: 'var(--hs-shadow)' }}
        >
          <div className="flex items-center gap-3 shrink-0">
            <button onClick={() => setMenuOpen(!menuOpen)} className="lg:hidden p-2 rounded-full" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
              {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            {brandSlot || <HireSphereLogo size={30} subtitle={portalLabel} />}
          </div>
          {cmdTrigger}
          {actionControls}
        </div>

        <div className="max-w-[1420px] mx-auto mt-2.5 hidden lg:block">
          <nav
            className="flex items-center gap-1 overflow-x-auto no-scrollbar px-2 py-1.5 rounded-full border backdrop-blur-md"
            style={{ backgroundColor: 'var(--hs-surface)', borderColor: 'var(--hs-border)' }}
          >
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold whitespace-nowrap transition-all shrink-0',
                    isActive ? 'hs-btn-accent shadow-sm' : 'hover:opacity-80'
                  )
                }
                style={({ isActive }) => (isActive ? {} : { color: 'var(--hs-muted)' })}
              >
                <span className="shrink-0">{item.icon}</span>
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        {menuOpen && (
          <div className="lg:hidden mt-2 p-3 rounded-3xl border shadow-xl max-h-[70vh] overflow-y-auto" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
            <div className="grid grid-cols-2 gap-1.5">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) => cn('flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-semibold', isActive && 'hs-btn-accent')}
                  style={({ isActive }) => (isActive ? {} : { backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-ink)' })}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1420px] w-full mx-auto">{children}</main>

      <AppFooter portalLabel={portalLabel} variant="compact" quickLinks={footerQuickLinks} />

      {commandPalette}
      {allowThemeControls && <ThemeStudioDrawer open={studioOpen} onClose={() => setStudioOpen(false)} publishGlobal />}
    </div>
  );
};
