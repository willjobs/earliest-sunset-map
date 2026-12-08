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

function showDetails(panel, status, data, coordinates) {
  const [longitude, latitude] = coordinates;
  if (!geoContains(data.land, coordinates)) {
    status.textContent = 'Choose a land location in the contiguous United States.';
    panel.replaceChildren();
    appendText(panel, 'p', status.textContent, 'message');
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
  const name = state?.properties.name ?? coordinateText;
  const date = longDate.format(dateForDay(minimum.day));
  const time = clock.format(minimum.timestamp);
  panel.replaceChildren();
  appendText(panel, 'h2', name);
  appendText(panel, 'p', date, 'primary');
  appendText(panel, 'p', `Earliest sunset · ${time}`);
  if (state) appendText(panel, 'p', coordinateText, 'context');
  const times = appendText(panel, 'p', '', 'context observations');
  for (const sunset of [minimum.previous, minimum, minimum.next]) {
    appendText(times, 'span', `${shortDate.format(dateForDay(sunset.day))} · ${preciseClock.format(sunset.timestamp)}`);
  }
  status.textContent = `${name}. Earliest sunset on ${date} at ${time}.`;
  return true;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(value, max));
}

export function connectInteraction(svg, { projection, marker }, data, panel, status) {
  const stage = svg.parentElement;
  const graphic = panel.parentElement;
  const content = panel.querySelector('.location-details');
  const viewport = window.visualViewport;
  let position;

  function placeTooltip() {
    const matrix = svg.getScreenCTM();
    if (panel.hidden || !position || !matrix) return;
    const anchor = new DOMPoint(...position).matrixTransform(matrix);
    const { x, y } = anchor;
    const page = graphic.getBoundingClientRect();
    const styles = getComputedStyle(graphic);
    const { width, height } = panel.getBoundingClientRect();
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportHeight = viewport?.height ?? document.documentElement.clientHeight;
    const limits = {
      left: page.left + parseFloat(styles.paddingLeft),
      right: page.right - parseFloat(styles.paddingRight) - width,
      top: viewportTop + parseFloat(styles.paddingTop),
      bottom: viewportTop + viewportHeight - parseFloat(styles.paddingBottom) - height,
    };
    const gap = 12;
    const centerX = clamp(x - width / 2, limits.left, limits.right);
    const centerY = clamp(y - height / 2, limits.top, limits.bottom);
    const sides = [
      [x + gap, centerY], [x - width - gap, centerY],
    ];
    const vertical = [[centerX, y + gap], [centerX, y - height - gap]];
    const candidates = page.width <= 500
      ? [...vertical, ...sides]
      : [...sides, ...vertical];
    const [left, top] = candidates.find(([left, top]) =>
      left >= limits.left && left <= limits.right && top >= limits.top && top <= limits.bottom,
    ) ?? candidates[0];
    panel.style.left = `${clamp(left, limits.left, limits.right)}px`;
    panel.style.top = `${clamp(top, limits.top, limits.bottom)}px`;
  }

  function drawMarker(point) {
    marker.setAttribute('transform', `translate(${point})`);
    marker.setAttribute('visibility', 'visible');
  }

  function select(point) {
    position = point;
    const onLand = showDetails(content, status, data, projection.invert(point));
    panel.hidden = false;
    panel.scrollTop = 0;
    if (onLand) drawMarker(point);
    else marker.setAttribute('visibility', 'hidden');
    placeTooltip();
  }

  function dismiss() {
    position = undefined;
    panel.hidden = true;
    status.textContent = '';
    marker.setAttribute('visibility', 'hidden');
  }

  const observer = new ResizeObserver(placeTooltip);
  observer.observe(stage);
  observer.observe(panel);
  window.addEventListener('resize', placeTooltip);
  viewport?.addEventListener('resize', placeTooltip);
  viewport?.addEventListener('scroll', placeTooltip);
  panel.querySelector('.location-close').addEventListener('click', () => {
    dismiss();
    svg.focus({ preventScroll: true });
  });
  document.addEventListener('click', (event) => {
    if (!panel.hidden && !svg.contains(event.target) && !panel.contains(event.target)) dismiss();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.defaultPrevented && !panel.hidden) {
      const restoreFocus = panel.contains(document.activeElement);
      dismiss();
      if (restoreFocus) svg.focus({ preventScroll: true });
    }
  });

  return (event) => {
    if (event.type === 'click') {
      const matrix = svg.getScreenCTM();
      if (!matrix) return;
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      if (point.x < 0 || point.x > MAP_WIDTH || point.y < 0 || point.y > MAP_HEIGHT) {
        dismiss();
        return;
      }
      select([point.x, point.y]);
    } else if (event.key === 'Escape') {
      dismiss();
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
      status.textContent = '';
    }
  };
}
