import {
  FlowCache,
  NeighborGrid,
  canSee,
  createVision,
  flowDistance,
  seedNumber,
  updateVision,
  type BotLevel,
  type RosterEntry,
  type SteerBody,
  type StratMap,
} from '@brett-und-blatt/strategie/light';
import { MATCH_SECONDS, ROOMS, START, SUPPLY_MAX, SUPPLY_PER_NURSERY, SOURCES, UNITS, type Goal, type RoomKind, type SourceKind, type UnitKind } from './data';
import { BLOCKS, Ground, HOMES, blockCentre, blockIndex, createAntMap, inNest, isOpen, neighbours, nestOf, setBlockCells, walkMap, type AntMap } from './map';

export type Team = 1 | 2;
export const foeOf = (t: Team): Team => (t === 1 ? 2 : 1);

export type Order =
  | { k: 'go' | 'adv'; x: number; z: number }
  | { k: 'gather'; id: number }
  | { k: 'bring' }
  /** Block freigraben bzw. Kammer einrichten (Nummer des Blocks). */
  | { k: 'dig' | 'make'; b: number }
  | { k: 'foe'; id: number };

export interface AntUnit extends SteerBody {
  id: number;
  team: Team;
  kind: UnitKind;
  /** Trockenheit 0–1; bei 0 läuft sie heim. */
  dry: number;
  wet: boolean;
  load: number;
  orders: Order[];
  /** Zuletzt besuchte Futterstelle (−1 = keine): Dorthin geht es nach getaner Arbeit von allein zurück. */
  habit: number;
  /** Standort einer Wächterin, zu dem sie nach einem Einsatz zurückkehrt. */
  post: [number, number] | null;
  /** Arbeitet gerade (sammelt, gräbt, richtet ein, spritzt). */
  acting: boolean;
  work: number;
  cool: number;
  /** Sekunden seit dem letzten Tropfen. */
  calm: number;
  idle: number;
}
export interface Source {
  kind: SourceKind;
  x: number;
  z: number;
  left: number;
  /** Zeit bis zum Nachwachsen, wenn leer. */
  rest: number;
}
export interface Room {
  block: number;
  team: Team;
  kind: RoomKind;
  /** 0–1. */
  done: number;
  timer: number;
}
export interface Colony {
  /** Ausgebbare Krümel. */
  crumbs: number;
  /** Alles je Eingelagerte: der Spielstand. */
  stored: number;
  queue: UnitKind[];
  /** Fortschritt des vordersten Eis 0–1. */
  hatch: number;
  /** Menschen; leer = Bot. */
  people: string[];
  /** Nächste Überlegung des Bots. */
  think: number;
  /** Zeitpunkt der letzten Meldung über nasse Ameisen. */
  alarm: number;
  /** „Fast geschafft“ ist gemeldet. */
  near: boolean;
}
export interface AntOptions {
  bots: BotLevel;
  goal: Goal;
}
export interface AntOver {
  winner: 0 | Team;
  why: 'vorrat' | 'zeit';
}
export type Row = number[];

export interface AntState {
  options: AntOptions;
  seed: string;
  rng: number;
  tick: number;
  time: number;
  len: number;
  nextId: number;
  units: AntUnit[];
  sources: Source[];
  ground: Uint8Array;
  /** Restarbeit je Erdblock 0–1. */
  dig: Float32Array;
  rooms: Room[];
  teams: [Colony, Colony];
  vision: [Uint8Array, Uint8Array];
  /** Boden, wie ihn das Team zuletzt gesehen hat. */
  known: [Uint8Array, Uint8Array];
  over: AntOver | null;
  serial: number;
  /** [Nummer, Art, x·10, z·10, …]; nur die letzten Sekunden. */
  fx: Row[];
  /** Meldungen je Team: [Nummer, Art, x·10, z·10, Zusatz]. */
  news: [Row[], Row[]];
}

/** Arten der Wirkungen und Meldungen. */
export const FX = { tropfen: 0, graben: 1, frei: 2, fund: 3, abgabe: 4, fertig: 5, trocken: 6, schlupf: 7 } as const;
export const NEWS = { nass: 0, fund: 1, kammer: 2, platz: 3, wege: 4, minute: 5, nachwuchs: 6, vorn: 7, vorrat: 8 } as const;

export interface Runtime {
  map: AntMap;
  walk: StratMap;
  flows: FlowCache;
  grid: NeighborGrid<AntUnit>;
  /** Trockene Ameisen, je Schritt neu. */
  near: NeighborGrid<AntUnit>;
  byId: Map<number, AntUnit>;
}
const runtimes = new WeakMap<AntState, Runtime>();

/** Laufzeit-Speicher zum Stand (Karte, Flussfelder); entsteht bei Bedarf neu, etwa nach dem Laden. */
export function runtimeOf(s: AntState): Runtime {
  let rt = runtimes.get(s);
  if (!rt) {
    const map = createAntMap(s.seed);
    const walk = walkMap(s.ground, map);
    rt = { map, walk, flows: new FlowCache(walk, 96), grid: new NeighborGrid<AntUnit>(2), near: new NeighborGrid<AntUnit>(3), byId: new Map(s.units.map((u) => [u.id, u])) };
    runtimes.set(s, rt);
  }
  return rt;
}

export function newUnit(s: AntState, team: Team, kind: UnitKind, x: number, z: number): AntUnit {
  const d = UNITS[kind];
  const u: AntUnit = { id: (s.nextId += 1), team, kind, x, z, yaw: team === 1 ? Math.PI : 0, r: d.r, speed: d.speed, goal: null, arrive: 0.3, dry: 1, wet: false, load: 0, orders: [], habit: -1, post: null, acting: false, work: 0, cool: 0, calm: 9, idle: 0 };
  s.units.push(u);
  runtimeOf(s).byId.set(u.id, u);
  return u;
}

export function createState(options: AntOptions, roster: readonly RosterEntry[], seed: string): AntState {
  const map = createAntMap(seed);
  const colony = (team: Team): Colony => ({ crumbs: START.crumbs, stored: 0, queue: [], hatch: 0, people: roster.filter((r) => r.team === team).map((r) => r.id), think: 1 + team * 0.3, alarm: -99, near: false });
  const s: AntState = {
    options, seed, rng: seedNumber(seed), tick: 0, time: 0, len: MATCH_SECONDS[options.goal], nextId: 0,
    units: [],
    sources: map.sources.map((p) => ({ ...p, left: SOURCES[p.kind].max, rest: 0 })),
    ground: map.ground, dig: new Float32Array(map.ground.length).fill(1), rooms: [],
    teams: [colony(1), colony(2)], vision: [createVision({ size: 48 }), createVision({ size: 48 })], known: [Uint8Array.from(map.ground), Uint8Array.from(map.ground)],
    over: null, serial: 0, fx: [], news: [[], []],
  };
  for (const team of [1, 2] as const) {
    const [hx, hz] = HOMES[team];
    const dir = team === 1 ? 1 : -1;
    for (let i = 0; i < START.workers; i += 1) newUnit(s, team, 'arbeiterin', hx + dir * (-1.6 + (i % 3) * 1.5), hz + dir * (-1.9 - Math.floor(i / 3) * 0.6));
  }
  // Die beiden nächsten Krümelhaufen kennt jedes Volk schon, damit der Anfang nicht im Dunkeln liegt.
  for (const team of [1, 2] as const) {
    const [hx, hz] = HOMES[team];
    const near = s.sources.filter((p) => p.kind === 'kruemel').sort((a, b) => Math.hypot(a.x - hx, a.z - hz) - Math.hypot(b.x - hx, b.z - hz));
    for (const p of near.slice(0, 2)) for (let dz = -3; dz <= 3; dz += 1) for (let dx = -3; dx <= 3; dx += 1) if (Math.hypot(dx, dz) < 3.4) s.vision[team - 1]![cellOf(p.x + dx, p.z + dz)] = 1;
  }
  look(s);
  return s;
}

export const colonyOf = (s: AntState, t: Team): Colony => s.teams[t - 1]!;
export const roomAt = (s: AntState, block: number): Room | undefined => s.rooms.find((r) => r.block === block);
export const roomsOf = (s: AntState, team: Team, kind?: RoomKind, finished = true): Room[] => s.rooms.filter((r) => r.team === team && (!kind || r.kind === kind) && (!finished || r.done >= 1));
export const supplyOf = (s: AntState, team: Team): number => Math.min(SUPPLY_MAX, START.supply + SUPPLY_PER_NURSERY * roomsOf(s, team, 'kinderstube').length);
/** Belegte Plätze samt Eiern. */
export const usedOf = (s: AntState, team: Team): number => s.units.reduce((n, u) => n + (u.team === team ? 1 : 0), 0) + colonyOf(s, team).queue.length;
export const canDig = (s: AntState, block: number): boolean => s.ground[block] === Ground.erde && neighbours(block).some((j) => isOpen(s.ground[j]));
export const sees = (s: AntState, team: Team, x: number, z: number): boolean => canSee(runtimeOf(s).walk, s.vision[team - 1]!, x, z);

/** Weglänge in Metern; Ziele dürfen belegt sein. */
export const wayTo = (s: AntState, u: { x: number; z: number }, x: number, z: number): number => {
  const rt = runtimeOf(s);
  return flowDistance(rt.walk, rt.flows.get(x, z), u.x, u.z);
};

/** Abgabestellen: Königin und fertige Vorratskammern. */
export function dropOffs(s: AntState, team: Team): [number, number][] {
  return [[...HOMES[team]] as [number, number], ...roomsOf(s, team, 'vorratskammer').map((r) => blockCentre(r.block))];
}
export function nearestDrop(s: AntState, u: AntUnit): [number, number] {
  let best: [number, number] = [...HOMES[u.team]] as [number, number];
  let d = Infinity;
  for (const p of dropOffs(s, u.team)) {
    const w = wayTo(s, u, p[0], p[1]);
    if (w < d) {
      d = w;
      best = p;
    }
  }
  return best;
}
/** Offene Nachbarn eines Blocks als Standorte zum Graben. */
export function digSpots(s: AntState, block: number): [number, number][] {
  const [cx, cz] = blockCentre(block);
  return neighbours(block)
    .filter((j) => isOpen(s.ground[j]))
    .map((j) => {
      const [x, z] = blockCentre(j);
      return [cx + (x - cx) * 0.72, cz + (z - cz) * 0.72];
    });
}

/** Lohnendste Futterstelle: nah, noch etwas da, nicht überlaufen; `null`, wenn alles leer ist. */
export function bestSource(s: AntState, u: AntUnit): number | null {
  let best: number | null = null;
  let score = Infinity;
  s.sources.forEach((src, i) => {
    if (src.left < 1) return;
    if (!sees(s, u.team, src.x, src.z) && s.vision[u.team - 1]![cellOf(src.x, src.z)] === 0) return;
    const crowd = s.units.reduce((n, o) => n + (o !== u && o.team === u.team && o.habit === i ? 1 : 0), 0);
    const foes = s.units.some((o) => o.team !== u.team && o.kind === 'waechterin' && !o.wet && sees(s, u.team, o.x, o.z) && Math.hypot(o.x - src.x, o.z - src.z) < 6);
    const [hx, hz] = nearestDrop(s, u);
    const v = wayTo(s, { x: hx, z: hz }, src.x, src.z) + wayTo(s, u, src.x, src.z) * 0.3 + crowd * 3 + (foes ? 25 : 0) + (src.left < 15 ? 8 : 0);
    if (v < score) {
      score = v;
      best = i;
    }
  });
  return best;
}

/** Nächster noch nie gesehener Fleck, den ein Volk zu Fuß erreicht; jede Ameise sucht etwas woanders. */
export function unseenSpot(s: AntState, u: AntUnit): [number, number] | null {
  const { walk } = runtimeOf(s);
  let best: [number, number] | null = null;
  let score = Infinity;
  // Aus Sicht des Volks zählen, damit beide Seiten gleich suchen.
  const side = u.team === 1 ? 1 : -1;
  for (let a = -21; a <= 21; a += 6) {
    for (let b = -21; b <= 21; b += 6) {
      const [x, z] = [b * side, a * side];
      if (s.vision[u.team - 1]![cellOf(x, z)] !== 0 || walk.blocked[cellOf(x, z)] || nestOf(blockIndex(Math.floor((x + 24) / 3), Math.floor((z + 24) / 3))) !== 0) continue;
      const [hx, hz] = HOMES[u.team];
      const v = Math.hypot(x - u.x, z - u.z) + Math.hypot(x - hx, z - hz) * 0.5 + ((u.id * 7 + b + a * 3) & 7);
      if (v >= score) continue;
      score = v;
      best = [x, z];
    }
  }
  return best;
}
const cellOf = (x: number, z: number): number => Math.floor(z + 24) * 48 + Math.floor(x + 24);

export function addFx(s: AntState, kind: number, x: number, z: number, ...more: number[]): void {
  s.fx.push([(s.serial += 1), kind, Math.round(x * 10), Math.round(z * 10), ...more]);
  if (s.fx.length > 60) s.fx.splice(0, s.fx.length - 60);
}
export function addNews(s: AntState, team: Team, kind: number, x = 0, z = 0, extra = 0): void {
  const list = s.news[team - 1]!;
  list.push([(s.serial += 1), kind, Math.round(x * 10), Math.round(z * 10), extra]);
  if (list.length > 8) list.splice(0, list.length - 8);
}

export function openBlock(s: AntState, block: number): void {
  s.ground[block] = Ground.raum;
  s.dig[block] = 0;
  setBlockCells(runtimeOf(s).walk, block, false);
}

/** Sicht beider Teams und das Gedächtnis für den Boden des anderen Baus. */
export function look(s: AntState): void {
  const { walk } = runtimeOf(s);
  for (const team of [1, 2] as const) {
    const v = s.vision[team - 1]!;
    const [hx, hz] = HOMES[team];
    updateVision(walk, v, [{ x: hx, z: hz, sight: 17 }, ...s.units.filter((u) => u.team === team).map((u) => ({ x: u.x, z: u.z, sight: u.wet ? 3 : UNITS[u.kind].sight }))]);
    const known = s.known[team - 1]!;
    for (let i = 0; i < BLOCKS * BLOCKS; i += 1) {
      if (known[i] === s.ground[i]) continue;
      const [x, z] = blockCentre(i);
      if (sees(s, team, x, z)) known[i] = s.ground[i]!;
    }
  }
}

/** Im eigenen Bau trifft niemanden ein Tropfen. */
export const sheltered = (u: AntUnit): boolean => inNest(u.team, u.x, u.z);
export const roomName = (k: RoomKind): string => ROOMS[k].name;
