/**
 * Theme preference: 'system' | 'light' | 'dark', saved in localStorage.
 * The resolved theme is set as <html data-theme="light|dark">
 * (pages/_document.js applies it before first paint).
 */
const KEY = 'farexo.theme';
const EVENT = 'farexo:theme';

export function getThemePref() {
  try { return localStorage.getItem(KEY) || 'system'; } catch { return 'system'; }
}

export function resolveTheme(pref) {
  if (pref === 'light' || pref === 'dark') return pref;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(pref = getThemePref()) {
  const resolved = resolveTheme(pref);
  document.documentElement.setAttribute('data-theme', resolved);
  document.querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', resolved === 'dark' ? '#0B1020' : '#1E1B4B');
  return resolved;
}

export function setThemePref(pref) {
  try { localStorage.setItem(KEY, pref); } catch { /* ignore */ }
  const resolved = applyTheme(pref);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { pref, resolved } }));
}

/** Subscribe to theme changes (from any toggle, or the OS while on 'system'). */
export function onThemeChange(cb) {
  const handler = () => cb(getThemePref(), document.documentElement.getAttribute('data-theme'));
  const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
  const onOs = () => {
    if (getThemePref() === 'system') { applyTheme('system'); handler(); }
  };
  window.addEventListener(EVENT, handler);
  mq?.addEventListener?.('change', onOs);
  return () => {
    window.removeEventListener(EVENT, handler);
    mq?.removeEventListener?.('change', onOs);
  };
}
