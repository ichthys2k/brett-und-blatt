import type { BotDefinition } from '@brett-und-blatt/engine';
import { LEADER, type PrizeMove, type PrizeState } from './rules';

/** Spielt als Leitung die Tafel ab (zum Zuschauen und bei Zeitablauf): Feld öffnen, aufdecken, Punkte vergeben. */
export const prizeBot: BotDefinition<PrizeState, PrizeMove> = {
  id: 'grosser-preis-bot',
  name: 'Quizmeister',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, seat, rng }) {
    if (seat !== LEADER) throw new Error('Nur die Leitung zieht.');
    switch (view.phase) {
      case 'question':
        return { type: 'reveal' };
      case 'joker':
        return { type: 'award', teams: [view.turn] };
      case 'solution':
        return { type: 'award', teams: rng.chance(0.6) ? [view.turn] : [] };
      default: {
        const open = view.categories.flatMap((category, column) => category.cells.flatMap((cell, row) => (cell.done ? [] : [{ type: 'pick' as const, column, row }])));
        return open.length > 0 ? rng.pick(open) : { type: 'finish' };
      }
    }
  },
  delayMs: ({ move }) => (move.type === 'reveal' ? 2500 : 1500),
};
