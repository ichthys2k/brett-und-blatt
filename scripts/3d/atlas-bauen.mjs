#!/usr/bin/env node
// Baut den kachelbaren Block-Textur-Atlas (`block-atlas.webp` + `block-atlas.json`) für
// Voxel-Chunks (#1611, W5 #1617): kombiniert vorhandene MaterialCraft-Texturen aus
// `packages/tisch3d/src/texturen/`, optionale eigene Dateien (`--quelle <dir>`) und
// nahtlose Brezelbach-Prozedural-Kacheln mit gewrapptem Padding-Rand (1 Draw Call pro Chunk).
//
// Aufruf:
//   node scripts/3d/atlas-bauen.mjs
//   node scripts/3d/atlas-bauen.mjs --quelle <dir> --ausgabe ... --json ...
//   node scripts/3d/atlas-bauen.mjs --pruefen
//   node scripts/3d/atlas-bauen.mjs --paket sticker|weich   (Texturpaket neben dem Atlas, `sticker-kacheln.mjs`)

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TEX_DIR = join(ROOT, 'packages/tisch3d/src/texturen');
const KACHEL_DIR = join(ROOT, 'packages/welt3d/src/voxel/kacheln');
const DEFAULT_WEBP = join(ROOT, 'packages/welt3d/src/voxel/block-atlas.webp');
const DEFAULT_JSON = join(ROOT, 'packages/welt3d/src/voxel/block-atlas.json');

export const DEFAULT_BLOCK_TILES = [
  'gras',
  'erde',
  'pflaster',
  'fachwerk',
  'dachziegel',
  'holz',
  'wasser',
  'stein',
  'sand',
  'schnee',
  'planken',
  'backstein',
  'glas',
  'erz',
  'tisch',
  'laterne',
  'wegweiser',
  'wolle-weiss',
  'wolle-rot',
  'wolle-blau',
  'wolle-gelb',
  'wolle-gruen',
  'wolle-schwarz',
  'wolle-orange',
  'wolle-lila',
  'stroh',
  'dunkelholz',
  'marmor',
  'lehm',
  'moos',
  'eis',
  'pilz',
  'band-ost',
  'band-west',
  'band-sued',
  'band-nord',
  'leiter',
  // Eigene Kacheln (Welten-Ausbau, #1851).
  'werkbank-seite',
  'leuchtstein',
  'kiste-oben',
  'kiste-seite',
  'werkbank-oben',
];

const BLOCK_COLORS = {
  'wolle-weiss': [238, 236, 228],
  'wolle-rot': [190, 56, 46],
  'wolle-blau': [58, 110, 196],
  'wolle-gelb': [232, 196, 58],
  'wolle-gruen': [78, 160, 74],
  'wolle-schwarz': [44, 44, 50],
  'wolle-orange': [232, 131, 46],
  'wolle-lila': [138, 76, 192],
  'stroh': [216, 184, 74],
  'dunkelholz': [90, 58, 34],
  'marmor': [230, 228, 232],
  'lehm': [184, 112, 74],
  'moos': [108, 138, 88],
  'eis': [168, 216, 240],
};

const MATERIAL_DEFAULTS = {
  pflaster: 'pflaster-farbe.webp',
  holz: 'eiche-farbe.webp',
  stein: 'stein-farbe.webp',
};

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) out[a.slice(2, eq)] = a.slice(eq + 1);
      else if (a === '--pruefen' || a === '--nur-prozedural') out[a.slice(2)] = true;
      else out[a.slice(2)] = argv[(i += 1)];
    } else {
      out._.push(a);
    }
  }
  return out;
}

function nextPow2(value) {
  let p = 1;
  while (p < value) p *= 2;
  return p;
}

const r6 = (n) => Math.round(n * 1_000_000) / 1_000_000;

export function computeAtlasManifest(tileIds = DEFAULT_BLOCK_TILES, opts = {}) {
  const tilePx = Math.max(16, Math.trunc(opts.tilePx ?? 128));
  const paddingPx = Math.max(0, Math.min(Math.floor(tilePx / 4), Math.trunc(opts.paddingPx ?? 4)));
  const cols = Math.max(1, Math.trunc(opts.cols ?? 4));
  const rows = Math.ceil(tileIds.length / cols);
  const atlasWidth = nextPow2(cols * tilePx);
  const atlasHeight = nextPow2(rows * tilePx);
  const tiles = {};

  for (let i = 0; i < tileIds.length; i += 1) {
    const id = tileIds[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = col * tilePx;
    const y = row * tilePx;
    const ix = x + paddingPx;
    const iy = y + paddingPx;
    const iw = tilePx - paddingPx * 2;
    const ih = tilePx - paddingPx * 2;
    tiles[id] = {
      id,
      col,
      row,
      pixelRect: [x, y, tilePx, tilePx],
      innerRect: [ix, iy, iw, ih],
      u0: r6(ix / atlasWidth),
      u1: r6((ix + iw) / atlasWidth),
      v0: r6(1 - (iy + ih) / atlasHeight),
      v1: r6(1 - iy / atlasHeight),
      ...(opts.sources?.[id] ? { source: opts.sources[id] } : {}),
    };
  }

  return {
    version: 1,
    image: opts.image ?? 'block-atlas.webp',
    atlasWidth,
    atlasHeight,
    tilePx,
    paddingPx,
    cols,
    rows,
    tiles,
  };
}

function hash2d(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function periodicNoise(u, v, period, seed) {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const wrap = (k) => ((k % period) + period) % period;
  const n00 = hash2d(wrap(x0), wrap(y0), seed);
  const n10 = hash2d(wrap(x0 + 1), wrap(y0), seed);
  const n01 = hash2d(wrap(x0), wrap(y0 + 1), seed);
  const n11 = hash2d(wrap(x0 + 1), wrap(y0 + 1), seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbmPeriodic(u, v, seed) {
  return (
    periodicNoise(u, v, 6, seed) * 0.55 +
    periodicNoise(u, v, 12, seed + 19) * 0.3 +
    periodicNoise(u, v, 24, seed + 47) * 0.15
  );
}

const clampByte = (n) => Math.max(0, Math.min(255, Math.round(n)));
const mixRgb = (a, b, t) => [
  clampByte(a[0] + (b[0] - a[0]) * t),
  clampByte(a[1] + (b[1] - a[1]) * t),
  clampByte(a[2] + (b[2] - a[2]) * t),
];

/** Erzeugt eine nahtlos kachelbare `size × size`-RGBA-Fläche im Brezelbach-Stil. */
export function synthesizeBlockTileRgba(tileId, size) {
  const buf = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py += 1) {
    const v = py / size;
    for (let px = 0; px < size; px += 1) {
      const u = px / size;
      let rgb;
      let alpha = 255;

      if (tileId === 'gras') {
        const n = fbmPeriodic(u, v, 11);
        const tuft = periodicNoise(u, v, 18, 91);
        rgb = mixRgb([98, 145, 58], [142, 188, 86], n);
        if (tuft > 0.78) rgb = mixRgb(rgb, [164, 206, 98], 0.55);
      } else if (tileId === 'erde') {
        const n = fbmPeriodic(u, v, 23);
        const pebble = periodicNoise(u, v, 16, 103);
        rgb = mixRgb([112, 74, 44], [149, 102, 62], n);
        if (pebble > 0.8) rgb = mixRgb(rgb, [164, 144, 118], 0.45);
      } else if (tileId === 'fachwerk') {
        const plasterN = fbmPeriodic(u, v, 37);
        const plaster = mixRgb([232, 220, 194], [244, 235, 213], plasterN);
        const border = u < 0.1 || u > 0.9 || v < 0.1 || v > 0.9;
        const post = Math.abs(u - 0.5) < 0.055;
        const diag = Math.abs(u - v) < 0.075 && u > 0.08 && u < 0.92;
        if (border || post || diag) {
          const woodN = periodicNoise(u * 2, v, 10, 41);
          rgb = mixRgb([84, 53, 31], [110, 72, 43], woodN);
        } else {
          rgb = plaster;
        }
      } else if (tileId === 'dachziegel') {
        const rows = 5;
        const cols = 4;
        const row = Math.floor(v * rows);
        const ry = (v * rows) % 1;
        const rx = ((u * cols + (row % 2) * 0.5) % 1 + 1) % 1;
        const n = periodicNoise(u, v, 14, 59);
        const base = mixRgb([166, 68, 46], [204, 92, 60], n);
        const edge = ry > 0.87 || rx < 0.06 || rx > 0.94;
        rgb = edge ? mixRgb(base, [104, 38, 25], 0.65) : ry < 0.16 ? mixRgb(base, [224, 122, 84], 0.35) : base;
      } else if (tileId === 'wasser') {
        const n = fbmPeriodic(u, v, 73);
        const wave = 0.5 + 0.5 * Math.sin((u * 2 + v * 3 + n * 1.4) * Math.PI * 2);
        rgb = mixRgb([64, 134, 178], [108, 178, 214], n * 0.65 + wave * 0.35);
      } else if (tileId === 'pflaster') {
        const rows = 4;
        const cols = 4;
        const row = Math.floor(v * rows);
        const ry = (v * rows) % 1;
        const rx = ((u * cols + (row % 2) * 0.45) % 1 + 1) % 1;
        const mortar = ry < 0.09 || ry > 0.91 || rx < 0.09 || rx > 0.91;
        const tone = hash2d(Math.floor(u * cols + (row % 2) * 0.45), row, 83);
        rgb = mortar ? [108, 102, 95] : mixRgb([152, 144, 132], [182, 174, 160], tone);
      } else if (tileId === 'holz') {
        const grain = 0.5 + 0.5 * Math.sin((v * 8 + periodicNoise(u, v, 6, 61) * 1.8) * Math.PI * 2);
        const plank = Math.abs((v * 3) % 1 - 0.5) > 0.47;
        rgb = plank ? [104, 65, 34] : mixRgb([164, 110, 62], [192, 138, 82], grain);
      } else if (tileId === 'sand') {
        const n = fbmPeriodic(u, v, 113);
        const grain = periodicNoise(u, v, 40, 127);
        rgb = mixRgb([214, 190, 128], [236, 216, 160], n);
        if (grain > 0.82) rgb = mixRgb(rgb, [176, 148, 96], 0.4);
      } else if (tileId === 'schnee') {
        const n = fbmPeriodic(u, v, 131);
        const spark = periodicNoise(u, v, 36, 137);
        rgb = mixRgb([226, 236, 246], [250, 252, 255], n);
        if (spark > 0.86) rgb = mixRgb(rgb, [255, 255, 255], 0.8);
        else if (spark < 0.12) rgb = mixRgb(rgb, [184, 204, 226], 0.5);
      } else if (tileId === 'planken') {
        const boards = 4;
        const by = (v * boards) % 1;
        const board = Math.floor(v * boards);
        const gap = by < 0.07 || by > 0.93;
        const grain = 0.5 + 0.5 * Math.sin((u * 5 + periodicNoise(u, v, 8, 149 + board) * 2.2) * Math.PI * 2);
        const tone = hash2d(board, 3, 151);
        const nail = (Math.abs(u - 0.12) < 0.03 || Math.abs(u - 0.88) < 0.03) && Math.abs(by - 0.5) < 0.05;
        rgb = gap
          ? [92, 60, 34]
          : mixRgb(mixRgb([186, 138, 84], [214, 168, 108], tone), [168, 118, 68], grain * 0.35);
        if (nail) rgb = [74, 60, 52];
      } else if (tileId === 'backstein') {
        const rows = 6;
        const cols = 3;
        const row = Math.floor(v * rows);
        const ry = (v * rows) % 1;
        const rx = ((u * cols + (row % 2) * 0.5) % 1 + 1) % 1;
        const mortar = ry < 0.12 || ry > 0.88 || rx < 0.05 || rx > 0.95;
        const tone = hash2d(Math.floor(u * cols + (row % 2) * 0.5), row, 157);
        rgb = mortar ? [196, 188, 172] : mixRgb([156, 62, 44], [190, 88, 58], tone);
      } else if (tileId === 'glas') {
        // Glas: durchsichtige Scheibe mit hellem Rahmen und einem schrägen Glanzstreifen
        const edge = Math.min(u, v, 1 - u, 1 - v);
        const frame = edge < 0.07;
        const gleam = Math.abs(u - v - 0.05) < 0.05 && edge > 0.12;
        rgb = frame ? [196, 226, 240] : gleam ? [236, 248, 255] : [190, 224, 238];
        alpha = frame ? 255 : gleam ? 200 : 105;
      } else if (tileId === 'tisch') {
        // Spieltisch: Plankenplatte mit eingelegtem Brett (Schachbrettmuster)
        const edge = Math.min(u, v, 1 - u, 1 - v);
        const grain = 0.5 + 0.5 * Math.sin((v * 7 + periodicNoise(u, v, 8, 163) * 2) * Math.PI * 2);
        rgb = mixRgb([186, 138, 84], [214, 168, 108], grain * 0.5);
        if (edge >= 0.14) {
          const cell = (Math.floor((u - 0.14) / 0.72 * 6) + Math.floor((v - 0.14) / 0.72 * 6)) % 2 === 0;
          rgb = cell ? [58, 40, 28] : [236, 214, 168];
        } else if (edge < 0.04) {
          rgb = [120, 82, 46];
        }
      } else if (tileId === 'laterne') {
        // Laterne: warm leuchtende Scheibe mit dunklem Rahmen und Sprossenkreuz
        const edge = Math.min(u, v, 1 - u, 1 - v);
        const bar = Math.abs(u - 0.5) < 0.04 || Math.abs(v - 0.5) < 0.04;
        if (edge < 0.1 || bar) rgb = [58, 42, 30];
        else rgb = mixRgb([255, 232, 140], [255, 196, 84], Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 1.6));
      } else if (tileId === 'pilz') {
        // Sprungpilz (Welten M7): rote Kappe mit weißen Tupfen, gleichmäßig verteilt, nahtlos kachelbar
        const n = fbmPeriodic(u, v, 281);
        rgb = mixRgb([196, 52, 42], [226, 84, 62], n * 0.8);
        const cells = 3;
        const cu = (u * cells) % 1 - 0.5;
        const cv = (v * cells) % 1 - 0.5;
        const row = Math.floor(v * cells);
        const shiftU = (((u * cells + (row % 2) * 0.5) % 1) + 1) % 1 - 0.5;
        if (Math.hypot(shiftU, cv) < 0.22 + 0.04 * Math.sin(cu * 6)) rgb = mixRgb([248, 242, 226], [255, 255, 246], n);
      } else if (tileId.startsWith('band-')) {
        // Förderband (Welten M7): dunkles Band mit gelben Pfeilspitzen in Laufrichtung (Bild oben = Norden, rechts = Osten)
        let a;
        let c;
        if (tileId === 'band-ost') { a = u; c = v - 0.5; }
        else if (tileId === 'band-west') { a = 1 - u; c = v - 0.5; }
        else if (tileId === 'band-nord') { a = 1 - v; c = u - 0.5; }
        else { a = v; c = u - 0.5; }
        const n = fbmPeriodic(u, v, 293);
        rgb = mixRgb([66, 66, 74], [88, 88, 98], n);
        const rail = Math.abs(c) > 0.4;
        const phase = (((a * 2 - Math.abs(c) * 1.1) % 1) + 1) % 1;
        if (rail) rgb = (Math.floor(a * 8) % 2 === 0) ? [232, 190, 44] : [38, 38, 44];
        else if (phase < 0.3) rgb = mixRgb([240, 200, 60], [252, 224, 110], n);
      } else if (tileId === 'leiter') {
        // Leiterblock (Welten M7): Sprossen und Holme aus hellem Holz auf dunklem Grund
        const n = fbmPeriodic(u, v, 307);
        const rail = Math.abs(u - 0.16) < 0.07 || Math.abs(u - 0.84) < 0.07;
        const rung = (((v * 4 + 0.125) % 1) + 1) % 1 < 0.2 && u > 0.1 && u < 0.9;
        rgb = mixRgb([62, 42, 26], [84, 58, 36], n);
        if (rail || rung) rgb = mixRgb([176, 128, 76], [210, 160, 96], 0.5 + 0.5 * Math.sin((v * 5 + n * 2) * Math.PI * 2));
      } else if (BLOCK_COLORS[tileId]) {
        // Einfarbige Werkstoffe: Grundfarbe mit feinem Gewebe, Stroh/Holz/Marmor/Eis mit eigener Maserung
        const base = BLOCK_COLORS[tileId];
        const n = fbmPeriodic(u, v, 241);
        const weave = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 16) * Math.sin(v * Math.PI * 2 * 16);
        if (tileId === 'stroh') {
          const strand = 0.5 + 0.5 * Math.sin((u * 14 + periodicNoise(u, v, 8, 251) * 2) * Math.PI * 2);
          rgb = mixRgb(base, [244, 216, 110], strand * 0.6);
        } else if (tileId === 'dunkelholz') {
          const grain = 0.5 + 0.5 * Math.sin((v * 9 + periodicNoise(u, v, 6, 257) * 1.8) * Math.PI * 2);
          rgb = Math.abs((v * 3) % 1 - 0.5) > 0.47 ? [52, 32, 18] : mixRgb([84, 54, 32], [112, 74, 44], grain);
        } else if (tileId === 'marmor') {
          const vein = Math.abs(periodicNoise(u, v, 5, 263) - 0.5) < 0.03;
          rgb = vein ? [150, 150, 164] : mixRgb([226, 224, 230], [246, 245, 248], n);
        } else if (tileId === 'moos') {
          const stone = fbmPeriodic(u, v, 97);
          rgb = mixRgb(mixRgb([124, 120, 114], [164, 159, 150], stone), [80, 130, 60], periodicNoise(u, v, 7, 269) * 0.9);
        } else if (tileId === 'eis') {
          rgb = mixRgb([150, 206, 236], [212, 240, 252], n);
        } else {
          rgb = mixRgb(base, [Math.min(255, base[0] + 22), Math.min(255, base[1] + 22), Math.min(255, base[2] + 22)], tileId === 'lehm' ? n : weave * 0.6);
          if (tileId !== 'lehm') rgb = mixRgb(rgb, base, 1 - n * 0.3);
        }
      } else if (tileId === 'wegweiser') {
        // Wegweiser: Plankenschild mit dunklem Pfeil nach rechts
        const grain = 0.5 + 0.5 * Math.sin((v * 7 + periodicNoise(u, v, 8, 167) * 2) * Math.PI * 2);
        rgb = mixRgb([186, 138, 84], [214, 168, 108], grain * 0.5);
        const edge = Math.min(u, v, 1 - u, 1 - v);
        if (edge < 0.05) rgb = [120, 82, 46];
        const shaft = u > 0.18 && u < 0.62 && Math.abs(v - 0.5) < 0.07;
        const head = u >= 0.58 && u < 0.84 && Math.abs(v - 0.5) < (0.84 - u) * 0.9;
        if (shaft || head) rgb = [58, 40, 28];
      } else if (tileId === 'erz') {
        // Erz: Stein mit goldenen und blauen Adern
        const n = fbmPeriodic(u, v, 97);
        rgb = mixRgb([124, 120, 114], [164, 159, 150], n);
        const spot = periodicNoise(u, v, 6, 211);
        const spot2 = periodicNoise(u, v, 6, 223);
        if (spot > 0.74) rgb = mixRgb([214, 168, 52], [248, 214, 96], hash2d(Math.floor(u * 24), Math.floor(v * 24), 227));
        else if (spot2 > 0.78) rgb = mixRgb([64, 140, 214], [120, 190, 240], hash2d(Math.floor(u * 24), Math.floor(v * 24), 229));
      } else {
        // stein
        const n = fbmPeriodic(u, v, 97);
        rgb = mixRgb([124, 120, 114], [164, 159, 150], n);
      }

      const off = (py * size + px) * 4;
      buf[off] = rgb[0];
      buf[off + 1] = rgb[1];
      buf[off + 2] = rgb[2];
      buf[off + 3] = alpha;
    }
  }
  return buf;
}

function hasBinary(cmd) {
  try {
    execFileSync('which', [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

let cachedSharp;

async function loadSharp() {
  if (cachedSharp !== undefined) return cachedSharp;
  try {
    const mod = await import('sharp');
    cachedSharp = mod.default ?? mod;
    return cachedSharp;
  } catch {
    try {
      const req = createRequire(import.meta.url);
      const pnpmPath = resolve(ROOT, 'node_modules/.pnpm/node_modules/sharp');
      if (existsSync(pnpmPath)) {
        cachedSharp = req(pnpmPath);
        return cachedSharp;
      }
    } catch {
      // Weiter zu magick / Python Pillow.
    }
  }
  cachedSharp = null;
  return null;
}

async function decodeImageToRgba(filePath, targetSize) {
  const sharp = await loadSharp();
  if (sharp) {
    const buf = await sharp(filePath)
      .ensureAlpha()
      .resize(targetSize, targetSize, { fit: 'fill' })
      .raw()
      .toBuffer();
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const py = [
    'import sys',
    'from PIL import Image',
    'img = Image.open(sys.argv[1]).convert("RGBA").resize((int(sys.argv[2]), int(sys.argv[2])), Image.Resampling.LANCZOS)',
    'sys.stdout.buffer.write(img.tobytes())',
  ].join('\n');
  const raw = execFileSync('python3', ['-c', py, filePath, String(targetSize)], { maxBuffer: 8 * 1024 * 1024 });
  return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
}

async function encodeAtlasWebp(rgba, width, height, outPath, quality) {
  const sharp = await loadSharp();
  if (sharp) {
    await sharp(Buffer.from(rgba), { raw: { width, height, channels: 4 } })
      .webp({ quality, effort: 6 })
      .toFile(outPath);
    return;
  }
  if (hasBinary('magick')) {
    const tmp = mkdtempSync(join(tmpdir(), 'bub-atlas-'));
    const rawPath = join(tmp, 'atlas.rgba');
    try {
      writeFileSync(rawPath, rgba);
      execFileSync('magick', [
        '-size',
        `${width}x${height}`,
        '-depth',
        '8',
        `rgba:${rawPath}`,
        '-quality',
        String(quality),
        '-define',
        'webp:method=6',
        outPath,
      ]);
      return;
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  const py = [
    'import sys',
    'from PIL import Image',
    'w, h, q, out_path = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]',
    'data = sys.stdin.buffer.read()',
    'img = Image.frombytes("RGBA", (w, h), data)',
    'img.save(out_path, format="WEBP", quality=q, method=6)',
  ].join('\n');
  execFileSync('python3', ['-c', py, String(width), String(height), String(quality), outPath], {
    input: Buffer.from(rgba),
  });
}

function findSourceTile(tileId, customDir, onlyProcedural) {
  if (onlyProcedural) return null;
  if (customDir) {
    for (const ext of ['.webp', '.png', '.jpg', '.jpeg']) {
      const candidate = join(customDir, `${tileId}${ext}`);
      if (existsSync(candidate)) return { path: candidate, label: `quelle:${tileId}${ext}` };
    }
  }
  // Fest gewählte, nahtlose Kacheln (120 px) haben Vorrang vor den Vorgaben unten.
  for (const ext of ['.webp', '.png']) {
    const candidate = join(KACHEL_DIR, `${tileId}${ext}`);
    if (existsSync(candidate)) return { path: candidate, label: `kachel:${tileId}${ext}` };
  }
  const preset = MATERIAL_DEFAULTS[tileId];
  if (preset) {
    const candidate = join(TEX_DIR, preset);
    if (existsSync(candidate)) return { path: candidate, label: `textur:${preset}` };
  }
  return null;
}

/**
 * Macht eine Kachel griffiger (ohne Laufzeitkosten): Unscharfmaske mit umlaufendem Rand (bleibt nahtlos), etwas mehr
 * Kontrast um den Kachel-Mittelwert und etwas mehr Sättigung. Einfarbige Kacheln bleiben, wie sie sind.
 */
export function schaerfeKachel(rgba, size, { staerke = 1, kontrast = 1.1, saettigung = 1.1 } = {}) {
  const out = new Uint8Array(rgba);
  const mittel = [0, 0, 0];
  for (let i = 0; i < rgba.length; i += 4) for (let c = 0; c < 3; c += 1) mittel[c] += rgba[i + c] / (size * size);
  const bei = (x, y, c) => rgba[((((y + size) % size) * size + ((x + size) % size)) * 4) + c];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const rgb = [0, 0, 0];
      for (let c = 0; c < 3; c += 1) {
        let weich = 0;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) weich += bei(x + dx, y + dy, c) * (2 - Math.abs(dx)) * (2 - Math.abs(dy));
        const scharf = bei(x, y, c) + (bei(x, y, c) - weich / 16) * staerke;
        rgb[c] = mittel[c] + (scharf - mittel[c]) * kontrast;
      }
      const grau = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
      for (let c = 0; c < 3; c += 1) out[(y * size + x) * 4 + c] = clampByte(grau + (rgb[c] - grau) * saettigung);
    }
  }
  return out;
}

function blitTileWithWrapPadding(atlas, atlasWidth, cellX, cellY, tilePx, paddingPx, innerRgba, innerSize) {
  for (let ly = 0; ly < tilePx; ly += 1) {
    const sy = ((ly - paddingPx) % innerSize + innerSize) % innerSize;
    const dstY = cellY + ly;
    for (let lx = 0; lx < tilePx; lx += 1) {
      const sx = ((lx - paddingPx) % innerSize + innerSize) % innerSize;
      const srcOff = (sy * innerSize + sx) * 4;
      const dstOff = (dstY * atlasWidth + (cellX + lx)) * 4;
      atlas[dstOff] = innerRgba[srcOff];
      atlas[dstOff + 1] = innerRgba[srcOff + 1];
      atlas[dstOff + 2] = innerRgba[srcOff + 2];
      atlas[dstOff + 3] = innerRgba[srcOff + 3];
    }
  }
}

export function verifyAtlasFiles(webpPath = DEFAULT_WEBP, jsonPath = DEFAULT_JSON) {
  if (!existsSync(webpPath)) throw new Error(`Block-Atlas-WebP fehlt: ${webpPath}`);
  if (!existsSync(jsonPath)) throw new Error(`Block-Atlas-JSON fehlt: ${jsonPath}`);

  const head = readFileSync(webpPath).subarray(0, 12);
  if (head.subarray(0, 4).toString('ascii') !== 'RIFF' || head.subarray(8, 12).toString('ascii') !== 'WEBP') {
    throw new Error(`${webpPath} ist keine gültige WebP-Datei.`);
  }
  const sizeKb = statSync(webpPath).size / 1024;
  if (sizeKb > 150) {
    throw new Error(`${webpPath} ist zu groß (${sizeKb.toFixed(1)} KB > 150 KB).`);
  }

  const manifest = JSON.parse(readFileSync(jsonPath, 'utf8'));
  for (const id of DEFAULT_BLOCK_TILES) {
    const entry = manifest.tiles?.[id];
    if (!entry) throw new Error(`Kachel "${id}" fehlt in ${jsonPath}.`);
    if (!(entry.u0 < entry.u1 && entry.v0 < entry.v1)) {
      throw new Error(`Ungültige UVs für "${id}" in ${jsonPath}.`);
    }
  }
  return { manifest, sizeKb: Math.round(sizeKb * 10) / 10 };
}

export async function buildBlockAtlas({
  outputWebp = DEFAULT_WEBP,
  outputJson = DEFAULT_JSON,
  customDir = '',
  tilePx = 128,
  paddingPx = 4,
  cols = 4,
  quality = 84,
  onlyProcedural = false,
  // Texturpaket: fertig gezeichnete Kacheln, die ohne Nachschärfen übernommen werden; der Rest bleibt wie im Atlas.
  packDir = '',
} = {}) {
  const sources = {};
  const probeManifest = computeAtlasManifest(DEFAULT_BLOCK_TILES, { tilePx, paddingPx, cols });
  const { atlasWidth, atlasHeight } = probeManifest;
  const innerSize = tilePx - paddingPx * 2;
  const rgba = new Uint8Array(atlasWidth * atlasHeight * 4);
  // Transparenter dunkler Grund außerhalb belegter Zellen.
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 28;
    rgba[i + 1] = 24;
    rgba[i + 2] = 20;
    rgba[i + 3] = 255;
  }

  for (const tileId of DEFAULT_BLOCK_TILES) {
    const cell = probeManifest.tiles[tileId];
    const gezeichnet = packDir && existsSync(join(packDir, `${tileId}.png`));
    const src = gezeichnet ? { path: join(packDir, `${tileId}.png`), label: `paket:${tileId}` } : findSourceTile(tileId, customDir, onlyProcedural);
    const roh = src ? await decodeImageToRgba(src.path, innerSize) : synthesizeBlockTileRgba(tileId, innerSize);
    const tileRgba = gezeichnet || (BLOCK_COLORS[tileId] && !src) ? roh : schaerfeKachel(roh, innerSize);
    sources[tileId] = src ? src.label : 'prozedural';
    blitTileWithWrapPadding(rgba, atlasWidth, cell.pixelRect[0], cell.pixelRect[1], tilePx, paddingPx, tileRgba, innerSize);
  }

  const manifest = computeAtlasManifest(DEFAULT_BLOCK_TILES, {
    image: basename(outputWebp),
    tilePx,
    paddingPx,
    cols,
    sources,
  });

  mkdirSync(dirname(outputWebp), { recursive: true });
  mkdirSync(dirname(outputJson), { recursive: true });
  await encodeAtlasWebp(rgba, atlasWidth, atlasHeight, outputWebp, quality);
  // Ein Paket hat dasselbe Raster wie der Atlas und braucht keine eigene Beschreibung.
  if (!packDir) writeFileSync(outputJson, `${JSON.stringify(manifest, null, 2)}\n`);
  const bytes = statSync(outputWebp).size;
  return { manifest, bytes, outputWebp, outputJson };
}

async function runCli() {
  const a = parseArgs(process.argv.slice(2));
  if (a.paket) {
    // Texturpaket neu zeichnen und neben den Atlas legen: `--paket sticker` oder `--paket weich`.
    const { renderKacheln } = await import('./sticker-kacheln.mjs');
    const dir = mkdtempSync(join(tmpdir(), 'bub-paket-'));
    try {
      await renderKacheln(dir, a.paket, (a.kachel ? Number(a.kachel) : 128) - 2 * (a.rand ? Number(a.rand) : 4));
      const paket = await buildBlockAtlas({ outputWebp: join(dirname(DEFAULT_WEBP), `block-atlas-${a.paket}.webp`), packDir: dir });
      console.log(`✓ Paket „${a.paket}“: ${paket.outputWebp} (${(paket.bytes / 1024).toFixed(1)} KB)`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    return;
  }

  const outputWebp = resolve(a.ausgabe ?? DEFAULT_WEBP);
  const outputJson = resolve(a.json ?? DEFAULT_JSON);

  if (a.pruefen) {
    const res = verifyAtlasFiles(outputWebp, outputJson);
    console.log(
      `✓ Block-Atlas gültig: ${res.manifest.atlasWidth}×${res.manifest.atlasHeight} px, ${Object.keys(res.manifest.tiles).length} Kacheln, ${res.sizeKb} KB`,
    );
    return;
  }

  const res = await buildBlockAtlas({
    outputWebp,
    outputJson,
    customDir: a.quelle ? resolve(a.quelle) : '',
    tilePx: a.kachel ? Number(a.kachel) : 128,
    paddingPx: a.rand ? Number(a.rand) : 4,
    cols: a.spalten ? Number(a.spalten) : 4,
    quality: a.qualitaet ? Number(a.qualitaet) : 84,
    onlyProcedural: Boolean(a['nur-prozedural']),
  });
  const kb = (res.bytes / 1024).toFixed(1);
  console.log(
    `✓ Block-Atlas erzeugt: ${res.manifest.atlasWidth}×${res.manifest.atlasHeight} px (${res.manifest.tilePx}px Kachel, ${res.manifest.paddingPx}px Rand) → ${kb} KB`,
  );
  console.log(`  WebP: ${res.outputWebp}`);
  console.log(`  JSON: ${res.outputJson}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
