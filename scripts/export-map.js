import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const exportFolder = new URL('../exports/', import.meta.url);
const basename = 'earliest-sunset-2026';
const templateCss = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
const fontLicenses = await readFile(new URL('../public/fonts/LICENSE.txt', import.meta.url), 'utf8');
const fonts = await Promise.all([
  ['source-serif-4', 'Source Serif 4 Variable', '200 900'],
  ['source-sans-3', 'Source Sans 3 Variable', '200 900'],
].map(async ([id, family, weights]) => {
  const font = await readFile(require.resolve(`@fontsource-variable/${id}/files/${id}-latin-wght-normal.woff2`));
  return `@font-face{font-family:"${family}";font-weight:${weights};src:url(data:font/woff2;base64,${font.toString('base64')}) format("woff2")}`;
}));

const systemChromium = '/usr/bin/chromium';
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  ?? (!existsSync(chromium.executablePath()) && existsSync(systemChromium) ? systemChromium : undefined);

const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ executablePath });
  const page = await browser.newPage({ viewport: { width: 1264, height: 1100 }, deviceScaleFactor: 2 });
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator('#sunset-map[data-ready]').waitFor();
  await page.evaluate(async () => {
    document.documentElement.classList.add('exporting');
    await document.fonts.ready;
  });
  await mkdir(exportFolder, { recursive: true });
  await page.locator('#graphic').screenshot({
    path: fileURLToPath(new URL(`${basename}.png`, exportFolder)),
    animations: 'disabled',
  });

  const svg = await page.evaluate(({ styles, fonts, fontLicenses }) => {
    const ns = 'http://www.w3.org/2000/svg';
    function element(tag, attributes = {}, content) {
      const node = document.createElementNS(ns, tag);
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      if (content !== undefined) node.textContent = content;
      return node;
    }

    const bounds = document.querySelector('#graphic').getBoundingClientRect();
    const root = element('svg', {
      width: bounds.width,
      height: bounds.height,
      viewBox: `0 0 ${bounds.width} ${bounds.height}`,
      role: 'img',
      'aria-labelledby': 'export-title export-desc',
    });
    const stylesheet = new CSSStyleSheet();
    stylesheet.replaceSync(styles);
    const staticStyles = [...stylesheet.cssRules].filter((rule) => rule instanceof CSSStyleRule)
      .map((rule) => rule.cssText).join('\n');
    root.append(
      element('title', { id: 'export-title' }, document.querySelector('#headline').textContent),
      element('desc', { id: 'export-desc' }, document.querySelector('.subtitle').textContent),
      element('metadata', {}, fontLicenses),
      element('style', {}, staticStyles + '\n' + fonts.join('\n')),
      element('rect', { width: '100%', height: '100%', fill: '#fff' }),
    );

    for (const selector of ['.graphic-header', '#methodology']) {
      const node = document.querySelector(selector);
      const area = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      root.append(element('line', {
        x1: area.x - bounds.x, x2: area.right - bounds.x,
        y1: area.y - bounds.y + .5, y2: area.y - bounds.y + .5,
        stroke: style.borderTopColor,
      }));
    }

    for (const selector of ['#headline', '.subtitle', '#methodology']) {
      const node = document.querySelector(selector);
      const area = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      // A zero-height inline box places its top exactly on the HTML baseline.
      const baseline = document.createElement('span');
      baseline.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
      node.append(baseline);
      root.append(element('text', {
        x: area.x - bounds.x, y: baseline.getBoundingClientRect().top - bounds.y,
        'font-family': style.fontFamily, 'font-size': style.fontSize,
        'font-weight': style.fontWeight, 'letter-spacing': style.letterSpacing, fill: style.color,
      }, node.textContent));
      baseline.remove();
    }

    const map = document.querySelector('#sunset-map');
    const area = map.getBoundingClientRect();
    const copy = map.cloneNode(true);
    copy.removeAttribute('id');
    copy.removeAttribute('tabindex');
    copy.removeAttribute('aria-describedby');
    copy.removeAttribute('aria-controls');
    copy.setAttribute('x', area.x - bounds.x);
    copy.setAttribute('y', area.y - bounds.y);
    copy.setAttribute('width', area.width);
    copy.setAttribute('height', area.height);
    copy.querySelector('.mobile-labels').remove();
    copy.querySelector('.marker').remove();
    root.append(copy);
    return new XMLSerializer().serializeToString(root);
  }, { styles: templateCss, fonts, fontLicenses });
  await writeFile(new URL(`${basename}.svg`, exportFolder), svg + '\n');
  console.log(`Exported exports/${basename}.png and .svg.`);
} finally {
  await browser?.close();
  await server.close();
}
