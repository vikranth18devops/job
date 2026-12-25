import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark, Briefcase, Building2, Calendar, CheckCircle2, ClipboardCheck,
  Compass, FileText, Globe, Layers, LayoutGrid, RefreshCw, Search, Send,
  Settings, Sparkles, User,
} from 'lucide-react';
import { api, Badge, Button, Card, PageHeader, SkeletonCard, useToast } from '@hiresphere/shared-ui';

interface TabMeta {
  key: string;
  label: string;
  route: string;
  desc: string;
  group: 'Public' | 'Core Hiring' | 'Career Studio' | 'Account';
  icon: React.ReactNode;
}

const PUBLIC_ITEMS: TabMeta[] = [
  { key: 'explore_jobs', label: 'Explore Jobs', route: '#listings', desc: 'Main job feed, Cards/Rows/Table views & pagination', group: 'Public', icon: <Briefcase className="w-4 h-4" /> },
  { key: 'tech_stacks', label: 'Popular Tech Stacks', route: '#stacks', desc: 'Ecosystem logo strip & category filter pills', group: 'Public', icon: <Layers className="w-4 h-4" /> },
  { key: 'companies', label: 'Top Hiring Companies', route: '#companies', desc: 'Company cards & left sidebar company facet', group: 'Public', icon: <Building2 className="w-4 h-4" /> },
];

const PORTAL_ITEMS: TabMeta[] = [
  { key: 'jobs', label: 'Explore Jobs', route: '/jobs', desc: 'Split-view job explorer & apply pane', group: 'Core Hiring', icon: <Briefcase className="w-4 h-4" /> },
  { key: 'recommended', label: 'For You', route: '/recommended', desc: 'Skill compatibility matched openings', group: 'Core Hiring', icon: <Sparkles className="w-4 h-4" /> },
  { key: 'applications', label: 'Applications', route: '/applications', desc: 'Application tracker & status timeline', group: 'Core Hiring', icon: <Send className="w-4 h-4" /> },
  { key: 'saved', label: 'Saved Jobs', route: '/saved', desc: 'Bookmarked roles list', group: 'Core Hiring', icon: <Bookmark className="w-4 h-4" /> },
  { key: 'profile', label: 'My Profile', route: '/profile', desc: 'Profile info, photo crop & skills', group: 'Career Studio', icon: <User className="w-4 h-4" /> },
  { key: 'resumes', label: 'Resumes', route: '/resumes', desc: 'Resume upload, parser & builder', group: 'Career Studio', icon: <FileText className="w-4 h-4" /> },
  { key: 'interviews', label: 'Interviews', route: '/interviews', desc: 'Scheduled & completed interviews', group: 'Career Studio', icon: <Calendar className="w-4 h-4" /> },
  { key: 'assessments', label: 'Assessments', route: '/assessments', desc: 'Coding & technical questionnaires', group: 'Career Studio', icon: <ClipboardCheck className="w-4 h-4" /> },
  { key: 'resources', label: 'Career Hub', route: '/resources', desc: 'Interview prep & salary insights', group: 'Career Studio', icon: <Compass className="w-4 h-4" /> },
  { key: 'settings', label: 'Privacy & MFA', route: '/settings', desc: 'DPDP consents, export & MFA', group: 'Account', icon: <Settings className="w-4 h-4" /> },
];

const ToggleSwitch: React.FC<{
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  label: string;
}> = ({ checked, disabled, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={`Toggle ${label}`}
    disabled={disabled}
    onClick={onChange}
    className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-[var(--hs-saffron)]/40 disabled:opacity-50 cursor-pointer"
    style={{ backgroundColor: checked ? 'var(--hs-jade)' : '#CBD5E1' }}
  >
    <span
      className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform duration-200 ${
        checked ? 'translate-x-5.5' : 'translate-x-1'
      }`}
      style={{ width: 18, height: 18, transform: checked ? 'translateX(22px)' : 'translateX(3px)' }}
    />
  </button>
);

export const AdminCandidateTabsPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [searchQ, setSearchQ] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'on' | 'off'>('all');

  const q = useQuery({
    queryKey: ['adm-candidate-tabs'],
    queryFn: () => api.get('/admin/candidate-tabs'),
  });
  const cfg = q.data?.data;

  const saveConfig = async (next: { public: Record<string, boolean>; portal: Record<string, boolean> }, label: string) => {
    setBusyKey(label);
    try {
      await api.put('/admin/candidate-tabs', next);
      localStorage.setItem('hs_candidate_tabs_changed', String(Date.now()));
      qc.setQueryData(['adm-candidate-tabs'], { data: next });
      toast(`${label} saved & synced live!`, 'success');
    } catch (e: any) {
      toast(e.message || 'Failed to update tab visibility', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const toggle = (group: 'public' | 'portal', item: TabMeta) => {
    if (!cfg) return;
    const next = {
      public: { ...cfg.public },
      portal: { ...cfg.portal },
    };
    const nextVal = !(next[group][item.key] !== false);
    next[group][item.key] = nextVal;
    saveConfig(next, `${item.label} ${nextVal ? 'enabled' : 'hidden'}`);
  };

  const setAll = (enabled: boolean) => {
    const next = {
      public: Object.fromEntries(PUBLIC_ITEMS.map((i) => [i.key, enabled])),
      portal: Object.fromEntries(PORTAL_ITEMS.map((i) => [i.key, enabled])),
    };
    saveConfig(next, enabled ? 'All tabs enabled' : 'All tabs hidden');
  };

  const matches = (group: 'public' | 'portal', item: TabMeta) => {
    const on = cfg?.[group]?.[item.key] !== false;
    if (filterMode === 'on' && !on) return false;
    if (filterMode === 'off' && on) return false;
    const ql = searchQ.trim().toLowerCase();
    if (ql && !(`${item.label} ${item.route} ${item.desc} ${item.group}`.toLowerCase().includes(ql))) return false;
    return true;
  };

  const totalCount = PUBLIC_ITEMS.length + PORTAL_ITEMS.length;
  const activePublic = PUBLIC_ITEMS.filter((i) => cfg?.public?.[i.key] !== false);
  const activePortal = PORTAL_ITEMS.filter((i) => cfg?.portal?.[i.key] !== false);
  const activeCount = activePublic.length + activePortal.length;
  const hiddenCount = totalCount - activeCount;

  const portalGroups = useMemo(() => {
    const order: TabMeta['group'][] = ['Core Hiring', 'Career Studio', 'Account'];
    return order.map((g) => ({
      name: g,
      items: PORTAL_ITEMS.filter((i) => i.group === g && matches('portal', i)),
    })).filter((g) => g.items.length > 0);
  }, [cfg, searchQ, filterMode]);

  const filteredPublic = PUBLIC_ITEMS.filter((i) => matches('public', i));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform Navigation Console"
        title="Candidate Marketplace Tabs"
        subtitle="Flip any switch to show or hide sections across the Candidate Marketplace and Candidate Studio instantaneously."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => q.refetch()}>
              <RefreshCw className={`w-3.5 h-3.5 ${q.isFetching ? 'animate-spin' : ''}`} /> Refresh
            </Button>
            <Button variant="jade" size="sm" disabled={!cfg || busyKey !== null} onClick={() => setAll(true)}>
              <CheckCircle2 className="w-3.5 h-3.5" /> Enable All
            </Button>
          </>
        }
      />

      {q.isLoading || !cfg ? (
        <div className="space-y-4"><SkeletonCard rows={3} /><SkeletonCard rows={5} /></div>
      ) : (
        <>
          {/* Live Miniature Navigation Preview */}
          <Card className="p-5 space-y-4 overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--hs-saffron)' }}>
                  Live Candidate View Preview
                </div>
                <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
                  Updates instantly as you flip switches below
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Badge tone="jade" dot>{activeCount} Visible</Badge>
                <Badge tone={hiddenCount > 0 ? 'rose' : 'neutral'}>{hiddenCount} Hidden</Badge>
              </div>
            </div>

            <div className="grid md:grid-cols-12 gap-3">
              {/* Public Marketplace Preview */}
              <div className="md:col-span-4 rounded-xl border p-3.5 space-y-2" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="text-[10.5px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5" style={{ color: 'var(--hs-muted)' }}>
                  <Globe className="w-3.5 h-3.5" /> Public Navbar
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activePublic.length === 0 ? (
                    <span className="text-[11px] italic opacity-60">All public sections hidden</span>
                  ) : activePublic.map((p) => (
                    <span
                      key={p.key}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border shadow-sm"
                      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                    >
                      {p.icon} {p.label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Logged-in Candidate Bar Preview */}
              <div className="md:col-span-8 rounded-xl border p-3.5 space-y-2" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                <div className="text-[10.5px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5" style={{ color: 'var(--hs-muted)' }}>
                  <LayoutGrid className="w-3.5 h-3.5" /> Logged-In Candidate Studio Bar
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold"
                    style={{ backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)' }}
                  >
                    Home Hub
                  </span>
                  {activePortal.map((p) => (
                    <span
                      key={p.key}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border shadow-sm"
                      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                    >
                      {p.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          {/* Compact Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 absolute left-3 top-2.5" style={{ color: 'var(--hs-muted)' }} />
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Filter tabs by name or route..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-full border outline-none"
                style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              />
            </div>

            <div className="inline-flex rounded-full p-1 border" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
              {([
                { id: 'all', label: `All (${totalCount})` },
                { id: 'on', label: `Visible (${activeCount})` },
                { id: 'off', label: `Hidden (${hiddenCount})` },
              ] as const).map((fm) => (
                <button
                  key={fm.id}
                  onClick={() => setFilterMode(fm.id)}
                  className="px-3.5 py-1 rounded-full text-xs font-semibold transition"
                  style={filterMode === fm.id ? { backgroundColor: 'var(--hs-ink)', color: 'var(--hs-surface-solid)' } : { color: 'var(--hs-muted)' }}
                >
                  {fm.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2-Column Sleek Toggle Settings Console */}
          <div className="grid lg:grid-cols-12 gap-5 items-start">
            {/* Left: Public Marketplace */}
            <Card className="lg:col-span-5 p-0 overflow-hidden">
              <div className="px-5 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: 'var(--hs-saffron-soft)', color: 'var(--hs-saffron)' }}>
                    <Globe className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="font-bold text-sm">Public Marketplace</h3>
                    <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Pre-login visitor sections</div>
                  </div>
                </div>
                <Badge tone="saffron">{activePublic.length}/{PUBLIC_ITEMS.length}</Badge>
              </div>

              <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {filteredPublic.length === 0 ? (
                  <div className="p-6 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>No matching public sections.</div>
                ) : filteredPublic.map((item) => {
                  const on = cfg.public?.[item.key] !== false;
                  return (
                    <div
                      key={item.key}
                      className="px-5 py-4 flex items-center justify-between gap-4 transition hover:bg-black/[0.015]"
                      style={{ opacity: on ? 1 : 0.62 }}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
                          style={{
                            backgroundColor: on ? 'var(--hs-jade-soft)' : 'var(--hs-surface-alt)',
                            borderColor: 'var(--hs-border)',
                            color: on ? 'var(--hs-jade)' : 'var(--hs-muted)',
                          }}
                        >
                          {item.icon}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm">{item.label}</span>
                            <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>
                              {item.route}
                            </span>
                          </div>
                          <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>{item.desc}</p>
                        </div>
                      </div>
                      <ToggleSwitch checked={on} disabled={busyKey !== null} onChange={() => toggle('public', item)} label={item.label} />
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Right: Logged-in Candidate Studio Tabs */}
            <Card className="lg:col-span-7 p-0 overflow-hidden">
              <div className="px-5 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: 'var(--hs-indigo-soft)', color: 'var(--hs-indigo)' }}>
                    <LayoutGrid className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="font-bold text-sm">Logged-In Candidate Studio</h3>
                    <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Header, sub-bar, mobile bar &amp; footer links</div>
                  </div>
                </div>
                <Badge tone="indigo">{activePortal.length}/{PORTAL_ITEMS.length}</Badge>
              </div>

              {portalGroups.length === 0 ? (
                <div className="p-8 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>No matching portal tabs.</div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                  {portalGroups.map((grp) => (
                    <div key={grp.name}>
                      <div className="px-5 py-2 text-[10px] font-bold uppercase tracking-[0.14em]" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>
                        {grp.name}
                      </div>
                      <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                        {grp.items.map((item) => {
                          const on = cfg.portal?.[item.key] !== false;
                          return (
                            <div
                              key={item.key}
                              className="px-5 py-3.5 flex items-center justify-between gap-4 transition hover:bg-black/[0.015]"
                              style={{ opacity: on ? 1 : 0.62 }}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
                                  style={{
                                    backgroundColor: on ? 'var(--hs-indigo-soft)' : 'var(--hs-surface-alt)',
                                    borderColor: 'var(--hs-border)',
                                    color: on ? 'var(--hs-indigo)' : 'var(--hs-muted)',
                                  }}
                                >
                                  {item.icon}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-bold text-sm">{item.label}</span>
                                    <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>
                                      {item.route}
                                    </span>
                                  </div>
                                  <p className="text-[11.5px] truncate" style={{ color: 'var(--hs-muted)' }}>{item.desc}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-3 shrink-0">
                                <span className="hidden sm:inline text-[11px] font-semibold" style={{ color: on ? 'var(--hs-jade)' : 'var(--hs-muted)' }}>
                                  {on ? 'Visible' : 'Hidden'}
                                </span>
                                <ToggleSwitch checked={on} disabled={busyKey !== null} onChange={() => toggle('portal', item)} label={item.label} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
};
