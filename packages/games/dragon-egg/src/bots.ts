import { isTower, runBotMove, runLegalMoves, towerBotMove, type RunView, type TowerView } from '@brett-und-blatt/abenteuer';
import type { BotDefinition } from '@brett-und-blatt/engine';
import type { DragonEggMove, DragonEggState, DragonEggView } from './rules';

/** Mitspielender Bot: der gierige Bot des Regelkerns; „leicht“ greift öfter daneben. */
export const dragonEggBot: BotDefinition<DragonEggState, DragonEggMove, DragonEggView> = {
  id: 'dragon-egg',
  name: 'Wanderfreund',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, level, rng }) {
    // Im Turm heißt leichter: öfter verrechnet.
    if (isTower(view)) return towerBotMove(view as TowerView, level === 'easy' ? 0.6 : level === 'medium' ? 0.8 : 0.95, rng);
    const run = view as RunView;
    const slip = level === 'easy' ? 0.4 : level === 'medium' ? 0.1 : 0;
    if (rng.chance(slip)) {
      const open = runLegalMoves(run, run.seat).filter((m) => m.type !== 'ready' && m.type !== 'snack');
      if (open.length > 0) return rng.pick(open);
    }
    return runBotMove(run);
  },
  // Damit man beim Mitspielen sieht, was geschieht.
  delayMs: () => 900,
};
