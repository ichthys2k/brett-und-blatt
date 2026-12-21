import {
  FOG_VISIBLE, FlowCache, NeighborGrid, axisWorld, canSee, cellIndex, createVision, flowDistance, halfOf, isBlockedAt, setBlocked, updateVision,
  type BotLevel, type PingKind, type Seer, type StratMap, type SteerBody,
} from '@brett-und-blatt/strategie/light';
import { BUILDINGS, GATHER, SUPPLY_MAX, UNITS, UPGRADE_DEFS } from './data';
import { cellsAround, createLand, type Land } from './land';
import { BUILDING_KINDS, LAND_FX, LAND_NEWS, RESOURCE_KINDS, UNIT_KINDS, UPGRADES, type BuildingDef, type LandOptions, type LandWin, type UnitDef } from './types';
import { buildingCells } from './view';

/* Spielstand von Farbenland und seine Bausteine: Laufzeit-Speicher, Sicht, Boden, Vorräte, Wege, Ereignisse. */

export type Team = 1 | 2;

/** Auftrag einer Figur; der erste der Kette läuft. */
export type Order =
  /** `x`, `z` = eigener Platz, `gx`, `gz` = Ziel der Gruppe (gemeinsames Flussfeld). */
  | { k: 'go'; x: number; z: number; gx: number; gz: number }
  /** `v` = Tempo der langsamsten Figur der Gruppe. */
  | { k: 'vor'; x: number; z: number; gx: number; gz: number; v: number }
  | { k: 'patrol'; x: number; z: number; x2: number; z2: number }
  | { k: 'wet'; id: number }
  | { k: 'dye'; id: number }
  | { k: 'build'; id: number }
  | { k: 'gather'; id: number }
  | { k: 'drop'; id: number }
  | { k: 'follow'; id: number }
  | { k: 'hold' }
  | { k: 'home' }
  | { k: 'jump'; x: number; z: number }
  | { k: 'rain'; x: number; z: number };

export interface LandUnit extends SteerBody {
  id: number;
  team: Team;
  /** Nummer in `UNIT_KINDS`. */
  kind: number;
  dry: number;
  max: number;
  /** Nass: läuft heim und trocknet, ist kein Ziel und hört nicht. */
  wet: boolean;
  orders: Order[];
  /** Last 0–6 und ihre Art (0 Farbe, 1 Holz). */
  load: number;
  loadKind: 0 | 1;
  /** Zuletzt benutzter Rohstoff (Kennung). */
  node: number;
  /** Sekunden bis zum nächsten Wurf bzw. zur nächsten Fähigkeit. */
  cd: number;
  acd: number;
  /** Sekunden, die eine Handlung noch zu sehen ist. */
  act: number;
  hurtAt: number;
  /** Fremde Figur bzw. fremdes Gebäude, um das sich die Figur unterwegs kümmert. */
  tgt: number;
  sub: number;
  /** Platz, an dem die untätige Figur steht; `away`: kehrt dorthin zurück. */
  px: number;
  pz: number;
  away: boolean;
  /** Arbeitsplatz zum laufenden Auftrag. */
  spot: [number, number] | null;
  /** Sekunden am Rohstoff. */
  work: number;
  leap: { x: number; z: number; t: number } | null;
  /** Rest-Sekunden, in denen eine festgefahrene Figur an anderen vorbeischlüpft. */
  slip: number;
  /** Lage bei der letzten Prüfung auf Fortschritt und Zwischenziel, falls die Figur auf der Stelle pendelt. */
  lx: number;
  lz: number;
  via: { x: number; z: number; t: number } | null;
  /** So oft hintereinander kam sie nicht vom Fleck. */
  still: number;
}

export interface Job {
  /** 0–5 Figur, 10–12 Verbesserung. */
  k: number;
  left: number;
  /** Läuft schon (Plätze sind vergeben). */
  on: boolean;
}

export interface LandBuilding {
  id: number;
  team: Team;
  /** Nummer in `BUILDING_KINDS`. */
  kind: number;
  x: number;
  z: number;
  hold: number;
  /** Baufortschritt 0–1. */
  done: number;
  jobs: Job[];
  rally: { x: number; z: number; t: number } | null;
  cd: number;
  /** Zuletzt umgefärbt um. */
  dyedAt: number;
  /** Bauern und Farbkraft des anderen Teams in diesem Schritt. */
  hands: number;
  dye: number;
  /** Halbmesser der Mühlenfarbe. */
  reach: number;
  beat: number;
  told: number;
}

export interface Shot {
  t: number;
  team: Team;
  /** Ziel (0 = Fläche). */
  id: number;
  x: number;
  z: number;
  power: number;
  radius: number;
}
export interface Rain {
  x: number;
  z: number;
  t: number;
  team: Team;
}

/** Erinnerung eines Teams an ein fremdes Gebäude. */
export interface Memory {
  id: number;
  kind: number;
  x: number;
  z: number;
  hold: number;
  done: number;
}

export interface LandState {
  tick: number;
  time: number;
  len: number;
  rng: number;
  options: LandOptions;
  seed: string;
  over: { winner: 0 | Team; why: LandWin } | null;
  nextId: number;
  serial: number;
  units: LandUnit[];
  buildings: LandBuilding[];
  /** Rest und letzte Ernte je Rohstoff (Kennung = Stelle + 1). */
  res: { left: number; at: number }[];
  /** Bodenfarbe je Feld. */
  ground: Uint8Array;
  /** Gefärbte Felder je Team (Stelle 1 und 2). */
  area: [number, number, number];
  /** Farbe und Holz je Team. */
  stock: [[number, number], [number, number]];
  /** Farbe der letzten 12 Zeitscheiben zu 5 s je Team. */
  income: [number[], number[]];
  ups: [number[], number[]];
  shots: Shot[];
  rains: Rain[];
  /** Sekunden mit 70 % der Fläche. */
  lead: { team: 0 | Team; t: number };
  /** Sicht je Team, dazu der Boden und die Rohstoffe, wie das Team sie zuletzt sah. */
  vision: [Uint8Array, Uint8Array];
  shown: [Uint8Array, Uint8Array];
  resSeen: [number[], number[]];
  memory: [Memory[], Memory[]];
  fx: { n: number; at: number; mask: number; row: number[] }[];
  news: { n: number; at: number; team: Team; row: number[] }[];
  /** Zeitpunkt der letzten Meldung je Team und Art. */
  told: [number[], number[]];
  notes: { n: number; at: number; team: Team; by: number; ping?: PingKind; phrase?: number; x: number; z: number }[];
  said: Record<string, number[]>;
  people: { id: string; team: Team }[];
  minute: boolean;
  brains: [Brain, Brain];
}

/** Gedächtnis des Bots (reine Daten). */
export interface Brain {
  /** Eigene Stufe nur für Proben; sonst gilt die der Runde. */
  level?: BotLevel;
  next: number;
  /** Sammelt sich bis, rückt vor bis. */
  mode: 'sammeln' | 'los' | 'schutz';
  since: number;
  /** Ziel des Vorstoßes. */
  tx: number;
  tz: number;
  goal: number;
  waves: number;
  /** Merkliste Pinselbube → Malgebiet. */
  claims: Record<number, number>;
  /** Zeitpunkt, bis zu dem ein Bauplatz als schlecht gilt. */
  bad: number;
}
export const freshBrain = (): Brain => ({ next: 1, mode: 'sammeln', since: 0, tx: 0, tz: 0, goal: 0, waves: 0, claims: {}, bad: 0 });

export interface Runtime {
  land: Land;
  /** Karte mit Gebäuden und Rohstoffen. */
  map: StratMap;
  flows: FlowCache;
  grid: NeighborGrid<LandUnit>;
  scratch: NeighborGrid<LandUnit>;
  units: Map<number, LandUnit>;
  buildings: Map<number, LandBuilding>;
  rings: Map<string, number[]>;
}

const runtimes = new WeakMap<LandState, Runtime>();

/** Laufzeit-Speicher zum Stand (Karte, Flussfelder, Nachschlagen); entsteht bei Bedarf neu, etwa nach dem Laden. */
export function runtimeOf(s: LandState): Runtime {
  let rt = runtimes.get(s);
  if (!rt) {
    const land = createLand(s.options.land, s.seed);
    const map = land.map;
    s.res.forEach((r, i) => {
      if (r.left <= 0) map.blocked[cellIndex(map, land.resources[i]!.x, land.resources[i]!.z)] = 0;
    });
    for (const b of s.buildings) for (const i of buildingCells(land, BUILDING_KINDS[b.kind]!, b.x, b.z) ?? []) map.blocked[i] = 1;
    map.version += 1;
    rt = {
      land, map, flows: new FlowCache(map, 200), grid: new NeighborGrid<LandUnit>(3), scratch: new NeighborGrid<LandUnit>(2),
      units: new Map(s.units.map((u) => [u.id, u])), buildings: new Map(s.buildings.map((b) => [b.id, b])), rings: new Map(),
    };
    rt.grid.fill(s.units);
    runtimes.set(s, rt);
  }
  return rt;
}

export const unitDef = (u: { kind: number }): UnitDef => UNITS[UNIT_KINDS[u.kind]!];
export const buildingDef = (b: { kind: number }): BuildingDef => BUILDINGS[BUILDING_KINDS[b.kind]!];
export const U = { bauer: 0, laeufer: 1, bube: 2, springer: 3, turmwagen: 4, dame: 5 } as const;
export const B = { haus: 0, huette: 1, muehle: 2, werkstatt: 3, brunnen: 4, burg: 5 } as const;
export const foeOf = (t: Team): Team => (t === 1 ? 2 : 1);
export const gap = (a: { x: number; z: number }, x: number, z: number): number => Math.hypot(a.x - x, a.z - z);
export const hasUp = (s: LandState, team: Team, k: (typeof UPGRADES)[number]): boolean => s.ups[team - 1]!.includes(UPGRADES.indexOf(k));
export const nextId = (s: LandState): number => (s.nextId += 1);
export const homeOf = (s: LandState, team: Team): LandBuilding => s.buildings[team - 1]!;

/** Abstand eines Punkts zum Rand eines Gebäudes. */
export function edgeGap(u: { x: number; z: number }, b: { x: number; z: number; kind: number }): number {
  const half = buildingDef(b).cells / 2;
  return Math.hypot(Math.max(0, Math.abs(u.x - b.x) - half), Math.max(0, Math.abs(u.z - b.z) - half));
}

/* ---------- Plätze und Vorräte ---------- */

export function supplyOf(s: LandState, team: Team): { used: number; cap: number } {
  let used = 0;
  let cap = 0;
  for (const u of s.units) if (u.team === team) used += unitDef(u).supply;
  for (const b of s.buildings) {
    if (b.team !== team) continue;
    if (b.done >= 1) cap += buildingDef(b).supply;
    for (const j of b.jobs) if (j.on && j.k < 10) used += UNITS[UNIT_KINDS[j.k]!].supply;
  }
  return { used, cap: Math.min(SUPPLY_MAX, cap) };
}
export const jobCost = (k: number): { color: number; wood: number } => (k >= 10 ? UPGRADE_DEFS[UPGRADES[k - 10]!] : UNITS[UNIT_KINDS[k]!]);
export function canPay(s: LandState, team: Team, c: { color: number; wood: number }): boolean {
  const have = s.stock[team - 1]!;
  return have[0] >= c.color && have[1] >= c.wood;
}
export function pay(s: LandState, team: Team, c: { color: number; wood: number }, sign = -1): void {
  const have = s.stock[team - 1]!;
  have[0] += sign * c.color;
  have[1] += sign * c.wood;
}
export function earn(s: LandState, team: Team, kind: number, amount: number): void {
  s.stock[team - 1]![kind]! += amount;
  if (kind === 0) s.income[team - 1]![Math.floor(s.time / 5) % 12]! += amount;
}

/* ---------- Boden ---------- */

export function paintCell(s: LandState, land: Land, i: number, team: Team): boolean {
  const old = s.ground[i]!;
  if (old === team || !land.paintable[i]) return false;
  s.area[old]! -= 1;
  s.area[team] += 1;
  s.ground[i] = team;
  return true;
}
export function paintDisc(s: LandState, x: number, z: number, r: number, team: Team): void {
  const { land } = runtimeOf(s);
  cellsAround(land.map, x, z, r, (i) => paintCell(s, land, i, team));
}
/** Fläche eines Teams in Promille. */
export const shareOf = (s: LandState, team: Team): number => Math.round((1000 * s.area[team]) / runtimeOf(s).land.cells);

/* ---------- Sicht ---------- */

export const seen = (s: LandState, team: Team, x: number, z: number): boolean => canSee(runtimeOf(s).map, s.vision[team - 1]!, x, z);
export function buildingSeen(s: LandState, team: Team, b: LandBuilding): boolean {
  const half = buildingDef(b).cells / 2 - 0.5;
  return seen(s, team, b.x, b.z) || seen(s, team, b.x - half, b.z - half) || seen(s, team, b.x + half, b.z - half) || seen(s, team, b.x - half, b.z + half) || seen(s, team, b.x + half, b.z + half);
}

export function refreshVision(s: LandState): void {
  const { map, land } = runtimeOf(s);
  for (const team of [1, 2] as const) {
    const seers: Seer[] = [];
    for (const u of s.units) if (u.team === team) seers.push({ x: u.x, z: u.z, sight: u.wet ? 3 : unitDef(u).sight });
    for (const b of s.buildings) if (b.team === team) seers.push({ x: b.x, z: b.z, sight: b.done >= 1 ? buildingDef(b).sight : 3 });
    const vision = s.vision[team - 1]!;
    updateVision(map, vision, seers);
    const shown = s.shown[team - 1]!;
    for (let i = 0; i < vision.length; i += 1) if (vision[i] === FOG_VISIBLE) shown[i] = s.ground[i]!;
    const mem = s.memory[team - 1]!;
    // Was gerade zu sehen ist, ersetzt die Erinnerung; Verschwundenes wird vergessen, sobald der Platz zu sehen ist.
    for (let k = mem.length - 1; k >= 0; k -= 1) {
      const m = mem[k]!;
      const b = runtimeOf(s).buildings.get(m.id);
      if (b?.team === team || (!b && seen(s, team, m.x, m.z))) mem.splice(k, 1);
    }
    for (const b of s.buildings) {
      if (b.team === team || !buildingSeen(s, team, b)) continue;
      remember(s, team, b);
    }
    land.resources.forEach((r, i) => {
      if (seen(s, team, r.x, r.z)) s.resSeen[team - 1]![i] = s.res[i]!.left;
    });
  }
}
export function remember(s: LandState, team: Team, b: LandBuilding): void {
  const mem = s.memory[team - 1]!;
  const row: Memory = { id: b.id, kind: b.kind, x: b.x, z: b.z, hold: b.hold, done: b.done };
  const k = mem.findIndex((m) => m.id === b.id);
  if (k >= 0) mem[k] = row;
  else mem.push(row);
}

/* ---------- Ereignisse ---------- */

export const t10 = (v: number): number => Math.round(v * 10);

export function emit(s: LandState, team: 0 | Team, code: keyof typeof LAND_FX, points: readonly (readonly [number, number])[], rest: number[]): void {
  let mask: number = team;
  for (const tm of [1, 2] as const) if (points.some(([x, z]) => seen(s, tm, x, z))) mask |= tm;
  s.serial += 1;
  s.fx.push({ n: s.serial, at: s.time, mask, row: [LAND_FX[code], ...points.flatMap(([x, z]) => [t10(x), t10(z)]), ...rest] });
}

/** Meldung ans Team; dieselbe Art höchstens alle `pause` Sekunden. */
export function tell(s: LandState, team: Team, what: keyof typeof LAND_NEWS, x: number, z: number, extra = 0, pause = 0): void {
  const code = LAND_NEWS[what];
  const told = s.told[team - 1]!;
  if (pause > 0 && s.time - (told[code] ?? -999) < pause) return;
  told[code] = s.time;
  s.serial += 1;
  s.news.push({ n: s.serial, at: s.time, team, row: [code, t10(x), t10(z), extra] });
}

/* ---------- Plätze am Rand ---------- */

/** Freie Felder rund um ein Rechteck mit Mitte (x, z) und Kante `cells`. */
export function ringOf(rt: Runtime, x: number, z: number, cells: number): number[] {
  const key = `${x}|${z}|${cells}`;
  let ring = rt.rings.get(key);
  if (!ring) {
    ring = [];
    const { size } = rt.map;
    const h = halfOf(rt.map);
    const x0 = Math.round(x + h - cells / 2) - 1;
    const z0 = Math.round(z + h - cells / 2) - 1;
    const n = cells + 2;
    for (let dz = 0; dz < n; dz += 1) {
      for (let dx = 0; dx < n; dx += 1) {
        if (dx > 0 && dz > 0 && dx < n - 1 && dz < n - 1) continue;
        const cx = x0 + dx;
        const cz = z0 + dz;
        if (cx >= 0 && cz >= 0 && cx < size && cz < size) ring.push(cz * size + cx);
      }
    }
    rt.rings.set(key, ring);
  }
  return ring;
}

/** Nächster freier Platz am Rand, möglichst einer, den niemand aus `others` hat. */
export function spotAt(rt: Runtime, u: { x: number; z: number }, x: number, z: number, cells: number, others: readonly LandUnit[] = [], mirror = false): [number, number] | null {
  let best: [number, number] | null = null;
  let bestD = Infinity;
  for (const i of ringOf(rt, x, z, cells)) {
    if (rt.map.blocked[i]) continue;
    const px = axisWorld(rt.map, i % rt.map.size);
    const pz = axisWorld(rt.map, Math.floor(i / rt.map.size));
    let d = Math.hypot(px - u.x, pz - u.z);
    for (const o of others) if (o !== u && o.spot && Math.abs(o.spot[0] - px) + Math.abs(o.spot[1] - pz) < 0.5) d += 2.5;
    if (d < bestD || (mirror && d === bestD)) {
      bestD = d;
      best = [px, pz];
    }
  }
  return best;
}

/** Weglänge von der Figur zum Rand eines Rechtecks (über das Feld der Figur, darum für viele Ziele billig). */
export function walkTo(rt: Runtime, u: { x: number; z: number }, x: number, z: number, cells: number): number {
  const field = rt.flows.get(u.x, u.z);
  let best = Infinity;
  for (const i of ringOf(rt, x, z, cells)) {
    if (rt.map.blocked[i]) continue;
    best = Math.min(best, flowDistance(rt.map, field, axisWorld(rt.map, i % rt.map.size), axisWorld(rt.map, Math.floor(i / rt.map.size))));
  }
  return best;
}

/** Nächste eigene Abgabestelle. */
export function dropFor(s: LandState, u: LandUnit): LandBuilding | null {
  const rt = runtimeOf(s);
  let best: LandBuilding | null = null;
  let bestD = Infinity;
  for (const b of s.buildings) {
    if (b.team !== u.team || b.done < 1 || !buildingDef(b).dropOff) continue;
    // Luftlinie als Schranke spart die meisten Wegsuchen.
    if (edgeGap(u, b) >= bestD) continue;
    const d = walkTo(rt, u, b.x, b.z, buildingDef(b).cells);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

/**
 * Nächster Rohstoff der Art (oder `null`: beliebig), der dem Team bekannt ist: kurzer Weg hin, kurzer Weg zur Abgabe, wenig
 * Gedränge. `from` = Ausgangspunkt, `limit` = größte Weglänge.
 */
export function nodeFor(s: LandState, u: LandUnit, kind: 0 | 1 | null, from: { x: number; z: number } = u, limit = 90): number {
  const rt = runtimeOf(s);
  const busy = new Map<number, number>();
  for (const o of s.units) if (o.team === u.team && o !== u && o.orders[0]?.k === 'gather') busy.set(o.orders[0].id, (busy.get(o.orders[0].id) ?? 0) + 1);
  const drops = s.buildings.filter((b) => b.team === u.team && b.done >= 1 && buildingDef(b).dropOff);
  const list = rt.land.resources
    .map((r, i) => ({ r, id: i + 1, guess: gap(r, from.x, from.z) }))
    .filter((e) => s.resSeen[u.team - 1]![e.id - 1]! > 0 && s.res[e.id - 1]!.left > 0 && (kind === null || RESOURCE_KINDS.indexOf(e.r.kind) === kind) && e.guess <= limit)
    .map((e) => ({ ...e, extra: Math.min(...drops.map((b) => edgeGap(e.r, b))) * 1.6 + (busy.get(e.id) ?? 0) * 3 + (foeNear(s, u.team, e.r) ? 25 : 0) }))
    .sort((a, b) => a.guess + a.extra - b.guess - b.extra || a.id - b.id);
  let best = 0;
  let bestD = Infinity;
  for (const e of list) {
    if (e.guess + e.extra >= bestD) break;
    const w = walkTo(rt, from, e.r.x, e.r.z, 1);
    if (w > limit) continue;
    if (w + e.extra < bestD) {
      bestD = w + e.extra;
      best = e.id;
    }
  }
  return best;
}
/** Fremdes Haus oder ein bekannter fremder Brunnen in der Nähe: Dorthin schickt niemand Bauern. */
function foeNear(s: LandState, team: Team, p: { x: number; z: number }): boolean {
  const h = homeOf(s, foeOf(team));
  return gap(h, p.x, p.z) < 14 || s.memory[team - 1]!.some((m) => (m.kind === B.brunnen && gap(m, p.x, p.z) < 9));
}

/** Was fehlt eher: 0 Farbe, 1 Holz. Zählt mit, wer schon sammelt. */
export function scarce(s: LandState, team: Team): 0 | 1 {
  const [c, w] = s.stock[team - 1]!;
  let [nc, nw] = [0, 0];
  const { land } = runtimeOf(s);
  for (const u of s.units) {
    const o = u.orders[0];
    if (u.team !== team || o?.k !== 'gather') continue;
    if (land.resources[o.id - 1]!.kind === 'baum') nw += 1;
    else nc += 1;
  }
  return c + nc * 28 <= (w + nw * 28) * 1.35 ? 0 : 1;
}

export const freeCell = (rt: Runtime, x: number, z: number): boolean => !isBlockedAt(rt.map, x, z);

export function dropResource(s: LandState, i: number): void {
  const rt = runtimeOf(s);
  const r = rt.land.resources[i]!;
  setBlocked(rt.map, Math.floor(r.x + 32), Math.floor(r.z + 32), false);
}
export const resourceCap = (land: Land, i: number): number => (land.resources[i]!.kind === 'baum' ? GATHER.tree : GATHER.bloom);

export function freshState(options: LandOptions, seed: string): LandState {
  const land = createLand(options.land, seed);
  const n = land.map.size ** 2;
  return {
    tick: 0, time: 0, len: options.minutes * 60, rng: 0, options: { minutes: options.minutes, bots: options.bots, land: options.land }, seed, over: null, nextId: 100, serial: 0, units: [], buildings: [],
    res: land.resources.map((_, i) => ({ left: resourceCap(land, i), at: -99 })), ground: new Uint8Array(n), area: [land.cells, 0, 0], stock: [[0, 0], [0, 0]],
    income: [Array.from({ length: 12 }, () => 0), Array.from({ length: 12 }, () => 0)], ups: [[], []], shots: [], rains: [], lead: { team: 0, t: 0 }, vision: [createVision(land.map), createVision(land.map)], shown: [new Uint8Array(n), new Uint8Array(n)],
    resSeen: [land.resources.map((_, i) => resourceCap(land, i)), land.resources.map((_, i) => resourceCap(land, i))], memory: [[], []], fx: [], news: [], told: [[], []], notes: [], said: {}, people: [], minute: false, brains: [freshBrain(), freshBrain()],
  };
}
