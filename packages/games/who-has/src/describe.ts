/** Zugtexte (#335, #358): nur aus der eigenen Sicht, nichts Verdecktes. */
import type { WhoHasMove, WhoHasView } from './rules';

export function describeMove(view: WhoHasView, move: WhoHasMove): string {
  if (move.type === 'tick') return 'Takt';
  if (move.type === 'botClaim') return 'Bot meldet sich';
  const card = view.hand.find((c) => c.id === move.card);
  return card ? `Karte „${card.answer}“ antippen` : `Karte ${move.card + 1} antippen`;
}
