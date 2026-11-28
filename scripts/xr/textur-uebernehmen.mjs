#!/usr/bin/env node
// Kacheltexturen der VR-Taverne (T1, #908): nimmt Farbe, Normalen (GL) und ARM (Verdeckung,
// Rauheit, Metall) einer CC0-Textur, verkleinert sie und legt sie als WebP unter
// apps/xr/public/texturen/<name>-{farbe,normal,arm}.webp ab; Eintrag in apps/xr/texturen.json und
// THIRD_PARTY.md (gleiche Liste wie die Modelle).
//
//   node scripts/xr/textur-uebernehmen.mjs <ordner> --name dielen --titel "…" --autor "…" \
//     --quelle https://polyhaven.com/a/… --lizenz CC0-1.0 [--px 1024]
//
// Im Ordner werden Dateien mit „_Diffuse_“/„_diff_“, „_nor_gl_“ und „_arm_“ im Namen gesucht.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT_DIR = join(ROOT, 'apps/xr/public/texturen');
const LIST = join(ROOT, 'apps/xr/texturen.json');
const THIRD = join(ROOT, 'THIRD_PARTY.md');
const MARKER = '<!-- vr-modelle: Einträge schreibt scripts/xr/modell-uebernehmen.mjs -->';

const fail = (m) => {
  console.error(`✗ ${m}`);
  process.exit(1);
};
const argv = process.argv.slice(2);
const a = { _: [] };
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i].startsWith('--')) a[argv[i].slice(2)] = argv[(i += 1)];
  else a._.push(argv[i]);
}
const dir = a._[0];
if (!dir) fail('Ordner fehlt.');
for (const key of ['name', 'titel', 'autor', 'quelle', 'lizenz']) if (!a[key]) fail(`--${key} fehlt.`);
if (a.lizenz !== 'CC0-1.0') fail(`Lizenz „${a.lizenz}“ ist nicht erlaubt; nur CC0-1.0.`);
if (!/^[a-z0-9][a-z0-9-]*$/.test(a.name)) fail('--name nur aus Kleinbuchstaben, Ziffern und Bindestrich.');
if (!/^https:\/\/\S+$/.test(a.quelle)) fail('--quelle muss eine https-Adresse sein.');
const px = Number(a.px ?? 1024);

const files = readdirSync(dir);
const find = (re) => files.find((f) => re.test(f));
const maps = { farbe: find(/_(Diffuse|diff)_/i), normal: find(/_nor_gl_/i), arm: find(/_arm_/i) };
if (!maps.farbe) fail('Keine Farbtextur gefunden.');

mkdirSync(OUT_DIR, { recursive: true });
const written = [];
for (const [kind, file] of Object.entries(maps)) {
  if (!file) continue;
  const out = join(OUT_DIR, `${a.name}-${kind}.webp`);
  execFileSync('magick', [join(dir, file), '-resize', `${px}x${px}>`, '-quality', kind === 'normal' ? '92' : '82', '-define', 'webp:method=6', out]);
  written.push({ datei: `${a.name}-${kind}.webp`, kb: Math.round(statSync(out).size / 1024) });
}

const list = JSON.parse(readFileSync(LIST, 'utf8'));
const entry = { name: a.name, dateien: written.map((w) => w.datei), titel: a.titel, autor: a.autor, quelle: a.quelle, lizenz: a.lizenz, px, uebernommen: new Date().toISOString().slice(0, 10) };
writeFileSync(LIST, `${JSON.stringify([...list.filter((e) => e.name !== a.name), entry].sort((x, y) => x.name.localeCompare(y.name)), null, 2)}\n`);

const third = readFileSync(THIRD, 'utf8');
if (!third.includes(MARKER)) fail('Marke für die Modell-Liste fehlt in THIRD_PARTY.md.');
const line = `- \`texturen/${a.name}-*.webp\` – ${a.titel}, ${a.autor}, ${a.quelle}, ${a.lizenz}`;
const lines = third.split('\n').filter((l) => !l.startsWith(`- \`texturen/${a.name}-*.webp\` – `));
lines.splice(lines.indexOf(MARKER) + 1, 0, line);
writeFileSync(THIRD, lines.join('\n'));
console.log(`✓ ${a.name}: ${written.map((w) => `${w.datei} ${w.kb} KB`).join(', ')}`);
