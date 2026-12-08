import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { feature, merge, mesh } from 'topojson-client';
import { topology } from 'topojson-server';
import clipping from 'polygon-clipping';
import { LAST_BAND, sunsetAt, sunsetObserver } from '../src/sunset.js';

const require = createRequire(import.meta.url);
const atlas = JSON.parse(await readFile(require.resolve('us-atlas/states-10m.json'), 'utf8'));
const excluded = new Set(['02', '15', '60', '66', '69', '72', '78']);
const geometries = atlas.objects.states.geometries.filter(({ id }) => !excluded.has(id));
const stateIds = new Set(geometries.map(({ id }) => id));
const states = feature(atlas, { type: 'GeometryCollection', geometries });
const land = merge(atlas, geometries);
const borders = mesh(atlas, atlas.objects.states, (a, b) => a !== b && stateIds.has(a.id) && stateIds.has(b.id));

const west = -126;
const east = -66;
const step = 0.25;
const longitudes = Array.from({ length: (east - west) / step + 1 }, (_, i) => west + step * i);

function boundaryLatitude(day, longitude) {
  function difference(latitude) {
    const observer = sunsetObserver(latitude, longitude);
    return sunsetAt(observer, day + 1).time - sunsetAt(observer, day).time;
  }

  let south = 19;
  let north = 55;
  const southSign = Math.sign(difference(south));
  if (southSign === Math.sign(difference(north))) {
    throw new Error(`No boundary bracket for day ${day} at longitude ${longitude}`);
  }
  while (north - south > 0.000001) {
    const midpoint = (south + north) / 2;
    if (Math.sign(difference(midpoint)) === southSign) south = midpoint;
    else north = midpoint;
  }
  return (south + north) / 2;
}

// Day 0 is farthest south. Each boundary separates that day from the next.
const boundaries = Array.from({ length: LAST_BAND }, (_, day) =>
  longitudes.map((longitude) => [longitude, boundaryLatitude(day, longitude)]),
);
const edges = [
  longitudes.map((longitude) => [longitude, 19]),
  ...boundaries,
  longitudes.map((longitude) => [longitude, 55]),
];

const bands = edges.slice(0, -1).map((south, day) => {
  const ring = [...south, ...edges[day + 1].toReversed(), south[0]];
  const coordinates = clipping.intersection(land.coordinates, [ring]);
  if (!coordinates.length) throw new Error(`Date band ${day} has no US land.`);
  // Polygon Clipping emits RFC 7946 winding. D3's spherical renderer uses
  // clockwise exteriors for regions smaller than a hemisphere.
  for (const polygon of coordinates) for (const boundary of polygon) boundary.reverse();
  return {
    type: 'Feature',
    properties: { day },
    geometry: { type: 'MultiPolygon', coordinates },
  };
});

const data = topology({
  land, states, borders, bands: { type: 'FeatureCollection', features: bands },
}, 1e7);
data.curves = {
  west, step, boundaries: boundaries.map((line) => line.map((point) => Number(point[1].toFixed(6)))),
};
await writeFile(new URL('../public/data/sunset-2026.json', import.meta.url), JSON.stringify(data) + '\n');
console.log(`Generated ${bands.length} date bands for ${states.features.length - 1} states and DC.`);
