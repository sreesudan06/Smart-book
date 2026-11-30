import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';

/**
 * RouteMap — small OpenStreetMap showing pickup (A), drop-off (B) and the
 * driving route between them (from the public OSRM router).
 *
 * Props: pickup, dropoff – { lat, lng, address }
 */
function pinIcon(letter, color) {
  return L.divIcon({
    className: 'route-map__pin',
    html: `<span style="background:${color}">${letter}</span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

export default function RouteMap({ pickup, dropoff }) {
  const divRef = useRef(null);
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (!pickup?.lat || !dropoff?.lat) return undefined;
    const a = [pickup.lat, pickup.lng];
    const b = [dropoff.lat, dropoff.lng];

    const map = L.map(divRef.current, { zoomControl: true, scrollWheelZoom: false });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    L.marker(a, { icon: pinIcon('A', '#16a34a'), title: pickup.address }).addTo(map);
    L.marker(b, { icon: pinIcon('B', '#dc2626'), title: dropoff.address }).addTo(map);
    map.fitBounds(L.latLngBounds([a, b]), { padding: [36, 36] });

    // Straight dashed line until the real route arrives (or if it fails)
    const straight = L.polyline([a, b], { color: '#6b7280', weight: 3, dashArray: '6 6' }).addTo(map);

    const ctrl = new AbortController();
    fetch(
      `https://router.project-osrm.org/route/v1/driving/${pickup.lng},${pickup.lat};${dropoff.lng},${dropoff.lat}?overview=full&geometries=geojson`,
      { signal: ctrl.signal }
    )
      .then(r => r.json())
      .then(data => {
        const route = data?.routes?.[0];
        if (!route) return;
        const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
        map.removeLayer(straight);
        const line = L.polyline(coords, { color: '#2563eb', weight: 5, opacity: 0.85 }).addTo(map);
        map.fitBounds(line.getBounds(), { padding: [36, 36] });
        setInfo(`${(route.distance / 1000).toFixed(1)} km by road`);
      })
      .catch(() => { /* keep the straight line */ });

    const sizeTimer = setTimeout(() => map.invalidateSize(), 50);
    return () => {
      clearTimeout(sizeTimer);
      ctrl.abort();
      map.remove();
    };
  }, [pickup?.lat, pickup?.lng, dropoff?.lat, dropoff?.lng, pickup?.address, dropoff?.address]);

  return (
    <div className="route-map">
      <div ref={divRef} className="route-map__canvas" />
      {info && <div className="route-map__info route-map__info--in" key={info}>{info}</div>}
    </div>
  );
}
