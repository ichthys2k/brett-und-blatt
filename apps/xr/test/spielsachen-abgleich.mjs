// Gemeinsame Spielsachen (#1121): Drei Fenster der VR-App (Browser mit WebGL, ohne Brille) im
// selben Raum. A wirft beide Würfel, B schaut zu, C kommt erst danach. Am Ende müssen alle drei
// die Würfel an derselben Stelle mit derselben Drehung sehen, und Aufräumen in B gilt auch für A.
// Voraussetzungen: Spieleserver lokal (8787) und die XR-App mit `vite preview` (4175).
//   node apps/xr/test/spielsachen-abgleich.mjs
import { chromium } from 'playwright';

const XR = 'http://localhost:4175/?server=http://127.0.0.1:8787';
const browser = await chromium.launch({ executablePath: process.env.RAUCHTEST_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const failures = [];
const open = async (name, url) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (e) => errors.push(`${name}: ${e}`));
  await page.goto(url);
  return page;
};
const sync = (page, fn) => page.evaluate(fn);
const poses = (page) => sync(page, () => Object.fromEntries([...window.__xrSpielsachenAbgleich.seen].filter(([id]) => id.startsWith('wuerfel'))));
const compare = (label, x, y) => {
  for (const id of Object.keys(x)) {
    if (!y[id]) {
      failures.push(`${label}: ${id} fehlt`);
      continue;
    }
    const mm = Math.hypot(...x[id].p.map((v, k) => v - y[id].p[k])) * 1000;
    const dot = Math.abs(x[id].q.reduce((s, v, k) => s + v * y[id].q[k], 0));
    console.log(`${label} ${id}: Abstand ${mm.toFixed(1)} mm, Drehung |q·q| ${dot.toFixed(4)}`);
    if (mm > 3 || dot < 0.999) failures.push(`${label}: ${id} weicht ab (${mm.toFixed(1)} mm, ${dot.toFixed(4)})`);
  }
};

const a = await open('A', XR);
await a.getByRole('button', { name: 'Neuen Tisch eröffnen' }).click();
await a.getByText('Lobby').waitFor();
const code = decodeURIComponent(new URL(a.url()).hash.slice(1));
const roomUrl = `${XR}#${encodeURIComponent(code)}`;
const b = await open('B', roomUrl);
await b.getByText('Lobby').waitFor({ timeout: 15000 });
for (let i = 0; i < 40; i++) {
  const peers = await sync(a, () => window.__brettXrPeers?.peers ?? {});
  if (Object.values(peers).some((v) => String(v).includes('+daten'))) break;
  await a.waitForTimeout(500);
}

// A wirft beide Würfel; warten, bis beide liegen und B nicht mehr folgt.
await sync(a, () => {
  window.__xrSpielsachen.toss('wuerfel-1');
  window.__xrSpielsachen.toss('wuerfel-2');
});
let followed = false;
const t0 = Date.now();
while (Date.now() - t0 < 30_000) {
  const following = await sync(b, () => window.__xrSpielsachenAbgleich.follow.size);
  const throwing = await sync(a, () => window.__xrSpielsachenAbgleich.owner.size);
  if (following > 0) followed = true;
  if (followed && following === 0 && throwing === 0) break;
  await b.waitForTimeout(250);
}
console.log(`Wurf bis zur Ruhe: ${Date.now() - t0} ms, B folgte: ${followed}`);
if (!followed) failures.push('B ist dem Wurf von A nicht gefolgt');
await b.waitForTimeout(800);
const atA = await poses(a);
compare('A–B', atA, await poses(b));

// Nachzügler C.
const c = await open('C', roomUrl);
await c.getByText('Lobby').waitFor({ timeout: 15000 });
for (let i = 0; i < 60 && (await sync(c, () => window.__xrSpielsachenAbgleich.seen.size)) === 0; i++) await c.waitForTimeout(500);
await c.waitForTimeout(1000);
compare('A–C', atA, await poses(c));

// Aufräumen in B gilt auch für A.
await sync(b, () => window.__xrSpielsachen.tidy());
await a.waitForTimeout(1500);
const home = await sync(a, () => window.__xrSpielsachenAbgleich.rest.size);
if (home !== 0) failures.push('Aufräumen in B kam bei A nicht an');
else console.log('Aufräumen in B kam bei A an');

await browser.close();
if (errors.length) failures.push(...errors);
if (failures.length) {
  console.error(`✗ ${failures.join('\n✗ ')}`);
  process.exit(1);
}
console.log('✓ Spielsachen gleich auf allen Geräten');
