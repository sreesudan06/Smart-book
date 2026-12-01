import React, { useState, useCallback, useEffect, useMemo } from 'react';
import ThemeToggle from '../components/ThemeToggle';
import { useRouter } from 'next/router';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useAuth } from '../context/AuthContext';
import { ProviderCard, VehicleRow, SkeletonVehicleRow } from '../components/ProviderCard';
import RideConfirm from '../components/RideConfirm';
import { updateRideStatus, loadPendingRide, savePendingRide } from '../lib/rideStatus';

// Load SearchForm without SSR (uses browser-only APIs)
const SearchForm = dynamic(() => import('../components/SearchForm'), { ssr: false });
// Leaflet needs `window`, so render the map only in the browser
const RouteMap = dynamic(() => import('../components/RouteMap'), { ssr: false });

const PROVIDERS = ['uber', 'ola', 'rapido', 'nammayatri'];

const INITIAL_PROVIDER_STATE = Object.fromEntries(
  PROVIDERS.map(p => [p, { loading: false, data: null, error: null }])
);

export default function DashboardPage() {
  const router = useRouter();
  const { user, userData, loading: authLoading, signOut } = useAuth();

  const [routeData, setRouteData] = useState(null);
  const [providerStates, setProviderStates] = useState(INITIAL_PROVIDER_STATE);
  const [stateError, setStateError] = useState('');
  const [searching, setSearching] = useState(false);
  const [allFailed, setAllFailed] = useState(false);
  const [toast, setToast] = useState('');
  const [searchWarning, setSearchWarning] = useState('');
  const [lastSearch, setLastSearch] = useState(null);
  const [view, setView] = useState('sorted'); // 'sorted' | 'provider'
  // Last ride opened in a provider app, waiting for "did you take it?"
  const [pendingRide, setPendingRide] = useState(null);

  useEffect(() => { setPendingRide(loadPendingRide()); }, []);

  const setPending = useCallback((p) => {
    setPendingRide(p);
    savePendingRide(p);
  }, []);

  // Redirect to onboarding if homeState missing
  useEffect(() => {
    if (!authLoading && userData && !userData.homeState) {
      router.push('/onboarding');
    }
  }, [authLoading, userData, router]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }, []);

  const fetchProvider = useCallback(async (providerId, pickup, dropoff, token) => {
    try {
      const res = await fetch('/api/rides/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ provider: providerId, from: pickup, to: dropoff }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setProviderStates(prev => ({
        ...prev,
        [providerId]: { loading: false, data, error: null },
      }));
      return { ok: true };
    } catch (e) {
      setProviderStates(prev => ({
        ...prev,
        [providerId]: { loading: false, data: null, error: 'Could not fetch fares' },
      }));
      return { ok: false };
    }
  }, []);

  const handleSearch = useCallback(async ({ pickup, dropoff }) => {
    setStateError('');
    setAllFailed(false);
    setSearching(true);
    setRouteData(null);

    setSearchWarning('');
    setLastSearch({ pickup, dropoff });

    let token, valData;
    try {
      token = await user.getIdToken();
      // State validation
      const valRes = await fetch('/api/rides/validate-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          fromLat: pickup.lat, fromLng: pickup.lng,
          toLat: dropoff.lat, toLng: dropoff.lng,
        }),
      });
      valData = await valRes.json().catch(() => ({ error: `server error (${valRes.status})` }));
    } catch {
      setStateError('Could not reach the server. Check your connection and try again.');
      return;
    } finally {
      setSearching(false);
    }

    if (valData.error) {
      // Server error (e.g. Firestore permissions): the home-state rule is a soft
      // check, so say what went wrong but still show fares
      valData = { valid: true, warning: `Couldn't check your home state (${valData.error}). Showing fares anyway.` };
    }
    if (valData.warning) setSearchWarning(valData.warning);

    if (!valData.valid) {
      if (valData.reason === 'no_home_state') {
        router.push('/onboarding');
        return;
      }
      setStateError(valData.message || 'Location outside home state.');
      return;
    }

    if (userData?.preferredProviders?.length === 0) {
      setStateError('No providers selected. Update preferences in your profile.');
      return;
    }

    const activeProviders = userData?.preferredProviders || PROVIDERS;

    // Show cards with loading state
    setRouteData({ pickup, dropoff });
    setProviderStates(
      Object.fromEntries(
        PROVIDERS.map(p => [
          p,
          activeProviders.includes(p)
            ? { loading: true, data: null, error: null }
            : { loading: false, data: null, error: null, skipped: true },
        ])
      )
    );

    // Fetch all active providers in parallel — each updates its card independently
    const results = await Promise.allSettled(
      activeProviders.map(p => fetchProvider(p, pickup, dropoff, token))
    );

    const allFail = results.every(r => r.status === 'rejected' || r.value?.ok === false);
    if (allFail) setAllFailed(true);
  }, [user, userData, router, fetchProvider]);

  // Logs the tap in the background — never delays opening the provider app.
  // The ride is saved as 'initiated'; the banner then asks if it was taken.
  const handleBook = useCallback((vehicle) => {
    if (!routeData || !user) return;
    (async () => {
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/rides/log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          provider: vehicle.providerId || '',
          vehicleType: vehicle.type,
          fareEstimate: vehicle.fare,
          fareRaw: vehicle.fareRaw,
          fromAddress: routeData.pickup.address,
          fromLat: routeData.pickup.lat,
          fromLng: routeData.pickup.lng,
          toAddress: routeData.dropoff.address,
          toLat: routeData.dropoff.lat,
          toLng: routeData.dropoff.lng,
          deepLink: vehicle.deepLink,
          webFallback: vehicle.webFallback,
          rateCity: vehicle.rateCity || '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.rideId) throw new Error(data.error || 'log failed');
      setPending({
        id: data.rideId,
        providerName: vehicle.providerName || data.ride?.provider || '',
        vehicleType: vehicle.type,
        fareEstimate: vehicle.fare,
        fareRaw: vehicle.fareRaw,
        toAddress: routeData.dropoff.address,
        at: Date.now(),
      });
    } catch {
      showToast("Couldn't save this ride to your history");
    }
    })();
  }, [routeData, user, showToast, setPending]);

  const handleConfirm = useCallback(async (status, actualFare) => {
    if (!pendingRide) return;
    await updateRideStatus(user, pendingRide.id, status, actualFare);
    setPending(null);
    showToast(status === 'completed' ? 'Saved to your ride history ✓' : 'Marked as not booked');
  }, [pendingRide, user, setPending, showToast]);

  const handleRetry = useCallback(() => {
    if (routeData) handleSearch(routeData);
  }, [routeData, handleSearch]);

  const handleBack = useCallback(() => {
    setRouteData(null);
    setStateError('');
    setAllFailed(false);
    setSearchWarning('');
    setProviderStates(INITIAL_PROVIDER_STATE);
  }, []);

  // ── Combined, price-sorted list across all providers ──
  const { sortedVehicles, anyLoading, tripSummary, tripCharges } = useMemo(() => {
    const all = [];
    let loadingAny = false;
    let summary = '';
    let charges = [];
    for (const pid of PROVIDERS) {
      const st = providerStates[pid];
      if (!st || st.skipped) continue;
      if (st.loading) loadingAny = true;
      if (!st.data) continue;
      if (!charges.length && st.data.charges?.length) charges = st.data.charges;
      if (!summary && st.data.distanceKm) {
        summary = `${st.data.distanceKm} km${st.data.isIntercity ? ' (outstation)' : ''}`
          + (st.data.rateCity ? ` in ${st.data.rateCity}` : '');
      }
      for (const v of st.data.vehicles || []) {
        all.push({
          ...v,
          providerId: pid,
          providerName: st.data.providerName,
          providerColor: st.data.color,
          rateCity: st.data.rateCity || '',
        });
      }
    }
    all.sort((a, b) => a.fareRaw - b.fareRaw);

    if (all.length) {
      const cheapest = all[0].fareRaw;
      const times = all.map(v => v.trip_minutes).filter(Boolean);
      const fastest = Math.min(...times);
      // Only call something "fastest" when trip times actually differ
      const timesDiffer = times.some(t => t !== fastest);
      all.forEach(v => {
        v.badges = [];
        if (v.fareRaw === cheapest) v.badges.push('Cheapest');
        if (timesDiffer && v.trip_minutes === fastest) v.badges.push('Fastest');
      });
    }
    return { sortedVehicles: all, anyLoading: loadingAny, tripSummary: summary, tripCharges: charges };
  }, [providerStates]);

  // Share the top results as text (native share sheet on phones, clipboard elsewhere)
  const handleShare = useCallback(async () => {
    if (!routeData || !sortedVehicles.length) return;
    const short = a => (a || '').split(',')[0];
    const lines = sortedVehicles.slice(0, 5).map((v, i) =>
      `${i + 1}. ${v.providerName} ${v.type} — ~${v.fare}${v.trip_text ? ` (${v.trip_text})` : ''}`);
    const text = [
      `🚕 Ride prices: ${short(routeData.pickup.address)} → ${short(routeData.dropoff.address)}${tripSummary ? ` (${tripSummary})` : ''}`,
      ...lines,
      'Estimates from FAREXO',
    ].join(String.fromCharCode(10));
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Ride price comparison', text });
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return; // user closed the share sheet
        // otherwise fall through to copying
      }
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Older browsers / insecure contexts: copy through a hidden textarea
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      if (!ok) { showToast("Couldn't share. Try again."); return; }
    }
    showToast('Comparison copied — paste it anywhere');
  }, [routeData, sortedVehicles, tripSummary, showToast]);


  if (authLoading) {
    return (
      <div className="dashboard-loading">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="dashboard">
      {/* ── Header ── */}
      <header className="dash-header">
        <span className="dash-logo">🚕 FAREXO</span>
        <nav className="dash-nav">
          <ThemeToggle className="theme-toggle--header" />
          <Link href="/history" className="dash-nav-link">History</Link>
          <Link href="/profile" className="dash-nav-link">Profile</Link>
          <button onClick={signOut} className="dash-nav-link dash-nav-link--signout">
            Sign Out
          </button>
        </nav>
      </header>

      <main className="dash-main">
        {pendingRide && (
          <section className="ride-pending" aria-label="Confirm your last ride">
            <p className="ride-pending__q">
              Did you take the <strong>{pendingRide.providerName} {pendingRide.vehicleType}</strong>
              {pendingRide.toAddress ? <> to <strong>{pendingRide.toAddress.split(',')[0]}</strong></> : null}?
              <span className="ride-pending__est"> Estimated {pendingRide.fareEstimate}</span>
            </p>
            <RideConfirm
              key={pendingRide.id}
              ride={pendingRide}
              onAnswer={handleConfirm}
              onLater={() => setPending(null)}
            />
          </section>
        )}

        {/* ── Search section ── */}
        {!routeData && (
          <div className="dash-search-wrap">
            {userData?.homeState && (
              <p className="dash-state-hint">
                Searching within <strong>{userData.homeState}</strong>
              </p>
            )}
            {stateError && (
              <div className="dash-state-error" role="alert">
                ⚠️ {stateError}
              </div>
            )}
            {searching && (
              <div className="dash-validating"><span className="fx-dots"><i /><i /><i /></span> Checking your route…</div>
            )}
            <SearchForm
              onSearch={handleSearch}
              busy={searching}
              initialPickup={lastSearch?.pickup}
              initialDropoff={lastSearch?.dropoff}
            />
          </div>
        )}

        {/* ── Provider grid ── */}
        {routeData && (
          <div className="dash-results">
            <div className="dash-results__topbar">
              <button onClick={handleBack} className="dash-back-btn">← Edit search</button>
              <button
                onClick={handleShare}
                className="dash-back-btn dash-share-btn"
                disabled={!sortedVehicles.length}
                aria-label="Share this comparison"
              >
                ↗ Share
              </button>
              <div className="dash-route-summary">
                <span className="dash-route-from">{routeData.pickup.address}</span>
                <span className="dash-route-arrow">→</span>
                <span className="dash-route-to">{routeData.dropoff.address}</span>
              </div>
            </div>

            <RouteMap pickup={routeData.pickup} dropoff={routeData.dropoff} />

            {searchWarning && (
              <div className="dash-state-hint" role="status">⚠️ {searchWarning}</div>
            )}
            <p className="dash-estimate-note">
              Estimated fares{tripSummary ? ` for ${tripSummary}` : ''}, with the likely range under each price.
              Tolls aren&apos;t included — the final fare is shown in the provider&apos;s app.
            </p>
            {tripCharges.length > 0 && (
              <div className="dash-charges">
                {tripCharges.map(c => <span key={c} className="dash-charge">{c}</span>)}
              </div>
            )}

            {!allFailed && (
              <div className="dash-view-toggle" role="tablist" data-view={view}>
                <button
                  role="tab"
                  aria-selected={view === 'sorted'}
                  className={`dash-view-btn${view === 'sorted' ? ' dash-view-btn--active' : ''}`}
                  onClick={() => setView('sorted')}
                >
                  Cheapest first
                </button>
                <button
                  role="tab"
                  aria-selected={view === 'provider'}
                  className={`dash-view-btn${view === 'provider' ? ' dash-view-btn--active' : ''}`}
                  onClick={() => setView('provider')}
                >
                  By provider
                </button>
              </div>
            )}

            {allFailed ? (
              <div className="dash-all-failed">
                <p>All providers failed to respond.</p>
                <button onClick={handleRetry} className="auth-btn-primary">Retry</button>
              </div>
            ) : view === 'sorted' ? (
              <div className="sorted-list">
                {sortedVehicles.map((v, i) => (
                  <VehicleRow
                    key={`${v.providerId}-${v.type}`}
                    index={i}
                    vehicle={v}
                    onBook={handleBook}
                    providerLabel={v.providerName}
                    providerColor={v.providerColor}
                    badges={v.badges}
                  />
                ))}
                {anyLoading && [0, 1].map(i => <SkeletonVehicleRow key={`sk-${i}`} />)}
                {!anyLoading && sortedVehicles.length === 0 && (
                  <div className="provider-card__error">No rides available for this trip.</div>
                )}
              </div>
            ) : (
              <div className="provider-grid">
                {PROVIDERS.map(pid => {
                  const state = providerStates[pid];
                  if (state.skipped) return null;
                  // Attach providerId to each vehicle for logging
                  const enrichedState = state.data
                    ? {
                        ...state,
                        data: {
                          ...state.data,
                          vehicles: state.data.vehicles.map(v => ({
                            ...v,
                            providerId: pid,
                            providerName: state.data.providerName,
                            rateCity: state.data.rateCity || '',
                          })),
                        },
                      }
                    : state;
                  return (
                    <ProviderCard
                      key={pid}
                      providerId={pid}
                      state={enrichedState}
                      pickup={routeData.pickup}
                      dropoff={routeData.dropoff}
                      onBook={handleBook}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
