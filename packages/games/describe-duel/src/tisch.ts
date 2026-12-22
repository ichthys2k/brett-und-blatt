/**
 * Tischbeschreibung (Tisch-Baukasten S6, #969): der Begriff und die Sperrwörter auf dem Schild – nur für die, die ihn sehen
 * dürfen (Sicht: bei den Ratenden steht `term` nicht); „Erraten!“, „Sperrwort gefallen!“, Hinweise und Passen als Knöpfe.
 */
import { signImageLines, moveButtons, type TableSpec, type Zone, tableQuestion } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import { forbiddenWords, termOf, type DuelMove, type DuelState } from './rules';

export function table(view: DuelState, moves: readonly DuelMove[], seat: number | null): TableSpec {
  const term = termOf(view, view.term);
  const zones: Zone[] = [];
  const lines = term ? [`Begriff: ${term.name}`, ...signImageLines(term.image), `Verboten: ${forbiddenWords(view).filter((w) => w !== term.name).join(', ') || '–'}`] : [`Erklärer: Platz ${view.explainer + 1}`, view.blocked.length ? `Verboten: ${view.blocked.join(', ')}` : 'Rate den Begriff'];
  zones.push({ kind: 'sign', id: 'begriff', lines, at: [0, -0.3] });
  const { zone, actions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m));
  if (zone) zones.push(zone);
  return { zones, objects: [], actions, ...tableQuestion(term ? `Begriff: ${term.name}` : '', term), hint: `Runde ${view.turnIndex + 1} von ${view.totalTurns}` };
}
