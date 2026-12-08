# The earliest sunset of the year

An interactive map of the earliest sunset date across the contiguous United States in 2026. Select a land location to see its modeled date and local time in a tooltip. Use the close button or select outside the map to dismiss it. With the map focused, use the arrow keys to move the marker, Enter or Space to select, and Escape to clear the selection. Shift + arrow moves the marker farther.

[Download the PNG](exports/earliest-sunset-2026.png) · [Download the SVG](exports/earliest-sunset-2026.svg)

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

`npm run build` produces a static site in `dist/`. `npm run preview` serves the production build locally. The site uses relative asset URLs for GitHub Pages project paths. The map and fonts load locally from the site. The astronomy and offline time-zone code load when the reader first interacts with the map.

## Data and methodology

```sh
npm run generate:data
npm test
```

Generation reads [US Atlas 3.0.1](https://github.com/topojson/us-atlas) and writes the land, state lines, and 13 date bands to `public/data/sunset-2026.json` as TopoJSON. It preserves the Great Lakes and includes the lower 48 states and Washington, DC. The land mask follows the generalized Census coastline, so very small islands and shoreline details can differ from a street map.

[Astronomy Engine 2.1.19](https://github.com/cosinekitty/astronomy) finds the sunset with `SearchRiseSet` at zero observer elevation. The calculation refines the same upper-limb and standard refraction crossing to reduce subsecond solver variation near date boundaries. It compares unrounded elapsed times since each date's UTC noon. This reference also covers western sunsets that occur after midnight UTC.

At each sampled longitude, bisection finds the latitude where two consecutive dates have equal sunset times. The generator samples at quarter-degree longitude intervals, interpolates between roots, and clips each band to land. The browser searches November 15 through December 26 at the selected coordinates and uses the offline time-zone database with the browser's local-time formatter. Small differences around an interpolated boundary can produce a click result from the neighboring date.

Tests check the Boston minimum, compare the winter search with a full year of local-clock sunsets across representative locations, and check points on both sides of every boundary. They also check that the lower 48 and DC are included and the Great Lakes remain open.

## Export the map

```sh
npx playwright install chromium
npm run export:png
```

The export waits for the bundled Source Serif 4 and Source Sans 3 fonts. It writes a 2,528-pixel-wide PNG and a standalone SVG with embedded fonts under `exports/`. Both include the headline, subtitle, date labels, and methodology. The command uses Playwright's Chromium by default. To use a system executable, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its path.

## Deploy to GitHub Pages

In the repository's **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**. The included workflow tests and builds pushes to `main`. It can also run manually from **Actions → GitHub Pages**. A successful deploy serves the contents of `dist/`.

## Sources

- [Evening Atlas](https://github.com/willjobs/evening-atlas) for the US Atlas data source. The underlying U.S. Census boundaries are public-domain. The US Atlas ISC notice is included with the data.
- [Sunshine Optimist](https://github.com/willjobs/sunshine-optimist) for the Astronomy Engine reference implementation.
- [tz-lookup](https://github.com/darkskyapp/tz-lookup) for offline time-zone lookup.
