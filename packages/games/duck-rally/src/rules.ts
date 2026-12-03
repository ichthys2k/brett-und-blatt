import {
  compileTemplate,
  decodeLearnOption,
  formatFraction,
  gcd,
  generateMathProblem,
  isCorrectAnswer,
  isPrimeNumber,
  MathError,
  problemFromTemplate,
  PROBLEM_ARTS,
  reduceFraction,
  Rng,
  solveAnswer,
  solveFractionProblem,
  solveMathProblem,
  type Actor,
  type MathProblem,
  type ProblemKind,
  type RallyAnswer,
  type RallyDifficulty,
  type RallyTopic,
  type TaskItem,
  type GameEvent,
  type MoveResult,
  type Options,
  type Result,
  type SeatId,
} from '@brett-und-blatt/engine';

// Die Aufgabenerzeuger liegen seit #1127 in der Engine (`packages/engine/src/math/problems.ts`).
export { formatFraction, gcd, generateMathProblem, isCorrectAnswer, isPrimeNumber, reduceFraction, solveAnswer, solveFractionProblem, solveMathProblem };
export type { MathProblem, ProblemKind, RallyAnswer, RallyDifficulty, RallyTopic };

/** Strecke je gelöster Aufgabe (Schub) in Hundertstel-Etappen; das Ziel liegt bei `target · DISTANCE_PER_TASK`. */
export const DISTANCE_PER_TASK = 100;
/** Takt der Strömung: So oft schwimmen alle Enten ein Stück von selbst weiter. */
export const DRIFT_TICK_MS = 1_000;
/** Countdown „3, 2, 1, los!“ zu Beginn; so lange ruht auch die Strömung (und die Bots warten). */
export const COUNTDOWN_MS = 3_000;
/** Strömung je Takt ohne Serie (Hundertstel-Etappen): allein gut 30 s für eine Etappe. */
const DRIFT_BASE = 3;
/** Jede richtige Antwort in Folge beschleunigt die Ente um so viel je Takt – höchstens bis zur dritten. */
const DRIFT_PER_STREAK = 2;
const DRIFT_MAX_STREAK = 3;

/** Wie weit eine Ente je Strömungstakt von selbst schwimmt: langsam, mit Serie schneller. */
export function driftOf(racer: RacerState): number {
  return DRIFT_BASE + DRIFT_PER_STREAK * Math.min(racer.streak, DRIFT_MAX_STREAK);
}

export interface RacerState {
  seat: SeatId;
  /** Zurückgelegte Strecke in Hundertstel-Etappen: Schübe für richtige Antworten plus Strömung. */
  distance: number;
  solvedCount: number;
  mistakes: number;
  stepMistakes: number;
  streak: number;
  bestStreak: number;
  lastResult: 'correct' | 'wrong' | null;
  /** Lernstand je Aufgabenart (#1131): [richtig, falsch]. */
  tally?: Record<string, [number, number]>;
  /** Reihenfolge der Indizes (0..target-1), in3er-Blöcken je Sitzplatz verwürfelt. */
  order: number[];
  currentProblem: MathProblem | null;
}

export interface DuckRallyState {
  seats: number;
  topic: RallyTopic;
  difficulty: RallyDifficulty;
  target: number;
  /** Verborgener Basis-Aufgabenpool (in `playerView` leer, damit niemand kommende Aufgaben vorab sieht). */
  baseProblems: MathProblem[];
  /** Interner Seed-Schlüssel für deterministische Ersatz-Aufgaben bei Fehlversuchen (in `playerView` leer). */
  seedKey: string;
  racers: RacerState[];
  /** Sitzplätze in der Reihenfolge ihres Zieleinlaufs. */
  finishOrder: SeatId[];
  /** Bisherige Strömungstakte (der erste wartet zusätzlich den Countdown ab). */
  ticks: number;
  /** Eigene Aufgabenvorlagen (#1131, Option `lern`); nur im Spielstand, in der Sicht leer. */
  templates?: TaskItem[];
  /** Name des eigenen Stoffs (auch in der Sicht). */
  own?: string;
}

export type DuckRallyMove =
  /** `den` nur bei Bruch-Aufgaben: Antwort `value/den`, vollständig gekürzt (ganze Zahlen auch ohne `den`). */
  | { type: 'answer'; value: number; den?: number }
  /** Systemzug der Spielleitung: Alle Enten schwimmen ein Stück mit der Strömung. */
  | { type: 'drift' };

/** Länge der Strecke in Hundertstel-Etappen. */
export const finishDistance = (state: DuckRallyState): number => state.target * DISTANCE_PER_TASK;


/**
 * Erzeugt für einen Sitzplatz eine Reihenfolge der Indizes `0..target-1`,
 * bei der jeweils 3 aufeinanderfolgende Aufgaben untereinander gemischt werden (ab Platz 1).
 * So lösen alle Spieler über das Rennen hinweg dieselben Aufgaben, haben aber fast nie
 * im selben Moment dieselbe Zahl vor sich.
 */
function buildSeatOrder(target: number, seat: SeatId, rng: Rng): number[] {
  const indices = Array.from({ length: target }, (_, i) => i);
  if (seat === 0) return indices;
  const resultOrder: number[] = [];
  const blockSize = 3;
  for (let start = 0; start < target; start += blockSize) {
    const chunk = indices.slice(start, Math.min(target, start + blockSize));
    resultOrder.push(...rng.shuffle(chunk));
  }
  return resultOrder;
}

function maskProblem(problem: MathProblem | null): MathProblem | null {
  if (!problem) return null;
  return problem.answerDen === undefined ? { ...problem, answer: null } : { ...problem, answer: null, answerDen: null };
}

/** Eigene Aufgabenvorlagen aus der Option `lern` (#1131): nur die, die Aufgaben liefern. */
function ownTemplates(options: Options): { name: string; templates: TaskItem[] } | null {
  const decoded = decodeLearnOption(options.lern, 1);
  if (!decoded || decoded.kind !== 'task') return null;
  const templates = (decoded.items as TaskItem[]).filter((t) => {
    try {
      compileTemplate(t);
      return true;
    } catch (e) {
      if (e instanceof MathError) return false;
      throw e;
    }
  });
  return templates.length ? { name: decoded.name, templates } : null;
}

/** Nächste Aufgabe: aus einer eigenen Vorlage oder wie bisher aus dem Thema. */
function makeProblem(state: Pick<DuckRallyState, 'topic' | 'difficulty' | 'templates'>, rng: Rng, id: string): MathProblem {
  if (state.templates?.length) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const template = state.templates[rng.int(state.templates.length)]!;
      const problem = problemFromTemplate(compileTemplate(template), rng, id, template.id);
      if (problem) return problem;
    }
  }
  return generateMathProblem(rng, state.topic, state.difficulty, id);
}

/** Aufgabenart einer Aufgabe für den Lernstand. */
const artOf = (problem: MathProblem): string => problem.art ?? PROBLEM_ARTS[problem.kind];

function countArt(racer: RacerState, problem: MathProblem, right: boolean): Record<string, [number, number]> {
  const art = artOf(problem);
  const [r, w] = racer.tally?.[art] ?? [0, 0];
  return { ...racer.tally, [art]: right ? [r + 1, w] : [r, w + 1] };
}

/**
 * Lernstand je Aufgabenart (#1131, `GameUi.learning`): eigene Vorlagen über ihre Karteikarte, eingebaute Aufgaben über die Vorlagen
 * `bub:mathe:art-…` (wirken, sobald das Paket „Mathe – Aufgabenarten“ in der eigenen Sammlung ist). Gut, wenn ohne Fehler.
 */
export function learningReport(view: DuckRallyState, seat: SeatId): { row: string; sure: boolean }[] {
  const racer = view.racers[seat];
  if (!racer?.tally) return [];
  return Object.entries(racer.tally).map(([art, [, wrong]]) => ({ row: view.own !== undefined ? art : `guid:bub:mathe:art-${art}`, sure: wrong === 0 }));
}

export function setup(seats: number, options: Options, seed: string): DuckRallyState {
  const topic: RallyTopic = (
    ['basic', 'addSub', 'mulDiv', 'algebra', 'percentPrime', 'fractions', 'mix'] as const
  ).find((t) => t === options.topic) ?? 'basic';
  const difficulty: RallyDifficulty = (['easy', 'medium', 'hard'] as const).find(
    (d) => d === options.difficulty,
  ) ?? 'medium';
  const target = [10, 15, 25].includes(Number(options.target)) ? Number(options.target) : 15;

  const own = ownTemplates(options);
  const problemRng = Rng.fromSeed(seed, 'duck-rally-problems');
  const source = { topic, difficulty, ...(own ? { templates: own.templates } : {}) };
  const baseProblems: MathProblem[] = Array.from({ length: target }, (_, i) => makeProblem(source, problemRng, `base-${i + 1}`));

  const racers: RacerState[] = Array.from({ length: seats }, (_, seat) => {
    const orderRng = Rng.fromSeed(seed, `duck-rally-order-${seat}`);
    const order = buildSeatOrder(target, seat, orderRng);
    const firstIdx = order[0] ?? 0;
    return {
      seat,
      distance: 0,
      solvedCount: 0,
      mistakes: 0,
      stepMistakes: 0,
      streak: 0,
      bestStreak: 0,
      lastResult: null,
      order,
      currentProblem: baseProblems[firstIdx] ?? null,
    };
  });

  return {
    seats,
    topic,
    difficulty,
    target,
    baseProblems,
    seedKey: seed,
    racers,
    finishOrder: [],
    ticks: 0,
    ...(own ? { templates: own.templates, own: own.name } : {}),
  };
}

export function currentPlayers(state: DuckRallyState): Actor[] {
  if (result(state)) return [];
  const seats: Actor[] = state.racers.filter((r) => !isFinished(state, r)).map((r) => r.seat);
  // Die Spielleitung lässt die Strömung im Takt wirken (`systemDelayMs`), auch wenn niemand antwortet.
  return [...seats, 'system'];
}

/** Wartezeit bis zum nächsten Strömungstakt; der erste kommt erst nach dem Countdown. */
export function systemDelayMs(state: DuckRallyState): number {
  return state.ticks === 0 ? COUNTDOWN_MS + DRIFT_TICK_MS : DRIFT_TICK_MS;
}

function isFinished(state: DuckRallyState, racer: RacerState): boolean {
  return racer.distance >= finishDistance(state) || racer.currentProblem === null;
}

/**
 * Erlaubte Beispielzüge für Bots und Vertragstests:
 * Liefert immer die exakte Lösung der aktuellen Aufgabe (sowie beim ersten Versuch
 * in kleinen Runden einen plausiblen Fehltipp, damit auch Fehlversuche automatisch getestet werden).
 */
export function legalMoves(state: DuckRallyState, actor: Actor): DuckRallyMove[] {
  if (result(state)) return [];
  if (actor === 'system') return [{ type: 'drift' }];
  if (actor < 0 || actor >= state.seats) return [];
  const racer = state.racers[actor];
  if (!racer || isFinished(state, racer) || !racer.currentProblem) return [];

  const exactAnswer = solveAnswer(racer.currentProblem);
  const exact = exactAnswer.value;
  const moves: DuckRallyMove[] = [{ type: 'answer', ...exactAnswer }];

  // Bei 0 Fehlern auf dieser Stufe in kleinen Runden einen Fehlversuch als zweiten Beispielzug anbieten
  if (racer.stepMistakes === 0 && state.seats <= 4) {
    if (racer.currentProblem.kind === 'prime' && racer.currentProblem.options) {
      const wrongOpt = racer.currentProblem.options.find((o) => o !== exact);
      if (wrongOpt !== undefined) moves.push({ type: 'answer', value: wrongOpt });
    } else {
      moves.push({ type: 'answer', ...exactAnswer, value: exact + 1 });
    }
  }

  return moves;
}

/** Erlaubt jede ganzzahlige Antwort eines aktiven Spielers (bei Primzahl-Aufgaben eine der 6 Optionen, einen Nenner nur bei Brüchen). */
export function isLegal(state: DuckRallyState, actor: Actor, move: DuckRallyMove): boolean {
  if (result(state) || !move) return false;
  if (actor === 'system') return move.type === 'drift';
  if (actor < 0 || actor >= state.seats) return false;
  if (move.type !== 'answer' || typeof move.value !== 'number' || !Number.isInteger(move.value)) {
    return false;
  }
  if (move.value < -99_999 || move.value > 999_999) return false;
  const racer = state.racers[actor];
  if (!racer || isFinished(state, racer) || !racer.currentProblem) return false;
  if (move.den !== undefined) {
    if (racer.currentProblem.kind !== 'fraction') return false;
    if (typeof move.den !== 'number' || !Number.isInteger(move.den) || move.den < 1 || move.den > 99_999) return false;
  }
  if (racer.currentProblem.kind === 'prime' && racer.currentProblem.options) {
    return racer.currentProblem.options.includes(move.value);
  }
  return true;
}

export function applyMove(
  state: DuckRallyState,
  actor: Actor,
  move: DuckRallyMove,
): MoveResult<DuckRallyState> {
  if (!isLegal(state, actor, move)) {
    throw new Error('Unerlaubter Zug in Enten-Rallye.');
  }
  if (actor === 'system' || move.type === 'drift') return drift(state);

  const racer = state.racers[actor]!;
  const problem = racer.currentProblem!;
  const isCorrect = isCorrectAnswer(problem, move);

  const nextRacers = state.racers.slice();
  const nextFinishOrder = state.finishOrder.slice();
  const events: GameEvent[] = [];

  if (isCorrect) {
    const nextSolved = racer.solvedCount + 1;
    const nextStreak = racer.streak + 1;
    const nextBestStreak = Math.max(racer.bestStreak, nextStreak);
    const nextDistance = Math.min(finishDistance(state), racer.distance + DISTANCE_PER_TASK);
    const finished = nextDistance >= finishDistance(state);

    let nextProblem: MathProblem | null = null;
    if (!finished) {
      const poolIdx = racer.order[nextSolved] ?? nextSolved;
      nextProblem =
        state.baseProblems[poolIdx] ?? makeProblem(state, Rng.fromSeed(state.seedKey || 'fallback', `extra-${actor}-${nextSolved}`), `extra-${actor}-${nextSolved}`);
    } else if (!nextFinishOrder.includes(actor)) {
      nextFinishOrder.push(actor);
    }

    nextRacers[actor] = {
      ...racer,
      distance: nextDistance,
      solvedCount: nextSolved,
      stepMistakes: 0,
      streak: nextStreak,
      bestStreak: nextBestStreak,
      lastResult: 'correct',
      currentProblem: nextProblem,
      tally: countArt(racer, problem, true),
    };

    events.push({
      type: 'boost',
      seat: actor,
      solvedCount: nextSolved,
      streak: nextStreak,
    });
  } else {
    const nextMistakes = racer.mistakes + 1;
    const nextStepMistakes = racer.stepMistakes + 1;
    const retryRng = Rng.fromSeed(
      state.seedKey || 'fallback',
      `retry-${actor}-${racer.solvedCount}-${nextMistakes}`,
    );
    const replacement = makeProblem(state, retryRng, `retry-${actor}-${racer.solvedCount}-${nextMistakes}`);

    nextRacers[actor] = {
      ...racer,
      mistakes: nextMistakes,
      stepMistakes: nextStepMistakes,
      streak: 0,
      lastResult: 'wrong',
      currentProblem: replacement,
      tally: countArt(racer, problem, false),
    };

    events.push({
      type: 'mistake',
      seat: actor,
      mistakes: nextMistakes,
    });
  }

  return {
    state: {
      ...state,
      racers: nextRacers,
      finishOrder: nextFinishOrder,
    },
    events,
  };
}

/** Strömungstakt: Jede Ente im Rennen schwimmt um `driftOf` weiter; wer dabei das Ziel erreicht, ist im Ziel. */
function drift(state: DuckRallyState): MoveResult<DuckRallyState> {
  const goal = finishDistance(state);
  const racers = state.racers.map((r) => (isFinished(state, r) ? r : { ...r, distance: Math.min(goal, r.distance + driftOf(r)) }));
  const arrivals = racers
    .filter((r) => r.distance >= goal && !state.finishOrder.includes(r.seat))
    .sort((a, b) => a.seat - b.seat)
    .map((r) => r.seat);
  // Im Ziel gibt es keine Aufgabe mehr.
  for (const seat of arrivals) racers[seat] = { ...racers[seat]!, currentProblem: null };
  return {
    state: { ...state, racers, finishOrder: [...state.finishOrder, ...arrivals], ticks: state.ticks + 1 },
    events: arrivals.map((seat) => ({ type: 'arrived', seat })),
  };
}

/**
 * Blendet den Vorrat kommender Aufgaben (`baseProblems`), den internen Seed-Schlüssel
 * und die vorab gespeicherte Lösungszahl `answer` aus.
 */
export function playerView(state: DuckRallyState, _seat: SeatId | 'spectator'): DuckRallyState {
  const { templates: _templates, ...rest } = state;
  return {
    ...rest,
    baseProblems: [],
    seedKey: '',
    racers: state.racers.map((r) => ({
      ...r,
      currentProblem: maskProblem(r.currentProblem),
    })),
  };
}

/** Sortiert alle Enten nach Rennstand: 1. Zieleinlauf, 2. Strecke, 3. gelöste Aufgaben, 4. wenigste Fehler, 5. beste Serie. */
export function rankRacers(state: DuckRallyState): RacerState[] {
  return [...state.racers].sort((a, b) => {
    const finA = state.finishOrder.indexOf(a.seat);
    const finB = state.finishOrder.indexOf(b.seat);
    if (finA !== -1 && finB !== -1) return finA - finB;
    if (finA !== -1) return -1;
    if (finB !== -1) return 1;
    if (b.distance !== a.distance) return b.distance - a.distance;
    if (b.solvedCount !== a.solvedCount) return b.solvedCount - a.solvedCount;
    if (a.mistakes !== b.mistakes) return a.mistakes - b.mistakes;
    if (b.bestStreak !== a.bestStreak) return b.bestStreak - a.bestStreak;
    return a.seat - b.seat;
  });
}

export function result(state: DuckRallyState): Result | null {
  if (state.finishOrder.length === 0) return null;
  return {
    kind: 'win',
    winners: [state.finishOrder[0]!],
  };
}
