import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Building2, CheckCircle2, ShieldCheck } from 'lucide-react';
import { api, Badge, Button, Card, Input, Select, useAuth, useToast } from '@hiresphere/shared-ui';

export const BankPfPayrollSetupCard: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const q = useQuery({
    queryKey: ['hrms-my-bank-pf'],
    queryFn: () => api.get('/employers/hrms/my-bank-pf'),
  });

  const payload = q.data?.data;
  const saved = payload?.details || null;
  const status: string = payload?.status || 'pending_submission';

  const [form, setForm] = useState({
    account_holder_name: user?.full_name || '',
    bank_name: '',
    account_number: '',
    confirm_account_number: '',
    ifsc_code: '',
    branch_name: '',
    account_type: 'salary',
    uan_number: '',
    pf_number: '',
    previous_pf_member_id: '',
    vpf_pct: 0,
    esi_number: '',
    pan_number: '',
    aadhaar_last4: '',
    tax_regime: 'new',
    emergency_contact_name: '',
    emergency_contact_relation: 'Family',
    emergency_contact_phone: '',
    declaration_accepted: true,
  });

  useEffect(() => {
    if (!saved) return;
    setForm({
      account_holder_name: saved.account_holder_name || user?.full_name || '',
      bank_name: saved.bank_name || '',
      account_number: saved.account_number || '',
      confirm_account_number: saved.account_number || '',
      ifsc_code: saved.ifsc_code || '',
      branch_name: saved.branch_name || '',
      account_type: saved.account_type || 'salary',
      uan_number: saved.uan_number || '',
      pf_number: saved.pf_number || '',
      previous_pf_member_id: saved.previous_pf_member_id || '',
      vpf_pct: Number(saved.vpf_pct || 0),
      esi_number: saved.esi_number || '',
      pan_number: saved.pan_number || '',
      aadhaar_last4: saved.aadhaar_last4 || '',
      tax_regime: saved.tax_regime || 'new',
      emergency_contact_name: saved.emergency_contact_name || '',
      emergency_contact_relation: saved.emergency_contact_relation || 'Family',
      emergency_contact_phone: saved.emergency_contact_phone || '',
      declaration_accepted: true,
    });
  }, [saved, user?.full_name]);

  const saveMut = useMutation({
    mutationFn: () =>
      api.put('/employers/hrms/my-bank-pf', {
        ...form,
        vpf_pct: Number(form.vpf_pct || 0),
      }),
    onSuccess: (r) => {
      toast(r.message || 'Saved & sent to Finance!', 'success');
      qc.invalidateQueries({ queryKey: ['hrms-my-bank-pf'] });
    },
    onError: (e: any) => toast(e.message || 'Please check required fields', 'error'),
  });

  const isVerified = status === 'verified';
  const isSubmitted = status === 'submitted_to_finance';
  const needsAction = status === 'pending_submission' || status === 'correction_required';

  return (
    <Card
      className="p-5 space-y-4 border-2"
      style={{
        borderColor: isVerified ? '#A7F3D0' : isSubmitted ? '#BFDBFE' : '#FCD34D',
        backgroundColor: isVerified ? '#F0FDF4' : isSubmitted ? '#EFF6FF' : '#FFFBEB',
      }}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-start gap-2.5">
          {isVerified ? (
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : isSubmitted ? (
            <CheckCircle2 className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-extrabold text-sm text-slate-900">
                Bank, PF, Tax &amp; Emergency Details (Required for Salary Payout)
              </h3>
              <Badge tone={isVerified ? 'jade' : isSubmitted ? 'indigo' : status === 'correction_required' ? 'rose' : 'saffron'}>
                {isVerified
                  ? 'Verified by Finance'
                  : isSubmitted
                    ? 'Sent to Finance · Pending Review'
                    : status === 'correction_required'
                      ? 'Correction Required'
                      : 'Action Required'}
              </Badge>
            </div>
            <p className="text-[11.5px] text-slate-600 mt-0.5">
              {isVerified
                ? `Verified by ${payload?.verified_by || 'Finance Team'} — your salary payouts are active.`
                : isSubmitted
                  ? 'Your details have been saved and sent to the Finance team for verification. Monthly payroll updates automatically once verified.'
                  : 'Complete and save your bank, PF/UAN, PAN, tax regime & emergency contact details so your salary updates to the Finance team.'}
            </p>
            {payload?.finance_remarks && (
              <div className="text-[11px] font-semibold text-indigo-800 mt-1">
                Finance Note: {payload.finance_remarks}
              </div>
            )}
          </div>
        </div>
        {saved?.account_masked && (
          <div className="text-right text-[11px] font-mono-num text-slate-700 shrink-0">
            <div className="font-extrabold">{saved.bank_name}</div>
            <div>A/C {saved.account_masked} · {saved.ifsc_code}</div>
          </div>
        )}
      </div>

      {/* Form */}
      <div className="bg-white rounded-2xl border p-4 space-y-4" style={{ borderColor: '#E2E8F0' }}>
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-teal-600" /> 1. Bank Account Details
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <Input label="Account Holder Name *" value={form.account_holder_name} onChange={(e) => setForm({ ...form, account_holder_name: e.target.value })} />
            <Input label="Bank Name *" value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} placeholder="e.g. HDFC Bank / ICICI Bank" />
            <Input label="Branch Name" value={form.branch_name} onChange={(e) => setForm({ ...form, branch_name: e.target.value })} placeholder="e.g. HITEC City, Hyderabad" />
            <Input label="Account Number *" value={form.account_number} onChange={(e) => setForm({ ...form, account_number: e.target.value })} placeholder="Enter account number" />
            <Input label="Confirm Account Number *" value={form.confirm_account_number} onChange={(e) => setForm({ ...form, confirm_account_number: e.target.value })} placeholder="Re-enter account number" />
            <Input label="IFSC Code *" value={form.ifsc_code} onChange={(e) => setForm({ ...form, ifsc_code: e.target.value.toUpperCase() })} placeholder="e.g. HDFC0001234" />
            <Select
              label="Account Type"
              value={form.account_type}
              onChange={(e) => setForm({ ...form, account_type: e.target.value })}
              options={[
                { value: 'salary', label: 'Salary Account' },
                { value: 'savings', label: 'Savings Account' },
              ]}
            />
          </div>
        </div>

        <div className="pt-3 border-t" style={{ borderColor: '#E2E8F0' }}>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
            2. Provident Fund (PF / EPF) &amp; Statutory Tax Details
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <Input label="UAN Number (12 digits)" value={form.uan_number} onChange={(e) => setForm({ ...form, uan_number: e.target.value })} placeholder="e.g. 101234567890" />
            <Input label="PF Account Number" value={form.pf_number} onChange={(e) => setForm({ ...form, pf_number: e.target.value })} placeholder="Optional if first job" />
            <Input label="Previous PF Member ID" value={form.previous_pf_member_id} onChange={(e) => setForm({ ...form, previous_pf_member_id: e.target.value })} placeholder="For EPF transfer" />
            <Input label="VPF Contribution (%)" type="number" min={0} max={100} value={form.vpf_pct} onChange={(e) => setForm({ ...form, vpf_pct: Number(e.target.value) })} />
            <Input label="ESI Number (if applicable)" value={form.esi_number} onChange={(e) => setForm({ ...form, esi_number: e.target.value })} placeholder="Optional" />
            <Input label="PAN Card Number *" value={form.pan_number} onChange={(e) => setForm({ ...form, pan_number: e.target.value.toUpperCase() })} placeholder="e.g. ABCDE1234F" />
            <Input label="Aadhaar Last 4 Digits *" maxLength={4} value={form.aadhaar_last4} onChange={(e) => setForm({ ...form, aadhaar_last4: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="e.g. 4821" />
            <Select
              label="Income Tax Regime *"
              value={form.tax_regime}
              onChange={(e) => setForm({ ...form, tax_regime: e.target.value })}
              options={[
                { value: 'new', label: 'New Tax Regime (Default)' },
                { value: 'old', label: 'Old Tax Regime (80C/HRA)' },
              ]}
            />
          </div>
        </div>

        <div className="pt-3 border-t" style={{ borderColor: '#E2E8F0' }}>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
            3. Emergency Contact Details
          </div>
          <div className="grid sm:grid-cols-3 gap-3 text-xs">
            <Input label="Contact Name *" value={form.emergency_contact_name} onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })} placeholder="e.g. Ramesh Kumar" />
            <Input label="Relationship" value={form.emergency_contact_relation} onChange={(e) => setForm({ ...form, emergency_contact_relation: e.target.value })} placeholder="Spouse / Parent / Sibling" />
            <Input label="Phone Number *" value={form.emergency_contact_phone} onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })} placeholder="+91 98XXXXXXXX" />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: '#E2E8F0' }}>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.declaration_accepted}
              onChange={(e) => setForm({ ...form, declaration_accepted: e.target.checked })}
            />
            <span>I confirm my bank, PF &amp; tax details are accurate for Finance salary processing.</span>
          </label>
          <Button
            variant={needsAction ? 'saffron' : 'jade'}
            loading={saveMut.isPending}
            onClick={() => saveMut.mutate()}
          >
            <ShieldCheck className="w-4 h-4" />
            {isSubmitted || isVerified ? 'Update & Resend to Finance' : 'Save & Send to Finance Team'}
          </Button>
        </div>
      </div>
    </Card>
  );
};
