import { heightAt, treesNear, woodAt, type MapSpec, type Tree } from './map';
import { nearPath } from './relief';
import { PATH_HALF } from './tuning';

/*
 * Gelände-Netz als reine Daten (ohne three): Kacheln in einem Viererbaum. Jede Kachel hat dasselbe Gitter von `GRID` × `GRID`
 * Feldern, nur ihre Kantenlänge ändert sich (800 m in der Ferne bis 50 m vor den Füßen, Gitterweite 40 bis 2,5 m). So bleibt die Zahl
 * der Zeichenaufrufe klein, und dieselben Kacheln sind auch das Übersichtsnetz für Flug und Ferne. Am Rand hängt ein
 * „Röckchen“ nach unten, das die Naht zur gröberen Nachbarkachel verdeckt.
 */

export const GRID = 20;
/** Kantenlängen der Stufen, grob nach fein. */
export const TILE_SIZES = [800, 400, 200, 100, 50] as const;
/** Eine Kachel wird geteilt, wenn sie näher ist als ihre Kantenlänge mal diesem Faktor. */
export const SPLIT = 0.75;

/** Sichtweiten in Metern (wie `SICHT` in Mutschelbach): Nebel von/bis, Bäume, Zeichenweite. */
export const SICHT = {
  boden: { nebel: [140, 950], wald: 260 },
  flug: { nebel: [900, 4200], wald: 320 },
  sturm: { nebel: [6, 60], wald: 80 },
} as const;

/** Die Bäume aus den Regeln, die die Darstellung zeigt (Tannen oder Obstbäume): alle bis `reach` um den Punkt, die nächsten zuerst, höchstens `max`. */
export function woodAround(map: MapSpec, x: number, z: number, reach: number, max: number, fruit = false): Tree[] {
  return [...treesNear(map, x, z, reach)]
    .filter((t) => (t.fruit ?? false) === fruit)
    .map((t) => ({ t, d: Math.hypot(t.x - x, t.z - z) }))
    .filter((e) => e.d <= reach)
    .sort((a, b) => a.d - b.d)
    .slice(0, max)
    .map((e) => e.t);
}

export interface TileMesh {
  positions: Float32Array;
  normals: Float32Array;
  /** Farbe je Eckpunkt in sRGB (0..1). */
  colors: Float32Array;
  /** Nur für den scharfen Boden (`groundLayers`), dann ist `colors` die Schneefarbe: je Eckpunkt gepackte Bodenarten und Abstand zum Wegrand. */
  layers?: Float32Array;
  minY: number;
  maxY: number;
}

const SNOW = [0.93, 0.96, 0.985] as const;
const SNOW_HIGH = [1, 1, 1] as const;
const VALLEY = [0.74, 0.83, 0.93] as const;
const WOOD = [0.16, 0.36, 0.3] as const;
const ROCK = [0.5, 0.42, 0.34] as const;
const TRAIL = [0.7, 0.57, 0.42] as const;
const PLACE = { hot: [0.96, 0.74, 0.52], town: [0.7, 0.82, 0.96], village: [0.86, 0.91, 0.98] } as const;

/** Zugefrorene Flüsse und Seen (`MapSpec.ice`). */
const ICE: readonly number[] = [0.66, 0.8, 0.9];

const step01 = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function mix(out: number[], to: readonly number[], k: number): void {
  for (let i = 0; i < 3; i += 1) out[i] = out[i]! + (to[i]! - out[i]!) * k;
}

/** Töne für den scharfen Boden: Dort mischt sie der Shader je Bildpunkt (`ui/Terrain.tsx`). */
export const BODEN_TOENE = { wald: WOOD, fels: ROCK, weg: TRAIL } as const;

/** Schnee ohne Wald, Fels und Weg. */
function snowColor(map: MapSpec, x: number, z: number, y: number, grain: number): number[] {
  const top = map.relief ? 230 : 1;
  const c = [...VALLEY];
  mix(c, SNOW, step01(0, top * 0.4, map.relief ? y : 1));
  mix(c, SNOW_HIGH, step01(top * 0.5, top, y) * 0.8);
  // Leichte Flecken, damit man Bewegung und Entfernung sieht.
  const n = Math.sin(x * 0.11) * Math.cos(z * 0.093) + Math.sin((x + z) * 0.031);
  // Auf grobem Gitter (Ferne, Karte) würden sie nur flimmern.
  if (grain < 4) mix(c, VALLEY, n > 0.6 ? 0.5 : n < -0.8 ? -0.25 : 0);
  if (map.ice !== undefined && y <= map.ice + 0.05) mix(c, ICE, 0.9);
  return c;
}

function tintPlaces(map: MapSpec, x: number, z: number, c: number[]): void {
  for (const p of map.places) {
    const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d2 < p.r * p.r) mix(c, PLACE[p.class], 0.45 * (1 - step01(0.75, 1, Math.sqrt(d2) / p.r)));
  }
}

/** Winterfarbe des Bodens (sRGB, 0..1). `grain` ist die Gitterweite; ein Weg bleibt auch auf grobem Gitter sichtbar. */
export function groundColor(map: MapSpec, x: number, z: number, y: number, steep: number, grain = 0): number[] {
  const c = snowColor(map, x, z, y, grain);
  mix(c, WOOD, woodAt(map, x, z, steep) * 0.7);
  mix(c, ROCK, step01(0.6, 0.85, steep));
  tintPlaces(map, x, z, c);
  const path = nearPath(map, x, z);
  if (path) mix(c, TRAIL, 0.85 * (1 - step01(PATH_HALF * 0.6, PATH_HALF + 1.5 + grain * 0.5, path.d)));
  return c;
}

/** Steigung, ab der Fels ansteht. */
const ROCK_FROM = 0.725;
/** Weiter weg (m) vom Wegrand zählt nicht. */
const FAR_OFF = -12;

/**
 * Bodenarten für den scharfen Boden: Schneefarbe (sRGB), Fels und Wald gepackt (ganze Vierundsechzigstel Fels, dahinter der Waldanteil)
 * und der Abstand zum Wegrand in Metern, innen positiv. Auf grobem Gitter ist der Weg breiter, damit er nicht zu Perlen zerfällt.
 */
export function groundLayers(map: MapSpec, x: number, z: number, y: number, steep: number, grain: number): { snow: number[]; kinds: number; path: number } {
  // Ohne die Flecken der Eckfarben: Die setzt der Shader, und an Kacheln verschiedener Gitterweite entsteht kein Sprung.
  const snow = snowColor(map, x, z, y, Infinity);
  tintPlaces(map, x, z, snow);
  const path = nearPath(map, x, z);
  return {
    snow,
    kinds: Math.round(Math.max(0, Math.min(1, 0.5 + (steep - ROCK_FROM) / 0.8)) * 64) + Math.min(0.99, woodAt(map, x, z, steep)),
    path: path ? Math.max(FAR_OFF, PATH_HALF - path.d + Math.max(0, grain - 5) * 0.6) : FAR_OFF,
  };
}

/** Licht der Karte: Schummerung für das Reliefbild, von Nordwesten. */
export function shade(gx: number, gz: number): number {
  const len = Math.hypot(gx, gz, 1);
  return Math.max(0.45, Math.min(1.12, 0.35 + (0.75 * (0.55 * gx + 0.55 * gz + 0.75)) / len + 0.05));
}

/** Eckpunkte je Kachel: das Gitter und danach das Röckchen (Umlauf). */
export const TILE_VERTICES = (GRID + 1) ** 2 + GRID * 4;

/** Dreiecke für alle Kacheln gleich: Gitter, dann Röckchen. */
export function tileIndex(): Uint16Array {
  const w = GRID + 1;
  const out: number[] = [];
  for (let j = 0; j < GRID; j += 1) {
    for (let i = 0; i < GRID; i += 1) {
      const a = j * w + i;
      out.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  }
  const rim = rimOf();
  for (let k = 0; k < rim.length; k += 1) {
    const n = (k + 1) % rim.length;
    const [a, b, c, d] = [rim[k]!, rim[n]!, w * w + k, w * w + n];
    // Beide Umlaufrichtungen: So bleibt die Beleuchtung die des Bodens, von welcher Seite man auch schaut.
    out.push(a, b, c, b, d, c, a, c, b, b, c, d);
  }
  return Uint16Array.from(out);
}

/** Randpunkte im Umlauf (Norden, Osten, Süden, Westen). */
function rimOf(): number[] {
  const w = GRID + 1;
  const rim: number[] = [];
  for (let i = 0; i < GRID; i += 1) rim.push(i);
  for (let j = 0; j < GRID; j += 1) rim.push(j * w + GRID);
  for (let i = GRID; i > 0; i -= 1) rim.push(GRID * w + i);
  for (let j = GRID; j > 0; j -= 1) rim.push(j * w);
  return rim;
}
const RIM = rimOf();

/** Grundriss, den sich alle Kacheln teilen: je Eckpunkt die Lage in der Kachel (0..1 nach Osten und Süden), Höhe 0. */
export function tileOutline(): Float32Array {
  const w = GRID + 1;
  const out = new Float32Array(TILE_VERTICES * 3);
  for (let n = 0; n < TILE_VERTICES; n += 1) {
    const v = n < w * w ? n : RIM[n - w * w]!;
    out.set([(v % w) / GRID, 0, Math.floor(v / w) / GRID], n * 3);
  }
  return out;
}

/** Netz der Kachel mit der Nordwestecke `(x0, z0)`; `sharp` liefert die Bodenarten getrennt statt fertig gemischter Farben. */
export function buildTile(map: MapSpec, x0: number, z0: number, size: number, sharp = false): TileMesh {
  const w = GRID + 1;
  const s = size / GRID;
  const positions = new Float32Array(TILE_VERTICES * 3);
  const normals = new Float32Array(TILE_VERTICES * 3);
  const colors = new Float32Array(TILE_VERTICES * 3);
  const layers = sharp ? new Float32Array(TILE_VERTICES * 2) : undefined;
  // Höhen mit einem Rand, damit Normalen an den Nähten zusammenpassen.
  const p = w + 2;
  const heights = new Float32Array(p * p);
  for (let j = 0; j < p; j += 1) for (let i = 0; i < p; i += 1) heights[j * p + i] = heightAt(map, x0 + (i - 1) * s, z0 + (j - 1) * s);
  let minY = Infinity;
  let maxY = -Infinity;
  for (let j = 0; j < w; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const k = (j * w + i) * 3;
      const h = (j + 1) * p + i + 1;
      const y = heights[h]!;
      const gx = (heights[h + 1]! - heights[h - 1]!) / (2 * s);
      const gz = (heights[h + p]! - heights[h - p]!) / (2 * s);
      const len = Math.hypot(gx, gz, 1);
      const x = x0 + i * s;
      const z = z0 + j * s;
      positions.set([x, y, z], k);
      normals.set([-gx / len, 1 / len, -gz / len], k);
      if (layers) {
        const l = groundLayers(map, x, z, y, Math.hypot(gx, gz), s);
        colors.set(l.snow, k);
        layers.set([l.kinds, l.path], (j * w + i) * 2);
      } else colors.set(groundColor(map, x, z, y, Math.hypot(gx, gz), s), k);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  const drop = s * 0.9 + 1;
  RIM.forEach((v, n) => {
    const k = (w * w + n) * 3;
    positions.set([positions[v * 3]!, positions[v * 3 + 1]! - drop, positions[v * 3 + 2]!], k);
    normals.set(normals.subarray(v * 3, v * 3 + 3), k);
    colors.set(colors.subarray(v * 3, v * 3 + 3), k);
    layers?.set(layers.subarray(v * 2, v * 2 + 2), (w * w + n) * 2);
  });
  return { positions, normals, colors, ...(layers && { layers }), minY: minY - drop, maxY };
}

export interface TileKey {
  /** Stufe in `TILE_SIZES`. */
  level: number;
  x0: number;
  z0: number;
}
export const tileName = (t: TileKey): string => `${t.level}/${t.x0}/${t.z0}`;

/** Wurzelkacheln, die die ganze Karte decken (samt einem Rand außerhalb). */
export function rootTiles(map: MapSpec): TileKey[] {
  const s = TILE_SIZES[0];
  const nx = Math.ceil(map.size / 2 / s);
  const nz = Math.ceil((map.depth ?? map.size) / 2 / s);
  const out: TileKey[] = [];
  for (let j = -nz; j < nz; j += 1) for (let i = -nx; i < nx; i += 1) out.push({ level: 0, x0: i * s, z0: j * s });
  return out;
}

const distTo = (t: TileKey, x: number, y: number, z: number, groundY: number): number => {
  const s = TILE_SIZES[t.level]!;
  const dx = Math.max(t.x0 - x, 0, x - t.x0 - s);
  const dz = Math.max(t.z0 - z, 0, z - t.z0 - s);
  return Math.hypot(dx, dz, Math.max(0, y - groundY));
};

/**
 * Wählt die Kacheln für einen Blickpunkt. `ready` sagt, ob eine Kachel schon gebaut ist: Geteilt wird erst, wenn alle vier Kinder
 * da sind, sonst bleibt die grobe stehen (keine Löcher); fehlende landen in `missing`, die nächsten zuerst.
 */
export function chooseTiles(roots: readonly TileKey[], eye: { x: number; y: number; z: number }, groundY: number, far: number, ready: (t: TileKey) => boolean): { show: TileKey[]; missing: TileKey[] } {
  const show: TileKey[] = [];
  const missing: { t: TileKey; d: number }[] = [];
  const visit = (t: TileKey): void => {
    const d = distTo(t, eye.x, eye.y, eye.z, groundY);
    if (d > far) return;
    const s = TILE_SIZES[t.level]!;
    if (t.level < TILE_SIZES.length - 1 && d < s * SPLIT) {
      const half = s / 2;
      const kids = [0, 1, 2, 3].map((n) => ({ level: t.level + 1, x0: t.x0 + (n % 2) * half, z0: t.z0 + (n >> 1) * half }));
      const absent = kids.filter((k) => !ready(k));
      if (absent.length === 0) {
        kids.forEach(visit);
        return;
      }
      for (const k of absent) missing.push({ t: k, d });
    }
    if (ready(t)) show.push(t);
    else missing.push({ t, d: -1 });
  };
  roots.forEach(visit);
  return { show, missing: missing.sort((a, b) => a.d - b.d || a.t.level - b.t.level).map((m) => m.t) };
}

/** Farben des Reliefbilds für die Karte: `px` × `px` Punkte über dem Quadrat um `(cx, cz)`. */
export function reliefPixels(map: MapSpec, cx: number, cz: number, size: number, px: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(px * px * 4);
  const s = size / px;
  const hw = map.size / 2;
  const hd = (map.depth ?? map.size) / 2;
  const row = px + 2;
  const heights = new Float32Array(row * row);
  for (let j = 0; j < row; j += 1) for (let i = 0; i < row; i += 1) heights[j * row + i] = heightAt(map, cx - size / 2 + (i - 0.5) * s, cz - size / 2 + (j - 0.5) * s);
  for (let j = 0; j < px; j += 1) {
    for (let i = 0; i < px; i += 1) {
      const x = cx - size / 2 + (i + 0.5) * s;
      const z = cz - size / 2 + (j + 0.5) * s;
      const h = (j + 1) * row + i + 1;
      const gx = (heights[h + 1]! - heights[h - 1]!) / (2 * s);
      const gz = (heights[h + row]! - heights[h - row]!) / (2 * s);
      const k = (j * px + i) * 4;
      const off = Math.abs(x) > hw || Math.abs(z) > hd;
      const c = off ? [0.55, 0.6, 0.68] : groundColor(map, x, z, heights[h]!, Math.hypot(gx, gz), s);
      const light = off ? 1 : shade(gx, gz);
      for (let n = 0; n < 3; n += 1) out[k + n] = c[n]! * light * 255;
      out[k + 3] = 255;
    }
  }
  return out;
}
