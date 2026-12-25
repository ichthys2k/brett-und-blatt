// Konvexe Hüllen der Dach- und Zeltmodelle für die Kollision in Mutschelbach (packages/worlds/mutschelbach/src/dachHuellen.json).
// Aufruf nach neuen Dachmodellen im Kenney-Manifest: KENNEY_DIR=../brett-und-blatt-kenney node scripts/3d/dach-huellen.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '../..');
const kenney = resolve(process.env.KENNEY_DIR ?? join(root, '../brett-und-blatt-kenney'));
const require = createRequire(join(root, 'packages/kenney3d/package.json'));
const lade = async (pfad) => import(pathToFileURL(join(require.resolve('three'), '..', pfad)).href);
const THREE = await lade('three.module.js');
const { ConvexHull } = await lade('../examples/jsm/math/ConvexHull.js');

const manifest = JSON.parse(readFileSync(join(root, 'packages/kenney3d/src/kits.json'), 'utf8'));
const KITS = ['fantasy-town-kit', 'castle-kit', 'nature-kit', 'survival-kit'];
const DACH = /(^roof)|(-roof)|(^tent_)|(^tent$)/;

function punkte(datei) {
  const buf = readFileSync(datei);
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const bin = buf.subarray(20 + jsonLen + 8);
  const out = [];
  const lauf = (i, eltern) => {
    const knoten = gltf.nodes[i];
    const lokal = new THREE.Matrix4();
    if (knoten.matrix) lokal.fromArray(knoten.matrix);
    else lokal.compose(new THREE.Vector3(...(knoten.translation ?? [0, 0, 0])), new THREE.Quaternion(...(knoten.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(knoten.scale ?? [1, 1, 1])));
    const welt = eltern.clone().multiply(lokal);
    for (const p of knoten.mesh === undefined ? [] : gltf.meshes[knoten.mesh].primitives) {
      const a = gltf.accessors[p.attributes.POSITION];
      const sicht = gltf.bufferViews[a.bufferView];
      const basis = (sicht.byteOffset ?? 0) + (a.byteOffset ?? 0);
      for (let k = 0; k < a.count; k += 1) {
        const o = basis + k * (sicht.byteStride ?? 12);
        out.push(new THREE.Vector3(bin.readFloatLE(o), bin.readFloatLE(o + 4), bin.readFloatLE(o + 8)).applyMatrix4(welt));
      }
    }
    for (const c of knoten.children ?? []) lauf(c, welt);
  };
  for (const i of gltf.scenes[gltf.scene ?? 0].nodes) lauf(i, new THREE.Matrix4());
  return out;
}

const huellen = {};
for (const kit of KITS) {
  for (const model of Object.keys(manifest.kits[kit]?.models ?? {}).filter((m) => DACH.test(m)).sort()) {
    const hull = new ConvexHull().setFromPoints(punkte(join(kenney, 'kits', kit, `${model}.glb`)));
    const ecken = new Map();
    const v = [];
    const index = (p) => {
      const q = [p.x, p.y, p.z].map((n) => Math.round(n * 100) / 100 || 0);
      const key = q.join(',');
      if (!ecken.has(key)) {
        ecken.set(key, v.length / 3);
        v.push(...q);
      }
      return ecken.get(key);
    };
    const dreiecke = [];
    for (const f of hull.faces) {
      const rand = [];
      let e = f.edge;
      do {
        rand.push(index(e.head().point));
        e = e.next;
      } while (e !== f.edge);
      for (let k = 1; k < rand.length - 1; k += 1) {
        const d = [rand[0], rand[k], rand[k + 1]];
        if (new Set(d).size === 3) dreiecke.push(...d);
      }
    }
    huellen[`${kit}/${model}`] = { v, i: dreiecke };
  }
}
const ziel = join(root, 'packages/worlds/mutschelbach/src/dachHuellen.json');
writeFileSync(ziel, `{\n${Object.entries(huellen).map(([k, h]) => `  ${JSON.stringify(k)}: ${JSON.stringify(h)}`).join(',\n')}\n}\n`);
console.log(`${Object.keys(huellen).length} Hüllen nach ${ziel}`);
