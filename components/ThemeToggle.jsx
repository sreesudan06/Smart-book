import React, { useEffect, useState } from 'react';
import { applyTheme, getThemePref, onThemeChange, setThemePref } from '../lib/theme';

/** Round sun/moon button that flips between light and dark. */
export default function ThemeToggle({ className = '' }) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(applyTheme(getThemePref()) === 'dark');
    return onThemeChange((_, resolved) => setDark(resolved === 'dark'));
  }, []);

  return (
    <button
      type="button"
      className={`theme-toggle${dark ? ' theme-toggle--dark' : ''} ${className}`}
      onClick={() => setThemePref(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Light mode' : 'Dark mode'}
    >
      <span className="theme-toggle__icon theme-toggle__sun" aria-hidden="true">☀️</span>
      <span className="theme-toggle__icon theme-toggle__moon" aria-hidden="true">🌙</span>
    </button>
  );
}
