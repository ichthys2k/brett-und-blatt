/*
 * Einer gegen die Klasse: Ein Herausforderer spielt gegen alle anderen Plätze (die Klasse). Je Runde gibt es eine Frage mit
 * vier Antworten. Zuerst antworten alle Klassen-Plätze gleichzeitig und verdeckt (jeder gibt genau einen Zug ab, auch bei 40
 * Geräten), dann antwortet der Herausforderer, ohne die Klassenwahl zu sehen – außer mit dem Joker „Klasse fragen“.
 *
 * Wertung (Plan: docs/spiele/einer-gegen-alle.md):
 *  - Klasse: je richtige Antwort 1 Punkt in den gemeinsamen Topf, in der Aufholrunde (letzte Antwort falsch) 2 Punkte.
 *  - Herausforderer: richtig = Klassengröße + je 1 für jede falsche Klassenantwort, falsch = 0. Jeder Joker halbiert die Klassengröße
 *    (aufgerundet). Bei gleicher Treffsicherheit aller Plätze sind beide Seiten im Mittel gleich stark.
 *
 * Die Lösung steht nur im Spielstand; die Sicht zeigt sie erst bei der Auflösung. Einzelne Klassenantworten sieht nur der eigene Platz,
 * die Klasse insgesamt nur als Verteilung (`classDist`, ohne Namen). Die Fragen kommen wie beim Button Quiz aus eigenem Lernstoff
 * (`choice`) oder dem Kompendium des Wissensrads.
 */
import {
  answerModeOptions,
  answerTimeFactor,
  checkTyped,
  decodeLearnOption,
  describeLeadMove,
  isLeadMove,
  isTypedText,
  judgeMoves,
  leadAllowed,
  type LeadAnswer,
  type LeadHook,
  type LeadMove,
  type ReviewMark,
  type ReviewOutcome,
  learnOptionSpec,
  redactTypedQuestion,
  typedFieldsOf,
  typedSettingOf,
  Rng,
  stemFromChoice,
  type Actor,
  type BotDefinition,
  type ChoiceItem,
  type GameEvent,
  type GameModule,
  type MoveResult,
  type Options,
  type OptionSpec,
  type PrepareContext,
  type Result,
  type SeatId,
  type BotLevel,
  type TextTolerance,
  type TypedFields,
  itemsForAnswerMode,
} from '@brett-und-blatt/engine';
import { hasQuestionCatalog, prepare as prepareCatalog, questionCatalog } from '@brett-und-blatt/game-knowledge-wheel';
import { meta } from './meta';

export const CLASS_LEARN_MIN = 12;
const DEFAULT_ROUNDS = 10;
const DEFAULT_SECONDS = 30;
export const REVEAL_MS = 9_000;

export interface ClassQuestion extends TypedFields {
  id: string;
  text: string;
  /** Vier Antworten in gemischter Reihenfolge. */
  options: string[];
  /** Index der richtigen Antwort; in der Sicht -1 bis zur Auflösung. */
  correct: number;
  /** Die zwei Antworten, die der Joker „50:50“ streicht (nur im Spielstand, die Sicht kennt sie über `removed`). */
  fifty: number[];
  info: string;
  /** Emoji, Bilddatei oder Zeichnung (`figur:…`) zur Frage (#2216). */
  image?: string;
  /** Karteikarte bei eigenem Lernstoff (#793). */
  row?: string;
  /** Kennung im Fragenkatalog des Wissensrads (für Bots; bei eigenem Stoff leer). */
  catalogId?: number;
  /** Nur in der Sicht beim Tippen: Hinweise für die Tastatur. */
  signs?: boolean;
  numeric?: boolean;
  words?: boolean;
}

export type ClassPhase = 'class' | 'challenger' | 'reveal' | 'finished';

/** Was die Auflösung einer Runde ergeben hat (nur Zahlen, keine Namen). */
export interface RoundOutcome {
  classRight: number;
  classGain: number;
  challengerRight: boolean;
  challengerGain: number;
  /** Punkte der Klassengröße nach Jokern. */
  base: number;
}

export interface ClassState {
  seats: number;
  /** Fragen; in der Sicht nur die laufende, sonst null. */
  questions: (ClassQuestion | null)[];
  round: number;
  phase: ClassPhase;
  /** Herausforderer je Runde (fest Platz 0 oder reihum). */
  challengers: SeatId[];
  /** Antworten tippen statt wählen (#2216): keine Joker, die Antworten bleiben bis zur Auflösung verborgen. */
  typed?: boolean;
  textLevel?: TextTolerance;
  /** Nur beim Tippen: Schlüssel für den Würfel der Bots (in der Sicht leer). */
  botSeed?: string;
  /** Antworten je Platz (Klasse und Herausforderer); die Sicht zeigt nur die eigene. Beim Tippen −1 für „etwas anderes“. */
  answers: (number | null)[];
  /** Wer in dieser Runde schon abgegeben hat. */
  answered: boolean[];
  /** Antwort des Herausforderers; in der Sicht erst bei der Auflösung. */
  chosen: number | null;
  /** Vom Joker „50:50“ gestrichene Antworten der laufenden Runde. */
  removed: number[];
  /** Verteilung der Klassenantworten (je Antwort die Zahl); in der Sicht nur mit Joker „Klasse fragen“ oder nach der Auflösung. */
  classDist: number[] | null;
  /** Joker, die ein Platz noch hat. */
  jokers: { ask: boolean[]; fifty: boolean[] };
  /** In dieser Runde eingesetzte Joker. */
  used: { ask: boolean; fifty: boolean };
  /** Aufholrunde: Der Platz lag zuletzt falsch (in der Sicht nur der eigene). */
  behind: boolean[];
  classScore: number;
  challengerScore: number;
  outcome: RoundOutcome | null;
  /** Wer schon einmal Herausforderer war (für die Siegerliste bei wechselndem Herausforderer). */
  everChallenger: boolean[];
  answerMs: number | null;
  revealMs: number;
  advance: 'auto' | 'lead';
  /** Eigener Lernstoff: Karteikarte, Platz und ob er richtig lag (in der Sicht nur der eigene Platz). */
  learned?: { row: string; seat: SeatId; sure: boolean }[];
  /** Leitung (#2346): getippte Texte der laufenden Frage und Stand vor der Auflösung, damit sich eine Antwort ändern lässt. Nie in der Sicht. */
  said?: (string | null)[];
  judgeBase?: { classScore: number; challengerScore: number; behind: boolean[]; learned: number; history: number };
  /** Für die Nachlese (#2346). Nie in der Sicht. */
  history?: { round: number; outcomes: (ReviewOutcome | null)[]; skipped?: true }[];
}

export type ClassMove =
  | { type: 'answer'; option: number }
  | { type: 'typed'; text: string }
  /** Bots beim Tippen (#2216): Die Regeln würfeln je Stufe, ob sie es wissen. */
  | { type: 'quizBot'; level: BotLevel }
  | { type: 'joker'; kind: 'ask' | 'fifty' }
  | { type: 'close' }
  | { type: 'next' }
  | Exclude<LeadMove, { type: 'extend' }>;

/** Antwortzeit für die laufende Frage; beim Tippen je nach Werkzeug länger. Null: ohne Zeitlimit. */
export const answerMsOf = (state: Pick<ClassState, 'answerMs' | 'typed' | 'questions' | 'round'>): number | null =>
  state.answerMs === null ? null : Math.round(state.answerMs * answerTimeFactor(state.questions[state.round]?.tool, !!state.typed));

// ---------------------------------------------------------------- Fragen

function makeQuestion(id: string, text: string, answers: string[], info: string, rng: Rng, extra: TypedFields & { row?: string; catalogId?: number; image?: string } = {}): ClassQuestion {
  const order = rng.shuffle(answers.map((_, i) => i));
  const correct = order.indexOf(0);
  const fifty = rng
    .shuffle(order.map((_, i) => i).filter((i) => i !== correct))
    .slice(0, 2)
    .sort((a, b) => a - b);
  return { id, text, options: order.map((i) => answers[i]!), correct, fifty, info, ...extra };
}

/** Wandelt Auswahlfragen aus dem Lernstoff (Lernart `choice`) in Klassenfragen um; unbrauchbare fallen weg. */
export function classQuestionsFromLearn(items: readonly ChoiceItem[], rng: Rng, typed = false): ClassQuestion[] {
  const out: ClassQuestion[] = [];
  for (const item of itemsForAnswerMode(items, typed, CLASS_LEARN_MIN)) {
    const answers = [item.correct, ...item.wrong.slice(0, 3)].map((a) => a.trim());
    const stem = stemFromChoice(item);
    // Beim Tippen braucht es keine vier Antworten (z. B. „<“, „=“, „>“).
    if ((!stem.question.trim() && !stem.image) || (!typed && answers.length !== 4) || answers.some((a) => !a) || new Set(answers).size !== answers.length) continue;
    out.push(makeQuestion(stem.id, stem.question.trim(), answers, stem.info ?? '', rng, { row: stem.id, ...(stem.image ? { image: stem.image } : {}), ...(typed ? typedFieldsOf(stem) : {}) }));
  }
  return out;
}

function pickPool(options: Options, rounds: number, rng: Rng): ClassQuestion[] {
  const decoded = decodeLearnOption(options.lern, CLASS_LEARN_MIN);
  if (decoded?.kind === 'choice') {
    const own = classQuestionsFromLearn(decoded.items as ChoiceItem[], rng, !!typedSettingOf(options).typed);
    if (own.length >= CLASS_LEARN_MIN) return rng.shuffle(own).slice(0, rounds);
  }
  if (!hasQuestionCatalog()) throw new Error('Einer gegen die Klasse: Fragenkatalog nicht geladen');
  const fromCatalog = questionCatalog().flatMap((q) => {
    const answers = q.options.map((a) => a.trim());
    return new Set(answers).size === 4 ? [makeQuestion(`k${q.id}`, q.question, answers, q.info, rng, { catalogId: q.id, ...(q.image ? { image: q.image } : {}) })] : [];
  });
  return rng.shuffle(fromCatalog).slice(0, rounds);
}

// ---------------------------------------------------------------- Optionen

export const options: OptionSpec[] = [
  {
    id: 'count',
    label: 'Runden',
    description: 'So viele Fragen werden gestellt.',
    choices: [5, 10, 15].map((n) => ({ value: String(n), label: String(n) })),
    default: String(DEFAULT_ROUNDS),
  },
  {
    id: 'seconds',
    label: 'Antwortzeit',
    description: 'Für die Klasse und für den Herausforderer jeweils.',
    choices: [...[15, 20, 30, 45, 60].map((s) => ({ value: String(s), label: `${s} Sekunden` })), { value: 'none', label: 'Ohne Zeitlimit' }],
    default: String(DEFAULT_SECONDS),
  },
  {
    id: 'wechsel',
    label: 'Herausforderer',
    description: 'Fest bleibt Platz 1 der Herausforderer; wechselnd ist jede Runde der nächste Platz dran.',
    choices: [
      { value: 'nein', label: 'Fest: Platz 1' },
      { value: 'ja', label: 'Wechselnd: reihum' },
    ],
    default: 'nein',
  },
  {
    id: 'advance',
    label: 'Nach der Auflösung',
    description: 'Zum Besprechen in der Klasse wartet das Spiel auf den Herausforderer.',
    choices: [
      { value: 'auto', label: 'Geht von selbst weiter' },
      { value: 'lead', label: 'Herausforderer tippt „Weiter“' },
    ],
    default: 'auto',
  },
  learnOptionSpec(['choice'], CLASS_LEARN_MIN),
  ...answerModeOptions('Beim Tippen gibt es keine Joker.'),
];

// ---------------------------------------------------------------- Regeln

const falses = (n: number) => new Array<boolean>(n).fill(false);

export function setup(seats: number, opts: Options, seed: string): ClassState {
  const rng = Rng.fromSeed(seed, meta.id);
  const rounds = Math.max(3, Number(opts.count ?? DEFAULT_ROUNDS) || DEFAULT_ROUNDS);
  const questions = pickPool(opts, rounds, rng);
  const challengers = questions.map((_, round) => (opts.wechsel === 'ja' ? round % seats : 0));
  const seconds = opts.seconds ?? String(DEFAULT_SECONDS);
  return {
    seats,
    questions,
    round: 0,
    phase: 'class',
    challengers,
    answers: new Array(seats).fill(null),
    answered: falses(seats),
    chosen: null,
    removed: [],
    classDist: null,
    jokers: { ask: new Array(seats).fill(!typedSettingOf(opts).typed), fifty: new Array(seats).fill(!typedSettingOf(opts).typed) },
    ...(typedSettingOf(opts).typed ? { ...typedSettingOf(opts), botSeed: seed } : {}),
    used: { ask: false, fifty: false },
    behind: falses(seats),
    classScore: 0,
    challengerScore: 0,
    outcome: null,
    everChallenger: challengers.length > 0 ? Array.from({ length: seats }, (_, s) => s === challengers[0]) : falses(seats),
    answerMs: seconds === 'none' ? null : (Number(seconds) || DEFAULT_SECONDS) * 1000,
    revealMs: REVEAL_MS,
    advance: opts.advance === 'lead' ? 'lead' : 'auto',
  };
}

export const challengerOf = (state: Pick<ClassState, 'challengers' | 'round'>): SeatId => state.challengers[state.round] ?? 0;
const classSeats = (state: ClassState): SeatId[] => Array.from({ length: state.seats }, (_, s) => s).filter((s) => s !== challengerOf(state));
const openClassSeats = (state: ClassState): SeatId[] => classSeats(state).filter((s) => !state.answered[s]);

/** Größe der Klasse (alle außer dem Herausforderer). */
export const classSize = (state: Pick<ClassState, 'seats'>): number => state.seats - 1;

/** Grundpunkte des Herausforderers bei richtiger Antwort: die Klassengröße, je Joker halbiert (aufgerundet). */
export function challengerBase(size: number, used: { ask: boolean; fifty: boolean }): number {
  let base = size;
  if (used.ask) base = Math.ceil(base / 2);
  if (used.fifty) base = Math.ceil(base / 2);
  return base;
}

export function currentPlayers(state: ClassState): Actor[] {
  const timer: Actor[] = state.answerMs === null ? [] : ['system'];
  switch (state.phase) {
    case 'class':
      return [...openClassSeats(state), ...timer];
    case 'challenger':
      return [challengerOf(state), ...timer];
    case 'reveal':
      return state.advance === 'lead' ? [challengerOf(state)] : ['system'];
    default:
      return [];
  }
}

export function legalMoves(state: ClassState, actor: Actor): ClassMove[] {
  switch (state.phase) {
    case 'class':
      if (actor === 'system') return state.answerMs === null ? [] : [{ type: 'close' }];
      if (!openClassSeats(state).includes(actor)) return [];
      // Getippt: ein Beispielzug, erlaubt ist jeder kurze Text (isLegal).
      return state.typed ? [{ type: 'typed', text: '?' }] : [0, 1, 2, 3].map((option) => ({ type: 'answer' as const, option }));
    case 'challenger': {
      if (actor === 'system') return state.answerMs === null ? [] : [{ type: 'close' }];
      if (actor !== challengerOf(state)) return [];
      if (state.typed) return [{ type: 'typed', text: '?' }];
      const moves: ClassMove[] = [0, 1, 2, 3].filter((o) => !state.removed.includes(o)).map((option) => ({ type: 'answer' as const, option }));
      if (state.jokers.ask[actor] && !state.used.ask) moves.push({ type: 'joker', kind: 'ask' });
      if (state.jokers.fifty[actor] && !state.used.fifty) moves.push({ type: 'joker', kind: 'fifty' });
      return moves;
    }
    case 'reveal':
      return (actor === 'system') === (state.advance === 'auto') && (actor === 'system' || actor === challengerOf(state)) ? [{ type: 'next' }] : [];
    default:
      return [];
  }
}

/** Antworten, die die Leitung gelten lassen oder streichen kann: getippte, nach der Auflösung. */
function judgeable(state: ClassState): LeadAnswer[] {
  const question = state.questions[state.round];
  if (!state.typed || state.phase !== 'reveal' || !question) return [];
  return (state.said ?? []).flatMap((said, seat) =>
    said === null || said === undefined ? [] : [{ seat, ok: state.answers[seat] === question.correct, said, question: question.text, solution: question.options[question.correct]! }],
  );
}

export const classLead: LeadHook<ClassState> = {
  moves(state) {
    if (state.phase === 'class' || state.phase === 'challenger') return [{ type: 'solve' }, { type: 'skip' }];
    return judgeMoves(judgeable(state));
  },
  answers: judgeable,
};

export function isLegal(state: ClassState, actor: Actor, move: ClassMove): boolean {
  if (!move || typeof move !== 'object') return false;
  if (isLeadMove(move)) return leadAllowed(classLead, state, actor, move);
  if (move.type === 'typed' || move.type === 'quizBot') {
    // Erlaubt, solange der Beispielzug erlaubt ist.
    if (!state.typed || actor === 'system' || !legalMoves(state, actor).some((m) => m.type === 'typed')) return false;
    return move.type === 'typed' ? isTypedText(move.text) : ['easy', 'medium', 'hard'].includes(move.level);
  }
  return legalMoves(state, actor).some((m) => {
    if (m.type !== move.type) return false;
    if (m.type === 'answer') return move.type === 'answer' && m.option === move.option;
    if (m.type === 'joker') return move.type === 'joker' && m.kind === move.kind;
    return true;
  });
}

function nextRound(state: ClassState, events: GameEvent[]): ClassState {
  const round = state.round + 1;
  if (round >= state.questions.length) {
    events.push({ type: 'gameOver' });
    return { ...state, phase: 'finished' };
  }
  events.push({ type: 'nextRound', round });
  const challenger = state.challengers[round] ?? 0;
  const { said: _said, judgeBase: _judgeBase, ...rest } = state;
  return {
    ...rest,
    round,
    phase: 'class',
    answers: new Array(state.seats).fill(null),
    answered: falses(state.seats),
    chosen: null,
    removed: [],
    classDist: null,
    used: { ask: false, fifty: false },
    outcome: null,
    everChallenger: state.everChallenger.map((was, s) => was || s === challenger),
  };
}

/** Die Klasse ist fertig (oder die Zeit läuft ab): Verteilung festhalten, der Herausforderer ist dran. */
function closeClass(state: ClassState, events: GameEvent[]): ClassState {
  const dist = [0, 0, 0, 0];
  for (const seat of classSeats(state)) {
    const answer = state.answers[seat];
    if (answer !== null && answer !== undefined && answer >= 0) dist[answer]! += 1;
  }
  events.push({ type: 'classClosed' });
  return { ...state, phase: 'challenger', classDist: state.typed ? null : dist };
}

function reveal(state: ClassState, events: GameEvent[]): ClassState {
  const question = state.questions[state.round]!;
  const challenger = challengerOf(state);
  const seats = classSeats(state);
  const size = classSize(state);
  const right = seats.filter((s) => state.answers[s] === question.correct);
  const classGain = right.reduce((sum, s) => sum + (state.behind[s] ? 2 : 1), 0);
  const challengerRight = state.chosen === question.correct;
  const base = challengerBase(size, state.used);
  const challengerGain = challengerRight ? base + (size - right.length) : 0;
  const behind = state.behind.map((_, s) => s !== challenger && state.answers[s] !== question.correct);
  const learned = question.row
    ? [...(state.learned ?? []), ...state.answers.flatMap((a, seat) => (a === null ? [] : [{ row: question.row!, seat, sure: a === question.correct }]))]
    : state.learned;
  events.push({ type: 'revealed', round: state.round, ok: challengerRight });
  const outcomes = state.answers.map((a): ReviewOutcome => (a === null ? 'skipped' : a === question.correct ? 'right' : 'wrong'));
  return {
    ...state,
    judgeBase: { classScore: state.classScore, challengerScore: state.challengerScore, behind: state.behind, learned: state.learned?.length ?? 0, history: state.history?.length ?? 0 },
    history: [...(state.history ?? []), { round: state.round, outcomes }],
    phase: 'reveal',
    behind,
    classScore: state.classScore + classGain,
    challengerScore: state.challengerScore + challengerGain,
    outcome: { classRight: right.length, classGain, challengerRight, challengerGain, base },
    ...(learned ? { learned } : {}),
  };
}

export function applyMove(state: ClassState, actor: Actor, move: ClassMove): MoveResult<ClassState> {
  if (!isLegal(state, actor, move)) throw new Error('Unerlaubter Zug.');
  const events: GameEvent[] = [];
  const question = state.questions[state.round]!;

  if (move.type === 'next') return { state: nextRound(state, events), events };

  if (move.type === 'solve') {
    // Die Verteilung der Klasse gehört zur Auflösung, auch wenn die Klasse noch nicht fertig war.
    const closed = state.phase === 'class' ? closeClass(state, events) : state;
    return { state: reveal(closed, events), events };
  }

  if (move.type === 'skip') {
    events.push({ type: 'skipped', round: state.round });
    const history = [...(state.history ?? []), { round: state.round, outcomes: [], skipped: true as const }];
    return { state: nextRound({ ...state, history }, events), events };
  }

  if (move.type === 'judge') {
    // Zurück auf den Stand vor der Auflösung, die eine Antwort ändern und neu auflösen.
    const base = state.judgeBase!;
    const answers = [...state.answers];
    answers[move.seat] = move.ok ? question.correct : -1;
    const before: ClassState = {
      ...state,
      answers,
      chosen: move.seat === challengerOf(state) ? answers[move.seat]! : state.chosen,
      classScore: base.classScore,
      challengerScore: base.challengerScore,
      behind: base.behind,
      ...(state.learned ? { learned: state.learned.slice(0, base.learned) } : {}),
      history: (state.history ?? []).slice(0, base.history),
    };
    events.push({ type: 'judged', seat: move.seat, ok: move.ok });
    return { state: reveal({ ...before, classDist: state.classDist }, []), events };
  }

  if (move.type === 'close') {
    events.push({ type: 'timeUp', phase: state.phase });
    return { state: state.phase === 'class' ? closeClass(state, events) : reveal(state, events), events };
  }

  if (move.type === 'joker') {
    const seat = actor as SeatId;
    events.push({ type: 'joker', kind: move.kind });
    const jokers = { ask: [...state.jokers.ask], fifty: [...state.jokers.fifty] };
    jokers[move.kind][seat] = false;
    const used = { ...state.used, [move.kind]: true };
    return { state: { ...state, jokers, used, ...(move.kind === 'fifty' ? { removed: [...question.fifty] } : {}) }, events };
  }

  const seat = actor as SeatId;
  let option: number;
  if (move.type === 'typed') option = checkTyped(move.text, question, state.textLevel).option;
  else if (move.type === 'quizBot') {
    const rng = Rng.fromSeed(state.botSeed ?? meta.id, `bot:${state.round}:${seat}`);
    option = rng.chance(ACCURACY[move.level]) ? question.correct : -1;
  } else option = move.option;
  const answers = [...state.answers];
  answers[seat] = option;
  if (move.type === 'typed') state = { ...state, said: Array.from({ length: state.seats }, (_, s) => (s === seat ? move.text : (state.said?.[s] ?? null))) };
  const answered = [...state.answered];
  answered[seat] = true;
  events.push({ type: 'answered', seat });
  if (state.phase === 'challenger') return { state: reveal({ ...state, answers, answered, chosen: option }, events), events };
  const after = { ...state, answers, answered };
  // Haben alle abgegeben, muss niemand auf die Uhr warten.
  return { state: openClassSeats(after).length === 0 ? closeClass(after, events) : after, events };
}

/** Die offene Frage steht ohne Lösung und ohne Erklärung (`info`) in der Sicht; beides kommt erst mit der Auflösung. */
export function playerView(state: ClassState, seat: SeatId | 'spectator'): ClassState {
  const shown = state.phase === 'reveal' || state.phase === 'finished';
  const open = state.phase !== 'finished';
  const { said: _said, judgeBase: _judgeBase, history: _history, ...visible } = state;
  return {
    ...visible,
    questions: state.questions.map((q, i) => (q && i === state.round && open ? { ...(shown ? q : state.typed ? redactTypedQuestion(q) : { ...q, correct: -1, info: '' }), fifty: [] } : null)),
    // Beim Tippen verriete „−1“, dass die eigene Antwort sicher falsch ist: Bis zur Auflösung heißt es nur „abgegeben“.
    answers: state.answers.map((a, i) => (i !== seat || a === null ? null : state.typed && !shown ? -1 : a)),
    ...(state.typed ? { botSeed: '' } : {}),
    chosen: shown ? state.chosen : null,
    classDist: shown || state.used.ask ? state.classDist : null,
    behind: state.behind.map((b, i) => i === seat && b),
    ...(state.learned ? { learned: state.learned.filter((e) => e.seat === seat) } : {}),
  };
}

export function result(state: ClassState): Result | null {
  if (state.phase !== 'finished') return null;
  if (state.classScore === state.challengerScore) return { kind: 'draw', reason: `${state.classScore} : ${state.challengerScore}` };
  const challengerWins = state.challengerScore > state.classScore;
  const everyone = Array.from({ length: state.seats }, (_, s) => s);
  const challengers = everyone.filter((s) => state.everChallenger[s]);
  const winners = challengerWins ? challengers : everyone.filter((s) => !state.everChallenger[s]);
  return { kind: 'win', winners: winners.length > 0 ? winners : everyone, reason: challengerWins ? 'Herausforderer' : 'Klasse' };
}

export function describeMove(view: ClassState, move: ClassMove): string {
  if (isLeadMove(move)) return describeLeadMove(move);
  switch (move.type) {
    case 'typed':
      return `Antwort „${move.text}“ tippen`;
    case 'quizBot':
      return 'Bot antwortet';
    case 'close':
      return view.phase === 'class' ? 'Zeit für die Klasse ist um' : 'Zeit zum Antworten ist um';
    case 'next':
      return 'Weiter zur nächsten Frage';
    case 'joker':
      return move.kind === 'ask' ? 'Joker „Klasse fragen“ einsetzen' : 'Joker „50:50“ einsetzen';
    case 'answer': {
      const text = view.questions[view.round]?.options[move.option];
      return text ? `Antwort ${'ABCD'[move.option]}: ${text}` : `Antwort ${move.option + 1}`;
    }
  }
}

// ---------------------------------------------------------------- Bots

/** Trefferquote je Stufe (Klasse und Herausforderer). */
const ACCURACY = { easy: 0.45, medium: 0.65, hard: 0.85 } as const;

function knownCorrect(view: ClassState): number {
  const question = view.questions[view.round];
  if (!question || question.catalogId === undefined || !hasQuestionCatalog()) return -1;
  const known = questionCatalog().find((q) => q.id === question.catalogId);
  return known ? question.options.indexOf(known.options[0]!.trim()) : -1;
}

/** Bots kennen die Lösung nur aus dem Katalog (wie beim Button Quiz); bei eigenem Stoff raten sie, der Herausforderer nutzt dann die Joker. */
export const classBot: BotDefinition<ClassState, ClassMove> = {
  id: 'einer-gegen-alle-bot',
  name: 'Klassenfuchs',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, seat, level, rng }) {
    if (view.phase === 'reveal') return { type: 'next' };
    if (view.typed) return { type: 'quizBot', level };
    const correct = knownCorrect(view);
    const open = [0, 1, 2, 3].filter((o) => !view.removed.includes(o));
    if (view.phase === 'challenger') {
      if (view.jokers.ask[seat] && !view.used.ask && (correct < 0 || rng.chance(0.15))) return { type: 'joker', kind: 'ask' };
      if (view.jokers.fifty[seat] && !view.used.fifty && (correct < 0 ? rng.chance(0.5) : rng.chance(0.1))) return { type: 'joker', kind: 'fifty' };
      if (view.classDist && correct < 0) {
        // Ohne Wissen folgt der Bot der Mehrheit der Klasse.
        const best = Math.max(...open.map((o) => view.classDist![o]!));
        return { type: 'answer', option: rng.pick(open.filter((o) => view.classDist![o] === best)) };
      }
    }
    if (correct >= 0 && open.includes(correct) && rng.chance(ACCURACY[level])) return { type: 'answer', option: correct };
    const wrong = open.filter((o) => o !== correct);
    return { type: 'answer', option: rng.pick(wrong.length > 0 ? wrong : open) };
  },
  delayMs: ({ view, move, rng }) => {
    if (move.type === 'next') return 1500;
    const limit = answerMsOf(view) ?? 10_000;
    if (move.type === 'joker') return 1200;
    return view.phase === 'challenger' ? (1500 + rng.next() * 2500) * answerTimeFactor(view.questions[view.round]?.tool, !!view.typed) : 800 + rng.next() * limit * 0.4;
  },
};

export const gameModule: GameModule<ClassState, ClassMove> = {
  info: meta,
  options,
  timePresets: { relaxed: { kind: 'none' }, normal: { kind: 'none' }, fast: { kind: 'none' } },
  prepare: (context: PrepareContext) => prepareCatalog(context),
  setup,
  currentPlayers,
  legalMoves,
  isLegal,
  applyMove,
  describeMove,
  lead: classLead,
  review: classReview,
  systemDelayMs: (state) => (state.phase === 'class' || state.phase === 'challenger' ? (answerMsOf(state) ?? 0) : state.phase === 'reveal' ? state.revealMs : 0),
  systemTimerKey: (state) => `${state.phase}:${state.round}`,
  playerView,
  sampleHidden: (view) => structuredClone(view),
  result,
  bots: [classBot],
};

/** Nachlese (#2346): je erledigte Runde Frage, Lösung und wie es je Platz ausging. */
export function classReview(state: ClassState): ReviewMark[] {
  return (state.history ?? []).flatMap<ReviewMark>((entry) => {
    const question = state.questions[entry.round];
    if (!question) return [];
    const base = { key: question.id, question: question.text, answer: question.options[question.correct]!, ...(question.image ? { image: question.image } : {}) };
    if (entry.skipped) return [{ ...base, seat: null, outcome: 'skipped' as const }];
    return entry.outcomes.flatMap((outcome, seat) => (outcome ? [{ ...base, seat, outcome }] : []));
  });
}

/** Für `GameUi.learning` (#793): je beantwortete Frage eigenen Stoffs, ob der Platz richtig lag. */
export function classLearningReport(state: ClassState, seat: SeatId): { row: string; sure: boolean }[] {
  return (state.learned ?? []).filter((e) => e.seat === seat).map(({ row, sure }) => ({ row, sure }));
}
