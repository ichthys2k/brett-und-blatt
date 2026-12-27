/**
 * Tischbeschreibung (Tisch-Baukasten S1, #964): 3 × 3 Felder, die eigene Schale mit Zeichen.
 * Setzen = Zeichen aus der Schale auf ein freies Feld (Antippen des Felds genügt).
 */
import type { PieceLook, TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import type { TicTacToeMove, TicTacToeState } from './rules';

const STEP = 0.12;
const look = (seat: number): PieceLook => (seat === 0 ? { shape: 'cross', color: 'red' } : { shape: 'ring', color: 'green' });

export function table(view: TicTacToeState, moves: readonly TicTacToeMove[], seat: number | null): TableSpec {
  const zones: Zone[] = [{ kind: 'grid', id: 'brett', cols: 3, rows: 3, cell: STEP, plate: [0.4, 0.4], lines: true, finish: {} }];
  const win = new Set(view.winLine ?? []);
  const objects: TableObject[] = view.board.flatMap((owner, cell) => (owner === null ? [] : [{ id: `ttt-${cell}-${owner}`, ...look(owner), spot: { zone: 'brett', at: cell }, ...(win.has(cell) ? { mark: 'win' as const } : {}) }]));
  const actions: TableAction[] = [];
  if (seat !== null && moves.length > 0) {
    zones.push({ kind: 'supply', id: 'schale', owner: seat, at: [0, 0.27], style: 'bowl', piece: look(seat) });
    moves.forEach((m, i) => {
      if (m.type === 'place') actions.push({ kind: 'move', path: [{ zone: 'schale', at: 0 }, { zone: 'brett', at: m.cell }], move: i });
    });
  }
  return { zones, objects, actions };
}
