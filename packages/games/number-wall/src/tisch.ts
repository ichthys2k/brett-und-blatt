/**
 * Tischbeschreibung (Tisch-Baukasten S7, #1024): Die Rechenmauer wird in der Eingabe (`numbers`) von unten nach oben
 * Platz für Platz gefüllt und dann abgegeben. Die Lösung steht nie in der Sicht.
 */
import { entryTable, type TableSpec } from '@brett-und-blatt/engine';
import type { NumberWallMove, NumberWallState } from './rules';

export function table(view: NumberWallState, moves: readonly NumberWallMove[], seat: number | null): TableSpec {
  return entryTable<NumberWallMove>({
    moves,
    answerType: 'submit',
    field: 'values',
    placeholder: [],
    entry: moves.some((m) => m.type === 'submit') ? { mode: 'numbers', prompt: 'Rechenmauer füllen', slots: view.givens, height: view.height, scale: view.numberMode === 'decimals' ? 10 : 1 } : null,
    sign: ['Rechenmauer: jeder Stein ist die Summe der zwei darunter'],
    label: () => 'Weiter',
    seats: view.seats ?? 1,
    me: seat,
  });
}
