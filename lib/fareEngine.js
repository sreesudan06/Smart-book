/**
 * Single fare engine used by /api/rides/fetch.
 *
 * All fares here are ESTIMATES from published-style rate cards, not live quotes.
 * They do not include surge, night charges, tolls or airport fees.
 *
 * City trips  (<= INTERCITY_KM): base + perKm * km + perMin * tripMin, floored at minFare
 * Outstation  (>  INTERCITY_KM): base + perKm * km (driver allowance baked into perKm)
 */

export const INTERCITY_KM = 40;
export const MIN_TRIP_KM = 0.3;

/* ─── Distance helpers ─── */

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function estimateRoadKm(h) {
  if (h < 5) return h * 1.4;
  if (h < 30) return h * 1.3;
  if (h < 100) return h * 1.25;
  return h * 1.2;
}

function estimateDurationMin(roadKm) {
  if (roadKm < 5) return Math.round(roadKm * 3.5);
  if (roadKm < 20) return Math.round(roadKm * 2.5);
  if (roadKm < 50) return Math.round(15 + (roadKm - 20) * 1.5);
  if (roadKm < 200) return Math.round(60 + (roadKm - 50) * 1.0);
  return Math.round(210 + (roadKm - 200) * 1.1);
}

export function formatDuration(minutes) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

export function fmtINR(n) {
  return '₹' + Math.round(n).toLocaleString('en-IN');
}

/**
 * Road distance + traffic-aware trip time.
 * Tries Google (if billing is on), then OSRM, then a straight-line estimate.
 * Returns { roadKm, tripMin, source: 'google' | 'osrm' | 'estimate' }.
 */
export async function getRoute(pLat, pLng, dLat, dLng) {
  const key = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;
  if (key) {
    try {
      const url =
        'https://maps.googleapis.com/maps/api/distancematrix/json' +
        `?origins=${pLat},${pLng}&destinations=${dLat},${dLng}` +
        `&mode=driving&departure_time=now&traffic_model=best_guess&key=${key}`;
      const r = await fetch(url);
      const data = await r.json();
      const el = data?.rows?.[0]?.elements?.[0];
      if (el?.status === 'OK') {
        const seconds = el.duration_in_traffic?.value ?? el.duration.value;
        return {
          roadKm: Math.round((el.distance.value / 1000) * 10) / 10,
          tripMin: Math.max(1, Math.round(seconds / 60)),
          source: 'google',
        };
      }
    } catch { /* fall through to estimate */ }
  }
  // Free OpenStreetMap router (no key). No live traffic, but real road distance.
  try {
    const r = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${pLng},${pLat};${dLng},${dLat}?overview=false`,
      { signal: AbortSignal.timeout(6000) }
    );
    const data = await r.json();
    const route = data?.routes?.[0];
    if (data?.code === 'Ok' && route) {
      return {
        roadKm: Math.round((route.distance / 1000) * 10) / 10,
        tripMin: Math.max(1, Math.round(route.duration / 60)),
        source: 'osrm',
      };
    }
  } catch { /* fall through to estimate */ }

  const h = haversineKm(pLat, pLng, dLat, dLng);
  const roadKm = Math.round(estimateRoadKm(h) * 10) / 10;
  return { roadKm, tripMin: Math.max(1, estimateDurationMin(roadKm)), source: 'estimate' };
}

/* ─── Deep links ─── */

export function buildDeepLinks(pid, pLat, pLng, pAddr, dLat, dLng, dAddr) {
  const ep = encodeURIComponent(pAddr || '');
  const ed = encodeURIComponent(dAddr || '');
  switch (pid) {
    case 'uber':
      return {
        native: `uber://?action=setPickup&pickup[latitude]=${pLat}&pickup[longitude]=${pLng}&pickup[formatted_address]=${ep}&dropoff[latitude]=${dLat}&dropoff[longitude]=${dLng}&dropoff[formatted_address]=${ed}`,
        web: `https://m.uber.com/ul/?action=setPickup&pickup[latitude]=${pLat}&pickup[longitude]=${pLng}&pickup[formatted_address]=${ep}&dropoff[latitude]=${dLat}&dropoff[longitude]=${dLng}&dropoff[formatted_address]=${ed}`,
      };
    case 'ola':
      return {
        native: `olacabs://app/launch?landing_page=bk&lat=${pLat}&lng=${pLng}&drop_lat=${dLat}&drop_lng=${dLng}&pickup_name=${ep}&drop_name=${ed}`,
        web: `https://book.olacabs.com/?serviceType=p2p&lat=${pLat}&lng=${pLng}&pickup_name=${ep}&drop_lat=${dLat}&drop_lng=${dLng}&drop_name=${ed}`,
      };
    case 'rapido':
      return {
        native: `rapido://request?pickup_latitude=${pLat}&pickup_longitude=${pLng}&dropoff_latitude=${dLat}&dropoff_longitude=${dLng}&pickup_address=${ep}&dropoff_address=${ed}`,
        web: `https://www.rapido.bike/`,
      };
    case 'nammayatri':
      return {
        native: `nammayatri://open?pickup_lat=${pLat}&pickup_lng=${pLng}&drop_lat=${dLat}&drop_lng=${dLng}&pickup_name=${ep}&drop_name=${ed}`,
        web: `https://nammayatri.in/`,
      };
    default:
      return { native: '', web: '' };
  }
}

/* ─── Rate cards ─── */

const PROVIDERS = {
  uber: {
    name: 'Uber',
    color: '#000000',
    city: [
      { type: 'Uber Moto', icon: '🏍️', kind: 'bike', baseFare: 25, perKm: 5, perMin: 1, minFare: 35 },
      { type: 'Uber Auto', icon: '🛺', kind: 'auto', baseFare: 30, perKm: 9, perMin: 1, minFare: 50 },
      { type: 'UberGo', icon: '🚗', kind: 'car', baseFare: 50, perKm: 11, perMin: 1.5, minFare: 80 },
      { type: 'Premier', icon: '✨', kind: 'car', baseFare: 80, perKm: 15, perMin: 2, minFare: 130 },
      { type: 'Uber XL', icon: '🚐', kind: 'car', baseFare: 100, perKm: 18, perMin: 2.5, minFare: 150 },
    ],
    intercity: [
      { type: 'Go Intercity', icon: '🚗', kind: 'car', baseFare: 299, perKm: 16.5 },
      { type: 'Sedan Intercity', icon: '🚘', kind: 'car', baseFare: 399, perKm: 16.8 },
      { type: 'XL Intercity', icon: '🚐', kind: 'car', baseFare: 499, perKm: 24.1 },
    ],
  },
  ola: {
    name: 'Ola',
    color: '#1C8F3C',
    city: [
      { type: 'Ola Bike', icon: '🏍️', kind: 'bike', baseFare: 20, perKm: 4, perMin: 0.5, minFare: 30 },
      { type: 'Ola Auto', icon: '🛺', kind: 'auto', baseFare: 30, perKm: 8, perMin: 1, minFare: 50 },
      { type: 'Mini', icon: '🚗', kind: 'car', baseFare: 70, perKm: 11, perMin: 1.5, minFare: 100 },
      { type: 'Prime Sedan', icon: '🚘', kind: 'car', baseFare: 100, perKm: 14, perMin: 2, minFare: 150 },
      { type: 'Prime SUV', icon: '🚙', kind: 'car', baseFare: 150, perKm: 18, perMin: 2.5, minFare: 200 },
    ],
    intercity: [
      { type: 'Mini Outstation', icon: '🚗', kind: 'car', baseFare: 299, perKm: 15.0 },
      { type: 'Prime Sedan Outstation', icon: '🚘', kind: 'car', baseFare: 399, perKm: 15.0 },
      { type: 'Prime SUV Outstation', icon: '🚙', kind: 'car', baseFare: 499, perKm: 18.2 },
    ],
  },
  rapido: {
    name: 'Rapido',
    color: '#FECE00',
    city: [
      { type: 'Bike', icon: '🏍️', kind: 'bike', baseFare: 15, perKm: 4, perMin: 0.5, minFare: 25 },
      { type: 'Auto', icon: '🛺', kind: 'auto', baseFare: 25, perKm: 8, perMin: 1, minFare: 40 },
      { type: 'Cab Economy', icon: '🚗', kind: 'car', baseFare: 49, perKm: 14, perMin: 1, minFare: 79 },
    ],
    intercity: [],
  },
  nammayatri: {
    name: 'Namma Yatri',
    color: '#5B21B6',
    city: [
      { type: 'Auto', icon: '🛺', kind: 'auto', baseFare: 30, perKm: 8, perMin: 1, minFare: 40 },
      { type: 'Non-AC Mini', icon: '🚗', kind: 'car', baseFare: 50, perKm: 10, perMin: 1.5, minFare: 80 },
      { type: 'AC Mini', icon: '❄️', kind: 'car', baseFare: 60, perKm: 12, perMin: 1.8, minFare: 100 },
      { type: 'Sedan', icon: '🚘', kind: 'car', baseFare: 80, perKm: 14, perMin: 2, minFare: 130 },
    ],
    intercity: [
      { type: 'Non-AC Mini Outstation', icon: '🚗', kind: 'car', baseFare: 199, perKm: 11 },
      { type: 'AC Mini Outstation', icon: '❄️', kind: 'car', baseFare: 249, perKm: 13 },
      { type: 'Sedan Outstation', icon: '🚘', kind: 'car', baseFare: 299, perKm: 15 },
    ],
  },
};

export function getProvider(pid) {
  return PROVIDERS[pid] || null;
}

function calcFare(svc, roadKm, tripMin, isIntercity) {
  if (isIntercity) return Math.round(svc.baseFare + svc.perKm * roadKm);
  const fare = svc.baseFare + svc.perKm * roadKm + (svc.perMin || 0) * tripMin;
  return Math.round(Math.max(svc.minFare || 0, fare));
}

/**
 * Build the estimated vehicle list for one provider.
 * Returns null for an unknown provider. `vehicles` may be empty when the
 * provider offers nothing for this trip length (e.g. Rapido outstation).
 */
export function buildEstimate(pid, route, links) {
  const p = PROVIDERS[pid];
  if (!p) return null;

  const isIntercity = route.roadKm > INTERCITY_KM;
  const services = isIntercity ? p.intercity : p.city;
  const dl = buildDeepLinks(pid, links.pLat, links.pLng, links.pAddr, links.dLat, links.dLng, links.dAddr);

  const vehicles = services.map(svc => {
    const fareRaw = calcFare(svc, route.roadKm, route.tripMin, isIntercity);
    return {
      type: svc.type,
      icon: svc.icon,
      kind: svc.kind,
      fare: fmtINR(fareRaw),
      fareRaw,
      trip_minutes: route.tripMin,
      trip_text: formatDuration(route.tripMin),
      deepLink: dl.native,
      webFallback: dl.web,
      isEstimated: true,
    };
  });

  return {
    provider: pid,
    providerName: p.name,
    color: p.color,
    isIntercity,
    isEstimated: true,
    vehicles,
    notice: vehicles.length === 0
      ? `${p.name} does not offer ${isIntercity ? 'outstation' : 'city'} rides for this trip.`
      : '',
  };
}
