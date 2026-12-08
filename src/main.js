import './fonts.css';
import './style.css';
import { renderMap } from './map.js';
import { decodeMapData } from './map-data.js';

const svg = document.querySelector('#sunset-map');
const locationPanel = document.querySelector('#location');

try {
  const response = await fetch(`${import.meta.env.BASE_URL}data/sunset-2026.json`);
  if (!response.ok) throw new Error(`Map data: HTTP ${response.status}`);
  const data = decodeMapData(await response.json());
  const map = renderMap(svg, data);
  let setup;

  function interact(event) {
    const pending = setup ??= import('./interaction.js').then(({ connectInteraction }) =>
      connectInteraction(svg, map, data, locationPanel),
    );
    pending.then((handle) => handle(event)).catch((error) => {
      console.error(error);
      setup = undefined;
      locationPanel.hidden = false;
      locationPanel.textContent = 'Sunset details could not be loaded. Please try again.';
    });
  }

  svg.addEventListener('click', interact);
  svg.addEventListener('keydown', (event) => {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' ', 'Escape'].includes(event.key)) return;
    event.preventDefault();
    interact(event);
  });
  svg.dataset.ready = 'true';
} catch (error) {
  console.error(error);
  document.querySelector('#map-help').textContent = 'The map could not be loaded. Please reload the page.';
}
