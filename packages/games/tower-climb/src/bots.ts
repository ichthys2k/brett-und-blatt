import { answerTimeFactor, type BotDefinition, type BotLevel } from '@brett-und-blatt/engine';
import { COUNTDOWN_MS, type Stage, type TowerMove, type TowerState } from './rules';

/** Bedenkzeit je Frage in Millisekunden: [Basis, Zufallsspanne]; die Stufenwahl geht schneller. */
const THINK_MS: Record<BotLevel, [number, number]> = {
  easy: [5_000, 3_000],
  medium: [3_500, 2_000],
  hard: [2_200, 1_300],
};

/** Welche Stufen ein Bot wählt (Gewichte für Stufe 1, 2, 3). */
const STAGE_WEIGHTS: Record<BotLevel, [number, number, number]> = {
  easy: [6, 3, 1],
  medium: [2, 5, 3],
  hard: [1, 3, 6],
};

/**
 * Turmbauerin: wählt die Stufe nach Mut (Stufe), die Antwort kennt sie nicht – die Regeln würfeln über `quizBot`,
 * ob sie die Frage weiß. Als Spielleitung, die nur leitet, greift sie nicht ins Wasser ein.
 */
export const towerBot: BotDefinition<TowerState, TowerMove> = {
  id: 'turmbauerin',
  name: 'Turmbauerin',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, seat, level, rng, module }) {
    const c = view.climbers[seat];
    if (c?.plays && c.phase === 'answer' && c.question) return { type: 'quizBot', level };
    if (c?.plays && c.phase === 'pick') {
      // Kurz vor dem Wasser oder nach einem Sturz lieber vorsichtig.
      const [w1, w2, w3] = STAGE_WEIGHTS[level];
      const roll = rng.next() * (w1 + w2 + w3);
      const stage: Stage = roll < w1 ? 1 : roll < w1 + w2 ? 2 : 3;
      return { type: 'pick', stage };
    }
    // Nur leitend: der erste erlaubte Zug (die Spielleitung als Bot kommt praktisch nicht vor).
    return module.legalMoves(view, seat)[0] ?? { type: 'pick', stage: 1 };
  },
  delayMs({ view, seat, level, rng, move }) {
    const fresh = view.ticks === 0 && view.climbers.every((c) => c.asked === 0);
    const [base, spread] = THINK_MS[level];
    const factor = answerTimeFactor(view.climbers[seat]?.question?.tool, !!view.typed);
    const think = move.type === 'pick' ? 600 + Math.floor(rng.next() * 900) : (base + Math.floor(rng.next() * spread)) * factor;
    return think + (fresh ? COUNTDOWN_MS : 0) + (view.climbers[seat]?.question?.stage === 3 ? 800 : 0);
  },
};
