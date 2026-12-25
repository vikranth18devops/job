import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Monitor, Moon, Palette, RotateCcw, Sun, X } from 'lucide-react';
import {
  api,
  PersonalThemePref,
  SKINS,
  SkinId,
  StyleId,
  ThemeModePref,
  useTheme,
  useToast,
} from '@hiresphere/shared-ui';

const MODE_OPTIONS: { id: ThemeModePref; label: string; desc: string; icon: React.ReactNode }[] = [
  { id: 'light', label: 'Light', desc: 'Bright & clean', icon: <Sun className="w-3.5 h-3.5" /> },
  { id: 'dark', label: 'Dark', desc: 'Easy on the eyes', icon: <Moon className="w-3.5 h-3.5" /> },
  { id: 'system', label: 'System', desc: 'Match device', icon: <Monitor className="w-3.5 h-3.5" /> },
];

const STYLE_OPTIONS: { id: StyleId; label: string; desc: string }[] = [
  { id: 'crisp', label: 'Crisp', desc: 'Sharp hairline cards' },
  { id: 'glass', label: 'Soft Glass', desc: 'Rounded & frosted' },
  { id: 'bold', label: 'Bold', desc: 'Defined contrast edges' },
];

const ModePreviewCard: React.FC<{ id: ThemeModePref }> = ({ id }) => {
  if (id === 'light') {
    return (
      <div className="h-11 w-full rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col">
        <div className="h-2.5 bg-slate-100 border-b border-slate-200 flex items-center px-1.5 gap-0.5">
          <span className="w-1 h-1 rounded-full bg-slate-300" />
          <span className="w-1 h-1 rounded-full bg-slate-300" />
        </div>
        <div className="flex-1 flex gap-1 p-1.5">
          <div className="w-4 rounded bg-slate-100" />
          <div className="flex-1 flex flex-col gap-1">
            <div className="h-1.5 w-3/4 rounded bg-slate-200" />
            <div className="h-1.5 w-1/2 rounded bg-slate-100" />
          </div>
        </div>
      </div>
    );
  }
  if (id === 'dark') {
    return (
      <div className="h-11 w-full rounded-lg border border-slate-700 bg-slate-900 overflow-hidden flex flex-col">
        <div className="h-2.5 bg-slate-800 border-b border-slate-700 flex items-center px-1.5 gap-0.5">
          <span className="w-1 h-1 rounded-full bg-slate-600" />
          <span className="w-1 h-1 rounded-full bg-slate-600" />
        </div>
        <div className="flex-1 flex gap-1 p-1.5">
          <div className="w-4 rounded bg-slate-800" />
          <div className="flex-1 flex flex-col gap-1">
            <div className="h-1.5 w-3/4 rounded bg-slate-700" />
            <div className="h-1.5 w-1/2 rounded bg-slate-800" />
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="h-11 w-full rounded-lg border border-slate-300 overflow-hidden relative">
      <div className="absolute inset-0 bg-white" />
      <div
        className="absolute inset-0 bg-slate-900"
        style={{ clipPath: 'polygon(100% 0, 100% 100%, 0 100%)' }}
      />
      <div className="absolute top-1.5 left-1.5 w-4 h-1.5 rounded bg-slate-200" />
      <div className="absolute bottom-1.5 right-1.5 w-5 h-1.5 rounded bg-slate-700" />
    </div>
  );
};

export const OutlookThemePanel: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { skin, theme, styleMode, personalTheme, applyPersonalTheme, clearPersonalTheme } = useTheme();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [savedFlag, setSavedFlag] = useState(false);

  const isCustom = !!personalTheme && !personalTheme.use_org_default;
  const activeMode: ThemeModePref = isCustom ? personalTheme.mode : theme;
  const activeSkin: SkinId = isCustom ? personalTheme.skin : skin;
  const activeStyle: StyleId = isCustom ? personalTheme.style_mode : styleMode;

  const saveMut = useMutation({
    mutationFn: (pref: PersonalThemePref) => api.put('/candidates/preferences/theme', pref),
    onMutate: (pref) => {
      applyPersonalTheme(pref);
    },
    onSuccess: (res) => {
      if (res?.data) applyPersonalTheme(res.data);
      qc.invalidateQueries({ queryKey: ['cand-theme-pref'] });
      setSavedFlag(true);
      window.setTimeout(() => setSavedFlag(false), 2200);
    },
    onError: (e: any) => {
      toast(e.message || 'Could not save theme preference', 'error');
    },
  });

  const resetMut = useMutation({
    mutationFn: () => api.del('/candidates/preferences/theme'),
    onSuccess: () => {
      clearPersonalTheme();
      qc.invalidateQueries({ queryKey: ['cand-theme-pref'] });
      toast('Reverted to default HireSphere theme', 'info');
    },
    onError: (e: any) => toast(e.message || 'Could not reset theme', 'error'),
  });

  const updatePref = (patch: Partial<PersonalThemePref>) => {
    saveMut.mutate({
      use_org_default: false,
      skin: patch.skin ?? activeSkin,
      mode: patch.mode ?? activeMode,
      style_mode: patch.style_mode ?? activeStyle,
    });
  };

  return (
    <div className="space-y-5">
      {/* Status bar */}
      <div
        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-[11.5px]"
        style={{
          backgroundColor: isCustom ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-alt)',
          borderColor: 'var(--hs-border)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: isCustom ? 'var(--hs-saffron)' : 'var(--hs-jade)' }}
          />
          <span className="font-semibold truncate">
            {saveMut.isPending
              ? 'Saving preference...'
              : savedFlag
              ? 'Saved to your account'
              : isCustom
              ? 'Personal theme active (follows your login)'
              : 'Using HireSphere default theme'}
          </span>
        </div>
        {isCustom && (
          <button
            type="button"
            onClick={() => resetMut.mutate()}
            disabled={resetMut.isPending}
            className="inline-flex items-center gap-1 font-bold hover:opacity-80 shrink-0"
            style={{ color: 'var(--hs-saffron)' }}
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
        )}
      </div>

      {/* Appearance Mode (Light / Dark / System) */}
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--hs-muted)' }}>
          Appearance Mode
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {MODE_OPTIONS.map((m) => {
            const selected = isCustom ? activeMode === m.id : activeMode === m.id && m.id !== 'system';
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => updatePref({ mode: m.id })}
                className="group p-2 rounded-xl border text-left transition relative hover:scale-[1.01]"
                style={{
                  borderColor: selected ? 'var(--hs-saffron)' : 'var(--hs-border)',
                  backgroundColor: selected ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-solid)',
                  boxShadow: selected ? '0 0 0 1px var(--hs-saffron)' : undefined,
                }}
              >
                <ModePreviewCard id={m.id} />
                <div className="mt-2 flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 text-xs font-bold">
                    {m.icon}
                    {m.label}
                  </span>
                  {selected && (
                    <span
                      className="w-4 h-4 rounded-full flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: 'var(--hs-saffron)' }}
                    >
                      <Check className="w-2.5 h-2.5" />
                    </span>
                  )}
                </div>
                {!compact && (
                  <div className="text-[10.5px] mt-0.5 truncate" style={{ color: 'var(--hs-muted)' }}>
                    {m.desc}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Outlook-Style Theme Palette Grid */}
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--hs-muted)' }}>
          Color Theme
        </div>
        <div className={compact ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5'}>
          {SKINS.map((s) => {
            const selected = activeSkin === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() =>
                  updatePref({
                    skin: s.id,
                    mode: s.defaultDark ? 'dark' : activeMode === 'system' ? 'system' : 'light',
                  })
                }
                className="rounded-xl border overflow-hidden text-left transition hover:scale-[1.02]"
                style={{
                  borderColor: selected ? s.primary : 'var(--hs-border)',
                  backgroundColor: 'var(--hs-surface-solid)',
                  boxShadow: selected ? `0 0 0 2px ${s.primary}33` : undefined,
                }}
                title={s.tagline}
              >
                {/* Miniature Outlook-style window strip */}
                <div
                  className="h-9 w-full relative flex items-end p-1.5"
                  style={{
                    background: `linear-gradient(135deg, ${s.primary}, ${s.primaryEnd})`,
                  }}
                >
                  <div className="flex items-center gap-1">
                    {s.swatches.map((hex, i) => (
                      <span
                        key={i}
                        className="w-3 h-3 rounded-full border border-white/70 shadow-sm"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  {selected && (
                    <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-white text-slate-900 flex items-center justify-center shadow">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>
                <div className="px-2.5 py-2">
                  <div className="text-[11.5px] font-bold truncate" style={{ color: 'var(--hs-ink)' }}>
                    {s.name.replace(' Classic', '').replace(' & Ember', '')}
                  </div>
                  <div className="text-[10px] truncate" style={{ color: 'var(--hs-muted)' }}>
                    {s.defaultDark ? 'Dark palette' : 'Light palette'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Surface / Display Style */}
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider mb-2.5" style={{ color: 'var(--hs-muted)' }}>
          Display Surface
        </div>
        <div className="grid grid-cols-3 gap-2">
          {STYLE_OPTIONS.map((st) => {
            const selected = activeStyle === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => updatePref({ style_mode: st.id })}
                className="px-3 py-2.5 rounded-xl border text-left transition"
                style={{
                  borderColor: selected ? 'var(--hs-saffron)' : 'var(--hs-border)',
                  backgroundColor: selected ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-solid)',
                }}
              >
                <div className="text-xs font-bold flex items-center justify-between">
                  <span>{st.label}</span>
                  {selected && <Check className="w-3.5 h-3.5" style={{ color: 'var(--hs-saffron)' }} />}
                </div>
                <div className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--hs-muted)' }}>
                  {st.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const CandidateThemeDrawer: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[90] flex justify-end bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm h-full overflow-y-auto p-5 border-l shadow-2xl space-y-5"
        style={{
          backgroundColor: 'var(--hs-surface-solid)',
          borderColor: 'var(--hs-border)',
          color: 'var(--hs-ink)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3.5 border-b" style={{ borderColor: 'var(--hs-border)' }}>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center hs-btn-accent">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">Theme Preferences</h3>
              <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                Personal look saved only for your account
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:opacity-80"
            style={{ backgroundColor: 'var(--hs-surface-alt)' }}
            aria-label="Close theme preferences"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <OutlookThemePanel compact />
      </div>
    </div>
  );
};
