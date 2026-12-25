import React, { useState } from 'react';
import { Check, Globe, Moon, Palette, Sun, X, Columns, PanelLeft, LayoutGrid, Compass, Grip } from 'lucide-react';
import { api } from '../lib/api';
import { LayoutId, SKINS, SkinId, StyleId, useTheme, useToast } from '../lib/context';

export const ThemeStudioDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  publishGlobal?: boolean;
}> = ({ open, onClose, publishGlobal = false }) => {
  const { theme, setThemeMode, skin, setSkin, layout, setLayout, styleMode, setStyleMode, syncFromGlobal } = useTheme();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const persistGlobal = async (patch: {
    theme?: 'light' | 'dark';
    skin?: SkinId;
    layout?: LayoutId;
    style_mode?: StyleId;
  }) => {
    if (!publishGlobal) return;
    setSaving(true);
    try {
      const payload = {
        enforce_global_theme: true,
        skin: patch.skin ?? skin,
        theme: patch.theme ?? theme,
        layout: patch.layout ?? layout,
        style_mode: patch.style_mode ?? styleMode,
      };
      const res = await api.put('/admin/global-theme', payload);
      localStorage.setItem('hs_global_theme_changed', String(Date.now()));
      if (res?.data) syncFromGlobal(res.data);
      toast('Global theme applied to all modules!', 'success');
    } catch (e: any) {
      toast(e.message || 'Could not publish global theme', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMode = (m: 'light' | 'dark') => {
    setThemeMode(m);
    persistGlobal({ theme: m });
  };

  const handleSkin = (s: SkinId) => {
    const meta = SKINS.find((x) => x.id === s);
    const nextMode: 'light' | 'dark' = meta?.defaultDark ? 'dark' : 'light';
    setSkin(s);
    persistGlobal({ skin: s, theme: nextMode });
  };

  const handleLayout = (l: LayoutId) => {
    setLayout(l);
    persistGlobal({ layout: l });
  };

  const handleStyle = (st: StyleId) => {
    setStyleMode(st);
    persistGlobal({ style_mode: st });
  };

  const layouts: { id: LayoutId; label: string; desc: string; icon: React.ReactNode }[] = [
    { id: 'launchpad', label: 'OS Launchpad', desc: 'Minimal pill bar + visual app grid', icon: <Grip className="w-4 h-4" /> },
    { id: 'sidebar', label: 'Grouped Sidebar', desc: 'Categorized vertical studio menu', icon: <PanelLeft className="w-4 h-4" /> },
    { id: 'topnav', label: 'Top Pill Bar', desc: 'Full-width floating top menu', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'rail', label: 'Icon Rail', desc: 'Ultra-compact workspace width', icon: <Columns className="w-4 h-4" /> },
    { id: 'dock', label: 'Floating Dock', desc: 'Creative bottom glass launcher', icon: <Compass className="w-4 h-4" /> },
  ];

  const styles: { id: StyleId; label: string; desc: string }[] = [
    { id: 'glass', label: 'Soft Glass', desc: 'Rounded & frosted' },
    { id: 'crisp', label: 'Sharp Crisp', desc: 'Clean hairline grid' },
    { id: 'bold', label: 'Bold Offset', desc: 'Tactile heavy border' },
  ];

  return (
    <div className="fixed inset-0 z-[90] flex justify-end bg-black/40 backdrop-blur-[2px]" onClick={onClose}>
      <div
        className="w-full max-w-sm h-full overflow-y-auto p-6 border-l shadow-2xl space-y-6"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b" style={{ borderColor: 'var(--hs-border)' }}>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center hs-btn-accent">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">Design Studio</h3>
              <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                {publishGlobal ? 'Applies live to ALL portals & modules' : 'Live skin, layout & density switcher'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full flex items-center justify-center" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
            <X className="w-4 h-4" />
          </button>
        </div>

        {publishGlobal && (
          <div
            className="p-3 rounded-xl border text-[11.5px] flex items-center gap-2 font-semibold"
            style={{ backgroundColor: 'var(--hs-jade-soft)', borderColor: 'var(--hs-jade)', color: 'var(--hs-jade)' }}
          >
            <Globe className="w-4 h-4 shrink-0" />
            <span>{saving ? 'Publishing theme to all modules…' : 'MASTER Control · Changes push globally'}</span>
          </div>
        )}

        {/* Light / Dark Mode */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--hs-muted)' }}>Appearance</div>
          <div className="grid grid-cols-2 gap-2">
            {([
              { id: 'light', label: 'Light Daylight', icon: <Sun className="w-4 h-4" /> },
              { id: 'dark', label: 'Dark Studio', icon: <Moon className="w-4 h-4" /> },
            ] as const).map((m) => (
              <button
                key={m.id}
                disabled={saving}
                onClick={() => handleMode(m.id)}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold border transition"
                style={{
                  borderColor: theme === m.id ? 'var(--hs-saffron)' : 'var(--hs-border)',
                  backgroundColor: theme === m.id ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-alt)',
                  color: 'var(--hs-ink)',
                }}
              >
                {m.icon} {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Color Combinations */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--hs-muted)' }}>Color Combinations ({SKINS.length})</div>
          <div className="space-y-2">
            {SKINS.map((s) => {
              const active = skin === s.id;
              return (
                <button
                  key={s.id}
                  disabled={saving}
                  onClick={() => handleSkin(s.id)}
                  className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition hover:scale-[1.01]"
                  style={{
                    borderColor: active ? 'var(--hs-saffron)' : 'var(--hs-border)',
                    backgroundColor: active ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-alt)',
                  }}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex -space-x-1.5">
                      {s.swatches.map((hex, i) => (
                        <span key={i} className="w-5 h-5 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: hex }} />
                      ))}
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-tight">{s.name}</div>
                      <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{s.tagline}</div>
                    </div>
                  </div>
                  {active && <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--hs-saffron)' }} />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Layout Options */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--hs-muted)' }}>Navigation View Mode</div>
          <div className="space-y-2">
            {layouts.map((l) => {
              const active = layout === l.id;
              return (
                <button
                  key={l.id}
                  disabled={saving}
                  onClick={() => handleLayout(l.id)}
                  className="w-full flex items-center gap-3 p-3 rounded-xl border text-left transition"
                  style={{
                    borderColor: active ? 'var(--hs-saffron)' : 'var(--hs-border)',
                    backgroundColor: active ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-alt)',
                  }}
                >
                  <span style={{ color: active ? 'var(--hs-saffron)' : 'var(--hs-muted)' }}>{l.icon}</span>
                  <div className="flex-1">
                    <div className="text-xs font-bold">{l.label}</div>
                    <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{l.desc}</div>
                  </div>
                  {active && <Check className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Card Geometry Styles */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--hs-muted)' }}>Card &amp; Button Feel</div>
          <div className="grid grid-cols-3 gap-2">
            {styles.map((st) => {
              const active = styleMode === st.id;
              return (
                <button
                  key={st.id}
                  disabled={saving}
                  onClick={() => handleStyle(st.id)}
                  className="p-2.5 rounded-xl border text-center transition"
                  style={{
                    borderColor: active ? 'var(--hs-saffron)' : 'var(--hs-border)',
                    backgroundColor: active ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-alt)',
                  }}
                >
                  <div className="text-[11px] font-bold">{st.label}</div>
                  <div className="text-[9.5px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>{st.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-[10.5px] text-center pt-2" style={{ color: 'var(--hs-muted)' }}>
          {publishGlobal
            ? 'Every change automatically updates Candidate Marketplace, Employer ATS & Master Admin.'
            : 'All selections apply instantaneously & persist in your browser.'}
        </p>
      </div>
    </div>
  );
};
