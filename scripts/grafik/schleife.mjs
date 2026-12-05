#!/usr/bin/env node
/**
 * Macht aus den Einzelbildern von `bewegen.mjs` eine nahtlose Schleife (#1395) und kodiert sie klein:
 * WebM (VP9), MP4 (H.264, für ältere Safari) und animiertes WebP – jeweils in `--groesse` Pixeln.
 *
 *   node scripts/grafik/schleife.mjs --quelle <Ordner mit f0000.png …> --ziel <Ordner> [--modus blende|pendel]
 *        [--blende 12] [--fps 24] [--groesse 384] [--von 0] [--bis <letztes Bild>] [--crf 40] [--webp-q 55]
 *        [--hoehe <px, Hochformat>] [--fps-aus 15]
 *
 * Modus `blende` (Standard): die letzten `--blende` Bilder gehen weich in die ersten über, der Clip beginnt
 * danach. Modus `pendel`: vorwärts und wieder rückwärts (gut für Atmen, schlecht für Gesten mit Richtung).
 * Braucht ffmpeg (libvpx-vp9, libx264, libwebp) und ImageMagick (`magick`).
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
if (!args.quelle || !args.ziel) {
  console.error('Aufruf: node scripts/grafik/schleife.mjs --quelle <Ordner> --ziel <Ordner> [--modus blende|pendel] [--groesse 384]');
  process.exit(1);
}
const all = readdirSync(args.quelle).filter((f) => /^f\d+\.png$/.test(f)).sort();
const from = Number(args.von || 0);
const to = args.bis === undefined ? all.length - 1 : Number(args.bis);
const src = all.slice(from, to + 1).map((f) => join(args.quelle, f));
const mode = args.modus || 'blende';
const fps = Number(args.fps || 24);
const size = Number(args.groesse || 384);
// Höhe für Hochformat (z. B. --groesse 384 --hoehe 512); ohne Angabe quadratisch.
const height = Number(args.hoehe || size);
const name = args.name || 'clip';

const work = join(args.ziel, `${name}-bilder`);
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
let n = 0;
const put = (file) => copyFileSync(file, join(work, `${String(n++).padStart(4, '0')}.png`));

if (mode === 'pendel') {
  src.forEach(put);
  src.slice(1, -1).reverse().forEach(put);
} else {
  const fade = Number(args.blende || 12);
  if (src.length < 2 * fade + 2) throw new Error('Zu wenige Bilder für diese Blende.');
  // Mitte unverändert, dann das Ende weich in den Anfang überblenden; danach springt die Schleife auf Bild `fade`.
  src.slice(fade, src.length - fade).forEach(put);
  for (let t = 0; t < fade; t++) {
    const weight = Math.round(((t + 1) / (fade + 1)) * 100); // Anteil des Anfangsbilds
    const out = join(work, `${String(n++).padStart(4, '0')}.png`);
    execFileSync('magick', [src[t], src[src.length - fade + t], '-compose', 'blend', '-define', `compose:args=${weight}`, '-composite', out]);
  }
}

const input = ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', join(work, '%04d.png')];
// --fps-aus senkt die Bildrate der Ausgabe (z. B. 15 statt 24), spart etwa ein Drittel.
const outFps = args['fps-aus'] ? `fps=${Number(args['fps-aus'])},` : '';
const scale = ['-vf', `${outFps}scale=${size}:${height}:flags=lanczos`];
const out = (ext) => join(args.ziel, `${name}-${size}.${ext}`);
execFileSync('ffmpeg', [...input, ...scale, '-c:v', 'libvpx-vp9', '-crf', String(args.crf || 40), '-b:v', '0', '-row-mt', '1', '-pix_fmt', 'yuv420p', '-an', out('webm')]);
execFileSync('ffmpeg', [...input, ...scale, '-c:v', 'libx264', '-crf', String(args['crf-h264'] || 28), '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', out('mp4')]);
execFileSync('ffmpeg', [...input, ...scale, '-c:v', 'libwebp_anim', '-q:v', String(args['webp-q'] || 55), '-loop', '0', '-an', out('webp')]);

const report = { name, mode, frames: n, seconds: +(n / fps).toFixed(2), size, height, bytes: {} };
for (const ext of ['webm', 'mp4', 'webp']) report.bytes[ext] = statSync(out(ext)).size;
writeFileSync(join(args.ziel, `${name}-${size}.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
