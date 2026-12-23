import type { PremoveSpec, SeatId } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import { activeEnds, learnText, mexicanOpenTargets, stonesOf, type DominoEnd, type DominoMove, type DominoState, type StoneId } from './rules';

/** Vormerken (#2358): ein eigener Stein an ein Ende, das es gerade gibt. Ob er dann passt, prüft das Regelwerk. */
export function premoves(view: DominoState, seat: SeatId): PremoveSpec<DominoMove> | null {
  if (view.over) return null;
  const hand = (view.hands[seat] ?? []).filter((stone): stone is StoneId => stone !== null);
  const open = activeEnds(view);
  const ends: DominoEnd[] =
    view.variant === 'mexican'
      ? mexicanOpenTargets(
          { seats: view.seats, engineValue: view.engineValue ?? 0, playerTrains: view.playerTrains ?? [], mexicanTrain: view.mexicanTrain ?? [], trainOpen: view.trainOpen ?? [] },
          seat,
        ).map((target) => target.end)
      : open
        ? (['left', 'right', 'up', 'down'] as const).filter((end) => open[end] !== undefined)
        : ['right'];
  return {
    stamp: String(view.round),
    choices: hand.flatMap((stone) => {
      const [a, b] = stonesOf(view)[stone]!;
      const group = view.learn ? `${learnText(view.learn, a)} | ${learnText(view.learn, b)}` : `[${a}|${b}]`;
      return ends.map((end) => {
        const move: DominoMove = { type: 'play', stone, end };
        const label = describeMove(view, move);
        return { move, label, group, target: label.slice(group.length + 1) };
      });
    }),
  };
}
