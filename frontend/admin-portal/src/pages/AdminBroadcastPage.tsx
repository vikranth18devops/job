import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell, Building2, CheckCircle2, Eye, Globe, Mail, Megaphone, Send, Shield, Sparkles, UserCheck, Users,
} from 'lucide-react';
import { api, Badge, Button, Card, Input, Modal, PageHeader, Select, useToast } from '@hiresphere/shared-ui';

const PORTAL_META: Array<{
  id: 'all' | 'candidate' | 'employer_ats' | 'employee_hrms' | 'department_admins';
  label: string;
  desc: string;
  icon: React.ReactNode;
  accent: string;
}> = [
  { id: 'all', label: 'All Portals', desc: 'Platform-wide broadcast', icon: <Globe className="w-4 h-4" />, accent: 'indigo' },
  { id: 'candidate', label: 'Candidate Portal', desc: 'Jobseekers & applicants', icon: <Users className="w-4 h-4" />, accent: 'sky' },
  { id: 'employer_ats', label: 'Employer ATS', desc: 'Owners, Admins & HR', icon: <Building2 className="w-4 h-4" />, accent: 'amber' },
  { id: 'employee_hrms', label: 'Employee HRMS', desc: 'All onboarded employees', icon: <UserCheck className="w-4 h-4" />, accent: 'emerald' },
  { id: 'department_admins', label: 'Dept Admins', desc: 'HR, TA, BGV, Fin, IT, Fac', icon: <Shield className="w-4 h-4" />, accent: 'rose' },
];

const CATEGORY_OPTIONS = [
  { value: 'announcement', label: 'Announcement' },
  { value: 'hiring_drive', label: 'Hiring Drive' },
  { value: 'billing_reminder', label: 'Billing / Plan Reminder' },
  { value: 'payroll_alert', label: 'Payroll / Payslip Alert' },
  { value: 'feature_launch', label: 'Feature Launch' },
  { value: 'policy_update', label: 'Policy / Compliance' },
  { value: 'security_alert', label: 'Security Alert' },
  { value: 'maintenance', label: 'Scheduled Maintenance' },
  { value: 'reminder', label: 'Action Reminder' },
];

export const AdminBroadcastPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();

  const summaryQ = useQuery({
    queryKey: ['adm-broadcast-summary'],
    queryFn: () => api.get('/admin/broadcast/summary'),
  });

  const data = summaryQ.data?.data || {};
  const counts: Record<string, number> = data.counts || {};
  const companies: any[] = data.companies || [];
  const templatesMap: Record<string, any[]> = data.templates || {};
  const deptRoles: string[] = data.dept_roles || [];
  const history: any[] = data.history || [];

  const [portal, setPortal] = useState<'all' | 'candidate' | 'employer_ats' | 'employee_hrms' | 'department_admins'>('employer_ats');
  const [companyId, setCompanyId] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [category, setCategory] = useState('announcement');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [actionUrl, setActionUrl] = useState('/');
  const [sendEmail, setSendEmail] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const portalTemplates = templatesMap[portal] || [];

  const sendMut = useMutation({
    mutationFn: () =>
      api.post('/admin/broadcast/send', {
        portal,
        company_id: portal !== 'all' && portal !== 'candidate' && companyId ? companyId : undefined,
        role_filter: portal === 'department_admins' && roleFilter ? roleFilter : undefined,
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
      qc.invalidateQueries({ queryKey: ['adm-broadcast-summary'] });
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

  const canTargetCompany = portal === 'employer_ats' || portal === 'employee_hrms' || portal === 'department_admins';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Portal Notification Broadcast Hub"
        subtitle="Send targeted in-app bell & email notifications per portal, company, or department role with ready-to-use templates."
      />

      {/* Portal Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {PORTAL_META.map((pm) => {
          const active = portal === pm.id;
          return (
            <button
              key={pm.id}
              type="button"
              onClick={() => {
                setPortal(pm.id);
                if (pm.id === 'all' || pm.id === 'candidate') setCompanyId('');
                if (pm.id !== 'department_admins') setRoleFilter('');
              }}
              className={`text-left rounded-2xl border-2 p-3.5 transition space-y-1.5 ${
                active
                  ? 'border-indigo-600 bg-indigo-50/60 shadow-sm'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${active ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                  {pm.icon}
                </span>
                <span className="font-mono-num text-lg font-black text-slate-900">{counts[pm.id] ?? 0}</span>
              </div>
              <div className="font-extrabold text-xs text-slate-900">{pm.label}</div>
              <div className="text-[10.5px] text-slate-500">{pm.desc}</div>
            </button>
          );
        })}
      </div>

      {/* Main Composer + Templates & Live Preview */}
      <div className="grid lg:grid-cols-5 gap-4 items-start">
        {/* Composer */}
        <Card className="lg:col-span-3 p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="font-extrabold text-sm flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-indigo-600" /> Compose Notification
            </h3>
            <Badge tone="indigo" dot>Target: {PORTAL_META.find((p) => p.id === portal)?.label}</Badge>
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
              placeholder="/billing, /jobs, /hrms..."
              value={actionUrl}
              onChange={(e) => setActionUrl(e.target.value)}
            />
            {canTargetCompany && (
              <Select
                label="Filter by Company (Optional)"
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
                options={[
                  { value: '', label: 'All Companies' },
                  ...companies.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            )}
            {portal === 'department_admins' && (
              <Select
                label="Filter by Dept Role (Optional)"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Department Roles' },
                  ...deptRoles.map((r) => ({ value: r, label: r.replace(/_/g, ' ').toUpperCase() })),
                ]}
              />
            )}
          </div>

          <Input
            label="Notification Title *"
            placeholder="e.g. Scheduled Maintenance Window — Sunday 2 AM IST"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-700">Message Body *</label>
            <textarea
              rows={5}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-indigo-400"
              placeholder="Write a clear, concise notification message..."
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

        {/* Right Column: Templates + Live Preview */}
        <div className="lg:col-span-2 space-y-4">
          {/* Live Preview */}
          <Card className="p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-amber-600" /> Live In-App Bell Preview
              </span>
              <Badge tone="saffron">{category.replace(/_/g, ' ')}</Badge>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <strong className="text-xs font-extrabold text-slate-900">
                  {title.trim() || 'Notification title appears here'}
                </strong>
                <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0 mt-1" />
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {body.trim() || 'Your notification message preview will update live as you type or pick a template.'}
              </p>
              <div className="text-[10px] font-mono-num text-indigo-600 pt-1">
                Opens: {actionUrl || '/'} · Just now
              </div>
            </div>
          </Card>

          {/* Templates */}
          <Card className="p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" /> Recommended Templates
              </span>
              <span className="text-[10px] text-slate-400">Click to fill</span>
            </div>
            <div className="space-y-2">
              {portalTemplates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => applyTemplate(t)}
                  className="w-full text-left p-2.5 rounded-xl border border-slate-200 bg-white hover:border-indigo-400 hover:bg-indigo-50/40 transition"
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

      {/* Broadcast History */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-extrabold text-sm">Broadcast History</h3>
          <Badge tone="neutral">{history.length} sent</Badge>
        </div>
        {history.length === 0 ? (
          <div className="text-xs text-slate-400 py-8 text-center">No broadcast notifications sent yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left border-b text-[10.5px] uppercase tracking-wider text-slate-500" style={{ borderColor: 'var(--hs-border)' }}>
                  <th className="py-2 pr-3">Title &amp; Type</th>
                  <th className="py-2 px-3">Portal / Scope</th>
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
                      <Badge tone="indigo">{String(h.portal).replace(/_/g, ' ')}</Badge>
                      {h.company_name && <div className="text-[10px] text-slate-500 mt-0.5">{h.company_name}</div>}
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

      <Modal
        open={previewOpen}
        title="Preview Broadcast Before Sending"
        onClose={() => setPreviewOpen(false)}
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 gap-2">
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Target Portal</div>
              <div className="font-extrabold text-slate-900">{PORTAL_META.find((p) => p.id === portal)?.label}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Type</div>
              <div className="font-extrabold text-indigo-700 capitalize">{category.replace(/_/g, ' ')}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Company Scope</div>
              <div className="font-bold text-slate-800">
                {canTargetCompany && companyId ? (companies.find((c) => c.id === companyId)?.name || 'Selected Company') : 'All Matching Users'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Channels</div>
              <div className="flex items-center gap-1 mt-0.5">
                <Badge tone="jade">In-App Bell</Badge>
                {sendEmail && <Badge tone="saffron">Email Copy</Badge>}
              </div>
            </div>
            {portal === 'department_admins' && (
              <div className="col-span-2">
                <div className="text-[10px] font-bold uppercase text-slate-400">Role Filter</div>
                <div className="font-bold text-slate-800">{roleFilter ? roleFilter.replace(/_/g, ' ').toUpperCase() : 'All Department Admin Roles'}</div>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-amber-600" /> In-App Bell Notification Preview
            </div>
            <div className="rounded-2xl border border-indigo-200 bg-white shadow-sm p-4 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <strong className="text-sm font-black text-slate-900">{title.trim()}</strong>
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 shrink-0 mt-1" />
              </div>
              <p className="text-xs text-slate-600 whitespace-pre-wrap leading-relaxed">{body.trim()}</p>
              <div className="text-[10.5px] font-mono-num text-indigo-600 pt-1">Action URL: {actionUrl.trim() || '/'} · Just now</div>
            </div>
          </div>

          {sendEmail && (
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-indigo-600" /> Email Copy Preview
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-900">Subject: {title.trim()}</div>
                <div className="h-px bg-slate-200" />
                <p className="text-[11px] text-slate-700 whitespace-pre-wrap">{body.trim()}</p>
              </div>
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
