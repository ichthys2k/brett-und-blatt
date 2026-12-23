/** Spielzettel (#2338): wofür es beim Binokel die Punkte gab. */
import { type ScoreRow, type ScoreSection, signed } from '@brett-und-blatt/ui';
import type { Meld } from './melds';
import type { RoundResult } from './rules';

/** `melds` nur, solange die Meldungen noch zu dieser Runde gehören (Rundenende). */
export function binokelBreakdown(round: RoundResult, seats: readonly number[], nameOf: (seat: number) => string, melds?: readonly (readonly Meld[] | undefined)[]): ScoreSection[] {
  if (round.kind === 'passedOut') return [];
  return seats.map((seat) => {
    const rows: ScoreRow[] = [];
    const counted = round.kind === 'normal' && !round.madeTrick[seat] ? ' (ohne Stich, zählt nicht)' : '';
    for (const meld of melds?.[seat] ?? []) rows.push({ label: meld.label, value: meld.points });
    rows.push({ label: `Meldung zusammen${counted}`, value: round.melds[seat] ?? 0 });
    rows.push({ label: 'Augen aus Stichen', value: round.eyes[seat] ?? 0 });
    if (seat === round.declarer) {
      if (round.kind === 'durch') rows.push({ label: round.won ? 'Durch geschafft' : 'Durch verfehlt' });
      else if (round.kind === 'fold') rows.push({ label: `Abgegangen: Gebot ${round.bid} abgezogen` });
      else rows.push({ label: round.won ? `Gebot ${round.bid} erreicht` : `Gebot ${round.bid} verfehlt: doppelt abgezogen` });
    }
    rows.push({ label: 'Punkte', value: signed(round.points[seat] ?? 0), total: true });
    return { title: nameOf(seat), rows };
  });
}
