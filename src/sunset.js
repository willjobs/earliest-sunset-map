import { Body, Equator, Horizon, KM_PER_AU, Observer, RAD2DEG, Search, SearchRiseSet } from 'astronomy-engine';

export const YEAR = 2026;
export const DAY_MS = 86_400_000;
export const FIRST_DAY = Date.UTC(YEAR, 10, 29);
export const LAST_BAND = 12;
const J2000_NOON = Date.UTC(2000, 0, 1, 12);
const SUN_RADIUS_AU = 695_700 / KM_PER_AU;
const HORIZON_REFRACTION = 34 / 60;
const ONE_SECOND = 1 / 86_400;

export function dateForDay(day) {
  return new Date(FIRST_DAY + day * DAY_MS);
}

// UTC noon through the following UTC noon covers the entire evening in the
// contiguous US, even where the sunset falls on the next UTC calendar date.
export function sunsetAt(observer, day) {
  const noon = FIRST_DAY + (day + 0.5) * DAY_MS;
  const estimate = SearchRiseSet(Body.Sun, observer, -1, new Date(noon), 1);
  if (!estimate) throw new Error('Sunset is outside the search window.');

  // SearchRiseSet uses a 0.1 s tolerance. Refine its root with the same
  // sea-level upper-limb equation so solver jitter does not distort contours.
  const refined = Search((time) => {
    const sun = Equator(Body.Sun, time, observer, true, true);
    const horizon = Horizon(time, observer, sun.ra, sun.dec);
    const upperLimb = horizon.altitude + RAD2DEG * Math.asin(SUN_RADIUS_AU / sun.dist);
    return -upperLimb - HORIZON_REFRACTION;
  }, estimate.AddDays(-ONE_SECOND), estimate.AddDays(ONE_SECOND), { dt_tolerance_seconds: 0.0002 });
  if (!refined) throw new Error('Could not refine the modeled sunset.');
  const time = refined.ut + (J2000_NOON - noon) / DAY_MS;
  return { day, time, timestamp: noon + time * DAY_MS };
}

export function sunsetObserver(latitude, longitude) {
  return new Observer(latitude, longitude, 0);
}

export function earliestSunset(latitude, longitude, { firstDay = -14, lastDay = 27, candidateDay = firstDay } = {}) {
  const observer = sunsetObserver(latitude, longitude);
  let minimum = sunsetAt(observer, candidateDay);
  for (let day = firstDay; day <= lastDay; day++) {
    if (day === candidateDay) continue;
    const candidate = sunsetAt(observer, day);
    if (candidate.time < minimum.time || (candidate.time === minimum.time && day < minimum.day)) {
      minimum = candidate;
    }
  }
  return {
    ...minimum,
    previous: sunsetAt(observer, minimum.day - 1),
    next: sunsetAt(observer, minimum.day + 1),
  };
}
