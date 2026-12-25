import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2, Copy, Eye, EyeOff, KeyRound, Lock, RefreshCw, ShieldCheck, UserPlus, X,
} from 'lucide-react';
import {
  api, Badge, Button, Input, Select, useToast,
} from '@hiresphere/shared-ui';

interface CreateLicensedMemberModalProps {
  open: boolean;
  defaultRole?: 'ta_director' | 'hr_manager' | 'hiring_manager' | 'recruiter' | 'interviewer' | 'employer_admin';
  departments: { id: string; name: string }[];
  roleLicenses: any;
  planName: string;
  isOwner: boolean;
  onClose: () => void;
}

function genPassword(len = 12) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%&*';
  const pool = upper + lower + digits + special;
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
  const arr = [pick(upper), pick(lower), pick(digits), pick(special)];
  while (arr.length < len) arr.push(pick(pool));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.join('');
}

export const CreateLicensedMemberModal: React.FC<CreateLicensedMemberModalProps> = ({
  open,
  defaultRole = 'recruiter',
  departments,
  roleLicenses,
  planName,
  isOwner,
  onClose,
}) => {
  const { toast } = useToast();
  const qc = useQueryClient();

  const [roleCode, setRoleCode] = useState(defaultRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [title, setTitle] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [password, setPassword] = useState(() => genPassword(12));
  const [showPw, setShowPw] = useState(true);
  const [created, setCreated] = useState<any | null>(null);

  useEffect(() => {
    if (open) {
      setRoleCode(defaultRole);
      setFullName('');
      setEmail('');
      setMobile('');
      setTitle('');
      setDepartmentId('');
      setPassword(genPassword(12));
      setShowPw(true);
      setCreated(null);
    }
  }, [open, defaultRole]);

  const bucket = ['ta_director', 'employer_admin', 'hr_manager', 'hiring_manager'].includes(roleCode)
    ? 'ta_director'
    : roleCode === 'recruiter'
    ? 'recruiter'
    : null;
  const quota = bucket && roleLicenses ? roleLicenses[bucket] : null;
  const atLimit = !!quota?.at_limit;

  const createMut = useMutation({
    mutationFn: () =>
      api.post('/employers/team/create-member', {
        full_name: fullName.trim(),
        email: email.trim(),
        mobile: mobile.trim() || undefined,
        role_code: roleCode,
        title: title.trim() || undefined,
        department_id: departmentId || undefined,
        password: password.trim() || undefined,
      }),
    onSuccess: (r) => {
      setCreated(r.data);
      qc.invalidateQueries({ queryKey: ['emp-team'] });
      qc.invalidateQueries({ queryKey: ['emp-departments'] });
      qc.invalidateQueries({ queryKey: ['emp-dash'] });
      toast(r.message || 'Account created & license issued!', 'success');
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  if (!open) return null;

  const copyText = (txt: string, msg: string) => {
    navigator.clipboard?.writeText(txt).then(
      () => toast(msg, 'success'),
      () => toast(txt, 'info')
    );
  };

  return (
    <div
      className="fixed inset-0 z-[96] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b flex items-center justify-between gap-3" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center hs-btn-accent">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-extrabold text-sm">Create Licensed Team Account</h2>
              <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                Plan: <strong>{planName}</strong> · Auto-issues role-scoped license key
              </div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-full border flex items-center justify-center hover:opacity-80" style={{ borderColor: 'var(--hs-border)' }}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {created ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl border-2 space-y-2" style={{ backgroundColor: 'var(--hs-jade-soft)', borderColor: 'var(--hs-jade)' }}>
                <div className="font-extrabold text-sm flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--hs-jade)' }} />
                  Account Created &amp; License Issued
                </div>
                <div className="grid sm:grid-cols-2 gap-2 pt-1 text-[11.5px]">
                  <div><span className="opacity-70 block">Name &amp; Role</span><strong>{created.full_name} ({created.title})</strong></div>
                  <div><span className="opacity-70 block">Login Email</span><strong className="font-mono-num">{created.email}</strong></div>
                  <div><span className="opacity-70 block">Temporary Password</span><strong className="font-mono-num">{created.temporary_password}</strong></div>
                  <div><span className="opacity-70 block">Issued License Key</span><strong className="font-mono-num" style={{ color: 'var(--hs-jade)' }}>{created.license_key || 'Covered by Company Plan'}</strong></div>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <Button
                  size="sm"
                  variant="saffron"
                  onClick={() =>
                    copyText(
                      `HireSphere Employer ATS Login\nPortal: http://127.0.0.1:5194/login\nName: ${created.full_name}\nRole: ${created.title}\nEmail: ${created.email}\nPassword: ${created.temporary_password}${created.license_key ? `\nLicense Key: ${created.license_key}` : ''}`,
                      'Full login & license card copied!'
                    )
                  }
                >
                  <Copy className="w-3.5 h-3.5" /> Copy Login &amp; License Card
                </Button>
                <Button size="sm" variant="outline" onClick={onClose}>Done</Button>
              </div>
            </div>
          ) : (
            <>
              <Select
                label="Licensed Role *"
                value={roleCode}
                onChange={(e) => setRoleCode(e.target.value as any)}
                options={[
                  ...(isOwner
                    ? [
                        { value: 'ta_director', label: 'TA Director (HS-TAD License)' },
                        { value: 'employer_admin', label: 'Employer Admin (HS-TAD License)' },
                        { value: 'hr_manager', label: 'HR Manager (HS-TAD License)' },
                        { value: 'hiring_manager', label: 'Hiring Manager (HS-TAD License)' },
                      ]
                    : []),
                  { value: 'recruiter', label: 'Recruiter (HS-REC License)' },
                  { value: 'interviewer', label: 'Interviewer (Evaluation Panel)' },
                ]}
              />

              {quota && (
                <div
                  className="p-3 rounded-xl border flex items-center justify-between gap-2 text-[11px]"
                  style={{
                    backgroundColor: atLimit ? 'var(--hs-rose-soft)' : 'var(--hs-surface-alt)',
                    borderColor: atLimit ? 'var(--hs-rose)' : 'var(--hs-border)',
                  }}
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    {atLimit ? <Lock className="w-3.5 h-3.5 text-rose-600" /> : <KeyRound className="w-3.5 h-3.5" style={{ color: 'var(--hs-jade)' }} />}
                    {quota.label} License ({quota.key_prefix}): <strong>{quota.used_seats} / {quota.licensed_seats === -1 ? '∞' : quota.licensed_seats}</strong> used
                  </span>
                  <Badge tone={atLimit ? 'rose' : 'jade'}>
                    {atLimit ? 'Quota Full — Upgrade' : `${quota.available_seats === -1 ? 'Unlimited' : `${quota.available_seats} left`}`}
                  </Badge>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <Input label="Full Name *" placeholder="e.g. Rohan Verma" value={fullName} onChange={(e) => setFullName(e.target.value)} />
                <Input label="Work Email *" type="email" placeholder="rohan@company.in" value={email} onChange={(e) => setEmail(e.target.value)} />
                <Input label="Mobile (optional)" placeholder="+91 98..." value={mobile} onChange={(e) => setMobile(e.target.value)} />
                <Input label="Title / Designation" placeholder="e.g. Lead TA Director" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>

              <Select
                label="Assign Department (optional)"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                options={[
                  { value: '', label: '— Unassigned —' },
                  ...departments.map((d) => ({ value: d.id, label: d.name })),
                ]}
              />

              <div className="space-y-1">
                <span className="block font-semibold">Initial Password * (min 8 chars)</span>
                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3.5 py-2 pr-9 rounded-xl border font-mono-num text-xs outline-none"
                      style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                    />
                    <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute right-2.5 top-2 opacity-60 hover:opacity-100">
                      {showPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => setPassword(genPassword(12))} title="Generate password">
                    <RefreshCw className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => copyText(password, 'Password copied!')} title="Copy password">
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <span className="inline-flex items-center gap-1 text-[10.5px]" style={{ color: 'var(--hs-muted)' }}>
                  <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--hs-jade)' }} /> Active login ready immediately
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={onClose}>Cancel</Button>
                  <Button
                    size="sm"
                    variant="saffron"
                    disabled={atLimit}
                    loading={createMut.isPending}
                    onClick={() => {
                      if (!fullName.trim() || !email.includes('@') || password.trim().length < 8) {
                        toast('Enter valid name, email, and password (min 8 chars).', 'info');
                        return;
                      }
                      createMut.mutate();
                    }}
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Create &amp; Issue License
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
