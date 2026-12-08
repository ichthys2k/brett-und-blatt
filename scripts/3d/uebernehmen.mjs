#!/usr/bin/env node
// Übernimmt eine gewählte 3D-Spielfigur ins öffentliche Repo (packages/tisch3d/src/figures/modelle/<satz>/<name>.glb)
// und archiviert Vorlagebild, Rohmodell und .blend im privaten Repo ../brett-und-blatt-grafik/originale/3d/<satz>/.
// Bricht ohne privates Repo sofort ab (wie scripts/grafik/uebernehmen.mjs).
//
// Aufruf:
//   node scripts/3d/uebernehmen.mjs \
//     --satz ludo --name kegel --variante 1 \
//     --titel "Spielfigur Kegel (Nicht ärgern!)" \
//     [--lizenz "CC BY-SA 4.0"] [--autor "Brett & Blatt (Cornelius Lipponer)"] \
//     [--werkzeuge "FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform"] \
//     [--textur 512] [--max-kb 150] [--max-dreiecke 3000]
//
// Alternativ mit expliziten Dateien:
//   --glb <pfad> [--lod1 <pfad>] [--vorlage <pfad>] [--roh <pfad>] [--blend <pfad>] [--meta <pfad>]

import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization, KHRTextureTransform } from '@gltf-transform/extensions';
import { dedup, flatten, join as joinMeshes, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT_BASE = join(ROOT, 'packages/tisch3d/src/figures/modelle');
const LIST = join(ROOT, 'packages/tisch3d/src/figures/modelle.json');
const THIRD = join(ROOT, 'THIRD_PARTY.md');
const MARKER = '<!-- 3d-figuren: Einträge schreibt scripts/3d/uebernehmen.mjs -->';
const ORIGINALE_DEFAULT = resolve(ROOT, '../brett-und-blatt-grafik/originale');
const ALLOWED_OWN_LICENSES = ['CC BY-SA 4.0', 'CC0-1.0'];
const ALLOWED_FOREIGN_LICENSES = ['CC0-1.0'];

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) out[a.slice(2, eq)] = a.slice(eq + 1);
      else out[a.slice(2)] = argv[(i += 1)];
    } else {
      out._.push(a);
    }
  }
  return out;
}

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

function originaleOrdnerOderAbbruch() {
  const dir = process.env.GRAFIK_ORIGINALE_DIR ? resolve(process.env.GRAFIK_ORIGINALE_DIR) : ORIGINALE_DEFAULT;
  if (!existsSync(dir)) {
    fail(
      `Privates Grafik-Repo fehlt (${dir}). Originale (Vorlagebild, Rohmodell, .blend) müssen dort archiviert werden. ` +
        `Repo neben brett-und-blatt auschecken oder GRAFIK_ORIGINALE_DIR setzen.`,
    );
  }
  return dir;
}

function texturesToWebp(doc, px, quality = 78) {
  const tmp = mkdtempSync(join(tmpdir(), 'bub-3d-tex-'));
  const normals = new Set(doc.getRoot().listMaterials().map((m) => m.getNormalTexture()).filter(Boolean));
  let any = false;
  doc.getRoot().listTextures().forEach((texture, i) => {
    const image = texture.getImage();
    if (!image) return;
    const src = join(tmp, `in-${i}`);
    const out = join(tmp, `out-${i}.webp`);
    writeFileSync(src, image);
    const q = normals.has(texture) ? '88' : String(quality);
    execFileSync('magick', [src, '-resize', `${px}x${px}>`, '-quality', q, '-define', 'webp:method=6', out]);
    texture.setImage(readFileSync(out)).setMimeType('image/webp').setURI(`textur-${i}.webp`);
    any = true;
  });
  rmSync(tmp, { recursive: true, force: true });
  if (any) doc.createExtension(EXTTextureWebP).setRequired(true);
}

function countTriangles(doc) {
  let triangles = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      triangles += Math.floor((idx ? idx.getCount() : (prim.getAttribute('POSITION')?.getCount() ?? 0)) / 3);
    }
  }
  return triangles;
}

export async function compressGlb(inputPath, outputPath, { texturePx = 512, quality = 78 } = {}) {
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization, KHRTextureTransform])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(resolve(inputPath));
  await doc.transform(dedup(), flatten(), joinMeshes(), weld(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  texturesToWebp(doc, texturePx, quality);
  doc.getRoot().getAsset().generator = 'Brett & Blatt scripts/3d/uebernehmen.mjs (glTF Transform)';
  const glb = await io.writeBinary(doc);
  mkdirSync(dirname(resolve(outputPath)), { recursive: true });
  writeFileSync(resolve(outputPath), glb);
  return { bytes: glb.byteLength, triangles: countTriangles(doc) };
}

async function runCli() {
  const a = parseArgs(process.argv.slice(2));
  const satz = a.satz;
  const name = a.name;
  const titel = a.titel;
  if (!satz || !name || !titel) fail('Pflichtangaben: --satz <satz> --name <name> --titel "<Titel>"');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(satz)) fail('--satz nur aus Kleinbuchstaben, Ziffern und Bindestrich.');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) fail('--name nur aus Kleinbuchstaben, Ziffern und Bindestrich.');

  const quelle = a.quelle ?? `eigen:originale/3d/${satz}/${name}`;
  const isOwn = quelle.startsWith('eigen:');
  const lizenz = a.lizenz ?? (isOwn ? 'CC BY-SA 4.0' : 'CC0-1.0');
  const allowed = isOwn ? ALLOWED_OWN_LICENSES : ALLOWED_FOREIGN_LICENSES;
  if (!allowed.includes(lizenz)) {
    fail(`Lizenz „${lizenz}“ ist für ${isOwn ? 'eigene' : 'fremde'} 3D-Modelle nicht erlaubt (erlaubt: ${allowed.join(', ')}).`);
  }

  // Erst privates Repo prüfen, dann irgendetwas schreiben.
  const originale = originaleOrdnerOderAbbruch();

  const rohDir = a.variante ? join(ROOT, 'grafik-roh/3d', satz, name) : null;
  const v = a.variante;
  const glbInput = a.glb ?? (rohDir ? join(rohDir, `v${v}-lod0.glb`) : null);
  const lod1Input = a.lod1 ?? (rohDir && existsSync(join(rohDir, `v${v}-lod1.glb`)) ? join(rohDir, `v${v}-lod1.glb`) : null);
  const vorlageInput = a.vorlage ?? (rohDir ? join(rohDir, `v${v}-vorlage.png`) : null);
  const rohInput = a.roh ?? (rohDir ? join(rohDir, `v${v}-roh.glb`) : null);
  const blendInput = a.blend ?? (rohDir ? join(rohDir, `v${v}.blend`) : null);
  const metaInput = a.meta ?? (rohDir ? join(rohDir, `v${v}.meta.json`) : null);

  if (!glbInput || !existsSync(glbInput)) fail(`Aufbereitetes GLB fehlt: ${glbInput ?? '(nicht angegeben)'}`);
  if (isOwn) {
    for (const [label, path] of [
      ['Vorlagebild', vorlageInput],
      ['Rohmodell', rohInput],
      ['Blender-Datei', blendInput],
    ]) {
      if (!path || !existsSync(path)) fail(`${label} für Original-Archiv fehlt: ${path ?? '(nicht angegeben)'}`);
    }
  }

  const maxKb = Number(a['max-kb'] ?? 150);
  const maxTris = Number(a['max-dreiecke'] ?? 3000);
  const texturePx = Number(a.textur ?? 512);
  const targetRel = `${satz}/${name}.glb`;
  const targetAbs = join(OUT_BASE, targetRel);

  // Verdichten; falls über Budget, WebP-Qualität stufenweise senken (78 → 68 → 55)
  let res = await compressGlb(glbInput, targetAbs, { texturePx, quality: 78 });
  for (const q of [68, 55]) {
    if (res.bytes <= maxKb * 1024) break;
    res = await compressGlb(glbInput, targetAbs, { texturePx, quality: q });
  }
  if (res.bytes > maxKb * 1024) {
    rmSync(targetAbs, { force: true });
    fail(`${targetRel} ist ${Math.ceil(res.bytes / 1024)} KB groß, erlaubt sind ${maxKb} KB.`);
  }
  if (res.triangles > maxTris) {
    rmSync(targetAbs, { force: true });
    fail(`${targetRel} hat ${res.triangles} Dreiecke, erlaubt sind ${maxTris}.`);
  }

  let lod1Rel = null;
  let lod1Info = null;
  if (lod1Input && existsSync(lod1Input)) {
    lod1Rel = `${satz}/${name}-lod1.glb`;
    lod1Info = await compressGlb(lod1Input, join(OUT_BASE, lod1Rel), { texturePx: Math.min(texturePx, 256), quality: 70 });
  }

  // Originale ins private Repo kopieren
  const origTargetDir = join(originale, '3d', satz, name);
  mkdirSync(origTargetDir, { recursive: true });
  if (vorlageInput && existsSync(vorlageInput)) copyFileSync(vorlageInput, join(origTargetDir, `${name}-vorlage.png`));
  if (rohInput && existsSync(rohInput)) copyFileSync(rohInput, join(origTargetDir, `${name}-roh.glb`));
  if (blendInput && existsSync(blendInput)) copyFileSync(blendInput, join(origTargetDir, `${name}.blend`));

  const meta = metaInput && existsSync(metaInput) ? JSON.parse(readFileSync(metaInput, 'utf8')) : {};
  const autor = a.autor ?? 'Brett & Blatt (Cornelius Lipponer)';
  const werkzeuge = a.werkzeuge ?? 'FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform';

  const list = existsSync(LIST) ? JSON.parse(readFileSync(LIST, 'utf8')) : [];
  const entry = {
    schluessel: `${satz}.${name}`,
    datei: targetRel,
    ...(lod1Rel ? { lod1: lod1Rel, lod1Dreiecke: lod1Info.triangles } : {}),
    titel,
    autor,
    quelle,
    werkzeuge,
    lizenz,
    dreiecke: res.triangles,
    groesseKb: Math.round((res.bytes / 1024) * 10) / 10,
    hoeheMeter: meta.hoeheMeter ?? 0.045,
    kollision: meta.kollision ?? { form: 'cylinder', halbhoehe: 0.0225, radius: 0.014 },
    uebernommen: new Date().toISOString().slice(0, 10),
  };
  const next = [...list.filter((e) => e.datei !== targetRel), entry].sort((x, y) => x.datei.localeCompare(y.datei));
  mkdirSync(dirname(LIST), { recursive: true });
  writeFileSync(LIST, `${JSON.stringify(next, null, 2)}\n`);

  const third = readFileSync(THIRD, 'utf8');
  if (!third.includes(MARKER)) fail(`Marke für die 3D-Figuren-Liste fehlt in THIRD_PARTY.md: ${MARKER}`);
  const line = `- \`${targetRel}\` – ${titel}, ${autor}, ${werkzeuge}, ${lizenz}`;
  const lines = third.split('\n').filter((l) => !l.startsWith(`- \`${targetRel}\` – `));
  const at = lines.indexOf(MARKER);
  lines.splice(at + 1, 0, line);
  writeFileSync(THIRD, lines.join('\n'));

  console.log(
    `✓ ${targetRel}: ${Math.round(statSync(glbInput).size / 1024)} KB → ${entry.groesseKb} KB, ${res.triangles} Dreiecke, ${lizenz}`,
  );
  console.log(`  Originale archiviert: ${origTargetDir}`);
  console.log(`  Im privaten Repo committen: cd ${resolve(originale, '..')} && git add -A && git commit -m "3D-Original: ${satz}/${name}" && git push`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli().catch((err) => fail(err?.message ?? String(err)));
}
