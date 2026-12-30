import React, { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { Building2, CheckCircle2, Gift, Send, Sparkles } from 'lucide-react';
import { api, Badge, Button, Card, Input, Textarea, useToast } from '@hiresphere/shared-ui';

/**
 * Public Candidate Referral Application Page (no login required).
 * Reached from the emailed invitation link `/referral-apply/:refCode`.
 */
export const ReferralApplyPage: React.FC = () => {
  const { refCode } = useParams<{ refCode: string }>();
  const { toast } = useToast();
  const [submitted, setSubmitted] = useState(false);

  const q = useQuery({
    queryKey: ['public-referral', refCode],
    queryFn: () => api.get(`/employers/hrms/public/referrals/${encodeURIComponent(refCode || '')}`),
    enabled: Boolean(refCode),
  });

  const info = q.data?.data;
  const [form, setForm] = useState({
    candidate_name: '',
    candidate_email: '',
    candidate_phone: '',
    qualification: '',
    current_location: '',
    preferred_location: '',
    current_company: '',
    experience_years: 0,
    current_ctc_lpa: '',
    expected_ctc_lpa: '',
    notice_period_days: 30,
    earliest_joining_date: '',
    linkedin_url: '',
    portfolio_url: '',
    skills_text: '',
    cover_note: '',
  });

  useEffect(() => {
    if (!info) return;
    setForm({
      candidate_name: info.candidate_name || '',
      candidate_email: info.candidate_email || '',
      candidate_phone: info.candidate_phone || '',
      qualification: info.qualification || '',
      current_location: info.current_location || '',
      preferred_location: info.preferred_location || '',
      current_company: info.current_company || '',
      experience_years: Number(info.experience_years || 0),
      current_ctc_lpa: info.current_ctc_lpa ?? '',
      expected_ctc_lpa: info.expected_ctc_lpa ?? '',
      notice_period_days: Number(info.notice_period_days || 30),
      earliest_joining_date: info.earliest_joining_date || '',
      linkedin_url: info.linkedin_url || '',
      portfolio_url: info.portfolio_url || '',
      skills_text: (info.skills || []).join(', '),
      cover_note: '',
    });
    if (info.status && info.status !== 'invited') {
      setSubmitted(true);
    }
  }, [info]);

  const submitMut = useMutation({
    mutationFn: () =>
      api.post(`/employers/hrms/public/referrals/${encodeURIComponent(refCode || '')}/submit`, {
        ...form,
        experience_years: Number(form.experience_years || 0),
        current_ctc_lpa: form.current_ctc_lpa === '' ? null : Number(form.current_ctc_lpa),
        expected_ctc_lpa: form.expected_ctc_lpa === '' ? null : Number(form.expected_ctc_lpa),
        notice_period_days: Number(form.notice_period_days || 30),
        earliest_joining_date: form.earliest_joining_date || null,
        skills: form.skills_text.split(',').map((s) => s.trim()).filter(Boolean),
      }),
    onSuccess: (r) => {
      toast(r.message || 'Referral application submitted!', 'success');
      setSubmitted(true);
    },
    onError: (e: any) => toast(e.message || 'Please check required fields', 'error'),
  });

  if (q.isLoading) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-600">Loading your referral invitation...</div>;
  }

  if (q.isError || !info) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <Card className="p-8 max-w-md text-center space-y-2">
          <div className="text-lg font-extrabold text-slate-900">Referral Invitation Not Found</div>
          <p className="text-xs text-slate-500">Please check the link emailed to you or ask your referrer to resend the invite.</p>
        </Card>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-indigo-50/40 to-emerald-50/50 p-6">
        <Card className="p-8 max-w-lg text-center space-y-3 shadow-lg">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <Badge tone="jade">{info.ref_code}</Badge>
          <h1 className="text-2xl font-extrabold text-slate-900">Application Submitted!</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Thank you, <strong>{form.candidate_name}</strong>! Your complete profile for <strong>{info.job_title}</strong> at <strong>{info.company_name}</strong> has been received and routed to the HR Team and your referrer (<strong>{info.referred_by_name}</strong>).
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-5">
        <div
          className="rounded-3xl p-6 text-white shadow-xl space-y-2"
          style={{ background: 'linear-gradient(135deg,#0F172A 0%,#3730A3 55%,#0D9488 100%)' }}
        >
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/20 text-[10.5px] font-bold uppercase tracking-wider">
              <Gift className="w-3 h-3 text-amber-300" /> Employee Referral Invite
            </span>
            <span className="font-mono-num text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/15">{info.ref_code}</span>
          </div>
          <h1 className="text-2xl font-extrabold">{info.job_title}</h1>
          <p className="text-xs text-slate-200 flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1"><Building2 className="w-3.5 h-3.5" /> {info.company_name}</span>
            <span>· Referred by <strong>{info.referred_by_name}</strong></span>
          </p>
        </div>

        <Card className="p-6 space-y-4">
          <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-700 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Complete Your Details to Submit Referral Application
          </div>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <Input label="Full Name *" value={form.candidate_name} onChange={(e) => setForm({ ...form, candidate_name: e.target.value })} />
            <Input label="Email *" type="email" value={form.candidate_email} onChange={(e) => setForm({ ...form, candidate_email: e.target.value })} />
            <Input label="Phone / WhatsApp *" value={form.candidate_phone} onChange={(e) => setForm({ ...form, candidate_phone: e.target.value })} />
            <Input label="Highest Qualification" value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} />
            <Input label="Current Location" value={form.current_location} onChange={(e) => setForm({ ...form, current_location: e.target.value })} />
            <Input label="Preferred Location" value={form.preferred_location} onChange={(e) => setForm({ ...form, preferred_location: e.target.value })} />
            <Input label="Current Company" value={form.current_company} onChange={(e) => setForm({ ...form, current_company: e.target.value })} />
            <Input label="Total Experience (yrs)" type="number" value={form.experience_years} onChange={(e) => setForm({ ...form, experience_years: Number(e.target.value) })} />
            <Input label="Current CTC (LPA)" type="number" value={form.current_ctc_lpa} onChange={(e) => setForm({ ...form, current_ctc_lpa: e.target.value })} />
            <Input label="Expected CTC (LPA)" type="number" value={form.expected_ctc_lpa} onChange={(e) => setForm({ ...form, expected_ctc_lpa: e.target.value })} />
            <Input label="Notice Period (days)" type="number" value={form.notice_period_days} onChange={(e) => setForm({ ...form, notice_period_days: Number(e.target.value) })} />
            <Input label="Earliest Joining Date" type="date" value={form.earliest_joining_date} onChange={(e) => setForm({ ...form, earliest_joining_date: e.target.value })} />
            <Input label="LinkedIn URL" value={form.linkedin_url} onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })} />
            <Input label="Resume / Portfolio Link" value={form.portfolio_url} onChange={(e) => setForm({ ...form, portfolio_url: e.target.value })} />
          </div>
          <Input label="Key Skills (comma-separated)" value={form.skills_text} onChange={(e) => setForm({ ...form, skills_text: e.target.value })} />
          <Textarea label="Brief Summary / Cover Note" value={form.cover_note} onChange={(e) => setForm({ ...form, cover_note: e.target.value })} placeholder="Share your key achievements and availability..." />
          <div className="flex justify-end pt-2">
            <Button
              variant="saffron"
              loading={submitMut.isPending}
              disabled={!form.candidate_name.trim() || !form.candidate_email.trim() || !form.candidate_phone.trim()}
              onClick={() => submitMut.mutate()}
            >
              <Send className="w-4 h-4" /> Submit Referral Application
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
};
