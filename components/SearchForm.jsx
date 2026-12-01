import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useGeolocation } from '../hooks/useAppHooks';
import { geocodeAddress, reverseGeocode } from '../lib/geo';
import MapPicker from './MapPicker';
import PlaceInput from './PlaceInput';
import QuickPlaces from './QuickPlaces';
import { addRecentSearch } from '../lib/places';

/**
 * SearchForm – "Page 1" of the PWA.
 * Two autocomplete inputs (Pickup / Drop-off) each with a "Pick on Map" button
 * that opens a full-screen interactive map for precision location selection.
 * On submit, fires onSearch({ pickup, dropoff }) with coords + address.
 */
const EMPTY_PLACE = { address: '', lat: null, lng: null };

export default function SearchForm({ onSearch, initialPickup, initialDropoff, busy = false }) {
  const [swapSpin, setSwapSpin] = useState(0);
  const { user, userData, signOut } = useAuth();
  const { coords: geoCoords, loading: geoLoading, error: geoError, request: requestLocation } = useGeolocation();

  // Restore the previous search when coming back via "Edit search"
  const [pickup, setPickup] = useState(initialPickup || EMPTY_PLACE);
  const [dropoff, setDropoff] = useState(initialDropoff || EMPTY_PLACE);
  const [pickupText, setPickupText] = useState(initialPickup?.address || '');
  const [dropoffText, setDropoffText] = useState(initialDropoff?.address || '');
  // Set once the user has chosen or typed a pickup, so GPS never overwrites it
  const pickupTouched = useRef(Boolean(initialPickup));
  const [formError, setFormError] = useState('');
  // Last place the user picked (for "+ Home / + Work") and a key to reload recents
  const [lastPicked, setLastPicked] = useState(null);
  const [recentKey, setRecentKey] = useState(0);

  // Map picker state: null | 'pickup' | 'dropoff'
  const [mapPickerFor, setMapPickerFor] = useState(null);

  function selectPickup(place) {
    pickupTouched.current = true;
    setPickup(place);
    setPickupText(place.address);
    setLastPicked(place);
  }

  function selectDropoff(place) {
    setDropoff(place);
    setDropoffText(place.address);
    setLastPicked(place);
  }

  // Shortcut chip: fill drop-off when a pickup is already chosen, else pickup
  function applyPlace(place) {
    setFormError('');
    if (pickup.lat && pickupTouched.current) selectDropoff(place);
    else selectPickup(place);
  }

  function applyTrip(p, d) {
    setFormError('');
    selectPickup(p);
    selectDropoff(d);
  }

  // "Use current location" button: let GPS overwrite the pickup again
  function handleUseLocation() {
    pickupTouched.current = false;
    requestLocation();
  }

  // Pre-fill pickup with the GPS position, using a real address rather than
  // the literal "Current Location" (which ends up in history and deep links)
  useEffect(() => {
    if (!geoCoords || pickupTouched.current) return;
    setPickup({ address: 'Current location', lat: geoCoords.lat, lng: geoCoords.lng });
    setPickupText('📍 Current location');
    let cancelled = false;
    reverseGeocode(geoCoords.lat, geoCoords.lng).then(addr => {
      if (cancelled || !addr || pickupTouched.current) return;
      setPickup({ address: addr, lat: geoCoords.lat, lng: geoCoords.lng });
      setPickupText(addr);
    });
    return () => { cancelled = true; };
  }, [geoCoords]);

  // Typing invalidates the previously selected coordinates, so the search
  // can never run on an old place while showing new text
  function handlePickupInput(text) {
    pickupTouched.current = true;
    setPickupText(text);
    setPickup(EMPTY_PLACE);
  }

  function handleDropoffInput(text) {
    setDropoffText(text);
    setDropoff(EMPTY_PLACE);
  }

  function handleSwap() {
    pickupTouched.current = true;
    setPickup(dropoff);
    setDropoff(pickup);
    setPickupText(dropoffText);
    setDropoffText(pickupText);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');

    // If user typed text but didn't pick from autocomplete, try geocoding
    let resolvedPickup = pickup;
    let resolvedDropoff = dropoff;

    if ((!pickup.lat || !pickup.lng) && pickupText.trim()) {
      const geo = await geocodeAddress(pickupText.trim());
      if (geo) {
        resolvedPickup = geo;
        setPickup(geo);
        setPickupText(geo.address);
      }
    }

    if ((!dropoff.lat || !dropoff.lng) && dropoffText.trim()) {
      const geo = await geocodeAddress(dropoffText.trim());
      if (geo) {
        resolvedDropoff = geo;
        setDropoff(geo);
        setDropoffText(geo.address);
      }
    }

    if (!resolvedPickup.lat || !resolvedPickup.lng) {
      setFormError('Please select a valid pickup location.');
      return;
    }
    if (!resolvedDropoff.lat || !resolvedDropoff.lng) {
      setFormError('Please select a valid drop-off location.');
      return;
    }

    if (
      Math.abs(resolvedPickup.lat - resolvedDropoff.lat) < 0.0005 &&
      Math.abs(resolvedPickup.lng - resolvedDropoff.lng) < 0.0005
    ) {
      setFormError('Pickup and drop-off are the same place.');
      return;
    }

    addRecentSearch(resolvedPickup, resolvedDropoff);
    setRecentKey(k => k + 1);
    onSearch({ pickup: resolvedPickup, dropoff: resolvedDropoff });
  }

  // Map picker confirm handlers
  function handleMapConfirm(place) {
    if (mapPickerFor === 'pickup') selectPickup(place);
    else if (mapPickerFor === 'dropoff') selectDropoff(place);
    setMapPickerFor(null);
  }

  // Initial coords to center the map on when opening picker
  function getMapInitial(which) {
    if (which === 'pickup' && pickup.lat) return pickup;
    if (which === 'dropoff' && dropoff.lat) return dropoff;
    if (geoCoords) return geoCoords;
    return null;
  }

  return (
    <div className="search-form-wrapper">
      {/* Map Picker Overlay */}
      {mapPickerFor && (
        <MapPicker
          label={mapPickerFor === 'pickup' ? 'Pickup' : 'Drop-off'}
          initial={getMapInitial(mapPickerFor)}
          onConfirm={handleMapConfirm}
          onClose={() => setMapPickerFor(null)}
        />
      )}

      <div className="search-form-card">
        {/* Auth Header */}
        <div className="search-form__auth-header">
          <svg
            className="search-form__profile-icon-left"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
          {user ? (
            <div className="search-form__user-info">
              {user.photoURL && (
                <img
                  src={user.photoURL}
                  alt={userData?.displayName || user.email}
                  className="search-form__user-avatar"
                />
              )}
              <span className="search-form__user-name">{userData?.displayName || user.email}</span>
              <button
                onClick={() => signOut()}
                className="search-form__logout-btn"
                title="Sign out"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <a href="/login" className="search-form__signin-btn">Sign in</a>
          )}
        </div>

        <div className="search-form__brand">
          <h1 className="search-form__title">🚕 FAREXO</h1>
          <p className="search-form__subtitle">
            Compare rides across Uber, Ola, Rapido &amp; more — instantly.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="search-form">
          <div className="search-form__field">
            <label htmlFor="pickup-input" className="search-form__label">
              Pickup
            </label>
            <div className="search-form__input-row">
              <span className="search-form__input-icon">📍</span>
              <PlaceInput
                id="pickup-input"
                placeholder={geoLoading ? 'Detecting location…' : 'Enter pickup location'}
                value={pickupText}
                onTextChange={handlePickupInput}
                onSelect={selectPickup}
                near={geoCoords}
              />
              <button
                type="button"
                className="search-form__map-btn"
                onClick={handleUseLocation}
                disabled={geoLoading}
                title="Use my current location"
                aria-label="Use my current location"
              >
                {geoLoading ? '…' : '🎯'}
              </button>
              <button
                type="button"
                className="search-form__map-btn"
                onClick={() => setMapPickerFor('pickup')}
                title="Pick on map"
                aria-label="Pick pickup location on map"
              >
                🗺️
              </button>
            </div>
          </div>

          <div className="search-form__connector">
            <div className="search-form__connector-line" />
            <button
              type="button"
              className="search-form__connector-dot search-form__swap-btn"
              style={{ '--spin': `${swapSpin * 180}deg` }}
              onClick={() => { setSwapSpin(n => n + 1); handleSwap(); }}
              title="Swap pickup and drop-off"
              aria-label="Swap pickup and drop-off"
            >
              ⇅
            </button>
            <div className="search-form__connector-line" />
          </div>

          <div className="search-form__field">
            <label htmlFor="dropoff-input" className="search-form__label">
              Drop-off
            </label>
            <div className="search-form__input-row">
              <span className="search-form__input-icon">📍</span>
              <PlaceInput
                id="dropoff-input"
                placeholder="Enter drop-off location"
                value={dropoffText}
                onTextChange={handleDropoffInput}
                onSelect={selectDropoff}
                near={pickup.lat ? pickup : geoCoords}
              />
              <button
                type="button"
                className="search-form__map-btn"
                onClick={() => setMapPickerFor('dropoff')}
                title="Pick on map"
                aria-label="Pick drop-off location on map"
              >
                🗺️
              </button>
            </div>
          </div>

          <QuickPlaces
            lastPicked={lastPicked}
            onUsePlace={applyPlace}
            onUseTrip={applyTrip}
            refreshKey={recentKey}
          />

          {geoError && !pickup.lat && (
            <div className="search-form__notice" role="status">📍 {geoError}</div>
          )}

          {formError && (
            <div className="search-form__error" role="alert">
              {formError}
            </div>
          )}


          <button
            type="submit"
            className={`search-form__submit${busy ? ' search-form__submit--busy' : ''}`}
            disabled={busy}
            aria-busy={busy}
          >
            {busy ? <><span className="fx-spinner" aria-hidden="true" /> Finding rides…</> : <>Search Rides <span className="fx-arrow" aria-hidden="true">→</span></>}
          </button>
        </form>

        <p className="search-form__footer">
          FAREXO compares fares. Booking happens in the provider's own app.
        </p>
      </div>
    </div>
  );
}
