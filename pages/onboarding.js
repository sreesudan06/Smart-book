import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '../context/AuthContext';
import { INDIAN_STATES, POPULAR_STATES, detectState } from '../lib/states';

const STEPS = ['Account', 'Home state', 'Compare rides'];

function StateChips({ states, value, onPick }) {
  return states.map((s, i) => (
    <button
      key={s}
      type="button"
      role="radio"
      aria-checked={value === s}
      className={`onb-chip${value === s ? ' onb-chip--on' : ''}`}
      style={{ '--i': Math.min(i, 12) }}
      onClick={() => onPick(s)}
    >
      {s}
    </button>
  ));
}

export default function OnboardingPage() {
  const router = useRouter();
  const { user, userData, refreshUserData } = useAuth();
  const [homeState, setHomeState] = useState('');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [detecting, setDetecting] = useState(false);

  const firstName = (userData?.displayName || user?.displayName || '').split(' ')[0];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? INDIAN_STATES.filter(s => s.toLowerCase().includes(q)) : [];
  }, [query]);

  async function handleDetect() {
    setError('');
    setDetecting(true);
    try {
      setHomeState(await detectState());
      setQuery('');
    } catch (e) {
      setError(e.message);
    } finally {
      setDetecting(false);
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!homeState) {
      setError('Please select your home state.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/user/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ homeState }),
      });
      if (!res.ok) throw new Error('Update failed');
      await refreshUserData();
      router.push('/dashboard');
    } catch {
      setError('Could not save your home state. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card auth-card--wide onb-card">
        <ol className="onb-steps" aria-label="Setup progress">
          {STEPS.map((label, i) => (
            <li
              key={label}
              className={`onb-step${i === 0 ? ' onb-step--done' : ''}${i === 1 ? ' onb-step--current' : ''}`}
              aria-current={i === 1 ? 'step' : undefined}
            >
              <span className="onb-step__dot">{i === 0 ? '✓' : i + 1}</span>
              <span className="onb-step__label">{label}</span>
            </li>
          ))}
        </ol>

        <div className="onb-hero" aria-hidden="true">🗺️</div>
        <h1 className="onb-title">{firstName ? `Welcome, ${firstName}!` : 'Welcome to FAREXO!'}</h1>
        <p className="auth-tagline onb-tagline">
          Where do you usually travel? FAREXO compares rides within your home state.
        </p>

        {error && <div className="auth-error" role="alert">{error}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
          <button type="button" className="onb-detect" onClick={handleDetect} disabled={detecting}>
            {detecting
              ? <><span className="fx-spinner fx-spinner--accent" aria-hidden="true" /> Finding your state…</>
              : <>📍 Detect my state</>}
          </button>

          <div className="onb-search">
            <span aria-hidden="true">🔎</span>
            <input
              type="search"
              placeholder="Search all states…"
              value={query}
              onChange={e => setQuery(e.target.value)}
              aria-label="Search states"
            />
          </div>

          {query ? (
            <div className="onb-grid" role="radiogroup" aria-label="Home state">
              <StateChips states={filtered} value={homeState} onPick={setHomeState} />
              {filtered.length === 0 && <p className="onb-empty">No state matches &ldquo;{query}&rdquo;.</p>}
            </div>
          ) : (
            <>
              <p className="onb-group-label">Popular</p>
              <div className="onb-grid" role="radiogroup" aria-label="Popular states">
                <StateChips states={POPULAR_STATES} value={homeState} onPick={setHomeState} />
              </div>
              <details className="onb-all" open={Boolean(homeState) && !POPULAR_STATES.includes(homeState)}>
                <summary>All states and territories ({INDIAN_STATES.length})</summary>
                <div className="onb-grid onb-grid--all" role="radiogroup" aria-label="All states">
                  <StateChips states={INDIAN_STATES} value={homeState} onPick={setHomeState} />
                </div>
              </details>
            </>
          )}

          <p className="auth-hint">You can change this later in your profile.</p>
          <button type="submit" className="auth-btn-primary" disabled={loading || !homeState}>
            {loading ? 'Saving…' : homeState ? `Continue with ${homeState} →` : 'Pick a state to continue'}
          </button>
        </form>
      </div>
    </div>
  );
}
