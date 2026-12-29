import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Eye, Mail, Megaphone, Plus, Send } from 'lucide-react';
import { api, Badge, Button, Card, Input, Modal, Select, Textarea, useAuth, useToast } from '@hiresphere/shared-ui';

const CAT_META: Record<string, { label: string; emoji: string; tone: 'saffron' | 'indigo' | 'jade' | 'neutral'; grad: string; accent: string; bg: string }> = {
  celebration: { label: 'Celebration', emoji: '🎉', tone: 'saffron', grad: 'linear-gradient(135deg,#B45309,#F59E0B)', accent: '#B45309', bg: '#FFFBEB' },
  job_update: { label: 'Job Update', emoji: '💼', tone: 'indigo', grad: 'linear-gradient(135deg,#312E81,#4F46E5)', accent: '#4338CA', bg: '#EEF2FF' },
  event: { label: 'Event', emoji: '📅', tone: 'jade', grad: 'linear-gradient(135deg,#0F766E,#0D9488)', accent: '#0F766E', bg: '#F0FDFA' },
  policy: { label: 'Policy', emoji: '📋', tone: 'neutral', grad: 'linear-gradient(135deg,#0F172A,#334155)', accent: '#0F172A', bg: '#F8FAFC' },
  general: { label: 'General', emoji: '📢', tone: 'neutral', grad: 'linear-gradient(135deg,#1E3A8A,#0284C7)', accent: '#0369A1', bg: '#F0F9FF' },
};

export const OrgUpdatesCard: React.FC<{
  companyName: string;
  announcements: any[];
  onRefresh: () => void;
}> = ({ companyName, announcements, onRefresh }) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const canPost = Boolean(
    user?.roles?.some((r: string) => ['hr_manager', 'employer_owner', 'employer_admin', 'ta_director', 'master_super_admin', 'platform_admin'].includes(r)),
  );

  const [catFilter, setCatFilter] = useState<'all' | 'celebration' | 'job_update' | 'event'>('all');
  const [composeOpen, setComposeOpen] = useState(false);
  const [previewAnn, setPreviewAnn] = useState<any | null>(null);
  const [form, setForm] = useState({
    category: 'celebration',
    title: '',
    body: '',
    event_date: '',
    pinned: false,
    send_email: true,
  });

  const postMut = useMutation({
    mutationFn: () => api.post('/employers/hrms/announcements', form),
    onSuccess: (r) => {
      toast(r.message || 'Posted & emails sent!', 'success');
      setComposeOpen(false);
      setForm({ category: 'celebration', title: '', body: '', event_date: '', pinned: false, send_email: true });
      onRefresh();
    },
    onError: (e: any) => toast(e.message || 'Could not post update', 'error'),
  });

  const visible = announcements.filter((a) => catFilter === 'all' || (a.category || 'general') === catFilter);
  const liveMeta = CAT_META[form.category] || CAT_META.general;

  return (
    <Card className="p-5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="font-extrabold text-sm inline-flex items-center gap-1.5">
          <Megaphone className="w-4 h-4 text-orange-500" /> Announcements, Celebrations &amp; Jobs
        </h3>
        <div className="flex items-center gap-2">
          <Badge tone="saffron">Live</Badge>
          {canPost && (
            <Button size="sm" variant="saffron" onClick={() => setComposeOpen(true)}>
              <Plus className="w-3.5 h-3.5" /> Post Update
            </Button>
          )}
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {([
          ['all', 'All'],
          ['celebration', '🎉 Celebrations'],
          ['job_update', '💼 Job Updates'],
          ['event', '📅 Events'],
        ] as const).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setCatFilter(k)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
              catFilter === k ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Feed */}
      <div className="space-y-2.5">
        {visible.length === 0 ? (
          <div className="text-xs py-4 text-center" style={{ color: 'var(--hs-muted)' }}>
            No updates in this category yet.
          </div>
        ) : (
          visible.map((a) => {
            const meta = CAT_META[a.category || 'general'] || CAT_META.general;
            return (
              <div
                key={a.id}
                className="p-3.5 rounded-xl border space-y-1.5 transition hover:shadow-xs"
                style={{ backgroundColor: meta.bg, borderColor: `${meta.accent}33` }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm">{meta.emoji}</span>
                    <strong className="text-xs text-slate-900 truncate">{a.title}</strong>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    {a.pinned && <Badge tone="indigo">Pinned</Badge>}
                  </div>
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">{a.body}</p>
                <div className="flex items-center justify-between gap-2 pt-1 text-[10px] text-slate-500 flex-wrap">
                  <span>{a.author} · {a.posted_at}{a.event_date ? ` · Event: ${a.event_date}` : ''}</span>
                  <div className="flex items-center gap-2">
                    {Number(a.emails_queued || 0) > 0 && (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                        <Mail className="w-3 h-3" /> Sent to {a.emails_queued}
                      </span>
                    )}
                    {a.email_preview_html && (
                      <button
                        type="button"
                        onClick={() => setPreviewAnn(a)}
                        className="inline-flex items-center gap-1 font-bold text-indigo-700 hover:underline"
                      >
                        <Eye className="w-3 h-3" /> Email Preview
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* HR Manager Post Modal with Live Styled Email Template Preview */}
      <Modal open={composeOpen} title="Post HRMS Update & Send Email Broadcast" onClose={() => setComposeOpen(false)}>
        <div className="space-y-3 text-xs">
          <div className="grid sm:grid-cols-2 gap-3">
            <Select
              label="Update Category *"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              options={[
                { value: 'celebration', label: '🎉 Celebration (Birthday / Anniversary / Award)' },
                { value: 'job_update', label: '💼 Job Opening / Referral Update' },
                { value: 'event', label: '📅 Company Event / Townhall' },
                { value: 'policy', label: '📋 HR Policy Update' },
                { value: 'general', label: '📢 General Announcement' },
              ]}
            />
            <Input
              label="Event / Celebration Date (optional)"
              type="date"
              value={form.event_date}
              onChange={(e) => setForm({ ...form, event_date: e.target.value })}
            />
          </div>
          <Input
            label="Headline / Title *"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="e.g. Happy 3rd Work Anniversary, Divya! 🎉"
          />
          <Textarea
            label="Message *"
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            placeholder="Share celebration wishes, open roles, or event details..."
          />
          <div className="flex items-center gap-5 flex-wrap pt-1">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input type="checkbox" checked={form.send_email} onChange={(e) => setForm({ ...form, send_email: e.target.checked })} />
              <span>Send styled HTML email template to all employees</span>
            </label>
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input type="checkbox" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} />
              <span>Pin to top</span>
            </label>
          </div>

          {/* Live Email Template Mini Preview */}
          <div className="rounded-xl border overflow-hidden shadow-xs" style={{ borderColor: '#E2E8F0' }}>
            <div className="px-4 py-3 text-white" style={{ background: liveMeta.grad }}>
              <div className="text-[10px] font-extrabold uppercase tracking-wider opacity-90">
                {liveMeta.emoji} {companyName} · {liveMeta.label} Email Preview
              </div>
              <div className="text-sm font-extrabold mt-0.5">{form.title || 'Your update headline appears here'}</div>
            </div>
            <div className="p-3 bg-white text-[11px] text-slate-700">
              {form.body || 'Your announcement message and call-to-action button will be styled inside this email template.'}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setComposeOpen(false)}>Cancel</Button>
            <Button
              variant="saffron"
              loading={postMut.isPending}
              disabled={form.title.trim().length < 2 || form.body.trim().length < 4}
              onClick={() => postMut.mutate()}
            >
              <Send className="w-3.5 h-3.5" /> {form.send_email ? 'Post to HRMS & Email All' : 'Post to HRMS'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Sent Email Template Preview Modal */}
      <Modal open={!!previewAnn} title={`Email Template — ${previewAnn?.title || ''}`} onClose={() => setPreviewAnn(null)}>
        {previewAnn?.email_preview_html && (
          <div
            className="rounded-xl overflow-hidden border"
            style={{ borderColor: '#E2E8F0' }}
            dangerouslySetInnerHTML={{ __html: previewAnn.email_preview_html }}
          />
        )}
      </Modal>
    </Card>
  );
};
