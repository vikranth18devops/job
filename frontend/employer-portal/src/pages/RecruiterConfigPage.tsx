import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock, RotateCcw, Save, SlidersHorizontal, Sparkles, UserCheck } from 'lucide-react';
import { api, Badge, Button, Card, useToast } from '@hiresphere/shared-ui';

interface ModuleMeta {
  path: string;
  label: string;
  group: string;
  default_enabled: boolean;
  description: string;
}

/**
 * HR Manager-Only Configuration Tab:
 * Enable or disable which ATS sidebar modules Recruiters are allowed to see.
 */
export const RecruiterConfigPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();

  const [selectedRecId, setSelectedRecId] = useState<string>('default');

  const q = useQuery({
    queryKey: ['recruiter-menu-config', selectedRecId],
    queryFn: () => api.get(`/employers/recruiter-menu-config?recruiter_id=${encodeURIComponent(selectedRecId)}`),
  });

  const data = q.data?.data;
  const catalog: ModuleMeta[] = data?.catalog || [];
  const recruiters: any[] = data?.recruiters || [];
  const isCustomOverride = Boolean(data?.is_custom_override);
  const canEdit = Boolean(data?.can_edit);
  const selectedRecruiter = recruiters.find((r) => r.user_id === selectedRecId) || null;

  const [modules, setModules] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (data?.modules) {
      setModules({ ...data.modules });
    }
  }, [data]);

  const saveMut = useMutation({
    mutationFn: (payload: { modules: Record<string, boolean>; reset_to_default?: boolean }) =>
      api.put('/employers/recruiter-menu-config', {
        modules: payload.modules,
        recruiter_id: selectedRecId === 'default' ? null : selectedRecId,
        reset_to_default: Boolean(payload.reset_to_default),
      }),
    onSuccess: (r) => {
      toast(r.message || 'Recruiter portal visibility updated!', 'success');
      qc.invalidateQueries({ queryKey: ['recruiter-menu-config'] });
    },
    onError: (e: any) => toast(e.message || 'Only HR Manager can update recruiter configuration', 'error'),
  });

  const resetDefaults = () => {
    const next: Record<string, boolean> = {};
    catalog.forEach((m) => { next[m.path] = Boolean(m.default_enabled); });
    setModules(next);
    toast('Loaded recommended Recruiter preset — click Save Configuration to apply.', 'info');
  };

  const groups = Array.from(new Set(catalog.map((c) => c.group)));
  const enabledCount = catalog.filter((c) => modules[c.path]).length;

  return (
    <div className="space-y-5">
      <div
        className="relative overflow-hidden rounded-3xl p-6 text-white shadow-xl"
        style={{ background: 'linear-gradient(135deg, #0F172A 0%, #312E81 55%, #4F46E5 100%)' }}
      >
        <div className="absolute -top-20 -right-16 w-72 h-72 rounded-full bg-indigo-400/25 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[10.5px] font-bold uppercase tracking-wider text-indigo-100">
              <SlidersHorizontal className="w-3 h-3" /> HR Manager Governance
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">Recruiter Portal Configuration</h1>
            <p className="text-xs text-indigo-100/90 max-w-2xl">
              Control exactly which modules <strong>Recruiters</strong> can see and access in the Employer ATS portal. Disabled tabs are automatically hidden from every Recruiter’s sidebar.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 border border-white/20 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" /> {enabledCount} / {catalog.length} Enabled
            </span>
            {canEdit && (
              <>
                <Button size="sm" variant="outline" onClick={resetDefaults}>
                  <RotateCcw className="w-3.5 h-3.5" /> Reset Preset
                </Button>
                <Button size="sm" variant="saffron" loading={saveMut.isPending} onClick={() => saveMut.mutate({ modules })}>
                  <Save className="w-3.5 h-3.5" /> Save for {selectedRecruiter ? selectedRecruiter.full_name.split(' ')[0] : 'All Recruiters'}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Recruiter-Wise Selector Strip */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-600">
            <UserCheck className="w-4 h-4 text-indigo-600" />
            <span>Select Recruiter Scope ({recruiters.length} recruiter(s))</span>
          </div>
          {selectedRecId !== 'default' && isCustomOverride && canEdit && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => saveMut.mutate({ modules, reset_to_default: true })}
            >
              Revert to Company Default
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedRecId('default')}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition flex items-center gap-2 ${
              selectedRecId === 'default'
                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-400'
            }`}
          >
            <span>Company Default (All Recruiters)</span>
          </button>
          {recruiters.map((r) => {
            const isSel = selectedRecId === r.user_id;
            return (
              <button
                key={r.user_id}
                type="button"
                onClick={() => setSelectedRecId(r.user_id)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition flex items-center gap-2 ${
                  isSel
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-indigo-400'
                }`}
              >
                <span>{r.full_name}</span>
                <span className={`text-[10px] font-mono-num px-1.5 py-0.5 rounded-full ${
                  isSel
                    ? 'bg-white/20 text-white'
                    : r.has_custom_override
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-500'
                }`}>
                  {r.has_custom_override ? 'Custom' : 'Default'}
                </span>
              </button>
            );
          })}
        </div>
        {selectedRecruiter && (
          <div className="text-[11px] text-slate-600">
            Editing permissions specifically for <strong className="text-slate-900">{selectedRecruiter.full_name}</strong> ({selectedRecruiter.email}) · Status:{' '}
            <strong className={isCustomOverride ? 'text-amber-700' : 'text-emerald-700'}>
              {isCustomOverride ? 'Custom Recruiter Override' : 'Inheriting Company Default'}
            </strong>
          </div>
        )}
      </Card>

      {!canEdit && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span><strong>Read-Only View:</strong> Only the <strong>HR Manager</strong> can modify Recruiter portal module visibility.</span>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {groups.map((grp) => {
          const items = catalog.filter((c) => c.group === grp);
          return (
            <Card key={grp} className="p-0 overflow-hidden">
              <div className="px-4 py-3 border-b flex items-center justify-between bg-slate-50" style={{ borderColor: '#E2E8F0' }}>
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">{grp}</span>
                <Badge tone="indigo">{items.filter((i) => modules[i.path]).length}/{items.length} active</Badge>
              </div>
              <div className="divide-y" style={{ borderColor: '#E2E8F0' }}>
                {items.map((item) => {
                  const on = Boolean(modules[item.path]);
                  return (
                    <div key={item.path} className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-xs text-slate-900">{item.label}</span>
                          {item.default_enabled && (
                            <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700">
                              Core Hiring
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                      </div>
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => setModules((prev) => ({ ...prev, [item.path]: !on }))}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                          !canEdit ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
                        } ${on ? 'bg-emerald-600' : 'bg-slate-300'}`}
                        aria-label={`Toggle ${item.label}`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                            on ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </Card>
          );
        })}
      </div>

      {canEdit && (
        <div className="flex justify-end">
          <Button variant="saffron" loading={saveMut.isPending} onClick={() => saveMut.mutate({ modules })}>
            <CheckCircle2 className="w-4 h-4" /> Save Rules for {selectedRecruiter ? selectedRecruiter.full_name : 'All Recruiters (Default)'}
          </Button>
        </div>
      )}
    </div>
  );
};
