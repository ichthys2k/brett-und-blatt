#!/usr/bin/env node
// Browserprobe fürs Schach (#2217, #2218), nach `corepack pnpm build`:
// - Umwandlungsmenü: in jedem Jahrgang der Zeitmaschine, in 3D und im 3D-Vollbild, für Weiß und Schwarz, Desktop und Handy;
//   jede Wahl muss an ihrer Stelle wirklich obenauf liegen, Esc bricht ab, ein Klick wandelt um.
// - 3D-Klick: Bauer antippen und das Feld davor antippen muss ziehen.
// - Vier-Personen-Schach: dasselbe Menü mit Bildern aller vier Figuren.
//   node scripts/schach-probe.mjs [flach|3d|klick|vierer] [Teil der Bezeichnung, z. B. Schwarz]
// Browser wie beim Rauchtest über RAUCHTEST_CHROMIUM.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url);
const only = process.argv[2];
const filter = process.argv[3] ?? '';
const dist = new URL('apps/web/dist/', root).pathname;
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', wasm: 'application/wasm' };
const server = createServer((request, response) => {
  const file = join(dist, decodeURIComponent(new URL(request.url, 'http://probe').pathname).replace(/\/$/, '/index.html'));
  readFile(file).then(
    (body) => response.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] ?? 'application/octet-stream' }).end(body),
    () => response.writeHead(404).end(),
  );
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}/`;

/** Je Fall ein eigener Browser: Viele WebGL-Szenen nacheinander in einem bringen ihn ohne Grafikkarte zum Absturz. */
const launch = () => chromium.launch({ executablePath: process.env.RAUCHTEST_CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const DESKTOP = { viewport: { width: 1280, height: 800 } };
const VIEWS = { Desktop: DESKTOP, Handy: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, 'Handy quer': { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true } };
const ERAS = ['', '1455', '1910', '1948', '1982', '1986', '1988', '1989', '2007', '2026'];
const HUMAN = { kind: 'human', name: '', level: 'medium' };
const problems = [];
let checked = 0;

async function open(view, storage, fen, bot = true) {
  const browser = await launch();
  const context = await browser.newContext(view);
  await context.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await page.addInitScript((items) => {
    for (const [key, value] of Object.entries(items)) localStorage.setItem(key, value);
    // three.js meldet Szenen an dieses Ziel; daraus kommen Kamera und Szene für die Klickpunkte.
    const target = new EventTarget();
    target.addEventListener('observe', (event) => event.detail.isScene && (window.__scenes ??= []).push(event.detail));
    window.__THREE_DEVTOOLS__ = target;
  }, storage);
  await page.goto(`${base}#/neu/chess?autostart=1${bot ? '&gegner=bot' : ''}${fen ? `&fen=${encodeURIComponent(fen)}` : ''}`);
  await page.waitForURL(/#\/partie/);
  return page;
}

/** Wartet auf die Figuren und liefert den Bildschirmpunkt über einem Feld (`y` = Höhe in Feldbreiten). */
async function waitFor3D(page) {
  await page.waitForFunction(() => {
    let figures = 0;
    for (const scene of window.__scenes ?? []) scene.traverse((o) => (figures += o.userData?.hit !== undefined ? 1 : 0));
    return figures > 0;
  }, null, { timeout: 40_000 });
  await page.waitForTimeout(1500);
  // 3D füllt von selbst die Seite (24.12.2026): für die Prüfungen erst verkleinern.
  await page.locator('.s3d-wrap[data-fullscreen="1"] .s3d-fullscreen').click({ timeout: 5000 }).catch(() => {});
}
const pointOn = (page, square, y) =>
  page.evaluate(([name, height]) => {
    let hit;
    for (const scene of window.__scenes) scene.traverse((o) => (hit = o.userData?.hit !== undefined ? { o, scene } : hit));
    const { camera, gl } = hit.scene.__r3f.root.getState();
    const board = hit.o.parent.parent;
    const at = board.localToWorld(new hit.o.position.constructor(name.charCodeAt(0) - 97 - 3.5, height, 8 - Number(name[1]) - 3.5)).project(camera);
    const box = gl.domElement.getBoundingClientRect();
    return [box.x + ((at.x + 1) / 2) * box.width, box.y + ((1 - at.y) / 2) * box.height];
  }, [square, y]);

/** Je Knopf des Menüs der Anteil der Fläche, der wirklich obenauf liegt. */
const covered = (page) =>
  page.evaluate(() => {
    const menu = document.querySelector('.ch-promotion');
    if (!menu) return 'kein Menü';
    const bad = [...menu.querySelectorAll('button')].flatMap((button) => {
      const box = button.getBoundingClientRect();
      if (box.width < 43.5 || box.height < 43.5) return [`${button.ariaLabel}: nur ${box.width.toFixed(0)} × ${box.height.toFixed(0)} px`];
      let seen = 0;
      for (const x of [0.2, 0.5, 0.8]) for (const y of [0.2, 0.5, 0.8]) seen += button.contains(document.elementFromPoint(box.x + box.width * x, box.y + box.height * y)) ? 1 : 0;
      return seen === 9 ? [] : [`${button.ariaLabel}: ${seen} von 9 Punkten frei`];
    });
    return menu.querySelectorAll('button').length !== 5 ? 'nicht fünf Knöpfe' : bad.join(', ');
  });

async function promotion(name, view, { era = '', mode = '2d', black = false }) {
  const label = `Umwandlung ${name}, ${mode === '2d' ? era || 'normal' : mode}, ${black ? 'Schwarz' : 'Weiß'}`;
  if (!label.includes(filter)) return;
  const storage = { 'brett-und-blatt:brett-3d:chess': mode === '2d' ? '0' : '1', ...(era ? { 'brett-und-blatt:schach-zeitreise': era } : {}), ...(black ? { 'brett-und-blatt:einstellungen:chess': JSON.stringify({ seats: [HUMAN, HUMAN], options: {} }) } : {}) };
  // Schwarz am Zug am geteilten Gerät: Das Brett bleibt fest, umgewandelt wird am unteren Rand.
  const [from, to] = black ? ['h2', 'h1'] : ['a7', 'a8'];
  const page = await open(view, storage, black ? '4k3/8/8/8/8/8/7p/K7 b - - 0 1' : '1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1', !black);
  try {
    checked++;
    if (mode !== '2d') await waitFor3D(page);
    if (mode === '3D-Vollbild') {
      await page.locator('.s3d-fullscreen').click();
      await page.waitForTimeout(700);
    }
    const tap = async (square, y) => (mode === '2d' ? page.locator(`.ch-board button[aria-label^="${square}"]`).click() : page.mouse.click(...(await pointOn(page, square, y))));
    const openMenu = async () => {
      await tap(from, 0.4);
      await page.waitForTimeout(300);
      await tap(to, 0);
      await page.waitForTimeout(500);
    };
    await openMenu();
    const bad = await covered(page);
    if (process.env.SCHACH_PROBE_BILDER) await page.screenshot({ path: `${process.env.SCHACH_PROBE_BILDER}/${label.replace(/[^\wäöüß]+/g, '-')}.png` });
    if (bad) return problems.push(`${label}: ${bad}`);
    if (mode !== '3D-Vollbild') {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      if (await page.locator('.ch-promotion').count()) return problems.push(`${label}: Esc schließt das Menü nicht`);
      await openMenu();
    }
    await page.locator('.ch-promotion button[aria-label="Springer"]').click();
    await page.waitForTimeout(400);
    if (await page.locator('.ch-promotion').count()) problems.push(`${label}: Wahl schließt das Menü nicht`);
    if (!(await page.getByRole('button', { name: /Zug zurück/ }).first().isEnabled().catch(() => true))) problems.push(`${label}: Wahl hat nicht gezogen`);
  } finally {
    await page.context().browser().close();
  }
}

async function pawnClick(file) {
  const page = await open(DESKTOP, { 'brett-und-blatt:brett-3d:chess': '1' });
  try {
    checked++;
    await waitFor3D(page);
    // Kopfhöhe: Den Leib der Bauern verdecken die Figuren der Grundreihe.
    await page.mouse.click(...(await pointOn(page, `${file}2`, 0.62)));
    await page.waitForTimeout(400);
    await page.mouse.click(...(await pointOn(page, `${file}3`, 0)));
    await page.waitForTimeout(700);
    if (!(await page.getByRole('button', { name: /Zug zurück/ }).first().isEnabled())) problems.push(`3D-Klick: ${file}2 und ${file}3 angetippt, kein Zug`);
  } finally {
    await page.context().browser().close();
  }
}

/** Vier-Personen-Schach: Rot steht in Spielart „Jeder gegen jeden“ ein Feld vor der achten Reihe. */
async function fourPlayer(name, view) {
  const pieces = { '7,5': 'rP', '13,7': 'rK', '7,0': 'bK', '0,6': 'yK', '6,13': 'gK' };
  let position = 'r';
  for (let r = 0; r < 14; r++) for (let c = 0; c < 14; c++) if ((r > 2 && r < 11) || (c > 2 && c < 11)) position += pieces[`${r},${c}`] ?? '..';
  const label = `Vier-Personen-Schach ${name}`;
  const browser = await launch();
  const page = await (await browser.newContext(view)).newPage();
    await page.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
  await page.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
  page.setDefaultTimeout(20_000);
  try {
    checked++;
    await page.addInitScript(() => localStorage.setItem('brett-und-blatt:brett-3d:four-player-chess', '0'));
    await page.goto(`${base}#/neu/four-player-chess?autostart=1&position=${encodeURIComponent(position)}`);
    await page.waitForURL(/#\/partie/);
    const tap = async (r, c) => {
      const box = await page.locator('.fc-board').boundingBox();
      await page.mouse.click(box.x + ((c + 0.5) / 14) * box.width, box.y + ((r + 0.5) / 14) * box.height);
      await page.waitForTimeout(400);
    };
    await tap(7, 5);
    await tap(6, 5);
    const choices = page.locator('.fc-promotion-choices button');
    if ((await choices.count()) !== 4) problems.push(`${label}: Menü zeigt ${await choices.count()} statt 4 Figuren`);
    if (process.env.SCHACH_PROBE_BILDER) await page.screenshot({ path: `${process.env.SCHACH_PROBE_BILDER}/${label.replace(/[^\wäöüß]+/g, '-')}.png` });
    const blank = await choices.evaluateAll((all) => all.flatMap((b) => [...b.querySelectorAll('img')].filter((i) => !i.naturalWidth).map(() => b.ariaLabel)));
    if (blank.length) problems.push(`${label}: ohne Bild: ${blank.join(', ')}`);
    await page.locator('.fc-promotion-choices button[aria-label="Springer"]').click();
    await page.waitForTimeout(400);
    if (await page.locator('.fc-promotion').count()) problems.push(`${label}: Wahl schließt das Menü nicht`);
  } finally {
    await browser.close();
  }
}

const jobs = [];
if (!only || only === 'flach') {
  for (const [name, view] of Object.entries(VIEWS)) for (const era of ERAS) jobs.push(() => promotion(name, view, { era }));
  jobs.push(() => promotion('Desktop', DESKTOP, { black: true }), () => promotion('Handy', VIEWS.Handy, { black: true }));
}
if (!only || only === '3d') {
  for (const [name, view] of Object.entries(VIEWS)) jobs.push(() => promotion(name, view, { mode: '3D' }));
  jobs.push(() => promotion('Desktop', DESKTOP, { mode: '3D-Vollbild' }), () => promotion('Desktop', DESKTOP, { mode: '3D', black: true }));
}
if (!only || only === 'vierer') for (const [name, view] of Object.entries(VIEWS)) jobs.push(() => fourPlayer(name, view));
if (!only || only === 'klick') for (const file of ['a', 'e', 'h']) jobs.push(() => pawnClick(file));

await Promise.all(
  Array.from({ length: Number(process.env.SCHACH_PROBE_PARALLEL ?? 3) }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await job().catch((error) => problems.push(String(error.message).slice(0, 300)));
  }),
);
for (const problem of problems) console.log(`✗ ${problem}`);
console.log(`Schach-Probe: ${checked} Fälle geprüft, ${problems.length} Fehler.`);
process.exit(problems.length > 0 ? 1 : 0);
