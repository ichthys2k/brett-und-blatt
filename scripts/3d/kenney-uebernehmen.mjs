#!/usr/bin/env node
// Übernimmt Modelle eines Kenney-Pakets (CC0) in den Kenney-Baukasten `packages/kenney3d` (#1851).
//
// Aufruf:
//   node scripts/3d/kenney-uebernehmen.mjs <kit-ordner> <kit-slug> [modell …] [--abgerufen JJJJ-MM-TT]
//
// <kit-ordner> ist der entpackte Kenney-Download (mit `Models/GLB format/`) oder direkt ein Ordner mit .glb-Dateien.
// Ohne Modellnamen kommen alle GLBs des Pakets, sonst nur die genannten (Name ohne `.glb`). Das Skript
//   - kopiert die GLBs nach packages/kenney3d/src/kits/<kit-slug>/ und den Ordner `Textures/` daneben, sodass die
//     relativen Verweise der GLBs (`Textures/colormap.png`) stimmen,
//   - liest je Modell die Achsen-Box aus den POSITION-Accessoren samt Knoten-Transformationen (nur JSON-Teil der GLB,
//     es wird nichts aus dem Paket ausgeführt),
//   - pflegt das Manifest packages/kenney3d/src/kits.json (Quelle, Lizenz CC0-1.0, Abrufdatum, Boxen) und
//   - schreibt packages/kenney3d/src/urls.ts neu (je Modell ein statisches `new URL(…)`, damit Vite die Dateien bündelt).
// Unterstützt nur GLB (kein .gltf mit getrennter .bin); Pakete wie das Nature Kit vorher nach GLB wandeln.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PKG = join(ROOT, 'packages/kenney3d/src');
const KITS_DIR = join(PKG, 'kits');
const MANIFEST = join(PKG, 'kits.json');
const URLS = join(PKG, 'urls.ts');
const MAX_BYTES = 1024 * 1024;
const NAME_RE = /^[a-z0-9][a-z0-9_-]*$/;
const MODEL_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/;

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) out[a.slice(2, eq)] = a.slice(eq + 1);
      else out[a.slice(2)] = argv[(i += 1)];
    } else out._.push(a);
  }
  return out;
}

/** Liest den JSON-Teil einer GLB-Datei (Kopf, erster Chunk). */
export function readGlbJson(buf) {
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67) throw new Error('keine GLB-Datei');
  const len = buf.readUInt32LE(12);
  const type = buf.readUInt32LE(16);
  if (type !== 0x4e4f534a) throw new Error('erster Chunk ist kein JSON');
  return JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** Spaltenweise 4×4-Matrizen wie in glTF. */
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) for (let k = 0; k < 4; k += 1) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}

function localMatrix(node) {
  if (Array.isArray(node.matrix) && node.matrix.length === 16) return node.matrix;
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

function apply(m, p) {
  return [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
}

/** Achsen-Box (min/max) aller Dreiecksnetze der Standardszene samt Knoten-Transformationen. */
export function glbBox(json) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const visit = (index, parent, depth) => {
    if (depth > 64) throw new Error('Knoten zu tief verschachtelt');
    const node = json.nodes?.[index];
    if (!node) return;
    const m = mul(parent, localMatrix(node));
    if (node.mesh !== undefined) {
      for (const prim of json.meshes?.[node.mesh]?.primitives ?? []) {
        const acc = json.accessors?.[prim.attributes?.POSITION];
        if (!acc?.min || !acc?.max) continue;
        for (let i = 0; i < 8; i += 1) {
          const p = apply(m, [i & 1 ? acc.max[0] : acc.min[0], i & 2 ? acc.max[1] : acc.min[1], i & 4 ? acc.max[2] : acc.min[2]]);
          for (let k = 0; k < 3; k += 1) {
            min[k] = Math.min(min[k], p[k]);
            max[k] = Math.max(max[k], p[k]);
          }
        }
      }
    }
    for (const child of node.children ?? []) visit(child, m, depth + 1);
  };
  const scene = json.scenes?.[json.scene ?? 0];
  for (const n of scene?.nodes ?? []) visit(n, IDENTITY, 0);
  if (!Number.isFinite(min[0])) throw new Error('keine Positionsdaten');
  const round = (v) => Math.round(v * 10000) / 10000 || 0;
  return { min: min.map(round), max: max.map(round) };
}

/** Externe Dateien, auf die die GLB verweist (nur relative Pfade, keine Daten-URLs). */
function externalUris(json) {
  return [...(json.images ?? []), ...(json.buffers ?? [])]
    .map((x) => x.uri)
    .filter((u) => typeof u === 'string' && !u.startsWith('data:'));
}

function kitTitle(kitDir, slug) {
  const lic = join(kitDir, 'License.txt');
  if (existsSync(lic)) {
    const m = /^\s*(.+?)\s*\(([\d.]+)\)\s*$/m.exec(readFileSync(lic, 'utf8'));
    if (m) return { name: m[1], version: m[2] };
  }
  return { name: slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) };
}

function findGlbDir(kitDir) {
  const std = join(kitDir, 'Models', 'GLB format');
  if (existsSync(std)) return std;
  if (readdirSync(kitDir).some((f) => f.endsWith('.glb'))) return kitDir;
  fail(`Kein Ordner „Models/GLB format“ und keine .glb-Dateien in ${kitDir} (nur GLB wird unterstützt).`);
}

function writeUrls(manifest) {
  const lines = [
    '// Erzeugt von scripts/3d/kenney-uebernehmen.mjs – nicht von Hand ändern.',
    '// Je Datei ein statisches `new URL(…)`, damit Vite GLBs und Texturen als Asset bündelt (wie tisch3d/src/figures/catalog.ts).',
    '',
    'export interface KenneyKitUrls {',
    '  /** Relativer Pfad in der GLB (z. B. `Textures/colormap.png`) → gebündelte Adresse. */',
    '  textures: Readonly<Record<string, string>>;',
    '  models: Readonly<Record<string, string>>;',
    '}',
    '',
    'export const KENNEY_URLS: Readonly<Record<string, KenneyKitUrls>> = {',
  ];
  for (const slug of Object.keys(manifest.kits).sort()) {
    const kit = manifest.kits[slug];
    lines.push(`  '${slug}': {`);
    lines.push('    textures: {');
    for (const t of kit.textures) lines.push(`      '${t}': new URL('./kits/${slug}/${t}', import.meta.url).href,`);
    lines.push('    },');
    lines.push('    models: {');
    for (const m of Object.keys(kit.models).sort()) lines.push(`      '${m}': new URL('./kits/${slug}/${m}.glb', import.meta.url).href,`);
    lines.push('    },');
    lines.push('  },');
  }
  lines.push('};', '');
  writeFileSync(URLS, lines.join('\n'));
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const [kitArg, slug, ...wanted] = args._;
  if (!kitArg || !slug) fail('Aufruf: node scripts/3d/kenney-uebernehmen.mjs <kit-ordner> <kit-slug> [modell …] [--abgerufen JJJJ-MM-TT]');
  if (!NAME_RE.test(slug)) fail(`Ungültiger Kit-Slug „${slug}“ (nur a–z, 0–9, -).`);
  const kitDir = resolve(kitArg);
  if (!existsSync(kitDir)) fail(`Ordner fehlt: ${kitDir}`);
  const retrieved = args.abgerufen ?? new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(retrieved)) fail('--abgerufen erwartet JJJJ-MM-TT');

  const lic = join(kitDir, 'License.txt');
  if (existsSync(lic) && !/CC0|Creative Commons Zero/i.test(readFileSync(lic, 'utf8'))) fail('License.txt nennt nicht CC0 – nur CC0-Pakete übernehmen.');

  const glbDir = findGlbDir(kitDir);
  const all = readdirSync(glbDir).filter((f) => f.endsWith('.glb')).map((f) => basename(f, '.glb')).sort();
  const names = wanted.length > 0 ? wanted.map((w) => w.replace(/\.glb$/, '')) : all;
  const missing = names.filter((n) => !all.includes(n));
  if (missing.length > 0) fail(`Modelle fehlen im Paket: ${missing.join(', ')}`);

  const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : { kits: {} };
  const title = kitTitle(kitDir, slug);
  const prev = manifest.kits[slug];
  const kit = {
    name: title.name,
    ...(title.version ? { version: title.version } : {}),
    source: `https://kenney.nl/assets/${slug}`,
    license: 'CC0-1.0',
    author: 'Kenney (www.kenney.nl)',
    retrieved,
    textures: prev?.textures ?? [],
    models: { ...(prev?.models ?? {}) },
  };
  const outDir = join(KITS_DIR, slug);
  mkdirSync(outDir, { recursive: true });

  const textures = new Set(kit.textures);
  let bytes = 0;
  const skipped = [];
  for (const name of names) {
    if (!MODEL_RE.test(name)) {
      skipped.push(name);
      continue;
    }
    const src = join(glbDir, `${name}.glb`);
    const size = statSync(src).size;
    if (size > MAX_BYTES) {
      skipped.push(`${name} (${Math.round(size / 1024)} KB)`);
      continue;
    }
    const buf = readFileSync(src);
    const json = readGlbJson(buf);
    for (const uri of externalUris(json)) {
      const rel = decodeURIComponent(uri);
      if (rel.includes('..') || rel.startsWith('/') || !/^[\w./-]+$/.test(rel)) fail(`${name}: verdächtiger Verweis „${uri}“`);
      const from = join(glbDir, rel);
      if (!existsSync(from)) fail(`${name}: verweist auf fehlende Datei ${rel}`);
      if (statSync(from).size > MAX_BYTES) fail(`${name}: ${rel} ist größer als 1 MB`);
      mkdirSync(dirname(join(outDir, rel)), { recursive: true });
      copyFileSync(from, join(outDir, rel));
      textures.add(rel);
    }
    copyFileSync(src, join(outDir, `${name}.glb`));
    kit.models[name] = { ...glbBox(json), bytes: size };
    bytes += size;
  }
  kit.textures = [...textures].sort();
  kit.models = Object.fromEntries(Object.entries(kit.models).sort(([a], [b]) => a.localeCompare(b)));
  manifest.kits[slug] = kit;
  manifest.kits = Object.fromEntries(Object.entries(manifest.kits).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  writeUrls(manifest);

  console.log(`✓ ${slug}: ${names.length - skipped.length} Modelle übernommen (${Math.round(bytes / 1024)} KB), Texturen: ${kit.textures.join(', ') || 'keine'}`);
  if (skipped.length > 0) console.log(`  übersprungen: ${skipped.join(', ')}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
