import React, { useState, useEffect, useCallback } from 'react';
import ThemeToggle from '../components/ThemeToggle';
import Link from 'next/link';
import { useAuth } from '../context/AuthContext';
import { INDIAN_STATES } from '../lib/states';
import { getThemePref, setThemePref, onThemeChange } from '../lib/theme';

const ALL_PROVIDERS = [
  { id: 'uber', label: 'Uber', short: 'Uber', bg: '#000', fg: '#fff' },
  { id: 'ola', label: 'Ola', short: 'Ola', bg: '#1C8F3C', fg: '#fff' },
  { id: 'rapido', label: 'Rapido', short: 'R', bg: '#FECE00', fg: '#111' },
  { id: 'nammayatri', label: 'Namma Yatri', short: 'NY', bg: '#5B21B6', fg: '#fff' },
];

const THEMES = [
  { id: 'system', label: 'System', icon: '💻' },
  { id: 'light', label: 'Light', icon: '☀️' },
  { id: 'dark', label: 'Dark', icon: '🌙' },
];

const fmtINR = n => '₹' + Math.round(n).toLocaleString('en-IN');

function initials(name, email) {
  const src = (name || email || '?').trim();
  const parts = src.split(/[\s@._]+/).filter(Boolean);
  return ((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase();
}

export default function ProfilePage() {
  const { user, userData, refreshUserData } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [homeState, setHomeState] = useState('');
  const [preferredProviders, setPreferredProviders] = useState(['uber', 'ola', 'rapido', 'nammayatri']);
  const [stats, setStats] = useState(null); // { taken, spent, perProvider, more }
  const [theme, setTheme] = useState('system');
  const [photoFailed, setPhotoFailed] = useState(false);

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setTheme(getThemePref());
    return onThemeChange(pref => setTheme(pref));
  }, []);

  // Pre-fill form from userData
  useEffect(() => {
    if (userData) {
      setDisplayName(userData.displayName || '');
      setPhoneNumber(userData.phoneNumber || '');
      setHomeState(userData.homeState || '');
      setPreferredProviders(userData.preferredProviders || ['uber', 'ola', 'rapido', 'nammayatri']);
    }
  }, [userData]);

  // Ride stats from the most recent 50 rides (client-side aggregation)
  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/rides/history?limit=50', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        const perProvider = {};
        let taken = 0;
        let spent = 0;
        (data.rides || []).forEach(r => {
          if (r.status !== 'completed') return;
          taken += 1;
          spent += r.actualFare || r.fareRaw || 0;
          if (r.provider) perProvider[r.provider] = (perProvider[r.provider] || 0) + 1;
        });
        setStats({ taken, spent, perProvider, more: Boolean(data.hasMore) });
      } catch {
        setStats({ taken: 0, spent: 0, perProvider: {}, more: false });
      }
    })();
  }, [user]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }, []);

  const toggleProvider = (id) => {
    setPreferredProviders(prev => {
      if (prev.includes(id)) {
        // Keep at least one provider, otherwise every search fails
        if (prev.length === 1) {
          showToast('Keep at least one provider selected');
          return prev;
        }
        return prev.filter(p => p !== id);
      }
      return [...prev, id];
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError('Full name cannot be empty.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/user/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ displayName, phoneNumber, homeState, preferredProviders }),
      });
      if (!res.ok) throw new Error('Update failed');
      await refreshUserData();
      showToast('Profile saved ✓');
    } catch {
      setError('Could not save changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const topProvider = stats && Object.entries(stats.perProvider).sort((a, b) => b[1] - a[1])[0];
  const topLabel = topProvider ? ALL_PROVIDERS.find(p => p.id === topProvider[0])?.label : null;
  const photo = user?.photoURL || userData?.photoURL;

  return (
    <div className="profile-page">
      <header className="dash-header">
        <span className="dash-logo">🚕 FAREXO</span>
        <nav className="dash-nav">
          <ThemeToggle className="theme-toggle--header" />
          <Link href="/dashboard" className="dash-nav-link">← Dashboard</Link>
          <Link href="/history" className="dash-nav-link">History</Link>
        </nav>
      </header>

      <main className="profile-main">
        {/* ── Hero ── */}
        <section className="profile-hero">
          <div className="profile-hero__avatar">
            {photo && !photoFailed
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setPhotoFailed(true)} />
              : <span>{initials(displayName, user?.email)}</span>}
          </div>
          <div className="profile-hero__who">
            <h1 className="profile-hero__name">{displayName || 'Your profile'}</h1>
            <p className="profile-hero__email">{user?.email}</p>
            {homeState && <span className="profile-hero__state">📍 {homeState}</span>}
          </div>
          <div className="profile-stats">
            <div className="profile-stat">
              <span className="profile-stat__value">{stats ? `${stats.taken}${stats.more ? '+' : ''}` : '—'}</span>
              <span className="profile-stat__label">Rides taken</span>
            </div>
            <div className="profile-stat">
              <span className="profile-stat__value">{stats ? fmtINR(stats.spent) : '—'}</span>
              <span className="profile-stat__label">Spent</span>
            </div>
            <div className="profile-stat">
              <span className="profile-stat__value">{topLabel || '—'}</span>
              <span className="profile-stat__label">Most used</span>
            </div>
          </div>
        </section>

        {error && <div className="auth-error">{error}</div>}

        <form onSubmit={handleSave} className="profile-form">
          {/* ── Basic info ── */}
          <section className="profile-section">
            <h2 className="profile-section-title">Account</h2>

            <div className="profile-grid">
              <div className="auth-field">
                <label htmlFor="prof-name">Full name</label>
                <input
                  id="prof-name"
                  type="text"
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  required
                />
              </div>

              <div className="auth-field">
                <label htmlFor="prof-phone">Phone number</label>
                <input
                  id="prof-phone"
                  type="tel"
                  value={phoneNumber}
                  onChange={e => setPhoneNumber(e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </div>

              <div className="auth-field">
                <label htmlFor="prof-email">Email <span className="profile-readonly">(can&apos;t be changed)</span></label>
                <input
                  id="prof-email"
                  type="email"
                  value={user?.email || ''}
                  disabled
                  className="auth-input--disabled"
                />
              </div>

              <div className="auth-field">
                <label htmlFor="prof-state">Home state</label>
                <select
                  id="prof-state"
                  value={homeState}
                  onChange={e => setHomeState(e.target.value)}
                  className="auth-select"
                >
                  <option value="">— Select a state —</option>
                  {INDIAN_STATES.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* ── Preferred providers ── */}
          <section className="profile-section">
            <h2 className="profile-section-title">Providers</h2>
            <p className="profile-hint">Only the providers you switch on appear in search results.</p>
            <div className="profile-toggles">
              {ALL_PROVIDERS.map(p => {
                const active = preferredProviders.includes(p.id);
                const count = stats?.perProvider?.[p.id];
                return (
                  <label key={p.id} className={`profile-toggle-row${active ? ' profile-toggle-row--on' : ''}`}>
                    <span className="profile-provider-logo" style={{ background: p.bg, color: p.fg }}>{p.short}</span>
                    <div className="profile-toggle-info">
                      <span className="profile-toggle-label">{p.label}</span>
                      <span className="profile-toggle-count">
                        {count ? `${count} ride${count === 1 ? '' : 's'} taken` : 'No rides yet'}
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={active}
                      aria-label={`Show ${p.label}`}
                      className={`toggle-switch${active ? ' toggle-switch--on' : ''}`}
                      onClick={() => toggleProvider(p.id)}
                    >
                      <span className="toggle-switch__thumb" />
                    </button>
                  </label>
                );
              })}
            </div>
          </section>

          {/* ── Appearance ── */}
          <section className="profile-section">
            <h2 className="profile-section-title">Appearance</h2>
            <p className="profile-hint">Saved on this device. Changes right away.</p>
            <div className="seg" role="radiogroup" aria-label="Theme" data-active={theme}>
              {THEMES.map(t => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={theme === t.id}
                  className={`seg__btn${theme === t.id ? ' seg__btn--on' : ''}`}
                  onClick={() => setThemePref(t.id)}
                >
                  <span aria-hidden="true">{t.icon}</span> {t.label}
                </button>
              ))}
            </div>
          </section>

          <div className="profile-savebar">
            <button type="submit" className="auth-btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </main>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
