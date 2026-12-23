/** Spielzettel (#2338): woraus bei Zehn Stufen die Strafpunkte einer Hand bestehen. */
import type { ScoreSection } from '@brett-und-blatt/ui';
import type { HandSummary } from './rules';

const KINDS = [
  { label: 'Karten 1–9', each: 5 },
  { label: 'Karten 10–12', each: 10 },
  { label: 'Aussetzen', each: 15 },
  { label: 'Joker', each: 25 },
] as const;

export function tenStagesBreakdown(hand: HandSummary, nameOf: (seat: number) => string): ScoreSection[] {
  if (!hand.rest) return [];
  return hand.points.map((points, seat) => ({
    title: nameOf(seat),
    rows: [
      ...KINDS.flatMap((kind, i) => {
        const count = hand.rest![seat]?.[i] ?? 0;
        return count ? [{ label: `${count} × ${kind.label} (je ${kind.each})`, value: count * kind.each }] : [];
      }),
      { label: 'Strafpunkte', value: points, total: true },
    ],
  }));
}
