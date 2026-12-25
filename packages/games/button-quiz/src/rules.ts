/*
 * Button Quiz: Eine Frage mit vier Antworten erscheint für alle. Wer zuerst den Buzzer drückt (die Spielleitung
 * nimmt die Züge der Reihe nach an, online entscheidet also die Ankunft beim Server), darf antworten. Richtig gibt
 * `points`, falsch kostet `points` oder die Hälfte; die falsche Antwort scheidet aus, der Spieler ist bei dieser
 * Frage raus, die anderen dürfen erneut buzzern. Drückt niemand, löst die Uhr (Systemzug) ohne Punkte auf.
 *
 * Die richtige Antwort steht nur im Spielstand; die Sicht zeigt sie erst in der Auflösung, sonst gleicht sie allen
 * Plätzen. Die Fragen kommen wie bei der Teamstaffel aus eigenem Lernstoff (`choice`) oder dem Kompendium.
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
  sharedGoalOptions,
  sharedResult,
  sharedTargetOf,
} from '@brett-und-blatt/engine';
import { hasQuestionCatalog, prepare as prepareCatalog, questionCatalog } from '@brett-und-blatt/game-knowledge-wheel';
import { meta } from './meta';

export const BUTTON_LEARN_MIN = 12;
const DEFAULT_COUNT = 15;
const DEFAULT_SECONDS = 20;
/** Zeit zum Antworten nach dem Buzzer. */
export const ANSWER_MS = 10_000;
export const REVEAL_MS = 6_000;
export const POINTS = 10;

export interface ButtonQuestion extends TypedFields {
  id: string;
  text: string;
  /** Vier Antworten. */
  options: string[];
  /** Index der richtigen Antwort; in der Sicht -1 bis zur Auflösung. */
  correct: number;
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

export type ButtonPhase = 'ask' | 'answer' | 'reveal' | 'finished';

export interface ButtonState {
  seats: number;
  /** Alle Fragen; in der Sicht nur die laufende (und früher gestellte), sonst null. */
  questions: (ButtonQuestion | null)[];
  round: number;
  phase: ButtonPhase;
  /** Wer gebuzzert hat und gerade antwortet. */
  buzzer: SeatId | null;
  /** Plätze, die bei dieser Frage schon falsch lagen oder aussetzen. */
  locked: SeatId[];
  /** Antworten, die schon falsch waren. */
  ruledOut: number[];
  scores: number[];
  /** Punkteänderung je Platz in dieser Frage. */
  gained: number[];
  /** Wer gewonnen hat, wenn aufgelöst: Platz oder null (niemand). */
  solver: SeatId | null;
  /** Letzte Antwort (für die Anzeige). */
  last: { seat: SeatId; option: number; ok: boolean | null } | null;
  /** Wartezeit für das Buzzern in Millisekunden. */
  askMs: number;
  answerMs: number;
  revealMs: number;
  penalty: 'full' | 'half';
  /** Gemeinsames Klassenziel in Prozent gelöster Fragen (#2346); fehlt bei der Rangliste. */
  shared?: number;
  solvedCount?: number;
  askedCount?: number;
  /** Antworten tippen statt wählen (#2216); die Sicht zeigt die Antworten der offenen Frage nicht. */
  typed?: boolean;
  textLevel?: TextTolerance;
  /** Nur beim Tippen: Schlüssel für den Würfel der Bots (in der Sicht leer). */
  botSeed?: string;
  /** Eigener Lernstoff: Karteikarte, Platz und ob er richtig lag. */
  learned?: { row: string; seat: SeatId; sure: boolean }[];
  /** Leitung (#2346): der zuletzt getippte Text dieser Frage. Nie in der Sicht. */
  said?: { seat: SeatId; text: string };
  /** Für die Nachlese (#2346): je erledigte Frage, wer falsch lag und wer sie löste. Nie in der Sicht. */
  history?: { round: number; wrong: SeatId[]; solver: SeatId | null; skipped?: true }[];
}

export type ButtonMove =
  | { type: 'buzz' }
  | { type: 'pick'; option: number }
  | { type: 'typed'; text: string }
  /** Bots beim Tippen (#2216): Die Regeln würfeln je Stufe, ob sie es wissen. */
  | { type: 'quizBot'; level: BotLevel }
  | { type: 'close' }
  | { type: 'next' }
  | Exclude<LeadMove, { type: 'extend' }>;

/** Zeit zum Antworten für die laufende Frage; beim Tippen je nach Werkzeug länger. */
export const answerMsOf = (state: Pick<ButtonState, 'answerMs' | 'typed' | 'questions' | 'round'>): number =>
  Math.round(state.answerMs * answerTimeFactor(state.questions[state.round]?.tool, !!state.typed));

// ---------------------------------------------------------------- Fragen

export function buttonQuestionsFromLearn(items: readonly ChoiceItem[], rng: Rng, typed = false): ButtonQuestion[] {
  const out: ButtonQuestion[] = [];
  for (const item of itemsForAnswerMode(items, typed, BUTTON_LEARN_MIN)) {
    const answers = [item.correct, ...item.wrong.slice(0, 3)].map((a) => a.trim());
    const stem = stemFromChoice(item);
    // Beim Tippen braucht es keine vier Antworten (z. B. „<“, „=“, „>“).
    if ((!stem.question.trim() && !stem.image) || (!typed && answers.length !== 4) || answers.some((a) => !a) || new Set(answers).size !== answers.length) continue;
    out.push(makeQuestion(stem.id, stem.question.trim(), answers, stem.info ?? '', rng, { row: stem.id, ...(stem.image ? { image: stem.image } : {}), ...(typed ? typedFieldsOf(stem) : {}) }));
  }
  return out;
}

function makeQuestion(id: string, text: string, answers: string[], info: string, rng: Rng, extra: TypedFields & { row?: string; catalogId?: number; image?: string } = {}): ButtonQuestion {
  const order = rng.shuffle(answers.map((_, i) => i));
  return { id, text, options: order.map((i) => answers[i]!), correct: order.indexOf(0), info, ...extra };
}

function pickPool(options: Options, rng: Rng): ButtonQuestion[] {
  const count = Math.max(BUTTON_LEARN_MIN, Number(options.count ?? DEFAULT_COUNT) || DEFAULT_COUNT);
  const decoded = decodeLearnOption(options.lern, BUTTON_LEARN_MIN);
  if (decoded?.kind === 'choice') {
    const own = buttonQuestionsFromLearn(decoded.items as ChoiceItem[], rng, !!typedSettingOf(options).typed);
    if (own.length >= BUTTON_LEARN_MIN) return rng.shuffle(own).slice(0, count);
  }
  if (!hasQuestionCatalog()) throw new Error('Button Quiz: Fragenkatalog nicht geladen');
  const fromCatalog = questionCatalog().flatMap((q) => {
    const answers = q.options.map((a) => a.trim());
    return new Set(answers).size === 4 ? [makeQuestion(`k${q.id}`, q.question, answers, q.info, rng, { catalogId: q.id, ...(q.image ? { image: q.image } : {}) })] : [];
  });
  return rng.shuffle(fromCatalog).slice(0, count);
}

// ---------------------------------------------------------------- Spielmodul

export const options: OptionSpec[] = [
  {
    id: 'count',
    label: 'Fragen',
    description: 'So viele Fragen werden gestellt.',
    // Es gibt mindestens `BUTTON_LEARN_MIN` Fragen: Die Beschriftung nennt, was wirklich gespielt wird.
    choices: [10, 15, 25].map((n) => ({ value: String(n), label: String(Math.max(BUTTON_LEARN_MIN, n)) })),
    default: String(DEFAULT_COUNT),
  },
  {
    id: 'seconds',
    label: 'Zeit zum Buzzern',
    description: 'So lange läuft die Frage, bevor ohne Buzzer aufgelöst wird. Ohne Zeitlimit läuft auch beim Antworten keine Uhr.',
    choices: [...[10, 20, 30].map((n) => ({ value: String(n), label: `${n} s` })), { value: 'none', label: 'Ohne Zeitlimit' }],
    default: String(DEFAULT_SECONDS),
  },
  {
    id: 'penalty',
    label: 'Minuspunkte',
    description: 'Eine falsche Antwort kostet so viele Punkte wie eine richtige bringt – oder nur die Hälfte.',
    choices: [
      { value: 'full', label: 'volle' },
      { value: 'half', label: 'halbe' },
    ],
    default: 'full',
  },
  learnOptionSpec(['choice'], BUTTON_LEARN_MIN),
  ...answerModeOptions(),
  ...sharedGoalOptions('Gezählt werden die Fragen, die irgendjemand richtig löst.'),
];

const loss = (state: Pick<ButtonState, 'penalty'>) => (state.penalty === 'half' ? POINTS / 2 : POINTS);

function setup(seats: number, opts: Options, seed: string): ButtonState {
  const rng = Rng.fromSeed(seed, meta.id);
  return {
    seats,
    questions: pickPool(opts, rng),
    round: 0,
    phase: 'ask',
    buzzer: null,
    locked: [],
    ruledOut: [],
    scores: new Array(seats).fill(0),
    gained: new Array(seats).fill(0),
    solver: null,
    last: null,
    askMs: opts.seconds === 'none' ? 0 : (Number(opts.seconds) || DEFAULT_SECONDS) * 1000,
    answerMs: opts.seconds === 'none' ? 0 : ANSWER_MS,
    revealMs: REVEAL_MS,
    penalty: opts.penalty === 'half' ? 'half' : 'full',
    ...(sharedTargetOf(opts) !== undefined ? { shared: sharedTargetOf(opts) } : {}),
    ...(typedSettingOf(opts).typed ? { ...typedSettingOf(opts), botSeed: seed } : {}),
  };
}

const seatsList = (state: ButtonState): SeatId[] => Array.from({ length: state.seats }, (_, i) => i);

function currentPlayers(state: ButtonState): Actor[] {
  switch (state.phase) {
    case 'ask':
      return [...seatsList(state).filter((s) => !state.locked.includes(s)), ...(state.askMs > 0 ? (['system'] as const) : [])];
    case 'answer':
      return [state.buzzer!, ...(state.answerMs > 0 ? (['system'] as const) : [])];
    case 'reveal':
      return [0, 'system'];
    default:
      return [];
  }
}

function legalMoves(state: ButtonState, actor: Actor): ButtonMove[] {
  switch (state.phase) {
    case 'ask':
      if (actor === 'system') return state.askMs > 0 ? [{ type: 'close' }] : [];
      return state.locked.includes(actor) ? [] : [{ type: 'buzz' }];
    case 'answer':
      if (actor === 'system') return state.answerMs > 0 ? [{ type: 'close' }] : [];
      if (actor !== state.buzzer) return [];
      // Getippt: ein Beispielzug, erlaubt ist jeder kurze Text (isLegal); die Antworten stehen nicht in den Zügen.
      if (state.typed) return [{ type: 'typed', text: '?' }];
      return [0, 1, 2, 3].filter((o) => !state.ruledOut.includes(o)).map((option) => ({ type: 'pick' as const, option }));
    case 'reveal':
      return actor === 0 || actor === 'system' ? [{ type: 'next' }] : [];
    default:
      return [];
  }
}

/** Die letzte getippte Antwort, solange die Frage offen ist oder niemand danach richtig lag. */
function judgeable(state: ButtonState): LeadAnswer[] {
  const question = state.questions[state.round];
  const said = state.said;
  if (!state.typed || !said || !question) return [];
  const ok = state.phase === 'reveal' && state.solver === said.seat;
  const wrong = !ok && state.locked.includes(said.seat) && (state.phase === 'ask' || (state.phase === 'reveal' && state.solver === null));
  // Die Lösung erst mit der Auflösung: Solange weitergebuzzert wird, spielt die Leitung vielleicht selbst mit.
  const solved = state.phase === 'reveal' ? { solution: question.options[question.correct]! } : {};
  return ok || wrong ? [{ seat: said.seat, ok, said: said.text, question: question.text, ...solved }] : [];
}

export const buttonLead: LeadHook<ButtonState> = {
  moves(state) {
    const open: LeadMove[] = state.phase === 'ask' || state.phase === 'answer' ? [{ type: 'solve' }, { type: 'skip' }] : [];
    return [...open, ...judgeMoves(judgeable(state))];
  },
  answers: judgeable,
};

/** Hält fest, wie die laufende Frage ausging (eine Änderung der Leitung ersetzt den Eintrag). */
function remember(state: ButtonState, entry: { wrong: SeatId[]; solver: SeatId | null; skipped?: true }): ButtonState {
  const history = [...(state.history ?? []).filter((h) => h.round !== state.round), { round: state.round, ...entry }];
  if (state.shared === undefined) return { ...state, history };
  const asked = history.filter((h) => !h.skipped);
  return { ...state, history, solvedCount: asked.filter((h) => h.solver !== null).length, askedCount: asked.length };
}

function isLegal(state: ButtonState, actor: Actor, move: ButtonMove): boolean {
  if (!move || typeof move !== 'object') return false;
  if (isLeadMove(move)) return leadAllowed(buttonLead, state, actor, move);
  if (move.type === 'typed' || move.type === 'quizBot') {
    if (!state.typed || state.phase !== 'answer' || actor !== state.buzzer) return false;
    return move.type === 'typed' ? isTypedText(move.text) : ['easy', 'medium', 'hard'].includes(move.level);
  }
  return legalMoves(state, actor).some((m) => m.type === move.type && (m.type !== 'pick' || (move.type === 'pick' && m.option === move.option)));
}

function reveal(state: ButtonState, solver: SeatId | null, events: GameEvent[]): ButtonState {
  events.push({ type: 'revealed', round: state.round, solver });
  return remember({ ...state, phase: 'reveal', buzzer: null, solver }, { wrong: state.locked, solver });
}

function applyMove(state: ButtonState, actor: Actor, move: ButtonMove): MoveResult<ButtonState> {
  if (!isLegal(state, actor, move)) throw new Error('Unerlaubter Zug.');
  const events: GameEvent[] = [];
  const question = state.questions[state.round]!;

  if (move.type === 'solve') return { state: reveal(state, null, events), events };

  if (move.type === 'judge') {
    const seat = move.seat;
    // Gelten lassen: Abzug zurück, Punkte her. Streichen: umgekehrt.
    const sign = move.ok ? 1 : -1;
    const delta = sign * (POINTS + loss(state));
    const locked = move.ok ? state.locked.filter((s) => s !== seat) : [...state.locked, seat];
    const solver = move.ok ? seat : null;
    const at = question.row ? (state.learned ?? []).map((e) => e.seat === seat && e.row === question.row).lastIndexOf(true) : -1;
    events.push({ type: 'judged', seat, ok: move.ok });
    const next: ButtonState = {
      ...state,
      phase: 'reveal',
      buzzer: null,
      solver,
      locked,
      scores: state.scores.map((v, s) => (s === seat ? v + delta : v)),
      gained: state.gained.map((v, s) => (s === seat ? v + delta : v)),
      last: { seat, option: move.ok ? question.correct : -1, ok: move.ok },
      ...(at >= 0 ? { learned: state.learned!.map((e, i) => (i === at ? { ...e, sure: move.ok } : e)) } : {}),
    };
    return { state: remember(next, { wrong: locked, solver }), events };
  }

  if (move.type === 'buzz') {
    events.push({ type: 'buzzed', seat: actor as SeatId });
    return { state: { ...state, phase: 'answer', buzzer: actor as SeatId }, events };
  }

  const advance = (from: ButtonState): MoveResult<ButtonState> => {
    const round = from.round + 1;
    const { said: _said, ...rest } = from;
    if (round >= from.questions.length) {
      events.push({ type: 'gameOver' });
      return { state: { ...rest, phase: 'finished', buzzer: null }, events };
    }
    events.push({ type: 'nextRound', round });
    return { state: { ...rest, round, phase: 'ask', buzzer: null, locked: [], ruledOut: [], gained: new Array(from.seats).fill(0), solver: null, last: null }, events };
  };

  if (move.type === 'next') return advance(state);
  if (move.type === 'skip') {
    events.push({ type: 'skipped', round: state.round });
    return advance(remember(state, { wrong: [], solver: null, skipped: true }));
  }

  // Falsche oder fehlende Antwort des Buzzers: Minuspunkte, Platz gesperrt, Antwort scheidet aus.
  const miss = (current: ButtonState, option: number | null): MoveResult<ButtonState> => {
    const seat = current.buzzer!;
    const scores = [...current.scores];
    const gained = [...current.gained];
    scores[seat]! -= loss(current);
    gained[seat]! -= loss(current);
    const locked = [...current.locked, seat];
    const ruledOut = option === null ? current.ruledOut : [...current.ruledOut, option];
    events.push({ type: 'picked', seat, ok: false });
    const learned = question.row ? [...(current.learned ?? []), { row: question.row, seat, sure: false }] : current.learned;
    const next: ButtonState = { ...current, scores, gained, locked, ruledOut, buzzer: null, phase: 'ask', last: { seat, option: option ?? -1, ok: false }, ...(learned ? { learned } : {}) };
    // Alle falsch oder gesperrt: aufgelöst.
    return { state: next.locked.length >= next.seats ? reveal(next, null, events) : next, events };
  };

  if (move.type === 'close') {
    events.push({ type: 'timeUp', phase: state.phase });
    if (state.phase === 'answer') return miss(state, null);
    // Niemand hat rechtzeitig gebuzzert.
    return { state: reveal(state, null, events), events };
  }

  const seat = state.buzzer!;
  if (move.type === 'typed') state = { ...state, said: { seat, text: move.text } };
  let option: number;
  if (move.type === 'typed') {
    if (!checkTyped(move.text, question, state.textLevel).right) return miss(state, null);
    option = question.correct;
  } else if (move.type === 'quizBot') {
    const rng = Rng.fromSeed(state.botSeed ?? meta.id, `bot:${state.round}:${seat}:${state.locked.length}`);
    if (!rng.chance(BOT[move.level].accuracy)) return miss(state, null);
    option = question.correct;
  } else {
    if (move.option !== question.correct) return miss(state, move.option);
    option = move.option;
  }
  const scores = [...state.scores];
  const gained = [...state.gained];
  scores[seat]! += POINTS;
  gained[seat]! += POINTS;
  events.push({ type: 'picked', seat, ok: true });
  const learned = question.row ? [...(state.learned ?? []), { row: question.row, seat, sure: true }] : state.learned;
  const after: ButtonState = { ...state, scores, gained, last: { seat, option, ok: true }, ...(learned ? { learned } : {}) };
  return { state: reveal(after, seat, events), events };
}

/** Die offene Frage steht ohne Lösung und ohne Erklärung (`info`) in der Sicht; beides kommt erst mit der Auflösung. */
function playerView(state: ButtonState): ButtonState {
  const shown = state.phase === 'reveal' || state.phase === 'finished';
  const { said: _said, history: _history, ...visible } = state;
  return {
    ...visible,
    questions: state.questions.map((q, i) => (q && i === state.round && state.phase !== 'finished' ? (shown ? q : state.typed ? redactTypedQuestion(q) : { ...q, correct: -1, info: '' }) : null)),
    ...(state.typed ? { botSeed: '' } : {}),
  };
}

/** Gelöste und gestellte Fragen (übersprungene zählen nicht) – der Stand fürs Klassenziel. */
export function buttonProgress(state: Pick<ButtonState, 'solvedCount' | 'askedCount'>): { solved: number; asked: number } {
  return { solved: state.solvedCount ?? 0, asked: state.askedCount ?? 0 };
}

function result(state: ButtonState): Result | null {
  if (state.phase !== 'finished') return null;
  if (state.shared !== undefined) {
    const { solved, asked } = buttonProgress(state);
    return sharedResult(solved, asked, state.shared, state.scores.map((_, seat) => seat));
  }
  const best = Math.max(...state.scores);
  return { kind: 'win', winners: state.scores.flatMap((score, seat) => (score === best ? [seat] : [])) };
}

function describeMove(view: ButtonState, move: ButtonMove): string {
  if (isLeadMove(move)) return describeLeadMove(move);
  if (move.type === 'buzz') return 'Buzzer drücken';
  if (move.type === 'next') return 'Weiter zur nächsten Frage';
  if (move.type === 'typed') return `Antwort „${move.text}“ tippen`;
  if (move.type === 'quizBot') return 'Bot antwortet';
  if (move.type === 'close') return view.phase === 'answer' ? 'Zeit zum Antworten ist um' : 'Zeit zum Buzzern ist um';
  const text = view.questions[view.round]?.options[move.option];
  return text ? `Antwort „${text}“ geben` : `Antwort ${move.option + 1} geben`;
}

// ---------------------------------------------------------------- Bots

/** Trefferquote und Bedenkzeit (Millisekunden, von bis) je Stufe. */
const BOT = {
  easy: { accuracy: 0.5, buzz: [4000, 18000] },
  medium: { accuracy: 0.75, buzz: [2500, 12000] },
  hard: { accuracy: 0.92, buzz: [1500, 7000] },
} as const;

/** Computerspieler kennen die Lösung nur aus dem Katalog (wie der Bibelkenner); bei eigenem Stoff raten sie. */
export const buttonBot: BotDefinition<ButtonState, ButtonMove> = {
  id: 'button-quiz-bot',
  name: 'Klingelfuchs',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, level, rng }) {
    if (view.phase === 'reveal') return { type: 'next' };
    if (view.phase === 'ask') return { type: 'buzz' };
    if (view.typed) return { type: 'quizBot', level };
    const question = view.questions[view.round]!;
    const open = [0, 1, 2, 3].filter((o) => !view.ruledOut.includes(o));
    const known = question.catalogId !== undefined && hasQuestionCatalog() ? questionCatalog().find((q) => q.id === question.catalogId) : undefined;
    const correct = known ? question.options.indexOf(known.options[0]!.trim()) : -1;
    if (correct >= 0 && open.includes(correct) && rng.chance(BOT[level].accuracy)) return { type: 'pick', option: correct };
    const wrong = open.filter((o) => o !== correct);
    return { type: 'pick', option: rng.pick(wrong.length > 0 ? wrong : open) };
  },
  delayMs: ({ view, move, level, rng }) => {
    if (move.type === 'next') return 1500;
    if (move.type === 'pick' || move.type === 'typed' || move.type === 'quizBot') return (1200 + rng.next() * 2800) * answerTimeFactor(view.questions[view.round]?.tool, !!view.typed);
    const [from, to] = BOT[level].buzz;
    return from + rng.next() * (to - from);
  },
};

export const gameModule: GameModule<ButtonState, ButtonMove> = {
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
  lead: buttonLead,
  review: buttonReview,
  systemDelayMs: (state) => (state.phase === 'ask' ? state.askMs : state.phase === 'answer' ? answerMsOf(state) : state.phase === 'reveal' ? state.revealMs : 0),
  systemTimerKey: (state) => `${state.phase}:${state.round}:${state.locked.length}`,
  playerView,
  sampleHidden: (view) => structuredClone(view),
  result,
  bots: [buttonBot],
};

/** Nachlese (#2346): falsche Antworten je Frage; löste sie niemand und versuchte es niemand, gilt sie als übersprungen. */
export function buttonReview(state: ButtonState): ReviewMark[] {
  return (state.history ?? []).flatMap((entry) => {
    const question = state.questions[entry.round];
    if (!question) return [];
    const base = { key: question.id, question: question.text, answer: question.options[question.correct]!, ...(question.image ? { image: question.image } : {}) };
    const marks: ReviewMark[] = entry.wrong.map((seat) => ({ ...base, seat, outcome: 'wrong' as const }));
    if (entry.solver !== null) marks.push({ ...base, seat: entry.solver, outcome: 'right' as const });
    else if (entry.skipped || marks.length === 0) marks.push({ ...base, seat: null, outcome: 'skipped' as const });
    return marks;
  });
}

/** Für `GameUi.learning` (#793): je beantwortete Frage eigenen Stoffs, ob der Platz richtig lag. */
export function buttonLearningReport(state: ButtonState, seat: SeatId): { row: string; sure: boolean }[] {
  return (state.learned ?? []).filter((e) => e.seat === seat).map(({ row, sure }) => ({ row, sure }));
}
