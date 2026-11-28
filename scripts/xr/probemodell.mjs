#!/usr/bin/env node
// Probemodell für die Modell-Leitung der VR-Taverne (T0, #907): ein dreibeiniger Holzhocker,
// ganz im Code gebaut (also ohne fremde Rechte, unter CC0 gestellt). Schreibt ein unkomprimiertes
// GLB, das dann wie jedes andere Modell durch scripts/xr/modell-uebernehmen.mjs geht:
//
//   node scripts/xr/probemodell.mjs /tmp/hocker-roh.glb
//   node scripts/xr/modell-uebernehmen.mjs /tmp/hocker-roh.glb --name hocker --titel "Dreibeiniger Hocker" \
//     --autor "Brett & Blatt" --quelle eigen:scripts/xr/probemodell.mjs --lizenz CC0-1.0
import { Document, NodeIO } from '@gltf-transform/core';
import { resolve } from 'node:path';

const out = process.argv[2];
if (!out) {
  console.error('Zieldatei fehlt.');
  process.exit(1);
}

/** Zylinder entlang y mit Deckeln; Mittelpunkt im Ursprung. */
function cylinder(radiusTop, radiusBottom, height, segments) {
  const pos = [];
  const nor = [];
  const idx = [];
  const h = height / 2;
  const slope = (radiusBottom - radiusTop) / height;
  for (let i = 0; i <= segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const len = Math.hypot(1, slope);
    pos.push(radiusTop * s, h, radiusTop * c, radiusBottom * s, -h, radiusBottom * c);
    nor.push(s / len, slope / len, c / len, s / len, slope / len, c / len);
  }
  for (let i = 0; i < segments; i += 1) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  for (const [y, r, ny] of [
    [h, radiusTop, 1],
    [-h, radiusBottom, -1],
  ]) {
    const center = pos.length / 3;
    pos.push(0, y, 0);
    nor.push(0, ny, 0);
    for (let i = 0; i <= segments; i += 1) {
      const a = (i / segments) * Math.PI * 2;
      pos.push(r * Math.sin(a), y, r * Math.cos(a));
      nor.push(0, ny, 0);
    }
    for (let i = 0; i < segments; i += 1) {
      const p = center + 1 + i;
      if (ny > 0) idx.push(center, p, p + 1);
      else idx.push(center, p + 1, p);
    }
  }
  return { pos, nor, idx };
}

const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('Hocker');
const seatWood = doc.createMaterial('Sitzholz').setBaseColorFactor([0.55, 0.36, 0.2, 1]).setRoughnessFactor(0.75);
const legWood = doc.createMaterial('Beinholz').setBaseColorFactor([0.3, 0.19, 0.1, 1]).setRoughnessFactor(0.85);

function mesh(name, geo, material) {
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(geo.pos)).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(geo.nor)).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(geo.idx)).setBuffer(buffer))
    .setMaterial(material);
  return doc.createMesh(name).addPrimitive(prim);
}

const seat = doc.createNode('Sitz').setMesh(mesh('Sitz', cylinder(0.17, 0.165, 0.045, 32), seatWood)).setTranslation([0, 0.455, 0]);
scene.addChild(seat);
const legMesh = mesh('Bein', cylinder(0.016, 0.02, 0.44, 10), legWood);
for (let i = 0; i < 3; i += 1) {
  const a = (i / 3) * Math.PI * 2;
  // Leicht nach außen gespreizt: oben 9 cm, unten 14 cm von der Mitte.
  const x = Math.sin(a) * 0.115;
  const z = Math.cos(a) * 0.115;
  const tilt = Math.atan2(0.05, 0.44);
  const q = [Math.cos(a) * Math.sin(tilt / 2), 0, -Math.sin(a) * Math.sin(tilt / 2), Math.cos(tilt / 2)];
  scene.addChild(doc.createNode(`Bein ${i + 1}`).setMesh(legMesh).setTranslation([x, 0.22, z]).setRotation(q));
}
const ring = mesh('Strebe', cylinder(0.012, 0.012, 0.2, 8), legWood);
for (let i = 0; i < 3; i += 1) {
  const a = ((i + 0.5) / 3) * Math.PI * 2;
  const q = [Math.sin(Math.PI / 4) * Math.cos(a), 0, -Math.sin(Math.PI / 4) * Math.sin(a), Math.cos(Math.PI / 4)];
  scene.addChild(doc.createNode(`Strebe ${i + 1}`).setMesh(ring).setTranslation([Math.sin(a) * 0.065, 0.16, Math.cos(a) * 0.065]).setRotation(q));
}
doc.getRoot().setDefaultScene(scene);
await new NodeIO().write(resolve(out), doc);
console.log(`✓ Probemodell ${out}`);
