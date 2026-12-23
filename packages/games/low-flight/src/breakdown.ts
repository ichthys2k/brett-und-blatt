/** Spielzettel (#2338): woraus beim Tiefflug die Punkte einer Runde bestehen. */
import type { ScoreSection } from '@brett-und-blatt/ui';
import type { LowFlightView, RoundSummary } from './rules';

const num = (value: number) => (value < 0 ? `(−${-value})` : String(value));

export function lowFlightBreakdown(round: RoundSummary, players: LowFlightView['players'], nameOf: (seat: number) => string): ScoreSection[] {
  return [
    {
      title: 'Liegende Karten',
      rows: players.map((player, seat) => {
        const values = player.grid.flatMap((card) => (card && card.value !== null ? [card.value] : []));
        const sum = values.reduce((a, b) => a + b, 0);
        const doubled = round.doubled && seat === round.ender ? ', verdoppelt' : '';
        return { label: `${nameOf(seat)}: ${values.length ? values.map(num).join(' + ') : 'alles abgeräumt'}${values.length > 1 ? ` = ${sum}` : ''}${doubled}`, value: round.points[seat] ?? 0 };
      }),
    },
  ];
}
