import {
  checkTypedAnswer,
  checkTypedChoice,
  tolerantOption,
  textToleranceOf,
  type TextTolerance,
  isComparisonOptions,
  isNumberAnswer,
  toolField,
  Rng,
  decodeLearnOption,
  learnOptionSpec,
  type Actor,
  type ChoiceItem,
  type GameEvent,
  type MoveResult,
  type Options,
  type OptionSpec,
  type Result,
  type RngState,
  type SeatId,
  type TimePresets,
  fitsAnswerMode,
  typedQuestionFlags,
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
  /** Optionales Bild (Dateiname im Kompendium) oder Emoji-Hinweis zur Frage. */
  image?: string;
  /** Antwort-Werkzeug (#1775): beim Tippen statt des Eingabefelds; ohne Lösung. */
  tool?: string;
  /** Antwortform in Worten (Hinweisstufe 1). */
  form?: string;
  hint?: string;
  /** Die vier Antworten in gemischter Reihenfolge. */
  options: string[];
  /** Index der richtigen Antwort; in der Sicht `-1`, bis geantwortet ist. */
  correct: number;
  /** Ist das die Schlussfrage in der Nabe? */
  finale: boolean;
  /** Antworten sind Vergleichszeichen (#1392): beim Tippen eigene Tasten „<“, „=“, „>“ statt Ziffern. Nur in der Sicht gesetzt. */
  signs?: boolean;
  /** Die Antwort ist eine Zahl: beim Tippen Zifferntastatur statt Buchstaben. Nur in der Sicht gesetzt. */
  numeric?: boolean;
  words?: boolean;
}

export interface LastAnswer {
  seat: SeatId;
  question: Omit<CurrentQuestion, 'correct'>;
  correct: number;
  /** Gewählte Antwort; `-1` = keine (Zeit abgelaufen oder getippte Antwort passt zu keiner). */
  chosen: number;
  /** Getippte Antwort (#1129). */
  typed?: string;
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
  /** Höchste Klassenstufe (3–7) oder `null` für alle Klassen. */
  maxGrade: number | null;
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
  /**
   * Eigener Lernstoff (#793): die Fragen samt Lösungen (nur im Spielstand, nie in der Sicht), die Namen der sechs Kategorien, der Name
   * des Stoffs und je beantwortete Frage, wer sie wie beantwortet hat (für den Karteikasten).
   */
  custom?: WheelQuestion[];
  ownCategories?: string[];
  own?: string;
  /** Kennung der Karteikarte je eigener Frage (Index = id − OWN_ID_BASE). */
  rows?: string[];
  results?: { row: string; seat: SeatId; right: boolean }[];
  /** Antworten tippen (#1129): die Sicht zeigt die Antworten der offenen Frage nicht. */
  typed?: boolean;
  /** Tippfehler beim Tippen von Wörtern (#2010). */
  textLevel?: TextTolerance;
  rng: RngState;
}

export type KnowledgeWheelMove =
  | { type: 'roll' }
  | { type: 'move'; to: number }
  | { type: 'pick'; category: number }
  | { type: 'vote'; category: number }
  | { type: 'answer'; option: number }
  /** Antwort getippt (#1129); gleichwertige Schreibweisen zählen. */
  | { type: 'typed'; text: string };

/** Höchstlänge einer getippten Antwort (#1129). */
export const TYPED_MAX = 40;

/** Eigener Stoff braucht mindestens so viele Auswahlfragen (zwei je Kategorie). */
export const WHEEL_LEARN_MIN = 2 * CATEGORY_COUNT;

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
    id: 'klasse',
    label: 'Klassenstufe',
    description: 'Zieht nur Fragen bis zur gewählten Klassenstufe.',
    default: 'alle',
    choices: [
      { value: 'alle', label: 'Alle Klassen' },
      { value: '3', label: 'Klasse 3' },
      { value: '4', label: 'Klasse 4' },
      { value: '5', label: 'Klasse 5' },
      { value: '6', label: 'Klasse 6' },
      { value: '7', label: 'Klasse 7' },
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
  // Eigener Lernstoff (#793): Auswahlfragen; die sechs Kategorien kommen aus Kategorie oder Unterstapel.
  learnOptionSpec(['choice'], WHEEL_LEARN_MIN),
  // Antwort tippen (#1129): Antworten bleiben bis zur Auflösung verborgen.
  {
    id: 'antworten',
    // Getippte Antworten sehen auch die anderen: nur an privaten Tischen.
    privateOnly: true,
    label: 'Antworten',
    description: 'Tippen: Die Antwort wird eingegeben statt aus vier Möglichkeiten gewählt; gleichwertige Schreibweisen zählen (0,75 = 3/4).',
    default: 'waehlen',
    choices: [
      { value: 'waehlen', label: 'Wählen (A–D)' },
      { value: 'tippen', label: 'Tippen' },
    ],
  },
  tolerantOption(),
];

/** Eigene Fragen bekommen Nummern ab hier, damit sie sich nie mit dem Katalog überschneiden. */
export const OWN_ID_BASE = 1_000_000;

/**
 * Eigener Stoff aus der Option `lern`: Hat er mindestens sechs Kategorien (Feld „Kategorie“, Tag `kategorie::…` oder Unterstapel), werden
 * die sechs häufigsten die Kategorien des Rads; Fragen anderer Kategorien fallen weg. Hat er weniger, werden die Fragen reihum auf
 * sechs Teile verteilt. Jede Kategorie braucht mindestens eine Frage.
 */
export function wheelPoolFromLearn(items: readonly ChoiceItem[], name: string): { questions: WheelQuestion[]; labels: string[]; rows: string[] } | null {
  const usable = items.filter((item) => (item.question || item.image) && item.wrong.length >= 3 && new Set([item.correct, ...item.wrong.slice(0, 3)]).size === 4);
  const counts = new Map<string, number>();
  for (const item of usable) if (item.category) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, CATEGORY_COUNT).map(([c]) => c);
  const byCategory = top.length === CATEGORY_COUNT;
  const labels = byCategory ? top : Array.from({ length: CATEGORY_COUNT }, (_, i) => `${name} ${i + 1}`);
  const questions: WheelQuestion[] = [];
  const rows: string[] = [];
  usable.forEach((item, index) => {
    const slot = byCategory ? top.indexOf(item.category ?? '') : index % CATEGORY_COUNT;
    if (slot < 0) return;
    const difficulty = (item.difficulty !== undefined ? Math.min(3, Math.max(1, Math.round(item.difficulty))) : item.level !== undefined ? (item.level <= 2 ? 1 : item.level === 3 ? 2 : 3) : 2) as Difficulty;
    rows.push(item.id);
    questions.push({
      id: OWN_ID_BASE + rows.length - 1,
      category: CATEGORIES[slot]!.id,
      difficulty,
      question: item.question || 'Was zeigt das Bild?',
      options: [item.correct, item.wrong[0]!, item.wrong[1]!, item.wrong[2]!],
      info: item.info ?? '',
      ...(item.source ? { source: item.source } : {}),
      ...(item.image ? { image: item.image } : {}),
      ...toolField(item.tool, item.correct),
      ...(item.strict ? { strict: true } : {}),
      ...(item.typing ? { typing: item.typing } : {}),
      ...(item.aliases?.length ? { aliases: item.aliases } : {}),
      ...(item.form ? { form: item.form } : {}),
      ...(item.hint ? { hint: item.hint } : {}),
    });
  });
  const covered = new Set(questions.map((q) => q.category));
  return covered.size === CATEGORY_COUNT ? { questions, labels, rows } : null;
}

function ownPool(opts: Options): ReturnType<typeof wheelPoolFromLearn> & { name: string } | null {
  const decoded = decodeLearnOption(opts.lern, WHEEL_LEARN_MIN);
  if (!decoded || decoded.kind !== 'choice') return null;
  const typed = opts.antworten === 'tippen';
  const fitting = (decoded.items as ChoiceItem[]).filter((item) => fitsAnswerMode(item, typed));
  const pool = (typed ? wheelPoolFromLearn(fitting.filter((item) => !item.long), decoded.name) : null) ?? wheelPoolFromLearn(fitting, decoded.name);
  return pool ? { ...pool, name: decoded.name } : null;
}

/** Eine Frage dieser Partie: aus dem eigenen Stoff im Spielstand oder aus dem Katalog. */
function rawQuestion(state: Pick<KnowledgeWheelState, 'custom'>, id: number): WheelQuestion | undefined {
  return state.custom ? state.custom.find((q) => q.id === id) : questionById(id);
}

export const timePresets: TimePresets = {
  relaxed: { kind: 'perMove', moveMs: 60_000 },
  normal: { kind: 'perMove', moveMs: 30_000 },
  fast: { kind: 'perMove', moveMs: 15_000 },
};

const DIFFICULTIES = ['mixed', 'easy', 'hard', 'rising'] as const;
const GRADES = ['3', '4', '5', '6', '7'] as const;

function parseMaxGrade(value: string | undefined): number | null {
  return value && (GRADES as readonly string[]).includes(value) ? Number(value) : null;
}

export function setup(seats: number, opts: Options, seed: string): KnowledgeWheelState {
  const difficulty = (DIFFICULTIES as readonly string[]).includes(opts.difficulty ?? '') ? (opts.difficulty as KnowledgeWheelState['difficulty']) : 'mixed';
  const maxGrade = parseMaxGrade(opts.klasse);
  const own = ownPool(opts);
  return {
    ...(own ? { custom: own.questions, ownCategories: own.labels, own: own.name, rows: own.rows, results: [] } : {}),
    seats,
    wedgesToWin: opts.wedges === '3' ? 3 : 6,
    finale: opts.finale !== 'off',
    difficulty,
    maxGrade,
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
    ...(opts.antworten === 'tippen' ? { typed: true, textLevel: textToleranceOf(opts.tippfehler) } : {}),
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
      // Getippt (#1129): ein Beispielzug, erlaubt ist jeder kurze Text; die Antworten selbst stehen nicht in den Zügen.
      return state.typed ? [{ type: 'typed', text: '?' }] : [0, 1, 2, 3].map((option) => ({ type: 'answer', option }));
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
      return state.phase === 'question' && Number.isInteger(move.option) && move.option >= -1 && (state.typed ? move.option === -1 : move.option < 4);
    case 'typed':
      return state.phase === 'question' && !!state.typed && typeof move.text === 'string' && move.text.trim().length > 0 && move.text.length <= TYPED_MAX;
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
 * Filtert die Fragen einer Kategorie auf `grade <= maxGrade` (Fragen ohne Klassenstufe bleiben
 * erhalten). Enthält die Kategorie keine Frage bis `maxGrade`, wird schrittweise mit der
 * nächsthöheren Klassenstufe aufgefüllt, damit jede Kombination aus Kategorie, Klasse und
 * Schwierigkeit spielbar bleibt.
 */
function gradeFiltered(questions: readonly WheelQuestion[], maxGrade: number | null): readonly WheelQuestion[] {
  if (maxGrade === null) return questions;
  const direct = questions.filter((q) => q.grade === undefined || q.grade <= maxGrade);
  if (direct.length > 0) return direct;
  const higherGrades = [...new Set(questions.map((q) => q.grade).filter((g): g is number => g !== undefined && g > maxGrade))].sort((a, b) => a - b);
  for (const limit of higherGrades) {
    const filled = questions.filter((q) => q.grade === undefined || q.grade <= limit);
    if (filled.length > 0) return filled;
  }
  return questions;
}

/**
 * Zieht eine Frage der Kategorie (gefiltert nach `maxGrade`, mit Auffüllen aus höheren Klassen
 * falls nötig): möglichst neu und in der gewünschten Schwierigkeit, sonst neu in anderer
 * Schwierigkeit, sonst (Katalog erschöpft) eine schon gestellte.
 */
function drawQuestion(state: KnowledgeWheelState, category: number, finale: boolean, rng: Rng): { question: CurrentQuestion; asked: number[] } {
  const categoryId = CATEGORIES[category]!.id;
  const categoryQuestions = (state.custom ?? questionCatalog()).filter((q) => q.category === categoryId);
  if (categoryQuestions.length === 0) throw new Error(`Wissensrad: keine Fragen für ${categoryId} geladen`);
  const all = state.custom ? categoryQuestions : gradeFiltered(categoryQuestions, state.maxGrade);
  const asked = new Set(state.asked);
  const fresh = all.filter((q) => !asked.has(q.id));
  const wanted = targetDifficulty(state, state.turn);
  const fitting = wanted === null ? fresh : fresh.filter((q) => q.difficulty === wanted);
  const wantedAll = wanted === null ? all : all.filter((q) => q.difficulty === wanted);
  const pool = fitting.length > 0 ? fitting : fresh.length > 0 ? fresh : wantedAll.length > 0 ? wantedAll : all;
  const raw: WheelQuestion = rng.pick(pool);
  const order = rng.shuffle([0, 1, 2, 3]);
  // Ist der Katalog dieser Kategorie erschöpft, fängt ihre Liste von vorn an.
  const nextAsked = fresh.length > 0 ? [...state.asked, raw.id] : [...state.asked.filter((id) => rawQuestion(state, id)?.category !== categoryId), raw.id];
  return {
    question: {
      id: raw.id,
      category,
      difficulty: raw.difficulty,
      text: raw.question,
      ...(raw.image ? { image: raw.image } : {}),
      ...(raw.tool ? { tool: raw.tool } : {}),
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
    case 'answer':
    case 'typed': {
      const question = state.question!;
      const raw = rawQuestion(state, question.id);
      // Getippt (#1129): richtig, wenn gleichwertig zur Lösung; sonst die gleichwertige falsche Antwort oder keine.
      const option =
        move.type === 'answer'
          ? move.option
          : checkTypedChoice(move.text, { options: question.options, correct: question.correct, strict: raw?.strict, typing: raw?.typing, aliases: raw?.aliases }, state.textLevel)
            ? question.correct
            : question.options.findIndex((o, i) => i !== question.correct && checkTypedAnswer(move.text, o, false, undefined, raw?.typing ?? state.textLevel, question.options.filter((r) => r !== o)));
      const right = option === question.correct;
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
        chosen: option,
        ...(move.type === 'typed' ? { typed: move.text.trim() } : {}),
        right,
        info: raw?.info ?? '',
        ...(raw?.source ? { source: raw.source } : {}),
        wedge: gainsWedge ? question.category : null,
      };
      events.push({ type: 'answered', seat, correct: right });
      if (gainsWedge) events.push({ type: 'wedge', seat, category: question.category });
      const row = state.rows?.[question.id - OWN_ID_BASE];
      const results = state.results && row ? { results: [...state.results, { row, seat, right }] } : {};
      const answered = { ...state, ...results, stats, wedges, last, question: null };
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

export function playerView(full: KnowledgeWheelState, _viewer: SeatId | 'spectator'): KnowledgeWheelState {
  const { custom: _custom, ...state } = full;
  return {
    ...state,
    rng: NO_RNG,
    question: state.question
      ? { ...state.question, correct: -1, ...(state.typed ? { options: state.question.options.map(() => ''), ...typedQuestionFlags(state.question) } : {}) }
      : null,
  };
}

export function sampleHidden(view: KnowledgeWheelState, _viewer: SeatId, rng: Rng): KnowledgeWheelState {
  if (view.own !== undefined) {
    // Eigener Stoff: Die Sicht kennt keine Lösung – die Probe rät eine und legt je Kategorie eine Platzhalter-Frage an.
    const custom: WheelQuestion[] = CATEGORIES.map((c, i) => ({ id: OWN_ID_BASE - 1 - i, category: c.id, difficulty: 2, question: '?', options: ['?', '¿', '·', '…'], info: '' }));
    return { ...view, custom, rng: rng.state, question: view.question ? { ...view.question, correct: rng.int(4) } : null };
  }
  return {
    ...view,
    rng: rng.state,
    question: view.question ? { ...view.question, correct: Math.max(0, solutionOf(view.question)) } : null,
  };
}

/** Für den Karteikasten (#793): je Frage eigenen Stoffs, die dieser Platz beantwortet hat, ob sie saß. */
export function learningReport(state: KnowledgeWheelState, seat: SeatId): { row: string; sure: boolean }[] {
  return (state.results ?? []).filter((r) => r.seat === seat).map((r) => ({ row: r.row, sure: r.right }));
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
