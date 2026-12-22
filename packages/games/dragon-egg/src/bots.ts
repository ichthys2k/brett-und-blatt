import { runBotMove, runLegalMoves } from '@brett-und-blatt/abenteuer';
import type { BotDefinition } from '@brett-und-blatt/engine';
import type { DragonEggMove, DragonEggState, DragonEggView } from './rules';

/** Mitspielender Bot: der gierige Bot des Regelkerns; „leicht“ greift öfter daneben. */
export const dragonEggBot: BotDefinition<DragonEggState, DragonEggMove, DragonEggView> = {
  id: 'dragon-egg',
  name: 'Wanderfreund',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, level, rng }) {
    const slip = level === 'easy' ? 0.4 : level === 'medium' ? 0.1 : 0;
    if (rng.chance(slip)) {
      const open = runLegalMoves(view, view.seat).filter((m) => m.type !== 'ready' && m.type !== 'snack');
      if (open.length > 0) return rng.pick(open);
    }
    return runBotMove(view);
  },
  // Damit man beim Mitspielen sieht, was geschieht.
  delayMs: () => 900,
};
