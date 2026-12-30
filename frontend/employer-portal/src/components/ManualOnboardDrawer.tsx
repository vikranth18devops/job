import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, Copy, ShieldCheck, UserPlus, X,
} from 'lucide-react';
import { api, Badge, Button, Input, Select, useToast } from '@hiresphere/shared-ui';

const DEFAULT_FORM = {
  full_name: '',
  email: '',
  mobile: '',
  date_of_joining: new Date().toISOString().slice(0, 10),
  employee_code: '',
  title: 'Software Engineer',
  department_name: 'Platform Engineering',
  role_code: 'employee',
  work_location: 'Hyderabad',
  work_mode: 'hybrid',
  annual_ctc: 1200000,
  temp_password: 'HireSphere@2026!',
  start_doc_bgv_onboarding: true,
  send_welcome_email: true,
  org_assignment_type: 'main_org' as 'main_org' | 'client_org',
  client_org_name: '',
  client_location: '',
  billing_mode: 'billable',
};

/**
 * 3-Step Right-to-Left Slide-Over Drawer for Manual Employee Onboarding.
 */
export const ManualOnboardDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  departments?: string[];
  onSuccess?: () => void;
}> = ({ open, onClose, departments = [], onSuccess }) => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [form, setForm] = useState({ ...DEFAULT_FORM });
  const [created, setCreated] = useState<any | null>(null);

  const deptOptions = departments.length
    ? departments
    : ['Platform Engineering', 'Applied AI', 'Product Design', 'IT Team', 'HR Team', 'Finance Department', 'Operations'];

  const onboardMut = useMutation({
    mutationFn: () =>
      api.post('/employers/hrms/employees/manual-onboard', {
        ...form,
        annual_ctc: Number(form.annual_ctc || 0),
      }),
    onSuccess: (r) => {
      toast(r.message || 'Employee onboarded!', 'success');
      setCreated(r.data);
      qc.invalidateQueries({ queryKey: ['emp-hrms'] });
      qc.invalidateQueries({ queryKey: ['emp-team'] });
      qc.invalidateQueries({ queryKey: ['emp-lifecycle-bgv'] });
      onSuccess?.();
    },
    onError: (e: any) => toast(e.message || 'Could not onboard employee', 'error'),
  });

  const handleClose = () => {
    setCreated(null);
    setStep(1);
    setForm({ ...DEFAULT_FORM });
    onClose();
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[9990] flex justify-end bg-slate-950/45 backdrop-blur-xs" onClick={handleClose}>
      <div
        className="w-full max-w-2xl h-full bg-white shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b flex items-start justify-between gap-4 shrink-0" style={{ borderColor: '#E2E8F0' }}>
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold uppercase tracking-wider">
              <UserPlus className="w-3 h-3" /> Manual Onboarding Studio
            </span>
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900">Onboard New Employee</h2>
            <p className="text-xs text-slate-500">Directly create an Employee ID, HRMS login account &amp; optional Document/BGV onboarding record.</p>
          </div>
          <button type="button" onClick={handleClose} className="w-9 h-9 rounded-full border border-slate-200 hover:bg-slate-100 flex items-center justify-center shrink-0">
            <X className="w-4 h-4 text-slate-600" />
          </button>
        </div>

        {created ? (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <Badge tone="jade">Employee ID: {created.employee_code}</Badge>
              <h3 className="text-2xl font-extrabold text-slate-900">{created.full_name} Onboarded!</h3>
              <p className="text-xs text-slate-500">Employee HRMS account is active and welcome email has been queued.</p>
            </div>
            <div className="w-full max-w-md rounded-2xl border bg-slate-50 p-4 text-left text-xs space-y-1.5 font-mono-num">
              <div><strong>Portal:</strong> {created.hrms_url}</div>
              <div><strong>Email:</strong> {created.email}</div>
              <div><strong>Temp Password:</strong> {created.temp_password}</div>
              <div><strong>Role:</strong> {created.role_code} · <strong>Dept:</strong> {created.department_name}</div>
              <div>
                <strong>Deployment Tag:</strong>{' '}
                {created.org_assignment_type === 'client_org'
                  ? `Client Org — ${created.client_org_name || 'Client Site'}`
                  : 'Main Org (Internal)'}
              </div>
              {created.recruitment_request_id && <div><strong>Onboarding REQ:</strong> {created.recruitment_request_id}</div>}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  navigator.clipboard?.writeText(
                    `Portal: ${created.hrms_url}\nEmp ID: ${created.employee_code}\nEmail: ${created.email}\nPassword: ${created.temp_password}`,
                  );
                  toast('Credentials copied!', 'success');
                }}
              >
                <Copy className="w-3.5 h-3.5" /> Copy Login Details
              </Button>
              <Button variant="saffron" onClick={handleClose}>Done</Button>
            </div>
          </div>
        ) : (
          <>
            {/* 3-Step Bar */}
            <div className="px-6 py-3 bg-slate-50 border-b grid grid-cols-3 gap-2 shrink-0" style={{ borderColor: '#E2E8F0' }}>
              {([
                [1, 'Identity & ID'],
                [2, 'Role, Dept & CTC'],
                [3, 'Account & Setup'],
              ] as const).map(([num, lbl]) => {
                const isAct = step === num;
                const isDone = step > num;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setStep(num)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-extrabold transition ${
                      isAct ? 'bg-white border-indigo-500 text-indigo-800 shadow-xs' : isDone ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white/60 border-slate-200 text-slate-500'
                    }`}
                  >
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10.5px] font-black shrink-0 ${isAct ? 'bg-indigo-600 text-white' : isDone ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                      {isDone ? <Check className="w-3.5 h-3.5" /> : num}
                    </span>
                    <span className="truncate">{lbl}</span>
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 text-xs">
              {step === 1 && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <Input label="Full Legal Name *" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="e.g. Suresh Reddy" />
                  <Input label="Work / Personal Email *" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="suresh@kalaveda.example.in" />
                  <Input label="Phone / Mobile" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} placeholder="+91 98XXXXXXXX" />
                  <Input label="Date of Joining *" type="date" value={form.date_of_joining} onChange={(e) => setForm({ ...form, date_of_joining: e.target.value })} />
                  <div className="sm:col-span-2">
                    <Input label="Employee ID (leave blank to auto-generate)" value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value.toUpperCase() })} placeholder="Auto-generated e.g. KAL1000010" />
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <Input label="Designation / Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Senior DevOps Engineer" />
                  <Select label="Department *" value={form.department_name} onChange={(e) => setForm({ ...form, department_name: e.target.value })} options={deptOptions.map((d) => ({ value: d, label: d }))} />
                  <Select
                    label="Portal Role *"
                    value={form.role_code}
                    onChange={(e) => setForm({ ...form, role_code: e.target.value })}
                    options={[
                      { value: 'employee', label: 'Employee (HRMS Only)' },
                      { value: 'recruiter', label: 'Recruiter (ATS Filtered)' },
                      { value: 'hr_manager', label: 'HR Manager' },
                      { value: 'hiring_manager', label: 'Hiring Manager / Director' },
                      { value: 'finance_executive', label: 'Finance Officer (Finance Only)' },
                      { value: 'bgv_executive', label: 'BGV Officer (BGV Only)' },
                    ]}
                  />
                  <Input label="Annual CTC (INR) *" type="number" value={form.annual_ctc} onChange={(e) => setForm({ ...form, annual_ctc: Number(e.target.value) })} />
                  <Input label="Work Location" value={form.work_location} onChange={(e) => setForm({ ...form, work_location: e.target.value })} placeholder="Hyderabad" />
                  <Select
                    label="Work Mode"
                    value={form.work_mode}
                    onChange={(e) => setForm({ ...form, work_mode: e.target.value })}
                    options={[
                      { value: 'hybrid', label: 'Hybrid' },
                      { value: 'remote', label: 'Remote' },
                      { value: 'onsite', label: 'On-Site' },
                    ]}
                  />
                  {/* Main Org vs Client Org Deployment Tag */}
                  <div className="sm:col-span-2 rounded-2xl border bg-slate-50 p-4 space-y-3" style={{ borderColor: '#E2E8F0' }}>
                    <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-600">
                      Organization Deployment Tag (Main Org vs Client Org)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, org_assignment_type: 'main_org', billing_mode: 'internal' })}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-extrabold transition ${
                          form.org_assignment_type === 'main_org'
                            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        🏢 Main Org (Internal)
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, org_assignment_type: 'client_org', billing_mode: 'billable' })}
                        className={`px-3 py-2.5 rounded-xl border text-xs font-extrabold transition ${
                          form.org_assignment_type === 'client_org'
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-400'
                        }`}
                      >
                        🤝 Client Org (Deployed)
                      </button>
                    </div>
                    {form.org_assignment_type === 'client_org' && (
                      <div className="grid sm:grid-cols-3 gap-3 pt-1">
                        <Input
                          label="Client Organization Name *"
                          value={form.client_org_name}
                          onChange={(e) => setForm({ ...form, client_org_name: e.target.value })}
                          placeholder="e.g. JP Morgan / Infosys"
                        />
                        <Input
                          label="Client Site / Location"
                          value={form.client_location}
                          onChange={(e) => setForm({ ...form, client_location: e.target.value })}
                          placeholder="e.g. Hyderabad Client Site"
                        />
                        <Select
                          label="Billing Mode"
                          value={form.billing_mode}
                          onChange={(e) => setForm({ ...form, billing_mode: e.target.value })}
                          options={[
                            { value: 'billable', label: 'Billable' },
                            { value: 'bench', label: 'Bench / Shadow' },
                            { value: 'internal', label: 'Internal Non-Billable' },
                          ]}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <Input label="Temporary HRMS Password *" value={form.temp_password} onChange={(e) => setForm({ ...form, temp_password: e.target.value })} />
                  <label className="flex items-start gap-2.5 p-3.5 rounded-xl border bg-slate-50 cursor-pointer">
                    <input type="checkbox" checked={form.start_doc_bgv_onboarding} onChange={(e) => setForm({ ...form, start_doc_bgv_onboarding: e.target.checked })} className="mt-0.5" />
                    <div>
                      <div className="font-extrabold text-slate-900">Create Onboarding &amp; Docs Record (BGV Ready)</div>
                      <div className="text-[11px] text-slate-500">Adds this employee to <strong>Onboarding &amp; Docs</strong> with a unique REQ-ID so HR can track document submission &amp; BGV.</div>
                    </div>
                  </label>
                  <label className="flex items-start gap-2.5 p-3.5 rounded-xl border bg-emerald-50/70 border-emerald-200 cursor-pointer">
                    <input type="checkbox" checked={form.send_welcome_email} onChange={(e) => setForm({ ...form, send_welcome_email: e.target.checked })} className="mt-0.5" />
                    <div>
                      <div className="font-extrabold text-emerald-950">Send Welcome Email with HRMS Login Credentials</div>
                      <div className="text-[11px] text-emerald-800">Queues an email with Employee ID, portal URL (`http://127.0.0.1:5196/`), email, and temporary password.</div>
                    </div>
                  </label>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t bg-slate-50 flex items-center justify-between gap-3 shrink-0" style={{ borderColor: '#E2E8F0' }}>
              <span className="text-[11px] font-bold text-slate-500">Step {step} of 3</span>
              <div className="flex items-center gap-2">
                {step > 1 && <Button variant="outline" onClick={() => setStep((s) => (s - 1) as any)}><ArrowLeft className="w-3.5 h-3.5" /> Back</Button>}
                {step < 3 ? (
                  <Button variant="primary" disabled={step === 1 && (!form.full_name.trim() || !form.email.trim())} onClick={() => setStep((s) => (s + 1) as any)}>
                    Continue <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                ) : (
                  <Button variant="jade" loading={onboardMut.isPending} disabled={!form.full_name.trim() || !form.email.trim()} onClick={() => onboardMut.mutate()}>
                    <ShieldCheck className="w-4 h-4" /> Complete &amp; Onboard Employee
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
};
