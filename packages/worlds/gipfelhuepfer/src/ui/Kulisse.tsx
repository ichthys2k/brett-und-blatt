/*
 * Umgebung der Kurse: ein See mit Ufer, Hügeln und Schneebergen (oder eine Wiese um ebene Kurse), dazu Kenney-Bäume und
 * -Felsen als zusammengefasste Netze. Nur Bild, keine Kollision. Im VR-Diorama entfällt sie (Dreiecksbudget).
 */
import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { prefersReducedMotion } from '@brett-und-blatt/welt3d';
import { landStoff, useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { eigenerHimmel, uferNetz, wasserStoff } from '@brett-und-blatt/welt3d/stoffe';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Color, MeshLambertMaterial } from 'three';
import { courseArea, type GipfelCourseSpec } from '../courses';

const STEP = 5;
const REACH = 92;
/** Wasserspiegel: knapp über der Sturzzone, damit die Figur sichtbar eintaucht. */
export const waterLevel = (course: GipfelCourseSpec): number => course.fallY + 0.3;

const noise = (x: number, z: number): number => Math.sin(x * 0.071 + 1.3) * Math.cos(z * 0.083) + 0.5 * Math.sin(x * 0.17 + z * 0.13);

interface Land {
  height: (x: number, z: number) => number;
  /** Abstand zur Strecke (m). */
  away: (x: number, z: number) => number;
  water: number | null;
  base: number;
  area: ReturnType<typeof courseArea>;
}

function landOf(course: GipfelCourseSpec): Land {
  const area = courseArea(course);
  const meadow = course.surround === 'wiese';
  const base = meadow ? -0.12 : waterLevel(course);
  const away = (x: number, z: number): number => {
    const dx = Math.max(area.x0 - x, 0, x - area.x1);
    // Nach vorn (zur Kamera der Seitenansicht) bleibt der See weiter offen.
    const dz = Math.max(area.z0 - z, 0, (z - area.z1) * (meadow ? 1 : 0.6));
    return Math.hypot(dx, dz);
  };
  const height = (x: number, z: number): number => {
    const d = away(x, z);
    const n = noise(x, z);
    if (meadow) return d < 5 ? base : base + Math.min(1, (d - 5) / 20) * (1.6 + n * 1.4) + Math.max(0, d - 34) * (0.42 + n * 0.16);
    const shore = 15 + n * 3.4;
    if (d < shore) return base - 1.6;
    const inland = d - shore;
    return base + Math.min(1.1, inland * 0.35) + Math.min(1, inland / 24) * (2.2 + n * 1.9) + Math.max(0, inland - 24) * (0.55 + n * 0.22);
  };
  return { height, away, water: meadow ? null : base, base, area };
}

const tonesOf = (winter: boolean) => ({ sand: '#ecdcae', bed: '#5d9fae', grass: winter ? '#e9f1f6' : '#8cc765', deep: winter ? '#cfdfe9' : '#5f9f52', rock: '#9aa0a6', snow: '#f6fafc' });

function buildGround(land: Land, winter: boolean): BufferGeometry {
  const x0 = Math.floor((land.area.x0 - REACH) / STEP) * STEP;
  const z0 = Math.floor((land.area.z0 - REACH) / STEP) * STEP;
  const nx = Math.ceil((land.area.x1 + REACH - x0) / STEP);
  const nz = Math.ceil((land.area.z1 + REACH - z0) / STEP);
  const pos: number[] = [];
  const col: number[] = [];
  const index: number[] = [];
  const t = tonesOf(winter);
  const tones = { sand: new Color(t.sand), bed: new Color(t.bed), grass: new Color(t.grass), deep: new Color(t.deep), rock: new Color(t.rock), snow: new Color(t.snow) };
  const c = new Color();
  for (let i = 0; i <= nx; i += 1) {
    for (let k = 0; k <= nz; k += 1) {
      // Leicht verschobene Stützstellen, damit kein Raster zu sehen ist.
      const x = x0 + i * STEP + Math.sin(i * 12.9 + k * 7.7) * 1.3;
      const z = z0 + k * STEP + Math.sin(i * 5.3 + k * 17.1) * 1.3;
      const y = land.height(x, z);
      const up = y - land.base;
      pos.push(x, y, z);
      if (land.water !== null && up < -0.2) c.copy(tones.bed);
      else if (land.water !== null && up < 1) c.copy(tones.sand);
      else if (up > 25) c.copy(tones.snow);
      else if (up > 15) c.copy(tones.rock).lerp(tones.snow, (up - 15) / 12);
      else c.copy(tones.grass).lerp(tones.deep, Math.min(1, up / 9));
      c.multiplyScalar(1 + (((i * 7 + k * 13) % 5) - 2) * 0.018);
      col.push(c.r, c.g, c.b);
      if (i < nx && k < nz) {
        const at = i * (nz + 1) + k;
        index.push(at, at + 1, at + nz + 2, at, at + nz + 2, at + nz + 1);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(Float32Array.from(pos), 3));
  geo.setAttribute('color', new BufferAttribute(Float32Array.from(col), 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Boden: scharf aus der Höhe gemischt oder schlicht (Handy, „Sparsam“) mit den Eckfarben des Netzes. */
function groundStoff(land: Land, winter: boolean, plain: boolean): MeshLambertMaterial {
  if (plain) return new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const t = tonesOf(winter);
  return landStoff({
    basis: land.base,
    wiese: t.grass,
    hoch: t.deep,
    hochAb: 9,
    ...(land.water !== null && { ufer: { grund: t.bed, sand: t.sand, bis: 1 } }),
    berg: { fels: t.rock, schnee: t.snow, felsAb: 16, schneeAb: 23 },
    verschneit: winter,
  });
}

const TREES = ['tree', 'tree-pine', 'tree-pine', 'tree-pine-small', 'tree'] as const;
const TREES_WINTER = ['tree-pine-snow', 'tree-snow', 'tree-pine-snow-small', 'tree-pine-snow'] as const;

function buildTrees(land: Land, winter: boolean): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const w = land.area.x1 - land.area.x0 + 110;
  const d = land.area.z1 - land.area.z0 + 110;
  const want = Math.min(190, Math.round(70 + w * 0.6));
  for (let tries = 0; tries < want * 6 && out.length < want; tries += 1) {
    const x = land.area.x0 - 55 + rnd() * w;
    const z = land.area.z0 - 55 + rnd() * d;
    const y = land.height(x, z);
    const up = y - land.base;
    if (land.away(x, z) < 9 || up < (land.water === null ? -1 : 1.1) || up > 13) continue;
    const pick = rnd();
    const rotY = Math.floor(rnd() * 360);
    if (pick < 0.14) out.push({ kit: 'nature-kit', model: pick < 0.07 ? 'rock_largeD' : 'rock_tallB', pos: [x, y - 0.2, z], rotY, scale: 2.2 + rnd() * 1.8 });
    else {
      const list = winter ? TREES_WINTER : TREES;
      out.push({ kit: 'platformer-kit', model: list[Math.floor(rnd() * list.length)]!, pos: [x, y - 0.12, z], rotY, scale: 1.9 + rnd() * 1.5 });
    }
  }
  if (land.water !== null) {
    // Seerosenfelder gibt es im Baukasten nicht: Felsen im flachen Wasser brechen die Fläche.
    for (let i = 0; i < 10; i += 1) {
      const x = land.area.x0 - 8 + rnd() * (land.area.x1 - land.area.x0 + 16);
      const z = i % 3 ? land.area.z0 - 6 - rnd() * 7 : land.area.z1 + 7 + rnd() * 8;
      out.push({ kit: 'nature-kit', model: 'rock_largeB', pos: [x, land.water - 0.25, z], rotY: Math.floor(rnd() * 360), scale: 1.6 + rnd() * 1.6 });
    }
  }
  return out;
}

export function Kulisse({ course }: { course: GipfelCourseSpec }) {
  const winter = course.id === 'gipfelsturm';
  const land = useMemo(() => landOf(course), [course]);
  const ground = useMemo(() => buildGround(land, winter), [land, winter]);
  const trees = useMemo(() => buildTrees(land, winter), [land, winter]);
  const plain = useSchlichterBoden();
  const material = useMemo(() => groundStoff(land, winter, plain), [land, winter, plain]);
  const time = useMemo(() => ({ value: 0 }), []);
  const water = useMemo(
    () => (plain ? new MeshLambertMaterial({ color: '#4fb3d9', transparent: true, opacity: 0.8, depthWrite: false }) : wasserStoff('#4fb3d9', 0.8, time, { himmel: eigenerHimmel(course.fogColor), ufer: true })),
    [plain, time, course],
  );
  // Die feine Fläche ist ein Gitter mit dem Uferabstand je Ecke (Schaum und Farbstufen).
  const flaeche = useMemo(() => {
    if (plain || land.water === null) return null;
    const { x0, x1, z0, z1 } = land.area;
    const rand = REACH * 0.8;
    return uferNetz(x0 - rand, z0 - rand, x1 + rand, z1 + rand, 2, land.height, land.water);
  }, [land, plain]);
  useEffect(() => () => flaeche?.dispose(), [flaeche]);
  useFrame((_, dt) => {
    if (!prefersReducedMotion()) time.value += Math.min(dt, 0.1);
  });
  useEffect(() => () => water.dispose(), [water]);
  useEffect(() => () => ground.dispose(), [ground]);
  useEffect(() => () => material.dispose(), [material]);
  const { x0, x1, z0, z1 } = land.area;
  return (
    <group name="gpf-kulisse">
      <mesh geometry={ground} material={material} />
      {flaeche && <mesh key="fein" position={[0, land.water!, 0]} geometry={flaeche} material={water} />}
      {!flaeche && land.water !== null && (
        <mesh key="schlicht" position={[(x0 + x1) / 2, land.water, (z0 + z1) / 2]} rotation={[-Math.PI / 2, 0, 0]} material={water}>
          <planeGeometry args={[x1 - x0 + REACH * 1.6, z1 - z0 + REACH * 1.6]} />
        </mesh>
      )}
      <KenneyMerged placements={trees} cellSize={72} />
    </group>
  );
}
