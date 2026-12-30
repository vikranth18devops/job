import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell, Briefcase, Building2, CheckCircle2, Eye, Mail, Megaphone, Send, Sparkles, UserCheck, Users,
} from 'lucide-react';
import { api, Badge, Button, Card, Input, Modal, PageHeader, Select, useAuth, useToast } from '@hiresphere/shared-ui';

const AUDIENCE_META: Array<{
  id: 'all_company' | 'employees' | 'recruiters' | 'department' | 'candidates';
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  { id: 'all_company', label: 'All Staff', desc: 'Entire company team', icon: <Building2 className="w-4 h-4" /> },
  { id: 'employees', label: 'Employees (HRMS)', desc: 'HRMS portal users', icon: <UserCheck className="w-4 h-4" /> },
  { id: 'recruiters', label: 'Recruiting & TA', desc: 'Recruiters & panels', icon: <Briefcase className="w-4 h-4" /> },
  { id: 'department', label: 'By Department', desc: 'Target one department', icon: <Users className="w-4 h-4" /> },
  { id: 'candidates', label: 'Applied Candidates', desc: 'Applicants to your jobs', icon: <Bell className="w-4 h-4" /> },
];

const CATEGORY_OPTIONS = [
  { value: 'announcement', label: 'Announcement' },
  { value: 'payroll_alert', label: 'Payroll / Payslip Alert' },
  { value: 'hiring_drive', label: 'Hiring / Referral Drive' },
  { value: 'reminder', label: 'Action Reminder' },
  { value: 'policy_update', label: 'Policy / Compliance' },
];

export const EmployerBroadcastPage: React.FC = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();

  const summaryQ = useQuery({
    queryKey: ['emp-broadcast-summary'],
    queryFn: () => api.get('/employers/broadcast/summary'),
  });

  const data = summaryQ.data?.data || {};
  const counts: Record<string, number> = data.counts || {};
  const departments: any[] = data.departments || [];
  const templatesMap: Record<string, any[]> = data.templates || {};
  const history: any[] = data.history || [];

  const [audience, setAudience] = useState<'all_company' | 'employees' | 'recruiters' | 'department' | 'candidates'>('all_company');
  const [departmentId, setDepartmentId] = useState('');
  const [category, setCategory] = useState('announcement');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [actionUrl, setActionUrl] = useState('/hrms');
  const [sendEmail, setSendEmail] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const templates = templatesMap[audience] || [];

  const sendMut = useMutation({
    mutationFn: () =>
      api.post('/employers/broadcast/send', {
        audience,
        department_id: audience === 'department' && departmentId ? departmentId : undefined,
        category,
        title: title.trim(),
        body: body.trim(),
        action_url: actionUrl.trim() || '/',
        send_email: sendEmail,
      }),
    onSuccess: (r: any) => {
      toast(r?.message || 'Broadcast sent!', 'success');
      setPreviewOpen(false);
      setTitle('');
      setBody('');
      qc.invalidateQueries({ queryKey: ['emp-broadcast-summary'] });
    },
    onError: (e: any) => toast(e?.message || 'Could not send broadcast', 'error'),
  });

  const applyTemplate = (t: any) => {
    setCategory(t.category || 'announcement');
    setTitle(t.title || '');
    setBody(t.body || '');
    setActionUrl(t.action_url || '/');
    toast(`Loaded template: ${t.label}`, 'info');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Broadcast Hub"
        subtitle={`Send targeted in-app & email notifications across ${user?.company?.name || 'your company'} — staff, departments, recruiters, and applicants.`}
      />

      {/* Audience Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {AUDIENCE_META.map((am) => {
          const active = audience === am.id;
          return (
            <button
              key={am.id}
              type="button"
              onClick={() => {
                setAudience(am.id);
                if (am.id !== 'department') setDepartmentId('');
              }}
              className={`text-left rounded-2xl border-2 p-3.5 transition space-y-1.5 ${
                active ? 'border-emerald-600 bg-emerald-50/60 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${active ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                  {am.icon}
                </span>
                <span className="font-mono-num text-lg font-black text-slate-900">{counts[am.id] ?? 0}</span>
              </div>
              <div className="font-extrabold text-xs text-slate-900">{am.label}</div>
              <div className="text-[10.5px] text-slate-500">{am.desc}</div>
            </button>
          );
        })}
      </div>

      {/* Composer + Preview & Templates */}
      <div className="grid lg:grid-cols-5 gap-4 items-start">
        <Card className="lg:col-span-3 p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="font-extrabold text-sm flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-emerald-600" /> Compose Company Notification
            </h3>
            <Badge tone="jade" dot>Audience: {AUDIENCE_META.find((a) => a.id === audience)?.label}</Badge>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <Select
              label="Notification Type"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={CATEGORY_OPTIONS}
            />
            <Input
              label="Click Action URL"
              placeholder="/hrms, /screening, /jobs..."
              value={actionUrl}
              onChange={(e) => setActionUrl(e.target.value)}
            />
            {audience === 'department' && (
              <div className="sm:col-span-2">
                <Select
                  label="Select Department"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  options={[
                    { value: '', label: 'All Departments' },
                    ...departments.map((d) => ({ value: d.id, label: d.name })),
                  ]}
                />
              </div>
            )}
          </div>

          <Input
            label="Notification Title *"
            placeholder="e.g. Monthly Payslips Released / Interview Panel Reminder"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-700">Message Body *</label>
            <textarea
              rows={5}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-emerald-500"
              placeholder="Write a clear message for your team or candidates..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
              <label className="inline-flex items-center gap-1.5 text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> In-App Bell (Always ON)
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} />
                <Mail className="w-3.5 h-3.5" /> Also send Email copy
              </label>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                disabled={title.trim().length < 3 || body.trim().length < 5}
                onClick={() => setPreviewOpen(true)}
              >
                <Eye className="w-3.5 h-3.5" /> Preview Before Sending
              </Button>
              <Button
                variant="saffron"
                loading={sendMut.isPending}
                disabled={title.trim().length < 3 || body.trim().length < 5}
                onClick={() => setPreviewOpen(true)}
              >
                <Send className="w-3.5 h-3.5" /> Review &amp; Send
              </Button>
            </div>
          </div>
        </Card>

        <div className="lg:col-span-2 space-y-4">
          <Card className="p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-amber-600" /> Live Bell Preview
              </span>
              <Badge tone="saffron">{category.replace(/_/g, ' ')}</Badge>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <strong className="text-xs font-extrabold text-slate-900">{title.trim() || 'Notification title appears here'}</strong>
                <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0 mt-1" />
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {body.trim() || 'Pick a template below or type your message to see a live preview.'}
              </p>
              <div className="text-[10px] font-mono-num text-emerald-700 pt-1">Opens: {actionUrl || '/'} · Just now</div>
            </div>
          </Card>

          <Card className="p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" /> Ready Templates
              </span>
              <span className="text-[10px] text-slate-400">Click to fill</span>
            </div>
            <div className="space-y-2">
              {templates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => applyTemplate(t)}
                  className="w-full text-left p-2.5 rounded-xl border border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/40 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-xs text-slate-900">{t.label}</strong>
                    <Badge tone="neutral">{t.category.replace(/_/g, ' ')}</Badge>
                  </div>
                  <div className="text-[10.5px] text-slate-500 truncate mt-0.5">{t.title}</div>
                </button>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* Sent History */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-extrabold text-sm">Company Broadcast History</h3>
          <Badge tone="neutral">{history.length} sent</Badge>
        </div>
        {history.length === 0 ? (
          <div className="text-xs text-slate-400 py-8 text-center">No company broadcasts sent yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left border-b text-[10.5px] uppercase tracking-wider text-slate-500" style={{ borderColor: 'var(--hs-border)' }}>
                  <th className="py-2 pr-3">Title</th>
                  <th className="py-2 px-3">Audience</th>
                  <th className="py-2 px-3 text-center">Recipients</th>
                  <th className="py-2 px-3">Channels</th>
                  <th className="py-2 pl-3 text-right">Sent</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                    <td className="py-2.5 pr-3">
                      <div className="font-bold text-slate-900">{h.title}</div>
                      <div className="text-[10.5px] text-slate-500 truncate max-w-xs">{h.body}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge tone="jade">{String(h.audience).replace(/_/g, ' ')}</Badge>
                      {h.department_name && <div className="text-[10px] text-slate-500 mt-0.5">{h.department_name}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono-num font-bold">{h.recipients_count}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1">
                        <Badge tone="jade">In-App</Badge>
                        {h.send_email && <Badge tone="saffron">Email</Badge>}
                      </div>
                    </td>
                    <td className="py-2.5 pl-3 text-right text-[10.5px] text-slate-500 whitespace-nowrap">
                      <div>{h.sent_by}</div>
                      <div>{new Date(h.sent_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={previewOpen} title="Preview Notification Before Sending" onClose={() => setPreviewOpen(false)}>
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 gap-2">
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Audience</div>
              <div className="font-extrabold text-slate-900">{AUDIENCE_META.find((a) => a.id === audience)?.label}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Type</div>
              <div className="font-extrabold text-emerald-700 capitalize">{category.replace(/_/g, ' ')}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Department Scope</div>
              <div className="font-bold text-slate-800">
                {audience === 'department' && departmentId ? (departments.find((d) => d.id === departmentId)?.name || 'Selected Dept') : 'All Matching'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Channels</div>
              <div className="flex items-center gap-1 mt-0.5">
                <Badge tone="jade">In-App Bell</Badge>
                {sendEmail && <Badge tone="saffron">Email Copy</Badge>}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-white shadow-sm p-4 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <strong className="text-sm font-black text-slate-900">{title.trim()}</strong>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 shrink-0 mt-1" />
            </div>
            <p className="text-xs text-slate-600 whitespace-pre-wrap leading-relaxed">{body.trim()}</p>
            <div className="text-[10.5px] font-mono-num text-emerald-700 pt-1">Action URL: {actionUrl.trim() || '/'} · Just now</div>
          </div>

          {sendEmail && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-900">Email Subject: {title.trim()}</div>
              <div className="h-px bg-slate-200" />
              <p className="text-[11px] text-slate-700 whitespace-pre-wrap">{body.trim()}</p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <Button variant="outline" onClick={() => setPreviewOpen(false)}>Back to Edit</Button>
            <Button variant="saffron" loading={sendMut.isPending} onClick={() => sendMut.mutate()}>
              <Send className="w-3.5 h-3.5" /> Confirm &amp; Send Now
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
