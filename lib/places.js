/**
 * Saved places (Home / Work) and recent searches, kept on this device.
 */
const SAVED_KEY = 'farexo.savedPlaces';
const RECENT_KEY = 'farexo.recentSearches';
const MAX_RECENT = 5;

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
}

const valid = p => p && typeof p.lat === 'number' && typeof p.lng === 'number' && p.address;
const slim = p => ({ address: p.address, lat: p.lat, lng: p.lng });

/** { home?: place, work?: place } */
export function getSavedPlaces() {
  const s = read(SAVED_KEY, {});
  return { home: valid(s.home) ? s.home : null, work: valid(s.work) ? s.work : null };
}

export function savePlace(slot, place) {
  const s = getSavedPlaces();
  s[slot] = place ? slim(place) : null;
  write(SAVED_KEY, s);
  return s;
}

/** [{ pickup, dropoff, at }] newest first, no duplicates. */
export function getRecentSearches() {
  return read(RECENT_KEY, []).filter(r => valid(r.pickup) && valid(r.dropoff));
}

export function addRecentSearch(pickup, dropoff) {
  if (!valid(pickup) || !valid(dropoff)) return getRecentSearches();
  const same = (a, b) => Math.abs(a.lat - b.lat) < 0.0005 && Math.abs(a.lng - b.lng) < 0.0005;
  const list = getRecentSearches().filter(r => !(same(r.pickup, pickup) && same(r.dropoff, dropoff)));
  list.unshift({ pickup: slim(pickup), dropoff: slim(dropoff), at: Date.now() });
  const out = list.slice(0, MAX_RECENT);
  write(RECENT_KEY, out);
  return out;
}

export function clearRecentSearches() {
  write(RECENT_KEY, []);
}

/** First part of an address, for short chip labels. */
export function shortName(address) {
  return (address || '').split(',')[0].trim() || address;
}
