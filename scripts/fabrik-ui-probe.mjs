#!/usr/bin/env node
// Messprobe für die Bau-Oberfläche der Fabrik (#2577, docs/plaene/fabrik/oberflaeche.md, P0): Wie viel vom Bildschirm verdecken die
// Bedienelemente auf `#/fabrik-gelaende`, beim Ansehen und mit dem Werkzeug „Haus“? Verdeckt ist jeder Rasterpunkt (alle 12 px), an
// dem `elementFromPoint` weder die Zeichenfläche noch `.hill-flaeche` findet. Braucht den laufenden Dev-Server.
//   node scripts/fabrik-ui-probe.mjs [--bilder <Ordner>] [--server http://localhost:5173]
// Ohne `--bilder` landen die Bildschirmfotos in einem neuen Ordner unter dem temporären Verzeichnis.
// Browser wie beim Rauchtest über RAUCHTEST_CHROMIUM.
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values } = parseArgs({ options: { bilder: { type: 'string' }, server: { type: 'string', default: 'http://localhost:5173' } } });
const shots = values.bilder ? resolve(values.bilder) : await mkdtemp(join(tmpdir(), 'fabrik-ui-'));
await mkdir(shots, { recursive: true });

const VIEWS = [
  { name: 'Tablet quer', width: 1180, height: 820 },
  { name: 'Tablet hoch', width: 820, height: 1180 },
  { name: 'Handy quer', width: 815, height: 312 },
  { name: 'Handy hoch', width: 390, height: 844 },
];
const STEP = 12;

const covered = (page) =>
  page.evaluate((step) => {
    let all = 0;
    let hidden = 0;
    for (let y = step / 2; y < window.innerHeight; y += step) {
      for (let x = step / 2; x < window.innerWidth; x += step) {
        all++;
        if (!document.elementFromPoint(x, y)?.matches('canvas, .hill-flaeche')) hidden++;
      }
    }
    return (100 * hidden) / all;
  }, STEP);

async function measure({ name, width, height }) {
  const browser = await chromium.launch({ executablePath: process.env.RAUCHTEST_CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: true })).newPage();
    page.setDefaultTimeout(60_000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${values.server}/#/fabrik-gelaende`);
    await page.locator('.ezw[data-hill="laeuft"] canvas').waitFor();
    const house = page.locator('[data-knopf="haus"]');
    await house.waitFor();
    const file = (state) => join(shots, `${width}x${height}-${state}.png`);
    const take = async (state) => {
      await page.waitForTimeout(1500);
      const share = await covered(page);
      await page.screenshot({ path: file(state) });
      return share;
    };
    const look = await take('ansehen');
    await house.click();
    await page.locator('.hfa-liste').waitFor();
    const build = await take('haus');
    if (errors.length > 0) throw new Error(errors.join('; '));
    return { name, size: `${width} × ${height}`, look, build };
  } finally {
    await browser.close();
  }
}

let failed = false;
console.log('| Größe | Ansehen | Werkzeug „Haus“ |\n|---|---|---|');
for (const view of VIEWS) {
  try {
    const { name, size, look, build } = await measure(view);
    console.log(`| ${size} (${name}) | ${Math.round(look)} % | ${Math.round(build)} % |`);
  } catch (error) {
    failed = true;
    console.log(`✗ ${view.name}: ${String(error.message).split('\n')[0]}`);
  }
}
console.log(`Bildschirmfotos: ${shots}`);
process.exit(failed ? 1 : 0);
