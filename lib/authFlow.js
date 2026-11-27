/**
 * Shared sign-in helpers for the login and signup pages.
 */
import { GoogleAuthProvider, signInWithPopup, signInWithRedirect } from 'firebase/auth';
import { auth } from './firebaseClient';

// Popup can't be used here — fall back to a full-page redirect
const POPUP_UNAVAILABLE = new Set([
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment',
  'auth/web-storage-unsupported',
]);

/**
 * Google sign-in. Returns the Firebase user, or null when it switched to the
 * redirect flow (the page will reload and pick it up via getRedirectResult).
 */
export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (err) {
    if (POPUP_UNAVAILABLE.has(err?.code)) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

async function postJSON(url, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.error || `Request to ${url} failed (${res.status})`);
    e.code = 'app/server';
    throw e;
  }
  return data;
}

/**
 * After Firebase sign-in: set the session cookie, make sure the user doc
 * exists, and return the user doc. Throws if any step fails, so the page can
 * show the error instead of silently bouncing back to /login.
 */
export async function completeSignIn(firebaseUser, extra = {}) {
  const token = await firebaseUser.getIdToken();

  await postJSON('/api/auth/session', { idToken: token });

  const created = await postJSON('/api/user/create', {
    uid: firebaseUser.uid,
    email: firebaseUser.email,
    displayName: extra.displayName || firebaseUser.displayName || '',
    photoURL: firebaseUser.photoURL || '',
    phoneNumber: extra.phoneNumber || '',
  }, token);

  return created.user || null;
}

const MESSAGES = {
  'auth/user-not-found': 'No account found with this email.',
  'auth/wrong-password': 'Incorrect password.',
  'auth/invalid-credential': 'Invalid email or password.',
  'auth/invalid-email': 'Invalid email address.',
  'auth/email-already-in-use': 'An account with this email already exists.',
  'auth/weak-password': 'Password is too weak.',
  'auth/too-many-requests': 'Too many attempts. Please try again later.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/popup-closed-by-user': 'The Google sign-in window was closed before finishing.',
  'auth/cancelled-popup-request': 'Another sign-in window is already open.',
  'auth/network-request-failed': 'Network error. Check your internet connection.',
  'auth/unauthorized-domain': 'This website address is not allowed to sign in. Add it under Firebase → Authentication → Settings → Authorized domains.',
  'auth/operation-not-allowed': 'This sign-in method is turned off in Firebase.',
  'auth/account-exists-with-different-credential': 'This email is already registered with a different sign-in method.',
};

export function authErrorMessage(err, fallback = 'Sign in failed. Please try again.') {
  if (err?.code === 'app/server') return `Signed in, but the app could not start your session: ${err.message}`;
  if (err?.code && MESSAGES[err.code]) return MESSAGES[err.code];
  // Show the code so unknown failures can be diagnosed
  return err?.code ? `${fallback} (${err.code})` : fallback;
}
