/**
 * Tischbeschreibung (Tisch-Baukasten S3b, #966): 14 × 14 Felder ohne Ecken, Figuren in Rot, Blau, Gelb und Grün
 * (ausgeschiedene grau); das Brett ist so gedreht, dass die eigene Farbe vorn sitzt. Ziehen = Figur greifen und
 * aufs Ziel setzen; bei der Umwandlung folgt die Wahl als Knopf. Sieg beanspruchen: Knopf.
 */
import { routeActions, type PieceLook, type Route, type TableAction, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { FourChessMove } from './rules';
import type { FourChessState } from './legacy/engine';

const N = 14;
const CELL = 0.032;
const SHAPES: Record<string, PieceLook['shape']> = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
const COLORS: Record<string, PieceLook['color']> = { r: 'red', b: 'blue', y: 'yellow', g: 'green' };
const HOLES = Array.from({ length: N * N }, (_, i) => i).filter((i) => {
  const row = Math.floor(i / N);
  const col = i % N;
  return (row < 3 || row > 10) && (col < 3 || col > 10);
});

/** Feld i so gedreht, dass Platz `seat` vorn sitzt (Rot unten, Blau links, Gelb oben, Grün rechts). */
export function turnIndex(i: number, seat: number): number {
  const row = Math.floor(i / N);
  const col = i % N;
  switch (((seat % 4) + 4) % 4) {
    case 1:
      return (N - 1 - col) * N + row;
    case 2:
      return (N - 1 - row) * N + (N - 1 - col);
    case 3:
      return col * N + (N - 1 - row);
    default:
      return i;
  }
}

export function table(view: FourChessState, moves: readonly FourChessMove[], seat: number | null): TableSpec {
  const me = seat ?? 0;
  const at = (i: number) => turnIndex(i, me);
  const zones: Zone[] = [{ kind: 'grid', id: 'brett', shared: { at: Array.from({ length: N * N }, (_, i) => turnIndex(i, 4 - me)) }, cols: N, rows: N, cell: CELL, plate: [N * CELL + 0.03, N * CELL + 0.03], color: '#3f2a18', checkered: ['#d9b98a', '#7a5130'], holes: HOLES.map(at), finish: {} }];
  const last = view.lastMove ? new Set([view.lastMove.from, view.lastMove.to]) : new Set<number>();
  const objects: TableObject[] = view.board.flatMap((p, i) => (p ? [{ id: `vier-${i}-${p.c}${p.t}${p.d ? 'd' : ''}`, shape: SHAPES[p.t] ?? 'pawn', color: p.d ? ('grey' as const) : (COLORS[p.c] ?? 'grey'), spot: { zone: 'brett', at: at(i) }, ...(last.has(i) ? { mark: 'last' as const } : {}) }] : []));
  const routes: Route[] = [];
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  if (seat !== null)
    moves.forEach((m, i) => {
      if (m.t === 'm') routes.push({ path: [{ zone: 'brett', at: at(m.f) }, { zone: 'brett', at: at(m.to) }], move: i, label: describeMove(view, m) });
      else {
        actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
        buttons.push(describeMove(view, m));
      }
    });
  const { actions: moveActions, choices } = routeActions(routes);
  if (choices) zones.push(choices);
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  return { zones, objects, actions: [...moveActions, ...actions] };
}
