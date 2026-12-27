/*
 * Feste Landschaft der drei Inseln: Gelände mit Hügeln, Strand und Bachbett als ein Netz, eine Wasserfläche
 * für Meer und Bach (Stoffe beider in `boden.ts`), Grasbüschel und die Kenney-Zierde (Bäume, Felsen, Blumen, Boote) als zusammengefasste Netze. Nichts davon bewegt sich.
 */
import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { MinimapArea } from '@brett-und-blatt/hud';
import { useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { createVoxelRng } from '@brett-und-blatt/welt3d/light';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedMesh, MeshLambertMaterial, Object3D, ShaderChunk } from 'three';
import { ARENA_HALF, WATER_Y, clearOfAnlage, terrainHeight, type Field } from '../field';
import type { IslandId } from '../islands';
import { eisStoff, useSfvSchick } from './schick';
import { groundMaterials, pathDistance, type GroundMaterials, type Tones } from './boden';

const TONES: Readonly<Record<IslandId, Tones>> = {
  bach: { sand: '#f0dfae', grass: '#93cc63', high: '#5fa84f', path: '#e2cf98', bed: '#7fa9a0', water: '#4fb7dc' },
  fels: { sand: '#e8d2a0', grass: '#d9c566', high: '#d08a45', path: '#dcc08a', bed: '#8d9a8e', water: '#3f9cc4' },
  winter: { sand: '#d9e3ea', grass: '#f3f8fc', high: '#cfe2f1', path: '#dcd3c4', bed: '#8fb4c9', water: '#5fa9cf' },
};
export const HORIZONT: Readonly<Record<IslandId, string>> = { bach: '#cfe9f5', fels: '#f1dfc4', winter: '#dfeaf3' };

/** Farbton des Bodens an einer Stelle für die Minikarte; das Gelände selbst mischt der Shader aus `boden.ts`. */
function toneAt(field: Field, x: number, z: number, y: number): keyof Tones {
  const d = Math.hypot(x, z);
  if (y < WATER_Y + 0.02) return 'bed';
  if (d > 22.6 || y < -0.06) return 'sand';
  return pathDistance(field, x, z) > 0 ? 'path' : 'grass';
}

/** Eckfarben des schlichten Bodens. */
function paint(field: Field, geo: BufferGeometry): void {
  const pos = geo.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  const t = TONES[field.island];
  const c = new Color();
  const high = new Color(t.high);
  const deep = new Color(t.water).multiplyScalar(0.9);
  for (let at = 0; at < pos.count; at += 1) {
    const x = pos.getX(at);
    const z = pos.getZ(at);
    const y = terrainHeight(field, x, z);
    const tone = toneAt(field, x, z, y);
    c.set(t[tone]);
    if (tone === 'grass') c.lerp(high, Math.min(1, Math.max(0, y) / 3));
    // Zum offenen Meer hin nimmt der Grund die Wasserfarbe an, damit sein Rand verschwindet.
    const out = Math.hypot(x, z);
    if (out > 25) c.lerp(deep, Math.min(1, (out - 25) / 2.2));
    c.multiplyScalar(1 + (Math.sin(x * 0.7) + Math.sin(z * 0.9 + x * 0.3)) * 0.018);
    col.set([c.r, c.g, c.b], at * 3);
  }
  geo.setAttribute('color', new BufferAttribute(col, 3));
}

function buildTerrain(field: Field, plain: boolean): BufferGeometry {
  const step = plain ? 0.7 : 0.5;
  const n = Math.ceil((ARENA_HALF + 3.5) / step);
  const w = n * 2 + 1;
  const pos = new Float32Array(w * w * 3);
  const index: number[] = [];
  for (let i = 0; i < w; i += 1) {
    for (let k = 0; k < w; k += 1) {
      const at = i * w + k;
      const x = (i - n) * step;
      const z = (k - n) * step;
      const y = terrainHeight(field, x, z);
      // Am Ufer liegt das Netz etwas tiefer: Die Wasserlinie zieht dann der Wasser-Shader und nicht die Kante der Dreiecke.
      const sink = Math.max(0, Math.min(1, (WATER_Y + 0.15 - y) / 0.15)) * 0.07;
      pos.set([x, Math.max(-4, y - sink), z], at * 3);
      if (i < w - 1 && k < w - 1 && Math.hypot(x, z) < ARENA_HALF + 3.6) index.push(at, at + 1, at + w + 1, at, at + w + 1, at + w);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  if (plain) paint(field, geo);
  return geo;
}

const TUFTS: Readonly<Record<IslandId, { count: number; colors: readonly string[] }>> = {
  bach: { count: 1500, colors: ['#7cbb4c', '#8fce5c', '#6aa943', '#a4d76c', '#86c455', '#74b148', '#d9e39a', '#f2d466'] },
  fels: { count: 1100, colors: ['#c9a445', '#dcb850', '#b88636', '#d3943f', '#c77a35', '#e2c766'] },
  winter: { count: 260, colors: ['#b9a98c', '#a8977a', '#c9d9e4', '#8d9a80'] },
};

/** Grasbüschel aus je fünf Halmen: ein Zeichenaufruf für die ganze Insel, nur Zierde (eigener Zufall, keine Regeln). */
function buildTufts(field: Field): InstancedMesh {
  const { count, colors } = TUFTS[field.island];
  const pos: number[] = [];
  const nor: number[] = [];
  for (let b = 0; b < 5; b += 1) {
    const a = b * 2.51;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const [r, h, half] = [0.05, 0.2 + (b % 3) * 0.05, 0.032];
    pos.push(dx * r - dz * half, 0, dz * r + dx * half, dx * r + dz * half, 0, dz * r - dx * half, dx * (r + 0.1), h, dz * (r + 0.1));
    // Normalen nach oben: Büschel sind so hell wie die Wiese, auf der sie stehen.
    for (let v = 0; v < 3; v += 1) nor.push(0, 1, 0);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  const material = new MeshLambertMaterial({ side: DoubleSide, toneMapped: false });
  // three kippt die Normale auf Rückseiten; hier soll sie auf beiden Seiten nach oben zeigen, sonst ist jeder zweite Halm schwarz.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  material.customProgramCacheKey = () => 'sfv-halme';
  const mesh = new InstancedMesh(geo, material, count);
  mesh.name = 'sfv-halme';
  const rng = createVoxelRng(`sammelfieber/halme/${field.seed}`);
  const o = new Object3D();
  const c = new Color();
  let n = 0;
  for (let attempt = 0; attempt < count * 4 && n < count; attempt += 1) {
    const x = rng.range(-22, 22);
    const z = rng.range(-22, 22);
    const y = terrainHeight(field, x, z);
    if (Math.hypot(x, z) > 22 || y < -0.04 || pathDistance(field, x, z) > -0.3 || !clearOfAnlage(field, x, z, 0.3)) continue;
    o.position.set(x, y - 0.02, z);
    o.rotation.set(0, rng.range(0, 6.28), 0);
    o.scale.setScalar(rng.range(0.7, 1.35));
    o.updateMatrix();
    mesh.setMatrixAt(n, o.matrix);
    mesh.setColorAt(n, c.set(colors[rng.int(0, colors.length - 1)]!));
    n += 1;
  }
  mesh.count = n;
  mesh.computeBoundingSphere();
  return mesh;
}

const pick = <T,>(list: readonly T[], seed: number): T => list[seed % list.length]!;
type Look = readonly [kit: string, model: string, scale: number];
const TREES: Readonly<Record<IslandId, readonly Look[]>> = {
  bach: [['nature-kit', 'tree_oak', 2.5], ['nature-kit', 'tree_default', 1.9], ['nature-kit', 'tree_fat', 2.5], ['nature-kit', 'tree_detailed', 2.2]],
  fels: [['nature-kit', 'tree_pineRoundA', 2.3], ['nature-kit', 'tree_pineTallA', 2.1], ['nature-kit', 'tree_oak_dark', 2.5], ['nature-kit', 'tree_pineSmallA', 2.8]],
  winter: [['holiday-kit', 'tree-snow-a', 1.6], ['holiday-kit', 'tree-snow-b', 1.6], ['holiday-kit', 'tree-snow-c', 1.5], ['holiday-kit', 'tree-decorated-snow', 1.4]],
};
const ROCKS: Readonly<Record<IslandId, readonly Look[]>> = {
  bach: [['nature-kit', 'rock_largeB', 1.9], ['nature-kit', 'rock_largeD', 1.8]],
  fels: [['nature-kit', 'rock_largeF', 1.9], ['nature-kit', 'rock_largeD', 1.8], ['nature-kit', 'rock_tallB', 2.2]],
  winter: [['holiday-kit', 'rocks-medium', 0.95], ['holiday-kit', 'snowman-hat', 1.5]],
};
const DECOR: Readonly<Record<IslandId, readonly Look[]>> = {
  bach: [['nature-kit', 'flower_redA', 2.2], ['nature-kit', 'flower_yellowB', 2.4], ['nature-kit', 'flower_purpleA', 2.4], ['nature-kit', 'grass_large', 1.6], ['nature-kit', 'grass', 1.8], ['nature-kit', 'plant_bush', 1.8]],
  fels: [['nature-kit', 'mushroom_redGroup', 2], ['nature-kit', 'mushroom_tanGroup', 2], ['nature-kit', 'rock_smallA', 1.4], ['nature-kit', 'grass_leafs', 2.2], ['nature-kit', 'stump_round', 1.6], ['nature-kit', 'plant_bushSmall', 1.8]],
  winter: [['holiday-kit', 'snow-pile', 0.7], ['nature-kit', 'rock_smallB', 1.2], ['nature-kit', 'stump_old', 1.4], ['holiday-kit', 'snow-pile', 1]],
};

export function buildPlacements(field: Field): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const put = (look: Look, x: number, z: number, y: number, seed: number, grow = 1): void => {
    out.push({ kit: look[0], model: look[1], pos: [x, y, z], rotY: (seed * 37) % 360, scale: look[2] * grow });
  };
  for (const o of field.obstacles) put(pick(o.kind === 'tree' ? TREES[field.island] : ROCKS[field.island], o.seed), o.x, o.z, terrainHeight(field, o.x, o.z) - 0.04, o.seed, 0.92 + (o.seed % 7) * 0.03);
  for (const d of field.decor) {
    // Laub und Büsche der Felsenhöhe leuchten herbstlich.
    const look = pick(DECOR[field.island], d.seed);
    put(look, d.x, d.z, terrainHeight(field, d.x, d.z) - 0.02, d.seed);
    if (field.island === 'fels' && /bush|leafs/.test(look[1])) out[out.length - 1]!.farbe = d.seed % 2 ? [214, 122, 48] : [196, 78, 44];
    // Das Gras der Baukästen ist bläulich; auf der Wiese soll es zum Boden passen.
    if (field.island === 'bach' && /grass|bush/.test(look[1])) out[out.length - 1]!.farbe = d.seed % 2 ? [108, 176, 66] : [92, 158, 58];
  }
  // Rund um die Insel: Felsen in der Brandung, Bojen und Boote (alle außerhalb der begehbaren Fläche).
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2 + 0.2;
    const r = 26 + ((i * 5) % 4) * 0.7;
    put(pick(ROCKS[field.island === 'winter' ? 'bach' : field.island], i), Math.cos(a) * r, Math.sin(a) * r, -1.5, i * 11 + 3, 1.2);
  }
  const boat = (model: string, a: number, r: number, scale: number) => put(['watercraft-kit', model, scale], Math.cos(a) * r, Math.sin(a) * r, WATER_Y - 0.15, Math.round(a * 100));
  boat('boat-sail-a', 0.7, 34, 1);
  boat('boat-tug-a', 3.6, 33, 1.1);
  for (let i = 0; i < 4; i += 1) boat('buoy', 0.2 + i * 1.57, 28.6, 0.7);
  return out;
}

/** Stoffe des schlichten Bodens: keine Kachel, keine Bodenkarte, glattes Wasser. */
function plainMaterials(tones: Tones): GroundMaterials {
  const ground = new MeshLambertMaterial({ vertexColors: true, toneMapped: false });
  const water = new MeshLambertMaterial({ color: tones.water, transparent: true, opacity: 0.82, depthWrite: false, toneMapped: false });
  return {
    ground,
    water,
    time: { value: 0 },
    dispose() {
      ground.dispose();
      water.dispose();
    },
  };
}

export function Landschaft({ field, detail }: { field: Field; detail: boolean }) {
  // Handys immer schlicht, Rechner auf der Grafikstufe „Sparsam“ (gewählt oder von „Automatisch“) ebenso.
  const plain = useSchlichterBoden();
  const terrain = useMemo(() => buildTerrain(field, plain), [field, plain]);
  const schick = useSfvSchick(!detail);
  const stoff = useMemo(() => (plain ? plainMaterials(TONES[field.island]) : groundMaterials(field, TONES[field.island], detail ? HORIZONT[field.island] : undefined, schick)), [field, plain, detail, schick]);
  const eis = useMemo(() => (schick && field.ice.length > 0 ? eisStoff() : null), [field, schick]);
  useEffect(() => () => eis?.dispose(), [eis]);
  const tufts = useMemo(() => (plain ? null : buildTufts(field)), [field, plain]);
  useEffect(() => () => terrain.dispose(), [terrain]);
  useEffect(() => () => stoff.dispose(), [stoff]);
  useEffect(
    () => () => {
      if (!tufts) return;
      tufts.geometry.dispose();
      (tufts.material as MeshLambertMaterial).dispose();
      tufts.dispose();
    },
    [tufts],
  );
  const calm = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  useFrame((_, dt) => {
    if (!calm) stoff.time.value += Math.min(dt, 0.1);
  });
  const placements = useMemo(() => buildPlacements(field), [field]);
  return (
    <>
      <mesh name="sfv-boden" geometry={terrain} material={stoff.ground} />
      {/* In VR bleiben die Büschel weg: Dort zählt jedes Dreieck doppelt. */}
      {detail && tufts && <primitive object={tufts} />}
      <mesh name="sfv-wasser" position={[0, WATER_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={stoff.water}>
        <circleGeometry args={[90, 40]} />
      </mesh>
      {/* Dunkler Grund unter dem Wasser: So sieht man nirgends das Ende des Geländes. */}
      <mesh name="sfv-grund" position={[0, -1.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[ARENA_HALF - 1, 90, 40]} />
        <meshLambertMaterial color={TONES[field.island].water} toneMapped={false} />
      </mesh>
      {eis &&
        field.ice.map((i) => (
          <mesh key={i.id} name={`sfv-glanz-${i.id}`} position={[i.x, 0.08, i.z]} rotation={[-Math.PI / 2, 0, 0]} scale={[i.hx * 2, i.hz * 2, 1]} material={eis}>
            <planeGeometry />
          </mesh>
        ))}
      <KenneyMerged placements={placements} cellSize={128} detail={detail} />
    </>
  );
}

/** Flächen der Minikarte: Insel, Hügel, Bach, Eis und Brücken als grobe Kacheln (waagerecht zusammengefasst). */
export function mapAreas(field: Field): MinimapArea[] {
  const t = TONES[field.island];
  const size = 1.25;
  const out: MinimapArea[] = [];
  for (let z = -ARENA_HALF; z < ARENA_HALF; z += size) {
    let run: MinimapArea | null = null;
    for (let x = -ARENA_HALF; x < ARENA_HALF; x += size) {
      const mx = x + size / 2;
      const mz = z + size / 2;
      const y = terrainHeight(field, mx, mz);
      const tone = toneAt(field, mx, mz, y);
      const ice = field.ice.some((i) => Math.abs(mx - i.x) < i.hx && Math.abs(mz - i.z) < i.hz);
      const color = Math.hypot(mx, mz) > ARENA_HALF - 0.4 ? t.water : ice ? '#a8dcf5' : tone === 'bed' ? t.water : tone === 'grass' && y > 1 ? t.high : t[tone];
      if (run && run.color === color) run.x1 = x + size;
      else out.push((run = { x0: x, x1: x + size, z0: z, z1: z + size, color }));
    }
  }
  return out;
}
