/**
 * Die Regeln der Obstglocke (Halli-Galli-artig, eigene Fassung; Plan `docs/spiele/obstglocke.md`).
 *
 * Reihum deckt die Spielleitung im Takt die oberste Karte jedes Spielers auf seinen offenen Stapel
 * (Systemzug mit `systemDelayMs`, wie die Strömung der Enten-Rallye). Liegen auf den obersten
 * offenen Karten zusammen genau so viele Früchte einer Sorte wie die Zielzahl (Standard 5), darf
 * jeder läuten: Wer zuerst läutet, bekommt alle offenen Karten unter seinen verdeckten Stapel.
 * Wer falsch läutet, zahlt (Karte an jeden, Karte in die Mitte oder Sperre bis zur nächsten Karte).
 *
 * Läuten darf man jederzeit, auch ohne Treffer – deshalb ist `ring` ein Selbstaufruf
 * (`SELF_CALL_MOVE_TYPES` in der Engine) und `currentPlayers` nennt die Plätze nur, solange es
 * wirklich etwas zu läuten gibt. So werden Bots nur bei einem Treffer gefragt; ihre Bedenkpause
 * (`delayMs`) ist ihre Reaktionszeit.
 *
 * Wettlauf und Gnadenfenster: Jeder Zug nennt den Zählerstand `seen` der zuletzt gesehenen Lage.
 * Nach einem Treffer (oder einer neuen Karte) zählt `epoch` hoch. Ein Läuten mit veraltetem Stand
 * ist nicht mehr erlaubt (online „Zu spät – jemand war schneller“, ohne Strafe) – mit einer
 * Ausnahme: Kam seitdem nur eine neue Karte, gilt der Treffer auch, wenn er auf der Lage davor
 * richtig war. Wer im letzten Moment richtig gesehen hat, wird nicht bestraft.
 */
import { Rng, START_TICK_MS, countingIn, startCountdown, type Actor, type GameEvent, type MoveResult, type Options, type Result, type RngState, type SeatId } from '@brett-und-blatt/engine';

// ── Karten ───────────────────────────────────────────────────────────────────

export const FRUITS = [
  { id: 'apple', name: 'Äpfel', one: 'Apfel', emoji: '🍎' },
  { id: 'pear', name: 'Birnen', one: 'Birne', emoji: '🍐' },
  { id: 'grape', name: 'Trauben', one: 'Traube', emoji: '🍇' },
  { id: 'carrot', name: 'Möhren', one: 'Möhre', emoji: '🥕' },
] as const;

/** Anzahl der Früchte auf den 14 Karten je Sorte: 5 × eins, 3 × zwei, 3 × drei, 2 × vier, 1 × fünf. */
export const COUNTS = [1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5] as const;

export const CARDS_PER_FRUIT = COUNTS.length;
export const DECK_SIZE = FRUITS.length * CARDS_PER_FRUIT;

export interface CardFace {
  fruit: number;
  count: number;
}

/** Karte `card` (0 … 55): Sorte und Anzahl. */
export function face(card: number): CardFace {
  return { fruit: Math.floor(card / CARDS_PER_FRUIT), count: COUNTS[card % CARDS_PER_FRUIT]! };
}

export function cardText(card: number): string {
  const { fruit, count } = face(card);
  const f = FRUITS[fruit]!;
  return `${count} ${count === 1 ? f.one : f.name}`;
}

// ── Optionen ─────────────────────────────────────────────────────────────────

export type Rule = 'five' | 'sign' | 'pair';
export type Penalty = 'each' | 'pot' | 'lock';

export const TEMPOS = { relaxed: 2_500, normal: 1_600, fast: 1_000 } as const;
export type Tempo = keyof typeof TEMPOS;

/** Pause nach einem Treffer, damit alle sehen, wer gewonnen hat. */
export const COLLECT_PAUSE_MS = 1_400;
/** Vor der ersten Karte. */
export const START_PAUSE_MS = 1_200;

export const LENGTHS = [0, 100, 200] as const;

/**
 * Notbremse für „bis einer übrig ist“: Läutet niemand mehr, liefe die Partie sonst endlos
 * (die Karten kreisen über den Stillstand). Danach gewinnen die meisten Karten.
 */
export const MAX_FLIPS = 600;

export interface FruitBellOptions {
  rule: Rule;
  penalty: Penalty;
  tempo: Tempo;
  /** Nach so vielen aufgedeckten Karten endet die Partie (0 = bis einer übrig ist). */
  length: number;
}

function parseOptions(options: Options): FruitBellOptions {
  const length = Number(options.length);
  return {
    rule: options.rule === 'sign' || options.rule === 'pair' ? options.rule : 'five',
    penalty: options.penalty === 'pot' || options.penalty === 'lock' ? options.penalty : 'each',
    tempo: options.tempo === 'relaxed' || options.tempo === 'fast' ? options.tempo : 'normal',
    length: (LENGTHS as readonly number[]).includes(length) ? length : 100,
  };
}

/** Mögliche Zielzahlen beim Marktschild – zu zweit kleiner, sonst kämen kaum Treffer. */
export function signRange(seats: number): [number, number] {
  return seats <= 2 ? [3, 6] : [4, 8];
}

// ── Zustand ──────────────────────────────────────────────────────────────────

export interface LastRing {
  seat: SeatId;
  ok: boolean;
  /** Bei einem Treffer: welche Sorte (bei der Paarglocke die Sorte des Paars). */
  fruit: number | null;
  /** Wie viele Karten der Läuter bekommen (Treffer) oder abgegeben hat (Fehlalarm). */
  cards: number;
  /** Zählerstand der Lage nach dem Läuten – die Oberfläche zeigt die Meldung, bis eine neue Karte kommt. */
  epoch: number;
}

export interface FruitBellState {
  phase: 'play' | 'gameEnd';
  options: FruitBellOptions;
  seats: number;
  /** Verdeckte Stapel; die letzte Karte wird als Nächste aufgedeckt. */
  down: number[][];
  /** Offene Stapel; die letzte Karte liegt oben und ist sichtbar. */
  up: number[][];
  /** Wer als Nächstes aufdeckt. */
  turn: SeatId;
  /** Zählerstand der Lage – zählt bei jeder neuen Karte und jedem Treffer hoch. */
  epoch: number;
  /** Was die Lage zuletzt verändert hat (für das Gnadenfenster). */
  lastChange: 'start' | 'flip' | 'collect';
  /** Gab es auf der Lage vor der letzten Karte einen Treffer? */
  prevHit: boolean;
  /** Aufgedeckte Karten insgesamt (Spieldauer). */
  flips: number;
  /** Aktuelle Zielzahl (Marktschild). */
  target: number;
  /** Strafkarten in der Mitte (Strafe „Karte in die Mitte“). */
  pot: number[];
  /** Gesperrt bis zur nächsten Karte (Strafe „Sperre“). */
  locked: boolean[];
  /** In welcher Reihenfolge Plätze ausgeschieden sind. */
  outOrder: SeatId[];
  hits: number[];
  mistakes: number[];
  last: LastRing | null;
  rng: RngState;
  /** Startzähler (#2313); fehlt in älteren Spielständen. */
  countdown?: number;
}

export type FruitBellMove =
  /** Die Glocke läuten; `seen` ist der Zählerstand der Lage, die man gesehen hat. */
  | { type: 'ring'; seen: number }
  /** Systemzug: die nächste Karte aufdecken. */
  | { type: 'flip' }
  /** Systemzug: der Startzähler. */
  | { type: 'count' };

export function setup(seats: number, options: Options, seed: string): FruitBellState {
  const opts = parseOptions(options);
  const rng = Rng.fromSeed(seed, 'fruit-bell');
  const deck = rng.shuffle(Array.from({ length: DECK_SIZE }, (_, i) => i));
  const down: number[][] = Array.from({ length: seats }, () => []);
  deck.forEach((card, i) => down[i % seats]!.push(card));
  const target = opts.rule === 'sign' ? drawTarget(rng, seats) : 5;
  return {
    phase: 'play',
    options: opts,
    seats,
    down,
    up: down.map(() => []),
    turn: 0,
    epoch: 0,
    lastChange: 'start',
    prevHit: false,
    flips: 0,
    target,
    pot: [],
    locked: down.map(() => false),
    outOrder: [],
    hits: down.map(() => 0),
    mistakes: down.map(() => 0),
    last: null,
    rng: rng.state,
    ...startCountdown(options),
  };
}

function drawTarget(rng: Rng, seats: number): number {
  const [lo, hi] = signRange(seats);
  return lo + rng.int(hi - lo + 1);
}

// ── Lage ─────────────────────────────────────────────────────────────────────

/** Was eine Lage braucht, um Treffer zu erkennen – Spielstand und Sicht haben das beide. */
interface Table {
  options: Pick<FruitBellOptions, 'rule'>;
  target: number;
}

/**
 * Die Sorte, bei der jetzt geläutet werden darf, oder null. Bei der Paarglocke: zwei gleiche
 * Karten (Sorte und Anzahl); sonst genau `target` Früchte einer Sorte.
 */
export function hitFruit(table: Table, tops: (number | null)[]): number | null {
  const faces = tops.flatMap((c) => (c === null ? [] : [face(c)]));
  if (table.options.rule === 'pair') {
    for (let i = 0; i < faces.length; i++) {
      for (let j = i + 1; j < faces.length; j++) {
        if (faces[i]!.fruit === faces[j]!.fruit && faces[i]!.count === faces[j]!.count) return faces[i]!.fruit;
      }
    }
    return null;
  }
  const sums = FRUITS.map(() => 0);
  for (const f of faces) sums[f.fruit]! += f.count;
  const fruit = sums.findIndex((n) => n === table.target);
  return fruit < 0 ? null : fruit;
}

/** Früchte je Sorte auf den sichtbaren Karten. */
export function fruitSums(tops: (number | null)[]): number[] {
  const sums = FRUITS.map(() => 0);
  for (const c of tops) if (c !== null) sums[face(c).fruit]! += face(c).count;
  return sums;
}

export function tops(state: Pick<FruitBellState, 'up'>): (number | null)[] {
  return state.up.map((u) => u[u.length - 1] ?? null);
}

/** Wer noch mitspielt: hat noch Karten (verdeckt oder offen). */
function inGame(state: Pick<FruitBellState, 'down' | 'up'>, seat: SeatId): boolean {
  return state.down[seat]!.length + state.up[seat]!.length > 0;
}

/** Felder, die Spielstand und Sicht gemeinsam haben – für `isLegal` (online prüft der Client an der Sicht). */
interface RingCheck {
  phase: FruitBellState['phase'];
  epoch: number;
  lastChange: FruitBellState['lastChange'];
  locked: boolean[];
  outOrder: SeatId[];
  seats: number;
  countdown?: number;
}

function ringAllowed(s: RingCheck, seat: SeatId, move: FruitBellMove): boolean {
  if (s.phase !== 'play' || countingIn(s) || move.type !== 'ring' || !Number.isInteger(move.seen)) return false;
  if (seat < 0 || seat >= s.seats || s.locked[seat] || s.outOrder.includes(seat)) return false;
  return move.seen === s.epoch || (move.seen === s.epoch - 1 && s.lastChange === 'flip');
}

// ── Schnittstelle ────────────────────────────────────────────────────────────

export function currentPlayers(state: FruitBellState): Actor[] {
  if (state.phase !== 'play') return [];
  if (countingIn(state)) return ['system'];
  const actors: Actor[] = [];
  if (hitFruit(state, tops(state)) !== null) {
    for (let s = 0; s < state.seats; s++) if (!state.locked[s] && !state.outOrder.includes(s)) actors.push(s);
  }
  actors.push('system');
  return actors;
}

export function systemDelayMs(state: FruitBellState): number {
  if (state.phase !== 'play') return 0;
  if (countingIn(state)) return START_TICK_MS;
  if (state.lastChange === 'start') return START_PAUSE_MS;
  if (state.lastChange === 'collect') return COLLECT_PAUSE_MS;
  return TEMPOS[state.options.tempo];
}

/** Jeder Treffer stellt den Takt neu (danach die Pause), neue Karten nicht. */
export function systemTimerKey(state: FruitBellState): string {
  return countingIn(state) ? `start-${state.countdown}` : `${state.epoch}`;
}

export function legalMoves(state: FruitBellState, actor: Actor): FruitBellMove[] {
  if (state.phase !== 'play') return [];
  if (actor === 'system') return [{ type: countingIn(state) ? 'count' : 'flip' }];
  const move: FruitBellMove = { type: 'ring', seen: state.epoch };
  return currentPlayers(state).includes(actor) ? [move] : [];
}

export function isLegal(state: FruitBellState | FruitBellView, actor: Actor, move: FruitBellMove): boolean {
  if (actor === 'system') return state.phase === 'play' && move.type === (countingIn(state) ? 'count' : 'flip');
  return ringAllowed(state, actor, move);
}

function clone(state: FruitBellState): FruitBellState {
  return {
    ...state,
    down: state.down.map((d) => [...d]),
    up: state.up.map((u) => [...u]),
    pot: [...state.pot],
    locked: [...state.locked],
    outOrder: [...state.outOrder],
    hits: [...state.hits],
    mistakes: [...state.mistakes],
  };
}

export function applyMove(state: FruitBellState, actor: Actor, move: FruitBellMove): MoveResult<FruitBellState> {
  if (!isLegal(state, actor, move)) throw new Error('Dieser Zug ist gerade nicht erlaubt.');
  const next = clone(state);
  const events: GameEvent[] = [];
  if (move.type === 'count') next.countdown = state.countdown! - 1;
  else if (actor === 'system') flip(next, events);
  else ring(next, actor, move as Extract<FruitBellMove, { type: 'ring' }>, events);
  checkEnd(next, events);
  return { state: next, events };
}

function flip(state: FruitBellState, events: GameEvent[]): void {
  const hadHit = hitFruit(state, tops(state)) !== null;
  let seat = nextFlipper(state, state.turn);
  if (seat === null) {
    restock(state, events);
    seat = nextFlipper(state, state.turn);
  }
  if (seat === null) return;
  const card = state.down[seat]!.pop()!;
  state.up[seat]!.push(card);
  state.turn = (seat + 1) % state.seats;
  state.prevHit = hadHit;
  state.epoch++;
  state.lastChange = 'flip';
  state.flips++;
  state.locked = state.locked.map(() => false);
  events.push({ type: 'flipped', seat, card });
}

/** Der nächste Platz ab `from`, der noch verdeckte Karten hat. */
function nextFlipper(state: FruitBellState, from: SeatId): SeatId | null {
  for (let i = 0; i < state.seats; i++) {
    const seat = (from + i) % state.seats;
    if (state.down[seat]!.length > 0) return seat;
  }
  return null;
}

/**
 * Stillstand: Niemand kann mehr aufdecken. Die offenen Stapel (ohne die oberste Karte) werden
 * gemischt und gehen verdeckt an ihre Besitzer zurück; liegt überall nur noch eine Karte, auch die.
 */
function restock(state: FruitBellState, events: GameEvent[]): void {
  const rng = new Rng(state.rng);
  const keepTop = state.up.some((u) => u.length > 1);
  for (let s = 0; s < state.seats; s++) {
    const up = state.up[s]!;
    const back = keepTop ? up.slice(0, -1) : up;
    state.up[s] = keepTop ? up.slice(-1) : [];
    state.down[s] = rng.shuffle([...back]);
  }
  state.rng = rng.state;
  events.push({ type: 'restock' });
}

function ring(state: FruitBellState, seat: SeatId, move: Extract<FruitBellMove, { type: 'ring' }>, events: GameEvent[]): void {
  const now = hitFruit(state, tops(state));
  const ok = now !== null || (move.seen === state.epoch - 1 && state.prevHit);
  if (ok) {
    // Alle offenen Karten (und der Topf) unter den eigenen Stapel.
    const won = [...state.up.flat(), ...state.pot];
    const fruit = now ?? null;
    state.down[seat] = [...won, ...state.down[seat]!];
    state.up = state.up.map(() => []);
    state.pot = [];
    state.hits[seat]!++;
    state.epoch++;
    state.lastChange = 'collect';
    state.prevHit = false;
    state.locked = state.locked.map(() => false);
    if (state.options.rule === 'sign') {
      const rng = new Rng(state.rng);
      state.target = drawTarget(rng, state.seats);
      state.rng = rng.state;
    }
    state.last = { seat, ok: true, fruit, cards: won.length, epoch: state.epoch };
    events.push({ type: 'rang', seat, fruit, cards: won.length });
    return;
  }

  state.mistakes[seat]!++;
  let paid = 0;
  if (state.options.penalty === 'lock') {
    state.locked[seat] = true;
  } else {
    const takers = state.options.penalty === 'pot' ? [null] : others(state, seat);
    for (const taker of takers) {
      const card = payCard(state, seat);
      if (card === null) break;
      paid++;
      if (taker === null) state.pot.push(card);
      else state.down[taker] = [card, ...state.down[taker]!];
    }
  }
  state.last = { seat, ok: false, fruit: null, cards: paid, epoch: state.epoch };
  events.push({ type: 'falseAlarm', seat, cards: paid });
}

/** Mitspieler, die noch im Spiel sind. */
function others(state: FruitBellState, seat: SeatId): SeatId[] {
  return Array.from({ length: state.seats }, (_, s) => s).filter((s) => s !== seat && !state.outOrder.includes(s));
}

/** Eine Strafkarte: zuerst vom verdeckten Stapel, sonst von unten aus dem offenen (die oberste bleibt liegen). */
function payCard(state: FruitBellState, seat: SeatId): number | null {
  if (state.down[seat]!.length > 0) return state.down[seat]!.shift()!;
  if (state.up[seat]!.length > 1) return state.up[seat]!.shift()!;
  return null;
}

function checkEnd(state: FruitBellState, events: GameEvent[]): void {
  if (state.phase !== 'play') return;
  for (let s = 0; s < state.seats; s++) {
    if (!state.outOrder.includes(s) && !inGame(state, s)) {
      state.outOrder.push(s);
      state.locked[s] = false;
      events.push({ type: 'out', seat: s });
    }
  }
  const left = state.seats - state.outOrder.length;
  const limit = state.options.length > 0 ? state.options.length : MAX_FLIPS;
  const timeUp = state.flips >= limit && state.lastChange !== 'collect' && hitFruit(state, tops(state)) === null;
  if (left <= 1 || timeUp) {
    state.phase = 'gameEnd';
    events.push({ type: 'end' });
  }
}

/** Karten je Platz (verdeckt und offen). */
export function cardCounts(state: Pick<FruitBellState, 'down' | 'up'>): number[] {
  return state.down.map((d, s) => d.length + state.up[s]!.length);
}

export function result(state: FruitBellState): Result | null {
  if (state.phase !== 'gameEnd') return null;
  const counts = cardCounts(state);
  const best = Math.max(...counts);
  return { kind: 'win', winners: counts.flatMap((n, s) => (n === best ? [s] : [])) };
}

// ── Sicht ────────────────────────────────────────────────────────────────────

export interface FruitBellSeatView {
  /** Oberste offene Karte. */
  top: number | null;
  /** Karten im offenen Stapel (mit der obersten). */
  up: number;
  /** Karten im verdeckten Stapel. */
  down: number;
}

/** Sichtbar sind nur die obersten offenen Karten und die Stapelgrößen. */
export interface FruitBellView extends Omit<FruitBellState, 'down' | 'up' | 'pot' | 'rng'> {
  players: FruitBellSeatView[];
  potCount: number;
}

export function playerView(state: FruitBellState, _seat: SeatId | 'spectator'): FruitBellView {
  const { rng: _rng, down, up, pot, ...rest } = state;
  return {
    ...rest,
    locked: [...state.locked],
    outOrder: [...state.outOrder],
    hits: [...state.hits],
    mistakes: [...state.mistakes],
    players: down.map((d, s) => ({ top: up[s]![up[s]!.length - 1] ?? null, up: up[s]!.length, down: d.length })),
    potCount: pot.length,
  };
}

/** Füllt die verdeckten Karten zufällig mit den nicht sichtbaren Karten auf. */
export function sampleHidden(view: FruitBellView, _seat: SeatId, rng: Rng): FruitBellState {
  const seen = new Set(view.players.flatMap((p) => (p.top === null ? [] : [p.top])));
  const pool = rng.shuffle(Array.from({ length: DECK_SIZE }, (_, i) => i).filter((c) => !seen.has(c)));
  const take = (n: number) => Array.from({ length: n }, () => pool.pop()!);
  const { players, potCount, ...rest } = view;
  return {
    ...rest,
    locked: [...view.locked],
    outOrder: [...view.outOrder],
    hits: [...view.hits],
    mistakes: [...view.mistakes],
    down: players.map((p) => take(p.down)),
    up: players.map((p) => (p.top === null ? [] : [...take(p.up - 1), p.top])),
    pot: take(potCount),
    rng: [...rng.state] as RngState,
  };
}

/** Lage aus Sicht der Oberfläche und der Bots. */
export function viewTops(view: FruitBellView): (number | null)[] {
  return view.players.map((p) => p.top);
}
