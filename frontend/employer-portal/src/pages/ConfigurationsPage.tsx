import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Check, Lock, RotateCcw, Save, ShieldCheck, SlidersHorizontal, Sparkles } from 'lucide-react';
import { api, Badge, Button, Card, useToast } from '@hiresphere/shared-ui';

interface PermMeta {
  key: string;
  label: string;
  desc: string;
}

/**
 * Unified Configurations Hub:
 * Employer Owner ALWAYS holds ALL permissions.
 * All other access rules are configured department-wise in one matrix table.
 */
export const ConfigurationsPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();

  const q = useQuery({
    queryKey: ['dept-permissions-config'],
    queryFn: () => api.get('/employers/department-permissions'),
  });

  const data = q.data?.data;
  const departments: string[] = data?.departments || [];
  const catalog: PermMeta[] = data?.catalog || [];
  const isOwner = Boolean(data?.is_owner);

  const [matrix, setMatrix] = useState<Record<string, Record<string, boolean>>>({});

  useEffect(() => {
    if (data?.matrix) {
      setMatrix(JSON.parse(JSON.stringify(data.matrix)));
    }
  }, [data]);

  const saveMut = useMutation({
    mutationFn: () => api.put('/employers/department-permissions', { matrix }),
    onSuccess: (r) => {
      toast(r.message || 'Configurations saved!', 'success');
      qc.invalidateQueries({ queryKey: ['dept-permissions-config'] });
    },
    onError: (e: any) => toast(e.message || 'Only Employer Owner can save department permissions', 'error'),
  });

  const toggleCell = (dept: string, key: string) => {
    if (!isOwner) return;
    setMatrix((prev) => ({
      ...prev,
      [dept]: { ...(prev[dept] || {}), [key]: !prev[dept]?.[key] },
    }));
  };

  const setDeptAll = (dept: string, val: boolean) => {
    if (!isOwner) return;
    const row: Record<string, boolean> = {};
    catalog.forEach((p) => { row[p.key] = val; });
    setMatrix((prev) => ({ ...prev, [dept]: row }));
  };

  return (
    <div className="space-y-5 w-full">
      {/* Executive Governance Hero */}
      <div
        className="relative overflow-hidden rounded-3xl p-6 text-white shadow-xl"
        style={{ background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 45%, #4F46E5 100%)' }}
      >
        <div className="absolute -top-20 -right-16 w-72 h-72 rounded-full bg-indigo-400/25 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[10.5px] font-bold uppercase tracking-wider text-indigo-100">
              <SlidersHorizontal className="w-3.5 h-3.5" /> Unified Governance Hub
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Configurations &amp; Department Permissions</h1>
            <p className="text-xs text-slate-200 max-w-2xl">
              The <strong>Employer Owner</strong> always holds <strong>ALL permissions</strong> across every module. Configure remaining module access <strong>department-wise</strong> below.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <Link to="/recruiter-config">
              <Button size="sm" variant="outline">Recruiter Config →</Button>
            </Link>
            {isOwner && (
              <>
                <Button size="sm" variant="outline" onClick={() => data?.matrix && setMatrix(JSON.parse(JSON.stringify(data.matrix)))}>
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </Button>
                <Button size="sm" variant="saffron" loading={saveMut.isPending} onClick={() => saveMut.mutate()}>
                  <Save className="w-3.5 h-3.5" /> Save Configurations
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Employer Owner Full Access Lock Strip */}
      <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/80 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 text-xs text-emerald-950">
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
          <div>
            <strong>Employer Owner — Full Unrestricted Access (Locked ON):</strong>{' '}
            <span>Kavya Sundaram / Workspace Owner automatically holds all {catalog.length} permissions across every department, ATS module, Finance, BGV &amp; HRMS.</span>
          </div>
        </div>
        <Badge tone="jade"><Sparkles className="w-3 h-3" /> All Access Active</Badge>
      </div>

      {!isOwner && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span><strong>Read-Only View:</strong> Only the <strong>Employer Owner</strong> can modify department-wise permission rules.</span>
        </div>
      )}

      {/* Department-Wise Permissions Matrix */}
      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b text-[10px] font-extrabold uppercase tracking-wider text-slate-600" style={{ borderColor: '#E2E8F0' }}>
              <tr>
                <th className="px-4 py-3 sticky left-0 bg-slate-50 z-10 min-w-[200px]">Department</th>
                {catalog.map((p) => (
                  <th key={p.key} className="px-2.5 py-3 text-center min-w-[92px]" title={p.desc}>
                    {p.label}
                  </th>
                ))}
                {isOwner && <th className="px-3 py-3 text-right min-w-[110px]">Quick</th>}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: '#E2E8F0' }}>
              {/* Fixed Employer Owner Row */}
              <tr className="bg-emerald-50/40">
                <td className="px-4 py-3 sticky left-0 bg-emerald-50/90 z-10 font-extrabold text-emerald-950">
                  Employer Owner (All)
                  <div className="text-[10px] font-semibold text-emerald-700">Always enabled</div>
                </td>
                {catalog.map((p) => (
                  <td key={p.key} className="px-2.5 py-3 text-center">
                    <span className="inline-flex w-6 h-6 rounded-lg bg-emerald-600 text-white items-center justify-center shadow-xs">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  </td>
                ))}
                {isOwner && <td className="px-3 py-3 text-right"><Badge tone="jade">Locked</Badge></td>}
              </tr>

              {/* Dynamic Real Department Rows */}
              {departments.map((dept) => {
                const row = matrix[dept] || {};
                const enabledCount = catalog.filter((p) => row[p.key]).length;
                return (
                  <tr key={dept} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-3 sticky left-0 bg-white z-10 font-bold text-slate-900">
                      <div>{dept}</div>
                      <div className="text-[10px] font-mono-num text-slate-500">{enabledCount}/{catalog.length} enabled</div>
                    </td>
                    {catalog.map((p) => {
                      const on = Boolean(row[p.key]);
                      return (
                        <td key={p.key} className="px-2.5 py-3 text-center">
                          <button
                            type="button"
                            disabled={!isOwner}
                            onClick={() => toggleCell(dept, p.key)}
                            className={`inline-flex w-7 h-7 rounded-lg border items-center justify-center transition ${
                              !isOwner ? 'cursor-not-allowed opacity-70' : 'cursor-pointer hover:scale-105'
                            } ${on ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs' : 'bg-white border-slate-300 text-slate-300'}`}
                            title={`${dept} — ${p.label}: ${on ? 'Enabled' : 'Disabled'}`}
                          >
                            {on ? <Check className="w-3.5 h-3.5" /> : <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />}
                          </button>
                        </td>
                      );
                    })}
                    {isOwner && (
                      <td className="px-3 py-3 text-right whitespace-nowrap space-x-1">
                        <button type="button" onClick={() => setDeptAll(dept, true)} className="text-[10.5px] font-bold text-indigo-700 hover:underline">All</button>
                        <span className="text-slate-300">·</span>
                        <button type="button" onClick={() => setDeptAll(dept, false)} className="text-[10.5px] font-bold text-slate-500 hover:underline">None</button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
