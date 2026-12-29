import { POSES } from './types';
/*
 * Netz und Raumleitung ohne React, three und DOM: Aufstellung, Nachrichten, gepackte Rahmen je Squad, Übergabe an die
 * nächste Raumleitung und die Runde selbst (`RoundHost`). Wie bei den Strategie-Spielen rechnet nur die Leitung
 * `stepRound`; jedes Mitglied bekommt nur `viewFor` seines Squads. Allein läuft derselbe `RoundHost` auf dem eigenen Gerät.
 * Eine eigene, schlanke Runde statt `useMatch`/`StratGame`: die setzen zwei feste Teams und Teamwahl voraus, hier sind es
 * bis zu 32 Squads ohne Teamwahl (Plan, Abschnitt „Netz“).
 */
import { bytesToText, textToBytes } from './bytes';
import { botFor, createBots, botInputs, type BotMind } from './bot';
import { ITEM_TYPES, type ItemType, type Rarity } from './items';
import { frostSquadSize, isKessel, isSeries } from './modi';
import { ARENA_ID, MAP_IDS, VOELKER_ID, mapById, type MapId } from './karten';
import { GRAUKARTE_1KM, heightAt, type MapSpec } from './map';
import { SLED_KINDS } from './schlitten';
import { allied, createRound, stepRound, type RoundOptions } from './sim';
import { viewFor, type Friend, type SeenBall, type SquadView, type Stranger } from './view';
import * as T from './tuning';
import type { BotLevelId, Figure, FigureInput, FigureState, GroundItem, Inputs, Phase, RoundState, Sled, SquadSize, Kletter } from './types';

/** Höchstens so viele Plätze online und in der Aufstellung (Regeln erlauben mehr). */
export const NET_SLOTS = T.MAX_SLOTS;
export const SLOT_CHOICES = [8, 16, 32] as const;
export const SQUAD_CHOICES: readonly SquadSize[] = [1, 2, 4];
export const LOCAL_ID = 'ich';
/** Rahmen je Sekunde im Netz und Rechenschritte je Sekunde. */
export const FRAME_HZ = 10;
/** Höchstzahl der Gegenstände und Bälle je Rahmen (die nächsten zuerst); wird ein Rahmen zu lang, gilt die nächste Stufe. */
const FRAME_LIMITS = [
  { items: 48, balls: 40 },
  { items: 24, balls: 24 },
  { items: 8, balls: 12 },
] as const;
/** So lang darf ein Rahmen als Text in der Nachricht sein (mit Fluchtzeichen); die Welt-Nachricht fasst 8000 Zeichen. */
const FRAME_CHARS = 7_800;
/** Alle so viele Schritte ein ganzer Rahmen, dazwischen nur, was sich geändert hat. */
const FULL_EVERY = 2 * T.TICK_HZ;
/** Fremde jenseits dieser Entfernung zum eigenen Squad nur alle `FAR_EVERY` Schritte (2,5-mal je Sekunde). */
const FAR_FROM = 90;
const FAR_EVERY = 8;
const PART_CHARS = 5000;
/** Ohne neue Nachricht gelten gehaltene Eingaben so viele Schritte weiter. */
const HELD_TICKS = 40;
/** Fremde in dieser Entfernung machen einen Rahmen dringend. */
const CLOSE = 45;

export interface RoundSetup {
  squadSize: SquadSize;
  botLevel: BotLevelId;
  slots: (typeof SLOT_CHOICES)[number];
  map: MapId;
  /** Spielart; fehlt sie (älterer Client), gilt „Klassisch“. */
  mode?: T.ModeId;
}

/** Spielart der Aufstellung; ein fehlendes Feld heißt „Klassisch“. */
export const modeOf = (setup: RoundSetup): T.ModeId => setup.mode ?? 'klassisch';

/** Karte, auf der diese Aufstellung spielt: die Arena hat ihre eigene, Völkerball deren Wiese. */
export const mapFor = (setup: RoundSetup): MapSpec => mapById(modeOf(setup) === 'voelkerball' ? VOELKER_ID : isKessel(modeOf(setup)) ? ARENA_ID : setup.map)!;

/** Platzzahlen, die eine Karte anbietet. */
export const slotsOf = (map: MapSpec | undefined): readonly RoundSetup['slots'][] => SLOT_CHOICES.filter((n) => map?.rules?.slots?.includes(n) ?? true);
/** Davon die, mit denen bei dieser Squad-Größe genug Squads zusammenkommen (`MapRules.minSquads`), mindestens aber die größte. */
export function slotsFor(map: MapSpec | undefined, squadSize: SquadSize): readonly RoundSetup['slots'][] {
  const all = slotsOf(map);
  const enough = all.filter((n) => n >= (map?.rules?.minSquads ?? 0) * squadSize);
  return enough.length ? enough : all.slice(-1);
}
/** Die gewünschte Platzzahl oder, wenn es sie hier nicht gibt, die nächstgrößere bzw. die größte. */
export const fitSlots = (map: MapSpec | undefined, slots: RoundSetup['slots'], squadSize: SquadSize = 1): RoundSetup['slots'] => slotsFor(map, squadSize).find((n) => n >= slots) ?? slotsFor(map, squadSize).at(-1)!;
/** So viele Menschen haben auf dieser Karte gemeinsam gegen Bots höchstens Platz; die übrigen schauen zu. */
export const coopPeople = (map: MapSpec | undefined): number => slotsOf(map).at(-1)! * T.COOP_TEAM_SHARE;

/**
 * Was wirklich gespielt wird. Gemeinsam gegen Bots gibt es nur Squads zu viert, und wenn das Team mehr als `COOP_TEAM_SHARE` der Plätze
 * belegt, wächst die Runde auf die nächste Größe, damit genug Bot-Squads bleiben. Verlangt die Karte mehr Squads (`MapRules.minSquads`),
 * wachsen die Plätze ebenso. In der Arena spielt jede Person für sich oder alle in zwei Teams (jede andere Squad-Größe als 1).
 */
export function planOf(setup: RoundSetup, people: number): { mode: T.ModeId; squadSize: SquadSize; slots: RoundSetup['slots']; people: number } {
  const mode = modeOf(setup);
  const map = mapFor(setup);
  if (isKessel(mode)) {
    const slots = slotsOf(map).find((n) => n >= setup.slots && n >= people) ?? slotsOf(map).at(-1)!;
    return { mode, squadSize: isSeries(mode) ? frostSquadSize(slots) : setup.squadSize === 1 ? 1 : slots === 8 ? 4 : 8, slots, people: Math.min(people, slots) };
  }
  const wanted = fitSlots(map, setup.slots, mode === 'koop' ? T.COOP_SQUAD : setup.squadSize);
  if (mode !== 'koop') return { mode, squadSize: setup.squadSize, slots: wanted, people: Math.min(people, wanted) };
  const team = Math.min(coopPeople(map), Math.max(1, Math.ceil(people / T.COOP_SQUAD)) * T.COOP_SQUAD);
  const slots = slotsOf(map).find((n) => n >= wanted && team <= n * T.COOP_TEAM_SHARE) ?? slotsOf(map).at(-1)!;
  return { mode, squadSize: T.COOP_SQUAD, slots, people: Math.min(people, team) };
}

/** Wechselt die Spielart: Die Arena beginnt klein und jeder für sich, danach gilt wieder die übliche Größe. */
export function withMode(setup: RoundSetup, mode: T.ModeId): RoundSetup {
  if (mode === modeOf(setup)) return setup;
  if (isKessel(mode)) return { ...setup, mode, squadSize: isSeries(mode) ? 4 : 1, slots: T.ARENA_SLOTS };
  return isKessel(modeOf(setup)) ? { ...setup, mode, squadSize: DEFAULT_SETUP.squadSize, slots: DEFAULT_SETUP.slots } : { ...setup, mode };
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

export type Held = Pick<FigureInput, 'move' | 'look' | 'pack' | 'thaw' | 'sprint' | 'duck' | 'hop' | 'dive' | 'jumpHeld'>;
export type OneShot = Pick<FigureInput, 'throw' | 'catch' | 'use' | 'drop' | 'swap' | 'ride' | 'jump' | 'ping' | 'say'>;

export type Ack = readonly [n: number, ticks: number];

export type Wire =
  | { t: 'lobby'; lobby: LobbyState }
  | { t: 'in'; round: number; h: Held; o?: OneShot; n?: number }
  /** `a`: letzte Eingabe-Nummer dieses Mitglieds und wie viele Schritte sie schon wirkt (für die Vorhersage). */
  | { t: 'frame'; round: number; n: number; f: string; a?: Ack }
  | { t: 'sync'; round: number; id: number; part: number; parts: number; text: string };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const shortText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

export function validSetup(v: unknown): v is RoundSetup {
  return isObj(v) && (v.squadSize === 1 || v.squadSize === 2 || v.squadSize === 4) && (v.botLevel === 'leicht' || v.botLevel === 'mittel' || v.botLevel === 'schwer') && SLOT_CHOICES.includes(v.slots as (typeof SLOT_CHOICES)[number]) && MAP_IDS.includes(v.map as MapId) && (v.mode === undefined || T.isMode(v.mode));
}

const SOUND_PHASES: readonly string[] = ['lobby', 'flight', 'play', 'over'];
const FIGURE_STATES: readonly string[] = ['ship', 'gliding', 'up', 'snowed', 'out'];

/** Grundform eines übergebenen Standes: Damit rechnet die neue Leitung nur weiter, wenn die Figuren vollständig sind. */
function soundState(s: RoundState, slots: number): boolean {
  if (!SOUND_PHASES.includes(s.phase) || !Number.isFinite(s.tick) || !Number.isFinite(s.phaseT) || !isObj(s.ship) || !isObj(s.storm)) return false;
  if (![s.figures, s.drops, s.walls, s.squads, s.sleds].every(Array.isArray) || s.figures.length !== slots) return false;
  return s.figures.every((f: unknown) => isObj(f) && FIGURE_STATES.includes(f.state as string) && [f.x, f.y, f.z, f.yaw, f.warmth, f.squad].every((n) => Number.isFinite(n)) && Array.isArray(f.bar) && Array.isArray(f.caps));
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
      return Number.isInteger(value.round) && isObj(value.h) && (value.o === undefined || isObj(value.o)) && (value.n === undefined || Number.isInteger(value.n));
    case 'frame':
      return fromHost && Number.isInteger(value.round) && Number.isInteger(value.n) && shortText(value.f, FRAME_CHARS) && (value.a === undefined || (Array.isArray(value.a) && value.a.length === 2 && value.a.every((x) => Number.isInteger(x))));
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
  if (v.sprint === true) out.sprint = true;
  if (v.duck === true) out.duck = true;
  if (v.jumpHeld === true) out.jumpHeld = true;
  if (num(v.hop) && Number.isInteger(v.hop) && v.hop >= 0) out.hop = v.hop;
  if (num(v.dive) && Number.isInteger(v.dive) && v.dive >= 0) out.dive = v.dive;
  return out;
}

export function sanitizeOneShot(v: unknown): OneShot {
  const out: OneShot = {};
  if (!isObj(v)) return out;
  if (isObj(v.throw) && num(v.throw.yaw) && num(v.throw.pitch) && num(v.throw.power)) {
    out.throw = { yaw: v.throw.yaw, pitch: Math.max(T.THROW_PITCH_MIN, Math.min(T.THROW_PITCH_MAX, v.throw.pitch)), power: Math.max(0, Math.min(1, v.throw.power)) };
  }
  if (v.catch === true) out.catch = true;
  if (v.swap === true) out.swap = true;
  if (num(v.drop) && Number.isInteger(v.drop) && v.drop >= 0 && v.drop < T.BAR_SLOTS) out.drop = v.drop;
  if (v.ride === true) out.ride = true;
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

/*
 * Ein Rahmen ist ein flaches Bündel benannter Felder. Einmal alle zwei Sekunden geht es ganz hinaus (`k: 1`), dazwischen nur
 * die Felder, die sich seit dem letzten Rahmen an dieses Mitglied geändert haben. Jedes Feld trägt immer seinen vollen Wert
 * (kein Unterschied zum alten), darum schadet ein verlorener Rahmen höchstens bis zum nächsten ganzen.
 */
type Fields = Record<string, unknown>;
interface Frame {
  /** 1 = ganzer Rahmen. */
  k?: 1;
  v: Fields;
}

/** Nur geänderte Felder; einfache Objekte (Sturm, Schiff, eigene Figuren) werden Feld für Feld verglichen, Listen als Ganzes. */
function changes(before: Fields, now: Fields): Fields | null {
  let out: Fields | null = null;
  for (const key of Object.keys(now)) {
    const a = before[key];
    const b = now[key];
    if (a === b) continue;
    if (isObj(a) && isObj(b)) {
      const inner = changes(a, b);
      if (inner) (out ??= {})[key] = inner;
    } else if (typeof b !== 'object' || b === null || JSON.stringify(a) !== JSON.stringify(b)) (out ??= {})[key] = b;
  }
  return out;
}

const merged = (before: Fields, patch: Fields): Fields => {
  const out: Fields = { ...before };
  for (const [key, v] of Object.entries(patch)) out[key] = isObj(v) && isObj(out[key]) ? merged(out[key] as Fields, v) : v;
  return out;
};

/*
 * Schwung, Ducken und Haltung eigener Figuren. Die Unterschieds-Rahmen kennen kein „Feld entfällt“, darum steht immer ein Wert da: der Schwung
 * als Liste (wird als Ganzes verglichen) oder `null`. Nur die eigene Figur braucht den Schwung, für die Vorhersage.
 */
const packOwn = (f: Figure, me: number) => ({
  ...f,
  duck: f.duck === true,
  pose: f.pose ?? null,
  motion: f.id === me && f.motion ? [f.motion.vx, f.motion.vy, f.motion.vz, f.motion.air ? 1 : 0, f.motion.coyote ?? 0, f.motion.buffer ?? 0, f.motion.cut ? 1 : 0, f.motion.k ?? null] : null,
});
function readOwn(packed: Figure): Figure {
  const { motion, duck, pose, ...rest } = packed as Omit<Figure, 'motion'> & { motion?: unknown[] | null };
  const f = { ...rest, ...(pose ? { pose } : {}) };
  if (!Array.isArray(motion)) return { ...f, ...(duck ? { duck } : {}) };
  const [vx = 0, vy = 0, vz = 0, air, coyote, buffer, cut, k] = motion as [number?, number?, number?, number?, number?, number?, number?, Kletter?];
  return { ...f, ...(duck ? { duck } : {}), motion: { vx, vy, vz, ...(air ? { air: true } : {}), ...(coyote ? { coyote } : {}), ...(buffer ? { buffer } : {}), ...(cut ? { cut: true } : {}), ...(k ? { k } : {}) } };
}

/** Verbündete: wie Fremde, dazu Wärme, Restzeit im Schnee (auf 0,1 s) und Auftauen. Wer dahinter steckt, steht in `crew`. */
const packFriend = (o: Friend): number[] => [...packStranger(o), o.warmth, d(o.snowT), ...(o.thaw ? [o.thaw.by, d(o.thaw.t)] : [])];
const packStranger = (o: Stranger): number[] => [o.id, o.squad, STATES.indexOf(o.state), d(o.x), d(o.y), d(o.z), Math.round(o.yaw * 100), (o.umbrella ? 1 : 0) + (o.duck ? 2 : 0) + (o.pose ? (POSES.indexOf(o.pose) + 1) * 4 : 0), o.busy];
const readStranger = (o: readonly number[]): Stranger => ({ id: o[0]!, squad: o[1]!, state: STATES[o[2]!] ?? 'up', x: o[3]! / 10, y: o[4]! / 10, z: o[5]! / 10, yaw: o[6]! / 100, umbrella: (o[7]! & 1) === 1, ...((o[7]! & 2) === 2 ? { duck: true } : {}), ...(o[7]! >> 2 ? { pose: POSES[(o[7]! >> 2) - 1]! } : {}), busy: o[8] === 1 ? 1 : o[8] === 2 ? 2 : o[8] === 3 ? 3 : 0 });
/*
 * Schlitten in drei Listen, damit ein fahrender nicht alle stehenden mitschickt: vom eigenen Squad besetzte genau (für die Vorhersage),
 * fremde fahrende und stehende grob. Die Höhe fehlt, denn Schlitten stehen immer auf dem Gelände.
 */
const packSled = (s: Sled, fine: number): number[] => [s.id, SLED_KINDS.indexOf(s.kind), Math.round(s.x * fine), Math.round(s.z * fine), Math.round(s.yaw * fine * 10), Math.round(s.v * fine), ...s.riders];
const readSled = (map: MapSpec, p: readonly number[], fine: number): Sled => {
  const [x, z] = [p[2]! / fine, p[3]! / fine];
  return { id: p[0]!, kind: SLED_KINDS[p[1]!] ?? 'rodel', x, y: heightAt(map, x, z), z, yaw: p[4]! / fine / 10, v: p[5]! / fine, riders: p.slice(6) };
};
/** Höhe eines Funds im Haus über dem Gelände (dm); im Freien nichts, so bleibt der Rahmen klein. */
const raised = (map: MapSpec, i: GroundItem): number[] => (i.y === undefined ? [] : [d(i.y - heightAt(map, d(i.x) / 10, d(i.z) / 10))]);
const lifted = (map: MapSpec, x: number, z: number, dm: number | undefined): { y?: number } => (dm === undefined ? {} : { y: heightAt(map, x, z) + dm / 10 });
const nearest = <P extends { x: number; z: number }>(list: readonly P[], to: { x: number; z: number } | undefined, count: number): P[] =>
  list.length <= count || !to ? list.slice(0, count) : [...list].sort((a, b) => (a.x - to.x) ** 2 + (a.z - to.z) ** 2 - ((b.x - to.x) ** 2 + (b.z - to.z) ** 2)).slice(0, count);

/** Schreibt die Rahmen für genau ein Mitglied und merkt sich, was es schon hat. */
export class FrameWriter {
  private last: Fields | null = null;
  private who = '';
  private fullAt = 0;
  private far: { ids: string; tick: number; list: number[][]; pals: number[][] } | null = null;

  /** `index` versetzt die ganzen Rahmen der Mitglieder gegeneinander, damit sie nicht alle im selben Augenblick hinausgehen. */
  constructor(private readonly index = 0) {}

  /** Ein Rahmen als Text (die Karte kennt jedes Gerät selbst); `me` ist die eigene Figur (-1 = Zuschauende ohne Figur). */
  write(view: SquadView, me: number): string {
    // Wer eine andere Figur bekommt, braucht alles neu.
    const who = `${me}/${view.squad}`;
    const full = !this.last || who !== this.who || view.tick - this.fullAt >= FULL_EVERY || view.tick < this.fullAt;
    const was = this.who;
    this.who = who;
    const before = this.last;
    let text = '';
    for (const limit of FRAME_LIMITS) {
      const now = this.fields(view, me, limit);
      const frame: Frame = full ? { k: 1, v: now } : { v: changes(before!, now) ?? {} };
      text = JSON.stringify(frame);
      this.last = now;
      if (text.length < FRAME_CHARS / 2 || JSON.stringify(text).length <= FRAME_CHARS) break;
    }
    if (full) this.fullAt = before && who === was ? view.tick : view.tick - ((this.index * 2) % FULL_EVERY);
    return text;
  }

  private fields(view: SquadView, me: number, limit: (typeof FRAME_LIMITS)[number]): Fields {
    const mine = view.own.find((f) => f.id === me) ?? view.own[0];
    const { map: _map, own, others, veiled, friends, items, balls, sleds, mode, allies, team, ...rest } = view;
    const ours = new Set(own.map((f) => f.sled));
    const eyes = own.filter((f) => f.state !== 'out');
    const isFar = (o: Stranger): boolean => eyes.every((e) => (e.x - o.x) ** 2 + (e.z - o.z) ** 2 > FAR_FROM ** 2);
    const distant = others.filter(isFar);
    // Die Fernen behalten zwischen zwei Auffrischungen ihren Wert; kommt oder geht jemand, wird sofort aufgefrischt.
    const remote = friends.filter(isFar);
    const ids = [...distant, ...remote].map((o) => `${o.id}${o.state}`).join();
    if (!this.far || this.far.ids !== ids || view.tick - this.far.tick >= FAR_EVERY || view.tick < this.far.tick) this.far = { ids, tick: view.tick, list: distant.map(packStranger), pals: remote.map(packFriend) };
    const fields = {
      ...rest,
      // „Klassisch“ kommt ohne diese Felder aus; so liest auch ein älterer Client den Rahmen.
      ...(mode === 'klassisch' ? {} : { mode }),
      ...(allies > 0 ? { allies, team, crew: Object.fromEntries(friends.filter((f) => f.by).map((f) => [f.id, f.by])), pals: friends.filter((f) => !isFar(f)).map(packFriend), palsFar: this.far.pals } : {}),
      me,
      own: Object.fromEntries(own.map((f) => [f.id, packOwn(f, me)])),
      near: others.filter((o) => !isFar(o)).map(packStranger),
      far: this.far.list,
      veiled: veiled.map(packStranger),
      rides: sleds.filter((s) => ours.has(s.id)).map((s) => packSled(s, 100)),
      runs: sleds.filter((s) => !ours.has(s.id) && s.v > 0).map((s) => packSled(s, 10)),
      parked: sleds.filter((s) => !ours.has(s.id) && s.v <= 0).map((s) => packSled(s, 10)),
      // Nach Nummer sortiert, damit sich die Liste beim Laufen nicht dauernd ändert.
      items: nearest(items, mine, limit.items).sort((a, b) => a.id - b.id).map((i) => [i.id, i.type === 'cap' ? -1 : ITEM_TYPES.indexOf(i.type), i.rarity, i.count, d(i.x), d(i.z), ...(i.owner === undefined ? [] : [i.owner]), ...raised(view.map, i)]),
      balls: nearest(balls, mine, limit.balls).map((b) => [b.id, BALL_KINDS.indexOf(b.kind), b.own ? 1 : 0, d(b.x), d(b.y), d(b.z), d(b.vx), d(b.vy), d(b.vz)]),
    };
    return JSON.parse(JSON.stringify(fields, round2)) as Fields;
  }
}

/** Liest die Rahmen der Leitung; `null`, solange noch kein ganzer angekommen ist oder der Text nichts taugt. */
export class FrameReader {
  private last: Fields | null = null;

  reset(): void {
    this.last = null;
  }

  read(text: string, map: MapSpec = GRAUKARTE_1KM): { me: number; view: SquadView } | null {
    try {
      const frame = JSON.parse(text) as Frame;
      if (!isObj(frame) || !isObj(frame.v)) return null;
      if (frame.k !== 1 && !this.last) return null;
      const all = frame.k === 1 ? frame.v : merged(this.last!, frame.v);
      const { me, own, near, far, veiled: hidden, mode, allies, team, crew, pals, palsFar, items: packedItems, balls: packedBalls, rides, runs, parked, ...rest } = all as Fields & { crew?: Record<string, string>; pals?: number[][]; palsFar?: number[][]; rides: number[][]; runs: number[][]; parked: number[][]; veiled?: number[][]; me: number; own: Record<string, Figure>; near: number[][]; far: number[][]; items: number[][]; balls: number[][] };
      if (!Number.isInteger(me) || !isObj(own) || !Array.isArray(near) || !Array.isArray(far) || !PHASES.includes(rest.phase as Phase) || !isObj(rest.storm) || !isObj(rest.ship)) return null;
      const others: Stranger[] = [...near, ...far].map(readStranger);
      const veiled = (hidden ?? []).map(readStranger);
      const friends = [...(pals ?? []), ...(palsFar ?? [])].map((o): Friend => ({ ...readStranger(o), by: crew?.[o[0]!] ?? '', warmth: o[9]!, snowT: o[10]! / 10, thaw: o.length > 12 ? { by: o[11]!, t: o[12]! / 10 } : null })).sort((a, b) => a.id - b.id);
      const items: GroundItem[] = packedItems.map((i) => ({
        id: i[0]!, type: (i[1]! < 0 ? 'cap' : ITEM_TYPES[i[1]!]!) as ItemType | 'cap', rarity: i[2] as Rarity, count: i[3]!, x: i[4]! / 10, z: i[5]! / 10,
        ...(i[1]! < 0 ? { owner: i[6]! } : {}),
        ...lifted(map, i[4]! / 10, i[5]! / 10, i[i[1]! < 0 ? 7 : 6]),
      }));
      const balls: SeenBall[] = packedBalls.map((b) => ({ id: b[0]!, kind: BALL_KINDS[b[1]!] ?? 'snow', own: b[2] === 1, x: b[3]! / 10, y: b[4]! / 10, z: b[5]! / 10, vx: b[6]! / 10, vy: b[7]! / 10, vz: b[8]! / 10 }));
      const sleds = [...(rides ?? []).map((s) => readSled(map, s, 100)), ...[...(runs ?? []), ...(parked ?? [])].map((s) => readSled(map, s, 10))].sort((a, b) => a.id - b.id);
      this.last = all;
      return { me, view: { ...(rest as unknown as Omit<SquadView, 'map' | 'own' | 'friends' | 'others' | 'veiled' | 'mode' | 'allies' | 'team' | 'items' | 'balls' | 'sleds'>), map, mode: T.isMode(mode) ? mode : 'klassisch', allies: Number.isInteger(allies) ? (allies as number) : 0, team: isObj(team) ? (team as SquadView['team']) : null, own: Object.values(own).map(readOwn), friends, others, veiled, items, balls, sleds } };
    } catch {
      return null;
    }
  }
}

/** Ein einzelner ganzer Rahmen und zurück. */
export const packView = (view: SquadView, me: number): string => new FrameWriter().write(view, me);
export const unpackView = (text: string, map: MapSpec = GRAUKARTE_1KM): { me: number; view: SquadView } | null => new FrameReader().read(text, map);

/* ---------- Takt über den Raum-Server ---------- */

/** Der Raum lässt je Mitglied 10 Welt-Ereignisse in der Sekunde durch und verwirft den Rest; eines bleibt als Reserve. */
export const SERVER_PER_SECOND = 9;
/** Davon höchstens so viele Rahmen je Sekunde, für alle Mitglieder ohne direkte Verbindung zusammen. */
export const SERVER_FRAMES_PER_SECOND = 8;

/** Zählt die eigenen Nachrichten über den Raum-Server, damit dessen Bremse nie greift. */
export class ServerMeter {
  private sent: number[] = [];

  take(now: number, count = 1, limit = SERVER_PER_SECOND): boolean {
    this.sent = this.sent.filter((t) => now - t < 1000);
    if (this.sent.length + count > limit) return false;
    for (let i = 0; i < count; i += 1) this.sent.push(now);
    return true;
  }
}

/**
 * Wer bekommt den nächsten Rahmen über den Raum-Server? Wer am längsten wartet, gewichtet nach Dringlichkeit: Mitten im
 * Geschehen zählt die Wartezeit mehrfach, nach dem Ausscheiden kaum. Leer geht niemand aus, weil die Wartezeit weiterwächst.
 */
export class SlowLane {
  private readonly last = new Map<string, number>();

  next(ids: readonly string[], now: number, urgency: (id: string) => number): string | null {
    let best: string | null = null;
    let most = 0;
    for (const id of ids) {
      const wait = (now - (this.last.get(id) ?? now - 60_000)) * urgency(id);
      if (wait > most) [best, most] = [id, wait];
    }
    if (best !== null) this.last.set(best, now);
    return best;
  }

  forget(id: string): void {
    this.last.delete(id);
  }
}

/* ---------- Nachfolge der Raumleitung ---------- */

/** So viele Mitglieder halten den Stand der Runde bereit. */
export const HEIRS = 4;

/**
 * Wer die Leitung übernehmen könnte: Der Raum ernennt den ersten Verbundenen in Beitrittsreihenfolge, bei einem Abbruch
 * rechnet vorher das Mitglied mit der kleinsten Kennung (`electWorldHost`). Von beiden je zwei, damit ein zweiter Wechsel klappt.
 * Nur sie bekommen den Stand; an alle 31 geschickt wäre er größer als alle Rahmen zusammen.
 */
export function heirsOf(joined: readonly string[]): string[] {
  const bySmallest = [...joined].sort((a, b) => (a < b ? -1 : 1));
  return [...new Set([joined[0], bySmallest[0], joined[1], bySmallest[1]])].filter((id): id is string => id !== undefined).slice(0, HEIRS);
}

/** Aufstellung ohne Spielfiguren für die Leitung ins Netz: 32 Figuren sprengten eine Nachricht, und jedes Gerät kennt sie aus dem Raum. */
export const slimLobby = (lobby: LobbyState): LobbyState => ({ ...lobby, roster: lobby.roster.map(({ id, name }) => ({ id, name })) });

/* ---------- Raumleitung ---------- */

export class RoundHost {
  private readonly held = new Map<number, { input: Held; tick: number; n: number }>();
  private readonly queued = new Map<number, OneShot>();
  private readonly initialItems: ReadonlySet<number>;
  private bots: BotMind[];
  /** Sichten des laufenden Schritts: Mitglieder eines Squads teilen sich eine. */
  private seen: { tick: number; views: Map<number, SquadView> } = { tick: -1, views: new Map() };

  constructor(
    readonly state: RoundState,
    initialItems?: ReadonlySet<number>,
  ) {
    this.bots = createBots(state);
    this.initialItems = initialItems ?? new Set(state.items.map((i) => i.id));
  }

  static create(setup: RoundSetup, roster: readonly RosterEntry[], seed: string): RoundHost {
    const plan = planOf(setup, roster.length);
    const people = roster.slice(0, plan.people).map((r) => r.id);
    // In der Arena verteilen sich die Menschen abwechselnd auf beide Teams, sonst füllen sie die Squads nacheinander.
    const half = plan.slots / 2;
    const players = isKessel(plan.mode) && plan.squadSize > 1 ? Array.from({ length: plan.slots }, (_, i) => people[(i % half) * 2 + Math.floor(i / half)] ?? '') : people;
    return new RoundHost(createRound({ seed, mode: plan.mode, squadSize: plan.squadSize, botLevel: setup.botLevel, slots: plan.slots, map: mapFor(setup), players }));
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
        this.bots.push(botFor(this.state, f));
      }
    }
    for (const r of roster) {
      if (this.figureOf(r.id) >= 0) continue;
      // Gemeinsam gegen Bots nur im eigenen Team; ist dort alles besetzt, schaut die Person zu.
      const open = this.state.figures.filter((f) => !f.by && f.state !== 'out' && (this.state.allies === 0 || f.squad < this.state.allies));
      // In der Arena kommt das Team mit weniger Menschen zuerst dran.
      const crew = (squad: number): number => this.state.figures.filter((f) => f.squad === squad && f.by).length;
      const free = isKessel(this.state.mode) ? open.sort((a, b) => crew(a.squad) - crew(b.squad) || a.id - b.id)[0] : open[0];
      if (!free) continue;
      free.by = r.id;
      this.bots = this.bots.filter((b) => b.id !== free.id);
    }
  }

  /** `n` ist die laufende Nummer der Eingabe; sie kommt im Rahmen zurück (`ackOf`). */
  input(memberId: string, held: unknown, oneShot?: unknown, n = -1): void {
    const id = this.figureOf(memberId);
    if (id < 0) return;
    this.held.set(id, { input: sanitizeHeld(held), tick: this.state.tick, n });
    if (oneShot === undefined) return;
    const next = sanitizeOneShot(oneShot);
    if (Object.keys(next).length) this.queued.set(id, { ...this.queued.get(id), ...next });
  }

  /** Letzte nummerierte Eingabe des Mitglieds und die Schritte seitdem. */
  ackOf(memberId: string): Ack | undefined {
    const h = this.held.get(this.figureOf(memberId));
    return h && h.n >= 0 ? [h.n, this.state.tick - h.tick] : undefined;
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
    const all = this.state.figures.map((f) => botFor(this.state, f));
    for (let i = 0; i < seconds * T.TICK_HZ && this.state.phase !== 'over'; i += 1) stepRound(this.state, botInputs(this.state, all));
  }

  frameFor(memberId: string): { me: number; view: SquadView } {
    const me = this.figureOf(memberId);
    const squad = me >= 0 ? this.state.figures[me]!.squad : 0;
    if (this.seen.tick !== this.state.tick) this.seen = { tick: this.state.tick, views: new Map() };
    let view = this.seen.views.get(squad);
    if (!view) this.seen.views.set(squad, (view = viewFor(this.state, squad)));
    return { me, view };
  }

  /** Wie dringend braucht dieses Mitglied einen neuen Rahmen (für den knappen Weg über den Raum-Server)? */
  urgency(memberId: string): number {
    const me = this.state.figures[this.figureOf(memberId)];
    if (!me || me.state === 'out' || this.state.phase === 'over' || this.state.phase === 'lobby') return 0.25;
    if (me.state !== 'up') return 1;
    return this.state.figures.some((f) => !allied(this.state, f.squad, me.squad) && f.state === 'up' && (f.x - me.x) ** 2 + (f.z - me.z) ** 2 < CLOSE ** 2) ? 4 : 1.5;
  }

  /**
   * Stand für die nächste Raumleitung in Teilen: Figuren, Sturm und Zufall ganz, Funde nur als Unterschied zur Auslage
   * aus dem Startwert. Fliegende Bälle, Wolken und Zeichen gehen dabei verloren.
   */
  save(): string[] {
    const s = this.state;
    const present = new Set(s.items.map((i) => i.id));
    const data = {
      seed: s.seed, map: s.map.id, squadSize: s.squadSize, mode: s.mode, allies: s.allies, freeze: s.freeze, botLevel: s.botLevel, slots: s.figures.length,
      tick: s.tick, phase: s.phase, phaseT: s.phaseT, rng: s.rng, nextId: s.nextId, winner: s.winner,
      ship: s.ship, storm: s.storm, drops: s.drops, walls: s.walls, sleds: s.sleds, squads: s.squads, stats: s.stats,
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
      const options: RoundOptions = { map, seed: String(data.seed), squadSize: data.squadSize as SquadSize, botLevel: data.botLevel as BotLevelId, slots: Number(data.slots), players: data.figures.map((f) => f.by), mode: T.isMode(data.mode) ? data.mode : 'klassisch' };
      const s = createRound(options);
      if (Number.isInteger(data.allies)) s.allies = data.allies as number;
      const initial = new Set(s.items.map((i) => i.id));
      const gone = new Set(data.removed);
      for (const key of ['tick', 'phase', 'phaseT', 'rng', 'nextId', 'winner', 'ship', 'storm', 'drops', 'walls', 'squads', 'stats', 'figures', 'freeze'] as const) {
        (s as unknown as Record<string, unknown>)[key] = data[key];
      }
      if (Array.isArray(data.sleds)) s.sleds = data.sleds as Sled[];
      s.items = [...s.items.filter((i) => !gone.has(i.id)), ...data.added];
      if (!soundState(s, Number(data.slots))) return null;
      return new RoundHost(s, initial);
    } catch {
      return null;
    }
  }
}
