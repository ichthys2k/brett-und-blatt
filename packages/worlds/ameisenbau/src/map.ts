import { axisWorld, createStratMap, nextRandom, seedNumber, type StratMap } from '@brett-und-blatt/strategie/light';
import type { SourceKind } from './data';

/*
 * Karte: 48 × 48 m, punktsymmetrisch. In zwei Ecken liegt je ein Bau, von oben aufgeschnitten: Felder von 3 m Kantenlänge aus
 * Erde, Stein oder offenem Gang. Dazwischen die Wiese mit Hindernissen und Futterstellen.
 */
export const CELLS = 48;
/** Kantenlänge eines Erdblocks in Metern (= Feldern). */
export const BLOCK = 3;
/** Blöcke je Kante. */
export const BLOCKS = CELLS / BLOCK;
/** Kantenlänge eines Baus in Blöcken. */
export const NEST = 6;

export const Ground = {
  wiese: 0,
  erde: 1,
  stein: 2,
  /** Offener Gang oder Königinnenkammer: von Anfang an frei, nicht bebaubar. */
  gang: 3,
  /** Ausgegrabener Block: Platz für eine Kammer. */
  raum: 4,
} as const;

export type NestTeam = 0 | 1 | 2;
export const blockIndex = (bx: number, bz: number): number => bz * BLOCKS + bx;
export const blockAt = (x: number, z: number): number => {
  const c = (v: number) => Math.max(0, Math.min(BLOCKS - 1, Math.floor((v + CELLS / 2) / BLOCK)));
  return blockIndex(c(x), c(z));
};
export const blockCentre = (i: number): [number, number] => {
  const at = (b: number) => (b + 0.5) * BLOCK - CELLS / 2;
  return [at(i % BLOCKS), at(Math.floor(i / BLOCKS))];
};
/** Punktspiegelung: aus dem einen Bau wird der andere. */
export const mirrorBlock = (i: number): number => BLOCKS * BLOCKS - 1 - i;
export const nestOf = (i: number): NestTeam => {
  const bx = i % BLOCKS;
  const bz = Math.floor(i / BLOCKS);
  if (bx < NEST && bz >= BLOCKS - NEST) return 1;
  if (bx >= BLOCKS - NEST && bz < NEST) return 2;
  return 0;
};
export const inNest = (team: 1 | 2, x: number, z: number): boolean => nestOf(blockAt(x, z)) === team;

export function neighbours(i: number): number[] {
  const bx = i % BLOCKS;
  const bz = Math.floor(i / BLOCKS);
  const out: number[] = [];
  if (bx > 0) out.push(i - 1);
  if (bx < BLOCKS - 1) out.push(i + 1);
  if (bz > 0) out.push(i - BLOCKS);
  if (bz < BLOCKS - 1) out.push(i + BLOCKS);
  return out;
}
export const isOpen = (g: number | undefined): boolean => g === Ground.wiese || g === Ground.gang || g === Ground.raum;

/** Königinnenkammer (2 × 2) und erster Gang von Team 1, in Blöcken. */
const HOME_BLOCKS = [blockIndex(1, 13), blockIndex(2, 13), blockIndex(1, 14), blockIndex(2, 14)];
const TUNNEL = [blockIndex(2, 12), blockIndex(2, 11), blockIndex(2, 10)];
export const HOMES: Readonly<Record<1 | 2, readonly [number, number]>> = { 1: [-18, 18], 2: [18, -18] };

export interface Obstacle {
  what: 'gras' | 'blume' | 'pilz' | 'kiesel';
  x: number;
  z: number;
  r: number;
  turn: number;
}
export interface SourcePlace {
  kind: SourceKind;
  x: number;
  z: number;
}
/** Futterstellen für Team 1; jede hat ihr Gegenstück. Dazu eine Beere in der Mitte. */
const PLACES: readonly SourcePlace[] = [
  { kind: 'kruemel', x: -14.5, z: -1.5 },
  { kind: 'kruemel', x: -0.5, z: 15.5 },
  { kind: 'kruemel', x: -8.5, z: -9.5 },
  { kind: 'kruemel', x: 7.5, z: 21.5 },
  { kind: 'beere', x: -19.5, z: -19.5 },
];

export interface AntMap {
  ground: Uint8Array;
  /** Blöcke mit vergrabenem Samen (1). */
  finds: Uint8Array;
  sources: SourcePlace[];
  obstacles: Obstacle[];
}

export function createAntMap(seed: string): AntMap {
  const rng = { rng: seedNumber(`ameisen-${seed}`) };
  const rnd = () => nextRandom(rng);
  const ground = new Uint8Array(BLOCKS * BLOCKS);
  const finds = new Uint8Array(BLOCKS * BLOCKS);
  const both = (i: number, set: (j: number) => void) => {
    set(i);
    set(mirrorBlock(i));
  };
  for (let i = 0; i < ground.length; i += 1) if (nestOf(i) !== 0) ground[i] = Ground.erde;
  for (const i of [...HOME_BLOCKS, ...TUNNEL]) both(i, (j) => (ground[j] = Ground.gang));

  const earth = () => [...ground.keys()].filter((i) => nestOf(i) === 1 && ground[i] === Ground.erde);
  // Steine: nie neben Königin oder Gang, und jeder Erdblock bleibt erreichbar.
  for (let n = 0, guard = 0; n < 3 && guard < 60; guard += 1) {
    const list = earth();
    const i = list[Math.floor(rnd() * list.length)]!;
    if (neighbours(i).some((j) => ground[j] === Ground.gang)) continue;
    ground[i] = Ground.stein;
    if (!allReachable(ground)) {
      ground[i] = Ground.erde;
      continue;
    }
    ground[mirrorBlock(i)] = Ground.stein;
    n += 1;
  }
  for (let n = 0, guard = 0; n < 5 && guard < 60; guard += 1) {
    const list = earth();
    const i = list[Math.floor(rnd() * list.length)]!;
    if (finds[i]) continue;
    both(i, (j) => (finds[j] = 1));
    n += 1;
  }

  const sources: SourcePlace[] = PLACES.flatMap((p) => [p, { kind: p.kind, x: -p.x, z: -p.z }]);
  sources.push({ kind: 'beere', x: 0.5, z: 0.5 });

  // Hindernisse mit Abstand zueinander, zu Bauten und Futter: So entsteht nie eine Sackgasse.
  const obstacles: Obstacle[] = [];
  const kinds = ['gras', 'kiesel', 'blume', 'gras', 'pilz'] as const;
  for (let guard = 0; obstacles.length < 22 && guard < 600; guard += 1) {
    const what = kinds[(obstacles.length / 2) % kinds.length]!;
    const r = what === 'kiesel' ? 1 : 0.5;
    const snap = (v: number) => (what === 'kiesel' ? Math.round(v) : Math.floor(v) + 0.5);
    const x = snap((rnd() - 0.5) * (CELLS - 5));
    const z = snap((rnd() - 0.5) * (CELLS - 5));
    const turn = rnd();
    const nearNest = [-4, 0, 4].some((dx) => [-4, 0, 4].some((dz) => nestOf(blockAt(x + dx, z + dz)) !== 0));
    if (nearNest || Math.hypot(x, z) < 4) continue;
    if (sources.some((s) => Math.hypot(s.x - x, s.z - z) < 3.6)) continue;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < 4)) continue;
    obstacles.push({ what, x, z, r, turn }, { what, x: -x, z: -z, r, turn: (turn + 0.5) % 1 });
  }
  return { ground, finds, sources, obstacles };
}

/** Lässt sich jeder Erdblock von Team 1 irgendwann freigraben? */
function allReachable(ground: Uint8Array): boolean {
  const seen = new Set<number>(HOME_BLOCKS);
  const stack = [...HOME_BLOCKS];
  while (stack.length > 0) {
    for (const j of neighbours(stack.pop()!)) {
      if (seen.has(j) || nestOf(j) !== 1 || ground[j] === Ground.stein) continue;
      seen.add(j);
      stack.push(j);
    }
  }
  return [...ground.keys()].every((i) => nestOf(i) !== 1 || ground[i] === Ground.stein || seen.has(i));
}

/** Setzt die 3 × 3 Felder eines Blocks. */
export function setBlockCells(m: StratMap, i: number, on: boolean): void {
  const x0 = (i % BLOCKS) * BLOCK;
  const z0 = Math.floor(i / BLOCKS) * BLOCK;
  for (let z = 0; z < BLOCK; z += 1) for (let x = 0; x < BLOCK; x += 1) m.blocked[(z0 + z) * CELLS + x0 + x] = on ? 1 : 0;
  m.version += 1;
}

/** Begehbarkeit aus Boden, Hindernissen und Futterstellen. */
export function walkMap(ground: Uint8Array, map: Pick<AntMap, 'sources' | 'obstacles'>): StratMap {
  const m = createStratMap(CELLS, 1);
  ground.forEach((g, i) => {
    if (!isOpen(g)) setBlockCells(m, i, true);
  });
  for (let z = 0; z < CELLS; z += 1) {
    for (let x = 0; x < CELLS; x += 1) {
      const wx = axisWorld(m, x);
      const wz = axisWorld(m, z);
      if (map.obstacles.some((o) => Math.max(Math.abs(o.x - wx), Math.abs(o.z - wz)) < o.r) || map.sources.some((s) => Math.abs(s.x - wx) < 0.5 && Math.abs(s.z - wz) < 0.5)) m.blocked[z * CELLS + x] = 1;
    }
  }
  return m;
}

/** Bodenart je Feld für die Bühne (1 = Erde im Bau, sonst Wiese). */
export function floorGrid(): Uint8Array {
  const out = new Uint8Array(CELLS * CELLS);
  for (let z = 0; z < CELLS; z += 1) for (let x = 0; x < CELLS; x += 1) if (nestOf(blockIndex(Math.floor(x / BLOCK), Math.floor(z / BLOCK))) !== 0) out[z * CELLS + x] = 1;
  return out;
}
