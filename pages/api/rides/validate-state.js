import { verifyToken } from '../../../lib/verifyToken';
import { fsGet } from '../../../lib/firestoreRest';
// Trips that cross a state border are allowed as long as one end is in the home state.

/**
 * State name for coordinates, from OpenStreetMap Nominatim (no key needed).
 * Nominatim asks for an identifying User-Agent and at most ~1 request/second.
 */
async function geocodeLatLng(lat, lng) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=5&accept-language=en&lat=${lat}&lon=${lng}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'FAREXO/1.0 (ride fare comparison)' },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`Reverse geocoding failed: ${res.status}`);
  const data = await res.json();
  return data?.address?.state || data?.address?.territory || null;
}

function normalizeState(s) {
  return s?.toLowerCase().replace(/[^a-z]/g, '') || '';
}

/**
 * POST /api/rides/validate-state
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  let decoded, idToken;
  try {
    ({ decoded, idToken } = await verifyToken(req));
  } catch {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { fromLat, fromLng, toLat, toLng } = req.body || {};
  if (!fromLat || !fromLng || !toLat || !toLng) {
    return res.status(400).json({ error: 'Missing coordinates' });
  }

  let userDoc;
  try {
    userDoc = await fsGet(`users/${decoded.uid}`, idToken);
  } catch (e) {
    console.error('validate-state: could not read user doc:', e.message);
    const denied = /403/.test(e.message);
    return res.status(500).json({
      error: denied
        ? 'the database refused access to your profile (Firestore security rules)'
        : 'could not load your profile',
    });
  }
  if (!userDoc || !userDoc.homeState) {
    return res.status(200).json({
      valid: false,
      reason: 'no_home_state',
      message: 'Home state not set. Please complete onboarding.',
    });
  }

  const homeState = userDoc.homeState;

  let fromState, toState;
  try {
    // One after the other — Nominatim allows about one request per second
    fromState = await geocodeLatLng(fromLat, fromLng);
    toState = await geocodeLatLng(toLat, toLng);
  } catch {
    // Don't block the search just because state lookup failed
    return res.status(200).json({
      valid: true,
      warning: 'Could not verify the state for this trip. Showing fares anyway.',
    });
  }

  const homeNorm = normalizeState(homeState);
  const fromNorm = normalizeState(fromState);
  const toNorm = normalizeState(toState);

  if (!fromNorm || !toNorm) {
    return res.status(200).json({
      valid: true,
      warning: 'Could not verify the state for this trip. Showing fares anyway.',
    });
  }

  // A trip is allowed when it starts or ends in the home state, so trips
  // across a border (e.g. Bengaluru -> Hosur, or an outstation trip home) work.
  const touchesHome = fromNorm === homeNorm || toNorm === homeNorm;
  if (fromNorm !== toNorm && touchesHome) {
    const other = fromNorm === homeNorm ? toState : fromState;
    return res.status(200).json({
      valid: true, crossBorder: true, fromState, toState, homeState,
      warning: `This trip crosses into ${other}. Interstate permits or tolls may add to the fare.`,
    });
  }

  if (fromNorm !== homeNorm || toNorm !== homeNorm) {
    const outside = [];
    if (fromNorm !== homeNorm) outside.push(`pickup (${fromState || 'unknown'})`);
    if (toNorm !== homeNorm) outside.push(`drop-off (${toState || 'unknown'})`);
    return res.status(200).json({
      valid: false,
      reason: 'outside_home_state',
      fromState,
      toState,
      homeState,
      message: `Trips must start or end in your home state (${homeState}). Your ${outside.join(' and ')} ${outside.length > 1 ? 'are' : 'is'} in a different state. You can change your home state in your profile.`,
    });
  }

  return res.status(200).json({ valid: true, fromState, toState, homeState });
}
