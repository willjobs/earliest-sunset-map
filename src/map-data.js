import { feature } from 'topojson-client';

export function decodeMapData(topology) {
  const { land, states, borders, bands } = topology.objects;
  return {
    land: feature(topology, land),
    states: feature(topology, states),
    borders: feature(topology, borders),
    bands: feature(topology, bands).features,
    ...topology.curves,
  };
}
