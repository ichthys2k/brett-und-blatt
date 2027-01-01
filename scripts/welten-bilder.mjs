#!/usr/bin/env node
// Vorschaubilder und Micro-Trailer der 3D-Welten für die Kacheln der Sammelseite „Mutschelland 3D“ (`#/3d`).
// Wie `scripts/bildschirmfotos.mjs` für die Spiele: startet nach dem Build `vite preview`, öffnet jede 3D-Welt
// (Software-WebGL), blendet alles außer der 3D-Fläche aus (HUD, Menüs, Reiter) und nimmt ein Bild (`tv-hell.webp`)
// sowie einen kurzen Clip (`clip-hell.webm`, VP9 ohne Ton) auf, während die Spielfigur ein Stück läuft. Die Dateien
// landen unter `<ziel>/<welt-id>/` und werden in `<ziel>/index.json` eingetragen (`spiele` und `clips`, dasselbe
// Format wie bei den Spielen); die Kacheln lesen sie über `useGameShots`/`useGameClip`. Muss deshalb NACH
// `bildschirmfotos.mjs` laufen, das die `index.json` neu schreibt. Bilder und Clips gehören nicht ins Repo.
//
//   node scripts/welten-bilder.mjs [--ziel <Ordner>] [--bestand <Ordner>] [--alle] [--ohne-clips] [Welt-ids …]
//
// Browser wie beim Rauchtest über `RAUCHTEST_CHROMIUM`. Ohne ffmpeg gibt es nur Bilder.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url);
const port = Number(process.env.WELTEN_BILDER_PORT ?? 4322);
const base = `http://localhost:${port}/`;

/**
 * Die 3D-Welten der Sammelseite (`apps/web/src/lib/dreiD.ts`): Route, Wartezeit nach dem Laden, Tasten für den Clip und
 * die Ordner, deren Änderung das Bild veraltet. `keys`: gehaltene Tasten, `jump`: zwischendurch springen, `camera`:
 * Kamera, die vor der Aufnahme im Weltmenü gewählt wird (Ego-Welten starten in der Ich-Sicht und liefen nur gegen Wände),
 * `still`: Sekunden Laufzeit vor dem Standbild (Software-WebGL kommt langsam voran; so erreicht die Figur etwas Sehenswertes).
 */
// Eine neue veröffentlichte Welt hier eintragen (`apps/web/test/weltenBilder.test.ts` prüft es); Mutschelbach (#2101) folgt, sobald es gelistet ist.
const WORLDS = {
  dorf: { hash: '#/welt/dorf', camera: 'third', keys: ['KeyD'], jump: true, watch: ['packages/worlds/dorf'] },
  kloetzchenland: { hash: '#/welt/kloetzchenland', camera: 'third', keys: ['KeyS'], jump: true, watch: ['packages/worlds/kloetzchenland'] },
  gipfelhuepfer: { hash: '#/welt/gipfelhuepfer', camera: 'side25d', keys: ['KeyD'], jump: true, still: 6, watch: ['packages/worlds/gipfelhuepfer'] },
  'brezelbach-3d': { hash: '#/welt/brezelbach-3d', keys: ['KeyW'], jump: false, watch: ['packages/worlds/brezelbach-3d'] },
  sammelfieber: { hash: '#/welt/sammelfieber', keys: ['KeyW'], jump: false, watch: ['packages/worlds/sammelfieber'] },
  mutschelbach: { hash: '#/welt/mutschelbach', keys: ['KeyW'], jump: false, watch: ['packages/worlds/mutschelbach'] },
  farbenland: { hash: '#/welt/farbenland', start: '__farbenland', demo: 200, keys: [], jump: false, watch: ['packages/worlds/farbenland', 'packages/strategie'] },
  'schneeball-arena': { hash: '#/welt/schneeball-arena', start: '__arena', demo: 45, keys: [], jump: false, watch: ['packages/worlds/schneeball-arena', 'packages/strategie'] },
  schneegestoeber: { hash: '#/welt/schneegestoeber', start: '__schneegestoeber', demo: 45, keys: [], jump: false, watch: ['packages/worlds/schneegestoeber'] },
  rumpelpfad: { hash: '#/rumpelpfad', keys: ['KeyW'], jump: true, watch: ['apps/web/src/console/hindernis', 'packages/physik3d'] },
  minigolf: { hash: '#/minigolf', keys: [], jump: false, watch: ['packages/worlds/mutschelbach/src/golf', 'packages/worlds/mutschelbach/src/ui/Golf.tsx'] },
  // Die Arena-Spielart des Schneegestöbers hat eine eigene Kachel (früher Schneeballwiese).
  schneeball: { hash: '#/welt/schneegestoeber?spielart=arena', start: '__schneegestoeber', demo: 30, keys: [], jump: false, watch: ['packages/worlds/schneegestoeber'] },
  // Ohne Spieleserver: nur die Standardkarte mit der eigenen Figur (`?vorschau=1`).
  figurenzauber: { hash: '#/figurenzauber?vorschau=1', keys: [], jump: true, watch: ['apps/web/src/console/figurenzauber', 'packages/worlds/figurenzauber'] },
  // Das Bild zeigt die freie Fabrik mit der Beispielkette: Die Spielstufe beginnt auf leerer Wiese.
  echazwerk: { hash: '#/echazwerk', keys: [], jump: false, watch: ['apps/web/src/console/echazwerk', 'packages/fabrik'] },
  // Ohne Spieleserver: der eigene Stand an derselben Stelle der Welt, dort beginnt auch die gemeinsame Stadt.
  'gemeinsame-stadt': { hash: '#/welt/mutschelbach?aufbau=1', keys: ['KeyW'], jump: false, watch: ['packages/worlds/mutschelbach', 'apps/web/src/console/stadtwelt'] },
  'meine-fabrik': { hash: '#/welt/mutschelbach?aufbau=1&anlieferung=1&auftrag=1&bahn=1', keys: ['KeyW'], jump: false, watch: ['packages/worlds/mutschelbach', 'apps/web/src/console/fabrikGelaende'] },
  bewegungslabor: { hash: '#/bewegungslabor', camera: 'side25d', keys: ['KeyD'], jump: true, still: 7, watch: ['apps/web/src/console/bewegungslabor'] },
  spielwiese: { hash: '#/spielwiese', keys: ['KeyW'], jump: true, watch: ['apps/web/src/console/spielwiese', 'packages/physik3d'] },
};
/** Änderungen hier betreffen jede Welt. */
const SHARED = ['scripts/welten-bilder.mjs', 'packages/welt3d', 'packages/hud', 'packages/kenney3d', 'packages/engine/src/table'];

const VIEWPORT = { width: 1280, height: 720 };
/** Fenster während der Clip-Aufnahme: Der Clip ist nur 640 px breit, und ein Viertel der Bildpunkte rendert Software-WebGL deutlich schneller. */
const CLIP_VIEWPORT = { width: 640, height: 360 };
/** So viele Bilder braucht ein Clip mindestens; langsame Welten laufen dafür länger als RECORD_SECONDS, höchstens RECORD_LIMIT. */
const MIN_FRAMES = 8;
const RECORD_LIMIT_SECONDS = 30;
const LOAD_MS = 9_000;
const THUMB_WIDTH = 960;
const CLIP_WIDTH = 640;
const CLIP_FPS = 12;
// Der Clip spielt in Echtzeit: Es gibt weniger Bilder als CLIP_FPS, ffmpeg wiederholt sie.
/** Länge der Aufnahme; sie ist der Clip. Länger laufen die Figuren oft gegen Wände (Ich-Sicht, enge Gassen). */
const RECORD_SECONDS = 5;

let target = new URL('apps/web/dist/bildschirmfotos/', root).pathname;
let stock = null;
let renderAll = false;
let clips = true;
const positional = [];
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--ziel') target = resolve(args[++i]);
  else if (args[i] === '--bestand') stock = resolve(args[++i]);
  else if (args[i] === '--alle') renderAll = true;
  else if (args[i] === '--ohne-clips') clips = false;
  else if (!args[i].startsWith('-')) positional.push(args[i]);
}
for (const id of positional) if (!WORLDS[id]) throw new Error(`Unbekannte Welt: ${id} (bekannt: ${Object.keys(WORLDS).join(', ')})`);

if (clips) {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  } catch {
    console.log('ffmpeg fehlt – keine Clips.');
    clips = false;
  }
}

const git = (...gitArgs) => execFileSync('git', gitArgs, { cwd: root, encoding: 'utf8' }).trim();
const head = (() => {
  try {
    return git('rev-parse', 'HEAD');
  } catch {
    return null;
  }
})();
const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};
/** Bestand eines früheren Laufs (nur, was dieses Skript selbst eingetragen hat: `welten`). */
const previous = stock && !renderAll ? readJson(`${stock}/index.json`) : null;
const changedFiles = (() => {
  if (!previous?.welten?.commit || !head) return null;
  try {
    return git('diff', '--name-only', previous.welten.commit, head).split('\n').filter(Boolean);
  } catch {
    return null;
  }
})();
const reusable = (id) =>
  changedFiles !== null &&
  !positional.includes(id) &&
  (previous.welten.ids ?? []).includes(id) &&
  existsSync(`${stock}/${id}/tv-hell.webp`) &&
  (!clips || existsSync(`${stock}/${id}/clip-hell.webm`)) &&
  !changedFiles.some((file) => [...SHARED, ...WORLDS[id].watch].some((dir) => file === dir || file.startsWith(`${dir}/`)));

const all = Object.keys(WORLDS);
const wanted = positional.length > 0 ? positional : all;
const reused = wanted.filter(reusable);
const ids = wanted.filter((id) => !reused.includes(id));
if (stock) console.log(changedFiles === null ? 'Kein brauchbarer Bestand – alles neu.' : `Bestand: ${reused.length} Welten übernommen, ${ids.length} neu.`);

const vite = new URL('apps/web/node_modules/vite/bin/vite.js', root).pathname;
const server = spawn(process.execPath, [vite, 'preview', '--port', String(port), '--strictPort'], { cwd: new URL('apps/web/', root), stdio: ['ignore', 'pipe', 'inherit'] });
process.on('exit', () => server.kill());

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(base)).ok) return;
    } catch {
      // Server startet noch
    }
    await sleep(200);
  }
  throw new Error('Vorschau-Server startet nicht – vorher `corepack pnpm build` ausführen.');
}

/**
 * Blendet alles außer der 3D-Fläche aus: Für jeden Vorfahren der ersten Zeichenfläche werden dessen Geschwister
 * unsichtbar (Layout bleibt). So verschwinden HUD, Weltmenü, Kopfzeile und Reiter, egal wie die Welt sie baut.
 */
const HIDE_UI = () => {
  const canvas = document.querySelector('canvas');
  if (!canvas) return false;
  for (let node = canvas; node && node !== document.documentElement; node = node.parentElement) {
    for (const sibling of node.parentElement?.children ?? []) {
      if (sibling !== node && sibling instanceof HTMLElement) sibling.style.visibility = 'hidden';
    }
  }
  return true;
};

async function open(browser, id, extra = {}) {
  const context = await browser.newContext({ viewport: VIEWPORT, colorScheme: 'light', ...extra });
  const page = await context.newPage();
  await page.goto(`${base}${WORLDS[id].hash}`);
  // Strategie-Spiele beginnen mit der Aufstellung: Runde starten und Bots ein Stück vorspielen lassen.
  if (WORLDS[id].start) {
    await page.locator('[data-action="start-round"]').first().click({ timeout: 30_000 });
    await page.waitForFunction((name) => Boolean(window[name]?.demo), WORLDS[id].start, { timeout: 30_000 });
    await page.waitForTimeout(3_000);
    await page.evaluate(([name, seconds]) => window[name].demo(seconds), [WORLDS[id].start, WORLDS[id].demo]);
  }
  await page.waitForSelector('canvas', { timeout: 30_000 });
  await page.waitForTimeout(LOAD_MS);
  if (WORLDS[id].camera) {
    await page.evaluate(() => document.exitPointerLock?.()).catch(() => {});
    const entry = page.locator(`[data-camera="${WORLDS[id].camera}"]`).first();
    if (!(await entry.isVisible().catch(() => false))) await page.locator('[data-hud-world-menu-open]').first().click();
    await entry.click({ timeout: 10_000 });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1_500);
  }
  // Die Welt baut ihre Oberfläche nach und nach auf; mehrfach ausblenden, bis nichts Neues mehr kommt.
  await page.evaluate(HIDE_UI);
  await page.waitForTimeout(500);
  await page.evaluate(HIDE_UI);
  return { context, page };
}

async function canvasBox(page) {
  const box = await page.locator('canvas').first().boundingBox();
  if (!box || box.width < 200 || box.height < 120) throw new Error('3D-Fläche zu klein');
  // Auf 16:9 zuschneiden (Mitte), höchstens so groß wie die Fläche.
  const width = Math.min(box.width, (box.height * 16) / 9);
  const height = (width * 9) / 16;
  return { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height };
}

/** Eigene Eingabe: Tasten halten, zwischendurch springen – nur wenn die Welt Tasten kennt. */
async function drive(page, id, seconds, enough = () => true) {
  const { keys, jump } = WORLDS[id];
  const { width, height } = page.viewportSize();
  await page.mouse.move(width / 2, height / 2);
  const start = Date.now();
  const running = () => Date.now() < start + seconds * 1000 || (!enough() && Date.now() < start + RECORD_LIMIT_SECONDS * 1000);
  for (const key of keys) await page.keyboard.down(key);
  while (running()) {
    if (jump) await page.keyboard.press('Space');
    await page.waitForTimeout(1_100);
  }
  for (const key of keys) await page.keyboard.up(key);
}

/** PNG der 3D-Fläche → WebP im Browser (Playwright schreibt nur PNG und JPEG). */
async function toWebp(converter, png) {
  const dataUrl = await converter.evaluate(
    async ({ b64, width }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${b64}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = Math.round((image.naturalHeight * width) / image.naturalWidth);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/webp', 0.82);
    },
    { b64: png.toString('base64'), width: THUMB_WIDTH },
  );
  if (!dataUrl.startsWith('data:image/webp')) throw new Error('Browser kann kein WebP schreiben');
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function shoot(browser, converter, id) {
  const { context, page } = await open(browser, id);
  try {
    await drive(page, id, WORLDS[id].still ?? 2);
    await page.waitForTimeout(300);
    const png = await page.screenshot({ type: 'png', clip: await canvasBox(page) });
    return await toWebp(converter, png);
  } finally {
    await context.close();
  }
}

async function record(browser, id) {
  const dir = mkdtempSync(`${tmpdir()}/bub-welt-`);
  const { context, page } = await open(browser, id);
  try {
    // Viele Welten schalten ins Vollbild; ein Fenster im Vollbild lässt sich (in der Headless-Shell der CI) nicht verkleinern.
    await page.evaluate(() => (document.fullscreenElement ? document.exitFullscreen() : null));
    await page.setViewportSize(CLIP_VIEWPORT);
    await page.waitForTimeout(1_500);
    await page.evaluate(HIDE_UI);
    const clip = await canvasBox(page);
    // Bilder der 3D-Fläche in einer Schleife aufnehmen, während die Figur läuft. Software-WebGL liefert nur wenige
    // Bilder je Sekunde; ffmpeg setzt sie später mit der gemessenen Rate zusammen (Echtzeit-Tempo bleibt erhalten).
    let driving = true;
    let count = 0;
    const run = drive(page, id, RECORD_SECONDS, () => count >= MIN_FRAMES).finally(() => (driving = false));
    const started = Date.now();
    while (driving) {
      const jpeg = await page.screenshot({ type: 'jpeg', quality: 80, clip });
      writeFileSync(`${dir}/f${String(count++).padStart(4, '0')}.jpg`, jpeg);
    }
    await run;
    const seconds = (Date.now() - started) / 1000;
    if (count < MIN_FRAMES) throw new Error('zu wenige Bilder aufgenommen');
    const rate = count / seconds;
    const out = `${dir}/clip.webm`;
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', rate.toFixed(3), '-i', `${dir}/f%04d.jpg`, '-an', '-vf', `fps=${CLIP_FPS},scale=${CLIP_WIDTH}:-2`, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '40', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', out]);
    console.log(`  ${count} Bilder in ${seconds.toFixed(1)} s (${rate.toFixed(1)}/s)`);
    if (statSync(out).size < 2000) throw new Error('Clip ist leer');
    return readFileSync(out);
  } finally {
    await context.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

// Bestand übernehmen.
mkdirSync(target, { recursive: true });
for (const id of reused) if (`${stock}/${id}` !== `${target}/${id}`) cpSync(`${stock}/${id}`, `${target}/${id}`, { recursive: true });

const done = [...reused];
const problems = [];
if (ids.length > 0) {
  await waitForServer();
  const executablePath = process.env.RAUCHTEST_CHROMIUM;
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const converter = await browser.newPage();
  try {
    // Nacheinander: Software-WebGL belegt jeden Prozessorkern, parallel würde jede Aufnahme ruckeln.
    for (const id of ids) {
      try {
        const webp = await shoot(browser, converter, id);
        mkdirSync(`${target}/${id}`, { recursive: true });
        writeFileSync(`${target}/${id}/tv-hell.webp`, webp);
        // Das Bild zählt auch dann, wenn die Aufnahme des Clips scheitert.
        done.push(id);
        if (clips) writeFileSync(`${target}/${id}/clip-hell.webm`, await record(browser, id));
        console.log(`${id}: Bild${clips ? ' und Clip' : ''}`);
      } catch (error) {
        problems.push(`${id}${done.includes(id) ? ' (nur Clip)' : ''}: ${error.message.split('\n')[0]}`);
      }
    }
  } finally {
    await browser.close();
  }
}

// In die Liste der Bildschirmfotos eintragen (sie existiert nach `bildschirmfotos.mjs`; sonst eine neue).
const indexFile = `${target}/index.json`;
const index = readJson(indexFile) ?? { spiele: {}, clips: {} };
index.spiele ??= {};
index.clips ??= {};
for (const id of done) {
  index.spiele[id] = ['tv-hell'];
  if (existsSync(`${target}/${id}/clip-hell.webm`)) index.clips[id] = ['hell'];
}
index.welten = { commit: head, ids: done };
writeFileSync(indexFile, `${JSON.stringify(index)}\n`);
console.log(`\n${done.length} von ${wanted.length} Welten.`);
if (problems.length) console.log(`Nicht aufgenommen:\n- ${problems.join('\n- ')}`);
server.kill();
process.exit(problems.length > 0 && done.length === 0 ? 1 : 0);
