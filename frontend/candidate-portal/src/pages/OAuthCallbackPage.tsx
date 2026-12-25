import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, Loader2, ShieldAlert, X } from 'lucide-react';
import {
  api, API_BASE, Button, Card, HireSphereLogo, setSession, useAuth, useToast,
} from '@hiresphere/shared-ui';

function resolveAvatar(url?: string | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  if (url.startsWith('/api/')) return `${API_BASE.replace(/\/api\/v1\/?$/, '')}${url}`;
  return url;
}

export const OAuthCallbackPage: React.FC = () => {
  const { provider } = useParams<{ provider: string }>();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { refreshUser } = useAuth();
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);
  const [photoPrompt, setPhotoPrompt] = useState<{
    provider: string;
    suggestedUrl: string;
    currentUrl: string | null;
    userName: string;
    targetPath: string;
  } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    const code = params.get('code');
    const state = params.get('state');
    const provError = params.get('error_description') || params.get('error');
    const prov = (provider || '').toLowerCase();

    if (provError) {
      setError(`${prov.toUpperCase()} returned an error: ${provError}`);
      return;
    }
    if (!code) {
      setError(`Missing authorization code from ${prov || 'provider'}.`);
      return;
    }

    const expectedState = sessionStorage.getItem(`hs_oauth_state_${prov}`);
    if (expectedState && state && expectedState !== state) {
      setError('OAuth state verification failed. Please try signing in again.');
      return;
    }

    const nextPath = sessionStorage.getItem('hs_oauth_next') || '';
    sessionStorage.removeItem(`hs_oauth_state_${prov}`);
    sessionStorage.removeItem('hs_oauth_next');
    // Allow immediate job browsing even before profile completion
    const targetPath = nextPath || '/jobs';

    api
      .post(`/auth/oauth/${prov}/callback`, {
        code,
        state: state || undefined,
        accept_terms: true,
        accept_privacy: true,
      })
      .then(async (res) => {
        setSession(res.data.access_token, res.data.refresh_token, res.data.user);
        await refreshUser();
        toast(res.message || `Signed in with ${prov}`, 'success');
        if (res.data.photo_confirmation_required && res.data.suggested_photo_url) {
          setPhotoPrompt({
            provider: prov,
            suggestedUrl: res.data.suggested_photo_url,
            currentUrl: res.data.user?.avatar_url || null,
            userName: res.data.user?.full_name || 'Candidate',
            targetPath,
          });
        } else {
          nav(targetPath, { replace: true });
        }
      })
      .catch((err: any) => {
        setError(err.message || `Failed to complete ${prov} sign-in.`);
      });
  }, [provider, params, nav, refreshUser, toast]);

  const handlePhotoChoice = async (accept: boolean) => {
    if (!photoPrompt) return;
    setConfirming(true);
    try {
      const r = await api.post('/auth/oauth/confirm-photo', {
        provider: photoPrompt.provider,
        accept,
        photo_url: photoPrompt.suggestedUrl,
      });
      await refreshUser();
      toast(r.message, accept ? 'success' : 'info');
    } catch (err: any) {
      toast(err.message || 'Could not update profile photo', 'error');
    } finally {
      setConfirming(false);
      nav(photoPrompt.targetPath, { replace: true });
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ backgroundColor: 'var(--hs-canvas)', color: 'var(--hs-ink)' }}>
      <Card className="w-full max-w-md p-8 text-center space-y-5 shadow-xl">
        <div className="flex justify-center">
          <HireSphereLogo size={34} subtitle="Candidate Auth" />
        </div>
        {photoPrompt ? (
          <div className="space-y-5">
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold capitalize">
                Update Profile Photo from {photoPrompt.provider}?
              </h1>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--hs-muted)' }}>
                We found a profile photo on your {photoPrompt.provider} account. Confirm if you would like to use it on HireSphere.
              </p>
            </div>
            <div className="flex items-center justify-center gap-6 py-2">
              {photoPrompt.currentUrl && (
                <div className="space-y-1.5">
                  <img
                    src={resolveAvatar(photoPrompt.currentUrl) || ''}
                    alt="Current"
                    className="w-20 h-20 rounded-full object-cover border mx-auto opacity-75"
                    style={{ borderColor: 'var(--hs-border)' }}
                  />
                  <div className="text-[11px] font-medium" style={{ color: 'var(--hs-muted)' }}>Current</div>
                </div>
              )}
              <div className="space-y-1.5">
                <img
                  src={photoPrompt.suggestedUrl}
                  alt={photoPrompt.userName}
                  className="w-24 h-24 rounded-full object-cover border-4 shadow-md mx-auto"
                  style={{ borderColor: 'var(--hs-saffron)' }}
                />
                <div className="text-[11px] font-bold capitalize" style={{ color: 'var(--hs-saffron)' }}>
                  {photoPrompt.provider} Photo
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="outline" loading={confirming} onClick={() => handlePhotoChoice(false)}>
                <X className="w-4 h-4" /> Skip / Keep
              </Button>
              <Button variant="saffron" loading={confirming} onClick={() => handlePhotoChoice(true)}>
                <Check className="w-4 h-4" /> Use This Photo
              </Button>
            </div>
          </div>
        ) : error ? (
          <>
            <div className="flex justify-center">
              <ShieldAlert className="w-10 h-10" style={{ color: 'var(--hs-rose)' }} />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold">Sign-in could not be completed</h1>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--hs-muted)' }}>{error}</p>
            </div>
            <Button variant="saffron" className="w-full" onClick={() => nav('/login', { replace: true })}>
              Back to Sign In
            </Button>
          </>
        ) : (
          <>
            <div className="flex justify-center">
              <Loader2 className="w-8 h-8 animate-spin" style={{ color: 'var(--hs-saffron)' }} />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold capitalize">Completing {provider} sign-in…</h1>
              <p className="text-xs" style={{ color: 'var(--hs-muted)' }}>
                Verifying your account and creating your secure HireSphere session.
              </p>
            </div>
          </>
        )}
      </Card>
    </div>
  );
};
