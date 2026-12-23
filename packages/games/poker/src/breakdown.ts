/** Spielzettel (#2338): wer beim Poker welchen Topf womit bekommen hat. */
import type { ScoreSection } from '@brett-und-blatt/ui';
import type { PokerView } from './rules';

export function pokerBreakdown(hand: NonNullable<PokerView['lastHand']>, nameOf: (seat: number) => string, chips = ''): ScoreSection[] {
  const handName = (seat: number) => hand.shownHands.find((h) => h.seat === seat)?.handName;
  const sections: ScoreSection[] = hand.pots.map((pot) => {
    const share = Math.floor(pot.amount / pot.winners.length);
    const rest = pot.amount % pot.winners.length;
    return {
      title: `${pot.potIndex === 0 ? 'Pot' : `Side-Pot ${pot.potIndex}`}: ${pot.amount} ${chips}`.trim(),
      // Die Rest-Chips gehen in der Reihenfolge der Gewinnerliste weg (`settlePots`).
      rows: pot.winners.map((seat, i) => ({
        label: `${nameOf(seat)}: ${handName(seat) ?? (hand.showdown ? 'bestes Blatt' : 'alle anderen gepasst')}`,
        value: `+${share + (i < rest ? 1 : 0)}`,
      })),
    };
  });
  const losers = hand.shownHands.filter((h) => !hand.pots.some((p) => p.winners.includes(h.seat)));
  if (losers.length) sections.push({ title: 'Ohne Gewinn', rows: losers.map((h) => ({ label: `${nameOf(h.seat)}: ${h.handName}` })) });
  return sections;
}
