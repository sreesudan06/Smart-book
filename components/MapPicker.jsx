import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import PlaceInput from './PlaceInput';
import { reverseGeocode } from '../lib/geo';

/**
 * MapPicker — full-screen OpenStreetMap overlay for choosing a location.
 *
 * The pin is fixed in the centre of the map: drag the map (or tap a spot,
 * search for a place, or use "My location") and the address under the pin
 * is looked up automatically. "Confirm" returns { address, lat, lng }.
 *
 * Props:
 *   label      – "Pickup" | "Drop-off"
 *   initial    – optional { lat, lng } starting centre
 *   onConfirm  – ({ address, lat, lng }) => void
 *   onClose    – () => void
 */
const DEFAULT_CENTER = { lat: 12.9716, lng: 77.5946 }; // Bengaluru

export default function MapPicker({ label, initial, onConfirm, onClose }) {
  const mapDivRef = useRef(null);
  const mapRef = useRef(null);
  const lookupId = useRef(0);

  const [center, setCenter] = useState(initial?.lat ? { lat: initial.lat, lng: initial.lng } : null);
  const [address, setAddress] = useState('');
  const [looking, setLooking] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState('');
  const [searchText, setSearchText] = useState('');
  const [moving, setMoving] = useState(false);

  // Look up the address under the pin (ignores stale replies)
  const lookup = useCallback(async (lat, lng) => {
    const id = ++lookupId.current;
    setLooking(true);
    const addr = await reverseGeocode(lat, lng);
    if (id !== lookupId.current) return;
    setAddress(addr || `${lat.toFixed(5)}, ${lng.toFixed(5)}`);
    setLooking(false);
  }, []);

  // Create the map once
  useEffect(() => {
    const start = initial?.lat ? initial : DEFAULT_CENTER;
    const map = L.map(mapDivRef.current, {
      center: [start.lat, start.lng],
      zoom: initial?.lat ? 17 : 13,
      zoomControl: false, // added below, away from the search bar
      attributionControl: true,
    });
    L.control.zoom({ position: 'bottomleft' }).addTo(map);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    map.on('movestart', () => setMoving(true));
    map.on('moveend', () => {
      setMoving(false);
      const c = map.getCenter();
      setCenter({ lat: c.lat, lng: c.lng });
      lookup(c.lat, c.lng);
    });
    // Tap a spot → move it under the pin
    map.on('click', (e) => map.panTo(e.latlng));

    mapRef.current = map;
    if (initial?.lat) lookup(initial.lat, initial.lng);
    // The overlay animates in; make sure Leaflet measures the final size
    const sizeTimer = setTimeout(() => map.invalidateSize(), 50);

    return () => {
      clearTimeout(sizeTimer);
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function flyTo(lat, lng) {
    mapRef.current?.setView([lat, lng], 17);
  }

  function handleMyLocation() {
    if (!navigator.geolocation) {
      setLocError('Location is not supported by this browser.');
      return;
    }
    setLocating(true);
    setLocError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        flyTo(pos.coords.latitude, pos.coords.longitude);
        setLocating(false);
      },
      (err) => {
        setLocError(err.code === 1
          ? 'Location access is blocked. Allow it in your browser settings.'
          : 'Could not get your location.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  function handleConfirm() {
    if (!center || looking) return;
    onConfirm({
      address: address || `${center.lat.toFixed(5)}, ${center.lng.toFixed(5)}`,
      lat: center.lat,
      lng: center.lng,
    });
  }

  return (
    <div className="map-picker-overlay">
      <div className="map-picker__header">
        <button type="button" className="map-picker__close" onClick={onClose} aria-label="Close map">
          ✕
        </button>
        <span className="map-picker__title">Select {label} Location</span>
        <div style={{ width: 36 }} />
      </div>

      <div className="map-picker__search-wrap">
        <PlaceInput
          id="map-search"
          placeholder="Search for a place…"
          value={searchText}
          onTextChange={setSearchText}
          onSelect={(p) => { setSearchText(p.address); flyTo(p.lat, p.lng); }}
          near={center}
        />
      </div>

      <div className="map-picker__map">
        <div ref={mapDivRef} className="map-picker__leaflet" />
        <div className={`map-picker__pin${moving ? ' map-picker__pin--lifted' : ' map-picker__pin--dropped'}`} aria-hidden="true">📍</div>
        <div className={`map-picker__pin-shadow${moving ? ' map-picker__pin-shadow--lifted' : ''}`} aria-hidden="true" />
        <button
          type="button"
          className="map-picker__locate-btn"
          onClick={handleMyLocation}
          disabled={locating}
          aria-label="Use my current location"
          title="Use my current location"
        >
          {locating ? '⏳' : '🎯'}
        </button>
      </div>

      <div className="map-picker__bottom">
        {locError && <div className="map-picker__error">{locError}</div>}
        {center ? (
          <>
            <div className="map-picker__address">{looking ? 'Finding address…' : address}</div>
            <div className="map-picker__coords">
              {center.lat.toFixed(5)}, {center.lng.toFixed(5)}
            </div>
            <button
              type="button"
              className="map-picker__confirm"
              onClick={handleConfirm}
              disabled={looking}
            >
              Confirm {label} Location
            </button>
          </>
        ) : (
          <div className="map-picker__hint">
            Move the map so the pin is on your {label.toLowerCase()} spot, or search above
          </div>
        )}
      </div>
    </div>
  );
}
