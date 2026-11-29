/**
 * Tischbeschreibung (Tisch-Baukasten S7, #1024): Zielzahl auf dem Schild; die Rechnung (`calc`) baut man aus den
 * Startzahlen Schritt für Schritt und gibt sie ab. Die Lösung steht nie in der Sicht.
 */
import { entryTable, type TableSpec } from '@brett-und-blatt/engine';
import type { TargetNumberMove, TargetNumberState } from './rules';

export function table(view: TargetNumberState, moves: readonly TargetNumberMove[], seat: number | null): TableSpec {
  return entryTable<TargetNumberMove>({
    moves,
    answerType: 'submit',
    field: '*',
    placeholder: { steps: [], finalIndex: 0 },
    entry: moves.some((m) => m.type === 'submit') ? { mode: 'calc', prompt: `Ziel: ${view.target}`, cards: view.cards } : null,
    sign: [`Ziel: ${view.target}`, `Zahlen: ${view.cards.join('  ')}`],
    label: () => 'Weiter',
    seats: view.seats ?? 1,
    me: seat,
  });
}
