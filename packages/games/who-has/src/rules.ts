/*
 * Wer hat …? – die Klassenkette (#1365).
 *
 * Aus Frage-Antwort-Paaren entsteht eine geschlossene Kette: Karte j trägt die Antwort ihres Paares und die Frage des nächsten
 * Paares („Ich habe 3/4. Wer hat 0,25 + 0,5?“). Die erste Frage steht auf der Tafel. Wer die gesuchte Antwort hat, tippt seine
 * Karte an; dann gilt deren Frage. Die Kette läuft einmal durch, gemessen wird die gemeinsame Zeit. Falsches Antippen kostet
 * Strafsekunden, niemand scheidet aus. Alle Plätze sind gleichzeitig dran; die Uhr tickt als Systemzug im Sekundentakt.
 *
 * Verdeckt ist, wer welche Karte hat: Die Sicht zeigt die eigene Hand und die schon gelegte Kette. Bots melden sich mit
 * `botClaim`: Der Zug markiert den Platz als Bot; passt dessen Karte, gilt sie als angetippt. Markierte Bots sind nur noch dran,
 * wenn sie die gesuchte Karte halten (sonst müsste jeder Bot ständig einen Zug erfinden).
 */
import { decodeLearnOption, learnOptionSpec, Rng, type Actor, type GameEvent, type MoveResult, type Options, type OptionSpec, type Result, type SeatId, type TimePresets } from '@brett-und-blatt/engine';

export const WHO_HAS_LEARN_MIN = 8;
export const learnOption = learnOptionSpec(['pair'], WHO_HAS_LEARN_MIN);

/** Höchstens so viele Karten hat eine Kette. */
export const MAX_CARDS = 60;
/** Nach so vielen Sekunden bricht die Partie ab (Schutz vor liegengelassenen Räumen). */
export const MAX_SECONDS = 1800;
export const TICK_MS = 1000;

export interface ChainCard {
  /** Nummer der Karte; unabhängig von ihrer Stelle in der Kette, damit sie nichts verrät. */
  id: number;
  answer: string;
  /** Die Frage, die der nächsten Karte gestellt wird; leer bei der letzten Karte. */
  ask: string;
  /** Bild zu dieser Frage (Zeichnung, Bilddatei oder Emoji). */
  askImage?: string;
  owner: SeatId;
  /** Karteikarte bei eigenem Lernstoff. */
  row?: string;
}

export interface WhoHasState {
  seats: number;
  /** Name des Stoffs. */
  name: string;
  own: boolean;
  /** Erste Frage (steht auf der Tafel). */
  start: string;
  startImage?: string;
  /** Die Karten in der Reihenfolge der Kette. */
  cards: ChainCard[];
  /** Zahl der schon gelegten Karten = Stelle der gesuchten. */
  next: number;
  claimers: SeatId[];
  botSeats: boolean[];
  seconds: number;
  wrongTaps: number;
  /** Strafsekunden je falschem Tippen. */
  penalty: number;
  wrong: number[];
  right: number[];
  learned: { row: string; seat: SeatId; sure: boolean }[];
  over: 'done' | 'timeout' | null;
}

export type WhoHasMove = { type: 'claim'; card: number } | { type: 'botClaim' } | { type: 'tick' };

export interface WhoHasView {
  seats: number;
  name: string;
  own: boolean;
  start: string;
  startImage?: string;
  total: number;
  /** Die schon gelegten Karten in Kettenreihenfolge. */
  chain: { id: number; answer: string; ask: string; askImage?: string; seat: SeatId }[];
  /** Die gesuchte Frage; null, wenn die Kette durch ist. */
  current: string | null;
  /** Bild zur gesuchten Frage. */
  currentImage?: string;
  /** Eigene, noch nicht gelegte Karten. */
  hand: { id: number; answer: string; ask: string; askImage?: string }[];
  /** Karten, die je Platz noch nicht gelegt sind. */
  left: number[];
  botSeats: boolean[];
  seconds: number;
  wrongTaps: number;
  penalty: number;
  wrong: number[];
  right: number[];
  learned: { row: string; seat: SeatId; sure: boolean }[];
  over: 'done' | 'timeout' | null;
}

/** Gemeinsame Zeit in Sekunden: gelaufene Zeit plus Strafsekunden. */
export const elapsedSeconds = (s: { seconds: number; wrongTaps: number; penalty: number }): number => s.seconds + s.wrongTaps * s.penalty;

export function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- Stoff

export interface ChainItem {
  id: string;
  /** Frage; die Antwort steht auf der Karte. */
  q: string;
  a: string;
  /** Bild zur Frage. */
  image?: string;
  row?: string;
}

const norm = (text: string): string => text.replace(/\s+/g, ' ').trim().toLowerCase();

/** Entfernt Paare ohne Text und solche, deren Antwort oder Frage schon vorkommt (sonst wäre die Kette nicht eindeutig). */
export function usableItems(items: readonly ChainItem[]): ChainItem[] {
  const answers = new Set<string>();
  const questions = new Set<string>();
  const out: ChainItem[] = [];
  for (const item of items) {
    const a = norm(item.a);
    // Gleiche Frage mit anderem Bild ist eine andere Frage („Wie spät ist es?“).
    const q = norm(item.q);
    const asked = item.image ? `${q} ${item.image}` : q;
    if (!a || !q || a === q || answers.has(a) || questions.has(asked)) continue;
    answers.add(a);
    questions.add(asked);
    out.push(item);
  }
  return out;
}

export type CalcTopic = 'plus100' | 'times' | 'mix';

/** Kopfrechenaufgaben mit lauter verschiedenen Ergebnissen, wenn kein eigener Stoff gewählt ist. */
export function calcItems(topic: CalcTopic, rng: Rng, want: number): ChainItem[] {
  const out: ChainItem[] = [];
  const answers = new Set<number>();
  const questions = new Set<string>();
  for (let attempt = 0; attempt < 4000 && out.length < want; attempt++) {
    let q: string;
    let value: number;
    const kind = topic === 'plus100' ? rng.int(2) : topic === 'times' ? 2 + rng.int(2) : rng.int(4);
    if (kind === 0) {
      const a = 5 + rng.int(80);
      const b = 5 + rng.int(Math.max(1, 100 - a - 4));
      q = `${a} + ${b}`;
      value = a + b;
    } else if (kind === 1) {
      const a = 20 + rng.int(81);
      const b = 3 + rng.int(a - 4);
      q = `${a} − ${b}`;
      value = a - b;
    } else if (kind === 2) {
      const a = 2 + rng.int(topic === 'mix' ? 14 : 9);
      const b = 2 + rng.int(topic === 'mix' ? 14 : 9);
      q = `${a} · ${b}`;
      value = a * b;
    } else {
      const b = 2 + rng.int(topic === 'mix' ? 14 : 9);
      const r = 2 + rng.int(topic === 'mix' ? 14 : 9);
      q = `${b * r} : ${b}`;
      value = r;
    }
    if (answers.has(value) || questions.has(q)) continue;
    answers.add(value);
    questions.add(q);
    out.push({ id: `rechnen-${out.length}`, q, a: String(value) });
  }
  return out;
}

/** Baut aus den Paaren eine Kette: Karte j trägt die Antwort von Paar j und die Frage von Paar j+1. */
export function buildChain(items: readonly ChainItem[], seats: number, rng: Rng): { start: string; startImage?: string; cards: ChainCard[] } {
  const order = rng.shuffle(items);
  // Ausweis der Karten (unabhängig von der Stelle in der Kette) und Verteilung: möglichst gleich viele je Platz.
  const ids = rng.shuffle(order.map((_, i) => i));
  const holders = rng.shuffle(Array.from({ length: seats }, (_, s) => s));
  const owners = order.map((_, i) => holders[i % seats]!);
  const shuffledOwners = rng.shuffle(owners);
  const cards = order.map((item, j): ChainCard => ({
    id: ids[j]!,
    answer: item.a,
    ask: order[j + 1]?.q ?? '',
    ...(order[j + 1]?.image ? { askImage: order[j + 1]!.image } : {}),
    owner: shuffledOwners[j]!,
    ...(item.row ? { row: item.row } : {}),
  }));
  return { start: order[0]?.q ?? '', ...(order[0]?.image ? { startImage: order[0].image } : {}), cards };
}

// ---------------------------------------------------------------- Optionen

export const options: OptionSpec[] = [
  {
    id: 'perSeat',
    label: 'Karten je Platz',
    description: 'Bei mehr Karten als Kindern bekommen manche zwei oder drei.',
    choices: [
      { value: '1', label: 'Eine' },
      { value: '2', label: 'Zwei' },
      { value: '3', label: 'Drei' },
    ],
    default: '1',
  },
  {
    id: 'penalty',
    label: 'Falsch angetippt',
    choices: [
      { value: '3', label: '3 Strafsekunden' },
      { value: '5', label: '5 Strafsekunden' },
      { value: '10', label: '10 Strafsekunden' },
    ],
    default: '5',
  },
  {
    id: 'topic',
    label: 'Kopfrechnen',
    description: 'Aufgaben ohne eigenen Lernstoff.',
    choices: [
      { value: 'plus100', label: 'Plus und Minus bis 100' },
      { value: 'times', label: 'Einmaleins und Teilen' },
      { value: 'mix', label: 'Alle vier Rechenarten' },
    ],
    default: 'plus100',
  },
  learnOption,
];

export const timePresets: TimePresets = { relaxed: { kind: 'none' }, normal: { kind: 'none' }, fast: { kind: 'none' } };

// ---------------------------------------------------------------- Regeln

export function setup(seats: number, opts: Options, seed: string): WhoHasState {
  const rng = Rng.fromSeed(seed, 'who-has');
  const decoded = decodeLearnOption(opts.lern, WHO_HAS_LEARN_MIN);
  const perSeat = Math.min(3, Math.max(1, Number(opts.perSeat ?? 1) || 1));
  const wanted = Math.min(MAX_CARDS, Math.max(seats * perSeat, WHO_HAS_LEARN_MIN));
  let pool: ChainItem[];
  let name: string;
  if (decoded && decoded.kind === 'pair') {
    name = decoded.name;
    pool = usableItems(decoded.items.map((item) => ({ id: item.id, q: (item as { a: string }).a, a: (item as { b: string }).b, image: (item as { image?: string }).image, row: item.id })));
  } else {
    const topic = opts.topic === 'times' || opts.topic === 'mix' ? opts.topic : 'plus100';
    name = topic === 'times' ? 'Einmaleins und Teilen' : topic === 'mix' ? 'Alle vier Rechenarten' : 'Plus und Minus bis 100';
    pool = calcItems(topic, rng, wanted);
  }
  // Stoff zum Auswählen mischen, damit nicht immer dieselben Paare vorn stehen.
  const chosen = rng.shuffle(pool).slice(0, wanted);
  const { start, startImage, cards } = buildChain(chosen, seats, rng);
  return {
    seats,
    name,
    own: Boolean(decoded && decoded.kind === 'pair'),
    start,
    ...(startImage ? { startImage } : {}),
    cards,
    next: 0,
    claimers: [],
    botSeats: new Array(seats).fill(false),
    seconds: 0,
    wrongTaps: 0,
    penalty: Math.max(0, Number(opts.penalty ?? 5) || 5),
    wrong: new Array(seats).fill(0),
    right: new Array(seats).fill(0),
    learned: [],
    over: null,
  };
}

const leftOf = (state: WhoHasState, seat: SeatId): number => state.cards.reduce((n, c, i) => n + (c.owner === seat && i >= state.next ? 1 : 0), 0);
/** Hält dieser Platz die gesuchte Karte? */
export const holdsCurrent = (state: WhoHasState, seat: SeatId): boolean => state.next < state.cards.length && state.cards[state.next]!.owner === seat;

export function currentPlayers(state: WhoHasState): Actor[] {
  if (state.over) return [];
  const seats: Actor[] = [];
  for (let seat = 0; seat < state.seats; seat++) if (leftOf(state, seat) > 0 && (!state.botSeats[seat] || holdsCurrent(state, seat))) seats.push(seat);
  return [...seats, 'system'];
}

const canBotClaim = (state: WhoHasState, seat: SeatId): boolean => leftOf(state, seat) > 0 && (!state.botSeats[seat] || holdsCurrent(state, seat));

export function legalMoves(state: WhoHasState, actor: Actor): WhoHasMove[] {
  if (state.over) return [];
  if (actor === 'system') return [{ type: 'tick' }];
  const moves: WhoHasMove[] = state.cards
    .filter((c, i) => c.owner === actor && i >= state.next)
    .map((c) => ({ type: 'claim' as const, card: c.id }))
    .sort((a, b) => a.card - b.card);
  if (moves.length > 0 && canBotClaim(state, actor)) moves.push({ type: 'botClaim' });
  return moves;
}

export function isLegal(state: WhoHasState, actor: Actor, move: WhoHasMove): boolean {
  if (state.over || !move || typeof move !== 'object') return false;
  if (actor === 'system') return move.type === 'tick';
  if (move.type === 'botClaim') return canBotClaim(state, actor);
  if (move.type !== 'claim') return false;
  return state.cards.some((c, i) => c.id === move.card && c.owner === actor && i >= state.next);
}

function layCard(state: WhoHasState, seat: SeatId, events: GameEvent[]): WhoHasState {
  const card = state.cards[state.next]!;
  const next = state.next + 1;
  const right = state.right.map((n, s) => (s === seat ? n + 1 : n));
  const learned = card.row ? [...state.learned, { row: card.row, seat, sure: true }] : state.learned;
  events.push({ type: 'claimed', seat, index: state.next });
  const done = next >= state.cards.length;
  if (done) events.push({ type: 'finished' });
  return { ...state, next, right, learned, claimers: [...state.claimers, seat], over: done ? 'done' : null };
}

export function applyMove(state: WhoHasState, actor: Actor, move: WhoHasMove): MoveResult<WhoHasState> {
  if (!isLegal(state, actor, move)) throw new Error('Unerlaubter Zug in Wer hat …?');
  const events: GameEvent[] = [];
  if (actor === 'system') {
    const seconds = state.seconds + 1;
    const over = seconds >= MAX_SECONDS ? 'timeout' : null;
    if (over) events.push({ type: 'timeout' });
    return { state: { ...state, seconds, over }, events };
  }
  const seat = actor as SeatId;
  if (move.type === 'botClaim') {
    const marked = state.botSeats.map((b, s) => b || s === seat);
    const base = { ...state, botSeats: marked };
    return { state: holdsCurrent(state, seat) ? layCard(base, seat, events) : base, events };
  }
  if (move.type !== 'claim') throw new Error('Unerlaubter Zug in Wer hat …?');
  const index = state.cards.findIndex((c) => c.id === move.card);
  if (index === state.next) return { state: layCard(state, seat, events), events };
  // Falsche Karte: Strafsekunden, die Kette bleibt stehen.
  const card = state.cards[index]!;
  events.push({ type: 'wrongTap', seat });
  return {
    state: {
      ...state,
      wrongTaps: state.wrongTaps + 1,
      wrong: state.wrong.map((n, s) => (s === seat ? n + 1 : n)),
      learned: card.row ? [...state.learned, { row: card.row, seat, sure: false }] : state.learned,
    },
    events,
  };
}

export const systemDelayMs = (state: WhoHasState): number => (state.over ? 0 : TICK_MS);

const askImageField = (c: { askImage?: string }): { askImage?: string } => (c.askImage ? { askImage: c.askImage } : {});

export function playerView(state: WhoHasState, seat: SeatId | 'spectator'): WhoHasView {
  const currentImage = state.over === 'done' ? undefined : state.next === 0 ? state.startImage : state.cards[state.next - 1]!.askImage;
  const mine = seat === 'spectator' ? [] : state.cards.filter((c, i) => c.owner === seat && i >= state.next);
  return {
    seats: state.seats,
    name: state.name,
    own: state.own,
    start: state.start,
    ...(state.startImage ? { startImage: state.startImage } : {}),
    ...(currentImage ? { currentImage } : {}),
    total: state.cards.length,
    chain: state.cards.slice(0, state.next).map((c, i) => ({ id: c.id, answer: c.answer, ask: c.ask, ...askImageField(c), seat: state.claimers[i]! })),
    current: state.over === 'done' ? null : state.next === 0 ? state.start : state.cards[state.next - 1]!.ask,
    hand: mine.map((c) => ({ id: c.id, answer: c.answer, ask: c.ask, ...askImageField(c) })).sort((a, b) => a.id - b.id),
    left: Array.from({ length: state.seats }, (_, s) => leftOf(state, s)),
    botSeats: state.botSeats,
    seconds: state.seconds,
    wrongTaps: state.wrongTaps,
    penalty: state.penalty,
    wrong: state.wrong,
    right: state.right,
    learned: seat === 'spectator' ? [] : state.learned.filter((l) => l.seat === seat),
    over: state.over,
  };
}

/** Füllt Unbekanntes passend zur Sicht: die eigenen Karten an zufälligen Stellen der Restkette, fremde als Platzhalter. */
export function sampleHidden(view: WhoHasView, seat: SeatId, rng: Rng): WhoHasState {
  const claimed = view.chain.map((c) => ({ id: c.id, answer: c.answer, ask: c.ask, ...askImageField(c), owner: c.seat }) as ChainCard);
  const rest = view.total - claimed.length;
  const used = new Set<number>([...view.chain.map((c) => c.id), ...view.hand.map((c) => c.id)]);
  const freeIds = Array.from({ length: view.total }, (_, i) => i).filter((i) => !used.has(i));
  const slots: (ChainCard | null)[] = new Array(rest).fill(null);
  const places = rng.shuffle(Array.from({ length: rest }, (_, i) => i));
  view.hand.forEach((c, i) => {
    slots[places[i]!] = { id: c.id, answer: c.answer, ask: c.ask, ...askImageField(c), owner: seat };
  });
  const owners: SeatId[] = [];
  view.left.forEach((n, s) => {
    if (s !== seat) for (let i = 0; i < n; i++) owners.push(s);
  });
  let f = 0;
  let o = 0;
  const filled = slots.map((slot, i) => slot ?? { id: freeIds[f++]!, answer: `Karte ${i + 1}`, ask: `Frage ${i + 1}`, owner: owners[o++]! });
  return {
    seats: view.seats,
    name: view.name,
    own: view.own,
    start: view.start,
    ...(view.startImage ? { startImage: view.startImage } : {}),
    cards: [...claimed, ...filled],
    next: claimed.length,
    claimers: view.chain.map((c) => c.seat),
    botSeats: [...view.botSeats],
    seconds: view.seconds,
    wrongTaps: view.wrongTaps,
    penalty: view.penalty,
    wrong: [...view.wrong],
    right: [...view.right],
    learned: [...view.learned],
    over: view.over,
  };
}

export function result(state: WhoHasState): Result | null {
  if (state.over === 'done') return { kind: 'win', winners: Array.from({ length: state.seats }, (_, s) => s), reason: `${formatTime(elapsedSeconds(state))} Minuten` };
  if (state.over === 'timeout') return { kind: 'loss', reason: 'Die Kette ist nicht fertig geworden' };
  return null;
}

/** Für `GameUi.learning`: die Paare der Karten, die dieser Platz angetippt hat (gut), bzw. falsch angetippt hat (schwer). */
export function learningReport(view: WhoHasView, seat: SeatId): { row: string; sure: boolean }[] {
  return view.learned.filter((l) => l.seat === seat).map(({ row, sure }) => ({ row, sure }));
}
