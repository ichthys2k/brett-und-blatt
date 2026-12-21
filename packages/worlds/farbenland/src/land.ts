import { axisWorld, buildFlow, cellIndex, createStratMap, nextRandom, seedNumber, type StratMap } from '@brett-und-blatt/strategie/light';
import { MAP_SIZE, type LandTheme, type ResourceKind } from './types';

/*
 * Landschaften von Farbenland: 64 × 64 Felder zu 1 m, punktsymmetrisch (Feld i liegt gegenüber von Feld 4095 − i). Team Brett
 * wohnt unten links, Team Blatt oben rechts. Alles Freie hängt zusammen und ist mindestens zwei Felder breit.
 */

export type LandSceneryKind = 'baumgruppe' | 'fels' | 'busch' | 'blumen' | 'zaun' | 'bruecke' | 'steg';

export interface LandScenery {
  /**
   * `baumgruppe` und `fels` stehen auf belegten Feldern (Halbmesser = `size` in m); `bruecke` liegt über freien Feldern im Fluss
   * (Länge = `size`, `rot` = Laufrichtung, 0 entlang z); `busch`, `blumen`, `zaun` sind Schmuck ohne Wirkung (`size` 1 = üblich).
   */
  what: LandSceneryKind;
  x: number;
  z: number;
  rot: number;
  size: number;
}

export interface LandResource {
  kind: ResourceKind;
  /** Mitte des Felds. */
  x: number;
  z: number;
}

export interface Land {
  theme: LandTheme;
  /** Belegt sind Wasser, Wald und Fels sowie am Anfang die Rohstoffe (ohne Häuser). */
  map: StratMap;
  /** 1 = Wasser. */
  water: Uint8Array;
  /** 0 Wiese, 1 Weg, 2 Platz (wie `StratStageProps.floor`). */
  floor: Uint8Array;
  scenery: LandScenery[];
  /** Kennung im Rahmen (`ActorRow.id`) = Stelle in der Liste + 1. */
  resources: LandResource[];
  homes: { 1: [number, number]; 2: [number, number] };
  /** 1 = färbbar (Land ohne Wasser, Wald und Fels; Felder unter Rohstoffen und Gebäuden zählen mit). */
  paintable: Uint8Array;
  /** Zahl der färbbaren Felder. */
  cells: number;
  /** Mitten der Rohstoffgruppen (Bot, große Karte). */
  spots: [number, number][];
}

const N = MAP_SIZE;
const LAST = N * N - 1;
const HOME: [number, number] = [-22, 22];

const at = (cx: number, cz: number): number => cz * N + cx;
const near = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);

/** Felder, deren Mitte höchstens `r` von (x, z) entfernt ist. */
export function cellsAround(m: Pick<StratMap, 'size' | 'cell'>, x: number, z: number, r: number, visit: (i: number, d2: number) => void): void {
  const h = (m.size * m.cell) / 2;
  const x0 = Math.max(0, Math.ceil(x + h - r - 0.5));
  const x1 = Math.min(m.size - 1, Math.floor(x + h + r - 0.5));
  const z0 = Math.max(0, Math.ceil(z + h - r - 0.5));
  const z1 = Math.min(m.size - 1, Math.floor(z + h + r - 0.5));
  for (let cz = z0; cz <= z1; cz += 1) {
    for (let cx = x0; cx <= x1; cx += 1) {
      const d2 = (cx + 0.5 - h - x) ** 2 + (cz + 0.5 - h - z) ** 2;
      if (d2 <= r * r) visit(cz * m.size + cx, d2);
    }
  }
}

/** Alle Landschaften gleichen Samens sind gleich; das Ergebnis gehört dem Aufrufer. */
export function createLand(theme: LandTheme, seed: string): Land {
  for (let round = 0; round < 40; round += 1) {
    const land = tryLand(theme, { rng: seedNumber(`${theme}:${seed}:${round}`) });
    if (land) return land;
  }
  throw new Error(`Keine Landschaft für ${theme}/${seed}`);
}

function tryLand(theme: LandTheme, holder: { rng: number }): Land | null {
  const rnd = (lo = 0, hi = 1): number => lo + nextRandom(holder) * (hi - lo);
  const map = createStratMap(N);
  const water = new Uint8Array(N * N);
  const floor = new Uint8Array(N * N);
  /** Wald und Fels. */
  const solid = new Uint8Array(N * N);
  const scenery: LandScenery[] = [];
  const both = (what: LandSceneryKind, x: number, z: number, rot: number, size: number): void => {
    scenery.push({ what, x, z, rot, size }, { what, x: -x, z: -z, rot: rot + Math.PI, size });
  };
  const set = (g: Uint8Array, i: number, v: number): void => {
    g[i] = v;
    g[LAST - i] = v;
  };
  const disc = (g: Uint8Array, x: number, z: number, r: number, v: number): void => cellsAround(map, x, z, r, (i) => set(g, i, v));

  // Rohstoffgruppen einer Hälfte: Zuhause, die nahe Wiese, die eigene Ecke, der Weg zur Mitte.
  const j = (v: number, by = 1.5): number => v + rnd(-by, by);
  const flip = rnd() < 0.5;
  const turn = (x: number, z: number): [number, number] => (flip ? [-z, -x] : [x, z]);
  const groups: { x: number; z: number; bloom: number; tree: number }[] = [
    { x: j(-14.5, 1), z: j(26, 1), bloom: 0, tree: 6 },
    { x: j(-26.5, 1), z: j(14, 1), bloom: 6, tree: 0 },
  ];
  const homeSwap = rnd() < 0.5;
  if (homeSwap) {
    [groups[0]!.bloom, groups[1]!.bloom] = [groups[1]!.bloom, groups[0]!.bloom];
    [groups[0]!.tree, groups[1]!.tree] = [groups[1]!.tree, groups[0]!.tree];
  }
  const far: [number, number, number, number][] = [
    [j(-24), j(-6), 4, 3],
    [j(3), j(24), 3, 4],
    [j(-25, 2), j(-25, 2), 3, 2],
  ];
  if (theme !== 'herbst') far.push([j(-7), j(9), 2, 2]);
  else far.push([j(-14), j(5), 2, 2]);
  for (const [x, z, bloom, tree] of far) {
    const [gx, gz] = turn(x, z);
    groups.push({ x: gx, z: gz, bloom, tree });
  }
  const spots: [number, number][] = groups.map((g) => [g.x, g.z]);
  const all = [...spots, ...spots.map(([x, z]) => [-x, -z] as [number, number])];
  const clear = (x: number, z: number, r: number): boolean => near(x, z, ...HOME) > r + 9 && near(-x, -z, ...HOME) > r + 9 && all.every(([a, b]) => near(x, z, a, b) > r + 3.8);

  /* ---------- Wasser ---------- */
  if (theme === 'wiese') {
    const lobes = 3 + Math.floor(rnd() * 3);
    const reach = rnd(2.4, 4.2);
    const turnBy = rnd(0, Math.PI);
    for (let k = 0; k < lobes; k += 1) {
      const a = turnBy + (k / lobes) * Math.PI;
      disc(water, Math.cos(a) * reach, Math.sin(a) * reach, rnd(2.2, 3), 1);
    }
    disc(water, 0, 0, reach, 1);
    for (let k = 0, n = 0; k < 30 && n < 1; k += 1) {
      const [x, z, r] = [rnd(-26, 26), rnd(-26, 26), rnd(2.2, 3)];
      if (near(x, z, 0, 0) < 13 || !clear(x, z, r)) continue;
      disc(water, x, z, r, 1);
      disc(water, x + rnd(-1.6, 1.6), z + rnd(-1.6, 1.6), r * 0.8, 1);
      n += 1;
    }
  } else if (theme === 'herbst') {
    // Fluss zwischen den Häusern entlang der Diagonale x = z; die Biegung ist ungerade, also punktsymmetrisch.
    const wave = rnd(1.5, 3.2) * (rnd() < 0.5 ? 1 : -1);
    const beat = rnd(0.13, 0.19);
    const half = rnd(1.7, 2.2);
    const line = (t: number): [number, number] => {
      const off = Math.sin(t * beat) * wave;
      return [t * Math.SQRT1_2 + off * Math.SQRT1_2, t * Math.SQRT1_2 - off * Math.SQRT1_2];
    };
    for (let t = 0; t <= 50; t += 0.4) disc(water, ...line(t), half + 0.35 * Math.sin(t * 0.5), 1);
    const cut = (t: number, wide: number): void => {
      const [x, z] = line(t);
      const [ax, az] = line(t + 0.5);
      const [bx, bz] = line(t - 0.5);
      const l = Math.hypot(ax - bx, az - bz) || 1;
      const [dx, dz] = [-(az - bz) / l, (ax - bx) / l];
      const long = half + 1.6;
      for (let a = -long; a <= long; a += 0.35) {
        for (let b = -wide; b <= wide; b += 0.35) {
          const i = cellIndex(map, x + dx * a - dz * b, z + dz * a + dx * b);
          set(water, i, 0);
          set(floor, i, 1);
        }
      }
      if (t === 0) scenery.push({ what: 'bruecke', x: 0, z: 0, rot: Math.atan2(dx, dz), size: long * 2 });
      else both('bruecke', x, z, Math.atan2(dx, dz), long * 2);
    };
    cut(rnd(13, 19), 1.7);
    if (rnd() < 0.6) cut(0, 1.4);
    else cut(rnd(28, 33), 1.7);
  } else {
    let n = 0;
    disc(water, rnd(-2.5, 2.5), rnd(-2.5, 2.5), rnd(2.6, 3.6), 1);
    for (let k = 0; k < 160 && n < 7; k += 1) {
      const [x, z, r] = [rnd(-30, 30), rnd(-30, 30), rnd(2.4, 4.4)];
      if (!clear(x, z, r)) continue;
      disc(water, x, z, r, 1);
      const a = rnd(0, Math.PI * 2);
      if (clear(x + Math.cos(a) * r, z + Math.sin(a) * r, r * 0.8)) disc(water, x + Math.cos(a) * r, z + Math.sin(a) * r, r * 0.8, 1);
      n += 1;
    }
    // Wege zwischen den Lagunen halten jede Gruppe erreichbar.
    const line = (ax: number, az: number, bx: number, bz: number): void => {
      const steps = Math.ceil(near(ax, az, bx, bz) * 2);
      const bow = rnd(-4, 4);
      for (let k = 0; k <= steps; k += 1) {
        const t = k / steps;
        const s = Math.sin(t * Math.PI) * bow;
        const x = ax + (bx - ax) * t + s;
        const z = az + (bz - az) * t + s;
        disc(water, x, z, 1.8, 0);
        disc(floor, x, z, 0.8, 1);
      }
    };
    for (const [x, z] of spots.slice(2)) line(...HOME, x, z);
    line(...spots[5]!, -spots[5]![0], -spots[5]![1]);
    line(...spots[4]!, -spots[3]![0], -spots[3]![1]);
  }

  /* ---------- Wald und Fels ---------- */
  const woods = theme === 'wiese' ? 8 : theme === 'herbst' ? 6 : 2;
  const rocks = theme === 'strand' ? 3 : 2;
  const clump = (what: 'baumgruppe' | 'fels', count: number, lo: number, hi: number): void => {
    for (let k = 0, n = 0; k < count * 25 && n < count; k += 1) {
      const [x, z, r] = [rnd(-30, 30), rnd(-30, 30), rnd(lo, hi)];
      if (!clear(x, z, r)) continue;
      let free = true;
      cellsAround(map, x, z, r + 2.2, (i) => {
        if (water[i] || solid[i] || floor[i]) free = false;
      });
      if (!free || near(x, z, 0, 0) < r + 2) continue;
      disc(solid, x, z, r, 1);
      both(what, x, z, rnd(0, Math.PI * 2), r);
      n += 1;
    }
  };
  clump('baumgruppe', woods, 1.5, 2.9);
  clump('fels', rocks, 0.9, 1.4);

  // Zu schmale Durchgänge schließen, bis alles Freie Teil eines 2 × 2-Blocks ist.
  const open = (cx: number, cz: number): boolean => cx >= 0 && cz >= 0 && cx < N && cz < N && !water[at(cx, cz)] && !solid[at(cx, cz)];
  const fill = (i: number): void => {
    if (theme === 'strand') set(water, i, 1);
    else {
      set(solid, i, 1);
      set(floor, i, 0);
      if (i <= LAST - i) both('fels', axisWorld(map, i % N), axisWorld(map, Math.floor(i / N)), rnd(0, 6), 0.6);
    }
  };
  for (let again = true; again; ) {
    again = false;
    for (let cz = 0; cz < N / 2; cz += 1) {
      for (let cx = 0; cx < N; cx += 1) {
        if (!open(cx, cz)) continue;
        const ok = [-1, 0].some((a) => [-1, 0].some((b) => open(cx + a, cz + b) && open(cx + a + 1, cz + b) && open(cx + a, cz + b + 1) && open(cx + a + 1, cz + b + 1)));
        if (ok) continue;
        fill(at(cx, cz));
        again = true;
      }
    }
  }
  for (let i = 0; i <= LAST; i += 1) map.blocked[i] = water[i] || solid[i] ? 1 : 0;
  const reach = buildFlow(map, cellIndex(map, ...HOME)).dist;
  if (reach[cellIndex(map, -HOME[0], -HOME[1])] === 0xffff) return null;
  let lost = 0;
  for (let i = 0; i <= LAST / 2; i += 1) {
    if (map.blocked[i] || reach[i] !== 0xffff) continue;
    fill(i);
    lost += 1;
  }
  if (lost > 260) return null;
  const paintable = new Uint8Array(N * N);
  let cells = 0;
  for (let i = 0; i <= LAST; i += 1) {
    map.blocked[i] = water[i] || solid[i] ? 1 : 0;
    paintable[i] = map.blocked[i] ? 0 : 1;
    cells += paintable[i]!;
  }
  if (cells < 2700) return null;

  /* ---------- Rohstoffe ---------- */
  const resources: LandResource[] = [];
  const taken = new Uint8Array(N * N);
  for (const g of groups) {
    const plan: ResourceKind[] = [...Array.from({ length: g.bloom }, () => 'farbblume' as const), ...Array.from({ length: g.tree }, () => 'baum' as const)];
    // Blumen auf der einen, Bäume auf der anderen Seite der Gruppe.
    const a = rnd(0, Math.PI * 2);
    const mixed = g.bloom > 0 && g.tree > 0;
    for (const kind of plan) {
      const [ox, oz] = mixed ? [Math.cos(a) * (kind === 'baum' ? 2 : -2), Math.sin(a) * (kind === 'baum' ? 2 : -2)] : [0, 0];
      let best = -1;
      let bestD = Infinity;
      cellsAround(map, g.x + ox, g.z + oz, 6, (i, d2) => {
        const cx = i % N;
        const cz = (i - cx) / N;
        if (map.blocked[i] || floor[i] === 1 || cx < 1 || cz < 1 || cx > N - 2 || cz > N - 2) return;
        // Um jeden Rohstoff bleibt ein freier Ring; so kann nichts eingesperrt werden.
        for (let dz = -1; dz <= 1; dz += 1) for (let dx = -1; dx <= 1; dx += 1) if (taken[at(cx + dx, cz + dz)] || map.blocked[at(cx + dx, cz + dz)]) return;
        const x = axisWorld(map, cx);
        const z = axisWorld(map, cz);
        if (Math.max(Math.abs(x - HOME[0]), Math.abs(z - HOME[1])) < 4.6) return;
        const d = d2 + rnd(0, 3);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      if (best < 0) return null;
      taken[best] = 1;
      taken[LAST - best] = 1;
      const x = axisWorld(map, best % N);
      const z = axisWorld(map, Math.floor(best / N));
      resources.push({ kind, x, z }, { kind, x: -x, z: -z });
    }
  }
  for (let i = 0; i <= LAST; i += 1) if (taken[i]) map.blocked[i] = 1;

  /* ---------- Schmuck ---------- */
  cellsAround(map, HOME[0], HOME[1], 3.7, (i) => set(floor, i, 2));
  const decor = (what: LandSceneryKind, count: number): void => {
    for (let k = 0, n = 0; k < count * 12 && n < count; k += 1) {
      const [x, z] = [rnd(-31, 31), rnd(-31, 31)];
      const i = cellIndex(map, x, z);
      if (map.blocked[i] || floor[i] || near(x, z, ...HOME) < 6 || near(-x, -z, ...HOME) < 6) continue;
      both(what, x, z, rnd(0, Math.PI * 2), rnd(0.7, 1.2));
      n += 1;
    }
  };
  decor('busch', theme === 'strand' ? 8 : 14);
  decor('blumen', theme === 'wiese' ? 22 : 10);
  for (const [dx, dz, rot] of [[-6, -1, 0], [-6, 1, 0], [1, 6, Math.PI / 2], [-1, 6, Math.PI / 2]] as const) both('zaun', HOME[0] + dx, HOME[1] + dz, rot, 1);
  map.version = 1;
  return { theme, map, water, floor, scenery, resources, homes: { 1: [...HOME], 2: [-HOME[0], -HOME[1]] }, paintable, cells, spots: all };
}
