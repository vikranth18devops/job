import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Award, Building2, Camera, Check, CheckCircle2, Circle, Copy, ExternalLink,
  FolderGit2, Globe, GraduationCap, ImagePlus, Link2, MapPin, Pencil, Plus, Printer,
  ShieldCheck, SlidersHorizontal, Sparkles, Trash2, User, Wrench, X,
} from 'lucide-react';
import {
  api, API_BASE, Badge, Button, Card, Input, ProgressBar, Select, Textarea,
  useAuth, useTheme, useToast,
} from '@hiresphere/shared-ui';
import { ProfilePhotoCropModal } from '../components/ProfilePhotoCropModal';

type SectionId =
  | 'overview'
  | 'experience'
  | 'skills'
  | 'education'
  | 'projects'
  | 'certifications'
  | 'preferences';

function resolveAvatar(url?: string | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  if (url.startsWith('/api/')) return `${API_BASE.replace(/\/api\/v1\/?$/, '')}${url}`;
  return url;
}

export const ProfilePage: React.FC = () => {
  const { toast } = useToast();
  const { refreshUser } = useAuth();
  const { skinMeta } = useTheme();
  const qc = useQueryClient();

  const profQ = useQuery({ queryKey: ['cand-profile'], queryFn: () => api.get('/candidates/profile') });
  const linkedQ = useQuery({ queryKey: ['cand-oauth-linked'], queryFn: () => api.get('/auth/oauth/linked') });
  const p = profQ.data?.data;
  const linkedAccounts: any[] = linkedQ.data?.data || [];
  const pendingPhotoAcct = linkedAccounts.find((a) => a.pending_photo_url || (a.picture && a.photo_confirmed === false));

  const [active, setActive] = useState<SectionId>('overview');
  const [cropFile, setCropFile] = useState<File | null>(null);

  // Overview / Personal form
  const [form, setForm] = useState<any>({});
  const [languagesText, setLanguagesText] = useState('');
  const [achievementsText, setAchievementsText] = useState('');

  // Skills form
  const [skillForm, setSkillForm] = useState({ name: '', skill_type: 'technical', proficiency: 'advanced', years: 2 });

  // Experience form
  const [showExpForm, setShowExpForm] = useState(false);
  const [editingExpId, setEditingExpId] = useState<string | null>(null);
  const [exp, setExp] = useState({
    company_name: '', designation: '', start_date: '2024-01', end_date: '',
    is_current: false, location: '', description: '',
  });

  // Education form
  const [edu, setEdu] = useState({ qualification: '', field_of_study: '', university: '', college: '', passing_year: 2022, grade: '' });

  // Projects form
  const [proj, setProj] = useState({ title: '', description: '', tech_stack: '', project_url: '' });

  // Certifications form
  const [cert, setCert] = useState({ name: '', issuer: '', issue_year: 2025, credential_url: '' });

  // Job Preferences form
  const [pref, setPref] = useState({
    desired_designation: '',
    desired_industry: '',
    desired_locations: '',
    expected_salary_min: 1200000,
    expected_salary_max: 2400000,
    currency: 'INR',
    employment_types: ['full_time'] as string[],
    work_modes: ['hybrid', 'remote'] as string[],
    open_to_relocate: true,
    notice_period_days: 30,
  });

  useEffect(() => {
    if (!p) return;
    setForm({
      headline: p.headline || '',
      summary: p.summary || '',
      city: p.city || '',
      country: p.country || 'India',
      total_experience_years: p.total_experience_years ?? 0,
      current_employer: p.current_employer || '',
      current_designation: p.current_designation || '',
      notice_period_days: p.notice_period_days ?? 30,
      availability: p.availability || 'Immediate',
      portfolio_url: p.portfolio_url || '',
      github_url: p.github_url || '',
      linkedin_url: p.linkedin_url || '',
      website_url: p.website_url || '',
      visibility: p.visibility || 'public',
    });
    setLanguagesText((p.languages || []).join(', '));
    setAchievementsText((p.achievements || []).join('\n'));
    if (p.preferences) {
      setPref({
        desired_designation: p.preferences.desired_designation || '',
        desired_industry: p.preferences.desired_industry || '',
        desired_locations: (p.preferences.desired_locations || []).join(', '),
        expected_salary_min: p.preferences.expected_salary_min ?? 1200000,
        expected_salary_max: p.preferences.expected_salary_max ?? 2400000,
        currency: p.preferences.currency || 'INR',
        employment_types: p.preferences.employment_types || ['full_time'],
        work_modes: p.preferences.work_modes || ['hybrid'],
        open_to_relocate: p.preferences.open_to_relocate ?? true,
        notice_period_days: p.preferences.notice_period_days ?? 30,
      });
    }
  }, [p]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['cand-profile'] });
    qc.invalidateQueries({ queryKey: ['cand-dash'] });
  };

  const saveMut = useMutation({
    mutationFn: () =>
      api.put('/candidates/profile', {
        ...form,
        languages: languagesText.split(',').map((s) => s.trim()).filter(Boolean),
        achievements: achievementsText.split('\n').map((s) => s.trim()).filter(Boolean),
      }),
    onSuccess: () => { toast('Profile saved!', 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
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
      qc.invalidateQueries({ queryKey: ['cand-dash'] });
      qc.invalidateQueries({ queryKey: ['cand-profile'] });
      qc.invalidateQueries({ queryKey: ['cand-rec'] });
      qc.invalidateQueries({ queryKey: ['cand-apps'] });
      invalidate();
      await refreshUser();
    },
    onError: (e: any) => toast(e.message || 'Upload failed', 'error'),
  });

  const removePhotoMut = useMutation({
    mutationFn: () => api.del('/candidates/profile/photo'),
    onSuccess: async () => {
      toast('Profile photo removed', 'info');
      localStorage.setItem('hs_avatar_changed', String(Date.now()));
      qc.invalidateQueries({ queryKey: ['cand-dash'] });
      qc.invalidateQueries({ queryKey: ['cand-profile'] });
      invalidate();
      await refreshUser();
    },
  });

  const coverMut = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return api.post('/candidates/profile/cover', fd);
    },
    onSuccess: (r) => {
      toast(r.message || 'Background photo updated!', 'success');
      invalidate();
    },
    onError: (e: any) => toast(e.message || 'Cover upload failed', 'error'),
  });

  const removeCoverMut = useMutation({
    mutationFn: () => api.del('/candidates/profile/cover'),
    onSuccess: () => {
      toast('Background photo removed', 'info');
      invalidate();
    },
  });

  const confirmOAuthPhotoMut = useMutation({
    mutationFn: ({ provider, accept }: { provider: string; accept: boolean }) =>
      api.post('/auth/oauth/confirm-photo', { provider, accept }),
    onSuccess: async (r) => {
      toast(r.message, 'success');
      invalidate();
      qc.invalidateQueries({ queryKey: ['cand-oauth-linked'] });
      await refreshUser();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const addSkillMut = useMutation({
    mutationFn: () => api.post('/candidates/profile/skills', {
      name: skillForm.name.trim(),
      skill_type: skillForm.skill_type,
      proficiency: skillForm.proficiency,
      years: Number(skillForm.years) || 1,
    }),
    onSuccess: () => { setSkillForm({ ...skillForm, name: '' }); toast('Skill added', 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const delSkillMut = useMutation({
    mutationFn: (id: string) => api.del(`/candidates/profile/skills/${id}`),
    onSuccess: () => invalidate(),
  });

  const resetExpForm = () => {
    setEditingExpId(null);
    setShowExpForm(false);
    setExp({ company_name: '', designation: '', start_date: '2024-01', end_date: '', is_current: false, location: '', description: '' });
  };

  const saveExpMut = useMutation({
    mutationFn: () => {
      const payload = { ...exp, end_date: exp.is_current ? null : (exp.end_date || null) };
      return editingExpId
        ? api.put(`/candidates/profile/experiences/${editingExpId}`, payload)
        : api.post('/candidates/profile/experiences', payload);
    },
    onSuccess: (r) => { resetExpForm(); toast(r.message || 'Experience saved', 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const delExpMut = useMutation({
    mutationFn: (id: string) => api.del(`/candidates/profile/experiences/${id}`),
    onSuccess: () => { toast('Experience removed', 'info'); invalidate(); },
  });

  const addEduMut = useMutation({
    mutationFn: () => api.post('/candidates/profile/education', {
      qualification: edu.qualification.trim(),
      field_of_study: edu.field_of_study || null,
      university: edu.university.trim(),
      college: edu.college || null,
      passing_year: Number(edu.passing_year) || null,
      grade: edu.grade || null,
    }),
    onSuccess: () => {
      setEdu({ qualification: '', field_of_study: '', university: '', college: '', passing_year: 2022, grade: '' });
      toast('Education added', 'success');
      invalidate();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const addProjMut = useMutation({
    mutationFn: () => api.post('/candidates/profile/projects', {
      title: proj.title.trim(),
      description: proj.description || null,
      tech_stack: proj.tech_stack.split(',').map((s) => s.trim()).filter(Boolean),
      project_url: proj.project_url || null,
    }),
    onSuccess: () => {
      setProj({ title: '', description: '', tech_stack: '', project_url: '' });
      toast('Project added!', 'success');
      invalidate();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const addCertMut = useMutation({
    mutationFn: () => api.post('/candidates/profile/certifications', {
      name: cert.name.trim(),
      issuer: cert.issuer.trim(),
      issue_year: Number(cert.issue_year) || null,
      credential_url: cert.credential_url || null,
    }),
    onSuccess: () => {
      setCert({ name: '', issuer: '', issue_year: 2025, credential_url: '' });
      toast('Certification added!', 'success');
      invalidate();
    },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const savePrefMut = useMutation({
    mutationFn: () => api.put('/candidates/profile/preferences', {
      ...pref,
      desired_locations: pref.desired_locations.split(',').map((s) => s.trim()).filter(Boolean),
      expected_salary_min: Number(pref.expected_salary_min) || null,
      expected_salary_max: Number(pref.expected_salary_max) || null,
      notice_period_days: Number(pref.notice_period_days) || 30,
    }),
    onSuccess: () => { toast('Job preferences saved!', 'success'); invalidate(); },
    onError: (e: any) => toast(e.message, 'error'),
  });

  const toggleMulti = (field: 'employment_types' | 'work_modes', val: string) => {
    setPref((prev) => ({
      ...prev,
      [field]: prev[field].includes(val) ? prev[field].filter((x) => x !== val) : [...prev[field], val],
    }));
  };

  if (!p) return null;

  const avatarSrc = resolveAvatar(p.avatar_url);
  const coverSrc = resolveAvatar(p.cover_url);
  const sortedExps = [...(p.experiences || [])].sort(
    (a: any, b: any) => Number(!!b.is_current) - Number(!!a.is_current)
  );
  const techSkills = (p.skills || []).filter((s: any) => s.skill_type !== 'soft');
  const softSkills = (p.skills || []).filter((s: any) => s.skill_type === 'soft');
  const projects: any[] = p.projects || [];
  const certs: any[] = p.certifications || [];

  const checklist: { label: string; done: boolean; target: SectionId }[] = [
    { label: 'Profile photo uploaded', done: !!avatarSrc, target: 'overview' },
    { label: 'Headline & career summary', done: !!p.headline && !!p.summary, target: 'overview' },
    { label: 'Work experience added', done: sortedExps.length > 0, target: 'experience' },
    { label: 'At least 3 skills listed', done: (p.skills || []).length >= 3, target: 'skills' },
    { label: 'Education details', done: (p.education || []).length > 0, target: 'education' },
    { label: 'Portfolio project added', done: projects.length > 0, target: 'projects' },
    { label: 'Job preferences configured', done: !!p.preferences, target: 'preferences' },
  ];

  const navItems: { id: SectionId; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'overview', label: 'Overview & Bio', icon: <User className="w-4 h-4" /> },
    { id: 'experience', label: 'Work Experience', icon: <Building2 className="w-4 h-4" />, count: sortedExps.length },
    { id: 'skills', label: 'Skills & Stack', icon: <Wrench className="w-4 h-4" />, count: (p.skills || []).length },
    { id: 'education', label: 'Education', icon: <GraduationCap className="w-4 h-4" />, count: (p.education || []).length },
    { id: 'projects', label: 'Projects', icon: <FolderGit2 className="w-4 h-4" />, count: projects.length },
    { id: 'certifications', label: 'Certifications', icon: <Award className="w-4 h-4" />, count: certs.length },
    { id: 'preferences', label: 'Job Preferences', icon: <SlidersHorizontal className="w-4 h-4" /> },
  ];

  const copyRef = () => {
    if (!p.referral_code) return;
    navigator.clipboard?.writeText(p.referral_code);
    toast(`Referral code ${p.referral_code} copied!`, 'success');
  };

  return (
    <div className="space-y-5 w-full">
      {/* FULL-WIDTH HERO COVER PROFILE CARD (aligned flush with header) */}
      <section
        className="rounded-2xl border overflow-hidden"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
      >
        {/* Subtle branded cover strip OR uploaded background photo */}
        <div
          className="h-32 sm:h-40 w-full relative overflow-hidden"
          style={
            coverSrc
              ? undefined
              : {
                  background: `linear-gradient(115deg, ${skinMeta.primary} 0%, ${skinMeta.ai} 55%, #0F172A 100%)`,
                }
          }
        >
          {coverSrc ? (
            <>
              <img src={coverSrc} alt="Profile background" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/15 to-transparent" />
            </>
          ) : (
            <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'radial-gradient(circle at 20% 50%, #fff 1px, transparent 1px)', backgroundSize: '20px 20px' }} />
          )}

          {/* Top-right cover controls */}
          <div className="absolute top-3 right-4 flex items-center gap-2 flex-wrap justify-end no-print">
            <label
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-black/35 hover:bg-black/50 text-white border border-white/25 backdrop-blur-sm cursor-pointer transition"
              title="Upload custom background photo (PNG, JPG, WEBP)"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>{coverMut.isPending ? 'Uploading...' : coverSrc ? 'Change Cover' : 'Add Cover'}</span>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) coverMut.mutate(f);
                  e.target.value = '';
                }}
              />
            </label>
            {coverSrc && (
              <button
                type="button"
                onClick={() => removeCoverMut.mutate()}
                disabled={removeCoverMut.isPending}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-black/35 hover:bg-rose-600/85 text-white border border-white/25 backdrop-blur-sm transition"
                title="Remove background photo"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-black/35 hover:bg-black/50 text-white border border-white/25 backdrop-blur-sm transition"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
            {p.pan_id && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(p.pan_id);
                  toast(`Platform PAN ID ${p.pan_id} copied!`, 'success');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold font-mono-num bg-indigo-950/75 hover:bg-indigo-900/90 text-indigo-100 border border-indigo-300/40 backdrop-blur-sm transition"
                title="Unique HireSphere Platform Candidate PAN ID (click to copy)"
              >
                <ShieldCheck className="w-3 h-3 text-emerald-300" />
                <span className="font-sans text-[9.5px] uppercase tracking-wider text-indigo-300">PAN</span>
                <span>{p.pan_id}</span>
                <Copy className="w-3 h-3 opacity-75" />
              </button>
            )}
            {p.referral_code && (
              <button
                type="button"
                onClick={copyRef}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold font-mono-num bg-black/35 hover:bg-black/50 text-white border border-white/25 backdrop-blur-sm transition"
                title="Copy your referral code"
              >
                <Copy className="w-3 h-3" /> {p.referral_code}
              </button>
            )}
          </div>
        </div>

        {/* Profile identity row: ONLY avatar overlaps cover; text stays cleanly on white card */}
        <div className="px-5 sm:px-6 pb-5 pt-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-start gap-4 min-w-0">
            <div className="relative shrink-0 w-24 h-24 -mt-14 sm:-mt-16">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={p.full_name}
                  className="w-24 h-24 rounded-2xl object-cover border-4 shadow-md bg-white"
                  style={{ borderColor: 'var(--hs-surface-solid)' }}
                />
              ) : (
                <div
                  className="w-24 h-24 rounded-2xl border-4 shadow-md flex items-center justify-center text-3xl font-extrabold text-white"
                  style={{
                    borderColor: 'var(--hs-surface-solid)',
                    background: `linear-gradient(135deg, ${skinMeta.primary}, ${skinMeta.ai})`,
                  }}
                >
                  {(p.full_name || 'U').slice(0, 2).toUpperCase()}
                </div>
              )}
              <label
                className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full border-2 flex items-center justify-center cursor-pointer hs-btn-accent shadow-md no-print"
                style={{ borderColor: 'var(--hs-surface-solid)' }}
                title="Upload & crop photo"
              >
                <Camera className="w-4 h-4" />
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

            <div className="min-w-0 space-y-1 pb-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--hs-ink)' }}>
                  {p.full_name}
                </h1>
                {p.is_verified && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--hs-jade-soft)', color: 'var(--hs-jade)' }}>
                    <ShieldCheck className="w-3.5 h-3.5" /> Verified
                  </span>
                )}
                <Badge tone={form.visibility === 'private' ? 'neutral' : 'indigo'}>
                  {form.visibility === 'private' ? 'Private' : form.visibility === 'recruiters_only' ? 'Recruiters Only' : 'Public'}
                </Badge>
              </div>
              {p.pan_id && (
                <div className="flex items-center gap-2 flex-wrap pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(p.pan_id);
                      toast(`Platform PAN ID ${p.pan_id} copied!`, 'success');
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-[11px] font-extrabold font-mono-num tracking-wide transition"
                    title="Unique HireSphere Platform Candidate PAN ID (click to copy)"
                  >
                    <ShieldCheck className="w-3 h-3 shrink-0" />
                    <span className="font-sans text-[9.5px] uppercase text-indigo-500">PAN ID</span>
                    <span>{p.pan_id}</span>
                    <Copy className="w-2.5 h-2.5 opacity-65 shrink-0" />
                  </button>
                </div>
              )}
              <p className="text-sm font-medium truncate" style={{ color: 'var(--hs-muted)' }}>
                {form.headline || form.current_designation || 'Add your professional headline'}
              </p>
              <div className="flex items-center gap-3 flex-wrap text-xs font-medium" style={{ color: 'var(--hs-muted)' }}>
                <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {form.city || 'Add city'}, {form.country || 'India'}</span>
                <span className="font-mono-num">· {form.total_experience_years ?? 0} yrs exp</span>
                <span>· {form.availability || 'Immediate'}</span>
                <span>· Notice {form.notice_period_days ?? 30}d</span>
                {p.avatar_url && (
                  <button type="button" onClick={() => removePhotoMut.mutate()} className="text-rose-600 font-semibold hover:underline no-print">
                    Remove photo
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 flex-wrap shrink-0 pb-0.5">
            <div className="flex items-center gap-4 px-4 py-2 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Profile</div>
                <div className="text-lg font-extrabold font-mono-num leading-none" style={{ color: 'var(--hs-jade)' }}>{p.completion_percentage}%</div>
              </div>
              <span className="w-px h-7" style={{ backgroundColor: 'var(--hs-border)' }} />
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--hs-muted)' }}>Resume</div>
                <div className="text-lg font-extrabold font-mono-num leading-none" style={{ color: 'var(--hs-ink)' }}>{p.resume_score}/100</div>
              </div>
            </div>
            <Button variant="saffron" size="sm" loading={saveMut.isPending} onClick={() => saveMut.mutate()} className="no-print">
              <Check className="w-4 h-4" /> Save Profile
            </Button>
          </div>
        </div>

        {/* Google / LinkedIn Photo Confirmation */}
        {pendingPhotoAcct && (pendingPhotoAcct.pending_photo_url || pendingPhotoAcct.picture) && (
          <div className="mx-6 mb-5 flex items-center justify-between gap-3 p-3 rounded-xl border flex-wrap" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            <div className="flex items-center gap-3">
              <img src={pendingPhotoAcct.pending_photo_url || pendingPhotoAcct.picture} alt={pendingPhotoAcct.provider} className="w-10 h-10 rounded-full object-cover border shrink-0" style={{ borderColor: 'var(--hs-saffron)' }} />
              <div className="text-xs font-bold capitalize" style={{ color: 'var(--hs-ink)' }}>Use your {pendingPhotoAcct.provider} profile photo?</div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="saffron" loading={confirmOAuthPhotoMut.isPending} onClick={() => confirmOAuthPhotoMut.mutate({ provider: pendingPhotoAcct.provider, accept: true })}>
                <Check className="w-3 h-3" /> Confirm
              </Button>
              <Button size="sm" variant="outline" loading={confirmOAuthPhotoMut.isPending} onClick={() => confirmOAuthPhotoMut.mutate({ provider: pendingPhotoAcct.provider, accept: false })}>
                <X className="w-3 h-3" /> Skip
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* FULL-WIDTH 2-COLUMN STUDIO WORKSPACE */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* LEFT STICKY SIDEBAR (4 cols -> 3 on xl) */}
        <aside className="lg:col-span-4 xl:col-span-3 space-y-4 lg:sticky lg:top-[128px] no-print">
          {/* Vertical Section Navigation */}
          <Card className="p-2 space-y-0.5">
            {navItems.map((item) => {
              const isOn = active === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActive(item.id)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition text-left"
                  style={
                    isOn
                      ? { backgroundColor: 'var(--hs-saffron-soft)', color: 'var(--hs-saffron)' }
                      : { color: 'var(--hs-ink)' }
                  }
                >
                  <span className="inline-flex items-center gap-2.5">
                    {item.icon}
                    {item.label}
                  </span>
                  {item.count !== undefined && (
                    <span
                      className="font-mono-num text-[10.5px] px-1.5 py-0.5 rounded-md"
                      style={{
                        backgroundColor: isOn ? 'var(--hs-surface-solid)' : 'var(--hs-surface-alt)',
                        color: 'var(--hs-ink)',
                      }}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </Card>

          {/* Interactive Profile Checklist */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--hs-ink)' }}>
                <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--hs-saffron)' }} /> Completion Checklist
              </span>
              <span className="font-mono-num text-[11px] font-bold" style={{ color: 'var(--hs-jade)' }}>{p.completion_percentage}%</span>
            </div>
            <ProgressBar value={p.completion_percentage} />
            <div className="space-y-1.5 pt-1">
              {checklist.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => setActive(c.target)}
                  className="w-full flex items-center gap-2 text-left text-[11.5px] hover:opacity-80 transition"
                  style={{ color: c.done ? 'var(--hs-muted)' : 'var(--hs-ink)' }}
                >
                  {c.done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--hs-jade)' }} />
                  ) : (
                    <Circle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--hs-muted)' }} />
                  )}
                  <span className={c.done ? 'line-through' : 'font-semibold'}>{c.label}</span>
                </button>
              ))}
            </div>
          </Card>

          {/* Connected Profile Links */}
          {(form.github_url || form.linkedin_url || form.portfolio_url || form.website_url) && (
            <Card className="p-4 space-y-2">
              <div className="text-xs font-bold" style={{ color: 'var(--hs-ink)' }}>Quick Links</div>
              <div className="space-y-1.5 text-xs">
                {[
                  { label: 'LinkedIn', url: form.linkedin_url },
                  { label: 'GitHub', url: form.github_url },
                  { label: 'Portfolio', url: form.portfolio_url },
                  { label: 'Website', url: form.website_url },
                ].filter((l) => l.url).map((l) => (
                  <a
                    key={l.label}
                    href={l.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border hover:border-[var(--hs-saffron)] transition"
                    style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                  >
                    <span className="inline-flex items-center gap-1.5 font-semibold"><Link2 className="w-3 h-3" /> {l.label}</span>
                    <ExternalLink className="w-3 h-3" style={{ color: 'var(--hs-muted)' }} />
                  </a>
                ))}
              </div>
            </Card>
          )}
        </aside>

        {/* RIGHT RICH CONTENT STAGE (8 cols -> 9 on xl) */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-5">
          {/* OVERVIEW & BIO */}
          {active === 'overview' && (
            <Card className="p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold" style={{ color: 'var(--hs-ink)' }}>Personal &amp; Professional Details</h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>
                  Headline, summary, availability, languages, achievements, and portfolio links.
                </p>
              </div>
              <Input label="Professional Headline" value={form.headline || ''} onChange={(e) => setForm({ ...form, headline: e.target.value })} />
              <Textarea label="Career Summary" rows={4} value={form.summary || ''} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <Input label="Current Employer" value={form.current_employer || ''} onChange={(e) => setForm({ ...form, current_employer: e.target.value })} />
                <Input label="Current Designation" value={form.current_designation || ''} onChange={(e) => setForm({ ...form, current_designation: e.target.value })} />
                <Select label="Availability" value={form.availability || 'Immediate'} onChange={(e) => setForm({ ...form, availability: e.target.value })} options={[
                  { value: 'Immediate', label: 'Immediate Joiner' },
                  { value: '15 Days', label: 'Within 15 Days' },
                  { value: '30 Days', label: '30 Days Notice' },
                  { value: '60 Days', label: '60 Days Notice' },
                  { value: '90 Days', label: '90 Days Notice' },
                ]} />
                <Input label="City" value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                <Input label="Country" value={form.country || 'India'} onChange={(e) => setForm({ ...form, country: e.target.value })} />
                <Input label="Total Experience (yrs)" type="number" step="0.5" value={form.total_experience_years ?? 0} onChange={(e) => setForm({ ...form, total_experience_years: Number(e.target.value) })} />
                <Input label="Notice Period (days)" type="number" value={form.notice_period_days ?? 30} onChange={(e) => setForm({ ...form, notice_period_days: Number(e.target.value) })} />
                <Select label="Profile Visibility" value={form.visibility || 'public'} onChange={(e) => setForm({ ...form, visibility: e.target.value })} options={[
                  { value: 'public', label: 'Public Marketplace' },
                  { value: 'recruiters_only', label: 'Verified Recruiters Only' },
                  { value: 'private', label: 'Private (Hidden)' },
                ]} />
                <Input label="Languages (comma separated)" placeholder="English, Hindi, Tamil" value={languagesText} onChange={(e) => setLanguagesText(e.target.value)} />
              </div>

              <Textarea
                label="Key Achievements (one per line)"
                rows={3}
                placeholder={'Led platform migration serving 2M+ monthly users\nReduced API p99 latency by 45%'}
                value={achievementsText}
                onChange={(e) => setAchievementsText(e.target.value)}
              />

              <div className="pt-3 border-t space-y-3" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--hs-muted)' }}>
                  <Globe className="w-3.5 h-3.5" /> Portfolio &amp; Social Links
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Input label="LinkedIn URL" placeholder="https://linkedin.com/in/..." value={form.linkedin_url || ''} onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })} />
                  <Input label="GitHub URL" placeholder="https://github.com/..." value={form.github_url || ''} onChange={(e) => setForm({ ...form, github_url: e.target.value })} />
                  <Input label="Portfolio URL" placeholder="https://portfolio.dev" value={form.portfolio_url || ''} onChange={(e) => setForm({ ...form, portfolio_url: e.target.value })} />
                  <Input label="Personal Website" placeholder="https://yourname.com" value={form.website_url || ''} onChange={(e) => setForm({ ...form, website_url: e.target.value })} />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button variant="saffron" loading={saveMut.isPending} onClick={() => saveMut.mutate()}>
                  <Check className="w-4 h-4" /> Save Profile Changes
                </Button>
              </div>
            </Card>
          )}

          {/* WORK EXPERIENCE */}
          {active === 'experience' && (
            <Card className="p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="text-base font-bold" style={{ color: 'var(--hs-ink)' }}>Work Experience (Current &amp; Previous)</h2>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Showcase your current employer and every previous company.</p>
                </div>
                <Button
                  size="sm"
                  variant="saffron"
                  onClick={() => {
                    if (showExpForm && !editingExpId) resetExpForm();
                    else { setEditingExpId(null); setExp({ company_name: '', designation: '', start_date: '2024-01', end_date: '', is_current: false, location: '', description: '' }); setShowExpForm(true); }
                  }}
                >
                  <Plus className="w-3.5 h-3.5" /> {showExpForm && !editingExpId ? 'Close Form' : 'Add Company'}
                </Button>
              </div>

              {showExpForm && (
                <div className="p-4 rounded-xl border space-y-3" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
                  <div className="text-xs font-bold uppercase tracking-wider">{editingExpId ? 'Edit Company Details' : 'Add Company'}</div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <Input label="Company Name *" value={exp.company_name} onChange={(e) => setExp({ ...exp, company_name: e.target.value })} />
                    <Input label="Designation *" value={exp.designation} onChange={(e) => setExp({ ...exp, designation: e.target.value })} />
                    <Input label="Location" value={exp.location} onChange={(e) => setExp({ ...exp, location: e.target.value })} />
                    <Input label="Start (YYYY-MM)" value={exp.start_date} onChange={(e) => setExp({ ...exp, start_date: e.target.value })} />
                    <Input label="End (YYYY-MM)" disabled={exp.is_current} value={exp.is_current ? 'Present' : exp.end_date} onChange={(e) => setExp({ ...exp, end_date: e.target.value })} />
                    <label className="flex items-center gap-2 text-xs font-semibold pt-6 px-1">
                      <input type="checkbox" checked={exp.is_current} onChange={(e) => setExp({ ...exp, is_current: e.target.checked, end_date: e.target.checked ? '' : exp.end_date })} />
                      Currently working here
                    </label>
                  </div>
                  <Textarea label="Responsibilities & Impact" rows={3} value={exp.description} onChange={(e) => setExp({ ...exp, description: e.target.value })} />
                  <div className="flex gap-2 justify-end">
                    <Button size="sm" variant="outline" onClick={resetExpForm}>Cancel</Button>
                    <Button size="sm" variant="saffron" loading={saveExpMut.isPending} onClick={() => exp.company_name.trim() && exp.designation.trim() && saveExpMut.mutate()}>
                      {editingExpId ? 'Update Company' : 'Save Company'}
                    </Button>
                  </div>
                </div>
              )}

              {sortedExps.length === 0 ? (
                <p className="text-xs py-8 text-center" style={{ color: 'var(--hs-muted)' }}>No companies added yet. Click <strong>+ Add Company</strong> above.</p>
              ) : (
                <div className="relative pl-6 space-y-4">
                  <span className="absolute left-[9px] top-2 bottom-2 w-px" style={{ backgroundColor: 'var(--hs-border)' }} />
                  {sortedExps.map((e: any) => (
                    <div key={e.id} className="relative">
                      <span className="absolute -left-6 top-3 w-4 h-4 rounded-full border-2" style={{ backgroundColor: e.is_current ? 'var(--hs-jade)' : 'var(--hs-surface-solid)', borderColor: e.is_current ? 'var(--hs-jade)' : 'var(--hs-border)' }} />
                      <div className="p-4 rounded-xl border text-xs space-y-1.5" style={{ borderColor: e.is_current ? 'var(--hs-jade)' : 'var(--hs-border)', backgroundColor: 'var(--hs-surface-solid)' }}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold">{e.designation}</span>
                              <Badge tone={e.is_current ? 'jade' : 'neutral'} dot={!!e.is_current}>{e.is_current ? 'Current Company' : 'Previous'}</Badge>
                            </div>
                            <div className="font-semibold mt-0.5">{e.company_name}{e.location ? ` · ${e.location}` : ''}</div>
                            <div className="font-mono-num text-[11px]" style={{ color: 'var(--hs-muted)' }}>{e.start_date} – {e.is_current ? 'Present' : e.end_date || 'N/A'}</div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button type="button" onClick={() => { setEditingExpId(e.id); setShowExpForm(true); setExp({ company_name: e.company_name || '', designation: e.designation || '', start_date: e.start_date || '', end_date: e.end_date || '', is_current: !!e.is_current, location: e.location || '', description: e.description || '' }); }} className="p-1.5 rounded-lg border hover:bg-black/5" style={{ borderColor: 'var(--hs-border)' }} title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                            <button type="button" onClick={() => delExpMut.mutate(e.id)} className="p-1.5 rounded-lg border hover:bg-rose-500/10 text-rose-600" style={{ borderColor: 'var(--hs-border)' }} title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </div>
                        {e.description && <p className="pt-1 leading-relaxed whitespace-pre-line" style={{ color: 'var(--hs-muted)' }}>{e.description}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* SKILLS */}
          {active === 'skills' && (
            <Card className="p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold">Skills &amp; Tech Stack</h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Add technical and soft skills with proficiency and years of experience.</p>
              </div>
              <form
                onSubmit={(e) => { e.preventDefault(); if (skillForm.name.trim()) addSkillMut.mutate(); }}
                className="grid sm:grid-cols-12 gap-2.5 items-end p-4 rounded-xl border"
                style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
              >
                <div className="sm:col-span-4"><Input label="Skill Name" placeholder="e.g. FastAPI, React, SQL" value={skillForm.name} onChange={(e) => setSkillForm({ ...skillForm, name: e.target.value })} /></div>
                <div className="sm:col-span-2"><Select label="Type" value={skillForm.skill_type} onChange={(e) => setSkillForm({ ...skillForm, skill_type: e.target.value })} options={[{ value: 'technical', label: 'Technical' }, { value: 'soft', label: 'Soft Skill' }]} /></div>
                <div className="sm:col-span-3"><Select label="Proficiency" value={skillForm.proficiency} onChange={(e) => setSkillForm({ ...skillForm, proficiency: e.target.value })} options={[{ value: 'beginner', label: 'Beginner' }, { value: 'intermediate', label: 'Intermediate' }, { value: 'advanced', label: 'Advanced' }, { value: 'expert', label: 'Expert' }]} /></div>
                <div className="sm:col-span-1"><Input label="Yrs" type="number" step="0.5" value={skillForm.years} onChange={(e) => setSkillForm({ ...skillForm, years: Number(e.target.value) })} /></div>
                <div className="sm:col-span-2"><Button type="submit" variant="saffron" size="sm" className="w-full"><Plus className="w-4 h-4" /> Add</Button></div>
              </form>

              <div className="space-y-4">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--hs-muted)' }}>Technical Skills ({techSkills.length})</div>
                  <div className="flex flex-wrap gap-2">
                    {techSkills.map((s: any) => (
                      <span key={s.id} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-solid)' }}>
                        <span>{s.name}</span>
                        <span className="text-[10px] capitalize font-medium px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--hs-surface-alt)', color: 'var(--hs-muted)' }}>{s.proficiency} · {s.years}y</span>
                        <button type="button" onClick={() => delSkillMut.mutate(s.id)} className="hover:text-rose-600"><X className="w-3 h-3" /></button>
                      </span>
                    ))}
                  </div>
                </div>
                {softSkills.length > 0 && (
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--hs-muted)' }}>Soft Skills ({softSkills.length})</div>
                    <div className="flex flex-wrap gap-2">
                      {softSkills.map((s: any) => (
                        <span key={s.id} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-jade-soft)' }}>
                          <span>{s.name}</span>
                          <button type="button" onClick={() => delSkillMut.mutate(s.id)} className="hover:text-rose-600"><X className="w-3 h-3" /></button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </Card>
          )}

          {/* EDUCATION */}
          {active === 'education' && (
            <Card className="p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold">Education</h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Academic qualifications, universities, graduation years, and grades.</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {(p.education || []).map((ed: any) => (
                  <div key={ed.id} className="p-4 rounded-xl border text-xs space-y-0.5" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                    <div className="text-sm font-bold">{ed.qualification}{ed.field_of_study ? ` · ${ed.field_of_study}` : ''}</div>
                    <div className="font-semibold">{ed.university}{ed.college ? ` (${ed.college})` : ''}</div>
                    <div className="font-mono-num" style={{ color: 'var(--hs-muted)' }}>Class of {ed.passing_year}{ed.grade ? ` · ${ed.grade}` : ''}</div>
                  </div>
                ))}
              </div>
              <div className="p-4 rounded-xl border space-y-3" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-xs font-bold uppercase tracking-wider">Add Education</div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <Input label="Degree *" placeholder="B.Tech / M.Sc / MBA" value={edu.qualification} onChange={(e) => setEdu({ ...edu, qualification: e.target.value })} />
                  <Input label="Field of Study" placeholder="Computer Science" value={edu.field_of_study} onChange={(e) => setEdu({ ...edu, field_of_study: e.target.value })} />
                  <Input label="University *" placeholder="e.g. IIT Bombay" value={edu.university} onChange={(e) => setEdu({ ...edu, university: e.target.value })} />
                  <Input label="College" placeholder="Optional" value={edu.college} onChange={(e) => setEdu({ ...edu, college: e.target.value })} />
                  <Input label="Passing Year" type="number" value={edu.passing_year} onChange={(e) => setEdu({ ...edu, passing_year: Number(e.target.value) })} />
                  <Input label="Grade / CGPA" placeholder="e.g. 8.8 CGPA" value={edu.grade} onChange={(e) => setEdu({ ...edu, grade: e.target.value })} />
                </div>
                <Button size="sm" variant="saffron" loading={addEduMut.isPending} onClick={() => edu.qualification && edu.university && addEduMut.mutate()}>
                  <Plus className="w-3.5 h-3.5" /> Add Education
                </Button>
              </div>
            </Card>
          )}

          {/* PROJECTS */}
          {active === 'projects' && (
            <Card className="p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold">Portfolio Projects</h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Highlight live apps, open-source work, and technical case studies.</p>
              </div>
              {projects.length > 0 && (
                <div className="grid sm:grid-cols-2 gap-3.5">
                  {projects.map((pr: any) => (
                    <div key={pr.id} className="p-4 rounded-xl border space-y-2" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-bold">{pr.title}</div>
                        {pr.project_url && (
                          <a href={pr.project_url} target="_blank" rel="noreferrer" className="text-[11px] font-bold inline-flex items-center gap-1 hover:underline" style={{ color: 'var(--hs-saffron)' }}>
                            View <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      {pr.description && <p className="text-xs leading-relaxed" style={{ color: 'var(--hs-muted)' }}>{pr.description}</p>}
                      {(pr.tech_stack || []).length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {pr.tech_stack.map((t: string) => <Badge key={t} tone="indigo">{t}</Badge>)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className="p-4 rounded-xl border space-y-3" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-xs font-bold uppercase tracking-wider">Add Project</div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <Input label="Project Title *" placeholder="e.g. Distributed Task Queue" value={proj.title} onChange={(e) => setProj({ ...proj, title: e.target.value })} />
                  <Input label="Project URL" placeholder="https://github.com/..." value={proj.project_url} onChange={(e) => setProj({ ...proj, project_url: e.target.value })} />
                </div>
                <Input label="Tech Stack (comma separated)" placeholder="Python, FastAPI, Redis, React" value={proj.tech_stack} onChange={(e) => setProj({ ...proj, tech_stack: e.target.value })} />
                <Textarea label="Description" rows={3} placeholder="What problem it solved, architecture, and measurable outcomes..." value={proj.description} onChange={(e) => setProj({ ...proj, description: e.target.value })} />
                <Button size="sm" variant="saffron" loading={addProjMut.isPending} onClick={() => proj.title.trim() && addProjMut.mutate()}>
                  <Plus className="w-3.5 h-3.5" /> Add Project
                </Button>
              </div>
            </Card>
          )}

          {/* CERTIFICATIONS */}
          {active === 'certifications' && (
            <Card className="p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold">Certifications &amp; Licenses</h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Showcase verified cloud, security, and engineering credentials.</p>
              </div>
              {certs.length > 0 && (
                <div className="grid sm:grid-cols-2 gap-3">
                  {certs.map((c: any) => (
                    <div key={c.id} className="p-4 rounded-xl border flex items-start justify-between gap-3" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
                      <div className="space-y-0.5">
                        <div className="text-sm font-bold">{c.name}</div>
                        <div className="text-xs font-semibold" style={{ color: 'var(--hs-muted)' }}>{c.issuer}{c.issue_year ? ` · ${c.issue_year}` : ''}</div>
                      </div>
                      {c.credential_url && (
                        <a href={c.credential_url} target="_blank" rel="noreferrer" className="text-[11px] font-bold inline-flex items-center gap-1 hover:underline shrink-0" style={{ color: 'var(--hs-saffron)' }}>
                          Credential <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className="p-4 rounded-xl border space-y-3" style={{ borderColor: 'var(--hs-border)' }}>
                <div className="text-xs font-bold uppercase tracking-wider">Add Certification</div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <Input label="Certification Name *" placeholder="e.g. AWS Solutions Architect" value={cert.name} onChange={(e) => setCert({ ...cert, name: e.target.value })} />
                  <Input label="Issuing Organization *" placeholder="e.g. Amazon Web Services" value={cert.issuer} onChange={(e) => setCert({ ...cert, issuer: e.target.value })} />
                  <Input label="Year" type="number" value={cert.issue_year} onChange={(e) => setCert({ ...cert, issue_year: Number(e.target.value) })} />
                  <Input label="Credential URL" placeholder="https://www.credly.com/..." value={cert.credential_url} onChange={(e) => setCert({ ...cert, credential_url: e.target.value })} />
                </div>
                <Button size="sm" variant="saffron" loading={addCertMut.isPending} onClick={() => cert.name.trim() && cert.issuer.trim() && addCertMut.mutate()}>
                  <Plus className="w-3.5 h-3.5" /> Add Certification
                </Button>
              </div>
            </Card>
          )}

          {/* JOB PREFERENCES */}
          {active === 'preferences' && (
            <Card className="p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold">Job &amp; Compensation Preferences</h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--hs-muted)' }}>Used to tailor your Recommended Roles feed and recruiter matching.</p>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <Input label="Desired Designation" placeholder="e.g. Staff Backend Engineer" value={pref.desired_designation} onChange={(e) => setPref({ ...pref, desired_designation: e.target.value })} />
                <Input label="Desired Industry" placeholder="e.g. Fintech, SaaS, AI" value={pref.desired_industry} onChange={(e) => setPref({ ...pref, desired_industry: e.target.value })} />
                <Input label="Preferred Locations (comma separated)" placeholder="Bengaluru, Hyderabad, Remote" value={pref.desired_locations} onChange={(e) => setPref({ ...pref, desired_locations: e.target.value })} />
                <Input label="Expected Salary Min" type="number" value={pref.expected_salary_min} onChange={(e) => setPref({ ...pref, expected_salary_min: Number(e.target.value) })} />
                <Input label="Expected Salary Max" type="number" value={pref.expected_salary_max} onChange={(e) => setPref({ ...pref, expected_salary_max: Number(e.target.value) })} />
                <Select label="Currency" value={pref.currency} onChange={(e) => setPref({ ...pref, currency: e.target.value })} options={[{ value: 'INR', label: 'INR (₹)' }, { value: 'USD', label: 'USD ($)' }, { value: 'EUR', label: 'EUR (€)' }, { value: 'GBP', label: 'GBP (£)' }]} />
                <Input label="Notice Period (days)" type="number" value={pref.notice_period_days} onChange={(e) => setPref({ ...pref, notice_period_days: Number(e.target.value) })} />
                <label className="flex items-center gap-2 text-xs font-semibold pt-6 px-1">
                  <input type="checkbox" checked={pref.open_to_relocate} onChange={(e) => setPref({ ...pref, open_to_relocate: e.target.checked })} />
                  Open to relocate
                </label>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
                <div>
                  <div className="text-xs font-bold mb-2">Preferred Work Modes</div>
                  <div className="flex flex-wrap gap-2">
                    {['remote', 'hybrid', 'office'].map((m) => {
                      const on = pref.work_modes.includes(m);
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => toggleMulti('work_modes', m)}
                          className="px-3 py-1.5 rounded-full text-xs font-bold capitalize border transition"
                          style={on ? { backgroundColor: 'var(--hs-saffron)', borderColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)' } : { borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-bold mb-2">Employment Types</div>
                  <div className="flex flex-wrap gap-2">
                    {[['full_time', 'Full Time'], ['contract', 'Contract'], ['internship', 'Internship'], ['freelance', 'Freelance']].map(([val, lbl]) => {
                      const on = pref.employment_types.includes(val);
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => toggleMulti('employment_types', val)}
                          className="px-3 py-1.5 rounded-full text-xs font-bold border transition"
                          style={on ? { backgroundColor: 'var(--hs-saffron)', borderColor: 'var(--hs-saffron)', color: 'var(--hs-saffron-ink)' } : { borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button variant="saffron" loading={savePrefMut.isPending} onClick={() => savePrefMut.mutate()}>
                  <Check className="w-4 h-4" /> Save Job Preferences
                </Button>
              </div>
            </Card>
          )}
        </div>
      </div>

      <ProfilePhotoCropModal
        file={cropFile}
        busy={photoMut.isPending}
        onCancel={() => setCropFile(null)}
        onConfirm={(croppedFile) => photoMut.mutate(croppedFile)}
      />
    </div>
  );
};
