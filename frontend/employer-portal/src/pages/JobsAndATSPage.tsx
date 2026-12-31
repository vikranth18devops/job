import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarClock, CalendarPlus, Clock, Copy, Download, Eye, EyeOff, Flame, Globe, Hash, Link2, Mail, Pause,
  Pencil, RefreshCw, Search, Sparkles, ShieldAlert, Star, Trash2, Users,
  ArrowRight, MessageSquare, LayoutGrid, List, GripVertical, XCircle,
} from 'lucide-react';
import {
  api, API_BASE, Badge, Button, Card, EmptyState, Input, Modal, PageHeader, Select, Textarea, formatLabel, formatSalary, statusTone, useToast,
} from '@hiresphere/shared-ui';
import { SendCandidateEmailModal } from '../components/SendCandidateEmailModal';
import { CandidateDetailDrawer } from '../components/CandidateDetailDrawer';

function fmtDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
}

function fmtRelative(iso?: string | null): string {
  if (!iso) return '';
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  return `${days}d ago`;
}

function daysLeft(iso?: string | null): number | null {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000);
}

function toLocalDatetimeInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fmtUntil(iso?: string | null): string {
  if (!iso) return '';
  const diffMin = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  if (diffMin <= 0) return 'Going live now';
  if (diffMin < 60) return `in ${diffMin}m`;
  const hrs = Math.floor(diffMin / 60);
  if (hrs < 24) return `in ${hrs}h ${diffMin % 60}m`;
  const days = Math.floor(hrs / 24);
  return `in ${days}d ${hrs % 24}h`;
}

function getSchedulePresets(maxDays: number): { label: string; iso: string }[] {
  const now = new Date();
  const presets: { label: string; d: Date }[] = [];
  const plus1h = new Date(now.getTime() + 3600_000);
  presets.push({ label: '+1 Hour', d: plus1h });

  const tmrw = new Date(now);
  tmrw.setDate(tmrw.getDate() + 1);
  tmrw.setHours(9, 0, 0, 0);
  presets.push({ label: 'Tomorrow 9 AM', d: tmrw });

  const nextMon = new Date(now);
  const delta = ((8 - nextMon.getDay()) % 7) || 7;
  nextMon.setDate(nextMon.getDate() + delta);
  nextMon.setHours(9, 0, 0, 0);
  presets.push({ label: 'Next Mon 9 AM', d: nextMon });

  const plus7 = new Date(now);
  plus7.setDate(plus7.getDate() + 7);
  plus7.setHours(10, 0, 0, 0);
  presets.push({ label: '+7 Days', d: plus7 });

  const cap = now.getTime() + maxDays * 86400_000;
  return presets
    .filter((p) => p.d.getTime() <= cap && p.d.getTime() > now.getTime())
    .map((p) => ({ label: p.label, iso: toLocalDatetimeInput(p.d) }));
}

function exportJobsCsv(rows: any[]) {
  const headers = ['Ref ID', 'Title', 'Department', 'Status', 'City', 'Work Mode', 'Views', 'Applicants', 'Conv %', 'Featured', 'Urgent', 'Published At', 'Expires At'];
  const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.map(esc).join(','),
    ...rows.map((j) => {
      const conv = j.views_count > 0 ? ((j.applications_count / j.views_count) * 100).toFixed(1) : '0.0';
      return [
        j.reference_id, j.title, j.department_name || j.category_name || '',
        j.status, j.city, j.work_mode, j.views_count || 0, j.applications_count || 0,
        `${conv}%`, j.is_featured ? 'Yes' : 'No', j.is_urgent ? 'Yes' : 'No',
        j.published_at ? fmtDateTime(j.published_at) : 'Unpublished',
        j.expires_at ? fmtDateTime(j.expires_at) : '—',
      ].map(esc).join(',');
    }),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `hiresphere-job-postings-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

interface EditJobDraft {
  id: string;
  reference_id: string;
  title: string;
  department_name: string;
  category_name: string;
  city: string;
  work_mode: string;
  employment_type: string;
  min_experience: number;
  max_experience: number;
  salary_min: number;
  salary_max: number;
  currency: string;
  vacancies: number;
  skills: string;
  description: string;
  is_featured: boolean;
  is_urgent: boolean;
}

export const EmployerJobsPage: React.FC = () => {
  const qc = useQueryClient();
  const nav = useNavigate();
  const { toast } = useToast();
  const q = useQuery({ queryKey: ['emp-jobs'], queryFn: () => api.get('/jobs/employer/list') });
  const policyQ = useQuery({ queryKey: ['emp-sched-policy'], queryFn: () => api.get('/jobs/employer/schedule-policy') });
  const policy = policyQ.data?.data || {
    plan_name: 'Free Tier', max_schedule_days: 7, default_duration_days: 30,
    max_duration_days: 30, duration_options: [7, 14, 30], auto_close_enabled: false,
  };

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [viewJob, setViewJob] = useState<any>(null);
  const [editDraft, setEditDraft] = useState<EditJobDraft | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [schedTarget, setSchedTarget] = useState<any>(null);
  const [schedMode, setSchedMode] = useState<'schedule' | 'publish_now' | 'clear'>('schedule');
  const [schedDateTime, setSchedDateTime] = useState('');
  const [schedDuration, setSchedDuration] = useState(30);
  const [schedDeadline, setSchedDeadline] = useState('');

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['emp-jobs'] });
    qc.invalidateQueries({ queryKey: ['emp-dash'] });
  };

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/jobs/${id}/status`, { status }),
    onSuccess: (r, vars) => {
      toast(r.message || `Updated to ${vars.status}`, 'success');
      invalidateAll();
      if (viewJob?.id === vars.id && r?.data) setViewJob(r.data);
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const toggleFlagMut = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { is_featured?: boolean; is_urgent?: boolean } }) =>
      api.put(`/jobs/${id}`, patch),
    onSuccess: (r, vars) => {
      toast(
        vars.patch.is_featured !== undefined
          ? (vars.patch.is_featured ? 'Marked as Featured' : 'Removed Featured badge')
          : (vars.patch.is_urgent ? 'Marked as Urgent Hiring' : 'Removed Urgent badge'),
        'success'
      );
      if (viewJob?.id === vars.id && r?.data) setViewJob(r.data);
      invalidateAll();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const extendMut = useMutation({
    mutationFn: ({ id, days }: { id: string; days: number }) => api.post(`/jobs/${id}/extend`, { days }),
    onSuccess: (r, vars) => {
      toast(r.message || `Extended by ${vars.days} days`, 'success');
      if (viewJob?.id === vars.id && r?.data) setViewJob(r.data);
      invalidateAll();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const editMut = useMutation({
    mutationFn: (d: EditJobDraft) => {
      if (d.title.trim().length < 3) throw new Error('Job title must be at least 3 characters.');
      if (d.description.trim().length < 20) throw new Error('Job description must be at least 20 characters.');
      return api.put(`/jobs/${d.id}`, {
        title: d.title.trim(),
        department_name: d.department_name || null,
        category_name: d.category_name || null,
        city: d.city || 'Bengaluru',
        work_mode: d.work_mode,
        employment_type: d.employment_type,
        min_experience: Number(d.min_experience) || 0,
        max_experience: Number(d.max_experience) || 0,
        salary_min: Number(d.salary_min) || null,
        salary_max: Number(d.salary_max) || null,
        currency: d.currency || 'INR',
        vacancies: Math.max(1, Number(d.vacancies) || 1),
        skills: d.skills.split(',').map((s) => s.trim()).filter(Boolean),
        description: d.description,
        is_featured: d.is_featured,
        is_urgent: d.is_urgent,
      });
    },
    onSuccess: (r) => {
      toast(r.message || 'Job updated', 'success');
      setEditDraft(null);
      if (viewJob?.id === r?.data?.id) setViewJob(r.data);
      invalidateAll();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.del(`/jobs/${id}`),
    onSuccess: (r, id) => {
      toast(r.message || 'Job deleted', 'info');
      setDeleteTarget(null);
      if (viewJob?.id === id) setViewJob(null);
      invalidateAll();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const dupMut = useMutation({
    mutationFn: (id: string) => api.post(`/jobs/${id}/duplicate`),
    onSuccess: () => { toast('Job duplicated as draft', 'success'); invalidateAll(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const scheduleMut = useMutation({
    mutationFn: () => {
      if (!schedTarget) throw new Error('No job selected');
      return api.post(`/jobs/${schedTarget.id}/schedule`, {
        publish_mode: schedMode,
        scheduled_publish_at: schedMode === 'schedule' && schedDateTime ? new Date(schedDateTime).toISOString() : null,
        duration_days: Number(schedDuration) || policy.default_duration_days,
        deadline_at: policy.auto_close_enabled && schedDeadline ? new Date(schedDeadline).toISOString() : null,
      });
    },
    onSuccess: (r) => {
      toast(r.message || 'Schedule updated', 'success');
      if (viewJob?.id === schedTarget?.id && r?.data) setViewJob(r.data);
      setSchedTarget(null);
      invalidateAll();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const openScheduleModal = (j: any) => {
    setSchedTarget(j);
    setSchedMode(j.status === 'scheduled' ? 'schedule' : 'schedule');
    const existing = j.scheduled_publish_at ? new Date(j.scheduled_publish_at) : null;
    if (existing && existing.getTime() > Date.now()) {
      setSchedDateTime(toLocalDatetimeInput(existing));
    } else {
      const def = new Date(Date.now() + 3600_000 * 2);
      setSchedDateTime(toLocalDatetimeInput(def));
    }
    setSchedDuration(policy.default_duration_days || 30);
    setSchedDeadline(j.deadline_at ? toLocalDatetimeInput(new Date(j.deadline_at)) : '');
  };

  const copyShareLink = (j: any) => {
    const candOrigin = window.location.origin.replace(':5194', ':5193');
    const url = `${candOrigin}/jobs?highlight=${j.id}`;
    navigator.clipboard?.writeText(url).then(
      () => toast(`Share link copied for ${j.reference_id}`, 'success'),
      () => toast(url, 'info')
    );
  };

  const openEdit = (j: any) => {
    setEditDraft({
      id: j.id,
      reference_id: j.reference_id,
      title: j.title || '',
      department_name: j.department_name || '',
      category_name: j.category_name || 'Software Engineering',
      city: j.city || '',
      work_mode: j.work_mode || 'hybrid',
      employment_type: j.employment_type || 'full_time',
      min_experience: j.min_experience ?? 0,
      max_experience: j.max_experience ?? 5,
      salary_min: j.salary_min ?? 0,
      salary_max: j.salary_max ?? 0,
      currency: j.currency || 'INR',
      vacancies: j.vacancies ?? 1,
      skills: (j.skills || []).join(', '),
      description: j.description || '',
      is_featured: !!j.is_featured,
      is_urgent: !!j.is_urgent,
    });
  };

  const allJobs: any[] = q.data?.data || [];
  const counts = {
    all: allJobs.length,
    published: allJobs.filter((j) => j.status === 'published').length,
    scheduled: allJobs.filter((j) => j.status === 'scheduled').length,
    draft: allJobs.filter((j) => j.status === 'draft').length,
    paused: allJobs.filter((j) => j.status === 'paused').length,
    closed: allJobs.filter((j) => j.status === 'closed').length,
  };
  const totalViews = allJobs.reduce((s, j) => s + (j.views_count || 0), 0);
  const totalApps = allJobs.reduce((s, j) => s + (j.applications_count || 0), 0);

  const needle = search.trim().toLowerCase();
  const jobs = allJobs.filter((j) => {
    if (statusFilter !== 'all' && j.status !== statusFilter) return false;
    if (!needle) return true;
    return (
      (j.title || '').toLowerCase().includes(needle) ||
      (j.reference_id || '').toLowerCase().includes(needle) ||
      (j.city || '').toLowerCase().includes(needle)
    );
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Job Postings"
        subtitle="Manage publish timestamps, expiry validity, engagement stats, sharing, and full job lifecycle."
        actions={
          <div className="flex items-center gap-2">
            {jobs.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => { exportJobsCsv(jobs); toast('Exported Job Postings CSV', 'success'); }}>
                <Download className="w-3.5 h-3.5" /> Export CSV
              </Button>
            )}
            <Button variant="saffron" size="sm" onClick={() => nav('/jobs/new')}>+ Create Job</Button>
          </div>
        }
      />

      {/* Minimal unified KPI summary strip */}
      <div
        className="rounded-xl border overflow-hidden grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
      >
        {[
          { label: 'Total Postings', value: counts.all, color: 'var(--hs-ink)' },
          { label: 'Live Published', value: counts.published, color: 'var(--hs-jade)' },
          { label: 'Unpublished', value: counts.draft, color: 'var(--hs-muted)' },
          { label: 'Total Views', value: totalViews.toLocaleString('en-IN'), color: 'var(--hs-saffron)' },
          { label: 'Total Applicants', value: totalApps.toLocaleString('en-IN'), color: 'var(--hs-orchid)' },
        ].map((k) => (
          <div key={k.label} className="px-4 py-2.5 flex items-baseline justify-between gap-2" style={{ borderColor: 'var(--hs-border)' }}>
            <span className="text-[11px] font-medium" style={{ color: 'var(--hs-muted)' }}>{k.label}</span>
            <span className="font-mono-num text-base font-bold" style={{ color: k.color }}>{k.value}</span>
          </div>
        ))}
      </div>

      {/* Minimal filter bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 flex-wrap">
          {([
            ['all', `All (${counts.all})`],
            ['published', `Published (${counts.published})`],
            ['scheduled', `Scheduled (${counts.scheduled})`],
            ['draft', `Unpublished (${counts.draft})`],
            ['paused', `Paused (${counts.paused})`],
            ['closed', `Closed (${counts.closed})`],
          ] as [string, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className="px-2.5 py-1 rounded-full text-[11px] font-semibold border transition"
              style={
                statusFilter === key
                  ? { backgroundColor: 'var(--hs-saffron)', borderColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)' }
                  : { backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }
              }
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--hs-muted)' }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, ID, city..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border outline-none"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
          />
        </div>
      </div>

      {/* Minimal single-line ledger table with published timestamps & features */}
      {jobs.length === 0 ? (
        <EmptyState
          title={allJobs.length === 0 ? 'No jobs created yet' : 'No matching job postings'}
          description={allJobs.length === 0 ? 'Post your first role to start receiving matched applicants.' : 'Try clearing the search or status filter.'}
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[10.5px] uppercase tracking-wider border-b" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)', backgroundColor: 'var(--hs-surface-alt)' }}>
                  <th className="py-2 px-3 font-bold">Ref ID</th>
                  <th className="py-2 px-3 font-bold">Job Role</th>
                  <th className="py-2 px-3 font-bold">Published / Timeline</th>
                  <th className="py-2 px-3 font-bold hidden lg:table-cell text-center">Views · Apps · Conv</th>
                  <th className="py-2 px-3 font-bold">Status</th>
                  <th className="py-2 px-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j: any) => {
                  const isPublished = j.status === 'published';
                  const expDays = daysLeft(j.expires_at);
                  const views = j.views_count || 0;
                  const apps = j.applications_count || 0;
                  const conv = views > 0 ? ((apps / views) * 100).toFixed(1) : '0.0';
                  return (
                    <tr
                      key={j.id}
                      className="border-b last:border-b-0 text-xs transition hover:bg-black/[0.02]"
                      style={{ borderColor: 'var(--hs-border)' }}
                    >
                      <td className="py-2.5 px-3 whitespace-nowrap align-middle">
                        <span className="font-mono-num text-[11px] font-bold" style={{ color: 'var(--hs-saffron)' }}>
                          {j.reference_id}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 min-w-[180px] max-w-[260px] align-middle">
                        <button
                          type="button"
                          onClick={() => setViewJob(j)}
                          className="font-bold text-left hover:underline truncate block w-full"
                          style={{ color: 'var(--hs-ink)' }}
                        >
                          {j.title}
                        </button>
                        <div className="flex items-center gap-1.5 text-[10.5px] truncate" style={{ color: 'var(--hs-muted)' }}>
                          <span>{j.city} · <span className="capitalize">{j.work_mode}</span></span>
                          <span>· {formatSalary(j.salary_min, j.salary_max, j.currency)}</span>
                          {j.is_featured && <span className="font-bold" style={{ color: 'var(--hs-saffron)' }}>· ★ Featured</span>}
                          {j.is_urgent && <span className="font-bold text-rose-500">· Urgent</span>}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap align-middle">
                        {j.status === 'scheduled' && j.scheduled_publish_at ? (
                          <div className="space-y-0.5">
                            <div className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold" style={{ color: 'var(--hs-orchid)' }}>
                              <CalendarClock className="w-3 h-3 shrink-0" />
                              {fmtDateTime(j.scheduled_publish_at)}
                            </div>
                            <div className="text-[10px] font-semibold" style={{ color: 'var(--hs-orchid)' }}>
                              Goes live {fmtUntil(j.scheduled_publish_at)}
                            </div>
                          </div>
                        ) : j.published_at ? (
                          <div className="space-y-0.5">
                            <div className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold" style={{ color: 'var(--hs-ink)' }}>
                              <Clock className="w-3 h-3 shrink-0" style={{ color: 'var(--hs-jade)' }} />
                              {fmtDateTime(j.published_at)}
                            </div>
                            <div className="text-[10px] flex items-center gap-1.5" style={{ color: 'var(--hs-muted)' }}>
                              <span>{fmtRelative(j.published_at)}</span>
                              {expDays !== null && (
                                <span className={expDays <= 7 ? 'font-bold text-amber-600' : ''}>
                                  · {expDays > 0 ? `${expDays}d left` : 'Expired'}
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <div className="text-[11px] font-medium" style={{ color: 'var(--hs-muted)' }}>Not published yet</div>
                            <div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>
                              Created {fmtDateTime(j.created_at)}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap hidden lg:table-cell text-center align-middle">
                        <div className="inline-flex items-center gap-2.5 font-mono-num text-[11px]">
                          <span title="Job views" style={{ color: 'var(--hs-muted)' }}>{views}</span>
                          <span style={{ color: 'var(--hs-border)' }}>/</span>
                          <button
                            type="button"
                            onClick={() => nav('/applications')}
                            className="font-bold hover:underline"
                            style={{ color: 'var(--hs-ink)' }}
                            title="Open applicants"
                          >
                            {apps}
                          </button>
                          <span style={{ color: 'var(--hs-border)' }}>/</span>
                          <span className="font-semibold" style={{ color: Number(conv) > 0 ? 'var(--hs-jade)' : 'var(--hs-muted)' }}>
                            {conv}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap align-middle">
                        <Badge tone={statusTone(j.status)} dot>
                          {j.status === 'draft' ? 'Unpublished' : formatLabel(j.status)}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap align-middle">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => statusMut.mutate({ id: j.id, status: isPublished ? 'draft' : 'published' })}
                            disabled={statusMut.isPending}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold transition hover:opacity-85"
                            style={
                              isPublished
                                ? { borderColor: 'var(--hs-border)', color: 'var(--hs-muted)', backgroundColor: 'var(--hs-surface-solid)' }
                                : { borderColor: 'var(--hs-jade)', color: 'var(--hs-jade)', backgroundColor: 'var(--hs-jade-soft)' }
                            }
                            title={isPublished ? 'Unpublish (move to Draft)' : 'Publish job live'}
                          >
                            {isPublished ? <EyeOff className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                            <span className="hidden xl:inline">{isPublished ? 'Unpublish' : 'Publish'}</span>
                          </button>
                          {isPublished && (
                            <>
                              <button
                                type="button"
                                onClick={() => copyShareLink(j)}
                                className="w-7 h-7 rounded-md border flex items-center justify-center hover:opacity-80"
                                style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                                title="Copy public share link"
                              >
                                <Link2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => extendMut.mutate({ id: j.id, days: 30 })}
                                className="w-7 h-7 rounded-md border flex items-center justify-center hover:opacity-80"
                                style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-jade)' }}
                                title="Extend validity +30 days"
                              >
                                <CalendarPlus className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleFlagMut.mutate({ id: j.id, patch: { is_featured: !j.is_featured } })}
                            className="w-7 h-7 rounded-md border flex items-center justify-center hover:opacity-80"
                            style={{ borderColor: 'var(--hs-border)', color: j.is_featured ? 'var(--hs-saffron)' : 'var(--hs-muted)' }}
                            title={j.is_featured ? 'Remove Featured' : 'Mark as Featured'}
                          >
                            <Star className={`w-3.5 h-3.5 ${j.is_featured ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openScheduleModal(j)}
                            className="w-7 h-7 rounded-md border flex items-center justify-center hover:opacity-80"
                            style={{ borderColor: j.status === 'scheduled' ? 'var(--hs-orchid)' : 'var(--hs-border)', color: 'var(--hs-orchid)' }}
                            title={`Schedule timing (${policy.plan_name}: up to ${policy.max_schedule_days}d ahead)`}
                          >
                            <CalendarClock className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewJob(j)}
                            className="w-7 h-7 rounded-md border flex items-center justify-center hover:opacity-80"
                            style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                            title="View full details & timeline"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(j)}
                            className="w-7 h-7 rounded-md border flex items-center justify-center hover:opacity-80"
                            style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-saffron)' }}
                            title="Edit job"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => dupMut.mutate(j.id)}
                            className="w-7 h-7 rounded-md border flex items-center justify-center hover:opacity-80"
                            style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
                            title="Duplicate as draft"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(j)}
                            className="w-7 h-7 rounded-md border flex items-center justify-center hover:opacity-80 text-rose-500"
                            style={{ borderColor: 'var(--hs-border)' }}
                            title="Delete job"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Rich View Job Modal with Exact Lifecycle Timeline & Features */}
      <Modal open={!!viewJob} onClose={() => setViewJob(null)} title={viewJob ? `${viewJob.reference_id} · ${viewJob.title}` : 'Job Details'}>
        {viewJob && (() => {
          const vViews = viewJob.views_count || 0;
          const vApps = viewJob.applications_count || 0;
          const vConv = vViews > 0 ? ((vApps / vViews) * 100).toFixed(1) : '0.0';
          const vDays = daysLeft(viewJob.expires_at);
          return (
            <div className="space-y-4 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge tone={statusTone(viewJob.status)} dot>{viewJob.status === 'draft' ? 'Unpublished' : formatLabel(viewJob.status)}</Badge>
                <Badge tone="neutral">{viewJob.city} · {viewJob.work_mode}</Badge>
                <Badge tone="neutral">{formatLabel(viewJob.employment_type)}</Badge>
                <Badge tone="neutral">{viewJob.min_experience}–{viewJob.max_experience} yrs</Badge>
                <Badge tone="jade">{formatSalary(viewJob.salary_min, viewJob.salary_max, viewJob.currency)}</Badge>
                {viewJob.is_featured && <Badge tone="saffron">Featured</Badge>}
                {viewJob.is_urgent && <Badge tone="rose">Urgent</Badge>}
              </div>

              {/* Performance Strip */}
              <div className="grid grid-cols-4 gap-2 p-2.5 rounded-xl border" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                <div><div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>Views</div><div className="font-bold font-mono-num text-sm">{vViews}</div></div>
                <div><div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>Applicants</div><div className="font-bold font-mono-num text-sm">{vApps}</div></div>
                <div><div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>Conversion</div><div className="font-bold font-mono-num text-sm" style={{ color: 'var(--hs-jade)' }}>{vConv}%</div></div>
                <div><div className="text-[10px]" style={{ color: 'var(--hs-muted)' }}>Validity</div><div className="font-bold font-mono-num text-sm">{vDays !== null ? (vDays > 0 ? `${vDays}d left` : 'Expired') : '—'}</div></div>
              </div>

              {/* Exact Date & Time Lifecycle Timeline */}
              <div className="p-3 rounded-xl border space-y-2" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="font-bold flex items-center gap-1.5" style={{ color: 'var(--hs-ink)' }}>
                  <Clock className="w-3.5 h-3.5" style={{ color: 'var(--hs-saffron)' }} /> Publishing Timeline (Date &amp; Time)
                </div>
                <div className="grid sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="flex justify-between gap-2 px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                    <span style={{ color: 'var(--hs-muted)' }}>Published</span>
                    <span className="font-mono-num font-semibold">{viewJob.published_at ? fmtDateTime(viewJob.published_at) : 'Not published'}</span>
                  </div>
                  <div className="flex justify-between gap-2 px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                    <span style={{ color: 'var(--hs-muted)' }}>Expires</span>
                    <span className="font-mono-num font-semibold">{viewJob.expires_at ? fmtDateTime(viewJob.expires_at) : '—'}</span>
                  </div>
                  <div className="flex justify-between gap-2 px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                    <span style={{ color: 'var(--hs-muted)' }}>Created</span>
                    <span className="font-mono-num font-semibold">{fmtDateTime(viewJob.created_at)}</span>
                  </div>
                  <div className="flex justify-between gap-2 px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                    <span style={{ color: 'var(--hs-muted)' }}>Last Updated</span>
                    <span className="font-mono-num font-semibold">{fmtDateTime(viewJob.updated_at)}</span>
                  </div>
                </div>
              </div>

              {/* Quick Feature Controls */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <Button size="sm" variant="outline" onClick={() => copyShareLink(viewJob)}>
                  <Link2 className="w-3.5 h-3.5" /> Copy Share Link
                </Button>
                <Button size="sm" variant="outline" onClick={() => openScheduleModal(viewJob)}>
                  <CalendarClock className="w-3.5 h-3.5" /> Schedule Timing
                </Button>
                <Button size="sm" variant="outline" onClick={() => extendMut.mutate({ id: viewJob.id, days: 30 })}>
                  <CalendarPlus className="w-3.5 h-3.5" /> Extend +30d
                </Button>
                <Button size="sm" variant="outline" onClick={() => toggleFlagMut.mutate({ id: viewJob.id, patch: { is_featured: !viewJob.is_featured } })}>
                  <Star className={`w-3.5 h-3.5 ${viewJob.is_featured ? 'fill-current' : ''}`} /> {viewJob.is_featured ? 'Unfeature' : 'Feature'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => toggleFlagMut.mutate({ id: viewJob.id, patch: { is_urgent: !viewJob.is_urgent } })}>
                  <Flame className="w-3.5 h-3.5" /> {viewJob.is_urgent ? 'Clear Urgent' : 'Mark Urgent'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => { setViewJob(null); nav('/applications'); }}>
                  <Users className="w-3.5 h-3.5" /> Applicants ({vApps})
                </Button>
              </div>

              <div>
                <div className="font-bold mb-1">Job Description</div>
                <div className="p-3 rounded-xl border whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}>
                  {viewJob.description}
                </div>
              </div>

              {(viewJob.skills || []).length > 0 && (
                <div>
                  <div className="font-bold mb-1.5">Skills</div>
                  <div className="flex flex-wrap gap-1.5">
                    {viewJob.skills.map((sk: string) => <Badge key={sk} tone="indigo">{sk}</Badge>)}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 flex-wrap pt-3 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="danger" onClick={() => { setDeleteTarget(viewJob); setViewJob(null); }}>
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </Button>
                  {viewJob.status === 'published' && (
                    <Button size="sm" variant="outline" onClick={() => statusMut.mutate({ id: viewJob.id, status: 'paused' })}>
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </Button>
                  )}
                  {viewJob.status !== 'closed' && (
                    <Button size="sm" variant="outline" onClick={() => statusMut.mutate({ id: viewJob.id, status: 'closed' })}>
                      <XCircle className="w-3.5 h-3.5" /> Close
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant={viewJob.status === 'published' ? 'outline' : 'jade'}
                    onClick={() => statusMut.mutate({ id: viewJob.id, status: viewJob.status === 'published' ? 'draft' : 'published' })}
                  >
                    {viewJob.status === 'published' ? <><EyeOff className="w-3.5 h-3.5" /> Unpublish</> : <><Globe className="w-3.5 h-3.5" /> Publish</>}
                  </Button>
                  <Button size="sm" variant="saffron" onClick={() => { openEdit(viewJob); setViewJob(null); }}>
                    <Pencil className="w-3.5 h-3.5" /> Edit Job
                  </Button>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Edit Job Modal */}
      <Modal open={!!editDraft} onClose={() => setEditDraft(null)} title={editDraft ? `Edit Job · ${editDraft.reference_id}` : 'Edit Job'}>
        {editDraft && (
          <div className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Input label="Job Title *" value={editDraft.title} onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })} />
              <Input label="Department" value={editDraft.department_name} onChange={(e) => setEditDraft({ ...editDraft, department_name: e.target.value })} />
              <Input label="City" value={editDraft.city} onChange={(e) => setEditDraft({ ...editDraft, city: e.target.value })} />
              <Select label="Work Mode" value={editDraft.work_mode} onChange={(e) => setEditDraft({ ...editDraft, work_mode: e.target.value })} options={[
                { value: 'hybrid', label: 'Hybrid' }, { value: 'remote', label: 'Remote' }, { value: 'office', label: 'On-Site' },
              ]} />
              <Select label="Employment Type" value={editDraft.employment_type} onChange={(e) => setEditDraft({ ...editDraft, employment_type: e.target.value })} options={[
                { value: 'full_time', label: 'Full Time' }, { value: 'contract', label: 'Contract' },
                { value: 'internship', label: 'Internship' }, { value: 'freelance', label: 'Freelance' },
              ]} />
              <Input label="Vacancies" type="number" value={editDraft.vacancies} onChange={(e) => setEditDraft({ ...editDraft, vacancies: Number(e.target.value) })} />
              <Input label="Min Exp (yrs)" type="number" value={editDraft.min_experience} onChange={(e) => setEditDraft({ ...editDraft, min_experience: Number(e.target.value) })} />
              <Input label="Max Exp (yrs)" type="number" value={editDraft.max_experience} onChange={(e) => setEditDraft({ ...editDraft, max_experience: Number(e.target.value) })} />
              <Input label="Salary Min" type="number" value={editDraft.salary_min} onChange={(e) => setEditDraft({ ...editDraft, salary_min: Number(e.target.value) })} />
              <Input label="Salary Max" type="number" value={editDraft.salary_max} onChange={(e) => setEditDraft({ ...editDraft, salary_max: Number(e.target.value) })} />
            </div>
            <Input label="Skills (comma separated)" value={editDraft.skills} onChange={(e) => setEditDraft({ ...editDraft, skills: e.target.value })} />
            <Textarea label="Job Description *" rows={5} value={editDraft.description} onChange={(e) => setEditDraft({ ...editDraft, description: e.target.value })} />
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-2"><input type="checkbox" checked={editDraft.is_featured} onChange={(e) => setEditDraft({ ...editDraft, is_featured: e.target.checked })} /> Featured</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={editDraft.is_urgent} onChange={(e) => setEditDraft({ ...editDraft, is_urgent: e.target.checked })} /> Urgent hiring</label>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
              <Button size="sm" variant="outline" onClick={() => setEditDraft(null)}>Cancel</Button>
              <Button size="sm" variant="saffron" loading={editMut.isPending} onClick={() => editMut.mutate(editDraft)}>Save Changes</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Delete Job Posting">
        {deleteTarget && (
          <div className="space-y-4 text-xs">
            <p style={{ color: 'var(--hs-ink)' }}>
              Are you sure you want to delete <strong>{deleteTarget.reference_id} · {deleteTarget.title}</strong>? It will be removed from your postings list and the candidate marketplace.
            </p>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
              <Button size="sm" variant="danger" loading={deleteMut.isPending} onClick={() => deleteMut.mutate(deleteTarget.id)}>
                <Trash2 className="w-3.5 h-3.5" /> Confirm Delete
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Plan-Aware Schedule Job Posting Modal */}
      <Modal open={!!schedTarget} onClose={() => setSchedTarget(null)} title={schedTarget ? `Schedule Posting · ${schedTarget.reference_id}` : 'Schedule Posting'}>
        {schedTarget && (() => {
          const maxDt = new Date(Date.now() + policy.max_schedule_days * 86400_000);
          const presets = getSchedulePresets(policy.max_schedule_days);
          const calcExpiry = schedDateTime && !Number.isNaN(new Date(schedDateTime).getTime())
            ? new Date(new Date(schedDateTime).getTime() + schedDuration * 86400_000)
            : null;
          return (
            <div className="space-y-4 text-xs">
              <div
                className="p-3 rounded-xl border flex items-center justify-between gap-2 flex-wrap"
                style={{ backgroundColor: 'var(--hs-orchid-soft)', borderColor: 'var(--hs-border)' }}
              >
                <div>
                  <div className="font-bold" style={{ color: 'var(--hs-ink)' }}>
                    Active Plan: {policy.plan_name}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
                    Schedule up to <strong>{policy.max_schedule_days} days</strong> ahead · Live duration up to <strong>{policy.max_duration_days} days</strong>
                    {policy.auto_close_enabled ? ' · Auto-close deadline enabled' : ' · Upgrade for auto-close deadline'}
                  </div>
                </div>
                <Badge tone="orchid">{policy.plan_code.toUpperCase()}</Badge>
              </div>

              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                {([
                  ['schedule', 'Schedule Go-Live'],
                  ['publish_now', 'Publish Now'],
                  ['clear', 'Cancel / Draft'],
                ] as ['schedule' | 'publish_now' | 'clear', string][]).map(([m, lbl]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSchedMode(m)}
                    className="py-1.5 rounded-lg text-[11px] font-bold transition"
                    style={
                      schedMode === m
                        ? { backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)' }
                        : { color: 'var(--hs-muted)' }
                    }
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {schedMode === 'schedule' && (
                <div className="space-y-3">
                  <div>
                    <div className="text-[10.5px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--hs-muted)' }}>
                      Quick Presets (Within Plan)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {presets.map((pr) => (
                        <button
                          key={pr.label}
                          type="button"
                          onClick={() => setSchedDateTime(pr.iso)}
                          className="px-2.5 py-1 rounded-full border text-[11px] font-semibold transition hover:border-[var(--hs-saffron)]"
                          style={
                            schedDateTime === pr.iso
                              ? { backgroundColor: 'var(--hs-saffron-soft)', borderColor: 'var(--hs-saffron)', color: 'var(--hs-saffron)' }
                              : { borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }
                          }
                        >
                          {pr.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold block">Go-Live Date &amp; Time *</label>
                      <input
                        type="datetime-local"
                        value={schedDateTime}
                        min={toLocalDatetimeInput(new Date())}
                        max={toLocalDatetimeInput(maxDt)}
                        onChange={(e) => setSchedDateTime(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-xl border outline-none"
                        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                      />
                    </div>
                    <Select
                      label="Active Duration (Plan Options)"
                      value={String(schedDuration)}
                      onChange={(e) => setSchedDuration(Number(e.target.value))}
                      options={(policy.duration_options || [7, 14, 30]).map((d: number) => ({ value: String(d), label: `${d} days live` }))}
                    />
                  </div>

                  {policy.auto_close_enabled && (
                    <div className="space-y-1">
                      <label className="text-xs font-semibold block">Application Deadline (optional)</label>
                      <input
                        type="datetime-local"
                        value={schedDeadline}
                        min={schedDateTime || toLocalDatetimeInput(new Date())}
                        onChange={(e) => setSchedDeadline(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-xl border outline-none"
                        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                      />
                    </div>
                  )}

                  {calcExpiry && (
                    <div className="p-2.5 rounded-xl border flex items-center justify-between text-[11px]" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                      <span style={{ color: 'var(--hs-muted)' }}>Window Preview</span>
                      <span className="font-mono-num font-bold" style={{ color: 'var(--hs-ink)' }}>
                        {fmtDateTime(new Date(schedDateTime).toISOString())} → {fmtDateTime(calcExpiry.toISOString())}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {schedMode === 'publish_now' && (
                <Select
                  label="Active Duration (Plan Options)"
                  value={String(schedDuration)}
                  onChange={(e) => setSchedDuration(Number(e.target.value))}
                  options={(policy.duration_options || [7, 14, 30]).map((d: number) => ({ value: String(d), label: `${d} days live` }))}
                />
              )}

              {schedMode === 'clear' && (
                <p style={{ color: 'var(--hs-muted)' }}>
                  Cancelling the schedule moves <strong>{schedTarget.title}</strong> back to <strong>Unpublished Draft</strong>.
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <Button size="sm" variant="outline" onClick={() => setSchedTarget(null)}>Cancel</Button>
                <Button size="sm" variant="saffron" loading={scheduleMut.isPending} onClick={() => scheduleMut.mutate()}>
                  {schedMode === 'schedule' ? 'Save Schedule' : schedMode === 'publish_now' ? 'Publish Live Now' : 'Move to Draft'}
                </Button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};

export const CreateJobPage: React.FC = () => {
  const nav = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();
  const refQ = useQuery({
    queryKey: ['emp-next-ref-id'],
    queryFn: () => api.get('/jobs/employer/next-reference-id'),
  });
  const policyQ = useQuery({
    queryKey: ['emp-sched-policy'],
    queryFn: () => api.get('/jobs/employer/schedule-policy'),
  });
  const policy = policyQ.data?.data || {
    plan_name: 'Free Tier', plan_code: 'free', max_schedule_days: 7,
    default_duration_days: 30, max_duration_days: 30, duration_options: [7, 14, 30], auto_close_enabled: false,
  };
  const nextRef = refQ.data?.data;

  const [form, setForm] = useState({
    title: '', department_name: 'Engineering', category_name: 'Software Engineering',
    city: 'Bengaluru', work_mode: 'hybrid', employment_type: 'full_time',
    vacancies: 1, job_level: 'Mid-Level', requisition_status: 'Approved',
    job_summary: '', responsibilities_text: '',
    min_experience: 2, max_experience: 6, salary_min: 1800000, salary_max: 3200000,
    currency: 'INR', skills: 'Python, FastAPI, React, PostgreSQL',
    preferred_skills: '', certifications: '',
    description: '',
    is_featured: false, is_urgent: false, publish_now: true, question: 'What is your current notice period?',
  });
  const [timingMode, setTimingMode] = useState<'now' | 'schedule' | 'draft'>('now');
  const [schedAt, setSchedAt] = useState(() => toLocalDatetimeInput(new Date(Date.now() + 3600_000 * 2)));
  const [durationDays, setDurationDays] = useState<number>(30);
  const [deadlineAt, setDeadlineAt] = useState('');
  const [aiNote, setAiNote] = useState<string>('');
  const [safety, setSafety] = useState<any>(null);

  const bpQ = useQuery({
    queryKey: ['emp-org-blueprint'],
    queryFn: () => api.get('/employers/org-blueprint'),
  });
  const bpDepts: any[] = (bpQ.data?.data?.departments || []).filter((d: any) => d.enabled);
  const selectedBpDept = bpDepts.find(
    (d: any) => d.name.toLowerCase() === (form.department_name || '').trim().toLowerCase()
  );
  const bpRoles: any[] = selectedBpDept
    ? (selectedBpDept.roles || []).filter((r: any) => r.enabled)
    : bpDepts.flatMap((d: any) => (d.roles || []).filter((r: any) => r.enabled));

  const genJD = async () => {
    if (!form.title.trim()) return toast('Enter a job title first', 'info');
    const r = await api.post('/ai/generate-jd', {
      title: form.title,
      skills: form.skills.split(',').map((s) => s.trim()).filter(Boolean),
      city: form.city, work_mode: form.work_mode, min_exp: form.min_experience, max_exp: form.max_experience,
    });
    setForm((p) => ({ ...p, description: r.data.description }));
    setAiNote(`Generated via ${r.data.mode} (${r.data.model_name}) · Quality score ${r.data.quality_score}/100`);
    toast('Job description generated!', 'success');
  };

  const checkSafety = async () => {
    const r = await api.post('/ai/check-job-safety', { title: form.title, description: form.description });
    setSafety(r.data);
  };

  const createMut = useMutation({
    mutationFn: () => {
      if (form.title.trim().length < 3) throw new Error('Enter a job title (minimum 3 characters).');
      if (form.job_summary.trim().length < 15) throw new Error('Job Summary is mandatory (minimum 15 characters).');
      const responsibilities = form.responsibilities_text.split('\n').map((s) => s.trim()).filter(Boolean);
      if (responsibilities.length === 0) throw new Error('Roles & Responsibilities is mandatory (add at least one item).');
      const reqSkills = form.skills.split(',').map((s) => s.trim()).filter(Boolean);
      if (reqSkills.length === 0) throw new Error('Required Skills is mandatory.');
      const prefSkills = form.preferred_skills.split(',').map((s) => s.trim()).filter(Boolean);
      if (prefSkills.length === 0) throw new Error('Preferred Skills is mandatory.');
      const certs = form.certifications.split(',').map((s) => s.trim()).filter(Boolean);
      if (certs.length === 0) throw new Error('Certifications is mandatory.');
      const finalDesc = form.description.trim().length >= 20
        ? form.description
        : `${form.job_summary.trim()}\n\nRoles & Responsibilities:\n${responsibilities.map((r) => `• ${r}`).join('\n')}`;
      return api.post('/jobs', {
        ...form,
        description: finalDesc,
        responsibilities,
        vacancies: Math.max(1, Number(form.vacancies) || 1),
        publish_now: timingMode === 'now',
        scheduled_publish_at: timingMode === 'schedule' && schedAt ? new Date(schedAt).toISOString() : null,
        duration_days: Number(durationDays) || policy.default_duration_days,
        deadline_at: policy.auto_close_enabled && deadlineAt ? new Date(deadlineAt).toISOString() : null,
        skills: reqSkills,
        preferred_skills: prefSkills,
        certifications: certs,
        benefits: ['Health Cover', 'Hybrid Flexibility', 'Learning Budget'],
        questions: form.question ? [{ question_text: form.question, question_type: 'text', is_required: true }] : [],
      });
    },
    onSuccess: (r) => {
      toast(r.message || `Job posted with ID ${r.data?.reference_id}`, 'success');
      qc.invalidateQueries({ queryKey: ['emp-next-ref-id'] });
      qc.invalidateQueries({ queryKey: ['emp-jobs'] });
      qc.invalidateQueries({ queryKey: ['emp-dash'] });
      nav('/jobs');
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  return (
    <div className="space-y-5 w-full">
      <PageHeader
        eyebrow="Requisition Studio"
        title="Create Job Posting"
        subtitle="Each posted job automatically receives a unique sequential Reference Job ID using your company code prefix."
        actions={<Button variant="outline" onClick={genJD}><Sparkles className="w-4 h-4" style={{ color: 'var(--hs-orchid)' }} /> Generate JD</Button>}
      />

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-5">
      {/* Auto-Generated Company Code & Reference Job ID Banner */}
      <Card
        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-4"
        style={{ borderLeftColor: 'var(--hs-saffron)', backgroundColor: 'var(--hs-surface-alt)' }}
      >
        <div className="flex items-center gap-3.5">
          <span
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--hs-saffron-soft)', color: 'var(--hs-saffron)' }}
          >
            <Hash className="w-5 h-5" />
          </span>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
                Auto-Generated Reference Job ID
              </span>
              {nextRef?.company_code && (
                <Badge tone="indigo">Company Code: {nextRef.company_code}</Badge>
              )}
            </div>
            <div className="text-xl font-extrabold font-mono-num tracking-wide mt-0.5" style={{ color: 'var(--hs-ink)' }}>
              {refQ.isLoading ? 'Generating…' : nextRef?.next_reference_id || 'AUTO-ASSIGNED'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] hidden md:inline" style={{ color: 'var(--hs-muted)' }}>
            Assigned automatically on submit
          </span>
          <Button size="sm" variant="outline" onClick={() => refQ.refetch()}>
            <RefreshCw className={`w-3.5 h-3.5 ${refQ.isFetching ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </div>
      </Card>

      <div className="space-y-4">
        {/* Section 01: Role Identity & Requisition */}
        <div className="rounded-2xl border-2 border-blue-200 border-l-4 border-l-blue-600 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-blue-100">
            <div className="text-xs font-extrabold uppercase tracking-wider text-blue-700">
              01 · Role Identity & Requisition
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">Required</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Input label="Reference Job ID (Auto-generated)" value={nextRef?.next_reference_id || 'Generating…'} readOnly />
            {bpDepts.length > 0 ? (
              <Select
                label="Department (from Org Flow)"
                value={form.department_name}
                onChange={(e) => {
                  const nextDept = e.target.value;
                  setForm({ ...form, department_name: nextDept });
                }}
                options={[
                  { value: '', label: 'Select department...' },
                  ...bpDepts.map((d: any) => ({ value: d.name, label: `${d.code} · ${d.name}` })),
                ]}
              />
            ) : (
              <Input label="Department" value={form.department_name} onChange={(e) => setForm({ ...form, department_name: e.target.value })} />
            )}
            <div className="space-y-1">
              <label className="text-xs font-semibold block" style={{ color: 'var(--hs-ink)' }}>Job Title / Role (from Org Flow) *</label>
              <input
                list="org-blueprint-roles-list"
                placeholder="Select or type role (e.g. Senior Software Engineer)"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
                className="w-full px-3 py-2 text-xs rounded-xl border outline-none bg-white"
                style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              />
              <datalist id="org-blueprint-roles-list">
                {bpRoles.map((r: any) => (
                  <option key={r.id} value={r.name} />
                ))}
              </datalist>
            </div>
            <Input label="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            <Select label="Work Mode" value={form.work_mode} onChange={(e) => setForm({ ...form, work_mode: e.target.value })} options={[
              { value: 'hybrid', label: 'Hybrid' }, { value: 'remote', label: 'Remote' }, { value: 'office', label: 'On-Site' },
            ]} />
            <Select label="Employment Type" value={form.employment_type} onChange={(e) => setForm({ ...form, employment_type: e.target.value })} options={[
              { value: 'full_time', label: 'Full Time' },
              { value: 'part_time', label: 'Part Time' },
              { value: 'contract', label: 'Contract' },
              { value: 'internship', label: 'Internship' },
              { value: 'freelance', label: 'Freelance' },
              { value: 'temporary', label: 'Temporary' },
              { value: 'apprenticeship', label: 'Apprenticeship' },
            ]} />
            <Input
              label="No. of Openings *"
              type="number"
              min={1}
              value={form.vacancies}
              onChange={(e) => setForm({ ...form, vacancies: Math.max(1, Number(e.target.value) || 1) })}
            />
            <Select label="Job Level *" value={form.job_level} onChange={(e) => setForm({ ...form, job_level: e.target.value })} options={[
              { value: 'Entry Level', label: 'Entry Level (0–1 yrs)' },
              { value: 'Junior', label: 'Junior (1–3 yrs)' },
              { value: 'Mid-Level', label: 'Mid-Level (3–5 yrs)' },
              { value: 'Senior', label: 'Senior (5–8 yrs)' },
              { value: 'Lead / Principal', label: 'Lead / Principal (8–12 yrs)' },
              { value: 'Manager / Sr Manager', label: 'Manager / Sr Manager' },
              { value: 'Director / VP', label: 'Director / VP' },
              { value: 'Executive / C-Suite', label: 'Executive / C-Suite' },
            ]} />
            <Select label="Requisition Status *" value={form.requisition_status} onChange={(e) => setForm({ ...form, requisition_status: e.target.value })} options={[
              { value: 'Approved', label: 'Approved' },
              { value: 'Pending Approval', label: 'Pending Approval' },
              { value: 'New Headcount', label: 'New Headcount' },
              { value: 'Replacement', label: 'Replacement / Backfill' },
              { value: 'Urgent Backfill', label: 'Urgent Backfill' },
              { value: 'On Hold', label: 'On Hold' },
            ]} />
            <Select label="Category" value={form.category_name} onChange={(e) => setForm({ ...form, category_name: e.target.value })} options={[
              { value: 'Software Engineering', label: 'Software Engineering' }, { value: 'Data & AI', label: 'Data & AI' },
              { value: 'Product & Design', label: 'Product & Design' }, { value: 'Cloud & DevSecOps', label: 'Cloud & DevSecOps' },
              { value: 'People & HR', label: 'People & HR' },
            ]} />
          </div>
        </div>

        {/* Section 02: Experience & Compensation */}
        <div className="rounded-2xl border-2 border-emerald-200 border-l-4 border-l-emerald-600 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-emerald-100">
            <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
              02 · Experience & Compensation
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">CTC & Band</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Input label="Min Experience (yrs)" type="number" value={form.min_experience} onChange={(e) => setForm({ ...form, min_experience: Number(e.target.value) })} />
            <Input label="Max Experience (yrs)" type="number" value={form.max_experience} onChange={(e) => setForm({ ...form, max_experience: Number(e.target.value) })} />
            <Input label="Salary Min" type="number" value={form.salary_min} onChange={(e) => setForm({ ...form, salary_min: Number(e.target.value) })} />
            <Input label="Salary Max" type="number" value={form.salary_max} onChange={(e) => setForm({ ...form, salary_max: Number(e.target.value) })} />
          </div>
        </div>

        {/* Section 03: Job Summary & Roles & Responsibilities */}
        <div className="rounded-2xl border-2 border-indigo-200 border-l-4 border-l-indigo-600 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-indigo-100">
            <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
              03 · Job Summary & Roles & Responsibilities
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">Mandatory</span>
          </div>
          <Textarea
            label="Job Summary *"
            rows={3}
            placeholder="Concise overview of the role, mission, and team impact..."
            value={form.job_summary}
            onChange={(e) => setForm({ ...form, job_summary: e.target.value })}
            required
          />
          <Textarea
            label="Roles & Responsibilities * (one bullet per line)"
            rows={4}
            placeholder={'Design and build scalable APIs\nLead code reviews & architecture discussions\nMentor junior engineers'}
            value={form.responsibilities_text}
            onChange={(e) => setForm({ ...form, responsibilities_text: e.target.value })}
            required
          />
        </div>

        {/* Section 04: Skills & Certifications */}
        <div className="rounded-2xl border-2 border-purple-200 border-l-4 border-l-purple-600 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-purple-100">
            <div className="text-xs font-extrabold uppercase tracking-wider text-purple-700">
              04 · Required Skills, Preferred Skills & Certifications
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">Mandatory</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Required Skills * (comma-separated)"
              placeholder="Python, FastAPI, React, PostgreSQL"
              value={form.skills}
              onChange={(e) => setForm({ ...form, skills: e.target.value })}
              required
            />
            <Input
              label="Preferred Skills * (comma-separated)"
              placeholder="Docker, Kubernetes, GraphQL, Redis"
              value={form.preferred_skills}
              onChange={(e) => setForm({ ...form, preferred_skills: e.target.value })}
              required
            />
          </div>
          <Input
            label="Certifications * (comma-separated — enter 'None' if optional)"
            placeholder="AWS Certified Solutions Architect, CKA, ISTQB"
            value={form.certifications}
            onChange={(e) => setForm({ ...form, certifications: e.target.value })}
            required
          />
        </div>

        {/* Section 05: Job Description, Screening & Visibility */}
        <div className="rounded-2xl border-2 border-amber-200 border-l-4 border-l-amber-500 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-amber-100">
            <div className="text-xs font-extrabold uppercase tracking-wider text-amber-700">
              05 · Job Description, Screening & Visibility
            </div>
            <button
              type="button"
              onClick={genJD}
              className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
              style={{ color: 'var(--hs-orchid)' }}
            >
              <Sparkles className="w-3.5 h-3.5" /> Auto-Draft with AI
            </button>
          </div>
          <div className="space-y-1.5">
            <span className="text-xs font-semibold" style={{ color: 'var(--hs-ink)' }}>
              Job Description <span className="font-normal" style={{ color: 'var(--hs-muted)' }}>({form.description.trim().length} chars · auto-built from Summary & Responsibilities if blank)</span>
            </span>
            <Textarea
              placeholder="Describe the role overview, responsibilities, required skills, and what success looks like in this position..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={7}
            />
            {aiNote && <p className="text-[11px]" style={{ color: 'var(--hs-orchid)' }}>{aiNote}</p>}
          </div>
          <Input label="Screening Question" value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} />

          <div className="flex flex-wrap gap-5 text-xs pt-2">
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.is_featured} onChange={(e) => setForm({ ...form, is_featured: e.target.checked })} /> Featured promotion</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.is_urgent} onChange={(e) => setForm({ ...form, is_urgent: e.target.checked })} /> Urgent hiring badge</label>
          </div>
        </div>

        {/* Plan-Aware Publishing Schedule */}
        <div className="p-4 rounded-xl border space-y-3" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--hs-ink)' }}>
              <CalendarClock className="w-4 h-4" style={{ color: 'var(--hs-orchid)' }} /> Publishing Schedule (As per {policy.plan_name})
            </div>
            <Badge tone="orchid">Up to {policy.max_schedule_days}d ahead · Max {policy.max_duration_days}d live</Badge>
          </div>
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg border" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
            {([
              ['now', 'Publish Now'],
              ['schedule', 'Schedule Timing'],
              ['draft', 'Save as Draft'],
            ] as ['now' | 'schedule' | 'draft', string][]).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => setTimingMode(m)}
                className="py-1.5 rounded-md text-xs font-bold transition"
                style={timingMode === m ? { backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)' } : { color: 'var(--hs-muted)' }}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {timingMode === 'schedule' && (
              <div className="space-y-1">
                <label className="text-xs font-semibold block">Go-Live Date &amp; Time *</label>
                <input
                  type="datetime-local"
                  value={schedAt}
                  min={toLocalDatetimeInput(new Date())}
                  max={toLocalDatetimeInput(new Date(Date.now() + policy.max_schedule_days * 86400_000))}
                  onChange={(e) => setSchedAt(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border outline-none"
                  style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                />
              </div>
            )}
            <Select
              label="Active Duration (Plan Options)"
              value={String(durationDays)}
              onChange={(e) => setDurationDays(Number(e.target.value))}
              options={(policy.duration_options || [7, 14, 30]).map((d: number) => ({ value: String(d), label: `${d} days live` }))}
            />
            {policy.auto_close_enabled && (
              <div className="space-y-1">
                <label className="text-xs font-semibold block">Application Deadline (optional)</label>
                <input
                  type="datetime-local"
                  value={deadlineAt}
                  min={timingMode === 'schedule' ? schedAt : toLocalDatetimeInput(new Date())}
                  onChange={(e) => setDeadlineAt(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border outline-none"
                  style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                />
              </div>
            )}
          </div>
        </div>

        {safety && (
          <div className="p-3 rounded-xl text-xs flex items-center gap-2" style={{ backgroundColor: safety.is_suspicious ? 'var(--hs-rose-soft)' : 'var(--hs-jade-soft)' }}>
            <ShieldAlert className="w-4 h-4" />
            <span>{safety.is_suspicious ? `Flagged (${safety.risk_level}): ${safety.flags.join('; ')}` : 'Clean job content — no suspicious directives detected.'}</span>
          </div>
        )}

        <div className="flex justify-between pt-2">
          <Button variant="outline" onClick={checkSafety}>Run Safety Check</Button>
          <Button variant="saffron" loading={createMut.isPending} onClick={() => createMut.mutate()}>Save & Submit Job</Button>
        </div>
      </div>
        </div>

        {/* Sticky Live Posting Preview Rail */}
        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-[84px]">
          <Card className="p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-saffron)' }}>Live Preview</span>
              <Badge tone={timingMode === 'now' ? 'jade' : timingMode === 'schedule' ? 'orchid' : 'neutral'}>
                {timingMode === 'now' ? 'Publish Now' : timingMode === 'schedule' ? 'Scheduled' : 'Draft'}
              </Badge>
            </div>
            <div>
              <div className="font-mono-num text-[11px] font-bold" style={{ color: 'var(--hs-saffron)' }}>
                {nextRef?.next_reference_id || 'AUTO-REF-ID'}
              </div>
              <h3 className="text-lg font-extrabold tracking-tight mt-0.5" style={{ color: 'var(--hs-ink)' }}>
                {form.title.trim() || 'Job Title Preview'}
              </h3>
              <div className="text-xs mt-1" style={{ color: 'var(--hs-muted)' }}>
                {form.department_name || 'Department'} · {form.city || 'City'} · <span className="capitalize">{form.work_mode}</span>
              </div>
            </div>
            <div className="p-3 rounded-xl border text-xs space-y-1" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
              <div className="font-extrabold font-mono-num text-sm" style={{ color: 'var(--hs-ink)' }}>
                {formatSalary(form.salary_min, form.salary_max, form.currency)}
              </div>
              <div style={{ color: 'var(--hs-muted)' }}>
                {form.min_experience}–{form.max_experience} yrs · {formatLabel(form.employment_type)}
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              {form.skills.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8).map((sk) => (
                <Badge key={sk} tone="indigo">{sk}</Badge>
              ))}
            </div>
            <div className="pt-3 border-t text-[11px] space-y-1" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
              <div>Plan: <strong style={{ color: 'var(--hs-ink)' }}>{policy.plan_name}</strong></div>
              <div>Active Duration: <strong style={{ color: 'var(--hs-ink)' }}>{durationDays} days</strong></div>
              {timingMode === 'schedule' && schedAt && (
                <div>Go-Live: <strong className="font-mono-num" style={{ color: 'var(--hs-orchid)' }}>{fmtDateTime(new Date(schedAt).toISOString())}</strong></div>
              )}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
};

export const PipelineKanbanPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [viewMode, setViewMode] = useState<'flow' | 'board' | 'list'>('flow');
  const [flowFilter, setFlowFilter] = useState<string>('ALL');
  const [flowSearch, setFlowSearch] = useState('');
  const [recruiterFilter, setRecruiterFilter] = useState<string>('ALL');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [hoverStage, setHoverStage] = useState<string | null>(null);
  const [mailApp, setMailApp] = useState<any>(null);
  const [viewCandId, setViewCandId] = useState<string | null>(null);
  const compQ = useQuery({ queryKey: ['emp-comp'], queryFn: () => api.get('/employers/company') });
  const nav = useNavigate();
  const companyName = compQ.data?.data?.name || 'HireSphere Partner';

  const q = useQuery({ queryKey: ['ats-pipeline'], queryFn: () => api.get('/ats/pipeline'), refetchInterval: 15_000, refetchOnWindowFocus: true });
  const moveMut = useMutation({
    mutationFn: ({ id, to_stage }: { id: string; to_stage: string }) => api.post(`/ats/applications/${id}/move`, { to_stage }),
    onSuccess: (_, vars) => {
      toast(`Moved candidate to ${formatLabel(vars.to_stage)}`, 'success');
      qc.invalidateQueries({ queryKey: ['ats-pipeline'] });
      qc.invalidateQueries({ queryKey: ['emp-apps'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const rawColumns = (q.data?.data?.columns || []).filter((c: any) =>
    [
      'new_applications', 'resume_screening', 'recruiter_screening', 'shortlisted',
      'assessment', 'technical_interview', 'manager_interview', 'hr_interview',
      'final_selection', 'offer_released', 'offer_accepted', 'hired', 'on_hold', 'rejected',
    ].includes(c.code)
  );
  const allFlatUnfiltered = rawColumns.flatMap((c: any) => c.candidates);
  const recruiterOptions: string[] = Array.from(
    new Set(
      (q.data?.data?.recruiters || allFlatUnfiltered.map((card: any) => card.recruiter_name).filter(Boolean)) as string[],
    ),
  ).sort();
  const columns = rawColumns.map((c: any) => ({
    ...c,
    candidates: recruiterFilter === 'ALL'
      ? c.candidates
      : c.candidates.filter((card: any) => (card.recruiter_name || 'Direct Apply / HR') === recruiterFilter),
  }));
  const allStages = q.data?.data?.columns || [];
  const flatCandidates = columns.flatMap((c: any) => c.candidates.map((card: any) => ({ ...card, stageName: c.name, stageColor: c.color })));

  const FLOW_PHASES = [
    { id: 'phase_screen', step: '01', label: 'Sourcing & Screen', color: '#EA580C', soft: '#FFF7ED', codes: ['new_applications', 'resume_screening', 'recruiter_screening', 'shortlisted'] },
    { id: 'phase_iv', step: '02', label: 'Interviews & Eval', color: '#4F46E5', soft: '#EEF2FF', codes: ['assessment', 'technical_interview', 'manager_interview', 'hr_interview', 'final_selection'] },
    { id: 'phase_offer', step: '03', label: 'Offer & E-Sign', color: '#0284C7', soft: '#F0F9FF', codes: ['offer_released', 'offer_accepted'] },
    { id: 'phase_hired', step: '04', label: 'Hired, BGV & HRMS', color: '#059669', soft: '#ECFDF5', codes: ['hired'] },
  ];
  const phaseIdxForStage = (code: string) => FLOW_PHASES.findIndex((p) => p.codes.includes(code));
  const holdRejCandidates = flatCandidates.filter((c: any) => c.stage === 'on_hold' || c.stage === 'rejected');
  const filteredFlowCandidates = flatCandidates.filter((c: any) => {
    const qStr = flowSearch.trim().toLowerCase();
    if (qStr && !`${c.candidate_name} ${c.job_title} ${c.recruitment_request_id || ''} ${c.employee_id || ''}`.toLowerCase().includes(qStr)) return false;
    if (flowFilter === 'ALL') return true;
    const pHit = FLOW_PHASES.find((p) => p.id === flowFilter);
    if (pHit) return pHit.codes.includes(c.stage);
    return c.stage === flowFilter;
  });

  return (
    <div className="space-y-4 w-full">
      {/* Crisp Header Ribbon */}
      <div
        className="rounded-2xl border bg-white px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-sm"
        style={{ borderColor: '#E2E8F0', borderLeft: '4px solid #4F46E5' }}
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
            <span>ATS Flow</span>
            <span className="opacity-40">/</span>
            <span className="text-indigo-700">Live Recruitment Funnel</span>
            <span className="opacity-40">·</span>
            <span className="font-mono-num normal-case text-slate-700">{flatCandidates.length} active profiles</span>
          </div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Recruitment Pipeline</h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <select
            value={recruiterFilter}
            onChange={(e) => setRecruiterFilter(e.target.value)}
            aria-label="Filter by recruiter"
            className="px-2.5 py-1.5 rounded-xl border text-xs font-bold bg-slate-50 text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20"
            style={{ borderColor: '#E2E8F0' }}
          >
            <option value="ALL">All Recruiters ({allFlatUnfiltered.length})</option>
            {recruiterOptions.map((rec) => (
              <option key={rec} value={rec}>
                {rec} ({allFlatUnfiltered.filter((c: any) => (c.recruiter_name || 'Direct Apply / HR') === rec).length})
              </option>
            ))}
          </select>
          <input
            value={flowSearch}
            onChange={(e) => setFlowSearch(e.target.value)}
            placeholder="Search candidate, REQ-ID, role…"
            className="px-3 py-1.5 rounded-xl border text-xs bg-slate-50 outline-none focus:ring-2 focus:ring-indigo-500/20 w-56"
            style={{ borderColor: '#E2E8F0' }}
          />
          <div className="flex rounded-xl p-1 border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            {([
              { id: 'flow', label: 'Stage Flow', icon: <ArrowRight className="w-3.5 h-3.5" /> },
              { id: 'board', label: 'Kanban', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
              { id: 'list', label: 'List', icon: <List className="w-3.5 h-3.5" /> },
            ] as const).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition"
                style={viewMode === m.id ? { backgroundColor: '#0F172A', color: '#FFFFFF' } : { color: 'var(--hs-muted)' }}
              >
                {m.icon} {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {viewMode === 'flow' ? (
        <div className="space-y-4">
          {/* Zero-Scroll 4-Phase Interactive Visual Flow */}
          <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">
            {FLOW_PHASES.map((phase) => {
              const phaseCols = columns.filter((c: any) => phase.codes.includes(c.code));
              const phaseTotal = phaseCols.reduce((sum: number, c: any) => sum + c.candidates.length, 0);
              const pct = flatCandidates.length ? Math.round((phaseTotal / flatCandidates.length) * 100) : 0;
              const isPhaseAct = flowFilter === phase.id;
              return (
                <div
                  key={phase.id}
                  onClick={() => setFlowFilter(isPhaseAct ? 'ALL' : phase.id)}
                  className={`rounded-2xl border p-4 cursor-pointer transition space-y-3 relative overflow-hidden ${
                    isPhaseAct ? 'bg-white ring-2 shadow-sm' : 'bg-white hover:border-slate-300 hover:shadow-sm'
                  }`}
                  style={{
                    borderColor: isPhaseAct ? phase.color : '#E2E8F0',
                    boxShadow: isPhaseAct ? `0 0 0 1px ${phase.color}30` : undefined,
                  }}
                >
                  <div className="h-1 absolute top-0 left-0 right-0" style={{ backgroundColor: phase.color }} />
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono-num text-[10px] font-extrabold uppercase tracking-wider" style={{ color: phase.color }}>
                        Step {phase.step}
                      </span>
                      <div className="text-sm font-extrabold text-slate-900">{phase.label}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-extrabold font-mono-num leading-none" style={{ color: phase.color }}>{phaseTotal}</div>
                      <div className="text-[10px] font-bold text-slate-400 mt-0.5">{pct}% share</div>
                    </div>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(phaseTotal > 0 ? 10 : 0, pct)}%`, backgroundColor: phase.color }} />
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {phaseCols.map((col: any) => {
                      const activeChip = flowFilter === col.code;
                      return (
                        <button
                          key={col.code}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFlowFilter(activeChip ? 'ALL' : col.code);
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border transition ${
                            activeChip
                              ? 'text-white border-transparent'
                              : col.candidates.length > 0
                                ? 'bg-slate-50 text-slate-800 border-slate-200 hover:border-slate-400'
                                : 'bg-white text-slate-400 border-slate-100'
                          }`}
                          style={activeChip ? { backgroundColor: phase.color } : undefined}
                        >
                          <span className="truncate max-w-[115px]">{col.name.replace(' Applications', '').replace(' Interview', '')}</span>
                          <span className="font-mono-num">{col.candidates.length}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Filter Status Strip + Hold/Rejected Quick Pills */}
          <div className="flex items-center justify-between gap-2 flex-wrap px-1">
            <div className="flex items-center gap-1.5 flex-wrap text-xs">
              <button
                type="button"
                onClick={() => setFlowFilter('ALL')}
                className={`px-3 py-1 rounded-full font-bold border transition ${flowFilter === 'ALL' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'}`}
              >
                All Active ({flatCandidates.length})
              </button>
              <button
                type="button"
                onClick={() => setFlowFilter(flowFilter === 'on_hold' ? 'ALL' : 'on_hold')}
                className={`px-3 py-1 rounded-full font-bold border transition ${flowFilter === 'on_hold' ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50'}`}
              >
                On Hold ({flatCandidates.filter((c: any) => c.stage === 'on_hold').length})
              </button>
              <button
                type="button"
                onClick={() => setFlowFilter(flowFilter === 'rejected' ? 'ALL' : 'rejected')}
                className={`px-3 py-1 rounded-full font-bold border transition ${flowFilter === 'rejected' ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'}`}
              >
                Rejected ({flatCandidates.filter((c: any) => c.stage === 'rejected').length})
              </button>
              {holdRejCandidates.length === 0 && flowFilter === 'ALL' && (
                <span className="text-[11px] text-slate-400 ml-1">Live-synced every 15s from Screening, Zoom Interviews, Offers &amp; BGV</span>
              )}
            </div>
            <span className="text-[11px] font-bold text-slate-500">
              Showing {filteredFlowCandidates.length} of {flatCandidates.length} candidate(s)
            </span>
          </div>

          {/* Crisp Single-Line Journey Deck (Zero Horizontal Scroll!) */}
          <Card className="p-0 overflow-hidden">
            {filteredFlowCandidates.length === 0 ? (
              <div className="p-8 text-center text-xs" style={{ color: 'var(--hs-muted)' }}>
                No candidates match this phase/filter. Click <strong>All Active</strong> to reset.
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {filteredFlowCandidates.map((card: any) => {
                  const pIdx = phaseIdxForStage(card.stage);
                  return (
                    <div key={card.id} className="px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 transition">
                      {/* Left: Candidate Identity */}
                      <div className="flex items-center gap-3 min-w-0 lg:w-[32%]">
                        {card.avatar_url ? (
                          <img
                            src={card.avatar_url.startsWith('/api/') ? `${API_BASE.replace(/\/api\/v1\/?$/, '')}${card.avatar_url}` : card.avatar_url}
                            alt={card.candidate_name}
                            className="w-10 h-10 rounded-full object-cover object-top border shrink-0"
                            style={{ borderColor: 'var(--hs-border)' }}
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-extrabold text-white shrink-0" style={{ background: 'linear-gradient(135deg, #4F46E5, #0EA5E9)' }}>
                            {(card.candidate_name || 'C').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button type="button" onClick={() => card.candidate_id && setViewCandId(card.candidate_id)} className="font-extrabold text-sm text-slate-900 hover:underline truncate">
                              {card.candidate_name}
                            </button>
                            <Badge tone="orchid">{card.match_score}%</Badge>
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{card.job_title}</div>
                          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                            {card.recruitment_request_id && <span className="font-mono-num text-[10px] font-extrabold text-indigo-700">{card.recruitment_request_id}</span>}
                            {card.employee_id && <Badge tone="jade">{card.employee_id}</Badge>}
                            {card.recruiter_name && (
                              <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600">
                                {card.recruiter_name}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Center: 4-Step Visual Progress Stepper */}
                      <div className="lg:w-[30%] space-y-1.5">
                        <div className="grid grid-cols-4 gap-1.5 items-center">
                          {FLOW_PHASES.map((ph, idx) => {
                            const done = pIdx >= 0 && idx < pIdx;
                            const cur = idx === pIdx;
                            return (
                              <div key={ph.id} className="space-y-1">
                                <div
                                  className="h-2 rounded-full transition-all"
                                  style={{ backgroundColor: done || cur ? ph.color : '#E2E8F0', opacity: done ? 0.65 : 1 }}
                                />
                                <div className={`text-[9px] font-bold truncate ${cur ? 'text-slate-900' : 'text-slate-400'}`}>
                                  {ph.step} {ph.label.split(' ')[0]}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge tone={pIdx === 3 ? 'jade' : pIdx === 2 ? 'saffron' : 'indigo'}>{card.lifecycle_status || card.stageName}</Badge>
                          {card.round_label && <Badge tone="indigo">{card.round_label}</Badge>}
                          {card.bgv_status && <Badge tone={card.bgv_status === 'BGV Cleared' ? 'jade' : 'saffron'}>{card.bgv_status}</Badge>}
                          {card.hrms_active && <Badge tone="jade">HRMS Active</Badge>}
                        </div>
                      </div>

                      {/* Right: Direct Contextual Actions */}
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap lg:justify-end">
                        {card.recruitment_request_id && (
                          <Link to={`/screening?req=${card.recruitment_request_id}`} className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100 whitespace-nowrap">
                            Screening
                          </Link>
                        )}
                        {card.employee_id && (
                          <Link to="/lifecycle-bgv" className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100 whitespace-nowrap">
                            Docs
                          </Link>
                        )}
                        {card.bgv_status && (
                          <Link to="/bgv-control" className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100 whitespace-nowrap">
                            BGV
                          </Link>
                        )}
                        {card.hrms_active && (
                          <a href="http://127.0.0.1:5196/" target="_blank" rel="noreferrer" className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold whitespace-nowrap">
                            HRMS ↗
                          </a>
                        )}
                        {!card.is_sourced_only && (
                          <button
                            type="button"
                            onClick={() => setMailApp(card)}
                            className="p-1.5 rounded-lg border hover:opacity-85 shrink-0"
                            style={{ backgroundColor: 'var(--hs-saffron-soft)', borderColor: 'var(--hs-saffron)', color: 'var(--hs-saffron)' }}
                            title="Send Email / Offer Letter"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      ) : viewMode === 'board' ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {columns.map((col: any) => {
            const isOver = hoverStage === col.code;
            return (
              <div
                key={col.code}
                onDragOver={(e) => { e.preventDefault(); setHoverStage(col.code); }}
                onDragLeave={() => setHoverStage(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setHoverStage(null);
                  const appId = draggedId || e.dataTransfer.getData('text/plain');
                  if (appId) moveMut.mutate({ id: appId, to_stage: col.code });
                  setDraggedId(null);
                }}
                className="w-72 shrink-0 flex flex-col gap-3 p-2 rounded-2xl transition-all"
                style={{
                  backgroundColor: isOver ? 'var(--hs-saffron-soft)' : 'transparent',
                  border: isOver ? '2px dashed var(--hs-saffron)' : '2px dashed transparent',
                }}
              >
                <div className="flex items-center justify-between px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface)', borderColor: 'var(--hs-border)', borderTopWidth: 3, borderTopColor: col.color }}>
                  <span className="text-xs font-bold">{col.name}</span>
                  <span className="font-mono-num text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>{col.candidates.length}</span>
                </div>
                {col.candidates.length === 0 && (
                  <div className="p-4 text-center text-[11px] rounded-xl border border-dashed" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}>
                    Drop candidate here
                  </div>
                )}
                {col.candidates.map((card: any) => (
                  <Card
                    key={card.id}
                    className={`p-3.5 space-y-2 transition ${card.is_sourced_only ? '' : 'cursor-grab active:cursor-grabbing'} hover:shadow-md`}
                    style={{ opacity: draggedId === card.id ? 0.45 : 1 }}
                  >
                    <div
                      draggable={!card.is_sourced_only}
                      onDragStart={(e) => {
                        if (card.is_sourced_only) return;
                        setDraggedId(card.id);
                        e.dataTransfer.setData('text/plain', card.id);
                      }}
                      onDragEnd={() => { setDraggedId(null); setHoverStage(null); }}
                      className="space-y-2"
                    >
                      {card.recruitment_request_id && (
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <span className="font-mono-num text-[10px] font-extrabold text-indigo-700">{card.recruitment_request_id}</span>
                          <div className="flex items-center gap-1 flex-wrap justify-end">
                            {card.round_label && (
                              <span className="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                                {card.round_label}{card.round_status ? ` · ${String(card.round_status).replace(/_/g, ' ')}` : ''}
                              </span>
                            )}
                            {card.employee_id && <Badge tone="jade">{card.employee_id}</Badge>}
                          </div>
                        </div>
                      )}
                      <div className="flex justify-between items-start gap-2">
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); if (card.candidate_id) setViewCandId(card.candidate_id); }}
                          className="flex items-center gap-2 font-bold text-sm text-left hover:underline min-w-0"
                        >
                          {!card.is_sourced_only && <GripVertical className="w-3.5 h-3.5 opacity-40 shrink-0" />}
                          {card.avatar_url ? (
                            <img src={card.avatar_url.startsWith('/api/') ? `${API_BASE.replace(/\/api\/v1\/?$/, '')}${card.avatar_url}` : card.avatar_url} alt={card.candidate_name} className="w-6 h-6 rounded-full object-cover object-top border shrink-0" style={{ borderColor: 'var(--hs-border)' }} />
                          ) : null}
                          <span className="truncate">{card.candidate_name}</span>
                        </button>
                        <Badge tone="orchid">{card.match_score}%</Badge>
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--hs-muted)' }}>{card.job_title}</div>
                      {(card.lifecycle_status || card.bgv_status || card.hrms_active) && (
                        <div className="flex flex-wrap gap-1">
                          {card.lifecycle_status && <Badge tone="indigo">{card.lifecycle_status}</Badge>}
                          {card.bgv_status && <Badge tone={card.bgv_status === 'BGV Cleared' ? 'jade' : 'saffron'}>{card.bgv_status}</Badge>}
                          {card.hrms_active && <Badge tone="jade">HRMS Active</Badge>}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1">{(card.skills || []).map((s: string) => <Badge key={s}>{s}</Badge>)}</div>
                      {card.is_sourced_only ? (
                        <div className="flex items-center justify-between gap-1.5 pt-1 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                          <span className="text-[10px] font-bold text-emerald-700">Auto-Synced</span>
                          <div className="flex items-center gap-1">
                            <Link to={`/screening?req=${card.recruitment_request_id}`} className="px-2 py-1 rounded-lg border text-[10.5px] font-bold bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100">
                              Screening
                            </Link>
                            {card.employee_id && (
                              <Link to="/lifecycle-bgv" className="px-2 py-1 rounded-lg border text-[10.5px] font-bold bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100">
                                Docs
                              </Link>
                            )}
                            {card.bgv_status && (
                              <Link to="/bgv-control" className="px-2 py-1 rounded-lg border text-[10.5px] font-bold bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100">
                                BGV
                              </Link>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 mt-1">
                          <select
                            value={card.stage}
                            onChange={(e) => moveMut.mutate({ id: card.id, to_stage: e.target.value })}
                            className="flex-1 min-w-0 px-2 py-1.5 text-[11px] font-semibold rounded-lg border"
                            style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
                          >
                            {allStages.map((s: any) => <option key={s.code} value={s.code}>Move → {s.name}</option>)}
                          </select>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setMailApp(card); }}
                            className="p-1.5 rounded-lg border hover:opacity-85 shrink-0"
                            style={{ backgroundColor: 'var(--hs-saffron-soft)', borderColor: 'var(--hs-saffron)', color: 'var(--hs-saffron)' }}
                            title="Send Email / Offer Letter / Annexure / Salary Breakup"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs border-b" style={{ color: 'var(--hs-muted)', borderColor: 'var(--hs-border)' }}>
                <th className="p-4">Candidate</th><th className="p-4">Role</th><th className="p-4">Stage</th><th className="p-4">Match</th><th className="p-4">Quick Move</th>
              </tr>
            </thead>
            <tbody>
              {flatCandidates.map((c: any) => (
                <tr key={c.id} className="border-b last:border-0" style={{ borderColor: 'var(--hs-border)' }}>
                  <td className="p-4 font-bold">
                    <button type="button" onClick={() => c.candidate_id && setViewCandId(c.candidate_id)} className="hover:underline text-left">
                      {c.candidate_name}
                    </button>
                    {c.recruitment_request_id && (
                      <div className="text-[10px] font-mono-num text-indigo-700 font-bold">{c.recruitment_request_id}{c.employee_id ? ` · ${c.employee_id}` : ''}</div>
                    )}
                  </td>
                  <td className="p-4 text-xs">{c.job_title}</td>
                  <td className="p-4">
                    <div className="flex flex-wrap gap-1">
                      <Badge tone="saffron">{c.lifecycle_status || c.stageName}</Badge>
                      {c.round_label && <Badge tone="indigo">{c.round_label}</Badge>}
                      {c.hrms_active && <Badge tone="jade">HRMS</Badge>}
                    </div>
                  </td>
                  <td className="p-4"><Badge tone="orchid">{c.match_score}%</Badge></td>
                  <td className="p-4">
                    {c.is_sourced_only ? (
                      <div className="inline-flex items-center gap-1.5">
                        <span className="text-[10.5px] font-bold text-emerald-700">Auto-Synced</span>
                        <Link to={`/screening?req=${c.recruitment_request_id}`} className="px-2 py-1 rounded-lg border text-[11px] font-bold bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100">
                          Screening →
                        </Link>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5">
                        <select value={c.stage} onChange={(e) => moveMut.mutate({ id: c.id, to_stage: e.target.value })} className="px-2 py-1 text-xs rounded-lg border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                          {allStages.map((s: any) => <option key={s.code} value={s.code}>{s.name}</option>)}
                        </select>
                        <button
                          type="button"
                          onClick={() => setMailApp(c)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold hover:opacity-85"
                          style={{ backgroundColor: 'var(--hs-saffron-soft)', borderColor: 'var(--hs-saffron)', color: 'var(--hs-saffron)' }}
                          title="Send Email / Offer Letter / Annexure / Salary Breakup"
                        >
                          <Mail className="w-3.5 h-3.5" /> Mail
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <SendCandidateEmailModal application={mailApp} companyName={companyName} onClose={() => setMailApp(null)} />
      <CandidateDetailDrawer candidateId={viewCandId} onClose={() => setViewCandId(null)} />
    </div>
  );
};

export const EmployerApplicationsPage: React.FC = () => {
  const qc = useQueryClient();
  const { toast } = useToast();
  const q = useQuery({ queryKey: ['emp-apps'], queryFn: () => api.get('/applications/employer') });
  const compQ = useQuery({ queryKey: ['emp-comp'], queryFn: () => api.get('/employers/company') });
  const nav = useNavigate();
  const companyName = compQ.data?.data?.name || 'HireSphere Partner';
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('all');
  const [noteApp, setNoteApp] = useState<any>(null);
  const [noteText, setNoteText] = useState('');
  const [mailApp, setMailApp] = useState<any>(null);
  const [viewCandId, setViewCandId] = useState<string | null>(null);

  const moveMut = useMutation({
    mutationFn: ({ id, to_stage }: { id: string; to_stage: string }) => api.post(`/ats/applications/${id}/move`, { to_stage }),
    onSuccess: (_, vars) => {
      toast(`Moved to ${formatLabel(vars.to_stage)}`, 'success');
      qc.invalidateQueries({ queryKey: ['emp-apps'] });
      qc.invalidateQueries({ queryKey: ['ats-pipeline'] });
      qc.invalidateQueries({ queryKey: ['emp-lifecycle-bgv'] });
      qc.invalidateQueries({ queryKey: ['emp-referrals'] });
      qc.invalidateQueries({ queryKey: ['cand-lifecycle-me'] });
      qc.invalidateQueries({ queryKey: ['my-apps'] });
      qc.invalidateQueries({ queryKey: ['emp-dash'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });
  const startScreeningMut = useMutation({
    mutationFn: async (app: any) => {
      const stageMap: Record<string, string> = {
        screening: 'Screening In Progress',
        resume_screening: 'Screening In Progress',
        screen_done: 'Screening Completed',
        iv_scheduled: 'Interview Scheduled',
        iv_done: 'Interview Completed',
        evaluation: 'HR Evaluation',
        selected: 'Selected',
        on_hold: 'On Hold',
        rejected: 'Rejected',
      };
      const desiredStage = stageMap[app.current_stage_code] || 'Screening In Progress';
      const created = await api.post('/employers/lifecycle/requests', {
        candidate_name: app.candidate_name || 'Candidate',
        candidate_email: app.candidate_email || '',
        job_title: app.job_title || 'Open Role',
        remarks: `Started from All Applications (${formatLabel(app.current_stage_code || 'resume_screening')}).`,
      });
      const rec = created.data;
      if (rec?.id && desiredStage && desiredStage !== 'Recruitment Initiated') {
        await api.post(`/employers/lifecycle/requests/${rec.id}/stage`, {
          status: desiredStage,
          candidate_remarks: `Synced from All Applications (${desiredStage}).`,
          internal_remarks: '',
        });
      }
      return { reqId: rec?.recruitment_request_id, name: app.candidate_name, stage: desiredStage };
    },
    onSuccess: (res) => {
      toast(`Opened ${res.name} in Screening & Interview (${res.reqId})!`, 'success');
      qc.invalidateQueries({ queryKey: ['emp-lifecycle-bgv'] });
      qc.invalidateQueries({ queryKey: ['cand-lifecycle-me'] });
      qc.invalidateQueries({ queryKey: ['emp-apps'] });
      nav(`/screening?req=${encodeURIComponent(res.reqId || '')}`);
    },
    onError: (e: any) => toast(e?.message || 'Could not start screening', 'error'),
  });
  const noteMut = useMutation({
    mutationFn: () => api.post(`/ats/applications/${noteApp.id}/notes`, { content: noteText }),
    onSuccess: () => { setNoteText(''); setNoteApp(null); toast('Internal note saved', 'success'); qc.invalidateQueries({ queryKey: ['emp-apps'] }); },
  });

  const allApps: any[] = q.data?.data || [];
  const counts = {
    all: allApps.length,
    new: allApps.filter((a) => ['new_applications', 'resume_screening', 'recruiter_screening'].includes(a.current_stage_code)).length,
    shortlisted: allApps.filter((a) => a.current_stage_code === 'shortlisted').length,
    interview: allApps.filter((a) => (a.current_stage_code || '').includes('interview') || a.current_stage_code === 'assessment').length,
    offer: allApps.filter((a) => ['offer_released', 'offer_accepted', 'hired'].includes(a.current_stage_code)).length,
  };
  const needle = search.trim().toLowerCase();
  const apps = allApps.filter((a) => {
    if (stageFilter === 'new' && !['new_applications', 'resume_screening', 'recruiter_screening'].includes(a.current_stage_code)) return false;
    if (stageFilter === 'shortlisted' && a.current_stage_code !== 'shortlisted') return false;
    if (stageFilter === 'interview' && !((a.current_stage_code || '').includes('interview') || a.current_stage_code === 'assessment')) return false;
    if (stageFilter === 'offer' && !['offer_released', 'offer_accepted', 'hired'].includes(a.current_stage_code)) return false;
    if (!needle) return true;
    return (
      (a.candidate_name || '').toLowerCase().includes(needle) ||
      (a.job_title || '').toLowerCase().includes(needle) ||
      (a.candidate_city || '').toLowerCase().includes(needle)
    );
  });

  return (
    <div className="space-y-5 w-full">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-saffron)' }}>Applicant Tracking</div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>All Applications</h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Review candidate fit, advance stages live, and collaborate with internal notes.</p>
        </div>
        <div className="inline-flex divide-x rounded-xl border overflow-hidden shrink-0" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
          {[
            ['Total', counts.all, 'var(--hs-ink)'],
            ['New', counts.new, 'var(--hs-saffron)'],
            ['Shortlisted', counts.shortlisted, 'var(--hs-jade)'],
            ['Interview', counts.interview, 'var(--hs-orchid)'],
          ].map(([lbl, val, col]) => (
            <div key={String(lbl)} className="px-3.5 py-2 text-center" style={{ borderColor: 'var(--hs-border)' }}>
              <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--hs-muted)' }}>{lbl}</div>
              <div className="font-mono-num text-sm font-extrabold" style={{ color: String(col) }}>{val}</div>
            </div>
          ))}
        </div>
      </header>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 flex-wrap">
          {([
            ['all', `All (${counts.all})`],
            ['new', `New & Review (${counts.new})`],
            ['shortlisted', `Shortlisted (${counts.shortlisted})`],
            ['interview', `Interviews (${counts.interview})`],
            ['offer', `Offers & Hired (${counts.offer})`],
          ] as [string, string][]).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStageFilter(k)}
              className="px-2.5 py-1 rounded-full text-[11px] font-bold border transition"
              style={
                stageFilter === k
                  ? { backgroundColor: 'var(--hs-saffron)', borderColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)' }
                  : { backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }
              }
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--hs-muted)' }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search candidate, role, city..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border outline-none"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
          />
        </div>
      </div>

      {apps.length === 0 ? (
        <EmptyState title="No matching applications" description="Try adjusting the search or stage filter." />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b uppercase text-[10.5px]" style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-muted)', backgroundColor: 'var(--hs-surface-alt)' }}>
                  <th className="px-4 py-2.5">Candidate</th>
                  <th className="px-4 py-2.5">Applied Role</th>
                  <th className="px-4 py-2.5">Match Fit</th>
                  <th className="px-4 py-2.5">Pipeline Stage</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--hs-border)' }}>
                {apps.map((a: any) => (
                  <tr key={a.id} className="hover:bg-black/[0.02]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-extrabold text-white shrink-0" style={{ background: 'linear-gradient(135deg, var(--hs-saffron), var(--hs-orchid))' }}>
                          {(a.candidate_name || 'C').slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <button type="button" onClick={() => setViewCandId(a.candidate_id)} className="font-bold text-sm hover:underline text-left" style={{ color: 'var(--hs-ink)' }}>
                            {a.candidate_name}
                          </button>
                          <div className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>{a.candidate_city} · {a.experience_years} yrs · {a.source}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold" style={{ color: 'var(--hs-ink)' }}>{a.job_title}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                          <div className="h-full rounded-full" style={{ width: `${Math.min(100, a.match_score || 0)}%`, backgroundColor: 'var(--hs-jade)' }} />
                        </div>
                        <span className="font-mono-num font-bold" style={{ color: 'var(--hs-jade)' }}>{a.match_score}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="inline-flex items-center gap-1.5">
                        <select
                          value={a.current_stage_code}
                          onChange={(e) => moveMut.mutate({ id: a.id, to_stage: e.target.value })}
                          className="px-2.5 py-1 text-[11px] font-bold rounded-lg border outline-none"
                          style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                        >
                          {[
                            ['screening', 'Screening'],
                            ['screen_done', 'Screen Done'],
                            ['iv_scheduled', 'IV Scheduled'],
                            ['iv_done', 'IV Done'],
                            ['evaluation', 'Evaluation'],
                            ['selected', 'Selected'],
                            ['on_hold', 'On Hold'],
                            ['rejected', 'Rejected'],
                          ].map(([code, lbl]) => <option key={code} value={code}>{lbl}</option>)}
                        </select>
                        <button
                          type="button"
                          onClick={() => setMailApp(a)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold hover:opacity-85 shrink-0"
                          style={{ backgroundColor: 'var(--hs-saffron-soft)', borderColor: 'var(--hs-saffron)', color: 'var(--hs-saffron)' }}
                          title="Send Email / Offer Letter / Annexure / Salary Breakup"
                        >
                          <Mail className="w-3.5 h-3.5" /> Mail
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {(() => {
                          const stageBtnMap: Record<string, { label: string; variant: 'saffron' | 'jade' | 'outline' | 'danger' }> = {
                            screening: { label: 'Start Screening →', variant: 'saffron' },
                            resume_screening: { label: 'Start Screening →', variant: 'saffron' },
                            screen_done: { label: 'Screen Done →', variant: 'saffron' },
                            iv_scheduled: { label: 'Open IV Scheduled →', variant: 'saffron' },
                            iv_done: { label: 'Open IV Done →', variant: 'saffron' },
                            evaluation: { label: 'Open Evaluation →', variant: 'saffron' },
                            selected: { label: 'Proceed to Offer →', variant: 'jade' },
                            on_hold: { label: 'View On Hold →', variant: 'outline' },
                            rejected: { label: 'View Rejected', variant: 'danger' },
                          };
                          const btnCfg = stageBtnMap[a.current_stage_code] || { label: `${formatLabel(a.current_stage_code || 'screening')} →`, variant: 'saffron' as const };
                          return (
                            <Button
                              size="sm"
                              variant={btnCfg.variant}
                              loading={startScreeningMut.isPending}
                              onClick={() => startScreeningMut.mutate(a)}
                            >
                              {btnCfg.label}
                            </Button>
                          );
                        })()}
                        <Button size="sm" variant="ghost" onClick={() => setNoteApp(a)}>
                          <MessageSquare className="w-3.5 h-3.5" /> {a.notes_count}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <Modal open={!!noteApp} title={`Internal Note — ${noteApp?.candidate_name || ''}`} onClose={() => setNoteApp(null)}>
        <div className="space-y-3">
          <Textarea placeholder="Only visible to your company team..." rows={4} value={noteText} onChange={(e) => setNoteText(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setNoteApp(null)}>Cancel</Button>
            <Button size="sm" variant="saffron" loading={noteMut.isPending} onClick={() => noteText && noteMut.mutate()}>Save Note</Button>
          </div>
        </div>
      </Modal>
      <SendCandidateEmailModal application={mailApp} companyName={companyName} onClose={() => setMailApp(null)} />
      <CandidateDetailDrawer candidateId={viewCandId} onClose={() => setViewCandId(null)} />
    </div>
  );
};
