import { axisWorld, createStratMap, type StratMap } from '@brett-und-blatt/strategie/light';

/*
 * Der verschneite Marktplatz: 72 × 72 Felder zu 1 m, Mitte im Ursprung. Team Brett wohnt links, Team Blatt rechts. Oben läuft
 * der Kastanienweg, unten der Eisweg, dazwischen liegt das Wäldchen mit dem gefrorenen Bach. Belegte Felder und Verstecke sind
 * punktsymmetrisch; nur der Bodenbelag der beiden Wege unterscheidet sich fürs Auge.
 */

export const ARENA_SIZE = 72;
export const LANE_NAMES = ['Kastanienweg', 'Eisweg'] as const;
export type Lane = 0 | 1;
export type Point = readonly [number, number];

/** +1 für den Kastanienweg (oben, z negativ) gespiegelt nach unten für den Eisweg. */
const LANE_SHAPE: readonly Point[] = [
  [-27, 0],
  [-21, -12],
  [-13, -19],
  [13, -19],
  [21, -12],
  [27, 0],
];
/** Wegmitte von Team Brett nach Team Blatt, je Weg. */
export const LANES: readonly (readonly Point[])[] = [LANE_SHAPE, LANE_SHAPE.map(([x, z]) => [x, -z] as const)];
const LANE_HALF = 4.5;

export const lineLength = (line: readonly Point[]): number => line.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - line[i]![0], p[1] - line[i]![1]), 0);
export const LANE_LENGTH = lineLength(LANE_SHAPE);

/** Nächster Punkt auf dem Weg: Strecke ab Haus Brett und Abstand zur Wegmitte. */
export function laneProgress(lane: Lane, x: number, z: number, lanes: readonly (readonly Point[])[] = LANES): { s: number; d: number } {
  const line = lanes[lane]!;
  let done = 0;
  let best = { s: 0, d: Infinity };
  for (let i = 1; i < line.length; i += 1) {
    const [ax, az] = line[i - 1]!;
    const [bx, bz] = line[i]!;
    const len = Math.hypot(bx - ax, bz - az);
    const k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (len * len)));
    const d = Math.hypot(ax + (bx - ax) * k - x, az + (bz - az) * k - z);
    if (d < best.d) best = { s: done + len * k, d };
    done += len;
  }
  return best;
}

/** Punkt auf der Wegmitte nach `s` Metern ab Haus Brett. */
export function laneAt(lane: Lane, s: number, lanes: readonly (readonly Point[])[] = LANES): Point {
  const line = lanes[lane]!;
  let left = Math.max(0, Math.min(lineLength(line), s));
  for (let i = 1; i < line.length; i += 1) {
    const [ax, az] = line[i - 1]!;
    const [bx, bz] = line[i]!;
    const len = Math.hypot(bx - ax, bz - az);
    if (left <= len || i === line.length - 1) return [ax + ((bx - ax) * left) / len, az + ((bz - az) * left) / len];
    left -= len;
  }
  return line[line.length - 1]!;
}

const side = (team: 1 | 2): number => (team === 1 ? -1 : 1);

export const spawnOf = (team: 1 | 2): Point => [side(team) * 30.5, 0];
/** Umkreis des Ofens: Hier trocknet man schnell, hier hat die Bude offen. */
export const HOME_RADIUS = 5;
export const flagOf = (team: 1 | 2): Point => [side(team) * 23, 0];
/** Bude und Ofen je Team (nur zum Anschauen und als Wegweiser). */
export const budeOf = (team: 1 | 2): Point => [side(team) * 30, side(team) * 6];
export const stoveOf = (team: 1 | 2): Point => [side(team) * 33.5, 0];

export interface SnowmanSpot {
  team: 1 | 2;
  lane: Lane;
  /** 0 = außen, 1 = innen. */
  row: 0 | 1;
  x: number;
  z: number;
}

/** Feste Reihenfolge: Brett Kastanienweg außen, innen, Brett Eisweg außen, innen, dann Blatt ebenso. */
export const SNOWMEN: readonly SnowmanSpot[] = ([1, 2] as const).flatMap((team) =>
  ([0, 1] as const).flatMap((lane) =>
    ([0, 1] as const).map((row) => {
      const zs = lane === 0 ? -1 : 1;
      return { team, lane, row, x: side(team) * (row === 0 ? 9 : 18), z: zs * (row === 0 ? 16 : 10) };
    }),
  ),
);

/** Waldlager: Vier an den Seiten, zwei in der Mitte am Bach. */
export const CAMPS: readonly Point[] = [
  [-13, -8.5],
  [13, 8.5],
  [13, -8.5],
  [-13, 8.5],
  [-5.5, 0],
  [5.5, 0],
];

export type BoonKind = 'punsch' | 'kakao';
export const BOONS: readonly { kind: BoonKind; x: number; z: number }[] = [
  { kind: 'punsch', x: 0, z: -8 },
  { kind: 'kakao', x: 0, z: 8 },
];

export type SceneryKind = 'kastanie' | 'tanne' | 'marktbude' | 'laterne' | 'bank' | 'schneehaufen' | 'baumstamm' | 'fels' | 'ofen' | 'zaun';
export interface SceneryAnchor {
  what: SceneryKind;
  x: number;
  z: number;
  rot: number;
  /** Größe (1 = üblich). */
  size: number;
}

export interface ArenaLayout {
  size: number;
  blocked: Uint8Array;
  /** 1 = Gebüsch: verbirgt Heldinnen und Helden vor Gegnern, die weiter als 3 m weg sind. */
  brush: Uint8Array;
  /** 0 Schneewiese, 1 Weg, 2 Platz, 3 Eis (wie `StratStageProps.floor`). */
  floor: Uint8Array;
  /** 1 = Teich (immer unter belegten Feldern). */
  water: Uint8Array;
  scenery: readonly SceneryAnchor[];
}

/** Hindernisse und Gebüsch eines Viertels (x > 0, z < 0); die übrigen Viertel entstehen durch Spiegeln. */
const CLUMPS: readonly (readonly [number, number, number])[] = [
  [9, -4.3, 1.5],
  [5, -10, 1.6],
  [16.8, -5.2, 1.6],
  [2.9, -3.4, 0.9],
];
const BRUSH: readonly (readonly [number, number, number, number])[] = [
  [2, 5, -7.5, -5.5],
  [11, 14, -4, -1.8],
  [1.5, 5.5, -23.6, -21.4],
  [8, 10.8, -13.9, -11.6],
];
/** Lücken in der Baumreihe zwischen Weg und Wäldchen (|x| von … bis …). */
const GAPS: readonly (readonly [number, number])[] = [
  [0, 2.2],
  [7.6, 11.6],
];

/** Was eine Abwandlung des Marktplatzes (Bäckerei, Glocken) anders aufstellt; Wege und Schneemänner bleiben gleich. */
export interface YardSpec {
  clumps: readonly (readonly [number, number, number])[];
  brush: readonly (readonly [number, number, number, number])[];
  gaps: readonly (readonly [number, number])[];
  /** Eigener Bodenbelag an einer Stelle; `null` = wie auf dem Marktplatz. */
  floorAt?: (x: number, z: number) => number | null;
}

export function buildYard(spec: YardSpec): ArenaLayout {
  const n = ARENA_SIZE;
  const map = createStratMap(n);
  const blocked = map.blocked;
  const brush = new Uint8Array(n * n);
  const floor = new Uint8Array(n * n);
  const water = new Uint8Array(n * n);
  for (let cz = 0; cz < n; cz += 1) {
    for (let cx = 0; cx < n; cx += 1) {
      const i = cz * n + cx;
      const x = axisWorld(map, cx);
      const z = axisWorld(map, cz);
      const ax = Math.abs(x);
      const az = Math.abs(z);
      const lane = Math.min(laneProgress(0, x, z).d, laneProgress(1, x, z).d);
      const base = Math.hypot(ax - 27.5, z) <= 8.3;
      const wood = ax < 19 && az < 14.6;
      const onLane = lane <= LANE_HALF;
      let solid = !(onLane || base || wood);
      // Baumreihe am Waldrand, mit Lücken zum Weg.
      if (wood && !onLane && az > 13.2 && !spec.gaps.some(([a, b]) => ax >= a && ax <= b)) solid = true;
      if (wood && !onLane && !base && ax > 17 && az > 3.4) solid = true;
      for (const [x0, z0, r] of spec.clumps) if (Math.hypot(ax - x0, -az - z0) <= r) solid = true;
      for (const s of SNOWMEN) if (Math.abs(x - s.x) < 1 && Math.abs(z - s.z) < 1) solid = true;
      if (Math.abs(ax - 23) < 1 && az < 1) solid = true;
      for (const t of [1, 2] as const) {
        const [bx, bz] = budeOf(t);
        if (Math.abs(x - bx) < 1.1 && Math.abs(z - bz) < 1.1) solid = true;
        const [ox, oz] = stoveOf(t);
        if (Math.abs(x - ox) < 1 && Math.abs(z - oz) < 1) solid = true;
      }
      blocked[i] = solid ? 1 : 0;
      if (!solid && spec.brush.some(([x0, x1, z0, z1]) => ax >= x0 && ax <= x1 && -az >= z0 && -az <= z1)) brush[i] = 1;
      floor[i] = base ? 2 : lane <= 3.2 ? (z < 0 ? 1 : 3) : ax < 1.7 && az < 15.5 ? 3 : 0;
      const own = spec.floorAt?.(x, z);
      if (own !== undefined && own !== null && !solid) floor[i] = own;
      if (Math.hypot(ax, az - 31) <= 3.6) water[i] = 1;
    }
  }
  return { size: n, blocked, brush, floor, water, scenery: dress(map, blocked, water, { snowmen: SNOWMEN, lanes: LANES, half: LANE_HALF, lampSides: [[-1], [1]] }) };
}

/** Fester Zufall fürs Aufstellen der Landschaft. */
export const hash = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export interface DressPlan {
  snowmen: readonly SnowmanSpot[];
  lanes: readonly (readonly Point[])[];
  /** Halbe Wegbreite (m). */
  half: number;
  /** Je Weg: auf welchen Seiten Laternen stehen (−1 oben, +1 unten). */
  lampSides: readonly (readonly (1 | -1)[])[];
}

/** Stellt Bäume, Laternen, Öfen und Buden auf. */
export function dress(map: StratMap, blocked: Uint8Array, water: Uint8Array, plan: DressPlan): SceneryAnchor[] {
  const n = map.size;
  const out: SceneryAnchor[] = [];
  const add = (what: SceneryKind, x: number, z: number, rot = 0, size = 1): void => {
    out.push({ what, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, rot: Math.round(rot * 100) / 100, size: Math.round(size * 100) / 100 });
  };
  const reserved = (x: number, z: number): boolean =>
    plan.snowmen.some((s) => Math.hypot(s.x - x, s.z - z) < 1.6) || Math.hypot(Math.abs(x) - 23, z) < 1.6 || ([1, 2] as const).some((t) => Math.hypot(budeOf(t)[0] - x, budeOf(t)[1] - z) < 2.4 || Math.hypot(stoveOf(t)[0] - x, stoveOf(t)[1] - z) < 1.6);
  // Bäume auf belegten Feldern: am Rand zum Weg dicht, weiter außen locker.
  for (let cz = 0; cz < n; cz += 1) {
    for (let cx = 0; cx < n; cx += 1) {
      const i = cz * n + cx;
      if (!blocked[i] || water[i]) continue;
      const x = axisWorld(map, cx);
      const z = axisWorld(map, cz);
      if (reserved(x, z)) continue;
      const inner = Math.abs(x) < 19 && Math.abs(z) < 14.7;
      const step = inner ? 2 : 3;
      if (cx % step !== (inner ? 0 : cz % 2) || cz % step !== 0) continue;
      const h = hash(cx, cz);
      const jx = (hash(cz, cx) - 0.5) * 0.6;
      const jz = (h - 0.5) * 0.6;
      const what: SceneryKind = h < 0.08 ? 'fels' : z < 0 && !inner && h < 0.55 ? 'kastanie' : h < 0.16 ? 'schneehaufen' : 'tanne';
      add(what, x + jx, z + jz, h * 6.28, 0.85 + hash(cx + 7, cz) * 0.4);
    }
  }
  // Laternen am Wegrand, Bänke und Marktbuden am Platz.
  plan.lanes.forEach((line, i) => {
    const lane = i as Lane;
    for (let s = 14; s < lineLength(line) - 10; s += 11) {
      const [x, z] = laneAt(lane, s, plan.lanes);
      for (const up of plan.lampSides[i]!) add('laterne', x, z + up * (plan.half + 0.4), 0);
    }
  });
  for (const t of [1, 2] as const) {
    const sx = side(t);
    add('ofen', stoveOf(t)[0], stoveOf(t)[1], (-sx * Math.PI) / 2);
    add('marktbude', sx * 33.6, -sx * 7.6, -sx * 0.8);
    add('marktbude', sx * 24.6, sx * 9.6, sx * 0.3 + Math.PI);
    add('bank', sx * 32.6, sx * 4.2, -sx * 1.2);
    add('baumstamm', sx * 4.2, sx * 12.4, 0.5);
  }
  return out;
}

/** Unveränderliche Grundkarte (einmal gebaut). */
export const ARENA: ArenaLayout = buildYard({ clumps: CLUMPS, brush: BRUSH, gaps: GAPS });

export function freshMap(layout: ArenaLayout = ARENA): StratMap {
  return { size: ARENA_SIZE, cell: 1, blocked: layout.blocked.slice(), version: 0 };
}
