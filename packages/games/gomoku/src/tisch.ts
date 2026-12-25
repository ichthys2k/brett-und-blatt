/**
 * Tischbeschreibung (Tisch-Baukasten S3a, #966): Holzbrett mit Linien, Steine auf den Schnittpunkten,
 * die eigene Schale. Setzen = Stein aus der Schale auf einen leuchtenden Punkt (Antippen genügt).
 */
import type { PieceLook, TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import type { GomokuMove, GomokuState } from './types';

const BOARD = 0.42;
const look = (seat: number): PieceLook => ({ shape: 'stone', turned: 'lens', color: seat === 0 ? 'dark' : 'light' });

export function table(view: GomokuState, moves: readonly GomokuMove[], seat: number | null): TableSpec {
  const cell = BOARD / view.size;
  const zones: Zone[] = [{ kind: 'grid', id: 'brett', cols: view.size, rows: view.size, cell, plate: [BOARD + cell, BOARD + cell], lines: 'points', color: '#d6a861', lineColor: '#4a3020', finish: {} }];
  const win = new Set(view.winLine ?? []);
  const objects: TableObject[] = view.board.flatMap((owner, i) => (owner === null || owner === undefined ? [] : [{ id: `stein-${i}-${owner === 1 ? 'w' : 's'}`, ...look(owner), spot: { zone: 'brett', at: i }, ...(win.has(i) ? { mark: 'win' as const } : view.lastMove === i ? { mark: 'last' as const } : {}) }]));
  const actions: TableAction[] = [];
  if (seat !== null && moves.length > 0) {
    zones.push({ kind: 'supply', id: 'schale', owner: seat, at: [0, BOARD / 2 + 0.07], style: 'bowl', piece: look(seat) });
    moves.forEach((m, i) => actions.push({ kind: 'move', path: [{ zone: 'schale', at: 0 }, { zone: 'brett', at: m.cell }], move: i }));
  }
  return { zones, objects, actions };
}
