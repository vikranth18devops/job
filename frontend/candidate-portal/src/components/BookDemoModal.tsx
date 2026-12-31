import React, { useState } from 'react';
import {
  Briefcase, Calendar, CheckCircle2, CreditCard, Mail, MessageSquare, Phone, Sparkles, Users,
} from 'lucide-react';
import { api, Button, Input, Modal, Textarea, useToast } from '@hiresphere/shared-ui';

const DEMO_MODULES = [
  {
    id: 'ATS',
    title: 'ATS Tool',
    subtitle: 'AI screening, pipelines, interviews & offer packs',
    icon: <Briefcase className="w-4 h-4" />,
    accent: 'from-blue-600 to-indigo-600',
    ring: 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30',
  },
  {
    id: 'Payroll',
    title: 'Payroll Suite',
    subtitle: 'Automated CTC, TDS, PF/ESI, payslips & FnF',
    icon: <CreditCard className="w-4 h-4" />,
    accent: 'from-emerald-600 to-teal-600',
    ring: 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30',
  },
  {
    id: 'HRMS',
    title: 'HRMS Platform',
    subtitle: 'Org tree, attendance, leave, assets & exits',
    icon: <Users className="w-4 h-4" />,
    accent: 'from-violet-600 to-fuchsia-600',
    ring: 'border-violet-500 bg-violet-50/70 dark:bg-violet-950/30',
  },
] as const;

export const BookDemoModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { toast } = useToast();
  const [modules, setModules] = useState<string[]>(['ATS', 'Payroll', 'HRMS']);
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [companySize, setCompanySize] = useState('51-200');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredChannel, setPreferredChannel] = useState<'call' | 'email' | 'chat'>('call');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<{ ticket_number: string; modules: string[]; company_name: string } | null>(null);

  const toggleModule = (id: string) => {
    setModules((prev) =>
      prev.includes(id)
        ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev)
        : [...prev, id],
    );
  };

  const resetAndClose = () => {
    setSubmittedRef(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !companyName.trim() || !workEmail.trim()) {
      toast('Please fill your name, company name, and work email.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res: any = await api.post('/public/demo-requests', {
        full_name: fullName.trim(),
        company_name: companyName.trim(),
        work_email: workEmail.trim(),
        phone: phone.trim() || undefined,
        company_size: companySize,
        modules,
        preferred_date: preferredDate || undefined,
        preferred_channel: preferredChannel,
        notes: notes.trim() || undefined,
      });
      setSubmittedRef(res?.data || { ticket_number: 'DEMO-RECEIVED', modules, company_name: companyName });
      toast(res?.message || 'Demo request submitted!', 'success');
      setFullName('');
      setCompanyName('');
      setWorkEmail('');
      setPhone('');
      setPreferredDate('');
      setNotes('');
    } catch (err: any) {
      toast(err?.message || 'Could not submit demo request. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={resetAndClose} title="Book a Live Product Demo">
      {submittedRef ? (
        <div className="py-6 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-display font-extrabold" style={{ color: 'var(--hs-ink)' }}>
              Demo Request Confirmed!
            </h3>
            <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--hs-muted)' }}>
              Thank you! Our team received your request for{' '}
              <strong>{submittedRef.company_name}</strong> ({submittedRef.modules.join(', ')}) and will reach out shortly via{' '}
              <strong className="uppercase">{preferredChannel}</strong>.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border bg-slate-50 dark:bg-slate-900 font-mono text-xs font-extrabold text-indigo-600" style={{ borderColor: 'var(--hs-border)' }}>
            Ref: {submittedRef.ticket_number}
          </div>
          <div className="pt-2">
            <Button onClick={resetAndClose}>Done</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
            Experience HireSphere&apos;s unified <strong>ATS</strong>, <strong>Payroll</strong>, and <strong>HRMS</strong> platform with a tailored walkthrough for your team.
          </p>

          {/* Module Selector */}
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wide block mb-2" style={{ color: 'var(--hs-muted)' }}>
              Select Products to Demo
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {DEMO_MODULES.map((m) => {
                const active = modules.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleModule(m.id)}
                    className={`text-left rounded-xl border p-3 transition ${
                      active ? m.ring : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className={`w-7 h-7 rounded-lg bg-gradient-to-br ${m.accent} text-white flex items-center justify-center`}>
                        {m.icon}
                      </span>
                      {active && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                    </div>
                    <div className="text-xs font-extrabold" style={{ color: 'var(--hs-ink)' }}>{m.title}</div>
                    <div className="text-[10.5px] leading-snug mt-0.5" style={{ color: 'var(--hs-muted)' }}>{m.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Full Name" placeholder="e.g. Priya Menon" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            <Input label="Company Name" placeholder="e.g. Acme Technologies" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
            <Input label="Work Email" type="email" placeholder="you@company.com" value={workEmail} onChange={(e) => setWorkEmail(e.target.value)} required />
            <Input label="Phone Number" placeholder="+91 98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-bold block mb-1" style={{ color: 'var(--hs-muted)' }}>Company Size</label>
              <select
                value={companySize}
                onChange={(e) => setCompanySize(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border text-xs bg-white dark:bg-slate-900"
                style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              >
                <option value="1-50">1–50 Employees</option>
                <option value="51-200">51–200 Employees</option>
                <option value="201-1000">201–1,000 Employees</option>
                <option value="1000+">1,000+ Employees</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1" style={{ color: 'var(--hs-muted)' }}>Preferred Slot</label>
              <input
                type="datetime-local"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border text-xs bg-white dark:bg-slate-900"
                style={{ borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
              />
            </div>
            <div>
              <label className="text-[11px] font-bold block mb-1" style={{ color: 'var(--hs-muted)' }}>Contact Via</label>
              <div className="grid grid-cols-3 gap-1">
                {([
                  { k: 'call', icon: <Phone className="w-3.5 h-3.5" />, label: 'Call' },
                  { k: 'email', icon: <Mail className="w-3.5 h-3.5" />, label: 'Email' },
                  { k: 'chat', icon: <MessageSquare className="w-3.5 h-3.5" />, label: 'Chat' },
                ] as const).map((c) => (
                  <button
                    key={c.k}
                    type="button"
                    onClick={() => setPreferredChannel(c.k)}
                    className={`h-10 rounded-xl border flex flex-col items-center justify-center text-[10px] font-bold transition ${
                      preferredChannel === c.k
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {c.icon}
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <Textarea
            rows={2}
            placeholder="Any specific workflows you'd like us to cover? (e.g., offer templates, BGV, payroll TDS, org hierarchy...)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="flex items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--hs-border)' }}>
            <span className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--hs-muted)' }}>
              <Calendar className="w-3.5 h-3.5 text-indigo-500" /> Routes directly to Master Admin team
            </span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={resetAndClose}>Cancel</Button>
              <Button type="submit" size="sm" loading={submitting}>
                <Sparkles className="w-3.5 h-3.5 mr-1.5" /> Book Free Demo
              </Button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
};
