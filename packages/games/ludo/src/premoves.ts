import type { PremoveSpec, SeatId } from '@brett-und-blatt/engine';
import { result, type LudoMove, type LudoState } from './rules';

/**
 * Vormerken (#2358): welche eigene Figur ziehen soll, sobald gewürfelt ist. Die Figuren im Haus sind gleichwertig,
 * `legalMoves` nennt davon nur die erste.
 */
export function premoves(view: LudoState, seat: SeatId): PremoveSpec<LudoMove> | null {
  if (result(view) !== null) return null;
  const pieces = view.pieces[seat] ?? [];
  const firstHome = pieces.findIndex((piece) => piece.area === 'home');
  return {
    stamp: '',
    choices: pieces.flatMap((piece, pieceIndex) => {
      if (piece.area === 'home' && pieceIndex !== firstHome) return [];
      const label =
        piece.area === 'home'
          ? 'Eine Figur aus dem Haus setzen'
          : `Figur ${pieceIndex + 1} ${piece.area === 'goal' ? `im Zielfeld ${piece.index + 1}` : `auf Feld ${piece.index + 1}`} ziehen`;
      return [{ move: { type: 'move', pieceIndex } satisfies LudoMove, label }];
    }),
  };
}
