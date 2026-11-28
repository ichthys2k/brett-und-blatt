#!/usr/bin/env node
// Lightmaps der VR-Taverne neu backen (T1, #908) – ein Befehl für alle Schritte:
//   1. Lichtszene aus dem Raumplan (scripts/xr/lichtszene.mjs)
//   2. Backen in Blender mit Cycles (scripts/xr/licht-backen.py; Blender ≥ 4.2 im PATH oder BLENDER=…)
//   3. Atlas als WebP nach apps/xr/public/licht/taverne.webp, Faktor nach apps/xr/src/licht.json
//
//   node scripts/xr/licht-backen.mjs [Proben, Standard 1024]
//
// Nach jeder Änderung an Raum, Möbeln oder Lichtern in apps/xr/src/world.ts neu backen;
// tests/xr-licht.test.ts prüft, dass der Atlas zum Raumplan passt.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const samples = process.argv[2] ?? '1024';
const blender = process.env.BLENDER ?? 'blender';
const tmp = mkdtempSync(join(tmpdir(), 'bub-licht-'));
const sceneFile = join(tmp, 'lichtszene.json');
const png = join(tmp, 'taverne.png');

execFileSync('node', [join(ROOT, 'scripts/xr/lichtszene.mjs'), sceneFile], { stdio: 'inherit' });
const started = Date.now();
execFileSync(blender, ['-b', '--factory-startup', '-P', join(ROOT, 'scripts/xr/licht-backen.py'), '--', sceneFile, png, samples], { stdio: ['ignore', 'inherit', 'inherit'] });
const out = join(ROOT, 'apps/xr/public/licht');
mkdirSync(out, { recursive: true });
execFileSync('magick', [png, '-quality', '90', '-define', 'webp:method=6', join(out, 'taverne.webp')]);
const meta = JSON.parse(readFileSync(png.replace(/\.png$/, '.json'), 'utf8'));
// Prüfsumme der Lichtszene: Der Test merkt so, wenn der Raumplan geändert, aber nicht neu gebacken wurde.
const szene = createHash('sha256').update(readFileSync(sceneFile)).digest('hex').slice(0, 16);
writeFileSync(join(ROOT, 'apps/xr/src/licht.json'), `${JSON.stringify({ faktor: Number(meta.faktor.toFixed(5)), proben: Number(samples), groesse: meta.groesse, szene, gebacken: new Date().toISOString().slice(0, 10) }, null, 2)}\n`);
rmSync(tmp, { recursive: true, force: true });
console.log(`✓ Lichtatlas apps/xr/public/licht/taverne.webp (${Math.round((Date.now() - started) / 1000)} s, Faktor ${meta.faktor.toFixed(4)})`);
