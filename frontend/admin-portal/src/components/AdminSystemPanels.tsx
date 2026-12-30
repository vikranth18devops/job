import React, { useEffect, useState } from 'react';
import {
  Check,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Layers,
  MapPin,
  Megaphone,
  Plus,
  Save,
  Search,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api, Badge, Button, Card, Input, Modal, PageHeader, Select, useToast } from '@hiresphere/shared-ui';

const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const renderPreviewContent = (text: string) => {
  const lines = String(text || '').split('\n');
  return lines.map((raw, idx) => {
    const line = raw.trim();
    if (!line) return <div key={idx} className="h-2.5" />;
    if (line.startsWith('## ')) {
      return <h3 key={idx} className="text-base font-black text-slate-900 mt-3">{line.slice(3)}</h3>;
    }
    if (line.startsWith('# ')) {
      return <h2 key={idx} className="text-xl font-black text-slate-900 mt-3">{line.slice(2)}</h2>;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      return (
        <div key={idx} className="flex items-start gap-2 text-sm text-slate-700 pl-2">
          <span className="text-indigo-500 font-black">•</span>
          <span>{line.slice(2)}</span>
        </div>
      );
    }
    return <p key={idx} className="text-sm text-slate-700 leading-relaxed">{line}</p>;
  });
};

export const AdminCmsPanel: React.FC<{ data: any; onChanged: () => void }> = ({ data, onChanged }) => {
  const { toast } = useToast();
  const pages: any[] = data?.pages || [];
  const banners: any[] = data?.banners || [];

  const [tab, setTab] = useState<'pages' | 'banners'>('pages');
  const [pageForm, setPageForm] = useState({ title: '', slug: '', status: 'published', content: '' });
  const [editingPage, setEditingPage] = useState(false);
  const [previewPage, setPreviewPage] = useState<any | null>(null);
  const [savingPage, setSavingPage] = useState(false);

  const [bannerForm, setBannerForm] = useState({
    id: '' as string,
    title: '',
    subtitle: '',
    cta_text: '',
    cta_url: '',
    portal: 'candidate',
    is_active: true,
  });
  const [savingBanner, setSavingBanner] = useState(false);

  const savePage = async () => {
    if (!pageForm.title.trim() || !pageForm.slug.trim()) {
      toast('Title and slug are required.', 'error');
      return;
    }
    setSavingPage(true);
    try {
      await api.post('/admin/cms/pages', {
        title: pageForm.title.trim(),
        slug: slugify(pageForm.slug),
        status: pageForm.status,
        content: pageForm.content,
      });
      toast('CMS page saved!', 'success');
      setPageForm({ title: '', slug: '', status: 'published', content: '' });
      setEditingPage(false);
      onChanged();
    } catch (e: any) {
      toast(e?.message || 'Could not save page', 'error');
    } finally {
      setSavingPage(false);
    }
  };

  const deletePage = async (id: string) => {
    try {
      await api.del(`/admin/cms/pages/${id}`);
      toast('Page deleted', 'info');
      onChanged();
    } catch (e: any) {
      toast(e?.message || 'Could not delete page', 'error');
    }
  };

  const saveBanner = async () => {
    if (!bannerForm.title.trim()) {
      toast('Banner title is required.', 'error');
      return;
    }
    setSavingBanner(true);
    try {
      await api.post('/admin/cms/banners', {
        id: bannerForm.id || undefined,
        title: bannerForm.title.trim(),
        subtitle: bannerForm.subtitle.trim(),
        cta_text: bannerForm.cta_text.trim(),
        cta_url: bannerForm.cta_url.trim(),
        portal: bannerForm.portal,
        is_active: bannerForm.is_active,
      });
      toast('Banner saved!', 'success');
      setBannerForm({ id: '', title: '', subtitle: '', cta_text: '', cta_url: '', portal: 'candidate', is_active: true });
      onChanged();
    } catch (e: any) {
      toast(e?.message || 'Could not save banner', 'error');
    } finally {
      setSavingBanner(false);
    }
  };

  const toggleBanner = async (id: string) => {
    try {
      await api.patch(`/admin/cms/banners/${id}/toggle`, {});
      toast('Banner status updated', 'success');
      onChanged();
    } catch (e: any) {
      toast(e?.message || 'Could not toggle banner', 'error');
    }
  };

  const deleteBanner = async (id: string) => {
    try {
      await api.del(`/admin/cms/banners/${id}`);
      toast('Banner deleted', 'info');
      onChanged();
    } catch (e: any) {
      toast(e?.message || 'Could not delete banner', 'error');
    }
  };

  const publishedCount = pages.filter((p) => p.status === 'published').length;
  const draftCount = pages.length - publishedCount;
  const activeBannerCount = banners.filter((b) => b.is_active).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="CMS & Promotional Banners"
        subtitle="Create policy/help pages and portal banners with instant visual preview before publishing."
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">Published Pages</div>
            <div className="text-2xl font-black font-mono-num text-emerald-700">{publishedCount}</div>
          </div>
          <Badge tone="jade" dot>Live</Badge>
        </Card>
        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">Draft Pages</div>
            <div className="text-2xl font-black font-mono-num text-amber-700">{draftCount}</div>
          </div>
          <Badge tone="saffron" dot>Draft</Badge>
        </Card>
        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">Active Banners</div>
            <div className="text-2xl font-black font-mono-num text-indigo-700">{activeBannerCount} / {banners.length}</div>
          </div>
          <Badge tone="indigo" dot>Portals</Badge>
        </Card>
      </div>

      <div className="inline-flex gap-1 p-1 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
        <button
          type="button"
          onClick={() => setTab('pages')}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-extrabold transition ${tab === 'pages' ? 'bg-indigo-600 text-white shadow-sm' : 'opacity-70 hover:opacity-100'}`}
        >
          <FileText className="w-3.5 h-3.5" /> Pages ({pages.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('banners')}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-extrabold transition ${tab === 'banners' ? 'bg-indigo-600 text-white shadow-sm' : 'opacity-70 hover:opacity-100'}`}
        >
          <Megaphone className="w-3.5 h-3.5" /> Banners ({banners.length})
        </button>
      </div>

      {tab === 'pages' && (
        <div className="grid lg:grid-cols-5 gap-4 items-start">
          <Card className="lg:col-span-2 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">{editingPage ? 'Edit CMS Page' : 'Create New Page'}</h3>
              {editingPage && (
                <button
                  type="button"
                  onClick={() => { setEditingPage(false); setPageForm({ title: '', slug: '', status: 'published', content: '' }); }}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-900"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <Input
              label="Page Title"
              placeholder="e.g. Privacy Policy"
              value={pageForm.title}
              onChange={(e) => {
                const title = e.target.value;
                setPageForm((p) => ({
                  ...p,
                  title,
                  slug: editingPage ? p.slug : slugify(title),
                }));
              }}
            />
            <div className="grid grid-cols-2 gap-2.5">
              <Input
                label="URL Slug"
                placeholder="privacy-policy"
                value={pageForm.slug}
                onChange={(e) => setPageForm((p) => ({ ...p, slug: slugify(e.target.value) }))}
              />
              <Select
                label="Status"
                value={pageForm.status}
                onChange={(e) => setPageForm((p) => ({ ...p, status: e.target.value }))}
                options={[
                  { value: 'published', label: 'Published (Live)' },
                  { value: 'draft', label: 'Draft (Hidden)' },
                ]}
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <label className="font-bold text-slate-700">Content</label>
                <span className="text-[10px] text-slate-400">Supports # Heading, ## Subheading, - Bullet</span>
              </div>
              <textarea
                rows={8}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-indigo-400"
                placeholder={'# Welcome\nWrite your policy, FAQ, or announcement here...\n\n- Point one\n- Point two'}
                value={pageForm.content}
                onChange={(e) => setPageForm((p) => ({ ...p, content: e.target.value }))}
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <Button
                size="sm"
                variant="outline"
                disabled={!pageForm.title.trim() && !pageForm.content.trim()}
                onClick={() => setPreviewPage({ ...pageForm, slug: pageForm.slug || slugify(pageForm.title) })}
              >
                <Eye className="w-3.5 h-3.5" /> Preview
              </Button>
              <Button size="sm" variant="saffron" loading={savingPage} onClick={savePage}>
                <Save className="w-3.5 h-3.5" /> {editingPage ? 'Update Page' : 'Save Page'}
              </Button>
            </div>
          </Card>

          <div className="lg:col-span-3 space-y-3">
            {pages.length === 0 ? (
              <Card className="p-8 text-center text-xs text-slate-400">
                No CMS pages yet. Create your first page on the left.
              </Card>
            ) : pages.map((p) => (
              <Card key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <strong className="text-sm font-extrabold text-slate-900">{p.title}</strong>
                    <Badge tone={p.status === 'published' ? 'jade' : 'saffron'} dot>{p.status}</Badge>
                  </div>
                  <div className="text-[11px] font-mono-num text-indigo-600">/pages/{p.slug}</div>
                  <p className="text-xs text-slate-500 line-clamp-2">{p.content || 'Empty content'}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button size="sm" variant="outline" onClick={() => setPreviewPage(p)}>
                    <Eye className="w-3.5 h-3.5" /> Preview
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingPage(true);
                      setPageForm({ title: p.title, slug: p.slug, status: p.status, content: p.content || '' });
                    }}
                  >
                    Edit
                  </Button>
                  <button
                    type="button"
                    onClick={() => deletePage(p.id)}
                    className="p-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                    title="Delete page"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'banners' && (
        <div className="grid lg:grid-cols-5 gap-4 items-start">
          <Card className="lg:col-span-2 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm">{bannerForm.id ? 'Edit Banner' : 'Create Banner'}</h3>
              {bannerForm.id && (
                <button
                  type="button"
                  onClick={() => setBannerForm({ id: '', title: '', subtitle: '', cta_text: '', cta_url: '', portal: 'candidate', is_active: true })}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-900"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <Input
              label="Headline"
              placeholder="e.g. 500+ Verified Tech Roles Live"
              value={bannerForm.title}
              onChange={(e) => setBannerForm((p) => ({ ...p, title: e.target.value }))}
            />
            <Input
              label="Subtitle"
              placeholder="Short supporting message"
              value={bannerForm.subtitle}
              onChange={(e) => setBannerForm((p) => ({ ...p, subtitle: e.target.value }))}
            />
            <div className="grid grid-cols-2 gap-2.5">
              <Input
                label="Button Text (optional)"
                placeholder="Explore Jobs"
                value={bannerForm.cta_text}
                onChange={(e) => setBannerForm((p) => ({ ...p, cta_text: e.target.value }))}
              />
              <Input
                label="Button URL (optional)"
                placeholder="/jobs"
                value={bannerForm.cta_url}
                onChange={(e) => setBannerForm((p) => ({ ...p, cta_url: e.target.value }))}
              />
            </div>
            <Select
              label="Target Portal"
              value={bannerForm.portal}
              onChange={(e) => setBannerForm((p) => ({ ...p, portal: e.target.value }))}
              options={[
                { value: 'candidate', label: 'Candidate Portal' },
                { value: 'employer', label: 'Employer ATS Portal' },
                { value: 'all', label: 'All Portals' },
              ]}
            />
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={bannerForm.is_active}
                onChange={(e) => setBannerForm((p) => ({ ...p, is_active: e.target.checked }))}
              />
              Publish banner immediately (Active)
            </label>

            <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--hs-border)' }}>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Live Banner Preview</div>
              <div className="rounded-2xl p-4 text-white bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 flex flex-wrap items-center justify-between gap-2 shadow-sm">
                <div>
                  <div className="font-black text-sm">{bannerForm.title || 'Your banner headline here'}</div>
                  <div className="text-[11px] text-white/85">{bannerForm.subtitle || 'Supporting subtitle appears neatly below the headline.'}</div>
                </div>
                {bannerForm.cta_text && (
                  <span className="px-3 py-1 rounded-full bg-white text-indigo-700 font-extrabold text-[11px] inline-flex items-center gap-1">
                    {bannerForm.cta_text} <ExternalLink className="w-3 h-3" />
                  </span>
                )}
              </div>
            </div>

            <Button size="sm" variant="saffron" loading={savingBanner} onClick={saveBanner} className="w-full">
              <Save className="w-3.5 h-3.5" /> {bannerForm.id ? 'Update Banner' : 'Publish Banner'}
            </Button>
          </Card>

          <div className="lg:col-span-3 space-y-3">
            {banners.length === 0 ? (
              <Card className="p-8 text-center text-xs text-slate-400">
                No banners created yet.
              </Card>
            ) : banners.map((b) => (
              <Card key={b.id} className="p-4 space-y-3">
                <div className="rounded-xl p-3.5 text-white bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-black text-sm">{b.title}</div>
                    {b.subtitle && <div className="text-[11px] text-white/85">{b.subtitle}</div>}
                  </div>
                  {b.cta_text && (
                    <span className="px-2.5 py-1 rounded-full bg-white/95 text-indigo-700 font-extrabold text-[10.5px]">
                      {b.cta_text}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <Badge tone={b.is_active ? 'jade' : 'neutral'} dot>{b.is_active ? 'Active' : 'Paused'}</Badge>
                    <Badge tone="indigo">{b.portal}</Badge>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => toggleBanner(b.id)}>
                      {b.is_active ? 'Pause' : 'Activate'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setBannerForm({
                        id: b.id,
                        title: b.title || '',
                        subtitle: b.subtitle || '',
                        cta_text: b.cta_text || '',
                        cta_url: b.cta_url || '',
                        portal: b.portal || 'candidate',
                        is_active: Boolean(b.is_active),
                      })}
                    >
                      Edit
                    </Button>
                    <button
                      type="button"
                      onClick={() => deleteBanner(b.id)}
                      className="p-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                      title="Delete banner"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {previewPage && (
        <Modal
          open={Boolean(previewPage)}
          title={`Live Page Preview — ${previewPage.title || 'Untitled'}`}
          onClose={() => setPreviewPage(null)}
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px]">
              <span className="font-mono-num text-indigo-700">hiresphere.in/pages/{previewPage.slug || 'preview'}</span>
              <Badge tone={previewPage.status === 'published' ? 'jade' : 'saffron'} dot>{previewPage.status || 'draft'}</Badge>
            </div>
            <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-2 max-h-[60vh] overflow-y-auto">
              <h1 className="text-2xl font-black text-slate-900">{previewPage.title || 'Untitled Page'}</h1>
              <div className="h-px bg-slate-200 my-2" />
              {renderPreviewContent(previewPage.content)}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export const AdminTaxonomyPanel: React.FC<{ data: any; onChanged: () => void }> = ({ data, onChanged }) => {
  const { toast } = useToast();
  const categories: any[] = data?.categories || [];
  const skills: any[] = data?.skills || [];
  const locations: any[] = data?.locations || [];

  const [search, setSearch] = useState('');
  const [catName, setCatName] = useState('');
  const [skillName, setSkillName] = useState('');
  const [skillGroup, setSkillGroup] = useState('Engineering');
  const [locCity, setLocCity] = useState('');
  const [locState, setLocState] = useState('');
  const [locCountry, setLocCountry] = useState('India');
  const [busy, setBusy] = useState<string | null>(null);

  const q = search.trim().toLowerCase();
  const filteredCats = categories.filter((c) => !q || String(c.name || '').toLowerCase().includes(q));
  const filteredSkills = skills.filter((s) => !q || String(s.name || '').toLowerCase().includes(q) || String(s.category || '').toLowerCase().includes(q));
  const filteredLocs = locations.filter((l) => !q || `${l.city} ${l.state || ''} ${l.country || ''}`.toLowerCase().includes(q));

  const addCategory = async () => {
    if (!catName.trim()) return;
    setBusy('cat');
    try {
      await api.post('/admin/taxonomy/categories', { name: catName.trim(), extra: 'briefcase' });
      setCatName('');
      toast('Category added!', 'success');
      onChanged();
    } catch (e: any) {
      toast(e?.message || 'Could not add category', 'error');
    } finally {
      setBusy(null);
    }
  };

  const addSkill = async () => {
    if (!skillName.trim()) return;
    setBusy('skill');
    try {
      await api.post('/admin/taxonomy/skills', { name: skillName.trim(), extra: skillGroup });
      setSkillName('');
      toast('Skill added!', 'success');
      onChanged();
    } catch (e: any) {
      toast(e?.message || 'Could not add skill', 'error');
    } finally {
      setBusy(null);
    }
  };

  const addLocation = async () => {
    if (!locCity.trim()) return;
    setBusy('loc');
    try {
      await api.post('/admin/taxonomy/locations', {
        city: locCity.trim(),
        state: locState.trim(),
        country: locCountry.trim() || 'India',
      });
      setLocCity('');
      setLocState('');
      toast('Location added!', 'success');
      onChanged();
    } catch (e: any) {
      toast(e?.message || 'Could not add location', 'error');
    } finally {
      setBusy(null);
    }
  };

  const removeItem = async (kind: 'categories' | 'skills' | 'locations', id: string, label: string) => {
    try {
      await api.del(`/admin/taxonomy/${kind}/${id}`);
      toast(`Removed ${label}`, 'info');
      onChanged();
    } catch (e: any) {
      toast(e?.message || 'Could not remove item', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categories, Skills & Locations Taxonomy"
        subtitle="Manage job categories, searchable skills, and hiring locations across all portals."
      />

      <div className="relative max-w-sm">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs outline-none focus:border-indigo-400"
          placeholder="Search categories, skills, or locations..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        {/* Categories */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-indigo-600" /> Job Categories
            </h3>
            <Badge tone="indigo">{categories.length}</Badge>
          </div>
          <div className="flex gap-2">
            <input
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-indigo-400"
              placeholder="New category name..."
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addCategory()}
            />
            <Button size="sm" variant="saffron" loading={busy === 'cat'} onClick={addCategory}>
              <Plus className="w-3.5 h-3.5" /> Add
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-[340px] overflow-y-auto pt-1">
            {filteredCats.map((c) => (
              <span key={c.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                {c.name}
                <button type="button" onClick={() => removeItem('categories', c.id, c.name)} className="hover:text-rose-600" title="Remove">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </Card>

        {/* Skills */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-600" /> Skills Taxonomy
            </h3>
            <Badge tone="saffron">{skills.length}</Badge>
          </div>
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-indigo-400"
                placeholder="New skill name..."
                value={skillName}
                onChange={(e) => setSkillName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addSkill()}
              />
              <Button size="sm" variant="saffron" loading={busy === 'skill'} onClick={addSkill}>
                <Plus className="w-3.5 h-3.5" /> Add
              </Button>
            </div>
            <select
              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
              value={skillGroup}
              onChange={(e) => setSkillGroup(e.target.value)}
            >
              {['Engineering', 'Data & AI', 'Product', 'Design', 'Cloud & DevOps', 'Sales & GTM', 'HR & Ops', 'Finance'].map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-[300px] overflow-y-auto pt-1">
            {filteredSkills.map((s) => (
              <span key={s.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold" title={s.category}>
                {s.name}
                <button type="button" onClick={() => removeItem('skills', s.id, s.name)} className="hover:text-rose-600" title="Remove">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </Card>

        {/* Locations */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-emerald-600" /> Hiring Locations
            </h3>
            <Badge tone="jade">{locations.length}</Badge>
          </div>
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-indigo-400"
                placeholder="City (e.g. Pune)"
                value={locCity}
                onChange={(e) => setLocCity(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addLocation()}
              />
              <Button size="sm" variant="saffron" loading={busy === 'loc'} onClick={addLocation}>
                <Plus className="w-3.5 h-3.5" /> Add
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                placeholder="State (optional)"
                value={locState}
                onChange={(e) => setLocState(e.target.value)}
              />
              <input
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                placeholder="Country"
                value={locCountry}
                onChange={(e) => setLocCountry(e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-[300px] overflow-y-auto pt-1">
            {filteredLocs.map((l) => (
              <span key={l.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                {l.city}{l.state ? `, ${l.state}` : ''}
                <button type="button" onClick={() => removeItem('locations', l.id, l.city)} className="hover:text-rose-600" title="Remove">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

export const AdminSettingsPanel: React.FC<{ data: any; onChanged: () => void }> = ({ data, onChanged }) => {
  const { toast } = useToast();
  const settingsList: any[] = data?.settings || [];
  const deletionRequests: any[] = data?.deletion_requests || [];

  const getSetting = (key: string) => settingsList.find((s) => s.key === key)?.value_json || {};

  const [general, setGeneral] = useState({
    platform_name: 'HireSphere Enterprise',
    support_email: 'support@hiresphere.in',
    support_phone: '+91 80 4567 8900',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    gst_rate: 18,
    footer_text: '© 2026 HireSphere Technologies Pvt. Ltd.',
  });

  const [security, setSecurity] = useState({
    maintenance_mode: false,
    require_payment_verification: true,
    require_first_login_license_key: true,
    allow_candidate_signup: true,
    session_timeout_minutes: 120,
    max_login_attempts: 5,
  });

  const [notifications, setNotifications] = useState({
    email_alerts: true,
    in_app_alerts: true,
    welcome_email_enabled: true,
    admin_digest_frequency: 'daily',
  });

  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => {
    const g = getSetting('platform_general');
    if (g && Object.keys(g).length) setGeneral((p) => ({ ...p, ...g }));
    const sec = getSetting('platform_security');
    if (sec && Object.keys(sec).length) setSecurity((p) => ({ ...p, ...sec }));
    const n = getSetting('platform_notifications');
    if (n && Object.keys(n).length) setNotifications((p) => ({ ...p, ...n }));
  }, [data]);

  const saveGroup = async (key: string, value_json: any, label: string) => {
    setSavingKey(key);
    try {
      await api.put(`/admin/settings/${key}`, { value_json });
      toast(`${label} saved!`, 'success');
      onChanged();
    } catch (e: any) {
      toast(e?.message || `Failed to save ${label}`, 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const decideDeletion = async (id: string, status: string) => {
    try {
      await api.patch(`/admin/settings/deletion-requests/${id}`, { status });
      toast(`Deletion request marked ${status}`, 'success');
      onChanged();
    } catch (e: any) {
      toast(e?.message || 'Could not update request', 'error');
    }
  };

  const pendingDeletions = deletionRequests.filter((d) => d.status === 'pending').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Settings & Governance"
        subtitle="Configure brand defaults, security controls, notifications, and privacy deletion requests."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* General & Brand */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm flex items-center gap-2">
              <Globe className="w-4 h-4 text-indigo-600" /> General &amp; Brand
            </h3>
            <Badge tone="indigo">Global</Badge>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <Input label="Platform Name" value={general.platform_name} onChange={(e) => setGeneral({ ...general, platform_name: e.target.value })} />
            <Input label="Support Email" value={general.support_email} onChange={(e) => setGeneral({ ...general, support_email: e.target.value })} />
            <Input label="Support Phone" value={general.support_phone} onChange={(e) => setGeneral({ ...general, support_phone: e.target.value })} />
            <Input label="Default GST (%)" type="number" value={general.gst_rate} onChange={(e) => setGeneral({ ...general, gst_rate: Number(e.target.value) })} />
            <Select
              label="Currency"
              value={general.currency}
              onChange={(e) => setGeneral({ ...general, currency: e.target.value })}
              options={[{ value: 'INR', label: 'INR (₹)' }, { value: 'USD', label: 'USD ($)' }]}
            />
            <Select
              label="Timezone"
              value={general.timezone}
              onChange={(e) => setGeneral({ ...general, timezone: e.target.value })}
              options={[{ value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST)' }, { value: 'UTC', label: 'UTC' }]}
            />
          </div>
          <Input label="Footer Copyright" value={general.footer_text} onChange={(e) => setGeneral({ ...general, footer_text: e.target.value })} />
          <div className="flex justify-end pt-1">
            <Button size="sm" variant="saffron" loading={savingKey === 'platform_general'} onClick={() => saveGroup('platform_general', general, 'General settings')}>
              <Save className="w-3.5 h-3.5" /> Save General
            </Button>
          </div>
        </Card>

        {/* Security & Access */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-600" /> Security &amp; Access Controls
            </h3>
            <Badge tone={security.maintenance_mode ? 'rose' : 'jade'} dot>
              {security.maintenance_mode ? 'Maintenance ON' : 'Healthy'}
            </Badge>
          </div>
          <div className="space-y-2.5 text-xs">
            {[
              ['require_payment_verification', 'Require Master Admin payment confirmation before activating employer portals'],
              ['require_first_login_license_key', 'Require one-time license key activation on employer first login'],
              ['allow_candidate_signup', 'Allow new candidates to self-register on Jobseeker portal'],
              ['maintenance_mode', 'Enable maintenance mode banner across portals'],
            ].map(([field, label]) => (
              <label key={field} className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={Boolean((security as any)[field])}
                  onChange={(e) => setSecurity({ ...security, [field]: e.target.checked })}
                />
                <span className="font-semibold text-slate-700">{label}</span>
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <Input
              label="Session Timeout (min)"
              type="number"
              value={security.session_timeout_minutes}
              onChange={(e) => setSecurity({ ...security, session_timeout_minutes: Number(e.target.value) })}
            />
            <Input
              label="Max Login Attempts"
              type="number"
              value={security.max_login_attempts}
              onChange={(e) => setSecurity({ ...security, max_login_attempts: Number(e.target.value) })}
            />
          </div>
          <div className="flex justify-end pt-1">
            <Button size="sm" variant="saffron" loading={savingKey === 'platform_security'} onClick={() => saveGroup('platform_security', security, 'Security settings')}>
              <Save className="w-3.5 h-3.5" /> Save Security
            </Button>
          </div>
        </Card>

        {/* Notifications */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm flex items-center gap-2">
              <Settings className="w-4 h-4 text-amber-600" /> Notifications &amp; Alerts
            </h3>
            <Badge tone="saffron">Automation</Badge>
          </div>
          <div className="space-y-2.5 text-xs">
            {[
              ['email_alerts', 'Send transactional email notifications (approvals, licenses, interviews)'],
              ['in_app_alerts', 'Deliver real-time in-app bell notifications'],
              ['welcome_email_enabled', 'Auto-send Welcome + Module Tutorials email on license issuance'],
            ].map(([field, label]) => (
              <label key={field} className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={Boolean((notifications as any)[field])}
                  onChange={(e) => setNotifications({ ...notifications, [field]: e.target.checked })}
                />
                <span className="font-semibold text-slate-700">{label}</span>
              </label>
            ))}
          </div>
          <Select
            label="Admin Digest Frequency"
            value={notifications.admin_digest_frequency}
            onChange={(e) => setNotifications({ ...notifications, admin_digest_frequency: e.target.value })}
            options={[
              { value: 'realtime', label: 'Real-time' },
              { value: 'daily', label: 'Daily Summary' },
              { value: 'weekly', label: 'Weekly Summary' },
            ]}
          />
          <div className="flex justify-end pt-1">
            <Button size="sm" variant="saffron" loading={savingKey === 'platform_notifications'} onClick={() => saveGroup('platform_notifications', notifications, 'Notification settings')}>
              <Save className="w-3.5 h-3.5" /> Save Notifications
            </Button>
          </div>
        </Card>

        {/* Data Deletion Requests */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm">Data Deletion Requests (DPDP / GDPR)</h3>
            <Badge tone={pendingDeletions > 0 ? 'rose' : 'jade'} dot>{pendingDeletions} pending</Badge>
          </div>
          {deletionRequests.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">No deletion requests submitted yet.</div>
          ) : (
            <div className="space-y-2 max-h-[260px] overflow-y-auto">
              {deletionRequests.map((dr) => (
                <div key={dr.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">User: {dr.user_id}</div>
                    <div className="text-[11px] text-slate-500">{dr.reason || 'No reason provided'}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone={dr.status === 'completed' || dr.status === 'approved' ? 'jade' : dr.status === 'rejected' ? 'rose' : 'saffron'}>{dr.status}</Badge>
                    {dr.status === 'pending' && (
                      <>
                        <button type="button" onClick={() => decideDeletion(dr.id, 'approved')} className="p-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-700" title="Approve"><Check className="w-3 h-3" /></button>
                        <button type="button" onClick={() => decideDeletion(dr.id, 'rejected')} className="p-1.5 rounded-md bg-rose-600 text-white hover:bg-rose-700" title="Reject"><X className="w-3 h-3" /></button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Collapsible Advanced Raw Settings */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-extrabold text-sm">Advanced System Keys ({settingsList.length})</div>
            <div className="text-[11px] text-slate-500">Read-only snapshot of stored platform configuration records.</div>
          </div>
          <Button size="sm" variant="outline" onClick={() => setShowRaw((p) => !p)}>
            {showRaw ? 'Hide Keys' : 'Inspect Keys'}
          </Button>
        </div>
        {showRaw && (
          <div className="space-y-2 max-h-[360px] overflow-y-auto pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
            {settingsList.map((s) => (
              <div key={s.key} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <div className="flex items-center justify-between mb-1">
                  <strong className="font-mono-num text-indigo-700">{s.key}</strong>
                  <Badge tone="neutral">{s.category}</Badge>
                </div>
                <pre className="text-[10.5px] font-mono-num text-slate-600 overflow-x-auto max-h-36">{JSON.stringify(s.value_json, null, 2)}</pre>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
