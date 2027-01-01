#!/usr/bin/env node
// Vergleichsmessung zweier Stände der Fabrik (#2577, docs/plaene/fabrik/oberflaeche.md, P6): Zeichenaufrufe, Dreiecke und Bildzeit der
// vollen Fabrik `#/fabrik-gelaende?fabrik=gross` (348 Häuser auf einem Bauplatz), abwechselnd am einen und am anderen Server gemessen.
// Braucht je Stand einen Build und einen Server:
//   corepack pnpm --filter @brett-und-blatt/web exec vite build --outDir /tmp/vorher   (ebenso /tmp/nachher)
//   python3 -m http.server 5241 -d /tmp/vorher   (ebenso 5242; zwei `vite preview` zugleich lässt Vite nicht zu)
//   node scripts/fabrik-lampen-messung.mjs --vorher http://localhost:5241 --nachher http://localhost:5242
//     [--groesse 815x312] [--runden 6] [--fenster 10] [--bilder <Ordner>]
// Ohne Grafikkarte zeichnet SwiftShader: Die Bildzeiten taugen nur zum Vergleich, nicht als Werte eines Geräts.
// Browser wie beim Rauchtest über RAUCHTEST_CHROMIUM.
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values } = parseArgs({
  options: {
    vorher: { type: 'string', default: 'http://localhost:5241' }, nachher: { type: 'string', default: 'http://localhost:5242' },
    groesse: { type: 'string', default: '815x312' }, runden: { type: 'string', default: '6' }, fenster: { type: 'string', default: '10' }, bilder: { type: 'string' },
  },
});
const [width, height] = values.groesse.split('x').map(Number);
const SERVERS = { vorher: values.vorher, nachher: values.nachher };
/** Ziel in Feldern des Hangs, Abstand, Neigung und Drehung: wie beim Öffnen und so weit weg, wie es geht. */
const VIEWS = { Bauansicht: [52, 50, 46, 36, -28], weit: [60, 60, 170, 55, -28] };
if (values.bilder) await mkdir(resolve(values.bilder), { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.RAUCHTEST_CHROMIUM || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
});

async function sample(name, view, round) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1000 });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(180_000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && /shader|webgl/i.test(message.text()) && errors.push(message.text()));
    await page.goto(`${SERVERS[name]}/#/fabrik-gelaende?fabrik=gross&technik=1`);
    await page.locator('[data-testid="hill-technik"][data-werte]').waitFor();
    await page.evaluate((at) => window.__hillLook(...at), VIEWS[view]);
    await page.waitForTimeout(4000);
    const found = await page.evaluate((ms) => new Promise((done) => {
      const sign = document.querySelector('[data-testid="hill-technik"]');
      let [frames, calls, triangles, houses] = [0, 0, 0, 0];
      const start = performance.now();
      const step = () => {
        const now = performance.now();
        frames++;
        const shown = JSON.parse(sign.dataset.werte);
        calls = Math.max(calls, shown.drawCalls);
        triangles = Math.max(triangles, shown.triangles);
        houses = shown.houses;
        if (now - start < ms) return void requestAnimationFrame(step);
        // Nur das Mittel zählt: Ohne Grafikkarte kommen die Bilder schubweise.
        done({ mean: (now - start) / frames, calls, triangles, houses });
      };
      requestAnimationFrame(step);
    }), Number(values.fenster) * 1000);
    if (values.bilder && round === 0) await page.screenshot({ path: join(resolve(values.bilder), `${values.groesse}-${view}-${name}.png`) });
    if (errors.length > 0) throw new Error(errors.join('; '));
    return found;
  } finally {
    await context.close();
  }
}

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  return (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
};

try {
  console.log(`${values.groesse}, ${values.runden} Runden zu ${values.fenster} s, Median der Runden\n`);
  console.log('| Ansicht | Stand | Häuser | Aufrufe | Dreiecke | Bildzeit |\n|---|---|---|---|---|---|');
  for (const view of Object.keys(VIEWS)) {
    const found = { vorher: [], nachher: [] };
    for (let round = 0; round < Number(values.runden); round++) {
      // Reihenfolge je Runde drehen, damit Schwankungen der Maschine nicht immer denselben Stand treffen.
      for (const name of round % 2 ? ['nachher', 'vorher'] : ['vorher', 'nachher']) found[name].push(await sample(name, view, round));
    }
    const of = (name, key) => median(found[name].map((s) => s[key]));
    for (const name of ['vorher', 'nachher']) {
      console.log(`| ${view} | ${name} | ${of(name, 'houses')} | ${Math.max(...found[name].map((s) => s.calls))} | ${Math.max(...found[name].map((s) => s.triangles))} | ${of(name, 'mean').toFixed(2)} ms |`);
    }
    console.log(`| ${view} | Änderung | | | | ${((of('nachher', 'mean') / of('vorher', 'mean') - 1) * 100).toFixed(1)} % |`);
    console.log(`  einzelne Runden in ms: vorher ${found.vorher.map((s) => s.mean.toFixed(1)).join(' ')}, nachher ${found.nachher.map((s) => s.mean.toFixed(1)).join(' ')}`);
  }
} finally {
  await browser.close();
}
