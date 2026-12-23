import type { PremoveSpec, SeatId } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import { groupsOf, type PresidentMove, type PresidentView } from './rules';

/** Vormerken (#2358): je Rang eine Legung aus 1 bis n eigenen Karten – dieselben Karten, die `legalMoves` nennt. */
export function premoves(view: PresidentView, seat: SeatId): PremoveSpec<PresidentMove> | null {
  if (view.phase !== 'play') return null;
  const moves = groupsOf(view, view.hands[seat] ?? []).flatMap((group) => group.cards.map((_, i): PresidentMove => ({ type: 'play', cards: group.cards.slice(0, i + 1) })));
  return { stamp: String(view.round), choices: moves.map((move) => ({ move, label: describeMove(view, move) })) };
}
