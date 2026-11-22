#!/usr/bin/env node
// Bildschirmfotos der Spiele für die Spielseite (#717): startet nach dem Build jedes fertige Spiel per Sofortstart mit
// vorgespielten Zügen (`?vorspielen=<n>`) und fotografiert den Tisch in zwei Formaten, jeweils hell und dunkel.
// Die Bilder landen als WebP in der gebauten Seite (`apps/web/dist/bildschirmfotos/<id>/<format>-<farbe>.webp`),
// dazu `index.json` mit den vorhandenen Bildern. Sie kommen nicht ins Repo; die CI erzeugt sie vor jeder
// Veröffentlichung auf `main`. Ein Spiel, das nicht startet, fehlt nur in der Liste.
//
//   corepack pnpm build
//   node scripts/bildschirmfotos.mjs [--ziel <Ordner>] [Spiel-ids …]
//
// Browser wie beim Rauchtest über RAUCHTEST_CHROMIUM.
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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

let target = new URL('apps/web/dist/bildschirmfotos/', root).pathname;
const positional = [];
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--ziel') target = resolve(args[++i]);
  else if (!args[i].startsWith('-')) positional.push(args[i]);
}

const gamesDir = new URL('packages/games/', root);
const all = readdirSync(gamesDir)
  .filter((id) => {
    try {
      return !/\bdraft:\s*true\b/.test(readFileSync(new URL(`${id}/src/meta.ts`, gamesDir), 'utf8'));
    } catch {
      return false;
    }
  })
  .sort();
const ids = positional.length > 0 ? positional : all;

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
  try {
    const page = await context.newPage();
    const moves = MOVES[id] ?? DEFAULT_MOVES;
    await page.goto(`${base}#/neu/${id}?autostart=1&vorspielen=${moves}`);
    await page.waitForURL(/#\/partie/, { timeout: 15_000 });
    await page.locator('main').waitFor({ timeout: 10_000 });
    // Bilder, Schriften und erste Bot-Züge abwarten.
    await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
    await page.waitForTimeout(1_000);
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

await waitForServer();
const browser = await chromium.launch(process.env.RAUCHTEST_CHROMIUM ? { executablePath: process.env.RAUCHTEST_CHROMIUM } : {});
const converter = await browser.newPage();
const index = { stand: new Date().toISOString(), formate: Object.keys(FORMATS), farben: Object.keys(SCHEMES), spiele: {} };
const problems = [];
let bytes = 0;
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
      console.log(`${id}: ${files.length} Bilder`);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, PARALLEL) }, worker));
} finally {
  await browser.close();
}
mkdirSync(target, { recursive: true });
writeFileSync(`${target}/index.json`, `${JSON.stringify(index)}\n`);
const count = Object.values(index.spiele).reduce((sum, files) => sum + files.length, 0);
console.log(`\n${count} Bilder für ${Object.keys(index.spiele).length} Spiele, ${(bytes / 1024 / 1024).toFixed(1)} MB, ${Math.round((Date.now() - started) / 1000)} s`);
if (problems.length) console.log(`Nicht fotografiert:\n- ${problems.join('\n- ')}`);
// Die Veröffentlichung hängt nicht an einzelnen Bildern; nur wenn fast nichts gelingt, stimmt etwas Grundsätzliches nicht.
if (count < ids.length * Object.keys(FORMATS).length) process.exitCode = 1;
server.kill();
process.exit();
