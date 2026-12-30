import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, RotateCcw, Save, SlidersHorizontal, X } from 'lucide-react';
import { api, Badge, Button, Card, useToast } from '@hiresphere/shared-ui';

interface TabItem {
  to: string;
  label: string;
  group: string;
  plan_tier: string;
  plan_default: boolean;
  override: boolean | null;
  enabled: boolean;
}

export const AdminCompanyPortalTabsPanel: React.FC<{ companyId: string; isMaster: boolean }> = ({ companyId, isMaster }) => {
  const qc = useQueryClient();
  const { toast } = useToast();

  const q = useQuery({
    queryKey: ['adm-company-tabs', companyId],
    queryFn: () => api.get(`/admin/employers/${companyId}/portal-tabs`),
    enabled: Boolean(companyId),
  });

  const payload = q.data?.data;
  const tabs: TabItem[] = payload?.tabs || [];

  const [draft, setDraft] = useState<Record<string, boolean>>({});
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (tabs.length) {
      const next: Record<string, boolean> = {};
      tabs.forEach((t) => { next[t.to] = t.enabled; });
      setDraft(next);
      setDirty(false);
    }
  }, [payload?.company_id, payload?.license_tier, JSON.stringify(payload?.overrides || {})]);

  const saveMut = useMutation({
    mutationFn: (overrides: Record<string, boolean | null>) =>
      api.put(`/admin/employers/${companyId}/portal-tabs`, { overrides }),
    onSuccess: (r: any) => {
      toast(r?.message || 'Portal tabs updated!', 'success');
      setDirty(false);
      qc.invalidateQueries({ queryKey: ['adm-company-tabs', companyId] });
    },
    onError: (e: any) => toast(e?.message || 'Could not save portal tabs', 'error'),
  });

  const handleSave = () => {
    const overrides: Record<string, boolean | null> = {};
    tabs.forEach((t) => {
      const desired = Boolean(draft[t.to]);
      if (desired !== t.plan_default) {
        overrides[t.to] = desired;
      }
    });
    saveMut.mutate(overrides);
  };

  const setAll = (val: boolean) => {
    const next: Record<string, boolean> = {};
    tabs.forEach((t) => { next[t.to] = val; });
    setDraft(next);
    setDirty(true);
  };

  const resetToPlan = () => {
    const next: Record<string, boolean> = {};
    tabs.forEach((t) => { next[t.to] = t.plan_default; });
    setDraft(next);
    setDirty(true);
  };

  const groups = Array.from(new Set(tabs.map((t) => t.group)));
  const enabledCount = tabs.filter((t) => draft[t.to]).length;
  const overrideCount = tabs.filter((t) => Boolean(draft[t.to]) !== t.plan_default).length;

  if (q.isLoading) {
    return <div className="p-8 text-center text-xs text-slate-400">Loading portal tabs...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 bg-indigo-50/40 border-indigo-200">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
            <strong className="text-sm font-extrabold text-slate-900">Per-Employer ATS Portal Tabs</strong>
            <Badge tone="indigo">{payload?.plan_name || payload?.license_tier}</Badge>
          </div>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Enable or disable individual sidebar tabs for <strong>{payload?.company_name}</strong>. Changes override the plan default and reflect in the employer&apos;s ATS portal.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono-num">
          <Badge tone="jade">{enabledCount}/{tabs.length} Enabled</Badge>
          {overrideCount > 0 && <Badge tone="saffron">{overrideCount} Override{overrideCount > 1 ? 's' : ''}</Badge>}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={!isMaster} onClick={() => setAll(true)}>
            <Check className="w-3.5 h-3.5" /> Enable All
          </Button>
          <Button size="sm" variant="outline" disabled={!isMaster} onClick={() => setAll(false)}>
            <X className="w-3.5 h-3.5" /> Disable All
          </Button>
          <Button size="sm" variant="outline" disabled={!isMaster} onClick={resetToPlan}>
            <RotateCcw className="w-3.5 h-3.5" /> Reset to Plan Default
          </Button>
        </div>
        <Button
          size="sm"
          variant="saffron"
          disabled={!isMaster || !dirty}
          loading={saveMut.isPending}
          onClick={handleSave}
        >
          <Save className="w-3.5 h-3.5" /> Save Tab Access
        </Button>
      </div>

      <div className="grid md:grid-cols-2 gap-3.5">
        {groups.map((grp) => {
          const grpTabs = tabs.filter((t) => t.group === grp);
          return (
            <Card key={grp} className="p-3.5 space-y-2">
              <div className="flex items-center justify-between pb-1.5 border-b" style={{ borderColor: 'var(--hs-border)' }}>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">{grp}</span>
                <span className="text-[10px] font-mono-num text-slate-400">
                  {grpTabs.filter((t) => draft[t.to]).length}/{grpTabs.length} on
                </span>
              </div>
              <div className="space-y-1.5">
                {grpTabs.map((t) => {
                  const isOn = Boolean(draft[t.to]);
                  const isOverride = isOn !== t.plan_default;
                  return (
                    <label
                      key={t.to}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-xs cursor-pointer transition ${
                        isOn ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-200/70 opacity-75'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{t.label}</div>
                        <div className="flex items-center gap-1.5 text-[10px] mt-0.5">
                          <span className="font-mono-num text-slate-400">{t.to}</span>
                          {isOverride ? (
                            <span className={`font-extrabold ${isOn ? 'text-emerald-700' : 'text-rose-600'}`}>
                              · {isOn ? 'Force Enabled' : 'Disabled by Admin'}
                            </span>
                          ) : (
                            <span className="text-slate-400">· Plan default ({t.plan_tier})</span>
                          )}
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        disabled={!isMaster}
                        checked={isOn}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setDraft((prev) => ({ ...prev, [t.to]: checked }));
                          setDirty(true);
                        }}
                        className="w-4 h-4 accent-indigo-600 shrink-0"
                      />
                    </label>
                  );
                })}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
};
