import { useCallback, useEffect, useState } from 'react';

/**
 * useGeolocation – asks for GPS on mount and returns current coords.
 * `request()` asks again (e.g. from a "Use current location" button).
 */
export function useGeolocation() {
  const [coords, setCoords] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const request = useCallback(() => {
    if (!navigator.geolocation) {
      setError('Location is not supported by this browser.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude, at: Date.now() });
        setLoading(false);
      },
      (err) => {
        setError(
          err.code === 1
            ? 'Location access is blocked. Allow location for this site in your browser settings, then try again.'
            : err.code === 3
              ? 'Getting your location took too long. Try again or type your pickup.'
              : 'Could not get your location. Type your pickup instead.'
        );
        setLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, []);

  useEffect(() => { request(); }, [request]);

  return { coords, error, loading, request };
}

/**
 * useDeviceDetect – detects whether the user is on a mobile device.
 */
export function useDeviceDetect() {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent || '';
    setIsMobile(/Android|iPhone|iPad|iPod|Opera Mini|IEMobile|WPDesktop/i.test(ua));
  }, []);

  return { isMobile };
}

/**
 * useStandaloneMode – detects whether the PWA is running in standalone mode
 * (installed on home screen).
 */
export function useStandaloneMode() {
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(display-mode: standalone)');
    setIsStandalone(mq.matches || navigator.standalone === true);
    const handler = (e) => setIsStandalone(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  return isStandalone;
}
