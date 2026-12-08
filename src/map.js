import { geoAlbers, geoPath } from 'd3-geo';

const SVG_NS = 'http://www.w3.org/2000/svg';
export const MAP_WIDTH = 1120;
export const MAP_HEIGHT = 690;

export const dates = ['Nov. 29', 'Nov. 30', ...Array.from({ length: 11 }, (_, i) => `Dec. ${i + 1}`)];

const palette = [
  [0, .88, .105, 77],
  [3, .787, .113, 49],
  [6, .66, .13, 18],
  [9, .492, .14, -18],
  [12, .288, .105, -52],
];

export function bandColor(day) {
  const upper = palette.findIndex(([at]) => at >= day && at > 0);
  const [start, ...from] = palette[upper - 1];
  const [end, ...to] = palette[upper];
  const fraction = (day - start) / (end - start);
  const [lightness, chroma, hue] = from.map((value, i) => value + (to[i] - value) * fraction);
  return `oklch(${lightness.toFixed(3)} ${chroma.toFixed(3)} ${hue.toFixed(1)})`;
}

const desktopLabels = [
  [], [], [-98.65], [-96, -82.6], [-110, -85], [-113, -83],
  [-116, -81.3], [-115, -82.5], [-116.5, -80], [-119, -74.6],
  [-119, -73.7], [-119, -96.2], [-115, -100.5],
];
const mobileLabels = [[], [], [-98.54], [-95], [-90], [-85], [-82.5], [-114], [-108], [-100], [-94], [-104], [-112]];
const leaders = [
  { day: 0, anchor: [-80.47, 25.57], elbow: [949, 651], end: [968, 651] },
  { day: 1, anchor: [-80.68, 27.06], elbow: [944, 593], end: [964, 593] },
];

export function svgElement(tag, attributes = {}, content) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  if (content !== undefined) element.textContent = content;
  return element;
}

export function mapProjection(land) {
  return geoAlbers().fitExtent([[20, 14], [1100, 664]], land);
}

export function curveLatitude(data, index, longitude) {
  const boundary = data.boundaries[index];
  if (!boundary) return index < 0 ? 24 : 49;
  const position = (longitude - data.west) / data.step;
  const left = Math.floor(position);
  return boundary[left] + (boundary[left + 1] - boundary[left]) * (position - left);
}

function addLabels(svg, defs, projection, data, mobile) {
  const kind = mobile ? 'mobile' : 'desktop';
  const labels = svgElement('g', { class: `labels ${kind}-labels`, 'aria-hidden': 'true' });
  const plan = mobile ? mobileLabels : desktopLabels;

  for (const [day, longitudes] of plan.entries()) {
    for (const [index, center] of longitudes.entries()) {
      const id = `label-${kind}-${day}-${index}`;
      const segments = 16;
      const halfWidth = mobile ? 2.05 : 1.85;
      let baselineOffset = .19;
      if (day === 12) baselineOffset = .24;
      if (mobile && day === 2) baselineOffset = .03;
      const points = Array.from({ length: segments + 1 }, (_, sample) => {
        const longitude = center + halfWidth * (sample * 2 / segments - 1);
        const south = curveLatitude(data, day - 1, longitude);
        const north = curveLatitude(data, day, longitude);
        return projection([longitude, (south + north) / 2 - baselineOffset]).map((value) => value.toFixed(2)).join(',');
      });
      defs.append(svgElement('path', { id, d: `M${points.join('L')}` }));
      const label = svgElement('text', {
        class: 'date-label', fill: day >= 8 ? '#fff7f3' : '#2d1e2d', 'text-anchor': 'middle', 'data-day': day,
      });
      label.append(svgElement('textPath', { href: `#${id}`, startOffset: '50%' }, dateLabel(day, mobile)));
      labels.append(label);
    }
  }

  for (const { day, anchor, elbow, end } of leaders) {
    const [x, y] = projection(anchor);
    labels.append(
      svgElement('path', { class: 'leader', d: `M${x},${y}L${elbow}L${end}` }),
      svgElement('text', {
        class: 'date-label', x: end[0] + 7, y: end[1], dy: '.32em', fill: '#352734', 'data-day': day,
      }, dateLabel(day, mobile)),
    );
  }

  svg.append(labels);
}

function dateLabel(day, mobile) {
  return mobile ? dates[day].replace('.', '') : dates[day];
}

export function renderMap(svg, data) {
  const projection = mapProjection(data.land);
  const path = geoPath(projection);
  const defs = svgElement('defs');
  svg.append(defs, svgElement('desc', {}, 'Thirteen directly labeled bands span November 29 in the south through December 11 in the north.'));

  // The base fill prevents light seams between adjacent SVG paths.
  svg.append(svgElement('path', { class: 'land', d: path(data.land), fill: bandColor(6) }));
  const bands = svgElement('g', { class: 'bands', 'aria-hidden': 'true' });
  for (const band of data.bands) {
    bands.append(svgElement('path', { class: 'band', d: path(band), fill: bandColor(band.properties.day) }));
  }
  svg.append(bands, svgElement('path', { class: 'state-lines', d: path(data.borders) }));
  svg.append(svgElement('path', { class: 'coast', d: path(data.land) }));

  const waters = svgElement('g', { class: 'water-labels', 'aria-hidden': 'true' });
  for (const [x, y, name] of [
    [116, 459, 'PACIFIC OCEAN'], [1012, 433, 'ATLANTIC OCEAN'], [700, 611, 'GULF OF MEXICO'],
  ]) {
    waters.append(svgElement('text', { x, y }, name));
  }
  svg.append(waters);
  addLabels(svg, defs, projection, data, false);
  addLabels(svg, defs, projection, data, true);

  const marker = svgElement('g', { class: 'marker', visibility: 'hidden', 'aria-hidden': 'true' });
  marker.append(svgElement('circle', { r: 5.5 }), svgElement('circle', { r: 2 }));
  svg.append(marker);
  return { projection, marker };
}
