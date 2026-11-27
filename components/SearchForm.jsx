import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useGeolocation, usePlacesAutocomplete, geocodeAddress, reverseGeocode } from '../hooks/useAppHooks';
import MapPicker from './MapPicker';

/**
 * SearchForm – "Page 1" of the PWA.
 * Two autocomplete inputs (Pickup / Drop-off) each with a "Pick on Map" button
 * that opens a full-screen interactive map for precision location selection.
 * On submit, fires onSearch({ pickup, dropoff }) with coords + address.
 */
const EMPTY_PLACE = { address: '', lat: null, lng: null };

export default function SearchForm({ onSearch, initialPickup, initialDropoff }) {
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
  const [mapsReady, setMapsReady] = useState(false);

  // Map picker state: null | 'pickup' | 'dropoff'
  const [mapPickerFor, setMapPickerFor] = useState(null);

  const pickupRef = useRef(null);
  const dropoffRef = useRef(null);

  // Detect Google Maps script loaded
  useEffect(() => {
    if (window.google?.maps?.places) {
      setMapsReady(true);
      return;
    }
    const interval = setInterval(() => {
      if (window.google?.maps?.places) {
        setMapsReady(true);
        clearInterval(interval);
      }
    }, 500);
    return () => clearInterval(interval);
  }, []);

  // Attach Places Autocomplete (re-runs when mapsReady flips to true)
  usePlacesAutocomplete(
    pickupRef,
    useCallback((place) => {
      pickupTouched.current = true;
      setPickup(place);
      setPickupText(place.address);
    }, []),
    mapsReady
  );

  usePlacesAutocomplete(
    dropoffRef,
    useCallback((place) => {
      setDropoff(place);
      setDropoffText(place.address);
    }, []),
    mapsReady
  );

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
    if (!mapsReady) return;
    let cancelled = false;
    reverseGeocode(geoCoords.lat, geoCoords.lng).then(addr => {
      if (cancelled || !addr || pickupTouched.current) return;
      setPickup({ address: addr, lat: geoCoords.lat, lng: geoCoords.lng });
      setPickupText(addr);
    });
    return () => { cancelled = true; };
  }, [geoCoords, mapsReady]);

  // Typing invalidates the previously selected coordinates, so the search
  // can never run on an old place while showing new text
  function handlePickupInput(e) {
    pickupTouched.current = true;
    setPickupText(e.target.value);
    setPickup(EMPTY_PLACE);
  }

  function handleDropoffInput(e) {
    setDropoffText(e.target.value);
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

    onSearch({ pickup: resolvedPickup, dropoff: resolvedDropoff });
  }

  // Map picker confirm handlers
  function handleMapConfirm(place) {
    if (mapPickerFor === 'pickup') {
      pickupTouched.current = true;
      setPickup(place);
      setPickupText(place.address);
    } else if (mapPickerFor === 'dropoff') {
      setDropoff(place);
      setDropoffText(place.address);
    }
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
              <input
                id="pickup-input"
                ref={pickupRef}
                type="text"
                className="search-form__input"
                placeholder={geoLoading ? 'Detecting location…' : 'Enter pickup location'}
                value={pickupText}
                onChange={handlePickupInput}
                autoComplete="off"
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
              onClick={handleSwap}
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
              <input
                id="dropoff-input"
                ref={dropoffRef}
                type="text"
                className="search-form__input"
                placeholder="Enter drop-off location"
                value={dropoffText}
                onChange={handleDropoffInput}
                autoComplete="off"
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

          {geoError && !pickup.lat && (
            <div className="search-form__notice" role="status">📍 {geoError}</div>
          )}

          {formError && (
            <div className="search-form__error" role="alert">
              {formError}
            </div>
          )}

          {!mapsReady && (
            <div className="search-form__notice">
              💡 Google Maps is loading. You can also type coordinates manually.
            </div>
          )}

          <button type="submit" className="search-form__submit">
            Search Rides
          </button>
        </form>

        <p className="search-form__footer">
          FAREXO compares fares. Booking happens in the provider's own app.
        </p>
      </div>
    </div>
  );
}
