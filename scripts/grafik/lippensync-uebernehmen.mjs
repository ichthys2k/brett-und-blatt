#!/usr/bin/env node
/**
 * Übernimmt die im Video-Kontaktbogen gewählten Lippensync-Clips (#1423) ins Spiel:
 *   node scripts/grafik/lippensync-uebernehmen.mjs <figur> <hash>=normal|ruhig ...
 *
 * Kopiert die bereits fertigen stummen Tisch-MP4s aus `grafik-roh/lippensync/<figur>/`
 * nach `packages/ui/src/stammtisch/lippensync/<figur>-<hash>.mp4`.
 */

import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const [figure, ...pairs] = process.argv.slice(2);

if (!figure || pairs.length === 0) {
  console.error('Aufruf: node scripts/grafik/lippensync-uebernehmen.mjs <figur> <hash>=normal|ruhig ...');
  process.exit(1);
}

const srcDir = join(ROOT, 'grafik-roh/lippensync', figure);
const dstDir = join(ROOT, 'packages/ui/src/stammtisch/lippensync');
mkdirSync(dstDir, { recursive: true });

let count = 0;
let totalBytes = 0;
for (const pair of pairs) {
  const [hash, variant] = pair.split('=');
  if (!hash || !['normal', 'ruhig'].includes(variant)) {
    console.error(`Ungültige Angabe: ${pair} (erwartet <hash>=normal oder <hash>=ruhig)`);
    process.exit(1);
  }
  const src = join(srcDir, `${hash}-${variant}-stumm.mp4`);
  if (!existsSync(src)) {
    console.error(`Datei fehlt: ${src}`);
    process.exit(1);
  }
  const dst = join(dstDir, `${figure}-${hash}.mp4`);
  copyFileSync(src, dst);
  totalBytes += statSync(dst).size;
  count++;
}

console.log(`${count} Clips für ${figure} übernommen (${(totalBytes / 1024 / 1024).toFixed(2)} MB gesamt) -> ${dstDir}`);
