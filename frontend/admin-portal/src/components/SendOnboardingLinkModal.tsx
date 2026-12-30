import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Link2, Mail, Send, X } from 'lucide-react';
import { api, Button, useToast } from '@hiresphere/shared-ui';

export const SendOnboardingLinkModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [clientEmail, setClientEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [note, setNote] = useState('');
  const [lastLink, setLastLink] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  const linksQ = useQuery({
    queryKey: ['admin-onboarding-links'],
    queryFn: () => api.get('/admin/employers/onboarding-links'),
    enabled: open,
  });

  const sendMut = useMutation({
    mutationFn: () =>
      api.post('/admin/employers/send-onboarding-link', {
        client_email: clientEmail.trim(),
        company_name: companyName.trim(),
        contact_name: contactName.trim(),
        note: note.trim(),
      }),
    onSuccess: (res) => {
      const url = res?.data?.invite_url || '';
      setLastLink(url);
      qc.invalidateQueries({ queryKey: ['admin-onboarding-links'] });
      toast(
        res?.data?.email_sent
          ? `Onboarding link emailed to ${clientEmail}!`
          : `Link generated! Copy and share it with ${clientEmail}.`,
        'success',
      );
      setClientEmail('');
      setCompanyName('');
      setContactName('');
      setNote('');
    },
    onError: (err: any) => toast(err?.message || 'Failed to generate link', 'error'),
  });

  const copyText = (text: string, key: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    toast('Onboarding link copied!', 'success');
    window.setTimeout(() => setCopiedKey(''), 1800);
  };

  if (!open) return null;
  const generalUrl = 'http://127.0.0.1:5194/onboard';
  const rows: any[] = linksQ.data?.data || [];

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 backdrop-blur-sm p-3 sm:p-4" onClick={onClose}>
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border shadow-2xl p-5 sm:p-6 space-y-5"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-sky-600 flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5" /> Client Self-Onboarding Invite
            </div>
            <h2 className="text-xl font-extrabold tracking-tight">Send Employer Onboarding Link</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
              Send a private URL to a client so they fill their company details &amp; plan. They stay locked until you confirm payment.
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-black/5">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* General Public Link */}
        <div className="p-3.5 rounded-2xl border bg-sky-50/70 border-sky-200 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-700">General Public Onboarding URL</div>
            <div className="text-xs font-mono-num font-bold text-slate-900 break-all">{generalUrl}</div>
          </div>
          <button
            type="button"
            onClick={() => copyText(generalUrl, 'general')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-sky-300 text-xs font-bold text-sky-800 hover:bg-sky-100 shrink-0"
          >
            {copiedKey === 'general' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} Copy Link
          </button>
        </div>

        {/* Send Private Invite Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMut.mutate();
          }}
          className="space-y-3 p-4 rounded-2xl border"
          style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}
        >
          <div className="text-xs font-extrabold flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-indigo-600" /> Generate &amp; Email Personalized Invite Link
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="email"
              required
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              placeholder="Client email address *"
              className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none bg-white text-slate-900"
              style={{ borderColor: 'var(--hs-border)' }}
            />
            <input
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Company name (optional prefill)"
              className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none bg-white text-slate-900"
              style={{ borderColor: 'var(--hs-border)' }}
            />
            <input
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Contact person name (optional)"
              className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none bg-white text-slate-900"
              style={{ borderColor: 'var(--hs-border)' }}
            />
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Personal note in email (optional)"
              className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none bg-white text-slate-900"
              style={{ borderColor: 'var(--hs-border)' }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {lastLink ? (
              <button
                type="button"
                onClick={() => copyText(lastLink, 'last')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline break-all"
              >
                {copiedKey === 'last' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                Copy Latest: {lastLink}
              </button>
            ) : <span />}
            <Button type="submit" variant="saffron" size="sm" disabled={sendMut.isPending}>
              <Send className="w-3.5 h-3.5" /> {sendMut.isPending ? 'Sending...' : 'Generate & Send Link'}
            </Button>
          </div>
        </form>

        {/* Sent Links History */}
        <div className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
            Recent Sent Onboarding Links ({rows.length})
          </div>
          {rows.length === 0 ? (
            <div className="text-xs p-4 rounded-xl border border-dashed text-center" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
              No personalized invite links sent yet.
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {rows.map((r) => (
                <div
                  key={r.token}
                  className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs"
                  style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-solid)' }}
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">
                      {r.company_name || r.client_email}{' '}
                      <span className={`ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${r.status === 'submitted' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>
                        {r.status === 'submitted' ? 'Submitted' : 'Pending'}
                      </span>
                    </div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>
                      {r.client_email} · <span className="font-mono-num">{r.invite_url}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(r.invite_url, r.token)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold hover:bg-black/5 shrink-0"
                    style={{ borderColor: 'var(--hs-border)' }}
                  >
                    {copiedKey === r.token ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />} Copy
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
