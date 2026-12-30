import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, Copy, Eye, EyeOff, HelpCircle,
  KeyRound, RefreshCw, ShieldCheck, Tag, Upload, X,
} from 'lucide-react';
import { api, CompanyLogo, HireSphereLogo, useToast } from '@hiresphere/shared-ui';

const AMBER_CSS = `
@keyframes hsSunbeam {
  0% { transform: translateX(-30%) rotate(-12deg); opacity: 0.28; }
  50% { transform: translateX(10%) rotate(-12deg); opacity: 0.48; }
  100% { transform: translateX(-30%) rotate(-12deg); opacity: 0.28; }
}
@keyframes hsSlideFade {
  0% { opacity: 0; transform: translateY(10px); }
  100% { opacity: 1; transform: translateY(0); }
}
.hs-sunbeam {
  animation: hsSunbeam 12s ease-in-out infinite;
}
.hs-sf {
  animation: hsSlideFade 0.35s cubic-bezier(0.16, 1, 0.3, 1) both;
}
`;

const SWATCHES = ['#EA580C', '#0D9488', '#1C1917', '#D97706', '#0284C7', '#BE123C'];
const DEPTS = ['Engineering', 'Talent', 'Finance', 'IT & Assets', 'Facilities', 'Sales', 'Product', 'Operations'];

const PLANS = [
  {
    id: 'company_starter',
    name: 'Starter',
    monthly_price_inr: 2499,
    quarterly_price_inr: 6999,
    half_yearly_price_inr: 13499,
    annual_price_inr: 24999,
    seats: 5,
    jobs: 10,
    max_employees: 20,
    desc: 'Emerging teams · ATS + HRMS up to 20 emp.',
    hrms_enabled: true,
    features: [
      { label: 'ATS Pipeline, Jobs & Applications', included: true },
      { label: 'Core HRMS (Attendance, Leaves, Timesheets)', included: true },
      { label: 'Manual Employee Onboarding (up to 20)', included: true },
      { label: 'BGV Control Tower', included: false },
      { label: 'IT, Admin & Facilities Portals', included: false },
      { label: 'Payroll & Finance Sync Ledger', included: false },
    ],
  },
  {
    id: 'company_growth',
    name: 'Growth',
    monthly_price_inr: 5999,
    quarterly_price_inr: 16999,
    half_yearly_price_inr: 31999,
    annual_price_inr: 59999,
    seats: 15,
    jobs: 40,
    max_employees: 100,
    desc: 'Growing orgs · ATS + HRMS up to 100 emp.',
    recommended: true,
    hrms_enabled: true,
    features: [
      { label: 'ATS Pipeline, Jobs & Applications', included: true },
      { label: 'Core HRMS (Attendance, Leaves, Timesheets)', included: true },
      { label: 'Employee Onboarding (up to 100)', included: true },
      { label: 'BGV Control Tower & Offers Pack', included: true },
      { label: 'IT, Admin & Facilities Portals', included: true },
      { label: 'Payroll & Finance Sync Ledger', included: false },
    ],
  },
  {
    id: 'company_enterprise',
    name: 'Enterprise',
    monthly_price_inr: 14999,
    quarterly_price_inr: 39999,
    half_yearly_price_inr: 79999,
    annual_price_inr: 149999,
    seats: -1,
    jobs: -1,
    max_employees: -1,
    desc: 'Unlimited ATS + HRMS, Payroll & 24×7 SLA.',
    hrms_enabled: true,
    features: [
      { label: 'Everything in Growth Plan', included: true },
      { label: 'Unlimited Seats, Jobs & Employees', included: true },
      { label: 'Payroll & Finance Sync Ledger', included: true },
      { label: '5-Stage Exit Clearances & FnF', included: true },
      { label: 'Dedicated Branded /c/<slug> URLs', included: true },
      { label: 'Priority 24×7 Support & 99.98% SLA', included: true },
    ],
  },
];

type StepId = 1 | 2 | 3 | 4;

function genPassword() {
  const pool = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
  return Array.from({ length: 12 }, () => pool[Math.floor(Math.random() * pool.length)]).join('');
}

export const EmployerPublicOnboardPage: React.FC = () => {
  const { token } = useParams();
  const { toast } = useToast();
  const [step, setStep] = useState<StepId>(1);
  const [helpOpen, setHelpOpen] = useState(false);
  const [inviteInfo, setInviteInfo] = useState<any | null>(null);
  const [inviteErr, setInviteErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState<any | null>(null);
  const [showPw, setShowPw] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const [companyName, setCompanyName] = useState('');
  const [tagline, setTagline] = useState('');
  const [industry, setIndustry] = useState('');
  const [companySize, setCompanySize] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [brandColor, setBrandColor] = useState('#EA580C');
  const [logoUrl, setLogoUrl] = useState('');
  const [departments, setDepartments] = useState<string[]>(['Engineering', 'Talent', 'Finance']);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');

  const [licenseTier, setLicenseTier] = useState('company_growth');
  const [planConfirmed, setPlanConfirmed] = useState(false);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'quarterly' | 'half_yearly' | 'annual'>('quarterly');
  const [livePlans, setLivePlans] = useState<any[]>(PLANS);
  const [paymentMethod, setPaymentMethod] = useState('UPI / QR Payment');
  const [paymentReference, setPaymentReference] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<any | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);

  useEffect(() => {
    api.get('/licenses/pricing-catalog')
      .then((r) => {
        if (Array.isArray(r?.data) && r.data.length > 0) setLivePlans(r.data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!token) return;
    api.get(`/auth/employer-onboarding-info/${encodeURIComponent(token)}`)
      .then((r) => {
        const d = r.data;
        setInviteInfo(d);
        if (d.company_name) setCompanyName(d.company_name);
        if (d.client_email) setEmail(d.client_email);
        if (d.contact_name) setFullName(d.contact_name);
      })
      .catch((err) => setInviteErr(err?.message || 'This onboarding link is invalid or expired.'));
  }, [token]);

  const slugPreview = useMemo(
    () => (companyName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'your-company'),
    [companyName],
  );

  const pwStrength = useMemo(() => {
    let s = 0;
    if (password.length >= 8) s++;
    if (/[A-Z]/.test(password)) s++;
    if (/[0-9]/.test(password)) s++;
    if (/[^A-Za-z0-9]/.test(password)) s++;
    return s;
  }, [password]);

  const getTierPrice = (p: any) => {
    const annual = Number(p.annual_price_inr ?? 59999);
    if (billingCycle === 'monthly') return Number(p.monthly_price_inr ?? Math.round(annual * 0.1));
    if (billingCycle === 'quarterly') return Number(p.quarterly_price_inr ?? Math.round(annual * 0.28));
    if (billingCycle === 'half_yearly') return Number(p.half_yearly_price_inr ?? Math.round(annual * 0.54));
    return annual;
  };
  const getTierDays = (p: any) => {
    if (billingCycle === 'monthly') return Number(p.monthly_days ?? 30);
    if (billingCycle === 'quarterly') return Number(p.quarterly_days ?? 90);
    if (billingCycle === 'half_yearly') return Number(p.half_yearly_days ?? 180);
    return Number(p.annual_days ?? 365);
  };
  const cycleUnit = billingCycle === 'monthly' ? 'mo' : billingCycle === 'quarterly' ? 'qtr' : billingCycle === 'half_yearly' ? '6mo' : 'yr';
  const cycleLabel = billingCycle === 'monthly' ? 'Monthly (30d)' : billingCycle === 'quarterly' ? 'Quarterly (90d)' : billingCycle === 'half_yearly' ? 'Half-Yearly (180d)' : 'Annual (365d)';

  const selectedPlan = livePlans.find((p) => p.id === licenseTier) || livePlans[1] || PLANS[1];
  const selectedPrice = getTierPrice(selectedPlan);
  const discountAmt = appliedCoupon
    ? appliedCoupon.discount_type === 'percent'
      ? Math.min(selectedPrice, Math.round(selectedPrice * (Number(appliedCoupon.discount_value || 0) / 100)))
      : Math.min(selectedPrice, Math.round(Number(appliedCoupon.discount_value || 0)))
    : 0;
  const taxablePrice = Math.max(0, selectedPrice - discountAmt);
  const selectedGst = Math.round(taxablePrice * 0.18);
  const selectedTotal = taxablePrice + selectedGst;
  const selectedDays = getTierDays(selectedPlan);

  const checks = {
    1: companyName.trim().length >= 2 && city.trim().length >= 2,
    2: fullName.trim().length >= 2 && email.includes('@') && password.length >= 8,
    3: planConfirmed,
    4: paymentReference.trim().length >= 3,
  };
  const pct = Math.round((Object.values(checks).filter(Boolean).length / 4) * 100);
  const ringR = 20;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC - (pct / 100) * ringC;

  const toggleDept = (d: string) =>
    setDepartments((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return toast('Logo must be under 2 MB', 'error');
    const reader = new FileReader();
    reader.onload = () => setLogoUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCouponBusy(true);
    try {
      const r = await api.post('/licenses/apply-coupon', { code, tier: licenseTier, billing_cycle: billingCycle });
      setAppliedCoupon(r.data);
      toast(`Coupon ${r.data.coupon_code} applied! Saved ₹${Number(r.data.discount_inr || 0).toLocaleString('en-IN')}.`, 'success');
    } catch (err: any) {
      setAppliedCoupon(null);
      toast(err?.message || 'Invalid coupon code', 'error');
    } finally {
      setCouponBusy(false);
    }
  };

  const handleSubmit = async () => {
    if (!checks[1]) { setStep(1); return toast('Please fill Company Name and HQ City.', 'error'); }
    if (!checks[2]) { setStep(2); return toast('Please fill Owner Name, valid Email & 8+ char Password.', 'error'); }
    setBusy(true);
    try {
      const res = await api.post('/auth/employer-onboarding/submit', {
        invite_token: token || undefined,
        company_name: companyName.trim(),
        tagline: tagline.trim() || undefined,
        industry: industry.trim() || 'SaaS & Enterprise',
        company_size: companySize || '50-250',
        city: city.trim(),
        country: country.trim() || 'India',
        gst_number: gstNumber.trim() || undefined,
        brand_color: brandColor,
        logo_url: logoUrl || undefined,
        departments: departments.join(', '),
        full_name: fullName.trim(),
        email: email.trim(),
        mobile: mobile.trim() || undefined,
        password,
        license_tier: licenseTier,
        billing_cycle: billingCycle,
        validity_days: selectedDays,
        payment_method: paymentMethod,
        payment_reference: paymentReference.trim(),
        coupon_code: appliedCoupon?.coupon_code || undefined,
      });
      setSubmitted(res.data);
      toast('Onboarding submitted for payment verification!', 'success');
    } catch (err: any) {
      toast(err?.message || 'Submission failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'w-full px-3 py-1.5 rounded-lg bg-white border border-stone-200 text-[#1C1917] placeholder-stone-400 text-xs sm:text-[13px] outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-orange-500/15 transition';

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden relative bg-[#FFFDF9] text-[#1C1917] overflow-x-clip flex flex-col">
      <style>{AMBER_CSS}</style>

      {/* Soft Diagonal Sunbeam Accent */}
      <div
        className="pointer-events-none fixed -top-40 left-1/4 w-[680px] h-[520px] rounded-full blur-[110px] hs-sunbeam"
        style={{ background: 'linear-gradient(120deg, #FED7AA 0%, #CCFBF1 100%)' }}
      />

      {/* Top Architectural Header with Live Circular Progress Ring */}
      <header className="relative z-20 shrink-0 border-b border-stone-200/80 bg-[#FFFDF9]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-13 py-1.5 flex items-center justify-between gap-3">
          <HireSphereLogo size={24} subtitle="Onboarding" />

          <div className="hidden md:flex items-center gap-2.5">
            <div className="relative w-9 h-9 flex items-center justify-center">
              <svg className="w-9 h-9 -rotate-90" viewBox="0 0 44 44">
                <circle cx="22" cy="22" r={ringR} fill="none" stroke="#E7E5E4" strokeWidth="3.5" />
                <circle
                  cx="22" cy="22" r={ringR} fill="none" stroke="#EA580C" strokeWidth="3.5"
                  strokeDasharray={ringC} strokeDashoffset={ringOffset} strokeLinecap="round"
                  style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                />
              </svg>
              <span className="absolute text-[9px] font-black font-mono-num text-[#1C1917]">{pct}%</span>
            </div>
            <div className="leading-tight">
              <div className="text-xs font-black tracking-tight">Enterprise Client Enrollment</div>
              <div className="text-[10px] text-stone-500">ATS + HRMS Provisioning Pass</div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setHelpOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-stone-200 hover:border-[#EA580C] text-[11px] font-bold transition"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#EA580C]" /> Guide
            </button>
            <Link to="/login" className="px-3.5 py-1.5 rounded-full bg-[#1C1917] hover:bg-[#EA580C] text-white text-[11px] font-bold transition">
              Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-20 flex-1 min-h-0 max-w-6xl w-full mx-auto px-3 sm:px-6 py-3 flex flex-col justify-center gap-3">
        {helpOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-4" onClick={() => setHelpOpen(false)}>
            <div className="max-w-3xl w-full rounded-2xl bg-[#1C1917] text-[#FFFDF9] p-5 shadow-2xl hs-sf space-y-3" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">Onboarding Process Guide</span>
                <button type="button" onClick={() => setHelpOpen(false)} className="p-1 rounded-full hover:bg-white/10"><X className="w-4 h-4" /></button>
              </div>
              <div className="grid sm:grid-cols-4 gap-2.5 text-xs">
                {[
                  ['1. Company', 'Upload logo, HQ city, GST & teams.'],
                  ['2. Owner', 'Primary admin email & password.'],
                  ['3. Plans', 'Monthly/Qtr/Half-Yr/Annual + HRMS.'],
                  ['4. Boarding', 'Coupon + 18% GST → Key emailed!'],
                ].map(([t, d]) => (
                  <div key={t} className="p-3 rounded-xl bg-white/10 border border-white/10">
                    <div className="font-bold text-orange-300">{t}</div>
                    <div className="text-stone-300 mt-0.5">{d}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {inviteErr ? (
          <div className="rounded-3xl bg-white border border-rose-200 p-10 text-center max-w-lg mx-auto space-y-3 shadow-sm">
            <h2 className="text-xl font-extrabold text-rose-700">Invitation Unavailable</h2>
            <p className="text-sm text-stone-600">{inviteErr}</p>
            <Link to="/onboard" className="inline-flex px-5 py-2.5 rounded-full bg-[#EA580C] text-white text-xs font-bold">Open Standard Form</Link>
          </div>
        ) : submitted ? (
          <div className="rounded-3xl bg-white border border-stone-200 p-8 sm:p-12 text-center max-w-2xl mx-auto space-y-5 shadow-lg hs-sf">
            <div className="w-16 h-16 rounded-full bg-[#0D9488] text-white flex items-center justify-center mx-auto shadow-md">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h1 className="text-3xl font-black">Boarding Pass Issued, {submitted.company_name}!</h1>
            <p className="text-sm text-stone-600">
              <strong>{submitted.plan_name}</strong> · Total <strong>₹{Number(submitted.amount_inr || 0).toLocaleString('en-IN')}</strong>. Once payment is confirmed, your License Key arrives at <strong>{submitted.owner_email}</strong>.
            </p>
            <div className="grid sm:grid-cols-2 gap-3 text-left text-xs">
              <div className="p-4 rounded-2xl bg-orange-50 border border-orange-200"><div className="text-[10px] font-bold uppercase text-[#EA580C]">ATS URL</div><div className="font-mono-num font-bold break-all mt-0.5">{submitted.ats_url}</div></div>
              <div className="p-4 rounded-2xl bg-teal-50 border border-teal-200"><div className="text-[10px] font-bold uppercase text-[#0D9488]">HRMS URL</div><div className="font-mono-num font-bold break-all mt-0.5">{submitted.hrms_url}</div></div>
            </div>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* LEFT: Clean Guided Form (8 cols) */}
            <div className="lg:col-span-8 space-y-3 min-w-0">
              {/* Step Selector Pills */}
              <div className="flex flex-wrap gap-1.5">
                {([
                  [1, 'Company'],
                  [2, 'Owner'],
                  [3, 'Plans'],
                  [4, 'Checkout'],
                ] as [StepId, string][]).map(([id, lbl]) => {
                  const active = step === id;
                  const done = checks[id] && !active;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setStep(id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition ${
                        active
                          ? 'bg-[#EA580C] text-white border-[#EA580C] shadow-md shadow-orange-500/20'
                          : done
                            ? 'bg-teal-50 text-[#0D9488] border-teal-200'
                            : 'bg-white text-stone-600 border-stone-200 hover:border-stone-400'
                      }`}
                    >
                      {done ? <Check className="w-3.5 h-3.5" /> : <span className="font-mono-num">{id}.</span>}
                      {lbl}
                    </button>
                  );
                })}
                {inviteInfo && (
                  <span className="ml-auto px-3 py-1.5 rounded-full bg-orange-50 text-[#EA580C] text-[11px] font-bold border border-orange-200">
                    Invited: {inviteInfo.company_name || inviteInfo.client_email}
                  </span>
                )}
              </div>

              <div className="rounded-3xl bg-white border border-stone-200/90 p-4 sm:p-5 shadow-sm space-y-3 hs-sf" key={step}>
                {step === 1 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <CompanyLogo name={companyName || 'New'} logoUrl={logoUrl || undefined} color={brandColor} size={48} />
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFFDF9] border border-stone-300 hover:border-[#EA580C] text-xs font-bold cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-[#EA580C]" /> Upload Logo
                          <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                        </label>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {SWATCHES.map((c) => (
                          <button key={c} type="button" onClick={() => setBrandColor(c)} className={`w-5 h-5 rounded-full border-2 transition ${brandColor === c ? 'border-[#1C1917] scale-115' : 'border-white shadow'}`} style={{ backgroundColor: c }} />
                        ))}
                      </div>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3.5">
                      <label className="space-y-1"><span className="text-[11px] font-bold text-stone-600">Company Name *</span><input className={inputCls} value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="e.g. Acme Technologies Pvt. Ltd." /></label>
                      <label className="space-y-1"><span className="text-[11px] font-bold text-stone-600">Industry</span><input className={inputCls} value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="e.g. SaaS & Enterprise / IT Services" /></label>
                      <label className="space-y-1 sm:col-span-2"><span className="text-[11px] font-bold text-stone-600">Company Tagline</span><input className={inputCls} value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="e.g. Applied AI infrastructure built for global teams" /></label>
                      <label className="space-y-1"><span className="text-[11px] font-bold text-stone-600">HQ City *</span><input className={inputCls} value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Bengaluru / Hyderabad / Mumbai" /></label>
                      <label className="space-y-1"><span className="text-[11px] font-bold text-stone-600">Country</span><input className={inputCls} value={country} onChange={(e) => setCountry(e.target.value)} placeholder="e.g. India" /></label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-stone-600">Company Size</span>
                        <select className={inputCls} value={companySize} onChange={(e) => setCompanySize(e.target.value)}>
                          <option value="">Select company size...</option>
                          <option>1-10</option>
                          <option>10-50</option>
                          <option>50-250</option>
                          <option>250-1000</option>
                          <option>1000+</option>
                        </select>
                      </label>
                      <label className="space-y-1"><span className="text-[11px] font-bold text-stone-600">GST / Tax ID</span><input className={inputCls} value={gstNumber} onChange={(e) => setGstNumber(e.target.value.toUpperCase())} placeholder="e.g. 29ABCDE1234F1Z5 (optional)" /></label>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {DEPTS.map((d) => {
                        const on = departments.includes(d);
                        return (
                          <button key={d} type="button" onClick={() => toggleDept(d)} className={`px-3 py-1 rounded-full text-[11px] font-bold border transition ${on ? 'bg-[#0D9488] text-white border-[#0D9488]' : 'bg-white text-stone-600 border-stone-200'}`}>
                            {on ? '✓ ' : '+ '}{d}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-3.5">
                      <label className="space-y-1"><span className="text-[11px] font-bold text-stone-600">Owner Full Name *</span><input className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Aarvik Sunkarpally" /></label>
                      <label className="space-y-1"><span className="text-[11px] font-bold text-stone-600">Mobile / WhatsApp</span><input className={inputCls} value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="e.g. +91 98765 43210" /></label>
                      <label className="space-y-1 sm:col-span-2"><span className="text-[11px] font-bold text-stone-600">Work Email *</span><input type="email" className={`${inputCls}`} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="e.g. owner@yourcompany.com" /></label>
                      <div className="sm:col-span-2 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[11px] font-bold text-stone-600">Password * (min 8 chars)</span>
                          <button type="button" onClick={() => setPassword(genPassword())} className="font-bold text-[#EA580C] hover:underline inline-flex items-center gap-1"><RefreshCw className="w-3 h-3" /> Generate</button>
                        </div>
                        <div className="relative">
                          <input type={showPw ? 'text' : 'password'} className={`${inputCls} pr-10`} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="e.g. Create a strong 8+ character password" />
                          <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400">{showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                        </div>
                        <div className="flex gap-1.5">{[1, 2, 3, 4].map((n) => <span key={n} className={`h-1.5 flex-1 rounded-full ${pwStrength >= n ? (n <= 2 ? 'bg-amber-400' : 'bg-[#0D9488]') : 'bg-stone-200'}`} />)}</div>
                      </div>
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-1.5">
                      {([['monthly', 'Monthly (30d)'], ['quarterly', 'Quarterly (90d)'], ['half_yearly', 'Half-Yr (180d)'], ['annual', 'Annual (365d)']] as const).map(([id, lbl]) => (
                        <button key={id} type="button" onClick={() => setBillingCycle(id)} className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${billingCycle === id ? 'bg-[#1C1917] text-white' : 'bg-stone-100 text-stone-600'}`}>
                          {lbl}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      {livePlans.map((p) => {
                        const amt = getTierPrice(p);
                        const active = licenseTier === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setLicenseTier(p.id)}
                            className={`text-left rounded-2xl border-2 p-3 flex flex-col justify-between gap-2 transition hover:-translate-y-0.5 ${
                              active ? 'border-[#EA580C] bg-orange-50/60 shadow-md' : 'border-stone-200 bg-white'
                            }`}
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between">
                                <span className="font-black text-sm">{p.name}</span>
                                {p.recommended && <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#EA580C] text-white">Top</span>}
                              </div>
                              <div className="text-xl font-black font-mono-num">
                                ₹{amt.toLocaleString('en-IN')}<span className="text-[11px] font-semibold text-stone-500">/{cycleUnit}</span>
                              </div>
                              <div className="text-[9.5px] font-bold text-amber-700">+ 18% GST</div>
                              <div className="text-[10px] font-bold text-[#0D9488]">
                                ATS + HRMS · {p.max_employees === -1 || p.id === 'company_enterprise' ? '∞' : (p.max_employees ?? (p.id === 'company_starter' ? 20 : 100))} Emp
                              </div>
                            </div>
                            {Array.isArray(p.features) && p.features.length > 0 && (
                              <ul className="pt-1.5 border-t border-stone-200 space-y-0.5 text-[10px]">
                                {p.features.slice(0, 6).map((ft: any) => (
                                  <li key={ft.label} className={`flex items-start gap-1 ${ft.included ? 'text-stone-700 font-medium' : 'text-stone-400 line-through'}`}>
                                    <span className={ft.included ? 'text-[#0D9488] font-black' : 'text-rose-400 font-black'}>{ft.included ? '✓' : '✕'}</span>
                                    <span className="leading-tight">{ft.label}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {step === 4 && (
                  <div className="space-y-3.5">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <select className={inputCls} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                        <option>UPI / QR Payment</option>
                        <option>Bank Transfer (NEFT/RTGS)</option>
                        <option>Credit / Debit Card (Demo)</option>
                        <option>Purchase Order / Invoice</option>
                      </select>
                      <div className="px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between text-xs">
                        <span><strong>UPI:</strong> hiresphere@okicici</span>
                        <button type="button" onClick={() => { navigator.clipboard?.writeText('hiresphere@okicici'); setCopiedUpi(true); setTimeout(() => setCopiedUpi(false), 1500); }} className="font-bold text-[#EA580C] inline-flex items-center gap-1">
                          {copiedUpi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} Copy
                        </button>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <input className={inputCls} value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} placeholder="Transaction / UTR Reference" />
                      <button type="button" onClick={() => setPaymentReference(`UTR${Date.now().toString().slice(-8)}`)} className="px-3.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-xs font-bold shrink-0">Demo Ref</button>
                    </div>
                    <div className="flex gap-2">
                      <input className={`${inputCls} font-mono-num uppercase`} value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())} placeholder="Coupon code (e.g. WELCOME15)" />
                      {appliedCoupon ? (
                        <button type="button" onClick={() => { setAppliedCoupon(null); setCouponInput(''); }} className="px-3.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold shrink-0">Clear</button>
                      ) : (
                        <button type="button" disabled={couponBusy || !couponInput.trim()} onClick={handleApplyCoupon} className="px-4 rounded-xl bg-[#1C1917] text-white text-xs font-bold disabled:opacity-50 shrink-0 inline-flex items-center gap-1">
                          <Tag className="w-3.5 h-3.5" /> Apply
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="pt-2.5 border-t border-stone-100 flex items-center justify-between gap-3">
                  <button type="button" disabled={step === 1} onClick={() => setStep((s) => (s > 1 ? ((s - 1) as StepId) : s))} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-stone-100 hover:bg-stone-200 text-xs font-bold disabled:opacity-40">
                    <ArrowLeft className="w-4 h-4" /> Back
                  </button>
                  {step < 4 ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (step === 3) setPlanConfirmed(true);
                        setStep((s) => (s < 4 ? ((s + 1) as StepId) : s));
                      }}
                      className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-extrabold shadow-md transition"
                    >
                      Continue <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button type="button" disabled={busy} onClick={handleSubmit} className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-extrabold shadow-md disabled:opacity-60 transition">
                      <ShieldCheck className="w-4 h-4" /> {busy ? 'Submitting...' : 'Confirm & Enroll'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT: BOARDING-PASS PREVIEW CARD (4 cols) */}
            <aside className="lg:col-span-4 lg:sticky lg:top-24 min-w-0">
              <div className="rounded-3xl bg-white border border-stone-200 shadow-lg overflow-hidden">
                <div className="px-5 py-4 text-white flex items-center justify-between" style={{ background: `linear-gradient(135deg, ${brandColor}, #1C1917)` }}>
                  <div>
                    <div className="text-[9.5px] font-bold uppercase tracking-[0.2em] opacity-85">Workspace Pass</div>
                    <div className="text-base font-black truncate max-w-[190px]">{companyName || 'Your Company'}</div>
                  </div>
                  <CompanyLogo name={companyName || 'HS'} logoUrl={logoUrl || undefined} color="#FFFFFF22" size={38} />
                </div>

                <div className="p-5 space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                    <div><div className="text-stone-400 font-bold uppercase text-[9.5px]">HQ</div><div className="font-bold truncate">{[city, country].filter(Boolean).join(', ') || 'City, Country'}</div></div>
                    <div><div className="text-stone-400 font-bold uppercase text-[9.5px]">Plan</div><div className="font-bold text-[#EA580C]">{selectedPlan.name}</div></div>
                    <div className="col-span-2 p-2.5 rounded-xl bg-stone-50 border border-stone-200/80 font-mono-num flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
                      <span className="truncate font-bold">/c/{slugPreview}</span>
                    </div>
                  </div>

                  {/* Perforated Tear Line */}
                  <div className="relative py-2 flex items-center">
                    <span className="w-4 h-4 rounded-full bg-[#FFFDF9] border border-stone-200 -ml-7" />
                    <div className="flex-1 border-t-2 border-dashed border-stone-200" />
                    <span className="w-4 h-4 rounded-full bg-[#FFFDF9] border border-stone-200 -mr-7" />
                  </div>

                  <div className="space-y-1 font-mono-num text-[11.5px]">
                    <div className="flex justify-between text-stone-600"><span className="font-sans">Base ({cycleLabel})</span><span>₹{selectedPrice.toLocaleString('en-IN')}</span></div>
                    {appliedCoupon && discountAmt > 0 && (
                      <div className="flex justify-between text-[#0D9488] font-bold"><span className="font-sans">− {appliedCoupon.coupon_code}</span><span>−₹{discountAmt.toLocaleString('en-IN')}</span></div>
                    )}
                    <div className="flex justify-between text-amber-700"><span className="font-sans">+ GST (18%)</span><span>₹{selectedGst.toLocaleString('en-IN')}</span></div>
                    <div className="flex justify-between pt-2 border-t border-stone-200 text-base font-black text-[#1C1917]">
                      <span className="font-sans">Total Payable</span>
                      <span className="text-[#EA580C]">₹{selectedTotal.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="text-center text-[11px] text-stone-500 mt-3">onboarding@hiresphere.io</div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
};
