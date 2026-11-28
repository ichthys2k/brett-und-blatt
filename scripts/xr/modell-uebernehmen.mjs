#!/usr/bin/env node
// Modell-Leitung der VR-Taverne (T0, #907): nimmt ein glTF/GLB auf, prüft die Lizenz (nur CC0),
// räumt es auf, fasst Teile gleichen Materials zusammen und komprimiert die Geometrie mit meshopt, legt es unter
// apps/xr/public/modelle/<name>.glb ab und trägt es in apps/xr/modelle.json und THIRD_PARTY.md ein.
//
//   node scripts/xr/modell-uebernehmen.mjs <datei.glb|.gltf> --name hocker --titel "Hocker" \
//     --autor "Poly Haven" --quelle https://polyhaven.com/a/… --lizenz CC0-1.0 [--max-kb 2048]
//
// --quelle ist eine https-Adresse oder „eigen:<Pfad>“ für selbst Gebautes (das dann unter CC0 steht).
// Texturen bleiben, wie sie sind (KTX2 braucht toktx bzw. sharp; kommt mit T1, wenn nötig) – die
// Größengrenze verhindert, dass große Texturen unbemerkt ins Repo kommen.
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization, KHRTextureTransform, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions';
import { dedup, flatten, join as joinMeshes, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { readFileSync, writeFileSync, statSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT_DIR = join(ROOT, 'apps/xr/public/modelle');
const LIST = join(ROOT, 'apps/xr/modelle.json');
const THIRD = join(ROOT, 'THIRD_PARTY.md');
const MARKER = '<!-- vr-modelle: Einträge schreibt scripts/xr/modell-uebernehmen.mjs -->';
export const ALLOWED_LICENSES = ['CC0-1.0'];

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
if (!ALLOWED_LICENSES.includes(a.lizenz)) fail(`Lizenz „${a.lizenz}“ ist nicht erlaubt; nur ${ALLOWED_LICENSES.join(', ')} (Entscheidung 28.11.2026, docs/spiele/vr-taverne.md).`);
if (!/^https:\/\/\S+$/.test(a.quelle) && !/^eigen:\S+$/.test(a.quelle)) fail('--quelle muss eine https-Adresse oder „eigen:<Pfad>“ sein.');
const maxKb = Number(a['max-kb'] ?? 2048);

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization, KHRTextureTransform, KHRMaterialsEmissiveStrength])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(resolve(input));
const before = statSync(resolve(input)).size;
// flatten + join fassen Teile mit gleichem Material zu einem Körper zusammen: jeder Körper kostet je Auge einen Zeichenaufruf.
await doc.transform(dedup(), flatten(), joinMeshes(), weld(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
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
const entry = { datei: file, titel: a.titel, autor: a.autor, quelle: a.quelle, lizenz: a.lizenz, dreiecke: triangles, uebernommen: new Date().toISOString().slice(0, 10) };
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
