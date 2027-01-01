#!/usr/bin/env node
// Messprobe zum Bauen aus der Figurensicht (#2577, docs/plaene/fabrik/figurensicht.md, Paket 5). Drei Teile:
//   layout  Bildschirmfotos und Überlappungen der Bedienelemente in 1280 × 800, 844 × 390 und 815 × 312
//   fps     Bilder je Sekunde, Zeichenaufrufe und Dreiecke ohne Bauen und beim Bauen, abwechselnd gemessen (`?bench=1`)
//   aufrufe wie oft je Sekunde gezielt und die Bau-Oberfläche neu gezeichnet wird (braucht einen Build ohne Verkleinern)
// Braucht einen laufenden Server, für belastbare Zahlen einen Build:
//   corepack pnpm --filter @brett-und-blatt/web exec vite build --minify false --outDir /tmp/bau
//   corepack pnpm --filter @brett-und-blatt/web exec vite preview --port 5236 --outDir /tmp/bau
//   node scripts/fabrik-figur-messung.mjs layout|fps|aufrufe [--server http://localhost:5236] [--bilder <Ordner>]
//     [--groesse 815x312] [--ohne leer] [--drossel 4] [--runden 3] [--fenster 20]
// Ohne Grafikkarte zeichnet SwiftShader: Die Bildraten taugen nur zum Vergleich, nicht als Werte eines Geräts.
// Browser wie beim Rauchtest über RAUCHTEST_CHROMIUM.
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    server: { type: 'string', default: 'http://localhost:5236' }, bilder: { type: 'string' }, groesse: { type: 'string', default: '815x312' },
    ohne: { type: 'string' }, drossel: { type: 'string', default: '1' }, runden: { type: 'string', default: '3' }, fenster: { type: 'string', default: '20' },
  },
});
const part = positionals[0] ?? 'layout';
const sizeOf = (text) => {
  const [width, height] = text.split('x').map(Number);
  return { width, height };
};

const browser = await chromium.launch({
  executablePath: process.env.RAUCHTEST_CHROMIUM || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

async function open({ width, height }, query) {
  const touch = width < 1000;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  // Beim Laden mit SwiftShader läuft das Fensterschloss der Fabrik sonst in seine 2-Sekunden-Grenze („in einem anderen Fenster offen“).
  await context.addInitScript(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) => timeout(ms === 2000 ? 120_000 : ms);
  });
  const page = await context.newPage();
  page.setDefaultTimeout(180_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${values.server}/#/welt/mutschelbach?aufbau=1&anlieferung=1&auftrag=1&bahn=1${query}`);
  await page.getByRole('button', { name: /^Bauen/ }).waitFor();
  // Man beginnt an der Grabstelle; dort bringt „Bauen“ zuerst zur Fabrik.
  await page.getByRole('button', { name: /^Bauen/ }).evaluate((element) => element.click());
  await page.waitForTimeout(8000);
  return { context, page, errors };
}

const click = (page, selector) => page.locator(selector).first().evaluate((element) => element.click());

/** `ohne`: nicht bauen. Sonst das Werkzeug, mit dem gebaut wird. */
async function enter(page, state) {
  const building = (await page.locator('.fab-figur').count()) > 0;
  if (state === 'ohne') {
    if (building) await click(page, '.fab-figur [data-haupt]');
    return;
  }
  if (!building) await page.getByRole('button', { name: /^Bauen/ }).evaluate((element) => element.click());
  await page.locator('.fab-figur').waitFor();
  const tool = state === 'ansehen' ? 'schauen' : state === 'katalog' ? 'haus' : state;
  // `gewaehlt` folgt auf `katalog`: ein Haus nehmen, dann bleibt statt des Katalogs das Kärtchen.
  if (state === 'gewaehlt') await click(page, '.fab-figur .hfa-kachel');
  else await click(page, `.fab-figur [data-knopf="${tool}"]`);
}

async function layout() {
  const shots = values.bilder ? resolve(values.bilder) : await mkdtemp(join(tmpdir(), 'fabrik-figur-'));
  await mkdir(shots, { recursive: true });
  for (const size of ['1280x800', '844x390', '815x312']) {
    const { context, page, errors } = await open(sizeOf(size), '');
    for (const state of ['ohne', 'ansehen', 'katalog', 'gewaehlt', 'bahn']) {
      await enter(page, state);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: join(shots, `${size}-${state}.png`) });
      console.log(`\n## ${size} ${state}`);
      console.log(await page.evaluate(measureLayout));
    }
    if (errors.length > 0) console.log(`Fehler: ${errors.join('; ')}`);
    await context.close();
  }
  console.log(`\nBildschirmfotos: ${shots}`);
}

/** Läuft in der Seite: Was überlappt sich, was liegt über der Bildmitte? */
function measureLayout() {
  // `getAttribute` statt `className`: Bei SVG-Elementen ist das ein SVGAnimatedString.
  const name = (element) => (element.dataset.knopf || element.getAttribute('aria-label') || element.innerText || element.getAttribute('class') || element.tagName)
    .trim().replaceAll(/\s+/g, ' ').slice(0, 40);
  const inBuild = (element) => element.closest('.fab-figur') !== null;
  const boxes = [...document.querySelectorAll('button, [role="button"], [class*="stick" i], [class*="minimap" i], .hfa-mats, .hfa-karte, .hfa-liste, .ezw-schild, .fab-tasten')]
    .map((element) => ({ element, box: element.getBoundingClientRect() }))
    .filter(({ element, box }) => box.width > 8 && box.height > 8 && box.right > 0 && box.bottom > 0 && box.left < innerWidth && box.top < innerHeight && getComputedStyle(element).visibility !== 'hidden');
  const lines = [];
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      if (inBuild(a.element) === inBuild(b.element) || a.element.contains(b.element) || b.element.contains(a.element)) continue;
      const w = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
      const h = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
      if (w <= 2 || h <= 2) continue;
      const [build, world] = inBuild(a.element) ? [a, b] : [b, a];
      const top = document.elementFromPoint(Math.max(a.box.left, b.box.left) + w / 2, Math.max(a.box.top, b.box.top) + h / 2);
      const above = build.element.contains(top) ? 'Bauen oben' : world.element.contains(top) ? 'Welt oben' : 'anderes oben';
      lines.push(`Überlappung ${Math.round(w)}×${Math.round(h)}: „${name(build.element)}“ über/unter „${name(world.element)}“ (${above})`);
    }
  }
  const cross = document.querySelector('.fab-kreuz')?.getBoundingClientRect();
  const points = [['Bildmitte', innerWidth / 2, innerHeight / 2], ...(cross ? [['Fadenkreuz', cross.x + cross.width / 2, cross.y + cross.height / 2]] : [])];
  for (const [label, x, y] of points) {
    const hit = document.elementFromPoint(x, y);
    lines.push(`${label} (${Math.round(x)}, ${Math.round(y)}): ${hit?.tagName === 'CANVAS' || hit?.classList.contains('fab-kreuz') || hit?.classList.contains('w3d-touch-swipe') ? 'frei' : `verdeckt von ${hit ? name(hit) : 'nichts'}`}`);
  }
  // Anteil des mittleren Drittels (Breite und Höhe), den Bedienelemente oder Schilder belegen.
  let all = 0;
  let hidden = 0;
  for (let y = innerHeight / 3; y < (innerHeight * 2) / 3; y += 8) {
    for (let x = innerWidth / 3; x < (innerWidth * 2) / 3; x += 8) {
      all++;
      if (boxes.some(({ box }) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom)) hidden++;
    }
  }
  lines.push(`Mittleres Neuntel belegt: ${Math.round((100 * hidden) / all)} %`);
  return lines.join('\n');
}

const STATES = ['ohne', 'ansehen', 'haus', 'bahn'];
const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  return (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
};

async function fps() {
  const { page, errors } = await open(sizeOf(values.groesse), `&bench=1${values.ohne ? `&ohne=${values.ohne}` : ''}`);
  const session = await page.context().newCDPSession(page);
  const found = Object.fromEntries(STATES.map((state) => [state, []]));
  const seconds = Number(values.fenster);
  for (let round = 0; round < Number(values.runden); round++) {
    // Reihenfolge je Runde drehen, damit langsame Schwankungen der Maschine nicht immer denselben Zustand treffen.
    for (let n = 0; n < STATES.length; n++) {
      const state = STATES[(n + round) % STATES.length];
      await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await enter(page, state);
      await session.send('Emulation.setCPUThrottlingRate', { rate: Number(values.drossel) });
      await page.waitForTimeout(4000);
      const sample = await page.evaluate((ms) => new Promise((done) => {
        const start = performance.now();
        const frames = window.__bubBench.frames;
        let [calls, triangles, count] = [0, 0, 0];
        const step = () => {
          calls += window.__bubBench.calls;
          triangles += window.__bubBench.triangles;
          count++;
          const time = performance.now() - start;
          if (time < ms) requestAnimationFrame(step);
          else done({ fps: ((window.__bubBench.frames - frames) * 1000) / time, calls: calls / count, triangles: triangles / count });
        };
        requestAnimationFrame(step);
      }), seconds * 1000);
      found[state].push(sample);
      console.log(`Runde ${round + 1} ${state}: ${sample.fps.toFixed(2)} Bilder/s, ${Math.round(sample.calls)} Aufrufe, ${Math.round(sample.triangles)} Dreiecke`);
    }
  }
  console.log(`\n${values.groesse}, ohne=${values.ohne ?? '–'}, CPU ${values.drossel}-fach gedrosselt, ${values.runden} Runden zu ${seconds} s (Median)`);
  console.log('| Zustand | Bilder/s | zu „ohne“ | Aufrufe | Dreiecke |\n|---|---|---|---|---|');
  const base = median(found.ohne.map((s) => s.fps));
  for (const state of STATES) {
    const rate = median(found[state].map((s) => s.fps));
    console.log(`| ${state} | ${rate.toFixed(2)} | ${((rate / base - 1) * 100).toFixed(1)} % | ${Math.round(median(found[state].map((s) => s.calls)))} | ${Math.round(median(found[state].map((s) => s.triangles)))} |`);
  }
  if (errors.length > 0) console.log(`Fehler: ${errors.join('; ')}`);
}

const COUNTED = ['aimAt', 'hitGround', 'useHillBuild', 'WorldBuild', 'FactoryInWorld', 'HousePicker', 'ziele', 'planBelt'];

async function calls() {
  const { page, errors } = await open(sizeOf(values.groesse), '&bench=1&ohne=leer');
  const session = await page.context().newCDPSession(page);
  await session.send('Profiler.enable');
  await session.send('Profiler.startPreciseCoverage', { callCount: true, detailed: false });
  for (const state of STATES) {
    await enter(page, state);
    await page.waitForTimeout(3000);
    await session.send('Profiler.takePreciseCoverage');
    const start = Date.now();
    const frames = await page.evaluate(() => window.__bubBench.frames);
    await page.waitForTimeout(Number(values.fenster) * 1000);
    const { result } = await session.send('Profiler.takePreciseCoverage');
    const time = (Date.now() - start) / 1000;
    const rate = ((await page.evaluate(() => window.__bubBench.frames)) - frames) / time;
    const counts = Object.fromEntries(COUNTED.map((name) => [name, 0]));
    for (const script of result) for (const fn of script.functions) if (fn.functionName in counts) counts[fn.functionName] += fn.ranges[0].count;
    console.log(`${state} (${rate.toFixed(1)} Bilder/s): ${COUNTED.map((name) => `${name} ${(counts[name] / time).toFixed(1)}/s`).join(', ')}`);
  }
  if (errors.length > 0) console.log(`Fehler: ${errors.join('; ')}`);
}

try {
  await { layout, fps, aufrufe: calls }[part]();
} finally {
  await browser.close();
}
