import React, { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Check, Clock, Copy, RefreshCw, ShieldCheck, Tag, X, XCircle } from 'lucide-react';
import { api, Badge, Button, Card, useAuth, useToast } from '@hiresphere/shared-ui';

const TIER_RANK: Record<string, number> = {
  company_starter: 1,
  company_growth: 2,
  company_enterprise: 3,
};

export const PlanUpgradeSection: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();
  const userTier = String(user?.company?.license_tier || '').toLowerCase();

  const catalogQ = useQuery({
    queryKey: ['emp-pricing-catalog'],
    queryFn: () => api.get('/licenses/pricing-catalog'),
  });
  const upgradeStatusQ = useQuery({
    queryKey: ['emp-upgrade-status'],
    queryFn: () => api.get('/licenses/upgrade-status'),
    refetchInterval: 15000,
  });
  const activeLic = upgradeStatusQ.data?.data?.active_license;
  const upgradeReq = upgradeStatusQ.data?.data?.upgrade_request;
  const currentTier = String(activeLic?.tier || userTier || '').toLowerCase();
  const currentRank = TIER_RANK[currentTier] || 0;

  useEffect(() => {
    const liveTier = String(activeLic?.tier || '').toLowerCase();
    if (liveTier && userTier && liveTier !== userTier) {
      refreshUser();
    }
  }, [activeLic?.tier, userTier, refreshUser]);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'quarterly' | 'half_yearly' | 'annual'>('quarterly');
  const [selectedTier, setSelectedTier] = useState<any | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('UPI / QR Payment');
  const [paymentRef, setPaymentRef] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<any | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);

  const plans: any[] = catalogQ.data?.data || [];

  const getPrice = (p: any) => {
    const annual = Number(p.annual_price_inr ?? 59999);
    if (billingCycle === 'monthly') return Number(p.monthly_price_inr ?? Math.round(annual * 0.1));
    if (billingCycle === 'quarterly') return Number(p.quarterly_price_inr ?? Math.round(annual * 0.28));
    if (billingCycle === 'half_yearly') return Number(p.half_yearly_price_inr ?? Math.round(annual * 0.54));
    return annual;
  };
  const cycleUnit = billingCycle === 'monthly' ? 'mo' : billingCycle === 'quarterly' ? 'qtr' : billingCycle === 'half_yearly' ? '6mo' : 'yr';
  const cycleLabel = billingCycle === 'monthly' ? 'Monthly (30d)' : billingCycle === 'quarterly' ? 'Quarterly (90d)' : billingCycle === 'half_yearly' ? 'Half-Yearly (180d)' : 'Annual (365d)';

  const baseAmt = selectedTier ? getPrice(selectedTier) : 0;
  const discountAmt = appliedCoupon
    ? appliedCoupon.discount_type === 'percent'
      ? Math.min(baseAmt, Math.round(baseAmt * (Number(appliedCoupon.discount_value || 0) / 100)))
      : Math.min(baseAmt, Math.round(Number(appliedCoupon.discount_value || 0)))
    : 0;
  const taxableAmt = Math.max(0, baseAmt - discountAmt);
  const gstAmt = Math.round(taxableAmt * 0.18);
  const totalAmt = taxableAmt + gstAmt;

  const applyCoupon = async () => {
    if (!selectedTier || !couponInput.trim()) return;
    setCouponBusy(true);
    try {
      const r = await api.post('/licenses/apply-coupon', {
        code: couponInput.trim().toUpperCase(),
        tier: selectedTier.id,
        billing_cycle: billingCycle,
      });
      setAppliedCoupon(r.data);
      toast(`Coupon ${r.data.coupon_code} applied!`, 'success');
    } catch (e: any) {
      setAppliedCoupon(null);
      toast(e?.message || 'Invalid coupon code', 'error');
    } finally {
      setCouponBusy(false);
    }
  };

  const submitMut = useMutation({
    mutationFn: () =>
      api.post('/licenses/request-upgrade', {
        tier: selectedTier.id,
        billing_cycle: billingCycle,
        coupon_code: appliedCoupon?.coupon_code || undefined,
        payment_method: paymentMethod,
        payment_reference: paymentRef.trim(),
      }),
    onSuccess: (r: any) => {
      toast(r?.message || 'Upgrade request submitted!', 'success');
      setSelectedTier(null);
      setPaymentRef('');
      setCouponInput('');
      setAppliedCoupon(null);
      upgradeStatusQ.refetch();
    },
    onError: (e: any) => toast(e?.message || 'Upgrade request failed', 'error'),
  });

  if (!plans.length) return null;

  return (
    <Card className="space-y-4 border-2 border-indigo-200/70">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-indigo-600">Plan Upgrade Center</div>
          <h3 className="text-base font-extrabold">Upgrade Your ATS + HRMS Plan</h3>
          <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
            Switch to a higher tier to unlock more employees, recruiter seats, BGV, IT/Facilities, Finance &amp; Exit Clearances.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => { upgradeStatusQ.refetch(); refreshUser(); }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold hover:bg-slate-50 transition"
            style={{ borderColor: 'var(--hs-border)' }}
            title="Check latest approval status"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${upgradeStatusQ.isFetching ? 'animate-spin' : ''}`} />
            Refresh Status
          </button>
          <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            {([['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['half_yearly', 'Half-Yr'], ['annual', 'Annual']] as const).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setBillingCycle(id)}
                className={`px-3 py-1 rounded-lg text-[11px] font-extrabold transition ${billingCycle === id ? 'bg-indigo-600 text-white shadow-sm' : 'opacity-70 hover:opacity-100'}`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {upgradeReq?.status === 'awaiting_upgrade_payment' && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-extrabold">Upgrade Pending Master Admin Verification</div>
              <div className="text-[11px] text-amber-900 mt-0.5">
                Requested <strong>{upgradeReq.plan_name}</strong> ({String(upgradeReq.billing_cycle || 'quarterly').replace('_', '-')}) ·{' '}
                <strong className="font-mono-num">₹{Number(upgradeReq.amount_inr || 0).toLocaleString('en-IN')}</strong>
                {upgradeReq.payment_reference ? <> · Ref: <strong className="font-mono-num">{upgradeReq.payment_reference}</strong></> : null}
              </div>
            </div>
          </div>
          <Badge tone="saffron" dot>Awaiting Approval</Badge>
        </div>
      )}

      {upgradeReq?.status === 'confirmed' && upgradeReq?.request_type === 'upgrade' && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-950">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-extrabold">Plan Upgrade Approved &amp; Active</div>
              <div className="text-[11px] text-emerald-900 mt-0.5">
                {upgradeReq.previous_plan_name ? <>Upgraded from {upgradeReq.previous_plan_name} to </> : null}
                <strong>{upgradeReq.plan_name}</strong> ({String(upgradeReq.billing_cycle || '').replace('_', '-')})
                {upgradeReq.approved_at ? <> on {new Date(upgradeReq.approved_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</> : null}.
                All features &amp; limits are unlocked.
              </div>
            </div>
          </div>
          <Badge tone="jade" dot>Approved</Badge>
        </div>
      )}

      {upgradeReq?.status === 'rejected' && upgradeReq?.request_type === 'upgrade' && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-950">
          <div className="flex items-start gap-2.5">
            <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-extrabold">Upgrade Request Declined</div>
              <div className="text-[11px] text-rose-900 mt-0.5">
                Requested <strong>{upgradeReq.plan_name}</strong> was not approved. Reason: <strong>{upgradeReq.rejection_reason || 'Payment could not be verified.'}</strong> Your current plan remains active.
              </div>
            </div>
          </div>
          <Badge tone="rose" dot>Declined</Badge>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {plans.map((p) => {
          const isCurrent = p.id === currentTier;
          const isPendingThis = upgradeReq?.status === 'awaiting_upgrade_payment' && upgradeReq?.tier === p.id;
          const rank = TIER_RANK[p.id] || 0;
          const canUpgrade = rank > currentRank;
          const amt = getPrice(p);
          return (
            <div
              key={p.id}
              className={`rounded-2xl border-2 p-4 flex flex-col justify-between gap-3 transition ${
                isCurrent ? 'border-emerald-500 bg-emerald-50/40' : isPendingThis ? 'border-amber-400 bg-amber-50/40' : p.recommended ? 'border-indigo-400 bg-indigo-50/30' : 'border-slate-200 bg-white'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-base text-slate-900">{p.name}</span>
                  {isCurrent ? <Badge tone="jade">Current Plan</Badge> : isPendingThis ? <Badge tone="saffron">Pending</Badge> : p.recommended ? <Badge tone="indigo">Popular</Badge> : null}
                </div>
                <div className="text-2xl font-black font-mono-num text-slate-900">
                  ₹{amt.toLocaleString('en-IN')}<span className="text-xs font-semibold text-slate-500">/{cycleUnit}</span>
                </div>
                <div className="text-[10.5px] font-bold text-amber-700">+ 18% GST (₹{Math.round(amt * 0.18).toLocaleString('en-IN')})</div>
                <div className="text-[11px] font-bold text-emerald-700">
                  ATS + HRMS · {p.max_employees === -1 ? 'Unlimited' : `Up to ${p.max_employees}`} Employees
                </div>
                <div className="text-[11px] text-slate-500">{p.seats === -1 ? 'Unlimited' : p.seats} Seats · {p.jobs === -1 ? 'Unlimited' : p.jobs} Jobs</div>
                {Array.isArray(p.features) && p.features.length > 0 && (
                  <ul className="pt-2 border-t border-slate-200 space-y-1 text-[10.5px]">
                    {p.features.slice(0, 6).map((ft: any) => (
                      <li key={ft.label} className={`flex items-start gap-1.5 ${ft.included ? 'text-slate-700 font-medium' : 'text-slate-400 line-through'}`}>
                        <span className={ft.included ? 'text-emerald-600 font-black' : 'text-rose-400 font-black'}>{ft.included ? '✓' : '✕'}</span>
                        <span>{ft.label}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {isCurrent ? (
                <Button size="sm" variant="outline" disabled className="w-full">Active Plan</Button>
              ) : isPendingThis ? (
                <Button size="sm" variant="outline" disabled className="w-full">Verification Pending</Button>
              ) : (
                <Button
                  size="sm"
                  variant={canUpgrade ? 'saffron' : 'outline'}
                  className="w-full"
                  onClick={() => {
                    setSelectedTier(p);
                    setAppliedCoupon(null);
                    setCouponInput('');
                  }}
                >
                  {canUpgrade ? `Upgrade to ${p.name}` : `Switch to ${p.name}`} <ArrowUpRight className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>
          );
        })}
      </div>

      {selectedTier && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 backdrop-blur-sm p-4" onClick={() => setSelectedTier(null)}>
          <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4 text-slate-900" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-indigo-600">Upgrade Checkout</div>
                <h3 className="text-lg font-black">{selectedTier.name} · {cycleLabel}</h3>
              </div>
              <button type="button" onClick={() => setSelectedTier(null)} className="p-1.5 rounded-xl hover:bg-slate-100"><X className="w-4 h-4" /></button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span><strong>UPI:</strong> hiresphere@okicici</span>
                <button type="button" onClick={() => { navigator.clipboard?.writeText('hiresphere@okicici'); setCopiedUpi(true); setTimeout(() => setCopiedUpi(false), 1500); }} className="font-bold text-indigo-600 inline-flex items-center gap-1">
                  {copiedUpi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} Copy
                </button>
              </div>
              <select className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                <option>UPI / QR Payment</option>
                <option>Bank Transfer (NEFT/RTGS)</option>
                <option>Credit / Debit Card (Demo)</option>
                <option>Purchase Order / Invoice</option>
              </select>
              <div className="flex gap-2">
                <input className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs" placeholder="UTR / Transaction Ref" value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} />
                <button type="button" onClick={() => setPaymentRef(`UPG${Date.now().toString().slice(-8)}`)} className="px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[11px] font-bold shrink-0">Demo Ref</button>
              </div>
              <div className="flex gap-2">
                <input className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono-num uppercase" placeholder="Coupon code (optional)" value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())} />
                {appliedCoupon ? (
                  <button type="button" onClick={() => { setAppliedCoupon(null); setCouponInput(''); }} className="px-3 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold shrink-0">Clear</button>
                ) : (
                  <button type="button" disabled={couponBusy || !couponInput.trim()} onClick={applyCoupon} className="px-3.5 rounded-xl bg-indigo-600 text-white text-[11px] font-bold disabled:opacity-50 shrink-0 inline-flex items-center gap-1">
                    <Tag className="w-3 h-3" /> Apply
                  </button>
                )}
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1 font-mono-num">
                <div className="flex justify-between"><span className="font-sans text-slate-600">Base Price</span><span>₹{baseAmt.toLocaleString('en-IN')}</span></div>
                {appliedCoupon && discountAmt > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold"><span className="font-sans">− Coupon ({appliedCoupon.coupon_code})</span><span>−₹{discountAmt.toLocaleString('en-IN')}</span></div>
                )}
                <div className="flex justify-between text-amber-700"><span className="font-sans">+ GST (18%)</span><span>₹{gstAmt.toLocaleString('en-IN')}</span></div>
                <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-black text-slate-900"><span className="font-sans">Total Payable</span><span>₹{totalAmt.toLocaleString('en-IN')}</span></div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setSelectedTier(null)}>Cancel</Button>
              <Button variant="saffron" size="sm" loading={submitMut.isPending} onClick={() => submitMut.mutate()}>
                <ShieldCheck className="w-3.5 h-3.5" /> Submit Upgrade Request
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
};
