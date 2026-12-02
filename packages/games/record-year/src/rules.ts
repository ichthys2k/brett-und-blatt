import {
  Rng,
  teamMembers,
  teamOption,
  teamsFromOptions,
  type Actor,
  type BotLevel,
  type GameEvent,
  type GameModule,
  type MoveResult,
  type Options,
  type Result,
  type SeatId,
} from '@brett-und-blatt/engine';
import { DECK_MAX_LENGTH, DEMO_DECK, parseDeck, type DeckSong } from './deck';
import { meta } from './meta';

/*
 * Plattenjahr (#759, Zeitstrahl-Regeln seit #1104): Jede Partei (Person, Team oder alle gemeinsam)
 * baut eine eigene Reihe. Reihum läuft ein Lied; wer dran ist, legt es in eine Lücke der eigenen
 * Reihe. Andere dürfen dazwischenrufen, Titel und Interpret werden laut gesagt und bestätigt.
 */

/** Ein aufgedecktes Lied in einer Reihe. */
export interface BandCard {
  y: number;
  t: string;
  a: string;
}

export type PlayMode = 'single' | 'teams' | 'coop';
export type Level = 'original' | 'pro' | 'expert';

/**
 * Das laufende Lied. `song` ist der Platz im Deck, über den die Oberfläche des Gastgebers die
 * Spotify-URI findet – die Zahl allein verrät nichts.
 */
export interface CurrentSong {
  song: number;
  /** Lösung; bis zum Aufdecken in der Sicht null. */
  card: BandCard | null;
  /** Im Probedeck (ohne Musik) stehen Titel und Interpret offen da, dann wird nichts angesagt. */
  shown: { t: string; a: string } | null;
}

export interface Call {
  seat: SeatId;
  gap: number;
}

export interface Outcome {
  /** Partei, die das Lied bekommt; null: es kommt weg. */
  winner: number | null;
  /** Gab es für die Ansage eine Marke? */
  earned: boolean;
}

export type Phase = 'place' | 'challenge' | 'judge' | 'reveal' | 'finished';

interface Shared {
  seats: number;
  mode: PlayMode;
  level: Level;
  target: number;
  /** Partei je Platz: allein die eigene, im Team die des Teams, gemeinsam alle 0. */
  parties: number[];
  /** Aufgedeckte Lieder je Partei, nach Jahr sortiert. */
  lines: BandCard[][];
  tokens: number[];
  current: CurrentSong;
  turn: SeatId;
  phase: Phase;
  /** Gewählte Lücke in der Reihe der Partei am Zug. */
  gap: number | null;
  calls: Call[];
  /** Je Partei: hat sie in dieser Runde gerufen oder verzichtet? */
  decided: boolean[];
  /** Wessen Ansage gerade bestätigt wird. */
  judging: SeatId | null;
  outcome: Outcome | null;
  result: Result | null;
}

export interface RecordState extends Shared {
  /** Verdeckter Stapel. */
  pile: { song: number; card: BandCard }[];
}

export interface RecordView extends Shared {
  /** Lieder im Stapel. */
  left: number;
}

export type RecordMove =
  | { type: 'place'; gap: number }
  | { type: 'skip' }
  | { type: 'buy' }
  | { type: 'call'; gap: number }
  | { type: 'pass' }
  | { type: 'judge'; named: boolean }
  | { type: 'next' };

export const MAX_TOKENS = 5;
export const BUY_COST = 3;
const EARLIEST = 1950;
const LATEST = 2026;

export function startTokens(mode: PlayMode, level: Level): number {
  if (level === 'pro') return 5;
  if (level === 'expert') return 3;
  return mode === 'coop' ? 5 : 2;
}

const byYear = (a: BandCard, b: BandCard) => a.y - b.y || a.t.localeCompare(b.t, 'de');
const toCard = (song: DeckSong): BandCard => ({ y: song.y, t: song.t, a: song.a });

/** Passt das Jahr in die Lücke? 0 = vor dem ersten Lied. Gleiche Jahre dürfen auf beiden Seiten liegen. */
export function fitsGap(line: BandCard[], gap: number, year: number): boolean {
  const lower = line[gap - 1];
  const upper = line[gap];
  return (!lower || lower.y <= year) && (!upper || year <= upper.y);
}

/** „Lücke 2: zwischen 1975 und 1983“ – die Nummer hält die Texte auch bei gleichen Jahren eindeutig. */
export function describeGap(line: BandCard[], gap: number): string {
  const lower = line[gap - 1];
  const upper = line[gap];
  const where = !lower && !upper ? 'irgendwo' : !lower ? `vor ${upper!.y}` : !upper ? `nach ${lower.y}` : `zwischen ${lower.y} und ${upper.y}`;
  return `Lücke ${gap + 1}: ${where}`;
}

/** Was laut gesagt werden muss, je Stufe. */
export const namingTask = (level: Level) => (level === 'expert' ? 'Titel, Interpret und genaues Jahr' : 'Titel und Interpret');

export const activeParty = (state: Shared): number => state.parties[state.turn]!;

const nextSeat = (state: Shared): SeatId => (state.turn + 1) % state.seats;

/** Lücken in der Reihe der Partei am Zug, die noch niemand belegt hat. */
export function freeGaps(state: Shared): number[] {
  const line = state.lines[activeParty(state)]!;
  const taken = new Set([state.gap, ...state.calls.map((call) => call.gap)]);
  return [...Array(line.length + 1).keys()].filter((gap) => !taken.has(gap));
}

function currentPlayers(state: RecordState): Actor[] {
  if (state.result) return [];
  if (state.phase === 'place') return [state.turn];
  if (state.phase === 'challenge') return state.parties.flatMap((party, seat) => (state.decided[party] ? [] : [seat]));
  if (state.phase === 'judge') return [state.judging!];
  if (state.phase === 'reveal') return [nextSeat(state)];
  return [];
}

function legalMoves(state: RecordState, actor: Actor): RecordMove[] {
  if (actor === 'system' || !currentPlayers(state).includes(actor)) return [];
  const party = state.parties[actor]!;
  switch (state.phase) {
    case 'place': {
      const moves: RecordMove[] = [...Array(state.lines[party]!.length + 1).keys()].map((gap) => ({ type: 'place', gap }));
      if (state.pile.length > 0 && state.tokens[party]! >= 1) moves.push({ type: 'skip' });
      if (state.pile.length > 0 && state.tokens[party]! >= BUY_COST) moves.push({ type: 'buy' });
      return moves;
    }
    case 'challenge':
      return [...freeGaps(state).map((gap): RecordMove => ({ type: 'call', gap })), { type: 'pass' }];
    case 'judge':
      return [
        { type: 'judge', named: true },
        { type: 'judge', named: false },
      ];
    case 'reveal':
      return [{ type: 'next' }];
    default:
      return [];
  }
}

/** Die Seite mit dem Anrufer, dessen Lücke stimmt (Lücken sind je Ruf verschieden). */
function rightCall(state: RecordState): Call | undefined {
  const line = state.lines[activeParty(state)]!;
  return state.calls.find((call) => fitsGap(line, call.gap, state.current.card!.y));
}

const placedRight = (state: RecordState) => fitsGap(state.lines[activeParty(state)]!, state.gap!, state.current.card!.y);

function partyWins(state: RecordState, party: number, reason: string): Result {
  return { kind: 'win', winners: teamMembers(state.parties, party), reason };
}

/** Verteilt das aufgedeckte Lied und prüft das Ende. */
function award(state: RecordState, winner: number | null, earned: boolean, events: GameEvent[]): RecordState {
  const card = state.current.card!;
  const lines = state.lines.map((line, party) => (party === winner ? [...line, card].sort(byYear) : line));
  let tokens = state.tokens;
  let result: Result | null = null;
  if (winner !== null && lines[winner]!.length >= state.target) {
    result = partyWins(state, winner, `${state.target} Lieder in der Reihe`);
  } else if (winner === null && state.mode === 'coop') {
    // Gemeinsam kostet ein verpasstes Lied eine Marke; ohne Marke ist die Partie verloren.
    if (tokens[0]! > 0) tokens = [tokens[0]! - 1];
    else result = { kind: 'loss', reason: 'Die Marken sind aufgebraucht' };
  }
  events.push({ type: 'settled', winner });
  if (result) events.push({ type: 'gameOver' });
  return { ...state, lines, tokens, result, judging: null, outcome: { winner, earned }, phase: result ? 'finished' : 'reveal' };
}

/** Deckt auf und fragt, wo nötig, nach der laut gesagten Ansage. */
function resolve(state: RecordState, events: GameEvent[]): RecordState {
  events.push({ type: 'revealed' });
  const party = activeParty(state);
  const right = placedRight(state);
  const call = rightCall(state);
  // Im Probedeck stehen Titel und Interpret offen da: Es zählt nur die Lücke.
  if (state.current.shown === null) {
    if (state.level === 'original') {
      if (state.tokens[party]! < MAX_TOKENS) return { ...state, phase: 'judge', judging: state.turn };
    } else {
      if (right) return { ...state, phase: 'judge', judging: state.turn };
      if (call) return { ...state, phase: 'judge', judging: call.seat };
    }
  }
  return award(state, right ? party : call ? state.parties[call.seat]! : null, false, events);
}

function judge(state: RecordState, named: boolean, events: GameEvent[]): RecordState {
  const party = activeParty(state);
  const call = rightCall(state);
  const callParty = call ? state.parties[call.seat]! : null;
  if (state.level === 'original') {
    const tokens = named ? state.tokens.map((n, p) => (p === party ? n + 1 : n)) : state.tokens;
    return award({ ...state, tokens }, placedRight(state) ? party : callParty, named, events);
  }
  const judged = state.parties[state.judging!]!;
  if (named) return award(state, judged, false, events);
  if (judged === party && call) return { ...state, judging: call.seat };
  return award(state, null, false, events);
}

/** Ende ohne Lieder: gemeinsam verloren, sonst gewinnt die längste Reihe, bei Gleichstand die mit mehr Marken. */
function outOfSongs(state: RecordState): Result {
  if (state.mode === 'coop') return { kind: 'loss', reason: 'Keine Lieder mehr' };
  const value = (party: number) => state.lines[party]!.length * 100 + state.tokens[party]!;
  const best = Math.max(...state.lines.map((_, party) => value(party)));
  const winners = state.parties.flatMap((party, seat) => (value(party) === best ? [seat] : []));
  if (winners.length === state.seats && state.lines.length > 1) return { kind: 'draw', reason: 'Keine Lieder mehr, Gleichstand' };
  return { kind: 'win', winners, reason: 'Keine Lieder mehr' };
}

/** Parteien ohne Marke oder ohne freie Lücke müssen nicht gefragt werden. */
function settleCalls(state: RecordState, events: GameEvent[]): RecordState {
  const free = freeGaps(state).length > 0;
  const decided = state.decided.map((done, party) => done || !free || state.tokens[party]! < 1);
  return decided.every(Boolean) ? resolve({ ...state, decided }, events) : { ...state, decided };
}

const draw = (song: { song: number; card: BandCard }, demo: boolean): CurrentSong => ({ song: song.song, card: song.card, shown: demo ? { t: song.card.t, a: song.card.a } : null });

function applyMove(state: RecordState, actor: Actor, move: RecordMove): MoveResult<RecordState> {
  const legal = legalMoves(state, actor).some(
    (m) => m.type === move.type && (m as { gap?: number }).gap === (move as { gap?: number }).gap && (m as { named?: boolean }).named === (move as { named?: boolean }).named,
  );
  if (!legal) throw new Error('Dieser Zug ist gerade nicht erlaubt.');
  const seat = actor as SeatId;
  const party = state.parties[seat]!;
  const events: GameEvent[] = [];
  const pay = (cost: number) => state.tokens.map((n, p) => (p === party ? n - cost : n));
  switch (move.type) {
    case 'place': {
      events.push({ type: 'placed', seat });
      const decided = state.lines.map((_, p) => p === party);
      return { state: settleCalls({ ...state, phase: 'challenge', gap: move.gap, calls: [], decided }, events), events };
    }
    case 'skip': {
      events.push({ type: 'skipped', seat });
      const [first, ...pile] = state.pile;
      return { state: { ...state, tokens: pay(1), pile, current: draw(first!, state.current.shown !== null) }, events };
    }
    case 'buy': {
      events.push({ type: 'bought', seat });
      const [first, ...pile] = state.pile;
      const lines = state.lines.map((line, p) => (p === party ? [...line, first!.card].sort(byYear) : line));
      const next: RecordState = { ...state, tokens: pay(BUY_COST), pile, lines };
      if (lines[party]!.length < state.target) return { state: next, events };
      events.push({ type: 'gameOver' });
      return { state: { ...next, phase: 'finished', result: partyWins(next, party, `${state.target} Lieder in der Reihe`) }, events };
    }
    case 'call': {
      events.push({ type: 'called', seat });
      const decided = state.decided.map((done, p) => done || p === party);
      return { state: settleCalls({ ...state, tokens: pay(1), calls: [...state.calls, { seat, gap: move.gap }], decided }, events), events };
    }
    case 'pass': {
      const decided = state.decided.map((done, p) => done || p === party);
      return { state: settleCalls({ ...state, decided }, events), events };
    }
    case 'judge':
      return { state: judge(state, move.named, events), events };
    case 'next': {
      const [first, ...pile] = state.pile;
      if (!first) {
        events.push({ type: 'gameOver' });
        return { state: { ...state, phase: 'finished', result: outOfSongs(state) }, events };
      }
      events.push({ type: 'nextTurn' });
      return { state: { ...state, pile, current: draw(first, state.current.shown !== null), turn: nextSeat(state), phase: 'place', gap: null, calls: [], outcome: null }, events };
    }
  }
}

function setup(seats: number, options: Options, seed: string): RecordState {
  const mode = (options.mode ?? 'single') as PlayMode;
  const level = (options.level ?? 'original') as Level;
  const target = Number(options.target ?? 10);
  const parties = mode === 'coop' ? Array.from({ length: seats }, () => 0) : mode === 'teams' && seats > 1 ? teamsFromOptions(options, seats) : Array.from({ length: seats }, (_, seat) => seat);
  const count = Math.max(...parties) + 1;
  const chosen = parseDeck(options.deck);
  // Zu kleine Playlists reichen nicht für die Startlieder.
  const deck = chosen.length > count ? chosen : DEMO_DECK;
  const order = Rng.fromSeed(seed, meta.id).shuffle(deck.map((_, i) => i));
  const entries = order.map((song) => ({ song, card: toCard(deck[song]!) }));
  const [first, ...pile] = entries.slice(count);
  return {
    seats,
    mode,
    level,
    target,
    parties,
    lines: entries.slice(0, count).map((entry) => [entry.card]),
    tokens: Array.from({ length: count }, () => startTokens(mode, level)),
    current: draw(first!, deck === DEMO_DECK),
    pile,
    turn: 0,
    phase: 'place',
    gap: null,
    calls: [],
    decided: [],
    judging: null,
    outcome: null,
    result: null,
  };
}

const hidden = (state: Shared) => state.phase === 'place' || state.phase === 'challenge';

function playerView(state: RecordState): RecordView {
  const { pile, ...rest } = state;
  return { ...rest, current: hidden(state) ? { ...state.current, card: null } : state.current, left: pile.length };
}

function sampleHidden(view: RecordView, _seat: SeatId, rng: Rng): RecordState {
  const { left, ...rest } = view;
  const guess = (): BandCard => ({ y: EARLIEST + rng.int(LATEST - EARLIEST + 1), t: 'Unbekanntes Lied', a: '' });
  return {
    ...rest,
    current: { ...view.current, card: view.current.card ?? (view.current.shown ? { ...view.current.shown, y: guess().y } : guess()) },
    pile: Array.from({ length: left }, () => ({ song: 0, card: guess() })),
  };
}

function describeMove(view: RecordView, move: RecordMove): string {
  const line = view.lines[view.parties[view.turn]!]!;
  switch (move.type) {
    case 'place':
      return describeGap(line, move.gap);
    case 'skip':
      return 'Lied überspringen (1 Marke)';
    case 'buy':
      return `Lied kaufen (${BUY_COST} Marken)`;
    case 'call':
      return `Dazwischen! ${describeGap(line, move.gap)}`;
    case 'pass':
      return 'Nicht dazwischenrufen';
    case 'judge':
      return move.named ? `Gilt: ${namingTask(view.level)} richtig gesagt` : 'Gilt nicht';
    case 'next':
      return 'Weiter';
  }
}

/** Breite einer Lücke in Jahren; die Ränder reichen bis 1950 bzw. 2026. */
function gapSpan(line: BandCard[], gap: number): number {
  const lower = line[gap - 1]?.y ?? Math.min(EARLIEST, line[0]?.y ?? EARLIEST);
  const upper = line[gap]?.y ?? Math.max(LATEST, line[line.length - 1]?.y ?? LATEST);
  return Math.max(1, upper - lower);
}

const NOISE: Record<BotLevel, number> = { easy: 25, medium: 8, hard: 0 };
const NAMES: Record<BotLevel, number> = { easy: 0.1, medium: 0.25, hard: 0.45 };

/** Das Jahr, wie der Bot es im Probedeck zu kennen glaubt; die Musik hört er nicht. */
function botYear(view: RecordView, level: BotLevel, rng: Rng): number | null {
  const shown = view.current.shown;
  const known = shown ? DEMO_DECK.find((song) => song.t === shown.t && song.a === shown.a) : undefined;
  return known ? known.y + Math.round((rng.next() * 2 - 1) * NOISE[level]) : null;
}

/** Ohne Kenntnis wählt der Bot nach der Breite der Lücken: schwer die breiteste, mittel gewichtet, leicht zufällig. */
function guessGap(line: BandCard[], gaps: number[], level: BotLevel, rng: Rng): number {
  if (level === 'easy') return rng.pick(gaps);
  const spans = gaps.map((gap) => gapSpan(line, gap));
  if (level === 'hard') return gaps[spans.indexOf(Math.max(...spans))]!;
  let pick = rng.next() * spans.reduce((sum, span) => sum + span, 0);
  return gaps[spans.findIndex((span) => (pick -= span) < 0)] ?? gaps[gaps.length - 1]!;
}

export function botMove(view: RecordView, seat: SeatId, level: BotLevel, rng: Rng): RecordMove {
  const party = view.parties[seat]!;
  const line = view.lines[view.parties[view.turn]!]!;
  const gaps = [...Array(line.length + 1).keys()];
  switch (view.phase) {
    case 'place': {
      const tokens = view.tokens[party]!;
      if (view.left > 0 && tokens >= BUY_COST && (line.length >= view.target - 1 || tokens >= MAX_TOKENS)) return { type: 'buy' };
      const year = botYear(view, level, rng);
      if (year !== null) return { type: 'place', gap: gaps.find((gap) => fitsGap(line, gap, year)) ?? 0 };
      return { type: 'place', gap: guessGap(line, gaps, level, rng) };
    }
    case 'challenge': {
      const free = freeGaps(view);
      const year = botYear(view, level, rng);
      if (year !== null) {
        const gap = free.find((g) => fitsGap(line, g, year));
        return gap !== undefined && !fitsGap(line, view.gap!, year) ? { type: 'call', gap } : { type: 'pass' };
      }
      return level !== 'easy' && rng.next() < 0.15 ? { type: 'call', gap: guessGap(line, free, level, rng) } : { type: 'pass' };
    }
    case 'judge':
      return { type: 'judge', named: rng.next() < NAMES[level] };
    default:
      return { type: 'next' };
  }
}

/** Zeit zum Zuhören und Dazwischenrufen, bevor ein Bot handelt. */
const PAUSE_MS: Record<RecordMove['type'], number> = { place: 6000, skip: 4000, buy: 2500, call: 7000, pass: 7000, judge: 2500, next: 5000 };

export const gameModule: GameModule<RecordState, RecordMove, RecordView> = {
  info: meta,
  options: [
    {
      id: 'deck',
      label: 'Lieder',
      description: 'Die Oberfläche füllt die Lieder aus der gewählten Spotify-Playlist; ohne Playlist gilt das Probedeck.',
      choices: [{ value: 'probe', label: 'Probedeck (ohne Musik)' }],
      default: 'probe',
      hidden: true,
      pattern: '\\[[\\s\\S]*\\]',
      maxLength: DECK_MAX_LENGTH,
    },
    {
      id: 'mode',
      label: 'Spielart',
      description: 'Teams wechseln sich nach Sitzordnung ab. Gemeinsam: eine Reihe für alle, ein verpasstes Lied kostet eine Marke.',
      choices: [
        { value: 'single', label: 'Jede Reihe für sich' },
        { value: 'teams', label: 'Zwei Teams' },
        { value: 'coop', label: 'Gemeinsam' },
      ],
      default: 'single',
    },
    {
      id: 'level',
      label: 'Stufe',
      description: 'Profi: Ein Lied zählt nur mit richtig gesagtem Titel und Interpreten. Experte: dazu das genaue Jahr.',
      choices: [
        { value: 'original', label: 'Original' },
        { value: 'pro', label: 'Profi' },
        { value: 'expert', label: 'Experte' },
      ],
      default: 'original',
    },
    {
      id: 'target',
      label: 'Ziel (Lieder in der Reihe)',
      choices: [5, 10, 15].map((n) => ({ value: String(n), label: String(n) })),
      default: '10',
    },
    teamOption(),
  ],
  timePresets: { relaxed: { kind: 'none' }, normal: { kind: 'none' }, fast: { kind: 'none' } },
  setup,
  currentPlayers,
  legalMoves,
  applyMove,
  playerView,
  sampleHidden,
  result: (state) => state.result,
  describeMove,
  bots: [
    {
      id: 'standard',
      name: 'Ohrwurm',
      levels: ['easy', 'medium', 'hard'],
      chooseMove: ({ view, seat, level, rng }) => botMove(view, seat, level, rng),
      delayMs: ({ move }) => PAUSE_MS[move.type],
    },
  ],
};
