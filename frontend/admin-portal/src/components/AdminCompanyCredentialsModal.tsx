import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban, CheckCircle2, Copy, Eye, EyeOff, KeyRound, Lock, LogOut, Mail,
  RefreshCw, ShieldAlert, ShieldCheck, X,
} from 'lucide-react';
import {
  api, Badge, Button, CompanyLogo, Input, formatLabel, useToast,
} from '@hiresphere/shared-ui';

export const AdminCompanyCredentialsModal: React.FC<{
  companyId: string | null;
  onClose: () => void;
}> = ({ companyId, onClose }) => {
  const { toast } = useToast();
  const qc = useQueryClient();

  const [revealed, setRevealed] = useState<{
    user_id: string;
    full_name: string;
    email: string;
    temporary_password: string;
    notification_note: string;
    sessions_revoked: number;
  } | null>(null);
  const [showPw, setShowPw] = useState(true);
  const [customUserId, setCustomUserId] = useState<string | null>(null);
  const [customPw, setCustomPw] = useState('');
  const [viewedUserId, setViewedUserId] = useState<string | null>(null);
  const [sessionPasswords, setSessionPasswords] = useState<Record<string, { password: string; setAt: string }>>({});
  const [revokeOnReset, setRevokeOnReset] = useState(true);
  const [notifyOnReset, setNotifyOnReset] = useState(false);

  const q = useQuery({
    queryKey: ['admin-company-creds', companyId],
    queryFn: () => api.get(`/admin/employers/${companyId}/credentials`),
    enabled: !!companyId,
  });

  const data = q.data?.data;
  const company = data?.company;
  const accounts: any[] = data?.accounts || [];
  const loginUrl: string = data?.employer_login_url || 'http://127.0.0.1:5194/login';
  const smtpConfigured: boolean = !!data?.smtp_configured;

  const genMut = useMutation({
    mutationFn: ({ userId, customPassword }: { userId: string; customPassword?: string }) =>
      api.post(`/admin/employers/${companyId}/credentials/generate-password`, {
        user_id: userId,
        length: 14,
        custom_password: customPassword || undefined,
        revoke_sessions: revokeOnReset,
        notify: notifyOnReset,
      }),
    onSuccess: (r) => {
      setRevealed(r.data);
      setSessionPasswords((prev) => ({
        ...prev,
        [r.data.user_id]: {
          password: r.data.temporary_password,
          setAt: new Date().toLocaleTimeString('en-IN'),
        },
      }));
      setViewedUserId(r.data.user_id);
      setShowPw(true);
      setCustomUserId(null);
      setCustomPw('');
      qc.invalidateQueries({ queryKey: ['admin-company-creds', companyId] });
      toast(r.message || 'Password updated!', 'success');
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const resendMut = useMutation({
    mutationFn: (userId: string) =>
      api.post(`/admin/employers/${companyId}/credentials/resend`, { user_id: userId }),
    onSuccess: (r) => {
      toast(r.message, r.data?.smtp_configured ? 'success' : 'info');
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const revokeMut = useMutation({
    mutationFn: (userId?: string) =>
      api.post(`/admin/employers/${companyId}/credentials/revoke-sessions`, { user_id: userId || null }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['admin-company-creds', companyId] });
      toast(r.message, 'success');
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const statusMut = useMutation({
    mutationFn: ({ userId, suspended }: { userId: string; suspended: boolean }) =>
      api.patch(`/admin/employers/${companyId}/credentials/user-status`, {
        user_id: userId,
        is_suspended: suspended,
      }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['admin-company-creds', companyId] });
      toast(r.message, 'success');
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  if (!companyId) return null;

  const copyText = (text: string, msg: string) => {
    navigator.clipboard?.writeText(text).then(
      () => toast(msg, 'success'),
      () => toast(text, 'info')
    );
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] rounded-2xl border shadow-2xl overflow-hidden flex flex-col"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b flex items-center justify-between gap-3" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
          <div className="flex items-center gap-3 min-w-0">
            {company ? (
              <CompanyLogo name={company.name} logoUrl={company.logo_url} color={company.brand_color} size={40} />
            ) : (
              <div className="w-10 h-10 rounded-xl flex items-center justify-center hs-btn-accent"><KeyRound className="w-5 h-5" /></div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-extrabold truncate">{company?.name || 'Company'} — Login Credentials</h2>
                {company?.company_code && (
                  <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700">
                    {company.company_code}
                  </span>
                )}
              </div>
              <div className="text-[11px] flex items-center gap-2 flex-wrap mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--hs-jade)' }}>
                  <Lock className="w-3 h-3" /> MASTER Protected
                </span>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => copyText(loginUrl, 'Employer login URL copied!')}
                  className="hover:underline inline-flex items-center gap-1 font-mono-num"
                >
                  {loginUrl} <Copy className="w-2.5 h-2.5" />
                </button>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full border flex items-center justify-center hover:opacity-80 shrink-0"
            style={{ borderColor: 'var(--hs-border)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Honest SMTP Notice */}
          {!smtpConfigured && (
            <div
              className="p-3 rounded-xl border flex items-start gap-2.5 text-[11.5px]"
              style={{ backgroundColor: 'rgba(245, 158, 11, 0.10)', borderColor: 'rgba(245, 158, 11, 0.35)', color: 'var(--hs-ink)' }}
            >
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>SMTP Email Not Configured:</strong> Generating passwords works immediately and displays once below for secure copy/sharing. Resending creates a real 24h reset token and in-app alert; configure <code>SMTP_HOST</code> in <code>.env</code> to send live emails.
              </div>
            </div>
          )}

          {/* One-time generated password reveal banner */}
          {revealed && (
            <div
              className="p-4 rounded-xl border-2 space-y-2.5"
              style={{ backgroundColor: 'var(--hs-jade-soft)', borderColor: 'var(--hs-jade)' }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-extrabold text-sm flex items-center gap-1.5" style={{ color: 'var(--hs-ink)' }}>
                    <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--hs-jade)' }} />
                    New Password Ready (Shown Once)
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                    {revealed.full_name} ({revealed.email}) · {revealed.sessions_revoked} session(s) revoked · {revealed.notification_note}
                  </div>
                </div>
                <button type="button" onClick={() => setRevealed(null)} className="text-[11px] font-bold opacity-70 hover:opacity-100">Dismiss</button>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <code
                  className="font-mono-num text-sm font-extrabold px-3 py-2 rounded-lg border flex-1 min-w-[200px]"
                  style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                >
                  {showPw ? revealed.temporary_password : '••••••••••••••'}
                </code>
                <Button size="sm" variant="outline" onClick={() => setShowPw((v) => !v)}>
                  {showPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </Button>
                <Button size="sm" variant="saffron" onClick={() => copyText(revealed.temporary_password, 'Password copied!')}>
                  <Copy className="w-3.5 h-3.5" /> Copy Password
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    copyText(
                      `HireSphere Employer ATS Login\nCompany: ${company?.name || ''}\nPortal: ${loginUrl}\nEmail: ${revealed.email}\nTemporary Password: ${revealed.temporary_password}`,
                      'Full login details copied!'
                    )
                  }
                >
                  Copy Login Card
                </Button>
              </div>
            </div>
          )}

          {/* Reset options bar */}
          <div className="flex items-center justify-between gap-3 flex-wrap p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            <div className="flex items-center gap-4 flex-wrap text-[11.5px] font-semibold">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={revokeOnReset} onChange={(e) => setRevokeOnReset(e.target.checked)} />
                Force logout active sessions on reset
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={notifyOnReset} onChange={(e) => setNotifyOnReset(e.target.checked)} />
                Send reset notification
              </label>
            </div>
            <Button
              size="sm"
              variant="danger"
              loading={revokeMut.isPending}
              onClick={() => revokeMut.mutate(undefined)}
            >
              <LogOut className="w-3.5 h-3.5" /> Revoke All Company Sessions
            </Button>
          </div>

          {/* Company Login Accounts List */}
          {q.isLoading ? (
            <div className="py-10 text-center" style={{ color: 'var(--hs-muted)' }}>Loading company credentials...</div>
          ) : accounts.length === 0 ? (
            <div className="py-10 text-center" style={{ color: 'var(--hs-muted)' }}>No login accounts found for this company.</div>
          ) : (
            <div className="space-y-2.5">
              {accounts.map((acc: any) => (
                <div
                  key={acc.user_id}
                  className="p-3.5 rounded-xl border space-y-2.5"
                  style={{
                    borderColor: acc.is_suspended ? 'var(--hs-rose)' : 'var(--hs-border)',
                    backgroundColor: 'var(--hs-surface-solid)',
                  }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm" style={{ color: 'var(--hs-ink)' }}>{acc.full_name}</span>
                        <Badge tone={acc.role_code === 'employer_owner' ? 'saffron' : 'indigo'}>{formatLabel(acc.role_code)}</Badge>
                        {acc.is_suspended ? (
                          <Badge tone="rose" dot>Suspended</Badge>
                        ) : (
                          <Badge tone="jade" dot>Active</Badge>
                        )}
                        {acc.mfa_enabled && <Badge tone="orchid"><ShieldCheck className="w-3 h-3" /> MFA</Badge>}
                      </div>
                      <div className="text-[11px] flex items-center gap-2 flex-wrap" style={{ color: 'var(--hs-muted)' }}>
                        <span className="font-mono-num font-semibold" style={{ color: 'var(--hs-ink)' }}>{acc.email}</span>
                        <button type="button" onClick={() => copyText(acc.email, 'Email copied!')} className="hover:opacity-70"><Copy className="w-3 h-3" /></button>
                        <span>· Sessions: <strong className="font-mono-num">{acc.active_sessions}</strong></span>
                        <span>· Last login: <strong className="font-mono-num">{acc.last_login_at ? new Date(acc.last_login_at).toLocaleString('en-IN') : 'Never'}</strong></span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <Button
                        size="sm"
                        variant="saffron"
                        loading={genMut.isPending}
                        onClick={() => genMut.mutate({ userId: acc.user_id })}
                      >
                        <RefreshCw className="w-3 h-3" /> Generate Password
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setViewedUserId(viewedUserId === acc.user_id ? null : acc.user_id)}
                        title={sessionPasswords[acc.user_id] ? 'Show or hide generated password' : 'View password status'}
                      >
                        {viewedUserId === acc.user_id ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        {viewedUserId === acc.user_id ? 'Hide Password' : 'View Password'}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => { setCustomUserId(customUserId === acc.user_id ? null : acc.user_id); setCustomPw(''); }}
                      >
                        <KeyRound className="w-3 h-3" /> Custom
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        loading={resendMut.isPending}
                        onClick={() => resendMut.mutate(acc.user_id)}
                        title="Issue 24h password reset token & email notice"
                      >
                        <Mail className="w-3 h-3" /> Resend
                      </Button>
                      {acc.active_sessions > 0 && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => revokeMut.mutate(acc.user_id)}
                          title="Force logout active sessions"
                        >
                          <LogOut className="w-3 h-3" />
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant={acc.is_suspended ? 'jade' : 'danger'}
                        onClick={() => statusMut.mutate({ userId: acc.user_id, suspended: !acc.is_suspended })}
                        title={acc.is_suspended ? 'Reactivate login' : 'Suspend login'}
                      >
                        <Ban className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>

                  {viewedUserId === acc.user_id && (
                    <div
                      className="pt-2.5 border-t space-y-2"
                      style={{ borderColor: 'var(--hs-border)' }}
                    >
                      {sessionPasswords[acc.user_id] ? (
                        <div className="flex items-center justify-between gap-2 flex-wrap p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--hs-jade-soft)', borderColor: 'var(--hs-jade)' }}>
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-jade)' }}>
                              Current Session Password (set at {sessionPasswords[acc.user_id].setAt})
                            </div>
                            <code className="font-mono-num text-sm font-extrabold select-all" style={{ color: 'var(--hs-ink)' }}>
                              {sessionPasswords[acc.user_id].password}
                            </code>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                              size="sm"
                              variant="saffron"
                              onClick={() => copyText(sessionPasswords[acc.user_id].password, 'Password copied!')}
                            >
                              <Copy className="w-3 h-3" /> Copy
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                copyText(
                                  `HireSphere Employer ATS Login\nCompany: ${company?.name || ''}\nPortal: ${loginUrl}\nEmail: ${acc.email}\nPassword: ${sessionPasswords[acc.user_id].password}`,
                                  'Full login card copied!'
                                )
                              }
                            >
                              Copy Login Card
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="p-2.5 rounded-xl border flex items-center justify-between gap-3 flex-wrap text-[11px]" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                          <div className="flex items-start gap-2 min-w-0">
                            <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-70" />
                            <div>
                              <strong style={{ color: 'var(--hs-ink)' }}>Stored password is encrypted (one-way bcrypt hash).</strong>{' '}
                              <span style={{ color: 'var(--hs-muted)' }}>
                                Existing passwords cannot be read back for security. Click <strong>Generate Password</strong> or <strong>Custom</strong> to set a new viewable password, or <strong>Resend</strong> to email a 24h reset link.
                              </span>
                            </div>
                          </div>
                          <Button size="sm" variant="saffron" loading={genMut.isPending} onClick={() => genMut.mutate({ userId: acc.user_id })}>
                            <RefreshCw className="w-3 h-3" /> Generate New
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  {customUserId === acc.user_id && (
                    <div className="pt-2.5 border-t flex flex-col sm:flex-row gap-2 items-end" style={{ borderColor: 'var(--hs-border)' }}>
                      <div className="flex-1 w-full">
                        <Input
                          label="Set Custom Password (min 8 chars)"
                          type="text"
                          placeholder="Enter new password..."
                          value={customPw}
                          onChange={(e) => setCustomPw(e.target.value)}
                        />
                      </div>
                      <Button
                        size="sm"
                        variant="saffron"
                        loading={genMut.isPending}
                        onClick={() => customPw.trim().length >= 8 ? genMut.mutate({ userId: acc.user_id, customPassword: customPw.trim() }) : toast('Password must be at least 8 characters', 'info')}
                      >
                        Save Password
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setCustomUserId(null)}>Cancel</Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
