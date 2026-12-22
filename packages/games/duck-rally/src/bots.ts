import { answerTimeFactor, type BotDefinition, type BotLevel } from '@brett-und-blatt/engine';
import { COUNTDOWN_MS, solveAnswer, type DuckRallyMove, type DuckRallyState } from './rules';

/** Bedenkzeit pro Aufgabe in Millisekunden: [Basis, Zufallsspanne]. */
const THINK_MS: Record<BotLevel, [number, number]> = {
  easy: [4_400, 2_800],
  medium: [2_600, 1_900],
  hard: [1_400, 1_100],
};

/** Wahrscheinlichkeit eines Tipp-/Rechenfehlers beim ersten Versuch einer Stufe. */
const MISTAKE_CHANCE: Record<BotLevel, number> = {
  easy: 0.15,
  medium: 0.05,
  hard: 0,
};

export const duckRallyBot: BotDefinition<DuckRallyState, DuckRallyMove> = {
  id: 'renn-ente',
  name: 'Renn-Ente',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, seat, level, rng }) {
    const racer = view.racers[seat];
    const problem = racer?.currentProblem;
    if (!racer || !problem) {
      return { type: 'answer', value: 0 };
    }

    // Fragen aus eigenem Stoff (#1139): Die Lösung steht nicht in der Sicht; die Regeln würfeln je Stufe, ob die Ente sie weiß
    // (`QUIZ_BOT_KNOWS`), sonst rät sie. Ein Fehlversuch bringt eine andere Frage.
    if (problem.kind === 'quiz') return { type: 'quizBot', level };

    const exactAnswer = solveAnswer(problem);
    const exact = exactAnswer.value;

    // Auf leicht und mittel passiert gelegentlich ein Rechenfehler (höchstens einmal je Stufe)
    if (racer.stepMistakes === 0 && rng.chance(MISTAKE_CHANCE[level])) {
      if (problem.kind === 'prime' && problem.options) {
        const wrongOptions = problem.options.filter((opt) => opt !== exact);
        if (wrongOptions.length > 0) {
          return { type: 'answer', value: rng.pick(wrongOptions) };
        }
      } else {
        const offset = rng.pick([-2, -1, 1, 2, 10] as const);
        return { type: 'answer', ...exactAnswer, value: Math.max(0, exact + offset) };
      }
    }

    return { type: 'answer', ...exactAnswer };
  },
  delayMs({ view, seat, level, rng }) {
    const racer = view.racers[seat];
    const problem = racer?.currentProblem;
    const [base, spread] = THINK_MS[level];
    // Gleichungen, Prozent- und Bruchaufgaben dauern auch für Menschen einen Moment länger
    const extra = problem?.kind === 'fraction' ? 1_200 : problem?.kind === 'algebra' || problem?.kind === 'percent' ? 600 : 0;
    // Zu Beginn zählt die Oberfläche „3, 2, 1, los!“ herunter – so lange wartet auch der Bot.
    const fresh = view.ticks === 0 && view.racers.every((r) => r.solvedCount === 0 && r.mistakes === 0);
    return (base + Math.floor(rng.next() * spread) + extra) * answerTimeFactor(problem?.tool, !!view.typed && problem?.kind === 'quiz') + (fresh ? COUNTDOWN_MS : 0);
  },
};
