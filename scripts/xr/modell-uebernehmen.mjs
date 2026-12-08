#!/usr/bin/env node
// Modell-Leitung der VR-Taverne (T0, #907): nimmt ein glTF/GLB auf, prüft die Lizenz (nur CC0),
// räumt es auf, fasst Teile gleichen Materials zusammen und komprimiert die Geometrie mit meshopt, legt es unter
// apps/xr/public/modelle/<name>.glb ab und trägt es in apps/xr/modelle.json und THIRD_PARTY.md ein.
//
//   node scripts/xr/modell-uebernehmen.mjs <datei.glb|.gltf> --name hocker --titel "Hocker" \
//     --autor "Poly Haven" --quelle https://polyhaven.com/a/… --lizenz CC0-1.0 [--textur 512] [--max-kb 2048]
//     [--skelett ja] [--animationen idle,walk,sit]
//
// --skelett ja (T4, #911): Figuren mit Knochen – Teile werden nicht zusammengefasst (das zerstört das
// Skelett), nur aufgeräumt und komprimiert. --animationen behält nur die genannten Bewegungen.
//
// --quelle ist eine https-Adresse oder „eigen:<Pfad>“ für selbst Gebautes (das dann unter CC0 steht).
// Texturen (T1, #908): höchstens --textur Bildpunkte Kantenlänge (Standard 1024, für kleine Dinge 512)
// und als WebP (EXT_texture_webp) über ImageMagick (`magick`); Normalen mit höherer Qualität.
// KTX2 bräuchte toktx – die Grafikspeicher-Rechnung steht in docs/vr.md.
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization, KHRTextureTransform, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions';
import { dedup, flatten, join as joinMeshes, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, statSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT_DIR = join(ROOT, 'apps/xr/public/modelle');
const LIST = join(ROOT, 'apps/xr/modelle.json');
const THIRD = join(ROOT, 'THIRD_PARTY.md');
const MARKER = '<!-- vr-modelle: Einträge schreibt scripts/xr/modell-uebernehmen.mjs -->';
export const ALLOWED_FOREIGN_LICENSES = ['CC0-1.0'];
export const ALLOWED_OWN_LICENSES = ['CC0-1.0', 'CC BY-SA 4.0'];

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) out[a.slice(2)] = argv[(i += 1)];
    else out._.push(a);
  }
  return out;
}

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

const a = args(process.argv.slice(2));
const input = a._[0];
if (!input) fail('Eingabedatei fehlt (glb oder gltf).');
for (const key of ['name', 'titel', 'autor', 'quelle', 'lizenz']) if (!a[key]) fail(`--${key} fehlt.`);
if (!/^[a-z0-9][a-z0-9-]*$/.test(a.name)) fail('--name nur aus Kleinbuchstaben, Ziffern und Bindestrich.');
const isOwn = a.quelle.startsWith('eigen:');
const allowed = isOwn ? ALLOWED_OWN_LICENSES : ALLOWED_FOREIGN_LICENSES;
if (!allowed.includes(a.lizenz)) fail(`Lizenz „${a.lizenz}“ ist nicht erlaubt; für ${isOwn ? 'eigene' : 'fremde'} Modelle nur ${allowed.join(', ')} (Entscheidung 7.12.2026, #1457).`);
if (!/^https:\/\/\S+$/.test(a.quelle) && !/^eigen:\S+$/.test(a.quelle)) fail('--quelle muss eine https-Adresse oder „eigen:<Pfad>“ sein.');
const maxKb = Number(a['max-kb'] ?? 2048);
const texturePx = Number(a.textur ?? 1024);
if (![256, 512, 1024, 2048].includes(texturePx)) fail('--textur nur 256, 512, 1024 oder 2048.');

/** Größe der Eingabe samt Begleitdateien (glTF mit .bin und Texturen im selben Ordner). */
function inputSize(path) {
  if (!path.endsWith('.gltf')) return statSync(path).size;
  let sum = 0;
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(dir, e.name));
      else sum += statSync(join(dir, e.name)).size;
    }
  };
  walk(dirname(path));
  return sum;
}

/** Jede Textur auf höchstens `px` verkleinern und als WebP speichern. */
function texturesToWebp(doc, px) {
  const tmp = mkdtempSync(join(tmpdir(), 'bub-textur-'));
  const normals = new Set(doc.getRoot().listMaterials().map((m) => m.getNormalTexture()).filter(Boolean));
  let any = false;
  doc.getRoot().listTextures().forEach((texture, i) => {
    const image = texture.getImage();
    if (!image) return;
    const src = join(tmp, `in-${i}`);
    const out = join(tmp, `out-${i}.webp`);
    writeFileSync(src, image);
    // PNG-Vorlagen sind meist Farbpaletten oder harte Kanten (z. B. Kenney): verlustfrei, sonst verwaschen die Farben.
    const lossless = texture.getMimeType() === 'image/png';
    execFileSync('magick', [src, '-resize', `${px}x${px}>`, ...(lossless ? ['-define', 'webp:lossless=true'] : ['-quality', normals.has(texture) ? '92' : '82']), '-define', 'webp:method=6', out]);
    texture.setImage(readFileSync(out)).setMimeType('image/webp').setURI(`textur-${i}.webp`);
    any = true;
  });
  rmSync(tmp, { recursive: true, force: true });
  if (any) doc.createExtension(EXTTextureWebP).setRequired(true);
}

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization, KHRTextureTransform, KHRMaterialsEmissiveStrength])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(resolve(input));
const before = inputSize(resolve(input));
// flatten + join fassen Teile mit gleichem Material zu einem Körper zusammen: jeder Körper kostet je Auge einen Zeichenaufruf.
if (a.animationen) {
  const keep = new Set(a.animationen.split(','));
  for (const anim of doc.getRoot().listAnimations()) if (!keep.has(anim.getName())) anim.dispose();
  const missing = [...keep].filter((n) => !doc.getRoot().listAnimations().some((x) => x.getName() === n));
  if (missing.length) fail(`Animationen fehlen im Modell: ${missing.join(', ')}`);
}
if (a.skelett === 'ja') await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
else await doc.transform(dedup(), flatten(), joinMeshes(), weld(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
texturesToWebp(doc, texturePx);
doc.getRoot().getAsset().generator = 'Brett & Blatt modell-uebernehmen (glTF Transform)';
mkdirSync(OUT_DIR, { recursive: true });
const file = `${a.name}.glb`;
const target = join(OUT_DIR, file);
const glb = await io.writeBinary(doc);
if (glb.byteLength > maxKb * 1024) fail(`${file} ist ${Math.round(glb.byteLength / 1024)} KB groß, erlaubt sind ${maxKb} KB (Texturen verkleinern oder --max-kb begründet erhöhen).`);
writeFileSync(target, glb);

let triangles = 0;
for (const mesh of doc.getRoot().listMeshes())
  for (const prim of mesh.listPrimitives()) {
    const idx = prim.getIndices();
    triangles += Math.floor((idx ? idx.getCount() : (prim.getAttribute('POSITION')?.getCount() ?? 0)) / 3);
  }

const list = JSON.parse(readFileSync(LIST, 'utf8'));
const entry = { datei: file, titel: a.titel, autor: a.autor, quelle: a.quelle, lizenz: a.lizenz, dreiecke: triangles, ...(a.skelett === 'ja' ? { skelett: true, animationen: doc.getRoot().listAnimations().map((x) => x.getName()) } : {}), uebernommen: new Date().toISOString().slice(0, 10) };
const next = [...list.filter((e) => e.datei !== file), entry].sort((x, y) => x.datei.localeCompare(y.datei));
writeFileSync(LIST, `${JSON.stringify(next, null, 2)}\n`);

const third = readFileSync(THIRD, 'utf8');
if (!third.includes(MARKER)) fail(`Marke für die Modell-Liste fehlt in THIRD_PARTY.md: ${MARKER}`);
const line = `- \`${file}\` – ${a.titel}, ${a.autor}, ${a.quelle.startsWith('eigen:') ? `selbst gebaut (\`${a.quelle.slice(6)}\`)` : a.quelle}, ${a.lizenz}`;
const lines = third.split('\n').filter((l) => !l.startsWith(`- \`${file}\` – `));
const at = lines.indexOf(MARKER);
lines.splice(at + 1, 0, line);
writeFileSync(THIRD, lines.join('\n'));

console.log(`✓ ${file}: ${Math.round(before / 1024)} KB → ${Math.round(glb.byteLength / 1024)} KB, ${triangles} Dreiecke, ${a.lizenz}`);
