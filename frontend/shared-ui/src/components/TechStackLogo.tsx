import React, { useState } from 'react';
import { API_BASE } from '../lib/api';

function resolveLogoUrl(url?: string | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  if (url.startsWith('/api/')) {
    const origin = API_BASE.replace(/\/api\/v1\/?$/, '');
    return `${origin}${url}`;
  }
  return url;
}

/**
 * Official Devicons vector URLs for authentic real tech stack logos,
 * paired with crisp inline geometric SVG fallbacks (never two-letter text monograms!).
 */
const DEVICON_URLS: Record<string, string> = {
  python: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/python/python-original.svg',
  react: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/react/react-original.svg',
  typescript: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/typescript/typescript-original.svg',
  javascript: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/javascript/javascript-original.svg',
  fastapi: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/fastapi/fastapi-original.svg',
  postgresql: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/postgresql/postgresql-original.svg',
  docker: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/docker/docker-original.svg',
  kubernetes: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/kubernetes/kubernetes-original.svg',
  aws: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/amazonwebservices/amazonwebservices-original-wordmark.svg',
  azure: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/azure/azure-original.svg',
  go: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/go/go-original.svg',
  java: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/java/java-original.svg',
  'node.js': 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/nodejs/nodejs-original.svg',
  redis: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/redis/redis-original.svg',
  'tailwind css': 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/tailwindcss/tailwindcss-original.svg',
  figma: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/figma/figma-original.svg',
  sql: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/azuresqldatabase/azuresqldatabase-original.svg',
  'machine learning': 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/tensorflow/tensorflow-original.svg',
  'llms & rag': 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/pytorch/pytorch-original.svg',
  playwright: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/playwright/playwright-original.svg',
  pytest: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/pytest/pytest-original.svg',
  terraform: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/terraform/terraform-original.svg',
  git: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/git/git-original.svg',
  graphql: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/graphql/graphql-plain.svg',
  mongodb: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/mongodb/mongodb-original.svg',
  nextjs: 'https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/nextjs/nextjs-original.svg',
};

const FallbackStackIcon: React.FC<{ name: string; size: number }> = ({ name, size }) => {
  const k = (name || '').toLowerCase();
  const s = Math.round(size * 0.56);
  // Real geometric icon glyphs (zero plain letters)
  if (k.includes('system') || k.includes('arch')) {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#0095EB" strokeWidth="2">
        <rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" />
        <path d="M10 6.5h4M6.5 10v4M17.5 10v4M10 17.5h4" />
      </svg>
    );
  }
  if (k.includes('ai') || k.includes('llm') || k.includes('ml') || k.includes('learning')) {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#7C3AED" strokeWidth="2">
        <path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4L12 3z" fill="#7C3AED" fillOpacity="0.18" />
      </svg>
    );
  }
  if (k.includes('product') || k.includes('strategy')) {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#E11D48" strokeWidth="2">
        <polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5" fill="#E11D48" fillOpacity="0.14" />
        <circle cx="12" cy="12" r="3" fill="#E11D48" />
      </svg>
    );
  }
  if (k.includes('cloud') || k.includes('aws') || k.includes('azure')) {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#0284C7" strokeWidth="2">
        <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" fill="#0284C7" fillOpacity="0.15" />
      </svg>
    );
  }
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#0D9488" strokeWidth="2">
      <polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" />
    </svg>
  );
};

export const TechStackLogo: React.FC<{ name: string; size?: number }> = ({ name, size = 46 }) => {
  const [failed, setFailed] = useState(false);
  const url = DEVICON_URLS[(name || '').trim().toLowerCase()];

  return (
    <div
      className="rounded-xl border flex items-center justify-center bg-white shadow-sm shrink-0 p-2"
      style={{ width: size, height: size, borderColor: 'var(--hs-border)' }}
      title={name}
    >
      {url && !failed ? (
        <img
          src={url}
          alt={`${name} logo`}
          className="w-full h-full object-contain"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <FallbackStackIcon name={name} size={size} />
      )}
    </div>
  );
};

/** Symbolic company logo component — renders real logo image, or crisp geometric emblem (never alphabet initials!). */
export const CompanyLogo: React.FC<{
  name: string;
  logoUrl?: string | null;
  color?: string | null;
  size?: number;
}> = ({ name, logoUrl, color = '#0095EB', size = 44 }) => {
  const [imgErr, setImgErr] = useState(false);
  const accent = color || '#0095EB';
  const resolved = resolveLogoUrl(logoUrl);

  if (resolved && !imgErr) {
    return (
      <img
        src={resolved}
        alt={`${name} logo`}
        onError={() => setImgErr(true)}
        className="rounded-xl object-contain bg-white border shadow-sm shrink-0 p-1"
        style={{ width: size, height: size, borderColor: 'var(--hs-border)' }}
      />
    );
  }

  // Deterministic symbolic emblem based on company name hash (zero alphabet letters!)
  const hash = (name || '').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 4;
  return (
    <div
      className="rounded-xl flex items-center justify-center shrink-0 shadow-sm border bg-white"
      style={{ width: size, height: size, borderColor: 'var(--hs-border)' }}
      title={name}
    >
      <svg width={Math.round(size * 0.7)} height={Math.round(size * 0.7)} viewBox="0 0 32 32" fill="none">
        {hash === 0 && (
          <>
            <polygon points="16,3 28,10 28,22 16,29 4,22 4,10" fill={accent} fillOpacity="0.16" stroke={accent} strokeWidth="2.4" />
            <circle cx="16" cy="16" r="5" fill={accent} />
          </>
        )}
        {hash === 1 && (
          <>
            <circle cx="13" cy="16" r="9" fill={accent} />
            <circle cx="20" cy="16" r="7" fill="#0F172A" fillOpacity="0.72" />
            <circle cx="16.5" cy="16" r="2.5" fill="#FFFFFF" />
          </>
        )}
        {hash === 2 && (
          <>
            <path d="M16 3L29 26H3L16 3Z" fill={accent} fillOpacity="0.18" stroke={accent} strokeWidth="2.4" strokeLinejoin="round" />
            <path d="M16 11L22 23H10L16 11Z" fill={accent} />
          </>
        )}
        {hash === 3 && (
          <>
            <rect x="4" y="4" width="11" height="11" rx="3" fill={accent} />
            <rect x="17" y="4" width="11" height="11" rx="5.5" fill={accent} fillOpacity="0.45" />
            <rect x="4" y="17" width="11" height="11" rx="5.5" fill={accent} fillOpacity="0.45" />
            <rect x="17" y="17" width="11" height="11" rx="3" fill="#0F172A" />
          </>
        )}
      </svg>
    </div>
  );
};
