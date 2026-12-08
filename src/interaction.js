import { geoContains } from 'd3-geo';
import zoneAt from 'tz-lookup';
import { MAP_WIDTH, MAP_HEIGHT } from './map.js';
import { dateForDay, earliestSunset } from './sunset.js';

const longDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const keyboardStart = [-98.58, 39.83];
const directions = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
};

function appendText(parent, tag, value, className) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  parent.append(node);
  return node;
}

function showDetails(panel, data, coordinates) {
  const [longitude, latitude] = coordinates;
  if (!geoContains(data.land, coordinates)) {
    panel.textContent = 'Choose a land location in the contiguous United States.';
    return false;
  }

  const band = data.bands.find((region) => geoContains(region, coordinates));
  // The plotted band gives the first candidate. The full search rechecks
  // the result at the exact coordinates, including across interpolated edges.
  const minimum = earliestSunset(latitude, longitude, { candidateDay: band?.properties.day });
  const state = data.states.features.find((region) => geoContains(region, coordinates));
  const zone = zoneAt(latitude, longitude);
  const clock = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  });
  const preciseClock = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hour: 'numeric', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3,
  });
  const coordinateText = `${Math.abs(latitude).toFixed(2)}° N, ${Math.abs(longitude).toFixed(2)}° W`;
  panel.replaceChildren();
  appendText(panel, 'h2', state?.properties.name ?? coordinateText);
  appendText(panel, 'p', `Earliest sunset · ${longDate.format(dateForDay(minimum.day))} at ${clock.format(minimum.timestamp)}`);
  if (state) appendText(panel, 'p', coordinateText, 'context');
  const times = appendText(panel, 'p', '', 'context observations');
  for (const sunset of [minimum.previous, minimum, minimum.next]) {
    appendText(times, 'span', `${shortDate.format(dateForDay(sunset.day))} · ${preciseClock.format(sunset.timestamp)}`);
  }
  return true;
}

export function connectInteraction(svg, { projection, marker }, data, panel) {
  let position;

  function drawMarker(point) {
    marker.setAttribute('transform', `translate(${point})`);
    marker.setAttribute('visibility', 'visible');
  }

  function select(point) {
    position = point;
    panel.hidden = false;
    if (showDetails(panel, data, projection.invert(point))) drawMarker(point);
    else marker.setAttribute('visibility', 'hidden');
  }

  return (event) => {
    if (event.type === 'click') {
      const matrix = svg.getScreenCTM();
      if (!matrix) return;
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      select([point.x, point.y]);
    } else if (event.key === 'Escape') {
      position = undefined;
      panel.hidden = true;
      marker.setAttribute('visibility', 'hidden');
    } else if (event.key === 'Enter' || event.key === ' ') {
      select(position ?? projection(keyboardStart));
    } else {
      const [dx, dy] = directions[event.key];
      const [x, y] = position ?? projection(keyboardStart);
      const step = event.shiftKey ? 30 : 8;
      position = [
        Math.min(MAP_WIDTH, Math.max(0, x + dx * step)),
        Math.min(MAP_HEIGHT, Math.max(0, y + dy * step)),
      ];
      drawMarker(position);
      panel.hidden = true;
    }
  };
}
