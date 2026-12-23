/** Spielzettel (#2338): wofür es beim Skat die Punkte gab. Nur aus der Zusammenfassung des beendeten Spiels. */
import { cardName } from '@brett-und-blatt/engine';
import { type ScoreSection, signed } from '@brett-und-blatt/ui';
import { declarationText } from './describe';
import { type GameSummary, SKAT_BASE_VALUES } from './rules';

export function skatBreakdown(summary: GameSummary, playerCount: number, nameOf: (seat: number) => string): ScoreSection[] {
  const d = summary.declaration;
  const value: ScoreSection = { title: d ? declarationText(d) : 'Spielwert', rows: [] };
  if (d && d.gameType !== 'null' && summary.spitzen) {
    const factors: [string, number][] = [
      [`${summary.spitzen.mit ? 'Mit' : 'Ohne'} ${summary.spitzen.count}`, summary.spitzen.count],
      ['Spiel', 1],
    ];
    if (d.hand) factors.push(['Hand', 1]);
    if (d.schneider || summary.schneiderMade) factors.push(['Schneider', 1]);
    if (d.schneider) factors.push(['Schneider angesagt', 1]);
    if (d.schwarz || summary.schwarzMade) factors.push(['Schwarz', 1]);
    if (d.schwarz) factors.push(['Schwarz angesagt', 1]);
    if (d.ouvert) factors.push(['Ouvert', 1]);
    const base = SKAT_BASE_VALUES[d.gameType];
    const total = factors.reduce((sum, [, n]) => sum + n, 0);
    value.rows.push({ label: 'Grundwert', value: base }, ...factors.map(([label, n]) => ({ label, value: n })));
    value.rows.push({ label: `Spielwert (${base} × ${total})`, value: summary.gameValue, total: true });
  } else value.rows.push({ label: 'Spielwert', value: summary.gameValue, total: true });
  value.rows.push({ label: 'Reizwert', value: summary.highestBid });
  value.rows.push({ label: 'Augen Alleinspieler : Gegner', value: `${summary.declarerEyes} : ${120 - summary.declarerEyes}` });

  const points: ScoreSection = { title: 'Punkte', rows: [] };
  const declarer = nameOf(summary.declarerSeat);
  if (summary.won) points.rows.push({ label: `${declarer}: Spiel gewonnen`, value: signed(summary.gameValue) }, { label: `${declarer}: Gewinnbonus`, value: '+50' });
  else {
    // Verloren zählt doppelt (bei Überreizen der nächste volle Grundwert ab dem Reizwert), dazu 50 Abzug.
    const lost = (-summary.declarerScoreDiff - 50) / 2;
    points.rows.push({ label: `${declarer}: ${summary.overbid ? 'überreizt' : 'verloren'}, 2 × ${lost}`, value: signed(-2 * lost) }, { label: `${declarer}: Abzug`, value: '−50' });
    points.rows.push({ label: playerCount === 4 ? 'Jeder Gegenspieler (Vierertisch)' : 'Jeder Gegenspieler', value: signed(summary.opponentScoreDiff) });
  }

  const sections = [value, points];
  if (summary.dealtSkat) {
    const names = (cards: readonly string[]) => cards.map((c) => cardName(c as Parameters<typeof cardName>[0])).join(', ');
    const rows = [{ label: 'Im Skat lagen', value: names(summary.dealtSkat) }];
    if (summary.pressed?.length) rows.push({ label: 'Gedrückt', value: names(summary.pressed) });
    sections.push({ title: 'Skat', rows });
  }
  return sections;
}
