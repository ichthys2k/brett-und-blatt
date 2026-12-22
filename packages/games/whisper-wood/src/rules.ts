import { decodeLearnOption, sameValue, type GameEvent, type LearnItem, learnOptionSpec, mathToPlain, type MoveResult, type Options, type Result, Rng, type RngState, type SeatId } from '@brett-und-blatt/engine';
import { CASTLE, NODES, TREE_COUNT, TREE_FIELDS, VILLAGE, reachable } from './board';

/**
 * Flüsterwald – Würfel- und Merkspiel im Narrenhof-Königreich (eigene Fassung in der Art von
 * „Sagaland“, Plan in docs/spiele/fluesterwald.md).
 *
 * Die Königin hat 13 Dinge im Wald verloren, unter jedem Baum liegt eines. Wer dran ist, würfelt
 * mit zwei Würfeln und zieht für jeden Würfel getrennt, jeder Teilzug ohne umzukehren. Endet ein
 * Teilzug auf einem Baumfeld, schaut man heimlich unter den Baum; auf einer fremden Figur schickt
 * man sie ins Dorf. Ein Pasch erlaubt statt des Ziehens einen Zauber. Am Schlosstor meldet man,
 * unter welchem Baum liegt, was die oberste Wunschkarte zeigt. Wer zuerst genug Karten hat, gewinnt.
 */

export const WOOD_LEARN_MIN = TREE_COUNT;
export const WOOD_LEARN_KINDS = ['term', 'pair'] as const;
export const learnOption = learnOptionSpec(WOOD_LEARN_KINDS, WOOD_LEARN_MIN);

export interface OwnWoodItem {
  /** Begriff (bzw. bei Paaren Seite B) – erscheint unter dem Baum. */
  label: string;
  /** Erklärung (bzw. bei Paaren Seite A) – erscheint auf der Wunschkarte im Schloss. */
  clue: string;
  /** Optionales Emoji oder Bild aus der Notiz. */
  /** Bild zum gesuchten Begriff (Emoji, Zeichnung oder Bilddatei). */
  image?: string;
  /** Bild, das zur Erklärung gehört (Teil der Frage): steht auch auf der Wunschkarte. */
  clueImage?: string;
  /** Karteikarten-ID für den Lernstand. */
  row: string;
}

/** Liest eigene Begriffe oder Paare als Dinge für die 13 Bäume. */
export function woodItemsFromLearn(items: readonly LearnItem[]): OwnWoodItem[] {
  const seen = new Set<string>();
  const out: OwnWoodItem[] = [];
  for (const item of items) {
    let label = '';
    let clue = '';
    let image: string | undefined;
    let clueImage: string | undefined;
    if (item.kind === 'term') {
      label = item.term.trim();
      clue = (item.explanation ?? item.hints[0] ?? item.term).trim();
      image = item.image?.trim() || undefined;
    } else if (item.kind === 'pair') {
      label = item.b.trim();
      clue = item.a.trim();
      clueImage = item.image?.trim() || undefined;
    } else {
      continue;
    }
    const key = label.toLowerCase();
    if (!label || !clue || seen.has(key)) continue;
    seen.add(key);
    out.push({ label, clue, ...(image ? { image } : {}), ...(clueImage ? { clueImage } : {}), row: item.id });
  }
  return out;
}

/** Die 13 verlorenen Dinge der Königin (Entscheidung Cornelius, 22.11.2026). */
export const ITEMS = [
  'crown',
  'key',
  'lute',
  'wand',
  'spoon',
  'glasses',
  'bell',
  'spyglass',
  'quill',
  'lantern',
  'ring',
  'musicbox',
  'honey',
] as const;
export type Item = (typeof ITEMS)[number];

export const ITEM_NAMES: Record<Item, string> = {
  crown: 'Krone',
  key: 'Schlüssel',
  lute: 'Laute',
  wand: 'Zauberstab',
  spoon: 'Kochlöffel',
  glasses: 'Brille',
  bell: 'Glocke',
  spyglass: 'Fernrohr',
  quill: 'Schreibfeder',
  lantern: 'Laterne',
  ring: 'Ring',
  musicbox: 'Spieluhr',
  honey: 'Honigtopf',
};

/** Verdeckte Karte bzw. unbekannter Baum in einer Sicht. */
export const HIDDEN = '?';

/** Spätestens nach so vielen Runden läutet die Abendglocke: Dann gewinnt, wer die meisten Karten hat. */
export const MAX_ROUNDS = 60;

export type Phase = 'roll' | 'move' | 'guess';

export interface WoodState {
  seats: number;
  /** Was unter jedem Baum liegt; in Sichten nur gefundene und selbst gesehene, sonst null. */
  trees: (Item | null)[];
  /** Offen aufgedeckte (gefundene) Bäume. */
  found: boolean[];
  /** Was jeder Platz unter welchem Baum gesehen hat (in Sichten nur der eigene Platz). */
  known: (Item | null)[][];
  /** In welcher Runde der Platz das Wissen zuletzt bekommen hat (für Bots, die vergessen). */
  knownAt: (number | null)[][];
  /** Öffentlich: Wer schon einmal unter welchen Baum geschaut hat. */
  peeked: SeatId[][];
  /** Stapel der Wunschkarten; die erste ist offen (gesucht). In Sichten sind die übrigen verdeckt. */
  wishes: (Item | typeof HIDDEN)[];
  /** Feld je Platz. */
  pos: number[];
  /** Gewürfelte Augen dieses Zugs, sonst null. */
  dice: [number, number] | null;
  /** Würfel, die noch gezogen werden dürfen. */
  left: number[];
  phase: Phase;
  turn: SeatId;
  round: number;
  cards: Item[][];
  /** Karten zum Sieg. */
  target: number;
  /** Wirbelwind: Nach jeder gewonnenen Karte tauschen zwei ungefundene Bäume den Platz. */
  wind: boolean;
  /** Falscher Tipp: zurück ins Dorf (true) oder am Schlosstor bleiben. */
  wrongToVillage: boolean;
  /** Merkzettel: Die Oberfläche zeigt Gesehenes dauerhaft (Option für Kinder, ändert keine Regel). */
  memo: boolean;
  /** Wie lange die Oberfläche einen Blick unter den Baum zeigt (Sekunden). */
  peekSeconds: number;
  /** Zuletzt vom Wirbelwind getauschte Bäume (für die Animation). */
  lastWind: [number, number] | null;
  winners: SeatId[] | null;
  rng: RngState;
  /** Eigener Lernstoff (#1138): Name, Zuordnung der 13 Dinge (in Sichten nur Gesehenes + Erklärung der aktuellen Wunschkarte) und Lernstand. */
  own?: string;
  ownItems?: Partial<Record<Item, OwnWoodItem>>;
  learned?: { row: string; seat: SeatId; sure: boolean }[];
}

export type WoodMove =
  | { type: 'roll' }
  | { type: 'step'; die: number; to: number }
  | { type: 'skip' }
  | { type: 'magic'; kind: 'castle' }
  | { type: 'magic'; kind: 'shuffle' }
  | { type: 'magic'; kind: 'tree'; tree: number }
  | { type: 'guess'; tree: number }
  | { type: 'wait' };

export function parseTarget(value: unknown): number {
  const n = Number(value);
  return n >= 2 && n <= 5 ? n : 3;
}

export function setup(seats: number, options: Options, seed: string): WoodState {
  const count = Math.max(2, Math.min(6, Number(seats) || 2));
  const rng = Rng.fromSeed(seed);
  const trees = rng.shuffle([...ITEMS]);
  const wishes = rng.shuffle([...ITEMS]);

  const decoded = decodeLearnOption(options.lern, WOOD_LEARN_MIN);
  const ownPool =
    decoded && (WOOD_LEARN_KINDS as readonly string[]).includes(decoded.kind)
      ? woodItemsFromLearn(decoded.items)
      : [];
  const ownSelected = ownPool.length >= WOOD_LEARN_MIN ? rng.shuffle(ownPool).slice(0, TREE_COUNT) : null;
  const ownItems: Partial<Record<Item, OwnWoodItem>> | undefined = ownSelected
    ? Object.fromEntries(ITEMS.map((item, i) => [item, ownSelected[i]!]))
    : undefined;

  return {
    seats: count,
    trees,
    found: trees.map(() => false),
    known: Array.from({ length: count }, () => trees.map(() => null)),
    knownAt: Array.from({ length: count }, () => trees.map(() => null)),
    peeked: trees.map(() => []),
    wishes,
    pos: Array.from({ length: count }, () => VILLAGE),
    dice: null,
    left: [],
    phase: 'roll',
    turn: 0,
    round: 1,
    cards: Array.from({ length: count }, () => []),
    target: parseTarget(options.target),
    wind: options.wind !== 'off',
    wrongToVillage: options.wrong !== 'stay',
    memo: options.memo === 'on',
    peekSeconds: options.peek === '2' ? 2 : options.peek === '5' ? 5 : 3,
    lastWind: null,
    winners: null,
    rng: rng.state,
    ...(ownItems && decoded ? { own: decoded.name, ownItems, learned: [] } : {}),
  };
}

/** Anzeigename eines Dings unter dem Baum (eigener Begriff oder Standardname). */
export function itemLabel(state: Pick<WoodState, 'ownItems'>, item: Item): string {
  // Für Status- und Zugtexte: Formeln als lesbarer Text (#1181)
  return mathToPlain(state.ownItems?.[item]?.label || ITEM_NAMES[item]);
}

/** Gesuchte Erklärung auf der Wunschkarte (bei eigenem Stoff die Erklärung, sonst Standardname). */
export function itemClue(state: Pick<WoodState, 'ownItems'>, item: Item): string {
  return mathToPlain(state.ownItems?.[item]?.clue || ITEM_NAMES[item]);
}

/** Für den Karteikasten (#1138): jede Meldung am Schloss meldet das gesuchte Ding als sicher/unsicher. */
export function learningReport(state: WoodState, seat: SeatId): { row: string; sure: boolean }[] {
  return (state.learned ?? []).filter((l) => l.seat === seat).map((l) => ({ row: l.row, sure: l.sure }));
}

/** Die gesuchte (oberste) Wunschkarte. */
export function wanted(state: Pick<WoodState, 'wishes'>): Item | null {
  const top = state.wishes[0];
  return top === undefined || top === HIDDEN ? null : top;
}

export function isDouble(state: Pick<WoodState, 'dice' | 'left'>): boolean {
  return state.dice !== null && state.dice[0] === state.dice[1] && state.left.length === 2;
}

/** Freie Baumfelder (kein anderer steht darauf) für den Zauber „zum Baum“. */
function freeTreeFields(state: WoodState, seat: SeatId): number[] {
  return TREE_FIELDS.filter((field) => state.pos[seat] !== field);
}

export function currentPlayers(state: WoodState): SeatId[] {
  return state.winners === null ? [state.turn] : [];
}

/** Ziele eines Teilzugs mit diesem Würfel. */
export function stepTargets(state: WoodState, seat: SeatId, die: number): number[] {
  return reachable(state.pos[seat]!, die);
}

export function legalMoves(state: WoodState, seat: SeatId): WoodMove[] {
  if (state.winners !== null || seat !== state.turn) return [];
  if (state.phase === 'roll') return [{ type: 'roll' }];
  if (state.phase === 'guess') {
    const moves: WoodMove[] = [];
    state.found.forEach((found, tree) => {
      if (!found) moves.push({ type: 'guess', tree });
    });
    moves.push({ type: 'wait' });
    return moves;
  }
  const moves: WoodMove[] = [];
  for (const die of new Set(state.left)) {
    for (const to of stepTargets(state, seat, die)) moves.push({ type: 'step', die, to });
  }
  if (isDouble(state)) {
    if (state.pos[seat] !== CASTLE) moves.push({ type: 'magic', kind: 'castle' });
    for (const field of freeTreeFields(state, seat)) {
      const tree = NODES[field]!.tree!;
      if (!state.found[tree]) moves.push({ type: 'magic', kind: 'tree', tree });
    }
    if (state.wishes.length > 1) moves.push({ type: 'magic', kind: 'shuffle' });
  }
  if (moves.length === 0) moves.push({ type: 'skip' });
  return moves;
}

function sameMove(a: WoodMove, b: WoodMove): boolean {
  return sameValue(a, b);
}

/** Weiter zum nächsten Platz; nach dem letzten beginnt eine neue Runde (mit Abendglocke). */
function endTurn(state: WoodState, events: GameEvent[]): WoodState {
  const turn = (state.turn + 1) % state.seats;
  const round = turn === 0 ? state.round + 1 : state.round;
  const next: WoodState = { ...state, turn, round, dice: null, left: [], phase: 'roll' };
  if (round > MAX_ROUNDS) return finishByCards(next, events, 'Abendglocke');
  return next;
}

/** Ende ohne Zielzahl: Wer die meisten Karten hat, gewinnt (bei 0 Karten für alle unentschieden). */
function finishByCards(state: WoodState, events: GameEvent[], reason: string): WoodState {
  const best = Math.max(...state.cards.map((c) => c.length));
  const winners = best === 0 ? [] : state.cards.flatMap((c, seat) => (c.length === best ? [seat] : []));
  events.push({ type: 'over', reason, winners });
  return { ...state, winners, phase: 'roll', dice: null, left: [] };
}

/** Der Platz schaut unter einen Baum (falls er nicht schon offen ist). */
function peek(state: WoodState, seat: SeatId, tree: number, events: GameEvent[]): WoodState {
  if (state.found[tree]) return state;
  const item = state.trees[tree]!;
  const known = state.known.map((list, s) => (s === seat ? list.map((k, t) => (t === tree ? item : k)) : list));
  const knownAt = state.knownAt.map((list, s) => (s === seat ? list.map((k, t) => (t === tree ? state.round : k)) : list));
  const peeked = state.peeked.map((list, t) => (t === tree && !list.includes(seat) ? [...list, seat] : list));
  events.push({ type: 'peeked', seat, tree, item });
  return { ...state, known, knownAt, peeked };
}

/** Figur auf ein Feld setzen: Wer dort steht, muss ins Dorf (außer im Dorf selbst). */
function place(state: WoodState, seat: SeatId, to: number, events: GameEvent[]): WoodState {
  const pos = [...state.pos];
  pos[seat] = to;
  if (to !== VILLAGE) {
    pos.forEach((field, other) => {
      if (other !== seat && field === to) {
        pos[other] = VILLAGE;
        events.push({ type: 'sentHome', seat: other, by: seat, from: to });
      }
    });
  }
  return { ...state, pos };
}

/** Nach dem Ankommen auf einem Feld: am Schlosstor melden, auf einem Baumfeld schauen. */
function arrive(state: WoodState, seat: SeatId, events: GameEvent[]): WoodState {
  const field = state.pos[seat]!;
  if (field === CASTLE) {
    events.push({ type: 'atCastle', seat });
    return { ...state, phase: 'guess', left: [] };
  }
  const tree = NODES[field]!.tree;
  if (tree !== null) return peek(state, seat, tree, events);
  return state;
}

function nextWish(state: WoodState): WoodState {
  return { ...state, wishes: state.wishes.slice(1) };
}

/** Wirbelwind: zwei ungefundene Bäume tauschen sichtbar den Platz, das Wissen wandert mit. */
function blow(state: WoodState, events: GameEvent[]): WoodState {
  const open = state.found.flatMap((f, t) => (f ? [] : [t]));
  if (!state.wind || open.length < 2) return { ...state, lastWind: null };
  const rng = new Rng(state.rng);
  const a = open.splice(rng.int(open.length), 1)[0]!;
  const b = open[rng.int(open.length)]!;
  const swap = <T>(list: T[]): T[] => list.map((v, t) => (t === a ? list[b]! : t === b ? list[a]! : v));
  events.push({ type: 'wind', trees: [a, b] });
  return {
    ...state,
    trees: swap(state.trees),
    known: state.known.map(swap),
    knownAt: state.knownAt.map(swap),
    peeked: swap(state.peeked),
    lastWind: [a, b],
    rng: rng.state,
  };
}

export function applyMove(state: WoodState, seat: SeatId, move: WoodMove): MoveResult<WoodState> {
  if (!legalMoves(state, seat).some((m) => sameMove(m, move))) throw new Error('Unzulässiger Zug');
  const events: GameEvent[] = [];

  switch (move.type) {
    case 'roll': {
      const rng = new Rng(state.rng);
      const dice: [number, number] = [rng.int(6) + 1, rng.int(6) + 1];
      events.push({ type: 'rolled', seat, dice });
      return { state: { ...state, dice, left: [...dice], phase: 'move', lastWind: null, rng: rng.state }, events };
    }
    case 'skip':
      events.push({ type: 'stuck', seat });
      return { state: endTurn(state, events), events };
    case 'step': {
      const from = state.pos[seat]!;
      const left = [...state.left];
      left.splice(left.indexOf(move.die), 1);
      events.push({ type: 'moved', seat, from, to: move.to, die: move.die });
      let next = place({ ...state, left }, seat, move.to, events);
      next = arrive(next, seat, events);
      if (next.phase === 'guess') return { state: next, events };
      if (next.left.length === 0) return { state: endTurn(next, events), events };
      return { state: next, events };
    }
    case 'magic': {
      events.push({ type: 'magic', seat, kind: move.kind });
      if (move.kind === 'shuffle') {
        const [top, ...rest] = state.wishes;
        events.push({ type: 'wishShuffled', item: top });
        return { state: endTurn({ ...state, wishes: [...rest, top!] }, events), events };
      }
      const to = move.kind === 'castle' ? CASTLE : TREE_FIELDS[move.tree]!;
      events.push({ type: 'moved', seat, from: state.pos[seat]!, to, magic: true });
      let next = place({ ...state, left: [] }, seat, to, events);
      next = arrive(next, seat, events);
      if (next.phase === 'guess') return { state: next, events };
      return { state: endTurn(next, events), events };
    }
    case 'wait':
      events.push({ type: 'waited', seat });
      return { state: endTurn(state, events), events };
    case 'guess': {
      const item = wanted(state)!;
      const correct = state.trees[move.tree] === item;
      const row = state.ownItems?.[item]?.row;
      const learned = row && state.learned ? { learned: [...state.learned, { row, seat, sure: correct }] } : {};
      if (!correct) {
        // Nur die Meldende sieht, was wirklich darunter liegt.
        let next = peek({ ...state, ...learned }, seat, move.tree, events);
        events.push({ type: 'guessed', seat, tree: move.tree, correct: false, item });
        events.push({ type: 'missed', seat });
        if (state.wrongToVillage) next = place(next, seat, VILLAGE, events);
        return { state: endTurn(next, events), events };
      }
      events.push({ type: 'guessed', seat, tree: move.tree, correct: true, item });
      events.push({ type: 'found', seat, tree: move.tree, item });
      const found = state.found.map((f, t) => f || t === move.tree);
      const cards = state.cards.map((c, s) => (s === seat ? [...c, item] : c));
      let next: WoodState = nextWish({ ...state, ...learned, found, cards });
      if (cards[seat]!.length >= state.target) {
        events.push({ type: 'win', seat });
        return { state: { ...next, winners: [seat], phase: 'roll', dice: null, left: [] }, events };
      }
      if (next.wishes.length === 0) return { state: finishByCards(next, events, 'Alle Dinge gefunden'), events };
      next = blow(next, events);
      return { state: endTurn(next, events), events };
    }
  }
}

/** Bei Zeitablauf: würfeln, sonst der erste Teilzug, am Schlosstor warten. */
export function timeoutMove(state: WoodState, seat: SeatId): WoodMove {
  const moves = legalMoves(state, seat);
  if (state.phase === 'guess') return { type: 'wait' };
  return moves.find((m) => m.type === 'step') ?? moves[0]!;
}

export function playerView(state: WoodState, seat: SeatId | 'spectator'): WoodState {
  const own = (s: number) => seat !== 'spectator' && s === seat;
  const trees = state.trees.map((item, t) =>
    state.found[t] || (seat !== 'spectator' && state.known[seat]?.[t] === item) ? item : null,
  );
  let ownItems: Partial<Record<Item, OwnWoodItem>> | undefined;
  if (state.ownItems) {
    ownItems = {};
    const revealed = new Set<Item>();
    for (const item of trees) if (item) revealed.add(item);
    for (const list of state.cards) for (const item of list) revealed.add(item);
    for (const item of revealed) {
      const entry = state.ownItems[item];
      if (entry) ownItems[item] = entry;
    }
    const topWish = state.wishes[0];
    if (topWish && topWish !== HIDDEN && !revealed.has(topWish)) {
      const entry = state.ownItems[topWish];
      // Für die aktuelle Wunschkarte nur die Erklärung zeigen, nicht den gesuchten Begriff.
      if (entry) ownItems[topWish] = { label: '', clue: entry.clue, ...(entry.clueImage ? { clueImage: entry.clueImage } : {}), row: '' };
    }
  }
  return {
    ...state,
    ...(state.ownItems ? { ownItems } : {}),
    trees,
    known: state.known.map((list, s) => (own(s) ? list : list.map(() => null))),
    knownAt: state.knownAt.map((list, s) => (own(s) ? list : list.map(() => null))),
    wishes: state.wishes.map((item, i) => (i === 0 ? item : HIDDEN)),
    rng: [0, 0, 0, 0],
  };
}

/** Alles Unbekannte zufällig auffüllen: ungesehene Dinge auf ungesehene Bäume, verdeckte Wunschkarten mischen. */
export function sampleHidden(view: WoodState, seat: SeatId, rng: Rng): WoodState {
  const placed = new Set(view.trees.filter((t): t is Item => t !== null));
  const unplaced = rng.shuffle(ITEMS.filter((item) => !placed.has(item)));
  const trees = view.trees.map((item) => item ?? unplaced.pop()!);
  // Im Stapel liegen genau die noch nicht gefundenen Dinge.
  const top = view.wishes[0];
  const won = new Set(view.cards.flat());
  const rest = rng.shuffle(ITEMS.filter((item) => !won.has(item) && item !== top));
  const wishes = top === undefined ? [] : [top, ...rest];
  const known = view.known.map((list, s) => (s === seat ? list : list.map(() => null)));
  return { ...view, trees, wishes, known, rng: rng.state };
}

/** Andere erfahren nur, dass jemand geschaut hat – nicht, was darunter lag. */
export function eventView(event: GameEvent, seat: SeatId | 'spectator'): GameEvent | null {
  if (event.type === 'peeked' && event.seat !== seat) {
    const { item: _item, ...rest } = event;
    return rest;
  }
  return event;
}

export function result(state: WoodState): Result | null {
  if (state.winners === null) return null;
  if (state.winners.length === 0) return { kind: 'draw' };
  return { kind: 'win', winners: state.winners };
}

/** Wie viele Bäume sind noch zugedeckt? */
export function hiddenTreeCount(state: WoodState): number {
  return TREE_COUNT - state.found.filter(Boolean).length;
}
