import {
  BOT_LEVELS, FLAG_ACTING, FLAG_BUILDING, FLAG_MOVING, FLAG_REMEMBERED, FLAG_UNBUILT, FLAG_WET, FOG_SEEN, PING_KINDS, TEAM_PHRASES, bytesToText, packActors, packGrid, textToBytes, unpackGrid,
  type ActorRow, type RosterEntry, type StratGame,
} from '@brett-und-blatt/strategie/light';
import { CHAIN_MAX, UNITS, UPGRADE_DEFS } from './data';
import { createLand } from './land';
import { execute, speak } from './orders';
import { applyRoster, createGame, tickGame } from './sim';
import { U, buildingDef, buildingSeen, freshState, refreshVision, resourceCap, runtimeOf, seen, shareOf, supplyOf, t10, type Job, type LandBuilding, type LandState, type LandUnit, type Order, type Team } from './state';
import { ACTOR_KINDS, BUILDING_KINDS, DUTIES, GROUND_PARTS, LAND_FX, RESOURCE_KINDS, UNIT_KINDS, UPGRADES, type Duty, type LandCommand, type LandFrame, type LandOptions } from './types';

/* Vertrag mit der gemeinsamen Runde: Befehle prüfen, Rahmen je Mitglied, Stand sichern und laden. */

const FIRST_BUILDING = UNIT_KINDS.length;
const FIRST_RESOURCE = UNIT_KINDS.length + BUILDING_KINDS.length;
const teamOf = (s: LandState, memberId: string): Team => s.people.find((p) => p.id === memberId)?.team ?? 1;
const r1 = (v: number): number => Math.round(v * 10) / 10;

export function dutyOf(u: LandUnit): Duty {
  const o = u.orders[0];
  if (u.wet) return 'heim';
  if (!o) return u.tgt && u.away ? 'nass' : 'frei';
  switch (o.k) {
    case 'go':
    case 'follow':
    case 'jump':
      return 'gehen';
    case 'vor':
    case 'rain':
      return u.sub ? 'faerben' : u.tgt ? 'nass' : 'vor';
    case 'patrol':
      return 'streife';
    case 'wet':
      return 'nass';
    case 'dye':
      return 'faerben';
    case 'build':
      return 'bauen';
    case 'gather':
      return u.load > 0 ? 'abgeben' : 'sammeln';
    case 'drop':
      return 'abgeben';
    case 'hold':
      return 'halten';
    case 'home':
      return 'heim';
  }
}

function rows(s: LandState, team: Team): ActorRow[] {
  const { land } = runtimeOf(s);
  const out: ActorRow[] = [];
  const all = s.over !== null;
  for (const u of s.units) {
    if (u.team !== team && !all && !seen(s, team, u.x, u.z)) continue;
    out.push({ id: u.id, kind: u.kind, team: u.team, x: u.x, z: u.z, yaw: u.yaw, dry: u.dry / u.max, flags: (u.moving || u.leap ? FLAG_MOVING : 0) | (u.wet ? FLAG_WET : 0) | (u.act > 0 ? FLAG_ACTING : 0), extra: u.load });
  }
  const building = (b: { id: number; kind: number; x: number; z: number; hold: number; done: number }, of: Team, flags: number): void => {
    const def = buildingDef(b);
    out.push({ id: b.id, kind: FIRST_BUILDING + b.kind, team: of, x: b.x, z: b.z, yaw: 0, dry: b.hold / def.hold, flags: FLAG_BUILDING | flags | (b.done < 1 ? FLAG_UNBUILT : 0), extra: b.done < 1 ? Math.floor(b.done * 100) : 0 });
  };
  for (const b of s.buildings) {
    if (b.team === team || all || buildingSeen(s, team, b)) building(b, b.team, b.jobs[0]?.on || b.hands > 0 || (b.kind === 4 && b.cd > 0.3) ? FLAG_ACTING : 0);
  }
  if (!all) for (const m of s.memory[team - 1]!) if (!out.some((r) => r.id === m.id)) building(m, team === 1 ? 2 : 1, FLAG_REMEMBERED);
  land.resources.forEach((r, i) => {
    const left = s.resSeen[team - 1]![i]!;
    if (left <= 0) return;
    out.push({ id: i + 1, kind: FIRST_RESOURCE + RESOURCE_KINDS.indexOf(r.kind), team: 0, x: r.x, z: r.z, yaw: 0, dry: 1, flags: FLAG_BUILDING | (seen(s, team, r.x, r.z) ? 0 : FLAG_REMEMBERED), extra: Math.max(1, Math.round((255 * left) / resourceCap(land, i))) });
  });
  return out;
}

const FX_MAX = 22;
/** Würfe fallen zuerst weg, wenn zu viel auf einmal passiert. */
function pickFx(s: LandState, team: Team): number[][] {
  const list = s.fx.filter((f) => (f.mask & team) !== 0);
  let extra = list.length - FX_MAX;
  const keep = extra <= 0 ? list : list.filter((f) => !(extra > 0 && f.row[0] === LAND_FX.wurf && (extra -= 1) >= 0));
  return keep.slice(-FX_MAX).map((f) => [f.n, ...f.row]);
}

const pointOf = (s: LandState, o: Order): [number, number] | null => {
  if ('x' in o) return [o.x, o.z];
  if (!('id' in o)) return null;
  const rt = runtimeOf(s);
  const t = rt.land.resources[o.id - 1] ?? rt.buildings.get(o.id) ?? rt.units.get(o.id);
  return t ? [t.x, t.z] : null;
};

/** Wegpunkte angehängter Befehle; ganze Gruppen teilen sich fast dieselben Punkte, darum mit Obergrenze. */
function chains(s: LandState, team: Team): number[][] {
  const out: number[][] = [];
  let size = 0;
  for (const u of s.units) {
    if (u.team !== team || u.orders.length < 2) continue;
    const row = [u.id];
    for (const o of u.orders.slice(0, CHAIN_MAX)) {
      const p = pointOf(s, o);
      if (p) row.push(t10(p[0]), t10(p[1]));
    }
    size += row.length;
    if (out.length >= 30 || size > 150) break;
    out.push(row);
  }
  return out;
}

export function landFrame(s: LandState, memberId: string, n: number): LandFrame {
  const team = teamOf(s, memberId);
  const own = s.units.filter((u) => u.team === team);
  const buildings = s.buildings.filter((b) => b.team === team);
  const { used, cap } = supplyOf(s, team);
  const [color, wood] = s.stock[team - 1]!;
  const slot = Math.floor(s.time / 5) % 12;
  const income = s.income[team - 1]!.reduce((a, v, i) => (i === slot ? a : a + v), 0);
  const known = Math.max(5, Math.min(55, Math.floor(s.time / 5) * 5));
  const part = ((n % GROUND_PARTS) + GROUND_PARTS) % GROUND_PARTS;
  const size = s.ground.length / GROUND_PARTS;
  const shown = s.over ? s.ground : s.shown[team - 1]!;
  const frame: LandFrame = {
    n, t: r1(s.time), len: s.len, team, a: packActors(rows(s, team)),
    u: own.flatMap((u) => {
      const duty = DUTIES.indexOf(dutyOf(u));
      const cd = u.kind === U.springer || u.kind === U.dame ? Math.ceil(u.acd) : 0;
      if (duty === 0 && u.load === 0 && cd === 0) return [];
      return [cd > 0 ? [u.id, duty, u.load, u.loadKind, cd] : u.load > 0 ? [u.id, duty, u.load, u.loadKind, 0] : [u.id, duty, 0, 0, 0]];
    }),
    q: buildings.filter((b) => b.jobs.length > 0).map((b) => [b.id, progress(b), ...b.jobs.map((j) => j.k)]),
    r: buildings.filter((b) => b.rally).map((b) => [b.id, t10(b.rally!.x), t10(b.rally!.z)]),
    v: [Math.floor(color), Math.floor(wood), used, cap, Math.round((income * 60) / known)],
    up: [...s.ups[team - 1]!], s: [shareOf(s, 1), shareOf(s, 2)], k: [s.lead.team, Math.floor(s.lead.t)],
    g: { i: part, d: packGrid(shown.subarray(part * size, (part + 1) * size)) },
    fx: pickFx(s, team),
    m: s.news.filter((f) => f.team === team).slice(-8).map((f) => [f.n, ...f.row]),
    p: s.notes.filter((p) => p.team === team && p.ping).slice(-6).map((p) => [p.n, PING_KINDS.indexOf(p.ping!), t10(p.x), t10(p.z), p.by]),
    h: s.notes.filter((p) => p.team === team && p.phrase !== undefined).slice(-6).map((p) => [p.n, p.phrase!, p.by]),
    w: chains(s, team),
    over: s.over ? { ...s.over } : null,
  };
  if (n % 3 === 0) frame.f = packGrid(halfFog(s.vision[team - 1]!));
  return frame;
}
function progress(b: LandBuilding): number {
  const j = b.jobs[0]!;
  const total = j.k >= 10 ? UPGRADE_DEFS[UPGRADES[j.k - 10]!].time : UNITS[UNIT_KINDS[j.k]!].train;
  return Math.max(0, Math.min(100, Math.floor(100 * (1 - j.left / total))));
}
/** Sicht in halber Auflösung: Das beste der vier Felder zählt. */
export function halfFog(vision: Uint8Array): Uint8Array {
  const n = Math.sqrt(vision.length);
  const half = n / 2;
  const out = new Uint8Array(half * half);
  for (let z = 0; z < half; z += 1) for (let x = 0; x < half; x += 1) {
    const i = z * 2 * n + x * 2;
    out[z * half + x] = Math.max(vision[i]!, vision[i + 1]!, vision[i + n]!, vision[i + n + 1]!);
  }
  return out;
}

/** Ein Bit je Feld (0 oder nicht 0). */
function packBits(grid: Uint8Array): string {
  const out = new Uint8Array(Math.ceil(grid.length / 8));
  for (let i = 0; i < grid.length; i += 1) if (grid[i]) out[i >> 3]! |= 1 << (i & 7);
  return bytesToText(out);
}
function unpackBits(text: unknown, length: number): Uint8Array {
  const buf = typeof text === 'string' ? textToBytes(text) : null;
  if (!buf || buf.length !== Math.ceil(length / 8)) throw new Error('Raster unlesbar');
  return new Uint8Array(length).map((_, i) => (buf[i >> 3]! >> (i & 7)) & 1);
}

/* ---------- Prüfen ---------- */

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const coord = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 60;
const idOk = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0 && (v as number) <= 65535;
const idsOk = (v: unknown): v is number[] => Array.isArray(v) && v.length > 0 && v.length <= 80 && v.every(idOk);
const flagOk = (v: unknown): boolean => v === undefined || typeof v === 'boolean';
const oneOf = (list: readonly unknown[], v: unknown): boolean => list.includes(v);
const between = (v: unknown, lo: number, hi: number): boolean => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

export function validCommand(v: unknown): v is LandCommand {
  if (!isObj(v)) return false;
  const point = coord(v.x) && coord(v.z);
  switch (v.c) {
    case 'go':
    case 'advance':
      return idsOk(v.u) && point && flagOk(v.q) && (v.f === undefined || oneOf(['reihe', 'haufen', 'kreis'], v.f));
    case 'use':
      return idsOk(v.u) && idOk(v.id) && flagOk(v.q);
    case 'patrol':
      return idsOk(v.u) && point;
    case 'stop':
    case 'hold':
    case 'home':
      return idsOk(v.u);
    case 'gather':
      return idsOk(v.u) && (v.k === undefined || oneOf(RESOURCE_KINDS, v.k));
    case 'ability':
      return idsOk(v.u) && point && oneOf(['sprung', 'farbregen'], v.a);
    case 'build':
      return idsOk(v.u) && point && oneOf(BUILDING_KINDS, v.b) && flagOk(v.q);
    case 'train':
      return idOk(v.id) && oneOf(UNIT_KINDS, v.k) && (v.n === undefined || between(v.n, 1, 5));
    case 'upgrade':
      return idOk(v.id) && oneOf(UPGRADES, v.k);
    case 'cancel':
      return idOk(v.id) && (v.n === undefined || between(v.n, 0, 4));
    case 'rally':
      return idOk(v.id) && point && (v.t === undefined || idOk(v.t));
    case 'ping':
      return oneOf(PING_KINDS, v.k) && point;
    case 'phrase':
      return between(v.i, 0, TEAM_PHRASES.length - 1);
    default:
      return false;
  }
}

export function applyCommand(s: LandState, memberId: string, c: LandCommand): void {
  const who = s.people.find((p) => p.id === memberId);
  if (!who || s.over || !validCommand(c)) return;
  if (c.c === 'ping' || c.c === 'phrase') speak(s, memberId, c);
  else execute(s, who.team, c);
}

export function validOptions(v: unknown): v is LandOptions {
  return isObj(v) && (v.minutes === 6 || v.minutes === 12) && oneOf(BOT_LEVELS, v.bots) && oneOf(['wiese', 'herbst', 'strand'], v.land);
}

const numbers = (v: unknown, max: number, exact = false): v is number[] => Array.isArray(v) && v.length <= max && (!exact || v.length === max) && v.every((n) => typeof n === 'number' && Number.isFinite(n));
const table = (v: unknown, max: number, width: number): boolean => Array.isArray(v) && v.length <= max && v.every((r) => numbers(r, width));
const short = (v: unknown, max: number): boolean => typeof v === 'string' && v.length <= max;

export function validFrame(v: unknown): v is LandFrame {
  if (!isObj(v)) return false;
  return (
    Number.isInteger(v.n) && typeof v.t === 'number' && Number.isFinite(v.t) && typeof v.len === 'number' && (v.team === 1 || v.team === 2) && short(v.a, 8000) && table(v.u, 130, 5) && table(v.q, 40, 7) && table(v.r, 40, 3) && numbers(v.v, 5, true) && numbers(v.up, 3) && numbers(v.s, 2, true) && numbers(v.k, 2, true) &&
    isObj(v.g) && between(v.g.i, 0, GROUND_PARTS - 1) && short(v.g.d, 1000) && (v.f === undefined || short(v.f, 1000)) && table(v.fx, FX_MAX, 9) && table(v.m, 8, 5) && table(v.p, 6, 5) && table(v.h, 6, 3) && table(v.w, 30, 1 + CHAIN_MAX * 2) &&
    (v.over === null || (isObj(v.over) && oneOf([0, 1, 2], v.over.winner) && oneOf(['flaeche', 'vorsprung', 'gleich'], v.over.why)))
  );
}

/* ---------- Übergabe ---------- */

const ORDER_CODES = ['', 'go', 'vor', 'patrol', 'wet', 'dye', 'build', 'gather', 'drop', 'follow', 'hold', 'home'] as const;
const UNIT_BYTES = 15;
const BUILDING_BYTES = 14;
const cm = (v: number): number => Math.round(v * 500);

/**
 * Figuren in 15 Byte: Kennung, Team/Art/nass, Lage, Trockenheit, Last oder Abklingzeit, Auftrag mit Ziel. Ketten fallen bis auf
 * den laufenden Auftrag weg, ebenso Würfe in der Luft.
 */
function saveUnits(s: LandState): string {
  const buf = new Uint8Array(s.units.length * UNIT_BYTES);
  const view = new DataView(buf.buffer);
  s.units.forEach((u, i) => {
    const o = i * UNIT_BYTES;
    const order = u.orders[0];
    view.setUint16(o, u.id);
    view.setUint8(o + 2, u.kind | (u.team === 2 ? 8 : 0) | (u.wet ? 16 : 0) | (u.loadKind << 5));
    view.setInt16(o + 3, cm(u.x));
    view.setInt16(o + 5, cm(u.z));
    view.setUint8(o + 7, Math.ceil((u.dry / u.max) * 255));
    view.setUint8(o + 8, u.kind === U.bauer ? u.load : Math.ceil(u.acd));
    view.setUint8(o + 9, u.node);
    view.setUint8(o + 10, order ? Math.max(0, (ORDER_CODES as readonly string[]).indexOf(order.k)) : 0);
    if (order && 'id' in order) view.setUint16(o + 11, order.id);
    else if (order && 'x' in order) {
      view.setInt16(o + 11, cm(order.x));
      view.setInt16(o + 13, cm(order.z));
    }
  });
  return bytesToText(buf);
}

function loadUnits(s: LandState, text: string): void {
  const buf = textToBytes(text);
  if (!buf || buf.length % UNIT_BYTES !== 0 || buf.length > UNIT_BYTES * 200) throw new Error('Figuren unlesbar');
  const view = new DataView(buf.buffer);
  for (let o = 0; o < buf.length; o += UNIT_BYTES) {
    const bits = view.getUint8(o + 2);
    const kind = bits & 7;
    const team: Team = bits & 8 ? 2 : 1;
    const def = UNITS[UNIT_KINDS[kind]!];
    if (!def) throw new Error('Unbekannte Figur');
    const max = def.dry * (s.ups[team - 1]!.includes(2) ? 1.25 : 1);
    const [x, z] = [view.getInt16(o + 3) / 500, view.getInt16(o + 5) / 500];
    const [ax, az] = [view.getInt16(o + 11) / 500, view.getInt16(o + 13) / 500];
    const code = ORDER_CODES[view.getUint8(o + 10)] ?? '';
    const id = view.getUint16(o + 11);
    const extra = view.getUint8(o + 8);
    let order: Order | null = null;
    if (code === 'go') order = { k: 'go', x: ax, z: az, gx: ax, gz: az };
    else if (code === 'vor') order = { k: 'vor', x: ax, z: az, gx: ax, gz: az, v: def.speed };
    else if (code === 'patrol') order = { k: 'patrol', x: ax, z: az, x2: x, z2: z };
    else if (code === 'hold' || code === 'home') order = { k: code };
    else if (code !== '' && id > 0) order = { k: code, id };
    // Ein Rohstoff-Auftrag braucht einen Rohstoff.
    if (order?.k === 'gather' && !s.res[order.id - 1]) order = null;
    s.units.push({
      id: view.getUint16(o), team, kind, x, z, yaw: 0, r: def.r, speed: def.speed, goal: null, arrive: 0.3, anchored: false, moving: false, stuck: 0, ghost: false, dry: (view.getUint8(o + 7) / 255) * max, max, wet: (bits & 16) !== 0,
      orders: order ? [order] : [], load: kind === U.bauer ? extra : 0, loadKind: bits & 32 ? 1 : 0, node: view.getUint8(o + 9), cd: 0, acd: kind === U.bauer ? 0 : extra, act: 0, hurtAt: -99, tgt: 0, sub: 0, px: x, pz: z, away: false, spot: null, work: 0, leap: null, slip: 0, lx: x, lz: z, via: null, still: 0,
    });
  }
}

function saveBuildings(s: LandState): string {
  const buf = new Uint8Array(s.buildings.length * BUILDING_BYTES);
  const view = new DataView(buf.buffer);
  s.buildings.forEach((b, i) => {
    const o = i * BUILDING_BYTES;
    view.setUint16(o, b.id);
    view.setUint8(o + 2, b.kind | (b.team === 2 ? 8 : 0));
    view.setInt16(o + 3, cm(b.x));
    view.setInt16(o + 5, cm(b.z));
    view.setUint16(o + 7, Math.ceil(b.hold * 10));
    view.setUint16(o + 9, Math.round(b.done * 10000));
    view.setUint8(o + 11, Math.round(b.reach * 10));
    // Wer kennt das Gebäude? Fremde Erinnerungen brauchen so nur ein Bit.
    view.setUint8(o + 12, (s.memory[0].some((m) => m.id === b.id) ? 1 : 0) | (s.memory[1].some((m) => m.id === b.id) ? 2 : 0));
  });
  return bytesToText(buf);
}

function loadBuildings(s: LandState, text: string): void {
  const buf = textToBytes(text);
  if (!buf || buf.length % BUILDING_BYTES !== 0 || buf.length > BUILDING_BYTES * 80) throw new Error('Gebäude unlesbar');
  const view = new DataView(buf.buffer);
  for (let o = 0; o < buf.length; o += BUILDING_BYTES) {
    const bits = view.getUint8(o + 2);
    const kind = bits & 7;
    if (!BUILDING_KINDS[kind]) throw new Error('Unbekanntes Gebäude');
    const b: LandBuilding = {
      id: view.getUint16(o), team: bits & 8 ? 2 : 1, kind, x: view.getInt16(o + 3) / 500, z: view.getInt16(o + 5) / 500, hold: view.getUint16(o + 7) / 10, done: view.getUint16(o + 9) / 10000, reach: view.getUint8(o + 11) / 10,
      jobs: [], rally: null, cd: 0, dyedAt: -99, hands: 0, dye: 0, beat: 0, told: -99,
    };
    s.buildings.push(b);
    const known = view.getUint8(o + 12);
    for (const team of [1, 2] as const) if (known & team && b.team !== team) s.memory[team - 1]!.push({ id: b.id, kind, x: b.x, z: b.z, hold: b.hold, done: b.done });
  }
}

export function saveLand(s: LandState): unknown {
  return {
    v: 1, k: s.tick, t: Math.round(s.time * 100) / 100, r: s.rng, o: [s.options.minutes, s.options.bots, s.options.land], d: s.seed, e: s.over, i: s.nextId, n: s.serial, m: s.minute ? 1 : 0, l: [s.lead.team, r1(s.lead.t)],
    u: saveUnits(s),
    b: saveBuildings(s),
    // Reihen [Kennung, je Auftrag Art, Rest, läuft] und Sammelpunkte [Kennung, x, z, Rohstoff].
    j: s.buildings.filter((b) => b.jobs.length > 0).map((b) => [b.id, ...b.jobs.flatMap((j) => [j.k, r1(j.left), j.on ? 1 : 0])]),
    x: s.buildings.filter((b) => b.rally).map((b) => [b.id, r1(b.rally!.x), r1(b.rally!.z), b.rally!.t]),
    c: s.res.map((r) => Math.ceil(r.left)),
    // Was die Teams von den Rohstoffen wissen: nur Abweichungen.
    q: [1, 2].map((team) => s.resSeen[team - 1]!.flatMap((left, i) => (Math.ceil(left) === Math.ceil(s.res[i]!.left) ? [] : [[i, Math.ceil(left)]]))),
    g: packGrid(s.ground),
    f: s.vision.map((v) => packBits(halfFog(v))),
    s: s.stock.map((v) => v.map(r1)),
    p: s.income.map((v) => v.map(Math.round)),
    a: s.ups,
    w: s.brains.map((b) => [b.mode, r1(b.since), r1(b.tx), r1(b.tz), b.goal, b.waves]),
  };
}

export function loadLand(raw: unknown, roster: readonly RosterEntry[]): LandState | null {
  try {
    if (!isObj(raw) || raw.v !== 1 || typeof raw.d !== 'string' || raw.d.length > 64) return null;
    const num = (v: unknown): number => {
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('Zahl erwartet');
      return v;
    };
    const list = (v: unknown, max: number): unknown[] => {
      if (!Array.isArray(v) || v.length > max) throw new Error('Liste erwartet');
      return v;
    };
    const nums = (v: unknown, max: number): number[] => list(v, max).map(num);
    const [minutes, bots, land] = list(raw.o, 3);
    const options = { minutes, bots, land };
    if (!validOptions(options)) return null;
    const s = freshState(options, raw.d);
    const count = createLand(options.land, raw.d).resources.length;
    s.tick = num(raw.k);
    s.time = num(raw.t);
    s.rng = num(raw.r) | 0;
    s.nextId = num(raw.i);
    s.serial = num(raw.n);
    s.minute = raw.m === 1;
    s.over = isObj(raw.e) ? (raw.e as unknown as LandState['over']) : null;
    const [lt, ls] = nums(raw.l, 2);
    s.lead = { team: lt === 1 || lt === 2 ? lt : 0, t: ls ?? 0 };
    s.ups = [nums(list(raw.a, 2)[0], 3), nums(list(raw.a, 2)[1], 3)];
    s.res = nums(raw.c, count).map((left) => ({ left, at: left > 0 ? -99 : -1 }));
    if (s.res.length !== count) return null;
    if (typeof raw.b !== 'string') return null;
    loadBuildings(s, raw.b);
    const byId = (id: number): LandBuilding => {
      const b = s.buildings.find((o) => o.id === id);
      if (!b) throw new Error('Gebäude fehlt');
      return b;
    };
    for (const row of list(raw.j, 80)) {
      const [id, ...rest] = nums(row, 16);
      const jobs: Job[] = [];
      for (let k = 0; k + 2 < rest.length; k += 3) {
        const code = rest[k]!;
        if (code < 10 ? !UNIT_KINDS[code] : !UPGRADES[code - 10]) throw new Error('Unbekannter Auftrag');
        jobs.push({ k: code, left: rest[k + 1]!, on: rest[k + 2] === 1 });
      }
      byId(id!).jobs = jobs;
    }
    for (const row of list(raw.x, 80)) {
      const [id, x, z, t] = nums(row, 4) as [number, number, number, number];
      byId(id).rally = { x, z, t };
    }
    if (s.buildings[0]?.kind !== 0 || s.buildings[1]?.kind !== 0) return null;
    if (typeof raw.u !== 'string') return null;
    loadUnits(s, raw.u);
    if (!unpackGrid(raw.g, s.ground)) return null;
    s.area = [0, 0, 0];
    const rt = runtimeOf(s);
    for (let i = 0; i < s.ground.length; i += 1) {
      if (s.ground[i]! > 2) s.ground[i] = 0;
      if (rt.land.paintable[i]) s.area[s.ground[i]!]! += 1;
    }
    for (const team of [1, 2] as const) {
      const k = team - 1;
      const half = unpackBits(list(raw.f, 2)[k], 32 * 32);
      s.vision[k]!.forEach((_, i) => {
        s.vision[k]![i] = half[(i >> 7) * 32 + ((i & 63) >> 1)] ? FOG_SEEN : 0;
        s.shown[k]![i] = s.vision[k]![i] ? s.ground[i]! : 0;
      });
      s.resSeen[k] = s.res.map((r) => r.left);
      for (const row of list(list(raw.q, 2)[k], count)) {
        const [i, left] = nums(row, 2) as [number, number];
        s.resSeen[k]![i] = left;
      }
      const stock = nums(list(raw.s, 2)[k], 2);
      s.stock[k] = [stock[0]!, stock[1]!];
      s.income[k] = nums(list(raw.p, 2)[k], 12);
      const [mode, since, tx, tz, goal, waves] = list(list(raw.w, 2)[k], 6);
      Object.assign(s.brains[k]!, { mode: mode === 'los' || mode === 'schutz' ? mode : 'sammeln', since: num(since), tx: num(tx), tz: num(tz), goal: num(goal), waves: num(waves), next: s.time });
    }
    applyRoster(s, roster);
    refreshVision(s);
    return s;
  } catch {
    return null;
  }
}

export const landGame: StratGame<LandState, LandCommand, LandFrame, LandOptions> = {
  id: 'farbenland',
  tickHz: 20,
  frameHz: 8,
  perTeam: 3,
  defaultOptions: { minutes: 12, bots: 'leicht', land: 'wiese' },
  validOptions,
  create: createGame,
  tick: tickGame,
  validCommand,
  command: applyCommand,
  setRoster: applyRoster,
  frame: landFrame,
  validFrame,
  save: saveLand,
  load: loadLand,
  isOver: (s) => s.over !== null,
};

export type { LandState } from './state';
export { runtimeOf as landRuntime, shareOf } from './state';
export const actorKindIndex = (k: (typeof ACTOR_KINDS)[number]): number => ACTOR_KINDS.indexOf(k);
