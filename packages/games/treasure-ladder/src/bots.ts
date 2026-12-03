import type { BotDefinition, BotLevel } from '@brett-und-blatt/engine';
import { ladderQuestionById } from './questions';
import { LIFELINE_ORDER, fallbackPrize, prizeBefore, solutionOf, type LadderMove, type LadderState } from './rules';

/** Wie oft die Schatzsucherin die Antwort je Klasse (1–5) sicher weiß. */
const KNOWS: Record<BotLevel, readonly number[]> = {
  easy: [0.9, 0.75, 0.55, 0.35, 0.2],
  medium: [0.95, 0.85, 0.7, 0.5, 0.35],
  hard: [0.98, 0.93, 0.82, 0.65, 0.5],
};

/** Wie vorsichtig sie aussteigt, wenn sie unsicher ist und keine Joker mehr hat. */
const CAUTION: Record<BotLevel, number> = { easy: 0.3, medium: 0.5, hard: 0.7 };

/**
 * Die Schatzsucherin spielt die Leiter allein (für Vorführung, Prüfstand und „Zuschauen“).
 * Sie kennt den Katalog wie der Bibelkenner, weiß die Antwort aber nur mit einer Wahrscheinlichkeit
 * je Klasse; sonst nimmt sie Joker, folgt deren Rat oder steigt aus.
 */
export const ladderBot: BotDefinition<LadderState, LadderMove> = {
  id: 'schatzsucherin',
  name: 'Schatzsucherin',
  levels: ['easy', 'medium', 'hard'],
  chooseMove(ctx) {
    const { view, rng } = ctx;
    if (view.phase === 'reveal') return { type: 'next' };
    const moves = ctx.module.legalMoves(view, ctx.seat);
    const visible = [0, 1, 2, 3].filter((index) => !view.removed.includes(index));
    const answer = (option: number): LadderMove => ({ type: 'answer', option });
    // Antwort tippen (#1129): Sie kennt nur Katalogfragen; sonst tippt sie ins Blaue.
    if (view.typed) {
      const raw = ladderQuestionById(view.question.id);
      return { type: 'typed', text: raw && rng.chance(KNOWS[ctx.level][view.question.level - 1]!) ? raw.options[0] : '?' };
    }

    if (view.advice && view.advice.confidence >= 60 && visible.includes(view.advice.option)) return answer(view.advice.option);
    if (view.audience) {
      const top = visible.reduce((best, index) => (view.audience![index]! > view.audience![best]! ? index : best), visible[0]!);
      if (view.audience[top]! >= 50) return answer(top);
    }
    // Eigener Stoff (#793): die Lösung steht nicht im Katalog, dann rät sie wie ein Mensch ohne Wissen.
    const known = solutionOf(view.question).correct;
    if (known >= 0 && visible.includes(known) && rng.chance(KNOWS[ctx.level][view.question.level - 1]!)) return answer(known);

    const lifeline = LIFELINE_ORDER.find((entry) => moves.some((move) => move.type === 'lifeline' && move.lifeline === entry));
    if (lifeline) return { type: 'lifeline', lifeline };

    const atStake = prizeBefore(view.stage) - fallbackPrize(view.variant, view.stage);
    if (atStake > 0 && rng.chance(CAUTION[ctx.level])) return { type: 'quit' };
    return answer(rng.pick(visible));
  },
  delayMs(ctx) {
    return ctx.view.phase === 'reveal' ? 1800 : 900 + ctx.rng.int(900);
  },
};
