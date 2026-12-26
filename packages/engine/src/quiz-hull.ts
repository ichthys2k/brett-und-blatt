import { describeLeadMove, isLeadMove, judgeMoves, leadAllowed, type LeadAnswer, type LeadHook, type LeadMove, type ReviewMark } from './lead';
import { decodeLearnOption, LEARN_OPTION_ID, learnOptionSpec, type ChoiceItem } from './anki/learnItems';
import type { TextTolerance } from './math/textAnswer';
import { textToleranceOf } from './math/textAnswer';
import { fitsAnswerMode } from './anki/learnItems';
import { stemFromChoice, type QuestionStem } from './question-stem';
import { QUIZ_BOT_KNOWS, TYPED_MAX, canTypeAnswer, checkTyped, itemsForAnswerMode, isTypedText, redactTypedQuestion, typedOption, typedSettingOf, typedWhenMixed, answerModeOptions, MIXED_ANSWERS } from './typed-answers';
import { isLegalMove, isSelfCallMove } from './module-helpers';
import { Rng, type RngState } from './random';
import type { Actor, BotDefinition, BotLevel, GameEvent, GameInfo, GameModule, MoveResult, Options, OptionSpec, SeatId } from './types';

/*
 * Quiz-Hülle (Lernen-Hub #790, H6 #796; Etappe 4 von #2216; Konzept `docs/spiele/lernen-hub.md`, Abschnitt 6.4): `withQuiz(spiel)`
 * macht aus einem rundenbasierten Spiel ein Lernspiel, ohne seine Regeln anzufassen. Welche Spiele das sind, steht in `quiz-hulls.ts`.
 *
 * - Eine richtige Antwort gibt **einen Zug** frei (`cleared`, höchstens einer auf Vorrat). Beantwortet werden darf jederzeit, auch
 *   während andere ziehen (`keepsClock`: Antworten sind Nebenzüge, sie halten keine Uhr an; außer der Reihe über
 *   `SELF_CALL_MOVE_TYPES`).
 * - Eine Frage je Runde am Zug, nicht je Einzelzug: Wer nach seinem Zug weiter dran ist (Ziehen und Ablegen, Mehrfachsprung), braucht
 *   keine neue. Ein Zwangszug (genau ein erlaubter Zug, etwa Passen) ist frei; Würfeln zählt nicht als Zwangszug, bloßes Vormerken
 *   (`toggle…`) verbraucht nichts. Wo alle nebeneinander spielen, endet die eigene Runde, wenn der Platz nicht mehr dran ist; wo das
 *   nie geschieht, nennt `QUIZ_TURN_MOVES` die Züge, die eine Runde beenden. Wer allein spielt, hat keine Runden: Dort kostet (ohne
 *   Eintrag in `QUIZ_TURN_MOVES`) jeder Zug.
 * - Falsche Antwort: kein Ersatzzug, die Lösung wird gezeigt und eine neue Frage gestellt.
 * - Läuft die Zugzeit ab, zieht `quizTimeout` ohne Frage den Standardzug des Spiels; gibt es keinen erlaubten, lässt `quizSkip` die
 *   Frage entfallen und der Bot zieht.
 *
 * Spielstand ist `{ inner, quiz }`; Ergebnis, Zugtexte und Bots kommen vom inneren Spiel. Die Lösungen stehen nur im Spielstand; jede
 * Sicht zeigt nur die eigene offene Frage (Zuschauende keine). Bots kennen die Lösung nicht: Ihr Zug `quizBot` lässt die Regeln je
 * Stufe würfeln, ob sie es wissen. Echtzeit-Spiele (`systemDelayMs`) passen nicht und werden abgelehnt.
 */

/** So viele Auswahlfragen braucht eine gehüllte Partie mindestens. */
export const QUIZ_HULL_MIN = 4;

/** Der gemeinsame Fragenkopf (`QuestionStem`) plus gemischte Antworten; `traps` steht je Antwort und nie in der Sicht, `aliases` nie in der offenen Frage. */
export interface QuizQuestion extends QuestionStem {
  /** Vier (oder weniger) Antworten in gemischter Reihenfolge. */
  options: string[];
  /** Index der richtigen Antwort; in der Sicht −1. */
  correct: number;
  /** Antworten sind Vergleichszeichen (#1392): beim Tippen eigene Tasten „<“, „=“, „>“ statt Ziffern. Nur in der Sicht gesetzt. */
  signs?: boolean;
  /** Die Antwort ist eine Zahl: beim Tippen Zifferntastatur statt Buchstaben. Nur in der Sicht gesetzt. */
  numeric?: boolean;
  words?: boolean;
  /** Bei „gemischt“: Diese Aufgabe wird mit ihrem Werkzeug eingegeben, die übrigen werden gewählt. */
  typed?: boolean;
  /** Zeichenaufgabe: die Musterlösung als Bildcode; man bewertet sich selbst. */
  drawing?: string;
}

/** Wird diese Frage eingegeben statt gewählt? Entweder alle (`antworten=tippen`) oder einzeln bei „gemischt“. */
export const isTypedQuestion = (quiz: { typed?: boolean }, question: { typed?: boolean } | null | undefined): boolean => !!quiz.typed || !!question?.typed;

export interface QuizLast {
  seat: SeatId;
  question: QuizQuestion;
  chosen: number;
  right: boolean;
  /** Der getippte Text (für die Leitung, #2346). */
  said?: string;
  /** Die Leitung hat aufgelöst; niemand hat geantwortet. */
  led?: true;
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
  /** Je Platz: Frage richtig beantwortet, ein Zug ist frei (höchstens einer). Öffentlich. */
  cleared: boolean[];
  /** Je Platz: Der freie Zug ist angebrochen; endet die Runde am Zug, ist er verbraucht. */
  used: boolean[];
  /** Nur in der Sicht: je Platz die gestellte Frage ohne Lösung (null, wenn er gerade ziehen darf). */
  current?: (QuizQuestion | null)[];
  /** Je Platz die letzte Antwort; in der Sicht leer (dafür `last`). */
  lasts: (QuizLast | null)[];
  /** Nur in der Sicht: die eigene letzte Antwort. */
  last?: QuizLast | null;
  /** Nur in der Sicht: Der eigene Zug ist gerade ein Zwangszug und braucht keine Frage. */
  free?: boolean;
  /** Für den Karteikasten: je beantwortete Frage, wer und ob richtig. In der Sicht bis zum Ende nur die eigenen. */
  results: { row: string; seat: SeatId; right: boolean; trap?: string }[];
  /** Von der Leitung aufgelöste oder übersprungene Fragen, für die Nachlese. Nie in der Sicht. */
  skipped?: string[];
  /** Antworten tippen statt wählen (#1129, Option `antworten`); dann zeigt die Sicht die Antworten der offenen Frage nicht. */
  typed?: boolean;
  /** Tippfehler beim Tippen von Wörtern (#2010, Option `tippfehler`). */
  textLevel?: TextTolerance;
  /** Partie von vor der Umstellung (#2216, `QUIZ_RULES_OPTION`): falsche Antwort = Zufallszug, jeder Zug kostet eine Frage. */
  oldRules?: boolean;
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

export type QuizMove<M> =
  | { type: 'play'; move: M }
  | { type: 'quizAnswer'; option: number }
  | { type: 'quizTyped'; text: string }
  | { type: 'quizBot'; level: BotLevel }
  /** Nur von der Spielleitung bei Zeitablauf (`BOT_ONLY_MOVE_TYPES`): Menschen können damit keine Frage überspringen. */
  | { type: 'quizTimeout' }
  /** Wie `quizTimeout`, wenn das Spiel keinen erlaubten Standardzug hat: Die Frage entfällt, danach zieht der Bot. */
  | { type: 'quizSkip' }
  | Exclude<LeadMove, { type: 'extend' }>;

/** Züge, die nie Zwangszüge sind, auch wenn nur einer aufgelistet ist: Würfeln ist der Zug selbst, die Flotte ist nur ein Beispiel. */
const NEVER_FORCED = new Set(['roll', 'placeFleet']);

/**
 * Spiele, in denen nur diese Züge eine Runde beenden: Im Narrenhof führen alle nebeneinander vor und sind fast die ganze Partie
 * dran (eine Frage je Vorführung), im Weg zum Drachenei spielt man mehrere Karten und meldet sich dann fertig.
 */
export const QUIZ_TURN_MOVES: Readonly<Record<string, readonly string[]>> = {
  'color-sorter': ['play'],
  'dragon-egg': ['ready'],
};

/**
 * Spiele, in denen die Suche nach allen erlaubten Zügen teuer ist (einige Millisekunden) und ein Zwangszug fast nie vorkommt: Dort
 * gibt es keinen freien Zwangszug. Sonst suchte der Server beim Aufwachen eines Raums für jeden Zug der Zugliste noch einmal.
 */
const NO_FORCED_MOVE = new Set(['color-and-shape']);

/** So viele Antworten je Platz gehen höchstens außer der Reihe; danach nur noch am Zug (Zugliste und Spielstand wachsen sonst endlos). */
export const QUIZ_EARLY_MAX = 300;

/**
 * Unsichtbar: hält Partien der drei Fassungen aus dem Piloten (#796), die vor der Umstellung (#2216) begonnen wurden, bei ihren alten
 * Regeln (siehe `savedOptions`) – eine Zugliste muss beim Wiederherstellen so ausgehen wie beim Spielen.
 */
const QUIZ_RULES_OPTION: OptionSpec = { id: 'quizRegeln', label: 'Regeln der Fragen', choices: [{ value: 'neu', label: 'neu' }, { value: 'alt', label: 'alt' }], default: 'neu', hidden: true, once: true };
const PILOT_GAMES = new Set(['tic-tac-toe', 'four-in-a-row', 'battleship']);

const moveType = (move: unknown): string => {
  const type = (move as { type?: unknown } | null)?.type;
  return typeof type === 'string' ? type : '';
};

/** Höchstlänge einer getippten Antwort (#1129). */
export const QUIZ_TYPED_MAX = TYPED_MAX;

export { typedOption };

const HIDDEN_RNG: RngState = [0, 0, 0, 0];
const LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard'];

/**
 * Auswahlfragen aus der Option `lern`, mit gemischten Antworten. `typed`: ob getippt wird – nicht, wenn sich zu wenige Lösungen
 * eintippen lassen: Ohne richtige Antwort käme niemand mehr zum Zug.
 */
export function questionsFromOption(options: Options, rng: Rng, optionId: string = LEARN_OPTION_ID): { name: string; questions: QuizQuestion[]; typed: boolean } | null {
  const decoded = decodeLearnOption(options[optionId], QUIZ_HULL_MIN);
  if (!decoded || decoded.kind !== 'choice') return null;
  const all = decoded.items as ChoiceItem[];
  const oldRules = options[QUIZ_RULES_OPTION.id] === 'alt';
  const typed = !!typedSettingOf(options).typed && (oldRules || all.filter(canTypeAnswer).length >= QUIZ_HULL_MIN);
  const mixed = !oldRules && options.antworten === MIXED_ANSWERS;
  const questions = rng.shuffle(oldRules || mixed ? all : itemsForAnswerMode(all, typed, QUIZ_HULL_MIN)).flatMap((item): QuizQuestion[] => {
    const answers = [item.correct, ...item.wrong.slice(0, 3)];
    if (answers.length < 2 || new Set(answers).size !== answers.length || (!item.question && !item.image)) return [];
    const order = rng.shuffle(answers.map((_, i) => i));
    const traps = item.traps ? ['-', ...item.traps.slice(0, 3)] : null;
    const stem = stemFromChoice(item);
    const byTool = mixed && typedWhenMixed({ ...item, tool: stem.tool });
    // Manche Werkzeuge (Formentabelle) lassen sich gar nicht wählen.
    if (mixed && !byTool && !fitsAnswerMode(item, false)) return [];
    return [
      {
        ...stem,
        ...(byTool ? { typed: true } : {}),
        options: order.map((i) => answers[i]!),
        correct: order.indexOf(0),
        ...(traps && traps.some((t) => t !== '-') ? { traps: order.map((i) => traps[i] ?? '-') } : {}),
      },
    ];
  });
  return questions.length >= QUIZ_HULL_MIN ? { name: decoded.name, questions, typed } : null;
}

/** Unter welchem Namen die Hülle den Lernstoff führt: Spiele mit eigener Option `lern` (etwa Domino) behalten diese für sich. */
export function quizOptionId(options: readonly { id: string }[]): string {
  return options.some((o) => o.id === LEARN_OPTION_ID) ? 'fragen' : LEARN_OPTION_ID;
}

/** Braucht dieser Platz vor seinem nächsten Zug eine Frage? (Auch wer noch nicht dran ist: Er darf vorarbeiten.) */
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
    // Mit Fragen hängt die Partie am Lernstoff: keine Tagesaufgabe (#2369).
    daily: undefined,
    // Nichts von selbst: Verpackt heißt jeder Brettzug „play“, und die Frage kommt davor.
    autoMoves: undefined,
    id: hull.id,
    name: hull.name,
    description: hull.description,
    emoji: hull.emoji ?? info.emoji,
    unlisted: true,
    draft: false,
    // Zurücknehmen ließe eine Frage mit bekannter Lösung noch einmal beantworten.
    noUndo: true,
    takeBack: false,
    learn: { kinds: ['choice'], min: QUIZ_HULL_MIN, hull: true },
    howToPlay: [
      'Vor deinem Zug kommt eine Frage aus deinem Lernstoff. Richtig beantwortet: Du ziehst. Falsch: Du siehst die Lösung und bekommst eine neue Frage.',
      'Du darfst schon antworten, während die anderen ziehen – höchstens ein Zug liegt für dich bereit.',
      ...info.howToPlay,
    ],
  };
}

/** Name und Beschreibung der gehüllten Fassung, wenn nichts anderes angegeben ist. */
export function defaultQuizHull(info: GameInfo): QuizHullInfo {
  return { id: `quiz-${info.id}`, name: `Quiz: ${info.name}`, description: `${info.name} mit Lernstoff: Vor jedem Zug eine Frage.` };
}

/** Optionen ohne die, die eine Uhr der Spielleitung einschaltet; was nur ohne sie gilt, gilt dann immer. */
function withoutClock(options: readonly OptionSpec[], clock: string | undefined): OptionSpec[] {
  if (!clock) return [...options];
  return options.flatMap((spec): OptionSpec[] => {
    if (spec.id === clock) return [];
    if (!spec.when || !(clock in spec.when)) return [spec];
    if (!spec.when[clock]!.includes('off')) return [];
    const { [clock]: _clock, ...when } = spec.when;
    return [{ ...spec, when }];
  });
}

/**
 * Die gehüllte Fassung eines Spiels: eigenes `id` (z. B. `quiz-tic-tac-toe`), nur im Lernen-Hub (`unlisted`, `learn.hull`), Optionen des
 * Spiels plus `lern`. Ohne Stoff spielt sie sich wie das Spiel selbst.
 */
export function withQuiz<S, M, V>(module: GameModule<S, M, V>, hull: QuizHullInfo = defaultQuizHull(module.info)): GameModule<QuizState<S>, QuizMove<M>, QuizView<V>> {
  if (module.systemDelayMs && !module.clockOption) throw new Error(`Quiz-Hülle: ${module.info.id} läuft in Echtzeit und passt nicht in die Hülle.`);
  type State = QuizState<S>;
  type Move = QuizMove<M>;
  type View = QuizView<V>;

  const optionId = quizOptionId(module.options);
  const play = (move: M): Move => ({ type: 'play', move });
  const innerView = (state: State, seat: SeatId | 'spectator'): V => module.playerView(state.inner, seat);
  const seatsNow = (inner: S): SeatId[] => module.currentPlayers(inner).filter((a): a is SeatId => typeof a === 'number');

  /** Der einzige erlaubte Zug dieses Platzes, der deshalb ohne Frage geht; sonst null. */
  const forcedMove = (inner: S, actor: Actor): M | null => {
    if (NO_FORCED_MOVE.has(module.info.id)) return null;
    if (!module.currentPlayers(inner).includes(actor)) return null;
    const moves = module.legalMoves(inner, actor);
    return moves.length === 1 && !NEVER_FORCED.has(moveType(moves[0])) ? moves[0]! : null;
  };

  const turnMoves = QUIZ_TURN_MOVES[module.info.id];

  /**
   * Nach einem Spielzug: Wessen Runde am Zug vorbei ist, hat seinen angebrochenen freien Zug verbraucht. `spent`: Der Zug des
   * Platzes `mover` kostet den freien Zug.
   */
  const settle = (quiz: QuizPart, before: S, inner: S, mover: Actor, spent: boolean, type: string): QuizPart => {
    const current = seatsNow(inner);
    const used = quiz.used.map((u, seat) => u || (seat === mover && spent && quiz.cleared[seat] === true));
    // Selbst beendet: mit einem Zug aus `QUIZ_TURN_MOVES`, allein mit jedem Zug, oder die Reihe ist weitergegangen, obwohl man
    // neben anderen noch dran ist (Dazwischenlegen).
    const passed = seatsNow(before)[0] === mover && current.length > 1 && current[0] !== mover;
    const done = turnMoves ? turnMoves.includes(type) : spent && (quiz.cleared.length === 1 || passed);
    const over = (seat: number) => (seat === mover && done) || !current.includes(seat);
    return { ...quiz, cleared: quiz.cleared.map((c, seat) => c && !(used[seat] && over(seat))), used: used.map((u, seat) => u && !over(seat)) };
  };

  /** Setzt sich jemand neu an einen Platz (Poker), fängt er ohne Vorrat, letzte Antwort und Ergebnisse des Vorgängers an. */
  const freshSeat = (quiz: QuizPart, before: S, move: M): QuizPart => {
    if (!module.seatChangeMove) return quiz;
    const seat = quiz.cleared.findIndex((_, s) => JSON.stringify(module.seatChangeMove!(before, s, true)) === JSON.stringify(move));
    if (seat < 0) return quiz;
    const reset = <T>(list: T[], value: T): T[] => list.map((entry, s) => (s === seat ? value : entry));
    return { ...quiz, cleared: reset(quiz.cleared, false), used: reset(quiz.used, false), lasts: reset(quiz.lasts, null), results: quiz.results.filter((r) => r.seat !== seat) };
  };

  /** Der Standardzug des Spiels, falls es gerade einen erlaubten hat. */
  const innerTimeout = (inner: S, actor: Actor): M | null => {
    if (!module.timeoutMove || typeof actor !== 'number' || !module.currentPlayers(inner).includes(actor)) return null;
    const move = module.timeoutMove(inner, actor);
    return isLegalMove(module, inner, actor, move) ? move : null;
  };

  /** Nach einer Antwort: nächste Frage für diesen Platz, Ergebnis merken, bei richtig den Zug freigeben. */
  const answer = (state: State, seat: SeatId, right: boolean, chosen: number, said?: string): MoveResult<State> => {
    const quiz = state.quiz;
    const question = quiz.questions[quiz.asked[seat]! % quiz.questions.length]!;
    const trap = question.traps?.[chosen];
    const events: GameEvent[] = [{ type: right ? 'quizRight' : 'quizWrong', seat }];
    let inner = state.inner;
    let rngState = quiz.rng;
    if (quiz.oldRules && !right) {
      const moves = module.legalMoves(state.inner, seat);
      if (moves.length > 0) {
        const rng = new Rng(quiz.rng);
        const result = module.applyMove(state.inner, seat, rng.pick(moves));
        inner = result.state;
        rngState = rng.state;
        events.push({ type: 'quizRandomMove', seat }, ...result.events);
      }
    }
    return {
      state: {
        ...state,
        inner,
        quiz: {
          ...quiz,
          rng: rngState,
          asked: quiz.asked.map((a, s) => (s === seat ? quiz.next : a)),
          next: quiz.next + 1,
          cleared: quiz.cleared.map((c, s) => (s === seat ? right : c)),
          used: quiz.used.map((u, s) => (s === seat ? false : u)),
          lasts: quiz.lasts.map((l, s) => (s === seat ? { seat, question, chosen, right, ...(said !== undefined ? { said } : {}) } : l)),
          results: [...quiz.results, { row: question.id, seat, right, ...(!right && trap && trap !== '-' ? { trap } : {}) }],
        },
      },
      events,
    };
  };

  const questionAt = (quiz: QuizPart, seat: SeatId) => quiz.questions[quiz.asked[seat]! % quiz.questions.length]!;

  /** Wer gerade dran ist und auf seine Antwort wartet. */
  const stuck = (state: State): SeatId[] => seatsNow(state.inner).filter((seat) => questionFor(state.quiz, seat) !== null);

  /** Getippte letzte Antworten, deren Ausgang sich noch ändern lässt: Ein schon genutzter Zug lässt sich nicht mehr streichen. */
  const judgeable = (state: State): LeadAnswer[] => {
    const quiz = state.quiz;
    if (quiz.oldRules || module.result(state.inner)) return [];
    return quiz.lasts.flatMap((last, seat) => {
      if (!last || last.said === undefined) return [];
      if (last.right ? !quiz.cleared[seat] || quiz.used[seat] : quiz.cleared[seat]) return [];
      return [{ seat, ok: last.right, said: last.said, question: last.question.question, solution: last.question.options[last.question.correct]! }];
    });
  };

  const lead: LeadHook<State> = {
    moves(state) {
      if (state.quiz.own === null || module.result(state.inner)) return [];
      const open: LeadMove[] = stuck(state).length > 0 ? [{ type: 'solve' }, { type: 'skip' }] : [];
      return [...open, ...judgeMoves(judgeable(state))];
    },
    answers: judgeable,
  };

  const applyLead = (state: State, move: Extract<Move, { type: 'solve' | 'skip' | 'judge' }>): MoveResult<State> => {
    let quiz = state.quiz;
    if (move.type === 'judge') {
      const seat = move.seat;
      const at = quiz.results.map((r) => r.seat).lastIndexOf(seat);
      quiz = {
        ...quiz,
        cleared: quiz.cleared.map((c, s) => (s === seat ? move.ok : c)),
        used: quiz.used.map((u, s) => (s === seat ? false : u)),
        lasts: quiz.lasts.map((l, s) => (s === seat && l ? { ...l, right: move.ok } : l)),
        results: quiz.results.map((r, i) => (i === at ? { row: r.row, seat, right: move.ok } : r)),
      };
      return { state: { ...state, quiz }, events: [{ type: 'judged', seat, ok: move.ok }] };
    }
    const events: GameEvent[] = [];
    for (const seat of stuck(state)) {
      const question = questionAt(quiz, seat);
      const last: QuizLast | null = move.type === 'solve' ? { seat, question, chosen: -1, right: false, led: true } : null;
      events.push({ type: move.type === 'skip' ? 'skipped' : 'solved', seat });
      quiz = {
        ...quiz,
        asked: quiz.asked.map((a, s) => (s === seat ? quiz.next : a)),
        next: quiz.next + 1,
        lasts: quiz.lasts.map((l, s) => (s === seat ? last : l)),
        skipped: [...(quiz.skipped ?? []), question.id],
      };
    }
    return { state: { ...state, quiz }, events };
  };

  /** Nachlese (#2346): die Fragen der Hülle, dazu die des Spiels darunter. */
  const review = (state: State): ReviewMark[] => {
    const byId = new Map(state.quiz.questions.map((q) => [q.id, q]));
    const mark = (row: string, seat: SeatId | null, outcome: ReviewMark['outcome']): ReviewMark[] => {
      const q = byId.get(row);
      return q ? [{ key: row, question: q.question, answer: q.options[q.correct]!, ...(q.image ? { image: q.image } : {}), seat, outcome }] : [];
    };
    return [...state.quiz.results.flatMap((r) => mark(r.row, r.seat, r.right ? 'right' : 'wrong')), ...(state.quiz.skipped ?? []).flatMap((row) => mark(row, null, 'skipped'))];
  };

  const hullModule: GameModule<State, Move, View> = {
    lead,
    review,
    info: quizHullInfo(module.info, hull),
    options: [
      // Die Zeitrunde (`clockOption`) gibt es in der Hülle nicht: Für eine Frage wäre keine Pause.
      ...withoutClock(module.options, module.clockOption),
      { ...learnOptionSpec(['choice'], QUIZ_HULL_MIN), id: optionId, ...(optionId === LEARN_OPTION_ID ? {} : { label: 'Lernstoff für die Fragen' }) },
      ...answerModeOptions(undefined, true).filter((spec) => !module.options.some((o) => o.id === spec.id)),
      ...(PILOT_GAMES.has(module.info.id) ? [QUIZ_RULES_OPTION] : []),
    ],
    ...(PILOT_GAMES.has(module.info.id) ? { savedOptions: { ...module.savedOptions, [QUIZ_RULES_OPTION.id]: 'alt' } } : module.savedOptions ? { savedOptions: module.savedOptions } : {}),
    timePresets: module.timePresets,
    ...(module.strictTime ? { strictTime: true } : {}),
    ...(module.prepare ? { prepare: module.prepare.bind(module) } : {}),
    ...(module.timePresetsFor ? { timePresetsFor: module.timePresetsFor.bind(module) } : {}),
    setup(seats, options, seed) {
      const rng = Rng.fromSeed(seed, 'quiz-huelle');
      const own = questionsFromOption(options, rng, optionId);
      // Bei `joinMidGame` kommen später Plätze hinzu: die Reihen gleich für alle anlegen.
      const size = module.info.joinMidGame ? module.info.players.max : seats;
      return {
        inner: module.setup(seats, options, seed),
        quiz: {
          own: own?.name ?? null,
          questions: own?.questions ?? [],
          asked: Array.from({ length: size }, (_, s) => s),
          next: size,
          cleared: Array.from({ length: size }, () => false),
          used: Array.from({ length: size }, () => false),
          lasts: Array.from({ length: size }, () => null),
          results: [],
          ...(own && !own.typed ? {} : typedSettingOf(options)),
          ...(own && options.antworten === MIXED_ANSWERS ? { textLevel: textToleranceOf(options.tippfehler) } : {}),
          ...(own && options[QUIZ_RULES_OPTION.id] === 'alt' ? { oldRules: true } : {}),
          rng: rng.state,
        },
      };
    },
    currentPlayers: (state) => module.currentPlayers(state.inner),
    // Außer der Reihe (etwa Dazwischenlegen) nur mit freiem Zug.
    ...(module.offTurnMoves
      ? { offTurnMoves: (state: State, seat: SeatId): Move[] => (needsQuestion(state.quiz, seat) ? [] : module.offTurnMoves!(state.inner, seat).map(play)) }
      : {}),
    legalMoves(state, actor) {
      if (!needsQuestion(state.quiz, actor)) return module.legalMoves(state.inner, actor).map(play);
      if (!module.currentPlayers(state.inner).includes(actor)) return [];
      const q = questionFor(state.quiz, actor as SeatId);
      const forced = forcedMove(state.inner, actor);
      // Ohne Frage gehen der Zwangszug und Zurufe außer der Reihe („Eins!“).
      const free = (forced === null ? module.legalMoves(state.inner, actor).filter(isSelfCallMove) : [forced]).map(play);
      // Getippt (#1129): ein Beispielzug; erlaubt ist jeder kurze Text (isLegal). Die Antworten selbst stehen nicht in den Zügen.
      if (isTypedQuestion(state.quiz, q)) return q ? [...free, { type: 'quizTyped', text: '?' }] : free;
      return [...free, ...(q?.options ?? []).map((_, option): Move => ({ type: 'quizAnswer', option }))];
    },
    isLegal(state, actor, move) {
      if (!move || typeof move !== 'object') return false;
      if (isLeadMove(move)) return leadAllowed(lead, state, actor, move);
      if (move.type === 'play') {
        if (needsQuestion(state.quiz, actor) && !isSelfCallMove(move)) {
          const forced = forcedMove(state.inner, actor);
          if (forced === null || JSON.stringify(forced) !== JSON.stringify(move.move)) return false;
        }
        return isLegalMove(module, state.inner, actor, move.move);
      }
      if (move.type === 'quizTimeout') return innerTimeout(state.inner, actor) !== null;
      if (move.type === 'quizSkip') return needsQuestion(state.quiz, actor) && module.currentPlayers(state.inner).includes(actor);
      // Antworten darf, wer noch keinen Zug frei hat – auch wenn gerade andere dran sind.
      if (!needsQuestion(state.quiz, actor)) return false;
      // Alte Partien: nur wer dran ist. Sonst begrenzt, damit niemand die Zugliste mit Antworten füllt.
      if (!module.currentPlayers(state.inner).includes(actor) && (state.quiz.oldRules || state.quiz.results.filter((r) => r.seat === actor).length >= QUIZ_EARLY_MAX)) return false;
      const q = questionFor(state.quiz, actor as SeatId);
      if (move.type === 'quizAnswer') return Number.isInteger(move.option) && move.option >= -1 && (isTypedQuestion(state.quiz, q) ? move.option === -1 : move.option < (q?.options.length ?? 0));
      if (move.type === 'quizTyped') return isTypedQuestion(state.quiz, q) && isTypedText(move.text);
      if (move.type === 'quizBot') return LEVELS.includes(move.level);
      return false;
    },
    applyMove(state, actor, move) {
      if (move.type === 'solve' || move.type === 'skip' || move.type === 'judge') {
        if (!leadAllowed(lead, state, actor, move)) throw new Error('Unerlaubter Zug.');
        return applyLead(state, move);
      }
      if (move.type === 'play') {
        const forced = typeof actor === 'number' ? forcedMove(state.inner, actor) : null;
        const type = moveType(move.move);
        const spent = !isSelfCallMove(move) && !type.startsWith('toggle') && (forced === null || JSON.stringify(forced) !== JSON.stringify(move.move));
        const result = module.applyMove(state.inner, actor, move.move);
        if (state.quiz.oldRules) return { state: { inner: result.state, quiz: { ...state.quiz, cleared: state.quiz.cleared.map((c, s) => c && s !== actor) } }, events: result.events };
        const quiz = actor === 'system' ? freshSeat(state.quiz, state.inner, move.move) : state.quiz;
        return { state: { inner: result.state, quiz: settle(quiz, state.inner, result.state, actor, spent, type) }, events: result.events };
      }
      const seat = actor as SeatId;
      if (move.type === 'quizSkip') {
        return { state: { ...state, quiz: { ...state.quiz, cleared: state.quiz.cleared.map((c, s) => (s === seat ? true : c)) } }, events: [] };
      }
      if (move.type === 'quizTimeout') {
        // Zeit um: der Standardzug ohne Frage.
        const inner = module.timeoutMove!(state.inner, seat);
        const result = module.applyMove(state.inner, seat, inner);
        return { state: { inner: result.state, quiz: settle(state.quiz, state.inner, result.state, seat, false, moveType(inner)) }, events: result.events };
      }
      const q = state.quiz.questions[state.quiz.asked[seat]! % state.quiz.questions.length]!;
      if (move.type === 'quizAnswer') return answer(state, seat, move.option === q.correct, move.option);
      if (move.type === 'quizTyped') {
        const { right, option } = checkTyped(move.text, q, state.quiz.textLevel);
        return answer(state, seat, right, option, move.text);
      }
      const rng = new Rng(state.quiz.rng);
      const right = rng.chance(QUIZ_BOT_KNOWS[move.level]);
      return answer({ ...state, quiz: { ...state.quiz, rng: rng.state } }, seat, right, right ? q.correct : -1);
    },
    keepsClock: (move) => move.type === 'quizAnswer' || move.type === 'quizTyped' || move.type === 'quizBot' || move.type === 'quizSkip',
    playerView(state, seat) {
      const quiz = state.quiz;
      const hide = (q: QuizQuestion): QuizQuestion => {
        const { info: _info, traps: _traps, aliases: _aliases, ...rest } = q;
        return { ...rest, correct: -1 };
      };
      const current = quiz.asked.map((_, s) => {
        const q = s === seat && needsQuestion(quiz, s) ? quiz.questions[quiz.asked[s]! % quiz.questions.length] : undefined;
        // Beim Tippen bleiben die Antworten verborgen, sonst ließen sie sich abschreiben; ob es Vergleichszeichen sind, verrät nichts.
        return q ? (isTypedQuestion(quiz, q) ? redactTypedQuestion(q) : hide(q)) : null;
      });
      const free = seat !== 'spectator' && needsQuestion(quiz, seat) && forcedMove(state.inner, seat) !== null;
      const last = seat === 'spectator' ? null : (quiz.lasts[seat] ?? null);
      // Was andere falsch haben, geht erst am Ende hinaus (dann zählt der Lernstand aller, die an diesem Gerät spielen).
      const results = module.result(state.inner) ? quiz.results : quiz.results.filter((r) => r.seat === seat);
      const { skipped: _skipped, ...visible } = quiz;
      return { inner: innerView(state, seat), quiz: { ...visible, questions: [], next: 0, lasts: [], results, current, last, free, rng: HIDDEN_RNG } };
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
    // Ist auch `quizSkip` nicht (mehr) erlaubt, lässt die Spielleitung den Bot ziehen.
    timeoutMove: (state, seat) => ({ type: innerTimeout(state.inner, seat) === null ? 'quizSkip' : 'quizTimeout' }),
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
      const { current: _current, last, free: _free, ...rest } = quiz;
      const lasts = quiz.cleared.map((_, s) => (s === seat ? (last ?? null) : null));
      return { inner, quiz: { ...rest, lasts, questions, next: size, rng: rng.state } };
    },
    ...(module.sampleHiddenApproximate ? { sampleHiddenApproximate: module.sampleHiddenApproximate } : {}),
    ...(module.evaluate ? { evaluate: (state: State, seat: SeatId) => module.evaluate!(state.inner, seat) } : {}),
    ...(module.eventView ? { eventView: module.eventView.bind(module) } : {}),
    describeMove(view, move) {
      if (isLeadMove(move)) return describeLeadMove(move);
      if (move.type === 'quizTimeout' || move.type === 'quizSkip') return 'Zeit abgelaufen';
      if (move.type === 'quizAnswer') {
        // Die Sicht gehört dem Platz, der antwortet; nur seine Frage steht darin.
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
          // Ein Zwangszug geht ohne Frage.
          if (needsQuestion(ctx.view.quiz, ctx.seat) && !ctx.view.quiz.free) return { type: 'quizBot', level: ctx.level };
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
