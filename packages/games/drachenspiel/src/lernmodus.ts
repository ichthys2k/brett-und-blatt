import {
  ANSWER_MODE_OPTION,
  QUIZ_BOT_KNOWS,
  QUIZ_TYPED_MAX,
  Rng,
  checkTypedAnswer,
  isComparisonOptions,
  learnOptionSpec,
  questionsFromOption,
  textToleranceOf,
  tolerantOption,
  typedOption,
  type BotLevel,
  type GameEvent,
  type OptionSpec,
  type Options,
  type QuizQuestion,
  type RngState,
  type SeatId,
} from '@brett-und-blatt/engine';
import type { DrachenspielMove, DrachenspielState, LearnPart, LearnView } from './types';

/*
 * Lernmodus (#2075): Die Knappen eines Zugs werden durch Lernaufgaben verdient. Zugbeginn: nur der Grundvorrat (`LEARN_BASE_MANA`),
 * dann beantwortet der aktive Platz bis zu `LEARN_MAX_ASKS` Aufgaben, jede richtige Antwort gibt einen Knappen (bis zur Obergrenze der
 * Runde). Falsch kostet nichts außer dieser Chance. Mit „learnStop“ geht es sofort ans Spielen. Die Lösungen stehen nur im Spielstand;
 * die Sicht zeigt die gestellte Frage ohne Lösung. Bots würfeln über `learnBot`, ob sie die Antwort wissen (wie in der Quiz-Hülle).
 */

/** Knappen, mit denen jeder Zug beginnt. */
export const LEARN_BASE_MANA = 1;
/** So viele Aufgaben darf ein Platz je Zug höchstens lösen. */
export const LEARN_MAX_ASKS = 5;
/** So viele Aufgaben braucht der Stoff mindestens. */
export const LEARN_MIN_ITEMS = 8;

const HIDDEN_RNG: RngState = [0, 0, 0, 0];
const LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard'];

export const learnOptions: OptionSpec[] = [
  {
    id: 'knappen',
    label: 'Knappen',
    description: 'Durch Aufgaben: Jeder Zug beginnt mit 1 Knappen, weitere verdienst du mit richtigen Antworten aus deinem Lernstoff.',
    choices: [
      { value: 'own', label: 'Wie immer' },
      { value: 'quiz', label: 'Durch Aufgaben verdienen' },
    ],
    default: 'own',
  },
  { ...learnOptionSpec(['choice'], LEARN_MIN_ITEMS), when: { knappen: ['quiz'] } },
  { ...ANSWER_MODE_OPTION, choices: [...ANSWER_MODE_OPTION.choices], when: { knappen: ['quiz'] } },
  { ...tolerantOption(), when: { knappen: ['quiz'], antworten: ['tippen'] } },
];

export function learnOn(options: Options): boolean {
  return options.knappen === 'quiz';
}

/** Der Lernteil für den Spielstand, oder undefined, wenn kein (brauchbarer) Stoff gewählt ist. */
export function buildLearn(options: Options, seed: string): LearnPart | undefined {
  if (!learnOn(options)) return undefined;
  const rng = Rng.fromSeed(seed, 'drachen-lernen');
  const own = questionsFromOption(options, rng);
  if (!own) return undefined;
  return {
    own: own.name,
    questions: own.questions,
    idx: 0,
    earning: false,
    left: 0,
    last: null,
    results: [],
    ...(options.antworten === 'tippen' ? { typed: true, textLevel: textToleranceOf(options.tippfehler) } : {}),
    rng: rng.state,
  };
}

/** Zugbeginn im Lernmodus: Grundvorrat statt voller Knappen, dann Aufgabenphase. */
export function beginEarning(state: DrachenspielState, seat: SeatId): void {
  const learn = state.learn;
  if (!learn) return;
  const player = state.players[seat];
  const cap = player.mana;
  player.mana = Math.min(LEARN_BASE_MANA, cap);
  learn.left = Math.min(LEARN_MAX_ASKS, cap - player.mana);
  learn.earning = learn.left > 0;
}

export function currentQuestion(learn: LearnPart): QuizQuestion | null {
  return learn.questions.length > 0 ? learn.questions[learn.idx % learn.questions.length]! : null;
}

/** Aufgabenphase für diesen Platz offen? */
export function isEarning(state: Pick<DrachenspielState, 'learn' | 'activeSeat' | 'phase'>, seat: SeatId): boolean {
  return Boolean(state.learn?.earning) && state.phase === 'play' && state.activeSeat === seat;
}

export function learnMoves(state: DrachenspielState): DrachenspielMove[] {
  const learn = state.learn!;
  const q = currentQuestion(learn);
  const stop: DrachenspielMove = { type: 'learnStop' };
  if (!q) return [stop];
  // Getippt: ein Beispielzug, erlaubt ist jeder kurze Text (isLearnMoveLegal). Die Antworten stehen nicht in den Zügen.
  if (learn.typed) return [{ type: 'learnTyped', text: '?' }, stop];
  return [...q.options.map((_, option): DrachenspielMove => ({ type: 'learnAnswer', option })), stop];
}

export function isLearnMoveLegal(state: DrachenspielState, move: DrachenspielMove): boolean {
  const learn = state.learn!;
  const q = currentQuestion(learn);
  switch (move.type) {
    case 'learnStop':
      return true;
    case 'learnAnswer':
      return !learn.typed && Number.isInteger(move.option) && move.option >= -1 && move.option < (q?.options.length ?? 0);
    case 'learnTyped':
      return Boolean(learn.typed) && typeof move.text === 'string' && move.text.trim().length > 0 && move.text.length <= QUIZ_TYPED_MAX;
    case 'learnBot':
      return LEVELS.includes(move.level);
    default:
      return false;
  }
}

export function isLearnMove(move: DrachenspielMove): boolean {
  return move.type === 'learnStop' || move.type === 'learnAnswer' || move.type === 'learnTyped' || move.type === 'learnBot';
}

/** Wendet einen Lernzug auf den (bereits kopierten) Spielstand an. */
export function applyLearnMove(state: DrachenspielState, seat: SeatId, move: DrachenspielMove, events: GameEvent[]): void {
  const learn = state.learn!;
  if (move.type === 'learnStop') {
    learn.earning = false;
    learn.left = 0;
    events.push({ type: 'learnStop', seat });
    return;
  }
  const q = currentQuestion(learn);
  if (!q) {
    learn.earning = false;
    learn.left = 0;
    return;
  }
  let right = false;
  let chosen = -1;
  if (move.type === 'learnAnswer') {
    chosen = move.option;
    right = chosen === q.correct;
  } else if (move.type === 'learnTyped') {
    right = checkTypedAnswer(move.text, q.options[q.correct] ?? '', q.strict, undefined, q.typing ?? learn.textLevel, q.options.filter((_, i) => i !== q.correct));
    chosen = right ? q.correct : typedOption(q, move.text, learn.textLevel);
  } else if (move.type === 'learnBot') {
    const rng = new Rng(learn.rng);
    right = rng.chance(QUIZ_BOT_KNOWS[move.level]);
    chosen = right ? q.correct : -1;
    learn.rng = rng.state;
  }
  const trap = !right && q.traps?.[chosen] && q.traps[chosen] !== '-' ? q.traps[chosen] : undefined;
  learn.results.push({ row: q.id, seat, right, ...(trap ? { trap } : {}) });
  learn.last = { seat, question: q, chosen, right };
  learn.idx++;
  learn.left--;
  if (right) state.players[seat].mana++;
  if (learn.left <= 0) learn.earning = false;
  events.push({ type: right ? 'learnRight' : 'learnWrong', seat, mana: state.players[seat].mana });
}

/** Sicht auf den Lernteil: die gestellte Frage ohne Lösung. */
export function learnView(state: DrachenspielState): LearnView | undefined {
  const learn = state.learn;
  if (!learn) return undefined;
  const q = learn.earning ? currentQuestion(learn) : null;
  const hide = (item: QuizQuestion): QuizQuestion => {
    const { info: _info, traps: _traps, ...rest } = item;
    return { ...rest, correct: -1 };
  };
  // Beim Tippen bleiben die Antworten verborgen, sonst ließen sie sich abschreiben.
  const current = q ? (learn.typed ? { ...hide(q), options: [], signs: isComparisonOptions(q.options) } : hide(q)) : null;
  return {
    own: learn.own,
    earning: learn.earning,
    left: learn.left,
    base: LEARN_BASE_MANA,
    maxAsks: LEARN_MAX_ASKS,
    current,
    last: learn.last,
    results: learn.results,
    ...(learn.typed ? { typed: true } : {}),
    ...(learn.textLevel ? { textLevel: learn.textLevel } : {}),
  };
}

/** Für Bot-Suche: Lösungen der gestellten Frage werden geraten, der Rest sind Platzhalter. */
export function sampleLearn(view: LearnView | undefined, rng: Rng): LearnPart | undefined {
  if (!view) return undefined;
  const shown = view.current;
  const questions: QuizQuestion[] = [
    shown ? { ...shown, correct: rng.int(Math.max(1, shown.options.length)) } : { id: 'probe', question: '?', options: ['?', '¿'], correct: 0 },
  ];
  return {
    own: view.own,
    questions,
    idx: 0,
    earning: view.earning,
    left: view.left,
    last: view.last,
    results: view.results,
    ...(view.typed ? { typed: true } : {}),
    ...(view.textLevel ? { textLevel: view.textLevel } : {}),
    rng: rng.state ?? HIDDEN_RNG,
  };
}
