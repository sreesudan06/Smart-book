import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEstimate, detectCity, timeOfDay, istHour, airportOnTrip, haversineKm, formatDuration,
  INTERCITY_KM,
} from '../lib/fareEngine.js';
import { matchState } from '../lib/states.js';

// Times are given in UTC; India is UTC+5:30
const AT = (istH, istM = 0) => new Date(Date.UTC(2026, 0, 15, istH, istM) - 330 * 60 * 1000);
const BLR = { pLat: 12.9716, pLng: 77.5946, dLat: 12.93, dLng: 77.62 };
const CITY_ROUTE = { roadKm: 8, tripMin: 25 };

test('istHour converts UTC to India time', () => {
  assert.equal(istHour(AT(9, 0)), 9);
  assert.equal(istHour(AT(23, 45)), 23);
  assert.equal(istHour(AT(0, 10)), 0);
});

test('timeOfDay picks night, peak and normal periods', () => {
  assert.equal(timeOfDay(AT(2)).period, 'night');
  assert.equal(timeOfDay(AT(23)).period, 'night');
  assert.equal(timeOfDay(AT(9)).period, 'peak');
  assert.equal(timeOfDay(AT(18)).period, 'peak');
  assert.equal(timeOfDay(AT(14)).period, 'normal');
});

test('detectCity finds the nearest listed city, else the default', () => {
  assert.equal(detectCity(12.97, 77.59).name, 'Bengaluru');
  assert.equal(detectCity(19.07, 72.88).name, 'Mumbai');
  assert.equal(detectCity(21.15, 79.09).name, ''); // Nagpur is not listed
});

test('Mumbai cabs cost more than Bengaluru cabs for the same trip', () => {
  const noon = AT(13);
  const blr = buildEstimate('uber', CITY_ROUTE, BLR, noon);
  const bom = buildEstimate('uber', CITY_ROUTE, { pLat: 19.06, pLng: 72.83, dLat: 19.1, dLng: 72.87 }, noon);
  const go = r => r.vehicles.find(v => v.type === 'UberGo').fareRaw;
  assert.ok(go(bom) > go(blr), `${go(bom)} should be > ${go(blr)}`);
  assert.equal(blr.rateCity, 'Bengaluru');
  assert.equal(bom.rateCity, 'Mumbai');
});

test('every fare sits inside its range, and fares never go below the minimum', () => {
  for (const at of [AT(3), AT(9), AT(14)]) {
    for (const pid of ['uber', 'ola', 'rapido', 'nammayatri']) {
      const r = buildEstimate(pid, { roadKm: 0.5, tripMin: 2 }, BLR, at);
      for (const v of r.vehicles) {
        assert.ok(v.fareLow <= v.fareRaw && v.fareRaw <= v.fareHigh + 5, `${pid} ${v.type}: ${v.fareLow} ≤ ${v.fareRaw} ≤ ${v.fareHigh}`);
        assert.ok(v.fareRaw > 0);
      }
    }
  }
});

test('night and peak fares cost more than off-peak', () => {
  const fare = at => buildEstimate('ola', CITY_ROUTE, BLR, at).vehicles[2].fareRaw;
  assert.ok(fare(AT(1)) > fare(AT(14)));
  assert.ok(fare(AT(9)) > fare(AT(14)));
  assert.ok(buildEstimate('ola', CITY_ROUTE, BLR, AT(9)).charges.some(c => /Peak/.test(c)));
});

test('airport trips add a fee for cabs but not bikes', () => {
  const toAirport = { ...BLR, dLat: 13.1986, dLng: 77.7066 };
  const route = { roadKm: 35, tripMin: 60 };
  const plain = buildEstimate('uber', route, BLR, AT(14));
  const airport = buildEstimate('uber', route, toAirport, AT(14));
  const by = (r, t) => r.vehicles.find(v => v.type === t).fareRaw;
  assert.equal(by(airport, 'UberGo') - by(plain, 'UberGo'), 120);
  assert.equal(by(airport, 'Uber Moto'), by(plain, 'Uber Moto'));
  assert.ok(airport.charges.some(c => /Airport/.test(c)));
  assert.ok(airportOnTrip(13.2, 77.71, 12.97, 77.59));
});

test('long trips switch to outstation rates with no surge', () => {
  const route = { roadKm: INTERCITY_KM + 100, tripMin: 180 };
  const peak = buildEstimate('ola', route, BLR, AT(9));
  const calm = buildEstimate('ola', route, BLR, AT(14));
  assert.equal(peak.isIntercity, true);
  assert.equal(peak.rateCity, '');
  assert.deepEqual(peak.vehicles.map(v => v.fareRaw), calm.vehicles.map(v => v.fareRaw));
});

test('Rapido has no outstation rides and says so', () => {
  const r = buildEstimate('rapido', { roadKm: 150, tripMin: 200 }, BLR);
  assert.equal(r.vehicles.length, 0);
  assert.match(r.notice, /outstation/);
});

test('unknown provider returns null', () => {
  assert.equal(buildEstimate('nope', CITY_ROUTE, BLR), null);
});

test('helpers: distance and duration formatting', () => {
  const km = haversineKm(12.9716, 77.5946, 12.2958, 76.6394); // Bengaluru → Mysuru
  assert.ok(km > 120 && km < 130, String(km));
  assert.equal(formatDuration(45), '45 min');
  assert.equal(formatDuration(120), '2 hr');
  assert.equal(formatDuration(135), '2 hr 15 min');
});

test('matchState maps geocoder names to our state list', () => {
  assert.equal(matchState('Tamil Nadu'), 'Tamil Nadu');
  assert.equal(matchState('National Capital Territory of Delhi'), 'Delhi');
  assert.equal(matchState('karnataka'), 'Karnataka');
  assert.equal(matchState(''), '');
});
