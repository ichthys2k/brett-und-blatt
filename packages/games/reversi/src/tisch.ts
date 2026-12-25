/**
 * Tischbeschreibung (Tisch-Baukasten S3a, #966): grünes Brett mit Feldern, Steine Schwarz (Platz 0) und Weiß
 * (Platz 1), die eigene Schale. Setzen = Stein aus der Schale auf ein leuchtendes Feld (Antippen genügt).
 */
import type { PieceLook, TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { ReversiMove, ReversiState } from './rules';

const BOARD = 0.42;
const look = (seat: number): PieceLook => ({ shape: 'stone', turned: 'gloss', color: seat === 0 ? 'dark' : 'light' });

export function table(view: ReversiState, moves: readonly ReversiMove[], seat: number | null): TableSpec {
  const cell = BOARD / view.size;
  const zones: Zone[] = [{ kind: 'grid', id: 'brett', cols: view.size, rows: view.size, cell, plate: [BOARD + 0.02, BOARD + 0.02], lines: true, color: '#2f5d3a', lineColor: '#163020', finish: { felt: true } }];
  const objects: TableObject[] = view.cells.flatMap((owner, i) => (owner === null || owner === undefined ? [] : [{ id: `stein-${i}`, ...look(owner), spot: { zone: 'brett', at: i }, ...(view.lastMove === i ? { mark: 'last' as const } : {}) }]));
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  if (seat !== null && moves.length > 0) {
    zones.push({ kind: 'supply', id: 'schale', owner: seat, at: [0, BOARD / 2 + 0.07], style: 'bowl', piece: look(seat) });
    moves.forEach((m, i) => {
      if (m.type === 'place') actions.push({ kind: 'move', path: [{ zone: 'schale', at: 0 }, { zone: 'brett', at: m.cell }], move: i });
      else {
        actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
        buttons.push(describeMove(view, m));
      }
    });
  }
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  return { zones, objects, actions };
}
