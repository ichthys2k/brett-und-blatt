// Bildschirmfotos aller 3D-Welten und der Party-Ansicht in vier Größen (HUD-Vorhaben #1964, G0 #1965):
// Handy hoch 390 × 844 und quer 844 × 390 (Finger), Desktop 1280 × 800 und 1920 × 1080 (Maus). Dient dem
// Vorher-Nachher-Vergleich beim Umbau des HUD und meldet Überdeckungen der Party-Pille mit Sticks, Daumenknöpfen
// und Leiste.
//
//   VITE_GAME_SERVER=http://127.0.0.1:8787 corepack pnpm --filter @brett-und-blatt/web build
//   corepack pnpm --filter @brett-und-blatt/server dev            # optional: Party und Online-Knöpfe
//   node scripts/hud-fotos.mjs --ziel <Ordner> [--party] [ziel …]
//
// Ziele: kloetzchenland gipfelhuepfer brezelbach-3d sammelfieber dorf farbenland schneeball-arena rumpelpfad bewegungslabor spielwiese party
// `--party` gründet vor den Fotos eine Party (braucht den lokalen Spieleserver), damit Pille bzw. Leuteband sie zeigen.
// `--menue` fotografiert zusätzlich das geöffnete Weltmenü (nach G1).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url);
const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return null;
  args.splice(i, 1);
  return true;
};
const option = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return null;
  const value = args[i + 1];
  args.splice(i, 2);
  return value;
};
const ziel = option('--ziel') ?? 'hud-fotos';
const mitParty = flag('--party');
const mitMenue = flag('--menue');

const TARGETS = {
  kloetzchenland: '#/welt/kloetzchenland',
  gipfelhuepfer: '#/welt/gipfelhuepfer',
  'brezelbach-3d': '#/welt/brezelbach-3d',
  sammelfieber: '#/welt/sammelfieber',
  dorf: '#/welt/dorf',
  farbenland: '#/welt/farbenland',
  'schneeball-arena': '#/welt/schneeball-arena',
  rumpelpfad: '#/rumpelpfad',
  bewegungslabor: '#/bewegungslabor',
  spielwiese: '#/spielwiese',
  party: '#/party',
};
const SIZES = [
  { id: '390x844', width: 390, height: 844, touch: true },
  { id: '844x390', width: 844, height: 390, touch: true },
  { id: '1280x800', width: 1280, height: 800, touch: false },
  { id: '1920x1080', width: 1920, height: 1080, touch: false },
];
const chosen = args.length > 0 ? args : Object.keys(TARGETS);
for (const id of chosen) if (!TARGETS[id]) throw new Error(`Unbekanntes Ziel ${id}`);

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => (addr && typeof addr !== 'string' ? resolve(addr.port) : reject(new Error('kein Port'))));
    });
    srv.on('error', reject);
  });
}

if (!existsSync(new URL('apps/web/dist/index.html', root))) throw new Error('apps/web/dist fehlt – vorher bauen.');
// 4173 ist beim lokalen Spieleserver als Herkunft erlaubt; sonst ein freier Port (dann ohne Party).
const port = Number(process.env.HUD_FOTOS_PORT ?? 4173) || (await freePort());
const base = `http://127.0.0.1:${port}/`;
const vite = new URL('apps/web/node_modules/vite/bin/vite.js', root).pathname;
const server = spawn(process.execPath, [vite, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: new URL('apps/web/', root), stdio: ['ignore', 'ignore', 'inherit'] });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i += 1) {
  try {
    if ((await fetch(base)).ok) break;
  } catch {
    // startet noch
  }
  await sleep(200);
}

const browser = await chromium.launch({
  ...(process.env.RAUCHTEST_CHROMIUM ? { executablePath: process.env.RAUCHTEST_CHROMIUM } : {}),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
mkdirSync(ziel, { recursive: true });

/** Überdeckungen: Party-Pille bzw. Leuteband gegen Sticks, Daumenknöpfe, Leiste und Weltmenü-Knopf. */
async function overlaps(page) {
  return page.evaluate(() => {
    const boxes = (selector) => [...document.querySelectorAll(selector)].filter((el) => el.getClientRects().length > 0).map((el) => ({ selector, el, r: el.getBoundingClientRect() }));
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const party = [...boxes('.bub-party-pill'), ...boxes('[data-hud-people]')];
    const others = [
      ...boxes('.w3d-touch-stick'),
      ...boxes('.w3d-touch-btn'),
      ...boxes('.hud-thumb'),
      ...boxes('.hud-hotbar'),
      ...boxes('[data-hud-world-menu]'),
      ...boxes('.hud-zone'),
      ...boxes('.rmp-hud, .spw-hud, .lab-hud, .gpf-kopf, .b3d-hud, .sfv-kopf, .kzl-hud'),
    ];
    const out = [];
    for (const p of party) for (const o of others) if (!o.el.contains(p.el) && !p.el.contains(o.el) && hit(p.r, o.r)) out.push(`${p.selector} überdeckt ${o.selector}`);
    return [...new Set(out)];
  });
}

async function makeParty(context) {
  const page = await context.newPage();
  await page.goto(`${base}#/party`);
  await page.waitForTimeout(1500);
  // Die Party-Seite bietet „Party gründen“ selbst an (ohne Spieleserver fehlt der Knopf).
  // Die ganze Zeile ist der Knopf; ein Klick nur auf den Text löst ihn nicht immer aus.
  const create = page.getByRole('button', { name: /Party gründen/ }).first();
  if ((await create.count()) === 0) {
    await page.close();
    return false;
  }
  await create.click();
  await page.waitForTimeout(2500);
  await page.close();
  return true;
}

const report = [];
for (const size of SIZES) {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, ...(size.touch ? { isMobile: true, hasTouch: true } : {}) });
  if (mitParty) report.push(`${size.id}: Party ${(await makeParty(context)) ? 'gegründet' : 'nicht möglich (kein Spieleserver)'}`);
  for (const id of chosen) {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${base}${TARGETS[id]}`);
    if (id !== 'party') await page.locator('canvas').first().waitFor({ timeout: 30_000 }).catch(() => errors.push('keine Zeichenfläche'));
    await page.waitForTimeout(id === 'party' ? 2000 : 5000);
    const file = join(ziel, `${id}-${size.id}.png`);
    await page.screenshot({ path: file });
    const found = await overlaps(page);
    report.push(`${id} ${size.id}: ${found.length ? found.join('; ') : 'keine Überdeckung'}${errors.length ? ` · Fehler: ${errors.join(' | ')}` : ''}`);
    if (mitMenue && id !== 'party') {
      const button = page.locator('[data-hud-world-menu-open]').first();
      if ((await button.count()) > 0) {
        await button.click();
        await page.waitForTimeout(600);
        await page.screenshot({ path: join(ziel, `${id}-${size.id}-menue.png`) });
        await page.keyboard.press('Escape');
      }
    }
    await page.close();
  }
  await context.close();
}
await browser.close();
writeFileSync(join(ziel, 'bericht.txt'), `${report.join('\n')}\n`);
console.log(report.join('\n'));
process.exit(0);
