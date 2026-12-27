/**
 * Tischbeschreibung (Tisch-Baukasten S3a, #966): 9 × 9 Felder in neun kleinen Feldern (kräftige Linien alle drei),
 * darüber ein unsichtbares 3 × 3-Raster für die großen Zeichen gewonnener Felder; die eigene Schale mit Zeichen.
 * Setzen = Zeichen auf ein leuchtendes Feld (Antippen genügt).
 */
import type { PieceLook, TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import type { UltimateMove, UltimateState } from './rules';

const STEP = 0.046;
const look = (seat: number): PieceLook => (seat === 0 ? { shape: 'cross', color: 'red' } : { shape: 'ring', color: 'green' });
/** Feld im 9 × 9-Raster aus kleinem Feld und Zelle (beide zeilenweise). */
export const gridIndex = (board: number, cell: number): number => (Math.floor(board / 3) * 3 + Math.floor(cell / 3)) * 9 + (board % 3) * 3 + (cell % 3);

export function table(view: UltimateState, moves: readonly UltimateMove[], seat: number | null): TableSpec {
  const zones: Zone[] = [
    { kind: 'grid', id: 'brett', cols: 9, rows: 9, cell: STEP, plate: [9 * STEP + 0.03, 9 * STEP + 0.03], lines: true, blocks: 3, finish: {} },
    { kind: 'grid', id: 'gross', cols: 3, rows: 3, cell: 3 * STEP, plate: [0, 0], lift: 0.03 },
  ];
  const win = new Set(view.winLine ?? []);
  const objects: TableObject[] = [];
  const last = view.lastMove ? view.lastMove.board * 9 + view.lastMove.cell : null;
  view.cells.forEach((owner, i) => {
    if (owner === null || owner === undefined) return;
    const board = Math.floor(i / 9);
    objects.push({ id: `ult-${board}-${i % 9}-${owner}`, ...look(owner), spot: { zone: 'brett', at: gridIndex(board, i % 9) }, ...(last === i ? { mark: 'last' as const } : {}) });
  });
  view.boards.forEach((owner, b) => {
    if (owner === 0 || owner === 1) objects.push({ id: `ult-gross-${b}-${owner}`, ...look(owner), spot: { zone: 'gross', at: b }, ...(win.has(b) ? { mark: 'win' as const } : {}) });
  });
  const actions: TableAction[] = [];
  if (seat !== null && moves.length > 0) {
    zones.push({ kind: 'supply', id: 'schale', owner: seat, at: [0, (9 * STEP) / 2 + 0.07], style: 'bowl', piece: look(seat) });
    moves.forEach((m, i) => actions.push({ kind: 'move', path: [{ zone: 'schale', at: 0 }, { zone: 'brett', at: gridIndex(m.board, m.cell) }], move: i }));
  }
  const hint = view.forced === null ? 'Freie Wahl des kleinen Felds' : `Spiel im kleinen Feld ${view.forced + 1}`;
  return { zones, objects, actions, hint };
}
