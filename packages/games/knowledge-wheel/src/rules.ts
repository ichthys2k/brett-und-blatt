import {
  Rng,
  type Actor,
  type GameEvent,
  type MoveResult,
  type Options,
  type OptionSpec,
  type Result,
  type RngState,
  type SeatId,
  type TimePresets,
} from '@brett-und-blatt/engine';
import { BOARD, CATEGORY_COUNT, HUB, reachable } from './board';
import { CATEGORIES, categoryIndex, questionById, questionCatalog, type Difficulty, type WheelQuestion } from './questions';

/*
 * Ablauf eines Zugs: würfeln (`roll`) → Zielfeld wählen (`move`) → je nach Feld nochmal würfeln,
 * in der Nabe eine Kategorie wählen (`pick`) bzw. die Schlusskategorie abstimmen (`vote`) →
 * Frage beantworten (`question`). Richtig: nochmal würfeln, falsch: der nächste Platz.
 * Die Auflösung der letzten Frage steht in `last`, bis die nächste Frage kommt.
 */

export type Phase = 'roll' | 'move' | 'pick' | 'vote' | 'question' | 'done';

export interface CurrentQuestion {
  id: number;
  category: number;
  difficulty: Difficulty;
  text: string;
  /** Die vier Antworten in gemischter Reihenfolge. */
  options: string[];
  /** Index der richtigen Antwort; in der Sicht `-1`, bis geantwortet ist. */
  correct: number;
  /** Ist das die Schlussfrage in der Nabe? */
  finale: boolean;
}

export interface LastAnswer {
  seat: SeatId;
  question: Omit<CurrentQuestion, 'correct'>;
  correct: number;
  /** Gewählte Antwort; `-1` = keine (Zeit abgelaufen). */
  chosen: number;
  right: boolean;
  info: string;
  source?: string;
  /** Kategorie des gewonnenen Stücks, sonst `null`. */
  wedge: number | null;
}

export interface SeatStats {
  asked: number[];
  right: number[];
}

export interface KnowledgeWheelState {
  seats: number;
  wedgesToWin: number;
  finale: boolean;
  difficulty: 'mixed' | 'easy' | 'hard' | 'rising';
  roundLimit: number;
  round: number;
  turn: SeatId;
  phase: Phase;
  die: number | null;
  positions: number[];
  /** Gesammelte Stücke je Platz (Kategorien, aufsteigend). */
  wedges: number[][];
  stats: SeatStats[];
  /** Schon gestellte Fragen (ids), damit sich nichts wiederholt, solange es noch neue gibt. */
  asked: number[];
  question: CurrentQuestion | null;
  /** Stimmen für die Schlusskategorie, je Platz (der Platz am Zug stimmt nicht ab). */
  votes: (number | null)[];
  last: LastAnswer | null;
  winners: SeatId[] | null;
  /** Warum die Partie endete: Schlussfrage/Stücke oder Rundenlimit. */
  endReason: 'finale' | 'limit' | null;
  rng: RngState;
}

export type KnowledgeWheelMove =
  | { type: 'roll' }
  | { type: 'move'; to: number }
  | { type: 'pick'; category: number }
  | { type: 'vote'; category: number }
  | { type: 'answer'; option: number };

export const options: OptionSpec[] = [
  {
    id: 'wedges',
    label: 'Stücke zum Sieg',
    default: '6',
    choices: [
      { value: '6', label: 'Alle 6 (klassisch)' },
      { value: '3', label: '3 (kurze Partie)' },
    ],
  },
  {
    id: 'finale',
    label: 'Schlussfrage in der Nabe',
    default: 'on',
    choices: [
      { value: 'on', label: 'Ja – die anderen wählen die Kategorie' },
      { value: 'off', label: 'Nein – Nabe erreichen genügt' },
    ],
  },
  {
    id: 'difficulty',
    label: 'Schwierigkeit',
    default: 'mixed',
    choices: [
      { value: 'mixed', label: 'Gemischt' },
      { value: 'easy', label: 'Leicht' },
      { value: 'hard', label: 'Schwer' },
      { value: 'rising', label: 'Steigend mit den Stücken' },
    ],
  },
  {
    id: 'rounds',
    label: 'Spätestens Schluss nach',
    description: 'Dann gewinnt, wer die meisten Stücke hat (bei Gleichstand die meisten richtigen Antworten).',
    default: '40',
    choices: [
      { value: '15', label: '15 Runden' },
      { value: '25', label: '25 Runden' },
      { value: '40', label: '40 Runden' },
    ],
  },
];

export const timePresets: TimePresets = {
  relaxed: { kind: 'perMove', moveMs: 60_000 },
  normal: { kind: 'perMove', moveMs: 30_000 },
  fast: { kind: 'perMove', moveMs: 15_000 },
};

const DIFFICULTIES = ['mixed', 'easy', 'hard', 'rising'] as const;

export function setup(seats: number, opts: Options, seed: string): KnowledgeWheelState {
  const difficulty = (DIFFICULTIES as readonly string[]).includes(opts.difficulty ?? '') ? (opts.difficulty as KnowledgeWheelState['difficulty']) : 'mixed';
  return {
    seats,
    wedgesToWin: opts.wedges === '3' ? 3 : 6,
    finale: opts.finale !== 'off',
    difficulty,
    roundLimit: Math.max(1, Number.parseInt(opts.rounds ?? '40', 10) || 40),
    round: 1,
    turn: 0,
    phase: 'roll',
    die: null,
    positions: Array.from({ length: seats }, () => HUB),
    wedges: Array.from({ length: seats }, () => []),
    stats: Array.from({ length: seats }, () => ({ asked: Array(CATEGORY_COUNT).fill(0), right: Array(CATEGORY_COUNT).fill(0) })),
    asked: [],
    question: null,
    votes: Array.from({ length: seats }, () => null),
    last: null,
    winners: null,
    endReason: null,
    rng: Rng.fromSeed(seed, 'wissensrad').state,
  };
}

/** Hat dieser Platz genug Stücke für die Nabe? */
export function isFinalist(state: KnowledgeWheelState, seat: SeatId): boolean {
  return (state.wedges[seat]?.length ?? 0) >= state.wedgesToWin;
}

/** Plätze, die über die Schlusskategorie abstimmen (alle außer dem am Zug). */
export function voters(state: KnowledgeWheelState): SeatId[] {
  return Array.from({ length: state.seats }, (_, seat) => seat).filter((seat) => seat !== state.turn);
}

export function currentPlayers(state: KnowledgeWheelState): Actor[] {
  if (state.phase === 'done') return [];
  if (state.phase === 'vote') return voters(state).filter((seat) => state.votes[seat] === null);
  return [state.turn];
}

const ALL_CATEGORIES = Array.from({ length: CATEGORY_COUNT }, (_, i) => i);

export function legalMoves(state: KnowledgeWheelState, actor: Actor): KnowledgeWheelMove[] {
  if (!currentPlayers(state).includes(actor)) return [];
  switch (state.phase) {
    case 'roll':
      return [{ type: 'roll' }];
    case 'move':
      return reachable(state.positions[state.turn]!, state.die ?? 1).map((to) => ({ type: 'move', to }));
    case 'pick':
      return ALL_CATEGORIES.map((category) => ({ type: 'pick', category }));
    case 'vote':
      return ALL_CATEGORIES.map((category) => ({ type: 'vote', category }));
    case 'question':
      return [0, 1, 2, 3].map((option) => ({ type: 'answer', option }));
    default:
      return [];
  }
}

/** Wie `legalMoves`, lässt aber zusätzlich „keine Antwort“ (`option: -1`) bei Zeitablauf zu. */
export function isLegal(state: KnowledgeWheelState, actor: Actor, move: KnowledgeWheelMove): boolean {
  if (!currentPlayers(state).includes(actor) || typeof move !== 'object' || move === null) return false;
  switch (move.type) {
    case 'roll':
      return state.phase === 'roll';
    case 'move':
      return state.phase === 'move' && reachable(state.positions[state.turn]!, state.die ?? 1).includes(move.to);
    case 'pick':
      return state.phase === 'pick' && Number.isInteger(move.category) && move.category >= 0 && move.category < CATEGORY_COUNT;
    case 'vote':
      return state.phase === 'vote' && Number.isInteger(move.category) && move.category >= 0 && move.category < CATEGORY_COUNT;
    case 'answer':
      return state.phase === 'question' && Number.isInteger(move.option) && move.option >= -1 && move.option < 4;
    default:
      return false;
  }
}

/** Gewünschte Schwierigkeit für die nächste Frage dieses Platzes; `null` = egal. */
function targetDifficulty(state: KnowledgeWheelState, seat: SeatId): Difficulty | null {
  switch (state.difficulty) {
    case 'easy':
      return 1;
    case 'hard':
      return 3;
    case 'rising': {
      const share = (state.wedges[seat]?.length ?? 0) / state.wedgesToWin;
      return share < 1 / 3 ? 1 : share < 2 / 3 ? 2 : 3;
    }
    default:
      return null;
  }
}

/**
 * Zieht eine Frage der Kategorie: möglichst neu und in der gewünschten Schwierigkeit,
 * sonst neu in anderer Schwierigkeit, sonst (Katalog erschöpft) eine schon gestellte.
 */
function drawQuestion(state: KnowledgeWheelState, category: number, finale: boolean, rng: Rng): { question: CurrentQuestion; asked: number[] } {
  const categoryId = CATEGORIES[category]!.id;
  const all = questionCatalog().filter((q) => q.category === categoryId);
  if (all.length === 0) throw new Error(`Wissensrad: keine Fragen für ${categoryId} geladen`);
  const asked = new Set(state.asked);
  const fresh = all.filter((q) => !asked.has(q.id));
  const wanted = targetDifficulty(state, state.turn);
  const fitting = wanted === null ? fresh : fresh.filter((q) => q.difficulty === wanted);
  const pool = fitting.length > 0 ? fitting : fresh.length > 0 ? fresh : all;
  const raw: WheelQuestion = rng.pick(pool);
  const order = rng.shuffle([0, 1, 2, 3]);
  // Ist der Katalog dieser Kategorie erschöpft, fängt ihre Liste von vorn an.
  const nextAsked = fresh.length > 0 ? [...state.asked, raw.id] : [...state.asked.filter((id) => questionById(id)?.category !== categoryId), raw.id];
  return {
    question: {
      id: raw.id,
      category,
      difficulty: raw.difficulty,
      text: raw.question,
      options: order.map((i) => raw.options[i]!),
      correct: order.indexOf(0),
      finale,
    },
    asked: nextAsked,
  };
}

/** Richtige Antwort einer Frage aus dem Katalog – für Bot und `sampleHidden`, denn die Sicht verbirgt sie. */
export function solutionOf(question: Pick<CurrentQuestion, 'id' | 'options'>): number {
  const raw = questionById(question.id);
  return raw ? question.options.indexOf(raw.options[0]) : -1;
}

function nextSeat(state: KnowledgeWheelState): { turn: SeatId; round: number } {
  const turn = (state.turn + 1) % state.seats;
  return { turn, round: turn === 0 ? state.round + 1 : state.round };
}

function correctCount(state: KnowledgeWheelState, seat: SeatId): number {
  return state.stats[seat]!.right.reduce((a, b) => a + b, 0);
}

/** Ende nach dem Rundenlimit: die meisten Stücke, dann die meisten richtigen Antworten. */
function limitWinners(state: KnowledgeWheelState): SeatId[] {
  const seats = Array.from({ length: state.seats }, (_, seat) => seat);
  const score = (seat: SeatId) => state.wedges[seat]!.length * 1000 + correctCount(state, seat);
  const best = Math.max(...seats.map(score));
  return seats.filter((seat) => score(seat) === best);
}

/** Gibt den Zug weiter; nach der letzten Runde endet die Partie. */
function passTurn(state: KnowledgeWheelState): KnowledgeWheelState {
  const { turn, round } = nextSeat(state);
  if (round > state.roundLimit) {
    return { ...state, phase: 'done', die: null, question: null, winners: limitWinners(state), endReason: 'limit' };
  }
  return { ...state, turn, round, phase: 'roll', die: null, question: null };
}

function askQuestion(state: KnowledgeWheelState, category: number, finale: boolean, rng: Rng): KnowledgeWheelState {
  const { question, asked } = drawQuestion(state, category, finale, rng);
  return { ...state, phase: 'question', question, asked, votes: state.votes.map(() => null) };
}

/** Entscheidet die Abstimmung: meiste Stimmen, bei Gleichstand das Los. */
function tallyVotes(votes: (number | null)[], rng: Rng): number {
  const counts = Array(CATEGORY_COUNT).fill(0) as number[];
  for (const vote of votes) if (vote !== null) counts[vote]!++;
  const best = Math.max(...counts);
  return rng.pick(ALL_CATEGORIES.filter((c) => counts[c] === best));
}

export function applyMove(state: KnowledgeWheelState, actor: Actor, move: KnowledgeWheelMove): MoveResult<KnowledgeWheelState> {
  if (!isLegal(state, actor, move)) throw new Error(`Unerlaubter Zug: ${JSON.stringify(move)}`);
  const rng = new Rng(state.rng);
  const seat = state.turn;
  const events: GameEvent[] = [];
  let next: KnowledgeWheelState;

  switch (move.type) {
    case 'roll': {
      const die = rng.int(6) + 1;
      events.push({ type: 'rolled', seat, dice: [die] });
      next = { ...state, phase: 'move', die };
      break;
    }
    case 'move': {
      const positions = state.positions.map((p, i) => (i === seat ? move.to : p));
      const field = BOARD[move.to]!;
      events.push({ type: 'moved', seat, to: move.to });
      const moved = { ...state, positions, die: null };
      if (field.kind === 'again') {
        events.push({ type: 'again', seat });
        next = { ...moved, phase: 'roll' };
      } else if (field.kind === 'hub') {
        if (isFinalist(state, seat)) {
          if (!state.finale) {
            next = { ...moved, phase: 'done', winners: [seat], endReason: 'finale' };
            events.push({ type: 'won', seat });
          } else if (state.seats === 1) {
            next = askQuestion(moved, rng.int(CATEGORY_COUNT), true, rng);
          } else {
            next = { ...moved, phase: 'vote', votes: state.votes.map(() => null) };
          }
        } else {
          next = { ...moved, phase: 'pick' };
        }
      } else {
        next = askQuestion(moved, field.category!, false, rng);
      }
      break;
    }
    case 'pick':
      next = askQuestion(state, move.category, false, rng);
      break;
    case 'vote': {
      const votes = state.votes.map((v, i) => (i === actor ? move.category : v));
      const withVote = { ...state, votes };
      if (voters(state).every((s) => votes[s] !== null)) {
        const category = tallyVotes(votes, rng);
        events.push({ type: 'finaleCategory', category });
        next = askQuestion(withVote, category, true, rng);
      } else {
        next = withVote;
      }
      break;
    }
    case 'answer': {
      const question = state.question!;
      const right = move.option === question.correct;
      const raw = questionById(question.id);
      const stats = state.stats.map((s, i) =>
        i === seat
          ? {
              asked: s.asked.map((n, c) => (c === question.category ? n + 1 : n)),
              right: s.right.map((n, c) => (c === question.category && right ? n + 1 : n)),
            }
          : s,
      );
      const onCorner = BOARD[state.positions[seat]!]!.kind === 'corner';
      const gainsWedge = right && !question.finale && onCorner && !state.wedges[seat]!.includes(question.category);
      const wedges = gainsWedge ? state.wedges.map((w, i) => (i === seat ? [...w, question.category].sort((a, b) => a - b) : w)) : state.wedges;
      const { correct, ...shown } = question;
      const last: LastAnswer = {
        seat,
        question: shown,
        correct,
        chosen: move.option,
        right,
        info: raw?.info ?? '',
        ...(raw?.source ? { source: raw.source } : {}),
        wedge: gainsWedge ? question.category : null,
      };
      events.push({ type: 'answered', seat, correct: right });
      if (gainsWedge) events.push({ type: 'wedge', seat, category: question.category });
      const answered = { ...state, stats, wedges, last, question: null };
      if (right && question.finale) {
        events.push({ type: 'won', seat });
        next = { ...answered, phase: 'done', winners: [seat], endReason: 'finale' };
      } else if (right) {
        next = { ...answered, phase: 'roll' };
      } else {
        next = passTurn(answered);
      }
      break;
    }
  }
  return { state: { ...next, rng: rng.state }, events };
}

const NO_RNG: RngState = [0, 0, 0, 0];

export function playerView(state: KnowledgeWheelState, _viewer: SeatId | 'spectator'): KnowledgeWheelState {
  return {
    ...state,
    rng: NO_RNG,
    question: state.question ? { ...state.question, correct: -1 } : null,
  };
}

export function sampleHidden(view: KnowledgeWheelState, _viewer: SeatId, rng: Rng): KnowledgeWheelState {
  return {
    ...view,
    rng: rng.state,
    question: view.question ? { ...view.question, correct: Math.max(0, solutionOf(view.question)) } : null,
  };
}

export function timeoutMove(state: KnowledgeWheelState, seat: SeatId): KnowledgeWheelMove {
  switch (state.phase) {
    case 'move':
      return legalMoves(state, seat)[0] as KnowledgeWheelMove;
    case 'pick':
      return { type: 'pick', category: 0 };
    case 'vote':
      return { type: 'vote', category: 0 };
    case 'question':
      return { type: 'answer', option: -1 };
    default:
      return { type: 'roll' };
  }
}

export function result(state: KnowledgeWheelState): Result | null {
  if (state.phase !== 'done' || !state.winners) return null;
  // Allein gespielt heißt das Rundenlimit: nicht geschafft.
  if (state.seats === 1 && state.endReason === 'limit') return { kind: 'loss', reason: 'Rundenlimit erreicht' };
  return {
    kind: 'win',
    winners: state.winners,
    ...(state.endReason === 'limit' ? { reason: 'Rundenlimit erreicht' } : {}),
  };
}
