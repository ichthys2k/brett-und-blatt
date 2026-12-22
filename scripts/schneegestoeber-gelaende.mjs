/*
 * Kartendaten von „Schneegestöber“, Karte „Uracher Kessel“ (docs/spiele/schneegestoeber.md).
 * Schneidet aus dem 5-m-Höhenraster (uint16 little endian, 1600 × 1200 Werte, Höhe = Wert/10 + 400, Ost 525000–533000,
 * Nord 5368000–5374000, zeilenweise Nord nach Süd) den Ausschnitt Ost 526000–532000, Nord 5368500–5373500 aus, mittelt je
 * 2 × 2 Werte auf 10 m und schreibt ihn als gepackte Datei ins Paket.
 *
 * Aufbau der Datei (gzip): uint16 LE Breite, Höhe, kleinster Wert; danach je Wert der Unterschied zum linken Nachbarn
 * (am Zeilenanfang zum Wert darüber), erst alle niederwertigen, dann alle höherwertigen Bytes. Leser: `src/relief.ts`.
 *
 * Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0 (DGM1, Stand 2017; verändert: zugeschnitten und verkleinert).
 * Aufruf: node scripts/schneegestoeber-gelaende.mjs <urach-dgm5-u16dm.bin> [Zieldatei]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const SRC = { w: 1600, h: 1200, step: 5, east: 525000, north: 5374000 };
const CUT = { east: 526000, north: 5373500, w: 600, h: 500 };

const [source, target = fileURLToPath(new URL('../packages/worlds/schneegestoeber/data/urach-10m.bin', import.meta.url))] = process.argv.slice(2);
if (!source) {
  console.error('Aufruf: node scripts/schneegestoeber-gelaende.mjs <urach-dgm5-u16dm.bin> [Zieldatei]');
  process.exit(1);
}
const raw = readFileSync(source);
if (raw.length !== SRC.w * SRC.h * 2) throw new Error(`Unerwartete Größe: ${raw.length} Byte`);
const at = (col, row) => raw.readUInt16LE((row * SRC.w + col) * 2);
const c0 = (CUT.east - SRC.east) / SRC.step;
const r0 = (SRC.north - CUT.north) / SRC.step;

const values = new Uint16Array(CUT.w * CUT.h);
let min = 65535;
let max = 0;
for (let row = 0; row < CUT.h; row += 1) {
  for (let col = 0; col < CUT.w; col += 1) {
    const [c, r] = [c0 + col * 2, r0 + row * 2];
    const v = Math.round((at(c, r) + at(c + 1, r) + at(c, r + 1) + at(c + 1, r + 1)) / 4);
    values[row * CUT.w + col] = v;
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
}

const n = values.length;
const out = Buffer.alloc(6 + n * 2);
out.writeUInt16LE(CUT.w, 0);
out.writeUInt16LE(CUT.h, 2);
out.writeUInt16LE(min, 4);
for (let i = 0; i < n; i += 1) {
  const before = i % CUT.w > 0 ? values[i - 1] : i >= CUT.w ? values[i - CUT.w] : min;
  const delta = (values[i] - before) & 0xffff;
  out[6 + i] = delta & 0xff;
  out[6 + n + i] = delta >> 8;
}
const packed = gzipSync(out, { level: 9 });
writeFileSync(target, packed);
console.log(`${target}: ${CUT.w} × ${CUT.h} Werte, Höhe ${(min / 10 + 400).toFixed(1)} bis ${(max / 10 + 400).toFixed(1)} m, ${packed.length} Byte`);
