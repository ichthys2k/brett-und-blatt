/**
 * Rundenlogik von Figurenzauber: rein, ohne Netz und Physik. Der Zustand ist JSON und bleibt auf dem Server – nach
 * außen geht nur `viewFor` (je Mitglied) und `FzEffect`.
 */
import { Rng, type RngState } from '@brett-und-blatt/engine';
import { distance, groundBelow, sightClear } from './geometry';
import type { FzBox, FzDoor, FzMap } from './map';
import type { FzAction, FzCue, FzEffect, FzPhase, FzPlayerState, FzPublicPlayer, FzReason, FzReject, FzRole, FzView, FzWinner, Vec3 } from './types';

export const FZ_MIN_PLAYERS = 4;
export const FZ_TEST_MIN_PLAYERS = 2;
export const FZ_MAX_PLAYERS = 32;
/** Ab so vielen Mitspielenden je zwei Verwandler und Wächter. */
export const FZ_TWO_FROM = 13;
export const FZ_HEAD_MS = 15_000;
export const FZ_PLAY_MS = 180_000;
export const FZ_END_MS = 20_000;
export const FZ_GUESS_MS = 10_000;
/** Wer so lange nicht verbunden ist, scheidet aus. */
export const FZ_AWAY_MS = 20_000;

export const FZ_TOUCH = { range: 2.2, cooldownMs: 3_000 } as const;
export const FZ_CARD = { range: 18, cooldownMs: 8_000 } as const;
export const FZ_LANTERN = { range: 14, cooldownMs: 25_000 } as const;
/** Reichweite für Siegel und liegende Laternen. */
export const FZ_REACH = 2.2;
/** So kurz nach dem Umlegen lässt sich der Stromschalter nicht zurücklegen. */
export const FZ_POWER_HOLD_MS = 3_000;
export const FZ_SNEAK_COOLDOWN_MS = 15_000;
/** Ein Geräusch je Figur höchstens so oft. */
export const FZ_NOISE_GAP_MS = 3_000;
export const FZ_WITNESS_RANGE = 30;
export const FZ_EYE = 1.5;
/** So weit hört man Zauber und Laterne, auch ohne sie zu sehen. */
export const FZ_HEAR_RANGE = 24;
/** So weit kommen Sätze und Gesten an, und nur bei freier Sicht. */
export const FZ_SAY_RANGE = 16;
/** Auf dieses Raster (m) wird der Ort eines nur gehörten Ereignisses gerundet. */
export const FZ_CUE_GRID = 4;
/** So lange bleibt das Tor offen, nachdem eine Winde losgelassen wurde. */
export const FZ_GATE_HOLD_MS = 8_000;
/** Leben höchstens so viele, rastet jede besetzte Winde ein (kleine Gruppen). */
export const FZ_LATCH_UP_TO = 3;
const BODY = 1;
/** Nachsicht für Laufzeit: Die Posen hinken dem Bild etwas hinterher. */
const SLACK = 0.4;

/**
 * Höchsttempo je Richtung (m/s), etwas über den Werten der Engine (Hecht 10, Sprungfeder 14,5, Fall 28). Guthaben statt
 * Einzelschritt, damit gebündelt ankommende Posen durchgehen, aber kein Sprung über die Karte.
 */
const SPEED = { h: 12, up: 16, down: 30 } as const;
const CREDIT_S = 0.25;

export interface FzPlayer {
  role: FzRole;
  state: FzPlayerState;
  pos: Vec3;
  yaw: number;
  touchAt: number;
  cardAt: number;
  absentSince: number | null;
  /** Zeit der letzten angenommenen Pose (bzw. des Rundenstarts): Grundlage des Bewegungsguthabens. */
  poseAt: number;
  credit: { h: number; up: number; down: number };
  guess: string[] | null;
  /** Folgende Felder fehlen in älteren Ständen. */
  sneakAt?: number;
  /** In welchem Spurbereich die Figur gerade steht, und wann sie zuletzt zu hören war. */
  zone?: string | null;
  noiseAt?: number;
}

export interface FzState {
  rng: RngState;
  running: boolean;
  phase: FzPhase;
  round: number;
  until: number | null;
  players: Record<string, FzPlayer>;
  /** Runden ohne Sonderrolle je Mitglied. */
  drought: Record<string, number>;
  lanterns: { holder: string | null; pos: Vec3 | null; readyAt: number }[];
  seals: string[];
  /** Eingerastete Winden und bis wann das Tor durch die Winden offen ist (0: zu). */
  latched: string[];
  gateUntil: number;
  ending: { winner: FzWinner; reason: FzReason; revealAt: number; revealed: boolean } | null;
  /** Licht aus bzw. Aufzug an (fehlt in älteren Ständen). */
  dark?: { from: number; until: number } | null;
  powerAt?: number;
  /** Zeitschalter: Tür-Kennung → bis wann offen. */
  doorUntil?: Record<string, number>;
}

export function createState(seed: string): FzState {
  return { rng: Rng.fromSeed(seed, 'figurenzauber').state, running: false, phase: 'waiting', round: 0, until: null, players: {}, drought: {}, lanterns: [], seals: [], latched: [], gateUntil: 0, ending: null };
}

const own = <T>(record: Record<string, T>, key: string): T | undefined => (Object.hasOwn(record, key) ? record[key] : undefined);
export const playerOf = (state: FzState, id: string): FzPlayer | undefined => own(state.players, id);

/** Läuft eine Runde, in der Wissen noch geheim ist (Vorsprung, Runde, Ratefenster)? */
export const secretRunning = (state: FzState): boolean => state.phase === 'head' || state.phase === 'play' || (state.phase === 'end' && !state.ending?.revealed);

/** Darf dieses Mitglied sich gerade nicht äußern? Alle außer den Lebenden der laufenden Runde. */
export const silenced = (state: FzState, id: string): boolean => secretRunning(state) && playerOf(state, id)?.state !== 'alive';

const living = (state: FzState): boolean => state.phase === 'head' || state.phase === 'play';

const platesOf = (door: FzDoor) => [door.plate, door.back].filter((p) => p !== undefined);

/** Steht eine lebende Figur auf einer Platte der Tür? */
const onPlate = (state: FzState, door: FzDoor): boolean =>
  platesOf(door).some((plate) => Object.values(state.players).some((p) => p.state === 'alive' && distance(p.pos, plate.pos) <= plate.radius));

export function openDoors(state: FzState, map: FzMap, now: number): string[] {
  return (map.doors ?? [])
    .filter((door) => {
      if (door.timer && now % (door.timer.openMs + door.timer.closedMs) < door.timer.openMs) return true;
      return onPlate(state, door) || now < (state.doorUntil?.[door.id] ?? 0);
    })
    .map((d) => d.id);
}

/** Zeitschalter nachziehen: Solange jemand auf der Platte steht, läuft die Frist neu. */
function updatePlates(state: FzState, map: FzMap, now: number): void {
  for (const door of map.doors ?? []) if (door.holdMs && onPlate(state, door)) (state.doorUntil ??= {})[door.id] = now + door.holdMs;
}

/** Liegt der Strom gerade beim Aufzug? */
export const darkNow = (state: FzState, now: number): boolean => !!state.dark && now < state.dark.until;

/** Fährt der Aufzug gerade nach oben (bzw. steht er oben)? Rechnen Server und Clients gleich. */
export const liftUp = (periodMs: number, dark: { from: number; until: number } | null | undefined, now: number): boolean =>
  !!dark && now >= dark.from && now < dark.until && (now - dark.from) % periodMs < periodMs / 2;

const allSealed = (state: FzState, map: FzMap): boolean => state.phase !== 'waiting' && map.seals.every((s) => state.seals.includes(s.id));

export const gateOpen = (state: FzState, map: FzMap, now: number): boolean => allSealed(state, map) && (!map.winches?.length || now < state.gateUntil);

/** Zählt nur die Lebenden – das ist öffentlich und verrät keine Rolle. */
const latches = (state: FzState): boolean => Object.values(state.players).filter((p) => p.state === 'alive').length <= FZ_LATCH_UP_TO;

/** Jede lebende Figur zählt, auch ein Verwandler: Eine Platte, die nicht reagiert, würde die Rolle verraten. */
function manned(state: FzState, spot: { pos: Vec3; radius: number }): boolean {
  return Object.values(state.players).some(
    (p) => p.state === 'alive' && Math.hypot(p.pos[0] - spot.pos[0], p.pos[2] - spot.pos[2]) <= spot.radius && Math.abs(p.pos[1] - spot.pos[1]) <= 1,
  );
}

const winchHeld = (state: FzState, winch: { id: string; pos: Vec3; radius: number }): boolean => state.latched.includes(winch.id) || manned(state, winch);

/** Nach jeder Änderung an Figuren oder Siegeln: Winden einrasten und das Tor offen halten. */
function updateWinches(state: FzState, map: FzMap, now: number): void {
  const winches = map.winches ?? [];
  if (state.phase !== 'play' || !winches.length || !allSealed(state, map)) return;
  if (latches(state)) for (const w of winches) if (!state.latched.includes(w.id) && manned(state, w)) state.latched.push(w.id);
  if (winches.every((w) => winchHeld(state, w))) state.gateUntil = now + FZ_GATE_HOLD_MS;
}

/** Alles Bewegliche der Karte als Kennung: Ändert sie sich, brauchen alle eine neue Sicht. */
const mechanics = (state: FzState, map: FzMap, now: number): string =>
  [openDoors(state, map, now), gateOpen(state, map, now), allSealed(state, map) ? (map.winches ?? []).map((w) => winchHeld(state, w)) : []].join('|');

/** Alles, was gerade die Sicht versperrt. */
function walls(state: FzState, map: FzMap, now: number): FzBox[] {
  const open = openDoors(state, map, now);
  return [...map.solids, ...(map.doors ?? []).filter((d) => !open.includes(d.id)).map((d) => d.box), ...(gateOpen(state, map, now) ? [] : [map.exit.gate])];
}

const eye = (p: Vec3): Vec3 => [p[0], p[1] + FZ_EYE, p[2]];
const body = (p: Vec3): Vec3 => [p[0], p[1] + BODY, p[2]];

/** Freie Sicht vom Auge zum Körper oder Kopf des Ziels. */
export const sees = (from: Vec3, to: Vec3, boxes: readonly FzBox[]): boolean => sightClear(eye(from), body(to), boxes) || sightClear(eye(from), eye(to), boxes);

/** Zieht `count` Kennungen, gewichtet nach Wartezeit auf eine Sonderrolle. */
function draw(state: FzState, rng: Rng, pool: string[], count: number): string[] {
  const out: string[] = [];
  while (out.length < count && pool.length > 0) {
    const weights = pool.map((id) => (1 + (own(state.drought, id) ?? 0)) ** 2);
    let r = rng.next() * weights.reduce((a, b) => a + b, 0);
    let i = 0;
    while (i < pool.length - 1 && r >= weights[i]!) r -= weights[i++]!;
    out.push(...pool.splice(i, 1));
  }
  return out;
}

function startRound(state: FzState, map: FzMap, present: readonly string[], now: number): void {
  const ids = present.slice(0, FZ_MAX_PLAYERS);
  const special = ids.length >= FZ_TWO_FROM ? 2 : 1;
  const rng = new Rng(state.rng);
  const pool = [...ids];
  const changers = draw(state, rng, pool, special);
  const keepers = draw(state, rng, pool, special);
  const spawns = rng.shuffle(map.spawns);
  state.players = {};
  ids.forEach((id, i) => {
    const role: FzRole = changers.includes(id) ? 'verwandler' : keepers.includes(id) ? 'waechter' : 'gast';
    state.drought[id] = role === 'gast' ? (own(state.drought, id) ?? 0) + 1 : 0;
    state.players[id] = { role, state: 'alive', pos: [...spawns[i % spawns.length]!], yaw: 0, touchAt: 0, cardAt: 0, absentSince: null, poseAt: now, credit: { h: 1, up: 1, down: 1 }, guess: null };
  });
  state.lanterns = keepers.map((id) => ({ holder: id, pos: null, readyAt: 0 }));
  state.seals = [];
  state.latched = [];
  state.gateUntil = 0;
  state.ending = null;
  resetPower(state);
  state.rng = rng.state;
  state.round += 1;
  state.phase = 'head';
  state.until = now + FZ_HEAD_MS;
}

function resetPower(state: FzState): void {
  state.dark = null;
  state.powerAt = 0;
  state.doorUntil = {};
}

function toWaiting(state: FzState): void {
  state.phase = 'waiting';
  state.until = null;
  state.players = {};
  state.lanterns = [];
  state.seals = [];
  state.latched = [];
  state.gateUntil = 0;
  state.ending = null;
  resetPower(state);
}

const guessers = (state: FzState): FzPlayer[] => Object.values(state.players).filter((p) => p.state === 'figure' && p.role !== 'verwandler' && p.absentSince === null);

function finish(state: FzState, winner: FzWinner, reason: FzReason, now: number): void {
  const wait = guessers(state).length > 0;
  state.phase = 'end';
  state.until = now + FZ_END_MS;
  state.ending = { winner, reason, revealAt: wait ? now + FZ_GUESS_MS : now, revealed: !wait };
}

/** Steht das Ergebnis fest? */
function checkEnd(state: FzState, now: number): void {
  if (!living(state)) return;
  const alive = Object.values(state.players).filter((p) => p.state === 'alive');
  if (!alive.some((p) => p.role === 'verwandler')) finish(state, 'gaeste', 'unmasked', now);
  else if (!alive.some((p) => p.role !== 'verwandler')) finish(state, 'zauber', 'transformed', now);
}

/** Legt die Laterne ab, die `id` trägt. */
function dropLantern(state: FzState, map: FzMap, id: string): void {
  for (const l of state.lanterns) if (l.holder === id) Object.assign(l, { holder: null, pos: groundBelow(map, state.players[id]!.pos) });
}

function knockOut(state: FzState, map: FzMap, id: string, to: 'figure' | 'unmasked' | 'gone'): void {
  const p = state.players[id]!;
  dropLantern(state, map, id);
  p.state = to;
  p.pos = groundBelow(map, p.pos);
}

/** Jemand hat das Spiel verlassen. */
export function removePlayer(state: FzState, map: FzMap, id: string, now: number): void {
  const p = playerOf(state, id);
  if (p && p.state === 'alive') {
    knockOut(state, map, id, 'gone');
    checkEnd(state, now);
  }
  delete state.drought[id];
}

/** Zeitliches und Abwesenheit. `present`: wer mitspielt und verbunden ist. true, wenn sich etwas geändert hat. */
export function tick(state: FzState, map: FzMap, present: readonly string[], now: number, minPlayers = FZ_MIN_PLAYERS): boolean {
  let changed = false;
  for (const [id, p] of Object.entries(state.players)) {
    if (present.includes(id)) p.absentSince = null;
    else {
      p.absentSince ??= now;
      if (living(state) && p.state === 'alive' && now - p.absentSince >= FZ_AWAY_MS) {
        knockOut(state, map, id, 'gone');
        changed = true;
      }
    }
  }
  if (changed) checkEnd(state, now);
  if (state.phase === 'play') {
    const expired = state.gateUntil > 0 && now >= state.gateUntil;
    if (expired) state.gateUntil = 0;
    const was = state.gateUntil > 0;
    updateWinches(state, map, now);
    if (expired || was !== state.gateUntil > 0) changed = true;
  }
  if (state.dark && now >= state.dark.until) {
    state.dark = null;
    changed = true;
  }
  for (const [door, until] of Object.entries(state.doorUntil ?? {})) {
    if (now < until) continue;
    delete state.doorUntil![door];
    changed = true;
  }
  if (state.phase === 'head' && now >= state.until!) {
    state.phase = 'play';
    state.until = state.until! + (map.playMs ?? FZ_PLAY_MS);
    changed = true;
  }
  if (state.phase === 'play' && now >= state.until!) {
    finish(state, 'gaeste', 'time', now);
    changed = true;
  }
  const ending = state.ending;
  if (state.phase === 'end' && ending && !ending.revealed && (now >= ending.revealAt || guessers(state).every((p) => p.guess))) {
    ending.revealed = true;
    ending.revealAt = Math.min(ending.revealAt, now);
    changed = true;
  }
  if (state.phase === 'end' && now >= state.until!) {
    toWaiting(state);
    changed = true;
  }
  if (state.phase === 'waiting' && state.running && present.length >= minPlayers) {
    startRound(state, map, present, now);
    changed = true;
  }
  return changed;
}

/** Wann `tick` das nächste Mal etwas ändern kann. */
export function nextDeadline(state: FzState): number | null {
  if (state.phase === 'waiting') return null;
  const times = [state.until!];
  if (state.phase === 'play' && state.gateUntil > 0) times.push(state.gateUntil);
  if (state.dark) times.push(state.dark.until);
  times.push(...Object.values(state.doorUntil ?? {}));
  if (state.ending && !state.ending.revealed) times.push(state.ending.revealAt);
  if (living(state)) for (const p of Object.values(state.players)) if (p.state === 'alive' && p.absentSince !== null) times.push(p.absentSince + FZ_AWAY_MS);
  return Math.min(...times);
}

export function setRunning(state: FzState, running: boolean): void {
  state.running = running;
  if (!running) toWaiting(state);
}

export interface PoseOutcome {
  /** An die anderen weitergeben? */
  relay: boolean;
  /** Abgelehnt: Hier steht die Figur laut Server. */
  correct?: Vec3;
  /** Türen haben sich dadurch geändert. */
  doors?: boolean;
  /** Spur: Das hören die anderen in der Nähe. */
  noise?: FzSound;
}

/** Etwas Hörbares und wer es hört. */
export interface FzSound {
  cue: FzCue;
  hearers: string[];
}

const inBox = (p: Vec3, b: FzBox): boolean => Math.abs(p[0] - b.x) <= b.w / 2 && Math.abs(p[2] - b.z) <= b.d / 2 && p[1] >= b.y && p[1] <= b.y + b.h;

/** Beim Betreten eines Spurbereichs ist man zu hören (auch man selbst hört es). */
function trace(state: FzState, map: FzMap, p: FzPlayer, now: number): FzSound | null {
  if (state.phase !== 'play') return null;
  const zone = map.traces?.find((t) => inBox(p.pos, t.box)) ?? null;
  const entered = zone !== null && p.zone !== zone.id;
  p.zone = zone?.id ?? null;
  if (!entered || now - (p.noiseAt ?? -Infinity) < FZ_NOISE_GAP_MS) return null;
  p.noiseAt = now;
  return noiseAt(state, p.pos, zone.noise);
}

const noiseAt = (state: FzState, from: Vec3, noise: NonNullable<FzCue['noise']>): FzSound => ({ cue: { kind: 'noise', noise, at: coarse(from) }, hearers: hearers(state, from, []) });

export function applyPose(state: FzState, map: FzMap, id: string, round: number, pos: Vec3, yaw: number, now: number): PoseOutcome {
  const { min, max } = map.bounds;
  const inside = pos.every((v, i) => v >= min[i]! - 0.5 && v <= max[i]! + 0.5);
  if (state.phase === 'waiting') return { relay: inside };
  const p = playerOf(state, id);
  // Zuschauer, Verwandelte und Posen aus einer früheren Runde zählen nicht und sind für niemanden sichtbar.
  if (!p || p.state !== 'alive' || round !== state.round) return { relay: false };
  if (!inside) return { relay: false, correct: p.pos };
  const dy = pos[1] - p.pos[1];
  const need = { h: Math.hypot(pos[0] - p.pos[0], pos[2] - p.pos[2]), up: Math.max(0, dy), down: Math.max(0, -dy) };
  const dt = Math.max(0, now - p.poseAt) / 1000;
  const have = { h: 0, up: 0, down: 0 };
  for (const k of ['h', 'up', 'down'] as const) have[k] = Math.min(SPEED[k] * CREDIT_S + 1, p.credit[k] + dt * SPEED[k]);
  if (need.h > have.h || need.up > have.up || need.down > have.down) return { relay: false, correct: p.pos };
  const before = mechanics(state, map, now);
  p.credit = { h: have.h - need.h, up: have.up - need.up, down: have.down - need.down };
  p.poseAt = now;
  p.pos = [...pos];
  p.yaw = yaw;
  updatePlates(state, map, now);
  updateWinches(state, map, now);
  const noise = trace(state, map, p, now);
  return { relay: true, doors: before !== mechanics(state, map, now), ...(noise ? { noise } : {}) };
}

export interface ActOutcome {
  why?: FzReject;
  effect?: FzEffect;
  /** Wer die Wirkung sieht. */
  witnesses?: string[];
  /** Was die anderen in Hörweite davon mitbekommen. */
  cue?: FzCue;
  hearers?: string[];
  /** Weitere Geräusche (Geheimweg: an beiden Enden). */
  sounds?: FzSound[];
  /** Hierhin ist die Figur versetzt worden. */
  moved?: Vec3;
}

/** Lebende in Hörweite, die die Wirkung nicht ohnehin sehen. */
function hearers(state: FzState, from: Vec3, seen: readonly string[]): string[] {
  return Object.entries(state.players)
    .filter(([id, p]) => p.state === 'alive' && !seen.includes(id) && distance(p.pos, from) <= FZ_HEAR_RANGE)
    .map(([id]) => id);
}

const coarse = (p: Vec3): Vec3 => p.map((v) => Math.round(v / FZ_CUE_GRID) * FZ_CUE_GRID + 0) as Vec3;

const fail = (why: FzReject): ActOutcome => ({ why });

function witnesses(state: FzState, from: Vec3, boxes: readonly FzBox[], actor: string): string[] {
  return Object.entries(state.players)
    .filter(([id, p]) => p.state === 'alive' && (id === actor || (distance(p.pos, from) <= FZ_WITNESS_RANGE && sees(p.pos, from, boxes))))
    .map(([id]) => id);
}

/**
 * Wer einen Satz oder eine Geste von `from` wahrnimmt (samt `from`); null, wenn `from` sich gerade nicht äußern darf.
 * In der Runde sprechen und hören nur Lebende, mit ihren Lagen aus dem Stand. Beim Warten gibt es dort keine: `waiting`
 * sind die zuletzt gemeldeten Lagen. Immer nur in der Nähe und mit freier Sicht; Rollen spielen keine Rolle.
 */
export function sayAudience(state: FzState, map: FzMap, from: string, waiting: ReadonlyMap<string, Vec3>, now: number): string[] | null {
  const spots: ReadonlyMap<string, Vec3> =
    state.phase === 'waiting' ? waiting : new Map(Object.entries(state.players).flatMap(([id, p]) => (p.state === 'alive' ? [[id, p.pos] as const] : [])));
  const at = spots.get(from);
  if (!at) return state.phase === 'waiting' ? [from] : null;
  const boxes = walls(state, map, now);
  return [...spots].filter(([id, pos]) => id === from || (distance(pos, at) <= FZ_SAY_RANGE && sees(pos, at, boxes))).map(([id]) => id);
}

/** Spielzug eines Mitglieds (ohne `enter`, `quit`, `start`, `stop`, `say`, `quiet`, die der Raum regelt). Prüft alles selbst. */
export function act(state: FzState, map: FzMap, id: string, action: FzAction, now: number): ActOutcome {
  const p = playerOf(state, id);
  if (action.act === 'guess') {
    if (state.phase !== 'end' || !state.ending || state.ending.revealed) return fail('phase');
    if (!p || p.state !== 'figure' || p.role === 'verwandler') return fail('role');
    const specials = Object.values(state.players).filter((o) => o.role === 'verwandler').length;
    if (action.targets.length > specials || action.targets.some((t) => t === id || !playerOf(state, t))) return fail('target');
    p.guess = [...new Set(action.targets)];
    return {};
  }
  if (state.phase !== 'play') return fail('phase');
  if (!p || p.state !== 'alive') return fail('dead');
  const boxes = walls(state, map, now);
  if (action.act === 'touch' || action.act === 'card' || action.act === 'lantern') {
    const lantern = state.lanterns.find((l) => l.holder === id);
    if (action.act === 'lantern' ? !lantern : p.role !== 'verwandler') return fail('role');
    const rule = action.act === 'touch' ? FZ_TOUCH : action.act === 'card' ? FZ_CARD : FZ_LANTERN;
    const readyAt = action.act === 'touch' ? p.touchAt : action.act === 'card' ? p.cardAt : lantern!.readyAt;
    if (now < readyAt) return fail('cooldown');
    const target = playerOf(state, action.target);
    if (!target || action.target === id || target.state !== 'alive') return fail('target');
    // Verwandler kennen einander und können sich gegenseitig nicht verzaubern (nur sie selbst erfahren so etwas).
    if (action.act !== 'lantern' && target.role === 'verwandler') return fail('target');
    if (distance(p.pos, target.pos) > rule.range + SLACK) return fail('range');
    if (!sees(p.pos, target.pos, boxes)) return fail('sight');
    const effect: FzEffect = { kind: action.act, from: body(p.pos), to: body(target.pos) };
    const seen = witnesses(state, p.pos, boxes, id);
    // Vor dem Verzaubern bestimmt: Auch die getroffene Person hat den Zauber gehört.
    const heard = hearers(state, p.pos, seen);
    const cue: FzCue = { kind: action.act === 'lantern' ? 'lantern' : 'spell', at: coarse(p.pos) };
    if (action.act === 'touch') p.touchAt = now + rule.cooldownMs;
    else if (action.act === 'card') p.cardAt = now + rule.cooldownMs;
    else lantern!.readyAt = now + rule.cooldownMs;
    if (action.act !== 'lantern') knockOut(state, map, action.target, 'figure');
    else if (target.role === 'verwandler') knockOut(state, map, action.target, 'unmasked');
    else knockOut(state, map, id, 'figure');
    checkEnd(state, now);
    return { effect, witnesses: seen, cue, hearers: heard };
  }
  if (action.act === 'pickup') {
    if (p.role !== 'gast' || state.lanterns.some((l) => l.holder === id)) return fail('role');
    const lantern = state.lanterns.find((l) => l.pos && distance(p.pos, l.pos) <= FZ_REACH + SLACK && sees(p.pos, l.pos, boxes));
    if (!lantern) return fail('range');
    Object.assign(lantern, { holder: id, pos: null });
    return {};
  }
  if (action.act === 'power') {
    const power = map.power;
    if (!power) return fail('forbidden');
    if (distance(p.pos, power.pos) > power.radius + SLACK) return fail('range');
    if (!sees(p.pos, power.pos, boxes)) return fail('sight');
    if (state.dark && darkNow(state, now)) {
      // Zurücklegen: der Konter gegen die Dunkelheit.
      if (now < state.dark.from + FZ_POWER_HOLD_MS) return fail('cooldown');
      state.dark = null;
      state.powerAt = now + power.cooldownMs;
    } else {
      if (now < (state.powerAt ?? 0)) return fail('cooldown');
      state.dark = { from: now, until: now + power.darkMs };
      state.powerAt = state.dark.until + power.cooldownMs;
    }
    return {};
  }
  if (action.act === 'sneak') {
    if (p.role !== 'verwandler') return fail('role');
    const near = (e: Vec3) => distance(p.pos, e) <= FZ_REACH + SLACK && sees(p.pos, e, boxes);
    const secret = map.secrets?.find((s) => near(s.a) || near(s.b));
    if (!secret) return fail('range');
    if (now < (p.sneakAt ?? 0)) return fail('cooldown');
    const [from, to] = near(secret.a) ? [secret.a, secret.b] : [secret.b, secret.a];
    const before = noiseAt(state, from, 'secret');
    p.sneakAt = now + FZ_SNEAK_COOLDOWN_MS;
    p.pos = [...to];
    p.poseAt = now;
    p.zone = null;
    updatePlates(state, map, now);
    updateWinches(state, map, now);
    return { moved: [...to], sounds: [before, noiseAt(state, to, 'secret')] };
  }
  if (p.role === 'verwandler') return fail('role');
  if (action.act === 'seal') {
    const seal = map.seals.find((s) => s.id === action.seal);
    if (!seal || state.seals.includes(seal.id)) return fail('target');
    if (distance(p.pos, seal.pos) > FZ_REACH + SLACK) return fail('range');
    if (!sees(p.pos, seal.pos, boxes)) return fail('sight');
    state.seals.push(seal.id);
    updateWinches(state, map, now);
    return {};
  }
  if (action.act === 'escape') {
    if (!gateOpen(state, map, now)) return fail('closed');
    if (distance(p.pos, map.exit.pos) > map.exit.radius + SLACK) return fail('range');
    if (!sees(p.pos, map.exit.pos, boxes)) return fail('sight');
    finish(state, 'gaeste', 'escaped', now);
    return {};
  }
  return fail('forbidden');
}

/** Die Sicht eines Mitglieds: eigene Rolle, sonst nur Öffentliches. */
export function viewFor(state: FzState, map: FzMap, id: string, present: number, minPlayers: number, now: number): FzView {
  const me = playerOf(state, id);
  const open = state.ending?.revealed === true;
  const revealed: Record<string, FzRole> = {};
  const players: FzPublicPlayer[] = [];
  for (const [key, p] of Object.entries(state.players)) {
    if (open || p.state === 'unmasked') revealed[key] = p.role;
    players.push({ id: key, state: p.state, ...(p.state === 'alive' || p.state === 'figure' ? { pos: p.pos, yaw: p.yaw } : {}) });
  }
  const lantern = state.lanterns.find((l) => l.holder === id);
  return {
    map: map.id,
    phase: state.phase,
    round: state.round,
    until: state.until,
    running: state.running,
    present,
    minPlayers,
    you: {
      id,
      state: me?.state ?? null,
      role: me?.role ?? null,
      pos: me?.pos ?? null,
      ...(me?.role === 'verwandler'
        ? { touchAt: me.touchAt, cardAt: me.cardAt, ...(map.secrets ? { sneakAt: me.sneakAt ?? 0 } : {}), allies: Object.entries(state.players).flatMap(([key, p]) => (key !== id && p.role === 'verwandler' ? [key] : [])) }
        : {}),
      ...(lantern ? { lantern: { readyAt: lantern.readyAt } } : {}),
      ...(me?.guess ? { guess: me.guess } : {}),
    },
    players,
    revealed,
    lanterns: state.lanterns.flatMap((l, i) => (l.pos ? [{ id: i, pos: l.pos }] : [])),
    seals: [...state.seals],
    gateOpen: gateOpen(state, map, now),
    winches: (map.winches ?? []).map((w) => ({ id: w.id, held: allSealed(state, map) && winchHeld(state, w) })),
    winchLatches: state.phase !== 'waiting' && latches(state),
    doors: openDoors(state, map, now),
    ...(map.power ? { powerAt: state.powerAt ?? 0 } : {}),
    ...(state.dark && darkNow(state, now)
      ? { dark: { ...state.dark }, glowing: state.lanterns.flatMap((l) => (l.holder && state.players[l.holder]?.state === 'alive' ? [l.holder] : [])) }
      : {}),
    ...(state.ending
      ? {
          ending: {
            winner: state.ending.winner,
            reason: state.ending.reason,
            revealAt: state.ending.revealAt,
            ...(open
              ? {
                  guesses: Object.entries(state.players).flatMap(([key, p]) =>
                    p.guess ? [{ id: key, targets: p.guess, hits: p.guess.filter((t) => own(state.players, t)?.role === 'verwandler').length }] : [],
                  ),
                }
              : {}),
          },
        }
      : {}),
  };
}

/** Nach dem Aufwachen des Servers: Die gespeicherten Positionen können veraltet sein. */
export function forgetPoseTimes(state: FzState): void {
  // Volles Guthaben für die nächste Pose.
  for (const p of Object.values(state.players)) p.poseAt = 0;
}
