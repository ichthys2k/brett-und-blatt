/*
 * Kartendaten von „Schneegestöber“ (docs/spiele/schneegestoeber.md): macht aus dem Geländemodell des Landes ein 10-m-Raster im Paket.
 *
 * Karte „Uracher Kessel“: aus dem 5-m-Höhenraster (uint16 little endian, 1600 × 1200 Werte, Höhe = Wert/10 + 400, Ost
 * 525000–533000, Nord 5368000–5374000, zeilenweise Nord nach Süd) der Ausschnitt Ost 526000–532000, Nord 5368500–5373500, je
 * 2 × 2 Werte gemittelt.
 *   node scripts/schneegestoeber-gelaende.mjs <urach-dgm5-u16dm.bin> [Zieldatei]
 *
 * Karte „Achalm“: direkt aus den entpackten DGM1-Kacheln (Textdateien `dgm1_32_<Ost>_<Nord>_1_bw_2017.xyz`, je 1 × 1 km, Zeilen „Ost
 * Nord Höhe“), Ost 516800–519200, Nord 5370000–5372400, je 10 × 10 Werte gemittelt. Die Pakete (je 2 × 2 km, etwa 14 MB) liegen unter
 * https://opengeodata.lgl-bw.de/data/dgm/dgm1_32_<Ost>_<Nord>_2_bw.zip, gebraucht werden 515, 517 und 519 zu 5370 und 5372. Sie gehören
 * nicht ins Repo.
 *   node scripts/schneegestoeber-gelaende.mjs achalm <Ordner mit den .xyz-Dateien> [Zieldatei]
 *
 * Karte „Lichtenstein“: ebenso, Ost 517600–520800, Nord 5360400–5363400; gebraucht werden die Pakete 517 und 519 zu 5360 und 5362.
 *   node scripts/schneegestoeber-gelaende.mjs lichtenstein <Ordner mit den .xyz-Dateien> [Zieldatei]
 *
 * Aufbau der Datei (gzip): uint16 LE Breite, Höhe, kleinster Wert; danach je Wert (dm) der Unterschied zum linken Nachbarn
 * (am Zeilenanfang zum Wert darüber), erst alle niederwertigen, dann alle höherwertigen Bytes. Leser: `src/relief.ts`.
 *
 * Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0 (DGM1, Stand 2017; verändert: zugeschnitten und verkleinert).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const data = (name) => fileURLToPath(new URL(`../packages/worlds/schneegestoeber/data/${name}`, import.meta.url));

/** Packt das Raster und schreibt es; `base` ist die Höhe (m) zum Wert 0. */
function write(target, values, w, h, base) {
  const n = values.length;
  const [min, max] = values.reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [65535, 0]);
  const out = Buffer.alloc(6 + n * 2);
  out.writeUInt16LE(w, 0);
  out.writeUInt16LE(h, 2);
  out.writeUInt16LE(min, 4);
  for (let i = 0; i < n; i += 1) {
    const before = i % w > 0 ? values[i - 1] : i >= w ? values[i - w] : min;
    const delta = (values[i] - before) & 0xffff;
    out[6 + i] = delta & 0xff;
    out[6 + n + i] = delta >> 8;
  }
  const packed = gzipSync(out, { level: 9 });
  writeFileSync(target, packed);
  console.log(`${target}: ${w} × ${h} Werte, Höhe ${(min / 10 + base).toFixed(1)} bis ${(max / 10 + base).toFixed(1)} m, ${packed.length} Byte`);
}

function urach(source, target = data('urach-10m.bin')) {
  const SRC = { w: 1600, h: 1200, step: 5, east: 525000, north: 5374000 };
  const CUT = { east: 526000, north: 5373500, w: 600, h: 500 };
  const raw = readFileSync(source);
  if (raw.length !== SRC.w * SRC.h * 2) throw new Error(`Unerwartete Größe: ${raw.length} Byte`);
  const at = (col, row) => raw.readUInt16LE((row * SRC.w + col) * 2);
  const c0 = (CUT.east - SRC.east) / SRC.step;
  const r0 = (SRC.north - CUT.north) / SRC.step;
  const values = new Uint16Array(CUT.w * CUT.h);
  for (let row = 0; row < CUT.h; row += 1) {
    for (let col = 0; col < CUT.w; col += 1) {
      const [c, r] = [c0 + col * 2, r0 + row * 2];
      values[row * CUT.w + col] = Math.round((at(c, r) + at(c + 1, r) + at(c, r + 1) + at(c + 1, r + 1)) / 4);
    }
  }
  write(target, values, CUT.w, CUT.h, 400);
}

/** Ausschnitte, die direkt aus den DGM1-Kacheln entstehen: Nordwestecke, Zahl der Werte und Rasterweite. */
const CUTS = {
  achalm: { east: 516800, north: 5372400, w: 240, h: 240, step: 10 },
  lichtenstein: { east: 517600, north: 5363400, w: 320, h: 300, step: 10 },
};

function fromTiles(id, folder, target = data(`${id}-10m.bin`)) {
  const CUT = CUTS[id];
  const sum = new Float64Array(CUT.w * CUT.h);
  const count = new Uint16Array(CUT.w * CUT.h);
  const south = CUT.north - CUT.h * CUT.step;
  for (let e = Math.floor(CUT.east / 1000); e * 1000 < CUT.east + CUT.w * CUT.step; e += 1) {
    for (let n = Math.floor(south / 1000); n * 1000 < CUT.north; n += 1) {
      for (const line of readFileSync(join(folder, `dgm1_32_${e}_${n}_1_bw_2017.xyz`), 'latin1').split('\n')) {
        const [x, y, z] = line.split(' ').map(Number);
        const col = Math.floor((x - CUT.east) / CUT.step);
        const row = Math.floor((CUT.north - y) / CUT.step);
        if (!(col >= 0 && row >= 0 && col < CUT.w && row < CUT.h) || !Number.isFinite(z)) continue;
        sum[row * CUT.w + col] += z;
        count[row * CUT.w + col] += 1;
      }
    }
  }
  if (count.some((c) => c !== CUT.step ** 2)) throw new Error('Die Kacheln decken den Ausschnitt nicht lückenlos');
  write(target, Uint16Array.from(sum, (v, i) => Math.round((v / count[i]) * 10)), CUT.w, CUT.h, 0);
}

const [first, ...rest] = process.argv.slice(2);
if (!first || (CUTS[first] && !rest[0])) {
  console.error('Aufruf: node scripts/schneegestoeber-gelaende.mjs <urach-dgm5-u16dm.bin> [Zieldatei]\n   oder: node scripts/schneegestoeber-gelaende.mjs <achalm | lichtenstein> <Ordner mit .xyz-Dateien> [Zieldatei]');
  process.exit(1);
}
if (CUTS[first]) fromTiles(first, ...rest);
else urach(first, ...rest);
