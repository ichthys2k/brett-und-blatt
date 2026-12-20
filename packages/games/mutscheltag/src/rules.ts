import { Rng, type Actor, type GameEvent, type MoveResult, type Options, type Result, type RngState, type SeatId } from '@brett-und-blatt/engine';

/**
 * Mutscheltag – Würfeln um die Mutschel nach dem Reutlinger Brauch. Alle Spiele mit drei Würfeln; wer verliert,
 * bekommt einen Strich, wer nach den vereinbarten Runden die wenigsten Striche hat, gewinnt.
 * Quelle und Annahmen: docs/spiele/mutscheltag.md.
 */
export type Variant = 'luisle' | 'watchman' | 'duck' | 'pasch' | 'house';
export type WatchmanScoring = 'sum' | 'product' | 'ratio';

export const VARIANTS: readonly Variant[] = ['luisle', 'watchman', 'duck', 'pasch', 'house'];

export const VARIANT_NAMES: Record<Variant, string> = {
  luisle: "Nacket's Luisle",
  watchman: 'Der Wächter bläst vom Turm',
  duck: 'Langer Entenschiss',
  pasch: 'Pasch',
  house: 'Kleine Hausnummer',
};

/** Die Ziele des Luisle: 1 bis 10 hinauf, dann (die 10 zweimal) wieder hinunter bis 1. */
export const LUISLE_TARGETS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

/** Kleinstes gemeinsames Vielfaches von 2 bis 12: macht „Quadrat durch Summe“ zu einer ganzen Zahl (für exakte Vergleiche). */
export const RATIO_SCALE = 27720;

export type Phase = 'roll' | 'blow';

export interface RoundResult {
  seat: SeatId;
  text: string;
}

export interface RoundSummary {
  round: number;
  results: RoundResult[];
  /** Wer in dieser Runde einen Strich bekommen hat. */
  stroked: SeatId[];
}

export interface MutschelState {
  variant: Variant;
  watchman: WatchmanScoring;
  /** Entenschiss: Würfe je Spieler (1 bis 3). */
  tries: number;
  /** Pasch reihum: Summen laufen mit, wer 21 erreicht, bekommt den Strich. */
  chain: boolean;
  /** Kleine Hausnummer: dreimal werfen und Würfel liegen lassen. */
  threeThrows: boolean;
  rounds: number;
  round: number;
  seats: number;
  turn: SeatId;
  phase: Phase;
  /** Die zuletzt offen liegenden Würfel (beim Wächter alle drei, nach dem Blasen). */
  dice: number[] | null;
  diceBy: SeatId | null;
  /** Wächter: die zwei Würfel unter dem Becher. In der Sicht nur für den Platz am Zug. */
  hidden: [number, number] | null;
  /** Kleine Hausnummer: liegen gelassene Würfel. */
  held: boolean[];
  /** Würfe im laufenden Zug. */
  throws: number;
  /** Pasch: gezählte Punkte im laufenden Zug. */
  turnSum: number;
  /** Wertung je Platz in dieser Runde (null = noch nicht dran); beim Pasch reihum die laufende Summe. */
  scores: (number | null)[];
  /** Luisle: Schritt je Platz in der Zielfolge. */
  progress: number[];
  /** Luisle: Reihenfolge, in der die Plätze fertig wurden. */
  finished: SeatId[];
  strokes: number[];
  last: RoundSummary | null;
  over: boolean;
  /** Zufallsstrom „Würfel“; in jeder Sicht genullt. */
  rng: RngState;
}

export type MutschelMove =
  | { type: 'roll' }
  | { type: 'blow' }
  | { type: 'stop' }
  | { type: 'toggleHold'; index: number };

// ---------------------------------------------------------------------------
// Wertungen

/** Ist der Wurf ein Pasch im weiten Sinn: mindestens zwei gleiche Würfel? */
export function hasPair(dice: readonly number[]): boolean {
  return new Set(dice).size < dice.length;
}

/** Wert eines Wurfs beim Pasch: die Augensumme, drei Einser zählen aber 19 und schlagen damit drei Sechser (18). */
export function paschValue(dice: readonly number[]): number {
  if (dice.length === 3 && dice.every((d) => d === 1)) return 19;
  return dice.reduce((a, b) => a + b, 0);
}

/** Zeigen die Würfel gleichzeitig 1, 2 und 3? */
export function isEntenschiss(dice: readonly number[]): boolean {
  return [1, 2, 3].every((n) => dice.includes(n)) && dice.length === 3;
}

/** Die kleinste dreistellige Zahl aus den Würfeln als Ziffern. */
export function houseNumber(dice: readonly number[]): number {
  const [a, b, c] = [...dice].sort((x, y) => x - y);
  return a! * 100 + b! * 10 + c!;
}

/** Luisle: Gibt es eine nicht leere Teilmenge der Würfel mit genau dieser Augensumme? */
export function canMakeSum(dice: readonly number[], target: number): boolean {
  for (let mask = 1; mask < 1 << dice.length; mask++) {
    let sum = 0;
    for (let i = 0; i < dice.length; i++) if (mask & (1 << i)) sum += dice[i]!;
    if (sum === target) return true;
  }
  return false;
}

/** Wächter: Wertung als ganze Zahl (bei „Hoch mal hoch durch nieder“ mit `RATIO_SCALE` vervielfacht). */
export function watchmanScore(scoring: WatchmanScoring, hidden: readonly [number, number], blown: number): number {
  const under = hidden[0] + hidden[1];
  if (scoring === 'sum') return under + blown;
  if (scoring === 'product') return under * blown;
  return (blown * blown * RATIO_SCALE) / under;
}

export function watchmanText(scoring: WatchmanScoring, score: number): string {
  if (scoring !== 'ratio') return String(score);
  return (score / RATIO_SCALE).toFixed(2).replace('.', ',');
}

// ---------------------------------------------------------------------------
// Aufbau

export function setup(seats: number, options: Options, seed: string): MutschelState {
  const n = Math.max(2, Math.min(6, seats));
  const variant = (VARIANTS as readonly string[]).includes(options.variante ?? '') ? (options.variante as Variant) : 'duck';
  const chain = variant === 'pasch' && options.paschArt === 'chain';
  const state: MutschelState = {
    variant,
    watchman: options.waechter === 'product' ? 'product' : options.waechter === 'ratio' ? 'ratio' : 'sum',
    tries: Math.max(1, Math.min(3, Number(options.wuerfe ?? 3) || 3)),
    chain,
    threeThrows: variant === 'house' && options.hausWuerfe === '3',
    rounds: Math.max(1, Math.min(10, Number(options.rounds ?? 5) || 5)),
    round: 1,
    seats: n,
    turn: 0,
    phase: 'roll',
    dice: null,
    diceBy: null,
    hidden: null,
    held: [false, false, false],
    throws: 0,
    turnSum: 0,
    scores: [],
    progress: [],
    finished: [],
    strokes: Array.from({ length: n }, () => 0),
    last: null,
    over: false,
    rng: Rng.fromSeed(seed, 'würfel').state,
  };
  return startRound(state, 1);
}

/** Setzt alles zurück, was nur für eine Runde gilt; die erste Hand hat reihum ein anderer Platz. */
function startRound(state: MutschelState, round: number): MutschelState {
  return {
    ...state,
    round,
    turn: (round - 1) % state.seats,
    phase: 'roll',
    hidden: null,
    held: [false, false, false],
    throws: 0,
    turnSum: 0,
    scores: Array.from({ length: state.seats }, () => (state.chain ? 0 : null)),
    progress: Array.from({ length: state.seats }, () => 0),
    finished: [],
  };
}

export function currentPlayers(state: MutschelState): Actor[] {
  return state.over ? [] : [state.turn];
}

export function legalMoves(state: MutschelState, actor: Actor): MutschelMove[] {
  if (state.over || actor !== state.turn) return [];
  if (state.phase === 'blow') return [{ type: 'blow' }];
  if (state.variant === 'house' && state.threeThrows && state.throws >= 1) {
    const moves: MutschelMove[] = [];
    if (state.held.some((h) => !h)) moves.push({ type: 'roll' });
    for (let index = 0; index < 3; index++) moves.push({ type: 'toggleHold', index });
    moves.push({ type: 'stop' });
    return moves;
  }
  return [{ type: 'roll' }];
}

function throwDice(rng: Rng, count: number): number[] {
  return Array.from({ length: count }, () => rng.int(6) + 1);
}

// ---------------------------------------------------------------------------
// Zugabwicklung

function nextWithout(state: MutschelState, from: SeatId, skip: (seat: SeatId) => boolean): SeatId {
  for (let k = 1; k <= state.seats; k++) {
    const seat = (from + k) % state.seats;
    if (!skip(seat)) return seat;
  }
  return from;
}

function closeRound(state: MutschelState, stroked: SeatId[], results: RoundResult[], events: GameEvent[]): MutschelState {
  const strokes = [...state.strokes];
  for (const seat of stroked) {
    strokes[seat] = (strokes[seat] ?? 0) + 1;
    events.push({ type: 'stroke', seat });
  }
  events.push({ type: 'roundEnd', round: state.round });
  const last: RoundSummary = { round: state.round, results, stroked };
  const base: MutschelState = { ...state, strokes, last };
  if (state.round >= state.rounds) return { ...base, over: true, phase: 'roll', hidden: null, throws: 0 };
  return startRound(base, state.round + 1);
}

/** Ein Platz ist mit seinem Zug fertig; nächster Platz oder Ende der Runde (nicht für Luisle und Pasch reihum). */
function advance(state: MutschelState, events: GameEvent[]): MutschelState {
  const reset = { throws: 0, turnSum: 0, held: [false, false, false], phase: 'roll' as Phase, hidden: null };
  if (state.scores.every((s) => s !== null)) {
    const scores = state.scores as number[];
    const results = scores.map((score, seat) => ({ seat, text: roundText(state, score) }));
    let stroked: SeatId[];
    if (state.variant === 'duck') stroked = scores.flatMap((s, i) => (s === 0 ? [i] : []));
    else if (state.variant === 'house') stroked = pickSeats(scores, Math.max(...scores));
    else stroked = pickSeats(scores, Math.min(...scores));
    return closeRound({ ...state, ...reset }, stroked, results, events);
  }
  return { ...state, ...reset, turn: nextWithout(state, state.turn, (seat) => state.scores[seat] !== null) };
}

function pickSeats(scores: readonly number[], value: number): SeatId[] {
  return scores.flatMap((s, i) => (s === value ? [i] : []));
}

function roundText(state: MutschelState, score: number): string {
  switch (state.variant) {
    case 'duck':
      return score === 1 ? '1, 2 und 3 geworfen' : 'kein 1-2-3';
    case 'watchman':
      return `Wert ${watchmanText(state.watchman, score)}`;
    case 'pasch':
      return `${score} Punkte`;
    case 'house':
      return `Hausnummer ${score}`;
    default:
      return String(score);
  }
}

export function applyMove(state: MutschelState, actor: Actor, move: MutschelMove): MoveResult<MutschelState> {
  if (state.over) throw new Error('Das Spiel ist beendet.');
  if (actor !== state.turn) throw new Error('Du bist nicht am Zug.');
  const seat = state.turn;
  const events: GameEvent[] = [];
  const rng = new Rng(state.rng);

  if (move.type === 'toggleHold') {
    if (!(state.variant === 'house' && state.threeThrows && state.throws >= 1)) throw new Error('Jetzt kann nichts festgehalten werden.');
    if (!Number.isInteger(move.index) || move.index < 0 || move.index > 2) throw new Error('Unbekannter Würfel.');
    const held = [...state.held];
    held[move.index] = !held[move.index];
    events.push({ type: 'held', seat, index: move.index, held: held[move.index] });
    return { state: { ...state, held }, events };
  }

  if (move.type === 'stop') {
    if (!(state.variant === 'house' && state.threeThrows && state.throws >= 1) || !state.dice) throw new Error('Jetzt kann nicht aufgehört werden.');
    const scores = [...state.scores];
    scores[seat] = houseNumber(state.dice);
    return { state: advance({ ...state, scores }, events), events };
  }

  if (move.type === 'blow') {
    if (state.phase !== 'blow' || !state.hidden) throw new Error('Es liegt nichts zum Wegblasen auf dem Becher.');
    const blown = rng.int(6) + 1;
    const dice = [state.hidden[0], state.hidden[1], blown];
    const scores = [...state.scores];
    scores[seat] = watchmanScore(state.watchman, state.hidden, blown);
    events.push({ type: 'blown', seat, values: dice });
    return { state: advance({ ...state, dice, diceBy: seat, scores, rng: rng.state }, events), events };
  }

  // Würfeln
  if (state.phase !== 'roll') throw new Error('Jetzt wird geblasen, nicht gewürfelt.');
  switch (state.variant) {
    case 'watchman': {
      const hidden = throwDice(rng, 2) as [number, number];
      events.push({ type: 'rolled', seat });
      return { state: { ...state, phase: 'blow', hidden, dice: null, diceBy: null, rng: rng.state }, events };
    }
    case 'duck': {
      const dice = throwDice(rng, 3);
      const throws = state.throws + 1;
      events.push({ type: 'rolled', seat, values: dice });
      const base = { ...state, dice, diceBy: seat, throws, rng: rng.state };
      const hit = isEntenschiss(dice);
      if (!hit && throws < state.tries) return { state: base, events };
      const scores = [...state.scores];
      scores[seat] = hit ? 1 : 0;
      if (hit) events.push({ type: 'hit', seat });
      return { state: advance({ ...base, scores }, events), events };
    }
    case 'pasch': {
      const dice = throwDice(rng, 3);
      events.push({ type: 'rolled', seat, values: dice });
      const base = { ...state, dice, diceBy: seat, rng: rng.state };
      if (state.chain) {
        const scores = [...state.scores] as number[];
        const total = (scores[seat] ?? 0) + (hasPair(dice) ? paschValue(dice) : 0);
        scores[seat] = total;
        if (total >= 21) {
          const results = scores.map((score, s) => ({ seat: s, text: `${score} Punkte` }));
          return { state: closeRound({ ...base, scores, throws: 0 }, [seat], results, events), events };
        }
        return { state: { ...base, scores, throws: 0, turn: (seat + 1) % state.seats }, events };
      }
      const throws = state.throws + 1;
      // Die ersten beiden Würfe zählen nur mit mindestens zwei gleichen Zahlen, der dritte immer.
      const counted = throws === 3 || hasPair(dice) ? paschValue(dice) : 0;
      const turnSum = state.turnSum + counted;
      if (throws < 3) return { state: { ...base, throws, turnSum }, events };
      const scores = [...state.scores];
      scores[seat] = turnSum;
      return { state: advance({ ...base, throws, turnSum, scores }, events), events };
    }
    case 'house': {
      const first = state.throws === 0;
      const fresh = throwDice(rng, 3);
      const dice = first || !state.dice ? fresh : state.dice.map((d, i) => (state.held[i] ? d : fresh[i]!));
      const throws = state.throws + 1;
      events.push({ type: 'rolled', seat, values: dice });
      const base = { ...state, dice, diceBy: seat, throws, held: first ? [false, false, false] : state.held, rng: rng.state };
      if (state.threeThrows && throws < 3) return { state: base, events };
      const scores = [...state.scores];
      scores[seat] = houseNumber(dice);
      return { state: advance({ ...base, scores }, events), events };
    }
    case 'luisle': {
      const dice = throwDice(rng, 3);
      const target = LUISLE_TARGETS[state.progress[seat] ?? 0]!;
      events.push({ type: 'rolled', seat, values: dice });
      const base = { ...state, dice, diceBy: seat, rng: rng.state };
      if (!canMakeSum(dice, target)) return { state: { ...base, turn: nextWithout(base, seat, (s) => base.finished.includes(s)) }, events };
      events.push({ type: 'hit', seat });
      const progress = [...state.progress];
      progress[seat] = (progress[seat] ?? 0) + 1;
      if (progress[seat]! < LUISLE_TARGETS.length) return { state: { ...base, progress }, events };
      // Fertig: Wer als Letzter übrig bleibt, bekommt den Strich.
      const finished = [...state.finished, seat];
      const next = { ...base, progress, finished };
      if (finished.length < state.seats - 1) return { state: { ...next, turn: nextWithout(next, seat, (s) => finished.includes(s)) }, events };
      const loser = Array.from({ length: state.seats }, (_, s) => s).find((s) => !finished.includes(s))!;
      const results = Array.from({ length: state.seats }, (_, s) => ({
        seat: s,
        text: s === loser ? `nur bis Schritt ${progress[s]} von ${LUISLE_TARGETS.length}` : `fertig als ${finished.indexOf(s) + 1}.`,
      }));
      return { state: closeRound(next, [loser], results, events), events };
    }
  }
}

export function result(state: MutschelState): Result | null {
  if (!state.over) return null;
  const fewest = Math.min(...state.strokes);
  const winners = state.strokes.flatMap((s, i) => (s === fewest ? [i] : []));
  if (winners.length === state.seats) return { kind: 'draw', reason: 'Alle haben gleich viele Striche.' };
  return { kind: 'win', winners };
}

/** Der Zufallszustand bleibt geheim; die Würfel unter dem Becher kennt nur, wer gewürfelt hat. */
export function playerView(state: MutschelState, seat: SeatId | 'spectator'): MutschelState {
  return { ...state, hidden: seat === state.turn && state.phase === 'blow' ? state.hidden : null, rng: [0, 0, 0, 0] };
}

/** Für Bots: die unbekannten Würfel unter dem Becher zufällig annehmen. */
export function sampleHidden(view: MutschelState, _seat: SeatId, rng: Rng): MutschelState {
  const hidden: [number, number] | null = view.hidden ?? (view.phase === 'blow' ? [rng.int(6) + 1, rng.int(6) + 1] : null);
  return { ...view, hidden, rng: rng.state };
}
