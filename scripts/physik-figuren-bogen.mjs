#!/usr/bin/env node
/*
 * Kontaktbogen der Physik-Figuren (#1860): zeichnet alle Beispiele aus `packages/engine/src/math/physicsFigures.ts` auf eine HTML-Seite
 * in /tmp (nicht ins Repo). Aufruf: `node scripts/physik-figuren-bogen.mjs [Ausgabedatei]` (Node ≥ 22, TypeScript wird direkt gelesen).
 */
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Die TypeScript-Quellen werden mit dem esbuild des Workspaces nach /tmp gebündelt (kein eigener Bauschritt nötig).
const wurzel = fileURLToPath(new URL('..', import.meta.url));
const buendel = join(mkdtempSync(join(tmpdir(), 'physik-figuren-')), 'figures.mjs');
const store = join(wurzel, 'node_modules/.pnpm');
const dir = existsSync(store) ? readdirSync(store).find((n) => n.startsWith('esbuild@')) : undefined;
if (!dir) throw new Error('esbuild nicht gefunden (vorher `corepack pnpm install`)');
const esbuild = await import(pathToFileURL(join(store, dir, 'node_modules/esbuild/lib/main.js')).href);
await esbuild.build({ entryPoints: [join(wurzel, 'packages/engine/src/math/figures.ts')], bundle: true, format: 'esm', outfile: buendel, logLevel: 'error' });
const { figureAlt, figureSvg } = await import(pathToFileURL(buendel).href);

const BEISPIELE = [
  'stdiagramm(0; 0; 4; 8; 8; 8; 12; 0)',
  'vtdiagramm(0; 0; 5; 10; 15; 10; 20; -5)',
  'messreihe(1; 1; 2.1; 2; 3.8; 3; 6.2; 4; 7.9; 5; 10.1)',
  'federdehnung(2; 0; 0; 2; 1; 4; 2.1; 6; 3; 8; 3.9)',
  'reihenschaltung(3)',
  'parallelschaltung(3)',
  'stromkreis(0; 2; 0; 2; 2; 1)',
  'stromkreis(0; 2; 1; 2; 0; 0)',
  'stromkreis(1; 3; 1; 1; 2; 0)',
  'stromkreis(1; 2; 0; 1; 0; 1)',
  'stromkreis(1; 3; 1; 2; 2; 0)',
  'stromkreis(1; 2; 1; 2; 0; 0)',
  'schatten(6; 8; 4; 0)',
  'schatten(6; 8; 4; 2)',
  'schatten(5; 6; 2; 6)',
  'spiegelung(35)',
  'spiegelung(60; 1)',
  'brechung(40; 1)',
  'brechung(30; 4; 1)',
  'brechung(60; 4)',
  'sammellinse(30; 10)',
  'sammellinse(15; 10)',
  'sammellinse(6; 10)',
  'sammellinse(40; 10; 0)',
  'lochkamera(10; 4)',
  'lochkamera(4; 12)',
  'kraftpfeile(5; 0; 3; 90; 5; 200)',
  'kraeftegleichgewicht(6; 20; 8; 100)',
  'kraeftegleichgewicht(6; 0; 8; 90; 1)',
  'schiefeebene(30)',
  'schiefeebene(55)',
  'hebel(20; 30; 60; 10)',
  'hebel(0; 40; 60; 10)',
  'energiefluss(100; 35)',
  'energiefluss(100; 100)',
  'mondphase(0)',
  'mondphase(4)',
  'mondphase(7.4)',
  'mondphase(11)',
  'mondphase(14.8)',
  'mondphase(19)',
  'mondphase(22.1)',
  'mondphase(26)',
  'thermometer(23.5; 1)',
  'thermometer(37.4; 4)',
  'welle(2; 8)',
  'welle(1; 10; 2; 2)',
  'zerfallskurve(8; 1000)',
  'atommodell(6; 6)',
  'atommodell(11; 12; 10)',
  'atommodell(1; 0)',
  'atommodell(20; 20)',
];

const zellen = BEISPIELE.map((b) => {
  const code = `figur:${b}`;
  const svg = figureSvg(code);
  return `<figure><code>${b}</code>${svg ?? '<b style="color:red">UNGÜLTIG</b>'}<figcaption>${svg ? figureAlt(code) : ''}</figcaption></figure>`;
});
const html = `<!doctype html><meta charset="utf-8"><style>body{font:13px system-ui;margin:12px;color:#222;background:#fff}main{display:flex;flex-wrap:wrap;gap:12px}figure{margin:0;border:1px solid #ccc;padding:6px;max-width:640px}code{display:block;font-size:11px;color:#666}svg{display:block;max-width:100%;height:auto}figcaption{font-size:10px;color:#666;max-width:560px}</style><main>${zellen.join('')}</main>`;
const ziel = process.argv[2] ?? '/tmp/physik-figuren-bogen.html';
writeFileSync(ziel, html);
console.log(`${BEISPIELE.length} Bilder nach ${ziel}`);
