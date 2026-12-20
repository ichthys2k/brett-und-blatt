/*
 * Miniatur-Landschaft: Höhenraster und Anordnung der Kenney-Teile (alle CC0) als reine Daten ohne three und DOM.
 * Einheit „u“ = eine Kachel (1 u = `LAND_U` Meter). Ursprung = Tischmitte, +z zum eigenen Platz. Das Gelände besteht aus
 * Halbblöcken der Nature-Kit-Klippen (Gras oben, Erde oder Stein an den Seiten, je Halbstufe 0,5 u); die Ebene liegt auf
 * Tischhöhe (Stufe 1, Oberkante y = 0), das Flussbett eine Stufe tiefer, Hügel und Berge bis Stufe 12. Um das Spielfeld
 * (Radius `LAND_FREE`) bleibt es eben, gleich dahinter beginnt die Landschaft und endet am Rand der runden Tischplatte
 * (`LAND_PLATE`). Fluss und Straße folgen Bögen um das Brett, eine Holzbrücke verbindet sie.
 */
import type { KenneyPlacement, KenneyRotY } from '@brett-und-blatt/kenney3d/light';

/** Meter je Einheit (Kachel). */
export const LAND_U = 0.055;
/** Freier Radius um das Spielfeld in u (0,34 m): hier ist es eben. */
export const LAND_FREE = 6.2;
/** Radius der Geländescheibe in u (0,605 m, passt auf den runden Tisch mit 0,62 m). */
export const LAND_PLATE = 11;

const NATURE = 'nature-kit';
const TOWN = 'fantasy-town-kit';
const CASTLE = 'castle-kit';
const SUBURBAN = 'city-kit-suburban';

export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rot = (deg: number): KenneyRotY => ((((Math.round(deg / 90) * 90) % 360) + 360) % 360) as KenneyRotY;
const key = (i: number, j: number): string => `${i},${j}`;
const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Oberkante einer Zelle der Stufe n in u (Stufe 0 = Tischhöhe, Flussbett −1). */
export const levelTop = (n: number): number => n;

/* ------------------------------------------------------------------------------------------------------------ */
/* Raster                                                                                                          */
/* ------------------------------------------------------------------------------------------------------------ */

export interface Cell {
  i: number;
  j: number;
  /** Mitte der Zelle in u. */
  x: number;
  z: number;
  /** Stufe in ganzen Kacheln (−1 = Flussbett, 0 = Ebene, bis 6). */
  n: number;
}

/** Berge, Hügel und Kuppen: Mitte, Radius, Höhe in Halbstufen über der Ebene. */
const BUMPS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.5, -9.0, 5.4, 7],
  [-5.4, -8.0, 4.4, 5],
  [5.8, -7.8, 4.2, 5.5],
  [-9.0, -4.4, 3.8, 3.5],
  [9.4, -2.6, 3.8, 3.5],
  [8.8, 3.2, 3.6, 2.5],
  [8.6, 8.0, 3.0, 2],
  [-9.4, 4.0, 3.0, 2],
  [-3.6, 9.6, 2.8, 2],
  [4.6, 9.6, 2.6, 1.5],
];

const cellsOn = (pts: ReadonlyArray<readonly [number, number]>): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  const seen = new Set<string>();
  let last: [number, number] | null = null;
  const add = (i: number, j: number) => {
    const k = key(i, j);
    if (seen.has(k)) return;
    if (last && Math.abs(last[0] - i) + Math.abs(last[1] - j) > 1) {
      // Diagonalschritt: eine Zelle dazwischen, damit der Weg vierfach zusammenhängt.
      const mid: [number, number] = [i, last[1]];
      if (!seen.has(key(mid[0], mid[1]))) {
        seen.add(key(mid[0], mid[1]));
        out.push(mid);
      }
    }
    seen.add(k);
    out.push([i, j]);
    last = [i, j];
  };
  for (const [x, z] of pts) add(Math.floor(x), Math.floor(z));
  return out;
};

const arc = (r: number, from: number, to: number): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  const steps = Math.ceil((Math.abs(to - from) * Math.PI * r) / 180 / 0.15);
  for (let s = 0; s <= steps; s += 1) {
    const phi = ((from + ((to - from) * s) / steps) * Math.PI) / 180;
    out.push([r * Math.cos(phi), r * Math.sin(phi)]);
  }
  return out;
};
const radial = (phiDeg: number, r0: number, r1: number): Array<[number, number]> => {
  const phi = (phiDeg * Math.PI) / 180;
  const n = Math.ceil(Math.abs(r1 - r0) / 0.15);
  return Array.from({ length: n + 1 }, (_, s) => {
    const r = r0 + ((r1 - r0) * s) / n;
    return [r * Math.cos(phi), r * Math.sin(phi)] as [number, number];
  });
};

/** Fluss: Quelle am Berg hinten links, Bogen um das Brett nach Westen, Abfluss vorn links über den Tellerrand. */
export const RIVER_R = 8.8;
const RIVER = cellsOn([...radial(-112, 10.4, RIVER_R), ...arc(RIVER_R, -112, -208), ...radial(-208, RIVER_R, 12.4)]);
/** Straße: Bogen um das Brett durch Osten und Süden, dazu ein Abzweig über die Brücke nach Westen. */
export const ROAD_R = 6.95;
const ROAD_ARC = cellsOn(arc(ROAD_R, -68, 170));
const ROAD_SPUR = cellsOn(radial(170, ROAD_R, 10.4));

export interface Terrain {
  cells: Cell[];
  byKey: Map<string, Cell>;
  river: Set<string>;
  road: Set<string>;
  /** Zelle der Brücke (Straße kreuzt Fluss) und die Richtung der Straße dort. */
  bridge: { i: number; j: number; along: 'x' | 'z' } | null;
}

const DIRS0: ReadonlyArray<readonly [number, number]> = [[0, 1], [1, 0], [0, -1], [-1, 0]];
const hasKey = (s: Set<string>, i: number, j: number): boolean => s.has(key(i, j));

function buildTerrain(): Terrain {
  const river = new Set(RIVER.map(([i, j]) => key(i, j)));
  const road = new Set([...ROAD_ARC, ...ROAD_SPUR].map(([i, j]) => key(i, j)));
  const cells: Cell[] = [];
  const byKey = new Map<string, Cell>();
  for (let i = -12; i < 12; i += 1) {
    for (let j = -12; j < 12; j += 1) {
      const x = i + 0.5;
      const z = j + 0.5;
      const r = Math.hypot(x, z);
      if (r > LAND_PLATE) continue;
      const taper = smooth((r - (LAND_FREE + 0.2)) / 1.6);
      let h = 0;
      for (const [cx, cz, rad, hh] of BUMPS) {
        const d = Math.hypot(x - cx, z - cz) / rad;
        if (d < 1) h = Math.max(h, hh * (1 - d * d) ** 1.4);
      }
      // sanfte Unruhe, damit die Hänge nicht wie Kegel aussehen
      const wobble = taper * (0.4 * Math.sin(x * 0.83 + 1.3) * Math.cos(z * 0.71) + 0.15 * Math.sin((x + z) * 1.7));
      const n = Math.max(0, Math.min(7, Math.round(h * taper + (h > 0.3 ? 0.5 * wobble : 0))));
      const cell: Cell = { i, j, x, z, n };
      cells.push(cell);
      byKey.set(key(i, j), cell);
    }
  }
  // Straße eben, Flussbett tiefer, Ufer sanft.
  const bridgeCells: Cell[] = [];
  for (const c of cells) {
    const k = key(c.i, c.j);
    if (river.has(k)) {
      c.n = -1;
      if (road.has(k)) bridgeCells.push(c);
    } else if (road.has(k)) c.n = 0;
  }
  for (const c of cells) {
    const k = key(c.i, c.j);
    if (river.has(k) || road.has(k)) continue;
    const nearRiver = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([a, b]) => hasKey(river, c.i + a!, c.j + b!));
    if (nearRiver) c.n = Math.min(c.n, 0);
  }
  // Höhenunterschied zwischen Nachbarn höchstens eine Kachel, damit Hänge aus Klippenteilen passen.
  for (let pass = 0; pass < 40; pass += 1) {
    let changed = false;
    for (const c of cells) {
      if (river.has(key(c.i, c.j)) || road.has(key(c.i, c.j))) continue;
      for (const [di, dj] of DIRS0) {
        const nb = byKey.get(key(c.i + di, c.j + dj));
        if (nb && c.n > nb.n + 1) {
          c.n = nb.n + 1;
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
  let bridge: Terrain['bridge'] = null;
  const bc = bridgeCells[0];
  if (bc) {
    const east = hasKey(road, bc.i + 1, bc.j) || hasKey(road, bc.i - 1, bc.j);
    bridge = { i: bc.i, j: bc.j, along: east ? 'x' : 'z' };
  }
  return { cells, byKey, river, road, bridge };
}

export const TERRAIN: Terrain = buildTerrain();

/* ------------------------------------------------------------------------------------------------------------ */
/* Kacheln für Fluss und Straße                                                                                     */
/* ------------------------------------------------------------------------------------------------------------ */

/** Richtungen als Winkel der Drehung: S (+z) = 0, E (+x) = 90, N (−z) = 180, W (−x) = 270. */
const DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [0, 1, 0],
  [1, 0, 90],
  [0, -1, 180],
  [-1, 0, 270],
];

/** Passende Kachel und Drehung für ein Wegstück (Kenney-Grundstellung: gerade in z, Kurve S–E, Ende offen nach S, T ohne N). */
export function tileFor(arms: ReadonlySet<number>): { shape: 'end' | 'straight' | 'bend' | 'split' | 'cross' | 'single'; rotY: KenneyRotY } {
  const a = [...arms].sort((x, y) => x - y);
  if (a.length >= 4) return { shape: 'cross', rotY: 0 };
  if (a.length === 3) {
    const missing = [0, 90, 180, 270].find((d) => !arms.has(d))!;
    return { shape: 'split', rotY: rot(missing - 180) };
  }
  if (a.length === 2) {
    if ((a[1]! - a[0]!) % 180 === 0) return { shape: 'straight', rotY: rot(a[0]!) };
    const first = a[1]! - a[0]! === 90 ? a[0]! : a[1]!; // Paar (Winkel, Winkel+90)
    return { shape: 'bend', rotY: rot(first) };
  }
  if (a.length === 1) return { shape: 'end', rotY: rot(a[0]!) };
  return { shape: 'single', rotY: 0 };
}

/** Wege eines Wegsatzes in Zelle (i, j): Nachbarn im Satz, bei `openEdge` auch der Tellerrand. */
function armsOf(set: Set<string>, i: number, j: number, openEdge: boolean): Set<number> {
  const arms = new Set<number>();
  for (const [di, dj, ang] of DIRS) {
    const ni = i + di;
    const nj = j + dj;
    if (hasKey(set, ni, nj)) arms.add(ang);
    else if (openEdge && !TERRAIN.byKey.has(key(ni, nj))) arms.add(ang);
  }
  return arms;
}

const TILE_NAMES = {
  river: { end: 'ground_riverEnd', straight: 'ground_riverStraight', bend: 'ground_riverBend', split: 'ground_riverSplit', cross: 'ground_riverCross', single: 'ground_riverTile' },
  road: { end: 'ground_pathEnd', straight: 'ground_pathStraight', bend: 'ground_pathBend', split: 'ground_pathSplit', cross: 'ground_pathCross', single: 'ground_pathTile' },
} as const;

/* ------------------------------------------------------------------------------------------------------------ */
/* Platzierungen                                                                                                    */
/* ------------------------------------------------------------------------------------------------------------ */

/** Gelände aus Klippenteilen des Nature Kits: Blöcke als Sockel, Stufen und Ecken als Hänge (ohne Blockkanten). */
function blocks(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  for (const c of TERRAIN.cells) {
    const k = key(c.i, c.j);
    const onWay0 = TERRAIN.river.has(k) || TERRAIN.road.has(k);
    const lowerDirs: number[] = [];
    let minNb = c.n;
    for (const [di, dj, ang] of DIRS) {
      const nb = TERRAIN.byKey.get(key(c.i + di, c.j + dj));
      const h = nb ? nb.n : c.n - 1;
      minNb = Math.min(minNb, h);
      if (h < c.n) lowerDirs.push(ang);
    }
    const stone = c.n >= 3;
    const suffix = stone ? 'stone' : 'rock';
    for (let b = Math.min(minNb, c.n - 2); b <= c.n - 2; b += 1) out.push({ kit: NATURE, model: `cliff_block_${suffix}`, pos: [c.x, b, c.z] });
    if (c.n - 1 < minNb && c.n - 2 < minNb) {
      // Sockel reicht bis zum tiefsten Nachbarn
    }
    const y = c.n - 1;
    const L = new Set(lowerDirs);
    if (onWay0 || L.size === 0 || L.size >= 3 || (L.size === 2 && lowerDirs[0]! % 180 === lowerDirs[1]! % 180)) {
      out.push({ kit: NATURE, model: `cliff_block_${suffix}`, pos: [c.x, y, c.z] });
    } else if (L.size === 1) {
      out.push({ kit: NATURE, model: `cliff_steps_${suffix}`, pos: [c.x, y, c.z], rotY: rot(lowerDirs[0]! - 180) });
    } else {
      const [a1, a2] = [...L].sort((p, q) => p - q) as [number, number];
      const first = a2 - a1 === 90 ? a1 : a2; // Paar (Winkel, Winkel+90)
      out.push({ kit: NATURE, model: `cliff_stepsCorner_${suffix}`, pos: [c.x, y, c.z], rotY: rot(first - 90) });
    }
  }
  return out;
}

/** Felsen aus dem Nature Kit: Gipfel mit hohen Felsnadeln, Flanken und Hänge mit großen Brocken (Höhe heißt hier Fels). */
function rocks(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const rnd = seeded(77);
  const big = ['rock_largeA', 'rock_largeB', 'rock_largeC', 'rock_largeD', 'rock_largeE', 'rock_largeF'];
  const tall = ['rock_tallA', 'rock_tallB', 'rock_tallC', 'rock_tallD', 'rock_tallE', 'rock_tallF', 'rock_tallG', 'rock_tallH', 'rock_tallI', 'rock_tallJ'];
  const pick = (a: readonly string[]): string => a[Math.floor(rnd() * a.length)]!;
  for (const c of TERRAIN.cells) {
    if (c.n < 2 || Math.hypot(c.x, c.z) < LAND_FREE + 0.3) continue;
    const top = levelTop(c.n);
    let drop = 0;
    for (const [di, dj] of DIRS) {
      const nb = TERRAIN.byKey.get(key(c.i + di, c.j + dj));
      drop = Math.max(drop, c.n - (nb ? nb.n : 0));
    }
    const jx = (rnd() - 0.5) * 0.4;
    const jz = (rnd() - 0.5) * 0.4;
    const r = rnd();
    if (c.n >= 5) {
      // Gipfelzone: dichte Felsnadeln
      out.push({ kit: NATURE, model: pick(tall), pos: [c.x + jx, top - 0.1, c.z + jz], rotY: rot(rnd() * 360), scale: 1.5 + (c.n - 4) * 0.4 + rnd() * 0.5 });
      if (r < 0.5) out.push({ kit: NATURE, model: pick(big), pos: [c.x - jx, top - 0.2, c.z - jz], rotY: rot(rnd() * 360), scale: 1.6 });
    } else if (c.n >= 3) {
      // Bergflanke: große Brocken, an steilen Kanten häufiger und größer
      if (drop >= 1 && r < 0.6) out.push({ kit: NATURE, model: pick(big), pos: [c.x + jx, top - 0.1, c.z + jz], rotY: rot(rnd() * 360), scale: 1.3 + rnd() * 0.7 });
      if (drop >= 1 && r < 0.25) out.push({ kit: NATURE, model: pick(tall), pos: [c.x - jx, top - 0.1, c.z - jz], rotY: rot(rnd() * 360), scale: 1.1 + rnd() * 0.5 });
    } else if (r < 0.25) {
      // Hügelhänge: kleinere Felsen
      out.push({ kit: NATURE, model: pick(big), pos: [c.x + jx, top - 0.05, c.z + jz], rotY: rot(rnd() * 360), scale: 0.8 + rnd() * 0.6 });
    }
  }
  return out;
}

/** Kacheln für Fluss und Straße. */
function ways(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  for (const c of TERRAIN.cells) {
    const k = key(c.i, c.j);
    if (TERRAIN.river.has(k)) {
      const t = tileFor(armsOf(TERRAIN.river, c.i, c.j, true));
      out.push({ kit: NATURE, model: TILE_NAMES.river[t.shape], pos: [c.x, levelTop(-1) + 0.06, c.z], rotY: t.rotY });
    } else if (TERRAIN.road.has(k)) {
      const set = new Set([...TERRAIN.road]);
      const t = tileFor(armsOf(set, c.i, c.j, false));
      out.push({ kit: NATURE, model: TILE_NAMES.road[t.shape], pos: [c.x, levelTop(0) + 0.06, c.z], rotY: t.rotY });
    }
  }
  const b = TERRAIN.bridge;
  if (b) out.push({ kit: NATURE, model: 'bridge_wood', pos: [b.i + 0.5, levelTop(0), b.j + 0.5], rotY: b.along === 'x' ? 90 : 0 });
  return out;
}

const free = (c: Cell): boolean => Math.hypot(c.x, c.z) < LAND_FREE - 0.1;
const onWay = (c: Cell): boolean => TERRAIN.river.has(key(c.i, c.j)) || TERRAIN.road.has(key(c.i, c.j));

/** Bäume, Büsche, Felsen, Felder und Bauten auf dem Gelände. */
function decor(): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const rnd = seeded(2027);
  const pines = ['tree_pineTallA', 'tree_pineTallB', 'tree_pineTallC', 'tree_pineDefaultA', 'tree_pineRoundA', 'tree_pineSmallA'];
  const oaks = ['tree_oak', 'tree_default', 'tree_detailed', 'tree_fat', 'tree_tall'];
  const flowers = ['flower_redA', 'flower_yellowB', 'flower_purpleA', 'flower_redC', 'flower_yellowA'];
  const taken = new Set<string>();
  // Felder östlich der Straße
  const fields: Array<[number, number, string]> = [
    [8, -3, 'crops_wheatStageB'],
    [8, -2, 'crops_cornStageC'],
    [9, -3, 'crops_wheatStageA'],
    [9, -2, 'crops_leafsStageB'],
  ];
  for (const [i, j, crop] of fields) {
    const c = TERRAIN.byKey.get(key(i, j));
    if (!c || c.n > 0 || onWay(c)) continue;
    taken.add(key(i, j));
    out.push({ kit: NATURE, model: 'crops_dirtDoubleRow', pos: [c.x, levelTop(c.n) + 0.005, c.z], rotY: 90 });
    for (const dz of [-0.22, 0.22]) out.push({ kit: NATURE, model: crop, pos: [c.x, levelTop(c.n) + 0.05, c.z + dz], scale: 0.55 });
  }
  for (const c of TERRAIN.cells) {
    const k = key(c.i, c.j);
    if (taken.has(k) || free(c) || onWay(c) ) continue;
    const top = levelTop(c.n);
    const r = rnd();
    const jx = (rnd() - 0.5) * 0.5;
    const jz = (rnd() - 0.5) * 0.5;
    const pos: [number, number, number] = [c.x + jx, top, c.z + jz];
    const s = 0.55 + rnd() * 0.3;
    if (c.n >= 5) continue;
    if (c.n >= 3) {
      if (r < 0.12) out.push({ kit: NATURE, model: pines[Math.floor(rnd() * pines.length)]!, pos, scale: s });
      else if (r < 0.2) out.push({ kit: NATURE, model: 'rock_smallA', pos, scale: 0.7 });
    } else if (c.n >= 2) {
      if (r < 0.62) out.push({ kit: NATURE, model: pines[Math.floor(rnd() * pines.length)]!, pos, scale: s });
      else if (r < 0.72) out.push({ kit: NATURE, model: 'rock_tallH', pos, scale: 0.45 });
    } else if (c.n === 1) {
      if (r < 0.45) out.push({ kit: NATURE, model: rnd() < 0.5 ? oaks[Math.floor(rnd() * oaks.length)]! : pines[Math.floor(rnd() * pines.length)]!, pos, scale: s });
      else if (r < 0.58) out.push({ kit: NATURE, model: 'plant_bush', pos, scale: 0.7 });
    } else if (r < 0.14) out.push({ kit: NATURE, model: oaks[Math.floor(rnd() * oaks.length)]!, pos, scale: s });
    else if (r < 0.24) out.push({ kit: NATURE, model: 'plant_bushLarge', pos, scale: 0.7 });
    else if (r < 0.34) out.push({ kit: NATURE, model: flowers[Math.floor(rnd() * flowers.length)]!, pos, scale: 1.1 });
    else if (r < 0.39) out.push({ kit: NATURE, model: 'rock_smallC', pos, scale: 0.8 });
  }
  // Windmühle auf dem östlichen Hügel
  const mill = TERRAIN.cells.filter((c) => Math.hypot(c.x - 8.6, c.z - 3.0) < 1.2).sort((a, b) => b.n - a.n)[0];
  if (mill) out.push({ kit: TOWN, model: 'windmill', pos: [mill.x, levelTop(mill.n) + 0.74, mill.z], scale: 0.42 });
  // Burgturm auf dem rechten Berg
  const keep = TERRAIN.cells.filter((c) => Math.hypot(c.x - 5.6, c.z + 8.2) < 1.3).sort((a, b) => b.n - a.n)[0];
  if (keep) {
    const t = levelTop(keep.n);
    out.push({ kit: CASTLE, model: 'tower-square-base', pos: [keep.x, t, keep.z], scale: 0.5 });
    out.push({ kit: CASTLE, model: 'tower-square-mid-windows', pos: [keep.x, t + 0.5, keep.z], scale: 0.5 });
    out.push({ kit: CASTLE, model: 'tower-square-top-roof-high', pos: [keep.x, t + 1.0, keep.z], scale: 0.5 });
    out.push({ kit: CASTLE, model: 'flag-pennant', pos: [keep.x, t + 1.7, keep.z], scale: 0.5 });
  }
  // Häuser außen an der Straße (vorn rechts), Zeltplatz am Westufer
  for (const [phi, rr, ry] of [[40, 8.1, 270], [62, 8.2, 270], [84, 8.0, 180]] as const) {
    const a = (phi * Math.PI) / 180;
    const x = rr * Math.cos(a);
    const z = rr * Math.sin(a);
    const c = TERRAIN.byKey.get(key(Math.floor(x), Math.floor(z)));
    if (c && c.n <= 1 && !onWay(c)) out.push({ kit: SUBURBAN, model: `building-type-${'cfk'[Math.floor(phi) % 3]}`, pos: [x, levelTop(c.n), z], rotY: rot(ry), scale: 0.42 });
  }
  out.push({ kit: NATURE, model: 'tent_detailedOpen', pos: [-7.3, 0, -3.4], rotY: 90, scale: 0.5 });
  out.push({ kit: NATURE, model: 'campfire_logs', pos: [-6.7, 0, -2.4], scale: 0.6 });
  out.push({ kit: NATURE, model: 'canoe', pos: [-8.0, levelTop(-1) + 0.02, -2.0], rotY: 0, scale: 0.55 });
  return out;
}

/** Alle Teile der Landschaft. */
export const LANDSCHAFT: readonly KenneyPlacement[] = [...blocks(), ...rocks(), ...ways(), ...decor()];

export function landschaftRefs(): Array<{ kit: string; model: string }> {
  const seen = new Map<string, { kit: string; model: string }>();
  for (const p of LANDSCHAFT) seen.set(`${p.kit}/${p.model}`, { kit: p.kit, model: p.model });
  return [...seen.values()];
}
