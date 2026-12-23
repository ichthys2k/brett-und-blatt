import {
  FLAG_ACTING,
  FLAG_BUILDING,
  FLAG_MOVING,
  FLAG_REMEMBERED,
  FLAG_UNBUILT,
  FLAG_WET,
  FOG_UNKNOWN,
  FOG_VISIBLE,
  TEAMS,
  clampToMap,
  formationSlots,
  nearestFree,
  packActors,
  packGrid,
  unpackGrid,
  type ActorRow,
  type RosterEntry,
  type StratGame,
} from '@brett-und-blatt/strategie/light';
import { GOALS, QUEUE_MAX, ROOMS, ROOM_KINDS, SOURCES, UNITS, UNIT_KINDS, kindCode, type RoomKind, type UnitKind } from './data';
import { Ground, HOMES, blockCentre, nestOf } from './map';
import { bestSource, canDig, colonyOf, createState, roomAt, roomsOf, runtimeOf, supplyOf, usedOf, addNews, NEWS, sees, type AntOptions, type AntState, type AntUnit, type Order, type Row, type Team } from './state';
import { step } from './sim';

/* Vertrag mit der gemeinsamen Runde (`useMatch`): Befehle prüfen und anwenden, Rahmen je Volk, Stand sichern. */

/** Kennungen fester Dinge im Rahmen. Ameisen zählen ab 1. */
export const ID = { block: 1000, room: 2000, source: 3000, home: 4000 } as const;

export type AntCommand =
  | { c: 'go' | 'adv'; u: number[]; x: number; z: number; q?: true }
  /** Das Naheliegende: Futter sammeln, Block graben, Kammer einrichten, heimbringen, bespritzen. Ohne `u` hilft, wer am nächsten ist. */
  | { c: 'use'; u: number[]; id: number; q?: true }
  | { c: 'build'; u: number[]; id: number; k: RoomKind }
  | { c: 'gather' | 'stop' | 'home'; u: number[] }
  | { c: 'train'; k: UnitKind }
  /** Mit `id` eine Baustelle, sonst das letzte Ei. */
  | { c: 'cancel'; id?: number };

export const DUTIES = ['frei', 'gehen', 'sammeln', 'heim', 'graben', 'bauen', 'spritzen', 'nass'] as const;
export type Duty = (typeof DUTIES)[number];

export interface AntFrame {
  n: number;
  t: number;
  len: number;
  team: Team;
  /** Alles Sichtbare (`packActors`). */
  a: string;
  /** Sicht (`packGrid`). */
  f: string;
  /** Krümel, Ameisen samt Eiern, Plätze. */
  v: [number, number, number];
  /** Eingelagert je Volk. */
  s: [number, number];
  goal: number;
  /** Eier: Fortschritt in Prozent, dann Arten. */
  q: Row;
  /** Eigene Ameisen: Kennung, Tätigkeit, Ladung, Ziel des ersten Auftrags (x·10, z·10; fehlt ohne). */
  u: Row[];
  fx: Row[];
  m: Row[];
  over: AntState['over'];
}

const MAX_UNITS = 80;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const idList = (v: unknown): boolean => Array.isArray(v) && v.length <= MAX_UNITS && v.every((n) => Number.isInteger(n) && n > 0);
const coord = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 64;

export function validCommand(v: unknown): v is AntCommand {
  if (!isObj(v) || (v.q !== undefined && v.q !== true)) return false;
  switch (v.c) {
    case 'go':
    case 'adv':
      return idList(v.u) && coord(v.x) && coord(v.z);
    case 'use':
      return idList(v.u) && Number.isInteger(v.id);
    case 'build':
      return idList(v.u) && Number.isInteger(v.id) && (ROOM_KINDS as readonly unknown[]).includes(v.k);
    case 'gather':
    case 'stop':
    case 'home':
      return idList(v.u);
    case 'train':
      return (UNIT_KINDS as readonly unknown[]).includes(v.k);
    case 'cancel':
      return v.id === undefined || Number.isInteger(v.id);
    default:
      return false;
  }
}
export const validOptions = (v: unknown): v is AntOptions => isObj(v) && ['leicht', 'mittel', 'schwer'].includes(v.bots as string) && (GOALS as readonly unknown[]).includes(v.goal);

function give(u: AntUnit, o: Order, q: boolean | undefined): void {
  if (q && u.orders.length > 0 && u.orders.length < 6) {
    // Sammeln endet nie von selbst: Ein angehängter Auftrag löst es ab.
    if (u.orders.at(-1)!.k === 'gather') u.orders.pop();
    u.orders.push(o);
  } else u.orders = [o];
  u.work = 0;
  u.idle = 0;
}

/** Bis zu zwei Arbeiterinnen in der Nähe, möglichst solche ohne Bauauftrag. */
function helpers(s: AntState, team: Team, x: number, z: number): AntUnit[] {
  const busy = (u: AntUnit) => (u.orders.some((o) => o.k === 'dig' || o.k === 'make') ? 40 : u.load > 0 ? 4 : 0);
  return s.units
    .filter((u) => u.team === team && u.kind === 'arbeiterin' && !u.wet)
    .map((u) => ({ u, d: Math.hypot(u.x - x, u.z - z) + busy(u) }))
    .sort((a, b) => a.d - b.d || a.u.id - b.u.id)
    .slice(0, 2)
    .map((e) => e.u);
}

/** Wendet einen Befehl eines Volks an; Unerlaubtes bleibt wirkungslos. */
export function execute(s: AntState, team: Team, c: AntCommand): void {
  if (s.over) return;
  const rt = runtimeOf(s);
  const col = colonyOf(s, team);
  const units = 'u' in c ? c.u.map((id) => rt.byId.get(id)).filter((u): u is AntUnit => !!u && u.team === team && !u.wet) : [];
  const workers = units.filter((u) => u.kind === 'arbeiterin');
  switch (c.c) {
    case 'go':
    case 'adv': {
      if (units.length === 0) return;
      const [x, z] = clampToMap(rt.walk, c.x, c.z, 1);
      const free = nearestFree(rt.walk, x, z) ?? [x, z];
      formationSlots(rt.walk, units, free[0], free[1]).forEach(([sx, sz], i) => {
        const u = units[i]!;
        // Wer ausdrücklich irgendwohin geschickt wird, bleibt dort.
        u.habit = -1;
        give(u, { k: u.kind === 'waechterin' ? c.c : 'go', x: sx, z: sz }, c.q);
      });
      return;
    }
    case 'use':
      return use(s, team, units, workers, c.id, c.q);
    case 'build': {
      const block = c.id - ID.room;
      const def = ROOMS[c.k];
      if (nestOf(block) !== team || s.ground[block] !== Ground.raum || roomAt(s, block)) return;
      if (col.crumbs < def.cost) return addNews(s, team, NEWS.vorrat);
      col.crumbs -= def.cost;
      s.rooms.push({ block, team, kind: c.k, done: 0, timer: 0 });
      const [x, z] = blockCentre(block);
      for (const u of workers.length > 0 ? workers : helpers(s, team, x, z)) give(u, { k: 'make', b: block }, undefined);
      return;
    }
    case 'gather':
      for (const u of workers) {
        const id = bestSource(s, u);
        if (id === null) continue;
        u.habit = id;
        give(u, { k: 'gather', id }, undefined);
      }
      return;
    case 'stop':
      for (const u of units) {
        u.orders = [];
        u.habit = -1;
        if (u.kind === 'waechterin') u.post = [u.x, u.z];
      }
      return;
    case 'home': {
      const [x, z] = HOMES[team];
      for (const u of units) {
        if (u.load > 0) give(u, { k: 'bring' }, undefined);
        else {
          u.habit = -1;
          give(u, { k: 'go', x, z: z + (team === 1 ? -1.8 : 1.8) }, undefined);
        }
      }
      return;
    }
    case 'train': {
      if (c.k === 'waechterin' && roomsOf(s, team, 'wachstube').length === 0) return;
      if (col.queue.length >= QUEUE_MAX) return;
      if (usedOf(s, team) >= supplyOf(s, team)) return addNews(s, team, NEWS.platz);
      if (col.crumbs < UNITS[c.k].cost) return addNews(s, team, NEWS.vorrat);
      col.crumbs -= UNITS[c.k].cost;
      col.queue.push(c.k);
      return;
    }
    case 'cancel': {
      if (c.id === undefined) {
        const k = col.queue.pop();
        if (k) col.crumbs += UNITS[k].cost;
        return;
      }
      const room = roomAt(s, c.id - ID.room);
      if (!room || room.team !== team || room.done >= 1) return;
      s.rooms.splice(s.rooms.indexOf(room), 1);
      col.crumbs += ROOMS[room.kind].cost;
    }
  }
}

function use(s: AntState, team: Team, units: AntUnit[], workers: AntUnit[], id: number, q: boolean | undefined): void {
  if (id >= ID.home) {
    for (const u of workers) if (u.load > 0) give(u, { k: 'bring' }, q);
    return;
  }
  if (id >= ID.source) {
    const i = id - ID.source;
    if (s.sources[i]) for (const u of workers) {
      u.habit = i;
      give(u, { k: 'gather', id: i }, q);
    }
    return;
  }
  if (id >= ID.block) {
    const isRoom = id >= ID.room;
    const b = id - (isRoom ? ID.room : ID.block);
    if (nestOf(b) !== team) return;
    const [x, z] = blockCentre(b);
    const who = units.length > 0 ? workers : helpers(s, team, x, z);
    if (isRoom) {
      const room = roomAt(s, b);
      if (room && room.done < 1) for (const u of who) give(u, { k: 'make', b }, q);
      return;
    }
    if (s.ground[b] !== Ground.erde) return;
    // Ein eingeschlossener Block geht nur angehängt: Bis dahin kann der Weg frei sein.
    if (!q && !canDig(s, b)) return addNews(s, team, NEWS.wege, x, z);
    for (const u of who) give(u, { k: 'dig', b }, q);
    return;
  }
  const foe = runtimeOf(s).byId.get(id);
  if (!foe || foe.team === team || !sees(s, team, foe.x, foe.z)) return;
  for (const u of units) if (u.kind === 'waechterin') give(u, { k: 'foe', id }, q);
}

function dutyOf(u: AntUnit): Duty {
  if (u.wet) return 'nass';
  const o = u.orders[0];
  if (!o) return u.kind === 'waechterin' && u.acting ? 'spritzen' : 'frei';
  switch (o.k) {
    case 'gather':
      return u.load > 0 && !u.acting ? 'heim' : 'sammeln';
    case 'bring':
      return 'heim';
    case 'dig':
      return 'graben';
    case 'make':
      return 'bauen';
    case 'foe':
      return 'spritzen';
    default:
      return u.acting ? 'spritzen' : 'gehen';
  }
}

function rowsFor(s: AntState, team: Team): ActorRow[] {
  const all = s.over !== null;
  const see = (x: number, z: number) => all || sees(s, team, x, z);
  const rows: ActorRow[] = [];
  const still = (id: number, kind: Parameters<typeof kindCode>[0], t: 0 | Team, x: number, z: number, dry = 1, flags = 0, extra = 0) => rows.push({ id, kind: kindCode(kind), team: t, x, z, yaw: 0, dry, flags: flags | FLAG_BUILDING, extra });

  for (const u of s.units) {
    if (u.team !== team && !see(u.x, u.z)) continue;
    rows.push({ id: u.id, kind: kindCode(u.kind), team: u.team, x: u.x, z: u.z, yaw: u.yaw, dry: u.dry, flags: (u.moving ? FLAG_MOVING : 0) | (u.wet ? FLAG_WET : 0) | (u.acting ? FLAG_ACTING : 0), extra: u.load });
  }
  for (const t of TEAMS) {
    const [x, z] = HOMES[t];
    if (t === team || see(x, z)) still(ID.home + t, 'koenigin', t, x, z);
  }
  const known = all ? s.ground : s.known[team - 1]!;
  const fog = s.vision[team - 1]!;
  known.forEach((g, i) => {
    if (nestOf(i) === 0) return;
    const [x, z] = blockCentre(i);
    const mine = nestOf(i) === team;
    const lit = mine || see(x, z);
    if (g === Ground.erde) {
      const open = mine && canDig(s, i);
      still(ID.block + i, 'erde', 0, x, z, lit ? Math.max(0.02, s.dig[i]!) : 1, 0, open ? 1 : 0);
    } else if (g === Ground.stein) still(ID.block + i, 'stein', 0, x, z);
    else if (g === Ground.raum && lit) {
      const r = roomAt(s, i);
      if (!r) {
        if (mine) still(ID.room + i, 'platz', 0, x, z);
      } else still(ID.room + i, r.kind, r.team, x, z, 1, (r.done < 1 ? FLAG_UNBUILT : 0) | (r.done < 1 && s.units.some((u) => u.acting && u.orders[0]?.k === 'make' && u.orders[0].b === i) ? FLAG_ACTING : 0), Math.floor(r.done * 100));
    }
  });
  s.sources.forEach((src, i) => {
    const v = all ? FOG_VISIBLE : fog[Math.floor(src.z + 24) * 48 + Math.floor(src.x + 24)]!;
    if (v === FOG_UNKNOWN) return;
    still(ID.source + i, src.kind, 0, src.x, src.z, 1, v === FOG_VISIBLE ? 0 : FLAG_REMEMBERED, Math.round((src.left / SOURCES[src.kind].max) * 255));
  });
  return rows;
}

function goalOf(s: AntState, u: AntUnit): number[] {
  const o = u.orders[0];
  if (!o) return [];
  const at = o.k === 'go' || o.k === 'adv' ? [o.x, o.z] : o.k === 'dig' || o.k === 'make' ? blockCentre(o.b) : null;
  return at ? at.map((v) => Math.round(v! * 10)) : [];
}

export function frameFor(s: AntState, memberId: string, n: number): AntFrame {
  const team: Team = s.teams[1].people.includes(memberId) ? 2 : 1;
  const c = colonyOf(s, team);
  return {
    n, t: Math.round(s.time * 10) / 10, len: s.len, team,
    a: packActors(rowsFor(s, team)),
    f: packGrid(s.vision[team - 1]!),
    v: [Math.floor(c.crumbs), usedOf(s, team), supplyOf(s, team)],
    s: [s.teams[0].stored, s.teams[1].stored],
    goal: s.options.goal,
    q: c.queue.length > 0 ? [Math.round(c.hatch * 100), ...c.queue.map((k) => UNIT_KINDS.indexOf(k))] : [],
    u: s.units.filter((u) => u.team === team).map((u) => [u.id, DUTIES.indexOf(dutyOf(u)), u.load, ...goalOf(s, u)]),
    fx: s.fx.filter((r) => sees(s, team, r[2]! / 10, r[3]! / 10)),
    m: s.news[team - 1]!,
    over: s.over,
  };
}

const rowList = (v: unknown, max: number): boolean => Array.isArray(v) && v.length <= max && v.every((r) => Array.isArray(r) && r.length <= 12 && r.every((x) => typeof x === 'number' && Number.isFinite(x)));
export function validFrame(v: unknown): v is AntFrame {
  if (!isObj(v)) return false;
  return (
    ['n', 't', 'len', 'goal'].every((k) => typeof v[k] === 'number' && Number.isFinite(v[k])) &&
    (v.team === 1 || v.team === 2) &&
    typeof v.a === 'string' && v.a.length <= 8000 && typeof v.f === 'string' && v.f.length <= 2000 &&
    rowList([v.v, v.s, v.q], 3) && rowList(v.u, MAX_UNITS) && rowList(v.fx, 60) && rowList(v.m, 8) &&
    (v.over === null || (isObj(v.over) && [0, 1, 2].includes(v.over.winner as number)))
  );
}

const GRIDS = ['ground', 'dig'] as const;
/** Stand als reines JSON. */
export function saveState(s: AntState): unknown {
  return JSON.parse(JSON.stringify({ ...s, fx: [], news: [[], []], ...Object.fromEntries(GRIDS.map((k) => [k, Array.from(s[k], (v) => Math.round(v * 1000) / 1000)])), vision: s.vision.map((v) => packGrid(v)), known: s.known.map((v) => Array.from(v)) }));
}
export function loadState(save: unknown, roster: readonly RosterEntry[]): AntState | null {
  if (!isObj(save) || !validOptions(save.options) || typeof save.seed !== 'string' || !Array.isArray(save.units) || !Array.isArray(save.ground)) return null;
  const v = save as unknown as Omit<AntState, 'ground' | 'dig'> & { ground: number[]; dig: number[]; known: [number[], number[]] };
  const fresh = createState(v.options, roster, v.seed);
  const s: AntState = { ...v, ground: Uint8Array.from(v.ground), dig: Float32Array.from(v.dig), known: [Uint8Array.from(v.known[0]), Uint8Array.from(v.known[1])], vision: fresh.vision };
  (v.vision as unknown[]).forEach((g, i) => typeof g === 'string' && i < 2 && unpackGrid(g, s.vision[i as 0 | 1]));
  setRoster(s, roster);
  return s;
}
export function setRoster(s: AntState, roster: readonly RosterEntry[]): void {
  for (const t of TEAMS) colonyOf(s, t as Team).people = roster.filter((r) => r.team === t).map((r) => r.id);
}

export const antGame: StratGame<AntState, AntCommand, AntFrame, AntOptions> = {
  id: 'ameisenbau',
  tickHz: 20,
  frameHz: 10,
  perTeam: 1,
  defaultOptions: { bots: 'leicht', goal: 1000 },
  validOptions,
  create: createState,
  tick: step,
  validCommand,
  command(s, memberId, c) {
    const team = TEAMS.find((t) => colonyOf(s, t).people.includes(memberId));
    if (team) execute(s, team, c);
  },
  setRoster,
  frame: frameFor,
  validFrame,
  save: saveState,
  load: loadState,
  isOver: (s) => s.over !== null,
};
