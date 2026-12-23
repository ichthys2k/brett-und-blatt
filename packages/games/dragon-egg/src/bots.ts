import { isTower, runBotMove, runLegalMoves, towerBotMove, type TowerView } from '@brett-und-blatt/abenteuer';
import type { BotDefinition } from '@brett-und-blatt/engine';
import type { DragonEggMove, DragonEggRunView, DragonEggState, DragonEggView } from './rules';

/** Mitspielender Bot: der gierige Bot des Regelkerns; „leicht“ greift öfter daneben. */
export const dragonEggBot: BotDefinition<DragonEggState, DragonEggMove, DragonEggView> = {
  id: 'dragon-egg',
  name: 'Wanderfreund',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, level, rng }) {
    // Im Turm heißt leichter: öfter verrechnet.
    if (isTower(view)) return towerBotMove(view as TowerView, level === 'easy' ? 0.6 : level === 'medium' ? 0.8 : 0.95, rng);
    const { charge, ...run } = view as DragonEggRunView;
    // Erst laden, dann spielen; „leicht“ traut sich nur an leichte Aufgaben.
    const me = run.phase.kind === 'encounter' ? run.phase.encounter.players[run.seat] : undefined;
    const own = charge?.seats[run.seat];
    if (charge && own && me && !me.ready && !me.out) {
      if (own.current) return { type: 'chargeBot', skill: level };
      if (own.left > 0) return { type: 'charge', level: level !== 'easy' && charge.levels.includes('knifflig') ? 'knifflig' : charge.levels[0]! };
    }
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
