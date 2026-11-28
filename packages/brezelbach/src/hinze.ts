/*
 * Das Stempelbuch und Hinze der Kater (#939, Vorbild: Milch und Kätzchen in Cookie Clicker): Jeder Stempel, den der Pass
 * sammelt – bei den Spielen, bei den Pokalen und in Brezelbach –, ist ein Strich im Stempelbuch der Backstube. Hinze, der
 * Kater aus der Tierwelt von Reineke Fuchs, zieht mit seinen Kätzchen ein und macht aus jedem Strich ein wenig Ertrag.
 * Die Zahl der Striche kommt von der Seite (der Stand kennt den Pass nicht) und wächst nur.
 *
 * Hier nur Zahlen und Rechnungen ohne Stand; die Buchung steht in `state.ts`.
 */

/** Höchstens so viele Striche zählen für den Ertrag (danach wächst nur das Buch weiter). */
export const STAMPBOOK_MAX = 300;
/** Ab so vielen Strichen zieht Hinze ein. */
export const HINZE_ARRIVES = 10;

export interface HinzeStep {
  id: string;
  name: string;
  text: string;
  /** Freigeschaltet ab so vielen Strichen im Stempelbuch. */
  threshold: number;
  /** Preis in Brezeln. */
  cost: number;
  /** So viel Prozent Ertrag je Strich, sobald diese Verbesserung gekauft ist (der höchste gekaufte Wert gilt). */
  percentPerStroke: number;
}

export const HINZE_STEPS: readonly HinzeStep[] = [
  { id: 'hinze-1', name: 'Hinze zieht ein', text: 'Der Kater legt sich in die Backstube: jeder Strich im Stempelbuch +0,05 % Ertrag.', threshold: 10, cost: 2e4, percentPerStroke: 0.05 },
  { id: 'hinze-2', name: 'Mäusejagd im Mehllager', text: 'Keine Maus mehr im Mehl: jeder Strich +0,1 %.', threshold: 25, cost: 5e5, percentPerStroke: 0.1 },
  { id: 'hinze-3', name: 'Kätzchen am Ofen', text: 'Vier Kätzchen halten die Backstube warm: jeder Strich +0,15 %.', threshold: 50, cost: 1e7, percentPerStroke: 0.15 },
  { id: 'hinze-4', name: 'Hinzes Lehrlinge', text: 'Die Kätzchen lernen das Handwerk: jeder Strich +0,25 %.', threshold: 100, cost: 2e8, percentPerStroke: 0.25 },
  { id: 'hinze-5', name: 'Katzenklappe zur Mühle', text: 'Das Mehl kommt auf kurzem Weg: jeder Strich +0,35 %.', threshold: 200, cost: 5e9, percentPerStroke: 0.35 },
  { id: 'hinze-6', name: 'Hofkater des Königs', text: 'König Nobel ernennt Hinze zum Hofkater: jeder Strich +0,5 %.', threshold: 350, cost: 1e11, percentPerStroke: 0.5 },
];

const BY_ID = new Map(HINZE_STEPS.map((s) => [s.id, s]));
export const hinzeStepById = (id: string): HinzeStep | undefined => BY_ID.get(id);

/** Prozent Ertrag je Strich bei diesen gekauften Verbesserungen (der höchste Wert gilt); 0 ohne. */
export function percentPerStroke(boughtIds: readonly string[]): number {
  return boughtIds.reduce((max, id) => Math.max(max, BY_ID.get(id)?.percentPerStroke ?? 0), 0);
}

/** Ertragsfaktor aus Strichen und gekauften Verbesserungen. */
export const stampBookFactor = (strokes: number, boughtIds: readonly string[]): number =>
  1 + (Math.min(Math.max(0, strokes), STAMPBOOK_MAX) * percentPerStroke(boughtIds)) / 100;
