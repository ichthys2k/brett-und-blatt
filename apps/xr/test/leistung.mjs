// Leistungsmessung der VR-Taverne (T0, #907) im Quest-Nachbau (IWER) des Dev-Servers:
// legt einen Raum an, betritt VR, wartet, bis die Physik geladen ist, und liest dann einige
// Sekunden lang `window.__xrLeistung` (Bildrate, Dreiecke, Zeichenaufrufe, Lichter). Die Bildrate
// hier sagt nichts über die Quest (Software-Grafik im Rechner); Dreiecke, Aufrufe und Lichter schon.
// Voraussetzungen: Spieleserver lokal (8787) und XR-Dev-Server (5175).
//   RAUCHTEST_CHROMIUM=/usr/bin/chromium node apps/xr/test/leistung.mjs [--json datei]
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const jsonAt = process.argv.indexOf('--json');
const browser = await chromium.launch({
  executablePath: process.env.RAUCHTEST_CHROMIUM || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => errors.push(String(e)));
// Neuere Chromium-Fassungen bringen ein eigenes navigator.xr ohne VR mit; dann überspringt sich der
// Quest-Nachbau („native WebXR runtime is already available“). Vor dem Laden ausblenden.
await page.addInitScript(() => {
  Object.defineProperty(navigator, 'xr', { value: undefined, writable: true, configurable: true });
});
await page.goto('http://localhost:5175/?server=http://127.0.0.1:8787');
await page.getByRole('button', { name: 'Neuen Tisch eröffnen' }).click();
await page.getByText('Lobby').waitFor();
await page.getByRole('button', { name: 'In VR betreten' }).click();
await page
  .waitForFunction(() => window.__xrPhysik?.ready && window.__xrLeistung?.presenting, null, { timeout: 30_000 })
  .catch(async (e) => {
    console.error('Zustand:', await page.evaluate(() => ({ physik: window.__xrPhysik, leistung: window.__xrLeistung })), errors);
    throw e;
  });
const samples = [];
for (let i = 0; i < 6; i += 1) {
  await page.waitForTimeout(1100);
  samples.push(await page.evaluate(() => window.__xrLeistung));
}
const physics = await page.evaluate(() => window.__xrPhysik);
await browser.close();

const max = (key) => Math.max(...samples.map((s) => s[key]));
const result = {
  gemessen: new Date().toISOString(),
  ansicht: 'Quest-Nachbau, Blick vom eigenen Platz, Lobby',
  ansichten: samples.at(-1).views,
  dreieckeJeAugeMax: max('triangles'),
  aufrufeJeAugeMax: max('calls'),
  aufrufeGesamtMax: max('totalCalls'),
  lichter: max('lights'),
  bilderJeSekunde: Math.round(samples.at(-1).fps),
  physik: physics,
  hinweise: [...new Set(samples.flatMap((s) => s.warnings).filter((w) => !w.startsWith('Bildrate')))],
  fehler: errors,
};
console.log(JSON.stringify(result, null, 2));
if (jsonAt > 0) writeFileSync(process.argv[jsonAt + 1], `${JSON.stringify(result, null, 2)}\n`);
process.exit(errors.length ? 1 : 0);
