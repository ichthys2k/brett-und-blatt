import {
  QUIZ_BOT_KNOWS,
  Rng,
  answerModeOptions,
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
  poolTimeFactor,
  typedQuestionFlags,
  typedSettingOf,
  type BotLevel,
  type TextTolerance,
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
  itemsForAnswerMode,
  sharedGoalOptions,
  sharedResult,
  sharedTargetOf,
} from '@brett-und-blatt/engine';
import {
  hasQuestionCatalog,
  questionById,
  questionCatalog,
  questionsFromLearn,
  usableForQuiz,
  type BibleQuestion,
  type QuestionCategory,
  type QuestionDifficulty,
} from './questions';

export type { QuestionCategory, QuestionDifficulty };

export type QuizPhase = 'question' | 'reveal' | 'done';

export interface RoundQuestion {
  questionId: number;
  category: QuestionCategory;
  difficulty: QuestionDifficulty;
  emojis: string;
  shuffledOptions: readonly string[];
  correctOptionIndex: number;
  info: string;
  bibleLink?: string;
  /** Eigener Lernstoff: die Frage als Satz. */
  prompt?: string;
  /** Eigener Lernstoff (#2216): Zeichnung oder Bilddatei zur Frage. */
  image?: string;
  /** Beim Tippen: Antwort-Werkzeug, Form und Hinweis; `signs`/`numeric` nur in der Sicht. */
  tool?: string;
  form?: string;
  hint?: string;
  signs?: boolean;
  numeric?: boolean;
  words?: boolean;
}

export interface PlayerAnswer {
  submitted: boolean;
  chosenIndex: number | null;
  correct: boolean | null;
  pointsEarned: number;
}

export interface BibleQuizState {
  seats: number;
  totalRounds: number;
  currentRound: number;
  phase: QuizPhase;
  currentQuestion: RoundQuestion;
  plannedQuestionIds: number[];
  answers: (PlayerAnswer | null)[];
  scores: number[];
  streaks: number[];
  correctCounts: number[];
  /**
   * Eigener Lernstoff (#793): alle Fragen dieser Partie samt Lösungen – nur im Spielstand, nie in der Sicht. `own` ist der Name des
   * Stoffs, `rows` die Kennung der Karteikarte je Frage (Nummer 1 = Index 0), `results` je beantwortete Frage, wer richtig lag.
   */
  custom?: BibleQuestion[];
  own?: string;
  rows?: string[];
  results?: { id: number; correct: (boolean | null)[] }[];
  /** Eigener Stoff wird getippt (#2216). */
  typed?: boolean;
  textLevel?: TextTolerance;
  /** Gemeinsames Klassenziel in Prozent richtiger Antworten (#2346), dazu die Zahl der gewerteten Fragen. */
  shared?: number;
  counted?: number;
  /** Leitung (#2346): getippte Texte und Stand vor der Auflösung. Nie in der Sicht. */
  said?: (string | null)[];
  judgeBase?: { scores: number[]; streaks: number[]; correctCounts: number[] };
  /** Für die Nachlese (#2346). Nie in der Sicht. */
  history?: { id: number; correct: (boolean | null)[]; skipped?: true }[];
  rng: RngState;
}

export type BibleQuizMove =
  | { type: 'answer'; optionIndex: number }
  | { type: 'typed'; text: string }
  /** Bots beim Tippen: Sie sehen keine Antworten; die Regeln würfeln je Stufe, ob sie die Lösung wissen. */
  | { type: 'quizBot'; level: BotLevel }
  | { type: 'next' }
  | Exclude<LeadMove, { type: 'extend' }>;

/** So viele Auswahlfragen braucht eigener Stoff mindestens. */
export const QUIZ_LEARN_MIN = 5;

export const options: OptionSpec[] = [
  {
    id: 'rounds',
    label: 'Fragenanzahl',
    default: '10',
    choices: [
      { value: '5', label: '5 Fragen (Kurz)' },
      { value: '10', label: '10 Fragen (Standard)' },
      { value: '15', label: '15 Fragen (Ausführlich)' },
      { value: '20', label: '20 Fragen (Große Runde)' },
      { value: 'all', label: 'Alle Fragen der Kategorie' },
    ],
  },
  {
    id: 'difficulty',
    label: 'Schwierigkeitsverlauf',
    default: 'progressive',
    choices: [
      { value: 'progressive', label: 'Steigend (Leicht ➔ Mittel ➔ Schwer)' },
      { value: 'mixed', label: 'Bunt gemischt (Zufällig)' },
      { value: 'easy', label: 'Nur Leicht (⭐)' },
      { value: 'medium', label: 'Nur Mittel (⭐⭐)' },
      { value: 'hard', label: 'Nur Schwer (⭐⭐⭐)' },
    ],
  },
  {
    id: 'category',
    label: 'Themenbereich',
    default: 'all',
    choices: [
      { value: 'all', label: 'Alle Themenbereiche' },
      { value: 'at', label: 'Altes Testament' },
      { value: 'nt', label: 'Neues Testament' },
      { value: 'parables', label: 'Gleichnisse' },
      { value: 'people', label: 'Personen' },
      { value: 'verses', label: 'Verse & Zitate' },
    ],
  },
  // Eigener Lernstoff (#793): Auswahlfragen statt der Bibelfragen; Themenbereich und Schwierigkeitsfilter gelten dann nicht.
  learnOptionSpec(['choice'], QUIZ_LEARN_MIN),
  ...answerModeOptions('Nur bei eigenem Lernstoff.'),
  ...sharedGoalOptions('Gezählt werden die richtigen Antworten aller.'),
];

function ownQuestions(gameOptions: Options): { name: string; questions: BibleQuestion[]; rows: string[] } | null {
  const decoded = decodeLearnOption(gameOptions.lern, QUIZ_LEARN_MIN);
  if (!decoded || decoded.kind !== 'choice') return null;
  const typed = !!typedSettingOf(gameOptions).typed;
  const usable = itemsForAnswerMode((decoded.items as ChoiceItem[]).filter((item) => usableForQuiz(item, typed)), typed, QUIZ_LEARN_MIN);
  const questions = questionsFromLearn(usable, typed);
  return questions.length >= QUIZ_LEARN_MIN ? { name: decoded.name, questions, rows: usable.map((item) => item.id) } : null;
}

/** Eine Frage dieser Partie: aus dem eigenen Stoff oder aus dem Katalog. */
function rawQuestion(state: Pick<BibleQuizState, 'custom'>, id: number): BibleQuestion | undefined {
  return state.custom ? state.custom.find((q) => q.id === id) : questionById(id);
}

export const timePresets: TimePresets = {
  relaxed: { kind: 'perMove', moveMs: 45_000 },
  normal: { kind: 'perMove', moveMs: 30_000 },
  fast: { kind: 'perMove', moveMs: 15_000 },
};

export const PRAISES = [
  'Amen! 🙏',
  'Halleluja! ✨',
  'Göttlich! 🌟',
  'Gesegnet! 🕊️',
  'Weise! 📖',
  'Hervorragend! ⭐',
  'Volltreffer! 🎯',
] as const;

/** Beim Tippen mehr Zeit, je nach Werkzeug (#2216). */
export function timePresetsFor(gameOptions: Options): TimePresets {
  const own = typedSettingOf(gameOptions).typed ? ownQuestions(gameOptions) : null;
  if (!own) return timePresets;
  const factor = poolTimeFactor(own.questions.map((q) => q.tool), true);
  const scaled = (moveMs: number) => ({ kind: 'perMove' as const, moveMs: Math.round(moveMs * factor) });
  return { relaxed: scaled(45_000), normal: scaled(30_000), fast: scaled(15_000) };
}

function filterQuestions(categoryOpt: string): BibleQuestion[] {
  const alle = questionCatalog();
  if (categoryOpt === 'at') {
    return alle.filter((q) => q.category === 'Altes Testament');
  }
  if (categoryOpt === 'nt') {
    return alle.filter((q) => q.category === 'Neues Testament');
  }
  if (categoryOpt === 'parables') {
    return alle.filter((q) => q.category === 'Gleichnisse');
  }
  if (categoryOpt === 'people') {
    return alle.filter((q) => q.category === 'Personen');
  }
  if (categoryOpt === 'verses') {
    return alle.filter((q) => q.category === 'Verse');
  }
  return [...alle];
}

function buildRoundQuestion(raw: BibleQuestion, rng: Rng): RoundQuestion {
  const perm = rng.shuffle(raw.options.map((_, i) => i));
  const shuffledOptions = perm.map((idx) => raw.options[idx]!);
  const correctOptionIndex = perm.indexOf(0);
  return {
    questionId: raw.id,
    category: raw.category,
    difficulty: raw.difficulty,
    emojis: raw.emojis,
    shuffledOptions,
    correctOptionIndex,
    info: raw.info,
    ...(raw.bibleLink ? { bibleLink: raw.bibleLink } : {}),
    ...(raw.prompt ? { prompt: raw.prompt } : {}),
    ...(raw.image ? { image: raw.image } : {}),
    ...(raw.tool ? { tool: raw.tool } : {}),
    ...(raw.form ? { form: raw.form } : {}),
    ...(raw.hint ? { hint: raw.hint } : {}),
  };
}

/**
 * Richtige Antwort und Erklärung einer Frage aus dem Katalog (dort ist Option 0 richtig).
 * Die Sicht verbirgt beides während der Fragephase; Bots und `sampleHidden` holen es von hier.
 */
export function solutionOf(question: RoundQuestion, state?: Pick<BibleQuizState, 'custom' | 'own'>): Pick<RoundQuestion, 'correctOptionIndex' | 'info' | 'bibleLink'> {
  // Eigener Stoff: In der Sicht fehlt er, dann ist die Lösung unbekannt (-1).
  const raw = state?.own !== undefined ? state.custom?.find((q) => q.id === question.questionId) : questionById(question.questionId);
  if (!raw) return { correctOptionIndex: question.correctOptionIndex, info: question.info, ...(question.bibleLink ? { bibleLink: question.bibleLink } : {}) };
  return {
    correctOptionIndex: question.shuffledOptions.indexOf(raw.options[0]),
    info: raw.info,
    ...(raw.bibleLink ? { bibleLink: raw.bibleLink } : {}),
  };
}

/** Beim Tippen verraten die Antworten die Lösung: Sie bleiben bis zur Auflösung weg. */
function withoutOptions(question: RoundQuestion): RoundQuestion {
  const flags = typedQuestionFlags({ options: question.shuffledOptions, correct: question.correctOptionIndex });
  return { ...withoutSolution(question), shuffledOptions: [], ...flags };
}

/** Frage ohne Lösung: so sieht sie jeder, bis alle geantwortet haben. */
function withoutSolution(question: RoundQuestion): RoundQuestion {
  const { bibleLink: _link, ...rest } = question;
  return { ...rest, correctOptionIndex: -1, info: '' };
}

function planQuestions(
  pool: BibleQuestion[],
  difficultyOpt: string,
  targetCount: number,
  rng: Rng,
): number[] {
  if (pool.length === 0) return [1];

  let selected: BibleQuestion[] = [];

  if (difficultyOpt === 'easy' || difficultyOpt === 'medium' || difficultyOpt === 'hard') {
    const targetDiff: QuestionDifficulty = difficultyOpt === 'easy' ? 1 : difficultyOpt === 'medium' ? 2 : 3;
    const matching = rng.shuffle(pool.filter((q) => q.difficulty === targetDiff));
    const fallback = rng.shuffle(pool.filter((q) => q.difficulty !== targetDiff));
    selected = [...matching, ...fallback].slice(0, targetCount);
  } else if (difficultyOpt === 'progressive') {
    const d1 = rng.shuffle(pool.filter((q) => q.difficulty === 1));
    const d2 = rng.shuffle(pool.filter((q) => q.difficulty === 2));
    const d3 = rng.shuffle(pool.filter((q) => q.difficulty === 3));

    const count1 = Math.round(targetCount * 0.3);
    const count3 = Math.round(targetCount * 0.3);
    const count2 = Math.max(1, targetCount - count1 - count3);

    const part1 = d1.slice(0, count1);
    const part2 = d2.slice(0, count2);
    const part3 = d3.slice(0, count3);

    const usedIds = new Set([...part1, ...part2, ...part3].map((q) => q.id));
    const remainingPool = rng.shuffle(pool.filter((q) => !usedIds.has(q.id)));

    selected = [...part1, ...part2, ...part3];
    while (selected.length < targetCount && remainingPool.length > 0) {
      selected.push(remainingPool.pop()!);
    }
  } else {
    // mixed
    selected = rng.shuffle([...pool]).slice(0, targetCount);
  }

  return selected.map((q) => q.id);
}

export function setup(seats: number, gameOptions: Options, seed: string): BibleQuizState {
  const own = ownQuestions(gameOptions);
  if (!own && !hasQuestionCatalog()) {
    throw new Error('Bibel-Quiz: Der Fragenkatalog fehlt – die Plattform muss ihn vor dem Start laden (`prepare`).');
  }
  const rng = Rng.fromSeed(seed, 'bible-quiz');
  const pool = own ? own.questions : filterQuestions(gameOptions.category ?? 'all');

  let targetRounds = 10;
  if (gameOptions.rounds === '5') targetRounds = 5;
  else if (gameOptions.rounds === '15') targetRounds = 15;
  else if (gameOptions.rounds === '20') targetRounds = 20;
  else if (gameOptions.rounds === 'all') targetRounds = pool.length;
  targetRounds = Math.min(targetRounds, pool.length);

  const plannedQuestionIds = planQuestions(
    pool,
    gameOptions.difficulty ?? 'progressive',
    targetRounds,
    rng,
  );

  const firstQuestionRaw =
    (own ? own.questions.find((q) => q.id === plannedQuestionIds[0]) : questionById(plannedQuestionIds[0] ?? 0)) ?? pool[0] ?? questionCatalog()[0]!;
  const firstQuestion = buildRoundQuestion(firstQuestionRaw, rng);

  return {
    ...(own ? { custom: own.questions, own: own.name, rows: own.rows, results: [], ...typedSettingOf(gameOptions) } : {}),
    seats,
    totalRounds: plannedQuestionIds.length,
    currentRound: 1,
    phase: 'question',
    currentQuestion: firstQuestion,
    plannedQuestionIds,
    answers: Array.from({ length: seats }, () => null),
    scores: Array.from({ length: seats }, () => 0),
    streaks: Array.from({ length: seats }, () => 0),
    correctCounts: Array.from({ length: seats }, () => 0),
    rng: rng.state,
    ...(sharedTargetOf(gameOptions) !== undefined ? { shared: sharedTargetOf(gameOptions), counted: 0 } : {}),
  };
}

export function currentPlayers(state: BibleQuizState): Actor[] {
  if (state.phase === 'done') return [];
  if (state.phase === 'reveal') {
    // In der Auflösung darf Platz 0 (Spielleitung / Einzelspieler) zur nächsten Frage schalten
    return [0];
  }
  // Phase 'question': alle Plätze, die noch nicht geantwortet haben
  const active: Actor[] = [];
  for (let s = 0; s < state.seats; s++) {
    if (state.answers[s] === null || !state.answers[s]?.submitted) {
      active.push(s);
    }
  }
  return active;
}

export function legalMoves(state: BibleQuizState, actor: Actor): BibleQuizMove[] {
  if (state.phase === 'done') return [];
  if (typeof actor !== 'number' || actor < 0 || actor >= state.seats) return [];

  if (state.phase === 'reveal') {
    return actor === 0 ? [{ type: 'next' }] : [];
  }

  if (state.phase === 'question') {
    if (state.answers[actor]?.submitted) return [];
    // Getippt: ein Beispielzug, erlaubt ist jeder kurze Text (isLegal).
    if (state.typed) return [{ type: 'typed', text: '?' }];
    return [
      { type: 'answer', optionIndex: 0 },
      { type: 'answer', optionIndex: 1 },
      { type: 'answer', optionIndex: 2 },
      { type: 'answer', optionIndex: 3 },
    ];
  }

  return [];
}

/** Die richtige Antwort als Text und die Frage, aus dem vollen Stand. */
function solutionText(state: BibleQuizState, id: number): { question: string; answer: string; image?: string } | null {
  const raw = rawQuestion(state, id);
  return raw ? { question: raw.prompt ?? raw.emojis, answer: raw.options[0]!, ...(raw.image ? { image: raw.image } : {}) } : null;
}

function judgeable(state: BibleQuizState): LeadAnswer[] {
  const text = state.typed && state.phase === 'reveal' ? solutionText(state, state.currentQuestion.questionId) : null;
  if (!text) return [];
  return (state.said ?? []).flatMap((said, seat) => (said ? [{ seat, ok: state.answers[seat]?.correct === true, said, question: text.question, solution: text.answer }] : []));
}

export const bibleLead: LeadHook<BibleQuizState> = {
  moves(state) {
    if (state.phase === 'question') return [{ type: 'solve' }, { type: 'skip' }];
    return judgeMoves(judgeable(state));
  },
  answers: judgeable,
};

export function isLegal(state: BibleQuizState, actor: Actor, move: BibleQuizMove): boolean {
  if (!move || typeof move.type !== 'string') return false;
  if (isLeadMove(move)) return leadAllowed(bibleLead, state, actor, move);
  if (typeof actor !== 'number' || actor < 0 || actor >= state.seats) return false;

  if (state.phase === 'reveal') {
    return move.type === 'next' && actor === 0;
  }

  if (state.phase === 'question') {
    if (state.answers[actor]?.submitted) return false;
    if (state.typed) {
      if (move.type === 'typed') return isTypedText(move.text);
      return move.type === 'quizBot' && ['easy', 'medium', 'hard'].includes(move.level);
    }
    if (move.type !== 'answer') return false;
    // -1 heißt „keine Antwort“ (Zeitablauf, siehe `timeoutMove`); es steht nicht in der Zugliste.
    return Number.isInteger(move.optionIndex) && move.optionIndex >= -1 && move.optionIndex < 4;
  }

  return false;
}

export function applyMove(
  state: BibleQuizState,
  actor: Actor,
  move: BibleQuizMove,
): MoveResult<BibleQuizState> {
  if (!isLegal(state, actor, move)) return { state, events: [] };
  if (isLeadMove(move)) return applyLead(state, move as Extract<BibleQuizMove, { type: 'solve' | 'skip' | 'judge' }>);
  if (typeof actor !== 'number') return { state, events: [] };

  if (move.type !== 'next') {
    const current = state.currentQuestion;
    let chosenIndex: number;
    let rngState = state.rng;
    if (move.type === 'typed') {
      const raw = rawQuestion(state, current.questionId);
      const right = !!raw && checkTyped(move.text, { options: raw.options, correct: 0, strict: raw.strict, typing: raw.typing, aliases: raw.aliases }, state.textLevel).right;
      chosenIndex = right ? current.correctOptionIndex : -1;
    } else if (move.type === 'quizBot') {
      const rng = new Rng(state.rng);
      chosenIndex = rng.chance(QUIZ_BOT_KNOWS[move.level]) ? current.correctOptionIndex : -1;
      rngState = rng.state;
    } else chosenIndex = move.optionIndex;
    const isCorrect = chosenIndex === current.correctOptionIndex;
    const pointsEarned = pointsFor(state, state.streaks[actor] ?? 0, isCorrect);

    const answers = state.answers.map((ans, idx) =>
      idx === actor
        ? {
            submitted: true,
            chosenIndex,
            correct: isCorrect,
            pointsEarned,
          }
        : ans,
    );
    if (move.type === 'typed') state = { ...state, said: Array.from({ length: state.seats }, (_, s) => (s === actor ? move.text : (state.said?.[s] ?? null))) };

    // Prüfen, ob alle Plätze geantwortet haben
    const allAnswered = answers.every((a) => a !== null && a.submitted);
    const events: GameEvent[] = [
      {
        type: 'answered',
        seat: actor,
        correct: isCorrect,
        pointsEarned,
        // Solange noch jemand überlegt, erfahren die anderen nicht, ob es richtig war (`eventView`).
        ...(allAnswered ? {} : { open: true }),
      },
    ];
    if (!allAnswered) {
      return {
        state: { ...state, answers, rng: rngState },
        events,
      };
    }

    // Alle haben abgegeben -> Auswertung & Übergang in 'reveal'
    return { state: evaluate({ ...state, rng: rngState, answers }, events), events };
  }

  if (move.type === 'next') return nextRound(state);

  return { state, events: [] };
}

const pointsFor = (state: BibleQuizState, streak: number, correct: boolean): number => {
  if (!correct) return 0;
  const base = state.currentQuestion.difficulty === 3 ? 30 : state.currentQuestion.difficulty === 2 ? 20 : 10;
  return base + (streak + 1 >= 3 ? 5 : 0);
};

/** Punkte, Serien und Auflösung aus den Antworten der Runde; der Stand davor bleibt für die Leitung. */
function evaluate(state: BibleQuizState, events: GameEvent[]): BibleQuizState {
  const { answers } = state;
  const id = state.currentQuestion.questionId;
  const correct = answers.map((a) => a?.correct ?? null);
  events.push({ type: 'reveal', correctIndex: state.currentQuestion.correctOptionIndex, info: state.currentQuestion.info });
  return {
    ...state,
    phase: 'reveal',
    judgeBase: { scores: state.scores, streaks: state.streaks, correctCounts: state.correctCounts },
    scores: state.scores.map((sc, idx) => sc + (answers[idx]?.pointsEarned ?? 0)),
    streaks: state.streaks.map((st, idx) => (answers[idx]?.correct ? st + 1 : 0)),
    correctCounts: state.correctCounts.map((cc, idx) => cc + (answers[idx]?.correct ? 1 : 0)),
    history: [...(state.history ?? []), { id, correct }],
    ...(state.shared !== undefined ? { counted: [...(state.history ?? []), { id, correct }].filter((h) => !('skipped' in h)).length } : {}),
    ...(state.results ? { results: [...state.results, { id, correct }] } : {}),
  };
}

function applyLead(state: BibleQuizState, move: Extract<BibleQuizMove, { type: 'solve' | 'skip' | 'judge' }>): MoveResult<BibleQuizState> {
  const events: GameEvent[] = [];
  if (move.type === 'solve') return { state: evaluate(state, events), events };
  if (move.type === 'skip') {
    const history = [...(state.history ?? []), { id: state.currentQuestion.questionId, correct: [], skipped: true as const }];
    const next = nextRound({ ...state, history });
    return { state: next.state, events: [{ type: 'skipped', round: state.currentRound }, ...next.events] };
  }
  const base = state.judgeBase!;
  const answers = state.answers.map((ans, idx) =>
    idx === move.seat && ans
      ? { ...ans, correct: move.ok, chosenIndex: move.ok ? state.currentQuestion.correctOptionIndex : -1, pointsEarned: pointsFor(state, base.streaks[idx] ?? 0, move.ok) }
      : ans,
  );
  const before: BibleQuizState = { ...state, answers, scores: base.scores, streaks: base.streaks, correctCounts: base.correctCounts, history: state.history!.slice(0, -1), ...(state.results ? { results: state.results.slice(0, -1) } : {}) };
  return { state: evaluate(before, events), events: [{ type: 'judged', seat: move.seat, ok: move.ok }] };
}

/** Nächste Frage oder Ende. Was nur zur laufenden Frage gehört (getippter Wortlaut, Stand davor), fällt weg. */
function nextRound(full: BibleQuizState): MoveResult<BibleQuizState> {
  const { said: _said, judgeBase: _judgeBase, ...state } = full;
  if (state.currentRound >= state.totalRounds) {
    const events: GameEvent[] = [{ type: 'quizDone', scores: state.scores }];
    return {
      state: {
        ...state,
        phase: 'done',
      },
      events,
    };
  }

  const nextRound = state.currentRound + 1;
  const nextQuestionId = state.plannedQuestionIds[nextRound - 1];
  const alle = state.custom ?? questionCatalog();
  const nextRaw =
    rawQuestion(state, nextQuestionId ?? 0) ?? alle[nextRound % alle.length] ?? alle[0]!;

  const rng = new Rng(state.rng);
  const nextQuestion = buildRoundQuestion(nextRaw, rng);

  const events: GameEvent[] = [{ type: 'nextQuestion', round: nextRound }];

  return {
    state: {
      ...state,
      currentRound: nextRound,
      phase: 'question',
      currentQuestion: nextQuestion,
      answers: Array.from({ length: state.seats }, () => null),
      rng: rng.state,
    },
    events,
  };
}

/** Nachlese (#2346): je erledigte Frage, wie es je Platz ausging. */
export function bibleReview(state: BibleQuizState): ReviewMark[] {
  return (state.history ?? []).flatMap<ReviewMark>((entry) => {
    const text = solutionText(state, entry.id);
    if (!text) return [];
    const base = { key: String(entry.id), ...text };
    if (entry.skipped) return [{ ...base, seat: null, outcome: 'skipped' as const }];
    return entry.correct.map((ok, seat) => ({ ...base, seat, outcome: ok === null ? ('skipped' as const) : ok ? ('right' as const) : ('wrong' as const) }));
  });
}

export function playerView(full: BibleQuizState, viewer: SeatId | 'spectator'): BibleQuizState {
  const { custom: _custom, said: _said, judgeBase: _judgeBase, history: _history, ...state } = full;
  if (state.phase === 'done' || state.phase === 'reveal') {
    return {
      ...state,
      rng: [0, 0, 0, 0],
      plannedQuestionIds: state.plannedQuestionIds.slice(0, state.currentRound),
    };
  }

  // Phase 'question': Verberge Lösung, gegnerische Antworten und zukünftige Fragen
  return {
    ...state,
    rng: [0, 0, 0, 0],
    currentQuestion: state.typed ? withoutOptions(state.currentQuestion) : withoutSolution(state.currentQuestion),
    plannedQuestionIds: state.plannedQuestionIds.slice(0, state.currentRound),
    answers: state.answers.map((ans, idx) => {
      if (!ans) return null;
      if (idx === viewer) return ans;
      return {
        submitted: true,
        chosenIndex: null,
        correct: null,
        pointsEarned: 0,
      };
    }),
  };
}

/** Vor der Auflösung sieht nur der antwortende Platz, ob seine Antwort richtig war. */
export function eventView(event: GameEvent, viewer: SeatId | 'spectator'): GameEvent {
  if (event.type !== 'answered' || !event.open || event.seat === viewer) return event;
  return { type: 'answered', seat: event.seat };
}

export function sampleHidden(
  view: BibleQuizState,
  viewer: SeatId,
  rng: Rng,
): BibleQuizState {
  // Eigener Stoff: Die Sicht kennt keine Lösung – die Probe denkt sich eine aus und Platzhalter für die übrigen Fragen.
  const own = view.own !== undefined;
  // Beim Tippen fehlen auch die Antworten: Platzhalter, aus denen dieselben Tastatur-Hinweise folgen.
  const placeholders = view.currentQuestion.signs ? ['<', '=', '>', '<'] : view.currentQuestion.numeric ? ['1', '2', '3', '4'] : ['?', '¿', '·', '…'];
  const guessed = own && view.phase === 'question' ? { ...view.currentQuestion, ...(view.typed ? { shuffledOptions: placeholders } : {}), correctOptionIndex: rng.int(4) } : null;
  const currentQuestion =
    guessed ?? (view.phase === 'question' ? { ...view.currentQuestion, ...solutionOf(view.currentQuestion, view) } : view.currentQuestion);
  const anzahl = own ? view.totalRounds : questionCatalog().length || 1;
  const custom = own
    ? Array.from({ length: Math.max(view.totalRounds, ...view.plannedQuestionIds) }, (_, i): BibleQuestion => {
        const id = i + 1;
        if (id === currentQuestion.questionId) {
          const c = currentQuestion.correctOptionIndex;
          const opts = currentQuestion.shuffledOptions;
          return { id, category: currentQuestion.category, difficulty: currentQuestion.difficulty, emojis: currentQuestion.emojis, options: [opts[c]!, ...opts.filter((_, k) => k !== c)] as unknown as BibleQuestion['options'], info: currentQuestion.info, ...(currentQuestion.prompt ? { prompt: currentQuestion.prompt } : {}), ...(currentQuestion.image ? { image: currentQuestion.image } : {}), ...(currentQuestion.tool ? { tool: currentQuestion.tool } : {}), ...(currentQuestion.form ? { form: currentQuestion.form } : {}), ...(currentQuestion.hint ? { hint: currentQuestion.hint } : {}) };
        }
        return { id, category: currentQuestion.category, difficulty: 2, emojis: '', options: ['?', '¿', '·', '…'], info: '', prompt: '?' };
      })
    : undefined;
  return {
    ...view,
    ...(custom ? { custom } : {}),
    rng: rng.state,
    currentQuestion,
    plannedQuestionIds: Array.from(
      { length: view.totalRounds },
      (_, idx) => view.plannedQuestionIds[idx] ?? ((idx + 1) % anzahl) + 1,
    ),
    answers: view.answers.map((ans, idx) => {
      if (!ans || idx === viewer || ans.chosenIndex !== null) return ans;
      const dummyChosen = rng.int(4);
      const isCorrect = dummyChosen === currentQuestion.correctOptionIndex;
      const basePoints =
        view.currentQuestion.difficulty === 3 ? 30 : view.currentQuestion.difficulty === 2 ? 20 : 10;
      return {
        submitted: true,
        chosenIndex: dummyChosen,
        correct: isCorrect,
        pointsEarned: isCorrect ? basePoints : 0,
      };
    }),
  };
}

/** Für den Karteikasten (#793): je Frage eigenen Stoffs, ob dieser Platz richtig lag. */
export function learningReport(state: BibleQuizState, seat: SeatId): { row: string; sure: boolean }[] {
  if (!state.rows || !state.results) return [];
  return state.results.flatMap((r) => {
    const row = state.rows![r.id - 1];
    const correct = r.correct[seat];
    return row && correct !== null && correct !== undefined ? [{ row, sure: correct }] : [];
  });
}

export function timeoutMove(state: BibleQuizState, seat: SeatId): BibleQuizMove {
  if (state.phase === 'reveal') return { type: 'next' };
  if (state.typed) return { type: 'typed', text: '?' };
  return { type: 'answer', optionIndex: -1 };
}

export function result(state: BibleQuizState): Result | null {
  if (state.phase !== 'done') return null;
  if (state.shared !== undefined) {
    const right = state.correctCounts.reduce((sum, n) => sum + n, 0);
    return sharedResult(right, state.seats * (state.counted ?? 0), state.shared, state.correctCounts.map((_, seat) => seat));
  }

  const maxScore = Math.max(...state.scores);
  const winners: SeatId[] = [];
  for (let s = 0; s < state.seats; s++) {
    if (state.scores[s] === maxScore) winners.push(s);
  }

  return {
    kind: 'win',
    winners,
  };
}
