import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle, BarChart3, BookOpen, Calendar, CheckCircle2, Clock, Copy, Headphones,
  Lock, Mail, MessageSquare, Phone, PhoneCall, Plus, RefreshCw, Search, Send,
  ShieldAlert, Sparkles, Star, Ticket, UserCheck,
} from 'lucide-react';
import {
  api, Badge, Button, Card, EmptyState, Input, Modal, PageHeader, Textarea, useToast,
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

const MOD_STATUS_TONE: Record<string, Tone> = {
  open: 'rose',
  reviewing: 'saffron',
  action_taken: 'jade',
  dismissed: 'neutral',
};

const CHANNEL_META: Record<string, { label: string; icon: React.ReactNode; chip: string }> = {
  chat: {
    label: 'Chat',
    icon: <MessageSquare className="w-3.5 h-3.5" />,
    chip: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  },
  email: {
    label: 'Email',
    icon: <Mail className="w-3.5 h-3.5" />,
    chip: 'bg-violet-500/10 text-violet-600 border-violet-500/20',
  },
  call: {
    label: 'Call',
    icon: <Phone className="w-3.5 h-3.5" />,
    chip: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  },
  note: {
    label: 'Internal Note',
    icon: <Lock className="w-3.5 h-3.5" />,
    chip: 'bg-amber-500/10 text-amber-700 border-amber-500/25',
  },
};

const CANNED_PLAYBOOKS = [
  {
    id: 'billing-gst',
    category: 'Billing & GST',
    channel: 'email' as const,
    subject: 'Your GST Invoice & Billing Details — HireSphere',
    body: 'Hello team,\n\nThank you for reaching out regarding your GST invoice. We have verified your payment and attached/enabled the latest tax invoice under Billing → Invoices in your Employer ATS portal.\n\nIf you need a revised GSTIN or billing address on the invoice, please share the updated details and we will regenerate it right away.\n\nWarm regards,\nHireSphere Master Support Team',
  },
  {
    id: 'license-seats',
    category: 'Licenses & Seats',
    channel: 'chat' as const,
    subject: 'Seat Allocation & License Update',
    body: 'Hi! We reviewed your company license usage. Note that auto-provisioned department manager accounts do not count toward your paid package seats. If you need additional Recruiter or TA Director seats, we can upgrade your allocation immediately — let us know how many you need!',
  },
  {
    id: 'call-followup',
    category: 'Call Follow-Up',
    channel: 'call' as const,
    subject: 'Follow-up after support call',
    body: 'Spoke with the employer contact regarding their query. Walked through the resolution steps on the call and confirmed access is working smoothly. Shared summary in portal and scheduled follow-up check.',
  },
  {
    id: 'tech-investigating',
    category: 'Technical',
    channel: 'chat' as const,
    subject: 'Issue Under Active Investigation',
    body: 'Thanks for flagging this! Our engineering team has reproduced the issue and is actively working on a fix. We will update you here as soon as it is deployed and verified on your workspace.',
  },
  {
    id: 'verification-approved',
    category: 'Verification',
    channel: 'email' as const,
    subject: 'Company Verification Status Update',
    body: 'Hi team,\n\nWe have reviewed your company verification documents and updated your workspace status. All hiring, job posting, and ATS features are ready for use.\n\nFeel free to reply to this thread or request a quick call if you need onboarding assistance.\n\nBest regards,\nHireSphere Trust & Safety Team',
  },
];

function fmtTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function fmtSla(mins?: number | null, breached?: boolean, status?: string): string {
  if (status === 'resolved' || status === 'closed') return 'Completed';
  if (mins == null) return 'No SLA';
  if (breached || mins < 0) {
    const abs = Math.abs(mins);
    return abs >= 60 ? `Overdue ${Math.floor(abs / 60)}h ${abs % 60}m` : `Overdue ${abs}m`;
  }
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m left` : `${mins}m left`;
}

export const AdminSupportPage: React.FC<{ initialTab?: 'tickets' | 'demos' | 'outreach' | 'moderation' | 'analytics' | 'playbooks' }> = ({ initialTab = 'tickets' }) => {
  const qc = useQueryClient();
  const { toast } = useToast();

  const [tab, setTab] = useState<'tickets' | 'demos' | 'outreach' | 'moderation' | 'analytics' | 'playbooks'>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [outreachChannel, setOutreachChannel] = useState('all');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [composerChannel, setComposerChannel] = useState<'chat' | 'email' | 'call' | 'note'>('chat');
  const [msgBody, setMsgBody] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [callDuration, setCallDuration] = useState('10');
  const [callOutcome, setCallOutcome] = useState('connected');
  const [callFollowup, setCallFollowup] = useState('');
  const [resolutionDraft, setResolutionDraft] = useState('');

  // Create inbound ticket modal
  const [showCreateTicket, setShowCreateTicket] = useState(false);
  const [newTicket, setNewTicket] = useState({
    company_id: '',
    category: 'general',
    priority: 'medium',
    preferred_channel: 'call',
    contact_name: '',
    contact_email: '',
    contact_phone: '',
    subject: '',
    description: '',
  });

  // Moderation modal
  const [showCreateMod, setShowCreateMod] = useState(false);
  const [newMod, setNewMod] = useState({ resource_type: 'job', reason: '', severity: 'medium' });
  const [modModal, setModModal] = useState<any | null>(null);
  const [modStatus, setModStatus] = useState('action_taken');
  const [modResolution, setModResolution] = useState('');

  const q = useQuery({
    queryKey: ['admin-support'],
    queryFn: () => api.get('/admin/support'),
    refetchInterval: 4_000,
    refetchOnWindowFocus: true,
  });

  const payload = q.data?.data || {};
  const tickets: any[] = payload.tickets || [];
  const demoRequests: any[] = payload.demo_requests || tickets.filter((t) => t.is_demo_request);
  const cases: any[] = payload.moderation_cases || [];
  const outreachLog: any[] = payload.outreach_log || [];
  const admins: any[] = payload.admins || [];
  const companies: any[] = payload.companies || [];
  const stats: any = payload.stats || {};
  const smtpConfigured: boolean = Boolean(payload.smtp_configured);

  const filteredTickets = useMemo(() => {
    const ql = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (channelFilter !== 'all' && (t.preferred_channel || 'chat') !== channelFilter) return false;
      if (ql) {
        const hay = `${t.ticket_number} ${t.subject} ${t.company_name} ${t.contact_name} ${t.contact_email}`.toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      return true;
    });
  }, [tickets, search, statusFilter, priorityFilter, categoryFilter, channelFilter]);

  const activeTicket = useMemo(() => {
    if (selectedId) {
      const found = tickets.find((t) => t.id === selectedId);
      if (found) return found;
    }
    return filteredTickets[0] || tickets[0] || null;
  }, [tickets, filteredTickets, selectedId]);

  const filteredOutreach = useMemo(() => {
    if (outreachChannel === 'all') return outreachLog;
    return outreachLog.filter((item) => item.channel === outreachChannel);
  }, [outreachLog, outreachChannel]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeTicket?.id, activeTicket?.messages?.length]);

  const initiateChatMut = useMutation({
    mutationFn: (id: string) => api.post(`/admin/support/tickets/${id}/initiate-chat`, {}),
    onSuccess: (res: any) => {
      toast(res?.message || 'Live chat initiated & status synced', 'success');
      setComposerChannel('chat');
      qc.invalidateQueries({ queryKey: ['admin-support'] });
    },
    onError: (err: any) => toast(err?.message || 'Failed to initiate chat', 'error'),
  });

  const sendMessageMut = useMutation({
    mutationFn: (vars: { id: string; body: Record<string, any> }) =>
      api.post(`/admin/support/tickets/${vars.id}/message`, vars.body),
    onSuccess: (res: any) => {
      toast(res?.message || 'Outreach sent', 'success');
      setMsgBody('');
      setEmailSubject('');
      setCallFollowup('');
      qc.invalidateQueries({ queryKey: ['admin-support'] });
    },
    onError: (err: any) => toast(err?.message || 'Failed to send outreach', 'error'),
  });

  const updateTicketMut = useMutation({
    mutationFn: (vars: { id: string; body: Record<string, any> }) =>
      api.patch(`/admin/support/tickets/${vars.id}`, vars.body),
    onSuccess: () => {
      toast('Ticket updated', 'success');
      qc.invalidateQueries({ queryKey: ['admin-support'] });
    },
    onError: (err: any) => toast(err?.message || 'Failed to update ticket', 'error'),
  });

  const createTicketMut = useMutation({
    mutationFn: (body: Record<string, any>) => api.post('/admin/support/tickets', body),
    onSuccess: (res: any) => {
      toast(res?.message || 'Inbound ticket logged', 'success');
      setShowCreateTicket(false);
      setNewTicket({
        company_id: '', category: 'general', priority: 'medium', preferred_channel: 'call',
        contact_name: '', contact_email: '', contact_phone: '', subject: '', description: '',
      });
      if (res?.data?.id) setSelectedId(res.data.id);
      qc.invalidateQueries({ queryKey: ['admin-support'] });
    },
    onError: (err: any) => toast(err?.message || 'Failed to create ticket', 'error'),
  });

  const createModMut = useMutation({
    mutationFn: (body: Record<string, any>) => api.post('/admin/moderation', body),
    onSuccess: () => {
      toast('Moderation case created', 'success');
      setShowCreateMod(false);
      setNewMod({ resource_type: 'job', reason: '', severity: 'medium' });
      qc.invalidateQueries({ queryKey: ['admin-support'] });
    },
    onError: (err: any) => toast(err?.message || 'Failed to create case', 'error'),
  });

  const updateModMut = useMutation({
    mutationFn: (vars: { id: string; status: string; resolution: string }) =>
      api.patch(`/admin/moderation/${vars.id}?status=${encodeURIComponent(vars.status)}&resolution=${encodeURIComponent(vars.resolution)}`),
    onSuccess: () => {
      toast('Moderation case updated', 'success');
      setModModal(null);
      qc.invalidateQueries({ queryKey: ['admin-support'] });
    },
    onError: (err: any) => toast(err?.message || 'Failed to update case', 'error'),
  });

  const handleSendOutreach = () => {
    if (!activeTicket || !msgBody.trim()) return;
    sendMessageMut.mutate({
      id: activeTicket.id,
      body: {
        channel: composerChannel,
        body: msgBody.trim(),
        subject: composerChannel === 'email' ? (emailSubject.trim() || `[${activeTicket.ticket_number}] ${activeTicket.subject}`) : undefined,
        call_duration_min: composerChannel === 'call' ? Number(callDuration || 0) : undefined,
        call_outcome: composerChannel === 'call' ? callOutcome : undefined,
        next_followup_at: composerChannel === 'call' && callFollowup ? callFollowup : undefined,
      },
    });
  };

  const applyPlaybook = (pb: typeof CANNED_PLAYBOOKS[number]) => {
    setComposerChannel(pb.channel);
    setEmailSubject(pb.subject);
    setMsgBody(pb.body);
    setTab('tickets');
    toast(`Loaded "${pb.category}" template`, 'info');
  };

  const tabs = [
    { key: 'tickets', label: 'All Tickets', count: stats.total_tickets ?? tickets.length, icon: <Ticket className="w-3.5 h-3.5" /> },
    { key: 'demos', label: 'Demo Requests', count: stats.open_demo_requests ?? demoRequests.length, icon: <Calendar className="w-3.5 h-3.5" /> },
    { key: 'outreach', label: 'Chat & Outreach Log', count: outreachLog.length, icon: <Headphones className="w-3.5 h-3.5" /> },
    { key: 'moderation', label: 'Moderation Cases', count: stats.open_moderation ?? cases.length, icon: <ShieldAlert className="w-3.5 h-3.5" /> },
    { key: 'analytics', label: 'SLA & Analytics', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { key: 'playbooks', label: 'Playbooks', count: CANNED_PLAYBOOKS.length, icon: <BookOpen className="w-3.5 h-3.5" /> },
  ] as const;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Support Tickets & Moderation Hub"
        subtitle="Manage employer queries across live Chat, Email, and Phone Call outreach with full SLA tracking and moderation queues."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => q.refetch()}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
            </Button>
            <Button size="sm" onClick={() => setShowCreateTicket(true)}>
              <Plus className="w-3.5 h-3.5 mr-1.5" /> Log Inbound Ticket
            </Button>
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Tickets', value: stats.total_tickets ?? 0, tone: 'text-slate-900 dark:text-white', bg: 'border-slate-200/80 dark:border-slate-700/70' },
          { label: 'Open', value: stats.open ?? 0, tone: 'text-amber-600', bg: 'border-amber-200/80 dark:border-amber-500/30' },
          { label: 'In Progress', value: stats.in_progress ?? 0, tone: 'text-indigo-600', bg: 'border-indigo-200/80 dark:border-indigo-500/30' },
          { label: 'Escalated', value: stats.escalated ?? 0, tone: 'text-rose-600', bg: 'border-rose-200/80 dark:border-rose-500/30' },
          { label: 'SLA Breached', value: stats.sla_breached ?? 0, tone: (stats.sla_breached || 0) > 0 ? 'text-rose-600' : 'text-emerald-600', bg: 'border-emerald-200/80 dark:border-emerald-500/30' },
          { label: 'Open Moderation', value: stats.open_moderation ?? 0, tone: 'text-fuchsia-600', bg: 'border-fuchsia-200/80 dark:border-fuchsia-500/30' },
        ].map((k) => (
          <Card key={k.label} className={`!p-3.5 border ${k.bg}`}>
            <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--hs-muted)' }}>{k.label}</div>
            <div className={`text-2xl font-display font-black mt-0.5 ${k.tone}`}>{k.value}</div>
          </Card>
        ))}
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl border bg-white/70 dark:bg-slate-900/60" style={{ borderColor: 'var(--hs-border)' }}>
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {'count' in t && t.count != null && (
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${active ? 'bg-white/20 text-white' : 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200'}`}>
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
        <div className="ml-auto hidden md:flex items-center gap-2 pr-2 text-[11px]" style={{ color: 'var(--hs-muted)' }}>
          <Clock className="w-3.5 h-3.5" />
          <span>Avg 1st Response: <strong>{stats.avg_first_response_min ?? 0}m</strong></span>
          {stats.avg_csat != null && (
            <>
              <span>·</span>
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
              <span>CSAT: <strong>{stats.avg_csat}/5</strong></span>
            </>
          )}
        </div>
      </div>

      {/* TAB 1: ALL TICKETS (SPLIT DESK) */}
      {tab === 'tickets' && (
        <div className="space-y-3">
          {/* Filters */}
          <Card className="!p-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className="relative lg:col-span-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search ticket, company..."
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
              <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
                <option value="all">All Priorities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </Select>
              <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="all">All Categories</option>
                <option value="general">General</option>
                <option value="billing">Billing & GST</option>
                <option value="licensing">Licensing & Seats</option>
                <option value="technical">Technical</option>
                <option value="verification">Verification</option>
                <option value="complaint">Complaint</option>
                <option value="fraud">Fraud</option>
              </Select>
              <Select value={channelFilter} onChange={(e) => setChannelFilter(e.target.value)}>
                <option value="all">Preferred Channel: All</option>
                <option value="chat">Chat</option>
                <option value="email">Email</option>
                <option value="call">Phone Call</option>
              </Select>
            </div>
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Ticket List */}
            <div className="xl:col-span-5 space-y-2 max-h-[720px] overflow-y-auto pr-1">
              {filteredTickets.length === 0 ? (
                <Card>
                  <EmptyState
                    title="No support tickets found"
                    description="Adjust filters or log an inbound employer ticket."
                  />
                </Card>
              ) : (
                filteredTickets.map((t) => {
                  const selected = activeTicket?.id === t.id;
                  const prefMeta = CHANNEL_META[t.preferred_channel || 'chat'] || CHANNEL_META.chat;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(t.id);
                        setResolutionDraft(t.resolution_notes || '');
                      }}
                      className={`w-full text-left rounded-xl border p-3.5 transition ${
                        selected
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-500 shadow-sm'
                          : 'bg-white dark:bg-slate-900/70 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                      style={selected ? undefined : { borderColor: 'var(--hs-border)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[11px] font-bold text-indigo-600">{t.ticket_number}</span>
                          <Badge tone={STATUS_TONE[t.status] || 'neutral'}>{t.status.replace('_', ' ')}</Badge>
                          <Badge tone={PRIORITY_TONE[t.priority] || 'neutral'}>{t.priority}</Badge>
                        </div>
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${prefMeta.chip}`}>
                          {prefMeta.icon} {prefMeta.label}
                        </span>
                      </div>
                      <div className="font-bold text-sm mt-1.5 line-clamp-1" style={{ color: 'var(--hs-ink)' }}>
                        {t.subject}
                      </div>
                      <div className="text-xs mt-0.5 flex items-center gap-1.5 flex-wrap" style={{ color: 'var(--hs-muted)' }}>
                        <span className="font-semibold">{t.company_name}</span>
                        <span>·</span>
                        <span>{t.contact_name}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t text-[11px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                        <div className="flex items-center gap-2">
                          <span className={t.sla_breached ? 'text-rose-600 font-bold' : ''}>
                            <Clock className="w-3 h-3 inline mr-0.5" />
                            {fmtSla(t.sla_minutes_remaining, t.sla_breached, t.status)}
                          </span>
                          <span>· {t.message_count || 0} msgs</span>
                        </div>
                        <span>{t.assigned_to_name ? `→ ${t.assigned_to_name}` : 'Unassigned'}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Active Ticket Command Panel */}
            <div className="xl:col-span-7">
              {!activeTicket ? (
                <Card>
                  <EmptyState
                    title="Select a ticket to respond"
                    description="Reach out to the employer via live Chat, Email, or Phone Call."
                  />
                </Card>
              ) : (
                <Card className="!p-0 overflow-hidden">
                  {/* Ticket Header */}
                  <div className="p-4 border-b bg-slate-50/70 dark:bg-slate-900/60" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-extrabold text-indigo-600">{activeTicket.ticket_number}</span>
                          <Badge tone={STATUS_TONE[activeTicket.status] || 'neutral'}>{activeTicket.status.replace('_', ' ')}</Badge>
                          <Badge tone={PRIORITY_TONE[activeTicket.priority] || 'neutral'}>{activeTicket.priority}</Badge>
                          <Badge tone="neutral">{activeTicket.category}</Badge>
                          {activeTicket.chat_active && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              Chat Live · Synced
                            </span>
                          )}
                          {activeTicket.sla_breached && <Badge tone="rose">SLA Breached</Badge>}
                        </div>
                        <h3 className="text-base font-display font-extrabold mt-1.5" style={{ color: 'var(--hs-ink)' }}>
                          {activeTicket.subject}
                        </h3>
                        <p className="text-xs mt-1 whitespace-pre-wrap" style={{ color: 'var(--hs-muted)' }}>
                          {activeTicket.description}
                        </p>
                      </div>

                      {/* Contact Quick Actions */}
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <div className="text-xs font-bold" style={{ color: 'var(--hs-ink)' }}>{activeTicket.company_name}</div>
                        <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{activeTicket.contact_name}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {activeTicket.contact_phone && (
                            <a
                              href={`tel:${activeTicket.contact_phone}`}
                              onClick={() => setComposerChannel('call')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition"
                            >
                              <PhoneCall className="w-3 h-3" /> {activeTicket.contact_phone}
                            </a>
                          )}
                          {activeTicket.contact_email && (
                            <a
                              href={`mailto:${activeTicket.contact_email}?subject=${encodeURIComponent(`[${activeTicket.ticket_number}] ${activeTicket.subject}`)}`}
                              onClick={() => {
                                setComposerChannel('email');
                                setEmailSubject(`[${activeTicket.ticket_number}] ${activeTicket.subject}`);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-bold transition"
                            >
                              <Mail className="w-3 h-3" /> Email
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Status / Priority / Assignee Controls */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-wide block mb-1" style={{ color: 'var(--hs-muted)' }}>Status</label>
                        <Select
                          value={activeTicket.status}
                          onChange={(e) => updateTicketMut.mutate({ id: activeTicket.id, body: { status: e.target.value } })}
                        >
                          <option value="open">Open</option>
                          <option value="in_progress">In Progress</option>
                          <option value="escalated">Escalated</option>
                          <option value="resolved">Resolved</option>
                          <option value="closed">Closed</option>
                        </Select>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-wide block mb-1" style={{ color: 'var(--hs-muted)' }}>Priority</label>
                        <Select
                          value={activeTicket.priority}
                          onChange={(e) => updateTicketMut.mutate({ id: activeTicket.id, body: { priority: e.target.value } })}
                        >
                          <option value="low">Low (48h SLA)</option>
                          <option value="medium">Medium (24h SLA)</option>
                          <option value="high">High (6h SLA)</option>
                          <option value="critical">Critical (2h SLA)</option>
                        </Select>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-wide block mb-1" style={{ color: 'var(--hs-muted)' }}>Assignee</label>
                        <Select
                          value={activeTicket.assigned_to_id || ''}
                          onChange={(e) => updateTicketMut.mutate({ id: activeTicket.id, body: { assigned_to_id: e.target.value } })}
                        >
                          <option value="">Unassigned</option>
                          {admins.map((a) => (
                            <option key={a.id} value={a.id}>{a.full_name}</option>
                          ))}
                        </Select>
                      </div>
                      <div className="flex items-end gap-1.5">
                        {!activeTicket.chat_active && activeTicket.status !== 'resolved' && activeTicket.status !== 'closed' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1"
                            loading={initiateChatMut.isPending}
                            onClick={() => initiateChatMut.mutate(activeTicket.id)}
                          >
                            <MessageSquare className="w-3.5 h-3.5 mr-1" /> Start Chat
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          className="flex-1"
                          variant={activeTicket.status === 'resolved' ? 'outline' : 'primary'}
                          onClick={() => updateTicketMut.mutate({
                            id: activeTicket.id,
                            body: { status: 'resolved', resolution_notes: resolutionDraft || 'Resolved by Master Admin support team' },
                          })}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Resolve
                        </Button>
                      </div>
                    </div>
                  </div>

                  {/* Conversation & Outreach Timeline */}
                  <div className="p-4 space-y-2.5 max-h-[300px] overflow-y-auto bg-white dark:bg-slate-950/40">
                    {(!activeTicket.messages || activeTicket.messages.length === 0) ? (
                      <div className="text-center py-8 text-xs" style={{ color: 'var(--hs-muted)' }}>
                        No replies or outreach logged yet. Reach out below via Chat, Email, or Call!
                      </div>
                    ) : (
                      activeTicket.messages.map((m: any) => {
                        const cm = CHANNEL_META[m.channel || 'chat'] || CHANNEL_META.chat;
                        const isAdmin = m.sender_role === 'admin';
                        const isInternal = m.is_internal || m.channel === 'note';
                        const isSystem = m.sender_role === 'system';
                        if (isSystem) {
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
                              isInternal
                                ? 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-300/70'
                                : isAdmin
                                  ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200/80 ml-6'
                                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200/80 mr-6'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                              <div className="flex items-center gap-1.5">
                                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${cm.chip}`}>
                                  {cm.icon} {cm.label}
                                </span>
                                <span className="font-bold" style={{ color: 'var(--hs-ink)' }}>
                                  {m.sender_name || (isAdmin ? 'Admin' : 'Employer')}
                                </span>
                                <span className="text-[10px] uppercase font-semibold px-1 rounded bg-slate-200/70 dark:bg-slate-800" style={{ color: 'var(--hs-muted)' }}>
                                  {m.sender_role}
                                </span>
                              </div>
                              <span className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>{fmtTime(m.created_at)}</span>
                            </div>
                            {m.subject && (
                              <div className="font-bold text-[11px] mb-1 text-violet-700 dark:text-violet-300">
                                Subject: {m.subject}
                              </div>
                            )}
                            {m.channel === 'call' && (
                              <div className="flex items-center gap-2 flex-wrap mb-1 text-[11px]">
                                <Badge tone="jade">{(m.call_outcome || 'connected').replace('_', ' ')}</Badge>
                                {m.call_duration_min != null && <span className="font-semibold">{m.call_duration_min} min</span>}
                                {m.next_followup_at && <span style={{ color: 'var(--hs-muted)' }}>Follow-up: {fmtTime(m.next_followup_at)}</span>}
                              </div>
                            )}
                            <p className="whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--hs-ink)' }}>{m.body}</p>
                            {m.email_status && (
                              <div className="mt-1.5 text-[10px] font-semibold" style={{ color: 'var(--hs-muted)' }}>
                                Delivery: {m.email_status === 'queued' ? 'Queued via SMTP' : 'Logged & notified in-app (configure SMTP for live email dispatch)'}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Omnichannel Outreach Composer */}
                  <div className="p-4 border-t bg-slate-50/70 dark:bg-slate-900/60 space-y-3" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(['chat', 'email', 'call', 'note'] as const).map((ch) => {
                          const cm = CHANNEL_META[ch];
                          const active = composerChannel === ch;
                          return (
                            <button
                              key={ch}
                              type="button"
                              onClick={() => setComposerChannel(ch)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${
                                active
                                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {cm.icon}
                              <span>{ch === 'call' ? 'Log Call' : cm.label}</span>
                            </button>
                          );
                        })}
                      </div>
                      {composerChannel === 'email' && !smtpConfigured && (
                        <span className="text-[10px] font-semibold text-amber-600">
                          In-app + Thread log mode (SMTP off)
                        </span>
                      )}
                    </div>

                    {composerChannel === 'email' && (
                      <Input
                        placeholder={`Subject (default: [${activeTicket.ticket_number}] ${activeTicket.subject})`}
                        value={emailSubject}
                        onChange={(e) => setEmailSubject(e.target.value)}
                      />
                    )}

                    {composerChannel === 'call' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <Select value={callOutcome} onChange={(e) => setCallOutcome(e.target.value)}>
                          <option value="connected">Connected</option>
                          <option value="resolved_on_call">Resolved on Call</option>
                          <option value="callback_requested">Callback Requested</option>
                          <option value="voicemail">Voicemail Left</option>
                          <option value="no_answer">No Answer</option>
                        </Select>
                        <Input
                          type="number"
                          min={0}
                          placeholder="Duration (min)"
                          value={callDuration}
                          onChange={(e) => setCallDuration(e.target.value)}
                        />
                        <Input
                          type="datetime-local"
                          value={callFollowup}
                          onChange={(e) => setCallFollowup(e.target.value)}
                        />
                      </div>
                    )}

                    <Textarea
                      rows={3}
                      placeholder={
                        composerChannel === 'chat'
                          ? 'Write a live chat reply to the employer...'
                          : composerChannel === 'email'
                            ? `Draft email outreach to ${activeTicket.contact_email || 'employer'}...`
                            : composerChannel === 'call'
                              ? 'Summarize what was discussed on the phone call...'
                              : 'Add a private internal note for Master Admin team only...'
                      }
                      value={msgBody}
                      onChange={(e) => setMsgBody(e.target.value)}
                    />

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                        {composerChannel === 'note'
                          ? 'Hidden from employer — visible only to Master Admin team.'
                          : `Will notify ${activeTicket.contact_name || 'employer'} in real time.`}
                      </span>
                      <Button
                        size="sm"
                        disabled={!msgBody.trim() || sendMessageMut.isPending}
                        onClick={handleSendOutreach}
                      >
                        <Send className="w-3.5 h-3.5 mr-1.5" />
                        {composerChannel === 'chat'
                          ? 'Send Chat Reply'
                          : composerChannel === 'email'
                            ? 'Send Email Outreach'
                            : composerChannel === 'call'
                              ? 'Save Call Log'
                              : 'Add Internal Note'}
                      </Button>
                    </div>
                  </div>
                </Card>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: DEMO REQUESTS */}
      {tab === 'demos' && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-sm" style={{ color: 'var(--hs-ink)' }}>
                Product Demo Requests (ATS, Payroll &amp; HRMS)
              </h3>
              <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
                Inbound requests submitted via &ldquo;Book a Live Product Demo&rdquo; on the Candidate Marketplace.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="indigo">{demoRequests.length} Total</Badge>
              <Badge tone="saffron">{stats.open_demo_requests ?? 0} Pending</Badge>
            </div>
          </div>

          {demoRequests.length === 0 ? (
            <EmptyState
              title="No demo requests yet"
              description="When a visitor submits Book a Live Product Demo on the marketplace, it appears here immediately."
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {demoRequests.map((d) => {
                const pm = CHANNEL_META[d.preferred_channel || 'call'] || CHANNEL_META.call;
                return (
                  <div
                    key={d.id}
                    className="rounded-xl border p-4 space-y-3 bg-white dark:bg-slate-900/70"
                    style={{ borderColor: 'var(--hs-border)' }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-xs font-extrabold text-indigo-600">{d.ticket_number}</span>
                          <Badge tone={STATUS_TONE[d.status] || 'neutral'}>{d.status.replace('_', ' ')}</Badge>
                          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${pm.chip}`}>
                            {pm.icon} Prefers {pm.label}
                          </span>
                        </div>
                        <h4 className="font-display font-extrabold text-sm mt-1.5 truncate" style={{ color: 'var(--hs-ink)' }}>
                          {d.company_name}
                        </h4>
                        <div className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                          {d.contact_name}
                          {d.company_size ? ` · ${d.company_size} employees` : ''}
                        </div>
                      </div>
                      <span className="text-[11px] shrink-0" style={{ color: 'var(--hs-muted)' }}>{fmtTime(d.created_at)}</span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(d.demo_modules || []).map((mod: string) => (
                        <Badge key={mod} tone={mod === 'Payroll' ? 'jade' : mod === 'HRMS' ? 'orchid' : 'indigo'}>
                          {mod}
                        </Badge>
                      ))}
                      {d.preferred_date && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800" style={{ color: 'var(--hs-ink)' }}>
                          <Calendar className="w-3 h-3 text-indigo-500" /> Slot: {fmtTime(d.preferred_date)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap text-xs" style={{ color: 'var(--hs-muted)' }}>
                      {d.contact_email && (
                        <a href={`mailto:${d.contact_email}`} className="inline-flex items-center gap-1 hover:text-indigo-600 font-medium">
                          <Mail className="w-3.5 h-3.5" /> {d.contact_email}
                        </a>
                      )}
                      {d.contact_phone && (
                        <a href={`tel:${d.contact_phone}`} className="inline-flex items-center gap-1 hover:text-emerald-600 font-medium">
                          <Phone className="w-3.5 h-3.5" /> {d.contact_phone}
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t flex-wrap" style={{ borderColor: 'var(--hs-border)' }}>
                      <Button
                        size="sm"
                        onClick={() => {
                          setSelectedId(d.id);
                          setComposerChannel(d.preferred_channel === 'email' ? 'email' : d.preferred_channel === 'chat' ? 'chat' : 'call');
                          setTab('tickets');
                        }}
                      >
                        <MessageSquare className="w-3.5 h-3.5 mr-1" /> Respond / Log Call
                      </Button>
                      {d.status !== 'resolved' && d.status !== 'closed' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => updateTicketMut.mutate({
                            id: d.id,
                            body: { status: 'resolved', resolution_notes: 'Demo completed / scheduled with prospect.' },
                          })}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Mark Done
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* TAB 2: CHAT & OUTREACH LOG */}
      {tab === 'outreach' && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-sm" style={{ color: 'var(--hs-ink)' }}>Unified Omnichannel Outreach Feed</h3>
              <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Every Chat, Email, Phone Call, and Internal Note across all employers.</p>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {['all', 'chat', 'email', 'call', 'note'].map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setOutreachChannel(ch)}
                  className={`px-2.5 py-1 rounded-full text-xs font-bold border transition ${
                    outreachChannel === ch
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {ch === 'all' ? 'All' : (CHANNEL_META[ch]?.label || ch)}
                </button>
              ))}
            </div>
          </div>

          {filteredOutreach.length === 0 ? (
            <EmptyState title="No outreach logged yet" description="Chat replies, emails, and call logs will appear here." />
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
              {filteredOutreach.map((item) => {
                const cm = CHANNEL_META[item.channel || 'chat'] || CHANNEL_META.chat;
                return (
                  <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${cm.chip}`}>
                          {cm.icon} {cm.label}
                        </span>
                        <span className="font-mono text-xs font-bold text-indigo-600">{item.ticket_number}</span>
                        <span className="text-xs font-bold" style={{ color: 'var(--hs-ink)' }}>{item.company_name}</span>
                        <span className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>by {item.sender_name} ({item.sender_role})</span>
                      </div>
                      {item.subject && <div className="text-xs font-semibold text-violet-700">{item.subject}</div>}
                      <p className="text-xs whitespace-pre-wrap" style={{ color: 'var(--hs-muted)' }}>{item.body}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{fmtTime(item.created_at)}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedId(item.ticket_id);
                          setTab('tickets');
                        }}
                      >
                        Open
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* TAB 3: MODERATION CASES */}
      {tab === 'moderation' && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="font-display font-bold text-sm" style={{ color: 'var(--hs-ink)' }}>Moderation Queue</h3>
              <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Flagged jobs, companies, reviews, and candidates requiring Trust & Safety action.</p>
            </div>
            <Button size="sm" onClick={() => setShowCreateMod(true)}>
              <Plus className="w-3.5 h-3.5 mr-1" /> New Case
            </Button>
          </div>
          {cases.length === 0 ? (
            <EmptyState title="No moderation cases" description="Queue is clean." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                    <th className="py-2 pr-3 font-bold uppercase text-[10px]">Resource</th>
                    <th className="py-2 pr-3 font-bold uppercase text-[10px]">Reason</th>
                    <th className="py-2 pr-3 font-bold uppercase text-[10px]">Severity</th>
                    <th className="py-2 pr-3 font-bold uppercase text-[10px]">Status</th>
                    <th className="py-2 pr-3 font-bold uppercase text-[10px]">Resolution</th>
                    <th className="py-2 text-right font-bold uppercase text-[10px]">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                  {cases.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 pr-3 font-bold uppercase">{m.resource_type}</td>
                      <td className="py-2.5 pr-3">{m.reason}</td>
                      <td className="py-2.5 pr-3"><Badge tone={PRIORITY_TONE[m.severity] || 'neutral'}>{m.severity}</Badge></td>
                      <td className="py-2.5 pr-3"><Badge tone={MOD_STATUS_TONE[m.status] || 'neutral'}>{m.status.replace('_', ' ')}</Badge></td>
                      <td className="py-2.5 pr-3" style={{ color: 'var(--hs-muted)' }}>{m.resolution || '—'}</td>
                      <td className="py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setModModal(m);
                            setModStatus(m.status === 'open' ? 'action_taken' : m.status);
                            setModResolution(m.resolution || '');
                          }}
                        >
                          Manage
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 4: SLA & ANALYTICS */}
      {tab === 'analytics' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="space-y-3">
            <h3 className="font-display font-bold text-sm" style={{ color: 'var(--hs-ink)' }}>Outreach Volume by Channel</h3>
            {['chat', 'email', 'call', 'note'].map((ch) => {
              const count = stats.by_channel?.[ch] || 0;
              const total = Math.max(1, Object.values(stats.by_channel || {}).reduce<number>((a, b) => a + Number(b || 0), 0));
              const pct = Math.round((count / total) * 100);
              return (
                <div key={ch} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold flex items-center gap-1.5">{CHANNEL_META[ch].icon} {CHANNEL_META[ch].label}</span>
                    <span className="font-bold">{count} ({pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full bg-indigo-500 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </Card>

          <Card className="space-y-3">
            <h3 className="font-display font-bold text-sm" style={{ color: 'var(--hs-ink)' }}>Tickets by Priority</h3>
            {['critical', 'high', 'medium', 'low'].map((p) => {
              const count = stats.by_priority?.[p] || 0;
              const total = Math.max(1, stats.total_tickets || 0);
              const pct = Math.round((count / total) * 100);
              const barColor = p === 'critical' ? 'bg-rose-500' : p === 'high' ? 'bg-amber-500' : p === 'medium' ? 'bg-indigo-500' : 'bg-slate-400';
              return (
                <div key={p} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold capitalize">{p}</span>
                    <span className="font-bold">{count} ({pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className={`h-full rounded-full ${barColor} transition-all`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </Card>

          <Card className="space-y-3">
            <h3 className="font-display font-bold text-sm" style={{ color: 'var(--hs-ink)' }}>Employer Preferred Outreach Channel</h3>
            {['chat', 'email', 'call'].map((ch) => {
              const count = stats.by_preferred_channel?.[ch] || 0;
              const total = Math.max(1, stats.total_tickets || 0);
              const pct = Math.round((count / total) * 100);
              return (
                <div key={ch} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold flex items-center gap-1.5">{CHANNEL_META[ch].icon} {CHANNEL_META[ch].label}</span>
                    <span className="font-bold">{count} ({pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </Card>

          <Card className="space-y-3">
            <h3 className="font-display font-bold text-sm" style={{ color: 'var(--hs-ink)' }}>Tickets by Category</h3>
            {Object.entries(stats.by_category || {}).length === 0 ? (
              <div className="text-xs" style={{ color: 'var(--hs-muted)' }}>No category data yet.</div>
            ) : (
              Object.entries(stats.by_category || {}).map(([cat, val]: any) => {
                const count = Number(val || 0);
                const pct = Math.round((count / Math.max(1, stats.total_tickets || 0)) * 100);
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold capitalize">{cat.replace('_', ' ')}</span>
                      <span className="font-bold">{count} ({pct}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </Card>
        </div>
      )}

      {/* TAB 5: PLAYBOOKS */}
      {tab === 'playbooks' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {CANNED_PLAYBOOKS.map((pb) => {
            const cm = CHANNEL_META[pb.channel];
            return (
              <Card key={pb.id} className="space-y-2.5 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm" style={{ color: 'var(--hs-ink)' }}>{pb.category}</span>
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${cm.chip}`}>
                      {cm.icon} {cm.label}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-violet-700">{pb.subject}</div>
                  <p className="text-xs whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--hs-muted)' }}>{pb.body}</p>
                </div>
                <div className="flex items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                  <Button size="sm" onClick={() => applyPlaybook(pb)}>
                    <Sparkles className="w-3.5 h-3.5 mr-1" /> Use in Ticket
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard?.writeText(pb.body);
                      toast('Template copied', 'info');
                    }}
                  >
                    <Copy className="w-3.5 h-3.5 mr-1" /> Copy
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal: Log Inbound Ticket */}
      <Modal open={showCreateTicket} onClose={() => setShowCreateTicket(false)} title="Log Inbound Employer Ticket">
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Select value={newTicket.company_id} onChange={(e) => {
              const cid = e.target.value;
              const comp = companies.find((c) => c.id === cid);
              setNewTicket((s) => ({
                ...s,
                company_id: cid,
                contact_email: comp?.email || s.contact_email,
                contact_phone: comp?.phone || s.contact_phone,
              }));
            }}>
              <option value="">Select Employer (optional)</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Select value={newTicket.preferred_channel} onChange={(e) => setNewTicket((s) => ({ ...s, preferred_channel: e.target.value }))}>
              <option value="call">Received via Phone Call</option>
              <option value="email">Received via Email</option>
              <option value="chat">Received via Chat</option>
            </Select>
            <Select value={newTicket.category} onChange={(e) => setNewTicket((s) => ({ ...s, category: e.target.value }))}>
              <option value="general">General</option>
              <option value="billing">Billing & GST</option>
              <option value="licensing">Licensing & Seats</option>
              <option value="technical">Technical</option>
              <option value="verification">Verification</option>
              <option value="complaint">Complaint</option>
            </Select>
            <Select value={newTicket.priority} onChange={(e) => setNewTicket((s) => ({ ...s, priority: e.target.value }))}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </Select>
            <Input placeholder="Contact name" value={newTicket.contact_name} onChange={(e) => setNewTicket((s) => ({ ...s, contact_name: e.target.value }))} />
            <Input placeholder="Contact phone" value={newTicket.contact_phone} onChange={(e) => setNewTicket((s) => ({ ...s, contact_phone: e.target.value }))} />
          </div>
          <Input placeholder="Contact email" value={newTicket.contact_email} onChange={(e) => setNewTicket((s) => ({ ...s, contact_email: e.target.value }))} />
          <Input placeholder="Ticket subject" value={newTicket.subject} onChange={(e) => setNewTicket((s) => ({ ...s, subject: e.target.value }))} />
          <Textarea rows={3} placeholder="Describe the employer's issue or request..." value={newTicket.description} onChange={(e) => setNewTicket((s) => ({ ...s, description: e.target.value }))} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setShowCreateTicket(false)}>Cancel</Button>
            <Button
              size="sm"
              disabled={newTicket.subject.trim().length < 3 || newTicket.description.trim().length < 5 || createTicketMut.isPending}
              onClick={() => createTicketMut.mutate(newTicket)}
            >
              Create Ticket
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal: Create Moderation Case */}
      <Modal open={showCreateMod} onClose={() => setShowCreateMod(false)} title="Create Moderation Case">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <Select value={newMod.resource_type} onChange={(e) => setNewMod((s) => ({ ...s, resource_type: e.target.value }))}>
              <option value="job">Job Posting</option>
              <option value="company">Company</option>
              <option value="review">Review</option>
              <option value="candidate">Candidate</option>
            </Select>
            <Select value={newMod.severity} onChange={(e) => setNewMod((s) => ({ ...s, severity: e.target.value }))}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </Select>
          </div>
          <Textarea rows={3} placeholder="Reason for flagging..." value={newMod.reason} onChange={(e) => setNewMod((s) => ({ ...s, reason: e.target.value }))} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowCreateMod(false)}>Cancel</Button>
            <Button size="sm" disabled={newMod.reason.trim().length < 5 || createModMut.isPending} onClick={() => createModMut.mutate(newMod)}>
              Create Case
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal: Manage Moderation Case */}
      <Modal open={Boolean(modModal)} onClose={() => setModModal(null)} title="Manage Moderation Case">
        {modModal && (
          <div className="space-y-3">
            <div className="text-xs p-3 rounded-lg bg-slate-50 dark:bg-slate-900">
              <div className="font-bold uppercase">{modModal.resource_type}</div>
              <div className="mt-1">{modModal.reason}</div>
            </div>
            <Select value={modStatus} onChange={(e) => setModStatus(e.target.value)}>
              <option value="open">Open</option>
              <option value="reviewing">Reviewing</option>
              <option value="action_taken">Action Taken</option>
              <option value="dismissed">Dismissed</option>
            </Select>
            <Textarea rows={3} placeholder="Resolution notes..." value={modResolution} onChange={(e) => setModResolution(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setModModal(null)}>Cancel</Button>
              <Button
                size="sm"
                onClick={() => updateModMut.mutate({ id: modModal.id, status: modStatus, resolution: modResolution })}
              >
                Save Decision
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
