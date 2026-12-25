import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check, Columns, Compass, Globe, Grip, LayoutGrid, Moon, Palette, PanelLeft, RefreshCw, Sun,
} from 'lucide-react';
import {
  api, Badge, Button, Card, LayoutId, PageHeader, SKINS, SkeletonCard, SkinId, StyleId, useTheme, useToast,
} from '@hiresphere/shared-ui';

const LAYOUT_OPTIONS: { id: LayoutId; label: string; desc: string; icon: React.ReactNode }[] = [
  { id: 'sidebar', label: 'Grouped Sidebar', desc: 'Categorized vertical studio menu', icon: <PanelLeft className="w-4 h-4" /> },
  { id: 'topnav', label: 'Top Pill Bar', desc: 'Full-width floating top menu', icon: <LayoutGrid className="w-4 h-4" /> },
  { id: 'launchpad', label: 'OS Launchpad', desc: 'Minimal bar + springboard app grid', icon: <Grip className="w-4 h-4" /> },
  { id: 'rail', label: 'Icon Rail', desc: 'Compact icon rail for wide tables', icon: <Columns className="w-4 h-4" /> },
  { id: 'dock', label: 'Floating Dock', desc: 'Centered bottom glass launcher', icon: <Compass className="w-4 h-4" /> },
];

const STYLE_OPTIONS: { id: StyleId; label: string; desc: string }[] = [
  { id: 'crisp', label: 'Sharp Crisp', desc: 'Clean hairline borders & clarity' },
  { id: 'glass', label: 'Soft Glass', desc: 'Rounded translucent surfaces' },
  { id: 'bold', label: 'Bold Offset', desc: 'Tactile high-contrast borders' },
];

export const AdminThemePage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { syncFromGlobal } = useTheme();
  const q = useQuery({ queryKey: ['adm-global-theme'], queryFn: () => api.get('/admin/global-theme') });

  const [draft, setDraft] = useState<{
    enforce_global_theme: boolean;
    skin: SkinId;
    theme: 'light' | 'dark';
    layout: LayoutId;
    style_mode: StyleId;
  }>({
    enforce_global_theme: false,
    skin: 'nokri-azure',
    theme: 'light',
    layout: 'sidebar',
    style_mode: 'crisp',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (q.data?.data) {
      const d = q.data.data;
      setDraft({
        enforce_global_theme: !!d.enforce_global_theme,
        skin: d.skin,
        theme: d.theme,
        layout: d.layout,
        style_mode: d.style_mode,
      });
    }
  }, [q.data]);

  const applyAndSave = async (next: typeof draft) => {
    setDraft(next);
    setSaving(true);
    try {
      const res = await api.put('/admin/global-theme', next);
      qc.setQueryData(['adm-global-theme'], res);
      localStorage.setItem('hs_global_theme_changed', String(Date.now()));
      if (next.enforce_global_theme) {
        syncFromGlobal(res.data);
      }
      toast(res.message, 'success');
    } catch (e: any) {
      toast(e.message || 'Failed to save global theme', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform Branding & Appearance"
        title="Global Theme Control"
        subtitle="Enable and customize the color palette, light/dark mode, navigation layout, and card style across Candidate, Employer ATS, and Master Admin portals."
        actions={
          <Button variant="outline" size="sm" onClick={() => q.refetch()}>
            <RefreshCw className={`w-3.5 h-3.5 ${q.isFetching ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        }
      />

      {q.isLoading ? (
        <div className="grid md:grid-cols-2 gap-4"><SkeletonCard rows={4} /><SkeletonCard rows={4} /></div>
      ) : (
        <>
          {/* Global Enforcement Switch */}
          <Card
            className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-4"
            style={{ borderLeftColor: draft.enforce_global_theme ? 'var(--hs-jade)' : 'var(--hs-muted)' }}
          >
            <div className="flex items-start gap-3.5">
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: draft.enforce_global_theme ? 'var(--hs-jade-soft)' : 'var(--hs-surface-alt)',
                  color: draft.enforce_global_theme ? 'var(--hs-jade)' : 'var(--hs-muted)',
                }}
              >
                <Globe className="w-5 h-5" />
              </span>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-sm">Enforce Global Theme Across All Modules</h3>
                  <Badge tone={draft.enforce_global_theme ? 'jade' : 'neutral'} dot>
                    {draft.enforce_global_theme ? 'ACTIVE GLOBALLY' : 'PER-USER'}
                  </Badge>
                </div>
                <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                  {draft.enforce_global_theme
                    ? 'Every change below pushes live to the Candidate Marketplace, Candidate Studio, Employer ATS Studio, and Master Admin portal.'
                    : 'Turn ON to apply this theme uniformly across all portals and modules whenever you make changes.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={draft.enforce_global_theme}
              disabled={saving}
              onClick={() => applyAndSave({ ...draft, enforce_global_theme: !draft.enforce_global_theme })}
              className="relative inline-flex h-7 w-14 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: draft.enforce_global_theme ? 'var(--hs-jade)' : '#CBD5E1' }}
            >
              <span
                className="inline-block w-5 h-5 rounded-full bg-white shadow transition-transform"
                style={{ transform: draft.enforce_global_theme ? 'translateX(30px)' : 'translateX(4px)' }}
              />
            </button>
          </Card>

          {/* 10 Color Palettes */}
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} />
                <h3 className="font-bold text-sm">Color Palette ({SKINS.length} Themes)</h3>
              </div>
              <Badge tone="saffron">{SKINS.find((s) => s.id === draft.skin)?.name}</Badge>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {SKINS.map((s) => {
                const active = draft.skin === s.id;
                return (
                  <button
                    key={s.id}
                    disabled={saving}
                    onClick={() => applyAndSave({ ...draft, skin: s.id, theme: s.defaultDark ? 'dark' : 'light' })}
                    className="rounded-xl border p-3.5 text-left space-y-2.5 transition hover:-translate-y-0.5 hover:shadow-md"
                    style={{
                      borderColor: active ? 'var(--hs-saffron)' : 'var(--hs-border)',
                      backgroundColor: active ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-alt)',
                      borderWidth: active ? 2 : 1,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex -space-x-1.5">
                        {s.swatches.map((hex, i) => (
                          <span key={i} className="w-5 h-5 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: hex }} />
                        ))}
                      </div>
                      {active && <Check className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} />}
                    </div>
                    <div>
                      <div className="font-bold text-xs">{s.name}</div>
                      <div className="text-[10.5px] leading-snug mt-0.5" style={{ color: 'var(--hs-muted)' }}>{s.tagline}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          <div className="grid lg:grid-cols-12 gap-5">
            {/* Appearance + Card Density */}
            <Card className="lg:col-span-5 p-5 space-y-5">
              <div className="space-y-2.5">
                <h3 className="font-bold text-sm">Appearance Mode</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {([
                    { id: 'light', label: 'Light Daylight', icon: <Sun className="w-4 h-4" /> },
                    { id: 'dark', label: 'Dark Studio', icon: <Moon className="w-4 h-4" /> },
                  ] as const).map((m) => (
                    <button
                      key={m.id}
                      disabled={saving}
                      onClick={() => applyAndSave({ ...draft, theme: m.id })}
                      className="flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-bold border transition"
                      style={{
                        borderColor: draft.theme === m.id ? 'var(--hs-saffron)' : 'var(--hs-border)',
                        backgroundColor: draft.theme === m.id ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-alt)',
                      }}
                    >
                      {m.icon} {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <h3 className="font-bold text-sm">Card Surface Style</h3>
                <div className="grid grid-cols-3 gap-2">
                  {STYLE_OPTIONS.map((st) => (
                    <button
                      key={st.id}
                      disabled={saving}
                      onClick={() => applyAndSave({ ...draft, style_mode: st.id })}
                      className="p-3 rounded-xl border text-left transition"
                      style={{
                        borderColor: draft.style_mode === st.id ? 'var(--hs-saffron)' : 'var(--hs-border)',
                        backgroundColor: draft.style_mode === st.id ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-alt)',
                      }}
                    >
                      <div className="font-bold text-xs">{st.label}</div>
                      <div className="text-[10px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>{st.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            </Card>

            {/* Navigation Layout */}
            <Card className="lg:col-span-7 p-5 space-y-3">
              <h3 className="font-bold text-sm">Default Navigation Layout (ATS &amp; Admin Modules)</h3>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {LAYOUT_OPTIONS.map((l) => {
                  const active = draft.layout === l.id;
                  return (
                    <button
                      key={l.id}
                      disabled={saving}
                      onClick={() => applyAndSave({ ...draft, layout: l.id })}
                      className="flex items-center gap-3 p-3.5 rounded-xl border text-left transition"
                      style={{
                        borderColor: active ? 'var(--hs-saffron)' : 'var(--hs-border)',
                        backgroundColor: active ? 'var(--hs-saffron-soft)' : 'var(--hs-surface-alt)',
                      }}
                    >
                      <span style={{ color: active ? 'var(--hs-saffron)' : 'var(--hs-muted)' }}>{l.icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs">{l.label}</div>
                        <div className="text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>{l.desc}</div>
                      </div>
                      {active && <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--hs-saffron)' }} />}
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
