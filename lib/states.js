export const INDIAN_STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam',
  'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka',
  'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
  'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab',
  'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

// States whose main cities have their own rates in the fare engine
export const POPULAR_STATES = ['Karnataka', 'Maharashtra', 'Delhi', 'Tamil Nadu', 'Telangana', 'West Bengal', 'Gujarat', 'Kerala'];

/** Match a geocoder's state name (e.g. "National Capital Territory of Delhi") to our list. */
export function matchState(name) {
  if (!name) return '';
  const n = name.toLowerCase();
  return INDIAN_STATES.find(s => s.toLowerCase() === n)
    || INDIAN_STATES.find(s => n.includes(s.toLowerCase()) || s.toLowerCase().includes(n))
    || '';
}

/** Detect the user's state from GPS + OpenStreetMap reverse geocoding. */
export function detectState() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Location is not supported by this browser.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const { latitude, longitude } = pos.coords;
        const r = await fetch(`https://photon.komoot.io/reverse?lat=${latitude}&lon=${longitude}&lang=en`);
        const data = await r.json();
        const state = matchState(data.features?.[0]?.properties?.state);
        if (state) resolve(state);
        else reject(new Error("Couldn't work out your state. Please pick it below."));
      } catch {
        reject(new Error("Couldn't look up your location. Please pick your state below."));
      }
    }, (err) => {
      reject(new Error(err.code === 1
        ? 'Location access is blocked. Please pick your state below.'
        : "Couldn't get your location. Please pick your state below."));
    }, { timeout: 10000, maximumAge: 300000 });
  });
}
