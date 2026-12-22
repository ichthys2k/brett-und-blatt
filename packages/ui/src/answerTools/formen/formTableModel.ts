import { checkExactText, type FormCell, type FormTable } from '@brett-und-blatt/engine';

/** Stand einer Zelle der Formentabelle. */
export type CellState = 'empty' | 'open' | 'right' | 'wrong' | 'shown';

/** Zählt die Eingabe? Auch seltene Nebenformen gelten; Akzente und Groß-/Kleinschreibung zählen. */
export const cellRight = (input: string, cell: FormCell): boolean => [...cell.forms, ...(cell.also ?? [])].some((f) => checkExactText(input, f, 'akzente'));

/** Alle auszufüllenden Zellen der Teiltabellen, in Leserichtung. */
export const cellsOf = (tables: readonly FormTable[]): FormCell[] => tables.flatMap((t) => t.rows.flatMap((r) => r.cells.filter((c): c is FormCell => c !== null)));

/** Ergebnis: wie viele Zellen ohne Auflösen richtig sind und ob nichts mehr offen ist. */
export function tableScore(cells: readonly FormCell[], states: Readonly<Record<string, CellState>>): { right: number; total: number; done: boolean } {
  return {
    right: cells.filter((c) => states[c.key] === 'right').length,
    total: cells.length,
    done: cells.every((c) => states[c.key] === 'right' || states[c.key] === 'shown'),
  };
}
