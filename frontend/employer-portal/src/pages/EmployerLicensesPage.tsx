import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound, ShieldCheck, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api, Badge, Button, Card, Input, PageHeader, statusTone, useToast } from '@hiresphere/shared-ui';

export const EmployerLicensesPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [keyInput, setKeyInput] = useState('');
  const mineQ = useQuery({ queryKey: ['emp-licenses'], queryFn: () => api.get('/licenses/mine') });
  const polQ = useQuery({ queryKey: ['lic-policy'], queryFn: () => api.get('/licenses/policy') });

  const actMut = useMutation({
    mutationFn: () => api.post('/licenses/activate', { license_key: keyInput }),
    onSuccess: (r) => {
      toast(r.message, 'success');
      setKeyInput('');
      qc.invalidateQueries({ queryKey: ['emp-licenses'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const d = mineQ.data?.data;
  const tiers = polQ.data?.data?.tiers || [];
  const compLic = d?.company_license;
  const recLic = d?.recruiter_license;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Licensed Platform"
        title="Company & Recruiter Licenses"
        subtitle="Job seekers use HireSphere 100% free. Companies and individual recruiters require an active license to publish jobs and manage ATS pipelines."
        actions={
          <Badge tone={d?.has_valid_company_license ? 'jade' : 'rose'} dot>
            {d?.has_valid_company_license ? 'Company License Active' : 'License Required'}
          </Badge>
        }
      />

      {!d?.has_valid_company_license && d?.enforcement_enabled && (
        <Card className="flex items-start gap-3 border-2" style={{ borderColor: 'var(--hs-rose)', backgroundColor: 'var(--hs-rose-soft)' }}>
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--hs-rose)' }} />
          <div className="text-sm">
            <strong>No active company license detected.</strong> Activate a license key below (try demo key <code className="font-bold">HS-CMP-DEMO-2026-KEY1</code>) or contact Master Admin to issue one.
          </div>
        </Card>
      )}

      <div className="grid md:grid-cols-2 gap-5">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base flex items-center gap-2"><ShieldCheck className="w-5 h-5" style={{ color: 'var(--hs-saffron)' }} /> Company License</h3>
            <Badge tone={compLic ? statusTone(compLic.status) : 'rose'}>{compLic ? compLic.status : 'Missing'}</Badge>
          </div>
          {compLic ? (
            <div className="space-y-2 text-xs p-4 rounded-xl" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
              <div className="flex justify-between"><span>Plan</span><strong>{compLic.plan_name}</strong></div>
              <div className="flex justify-between"><span>License Key</span><code className="font-bold">{compLic.license_key}</code></div>
              <div className="flex justify-between"><span>Recruiter Seats</span><strong>{compLic.max_recruiter_seats === -1 ? 'Unlimited' : compLic.max_recruiter_seats}</strong></div>
              <div className="flex justify-between"><span>Active Jobs Limit</span><strong>{compLic.max_active_jobs === -1 ? 'Unlimited' : compLic.max_active_jobs}</strong></div>
              <div className="flex justify-between"><span>Days Remaining</span><strong>{compLic.days_remaining} days</strong></div>
            </div>
          ) : (
            <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>No active company license assigned to this workspace yet.</p>
          )}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base flex items-center gap-2"><KeyRound className="w-5 h-5" style={{ color: 'var(--hs-orchid)' }} /> Recruiter Seat License</h3>
            <Badge tone={recLic ? 'jade' : 'rose'}>{recLic ? 'Covered / Active' : 'Seat Needed'}</Badge>
          </div>
          {recLic ? (
            <div className="space-y-2 text-xs p-4 rounded-xl" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
              <div className="flex justify-between"><span>Active Covering License</span><strong>{recLic.plan_name}</strong></div>
              <div className="flex justify-between"><span>Key</span><code className="font-bold">{recLic.license_key}</code></div>
              <div className="flex justify-between"><span>Expires</span><strong>{new Date(recLic.expires_at).toLocaleDateString('en-IN')}</strong></div>
            </div>
          ) : (
            <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Activate an individual recruiter seat key or attach your company license.</p>
          )}
        </Card>
      </div>

      <Card className="space-y-3">
        <h3 className="font-bold text-base">Activate a License Key</h3>
        <div className="flex flex-col sm:flex-row gap-3 max-w-xl">
          <Input placeholder="HS-CMP-XXXX-XXXX-XXXX or HS-REC-..." value={keyInput} onChange={(e) => setKeyInput(e.target.value)} />
          <Button variant="saffron" loading={actMut.isPending} onClick={() => keyInput.trim() && actMut.mutate()}>Activate Key</Button>
        </div>
        <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Demo unassigned key available in dev seed: <strong>HS-CMP-DEMO-2026-KEY1</strong></p>
      </Card>

      <div className="space-y-3">
        <h3 className="font-bold text-base">Available Company & Recruiter License Tiers</h3>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tiers.map((t: any) => (
            <Card key={t.code} className="space-y-2">
              <div className="flex justify-between items-center">
                <Badge tone={t.type === 'company' ? 'indigo' : 'orchid'}>{t.type.toUpperCase()}</Badge>
                <span className="font-bold text-sm">₹{t.price_inr.toLocaleString('en-IN')}/{t.cycle}</span>
              </div>
              <div className="font-bold text-base">{t.name}</div>
              <div className="text-xs space-y-1 pt-1" style={{ color: 'var(--hs-muted)' }}>
                <div className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--hs-saffron)' }} /> Seats: {t.seats === -1 ? 'Unlimited' : t.seats}</div>
                <div className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--hs-saffron)' }} /> Jobs: {t.jobs === -1 ? 'Unlimited' : t.jobs}</div>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};
