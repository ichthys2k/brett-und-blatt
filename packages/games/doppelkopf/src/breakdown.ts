/** Spielzettel (#2338): wofür es beim Doppelkopf die Punkte gab. */
import { type ScoreSection, signed } from '@brett-und-blatt/ui';
import { contractText } from './describe';
import type { DokoSummary } from './rules';

export function doppelkopfBreakdown(summary: DokoSummary, nameOf: (seat: number) => string): ScoreSection[] {
  const sections: ScoreSection[] = [];
  const rows = (summary.items ?? []).map((item) => ({ label: `${item.team === 're' ? 'Re' : 'Kontra'}: ${item.label}`, value: signed(item.points) }));
  const winner = summary.noWinner ? 're' : summary.won ? 're' : 'kontra';
  rows.push({ label: `Spielwert für ${winner === 're' ? 'Re' : 'Kontra'}`, value: signed(summary.points) });
  sections.push({ title: `${contractText(summary.contract)} – Re ${summary.reEyes} : ${summary.kontraEyes} Kontra`, rows: rows.map((r, i) => (i === rows.length - 1 ? { ...r, total: true } : r)) });
  const solo = Object.values(summary.scorePerPlayer).some((v) => v !== 0 && Math.abs(v) === 3 * Math.abs(summary.points));
  sections.push({
    title: solo ? 'Je Spieler (Alleinspieler dreifach)' : 'Je Spieler',
    rows: Object.entries(summary.scorePerPlayer).map(([seat, v]) => ({ label: nameOf(Number(seat)), value: signed(v) })),
  });
  return sections;
}
