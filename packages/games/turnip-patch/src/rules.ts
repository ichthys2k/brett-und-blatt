import { Rng, type GameEvent, type MoveResult, type Options, type Result, type RngState, type SeatId } from '@brett-und-blatt/engine';
import { DISC_STEPS, HOLE_FIELDS, TRACK_LENGTH, openHoles } from './board';

/**
 * Rübenacker – Laufspiel für Kinder im Königsgarten unter der Narrenhof-Burg.
 *
 * Der Weg windet sich als Spirale um den Rübenhügel, oben in der Mitte steht die Riesenrübe des
 * Königs. Wer dran ist, zieht eine Karte: 1, 2 oder 3 Felder vorwärts für einen Hasen seiner Wahl.
 * Zwei Varianten:
 *
 * - **Drehrübe** (wie das Original): Bei „Rübe drehen“ dreht sich die Scheibe unter dem Hügel,
 *   Löcher gehen auf und zu. Ein Hase über einem offenen Loch fällt hinein (Standard: aus dem
 *   Spiel). Wer auf ein offenes Loch hüpft, fällt ebenso.
 * - **Maulwurf** (Junior): Bei „Maulwurf“ taucht Gärtner Maulwurf am sichtbaren Erdhügel auf; ein
 *   Hase dort purzelt zurück zum letzten freien Zaunpfahl. Der nächste Hügel ist immer zu sehen.
 *
 * Wer zuerst einen Hasen an der Rübe hat, gewinnt.
 */

export { TRACK_LENGTH } from './board';
export const MEADOW = 0;
export const TURNIP = TRACK_LENGTH + 1;
/** Feld eines Hasen, der aus dem Spiel ist (ins Loch gefallen). */
export const OUT = -1;
/** Zaunpfähle (Maulwurf): Dorthin kehrt ein Hase zurück, der ins Loch fällt (die Wiese zählt als erster). */
export const FENCE_POSTS = [MEADOW, 8, 14, 20] as const;
/** Die Spur des Maulwurfs über die Lochfelder: Hügel in dieser Reihenfolge, danach von vorn. */
export const MOLE_ROUTE = [9, 3, 15, 21, 6, 17, 12, 23, 19, 25] as const;
export { HOLE_FIELDS } from './board';

export type Variant = 'turn' | 'mole';
export type Card = 1 | 2 | 3 | 'mole' | 'turn';
/** Verdeckte Karte im Stapel (nur in Sichten). */
export const HIDDEN = '?';
export type DeckCard = Card | typeof HIDDEN;

/** Kartensatz: 10 × 1, 7 × 2, 5 × 3 und 6 Sonderkarten („Rübe drehen“ bzw. „Maulwurf“). */
export const CARD_COUNTS: Record<'1' | '2' | '3' | 'special', number> = { '1': 10, '2': 7, '3': 5, special: 6 };

export function specialCard(variant: Variant): 'mole' | 'turn' {
  return variant === 'mole' ? 'mole' : 'turn';
}

export function fullDeck(variant: Variant = 'turn'): Card[] {
  const deck: Card[] = [];
  for (const [card, count] of Object.entries(CARD_COUNTS)) {
    for (let i = 0; i < count; i++) deck.push(card === 'special' ? specialCard(variant) : (Number(card) as 1 | 2 | 3));
  }
  return deck;
}

export type Fall = 'out' | 'start' | 'fence';

export interface TurnipState {
  seats: number;
  variant: Variant;
  /** Feld je Hase und Platz (OUT = aus dem Spiel). */
  hares: number[][];
  deck: DeckCard[];
  /** Gezogene Karten seit dem letzten Mischen, offen. */
  discard: Card[];
  /** Maulwurf: Stelle auf der Maulwurfspur, an der der Erdhügel gerade liegt. */
  hill: number;
  /** Drehrübe: wie viele Raststellen die Scheibe seit Spielbeginn gedreht wurde (Stelle = turned mod 12). */
  turned: number;
  turn: SeatId;
  /** Gezogene Zahlenkarte, die noch gesetzt werden muss, sonst null. */
  card: 1 | 2 | 3 | null;
  /** Wer fällt: aus dem Spiel, zurück auf die Wiese oder zum letzten freien Zaunpfahl. */
  fall: Fall;
  /** Ein besetzter Zaunpfahl wird beim Zurückfallen übersprungen. Fehlt in vorher begonnenen Partien (verborgene Option `fencePost`). */
  skipsTakenPost?: true;
  /** Gewinnt der erste Hase an der Rübe oder erst, wer alle Hasen dort hat? */
  goal: 'first' | 'all';
  winner: SeatId | null;
  /** Alle Hasen sind gefallen, niemand ist an der Rübe: unentschieden. */
  draw?: boolean;
  rng: RngState;
}

export type TurnipMove = { type: 'draw' } | { type: 'hop'; hare: number };

export function hillField(state: Pick<TurnipState, 'hill'>, ahead = 0): number {
  return MOLE_ROUTE[(state.hill + ahead) % MOLE_ROUTE.length]!;
}

/** Offene Löcher im Moment (nur Drehrübe; im Maulwurf-Spiel keine offenen Löcher). */
export function holesOpen(state: Pick<TurnipState, 'variant' | 'turned'>): readonly number[] {
  return state.variant === 'turn' ? openHoles(state.turned) : [];
}

export function parseHares(value: unknown): number {
  return value === '4' ? 4 : value === '2' ? 2 : value === '1' ? 1 : 3;
}

export function parseFall(variant: Variant, options: Options): Fall {
  if (variant === 'mole') return options.fall === 'start' ? 'start' : 'fence';
  return options.fallTurn === 'start' ? 'start' : 'out';
}

export function setup(seats: number, options: Options, seed: string): TurnipState {
  const count = Math.max(2, Math.min(6, Number(seats) || 2));
  const variant: Variant = options.variant === 'mole' ? 'mole' : 'turn';
  const rng = Rng.fromSeed(seed);
  const deck = rng.shuffle(fullDeck(variant));
  const perSeat = parseHares(options.hares);
  return {
    seats: count,
    variant,
    hares: Array.from({ length: count }, () => Array.from({ length: perSeat }, () => MEADOW)),
    deck,
    discard: [],
    hill: 0,
    turned: 0,
    turn: 0,
    card: null,
    fall: parseFall(variant, options),
    ...(options.fencePost !== 'shared' ? { skipsTakenPost: true as const } : {}),
    goal: options.goal === 'all' ? 'all' : 'first',
    winner: null,
    rng: rng.state,
  };
}

/** Ist das Feld schon von einem Hasen besetzt? Wiese und Rübe haben Platz für alle. */
function occupied(state: Pick<TurnipState, 'hares'>, field: number): boolean {
  if (field === MEADOW || field === TURNIP) return false;
  return state.hares.some((hares) => hares.includes(field));
}

/**
 * Wohin ein Hase mit dieser Karte springt: Besetzte Felder werden übersprungen und nicht
 * mitgezählt. Wer über das letzte Feld hinauskommt, ist an der Rübe.
 */
export function targetOf(state: TurnipState, from: number, steps: number): number {
  let field = from;
  let left = steps;
  while (left > 0 && field < TURNIP) {
    field++;
    if (!occupied(state, field)) left--;
  }
  return Math.min(field, TURNIP);
}

/** Nächster freier Zaunpfahl hinter einem Feld (oder die Wiese, auf der Platz für alle ist). */
export function fenceBehind(field: number, taken: (post: number) => boolean = () => false): number {
  let post: number = MEADOW;
  for (const p of FENCE_POSTS) if (p < field && !taken(p)) post = p;
  return post;
}

/** Wohin ein gefallener Hase kommt. Auf jedem Feld des Wegs steht höchstens ein Hase, auch auf den Zaunpfählen. */
export function fallTarget(state: Pick<TurnipState, 'fall' | 'hares' | 'skipsTakenPost'>, hole: number): number {
  if (state.fall === 'out') return OUT;
  if (state.fall === 'start') return MEADOW;
  return fenceBehind(hole, state.skipsTakenPost ? (post) => occupied(state, post) : undefined);
}

/** Hat der Platz noch Hasen im Spiel (auf dem Weg, der Wiese oder an der Rübe)? */
export function inGame(state: TurnipState, seat: SeatId): boolean {
  return state.hares[seat]!.some((f) => f !== OUT);
}

/** Hat der Platz Hasen, die noch laufen können? */
function canRun(state: TurnipState, seat: SeatId): boolean {
  return state.hares[seat]!.some((f) => f !== OUT && f !== TURNIP);
}

export function currentPlayers(state: TurnipState): SeatId[] {
  return state.winner === null && !state.draw ? [state.turn] : [];
}

export function legalMoves(state: TurnipState, seat: SeatId): TurnipMove[] {
  if (state.winner !== null || state.draw || seat !== state.turn) return [];
  if (state.card === null) return [{ type: 'draw' }];
  const moves: TurnipMove[] = [];
  state.hares[seat]!.forEach((field, hare) => {
    if (field !== TURNIP && field !== OUT) moves.push({ type: 'hop', hare });
  });
  return moves;
}

function hasWon(state: TurnipState, seat: SeatId): boolean {
  const hares = state.hares[seat]!;
  if (state.goal === 'first') return hares.some((f) => f === TURNIP);
  return hares.some((f) => f === TURNIP) && hares.every((f) => f === TURNIP || f === OUT);
}

/**
 * Nach einem Zug: Gewinner prüfen, sonst der nächste Platz mit laufenden Hasen. Hat niemand mehr
 * Hasen im Spiel, ist es unentschieden; bleibt nur ein Platz mit Hasen, spielt er allein weiter.
 */
function finish(state: TurnipState, seat: SeatId, events: GameEvent[]): TurnipState {
  // Wer gerade gezogen hat, zuerst (er kann an der Rübe angekommen sein).
  for (let i = 0; i < state.seats; i++) {
    const s = (seat + i) % state.seats;
    if (hasWon(state, s)) {
      events.push({ type: 'win', seat: s });
      return { ...state, winner: s, card: null };
    }
  }
  for (let i = 1; i <= state.seats; i++) {
    const next = (seat + i) % state.seats;
    if (canRun(state, next)) return { ...state, turn: next, card: null };
  }
  events.push({ type: 'draw' });
  return { ...state, draw: true, card: null };
}

export function applyMove(state: TurnipState, seat: SeatId, move: TurnipMove): MoveResult<TurnipState> {
  const legal = legalMoves(state, seat);
  if (!legal.some((m) => m.type === move.type && (m.type !== 'hop' || (move.type === 'hop' && m.hare === move.hare)))) {
    throw new Error('Unzulässiger Zug');
  }
  const events: GameEvent[] = [];

  if (move.type === 'draw') {
    const rng = new Rng(state.rng);
    let deck = state.deck;
    let discard = state.discard;
    if (deck.length === 0) {
      deck = rng.shuffle(discard);
      discard = [];
      events.push({ type: 'shuffled' });
    }
    const [card, ...rest] = deck as Card[];
    let next: TurnipState = { ...state, deck: rest, discard: [...discard, card!], rng: rng.state };
    events.push({ type: 'drawn', seat, card });
    if (card !== 'mole' && card !== 'turn') return { state: { ...next, card: card! }, events };

    const fallen: { seat: SeatId; hare: number; from: number; to: number }[] = [];
    const drop = (holes: readonly number[]) =>
      next.hares.map((list, s) =>
        list.map((field, hare) => {
          if (!holes.includes(field)) return field;
          const to = fallTarget(state, field);
          fallen.push({ seat: s, hare, from: field, to });
          return to;
        }),
      );

    if (card === 'turn') {
      // Die Rübe wird gedreht: Die Scheibe rastet 1 bis 11 Stellen weiter.
      const steps = 1 + rng.int(DISC_STEPS - 1);
      const turned = state.turned + steps;
      next = { ...next, rng: rng.state, turned };
      const open = openHoles(turned);
      next = { ...next, hares: drop(open) };
      events.push({ type: 'turned', seat, from: state.turned, to: turned, steps, open: [...open], fallen });
    } else {
      // Der Maulwurf taucht am Hügel auf.
      const hole = hillField(state);
      next = { ...next, hares: drop([hole]), hill: (state.hill + 1) % MOLE_ROUTE.length };
      events.push({ type: 'mole', seat, hole, fallen, next: hillField(next) });
    }
    if (fallen.length > 0) events.push({ type: 'fell', count: fallen.length });
    return { state: finish(next, seat, events), events };
  }

  const from = state.hares[seat]![move.hare]!;
  let to = targetOf(state, from, state.card!);
  events.push({ type: 'hopped', seat, hare: move.hare, from, to });
  if (holesOpen(state).includes(to)) {
    // Auf ein offenes Loch gehüpft: hineingefallen.
    const hole = to;
    to = fallTarget(state, hole);
    events.push({ type: 'fell', count: 1, seat, hare: move.hare, hole, to });
  }
  const hares = state.hares.map((list, s) => (s === seat ? list.map((f, h) => (h === move.hare ? to : f)) : list));
  if (to === TURNIP) events.push({ type: 'arrived', seat, hare: move.hare });
  return { state: finish({ ...state, hares }, seat, events), events };
}

/** Gefährliche Felder im Moment: offene Löcher (Drehrübe) bzw. der Erdhügel (Maulwurf). */
export function dangerFields(state: TurnipState): readonly number[] {
  return state.variant === 'turn' ? holesOpen(state) : [hillField(state)];
}

export function timeoutMove(state: TurnipState, seat: SeatId): TurnipMove {
  const moves = legalMoves(state, seat);
  // Bei Zeitablauf: den vordersten Hasen ziehen, der nicht in Gefahr springt.
  if (moves[0]?.type !== 'hop') return moves[0]!;
  const danger = dangerFields(state);
  let best = moves[0]!;
  let bestTo = -Infinity;
  for (const move of moves) {
    if (move.type !== 'hop') continue;
    const to = targetOf(state, state.hares[seat]![move.hare]!, state.card!);
    const score = danger.includes(to) ? -1 : to;
    if (score > bestTo) {
      bestTo = score;
      best = move;
    }
  }
  return best;
}

export function playerView(state: TurnipState): TurnipState {
  return { ...state, deck: state.deck.map(() => HIDDEN), rng: [0, 0, 0, 0] };
}

/** Der Stapel enthält genau die Karten, die noch nicht gezogen wurden; nur die Reihenfolge ist offen. */
export function sampleHidden(view: TurnipState, _seat: SeatId, rng: Rng): TurnipState {
  return { ...view, deck: rng.shuffle(remainingCards(view)), rng: rng.state };
}

/** Karten im Stapel als Liste (aus dem Kartensatz ohne die gezogenen). */
export function remainingCards(state: Pick<TurnipState, 'discard'> & { variant?: Variant }): Card[] {
  const left = fullDeck(state.variant ?? 'turn');
  for (const card of state.discard) {
    const i = left.indexOf(card);
    if (i >= 0) left.splice(i, 1);
  }
  return left;
}

export function result(state: TurnipState): Result | null {
  if (state.draw) return { kind: 'draw', reason: 'Alle Hasen sind ins Loch gefallen.' };
  return state.winner === null ? null : { kind: 'win', winners: [state.winner] };
}

/** Kurzer Hinweis für Tests und Oberfläche: Lochfelder als Menge. */
export const HOLE_SET: ReadonlySet<number> = new Set(HOLE_FIELDS);
