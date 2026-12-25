/**
 * Tischbeschreibung (Tisch-Baukasten S1, #964): aufrechtes Gestell; Einwerfen = die bereitliegende
 * Scheibe über dem Gestell greifen und über einer Spalte loslassen (Antippen der Spalte genügt). PopOut: Knöpfe unter den Spalten.
 */
import type { PieceLook, TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import { cellIndex, columnHeight, type FourInARowMove, type FourInARowState } from './rules';

const CELL = 0.055;
const look = (seat: number): PieceLook => ({ shape: 'disc', turned: 'gloss', color: seat === 0 ? 'red' : 'yellow' });

export function table(view: FourInARowState, moves: readonly FourInARowMove[], seat: number | null): TableSpec {
  const zones: Zone[] = [{ kind: 'rack', id: 'gestell', cols: view.cols, rows: view.rows, cell: CELL, finish: {} }];
  const win = new Set(view.winLines.flat());
  // Zuletzt eingeworfen liegt oben in seiner Spalte; nach PopOut ist keine einzelne Scheibe „neu“.
  const last = view.lastMove?.type === 'drop' ? cellIndex(view, view.lastMove.column, columnHeight(view, view.lastMove.column) - 1) : null;
  const objects: TableObject[] = view.cells.flatMap((owner, index) => (owner === null ? [] : [{ id: `vier-${index}-${owner}`, ...look(owner), spot: { zone: 'gestell', at: index }, ...(win.has(index) ? { mark: 'win' as const } : last === index ? { mark: 'last' as const } : {}) }]));
  const actions: TableAction[] = [];
  if (seat !== null && moves.length > 0) {
    if (moves.some((m) => m.type === 'drop')) zones.push({ kind: 'supply', id: 'schale', owner: seat, at: [0, -0.05], style: 'single', y: 0.03 + view.rows * CELL + 0.06, piece: look(seat) });
    if (moves.some((m) => m.type === 'pop')) {
      const colX = (col: number) => (col - (view.cols - 1) / 2) * CELL;
      zones.push({ kind: 'buttons', id: 'herausziehen', buttons: Array.from({ length: view.cols }, (_, col) => ({ label: '⤓', at: [colX(col), 0.045, 0] as [number, number, number] })) });
    }
    moves.forEach((m, i) => {
      if (m.type === 'drop') actions.push({ kind: 'move', path: [{ zone: 'schale', at: 0 }, { zone: 'gestell', at: m.column }], move: i });
      else actions.push({ kind: 'tap', path: [{ zone: 'herausziehen', at: m.column }], move: i });
    });
  }
  return { zones, objects, actions };
}
