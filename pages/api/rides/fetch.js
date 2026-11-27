/**
 * POST /api/rides/fetch
 *
 * Accepts: { provider, from: {lat, lng, address}, to: {lat, lng, address} }
 * Returns per-provider vehicles with fares, trip time and deep links.
 *
 * Fares come from lib/fareEngine.js (estimates). If live Uber/Ola credentials
 * are configured, those quotes are used instead and marked isEstimated: false.
 *
 * Supported providers: uber | ola | rapido | nammayatri
 */
import {
  MIN_TRIP_KM, INTERCITY_KM, getRoute, detectCity, buildEstimate, buildDeepLinks, getProvider,
  formatDuration, fmtINR,
} from '../../../lib/fareEngine';

/* ─── Uber live API (optional) ─── */

async function fetchUberLive(pLat, pLng, dLat, dLng) {
  const clientId = process.env.UBER_CLIENT_ID;
  const clientSecret = process.env.UBER_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  try {
    const tokenRes = await fetch('https://auth.uber.com/oauth/v2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `client_id=${clientId}&client_secret=${clientSecret}&grant_type=client_credentials&scope=price_estimates`,
    });
    const { access_token } = await tokenRes.json();
    if (!access_token) return null;
    const estRes = await fetch(
      `https://api.uber.com/v1.2/estimates/price?start_latitude=${pLat}&start_longitude=${pLng}&end_latitude=${dLat}&end_longitude=${dLng}`,
      { headers: { Authorization: `Bearer ${access_token}` } }
    );
    const estData = await estRes.json();
    return Array.isArray(estData?.prices) && estData.prices.length ? estData.prices : null;
  } catch { return null; }
}

/* ─── Ola live API (optional) ─── */

async function fetchOlaLive(pLat, pLng, dLat, dLng) {
  const apiKey = process.env.OLA_API_KEY;
  if (!apiKey) return null;
  try {
    const r = await fetch(
      `https://devapi.olacabs.com/v1/products?pickup_lat=${pLat}&pickup_lng=${pLng}&drop_lat=${dLat}&drop_lng=${dLng}`,
      { headers: { 'X-APP-TOKEN': apiKey } }
    );
    const data = await r.json();
    const list = data?.ride_estimate;
    return Array.isArray(list) && list.length ? list : null;
  } catch { return null; }
}

function liveResult(pid, vehicles, isIntercity) {
  const p = getProvider(pid);
  return {
    provider: pid, providerName: p.name, color: p.color,
    isIntercity, isEstimated: false, vehicles, notice: '',
  };
}

/* ─── Main handler ─── */

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { provider, from, to } = req.body || {};
  if (!provider || !from?.lat || !from?.lng || !to?.lat || !to?.lng) {
    return res.status(400).json({ error: 'Missing required fields: provider, from, to (with lat/lng)' });
  }
  if (!getProvider(provider)) {
    return res.status(400).json({ error: `Unknown provider: ${provider}` });
  }

  const pLat = Number(from.lat), pLng = Number(from.lng);
  const dLat = Number(to.lat), dLng = Number(to.lng);
  const pAddr = from.address || '';
  const dAddr = to.address || '';

  const route = await getRoute(pLat, pLng, dLat, dLng);
  if (route.roadKm < MIN_TRIP_KM) {
    return res.status(400).json({ error: 'Pickup and drop-off are the same place.' });
  }

  const isIntercity = route.roadKm > INTERCITY_KM;
  const dl = buildDeepLinks(provider, pLat, pLng, pAddr, dLat, dLng, dAddr);
  let result = null;

  if (provider === 'uber') {
    const live = await fetchUberLive(pLat, pLng, dLat, dLng);
    if (live) {
      result = liveResult('uber', live.map(p => {
        const mins = Math.round((p.duration || route.tripMin * 60) / 60);
        return {
          type: p.display_name,
          icon: '🚗',
          fare: p.estimate || `₹${p.low_estimate}–₹${p.high_estimate}`,
          fareRaw: Math.round((p.low_estimate + p.high_estimate) / 2),
          trip_minutes: mins,
          trip_text: formatDuration(mins),
          deepLink: dl.native,
          webFallback: dl.web,
          isEstimated: false,
        };
      }), isIntercity);
    }
  } else if (provider === 'ola') {
    const live = await fetchOlaLive(pLat, pLng, dLat, dLng);
    if (live) {
      result = liveResult('ola', live.map(cat => ({
        type: cat.display_name || cat.category,
        icon: '🚗',
        fare: fmtINR(cat.amount_min),
        fareRaw: Math.round(cat.amount_min),
        trip_minutes: route.tripMin,
        trip_text: formatDuration(route.tripMin),
        deepLink: dl.native,
        webFallback: dl.web,
        isEstimated: false,
      })), isIntercity);
    }
  }

  if (!result) {
    result = buildEstimate(provider, route, { pLat, pLng, pAddr, dLat, dLng, dAddr });
  }

  if (result.rateCity === undefined) result.rateCity = isIntercity ? '' : detectCity(pLat, pLng).name;
  result.distanceKm = route.roadKm;
  result.durationMin = route.tripMin;
  result.distanceSource = route.source;

  return res.status(200).json(result);
}
