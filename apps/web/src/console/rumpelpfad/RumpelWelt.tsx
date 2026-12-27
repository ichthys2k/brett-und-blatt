/*
 * Fester Teil der Rumpelpfad-Szene: die Strecke als wenige gebündelte Netze mit Vertexfarben (kariert, mit Sockel bis ins
 * Wasser), die Landschaft mit See und Kenney-Zierde, Himmel und Zielbogen. Kein Netz hier bewegt sich.
 */
import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import { prefersReducedMotion } from '@brett-und-blatt/welt3d';
import { landStoff, mitBodenKachel, useDetailStufe, useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { schattenRichtung, standflecken } from '@brett-und-blatt/welt3d/standschatten';
import { eigenerHimmel, mitSchattenKarte, schattenKarte, uferNetz, wasserStoff } from '@brett-und-blatt/welt3d/stoffe';
import { Himmel, tagesHimmel } from '@brett-und-blatt/welt3d/himmel';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial } from 'three';
import { roadHeight } from './kugelbahn';
import { handyWasser, pfadgrafikAus, streckenStoff } from './rumpelStoff';
import { LAND, RUMPEL_DECOR, landHeight } from './rumpelLandschaft';
import {
  RUMPEL_BLOCKS,
  RUMPEL_END_X,
  RUMPEL_FLOORS,
  RUMPEL_GOAL_X,
  RUMPEL_GOAL_Y,
  RUMPEL_HALF_WIDTH,
  RUMPEL_HILLS,
  RUMPEL_RAMPS,
  RUMPEL_WATER_Y,
} from './rumpelCourse';

/** Horizontfarbe: Nebel und Himmel treffen sich dort. */
export const RUMPEL_HORIZON = '#cfe9f5';
const LIES_HIMMEL = tagesHimmel(RUMPEL_HORIZON);
/** Richtung zur Sonne wie in der Bühne. */
export const SONNE = [-14, 20, 13] as const;
const SOCKEL_Y = RUMPEL_WATER_Y - 0.8;
const W = RUMPEL_HALF_WIDTH;
/** Länge eines Streckenstücks (m): je Stück ein Netz, damit nur das Sichtbare gezeichnet wird. */
const CHUNK = 64;

type V3 = readonly [number, number, number];

/** Sammelt Vierecke mit Farbe und Normale. */
class Quads {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];
  private readonly c = new Color();

  quad(a: V3, b: V3, c: V3, d: V3, color: string, light = 1): void {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const;
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
    const l = Math.hypot(...n) || 1;
    this.c.set(color).multiplyScalar(light);
    for (const p of [a, b, c, a, c, d]) {
      this.pos.push(...p);
      this.nor.push(n[0] / l, n[1] / l, n[2] / l);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
  }

  /** Quader ohne Boden. */
  box(center: V3, size: V3, color: string): void {
    const [x0, x1] = [center[0] - size[0] / 2, center[0] + size[0] / 2];
    const [y0, y1] = [center[1] - size[1] / 2, center[1] + size[1] / 2];
    const [z0, z1] = [center[2] - size[2] / 2, center[2] + size[2] / 2];
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color, 1.06);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, 0.92);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, 0.92);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, 0.86);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color, 0.86);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color, 0.6);
  }

  geometry(): BufferGeometry {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(Float32Array.from(this.pos), 3));
    geo.setAttribute('normal', new BufferAttribute(Float32Array.from(this.nor), 3));
    geo.setAttribute('color', new BufferAttribute(Float32Array.from(this.col), 3));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    return geo;
  }
}

const EDGE = '#b98a5a';
const EDGE_DARK = '#8f6239';

/** Oberseite kariert, Seiten als Sockel bis ins Wasser; `height` liefert die Höhe der Oberseite. */
function slab(q: Quads, x0: number, x1: number, height: (x: number, z: number) => number, color: string, fine: boolean): void {
  const nx = Math.max(1, Math.round((x1 - x0) / (fine ? 1.5 : 4)));
  const nz = fine ? 10 : 4;
  const dz = (W * 2) / nz;
  for (let i = 0; i < nx; i += 1) {
    const a = x0 + ((x1 - x0) * i) / nx;
    const b = x0 + ((x1 - x0) * (i + 1)) / nx;
    for (let k = 0; k < nz; k += 1) {
      const z = -W + k * dz;
      // Karos von etwa vier Metern, auch auf den feiner geteilten Hängen.
      const cell = Math.floor((a + 0.01) / 4) + Math.floor((z + W + 0.01) / 4);
      q.quad([a, height(a, z + dz), z + dz], [b, height(b, z + dz), z + dz], [b, height(b, z), z], [a, height(a, z), z], color, cell % 2 === 0 ? 1.05 : 0.95);
    }
    for (const side of [-1, 1] as const) {
      const z = side * W;
      const [ya, yb] = [height(a, z), height(b, z)];
      const band = (d0: number, d1: number | null, tone: string) => {
        const p: V3 = [a, d1 === null ? SOCKEL_Y : ya - d1, z];
        const r: V3 = [b, d1 === null ? SOCKEL_Y : yb - d1, z];
        const s: V3 = [b, yb - d0, z];
        const t: V3 = [a, ya - d0, z];
        if (side > 0) q.quad(p, r, s, t, tone);
        else q.quad(r, p, t, s, tone);
      };
      band(0, 0.35, '#fff1d2');
      band(0.35, 1.5, EDGE);
      band(1.5, null, EDGE_DARK);
    }
  }
  const face = (x: number, dir: 1 | -1) => {
    const y = height(x, 0);
    const [z0, z1] = dir > 0 ? [W, -W] : [-W, W];
    q.quad([x, SOCKEL_Y, z0], [x, SOCKEL_Y, z1], [x, y, z1], [x, y, z0], EDGE_DARK);
  };
  face(x0, -1);
  face(x1, 1);
}

/** Die ganze Strecke in Stücken zu etwa 64 m. */
function buildCourse(): BufferGeometry[] {
  const chunks = new Map<number, Quads>();
  const at = (x: number): Quads => {
    const key = Math.floor((x + 32) / CHUNK);
    let q = chunks.get(key);
    if (!q) chunks.set(key, (q = new Quads()));
    return q;
  };
  const floorColor = (x0: number, x1: number) => RUMPEL_BLOCKS.find((b) => Math.abs(b.center[0] - (x0 + x1) / 2) < 0.01 && Math.abs(b.size[0] - (x1 - x0)) < 0.01 && b.size[2] > 15.5 && b.size[2] < 16.5);
  const drawn = new Set<string>();
  for (const f of RUMPEL_FLOORS) {
    const block = floorColor(f.x0, f.x1);
    if (block) drawn.add(block.id);
    slab(at((f.x0 + f.x1) / 2), f.x0, f.x1, () => f.y, block?.color ?? '#d7c5a5', false);
  }
  for (const h of RUMPEL_HILLS) {
    slab(at(h.x0), h.x0, (h.x0 + h.x1) / 2, (x, z) => roadHeight(h.road, x, z), h.color, true);
    slab(at(h.x1), (h.x0 + h.x1) / 2, h.x1, (x, z) => roadHeight(h.road, x, z), h.color, true);
  }
  for (const r of RUMPEL_RAMPS) slab(at((r.x0 + r.x1) / 2), r.x0, r.x1, (x) => r.y0 + ((x - r.x0) / (r.x1 - r.x0)) * (r.y1 - r.y0), r.color, false);
  for (const b of RUMPEL_BLOCKS) {
    if (b.dynamic || drawn.has(b.id)) continue;
    if (b.size[0] > 12 && b.size[2] < 1) {
      // Lange Geländer in Felder teilen, abwechselnd zweifarbig.
      const n = Math.round(b.size[0] / 3);
      for (let i = 0; i < n; i += 1) {
        const w = b.size[0] / n;
        const x = b.center[0] - b.size[0] / 2 + w * (i + 0.5);
        at(x).box([x, b.center[1], b.center[2]], [w, b.size[1], b.size[2]], i % 2 === 0 ? b.color : '#a57a4c');
      }
    } else at(b.center[0]).box(b.center, b.size, b.color);
  }
  return [...chunks.values()].map((q) => q.geometry());
}

/** Strecke; ihre Netze sind zugleich die Hindernisse der Kamera. */
export function RumpelStrecke({ vr = false }: { vr?: boolean }) {
  const plain = useSchlichterBoden(vr);
  const stufe = useDetailStufe(vr);
  const material = useMemo(() => {
    if (!pfadgrafikAus()) return streckenStoff(stufe);
    const m = new MeshLambertMaterial({ vertexColors: true });
    return plain ? m : mitBodenKachel(m);
  }, [plain, stufe]);
  const chunks = useMemo(buildCourse, []);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => chunks.forEach((g) => g.dispose()), [chunks]);
  return (
    <>
      {chunks.map((geometry, i) => (
        <mesh key={i} name={`rmp-strecke-${i}`} geometry={geometry} material={material} />
      ))}
    </>
  );
}

const LAND_TONES = { ground: '#6fa8b5', sand: '#ead9a6', grass: '#9ccf6b', high: '#6fae58' } as const;

function buildLand(): BufferGeometry {
  const { x0, x1, z0, z1, step } = LAND;
  const nx = (x1 - x0) / step;
  const nz = (z1 - z0) / step;
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  const col = new Float32Array(pos.length);
  const index: number[] = [];
  const c = new Color();
  const tones = { ground: new Color(LAND_TONES.ground), sand: new Color(LAND_TONES.sand), grass: new Color(LAND_TONES.grass), high: new Color(LAND_TONES.high) };
  for (let i = 0; i <= nx; i += 1)
    for (let k = 0; k <= nz; k += 1) {
      const n = i * (nz + 1) + k;
      const x = x0 + i * step;
      const z = z0 + k * step;
      const y = landHeight(x, z);
      pos.set([x, y, z], n * 3);
      const h = y - RUMPEL_WATER_Y;
      if (h < 0) c.copy(tones.ground);
      else if (h < 1.6) c.copy(tones.sand);
      else c.copy(tones.grass).lerp(tones.high, Math.min(1, h / 22));
      // Leicht gescheckt, damit die Wiesen nicht wie Plastik wirken.
      c.multiplyScalar(0.96 + (((i * 7 + k * 13) % 5) / 5) * 0.09);
      col.set([c.r, c.g, c.b], n * 3);
      if (i < nx && k < nz) index.push(n, n + 1, n + nz + 2, n, n + nz + 2, n + nz + 1);
    }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('color', new BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** See, Ufer, Zierde und Himmel; `focusRef` ist die Kameramitte für die Sichtweite der Zierde. */
export function RumpelLandschaft({ focusRef, far, vr = false }: { vr?: boolean; focusRef: RefObject<{ pos: readonly [number, number, number] } | null>; far: number }) {
  const land = useMemo(buildLand, []);
  // Scharfe Ufer, Halme und Wellen; auf Handys und „Sparsam“ die schlichten Eckfarben und glattes Wasser.
  const plain = useSchlichterBoden(vr);
  const stufe = useDetailStufe(vr);
  const neu = useMemo(() => !pfadgrafikAus(), []);
  // Am Handy Wellen und Schaum, in der Brille und auf „Sparsam“ bleibt das Wasser glatt.
  const handy = neu && stufe === 'handy';
  // Weiche Schatten unter Bäumen, Felsen und Bauwerken, einmal gemalt.
  const karte = useMemo(
    () =>
      neu
        ? schattenKarte(standflecken(RUMPEL_DECOR, landHeight, schattenRichtung(SONNE), 30), { x0: LAND.x0, z0: LAND.z0, breite: LAND.x1 - LAND.x0, tiefe: LAND.z1 - LAND.z0 }, 5)
        : null,
    [neu],
  );
  useEffect(() => () => karte?.uSchattenKarte.value.dispose(), [karte]);
  const time = useMemo(() => ({ value: 0 }), []);
  const stoff = useMemo(() => {
    const paar = plain
      ? { land: new MeshLambertMaterial({ vertexColors: true }), water: handy ? handyWasser(time) : new MeshLambertMaterial({ color: '#5fb7dc', transparent: true, opacity: 0.86 }) }
      : {
          land: landStoff({ basis: RUMPEL_WATER_Y, wiese: LAND_TONES.grass, hoch: LAND_TONES.high, hochAb: 22, ufer: { grund: LAND_TONES.ground, sand: LAND_TONES.sand, bis: 1.3 } }),
          water: wasserStoff('#5fb7dc', 0.86, time, { himmel: eigenerHimmel(RUMPEL_HORIZON), ufer: true }),
        };
    if (karte) mitSchattenKarte(paar.land, karte);
    return paar;
  }, [plain, handy, karte, time]);
  // Die feine Fläche ist ein Gitter mit dem Uferabstand je Ecke (Schaum und Farbstufen).
  const flaeche = useMemo(() => {
    if (plain && !handy) return null;
    const halb = (LAND.x1 - LAND.x0) / 2;
    return uferNetz(RUMPEL_END_X / 2 - halb, -45, RUMPEL_END_X / 2 + halb, 45, handy ? 3 : 1.5, landHeight, RUMPEL_WATER_Y);
  }, [plain, handy]);
  useEffect(() => () => flaeche?.dispose(), [flaeche]);
  useEffect(() => () => land.dispose(), [land]);
  useEffect(
    () => () => {
      stoff.land.dispose();
      stoff.water.dispose();
    },
    [stoff],
  );
  const water = useRef<Mesh>(null);
  useFrame(({ clock }, dt) => {
    if (!prefersReducedMotion()) time.value += Math.min(dt, 0.1);
    if (water.current) water.current.position.y = RUMPEL_WATER_Y + Math.sin(clock.elapsedTime * 0.8) * 0.06;
  });
  return (
    <group name="rmp-landschaft">
      <mesh geometry={land} material={stoff.land} />
      {flaeche ? (
        <mesh key="fein" ref={water} position={[0, RUMPEL_WATER_Y, 0]} geometry={flaeche} material={stoff.water} />
      ) : (
        <mesh key="schlicht" ref={water} position={[RUMPEL_END_X / 2, RUMPEL_WATER_Y, 0]} rotation={[-Math.PI / 2, 0, 0]} material={stoff.water}>
          <planeGeometry args={[LAND.x1 - LAND.x0, 90]} />
        </mesh>
      )}
      <KenneyMerged placements={RUMPEL_DECOR} cellSize={64} focusRef={focusRef} maxDistance={far} />
    </group>
  );
}

export function RumpelHimmel() {
  return <Himmel lies={LIES_HIMMEL} />;
}

/** Zielbogen mit Karofeld, ein einziges Netz. */
export function Zielbogen() {
  const geometry = useMemo(() => {
    const q = new Quads();
    const x = RUMPEL_GOAL_X;
    const y = RUMPEL_GOAL_Y;
    const z = W - 0.4;
    for (const side of [-1, 1]) for (let i = 0; i < 6; i += 1) q.box([x, y + 0.45 + i * 0.9, side * z], [0.9, 0.9, 0.9], i % 2 === 0 ? '#e2503c' : '#fff4dc');
    for (let i = 0; i < 16; i += 1) for (let k = 0; k < 2; k += 1) q.box([x, y + 5.8 + k * 0.8, -W + 0.5 + i], [0.5, 0.8, 1], (i + k) % 2 === 0 ? '#4a3524' : '#fff8e8');
    for (let i = 0; i < 16; i += 1)
      for (let k = 0; k < 2; k += 1) {
        const [a, zz] = [x - 1 + k, -W + i];
        q.quad([a, y + 0.03, zz + 1], [a + 1, y + 0.03, zz + 1], [a + 1, y + 0.03, zz], [a, y + 0.03, zz], (i + k) % 2 === 0 ? '#4a3524' : '#fff8e8');
      }
    return q.geometry();
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} name="zielbogen">
      <meshLambertMaterial vertexColors />
    </mesh>
  );
}

