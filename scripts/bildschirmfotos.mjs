#!/usr/bin/env node
// Bildschirmfotos und Micro-Trailer der Spiele (#717, #720): startet nach dem Build jedes fertige Spiel per Sofortstart mit
// vorgespielten Zügen (`?vorspielen=<n>`) und fotografiert den Tisch in zwei Formaten, jeweils hell und dunkel.
// Die Bilder landen als WebP in der gebauten Seite (`apps/web/dist/bildschirmfotos/<id>/<format>-<farbe>.webp`),
// dazu `index.json` mit den vorhandenen Bildern. Dazu je Spiel ein Clip von 4 Sekunden im Fernseher-Format, hell und
// dunkel (`clip-<farbe>.webm`, VP9 ohne Ton): Zuschauen mit `?zuschauen=1`, nur Bots in sichtbarem Tempo; aufgenommen
// mit Playwright, geschnitten und verkleinert mit ffmpeg (muss installiert sein; `--ohne-clips` lässt sie weg). Sie kommen
// nicht ins Repo; die CI erzeugt sie vor jeder Veröffentlichung auf `main`. Ein Spiel, das nicht startet, fehlt nur in der Liste.
//
// Nur Geändertes neu (#723): Mit `--bestand <Ordner>` (Ergebnis eines früheren Laufs, in der CI aus dem Zwischenspeicher)
// werden Bilder und Clips übernommen und nur Spiele neu aufgenommen, die dort fehlen oder deren Ordner
// `packages/games/<id>/` sich seit dem Commit des Bestands (`commit` in `index.json`) geändert hat. Ändert sich dieses
// Skript oder ist der Commit unbekannt, wird alles neu aufgenommen; ebenso mit `--alle`. Spiel-ids als Argumente
// werden immer neu aufgenommen.
//
//   corepack pnpm build
//   node scripts/bildschirmfotos.mjs [--ziel <Ordner>] [--bestand <Ordner>] [--alle] [--ohne-clips] [Spiel-ids …]
//
// Aufgenommen wird im Standard-Aussehen der App (seit 23.12.2026 „Sticker“).
//
// Browser wie beim Rauchtest über RAUCHTEST_CHROMIUM.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url);
const port = Number(process.env.BILDSCHIRMFOTOS_PORT ?? 4321);
const base = `http://localhost:${port}/`;

/** Die Formate: Handy hochkant und Fernseher bzw. Steam Deck. Schlüssel = Dateiname und Wert in `index.json`. */
export const FORMATS = {
  handy: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tv: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
};
const SCHEMES = { hell: 'light', dunkel: 'dark' };
/** So viele zufällige Züge vor dem Foto; einzelne Spiele brauchen mehr oder weniger. */
const DEFAULT_MOVES = 14;
// Kurze Spiele (Schätzen, Mehrheit, Zeitleiste) nur wenige Züge, Schafkopf nicht bis zum Ende der Runde.
const MOVES = { estimate: 3, majority: 3, timeline: 3, schafkopf: 8, 'tic-tac-toe': 3, 'ultimate-tic-tac-toe': 12, 'four-in-a-row': 8, gomoku: 10, chess: 12, checkers: 10, go: 30, reversi: 16, mill: 10 };
const QUALITY = 0.8;
const PARALLEL = Number(process.env.BILDSCHIRMFOTOS_PARALLEL ?? 3);

/** Micro-Trailer (#720): Länge, Größe und Bildrate. */
const CLIP_SECONDS = 4;
const CLIP_WIDTH = 640;
const CLIP_FPS = 20;
/** Clips beginnen früher als die Fotos, damit noch Partie übrig ist; Rätsel, Quiz und Echtzeit-Spiele ganz vorn. */
const CLIP_DEFAULT_MOVES = 2;
const CLIP_MOVES = { 'tic-tac-toe': 0, 'color-sorter': 0, 'number-wall': 0, 'target-number': 0, 'bible-quiz': 0, 'category-sprint': 3, 'duck-rally': 0, bingo: 0, maexle: 4 };
/** So lange wird höchstens aufgenommen; endet die Partie früher, wird vor der Siegerehrung geschnitten. */
const CLIP_RECORD_SECONDS = 14;
/** Spiele, deren Bots erst nach einer Weile loslegen und dann schnell fertig sind: Clip aus den letzten Sekunden vor dem Ende. */
const CLIP_UNTIL_END = new Set(['target-number']);

let target = new URL('apps/web/dist/bildschirmfotos/', root).pathname;
let clips = true;
let stock = null;
let renderAll = false;
const positional = [];
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--ziel') target = resolve(args[++i]);
  else if (args[i] === '--ohne-clips') clips = false;
  else if (args[i] === '--bestand') stock = resolve(args[++i]);
  else if (args[i] === '--alle') renderAll = true;
  else if (!args[i].startsWith('-')) positional.push(args[i]);
}

const gamesDir = new URL('packages/games/', root);
const all = readdirSync(gamesDir)
  .filter((id) => {
    try {
      // Unverlinkte Spiele (#759) erscheinen nicht auf der Spielseite, also auch ohne Bilder.
      return !/\b(draft|unlisted):\s*true\b/.test(readFileSync(new URL(`${id}/src/meta.ts`, gamesDir), 'utf8'));
    } catch {
      return false;
    }
  })
  .sort()
  // Zum Ausprobieren: nur diese Spiele berücksichtigen (z. B. BILDSCHIRMFOTOS_SPIELE=skat,chess).
  .filter((id) => !process.env.BILDSCHIRMFOTOS_SPIELE || process.env.BILDSCHIRMFOTOS_SPIELE.split(',').includes(id));
const git = (...gitArgs) => execFileSync('git', gitArgs, { cwd: root, encoding: 'utf8' }).trim();
const head = (() => {
  try {
    return git('rev-parse', 'HEAD');
  } catch {
    return null;
  }
})();

/** Bestand eines früheren Laufs: dessen `index.json` oder null. */
const previous = (() => {
  if (!stock || renderAll || !existsSync(`${stock}/index.json`)) return null;
  try {
    return JSON.parse(readFileSync(`${stock}/index.json`, 'utf8'));
  } catch {
    return null;
  }
})();

/** Geänderte Dateien seit dem Bestand; null heißt „alles neu“. */
const changedFiles = (() => {
  if (!previous?.commit || !head) return null;
  try {
    const files = git('diff', '--name-only', previous.commit, head).split('\n').filter(Boolean);
    return files.includes('scripts/bildschirmfotos.mjs') ? null : files;
  } catch {
    return null;
  }
})();

const reusable = (id) =>
  changedFiles !== null &&
  !positional.includes(id) &&
  Boolean(previous?.spiele?.[id]) &&
  (!clips || Boolean(previous?.clips?.[id])) &&
  !changedFiles.some((file) => file.startsWith(`packages/games/${id}/`));
const reused = positional.length > 0 && !previous ? [] : all.filter(reusable);
const ids = positional.length > 0 && !previous ? positional : all.filter((id) => !reused.includes(id));
if (stock) console.log(previous ? (changedFiles === null ? 'Bestand veraltet oder Skript geändert – alles neu.' : `Bestand von ${previous.commit.slice(0, 7)}: ${reused.length} Spiele übernommen, ${ids.length} neu.`) : 'Kein Bestand – alles neu.');

const vite = new URL('apps/web/node_modules/vite/bin/vite.js', root).pathname;
const server = spawn(process.execPath, [vite, 'preview', '--port', String(port), '--strictPort'], {
  cwd: new URL('apps/web/', root),
  stdio: ['ignore', 'pipe', 'inherit'],
});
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

/** Wandelt ein PNG im Browser in WebP um (Playwright kann nur PNG und JPEG). */
async function toWebp(converter, png) {
  const dataUrl = await converter.evaluate(
    async ({ b64, quality }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${b64}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext('2d').drawImage(image, 0, 0);
      return canvas.toDataURL('image/webp', quality);
    },
    { b64: png.toString('base64'), quality: QUALITY },
  );
  if (!dataUrl.startsWith('data:image/webp')) throw new Error('Browser kann kein WebP schreiben');
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function shoot(browser, converter, id, format, scheme) {
  const context = await browser.newContext({ ...FORMATS[format], colorScheme: SCHEMES[scheme], reducedMotion: 'reduce' });
  await context.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
  try {
    const page = await context.newPage();
    const moves = MOVES[id] ?? DEFAULT_MOVES;
    await page.goto(`${base}#/neu/${id}?autostart=1&vorspielen=${moves}`);
    await page.waitForURL(/#\/partie/, { timeout: 15_000 });
    await page.locator('main').waitFor({ timeout: 10_000 });
    // Bilder, Schriften und erste Bot-Züge abwarten.
    await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
    await page.waitForTimeout(1_000);
    // Startzähler der Tempospiele (#2313) abwarten.
    await page.locator('.bub-start-count[data-counting]').waitFor({ state: 'detached', timeout: 10_000 });
    // Verdeckte Rollen am geteilten Gerät (Wölfe & Schafe): Den Platz am Zug aufdecken statt „Gib das Gerät an …“ zu zeigen.
    const reveal = page.getByRole('button', { name: /^Ich bin .* zeigen$/ });
    if (await reveal.first().isVisible().catch(() => false)) await reveal.first().click();
    await page.waitForTimeout(500);
    const png = await page.screenshot({ type: 'png' });
    return await toWebp(converter, png);
  } finally {
    await context.close();
  }
}

/** Nimmt eine Partie mit Bots auf allen Plätzen auf und schneidet daraus einen kurzen Clip in Schleife. */
async function record(browser, id, scheme) {
  const dir = mkdtempSync(`${tmpdir()}/bub-clip-`);
  const size = FORMATS.tv.viewport;
  const context = await browser.newContext({ viewport: size, colorScheme: SCHEMES[scheme], recordVideo: { dir, size } });
  await context.addInitScript(() => localStorage.setItem('brett-und-blatt:ort-3d', '0'));
  const opened = Date.now();
  try {
    const page = await context.newPage();
    const moves = CLIP_MOVES[id] ?? CLIP_DEFAULT_MOVES;
    await page.goto(`${base}#/neu/${id}?autostart=1&zuschauen=1&vorspielen=${moves}`);
    await page.waitForURL(/#\/partie/, { timeout: 15_000 });
    await page.locator('main').waitFor({ timeout: 10_000 });
    await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
    await page.waitForTimeout(800);
    // Startzähler der Tempospiele (#2313) abwarten.
    await page.locator('.bub-start-count[data-counting]').waitFor({ state: 'detached', timeout: 10_000 });
    const from = (Date.now() - opened) / 1000;
    // Aufnehmen, bis die Siegerehrung erscheint oder genug Partie im Kasten ist. Der Clip soll das Spielgeschehen
    // zeigen, nicht das Ende: Er endet kurz vor der Siegerehrung (sonst zeigten kurze Partien nur den Jubel).
    let ended = null;
    const stop = Date.now() + CLIP_RECORD_SECONDS * 1000;
    while (Date.now() < stop) {
      if (await page.locator('.bub-ceremony').count()) {
        ended = (Date.now() - opened) / 1000;
        break;
      }
      // Ohne Ende in Sicht genügt der Anfang; etwas Vorrat, falls die Partie knapp danach endet.
      if (!CLIP_UNTIL_END.has(id) && Date.now() - opened > (from + CLIP_SECONDS + 1.5) * 1000) break;
      await page.waitForTimeout(200);
    }
    const video = page.video();
    await context.close();
    const raw = await video.path();
    const out = `${dir}/clip.webm`;
    // Ende vor der Siegerehrung (mit Abstand für die Einblendung), sonst die ersten Sekunden nach dem Aufbau.
    const end = ended === null ? from + CLIP_SECONDS : ended - 0.6;
    const start = Math.max(from, end - CLIP_SECONDS);
    const length = Math.max(1.5, Math.min(CLIP_SECONDS, end - start));
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', start.toFixed(2), '-i', raw, '-t', length.toFixed(2), '-an', '-vf', `fps=${CLIP_FPS},scale=${CLIP_WIDTH}:-2`, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '42', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', out]);
    if (statSync(out).size < 2000) throw new Error('Clip ist leer');
    return readFileSync(out);
  } finally {
    await context.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

if (clips) {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  } catch {
    console.log('ffmpeg fehlt – keine Clips.');
    clips = false;
  }
}

const index = { stand: new Date().toISOString(), commit: head, formate: Object.keys(FORMATS), farben: Object.keys(SCHEMES), spiele: {}, clips: {} };
for (const id of reused) {
  if (`${stock}/${id}` !== `${target}/${id}`) cpSync(`${stock}/${id}`, `${target}/${id}`, { recursive: true });
  index.spiele[id] = previous.spiele[id];
  if (clips && previous.clips?.[id]) index.clips[id] = previous.clips[id];
}

if (ids.length > 0) await waitForServer();
const browser = await chromium.launch(process.env.RAUCHTEST_CHROMIUM ? { executablePath: process.env.RAUCHTEST_CHROMIUM } : {});
const converter = await browser.newPage();
const problems = [];
let bytes = 0;
let clipBytes = 0;
const started = Date.now();
try {
  const queue = [...ids];
  const worker = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      const files = [];
      for (const format of Object.keys(FORMATS)) {
        for (const scheme of Object.keys(SCHEMES)) {
          try {
            const webp = await shoot(browser, converter, id, format, scheme);
            mkdirSync(`${target}/${id}`, { recursive: true });
            writeFileSync(`${target}/${id}/${format}-${scheme}.webp`, webp);
            files.push(`${format}-${scheme}`);
            bytes += webp.length;
          } catch (error) {
            problems.push(`${id} ${format}-${scheme}: ${error.message.split('\n')[0]}`);
          }
        }
      }
      if (files.length) index.spiele[id] = files;
      const clipSchemes = [];
      for (const scheme of clips ? Object.keys(SCHEMES) : []) {
        try {
          const webm = await record(browser, id, scheme);
          mkdirSync(`${target}/${id}`, { recursive: true });
          writeFileSync(`${target}/${id}/clip-${scheme}.webm`, webm);
          clipSchemes.push(scheme);
          clipBytes += webm.length;
        } catch (error) {
          problems.push(`${id} clip-${scheme}: ${error.message.split('\n')[0]}`);
        }
      }
      if (clipSchemes.length) index.clips[id] = clipSchemes;
      console.log(`${id}: ${files.length} Bilder, ${clipSchemes.length} Clips`);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, PARALLEL) }, worker));
} finally {
  await browser.close();
}
mkdirSync(target, { recursive: true });
writeFileSync(`${target}/index.json`, `${JSON.stringify(index)}\n`);
const count = Object.values(index.spiele).reduce((sum, files) => sum + files.length, 0);
const clipCount = Object.values(index.clips).reduce((sum, list) => sum + list.length, 0);
console.log(`\n${count} Bilder für ${Object.keys(index.spiele).length} Spiele, ${(bytes / 1024 / 1024).toFixed(1)} MB; ${clipCount} Clips, ${(clipBytes / 1024 / 1024).toFixed(1)} MB; ${Math.round((Date.now() - started) / 1000)} s`);
if (problems.length) console.log(`Nicht fotografiert:\n- ${problems.join('\n- ')}`);
// Die Veröffentlichung hängt nicht an einzelnen Bildern; nur wenn fast nichts gelingt, stimmt etwas Grundsätzliches nicht.
if (count < (ids.length + reused.length) * Object.keys(FORMATS).length) process.exitCode = 1;
server.kill();
process.exit();
