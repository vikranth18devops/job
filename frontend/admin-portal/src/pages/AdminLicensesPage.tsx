import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Copy, Eye, EyeOff, KeyRound, Plus, RefreshCw, RotateCcw, Search, ShieldCheck } from 'lucide-react';
import { api, Badge, Button, Card, Input, Modal, PageHeader, Select, StatCard, statusTone, useToast } from '@hiresphere/shared-ui';

export const AdminLicensesPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});

  const regenMut = useMutation({
    mutationFn: (companyId: string) => api.post(`/admin/employers/${companyId}/license/regenerate`, {}),
    onSuccess: (r: any) => {
      toast(r.message || 'License key regenerated!', 'success');
      qc.invalidateQueries({ queryKey: ['adm-licenses'] });
    },
    onError: (e: any) => toast(e.message || 'Could not regenerate license key', 'error'),
  });

  const [form, setForm] = useState({
    license_type: 'company', tier: 'company_growth', plan_name: 'Growth Company License',
    company_id: '', user_id: '', max_recruiter_seats: 10, max_active_jobs: 30, price_inr: 59999, validity_days: 365,
  });

  const q = useQuery({ queryKey: ['adm-licenses'], queryFn: () => api.get('/licenses/admin/all') });
  const d = q.data?.data;

  const issueMut = useMutation({
    mutationFn: () => api.post('/licenses/admin/issue', {
      ...form,
      company_id: form.company_id || undefined,
      user_id: form.user_id || undefined,
    }),
    onSuccess: (r) => { toast(r.message, 'success'); setOpen(false); qc.invalidateQueries({ queryKey: ['adm-licenses'] }); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/licenses/admin/${id}/status`, { status }),
    onSuccess: (r) => { toast(r.message, 'success'); qc.invalidateQueries({ queryKey: ['adm-licenses'] }); },
  });

  const renewMut = useMutation({
    mutationFn: (id: string) => api.post(`/licenses/admin/${id}/renew`, { extend_days: 365 }),
    onSuccess: (r) => { toast(r.message, 'success'); qc.invalidateQueries({ queryKey: ['adm-licenses'] }); },
  });

  const togglePolicy = async () => {
    await api.put('/licenses/policy', { enforce_company_and_recruiter_licenses: !d?.enforcement_enabled, candidates_always_free: true });
    toast('License enforcement policy updated live!', 'success');
    qc.invalidateQueries({ queryKey: ['adm-licenses'] });
  };

  const allLicenses: any[] = d?.licenses || [];
  const tierOptions = useMemo(() => {
    const set = new Set<string>();
    allLicenses.forEach((l) => { if (l.tier) set.add(l.tier); });
    return Array.from(set).sort();
  }, [allLicenses]);

  const filteredLicenses = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return allLicenses.filter((l) => {
      if (typeFilter && l.license_type !== typeFilter) return false;
      if (statusFilter && l.status !== statusFilter) return false;
      if (tierFilter && l.tier !== tierFilter) return false;
      if (companyFilter && l.company_id !== companyFilter) return false;
      if (needle && !(
        (l.license_key || '').toLowerCase().includes(needle) ||
        (l.plan_name || '').toLowerCase().includes(needle) ||
        (l.company_name || '').toLowerCase().includes(needle) ||
        (l.user_email || '').toLowerCase().includes(needle) ||
        (l.user_name || '').toLowerCase().includes(needle)
      )) return false;
      return true;
    });
  }, [allLicenses, search, typeFilter, statusFilter, tierFilter, companyFilter]);

  const hasFilters = !!(search || typeFilter || statusFilter || tierFilter || companyFilter);
  const clearFilters = () => {
    setSearch(''); setTypeFilter(''); setStatusFilter(''); setTierFilter(''); setCompanyFilter('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Licensing Engine"
        title="Company & Recruiter Licenses"
        subtitle="Candidates are always 100% free. Issue, filter, renew, suspend, or revoke Company & Recruiter seat licenses."
        actions={
          <>
            <button
              onClick={togglePolicy}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-white"
              style={{ backgroundColor: d?.enforcement_enabled ? 'var(--hs-saffron)' : 'var(--hs-muted)' }}
            >
              Enforcement: {d?.enforcement_enabled ? 'STRICT ON' : 'OFF'}
            </button>
            <Button variant="saffron" onClick={() => setOpen(true)}><Plus className="w-4 h-4" /> Issue License</Button>
          </>
        }
      />

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Licenses" value={d?.summary?.total ?? 0} icon={<KeyRound className="w-5 h-5" />} accent="indigo" />
        <StatCard label="Active Companies" value={d?.summary?.active_company ?? 0} icon={<ShieldCheck className="w-5 h-5" />} accent="saffron" />
        <StatCard label="Active Recruiters" value={d?.summary?.active_recruiter ?? 0} icon={<KeyRound className="w-5 h-5" />} accent="orchid" />
        <StatCard label="Job Seekers" value="FREE" sub="Always free forever" icon={<ShieldCheck className="w-5 h-5" />} accent="jade" />
      </div>

      {/* Filter Toolbar */}
      <Card className="p-4 space-y-3">
        <div className="grid sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-4">
            <span className="block text-[11px] font-semibold mb-1.5" style={{ color: 'var(--hs-muted)' }}>Search Key / Company / Email</span>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5" style={{ color: 'var(--hs-muted)' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="HS-CMP, HS-TAD, HS-REC, email..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border outline-none"
                style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              />
            </div>
          </div>
          <div className="lg:col-span-2">
            <Select
              label="Type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              options={[
                { value: '', label: 'All Types' },
                { value: 'company', label: 'Company' },
                { value: 'recruiter', label: 'Recruiter / TA' },
              ]}
            />
          </div>
          <div className="lg:col-span-2">
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'active', label: 'Active' },
                { value: 'pending', label: 'Pending' },
                { value: 'suspended', label: 'Suspended' },
                { value: 'revoked', label: 'Revoked' },
                { value: 'expired', label: 'Expired' },
              ]}
            />
          </div>
          <div className="lg:col-span-2">
            <Select
              label="Tier"
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value)}
              options={[
                { value: '', label: 'All Tiers' },
                ...tierOptions.map((t) => ({ value: t, label: t.replace(/_/g, ' ').toUpperCase() })),
              ]}
            />
          </div>
          <div className="lg:col-span-2">
            <Select
              label="Company"
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              options={[
                { value: '', label: 'All Companies' },
                ...(d?.companies || []).map((c: any) => ({ value: c.id, label: c.name })),
              ]}
            />
          </div>
        </div>
        <div className="flex items-center justify-between pt-2.5 border-t text-xs" style={{ borderColor: 'var(--hs-border)' }}>
          <span style={{ color: 'var(--hs-muted)' }}>
            Showing <strong style={{ color: 'var(--hs-ink)' }}>{filteredLicenses.length}</strong> of {allLicenses.length} license(s)
          </span>
          {hasFilters && (
            <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 font-bold hover:underline" style={{ color: 'var(--hs-saffron)' }}>
              <RotateCcw className="w-3.5 h-3.5" /> Clear Filters
            </button>
          )}
        </div>
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs border-b" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
              <th className="p-4">License Key</th><th className="p-4">Type / Plan</th><th className="p-4">Assigned To</th><th className="p-4">Limits</th><th className="p-4">Status</th><th className="p-4">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredLicenses.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
                  No licenses match the active filters.
                </td>
              </tr>
            ) : filteredLicenses.map((l: any) => (
              <tr key={l.id} className="border-b last:border-0 hover:bg-black/[0.02]" style={{ borderColor: 'var(--hs-border)' }}>
                <td className="p-4">
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className="font-mono-num font-bold text-xs px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 select-all min-w-[146px] inline-block text-center">
                      {revealedKeys[l.id]
                        ? l.license_key
                        : `${String(l.license_key || '').slice(0, 3)}${'•'.repeat(Math.max(6, String(l.license_key || '').length - 3))}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRevealedKeys((prev) => ({ ...prev, [l.id]: !prev[l.id] }))}
                      className="w-7 h-7 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-700 inline-flex items-center justify-center shrink-0 transition"
                      title={revealedKeys[l.id] ? 'Hide key' : 'View full key'}
                      aria-label={revealedKeys[l.id] ? 'Hide key' : 'View full key'}
                    >
                      {revealedKeys[l.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => { navigator.clipboard?.writeText(l.license_key || ''); toast('License key copied!', 'success'); }}
                      className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center shrink-0 transition"
                      title="Copy full key"
                      aria-label="Copy full key"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {l.company_id && l.license_type === 'company' && l.status === 'active' && (
                      <button
                        type="button"
                        disabled={regenMut.isPending}
                        onClick={() => regenMut.mutate(l.company_id)}
                        className="w-7 h-7 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-700 inline-flex items-center justify-center shrink-0 disabled:opacity-40 transition"
                        title="Regenerate license key (requires re-activation on next owner login)"
                        aria-label="Regenerate license key"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${regenMut.isPending ? 'animate-spin' : ''}`} />
                      </button>
                    )}
                  </div>
                </td>
                <td className="p-4">
                  <Badge tone={l.license_type === 'company' ? 'indigo' : 'orchid'}>{l.license_type}</Badge>
                  <div className="text-xs mt-1 font-medium">{l.plan_name}</div>
                </td>
                <td className="p-4 text-xs">
                  <div className="font-semibold">{l.company_name || 'Unassigned'}</div>
                  {l.user_email && <div className="opacity-70">{l.user_email}</div>}
                </td>
                <td className="p-4 text-xs">
                  Seats: <strong>{l.max_recruiter_seats === -1 ? '∞' : l.max_recruiter_seats}</strong> · Jobs: <strong>{l.max_active_jobs === -1 ? '∞' : l.max_active_jobs}</strong>
                  <div className="opacity-70 font-mono-num">{l.days_remaining}d left</div>
                </td>
                <td className="p-4"><Badge tone={statusTone(l.status)} dot>{l.status}</Badge></td>
                <td className="p-4 flex gap-1.5 flex-wrap">
                  <Button size="sm" variant="outline" onClick={() => renewMut.mutate(l.id)}><RefreshCw className="w-3 h-3" /> +1yr</Button>
                  {l.status === 'active' ? (
                    <Button size="sm" variant="danger" onClick={() => statusMut.mutate({ id: l.id, status: 'suspended' })}>Suspend</Button>
                  ) : (
                    <Button size="sm" variant="jade" onClick={() => statusMut.mutate({ id: l.id, status: 'active' })}>Activate</Button>
                  )}
                  {l.status !== 'revoked' && (
                    <Button size="sm" variant="outline" onClick={() => statusMut.mutate({ id: l.id, status: 'revoked' })}>Revoke</Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={open} title="Issue New Company or Recruiter License" onClose={() => setOpen(false)}>
        <div className="space-y-3">
          <Select label="License Type" value={form.license_type} onChange={(e) => setForm({ ...form, license_type: e.target.value, plan_name: e.target.value === 'company' ? 'Growth Company License' : 'Pro Recruiter License' })} options={[{ value: 'company', label: 'Company License (HS-CMP)' }, { value: 'recruiter', label: 'Recruiter / TA Seat License (HS-REC)' }]} />
          <Input label="Plan Name" value={form.plan_name} onChange={(e) => setForm({ ...form, plan_name: e.target.value })} />
          <Select label="Assign Company (optional)" value={form.company_id} onChange={(e) => setForm({ ...form, company_id: e.target.value })} options={[{ value: '', label: 'Unassigned (generate key)' }, ...(d?.companies || []).map((c: any) => ({ value: c.id, label: c.name }))]} />
          {form.license_type === 'recruiter' && (
            <Select label="Assign Recruiter" value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })} options={[{ value: '', label: 'Unassigned (generate key)' }, ...(d?.recruiters || []).map((u: any) => ({ value: u.id, label: `${u.full_name} (${u.email})` }))]} />
          )}
          <div className="grid grid-cols-3 gap-2">
            <Input label="Seats (-1=∞)" type="number" value={form.max_recruiter_seats} onChange={(e) => setForm({ ...form, max_recruiter_seats: Number(e.target.value) })} />
            <Input label="Jobs (-1=∞)" type="number" value={form.max_active_jobs} onChange={(e) => setForm({ ...form, max_active_jobs: Number(e.target.value) })} />
            <Input label="Days Valid" type="number" value={form.validity_days} onChange={(e) => setForm({ ...form, validity_days: Number(e.target.value) })} />
          </div>
          <Button variant="saffron" loading={issueMut.isPending} onClick={() => issueMut.mutate()} className="w-full">Generate & Issue License Key</Button>
        </div>
      </Modal>
    </div>
  );
};
