import React from 'react';
import { Link } from 'react-router-dom';
import { Globe, Lock, Mail, ShieldCheck } from 'lucide-react';
import { HireSphereLogo } from './primitives';

export interface FooterLink {
  label: string;
  to?: string;
  href?: string;
  onClick?: () => void;
}

export interface FooterColumn {
  heading: string;
  links: FooterLink[];
}

export interface AppFooterProps {
  portalLabel: string;
  variant?: 'full' | 'compact';
  columns?: FooterColumn[];
  quickLinks?: FooterLink[];
  tagline?: string;
  className?: string;
}

const renderFooterLink = (link: FooterLink, idx: number, cls: string) => {
  if (link.onClick) {
    return (
      <button key={`${link.label}-${idx}`} type="button" onClick={link.onClick} className={cls}>
        {link.label}
      </button>
    );
  }
  if (link.href) {
    return (
      <a key={`${link.label}-${idx}`} href={link.href} target="_blank" rel="noreferrer" className={cls}>
        {link.label}
      </a>
    );
  }
  return (
    <Link key={`${link.label}-${idx}`} to={link.to || '/'} className={cls}>
      {link.label}
    </Link>
  );
};

/**
 * Shared, theme-aware footer rendered across every HireSphere module & portal
 * (Public Marketplace, Candidate Studio, Employer ATS, Master Admin, and Auth screens).
 */
export const AppFooter: React.FC<AppFooterProps> = ({
  portalLabel,
  variant = 'compact',
  columns = [],
  quickLinks = [],
  tagline = 'AI-powered multi-tenant job marketplace & enterprise ATS built for India and global teams.',
  className = '',
}) => {
  const year = new Date().getFullYear();

  if (variant === 'full') {
    return (
      <footer
        className={`border-t mt-12 no-print ${className}`}
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
          {/* Brand column */}
          <div className="lg:col-span-4 space-y-4">
            <HireSphereLogo size={32} subtitle={portalLabel} />
            <p className="text-xs leading-relaxed max-w-xs" style={{ color: 'var(--hs-muted)' }}>
              {tagline}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border"
                style={{ backgroundColor: 'var(--hs-jade-soft)', borderColor: 'var(--hs-border)', color: 'var(--hs-jade)' }}
              >
                <ShieldCheck className="w-3.5 h-3.5" /> DPDP Ready
              </span>
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border"
                style={{ backgroundColor: 'var(--hs-saffron-soft)', borderColor: 'var(--hs-border)', color: 'var(--hs-saffron)' }}
              >
                <Lock className="w-3.5 h-3.5" /> RBAC &amp; Audit
              </span>
            </div>
          </div>

          {/* Link columns */}
          {columns.map((col) => (
            <div key={col.heading} className="lg:col-span-2 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-[0.12em]" style={{ color: 'var(--hs-ink)' }}>
                {col.heading}
              </h4>
              <ul className="space-y-2">
                {col.links.map((lk, i) => (
                  <li key={`${lk.label}-${i}`}>
                    {renderFooterLink(
                      lk,
                      i,
                      'text-xs font-medium transition hover:underline text-[var(--hs-muted)] hover:text-[var(--hs-saffron)] text-left'
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {/* Contact & Status column */}
          <div className="lg:col-span-2 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-[0.12em]" style={{ color: 'var(--hs-ink)' }}>
              Support
            </h4>
            <div className="space-y-2 text-xs" style={{ color: 'var(--hs-muted)' }}>
              <a href="mailto:support@hiresphere.in" className="flex items-center gap-1.5 hover:underline">
                <Mail className="w-3.5 h-3.5 shrink-0" /> support@hiresphere.in
              </a>
              <div className="flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 shrink-0" /> India · Global (INR / USD)
              </div>
              <div className="inline-flex items-center gap-1.5 pt-1 font-semibold" style={{ color: 'var(--hs-jade)' }}>
                <span className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: 'var(--hs-jade)' }} />
                All systems operational
              </div>
            </div>
          </div>
        </div>

        <div className="border-t" style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-alt)' }}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--hs-muted)' }}>
            <span>&copy; {year} <strong style={{ color: 'var(--hs-ink)' }}>HireSphere</strong>. All rights reserved.</span>
            <div className="flex items-center gap-4 flex-wrap justify-center">
              <span>Free for Job Seekers</span>
              <span>·</span>
              <span>Licensed for Companies &amp; Recruiters</span>
              <span>·</span>
              <span className="font-mono-num">v1.0.0</span>
            </div>
          </div>
        </div>
      </footer>
    );
  }

  // Compact enterprise workspace footer (Employer ATS, Master Admin & Auth screens)
  return (
    <footer
      className={`border-t no-print ${className}`}
      style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-muted)' }}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row items-center justify-between gap-3 text-[11.5px]">
        <div className="flex items-center gap-2.5 flex-wrap justify-center md:justify-start">
          <span className="font-bold" style={{ color: 'var(--hs-ink)' }}>HireSphere</span>
          <span className="opacity-40">|</span>
          <span>{portalLabel}</span>
          <span className="opacity-40">·</span>
          <span>&copy; {year} All rights reserved</span>
        </div>

        {quickLinks.length > 0 && (
          <nav className="flex items-center gap-4 flex-wrap justify-center">
            {quickLinks.map((lk, i) =>
              renderFooterLink(lk, i, 'font-medium transition hover:underline hover:text-[var(--hs-saffron)]')
            )}
          </nav>
        )}

        <div className="flex items-center gap-3 shrink-0">
          <span className="inline-flex items-center gap-1 font-medium" style={{ color: 'var(--hs-jade)' }}>
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--hs-jade)' }} />
            Operational
          </span>
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--hs-saffron)' }} />
            DPDP &amp; RBAC
          </span>
          <span className="font-mono-num opacity-70">v1.0</span>
        </div>
      </div>
    </footer>
  );
};
