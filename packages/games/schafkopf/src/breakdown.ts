/** Spielzettel (#2338): wofür es beim Schafkopf die Punkte gab. */
import { type ScoreRow, type ScoreSection, signed } from '@brett-und-blatt/ui';
import { contractText } from './describe';
import type { SchafkopfSummary } from './rules';

export function schafkopfBreakdown(summary: SchafkopfSummary, nameOf: (seat: number) => string, eyes?: Record<number, number>): ScoreSection[] {
  const sections: ScoreSection[] = [];
  const perSeat: ScoreSection = { title: 'Je Spieler', rows: [0, 1, 2, 3].map((s) => ({ label: nameOf(s), value: signed(summary.scorePerPlayer[s] ?? 0) })) };
  const value: ScoreSection = { title: contractText(summary.contract), rows: [] };
  if (summary.contract.gameType === 'ramsch') {
    if (eyes) value.rows = [0, 1, 2, 3].map((s) => ({ label: `Augen ${nameOf(s)}`, value: eyes[s] ?? 0 }));
    value.rows.push({ label: 'Die meisten Augen zahlen die 30 Punkte (Durchmarsch gewinnt)' });
  } else if (summary.gamePoints !== undefined) {
    const tout = summary.contract.tout === true;
    const base = summary.contract.gameType === 'sauspiel' ? 10 : 50;
    const laufende = summary.laufende ?? 0;
    const bonus = 10 * (laufende + Number(summary.schneider === true) + Number(summary.schwarz === true));
    const stossen = summary.gamePoints / ((base + bonus) * (tout ? 2 : 1));
    const rows: ScoreRow[] = [{ label: summary.contract.gameType === 'sauspiel' ? 'Grundtarif Rufspiel' : 'Grundtarif Solo', value: base }];
    if (laufende) rows.push({ label: `${laufende} Laufende`, value: 10 * laufende });
    if (summary.schneider) rows.push({ label: 'Schneider', value: 10 });
    if (summary.schwarz) rows.push({ label: 'Schwarz', value: 10 });
    if (tout) rows.push({ label: 'Tout', value: '× 2' });
    if (stossen !== 1) rows.push({ label: 'Gestoßen', value: `× ${stossen}` });
    rows.push({ label: 'Wert je Gegenspieler', value: summary.gamePoints, total: true });
    value.rows = rows;
    value.rows.push({ label: 'Augen Spieler : Gegner', value: `${summary.declarerEyes} : ${summary.opponentEyes}` });
    if (summary.contract.gameType !== 'sauspiel') value.rows.push({ label: 'Solo: Der Alleinspieler zählt dreifach' });
  }
  sections.push(value, perSeat);
  return sections;
}
