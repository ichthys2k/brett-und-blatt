/**
 * Tischbeschreibung (Tisch-Baukasten S3e, #966): 15 × 15 Felder, das eigene Bänkchen als Plättchenbank vor dem Platz.
 * Legen = Buchstaben aus dem Bänkchen (der erste des Worts, oben links) auf das Startfeld setzen; führen mehrere
 * Wörter dorthin, folgt die Wahl als Knopf mit dem Zugtext („DEM ab H8 waagrecht legen“). Tauschen, Passen und
 * die Abstimmung über ein Wort sind Knöpfe.
 */
import { routeActions, type Route, type TableAction, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { BOARD_SIZE, BOARD_SQUARES } from './board';
import { LETTER_VALUES, type Letter } from './letters';
import { describeMove } from './describe';
import type { ScrabbleMove, ScrabbleState } from './rules';

const CELL = 0.028;
const TINT: Record<string, string> = { dl: '#9cc9e6', tl: '#3f7fb8', dw: '#e8a3a3', tw: '#c0392b', star: '#e8a3a3' };
const tints: Record<number, string> = {};
BOARD_SQUARES.forEach((q, i) => {
  const t = TINT[q];
  if (t) tints[i] = t;
});
const valueOf = (letter: string, blank?: boolean): number | undefined => (blank ? 0 : LETTER_VALUES[letter as Letter]);

export function table(view: ScrabbleState, moves: readonly ScrabbleMove[], seat: number | null): TableSpec {
  const zones: Zone[] = [{ kind: 'grid', id: 'brett', cols: BOARD_SIZE, rows: BOARD_SIZE, cell: CELL, plate: [BOARD_SIZE * CELL + 0.03, BOARD_SIZE * CELL + 0.03], color: '#3f2a18', lines: true, lineColor: '#1f5a3f', tints }];
  const objects: TableObject[] = [];
  const last = new Set(view.lastMove?.kind === 'play' ? view.lastMove.cells : []);
  view.board.forEach((c, i) => {
    if (c) objects.push({ kind: 'tile', id: `buchstabe-${i}`, spot: { zone: 'brett', at: i }, label: c.letter, ...(valueOf(c.letter, c.blank) !== undefined ? { points: valueOf(c.letter, c.blank) } : {}), background: c.blank ? '#d8cbb0' : '#f3dfae', ...(last.has(i) ? { mark: 'last' as const } : {}) });
  });
  const rack = seat === null ? [] : (view.racks[seat] ?? []).flatMap((t) => (t === null ? [] : [t as string]));
  if (seat !== null) {
    zones.push({ kind: 'bench', id: 'bank', owner: seat, count: rack.length });
    rack.forEach((t, i) => objects.push({ kind: 'tile', id: `bank-${i}-${t}`, spot: { zone: 'bank', at: i }, label: t === '?' || t === '' ? '?' : t, ...(valueOf(t, t === '?') !== undefined ? { points: valueOf(t, t === '?') } : {}), background: '#f3dfae' }));
  }
  const routes: Route[] = [];
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  const button = (i: number) => {
    actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
    buttons.push(describeMove(view, moves[i]!));
  };
  if (seat !== null)
    moves.forEach((m, i) => {
      if (m.type === 'play' && m.tiles.length > 0) {
        const first = [...m.tiles].sort((a, b) => a.row - b.row || a.col - b.col)[0]!;
        const from = rack.indexOf(first.blank ? '?' : first.letter);
        if (from >= 0) return void routes.push({ path: [{ zone: 'bank', at: from }, { zone: 'brett', at: first.row * BOARD_SIZE + first.col }], move: i, label: describeMove(view, m) });
      }
      button(i);
    });
  const { actions: moveActions, choices } = routeActions(routes);
  if (choices) zones.push(choices);
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  return { zones, objects, actions: [...moveActions, ...actions], seating: { count: view.seats, me: seat }, hint: view.proposal ? 'Abstimmung über ein Wort' : 'Buchstaben auf das Startfeld des Worts legen' };
}
