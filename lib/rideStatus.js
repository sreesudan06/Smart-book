/** Client helper: confirm or cancel a logged ride. Throws with a readable message. */
export async function updateRideStatus(user, rideId, status, actualFare) {
  const token = await user.getIdToken();
  const res = await fetch('/api/rides/update', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ rideId, status, actualFare }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Server error (${res.status})`);
  return data.ride;
}

/* The last ride opened from the dashboard, kept so the "did you take it?"
   question survives leaving for the provider's app and coming back. */
const KEY = 'farexo.pendingRide';
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

export function loadPendingRide() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (p && Date.now() - p.at < MAX_AGE_MS) return p;
    localStorage.removeItem(KEY);
  } catch { /* ignore */ }
  return null;
}

export function savePendingRide(p) {
  try {
    if (p) localStorage.setItem(KEY, JSON.stringify(p));
    else localStorage.removeItem(KEY);
  } catch { /* ignore */ }
}
