import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Loader2, Inbox } from 'lucide-react';

export function cn(...inputs: any[]) {
  return twMerge(clsx(inputs));
}

/** Dynamic HireSphere prism logo mark adapting cleanly to the active color theme. */
export const HireSphereLogo: React.FC<{ size?: number; subtitle?: string; inverted?: boolean }> = ({
  size = 34,
  subtitle,
}) => (
  <div className="flex items-center gap-2.5 select-none">
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-label="HireSphere logo">
      <defs>
        <linearGradient id="hsDynA" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" style={{ stopColor: 'var(--hs-saffron)' }} />
          <stop offset="100%" style={{ stopColor: 'var(--hs-saffron-end)' }} />
        </linearGradient>
        <linearGradient id="hsDynB" x1="40" y1="0" x2="0" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" style={{ stopColor: 'var(--hs-orchid)' }} />
          <stop offset="100%" style={{ stopColor: 'var(--hs-saffron)' }} />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#hsDynA)" />
      <circle cx="20" cy="20" r="10.5" stroke="#FFFFFF" strokeWidth="2.4" strokeOpacity="0.9" fill="none" />
      <path d="M14 20H26M20 14V26" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.92" />
      <circle cx="27.5" cy="12.5" r="3.2" fill="url(#hsDynB)" stroke="#FFFFFF" strokeWidth="1.5" />
    </svg>
    <div className="leading-none">
      <div className="font-display font-extrabold text-[17px] tracking-tight" style={{ color: 'var(--hs-ink)' }}>
        Hire<span style={{ color: 'var(--hs-saffron)' }}>Sphere</span>
      </div>
      {subtitle && (
        <div className="text-[10px] font-semibold uppercase tracking-[0.12em] mt-0.5" style={{ color: 'var(--hs-muted)' }}>
          {subtitle}
        </div>
      )}
    </div>
  </div>
);

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'saffron' | 'jade' | 'outline' | 'ghost' | 'danger';
    size?: 'sm' | 'md' | 'lg';
    loading?: boolean;
  }
> = ({ variant = 'primary', size = 'md', loading, className, children, disabled, ...props }) => {
  const sizes = {
    sm: 'px-3.5 py-1.5 text-xs gap-1.5',
    md: 'px-5 py-2.5 text-sm gap-2',
    lg: 'px-6 py-3 text-sm font-semibold gap-2',
  };
  const styles: Record<string, React.CSSProperties> = {
    primary: { backgroundColor: 'var(--hs-indigo)', color: 'var(--hs-surface-solid)', borderRadius: 'var(--hs-btn-radius)' },
    saffron: { background: 'linear-gradient(135deg, var(--hs-saffron) 0%, var(--hs-saffron-end) 100%)', color: 'var(--hs-saffron-ink)', borderRadius: 'var(--hs-btn-radius)', boxShadow: '0 8px 20px -10px color-mix(in srgb, var(--hs-saffron) 65%, transparent)' },
    jade: { backgroundColor: 'var(--hs-jade)', color: '#FFFFFF', borderRadius: 'var(--hs-btn-radius)' },
    outline: { backgroundColor: 'var(--hs-surface-solid)', color: 'var(--hs-ink)', border: '1px solid var(--hs-border)', borderRadius: 'var(--hs-btn-radius)' },
    ghost: { backgroundColor: 'transparent', color: 'var(--hs-ink)', borderRadius: 'var(--hs-btn-radius)' },
    danger: { backgroundColor: 'var(--hs-rose)', color: '#FFFFFF', borderRadius: 'var(--hs-btn-radius)' },
  };
  return (
    <button
      style={styles[variant]}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-semibold transition-all duration-150 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed hover:-translate-y-[1px]',
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
      {children}
    </button>
  );
};

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  hover?: boolean;
  onClick?: () => void;
}> = ({ children, className, style, hover, onClick }) => (
  <div onClick={onClick} style={style} className={cn('hs-card p-6', hover && 'hs-card-hover cursor-pointer', className)}>
    {children}
  </div>
);

export const Badge: React.FC<{
  children: React.ReactNode;
  tone?: 'indigo' | 'saffron' | 'jade' | 'orchid' | 'rose' | 'neutral';
  dot?: boolean;
  className?: string;
}> = ({ children, tone = 'neutral', dot, className }) => {
  const map: Record<string, { bg: string; fg: string }> = {
    indigo: { bg: 'var(--hs-indigo-soft)', fg: 'var(--hs-indigo)' },
    saffron: { bg: 'var(--hs-saffron-soft)', fg: 'var(--hs-saffron)' },
    jade: { bg: 'var(--hs-jade-soft)', fg: '#047857' },
    orchid: { bg: 'var(--hs-orchid-soft)', fg: 'var(--hs-orchid)' },
    rose: { bg: 'var(--hs-rose-soft)', fg: 'var(--hs-rose)' },
    neutral: { bg: 'var(--hs-surface-alt)', fg: 'var(--hs-muted)' },
  };
  return (
    <span
      style={{ backgroundColor: map[tone].bg, color: map[tone].fg }}
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap',
        className
      )}
    >
      {dot && <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: map[tone].fg }} />}
      {children}
    </span>
  );
};

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string }> = ({
  label, error, className, ...props
}) => (
  <label className="block w-full">
    {label && <span className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--hs-ink)' }}>{label}</span>}
    <input
      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: error ? 'var(--hs-rose)' : 'var(--hs-border)', color: 'var(--hs-ink)' }}
      className={cn('w-full px-4 py-2.5 text-sm rounded-2xl border outline-none focus:ring-2 focus:ring-[#F45D48]/25 focus:border-[#F45D48] transition', className)}
      {...props}
    />
    {error && <span className="text-xs mt-1 block" style={{ color: 'var(--hs-rose)' }}>{error}</span>}
  </label>
);

export const Textarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }> = ({
  label, className, ...props
}) => (
  <label className="block w-full">
    {label && <span className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--hs-ink)' }}>{label}</span>}
    <textarea
      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
      className={cn('w-full px-4 py-3 text-sm rounded-2xl border outline-none focus:ring-2 focus:ring-[#F45D48]/25 focus:border-[#F45D48] transition min-h-[96px]', className)}
      {...props}
    />
  </label>
);

export const Select: React.FC<
  React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; options: { value: string; label: string }[] }
> = ({ label, options, className, ...props }) => (
  <label className="block w-full">
    {label && <span className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--hs-ink)' }}>{label}</span>}
    <select
      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
      className={cn('w-full px-4 py-2.5 text-sm rounded-2xl border outline-none focus:ring-2 focus:ring-[#F45D48]/25 focus:border-[#F45D48] transition', className)}
      {...props}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  </label>
);

export const StatCard: React.FC<{
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
  accent?: 'indigo' | 'saffron' | 'jade' | 'orchid' | 'rose';
}> = ({ label, value, sub, icon, accent = 'indigo' }) => {
  const grad = {
    indigo: 'var(--hs-indigo)',
    saffron: 'linear-gradient(135deg, var(--hs-saffron), var(--hs-saffron-end))',
    jade: 'var(--hs-jade)',
    orchid: 'var(--hs-orchid)',
    rose: 'var(--hs-rose)',
  }[accent];
  return (
    <Card className="relative overflow-hidden">
      <div className="flex items-center gap-4">
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm"
          style={{ background: grad, color: accent === 'saffron' ? 'var(--hs-saffron-ink)' : (accent === 'indigo' ? 'var(--hs-surface-solid)' : '#FFFFFF') }}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium" style={{ color: 'var(--hs-muted)' }}>{label}</p>
          <p className="text-2xl font-bold font-mono-num leading-tight mt-0.5" style={{ color: 'var(--hs-ink)' }}>{value}</p>
          {sub && <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--hs-muted)' }}>{sub}</p>}
        </div>
      </div>
    </Card>
  );
};

export const PageHeader: React.FC<{ title: string; subtitle?: string; eyebrow?: string; actions?: React.ReactNode }> = ({
  title, subtitle, eyebrow, actions,
}) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-7">
    <div>
      {eyebrow && (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1 rounded-full mb-2" style={{ backgroundColor: 'var(--hs-saffron-soft)', color: 'var(--hs-saffron)' }}>
          {eyebrow}
        </span>
      )}
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight" style={{ color: 'var(--hs-ink)' }}>{title}</h1>
      {subtitle && <p className="text-sm mt-1 max-w-2xl" style={{ color: 'var(--hs-muted)' }}>{subtitle}</p>}
    </div>
    {actions && <div className="flex items-center gap-2.5 flex-wrap">{actions}</div>}
  </div>
);

export const EmptyState: React.FC<{ title: string; description: string; action?: React.ReactNode }> = ({
  title, description, action,
}) => (
  <div className="hs-card p-12 text-center hs-dot-grid">
      <div className="flex items-center justify-center">
        <span className="w-11 h-11 rounded-2xl flex items-center justify-center" style={{ background: 'linear-gradient(135deg, var(--hs-saffron), var(--hs-orchid))', color: 'var(--hs-saffron-ink)' }}>
          <Inbox className="w-5 h-5" />
        </span>
      </div>
    <h3 className="text-base font-bold" style={{ color: 'var(--hs-ink)' }}>{title}</h3>
    <p className="text-sm mt-1 max-w-md mx-auto" style={{ color: 'var(--hs-muted)' }}>{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const SkeletonCard: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div className="hs-card p-6 animate-pulse space-y-3">
    <div className="h-4 w-1/3 rounded-full" style={{ backgroundColor: 'var(--hs-surface-alt)' }} />
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="h-3 rounded-full w-full" style={{ backgroundColor: 'var(--hs-surface-alt)' }} />
    ))}
  </div>
);

export const ProgressBar: React.FC<{ value: number; color?: string }> = ({ value, color = 'var(--hs-saffron)' }) => (
  <div className="w-full h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>
    <div
      className="h-full rounded-full transition-all duration-500"
      style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color === 'var(--hs-saffron)' ? 'linear-gradient(90deg, var(--hs-saffron), var(--hs-saffron-end))' : color }}
    />
  </div>
);

export const Modal: React.FC<{ open: boolean; title: string; onClose: () => void; children: React.ReactNode }> = ({
  open, title, onClose, children,
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#182230]/40 backdrop-blur-md p-4">
      <div className="hs-card w-full max-w-xl max-h-[90vh] overflow-y-auto p-6" style={{ backgroundColor: 'var(--hs-surface-solid)' }}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold" style={{ color: 'var(--hs-ink)' }}>{title}</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full flex items-center justify-center text-sm hover:opacity-75" style={{ backgroundColor: 'var(--hs-surface-alt)' }}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const statusTone = (status: string): 'indigo' | 'saffron' | 'jade' | 'orchid' | 'rose' | 'neutral' => {
  if (['verified', 'published', 'active', 'accepted', 'offer_accepted', 'hired', 'paid', 'captured', 'completed', 'resolved', 'selected'].includes(status)) return 'jade';
  if (['interview_scheduled', 'shortlisted', 'offer_released', 'featured', 'submitted', 'resubmitted'].includes(status)) return 'saffron';
  if (['assessment_pending', 'screening', 'in_progress', 'trialing'].includes(status)) return 'orchid';
  if (['rejected', 'withdrawn', 'suspended', 'failed', 'cancelled', 'offer_rejected', 'expired'].includes(status)) return 'rose';
  if (['applied', 'application_received', 'pending_approval', 'under_review', 'open'].includes(status)) return 'indigo';
  return 'neutral';
};

/** Crisp SVG radial progress gauge adapting automatically to active skin tokens. */
export const RadialGauge: React.FC<{ value: number; size?: number; stroke?: number; label?: string; color?: string }> = ({
  value, size = 96, stroke = 9, label, color = 'var(--hs-saffron)',
}) => {
  const clamped = Math.min(100, Math.max(0, value));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.7s cubic-bezier(0.22,1,0.36,1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span className="font-bold font-mono-num" style={{ fontSize: Math.round(size * 0.22) }}>{clamped}%</span>
        {label && <span className="text-[9px] uppercase tracking-wider opacity-80 mt-0.5">{label}</span>}
      </div>
    </div>
  );
};

/** Rich skin-reactive atmospheric hero banner anchoring dashboards. */
export const HeroBanner: React.FC<{
  eyebrow: string;
  title: React.ReactNode;
  subtitle: string;
  actions?: React.ReactNode;
  right?: React.ReactNode;
}> = ({ eyebrow, title, subtitle, actions, right }) => (
  <div
    className="relative overflow-hidden p-6 sm:p-8 text-white shadow-lg"
    style={{
      borderRadius: 'var(--hs-radius)',
      background: 'linear-gradient(125deg, #0F172A 0%, color-mix(in srgb, var(--hs-saffron) 72%, #0F172A) 58%, color-mix(in srgb, var(--hs-orchid) 68%, #0F172A) 100%)',
    }}
  >
    <div className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full opacity-25 blur-3xl" style={{ backgroundColor: 'var(--hs-saffron-end)' }} />
    <div className="pointer-events-none absolute -bottom-24 left-10 w-64 h-64 rounded-full opacity-20 blur-3xl" style={{ backgroundColor: 'var(--hs-orchid)' }} />
    <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
      <div className="space-y-2.5 max-w-2xl">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-white/15 backdrop-blur-sm border border-white/20">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
          {eyebrow}
        </span>
        <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">{title}</h1>
        <p className="text-sm text-white/80 leading-relaxed max-w-xl">{subtitle}</p>
        {actions && <div className="flex flex-wrap gap-2.5 pt-2">{actions}</div>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  </div>
);

/** Crisp Bento quick-module launcher tile. */
export const QuickModuleCard: React.FC<{
  title: string;
  desc: string;
  icon: React.ReactNode;
  badge?: string | number;
  tone?: 'indigo' | 'saffron' | 'jade' | 'orchid' | 'rose';
  onClick?: () => void;
}> = ({ title, desc, icon, badge, tone = 'saffron', onClick }) => {
  const map = {
    indigo: { bg: 'var(--hs-indigo-soft)', fg: 'var(--hs-indigo)' },
    saffron: { bg: 'var(--hs-saffron-soft)', fg: 'var(--hs-saffron)' },
    jade: { bg: 'var(--hs-jade-soft)', fg: 'var(--hs-jade)' },
    orchid: { bg: 'var(--hs-orchid-soft)', fg: 'var(--hs-orchid)' },
    rose: { bg: 'var(--hs-rose-soft)', fg: 'var(--hs-rose)' },
  }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      className="hs-card hs-card-hover p-4 text-left w-full flex items-start gap-3.5 group"
    >
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-110"
        style={{ backgroundColor: map.bg, color: map.fg }}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-sm truncate" style={{ color: 'var(--hs-ink)' }}>{title}</span>
          {badge !== undefined && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0" style={{ backgroundColor: map.bg, color: map.fg }}>{badge}</span>
          )}
        </div>
        <p className="text-xs mt-0.5 line-clamp-1" style={{ color: 'var(--hs-muted)' }}>{desc}</p>
      </div>
    </button>
  );
};
