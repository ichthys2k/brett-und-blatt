import { decodeLearnOption, learnOptionSpec, type ChoiceItem } from './anki/learnItems';
import { checkTypedAnswer, checkTypedChoice, isNumberAnswer } from './math/answer';
import { TEXT_TOLERANCE_OPTION, textToleranceOf, type TextTolerance, type TypingRule } from './math/textAnswer';
import { toolField } from './math/latex';
import { isComparisonOptions } from './math/rational';
import { isLegalMove } from './module-helpers';
import { Rng, type RngState } from './random';
import type { Actor, BotDefinition, BotLevel, GameEvent, GameInfo, GameModule, MoveResult, Options, SeatId } from './types';

/*
 * Quiz-Hülle (Lernen-Hub #790, H6 #796; Konzept `docs/spiele/lernen-hub.md`, Abschnitt 6.4): `withQuiz(spiel)` macht aus einem
 * rundenbasierten Spiel ein Lernspiel, ohne seine Regeln anzufassen. Bevor ein Platz zieht, beantwortet er eine Auswahlfrage aus dem
 * eigenen Stoff (Option `lern`). Richtig: Er zieht wie gewohnt. Falsch (oder Zeit um): Für ihn geschieht ein Zufallszug. Spielstand ist
 * `{ inner, quiz }`; Sicht, Ergebnis, Zugtexte und Bots kommen vom inneren Spiel. Die Lösungen stehen nur im Spielstand, die Sicht zeigt
 * die gestellten Fragen ohne Lösung. Bots kennen die Lösung nicht: Ihr Zug `quizBot` lässt die Regeln je Stufe würfeln, ob sie es wissen.
 * Echtzeit-Spiele (`systemDelayMs`) passen nicht und werden abgelehnt.
 */

/** So viele Auswahlfragen braucht eine gehüllte Partie mindestens. */
export const QUIZ_HULL_MIN = 4;

/** Wie oft ein Bot je Stufe die Antwort weiß. */
export const QUIZ_BOT_KNOWS: Readonly<Record<BotLevel, number>> = { easy: 0.5, medium: 0.7, hard: 0.9 };

export interface QuizQuestion {
  id: string;
  question: string;
  image?: string;
  /** Antwort-Werkzeug (#1775) mit eingesetzten Zahlen: Beim Tippen zeigt die Oberfläche es statt des Eingabefelds. Keine Lösung darin. */
  tool?: string;
  /** Vier (oder weniger) Antworten in gemischter Reihenfolge. */
  options: string[];
  /** Index der richtigen Antwort; in der Sicht −1. */
  correct: number;
  info?: string;
  /** Fehlerregel je Antwort (#1128), „-“ für keine; in der Sicht nie (verriete die falschen Antworten). */
  traps?: string[];
  /** Getippte Antwort muss wie die Lösung geschrieben sein (#1129). */
  strict?: boolean;
  /** Strenge Prüfung getippter Antworten dieser Karte (`tippen::genau`, `tippen::akzente`); geht der Stufe der Partie vor. */
  typing?: TypingRule;
  /** Alternativen aus „Auch richtig“, die getippt auch zählen; in der Sicht der offenen Frage nie (verrieten die Lösung). */
  aliases?: string[];
  /** Antwortform in Worten (Hinweisstufe 1); steht auch in der Sicht. */
  form?: string;
  /** Hinweis zum Ansatz (Hinweisstufe 2); steht auch in der Sicht, enthält nie die Lösung. */
  hint?: string;
  /** Sprechbare Teile einer Aufgabe aus einer Vorlage (#1505). */
  speech?: string[];
  /** Antworten sind Vergleichszeichen (#1392): beim Tippen eigene Tasten „<“, „=“, „>“ statt Ziffern. Nur in der Sicht gesetzt. */
  signs?: boolean;
  /** Die Antwort ist eine Zahl: beim Tippen Zifferntastatur statt Buchstaben. Nur in der Sicht gesetzt. */
  numeric?: boolean;
}

export interface QuizLast {
  seat: SeatId;
  question: QuizQuestion;
  chosen: number;
  right: boolean;
}

export interface QuizPart {
  /** Name des Stoffs; null: kein Stoff gewählt, dann spielt sich das Spiel wie ohne Hülle. */
  own: string | null;
  /** Alle Fragen der Partie mit Lösung; in der Sicht leer (dafür `current`). */
  questions: QuizQuestion[];
  /** Je Platz die Nummer der Frage, die er als Nächstes beantwortet. */
  asked: number[];
  /** Nächste freie Frage (in der Sicht 0). */
  next: number;
  /** Je Platz: Frage richtig beantwortet, jetzt darf er ziehen. */
  cleared: boolean[];
  /** Nur in der Sicht: je Platz die gestellte Frage ohne Lösung (null, wenn er gerade ziehen darf). */
  current?: (QuizQuestion | null)[];
  last: QuizLast | null;
  /** Für den Karteikasten: je beantwortete Frage, wer und ob richtig. */
  results: { row: string; seat: SeatId; right: boolean; trap?: string }[];
  /** Antworten tippen statt wählen (#1129, Option `antworten`); dann zeigt die Sicht die Antworten der offenen Frage nicht. */
  typed?: boolean;
  /** Tippfehler beim Tippen von Wörtern (#2010, Option `tippfehler`). */
  textLevel?: TextTolerance;
  rng: RngState;
}

export interface QuizState<S> {
  inner: S;
  quiz: QuizPart;
}

export interface QuizView<V> {
  inner: V;
  quiz: QuizPart;
}

export type QuizMove<M> = { type: 'play'; move: M } | { type: 'quizAnswer'; option: number } | { type: 'quizTyped'; text: string } | { type: 'quizBot'; level: BotLevel };

/** Höchstlänge einer getippten Antwort (#1129). */
export const QUIZ_TYPED_MAX = 40;

/** Die Option „Antworten“ (#1129): wählen oder tippen. */
export const ANSWER_MODE_OPTION = {
  id: 'antworten',
  label: 'Antworten',
  description: 'Tippen: Die Antwort wird eingegeben statt aus vier Möglichkeiten gewählt; gleichwertige Schreibweisen zählen (0,75 = 3/4).',
  choices: [
    { value: 'waehlen', label: 'Wählen (A–D)' },
    { value: 'tippen', label: 'Tippen' },
  ],
  default: 'waehlen',
} as const;

/** Option „Tippfehler“, nur sichtbar, wenn getippt wird (#2010). */
export function tolerantOption() {
  return { ...TEXT_TOLERANCE_OPTION, choices: [...TEXT_TOLERANCE_OPTION.choices], when: { antworten: ['tippen'] } };
}

/** Welche der Antworten meint ein getippter Text (gleichwertig)? −1: keine. */
export function typedOption(question: Pick<QuizQuestion, 'options' | 'typing'>, text: string, textLevel?: TextTolerance): number {
  return question.options.findIndex((o) => checkTypedAnswer(text, o, false, undefined, question.typing ?? textLevel, question.options.filter((r) => r !== o)));
}

const HIDDEN_RNG: RngState = [0, 0, 0, 0];
const LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard'];

/** Auswahlfragen aus der Option `lern`, mit gemischten Antworten. */
export function questionsFromOption(options: Options, rng: Rng): { name: string; questions: QuizQuestion[] } | null {
  const decoded = decodeLearnOption(options.lern, QUIZ_HULL_MIN);
  if (!decoded || decoded.kind !== 'choice') return null;
  const questions = rng.shuffle(decoded.items as ChoiceItem[]).flatMap((item): QuizQuestion[] => {
    const answers = [item.correct, ...item.wrong.slice(0, 3)];
    if (answers.length < 2 || new Set(answers).size !== answers.length || (!item.question && !item.image)) return [];
    const order = rng.shuffle(answers.map((_, i) => i));
    const traps = item.traps ? ['-', ...item.traps.slice(0, 3)] : null;
    return [
      {
        id: item.id,
        question: item.question,
        ...(item.image ? { image: item.image } : {}),
        ...toolField(item.tool, item.correct),
        options: order.map((i) => answers[i]!),
        correct: order.indexOf(0),
        ...(item.info ? { info: item.info } : {}),
        ...(traps && traps.some((t) => t !== '-') ? { traps: order.map((i) => traps[i] ?? '-') } : {}),
        ...(item.strict ? { strict: true } : {}),
        ...(item.typing ? { typing: item.typing } : {}),
        ...(item.aliases?.length ? { aliases: item.aliases } : {}),
        ...(item.form ? { form: item.form } : {}),
        ...(item.hint ? { hint: item.hint } : {}),
        ...(item.speech ? { speech: item.speech } : {}),
      },
    ];
  });
  return questions.length >= QUIZ_HULL_MIN ? { name: decoded.name, questions } : null;
}

/** Braucht dieser Platz vor seinem nächsten Zug eine Frage? */
export function needsQuestion(quiz: QuizPart, seat: Actor): boolean {
  return quiz.own !== null && typeof seat === 'number' && !quiz.cleared[seat];
}

/** Die Frage, die dieser Platz gerade beantworten soll (in der Sicht ohne Lösung). */
export function questionFor(quiz: QuizPart, seat: SeatId): QuizQuestion | null {
  if (!needsQuestion(quiz, seat)) return null;
  if (quiz.current) return quiz.current[seat] ?? null;
  return quiz.questions[quiz.asked[seat]! % quiz.questions.length] ?? null;
}

/** Für den Karteikasten: je Frage dieses Platzes, ob sie saß, und bei falscher Antwort die Fehlerregel (#1128). */
export function quizLearningReport(view: { quiz: QuizPart }, seat: SeatId): { row: string; sure: boolean; trap?: string }[] {
  return view.quiz.results.filter((r) => r.seat === seat).map((r) => ({ row: r.row, sure: r.right, ...(r.trap ? { trap: r.trap } : {}) }));
}

export interface QuizHullInfo {
  id: string;
  name: string;
  description: string;
  emoji?: string;
}

/** Steckbrief der gehüllten Fassung (leicht, ohne Regeln – für `meta.ts` der Quiz-Pakete). */
export function quizHullInfo(info: GameInfo, hull: QuizHullInfo): GameInfo {
  return {
    ...info,
    id: hull.id,
    name: hull.name,
    description: hull.description,
    emoji: hull.emoji ?? info.emoji,
    unlisted: true,
    draft: false,
    learn: { kinds: ['choice'], min: QUIZ_HULL_MIN, hull: true },
    howToPlay: ['Vor jedem Zug kommt eine Frage aus deinem Lernstoff. Richtig beantwortet: Du ziehst. Falsch: Für dich geschieht ein Zufallszug.', ...info.howToPlay],
  };
}

/**
 * Die gehüllte Fassung eines Spiels: eigenes `id` (z. B. `quiz-tic-tac-toe`), nur im Lernen-Hub (`unlisted`, `learn.hull`), Optionen des
 * Spiels plus `lern`. Ohne Stoff spielt sie sich wie das Spiel selbst.
 */
export function withQuiz<S, M, V>(module: GameModule<S, M, V>, hull: QuizHullInfo): GameModule<QuizState<S>, QuizMove<M>, QuizView<V>> {
  if (module.systemDelayMs) throw new Error(`Quiz-Hülle: ${module.info.id} läuft in Echtzeit und passt nicht in die Hülle.`);
  type State = QuizState<S>;
  type Move = QuizMove<M>;
  type View = QuizView<V>;

  const play = (move: M): Move => ({ type: 'play', move });
  const innerView = (state: State, seat: SeatId | 'spectator'): V => module.playerView(state.inner, seat);

  /** Nach einer Antwort: nächste Frage für diesen Platz, Ergebnis merken, bei falsch ein Zufallszug. */
  const answer = (state: State, seat: SeatId, right: boolean, chosen: number): MoveResult<State> => {
    const quiz = state.quiz;
    const rng = new Rng(quiz.rng);
    const question = quiz.questions[quiz.asked[seat]! % quiz.questions.length]!;
    const events: GameEvent[] = [{ type: right ? 'quizRight' : 'quizWrong', seat }];
    const asked = quiz.asked.map((a, s) => (s === seat ? quiz.next : a));
    let next: State = {
      ...state,
      quiz: {
        ...quiz,
        asked,
        next: quiz.next + 1,
        cleared: quiz.cleared.map((c, s) => (s === seat ? right : c)),
        last: { seat, question, chosen, right },
        results: [...quiz.results, { row: question.id, seat, right, ...(!right && question.traps?.[chosen] && question.traps[chosen] !== '-' ? { trap: question.traps[chosen] } : {}) }],
        rng: rng.state,
      },
    };
    if (!right) {
      // Falsch: ein Zufallszug des inneren Spiels für diesen Platz – das Spiel geht weiter, die Chance ist vertan.
      const moves = module.legalMoves(state.inner, seat);
      if (moves.length > 0) {
        const result = module.applyMove(state.inner, seat, rng.pick(moves));
        events.push({ type: 'quizRandomMove', seat }, ...result.events);
        next = { ...next, inner: result.state, quiz: { ...next.quiz, rng: rng.state } };
      }
    }
    return { state: next, events };
  };

  const hullModule: GameModule<State, Move, View> = {
    info: quizHullInfo(module.info, hull),
    options: [...module.options, learnOptionSpec(['choice'], QUIZ_HULL_MIN), { ...ANSWER_MODE_OPTION, choices: [...ANSWER_MODE_OPTION.choices] }, tolerantOption()],
    timePresets: module.timePresets,
    ...(module.prepare ? { prepare: module.prepare.bind(module) } : {}),
    ...(module.timePresetsFor ? { timePresetsFor: module.timePresetsFor.bind(module) } : {}),
    setup(seats, options, seed) {
      const rng = Rng.fromSeed(seed, 'quiz-huelle');
      const own = questionsFromOption(options, rng);
      return {
        inner: module.setup(seats, options, seed),
        quiz: {
          own: own?.name ?? null,
          questions: own?.questions ?? [],
          asked: Array.from({ length: seats }, (_, s) => s),
          next: seats,
          cleared: Array.from({ length: seats }, () => false),
          last: null,
          results: [],
          ...(options.antworten === 'tippen' ? { typed: true, textLevel: textToleranceOf(options.tippfehler) } : {}),
          rng: rng.state,
        },
      };
    },
    currentPlayers: (state) => module.currentPlayers(state.inner),
    legalMoves(state, actor) {
      if (needsQuestion(state.quiz, actor)) {
        if (!module.currentPlayers(state.inner).includes(actor)) return [];
        const q = questionFor(state.quiz, actor as SeatId);
        // Getippt (#1129): ein Beispielzug; erlaubt ist jeder kurze Text (isLegal). Die Antworten selbst stehen nicht in den Zügen.
        if (state.quiz.typed) return q ? [{ type: 'quizTyped', text: '?' }] : [];
        return (q?.options ?? []).map((_, option): Move => ({ type: 'quizAnswer', option }));
      }
      return module.legalMoves(state.inner, actor).map(play);
    },
    isLegal(state, actor, move) {
      if (!move || typeof move !== 'object') return false;
      if (move.type === 'play') return !needsQuestion(state.quiz, actor) && isLegalMove(module, state.inner, actor, move.move);
      if (!needsQuestion(state.quiz, actor) || !module.currentPlayers(state.inner).includes(actor)) return false;
      const q = questionFor(state.quiz, actor as SeatId);
      if (move.type === 'quizAnswer') return Number.isInteger(move.option) && move.option >= -1 && (state.quiz.typed ? move.option === -1 : move.option < (q?.options.length ?? 0));
      if (move.type === 'quizTyped') return !!state.quiz.typed && typeof move.text === 'string' && move.text.trim().length > 0 && move.text.length <= QUIZ_TYPED_MAX;
      if (move.type === 'quizBot') return LEVELS.includes(move.level);
      return false;
    },
    applyMove(state, actor, move) {
      if (move.type === 'play') {
        const result = module.applyMove(state.inner, actor, move.move);
        // Jeder Zug kostet eine neue Frage.
        const cleared = typeof actor === 'number' ? state.quiz.cleared.map((c, s) => (s === actor ? false : c)) : state.quiz.cleared;
        return { state: { inner: result.state, quiz: { ...state.quiz, cleared } }, events: result.events };
      }
      const seat = actor as SeatId;
      const q = state.quiz.questions[state.quiz.asked[seat]! % state.quiz.questions.length]!;
      if (move.type === 'quizAnswer') return answer(state, seat, move.option === q.correct, move.option);
      if (move.type === 'quizTyped') {
        const right = checkTypedChoice(move.text, q, state.quiz.textLevel);
        return answer(state, seat, right, right ? q.correct : typedOption(q, move.text, state.quiz.textLevel));
      }
      const rng = new Rng(state.quiz.rng);
      const right = rng.chance(QUIZ_BOT_KNOWS[move.level]);
      return answer({ ...state, quiz: { ...state.quiz, rng: rng.state } }, seat, right, right ? q.correct : -1);
    },
    playerView(state, seat) {
      const quiz = state.quiz;
      const hide = (q: QuizQuestion): QuizQuestion => {
        const { info: _info, traps: _traps, aliases: _aliases, ...rest } = q;
        return { ...rest, correct: -1 };
      };
      const current = quiz.asked.map((_, s) => {
        const q = needsQuestion(quiz, s) ? quiz.questions[quiz.asked[s]! % quiz.questions.length] : undefined;
        // Beim Tippen bleiben die Antworten verborgen, sonst ließen sie sich abschreiben; ob es Vergleichszeichen sind, verrät nichts.
        return q ? (quiz.typed ? { ...hide(q), options: [], signs: isComparisonOptions(q.options), numeric: q.numeric ?? isNumberAnswer(q.options[q.correct] ?? '') } : hide(q)) : null;
      });
      return { inner: innerView(state, seat), quiz: { ...quiz, questions: [], next: 0, current, rng: HIDDEN_RNG } };
    },
    result: (state) => module.result(state.inner),
    ...(module.resignMove ? { resignMove: (state: State, seat: SeatId, reason?: 'resign' | 'time') => {
      const move = module.resignMove!(state.inner, seat, reason);
      return move === null ? null : play(move);
    } } : {}),
    ...(module.seatChangeMove ? { seatChangeMove: (state: State, seat: SeatId, active: boolean) => {
      const move = module.seatChangeMove!(state.inner, seat, active);
      return move === null ? null : play(move);
    } } : {}),
    ...(module.systemTimerKey ? { systemTimerKey: (state: State) => module.systemTimerKey!(state.inner) } : {}),
    timeoutMove(state, seat) {
      if (needsQuestion(state.quiz, seat)) return { type: 'quizAnswer', option: -1 };
      return module.timeoutMove ? play(module.timeoutMove(state.inner, seat)) : play(module.legalMoves(state.inner, seat)[0]!);
    },
    sampleHidden(view, seat, rng) {
      const inner = module.sampleHidden ? module.sampleHidden(view.inner, seat, rng) : (view.inner as unknown as S);
      // Lösungen der gestellten Fragen werden geraten, die übrigen Fragen sind Platzhalter.
      const quiz = view.quiz;
      const size = Math.max(1, ...quiz.asked.map((a) => a + 1));
      const questions: QuizQuestion[] = Array.from({ length: size }, (_, i) => ({ id: `probe-${i}`, question: '?', options: ['?', '¿'], correct: 0 }));
      quiz.asked.forEach((a, s) => {
        const shown = quiz.current?.[s];
        if (shown) questions[a] = { ...shown, correct: rng.int(Math.max(1, shown.options.length)) };
      });
      const { current: _current, ...rest } = quiz;
      return { inner, quiz: { ...rest, questions, next: size, rng: rng.state } };
    },
    ...(module.sampleHiddenApproximate ? { sampleHiddenApproximate: module.sampleHiddenApproximate } : {}),
    ...(module.evaluate ? { evaluate: (state: State, seat: SeatId) => module.evaluate!(state.inner, seat) } : {}),
    ...(module.eventView ? { eventView: module.eventView.bind(module) } : {}),
    describeMove(view, move) {
      if (move.type === 'quizAnswer') {
        // Die Sicht gehört dem Platz, der antwortet; gleichzeitig gefragt wird nur in Spielen mit mehreren Plätzen am Zug.
        const text = view.quiz.current?.find((c) => c)?.options[move.option];
        if (view.quiz.typed && move.option < 0) return 'Keine Antwort';
        return move.option < 0 ? 'Keine Antwort' : `Antwort ${String.fromCharCode(65 + move.option)}${text ? `: ${text}` : ''}`;
      }
      if (move.type === 'quizTyped') return `Antwort „${move.text}“ tippen`;
      if (move.type === 'quizBot') return 'Bot antwortet';
      return module.describeMove ? module.describeMove(view.inner, move.move) : JSON.stringify(move.move);
    },
    bots: module.bots.map(
      (bot): BotDefinition<State, Move, View> => ({
        id: bot.id,
        name: bot.name,
        levels: bot.levels,
        ...(bot.selectable ? { selectable: bot.selectable } : {}),
        chooseMove(ctx) {
          if (needsQuestion(ctx.view.quiz, ctx.seat)) return { type: 'quizBot', level: ctx.level };
          return play(bot.chooseMove({ ...ctx, module, view: ctx.view.inner }));
        },
        ...(bot.delayMs
          ? {
              delayMs(ctx: { view: View; seat: SeatId; level: BotLevel; move: Move; rng: Rng }) {
                return ctx.move.type === 'play' ? bot.delayMs!({ ...ctx, view: ctx.view.inner, move: ctx.move.move }) : 1200;
              },
            }
          : {}),
      }),
    ),
  };
  return hullModule;
}
