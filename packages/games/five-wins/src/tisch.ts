/**
 * Tischbeschreibung (Tisch-Baukasten): der Ausschnitt als Raster ohne Platte, die eigene Schale,
 * Setzen aus der Schale, Versetzen von Plättchen zu Feld.
 */
import type { PieceLook, TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import { key, viewWindow, type FiveWinsMove, type FiveWinsState } from './rules';

const BOARD = 0.44;
const COLORS = ['red', 'blue', 'yellow', 'green'] as const;
const look = (seat: number): PieceLook => ({ shape: 'stone', color: COLORS[seat] ?? 'grey' });

export function table(view: FiveWinsState, moves: readonly FiveWinsMove[], seat: number | null): TableSpec {
  const { x0, y0, size } = viewWindow(view);
  const cell = BOARD / size;
  const index = (x: number, y: number) => (y - y0) * size + (x - x0);
  const zones: Zone[] = [{ kind: 'grid', id: 'brett', cols: size, rows: size, cell, plate: [BOARD + 0.03, BOARD + 0.03], lines: true, finish: {} }];
  const win = new Set((view.winLine ?? []).map(([x, y]) => key(x, y)));
  const objects: TableObject[] = view.tiles.map((t) => ({
    id: `plaettchen-${t.id}`,
    ...look(t.seat),
    spot: { zone: 'brett', at: index(t.x, t.y) },
    ...(win.has(key(t.x, t.y)) ? { mark: 'win' as const } : view.last === t.id ? { mark: 'last' as const } : {}),
  }));
  const actions: TableAction[] = [];
  if (seat !== null && moves.length > 0) {
    if (moves[0]!.type === 'place') zones.push({ kind: 'supply', id: 'schale', owner: seat, at: [0, BOARD / 2 + 0.07], style: 'bowl', piece: look(seat) });
    moves.forEach((m, i) => {
      const from = m.type === 'place' ? { zone: 'schale', at: 0 } : { zone: 'brett', at: index(m.fromX, m.fromY) };
      actions.push({ kind: 'move', path: [from, { zone: 'brett', at: index(m.x, m.y) }], move: i });
    });
  }
  return { zones, objects, actions };
}
