import { describeLeadMove, isLeadMove, leadAllowed, type LeadHook, type LeadMove, type ReviewMark, type ReviewOutcome } from './lead';
import { Rng } from './random';
import { sharedGoalOptions, sharedResult, sharedTargetOf } from './shared-goal';
import type { Actor, BotLevel, GameEvent, GameInfo, GameModule, MoveResult, Options, OptionSpec, PrepareContext, Result, SeatId } from './types';

/*
 * Baustein für Klassenspiele: Eine Frage, alle antworten gleichzeitig und verdeckt, die Zeit
 * läuft, dann folgt die Auflösung und die nächste Frage. Jeder gibt je Runde genau einen Zug ab,
 * also bleibt auch eine Klasse mit 30 Kindern für den Server tragbar. Die Regeln kennen keine Uhr:
 * Den Zeitablauf löst die Spielleitung als Systemzug aus (`systemDelayMs`).
 */

export type RoundPhase = 'answer' | 'reveal' | 'finished';

export interface RoundState<Q, A> {
  seats: number;
  /** Künftige Fragen sind in der Sicht null, die laufende ohne Lösung. */
  questions: (Q | null)[];
  round: number;
  phase: RoundPhase;
  /** Fremde Antworten sind bis zur Auflösung verdeckt. */
  answers: (A | null)[];
  answered: boolean[];
  scores: number[];
  /** Punkte der letzten aufgelösten Runde. */
  gained: number[];
  answerMs: number | null;
  revealMs: number;
  /** Auflösung: Weiter von selbst oder durch Platz 1, etwa die Lehrkraft nach dem Besprechen. */
  advance: 'auto' | 'lead';
  /** Eigener Lernstoff (#793): je aufgelöste Frage die Karteikarte und je Platz, ob die Antwort saß (null: keine Antwort). */
  learned?: { row: string; sure: (boolean | null)[] }[];
  /**
   * Hinweisleiter (Zeitstrahl-Modus Zeitband, #1360): Die Antwortzeit hat `stages` Stufen, die nacheinander als Systemzug
   * `hint` aufgehen (je `stageMs`). `stage` ist die offene Stufe (ab 0), `answerStages` je Platz die Stufe beim Abgeben.
   * Fehlt bei Spielen ohne Stufen.
   */
  stages?: number;
  stage?: number;
  stageMs?: number;
  answerStages?: (number | null)[];
  /** Gemeinsames Klassenziel in Prozent (#2346), dazu die übersprungenen Runden. Fehlt bei der Rangliste. */
  shared?: number;
  skippedRounds?: number;
  /** Für die Nachlese (#2346): je erledigte Runde, wie es je Platz ausging; `skipped` = von der Leitung übersprungen. Nie in der Sicht. */
  history?: { round: number; skipped?: true; outcomes: (ReviewOutcome | null)[] }[];
}

export type RoundMove<A> = { type: 'answer'; answer: A } | { type: 'close' } | { type: 'next' } | { type: 'hint' } | Extract<LeadMove, { type: 'solve' | 'skip' }>;

/** Dauer einer Hinweisstufe ohne Zeitlimit. */
export const ROUND_STAGE_MS_UNLIMITED = 15_000;

export interface RoundGameSpec<Q, A> {
  info: GameInfo;
  options?: OptionSpec[];
  defaultSeconds: number;
  prepare?(context: PrepareContext): Promise<void>;
  /** Fragen der Partie; `count` ist die gewählte Anzahl. */
  pickQuestions(options: Options, count: number, rng: Rng): Q[];
  /** Die Frage ohne Lösung (und ohne Hinweise über der offenen Stufe `stage`). Muss bei einer schon verdeckten Frage dasselbe ergeben. */
  publicQuestion(question: Q, stage: number): Q;
  isValidAnswer(question: Q, answer: unknown): answer is A;
  /** Beispiele für `legalMoves`; erlaubt ist mehr, das prüft `isValidAnswer`. */
  sampleAnswers(question: Q): A[];
  /** `stages`: je Platz die Hinweisstufe beim Abgeben (ohne Hinweisleiter immer 0). */
  scoreRound(question: Q, answers: (A | null)[], stages: (number | null)[]): number[];
  /** Hinweisleiter (#1360): Zahl der Stufen je Runde für diese Optionen; fehlt sie oder ist sie 1, gibt es keine Stufen. */
  stages?(options: Options): number;
  botAnswer(question: Q, level: BotLevel, rng: Rng): A;
  botName: string;
  /** Zugtext einer Antwort (#335, #358), nur aus der öffentlichen Frage; fehlt er, steht dort die Antwort als JSON. */
  describeAnswer?(question: Q, answer: A): string;
  /** Eigener Lernstoff (#793): Kennung der Karteikarte einer Frage (fehlt bei mitgelieferten Fragen). */
  learnRow?(question: Q): string | undefined;
  /** Saß die Antwort? Für den Karteikasten (Gut bzw. Schwer). */
  learnSure?(question: Q, answer: A): boolean;
  /** Gemeinsames Klassenziel (#2346): Höchstpunktzahl je Platz und Runde und was dabei zählt; fehlt es, gibt es nur die Rangliste. */
  shared?: { max: number; counted: string };
  /** Nachlese (#2346): Frage und Lösung als Text und ob eine Antwort richtig ist; fehlt sie, gibt es keine Nachlese. */
  review?(question: Q): { question: string; answer: string; image?: string; right(answer: A): boolean } | null;
}

/** Für `GameUi.learning` (#793): je aufgelöste Frage eigenen Stoffs, ob die Antwort dieses Platzes saß. */
export function roundLearningReport<Q, A>(state: RoundState<Q, A>, seat: SeatId): { row: string; sure: boolean }[] {
  return (state.learned ?? []).flatMap((entry) => {
    const sure = entry.sure[seat];
    return sure === null || sure === undefined ? [] : [{ row: entry.row, sure }];
  });
}

/** Auswahl für alle Klassenspiele: Anzahl, Zeit und wie es nach der Auflösung weitergeht. */
export function roundOptions(defaultSeconds: number): OptionSpec[] {
  const seconds = [15, 20, 30, 45, 60];
  return [
    {
      id: 'count',
      label: 'Anzahl der Runden',
      choices: [5, 10, 15].map((n) => ({ value: String(n), label: String(n) })),
      default: '10',
    },
    {
      id: 'seconds',
      label: 'Antwortzeit',
      choices: [...seconds.map((s) => ({ value: String(s), label: `${s} Sekunden` })), { value: 'none', label: 'Ohne Zeitlimit' }],
      default: String(defaultSeconds),
    },
    {
      id: 'advance',
      label: 'Nach der Auflösung',
      description: 'Zum Besprechen in der Klasse wartet das Spiel auf Platz 1.',
      choices: [
        { value: 'auto', label: 'Geht von selbst weiter' },
        { value: 'lead', label: 'Platz 1 tippt „Weiter“' },
      ],
      default: 'auto',
    },
  ];
}

export function makeRoundGame<Q, A>(spec: RoundGameSpec<Q, A>): GameModule<RoundState<Q, A>, RoundMove<A>> {
  type State = RoundState<Q, A>;
  type Move = RoundMove<A>;

  const open = (state: State): SeatId[] => state.answered.flatMap((done, seat) => (done ? [] : [seat]));
  /** Geht in der Antwortzeit noch eine Hinweisstufe auf? */
  const hintPending = (state: State): boolean => state.stages !== undefined && (state.stage ?? 0) < state.stages - 1;

  const reveal = (state: State, events: GameEvent[]): State => {
    const question = state.questions[state.round]!;
    const gained = spec.scoreRound(question, state.answers, state.answerStages ?? state.answers.map(() => 0));
    events.push({ type: 'revealed', round: state.round });
    const check = spec.review?.(question);
    const history = check
      ? { history: [...(state.history ?? []), { round: state.round, outcomes: state.answers.map((a): ReviewOutcome => (a === null ? 'skipped' : check.right(a) ? 'right' : 'wrong')) }] }
      : {};
    const row = spec.learnRow?.(question);
    const learned = row && spec.learnSure ? { learned: [...(state.learned ?? []), { row, sure: state.answers.map((a) => (a === null ? null : spec.learnSure!(question, a))) }] } : {};
    return { ...state, ...learned, ...history, phase: 'reveal', gained, scores: state.scores.map((score, seat) => score + (gained[seat] ?? 0)) };
  };

  const next = (state: State, events: GameEvent[]): State => {
    const round = state.round + 1;
    if (round >= state.questions.length) {
      events.push({ type: 'gameOver' });
      return { ...state, phase: 'finished' };
    }
    events.push({ type: 'nextRound', round });
    const staged = state.stages ? { stage: 0, answerStages: new Array(state.seats).fill(null) } : {};
    return { ...state, ...staged, round, phase: 'answer', answers: new Array(state.seats).fill(null), answered: new Array(state.seats).fill(false) };
  };

  const lead: LeadHook<State> = { moves: (state) => (state.phase === 'answer' ? [{ type: 'solve' }, { type: 'skip' }] : []) };

  const module: GameModule<State, Move> = {
    lead,
    ...(spec.review
      ? {
          review: (state: State): ReviewMark[] =>
            (state.history ?? []).flatMap<ReviewMark>((entry) => {
              const question = state.questions[entry.round];
              const check = question ? spec.review!(question) : null;
              if (!check) return [];
              const base = { key: String(entry.round), question: check.question, answer: check.answer, ...(check.image ? { image: check.image } : {}) };
              if (entry.skipped) return [{ ...base, seat: null, outcome: 'skipped' as const }];
              return entry.outcomes.flatMap((outcome, seat) => (outcome ? [{ ...base, seat, outcome }] : []));
            }),
        }
      : {}),
    info: spec.info,
    options: [...(spec.options ?? []), ...roundOptions(spec.defaultSeconds), ...(spec.shared ? sharedGoalOptions(spec.shared.counted) : [])],
    timePresets: { relaxed: { kind: 'none' }, normal: { kind: 'none' }, fast: { kind: 'none' } },
    prepare: spec.prepare,
    setup(seats, options, seed) {
      const count = Number(options.count ?? 10);
      const seconds = options.seconds ?? String(spec.defaultSeconds);
      const rng = Rng.fromSeed(seed, spec.info.id);
      const stages = spec.stages?.(options) ?? 1;
      const answerMs = seconds === 'none' ? null : Number(seconds) * 1000;
      const staged =
        stages > 1
          ? { stages, stage: 0, stageMs: answerMs === null ? ROUND_STAGE_MS_UNLIMITED : Math.round(answerMs / stages), answerStages: new Array(seats).fill(null) }
          : {};
      return {
        seats,
        questions: spec.pickQuestions(options, count, rng),
        round: 0,
        phase: 'answer',
        answers: new Array(seats).fill(null),
        answered: new Array(seats).fill(false),
        scores: new Array(seats).fill(0),
        gained: new Array(seats).fill(0),
        answerMs,
        revealMs: 9000,
        advance: options.advance === 'lead' ? 'lead' : 'auto',
        ...staged,
        ...(spec.shared && sharedTargetOf(options) !== undefined ? { shared: sharedTargetOf(options), skippedRounds: 0 } : {}),
      };
    },
    currentPlayers(state): Actor[] {
      if (state.phase === 'finished') return [];
      if (state.phase === 'reveal') return state.advance === 'lead' ? [0] : ['system'];
      return state.answerMs === null && !hintPending(state) ? open(state) : [...open(state), 'system'];
    },
    legalMoves(state, actor) {
      if (state.phase === 'reveal') return (actor === 'system') === (state.advance === 'auto') && (actor === 'system' || actor === 0) ? [{ type: 'next' }] : [];
      if (state.phase !== 'answer') return [];
      if (actor === 'system') return hintPending(state) ? [{ type: 'hint' }] : state.answerMs === null ? [] : [{ type: 'close' }];
      if (state.answered[actor]) return [];
      return spec.sampleAnswers(state.questions[state.round]!).map((answer) => ({ type: 'answer' as const, answer }));
    },
    isLegal(state, actor, move) {
      if (!move || typeof move !== 'object') return false;
      if (isLeadMove(move)) return leadAllowed(lead, state, actor, move);
      if (move.type === 'answer') return state.phase === 'answer' && actor !== 'system' && !state.answered[actor] && spec.isValidAnswer(state.questions[state.round]!, move.answer);
      return module.legalMoves(state, actor).some((m) => m.type === move.type);
    },
    applyMove(state, actor, move): MoveResult<State> {
      if (!module.isLegal!(state, actor, move)) throw new Error('Unerlaubter Zug.');
      const events: GameEvent[] = [];
      if (move.type === 'close') return { state: reveal(state, events), events };
      if (move.type === 'next') return { state: next(state, events), events };
      if (move.type === 'solve') return { state: reveal(state, events), events };
      if (move.type === 'skip') {
        const skipped = spec.review ? { history: [...(state.history ?? []), { round: state.round, skipped: true as const, outcomes: [] }] } : {};
        events.push({ type: 'skipped', round: state.round });
        const counted = state.shared === undefined ? {} : { skippedRounds: (state.skippedRounds ?? 0) + 1 };
        return { state: next({ ...state, ...skipped, ...counted, gained: new Array(state.seats).fill(0) }, events), events };
      }
      if (move.type === 'hint') {
        const stage = (state.stage ?? 0) + 1;
        events.push({ type: 'hint', round: state.round, stage });
        return { state: { ...state, stage }, events };
      }
      const seat = actor as SeatId;
      const answers = [...state.answers];
      answers[seat] = move.answer;
      const answered = [...state.answered];
      answered[seat] = true;
      events.push({ type: 'answered', seat });
      const staged = state.answerStages ? { answerStages: state.answerStages.map((s, i) => (i === seat ? (state.stage ?? 0) : s)) } : {};
      const after = { ...state, ...staged, answers, answered };
      // Haben alle abgegeben, muss niemand auf die Uhr warten.
      return { state: answered.every(Boolean) ? reveal(after, events) : after, events };
    },
    systemDelayMs(state) {
      if (state.phase === 'answer') return state.stages ? (state.stageMs ?? 0) : (state.answerMs ?? 0);
      return state.phase === 'reveal' ? state.revealMs : 0;
    },
    systemTimerKey: (state) => `${state.phase}:${state.round}${state.stages ? `:${state.stage ?? 0}` : ''}`,
    describeMove(view, move) {
      if (isLeadMove(move)) return describeLeadMove(move);
      if (move.type === 'close') return 'Zeit ist um';
      if (move.type === 'next') return 'Weiter';
      if (move.type === 'hint') return 'Nächster Hinweis';
      const question = view.questions[view.round];
      return question && spec.describeAnswer ? spec.describeAnswer(question, move.answer) : `Antwort ${JSON.stringify(move.answer)}`;
    },
    playerView(state, seat) {
      const shown = state.phase !== 'answer';
      const { history: _history, ...visible } = state;
      return {
        ...visible,
        questions: state.questions.map((question, i) => {
          if (question === null || i > state.round) return null;
          return i === state.round && !shown ? spec.publicQuestion(question, state.stage ?? 0) : question;
        }),
        answers: shown ? state.answers : state.answers.map((answer, i) => (i === seat ? answer : null)),
      };
    },
    sampleHidden: (view) => structuredClone(view),
    result(state): Result | null {
      if (state.phase !== 'finished') return null;
      if (state.shared !== undefined && spec.shared) {
        const done = state.scores.reduce((sum, score) => sum + score, 0);
        const max = state.seats * spec.shared.max * (state.questions.length - (state.skippedRounds ?? 0));
        return sharedResult(done, max, state.shared, state.scores.map((_, seat) => seat));
      }
      const best = Math.max(...state.scores);
      return { kind: 'win', winners: state.scores.flatMap((score, seat) => (score === best ? [seat] : [])) };
    },
    bots: [
      {
        id: `${spec.info.id}-bot`,
        name: spec.botName,
        levels: ['easy', 'medium', 'hard'],
        chooseMove({ view, seat, level, rng }) {
          if (view.phase !== 'answer') return { type: 'next' };
          void seat;
          return { type: 'answer', answer: spec.botAnswer(view.questions[view.round]!, level, rng) };
        },
        delayMs: ({ view, move, rng }) => {
          if (move.type === 'next') return 6000;
          const limit = view.answerMs ?? 8000;
          return 1000 + rng.next() * limit * 0.4;
        },
      },
    ],
  };
  return module;
}
