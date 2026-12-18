import type { CrossTask } from '@brett-und-blatt/engine';

/*
 * Malkreuz (#1779): Zustand der Felder ohne Oberfläche. Ein Feld ist leer, ungeprüft, richtig (gesperrt) oder falsch (mit Hinweis).
 */

export type CellStatus = 'open' | 'ok' | 'bad';

export interface CrossCell {
  text: string;
  status: CellStatus;
  /** Hinweis zum letzten falschen Versuch. */
  hint: string;
}

export type CrossGrid = CrossCell[][];

export const emptyGrid = (task: CrossTask): CrossGrid => task.rows.map(() => task.cols.map(() => ({ text: '', status: 'open' as CellStatus, hint: '' })));

/** Sind alle Felder richtig? */
export const allCellsOk = (grid: CrossGrid): boolean => grid.every((row) => row.every((c) => c.status === 'ok'));

/** Das nächste noch nicht richtige Feld nach `(row, col)` in Leserichtung (zeilenweise, danach von vorn); null, wenn keines übrig ist. */
export function nextOpenCell(grid: CrossGrid, row: number, col: number): [number, number] | null {
  const cols = grid[0]?.length ?? 0;
  const total = grid.length * cols;
  for (let k = 1; k <= total; k++) {
    const i = (row * cols + col + k) % total;
    const r = Math.floor(i / cols);
    const c = i % cols;
    if (grid[r]![c]!.status !== 'ok') return [r, c];
  }
  return null;
}

/** Das Nachbarfeld in einer Richtung (Steuerkreuz); null am Rand. */
export function neighbourCell(grid: CrossGrid, row: number, col: number, dir: 'up' | 'down' | 'left' | 'right'): [number, number] | null {
  const r = row + (dir === 'down' ? 1 : dir === 'up' ? -1 : 0);
  const c = col + (dir === 'right' ? 1 : dir === 'left' ? -1 : 0);
  return grid[r]?.[c] ? [r, c] : null;
}

/** Nur Ziffern und Leerzeichen zulassen, höchstens neun Stellen. */
export const cleanCellInput = (text: string): string => text.replace(/[^\d]/g, '').slice(0, 9);

/** Der Hinweis über dem Kreuz je nach Stand. */
export function crossMessage(task: CrossTask, grid: CrossGrid, sumPhase: boolean): string {
  if (sumPhase) return `Alle Felder stimmen. Zähle nun alle Teilprodukte zusammen: Das ist ${task.a} · ${task.b}.`;
  const bad = grid.flat().find((c) => c.status === 'bad');
  if (bad) return bad.hint;
  const done = grid.flat().filter((c) => c.status === 'ok').length;
  const total = grid.length * (grid[0]?.length ?? 0);
  return done === 0 ? `Rechne ${task.a} · ${task.b}: Multipliziere in jedem Feld die Zahl oben mit der Zahl links. Prüfe mit Enter.` : `${done} von ${total} Feldern stimmen. Weiter mit dem nächsten Feld.`;
}
