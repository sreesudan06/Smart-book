/**
 * Browser-side place search and reverse geocoding using Photon
 * (OpenStreetMap data, https://photon.komoot.io). No API key or billing.
 * Results are limited to India.
 */

const PHOTON = 'https://photon.komoot.io';
// West, south, east, north — India
const INDIA_BBOX = '68.1,6.5,97.4,35.7';

/** Build a readable one-line address from Photon properties. */
export function formatPlace(p) {
  const parts = [];
  const push = (v) => {
    if (v && !parts.some(x => x.toLowerCase() === String(v).toLowerCase())) parts.push(String(v));
  };
  push(p.name);
  if (p.street) push(p.housenumber ? `${p.housenumber}, ${p.street}` : p.street);
  push(p.locality || p.district);
  push(p.city || p.county);
  push(p.state);
  return parts.join(', ');
}

function toPlace(feature) {
  const [lng, lat] = feature.geometry.coordinates;
  const p = feature.properties || {};
  return {
    id: `${p.osm_type || ''}${p.osm_id || ''}-${lat.toFixed(5)},${lng.toFixed(5)}`,
    title: p.name || p.street || p.city || 'Unnamed place',
    subtitle: formatPlace({ ...p, name: undefined }),
    address: formatPlace(p),
    lat,
    lng,
  };
}

/**
 * Suggestions for a partial query. `near` ({lat,lng}) ranks nearby places first.
 * Pass an AbortSignal to cancel stale requests while the user types.
 */
export async function searchPlaces(query, { near, limit = 6, signal } = {}) {
  const q = query.trim();
  if (q.length < 2) return [];
  const params = new URLSearchParams({ q, limit: String(limit + 4), bbox: INDIA_BBOX, lang: 'en' });
  if (near?.lat) {
    params.set('lat', String(near.lat));
    params.set('lon', String(near.lng));
  }
  const res = await fetch(`${PHOTON}/api/?${params}`, { signal });
  if (!res.ok) throw new Error(`Place search failed (${res.status})`);
  const data = await res.json();
  const seen = new Set();
  return (data.features || [])
    .filter(f => (f.properties?.countrycode || 'IN') === 'IN')
    .map(toPlace)
    .filter(pl => {
      const key = pl.address.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}

/** First match for free text, or null. */
export async function geocodeAddress(text) {
  try {
    const [first] = await searchPlaces(text, { limit: 1 });
    return first ? { address: first.address, lat: first.lat, lng: first.lng } : null;
  } catch {
    return null;
  }
}

/** Readable address for coordinates, or null. */
export async function reverseGeocode(lat, lng) {
  try {
    const res = await fetch(`${PHOTON}/reverse?lat=${lat}&lon=${lng}&lang=en`);
    if (!res.ok) return null;
    const data = await res.json();
    const f = data.features?.[0];
    return f ? formatPlace(f.properties || {}) : null;
  } catch {
    return null;
  }
}
