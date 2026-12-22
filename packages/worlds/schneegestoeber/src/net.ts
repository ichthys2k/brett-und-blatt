/*
 * Netz und Raumleitung ohne React, three und DOM: Aufstellung, Nachrichten, gepackte Rahmen je Squad, Übergabe an die
 * nächste Raumleitung und die Runde selbst (`RoundHost`). Wie bei den Strategie-Spielen rechnet nur die Leitung
 * `stepRound`; jedes Mitglied bekommt nur `viewFor` seines Squads. Allein läuft derselbe `RoundHost` auf dem eigenen Gerät.
 * Eine eigene, schlanke Runde statt `useMatch`/`StratGame`: die setzen zwei feste Teams und Teamwahl voraus, hier sind es
 * bis zu 16 Squads ohne Teamwahl (Plan, Abschnitt „Netz“).
 */
import { bytesToText, textToBytes } from './bytes';
import { createBot, createBots, botInputs, type BotMind } from './bot';
import { ITEM_TYPES, type ItemType, type Rarity } from './items';
import { MAP_IDS, mapById, type MapId } from './karten';
import { GRAUKARTE_1KM, type MapSpec } from './map';
import { createRound, stepRound } from './sim';
import { viewFor, type SeenBall, type SquadView, type Stranger } from './view';
import * as T from './tuning';
import type { BotLevelId, Figure, FigureInput, FigureState, GroundItem, Inputs, Phase, RoundState, SquadSize } from './types';

/** Höchstens so viele Plätze online und in der Aufstellung (Regeln erlauben mehr). */
export const NET_SLOTS = 16;
export const SLOT_CHOICES = [8, 16] as const;
export const SQUAD_CHOICES: readonly SquadSize[] = [1, 2, 4];
export const LOCAL_ID = 'ich';
/** Rahmen je Sekunde im Netz und Rechenschritte je Sekunde. */
export const FRAME_HZ = 10;
/** Höchstzahl der Gegenstände je Rahmen (die nächsten zuerst). */
const FRAME_ITEMS = 48;
const PART_CHARS = 5000;
/** Ohne neue Nachricht gelten gehaltene Eingaben so viele Schritte weiter. */
const HELD_TICKS = 40;

export interface RoundSetup {
  squadSize: SquadSize;
  botLevel: BotLevelId;
  slots: (typeof SLOT_CHOICES)[number];
  map: MapId;
}

export const DEFAULT_SETUP: RoundSetup = { squadSize: 1, botLevel: 'mittel', slots: 16, map: 'uracher-kessel' };

export interface RosterEntry {
  id: string;
  name: string;
  /** Serialisierte Spielfigur (`FigureSpec`), nur wenn die Person sie zeigt. */
  figure?: string;
}

export interface LobbyState {
  phase: 'lobby' | 'run';
  round: number;
  setup: RoundSetup;
  seed: string;
  roster: RosterEntry[];
}

export type Held = Pick<FigureInput, 'move' | 'look' | 'pack' | 'thaw'>;
export type OneShot = Pick<FigureInput, 'throw' | 'catch' | 'use' | 'pickup' | 'jump' | 'ping' | 'say'>;

export type Wire =
  | { t: 'lobby'; lobby: LobbyState }
  | { t: 'in'; round: number; h: Held; o?: OneShot }
  | { t: 'frame'; round: number; n: number; f: string }
  | { t: 'sync'; round: number; id: number; part: number; parts: number; text: string };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const shortText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

export function validSetup(v: unknown): v is RoundSetup {
  return isObj(v) && (v.squadSize === 1 || v.squadSize === 2 || v.squadSize === 4) && (v.botLevel === 'leicht' || v.botLevel === 'mittel' || v.botLevel === 'schwer') && (v.slots === 8 || v.slots === 16) && MAP_IDS.includes(v.map as MapId);
}

export function validLobby(v: unknown): v is LobbyState {
  return (
    isObj(v) &&
    (v.phase === 'lobby' || v.phase === 'run') &&
    Number.isInteger(v.round) &&
    shortText(v.seed, 64) &&
    validSetup(v.setup) &&
    Array.isArray(v.roster) &&
    v.roster.length <= NET_SLOTS &&
    v.roster.every((r: unknown) => isObj(r) && shortText(r.id, 64) && shortText(r.name, 64) && (r.figure === undefined || shortText(r.figure, 320)))
  );
}

/** Aufstellung, Rahmen und Übergabe schickt nur die Raumleitung, Eingaben jedes Mitglied für sich. */
export function acceptWire(from: string, value: unknown, hostId: string | null): value is Wire {
  if (!isObj(value)) return false;
  const fromHost = hostId !== null && from === hostId;
  switch (value.t) {
    case 'lobby':
      return fromHost && validLobby(value.lobby);
    case 'in':
      return Number.isInteger(value.round) && isObj(value.h) && (value.o === undefined || isObj(value.o));
    case 'frame':
      return fromHost && Number.isInteger(value.round) && Number.isInteger(value.n) && shortText(value.f, 7900);
    case 'sync':
      return fromHost && Number.isInteger(value.round) && Number.isInteger(value.id) && Number.isInteger(value.part) && Number.isInteger(value.parts) && (value.parts as number) <= 12 && shortText(value.text, PART_CHARS);
    default:
      return false;
  }
}

/** Nur bekannte, endliche Werte aus einer Eingabe-Nachricht übernehmen. */
export function sanitizeHeld(v: unknown): Held {
  const out: Held = {};
  if (!isObj(v)) return out;
  if (isObj(v.move) && num(v.move.x) && num(v.move.z)) {
    const len = Math.hypot(v.move.x, v.move.z);
    if (len >= 0.05) out.move = { x: v.move.x / Math.max(1, len), z: v.move.z / Math.max(1, len) };
  }
  if (num(v.look)) out.look = v.look;
  if (v.pack === true) out.pack = true;
  if (v.thaw === true) out.thaw = true;
  return out;
}

export function sanitizeOneShot(v: unknown): OneShot {
  const out: OneShot = {};
  if (!isObj(v)) return out;
  if (isObj(v.throw) && num(v.throw.yaw) && num(v.throw.pitch) && num(v.throw.power)) out.throw = { yaw: v.throw.yaw, pitch: v.throw.pitch, power: v.throw.power };
  if (v.catch === true) out.catch = true;
  if (v.pickup === true) out.pickup = true;
  if (num(v.use) && Number.isInteger(v.use) && v.use >= 0 && v.use < T.BAR_SLOTS) out.use = v.use;
  if (isObj(v.jump) && num(v.jump.x) && num(v.jump.z)) out.jump = { x: v.jump.x, z: v.jump.z };
  if (isObj(v.ping) && num(v.ping.x) && num(v.ping.z) && (v.ping.kind === 'hier' || v.ping.kind === 'dahin' || v.ping.kind === 'gesehen' || v.ping.kind === 'hilfe')) out.ping = { x: v.ping.x, z: v.ping.z, kind: v.ping.kind };
  if (num(v.say) && Number.isInteger(v.say)) out.say = v.say;
  return out;
}

/* ---------- Gepackter Rahmen ---------- */

const PHASES: readonly Phase[] = ['lobby', 'flight', 'play', 'over'];
const STATES: readonly FigureState[] = ['ship', 'gliding', 'up', 'snowed', 'out'];
const BALL_KINDS = ['snow', 'ice', 'slush', 'powder'] as const;

const round2 = (_key: string, v: unknown): unknown => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 100) / 100 : v);
const d = (v: number): number => Math.round(v * 10);

interface PackedView {
  me: number;
  v: Omit<SquadView, 'map' | 'others' | 'items' | 'balls'> & { others: number[][]; items: number[][]; balls: number[][] };
}

/** Ein Rahmen als Text (die Karte kennt jedes Gerät selbst); `me` ist die eigene Figur (-1 = Zuschauende ohne Figur). */
export function packView(view: SquadView, me: number): string {
  const mine = view.own.find((f) => f.id === me) ?? view.own[0];
  const items = mine
    ? [...view.items].sort((a, b) => (a.x - mine.x) ** 2 + (a.z - mine.z) ** 2 - ((b.x - mine.x) ** 2 + (b.z - mine.z) ** 2)).slice(0, FRAME_ITEMS)
    : view.items.slice(0, FRAME_ITEMS);
  const { map: _map, others, items: _items, balls, ...rest } = view;
  const packed: PackedView = {
    me,
    v: {
      ...rest,
      others: others.map((o) => [o.id, o.squad, STATES.indexOf(o.state), d(o.x), d(o.y), d(o.z), Math.round(o.yaw * 100), o.umbrella ? 1 : 0]),
      items: items.map((i) => [i.id, i.type === 'cap' ? -1 : ITEM_TYPES.indexOf(i.type), i.rarity, i.count, d(i.x), d(i.z), i.owner ?? -1]),
      balls: balls.slice(0, 40).map((b) => [b.id, BALL_KINDS.indexOf(b.kind), b.own ? 1 : 0, d(b.x), d(b.y), d(b.z), d(b.vx), d(b.vy), d(b.vz)]),
    },
  };
  return JSON.stringify(packed, round2);
}

export function unpackView(text: string, map: MapSpec = GRAUKARTE_1KM): { me: number; view: SquadView } | null {
  try {
    const p = JSON.parse(text) as PackedView;
    const v = p.v;
    if (!Number.isInteger(p.me) || !isObj(v) || !Array.isArray(v.own) || !Array.isArray(v.others) || !PHASES.includes(v.phase) || !isObj(v.storm) || !isObj(v.ship)) return null;
    const others: Stranger[] = v.others.map((o) => ({ id: o[0]!, squad: o[1]!, state: STATES[o[2]!] ?? 'up', x: o[3]! / 10, y: o[4]! / 10, z: o[5]! / 10, yaw: o[6]! / 100, umbrella: o[7] === 1 }));
    const items: GroundItem[] = v.items.map((i) => ({
      id: i[0]!, type: (i[1]! < 0 ? 'cap' : ITEM_TYPES[i[1]!]!) as ItemType | 'cap', rarity: i[2] as Rarity, count: i[3]!, x: i[4]! / 10, z: i[5]! / 10,
      ...(i[6]! >= 0 ? { owner: i[6]! } : {}),
    }));
    const balls: SeenBall[] = v.balls.map((b) => ({ id: b[0]!, kind: BALL_KINDS[b[1]!] ?? 'snow', own: b[2] === 1, x: b[3]! / 10, y: b[4]! / 10, z: b[5]! / 10, vx: b[6]! / 10, vy: b[7]! / 10, vz: b[8]! / 10 }));
    return { me: p.me, view: { ...v, map, others, items, balls } };
  } catch {
    return null;
  }
}

/* ---------- Raumleitung ---------- */

export class RoundHost {
  private readonly held = new Map<number, { input: Held; tick: number }>();
  private readonly queued = new Map<number, OneShot>();
  private readonly initialItems: ReadonlySet<number>;
  private bots: BotMind[];

  constructor(
    readonly state: RoundState,
    initialItems?: ReadonlySet<number>,
  ) {
    this.bots = createBots(state);
    this.initialItems = initialItems ?? new Set(state.items.map((i) => i.id));
  }

  static create(setup: RoundSetup, roster: readonly RosterEntry[], seed: string): RoundHost {
    return new RoundHost(createRound({ seed, squadSize: setup.squadSize, botLevel: setup.botLevel, slots: setup.slots, map: mapById(setup.map)!, players: roster.slice(0, setup.slots).map((r) => r.id) }));
  }

  figureOf(memberId: string): number {
    return this.state.figures.find((f) => f.by === memberId)?.id ?? -1;
  }

  /** Wer geht, dessen Figur übernimmt ein Bot; wer dazukommt, übernimmt eine Bot-Figur, die noch dabei ist. */
  setRoster(roster: readonly RosterEntry[]): void {
    const here = new Set(roster.map((r) => r.id));
    for (const f of this.state.figures) {
      if (f.by && !here.has(f.by)) {
        f.by = '';
        this.held.delete(f.id);
        this.queued.delete(f.id);
        this.bots.push(createBot(this.state.seed, f.id, f.squad, this.state.botLevel));
      }
    }
    for (const r of roster) {
      if (this.figureOf(r.id) >= 0) continue;
      const free = this.state.figures.find((f) => !f.by && f.state !== 'out');
      if (!free) continue;
      free.by = r.id;
      this.bots = this.bots.filter((b) => b.id !== free.id);
    }
  }

  input(memberId: string, held: unknown, oneShot?: unknown): void {
    const id = this.figureOf(memberId);
    if (id < 0) return;
    this.held.set(id, { input: sanitizeHeld(held), tick: this.state.tick });
    if (oneShot === undefined) return;
    const next = sanitizeOneShot(oneShot);
    if (Object.keys(next).length) this.queued.set(id, { ...this.queued.get(id), ...next });
  }

  private humanInputs(): Record<number, FigureInput> {
    const out: Record<number, FigureInput> = {};
    for (const f of this.state.figures) {
      if (!f.by) continue;
      const h = this.held.get(f.id);
      const fresh = h && this.state.tick - h.tick <= HELD_TICKS ? h.input : {};
      out[f.id] = { ...fresh, ...this.queued.get(f.id) };
    }
    return out;
  }

  /** Ein Schritt zu 50 ms. */
  step(): void {
    if (this.state.phase === 'over') return;
    const inputs: Inputs = { ...botInputs(this.state, this.bots), ...this.humanInputs() };
    this.queued.clear();
    stepRound(this.state, inputs);
  }

  /** Für Proben und Vorschaubilder: `seconds` vorspulen, dabei spielen Bots alle Figuren. */
  fastForward(seconds: number): void {
    const all = this.state.figures.map((f) => createBot(this.state.seed, f.id, f.squad, this.state.botLevel));
    for (let i = 0; i < seconds * T.TICK_HZ && this.state.phase !== 'over'; i += 1) stepRound(this.state, botInputs(this.state, all));
  }

  frameFor(memberId: string): { me: number; view: SquadView } {
    const me = this.figureOf(memberId);
    const squad = me >= 0 ? this.state.figures[me]!.squad : 0;
    return { me, view: viewFor(this.state, squad) };
  }

  /**
   * Stand für die nächste Raumleitung in Teilen: Figuren, Sturm und Zufall ganz, Funde nur als Unterschied zur Auslage
   * aus dem Startwert. Fliegende Bälle, Wolken und Zeichen gehen dabei verloren.
   */
  save(): string[] {
    const s = this.state;
    const present = new Set(s.items.map((i) => i.id));
    const data = {
      seed: s.seed, map: s.map.id, squadSize: s.squadSize, botLevel: s.botLevel, slots: s.figures.length,
      tick: s.tick, phase: s.phase, phaseT: s.phaseT, rng: s.rng, nextId: s.nextId, winner: s.winner,
      ship: s.ship, storm: s.storm, drops: s.drops, walls: s.walls, squads: s.squads, stats: s.stats,
      figures: s.figures,
      removed: [...this.initialItems].filter((id) => !present.has(id)),
      added: s.items.filter((i) => !this.initialItems.has(i.id)),
    };
    const text = bytesToText(new TextEncoder().encode(JSON.stringify(data)));
    return Array.from({ length: Math.ceil(text.length / PART_CHARS) }, (_, i) => text.slice(i * PART_CHARS, (i + 1) * PART_CHARS));
  }

  static load(parts: readonly string[]): RoundHost | null {
    try {
      const bytes = textToBytes(parts.join(''));
      if (!bytes) return null;
      const data = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown> & { removed: number[]; added: GroundItem[]; figures: Figure[] };
      const map = mapById(data.map);
      if (!map) return null;
      const s = createRound({ map, seed: String(data.seed), squadSize: data.squadSize as SquadSize, botLevel: data.botLevel as BotLevelId, slots: Number(data.slots), players: data.figures.map((f) => f.by) });
      const initial = new Set(s.items.map((i) => i.id));
      const gone = new Set(data.removed);
      for (const key of ['tick', 'phase', 'phaseT', 'rng', 'nextId', 'winner', 'ship', 'storm', 'drops', 'walls', 'squads', 'stats', 'figures'] as const) {
        (s as unknown as Record<string, unknown>)[key] = data[key];
      }
      s.items = [...s.items.filter((i) => !gone.has(i.id)), ...data.added];
      return new RoundHost(s, initial);
    } catch {
      return null;
    }
  }
}
