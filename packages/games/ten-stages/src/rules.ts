/**
 * Die Regeln von Zehn Stufen (Phase-10-artig, Plan: docs/spiele/zehn-stufen.md).
 *
 * Jeder bekommt 10 Karten. Im Zug zieht man vom Stapel oder nimmt die oberste Ablagekarte, legt
 * einmal je Hand seine ganze Stufe aus, legt danach an beliebige Auslagen an und wirft ab. Wer
 * keine Handkarten mehr hat, beendet die Hand. Wer seine Stufe gelegt hat, steigt auf; Restkarten
 * kosten Strafpunkte. Wer zuerst die letzte Stufe schafft, gewinnt (Gleichstand: weniger Punkte).
 *
 * Eigene Festlegungen gegenüber dem Original: Der Stapel wird je Hand höchstens einmal neu
 * gemischt, beim zweiten Leerwerden endet die Hand ohne Gewinner; eine Partie bis zum Ziel endet
 * spätestens nach `maxHands` Händen (dann gewinnt, wer am weitesten oben steht).
 */
import { Rng, type Actor, type GameEvent, type MoveResult, type Options, type Result, type RngState, type SeatId } from '@brett-und-blatt/engine';
import { allCardIds, cardKey, isJoker, isSkip, penaltyOf } from './cards';
import { LADDERS, randomLadder, type LadderId } from './ladders';
import { analyzeStage, applyHit, checkStage, hitEnds, type HitEnd, type Meld, type Requirement } from './melds';

export const HAND_SIZE = 10;

export interface TenStagesOptions {
  ladder: LadderId;
  /** Feste Reihenfolge oder je Hand eine noch offene Stufe wählen (Wahlstufe). */
  order: 'fixed' | 'choose';
  /** Bis jemand oben ist, oder genau so viele Hände wie Stufen (alle rücken jede Hand weiter). */
  length: 'finish' | 'hands';
  /** Aussetzen trifft den nächsten Platz oder einen frei gewählten. */
  skipTarget: 'next' | 'choose';
  /** Einmal je Hand eine Karte auf den Merkplatz legen statt abzuwerfen. */
  saveSlot: boolean;
}

export interface PlayerState {
  hand: number[];
  /** Geschaffte Stufen (Indizes in die Leiter). */
  cleared: number[];
  /** Wahlstufe dieser Hand. */
  chosen: number | null;
  /** Stufe in dieser Hand ausgelegt. */
  laid: boolean;
  saved: number | null;
  savedUsed: boolean;
  /** Muss den nächsten Zug aussetzen. */
  skip: boolean;
  score: number;
  ready: boolean;
}

export interface HandSummary {
  hand: number;
  /** Wer die Hand beendet hat (null: Stapel zweimal leer). */
  out: SeatId | null;
  points: number[];
  /** Welche Stufe jeder in dieser Hand gespielt hat und ob er sie geschafft hat. */
  stage: (number | null)[];
  advanced: boolean[];
  /** Restkarten je Platz als Anzahl [1–9, 10–12, Aussetzen, Joker] für den Spielzettel (#2338); fehlt in alten Ständen. */
  rest?: number[][];
}

export interface TenStagesState {
  phase: 'play' | 'handEnd' | 'gameEnd';
  options: TenStagesOptions;
  ladder: Requirement[][];
  players: PlayerState[];
  /** Nachziehstapel, die letzte Karte wird als Nächstes gezogen. */
  deck: number[];
  /** Ablage, die letzte Karte liegt oben. */
  discard: number[];
  melds: Meld[];
  nextMeldId: number;
  turn: SeatId;
  step: 'choose' | 'draw' | 'play';
  dealer: SeatId;
  /** Nummer der laufenden Hand (ab 1). */
  hand: number;
  maxHands: number;
  /** Ob der Stapel in dieser Hand schon neu gemischt wurde. */
  reshuffled: boolean;
  lastHand: HandSummary | null;
  rng: RngState | null;
}

export type TenStagesMove =
  | { type: 'choose'; stage: number }
  | { type: 'draw'; from: 'deck' | 'discard' | 'saved' }
  | { type: 'lay'; groups: number[][] }
  | { type: 'hit'; meld: number; card: number; end?: HitEnd }
  | { type: 'discard'; card: number; target?: SeatId }
  | { type: 'save'; card: number }
  | { type: 'ready' };

// ── Aufbau ───────────────────────────────────────────────────────────────────

export function parseOptions(options: Options): TenStagesOptions {
  const ladder = (['family', 'classic', 'short', 'colorful', 'random'] as const).find((l) => l === options.ladder) ?? 'family';
  const order = options.order === 'choose' ? 'choose' : 'fixed';
  return {
    ladder,
    order,
    length: order === 'fixed' && options.length === 'hands' ? 'hands' : 'finish',
    skipTarget: options.skipTarget === 'next' ? 'next' : 'choose',
    saveSlot: options.saveSlot === 'on',
  };
}

export function setup(seats: number, options: Options, seed: string): TenStagesState {
  const opts = parseOptions(options);
  const rng = Rng.fromSeed(seed, 'ten-stages');
  const ladder = opts.ladder === 'random' ? randomLadder(rng) : LADDERS[opts.ladder].map((stage) => stage.map((q) => ({ ...q })));
  const state: TenStagesState = {
    phase: 'play',
    options: opts,
    ladder,
    players: Array.from({ length: seats }, () => ({
      hand: [],
      cleared: [],
      chosen: null,
      laid: false,
      saved: null,
      savedUsed: false,
      skip: false,
      score: 0,
      ready: false,
    })),
    deck: [],
    discard: [],
    melds: [],
    nextMeldId: 0,
    turn: 0,
    step: 'draw',
    dealer: seats - 1,
    hand: 1,
    maxHands: opts.length === 'hands' ? ladder.length : ladder.length * 3,
    reshuffled: false,
    lastHand: null,
    rng: rng.state,
  };
  deal(state, []);
  return state;
}

function deal(state: TenStagesState, events: GameEvent[]): void {
  const rng = new Rng(state.rng!);
  const deck = rng.shuffle(allCardIds());
  state.rng = rng.state;
  for (const p of state.players) {
    p.hand = deck.splice(0, HAND_SIZE);
    p.chosen = null;
    p.laid = false;
    p.saved = null;
    p.savedUsed = false;
    p.skip = false;
    p.ready = false;
  }
  state.discard = [deck.pop()!];
  state.deck = deck;
  state.melds = [];
  state.reshuffled = false;
  state.phase = 'play';
  const first = (state.dealer + 1) % state.players.length;
  // Liegt ein Aussetzen als erste Ablagekarte, setzt der erste Spieler aus.
  if (isSkip(state.discard[0]!)) state.players[first]!.skip = true;
  state.turn = state.dealer;
  advanceTurn(state, events);
}

// ── Hilfen ───────────────────────────────────────────────────────────────────

/** Die Stufe, die ein Platz in dieser Hand spielt (null: noch nicht gewählt oder schon alles geschafft). */
export function currentStage(state: Pick<TenStagesState, 'options' | 'hand' | 'ladder'>, player: Pick<PlayerState, 'cleared' | 'chosen'>): number | null {
  if (state.options.order === 'choose') return player.chosen;
  if (state.options.length === 'hands') return state.hand - 1 < state.ladder.length ? state.hand - 1 : null;
  return player.cleared.length < state.ladder.length ? player.cleared.length : null;
}

export function openStages(state: Pick<TenStagesState, 'ladder'>, player: Pick<PlayerState, 'cleared'>): number[] {
  return state.ladder.map((_, i) => i).filter((i) => !player.cleared.includes(i));
}

/** Wen ein Aussetzen treffen darf. */
export function skipTargets(state: Pick<TenStagesState, 'players' | 'options' | 'turn'>, seat: SeatId): SeatId[] {
  const n = state.players.length;
  if (state.options.skipTarget === 'next') {
    const next = (seat + 1) % n;
    return state.players[next]!.skip ? [] : [next];
  }
  return state.players.map((_, s) => s).filter((s) => s !== seat && !state.players[s]!.skip);
}

/** Nächster Platz; wer aussetzen muss, wird übersprungen (und ist danach frei). */
function advanceTurn(state: TenStagesState, events: GameEvent[]): void {
  const n = state.players.length;
  let seat = (state.turn + 1) % n;
  for (let guard = 0; guard < n * 2 && state.players[seat]!.skip; guard++) {
    state.players[seat]!.skip = false;
    events.push({ type: 'skipped', seat });
    seat = (seat + 1) % n;
  }
  state.turn = seat;
  const p = state.players[seat]!;
  state.step = state.options.order === 'choose' && p.chosen === null ? 'choose' : 'draw';
}

const uniqueByKey = (cards: readonly number[]): number[] => {
  const seen = new Set<string>();
  return cards.filter((id) => {
    const key = cardKey(id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

// ── Züge ─────────────────────────────────────────────────────────────────────

export function currentPlayers(state: TenStagesState): Actor[] {
  if (state.phase === 'play') return [state.turn];
  if (state.phase === 'handEnd') return state.players.flatMap((p, s) => (p.ready ? [] : [s]));
  return [];
}

/** Eine Auslage für die laufende Stufe, wenn die Hand sie hergibt (für Bots, Tipp und Zugliste). */
export function findLay(state: Pick<TenStagesState, 'options' | 'hand' | 'ladder'>, player: Pick<PlayerState, 'hand' | 'cleared' | 'chosen'>): number[][] | null {
  const stage = currentStage(state, player);
  if (stage === null) return null;
  return analyzeStage(player.hand, state.ladder[stage]!).groups;
}

/** Alle Anlege-Züge einer Hand, gleiche Karten nur einmal. */
export function hitMoves(melds: readonly Meld[], hand: readonly number[]): TenStagesMove[] {
  const moves: TenStagesMove[] = [];
  for (const card of uniqueByKey(hand)) {
    for (const meld of melds) {
      for (const end of hitEnds(meld, card)) moves.push(end ? { type: 'hit', meld: meld.id, card, end } : { type: 'hit', meld: meld.id, card });
    }
  }
  return moves;
}

export function legalMoves(state: TenStagesState, actor: Actor): TenStagesMove[] {
  if (actor === 'system' || !currentPlayers(state).includes(actor)) return [];
  const seat = actor as SeatId;
  const p = state.players[seat]!;
  if (state.phase === 'handEnd') return [{ type: 'ready' }];
  if (state.step === 'choose') return openStages(state, p).map((stage) => ({ type: 'choose', stage }));
  if (state.step === 'draw') {
    const moves: TenStagesMove[] = [{ type: 'draw', from: 'deck' }];
    const top = state.discard[state.discard.length - 1];
    if (top !== undefined && !isSkip(top)) moves.push({ type: 'draw', from: 'discard' });
    if (p.saved !== null) moves.push({ type: 'draw', from: 'saved' });
    return moves;
  }
  const moves: TenStagesMove[] = [];
  if (!p.laid) {
    const groups = findLay(state, p);
    if (groups) moves.push({ type: 'lay', groups });
  } else moves.push(...hitMoves(state.melds, p.hand));
  for (const card of uniqueByKey(p.hand)) {
    if (isSkip(card)) {
      const targets = skipTargets(state, seat);
      if (state.options.skipTarget === 'choose' && targets.length > 0) for (const target of targets) moves.push({ type: 'discard', card, target });
      else moves.push({ type: 'discard', card });
    } else moves.push({ type: 'discard', card });
  }
  if (state.options.saveSlot && p.saved === null && !p.savedUsed && p.hand.length > 1) {
    for (const card of uniqueByKey(p.hand)) if (!isSkip(card)) moves.push({ type: 'save', card });
  }
  return moves;
}

/** Prüft auch Züge, die `legalMoves` nicht aufzählt (andere Auslagen, gleiche Karten mit anderer id). */
export function isLegal(state: TenStagesState, actor: Actor, move: TenStagesMove): boolean {
  if (actor === 'system' || !currentPlayers(state).includes(actor) || !move || typeof move !== 'object') return false;
  const seat = actor as SeatId;
  const p = state.players[seat]!;
  if (state.phase === 'handEnd') return move.type === 'ready';
  switch (move.type) {
    case 'choose':
      return state.step === 'choose' && openStages(state, p).includes(move.stage);
    case 'draw':
      return state.step === 'draw' && legalMoves(state, actor).some((m) => m.type === 'draw' && m.from === move.from);
    case 'lay': {
      if (state.step !== 'play' || p.laid || !Array.isArray(move.groups)) return false;
      const stage = currentStage(state, p);
      if (stage === null) return false;
      if (!move.groups.every((g) => Array.isArray(g) && g.every((id) => p.hand.includes(id)))) return false;
      return checkStage(state.ladder[stage]!, move.groups) !== null;
    }
    case 'hit': {
      if (state.step !== 'play' || !p.laid || !p.hand.includes(move.card)) return false;
      const meld = state.melds.find((m) => m.id === move.meld);
      if (!meld) return false;
      const ends = hitEnds(meld, move.card);
      return move.end === undefined ? ends.length > 0 : ends.includes(move.end);
    }
    case 'discard': {
      if (state.step !== 'play' || !p.hand.includes(move.card)) return false;
      if (!isSkip(move.card)) return move.target === undefined;
      const targets = skipTargets(state, seat);
      if (state.options.skipTarget === 'choose' && targets.length > 0) return move.target !== undefined && targets.includes(move.target);
      return move.target === undefined;
    }
    case 'save':
      return state.step === 'play' && state.options.saveSlot && p.saved === null && !p.savedUsed && p.hand.length > 1 && p.hand.includes(move.card) && !isSkip(move.card);
    default:
      return false;
  }
}

function clone(state: TenStagesState): TenStagesState {
  return {
    ...state,
    options: { ...state.options },
    players: state.players.map((p) => ({ ...p, hand: [...p.hand], cleared: [...p.cleared] })),
    deck: [...state.deck],
    discard: [...state.discard],
    melds: state.melds.map((m) => ({ ...m, cards: [...m.cards] })),
  };
}

export function applyMove(state: TenStagesState, actor: Actor, move: TenStagesMove): MoveResult<TenStagesState> {
  if (!isLegal(state, actor, move)) throw new Error('Dieser Zug ist gerade nicht erlaubt.');
  const seat = actor as SeatId;
  const next = clone(state);
  const events: GameEvent[] = [];
  const p = next.players[seat]!;
  const removeFromHand = (card: number) => p.hand.splice(p.hand.indexOf(card), 1);

  switch (move.type) {
    case 'ready':
      p.ready = true;
      if (next.players.every((q) => q.ready)) {
        next.hand++;
        next.dealer = (next.dealer + 1) % next.players.length;
        deal(next, events);
        events.push({ type: 'handStarted', hand: next.hand });
      }
      return { state: next, events };

    case 'choose':
      p.chosen = move.stage;
      next.step = 'draw';
      events.push({ type: 'chose', seat, stage: move.stage });
      return { state: next, events };

    case 'draw': {
      let card: number;
      if (move.from === 'deck') card = next.deck.pop()!;
      else if (move.from === 'discard') card = next.discard.pop()!;
      else {
        card = p.saved!;
        p.saved = null;
      }
      p.hand.push(card);
      next.step = 'play';
      events.push({ type: 'drew', seat, from: move.from, card });
      return { state: next, events };
    }

    case 'lay': {
      const stage = currentStage(next, p)!;
      const shapes = checkStage(next.ladder[stage]!, move.groups)!;
      const ids: number[] = [];
      for (const shape of shapes) {
        const meld: Meld = { ...shape, id: next.nextMeldId++, owner: seat };
        next.melds.push(meld);
        ids.push(meld.id);
        for (const card of shape.cards) removeFromHand(card);
      }
      p.laid = true;
      events.push({ type: 'laid', seat, stage, melds: ids });
      if (p.hand.length === 0) endHand(next, seat, events);
      return { state: next, events };
    }

    case 'hit': {
      const index = next.melds.findIndex((m) => m.id === move.meld);
      const meld = next.melds[index]!;
      const end = move.end ?? hitEnds(meld, move.card)[0] ?? null;
      next.melds[index] = applyHit(meld, move.card, end);
      removeFromHand(move.card);
      events.push({ type: 'hit', seat, meld: meld.id, card: move.card, owner: meld.owner });
      if (p.hand.length === 0) endHand(next, seat, events);
      return { state: next, events };
    }

    case 'save':
      removeFromHand(move.card);
      p.saved = move.card;
      p.savedUsed = true;
      events.push({ type: 'saved', seat, card: move.card });
      break;

    case 'discard': {
      removeFromHand(move.card);
      next.discard.push(move.card);
      let target: SeatId | null = null;
      if (isSkip(move.card)) {
        target = move.target ?? skipTargets(next, seat)[0] ?? null;
        if (target !== null) next.players[target]!.skip = true;
      }
      events.push({ type: 'discarded', seat, card: move.card, target });
      if (p.hand.length === 0) {
        endHand(next, seat, events);
        return { state: next, events };
      }
      break;
    }
  }

  // Zug zu Ende (Abwurf oder Merkplatz): Stapel prüfen, dann der Nächste.
  if (next.deck.length === 0) {
    if (next.reshuffled || next.discard.length < 2) {
      endHand(next, null, events);
      return { state: next, events };
    }
    const rng = new Rng(next.rng!);
    const top = next.discard.pop()!;
    next.deck = rng.shuffle(next.discard);
    next.discard = [top];
    next.rng = rng.state;
    next.reshuffled = true;
    events.push({ type: 'reshuffled' });
  }
  advanceTurn(next, events);
  return { state: next, events };
}

function endHand(state: TenStagesState, out: SeatId | null, events: GameEvent[]): void {
  const points = state.players.map((p) => p.hand.reduce((s, id) => s + penaltyOf(id), 0) + (p.saved !== null ? penaltyOf(p.saved) : 0));
  const stage = state.players.map((p) => currentStage(state, p));
  const advanced = state.players.map((p) => p.laid);
  state.players.forEach((p, s) => {
    p.score += points[s]!;
    if (p.laid && stage[s] !== null && !p.cleared.includes(stage[s]!)) p.cleared.push(stage[s]!);
    p.ready = false;
  });
  const rest = state.players.map((p) => {
    const counts = [0, 0, 0, 0];
    for (const id of [...p.hand, ...(p.saved !== null ? [p.saved] : [])]) counts[[5, 10, 15, 25].indexOf(penaltyOf(id))]!++;
    return counts;
  });
  state.lastHand = { hand: state.hand, out, points, stage, advanced, rest };
  const finished = state.players.some((p) => p.cleared.length >= state.ladder.length);
  const over = state.options.length === 'hands' ? state.hand >= state.ladder.length : finished || state.hand >= state.maxHands;
  state.phase = over ? 'gameEnd' : 'handEnd';
  events.push({ type: 'handEnd', out, points, advanced });
}

export function result(state: TenStagesState): Result | null {
  if (state.phase !== 'gameEnd') return null;
  return { kind: 'win', winners: ranking(state)[0]! };
}

/** Rangfolge: mehr geschaffte Stufen, dann weniger Punkte. Gleichstand teilt sich den Platz. */
export function ranking(state: Pick<TenStagesState, 'players'>): SeatId[][] {
  const seats = state.players.map((_, s) => s);
  seats.sort((a, b) => state.players[b]!.cleared.length - state.players[a]!.cleared.length || state.players[a]!.score - state.players[b]!.score);
  const groups: SeatId[][] = [];
  for (const s of seats) {
    const last = groups[groups.length - 1];
    const ref = last ? state.players[last[0]!]! : null;
    if (ref && ref.cleared.length === state.players[s]!.cleared.length && ref.score === state.players[s]!.score) last!.push(s);
    else groups.push([s]);
  }
  return groups;
}

/** Bei Zeitablauf: vom Stapel ziehen, Stufe auslegen, wenn sie da ist, sonst die teuerste Karte abwerfen. */
export function timeoutMove(state: TenStagesState, seat: SeatId): TenStagesMove {
  const moves = legalMoves(state, seat);
  if (state.phase === 'handEnd') return { type: 'ready' };
  if (state.step === 'choose') return moves[0]!;
  if (state.step === 'draw') return { type: 'draw', from: 'deck' };
  const lay = moves.find((m) => m.type === 'lay');
  if (lay) return lay;
  const discards = moves.filter((m): m is Extract<TenStagesMove, { type: 'discard' }> => m.type === 'discard');
  const nonJoker = discards.filter((m) => !isJoker(m.card));
  const pool = nonJoker.length ? nonJoker : discards;
  return pool.reduce((best, m) => (penaltyOf(m.card) > penaltyOf(best.card) ? m : best), pool[0]!);
}

// ── Sicht ────────────────────────────────────────────────────────────────────

export interface ViewPlayer extends Omit<PlayerState, 'hand' | 'saved'> {
  /** Nur die eigene Hand, sonst null. */
  hand: number[] | null;
  handCount: number;
  /** Nur der eigene Merkplatz, sonst null. */
  saved: number | null;
  hasSaved: boolean;
}

export interface TenStagesView extends Omit<TenStagesState, 'players' | 'deck' | 'discard' | 'rng'> {
  players: ViewPlayer[];
  deckCount: number;
  discardTop: number | null;
  discardCount: number;
  rng: null;
}

export function playerView(state: TenStagesState, seat: SeatId | 'spectator'): TenStagesView {
  const { players, deck, discard, rng: _rng, ...rest } = state;
  return {
    ...rest,
    options: { ...state.options },
    ladder: state.ladder.map((stage) => stage.map((q) => ({ ...q }))),
    melds: state.melds.map((m) => ({ ...m, cards: [...m.cards] })),
    players: players.map((p, s) => ({
      ...p,
      cleared: [...p.cleared],
      hand: s === seat ? [...p.hand] : null,
      handCount: p.hand.length,
      saved: s === seat ? p.saved : null,
      hasSaved: p.saved !== null,
    })),
    deckCount: deck.length,
    discardTop: discard.length ? discard[discard.length - 1]! : null,
    discardCount: discard.length,
    lastHand: state.lastHand ? { ...state.lastHand } : null,
    rng: null,
  };
}

export function eventView(event: GameEvent, seat: SeatId | 'spectator'): GameEvent | null {
  if ((event.type === 'drew' && event.from !== 'discard') || event.type === 'saved') {
    if (event.seat === seat) return event;
    const { card: _card, ...rest } = event;
    return rest;
  }
  return event;
}

/** Karten, die der Platz nicht sieht: fremde Hände und Merkplätze, Stapel und Ablage unter der obersten Karte. */
export function unknownCards(view: TenStagesView): number[] {
  const known = new Set<number>();
  for (const p of view.players) {
    if (p.hand) for (const id of p.hand) known.add(id);
    if (p.saved !== null) known.add(p.saved);
  }
  if (view.discardTop !== null) known.add(view.discardTop);
  for (const m of view.melds) for (const id of m.cards) known.add(id);
  return allCardIds().filter((id) => !known.has(id));
}

export function sampleHidden(view: TenStagesView, seat: SeatId, rng: Rng): TenStagesState {
  const pool = rng.shuffle(unknownCards(view));
  const players: PlayerState[] = view.players.map((p, s) => {
    const { handCount: _c, hasSaved, hand, saved, ...rest } = p;
    return {
      ...rest,
      cleared: [...p.cleared],
      hand: s === seat && hand ? [...hand] : pool.splice(0, p.handCount),
      saved: s === seat ? saved : hasSaved ? pool.pop()! : null,
    };
  });
  const below = pool.splice(0, Math.max(0, view.discardCount - 1));
  const { deckCount: _d, discardTop, discardCount: _dc, players: _p, rng: _r, ...rest } = view;
  return {
    ...rest,
    options: { ...view.options },
    ladder: view.ladder.map((stage) => stage.map((q) => ({ ...q }))),
    melds: view.melds.map((m) => ({ ...m, cards: [...m.cards] })),
    players,
    deck: pool,
    discard: discardTop === null ? below : [...below, discardTop],
    lastHand: view.lastHand ? { ...view.lastHand } : null,
    rng: rng.state,
  };
}

