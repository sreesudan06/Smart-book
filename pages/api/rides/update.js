import { verifyToken } from '../../../lib/verifyToken';
import { fsGet, fsSet } from '../../../lib/firestoreRest';

/**
 * POST /api/rides/update
 * Body: { rideId, status: 'completed' | 'cancelled' | 'initiated', actualFare? }
 *
 * Tapping "Book" only opens the provider's app, so a logged ride starts as
 * 'initiated'. The user then confirms whether they actually took it
 * ('completed', optionally with the fare they paid) or not ('cancelled').
 */
const STATUSES = ['initiated', 'completed', 'cancelled'];

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  let decoded, idToken;
  try {
    ({ decoded, idToken } = await verifyToken(req));
  } catch {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { rideId, status, actualFare } = req.body || {};
  if (typeof rideId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(rideId)) {
    return res.status(400).json({ error: 'Invalid rideId' });
  }
  if (!STATUSES.includes(status)) {
    return res.status(400).json({ error: `status must be one of ${STATUSES.join(', ')}` });
  }

  let paid = null;
  if (status === 'completed' && actualFare !== undefined && actualFare !== null && actualFare !== '') {
    paid = Number(actualFare);
    if (!Number.isFinite(paid) || paid <= 0 || paid > 100000) {
      return res.status(400).json({ error: 'actualFare must be a positive amount in rupees' });
    }
    paid = Math.round(paid);
  }

  const path = `users/${decoded.uid}/rides/${rideId}`;
  try {
    // PATCH would silently create a new document, so check it exists first
    const existing = await fsGet(path, idToken);
    if (!existing) return res.status(404).json({ error: 'Ride not found' });

    const update = {
      status,
      actualFare: paid,
      statusUpdatedAt: new Date().toISOString(),
    };
    await fsSet(path, update, idToken);
    return res.status(200).json({ success: true, ride: { ...existing, ...update } });
  } catch (e) {
    const denied = String(e.message).includes(' 403');
    return res.status(502).json({
      error: denied ? 'Database access denied — publish firestore.rules in Firebase.' : 'Could not update ride.',
    });
  }
}
