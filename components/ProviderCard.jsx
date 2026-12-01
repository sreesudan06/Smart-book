import React, { useCallback, useState } from 'react';
import useCountUp from '../hooks/useCountUp';
import { useRouter } from 'next/router';
import Link from 'next/link';

const PROVIDER_LOGOS = {
  uber: { bg: '#000', text: '#fff', label: 'Uber' },
  ola: { bg: '#1C8F3C', text: '#fff', label: 'Ola' },
  rapido: { bg: '#FECE00', text: '#111', label: 'Rapido' },
  nammayatri: { bg: '#5B21B6', text: '#fff', label: 'NY' },
};

// True for light backgrounds (e.g. Rapido yellow) that need dark text
function isLight(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 160;
}

export function SkeletonVehicleRow() {
  return (
    <div className="pc-vehicle-row pc-vehicle-row--skeleton">
      <div className="pc-skel pc-skel--icon shimmer" />
      <div className="pc-skel-info">
        <div className="pc-skel pc-skel--text shimmer" style={{ width: '55%' }} />
        <div className="pc-skel pc-skel--text shimmer" style={{ width: '35%', marginTop: 4 }} />
      </div>
      <div className="pc-skel pc-skel--price shimmer" />
      <div className="pc-skel pc-skel--btn shimmer" />
    </div>
  );
}

export function VehicleRow({ vehicle, onBook, providerLabel, providerColor, badges = [], index = 0 }) {
  const [opening, setOpening] = useState(false);
  const shownFare = useCountUp(vehicle.isEstimated ? vehicle.fareRaw : NaN);
  const isCheapest = badges.includes('Cheapest');

  const handleBook = useCallback(() => {
    setOpening(true);
    setTimeout(() => setOpening(false), 2500);
    navigator.vibrate?.(12); // light haptic tap on phones
    // Logging runs in the background; open the provider app immediately
    onBook(vehicle);
    if (!vehicle.deepLink && !vehicle.webFallback) return;
    if (!vehicle.deepLink) {
      window.location.href = vehicle.webFallback;
      return;
    }
    // Smart redirect: try native app, fallback to web after 1.5s
    window.location.href = vehicle.deepLink;
    setTimeout(() => {
      if (!document.hidden && vehicle.webFallback) {
        window.location.href = vehicle.webFallback;
      }
    }, 1500);
  }, [vehicle, onBook]);

  return (
    <div
      className={`pc-vehicle-row pc-vehicle-row--in${isCheapest ? ' pc-vehicle-row--best' : ''}`}
      style={{ '--i': Math.min(index, 12), '--pc-color': providerColor || 'var(--color-primary)' }}
    >
      <span className="pc-vehicle-icon" aria-hidden="true">{vehicle.icon}</span>
      <div className="pc-vehicle-info">
        <span className="pc-vehicle-type">
          {providerLabel && (
            <span
              className="pc-provider-tag"
              style={{ '--pc-color': providerColor, color: isLight(providerColor) ? '#111' : '#fff' }}
            >
              {providerLabel}
            </span>
          )}
          {vehicle.type}
        </span>
        <span className="pc-vehicle-eta" title="Estimated time from pickup to drop-off">
          {vehicle.trip_text ? `${vehicle.trip_text} trip` : ''}
        </span>
        {badges.length > 0 && (
          <span className="pc-badges">
            {badges.map(b => (
              <span key={b} className={`pc-badge pc-badge--${b.toLowerCase()}`}>{b}</span>
            ))}
          </span>
        )}
      </div>
      <div className="pc-vehicle-price">
        <span className="pc-fare">
          {vehicle.isEstimated
            ? `~₹${shownFare.toLocaleString('en-IN')}`
            : vehicle.fare}
        </span>
        {vehicle.isEstimated && (
          <span className="pc-fare-note" title="Likely range, including surge or night charges">
            {vehicle.fareRange ? `${vehicle.fareRange}` : 'estimate'}
          </span>
        )}
      </div>
      <button
        className={`pc-book-btn${opening ? ' pc-book-btn--opening' : ''}`}
        onClick={handleBook}
        disabled={!vehicle.deepLink && !vehicle.webFallback}
        title={!vehicle.deepLink && !vehicle.webFallback ? 'Location data missing — cannot open app' : `Open ${vehicle.type} in the provider app`}
      >
        {opening ? 'Opening…' : 'Book'}
      </button>
    </div>
  );
}

export function ProviderCard({ providerId, state, pickup, dropoff, onBook }) {
  const logo = PROVIDER_LOGOS[providerId] || { bg: '#6b7280', text: '#fff', label: '?' };
  const { loading, data, error } = state;
  const providerName = data?.providerName || logo.label;

  return (
    <div className="provider-card provider-card--in" style={{ '--pc-color': logo.bg }}>
      <div className="provider-card__header">
        <div
          className="provider-card__logo"
          style={{ background: logo.bg, color: logo.text }}
        >
          {logo.label}
        </div>
        <span className="provider-card__name">{providerName}</span>
        {data?.isEstimated && (
          <span className="provider-card__badge">Est.</span>
        )}
      </div>

      <div className="provider-card__body">
        {loading && [0, 1, 2].map(i => <SkeletonVehicleRow key={i} />)}
        {!loading && error && (
          <div className="provider-card__error">
            <span>⚠️ {error}</span>
          </div>
        )}
        {!loading && data?.notice && (
          <div className="provider-card__error">
            <span>{data.notice}</span>
          </div>
        )}
        {!loading && data?.vehicles?.map((v, i) => (
          <VehicleRow key={v.type} vehicle={v} onBook={onBook} index={i} />
        ))}
      </div>
    </div>
  );
}
