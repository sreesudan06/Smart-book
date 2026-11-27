import React, { useState } from 'react';

/**
 * Asks whether a ride opened in a provider's app was actually taken.
 *
 * Props:
 *   ride      – { fareEstimate, fareRaw }
 *   onAnswer  – async (status, actualFare|null) => void; may throw
 *   onLater   – optional () => void, shows a "Later" button
 *   compact   – smaller layout for history cards
 */
export default function RideConfirm({ ride, onAnswer, onLater, compact }) {
  const [fare, setFare] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function answer(status) {
    setError('');
    let paid = null;
    if (status === 'completed' && fare.trim()) {
      paid = Number(fare);
      if (!Number.isFinite(paid) || paid <= 0) {
        setError('Enter the fare in rupees, or leave it empty.');
        return;
      }
    }
    setBusy(true);
    try {
      await onAnswer(status, paid);
    } catch (e) {
      setError(e.message || 'Could not save. Try again.');
      setBusy(false);
    }
  }

  return (
    <div className={`ride-confirm${compact ? ' ride-confirm--compact' : ''}`}>
      <div className="ride-confirm__row">
        <label className="ride-confirm__fare">
          <span>Fare paid (optional)</span>
          <span className="ride-confirm__fare-input">
            ₹
            <input
              type="number"
              inputMode="numeric"
              min="1"
              placeholder={ride.fareRaw ? String(ride.fareRaw) : ''}
              value={fare}
              onChange={e => setFare(e.target.value)}
              disabled={busy}
            />
          </span>
        </label>
        <div className="ride-confirm__actions">
          <button type="button" className="ride-confirm__yes" onClick={() => answer('completed')} disabled={busy}>
            ✓ I took it
          </button>
          <button type="button" className="ride-confirm__no" onClick={() => answer('cancelled')} disabled={busy}>
            Didn&apos;t book
          </button>
          {onLater && (
            <button type="button" className="ride-confirm__later" onClick={onLater} disabled={busy}>
              Later
            </button>
          )}
        </div>
      </div>
      {error && <div className="ride-confirm__error" role="alert">{error}</div>}
    </div>
  );
}
