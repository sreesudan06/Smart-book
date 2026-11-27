import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { signInWithEmailAndPassword, getRedirectResult } from 'firebase/auth';
import Link from 'next/link';
import { auth } from '../lib/firebaseClient';
import { signInWithGoogle, completeSignIn, authErrorMessage } from '../lib/authFlow';

export default function LoginPage() {
  const router = useRouter();
  const redirectTo =
    router.query.from && !String(router.query.from).startsWith('/login')
      ? String(router.query.from)
      : '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Only allow same-site paths as a post-login destination
  const safeRedirect = redirectTo.startsWith('/') && !redirectTo.startsWith('//') ? redirectTo : '/dashboard';

  async function afterAuth(firebaseUser) {
    const userDoc = await completeSignIn(firebaseUser);
    // Full navigation so middleware sees the new session cookie
    window.location.assign(userDoc && !userDoc.homeState ? '/onboarding' : safeRedirect);
  }

  async function run(fn) {
    setError('');
    setLoading(true);
    try {
      await fn();
    } catch (err) {
      console.warn('Sign-in failed:', err?.code, err?.message);
      setError(authErrorMessage(err));
      setLoading(false);
    }
  }

  // Finish a Google sign-in that fell back to the redirect flow
  useEffect(() => {
    getRedirectResult(auth)
      .then(result => { if (result?.user) return run(() => afterAuth(result.user)); })
      .catch(err => {
        console.warn('Google redirect sign-in failed:', err?.code, err?.message);
        setError(authErrorMessage(err));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEmailLogin = (e) => {
    e.preventDefault();
    run(async () => {
      const result = await signInWithEmailAndPassword(auth, email, password);
      await afterAuth(result.user);
    });
  };

  const handleGoogleLogin = () => {
    run(async () => {
      const user = await signInWithGoogle();
      if (user) await afterAuth(user);
    });
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">🚕 FAREXO</div>
        <p className="auth-tagline">Compare rides across Uber, Ola, Rapido &amp; more</p>

        {error && <div className="auth-error" role="alert">{error}</div>}

        <form onSubmit={handleEmailLogin} className="auth-form">
          <div className="auth-field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              autoComplete="email"
            />
          </div>
          <div className="auth-field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="current-password"
            />
          </div>
          <button type="submit" className="auth-btn-primary" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <div className="auth-divider"><span>or</span></div>

        <button onClick={handleGoogleLogin} className="auth-btn-google" disabled={loading}>
          <GoogleIcon />
          Continue with Google
        </button>

        <p className="auth-footer">
          Don&apos;t have an account?{' '}
          <Link href="/signup">Create one</Link>
        </p>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}
