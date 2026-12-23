import type { PremoveSpec, SeatId } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { SchafkopfMove, SchafkopfState } from './rules';

/** Vormerken (#2358): eine eigene Handkarte, nur während des Stichspiels. Ob sie dann bedient, prüft das Regelwerk. */
export function premoves(view: SchafkopfState, seat: SeatId): PremoveSpec<SchafkopfMove> | null {
  if (view.phase !== 'play') return null;
  const hand = (view.hands[seat] ?? []).filter((card): card is string => card !== null && card !== 'back');
  return {
    stamp: String(view.gameNumber),
    choices: hand.map((card) => {
      const move: SchafkopfMove = { type: 'play', card };
      return { move, label: describeMove(view, move) };
    }),
  };
}
