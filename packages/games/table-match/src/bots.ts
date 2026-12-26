import type { BotDefinition } from '@brett-und-blatt/engine';
import type { TableMatchMove, TableMatchState } from './rules';

/**
 * Ein Computer spielt an keinem echten Tisch. Sitzt er doch auf einem Platz (etwa weil jemand den Raum verlassen hat),
 * bestätigt er nie ein Ergebnis: Er verschenkt nach langer Wartezeit seinen Sieg.
 */
export const tableMatchBot: BotDefinition<TableMatchState, TableMatchMove> = {
  id: 'table-match',
  name: 'Platzhalter',
  levels: ['easy'],
  chooseMove: ({ module, view, seat }) => {
    const moves = module.legalMoves(view, seat);
    return moves.find((move) => move.type === 'give')!;
  },
  delayMs: () => 10 * 60_000,
};
