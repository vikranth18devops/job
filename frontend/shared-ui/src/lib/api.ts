/** Shared HireSphere API client with JWT injection, auto-refresh, and structured error handling. */

export const API_BASE =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_BASE_URL) ||
  'http://localhost:8000/api/v1';

const ACCESS_KEY = 'hs_access_token';
const REFRESH_KEY = 'hs_refresh_token';
const USER_KEY = 'hs_user';

function getTenantStorageSuffix(): string {
  if (typeof window === 'undefined') return '';
  const match = window.location.pathname.match(/^\/c\/([^/]+)/i);
  if (!match) return '';
  return `::${match[1].toLowerCase()}`;
}

function getScopedKeys() {
  const suffix = getTenantStorageSuffix();
  return {
    access: `${ACCESS_KEY}${suffix}`,
    refresh: `${REFRESH_KEY}${suffix}`,
    user: `${USER_KEY}${suffix}`,
  };
}

export interface CompanyIdentity {
  id: string;
  name: string;
  slug?: string;
  logo_url?: string | null;
  brand_color?: string | null;
  industry?: string | null;
  city?: string | null;
  country?: string | null;
  tagline?: string | null;
  website?: string | null;
  verification_status?: string;
  is_enterprise?: boolean;
  member_title?: string | null;
  department_name?: string | null;
  plan_code?: string | null;
  plan_name?: string | null;
  license_key?: string | null;
  license_status?: string | null;
  license_tier?: string | null;
  user_license_key?: string | null;
  tab_overrides?: Record<string, boolean>;
}

export interface AuthUser {
  id: string;
  email: string;
  mobile?: string | null;
  full_name: string;
  avatar_url?: string | null;
  pan_id?: string | null;
  user_type: string;
  roles: string[];
  permissions: string[];
  company_id?: string | null;
  company?: CompanyIdentity | null;
  email_verified: boolean;
  mobile_verified: boolean;
  mfa_enabled: boolean;
  preferred_theme: string;
  preferred_language: string;
  privacy_settings: Record<string, any>;
}

export function getAccessToken(): string | null {
  return localStorage.getItem(getScopedKeys().access);
}
export function getRefreshToken(): string | null {
  return localStorage.getItem(getScopedKeys().refresh);
}
export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(getScopedKeys().user);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}
export function setStoredUser(user: AuthUser) {
  localStorage.setItem(getScopedKeys().user, JSON.stringify(user));
}
export function setSession(access: string, refresh: string, user: AuthUser) {
  const keys = getScopedKeys();
  localStorage.setItem(keys.access, access);
  localStorage.setItem(keys.refresh, refresh);
  localStorage.setItem(keys.user, JSON.stringify(user));
}
export function clearSession() {
  const keys = getScopedKeys();
  localStorage.removeItem(keys.access);
  localStorage.removeItem(keys.refresh);
  localStorage.removeItem(keys.user);
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = 'ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function tryRefresh(): Promise<boolean> {
  const rt = getRefreshToken();
  if (!rt) return false;
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: rt }),
    });
    if (!res.ok) return false;
    const body = await res.json();
    const d = body?.data;
    if (d?.access_token && d?.user) {
      setSession(d.access_token, d.refresh_token, d.user);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit & { retry?: boolean } = {}
): Promise<T> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && options.retry !== false && getRefreshToken()) {
    const refreshed = await tryRefresh();
    if (refreshed) return apiRequest<T>(path, { ...options, retry: false });
    clearSession();
  }

  let body: any = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    body = await res.json();
  } else {
    body = await res.text();
  }

  if (!res.ok) {
    const errObj = body?.detail?.error || body?.error || {};
    const msg = errObj.message || (typeof body?.detail === 'string' ? body.detail : '') || `Request failed (${res.status})`;
    throw new ApiError(msg, res.status, errObj.code || 'ERROR');
  }
  return body;
}

export const api = {
  get: <T = any>(path: string) => apiRequest<T>(path),
  post: <T = any>(path: string, data?: any) =>
    apiRequest<T>(path, {
      method: 'POST',
      body: data instanceof FormData ? data : data !== undefined ? JSON.stringify(data) : undefined,
    }),
  put: <T = any>(path: string, data?: any) =>
    apiRequest<T>(path, { method: 'PUT', body: data !== undefined ? JSON.stringify(data) : undefined }),
  patch: <T = any>(path: string, data?: any) =>
    apiRequest<T>(path, { method: 'PATCH', body: data !== undefined ? JSON.stringify(data) : undefined }),
  del: <T = any>(path: string) => apiRequest<T>(path, { method: 'DELETE' }),
};

export function formatSalary(min?: number | null, max?: number | null, currency = 'INR'): string {
  if (!min && !max) return 'Compensation undisclosed';
  const fmt = (n: number) => {
    if (currency === 'INR') {
      if (n >= 100000) return `₹${(n / 100000).toFixed(n % 100000 === 0 ? 0 : 1)}L`;
      return `₹${n.toLocaleString('en-IN')}`;
    }
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);
  };
  if (min && max) return `${fmt(min)} – ${fmt(max)}`;
  return min ? `${fmt(min)}+` : `Up to ${fmt(max!)}`;
}

export function formatLabel(raw: string): string {
  return (raw || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function timeAgo(iso?: string | null): string {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
