/** „Woran es lag“: die Zahlen des Berichts in wenigen Sätzen. Rechnet nichts nach, sondern liest nur vor. */
import { BONDS, FIGURES, type Measure } from '../data';
import { TICKS_PER_SECOND } from '../sim';
import type { FightView } from '../view';

const n = (value: number): string => value.toLocaleString('de-DE');
const seconds = (ticks: number): string => (ticks / TICKS_PER_SECOND).toLocaleString('de-DE', { maximumFractionDigits: 1 });

const MEASURE: Readonly<Record<Measure, (value: number) => string>> = {
  wet: (v) => `${n(v)} Nässe zusätzlich`,
  shielded: (v) => `${n(v)} Nässe abgehalten`,
  dried: (v) => `${n(v)} getrocknet`,
  slowed: (v) => `${n(v)} Treffer gebremst`,
  abilities: (v) => (v === 1 ? '1 Fähigkeit früher bereit' : `${n(v)}-mal früher bereit`),
  gold: (v) => (v === 1 ? '1 Mutschel extra' : `${n(v)} Mutscheln extra`),
};

export function reasons(fight: FightView): string[] {
  const { report, rival } = fight;
  const lines: string[] = [];
  const more = report.wet - rival.wet;
  lines.push(`Nässe verteilt: du ${n(report.wet)}, gegenüber ${n(rival.wet)}${more > 0 ? ' – du hast mehr ausgeteilt.' : more < 0 ? ' – die anderen haben mehr ausgeteilt.' : '.'}`);
  const best = [...report.figures].sort((a, b) => b.wet - a.wet)[0];
  if (best && best.wet > 0) lines.push(`Am fleißigsten: ${FIGURES[best.figure].name} mit ${n(best.wet)} Nässe.`);
  const first = report.figures.filter((f) => f.outAt !== null).sort((a, b) => a.outAt! - b.outAt!)[0];
  if (first) lines.push(`Zuerst nass war ${FIGURES[first.figure].name} – nach ${seconds(first.outAt!)} Sekunden.`);
  else if (report.figures.length > 0) lines.push('Alle deine Figuren sind trocken geblieben.');
  if (report.shielded + rival.shielded > 0) lines.push(`Abgehalten: du ${n(report.shielded)}, gegenüber ${n(rival.shielded)}.`);
  if (report.dried + rival.dried > 0) lines.push(`Getrocknet: du ${n(report.dried)}, gegenüber ${n(rival.dried)}.`);
  lines.push(`Trocken geblieben: ${report.dryLeft} eigene, ${rival.dryLeft} gegenüber.`);
  return lines;
}

export const bondLines = (fight: FightView): string[] =>
  fight.report.bonds.map((b) => `${BONDS[b.bond].name} (Stufe ${b.step}): ${MEASURE[b.measure](b.value)}.`);
