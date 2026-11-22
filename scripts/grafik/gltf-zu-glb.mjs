#!/usr/bin/env node
/**
 * Wandelt ein glTF mit eingebettetem Puffer (base64) in eine kompakte GLB-Datei um (#710) und behält dabei nur
 * die genannten Bewegungsabläufe. Alles, worauf danach nichts mehr verweist, fällt aus dem Puffer.
 * Ohne fremde Pakete, damit es überall läuft.
 *
 *   node scripts/grafik/gltf-zu-glb.mjs <ein.gltf> <aus.glb> [Clip,Clip,…]
 */
import fs from 'node:fs';
import path from 'node:path';

const [input, output, keepList] = process.argv.slice(2);
if (!input || !output) {
  console.error('Aufruf: node scripts/grafik/gltf-zu-glb.mjs <ein.gltf> <aus.glb> [Clip,Clip,…]');
  process.exit(1);
}

const gltf = JSON.parse(fs.readFileSync(input, 'utf8'));
const buffers = gltf.buffers.map((b) => {
  if (b.uri?.startsWith('data:')) return Buffer.from(b.uri.slice(b.uri.indexOf(',') + 1), 'base64');
  return fs.readFileSync(path.join(path.dirname(input), b.uri));
});

// Clips auswählen (Namen ohne „Armature|“-Vorsatz vergleichen).
const short = (name) => name.replace(/^.*\|/, '');
if (keepList) {
  const keep = new Set(keepList.split(','));
  gltf.animations = (gltf.animations ?? []).filter((a) => keep.has(short(a.name)));
}
for (const a of gltf.animations ?? []) a.name = short(a.name);

// Verwendete Accessoren sammeln.
const usedAccessors = new Set();
for (const mesh of gltf.meshes ?? [])
  for (const prim of mesh.primitives) {
    Object.values(prim.attributes).forEach((i) => usedAccessors.add(i));
    if (prim.indices !== undefined) usedAccessors.add(prim.indices);
    for (const target of prim.targets ?? []) Object.values(target).forEach((i) => usedAccessors.add(i));
  }
for (const skin of gltf.skins ?? []) if (skin.inverseBindMatrices !== undefined) usedAccessors.add(skin.inverseBindMatrices);
for (const anim of gltf.animations ?? [])
  for (const s of anim.samplers) {
    usedAccessors.add(s.input);
    usedAccessors.add(s.output);
  }

// Neu nummerieren: Accessoren, dann BufferViews.
const accessorMap = new Map();
const accessors = [];
[...usedAccessors].sort((a, b) => a - b).forEach((old) => {
  accessorMap.set(old, accessors.length);
  accessors.push(gltf.accessors[old]);
});
const usedViews = new Set(accessors.map((a) => a.bufferView).filter((v) => v !== undefined));
for (const img of gltf.images ?? []) if (img.bufferView !== undefined) usedViews.add(img.bufferView);

const chunks = [];
let offset = 0;
const viewMap = new Map();
const views = [];
[...usedViews].sort((a, b) => a - b).forEach((old) => {
  const view = { ...gltf.bufferViews[old] };
  const data = buffers[view.buffer].subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
  const pad = (4 - (offset % 4)) % 4;
  if (pad) chunks.push(Buffer.alloc(pad));
  offset += pad;
  view.buffer = 0;
  view.byteOffset = offset;
  chunks.push(data);
  offset += data.length;
  viewMap.set(old, views.length);
  views.push(view);
});

for (const a of accessors) if (a.bufferView !== undefined) a.bufferView = viewMap.get(a.bufferView);
for (const img of gltf.images ?? []) if (img.bufferView !== undefined) img.bufferView = viewMap.get(img.bufferView);
const remap = (i) => accessorMap.get(i);
for (const mesh of gltf.meshes ?? [])
  for (const prim of mesh.primitives) {
    for (const k of Object.keys(prim.attributes)) prim.attributes[k] = remap(prim.attributes[k]);
    if (prim.indices !== undefined) prim.indices = remap(prim.indices);
    for (const target of prim.targets ?? []) for (const k of Object.keys(target)) target[k] = remap(target[k]);
  }
for (const skin of gltf.skins ?? []) if (skin.inverseBindMatrices !== undefined) skin.inverseBindMatrices = remap(skin.inverseBindMatrices);
for (const anim of gltf.animations ?? [])
  for (const s of anim.samplers) {
    s.input = remap(s.input);
    s.output = remap(s.output);
  }

const bin = Buffer.concat(chunks);
gltf.accessors = accessors;
gltf.bufferViews = views;
gltf.buffers = [{ byteLength: bin.length }];
gltf.asset = { ...gltf.asset, generator: `${gltf.asset?.generator ?? ''} · gltf-zu-glb (Brett & Blatt)`.trim() };

const json = Buffer.from(JSON.stringify(gltf), 'utf8');
const jsonPad = Buffer.alloc((4 - (json.length % 4)) % 4, 0x20);
const binPad = Buffer.alloc((4 - (bin.length % 4)) % 4, 0);
const jsonChunk = Buffer.concat([json, jsonPad]);
const binChunk = Buffer.concat([bin, binPad]);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8);
const chunkHeader = (length, type) => {
  const h = Buffer.alloc(8);
  h.writeUInt32LE(length, 0);
  h.writeUInt32LE(type, 4);
  return h;
};
fs.writeFileSync(output, Buffer.concat([header, chunkHeader(jsonChunk.length, 0x4e4f534a), jsonChunk, chunkHeader(binChunk.length, 0x004e4942), binChunk]));
console.log(`${path.basename(output)}: ${(fs.statSync(output).size / 1024).toFixed(0)} KB, Clips: ${(gltf.animations ?? []).map((a) => a.name).join(', ')}`);
