import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, Camera, Check, Copy, Download, FileText, Pencil, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react';
import {
  api, API_BASE, Badge, Button, Card, Input, PageHeader, ProgressBar, Select, Textarea, getAccessToken, useAuth, useToast,
} from '@hiresphere/shared-ui';
import { ProfilePhotoCropModal } from '../components/ProfilePhotoCropModal';

function resolveAvatar(url?: string | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  if (url.startsWith('/api/')) return `${API_BASE.replace(/\/api\/v1\/?$/, '')}${url}`;
  return url;
}

export const ProfilePage: React.FC = () => {
  const { toast } = useToast();
  const { refreshUser } = useAuth();
  const qc = useQueryClient();
  const profQ = useQuery({ queryKey: ['cand-profile'], queryFn: () => api.get('/candidates/profile') });
  const linkedQ = useQuery({ queryKey: ['cand-oauth-linked'], queryFn: () => api.get('/auth/oauth/linked') });
  const p = profQ.data?.data;
  const linkedAccounts: any[] = linkedQ.data?.data || [];
  const pendingPhotoAcct = linkedAccounts.find((a) => a.pending_photo_url || (a.picture && a.photo_confirmed === false));

  const [form, setForm] = useState<any>({});
  const [sectionTab, setSectionTab] = useState<'overview' | 'experience' | 'skills' | 'education'>('overview');
  const [showExpForm, setShowExpForm] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [skillName, setSkillName] = useState('');
  const [editingExpId, setEditingExpId] = useState<string | null>(null);
  const [exp, setExp] = useState({
    company_name: '', designation: '', start_date: '2024-01', end_date: '',
    is_current: false, location: '', description: '',
  });
  const [edu, setEdu] = useState({ qualification: '', university: '', passing_year: 2022, grade: '' });

  useEffect(() => {
    if (p) setForm({
      headline: p.headline || '', summary: p.summary || '', city: p.city || '',
      total_experience_years: p.total_experience_years ?? 0, current_employer: p.current_employer || '',
      current_designation: p.current_designation || '', notice_period_days: p.notice_period_days ?? 30,
      github_url: p.github_url || '', linkedin_url: p.linkedin_url || '', visibility: p.visibility || 'public',
    });
  }, [p]);

  const saveMut = useMutation({
    mutationFn: () => api.put('/candidates/profile', form),
    onSuccess: () => { toast('Profile updated!', 'success'); qc.invalidateQueries({ queryKey: ['cand-profile'] }); },
  });
  const photoMut = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return api.post('/candidates/profile/photo', fd);
    },
    onSuccess: async (r) => {
      toast(r.message || 'Profile photo uploaded!', 'success');
      setCropFile(null);
      localStorage.setItem('hs_avatar_changed', String(Date.now()));
      qc.invalidateQueries({ queryKey: ['cand-profile'] });
      qc.invalidateQueries({ queryKey: ['cand-dash'] });
      await refreshUser();
    },
    onError: (e: any) => toast(e.message || 'Upload failed', 'error'),
  });
  const removePhotoMut = useMutation({
    mutationFn: () => api.del('/candidates/profile/photo'),
    onSuccess: async () => {
      toast('Profile photo removed', 'info');
      localStorage.setItem('hs_avatar_changed', String(Date.now()));
      qc.invalidateQueries({ queryKey: ['cand-profile'] });
      qc.invalidateQueries({ queryKey: ['cand-dash'] });
      await refreshUser();
    },
  });
  const confirmOAuthPhotoMut = useMutation({
    mutationFn: ({ provider, accept }: { provider: string; accept: boolean }) =>
      api.post('/auth/oauth/confirm-photo', { provider, accept }),
    onSuccess: async (r) => {
      toast(r.message, 'success');
      localStorage.setItem('hs_avatar_changed', String(Date.now()));
      qc.invalidateQueries({ queryKey: ['cand-profile'] });
      qc.invalidateQueries({ queryKey: ['cand-dash'] });
      qc.invalidateQueries({ queryKey: ['cand-oauth-linked'] });
      await refreshUser();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });
  const addSkillMut = useMutation({
    mutationFn: () => api.post('/candidates/profile/skills', { name: skillName, proficiency: 'advanced', years: 2 }),
    onSuccess: () => { setSkillName(''); toast('Skill added', 'success'); qc.invalidateQueries({ queryKey: ['cand-profile'] }); },
  });
  const delSkillMut = useMutation({
    mutationFn: (id: string) => api.del(`/candidates/profile/skills/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cand-profile'] }),
  });
  const resetExpForm = () => {
    setEditingExpId(null);
    setShowExpForm(false);
    setExp({ company_name: '', designation: '', start_date: '2024-01', end_date: '', is_current: false, location: '', description: '' });
  };
  const saveExpMut = useMutation({
    mutationFn: () => {
      const payload = {
        ...exp,
        end_date: exp.is_current ? null : (exp.end_date || null),
      };
      return editingExpId
        ? api.put(`/candidates/profile/experiences/${editingExpId}`, payload)
        : api.post('/candidates/profile/experiences', payload);
    },
    onSuccess: (r) => {
      resetExpForm();
      toast(r.message || 'Experience saved', 'success');
      qc.invalidateQueries({ queryKey: ['cand-profile'] });
    },
    onError: (e: any) => toast(e.message, 'error'),
  });
  const delExpMut = useMutation({
    mutationFn: (id: string) => api.del(`/candidates/profile/experiences/${id}`),
    onSuccess: () => {
      toast('Experience removed', 'info');
      qc.invalidateQueries({ queryKey: ['cand-profile'] });
    },
  });
  const addEduMut = useMutation({
    mutationFn: () => api.post('/candidates/profile/education', { ...edu, passing_year: Number(edu.passing_year) }),
    onSuccess: () => { setEdu({ qualification: '', university: '', passing_year: 2022, grade: '' }); toast('Education added', 'success'); qc.invalidateQueries({ queryKey: ['cand-profile'] }); },
  });

  if (!p) return null;

  const sortedExps = [...(p.experiences || [])].sort(
    (a: any, b: any) => Number(!!b.is_current) - Number(!!a.is_current)
  );
  const avatarSrc = resolveAvatar(p.avatar_url);
  const visibilityLabel =
    form.visibility === 'private'
      ? 'Private'
      : form.visibility === 'recruiters_only'
      ? 'Recruiters Only'
      : 'Public';

  return (
    <div className="space-y-5 w-full">
      {/* Sleek LinkedIn-meets-Linear Profile Identity Header */}
      <section
        className="rounded-2xl border overflow-hidden relative"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
      >
        <div
          className="h-1.5 w-full"
          style={{ background: 'linear-gradient(90deg, var(--hs-saffron), var(--hs-jade), var(--hs-orchid))' }}
        />
        <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            {/* Avatar with inline Camera upload badge */}
            <div className="relative shrink-0">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={p.full_name}
                  className="w-20 h-20 rounded-2xl object-cover border-2 bg-white shadow-sm"
                  style={{ borderColor: 'var(--hs-border)' }}
                />
              ) : (
                <div
                  className="w-20 h-20 rounded-2xl flex items-center justify-center text-2xl font-extrabold text-white shadow-sm"
                  style={{ background: 'linear-gradient(135deg, var(--hs-saffron), var(--hs-orchid))' }}
                >
                  {(p.full_name || 'U').slice(0, 2).toUpperCase()}
                </div>
              )}
              <label
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full border-2 flex items-center justify-center cursor-pointer hs-btn-accent shadow-md"
                style={{ borderColor: 'var(--hs-surface-solid)' }}
                title={p.avatar_url ? 'Change photo' : 'Upload photo'}
              >
                <Camera className="w-3.5 h-3.5" />
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setCropFile(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            {/* Identity details */}
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>
                  {p.full_name}
                </h1>
                <Badge tone={form.visibility === 'private' ? 'neutral' : 'jade'} dot>
                  {visibilityLabel}
                </Badge>
              </div>
              <p className="text-sm font-medium truncate" style={{ color: 'var(--hs-muted)' }}>
                {form.headline || form.current_designation || 'Add your professional headline'}
              </p>
              <div className="flex items-center gap-2 flex-wrap text-xs font-medium pt-0.5" style={{ color: 'var(--hs-muted)' }}>
                <span>{form.city || 'Location unset'}</span>
                <span>·</span>
                <span className="font-mono-num">{form.total_experience_years ?? 0} yrs exp</span>
                <span>·</span>
                <span>Notice: {form.notice_period_days ?? 30}d</span>
                {p.avatar_url && (
                  <>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => removePhotoMut.mutate()}
                      className="text-rose-600 font-semibold hover:underline"
                    >
                      Remove photo
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Completion meter + Save CTA */}
          <div className="flex sm:flex-row flex-col md:flex-col items-start sm:items-center md:items-end gap-3 shrink-0">
            <div className="w-44 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span style={{ color: 'var(--hs-muted)' }}>Profile Strength</span>
                <span className="font-mono-num" style={{ color: 'var(--hs-jade)' }}>{p.completion_percentage}%</span>
              </div>
              <ProgressBar value={p.completion_percentage} />
            </div>
            <Button variant="saffron" size="sm" loading={saveMut.isPending} onClick={() => saveMut.mutate()}>
              <Check className="w-3.5 h-3.5" /> Save Changes
            </Button>
          </div>
        </div>

        {/* Pending Google / LinkedIn Photo Confirmation */}
        {pendingPhotoAcct && (pendingPhotoAcct.pending_photo_url || pendingPhotoAcct.picture) && (
          <div
            className="mx-5 mb-5 flex items-center justify-between gap-3 p-3 rounded-xl border flex-wrap"
            style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
          >
            <div className="flex items-center gap-3">
              <img
                src={pendingPhotoAcct.pending_photo_url || pendingPhotoAcct.picture}
                alt={pendingPhotoAcct.provider}
                className="w-10 h-10 rounded-full object-cover border shrink-0"
                style={{ borderColor: 'var(--hs-saffron)' }}
              />
              <div className="text-xs font-bold capitalize" style={{ color: 'var(--hs-ink)' }}>
                Use your {pendingPhotoAcct.provider} profile photo?
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="saffron"
                loading={confirmOAuthPhotoMut.isPending}
                onClick={() => confirmOAuthPhotoMut.mutate({ provider: pendingPhotoAcct.provider, accept: true })}
              >
                <Check className="w-3 h-3" /> Confirm
              </Button>
              <Button
                size="sm"
                variant="outline"
                loading={confirmOAuthPhotoMut.isPending}
                onClick={() => confirmOAuthPhotoMut.mutate({ provider: pendingPhotoAcct.provider, accept: false })}
              >
                <X className="w-3 h-3" /> Skip
              </Button>
            </div>
          </div>
        )}

        {/* Horizontal Section Tabs */}
        <div
          className="px-5 border-t flex items-center gap-1 overflow-x-auto no-scrollbar"
          style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}
        >
          {([
            { id: 'overview', label: 'Overview & Details' },
            { id: 'experience', label: `Work Experience (${sortedExps.length})` },
            { id: 'skills', label: `Skills (${(p.skills || []).length})` },
            { id: 'education', label: `Education (${(p.education || []).length})` },
          ] as { id: 'overview' | 'experience' | 'skills' | 'education'; label: string }[]).map((t) => {
            const active = sectionTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSectionTab(t.id)}
                className="px-3.5 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition"
                style={{
                  borderColor: active ? 'var(--hs-saffron)' : 'transparent',
                  color: active ? 'var(--hs-ink)' : 'var(--hs-muted)',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: Overview & Details */}
      {sectionTab === 'overview' && (
        <Card className="p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold" style={{ color: 'var(--hs-ink)' }}>Personal &amp; Professional Details</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
              Keep your headline, summary, and links current to improve recruiter discovery.
            </p>
          </div>
          <div className="space-y-4">
            <Input label="Professional Headline" value={form.headline || ''} onChange={(e) => setForm({ ...form, headline: e.target.value })} />
            <Textarea label="Career Summary" rows={4} value={form.summary || ''} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Input label="Current Employer" value={form.current_employer || ''} onChange={(e) => setForm({ ...form, current_employer: e.target.value })} />
              <Input label="Current Designation" value={form.current_designation || ''} onChange={(e) => setForm({ ...form, current_designation: e.target.value })} />
              <Input label="City" value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              <Input label="Total Experience (yrs)" type="number" step="0.5" value={form.total_experience_years ?? 0} onChange={(e) => setForm({ ...form, total_experience_years: Number(e.target.value) })} />
              <Input label="Notice Period (days)" type="number" value={form.notice_period_days ?? 30} onChange={(e) => setForm({ ...form, notice_period_days: Number(e.target.value) })} />
              <Select label="Profile Visibility" value={form.visibility || 'public'} onChange={(e) => setForm({ ...form, visibility: e.target.value })} options={[
                { value: 'public', label: 'Public Marketplace' },
                { value: 'recruiters_only', label: 'Verified Recruiters Only' },
                { value: 'private', label: 'Private (Hidden from search)' },
              ]} />
            </div>
            <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
              <Input label="GitHub URL" placeholder="https://github.com/..." value={form.github_url || ''} onChange={(e) => setForm({ ...form, github_url: e.target.value })} />
              <Input label="LinkedIn URL" placeholder="https://linkedin.com/in/..." value={form.linkedin_url || ''} onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })} />
            </div>
            <div className="flex justify-end pt-2">
              <Button variant="saffron" loading={saveMut.isPending} onClick={() => saveMut.mutate()}>
                <Check className="w-4 h-4" /> Save Profile Changes
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* TAB 2: Full-Width Work Experience Timeline */}
      {sectionTab === 'experience' && (
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--hs-ink)' }}>
                <Building2 className="w-4 h-4" style={{ color: 'var(--hs-saffron)' }} /> Work Experience (Current &amp; Previous)
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                Document your current role and all previous companies with dates and impact.
              </p>
            </div>
            <Button
              size="sm"
              variant="saffron"
              onClick={() => {
                if (showExpForm && !editingExpId) resetExpForm();
                else {
                  setEditingExpId(null);
                  setExp({ company_name: '', designation: '', start_date: '2024-01', end_date: '', is_current: false, location: '', description: '' });
                  setShowExpForm(true);
                }
              }}
            >
              <Plus className="w-3.5 h-3.5" /> {showExpForm && !editingExpId ? 'Close Form' : 'Add Company'}
            </Button>
          </div>

          {showExpForm && (
            <div className="p-4 rounded-xl border space-y-3" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--hs-ink)' }}>
                {editingExpId ? 'Edit Company Details' : 'Add Current or Previous Company'}
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <Input label="Company Name *" placeholder="e.g. Infosys" value={exp.company_name} onChange={(e) => setExp({ ...exp, company_name: e.target.value })} />
                <Input label="Designation / Role *" placeholder="e.g. Senior Engineer" value={exp.designation} onChange={(e) => setExp({ ...exp, designation: e.target.value })} />
                <Input label="Location" placeholder="e.g. Bengaluru" value={exp.location} onChange={(e) => setExp({ ...exp, location: e.target.value })} />
                <Input label="Start Date (YYYY-MM)" value={exp.start_date} onChange={(e) => setExp({ ...exp, start_date: e.target.value })} />
                <Input
                  label="End Date (YYYY-MM)"
                  disabled={exp.is_current}
                  value={exp.is_current ? 'Present' : exp.end_date}
                  onChange={(e) => setExp({ ...exp, end_date: e.target.value })}
                />
                <label className="flex items-center gap-2 text-xs font-semibold pt-6 px-1">
                  <input
                    type="checkbox"
                    checked={exp.is_current}
                    onChange={(e) => setExp({ ...exp, is_current: e.target.checked, end_date: e.target.checked ? '' : exp.end_date })}
                  />
                  Currently working here
                </label>
              </div>
              <Textarea
                label="Responsibilities & Achievements"
                placeholder="Key responsibilities, achievements, tech stack used..."
                rows={3}
                value={exp.description}
                onChange={(e) => setExp({ ...exp, description: e.target.value })}
              />
              <div className="flex gap-2 justify-end">
                <Button size="sm" variant="outline" onClick={resetExpForm}>Cancel</Button>
                <Button
                  size="sm"
                  variant="saffron"
                  loading={saveExpMut.isPending}
                  onClick={() => exp.company_name.trim() && exp.designation.trim() && saveExpMut.mutate()}
                >
                  {editingExpId ? 'Update Company' : 'Save Company'}
                </Button>
              </div>
            </div>
          )}

          {sortedExps.length === 0 ? (
            <p className="text-xs py-6 text-center" style={{ color: 'var(--hs-muted)' }}>
              No work history added yet. Click <strong>+ Add Company</strong> above to get started.
            </p>
          ) : (
            <div className="relative pl-6 space-y-4">
              <span
                className="absolute left-[9px] top-2 bottom-2 w-px"
                style={{ backgroundColor: 'var(--hs-border)' }}
              />
              {sortedExps.map((e: any) => (
                <div key={e.id} className="relative">
                  <span
                    className="absolute -left-6 top-3 w-4 h-4 rounded-full border-2"
                    style={{
                      backgroundColor: e.is_current ? 'var(--hs-jade)' : 'var(--hs-surface-solid)',
                      borderColor: e.is_current ? 'var(--hs-jade)' : 'var(--hs-border)',
                    }}
                  />
                  <div
                    className="p-4 rounded-xl border text-xs space-y-1.5"
                    style={{
                      borderColor: e.is_current ? 'var(--hs-jade)' : 'var(--hs-border)',
                      backgroundColor: 'var(--hs-surface-solid)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold" style={{ color: 'var(--hs-ink)' }}>{e.designation}</span>
                          <Badge tone={e.is_current ? 'jade' : 'neutral'} dot={!!e.is_current}>
                            {e.is_current ? 'Current Company' : 'Previous'}
                          </Badge>
                        </div>
                        <div className="font-semibold mt-0.5" style={{ color: 'var(--hs-ink)' }}>
                          {e.company_name}{e.location ? ` · ${e.location}` : ''}
                        </div>
                        <div className="font-mono-num text-[11px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                          {e.start_date} – {e.is_current ? 'Present' : e.end_date || 'N/A'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExpId(e.id);
                            setShowExpForm(true);
                            setExp({
                              company_name: e.company_name || '',
                              designation: e.designation || '',
                              start_date: e.start_date || '',
                              end_date: e.end_date || '',
                              is_current: !!e.is_current,
                              location: e.location || '',
                              description: e.description || '',
                            });
                          }}
                          className="p-1.5 rounded-lg border hover:bg-black/5"
                          style={{ borderColor: 'var(--hs-border)' }}
                          title="Edit company"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => delExpMut.mutate(e.id)}
                          className="p-1.5 rounded-lg border hover:bg-rose-500/10"
                          style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-rose)' }}
                          title="Delete company"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {e.description && (
                      <p className="pt-1 leading-relaxed whitespace-pre-line" style={{ color: 'var(--hs-muted)' }}>
                        {e.description}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* TAB 3: Skills */}
      {sectionTab === 'skills' && (
        <Card className="p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold" style={{ color: 'var(--hs-ink)' }}>Technical &amp; Core Skills</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
              Skills power transparent job-compatibility matching across the marketplace.
            </p>
          </div>
          <form
            className="flex gap-2 max-w-md"
            onSubmit={(e) => { e.preventDefault(); if (skillName.trim()) addSkillMut.mutate(); }}
          >
            <Input placeholder="Add skill (e.g. FastAPI, React, AWS)" value={skillName} onChange={(e) => setSkillName(e.target.value)} />
            <Button type="submit" variant="saffron" size="sm"><Plus className="w-4 h-4" /> Add</Button>
          </form>
          <div className="flex flex-wrap gap-2 pt-2">
            {(p.skills || []).map((s: any) => (
              <span
                key={s.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border"
                style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              >
                {s.name}
                <button
                  type="button"
                  onClick={() => delSkillMut.mutate(s.id)}
                  className="hover:text-rose-600 transition"
                  title="Remove skill"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </Card>
      )}

      {/* TAB 4: Education */}
      {sectionTab === 'education' && (
        <Card className="p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold" style={{ color: 'var(--hs-ink)' }}>Education</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
              Degrees, universities, graduation years, and grades.
            </p>
          </div>
          {(p.education || []).length > 0 && (
            <div className="grid sm:grid-cols-2 gap-3">
              {(p.education || []).map((ed: any) => (
                <div key={ed.id} className="p-4 rounded-xl border text-xs space-y-0.5" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                  <div className="text-sm font-bold" style={{ color: 'var(--hs-ink)' }}>{ed.qualification}</div>
                  <div className="font-semibold" style={{ color: 'var(--hs-ink)' }}>{ed.university}</div>
                  <div className="font-mono-num" style={{ color: 'var(--hs-muted)' }}>
                    Class of {ed.passing_year}{ed.grade ? ` · ${ed.grade}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="pt-3 border-t space-y-3" style={{ borderColor: 'var(--hs-border)' }}>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Add Education</div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Input placeholder="Degree (e.g. B.Tech CS)" value={edu.qualification} onChange={(e) => setEdu({ ...edu, qualification: e.target.value })} />
              <Input placeholder="University / College" value={edu.university} onChange={(e) => setEdu({ ...edu, university: e.target.value })} />
              <Input placeholder="Year" type="number" value={edu.passing_year} onChange={(e) => setEdu({ ...edu, passing_year: Number(e.target.value) })} />
              <Input placeholder="Grade / CGPA" value={edu.grade} onChange={(e) => setEdu({ ...edu, grade: e.target.value })} />
            </div>
            <Button size="sm" variant="saffron" onClick={() => edu.qualification && edu.university && addEduMut.mutate()}>
              <Plus className="w-3.5 h-3.5" /> Add Education
            </Button>
          </div>
        </Card>
      )}

      <ProfilePhotoCropModal
        file={cropFile}
        busy={photoMut.isPending}
        onCancel={() => setCropFile(null)}
        onConfirm={(croppedFile) => photoMut.mutate(croppedFile)}
      />
    </div>
  );
};

export const ResumeManagerPage: React.FC = () => {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [activeDocTab, setActiveDocTab] = useState<'resume' | 'cover_letter'>('resume');
  const [toolMode, setToolMode] = useState<'upload' | 'write'>('upload');
  const resumesQ = useQuery({ queryKey: ['cand-resumes'], queryFn: () => api.get('/candidates/resumes') });
  const [title, setTitle] = useState('My 2026 Resume');
  const [file, setFile] = useState<File | null>(null);
  const [builder, setBuilder] = useState({ title: 'Built Resume 2026', name: '', headline: '', skills: 'Python, React, PostgreSQL', summary: '' });

  // Cover Letter state
  const [coverTitle, setCoverTitle] = useState('My Cover Letter 2026');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverDraft, setCoverDraft] = useState({
    title: 'General Software Engineer Cover Letter',
    target_role: '',
    body: '',
  });

  const allDocs: any[] = resumesQ.data?.data || [];
  const resumes = allDocs.filter((d) => (d.doc_type || 'resume') === 'resume');
  const coverLetters = allDocs.filter((d) => d.doc_type === 'cover_letter');
  const bestScore = resumes.reduce((mx, r) => Math.max(mx, r.resume_score || 0), 0);

  const uploadMut = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Choose a PDF, DOC, DOCX, or TXT file');
      const fd = new FormData();
      fd.append('title', title);
      fd.append('is_primary', 'true');
      fd.append('doc_type', 'resume');
      fd.append('file', file);
      return api.post('/candidates/resumes/upload', fd);
    },
    onSuccess: (r) => { toast(`Uploaded! Resume score: ${r.data.resume_score}/100`, 'success'); setFile(null); qc.invalidateQueries({ queryKey: ['cand-resumes'] }); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const uploadCoverMut = useMutation({
    mutationFn: async () => {
      if (!coverFile) throw new Error('Choose a PDF, DOC, DOCX, or TXT cover letter');
      const fd = new FormData();
      fd.append('title', coverTitle);
      fd.append('is_primary', 'false');
      fd.append('doc_type', 'cover_letter');
      fd.append('file', coverFile);
      return api.post('/candidates/resumes/upload', fd);
    },
    onSuccess: () => { toast('Cover letter uploaded!', 'success'); setCoverFile(null); qc.invalidateQueries({ queryKey: ['cand-resumes'] }); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const buildMut = useMutation({
    mutationFn: () => api.post('/candidates/resumes/builder', {
      title: builder.title, is_primary: true, doc_type: 'resume',
      builder_data: { name: builder.name, headline: builder.headline, skills: builder.skills.split(',').map((s) => s.trim()), summary: builder.summary },
    }),
    onSuccess: (r) => { toast(`Builder resume saved (${r.data.resume_score}/100)`, 'success'); qc.invalidateQueries({ queryKey: ['cand-resumes'] }); },
  });

  const saveCoverDraftMut = useMutation({
    mutationFn: () => api.post('/candidates/resumes/builder', {
      title: coverDraft.title, is_primary: false, doc_type: 'cover_letter',
      builder_data: { target_role: coverDraft.target_role, content: coverDraft.body },
    }),
    onSuccess: () => {
      toast('Cover letter saved!', 'success');
      setCoverDraft({ title: 'General Software Engineer Cover Letter', target_role: '', body: '' });
      qc.invalidateQueries({ queryKey: ['cand-resumes'] });
    },
  });

  const delDocMut = useMutation({
    mutationFn: (id: string) => api.del(`/candidates/resumes/${id}`),
    onSuccess: () => { toast('Document removed', 'info'); qc.invalidateQueries({ queryKey: ['cand-resumes'] }); },
  });

  const handleDownload = async (id: string, name: string, source?: string) => {
    const res = await fetch(`${API_BASE}/candidates/resumes/${id}/download`, { headers: { Authorization: `Bearer ${getAccessToken()}` } });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}.${source?.includes('builder') ? 'txt' : 'pdf'}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 w-full">
      {/* Clean Header + Live Summary Stats */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-saffron)' }}>
            Document Vault
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>
            Resumes, CVs &amp; Cover Letters
          </h1>
          <p className="text-xs sm:text-[13px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>
            Upload, parse skills, build versions, and keep reusable cover letters ready for one-click apply.
          </p>
        </div>

        <div
          className="inline-flex items-center divide-x rounded-xl border overflow-hidden shrink-0"
          style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
        >
          <div className="px-4 py-2 text-center" style={{ borderColor: 'var(--hs-border)' }}>
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Resumes</div>
            <div className="text-lg font-extrabold font-mono-num" style={{ color: 'var(--hs-ink)' }}>{resumes.length}</div>
          </div>
          <div className="px-4 py-2 text-center" style={{ borderColor: 'var(--hs-border)' }}>
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Cover Letters</div>
            <div className="text-lg font-extrabold font-mono-num" style={{ color: 'var(--hs-ink)' }}>{coverLetters.length}</div>
          </div>
          <div className="px-4 py-2 text-center" style={{ borderColor: 'var(--hs-border)' }}>
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Top Score</div>
            <div className="text-lg font-extrabold font-mono-num" style={{ color: 'var(--hs-jade)' }}>{bestScore}/100</div>
          </div>
        </div>
      </header>

      {/* Primary Doc Type Switcher */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="inline-flex rounded-xl p-1 border" style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}>
          <button
            type="button"
            onClick={() => setActiveDocTab('resume')}
            className="px-4 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5"
            style={activeDocTab === 'resume' ? { backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)' } : { color: 'var(--hs-muted)' }}
          >
            <FileText className="w-3.5 h-3.5" /> Resumes / CVs ({resumes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveDocTab('cover_letter')}
            className="px-4 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5"
            style={activeDocTab === 'cover_letter' ? { backgroundColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)' } : { color: 'var(--hs-muted)' }}
          >
            <Sparkles className="w-3.5 h-3.5" /> Cover Letters ({coverLetters.length})
          </button>
        </div>
      </div>

      {/* 2-Column Document Studio */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left Action Panel (5 cols) */}
        <Card className="lg:col-span-5 p-5 space-y-4 lg:sticky lg:top-[128px]">
          <div className="flex rounded-lg p-0.5 border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            <button
              type="button"
              onClick={() => setToolMode('upload')}
              className="flex-1 py-1.5 rounded-md text-xs font-bold transition inline-flex items-center justify-center gap-1.5"
              style={toolMode === 'upload' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 2px rgba(0,0,0,0.08)' } : { color: 'var(--hs-muted)' }}
            >
              <Upload className="w-3.5 h-3.5" /> Upload File
            </button>
            <button
              type="button"
              onClick={() => setToolMode('write')}
              className="flex-1 py-1.5 rounded-md text-xs font-bold transition inline-flex items-center justify-center gap-1.5"
              style={toolMode === 'write' ? { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', boxShadow: '0 1px 2px rgba(0,0,0,0.08)' } : { color: 'var(--hs-muted)' }}
            >
              <Sparkles className="w-3.5 h-3.5" /> {activeDocTab === 'resume' ? 'Quick Builder' : 'Write Draft'}
            </button>
          </div>

          {activeDocTab === 'resume' ? (
            toolMode === 'upload' ? (
              <div className="space-y-4">
                <Input label="Version Label" value={title} onChange={(e) => setTitle(e.target.value)} />
                <label
                  className="block rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition hover:border-[var(--hs-saffron)]"
                  style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}
                >
                  <Upload className="w-6 h-6 mx-auto mb-2" style={{ color: 'var(--hs-saffron)' }} />
                  <div className="text-xs font-bold" style={{ color: 'var(--hs-ink)' }}>
                    {file ? file.name : 'Click to choose PDF, DOC, DOCX, or TXT'}
                  </div>
                  <div className="text-[11px] mt-1" style={{ color: 'var(--hs-muted)' }}>
                    {file ? `${Math.round(file.size / 1024)} KB selected` : 'Automatic skill extraction & safety scan included'}
                  </div>
                  <input type="file" accept=".pdf,.doc,.docx,.txt" onChange={(e) => setFile(e.target.files?.[0] || null)} className="hidden" />
                </label>
                <Button variant="saffron" className="w-full" loading={uploadMut.isPending} onClick={() => uploadMut.mutate()}>
                  <Upload className="w-4 h-4" /> Upload &amp; Analyze Resume
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <Input label="Resume Title" value={builder.title} onChange={(e) => setBuilder({ ...builder, title: e.target.value })} />
                <div className="grid grid-cols-2 gap-2.5">
                  <Input label="Full Name" placeholder="Your name" value={builder.name} onChange={(e) => setBuilder({ ...builder, name: e.target.value })} />
                  <Input label="Headline" placeholder="Role title" value={builder.headline} onChange={(e) => setBuilder({ ...builder, headline: e.target.value })} />
                </div>
                <Input label="Skills (comma-separated)" value={builder.skills} onChange={(e) => setBuilder({ ...builder, skills: e.target.value })} />
                <Textarea label="Impact Summary" placeholder="Highlight your key achievements and stack..." rows={4} value={builder.summary} onChange={(e) => setBuilder({ ...builder, summary: e.target.value })} />
                <Button variant="saffron" className="w-full" loading={buildMut.isPending} onClick={() => buildMut.mutate()}>
                  Save Built Resume
                </Button>
              </div>
            )
          ) : toolMode === 'upload' ? (
            <div className="space-y-4">
              <Input label="Cover Letter Title" value={coverTitle} onChange={(e) => setCoverTitle(e.target.value)} />
              <label
                className="block rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition hover:border-[var(--hs-saffron)]"
                style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}
              >
                <Upload className="w-6 h-6 mx-auto mb-2" style={{ color: 'var(--hs-saffron)' }} />
                <div className="text-xs font-bold" style={{ color: 'var(--hs-ink)' }}>
                  {coverFile ? coverFile.name : 'Choose cover letter (PDF, DOC, DOCX, TXT)'}
                </div>
                <div className="text-[11px] mt-1" style={{ color: 'var(--hs-muted)' }}>
                  Never overwrites your primary resume
                </div>
                <input type="file" accept=".pdf,.doc,.docx,.txt" onChange={(e) => setCoverFile(e.target.files?.[0] || null)} className="hidden" />
              </label>
              <Button variant="saffron" className="w-full" loading={uploadCoverMut.isPending} onClick={() => uploadCoverMut.mutate()}>
                <Upload className="w-4 h-4" /> Upload Cover Letter
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <Input label="Title" value={coverDraft.title} onChange={(e) => setCoverDraft({ ...coverDraft, title: e.target.value })} />
              <Input label="Target Role (optional)" placeholder="Senior Full-Stack Engineer" value={coverDraft.target_role} onChange={(e) => setCoverDraft({ ...coverDraft, target_role: e.target.value })} />
              <Textarea
                label="Cover Letter Message"
                placeholder="Dear Hiring Team, I am excited to apply because..."
                rows={6}
                value={coverDraft.body}
                onChange={(e) => setCoverDraft({ ...coverDraft, body: e.target.value })}
              />
              <Button
                variant="saffron"
                className="w-full"
                loading={saveCoverDraftMut.isPending}
                onClick={() => coverDraft.body.trim() ? saveCoverDraftMut.mutate() : toast('Enter your cover letter text first', 'info')}
              >
                Save Cover Letter
              </Button>
            </div>
          )}
        </Card>

        {/* Right Saved Vault (7 cols) */}
        <div className="lg:col-span-7 space-y-3.5">
          {activeDocTab === 'resume' ? (
            resumes.length === 0 ? (
              <Card className="p-10 text-center space-y-2">
                <FileText className="w-8 h-8 mx-auto opacity-40" />
                <div className="text-sm font-bold">No resumes yet</div>
                <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Upload a PDF/DOCX or craft one using the Quick Builder on the left.</p>
              </Card>
            ) : resumes.map((r: any) => (
              <Card key={r.id} className="p-5 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
                      style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-saffron)' }}
                    >
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-sm truncate" style={{ color: 'var(--hs-ink)' }}>{r.title}</h4>
                        {r.is_primary && <Badge tone="jade" dot>Primary</Badge>}
                      </div>
                      <div className="text-[11px] font-medium mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                        {r.source} · Version {r.current_version}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className="font-mono-num text-xs font-extrabold px-2.5 py-1 rounded-lg border"
                      style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-jade)' }}
                    >
                      {r.resume_score}/100
                    </span>
                    <Button variant="outline" size="sm" onClick={() => handleDownload(r.id, r.title, r.source)}>
                      <Download className="w-3.5 h-3.5" />
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => delDocMut.mutate(r.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, r.resume_score || 0)}%`, backgroundColor: 'var(--hs-jade)' }} />
                </div>
                {r.extraction && (
                  <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--hs-border)' }}>
                    <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>
                      Extracted Skills · {r.extraction.provider}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(r.extraction.extracted_skills || []).map((s: string) => <Badge key={s} tone="indigo">{s}</Badge>)}
                    </div>
                    {(r.extraction.improvement_suggestions || []).length > 0 && (
                      <ul className="text-xs list-disc pl-4 space-y-1 pt-1" style={{ color: 'var(--hs-muted)' }}>
                        {r.extraction.improvement_suggestions.map((tip: string, i: number) => <li key={i}>{tip}</li>)}
                      </ul>
                    )}
                  </div>
                )}
              </Card>
            ))
          ) : coverLetters.length === 0 ? (
            <Card className="p-10 text-center space-y-2">
              <Sparkles className="w-8 h-8 mx-auto opacity-40" />
              <div className="text-sm font-bold">No cover letters yet</div>
              <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>Upload a file or write a reusable cover letter draft on the left.</p>
            </Card>
          ) : coverLetters.map((cl: any) => (
            <Card key={cl.id} className="p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-bold text-sm truncate" style={{ color: 'var(--hs-ink)' }}>{cl.title}</h4>
                    <Badge tone="indigo">Cover Letter</Badge>
                  </div>
                  {cl.builder_data?.target_role && (
                    <div className="text-[11px] mt-0.5" style={{ color: 'var(--hs-muted)' }}>Target Role: {cl.builder_data.target_role}</div>
                  )}
                </div>
                <div className="flex gap-1.5 shrink-0">
                  {cl.builder_data?.content && (
                    <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(cl.builder_data.content); toast('Cover letter copied!', 'success'); }}>
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => handleDownload(cl.id, cl.title, cl.source)}>
                    <Download className="w-3.5 h-3.5" />
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => delDocMut.mutate(cl.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
              {cl.builder_data?.content && (
                <p className="text-xs whitespace-pre-line p-3.5 rounded-xl border leading-relaxed" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}>
                  {cl.builder_data.content}
                </p>
              )}
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};
