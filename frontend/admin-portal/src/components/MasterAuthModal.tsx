import React, { useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { api, Button, Input, useAuth, useToast } from '@hiresphere/shared-ui';

/**
 * Explicit MASTER Super Admin credential confirmation dialog before
 * sensitive Employers & Verification Queue mutations (verify, reject, suspend, onboard).
 */
export const MasterAuthModal: React.FC<{
  open: boolean;
  actionLabel: string;
  onCancel: () => void;
  onVerified: () => void;
}> = ({ open, actionLabel, onCancel, onVerified }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/admin/verify-master-credentials', { email: email.trim(), password });
      setPassword('');
      toast('MASTER credentials confirmed!', 'success');
      onVerified();
    } catch (err: any) {
      toast(err.message || 'Invalid MASTER credentials', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm rounded-2xl border shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b flex items-center justify-between" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: 'var(--hs-saffron-soft)', color: 'var(--hs-saffron)' }}>
              <Lock className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-extrabold text-sm">MASTER Authorization</h3>
              <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>Confirm Super Admin credentials</p>
            </div>
          </div>
          <button type="button" onClick={onCancel} className="p-1.5 rounded-lg border hover:opacity-80" style={{ borderColor: 'var(--hs-border)' }}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="p-5 space-y-3.5">
          <div className="text-xs p-3 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
            Action requested: <strong style={{ color: 'var(--hs-ink)' }}>{actionLabel}</strong>
          </div>
          <Input
            label="MASTER Super Admin Email"
            type="email"
            placeholder="admin@hiresphere.in"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            label="MASTER Password"
            type="password"
            placeholder="Enter Master password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoFocus
          />
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
            <Button type="submit" variant="saffron" loading={busy}>
              <ShieldCheck className="w-4 h-4" /> Confirm
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
