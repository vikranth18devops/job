import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2, Clock, LifeBuoy, Mail, MessageSquare, Phone, Plus, RefreshCw,
  RotateCcw, Search, Send, Star, Ticket,
} from 'lucide-react';
import {
  api, Badge, Button, Card, EmptyState, Input, Modal, PageHeader, Textarea, useAuth, useToast,
} from '@hiresphere/shared-ui';

const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({ className = '', ...props }) => (
  <select
    {...props}
    className={`w-full h-9 px-2.5 rounded-lg border text-xs bg-white dark:bg-slate-900 ${className}`}
    style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
  />
);

type Tone = 'indigo' | 'orchid' | 'saffron' | 'jade' | 'rose' | 'neutral';

const STATUS_TONE: Record<string, Tone> = {
  open: 'saffron',
  in_progress: 'indigo',
  escalated: 'rose',
  resolved: 'jade',
  closed: 'neutral',
};

const PRIORITY_TONE: Record<string, Tone> = {
  critical: 'rose',
  high: 'saffron',
  medium: 'indigo',
  low: 'neutral',
};

const CHANNEL_META: Record<string, { label: string; icon: React.ReactNode; chip: string }> = {
  chat: { label: 'Chat', icon: <MessageSquare className="w-3.5 h-3.5" />, chip: 'bg-blue-500/10 text-blue-600 border-blue-500/20' },
  email: { label: 'Email', icon: <Mail className="w-3.5 h-3.5" />, chip: 'bg-violet-500/10 text-violet-600 border-violet-500/20' },
  call: { label: 'Call', icon: <Phone className="w-3.5 h-3.5" />, chip: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' },
};

function fmtTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export const EmployerSupportPage: React.FC = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const [ratingVal, setRatingVal] = useState(5);
  const [ratingFeedback, setRatingFeedback] = useState('');

  const [form, setForm] = useState({
    category: 'general',
    priority: 'medium',
    preferred_channel: 'chat',
    contact_phone: user?.mobile || (user?.company as any)?.phone || '',
    contact_email: user?.email || (user?.company as any)?.email || '',
    subject: '',
    description: '',
  });

  const q = useQuery({
    queryKey: ['employer-support-tickets', user?.company?.id || 'me'],
    queryFn: () => api.get('/employers/support/tickets'),
    refetchInterval: 4_000,
    refetchOnWindowFocus: true,
  });

  const tickets: any[] = q.data?.data?.tickets || [];
  const counts: any = q.data?.data?.counts || { total: 0, open: 0, in_progress: 0, resolved: 0 };

  const filtered = useMemo(() => {
    const ql = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (ql) {
        const hay = `${t.ticket_number} ${t.subject} ${t.category}`.toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      return true;
    });
  }, [tickets, search, statusFilter]);

  const activeTicket = useMemo(() => {
    if (selectedId) {
      const f = tickets.find((t) => t.id === selectedId);
      if (f) return f;
    }
    return filtered[0] || tickets[0] || null;
  }, [tickets, filtered, selectedId]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeTicket?.id, activeTicket?.messages?.length]);

  const createMut = useMutation({
    mutationFn: (body: Record<string, any>) => api.post('/employers/support/tickets', body),
    onSuccess: (res: any) => {
      toast(res?.message || 'Support ticket raised!', 'success');
      setShowCreate(false);
      setForm((s) => ({ ...s, subject: '', description: '' }));
      if (res?.data?.id) setSelectedId(res.data.id);
      qc.invalidateQueries({ queryKey: ['employer-support-tickets'] });
    },
    onError: (err: any) => toast(err?.message || 'Could not raise ticket', 'error'),
  });

  const replyMut = useMutation({
    mutationFn: (vars: { id: string; body: string }) =>
      api.post(`/employers/support/tickets/${vars.id}/reply`, { body: vars.body }),
    onSuccess: () => {
      toast('Message sent to Master Admin team', 'success');
      setReplyBody('');
      qc.invalidateQueries({ queryKey: ['employer-support-tickets'] });
    },
    onError: (err: any) => toast(err?.message || 'Failed to send reply', 'error'),
  });

  const statusMut = useMutation({
    mutationFn: (vars: { id: string; status: 'open' | 'closed' }) =>
      api.post(`/employers/support/tickets/${vars.id}/status`, { status: vars.status }),
    onSuccess: (_res, vars) => {
      toast(`Ticket marked ${vars.status}`, 'info');
      qc.invalidateQueries({ queryKey: ['employer-support-tickets'] });
    },
    onError: (err: any) => toast(err?.message || 'Could not update status', 'error'),
  });

  const ratingMut = useMutation({
    mutationFn: (vars: { id: string; rating: number; feedback: string }) =>
      api.post(`/employers/support/tickets/${vars.id}/rating`, { rating: vars.rating, feedback: vars.feedback }),
    onSuccess: () => {
      toast('Thanks for rating our support!', 'success');
      setRatingFeedback('');
      qc.invalidateQueries({ queryKey: ['employer-support-tickets'] });
    },
    onError: (err: any) => toast(err?.message || 'Could not save rating', 'error'),
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Support & Helpdesk"
        subtitle="Raise a query directly to the HireSphere Master Admin team and choose whether you'd like a reply via Chat, Email, or Phone Call."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => q.refetch()}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
            </Button>
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <Plus className="w-3.5 h-3.5 mr-1.5" /> Raise Ticket
            </Button>
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Total Tickets', value: counts.total || 0, cls: 'text-slate-900 dark:text-white' },
          { label: 'Open', value: counts.open || 0, cls: 'text-amber-600' },
          { label: 'In Progress', value: counts.in_progress || 0, cls: 'text-indigo-600' },
          { label: 'Resolved / Closed', value: counts.resolved || 0, cls: 'text-emerald-600' },
        ].map((k) => (
          <Card key={k.label} className="!p-3.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--hs-muted)' }}>{k.label}</div>
            <div className={`text-2xl font-display font-black mt-0.5 ${k.cls}`}>{k.value}</div>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card className="!p-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your tickets..."
              className="w-full h-9 pl-8 pr-3 rounded-lg border text-xs bg-white dark:bg-slate-900"
              style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="escalated">Escalated</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </Select>
        </div>
      </Card>

      {/* Split View */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-5 space-y-2 max-h-[680px] overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <Card>
              <EmptyState
                title="No support tickets yet"
                description="Need help with billing, licenses, ATS setup, or technical issues? Raise a ticket and our Master Admin team will reach out."
                action={<Button size="sm" onClick={() => setShowCreate(true)}><Plus className="w-3.5 h-3.5 mr-1" /> Raise First Ticket</Button>}
              />
            </Card>
          ) : (
            filtered.map((t) => {
              const selected = activeTicket?.id === t.id;
              const pm = CHANNEL_META[t.preferred_channel || 'chat'] || CHANNEL_META.chat;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full text-left rounded-xl border p-3.5 transition ${
                    selected
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-500 shadow-sm'
                      : 'bg-white dark:bg-slate-900/70 hover:border-slate-300'
                  }`}
                  style={selected ? undefined : { borderColor: 'var(--hs-border)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-[11px] font-bold text-emerald-600">{t.ticket_number}</span>
                      <Badge tone={STATUS_TONE[t.status] || 'neutral'}>{t.status.replace('_', ' ')}</Badge>
                      <Badge tone={PRIORITY_TONE[t.priority] || 'neutral'}>{t.priority}</Badge>
                      {t.chat_active && (
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" title="Live Chat Active" />
                      )}
                    </div>
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${pm.chip}`}>
                      {pm.icon} {pm.label}
                    </span>
                  </div>
                  <div className="font-bold text-sm mt-1.5 line-clamp-1" style={{ color: 'var(--hs-ink)' }}>{t.subject}</div>
                  <div className="flex items-center justify-between text-[11px] mt-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                    <span className="capitalize">{t.category} · {t.message_count || 0} updates</span>
                    <span>{fmtTime(t.last_message_at || t.created_at)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="xl:col-span-7">
          {!activeTicket ? (
            <Card>
              <EmptyState title="Select a ticket" description="View replies, emails, and call summaries from HireSphere Master Admin." />
            </Card>
          ) : (
            <Card className="!p-0 overflow-hidden">
              <div className="p-4 border-b bg-slate-50/70 dark:bg-slate-900/60 flex flex-wrap items-start justify-between gap-3" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-extrabold text-emerald-600">{activeTicket.ticket_number}</span>
                    <Badge tone={STATUS_TONE[activeTicket.status] || 'neutral'}>{activeTicket.status.replace('_', ' ')}</Badge>
                    <Badge tone={PRIORITY_TONE[activeTicket.priority] || 'neutral'}>{activeTicket.priority}</Badge>
                    <Badge tone="neutral">{activeTicket.category}</Badge>
                    {activeTicket.chat_active && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Live Chat · Synced
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-display font-extrabold mt-1.5" style={{ color: 'var(--hs-ink)' }}>{activeTicket.subject}</h3>
                  <div className="text-[11px] mt-1 flex items-center gap-2 flex-wrap" style={{ color: 'var(--hs-muted)' }}>
                    <span>Preferred contact: <strong className="uppercase">{activeTicket.preferred_channel || 'chat'}</strong></span>
                    {activeTicket.assigned_to_name && <span>· Assigned to: <strong>{activeTicket.assigned_to_name}</strong></span>}
                    {activeTicket.sla_due_at && (
                      <span>· <Clock className="w-3 h-3 inline mr-0.5" />Target SLA: {fmtTime(activeTicket.sla_due_at)}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {activeTicket.status === 'closed' || activeTicket.status === 'resolved' ? (
                    <Button size="sm" variant="outline" onClick={() => statusMut.mutate({ id: activeTicket.id, status: 'open' })}>
                      <RotateCcw className="w-3.5 h-3.5 mr-1" /> Reopen
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => statusMut.mutate({ id: activeTicket.id, status: 'closed' })}>
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Close
                    </Button>
                  )}
                </div>
              </div>

              {/* Conversation Thread */}
              <div className="p-4 space-y-2.5 max-h-[340px] overflow-y-auto">
                {(activeTicket.messages || []).length === 0 ? (
                  <div className="text-center py-8 text-xs" style={{ color: 'var(--hs-muted)' }}>
                    Ticket received! Our Master Admin team will reply here via Chat, Email, or Call shortly.
                  </div>
                ) : (
                  activeTicket.messages.map((m: any) => {
                    const cm = CHANNEL_META[m.channel || 'chat'] || CHANNEL_META.chat;
                    const isMe = m.sender_role === 'employer';
                    if (m.sender_role === 'system') {
                      return (
                        <div key={m.id} className="text-center text-[11px] py-1" style={{ color: 'var(--hs-muted)' }}>
                          {m.body} · {fmtTime(m.created_at)}
                        </div>
                      );
                    }
                    return (
                      <div
                        key={m.id}
                        className={`rounded-xl border p-3 text-xs ${
                          isMe
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 ml-6'
                            : 'bg-white dark:bg-slate-900 border-slate-200 mr-6'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                          <div className="flex items-center gap-1.5">
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${cm.chip}`}>
                              {cm.icon} {cm.label}
                            </span>
                            <span className="font-bold" style={{ color: 'var(--hs-ink)' }}>
                              {isMe ? 'You' : `${m.sender_name || 'HireSphere Support'} (Master Admin)`}
                            </span>
                          </div>
                          <span className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{fmtTime(m.created_at)}</span>
                        </div>
                        {m.subject && <div className="font-semibold text-[11px] text-violet-700 mb-1">Subject: {m.subject}</div>}
                        {m.channel === 'call' && (
                          <div className="flex items-center gap-2 mb-1 text-[11px]">
                            <Badge tone="jade">{(m.call_outcome || 'connected').replace('_', ' ')}</Badge>
                            {m.call_duration_min != null && <span>{m.call_duration_min} min call</span>}
                          </div>
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--hs-ink)' }}>{m.body}</p>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {/* CSAT Rating for Resolved/Closed Tickets */}
              {(activeTicket.status === 'resolved' || activeTicket.status === 'closed') && (
                <div className="px-4 py-3 border-t bg-emerald-50/40 dark:bg-emerald-950/15" style={{ borderColor: 'var(--hs-border)' }}>
                  {activeTicket.satisfaction_rating ? (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold">Your Rating:</span>
                      <span className="flex items-center gap-0.5 text-amber-500">
                        {Array.from({ length: activeTicket.satisfaction_rating }).map((_, i) => (
                          <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
                        ))}
                      </span>
                      {activeTicket.satisfaction_feedback && <span style={{ color: 'var(--hs-muted)' }}>— “{activeTicket.satisfaction_feedback}”</span>}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold">Rate our support:</span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button key={n} type="button" onClick={() => setRatingVal(n)} className="p-0.5">
                            <Star className={`w-4 h-4 ${n <= ratingVal ? 'text-amber-500 fill-amber-400' : 'text-slate-300'}`} />
                          </button>
                        ))}
                      </div>
                      <input
                        value={ratingFeedback}
                        onChange={(e) => setRatingFeedback(e.target.value)}
                        placeholder="Optional feedback..."
                        className="flex-1 min-w-[160px] h-8 px-2.5 rounded-lg border text-xs bg-white dark:bg-slate-900"
                        style={{ borderColor: 'var(--hs-border)' }}
                      />
                      <Button size="sm" onClick={() => ratingMut.mutate({ id: activeTicket.id, rating: ratingVal, feedback: ratingFeedback })}>
                        Submit
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* Live Reply Box */}
              <div className="p-4 border-t bg-slate-50/70 dark:bg-slate-900/60 space-y-2.5" style={{ borderColor: 'var(--hs-border)' }}>
                <Textarea
                  rows={2}
                  placeholder="Reply to Master Admin team..."
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                />
                <div className="flex items-center justify-between">
                  <span className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                    Messages appear immediately in the Master Admin Support Hub.
                  </span>
                  <Button
                    size="sm"
                    disabled={!replyBody.trim() || replyMut.isPending}
                    onClick={() => replyMut.mutate({ id: activeTicket.id, body: replyBody.trim() })}
                  >
                    <Send className="w-3.5 h-3.5 mr-1.5" /> Send Reply
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Modal: Raise Ticket */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Raise Support Ticket to Master Admin">
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] font-bold block mb-1" style={{ color: 'var(--hs-muted)' }}>Category</label>
              <Select value={form.category} onChange={(e) => setForm((s) => ({ ...s, category: e.target.value }))}>
                <option value="general">General Query</option>
                <option value="billing">Billing & GST Invoice</option>
                <option value="licensing">Licenses & Seat Limits</option>
                <option value="technical">Technical / Bug</option>
                <option value="verification">Company Verification</option>
                <option value="complaint">Complaint / Escalation</option>
              </Select>
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1" style={{ color: 'var(--hs-muted)' }}>Priority</label>
              <Select value={form.priority} onChange={(e) => setForm((s) => ({ ...s, priority: e.target.value }))}>
                <option value="low">Low (48h SLA)</option>
                <option value="medium">Medium (24h SLA)</option>
                <option value="high">High (6h SLA)</option>
                <option value="critical">Critical (2h SLA)</option>
              </Select>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold block mb-1" style={{ color: 'var(--hs-muted)' }}>How should our team reach you?</label>
            <div className="grid grid-cols-3 gap-2">
              {(['chat', 'email', 'call'] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setForm((s) => ({ ...s, preferred_channel: ch }))}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs font-bold transition ${
                    form.preferred_channel === ch
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {CHANNEL_META[ch].icon}
                  <span>{CHANNEL_META[ch].label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Input
              placeholder="Contact Email"
              value={form.contact_email}
              onChange={(e) => setForm((s) => ({ ...s, contact_email: e.target.value }))}
            />
            <Input
              placeholder="Phone Number (for Call)"
              value={form.contact_phone}
              onChange={(e) => setForm((s) => ({ ...s, contact_phone: e.target.value }))}
            />
          </div>

          <Input
            placeholder="Subject — short summary of your query"
            value={form.subject}
            onChange={(e) => setForm((s) => ({ ...s, subject: e.target.value }))}
          />
          <Textarea
            rows={4}
            placeholder="Describe your issue or question in detail..."
            value={form.description}
            onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button
              size="sm"
              disabled={form.subject.trim().length < 3 || form.description.trim().length < 5 || createMut.isPending}
              onClick={() => createMut.mutate(form)}
            >
              Submit Support Ticket
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
