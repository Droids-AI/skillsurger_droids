import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import SEO from '../components/SEO';

// Target of the "Confirm your email" link: /auth/confirm?token_hash=...&type=email.
// Verifying the token hash signs the user in on any device (not only the browser they signed up in),
// then onboarding starts at /user-type-selection.
const TYPES = ['email', 'signup', 'invite', 'magiclink', 'recovery', 'email_change'] as const;
type OtpType = typeof TYPES[number];

export default function AuthConfirm() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return; // React StrictMode runs effects twice; a token works once
    ran.current = true;
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const tokenHash = params.get('token_hash') || '';
      const raw = params.get('type') || 'email';
      const type: OtpType = (TYPES as readonly string[]).includes(raw) ? raw as OtpType : 'email';
      if (tokenHash) {
        const { data, error: verifyError } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
        if (!verifyError && data.session) {
          navigate(type === 'recovery' ? '/reset-password' : '/user-type-selection', { replace: true });
          return;
        }
      }
      // Link already used (e.g. opened twice) but this browser is signed in: carry on.
      const { data: { session } } = await supabase.auth.getSession();
      if (session) { navigate('/user-type-selection', { replace: true }); return; }
      setError(tokenHash ? 'This confirmation link has expired or was already used.' : 'This confirmation link is incomplete.');
    })();
  }, [navigate]);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <SEO title="Confirming your email | Skillsurger" description="Confirming your Skillsurger account." canonicalUrl="/auth/confirm" noIndex={true} />
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10 text-center">
          {!error ? <>
            <Loader2 className="w-12 h-12 text-blue-600 animate-spin mx-auto mb-4" aria-hidden="true" />
            <h1 className="text-xl font-semibold text-gray-900 mb-2">Confirming your email</h1>
            <p className="text-gray-600">Setting up your Skillsurger account…</p>
          </> : <>
            <AlertCircle className="w-12 h-12 text-red-600 mx-auto mb-4" aria-hidden="true" />
            <h1 className="text-xl font-semibold text-gray-900 mb-2">We couldn't confirm your email</h1>
            <p className="text-gray-600 mb-4" role="alert">{error} If you already confirmed it, just sign in. Otherwise sign up again to get a new link.</p>
            <div className="flex justify-center gap-3">
              <a href="/login" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">Sign in</a>
              <a href="/signup" className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Sign up again</a>
            </div>
          </>}
        </div>
      </div>
    </div>
  );
}
