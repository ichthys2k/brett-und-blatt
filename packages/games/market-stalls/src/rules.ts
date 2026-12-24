import { Rng, type GameEvent, type MoveResult, type Options, type Result, type RngState, type SeatId } from '@brett-und-blatt/engine';

/**
 * Marktstände – Kartenspiel für 2 bis 10 Spieler (W-039), eigene Fassung statt 6 nimmt!.
 *
 * Alle wählen gleichzeitig eine Karte, gelegt wird von der kleinsten Zahl an, und jeder wählt selbst
 * den Stand. Die fünfte Karte räumt ab. Gewertet wird nach drei Markttagen; jeder Markttag bringt alle
 * 60 Karten neu, die Vorratskammern bleiben. Die Zahlen stammen aus der Bot-Probe, siehe
 * docs/spiele/marktstaende-probe.md.
 *
 * Varianten (#2394, nach den drei Varianten von 6 nimmt! bei Board Game Arena): „Taktik“ (nur 10 × Plätze + 4
 * Karten im Spiel, hier: Handgröße × Plätze + 4), „Logik“ (Taktik, dazu reihum offen ausgesuchte Hände) und
 * „Profi“ (an beiden Enden eines Stands anlegen).
 */

export const WARES = ['bread', 'cheese', 'apples', 'fish'] as const;
export type Ware = (typeof WARES)[number];
export const CARD_COUNT = 60;
export const STAND_COUNT = 4;
export const STAND_CAPACITY = 5;
/** Karte eines anderen, die dieser Platz nicht sehen darf. */
export const HIDDEN = 0;

/** Sterne je Ware, über deren 15 Karten verteilt. */
const STAR_PATTERN = [0, 1, 2, 0, 2, 1, 0, 1, 2, 0, 2, 1, 0, 1, 2];

/** Je Viererblock jede Ware einmal, damit keine Ware nur hohe Zahlen hat. Fest, nicht je Partie. */
const CARD_TABLE: { ware: number; stars: number }[] = (() => {
  const rng = Rng.fromSeed('marktstaende');
  const seen = [0, 0, 0, 0];
  const table: { ware: number; stars: number }[] = [];
  for (let block = 0; block < CARD_COUNT / 4; block++) {
    for (const ware of rng.shuffle([0, 1, 2, 3])) table.push({ ware, stars: STAR_PATTERN[seen[ware]!++]! });
  }
  return table;
})();

export const wareOf = (card: number): number => CARD_TABLE[card - 1]!.ware;
export const starsOf = (card: number): number => CARD_TABLE[card - 1]!.stars;

export function buildDeck(): number[] {
  return Array.from({ length: CARD_COUNT }, (_, i) => i + 1);
}

export const VARIANTS = ['standard', 'tactics', 'logic', 'pro'] as const;
export type Variant = (typeof VARIANTS)[number];

/** Die Zahlen, die in dieser Partie vorkommen: bei Taktik und Logik genau so viele, wie ausgeteilt werden. */
export function deckOf(state: { variant?: Variant; seats: number }): number[] {
  const deck = buildDeck();
  return state.variant === 'tactics' || state.variant === 'logic' ? deck.slice(0, handSize(state.seats) * state.seats + STAND_COUNT) : deck;
}

export interface QueuedPlay {
  seat: SeatId;
  card: number;
}

export interface MarketStallsState {
  seats: number;
  days: number;
  /** Fehlt im Standardspiel und in älteren Spielständen. */
  variant?: Variant;
  /** Der laufende Markttag, ab 1. */
  day: number;
  /** `draft`: In der Variante Logik suchen sich alle reihum ihre Hand aus. */
  phase: 'draft' | 'choose' | 'place' | 'over';
  /** Handkarten; fremde sind in der Sicht `HIDDEN`. */
  hands: number[][];
  /** Nicht ausgeteilte Karten des Markttags; beim Aussuchen (`draft`) die offene Auslage. */
  stock: number[];
  stands: number[][];
  pantries: number[][];
  /** Gewählte Karte je Platz, null = noch nicht gewählt; fremde sind in der Sicht `HIDDEN`. */
  chosen: (number | null)[];
  /** Aufgedeckte Karten, die noch gelegt werden müssen, die kleinste zuerst. */
  queue: QueuedPlay[];
  /** Alle am laufenden Markttag offen gesehenen Karten. */
  seen: number[];
  rng: RngState;
}

export type StandEnd = 'front';
export type MarketStallsMove =
  | { type: 'take'; card: number }
  | { type: 'choose'; card: number }
  /** `end: 'front'` (nur Profi) legt vor die erste Karte; sonst hinten auf den Stand. */
  | { type: 'place'; stand: number; end?: StandEnd };

/** Handkarten je Markttag: bis zu 10, aber nie mehr, als die 56 Karten ohne die Stände hergeben. */
export function handSize(seats: number): number {
  return Math.min(10, Math.floor((CARD_COUNT - STAND_COUNT) / seats));
}

function dealDay(seats: number, variant: Variant, rng: Rng) {
  const deck = rng.shuffle(deckOf({ variant, seats }));
  const chosen = Array<number | null>(seats).fill(null);
  if (variant === 'logic') {
    // Alle Karten liegen offen aus; die Stände bekommen am Ende die vier, die übrig bleiben.
    const stands: number[][] = Array.from({ length: STAND_COUNT }, () => []);
    const hands: number[][] = Array.from({ length: seats }, () => []);
    return { phase: 'draft' as const, stands, hands, stock: deck.sort((a, b) => a - b), seen: [] as number[], chosen };
  }
  const stands = deck.splice(0, STAND_COUNT).map((card) => [card]);
  const size = handSize(seats);
  const hands: number[][] = [];
  for (let seat = 0; seat < seats; seat++) hands.push(deck.splice(0, size).sort((a, b) => a - b));
  return { phase: 'choose' as const, stands, hands, stock: deck, seen: stands.flat(), chosen };
}

export function setup(seats: number, options: Options, seed: string): MarketStallsState {
  const count = Math.max(2, Math.min(10, Number(seats) || 2));
  const rng = Rng.fromSeed(seed);
  const variant = VARIANTS.find((v) => v === options.variant) ?? 'standard';
  return {
    seats: count,
    days: options.days === '1' ? 1 : 3,
    ...(variant === 'standard' ? {} : { variant }),
    day: 1,
    pantries: Array.from({ length: count }, () => []),
    queue: [],
    ...dealDay(count, variant, rng),
    rng: rng.state,
  };
}

/** Wer in der Auslage als Nächstes wählt: reihum, der Beginn wandert je Markttag. */
function drafter(state: MarketStallsState): SeatId {
  const picked = state.hands.reduce((sum, hand) => sum + hand.length, 0);
  return (state.day - 1 + picked) % state.seats;
}

export function fits(stand: number[], card: number): boolean {
  const top = stand[stand.length - 1];
  return top === undefined || top < card || wareOf(top) === wareOf(card);
}

/** Profi: Passt die Karte vor die erste Karte des Stands (kleiner als sie oder dieselbe Ware)? */
export function fitsFront(stand: number[], card: number): boolean {
  const first = stand[0];
  return first !== undefined && (card < first || wareOf(first) === wareOf(card));
}

export interface Placement {
  stand: number;
  end?: StandEnd;
}

/** Stände (bei Profi auch Enden), an die die Karte darf; passt sie nirgends, sind es alle Stände, denn dann wird einer genommen. */
export function placements(stands: number[][], card: number, variant?: Variant): Placement[] {
  const legal = stands.flatMap((stand, index): Placement[] => [
    ...(fits(stand, card) ? [{ stand: index }] : []),
    ...(variant === 'pro' && fitsFront(stand, card) ? [{ stand: index, end: 'front' as const }] : []),
  ]);
  return legal.length > 0 ? legal : stands.map((_, stand) => ({ stand }));
}

/** Legt eine Karte an; liefert die neuen Stände und die Karten, die der Spieler nimmt. */
export function placeCard(stands: number[][], stand: number, card: number, end?: StandEnd): { stands: number[][]; taken: number[]; forced: boolean } {
  const pile = stands[stand]!;
  const replace = (next: number[]) => stands.map((s, index) => (index === stand ? next : s));
  if (end === undefined && !fits(pile, card)) return { stands: replace([card]), taken: pile, forced: true };
  const next = end === 'front' ? [card, ...pile] : [...pile, card];
  if (next.length === STAND_CAPACITY) return { stands: replace([]), taken: next, forced: false };
  return { stands: replace(next), taken: [], forced: false };
}

export interface WareTally {
  count: number;
  stars: number;
  /** Hat dieser Platz hier die meisten Karten (Gleichstand zählt für alle)? */
  leads: boolean;
  /** Ist das die stärkste Ware dieses Platzes? */
  best: boolean;
  /** Punkte aus dieser Ware. */
  points: number;
}

/** Die Wertung aller Plätze je Ware. */
export function tally(pantries: number[][]): WareTally[][] {
  const raw = pantries.map((pantry) => {
    const count = [0, 0, 0, 0];
    const stars = [0, 0, 0, 0];
    for (const card of pantry) {
      count[wareOf(card)]!++;
      stars[wareOf(card)]! += starsOf(card);
    }
    return { count, stars };
  });
  const top = WARES.map((_, ware) => Math.max(...raw.map(({ count }) => count[ware]!)));
  return raw.map(({ count, stars }) => {
    const best = [0, 1, 2, 3].reduce((a, b) => (count[b]! > count[a]! || (count[b] === count[a] && stars[b]! > stars[a]!) ? b : a));
    return WARES.map((_, ware) => {
      const leads = count[ware]! > 0 && count[ware] === top[ware];
      const isBest = ware === best && count[ware]! > 0;
      return { count: count[ware]!, stars: stars[ware]!, leads, best: isBest, points: leads && isBest ? stars[ware]! : -stars[ware]! };
    });
  });
}

export function scores(pantries: number[][]): number[] {
  return tally(pantries).map((wares) => wares.reduce((sum, ware) => sum + ware.points, 0));
}

/** Sterne der stärksten Ware: Entscheidung bei gleichen Punkten. */
export function bestWareStars(pantries: number[][]): number[] {
  return tally(pantries).map((wares) => wares.find((ware) => ware.best)?.stars ?? 0);
}

export function currentPlayers(state: MarketStallsState): SeatId[] {
  if (state.phase === 'draft') return [drafter(state)];
  if (state.phase === 'choose') return state.chosen.flatMap((card, seat) => (card === null ? [seat] : []));
  return state.phase === 'place' ? [state.queue[0]!.seat] : [];
}

export function legalMoves(state: MarketStallsState, seat: SeatId): MarketStallsMove[] {
  if (state.phase === 'draft') return seat === drafter(state) ? state.stock.map((card) => ({ type: 'take', card })) : [];
  if (state.phase === 'choose') {
    if (state.chosen[seat] !== null) return [];
    return (state.hands[seat] ?? []).map((card) => ({ type: 'choose', card }));
  }
  if (state.phase === 'place' && state.queue[0]!.seat === seat) {
    return placements(state.stands, state.queue[0]!.card, state.variant).map((p) => ({ type: 'place', ...p }));
  }
  return [];
}

function putDown(state: MarketStallsState, { stand, end }: Placement, events: GameEvent[]): MarketStallsState {
  const { seat, card } = state.queue[0]!;
  const placed = placeCard(state.stands, stand, card, end);
  events.push({ type: 'cardPlayed', seat, card, stand });
  if (placed.taken.length > 0) events.push({ type: 'standTaken', seat, stand, count: placed.taken.length, forced: placed.forced });
  return {
    ...state,
    stands: placed.stands,
    pantries: state.pantries.map((pantry, s) => (s === seat ? [...pantry, ...placed.taken] : pantry)),
    queue: state.queue.slice(1),
  };
}

/** Legt, was keine Wahl lässt, von selbst und schließt Runde und Markttag ab. */
function advance(state: MarketStallsState, events: GameEvent[]): MarketStallsState {
  let next = state;
  while (next.queue.length > 0) {
    const options = placements(next.stands, next.queue[0]!.card, next.variant);
    if (options.length > 1) return next;
    next = putDown(next, options[0]!, events);
  }
  if (next.hands.some((hand) => hand.length > 0)) return { ...next, phase: 'choose' };
  if (next.day < next.days) {
    const rng = new Rng(next.rng);
    const day = next.day + 1;
    events.push({ type: 'newDeal', day });
    return { ...next, day, ...dealDay(next.seats, next.variant ?? 'standard', rng), rng: rng.state };
  }
  const finished = { ...next, phase: 'over' as const };
  for (const winner of winners(finished)) events.push({ type: 'win', seat: winner });
  return finished;
}

export function applyMove(state: MarketStallsState, seat: SeatId, move: MarketStallsMove): MoveResult<MarketStallsState> {
  const legal = legalMoves(state, seat).some((m) =>
    m.type === 'place' ? move.type === 'place' && m.stand === move.stand && m.end === move.end : move.type === m.type && m.card === move.card,
  );
  if (!legal) throw new Error('Unzulässiger Zug');
  const events: GameEvent[] = [];

  if (move.type === 'place') return { state: advance(putDown(state, move, events), events), events };

  if (move.type === 'take') {
    const hands = state.hands.map((hand, s) => (s === seat ? [...hand, move.card].sort((a, b) => a - b) : hand));
    const stock = state.stock.filter((card) => card !== move.card);
    events.push({ type: 'cardTaken', seat, card: move.card });
    if (stock.length > STAND_COUNT) return { state: { ...state, hands, stock }, events };
    const stands = stock.map((card) => [card]);
    return { state: { ...state, hands, stands, stock: [], seen: stock, phase: 'choose' }, events };
  }

  const hands = state.hands.map((hand, s) => (s === seat ? hand.filter((card) => card !== move.card) : hand));
  const chosen = state.chosen.map((card, s) => (s === seat ? move.card : card));
  events.push({ type: 'cardChosen', seat });
  const next: MarketStallsState = { ...state, hands, chosen };
  if (chosen.some((card) => card === null)) return { state: next, events };

  // Alle haben gewählt: aufdecken, die kleinste Zahl legt zuerst.
  const queue = chosen.flatMap((card, s) => [{ seat: s, card: card! }]).sort((a, b) => a.card - b.card);
  events.push({ type: 'revealed', plays: queue });
  const revealed: MarketStallsState = {
    ...next,
    phase: 'place',
    queue,
    chosen: chosen.map(() => null),
    seen: [...state.seen, ...queue.map((play) => play.card)],
  };
  return { state: advance(revealed, events), events };
}

export function timeoutMove(state: MarketStallsState, seat: SeatId): MarketStallsMove {
  return legalMoves(state, seat)[0]!;
}

export function playerView(state: MarketStallsState, seat: SeatId | 'spectator'): MarketStallsState {
  return {
    ...state,
    rng: [0, 0, 0, 0],
    hands: state.hands.map((hand, s) => (s === seat ? hand : hand.map(() => HIDDEN))),
    // Die Auslage beim Aussuchen sehen alle.
    stock: state.phase === 'draft' ? state.stock : state.stock.map(() => HIDDEN),
    chosen: state.chosen.map((card, s) => (s === seat || card === null ? card : HIDDEN)),
  };
}

/** Füllt fremde Hände, fremde Wahl und den Stapel mit den Karten auf, die dieser Platz nicht kennt. */
export function sampleHidden(view: MarketStallsState, seat: SeatId, rng: Rng): MarketStallsState {
  const known = new Set(view.seen);
  for (const card of view.hands[seat] ?? []) known.add(card);
  const own = view.chosen[seat];
  if (own) known.add(own);
  const open = view.phase === 'draft';
  if (open) for (const card of view.stock) known.add(card);
  const pool = rng.shuffle(deckOf(view).filter((card) => !known.has(card)));
  return {
    ...view,
    hands: view.hands.map((hand, s) => (s === seat ? hand : hand.map(() => pool.pop()!).sort((a, b) => a - b))),
    chosen: view.chosen.map((card, s) => (s === seat || card === null ? card : pool.pop()!)),
    stock: open ? view.stock : view.stock.map(() => pool.pop()!),
    rng: rng.state,
  };
}

/** Die meisten Punkte gewinnen, bei Gleichstand die meisten Sterne der stärksten Ware. */
function winners(state: MarketStallsState): SeatId[] {
  const points = scores(state.pantries);
  const stars = bestWareStars(state.pantries);
  const topPoints = Math.max(...points);
  const leaders = points.flatMap((score, seat) => (score === topPoints ? [seat] : []));
  const topStars = Math.max(...leaders.map((seat) => stars[seat]!));
  return leaders.filter((seat) => stars[seat] === topStars);
}

export function result(state: MarketStallsState): Result | null {
  return state.phase === 'over' ? { kind: 'win', winners: winners(state) } : null;
}
