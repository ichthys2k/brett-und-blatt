import type { BotDefinition } from '@brett-und-blatt/engine';
import { LEADER, type PrizeMove, type PrizeState } from './rules';

/** Spielt als Leitung die Tafel ab (zum Zuschauen und bei Zeitablauf): Feld öffnen, aufdecken, Punkte vergeben. */
export const prizeBot: BotDefinition<PrizeState, PrizeMove> = {
  id: 'grosser-preis-bot',
  name: 'Quizmeister',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, seat, rng }) {
    // Mitspieler-Plätze (nur am gemeinsamen Gerät): Der Computer drückt den Buzzer oder antwortet nicht.
    if (seat !== LEADER) return view.phase === 'buzz' ? { type: 'buzz' } : { type: 'skip' };
    switch (view.phase) {
      case 'question':
      case 'collect':
        return { type: 'reveal' };
      case 'buzz':
        return view.ask!.queue.length > 0 ? { type: 'judge', ok: rng.chance(0.6) } : { type: 'reveal' };
      case 'joker':
        return { type: 'award', teams: [view.turn] };
      case 'solution':
        return view.ask ? { type: 'apply' } : { type: 'award', teams: rng.chance(0.6) ? [view.turn] : [] };
      default: {
        const open = view.categories.flatMap((category, column) => category.cells.flatMap((cell, row) => (cell.done ? [] : [{ type: 'pick' as const, column, row }])));
        return open.length > 0 ? rng.pick(open) : { type: 'finish' };
      }
    }
  },
  delayMs: ({ view, move }) => (move.type === 'reveal' ? (view.phase === 'question' ? 2500 : 8000) : move.type === 'buzz' ? 8000 : 1500),
};
