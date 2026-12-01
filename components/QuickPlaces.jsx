import React, { useEffect, useState } from 'react';
import {
  getSavedPlaces, savePlace, getRecentSearches, clearRecentSearches, shortName,
} from '../lib/places';

const SLOTS = [
  { id: 'home', icon: '🏠', label: 'Home' },
  { id: 'work', icon: '💼', label: 'Work' },
];

/**
 * Shortcut chips under the search fields.
 *  - Home / Work: tap to use; "+ Home" saves the place you last picked.
 *  - Recent: tap to repeat a whole search.
 *
 * Props:
 *   lastPicked – the most recently chosen place ({address,lat,lng}) or null
 *   onUsePlace – (place) => void   fills the next empty field
 *   onUseTrip  – (pickup, dropoff) => void
 *   refreshKey – change to reload recents (e.g. after a search)
 */
export default function QuickPlaces({ lastPicked, onUsePlace, onUseTrip, refreshKey }) {
  const [saved, setSaved] = useState({ home: null, work: null });
  const [recent, setRecent] = useState([]);
  const [hint, setHint] = useState('');

  useEffect(() => {
    setSaved(getSavedPlaces());
    setRecent(getRecentSearches());
  }, [refreshKey]);

  function flash(msg) {
    setHint(msg);
    setTimeout(() => setHint(''), 2500);
  }

  function handleSlot(slot) {
    const place = saved[slot.id];
    if (place) { onUsePlace(place); return; }
    if (!lastPicked?.lat) {
      flash(`Pick a place first, then tap “+ ${slot.label}” to save it.`);
      return;
    }
    setSaved(savePlace(slot.id, lastPicked));
    flash(`Saved “${shortName(lastPicked.address)}” as ${slot.label}.`);
  }

  function handleForget(e, slot) {
    e.stopPropagation();
    setSaved(savePlace(slot.id, null));
    flash(`${slot.label} removed.`);
  }

  return (
    <div className="quick-places">
      <div className="quick-places__row" role="group" aria-label="Saved places">
        {SLOTS.map(slot => {
          const place = saved[slot.id];
          return (
            <button
              key={slot.id}
              type="button"
              className={`qp-chip${place ? ' qp-chip--set' : ' qp-chip--empty'}`}
              onClick={() => handleSlot(slot)}
              title={place ? place.address : `Save the last place you picked as ${slot.label}`}
            >
              <span aria-hidden="true">{slot.icon}</span>
              {place ? shortName(place.address) : `+ ${slot.label}`}
              {place && (
                <span
                  role="button"
                  tabIndex={0}
                  className="qp-chip__x"
                  aria-label={`Remove ${slot.label}`}
                  onClick={(e) => handleForget(e, slot)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleForget(e, slot); }}
                >
                  ✕
                </span>
              )}
            </button>
          );
        })}
      </div>

      {recent.length > 0 && (
        <div className="quick-places__recent">
          <div className="quick-places__head">
            <span>Recent</span>
            <button
              type="button"
              className="qp-clear"
              onClick={() => { clearRecentSearches(); setRecent([]); }}
            >
              Clear
            </button>
          </div>
          <div className="quick-places__row quick-places__row--scroll">
            {recent.map((r, i) => (
              <button
                key={r.at}
                type="button"
                className="qp-chip qp-chip--trip"
                style={{ '--i': i }}
                onClick={() => onUseTrip(r.pickup, r.dropoff)}
                title={`${r.pickup.address} → ${r.dropoff.address}`}
              >
                <span aria-hidden="true">🕘</span>
                {shortName(r.pickup.address)} → {shortName(r.dropoff.address)}
              </button>
            ))}
          </div>
        </div>
      )}

      {hint && <p className="quick-places__hint" role="status">{hint}</p>}
    </div>
  );
}
