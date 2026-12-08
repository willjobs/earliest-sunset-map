import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Body, Observer, SearchRiseSet } from 'astronomy-engine';
import { geoContains } from 'd3-geo';
import zoneAt from 'tz-lookup';
import { decodeMapData } from '../src/map-data.js';
import { curveLatitude } from '../src/map.js';
import { dateForDay, DAY_MS, earliestSunset } from '../src/sunset.js';

const data = decodeMapData(JSON.parse(readFileSync(new URL('../public/data/sunset-2026.json', import.meta.url))));
const places = [
  ['Boston', -71.0598, 42.3584], ['Miami', -80.1918, 25.7617], ['Brownsville', -97.4975, 25.9017],
  ['San Diego', -117.1611, 32.7157], ['Seattle', -122.3321, 47.6062], ['Chicago', -87.6298, 41.8781],
  ['New York', -73.9857, 40.7484], ['Denver', -104.9903, 39.7392], ['Phoenix', -112.074, 33.4484],
  ['New Orleans', -90.0715, 29.9511], ['International Falls', -93.4109, 48.6023],
  ['Eastern Maine', -67.1, 44.85], ['Marquette', -87.3954, 46.5436],
  ['Fargo', -96.7898, 46.8772], ['Boise', -116.2023, 43.615],
];

test('Boston reaches a minimum on December 8 before sunsets start to get later', () => {
  const minimum = earliestSunset(42.3584, -71.0598);
  assert.equal(dateForDay(minimum.day).toISOString(), '2026-12-08T00:00:00.000Z');
  assert.ok(Math.abs(minimum.timestamp - Date.parse('2026-12-08T21:11:29.880Z')) < 100);
  assert.ok(minimum.previous.time > minimum.time);
  assert.ok(minimum.next.time > minimum.time);
  assert.equal(earliestSunset(42.3584, -71.0598, { candidateDay: 8 }).day, minimum.day);
});

test('the winter search and mapped dates agree with a full year of local wall-clock sunsets', () => {
  for (const [name, longitude, latitude] of places) {
    const observer = new Observer(latitude, longitude, 0);
    const clock = new Intl.DateTimeFormat('en-GB', {
      timeZone: zoneAt(latitude, longitude),
      hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3,
    });
    let best = { localTime: '99' };
    for (let date = Date.UTC(2026, 0, 1); date < Date.UTC(2027, 0, 1); date += DAY_MS) {
      const sunset = SearchRiseSet(Body.Sun, observer, -1, new Date(date + DAY_MS / 2), 1);
      const localTime = clock.format(sunset.date);
      if (localTime < best.localTime) best = { localTime, date };
    }
    const exact = earliestSunset(latitude, longitude);
    const mapped = data.bands.filter((region) => geoContains(region, [longitude, latitude]));
    assert.equal(dateForDay(exact.day).getTime(), best.date, name);
    assert.deepEqual(mapped.map(({ properties }) => properties.day), [exact.day], name);
  }
});

test('all twelve interpolated boundaries agree with direct searches on both sides', () => {
  assert.equal(data.bands.length, 13);
  for (let day = 0; day < data.boundaries.length; day++) {
    let checked = 0;
    for (let longitude = -124.875; longitude < -67; longitude += .5) {
      const latitude = curveLatitude(data, day, longitude);
      const points = [[longitude, latitude - .015], [longitude, latitude + .015]];
      if (!points.every((point) => geoContains(data.land, point))) continue;
      for (const [index, point] of points.entries()) {
        const exact = earliestSunset(point[1], point[0]);
        assert.equal(exact.day, day + index, `Near boundary ${day} at ${point}`);
        assert.deepEqual(data.bands.filter((region) => geoContains(region, point))
          .map(({ properties }) => properties.day), [exact.day]);
      }
      checked++;
    }
    assert.ok(checked > 0, `No land samples for boundary ${day}`);
  }
});

test('the geography includes the lower 48 and DC, with the Great Lakes open', () => {
  assert.equal(data.states.features.length, 49);
  assert.ok(!data.states.features.some(({ properties }) => ['Alaska', 'Hawaii'].includes(properties.name)));
  for (const point of [[-87, 44], [-81, 42.1], [-87, 47.5], [-83, 44.8], [-77, 43.55], [-74, 35]]) {
    assert.equal(geoContains(data.land, point), false);
    assert.equal(data.bands.some((region) => geoContains(region, point)), false);
  }
});
