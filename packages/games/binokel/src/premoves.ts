import type { PremoveSpec, SeatId } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { BinokelMove, BinokelState } from './rules';

/** Vormerken (#2358): eine eigene Handkarte, nur während des Stichspiels. Ob sie dann bedient, prüft das Regelwerk. */
export function premoves(view: BinokelState, seat: SeatId): PremoveSpec<BinokelMove> | null {
  if (view.phase !== 'play') return null;
  const hand = (view.hands[seat] ?? []).filter((card): card is string => card !== null && card !== 'back');
  return {
    stamp: String(view.gameNumber),
    choices: hand.map((card) => {
      const move: BinokelMove = { type: 'play', card };
      return { move, label: describeMove(view, move) };
    }),
  };
}
