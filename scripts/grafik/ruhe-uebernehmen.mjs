#!/usr/bin/env node
/**
 * Übernimmt die im Multi-Select-Kontaktbogen gewählten Ruhe-Loops einer Figur ins Spiel:
 *   node scripts/grafik/ruhe-uebernehmen.mjs eulenspiegel ruhe01 ruhe04 ruhe08 ruhe12
 *
 * Ersetzt vorhandene `packages/ui/src/stammtisch/ruhe/<figur>-ruhe*.mp4` durch die gewählte Auswahl
 * (`<figur>-ruhe1.mp4`, `<figur>-ruhe2.mp4`, ...).
 */

import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const [figure, ...ids] = process.argv.slice(2);

if (!figure || ids.length === 0) {
  console.error('Aufruf: node scripts/grafik/ruhe-uebernehmen.mjs <figur> ruhe01 ruhe04 ...');
  process.exit(1);
}

const srcDir = join(ROOT, 'grafik-roh/lippensync/ruhe', figure);
const dstDir = join(ROOT, 'packages/ui/src/stammtisch/ruhe');
mkdirSync(dstDir, { recursive: true });

for (const id of ids) {
  const src = join(srcDir, `${id}.mp4`);
  if (!existsSync(src)) {
    console.error(`Datei fehlt: ${src}`);
    process.exit(1);
  }
}

// Alte Ruhe-Clips dieser Figur entfernen
for (const f of readdirSync(dstDir)) {
  if (f.startsWith(`${figure}-ruhe`) && f.endsWith('.mp4')) {
    rmSync(join(dstDir, f), { force: true });
  }
}

let total = 0;
ids.forEach((id, i) => {
  const dst = join(dstDir, `${figure}-ruhe${i + 1}.mp4`);
  copyFileSync(join(srcDir, `${id}.mp4`), dst);
  total += statSync(dst).size;
});

console.log(`${ids.length} Ruhe-Loops für ${figure} übernommen (${(total / 1024).toFixed(0)} KB gesamt) -> ${dstDir}`);
