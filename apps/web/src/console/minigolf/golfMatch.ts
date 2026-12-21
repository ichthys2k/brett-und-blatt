import { GOLF_MAX_STROKES, type GolfLevel } from './golfCourse';

/*
 * Minigolf zu mehreren, reihum (B1b, #2112): reine Logik ohne React, Netz und three.js.
 *
 * Der Stand ist eine Funktion des Ereignisprotokolls (`GolfEvent`): `start`, je Zug `shot` (Beginn, damit alle zuschauen
 * können) und `rest` (Ergebnis des Schlagenden, ab da zählt es), `next` für die nächste Bahn. Jeder Client rechnet aus
 * demselben Protokoll denselben Stand; wer später dazukommt, fragt mit `sync` nach und bekommt das Protokoll.
 * Das Ergebnis eines Schlags liefert der Schlagende selbst (`rest`), weil Fließkomma-Funktionen in verschiedenen
 * Browsern in der letzten Stelle abweichen können; die eigene Rechnung der anderen dient nur der Anzeige.
 *
 * Leitplanken (docs/jugendschutz.md): keine Rangliste. Gezählt werden Schläge je Person (alphabetisch gezeigt) und die
 * Summe aller zusammen; nur Namen aus dem Raum, kein Freitext.
 */

export type GolfEvent =
  | { e: 'start' }
  | { e: 'shot'; t: number; by: string; hole: number; angle: number; power: number; clock: number }
  | { e: 'rest'; t: number; by: string; hole: number; x: number; z: number; strokes: number; sunk: boolean; clock: number }
  | { e: 'next'; hole: number }
  | { e: 'sync' }
  | { e: 'log'; log: GolfEvent[] };

/** Ereignisse, die im Protokoll stehen (alles außer Anfrage und Antwort). */
export type GolfLogEvent = Exclude<GolfEvent, { e: 'sync' } | { e: 'log' }>;

export const GOLF_WIRE = 'golf';
/** Mehr Schläge als Bahnen × Spieler × Höchstschläge gibt es nicht; schützt vor übergroßen Antworten. */
export const GOLF_MAX_LOG = 2000;
export const GOLF_MAX_PLAYERS = 8;

function num(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}
function str(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= 64;
}
function nat(v: unknown, max = 100000): v is number {
  return num(v) && Number.isInteger(v) && v >= 0 && v <= max;
}

/** Prüft ein Ereignis aus dem Netz (Form und Wertebereiche); Unsinn fällt weg. */
export function isGolfEvent(v: unknown, depth = 0): v is GolfEvent {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  switch (o.e) {
    case 'start':
    case 'sync':
      return true;
    case 'shot':
      return nat(o.t) && str(o.by) && nat(o.hole, 64) && num(o.angle) && Math.abs(o.angle) <= 1000 && num(o.power) && o.power >= 0 && o.power <= 1 && nat(o.clock, 1e7);
    case 'rest':
      return (
        nat(o.t) &&
        str(o.by) &&
        nat(o.hole, 64) &&
        num(o.x) &&
        num(o.z) &&
        Math.abs(o.x) < 1000 &&
        Math.abs(o.z) < 1000 &&
        nat(o.strokes, GOLF_MAX_STROKES) &&
        typeof o.sunk === 'boolean' &&
        nat(o.clock, 1e7)
      );
    case 'next':
      return nat(o.hole, 64);
    case 'log':
      return depth === 0 && Array.isArray(o.log) && o.log.length <= GOLF_MAX_LOG && o.log.every((x) => isGolfEvent(x, 1));
    default:
      return false;
  }
}

export function encodeGolfEvent(event: GolfEvent): string {
  return JSON.stringify({ k: GOLF_WIRE, ...event });
}

export function decodeGolfEvent(payload: string): GolfEvent | null {
  if (payload.length > 200_000) return null;
  try {
    const raw = JSON.parse(payload) as Record<string, unknown>;
    if (!raw || raw.k !== GOLF_WIRE) return null;
    const { k: _k, ...rest } = raw;
    return isGolfEvent(rest) ? rest : null;
  } catch {
    return null;
  }
}

function keyOf(e: GolfLogEvent): string {
  switch (e.e) {
    case 'start':
      return 'start';
    case 'shot':
      return `s${e.t}`;
    case 'rest':
      return `r${e.t}`;
    case 'next':
      return `n${e.hole}`;
  }
}

/** Fügt ein Ereignis ins Protokoll ein; was schon da ist, gewinnt (erste Meldung zählt). Gibt zurück, ob sich etwas änderte. */
export function addGolfEvent(log: GolfLogEvent[], event: GolfEvent): boolean {
  if (event.e === 'sync') return false;
  if (event.e === 'log') {
    let changed = false;
    for (const e of event.log) if (e.e !== 'sync' && e.e !== 'log' && addGolfEvent(log, e)) changed = true;
    return changed;
  }
  const key = keyOf(event);
  if (log.some((e) => keyOf(e) === key)) return false;
  if (log.length >= GOLF_MAX_LOG) return false;
  log.push(event);
  return true;
}

export interface GolfPlayerState {
  id: string;
  strokes: number;
  x: number;
  z: number;
  clock: number;
  done: boolean;
}

export interface GolfPendingShot {
  t: number;
  by: string;
  angle: number;
  power: number;
  clock: number;
}

export interface GolfMatchState {
  started: boolean;
  /** Aktuelle Bahn (0-basiert); gleich der Zahl der Bahnen, wenn alles gespielt ist. */
  hole: number;
  finished: boolean;
  /** Stand je Mitglied auf der aktuellen Bahn, in Beitrittsreihenfolge. */
  players: GolfPlayerState[];
  /** Schläge je Mitglied auf den abgeschlossenen Bahnen. */
  scores: Record<string, number[]>;
  /** Nummer des nächsten (bzw. laufenden) Zugs. */
  turnT: number;
  /** Schlag ohne Ergebnis: läuft gerade. */
  pending: GolfPendingShot | null;
  /** Wer dran ist (oder gerade schlägt); `null`, wenn die Bahn fertig ist oder niemand da ist. */
  turn: string | null;
  /** Alle Anwesenden sind auf dieser Bahn im Loch (oder am Schlaglimit). */
  holeDone: boolean;
}

function freshPlayers(levels: readonly GolfLevel[], hole: number, ids: readonly string[]): GolfPlayerState[] {
  const level = levels[hole];
  return ids.map((id) => ({ id, strokes: 0, x: level?.tee.x ?? 0, z: level?.tee.z ?? 0, clock: 0, done: false }));
}

/**
 * Stand aus dem Protokoll. `memberIds` sind alle Mitglieder in Beitrittsreihenfolge, `present` die gerade verbundenen:
 * Wer fehlt, wird übersprungen und hält die Bahn nicht auf. Auf Bahn `h` beginnt Mitglied `h mod n`, damit nicht immer
 * dieselbe Person den Abschlag macht.
 */
export function deriveGolfMatch(levels: readonly GolfLevel[], log: readonly GolfLogEvent[], memberIds: readonly string[], present: ReadonlySet<string>): GolfMatchState {
  const shots = new Map<number, Extract<GolfLogEvent, { e: 'shot' }>>();
  const rests = new Map<number, Extract<GolfLogEvent, { e: 'rest' }>>();
  const nexts = new Set<number>();
  let started = false;
  for (const e of log) {
    if (e.e === 'start') started = true;
    else if (e.e === 'shot') shots.set(e.t, e);
    else if (e.e === 'rest') rests.set(e.t, e);
    else nexts.add(e.hole);
  }
  const ids = [...memberIds];
  const idSet = new Set(ids);
  let hole = 0;
  let players = freshPlayers(levels, 0, ids);
  const scores: Record<string, number[]> = Object.fromEntries(ids.map((id) => [id, []]));
  let lastBy: string | null = null;
  let pending: GolfPendingShot | null = null;
  let t = 0;

  const advance = (once = false) => {
    while (started && hole < levels.length && nexts.has(hole)) {
      for (const p of players) scores[p.id]!.push(Math.min(p.strokes, GOLF_MAX_STROKES));
      hole += 1;
      players = freshPlayers(levels, hole, ids);
      lastBy = null;
      if (once) return;
    }
  };

  if (started) {
    for (;; t++) {
      let shot = shots.get(t);
      // Erst wenn schon ein Schlag der nächsten Bahn vorliegt, gilt „nächste Bahn“ der alten als vollzogen.
      while (shot && shot.hole > hole && nexts.has(hole)) {
        advance(true);
        shot = shots.get(t);
      }
      if (!shot || shot.hole !== hole || !idSet.has(shot.by)) break;
      const rest = rests.get(t);
      if (!rest || rest.by !== shot.by || rest.hole !== hole) {
        pending = { t, by: shot.by, angle: shot.angle, power: shot.power, clock: shot.clock };
        break;
      }
      const p = players.find((x) => x.id === rest.by);
      if (p) {
        p.strokes = rest.strokes;
        p.x = rest.x;
        p.z = rest.z;
        p.clock = rest.clock;
        p.done = rest.sunk || rest.strokes >= GOLF_MAX_STROKES;
      }
      lastBy = rest.by;
    }
    if (!pending) advance();
  }

  const finished = started && hole >= levels.length;
  const waiting = players.filter((p) => !p.done && present.has(p.id));
  let turn: string | null = null;
  if (started && !finished) {
    if (pending) turn = pending.by;
    else if (waiting.length > 0) {
      const order = ids;
      const from = lastBy !== null ? order.indexOf(lastBy) + 1 : hole % Math.max(1, order.length);
      for (let i = 0; i < order.length && turn === null; i++) {
        const id = order[(from + i) % order.length]!;
        if (waiting.some((p) => p.id === id)) turn = id;
      }
    }
  }
  const holeDone = started && !finished && !pending && waiting.length === 0;
  return { started, hole, finished, players, scores, turnT: t, pending, turn, holeDone };
}

/** Schläge insgesamt (alle zusammen) auf den abgeschlossenen Bahnen plus der laufenden. */
export function golfTeamTotal(state: GolfMatchState, includeCurrent = false): number {
  let sum = 0;
  for (const list of Object.values(state.scores)) for (const n of list) sum += n;
  if (includeCurrent) for (const p of state.players) sum += Math.min(p.strokes, GOLF_MAX_STROKES);
  return sum;
}

/** Zusammen-Par: Summe der Par-Werte der gespielten Bahnen mal Spielerzahl, für den Vergleich „Gemeinsam unter Par“. */
export function golfTeamPar(levels: readonly GolfLevel[], holes: number, players: number): number {
  return levels.slice(0, holes).reduce((n, l) => n + l.par, 0) * players;
}

/** Farben der Bälle in Beitrittsreihenfolge (Kenney-Ballmodelle rot und blau, dazu getönte Kopien in der Bühne). */
export const GOLF_BALL_COLORS = ['#e0463a', '#3a7be0', '#3fae4a', '#e0b13a', '#9a4ae0', '#e07a3a', '#3ac7c7', '#d94a9a'] as const;
