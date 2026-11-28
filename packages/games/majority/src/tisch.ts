/**
 * Tischbeschreibung (Tisch-Baukasten S6, #969): die Frage auf dem Schild, jede Antwort ein Knopf („Abstimmen durch
 * Zeigen“); fremde Antworten bleiben bis zur Auflösung verdeckt. Weiter und Abschließen sind Knöpfe.
 */
import { moveButtons, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import type { MajorityMove, MajorityQuestion, MajorityState } from './rules';

export function table(view: MajorityState, moves: readonly MajorityMove[], seat: number | null): TableSpec {
  const q = view.questions[view.round] as MajorityQuestion | null | undefined;
  const zones: Zone[] = [{ kind: 'sign', id: 'frage', lines: [q?.text ?? 'Frage', `Runde ${view.round + 1} von ${view.questions.length}`], at: [0, -0.3] }];
  const label = (m: MajorityMove) => (m.type === 'answer' ? (q?.options[m.answer] ?? `Antwort ${m.answer + 1}`) : m.type === 'next' ? 'Weiter' : 'Abstimmung beenden');
  const { zone, actions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, label);
  if (zone) zones.push(zone);
  return { zones, objects: [], actions, hint: `${view.answered.filter(Boolean).length} von ${view.seats} haben geantwortet` };
}
