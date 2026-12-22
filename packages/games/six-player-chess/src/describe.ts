/** Zugtexte (#335): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser. */
import { cellName, isPromotionCell } from './board';
import { COLOR_NAMES, PIECE_NAMES, type SixChessMove, type SixChessState } from './rules';

/** Etwa „Springer f3–g5“ oder „Bauer h4 schlägt Blau Dame i5 und wird Dame“. */
export function describeMove(view: SixChessState, move: SixChessMove): string {
  if (move.t === 'resign') return 'Aufgeben';
  const piece = view.board[move.f];
  const victim = view.board[move.to];
  const name = PIECE_NAMES[piece?.t ?? 'P'];
  let text = victim
    ? `${name} ${cellName(move.f)} schlägt ${COLOR_NAMES[victim.s]} ${PIECE_NAMES[victim.t]} ${cellName(move.to)}`
    : `${name} ${cellName(move.f)}–${cellName(move.to)}`;
  if (piece?.t === 'P' && isPromotionCell(piece.s, move.to)) text += ' und wird Dame';
  return text;
}
