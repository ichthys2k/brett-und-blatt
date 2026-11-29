/**
 * Tischbeschreibung (Tisch-Baukasten S7, #1024): Der Buchstabe auf dem Schild, ein Feld je Kategorie (`texts`); „Fertig“
 * und die Abstimmung über Zweifelsfälle sind Knöpfe. Beispielwörter aus `legalMoves` stehen nie auf dem Tisch.
 */
import { entryTable, type TableSpec } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { SprintMove, SprintState } from './rules';

export function table(view: SprintState, moves: readonly SprintMove[], seat: number | null): TableSpec {
  const letter = view.letters[view.letters.length - 1] ?? '';
  return entryTable<SprintMove>({
    moves,
    answerType: 'answer',
    field: '*',
    placeholder: { category: 0, text: '' },
    entry: moves.some((m) => m.type === 'answer') ? { mode: 'texts', prompt: `Buchstabe ${letter}`, labels: view.categoryNames } : null,
    sign: letter ? [`Buchstabe ${letter}`] : [],
    label: (m) => describeMove(view, m),
    seats: view.seats ?? 1,
    me: seat,
  });
}
