/**
 * Tischbeschreibung (Tisch-Baukasten S3b, #966): Schachbrett mit Figuren, die eigene Seite vorn.
 * Ziehen = Figur greifen und auf ein leuchtendes Feld setzen (oder nacheinander antippen); bei der Umwandlung
 * folgt die Wahl der Figur als Knopf. Remis anbieten, annehmen, ablehnen: Knöpfe.
 * Nur für die VR-App; die Web-App hat ihr eigenes 3D-Brett (`schach3d`).
 */
import { routeActions, type PieceLook, type Route, type TableAction, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { ChessMove, ChessState } from './rules';

const CELL = 0.05;
const SHAPES: Record<string, PieceLook['shape']> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** Feld im Raster (Zeile 0 hinten) aus „e4“; Schwarz (Platz 1) sieht das Brett gedreht. */
export function squareIndex(square: string, flip: boolean): number {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square.slice(1));
  const i = (8 - rank) * 8 + file;
  return flip ? 63 - i : i;
}

export function table(view: ChessState, moves: readonly ChessMove[], seat: number | null): TableSpec {
  const flip = seat === 1;
  const zones: Zone[] = [{ kind: 'grid', id: 'brett', ...(flip ? { shared: { at: Array.from({ length: 64 }, (_, i) => 64 - 1 - i) } } : {}), cols: 8, rows: 8, cell: CELL, plate: [8 * CELL + 0.04, 8 * CELL + 0.04], color: '#3f2a18', checkered: ['#d9b98a', '#7a5130'] }];
  const objects: TableObject[] = [];
  const rows = (view.fen.split(' ')[0] ?? '').split('/');
  const last = view.lastMove ? new Set([view.lastMove.from, view.lastMove.to]) : new Set<string>();
  rows.forEach((row, r) => {
    let file = 0;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') {
        file += Number(ch);
        continue;
      }
      const square = `${'abcdefgh'[file]}${8 - r}`;
      const white = ch === ch.toUpperCase();
      objects.push({ id: `schach-${square}-${white ? 'w' : 's'}${ch.toLowerCase()}`, shape: SHAPES[ch.toLowerCase()] ?? 'pawn', color: white ? 'light' : 'dark', spot: { zone: 'brett', at: squareIndex(square, flip) }, ...(last.has(square) ? { mark: 'last' as const } : {}) });
      file++;
    }
  });
  // Geschlagene Figuren am Rand: Anfangsbestand minus Figuren auf dem Brett; Umwandlungen zählen nicht als geschlagen.
  const START: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const board = view.fen.split(' ')[0] ?? '';
  for (const white of [true, false]) {
    const have: Record<string, number> = {};
    for (const ch of board) if ((ch === ch.toUpperCase()) === white && /[a-z]/i.test(ch)) have[ch.toLowerCase()] = (have[ch.toLowerCase()] ?? 0) + 1;
    const promoted = ['n', 'b', 'r', 'q'].reduce((sum, t) => sum + Math.max(0, (have[t] ?? 0) - START[t]!), 0);
    const lost: string[] = [];
    for (const t of ['p', 'n', 'b', 'r', 'q']) {
      const missing = Math.max(0, START[t]! - (have[t] ?? 0)) - (t === 'p' ? promoted : 0);
      for (let k = 0; k < Math.max(0, missing); k++) lost.push(t);
    }
    if (lost.length === 0) continue;
    const id = `geschlagen-${white ? 'w' : 's'}`;
    const color = white ? ('light' as const) : ('dark' as const);
    zones.push({ kind: 'supply', id, owner: white ? 0 : 1, at: [white ? -(8 * CELL / 2 + 0.07) : 8 * CELL / 2 + 0.07, -0.3], style: 'row', piece: { shape: 'pawn', color } });
    lost.slice(0, 15).forEach((t, k) => objects.push({ id: `${id}-${k}`, shape: SHAPES[t] ?? 'pawn', color, spot: { zone: id, at: k } }));
  }
  const routes: Route[] = [];
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  if (seat !== null)
    moves.forEach((m, i) => {
      if (m.type === 'move') routes.push({ path: [{ zone: 'brett', at: squareIndex(m.from, flip) }, { zone: 'brett', at: squareIndex(m.to, flip) }], move: i, label: describeMove(view, m) });
      else {
        actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
        buttons.push(describeMove(view, m));
      }
    });
  const { actions: moveActions, choices } = routeActions(routes);
  if (choices) zones.push(choices);
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  return { zones, objects, actions: [...moveActions, ...actions], ...(view.inCheck && !view.end ? { hint: 'Schach!' } : {}) };
}
