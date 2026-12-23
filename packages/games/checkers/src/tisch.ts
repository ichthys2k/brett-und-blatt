/**
 * Tischbeschreibung (Tisch-Baukasten S3b, #966): Damebrett, Steine (Dame mit Krone), die eigene Seite vorn.
 * Ziehen = Stein greifen und auf das Ziel setzen; führen mehrere Sprungwege zum selben Feld, folgt die Wahl
 * des Wegs als Knopf. Remis-Angebote: Knöpfe.
 */
import { routeActions, type Route, type TableAction, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { CheckersMove, CheckersState } from './rules';

const BOARD = 0.42;

export function table(view: CheckersState, moves: readonly CheckersMove[], seat: number | null): TableSpec {
  const n = view.size;
  const flip = seat === 1;
  const at = (i: number) => (flip ? n * n - 1 - i : i);
  const cell = BOARD / n;
  const zones: Zone[] = [{ kind: 'grid', id: 'brett', ...(flip ? { shared: { at: Array.from({ length: n * n }, (_, i) => n * n - 1 - i) } } : {}), cols: n, rows: n, cell, plate: [BOARD + 0.03, BOARD + 0.03], color: '#3f2a18', checkered: ['#d9b98a', '#7a5130'] }];
  const last = view.lastMove ? new Set([view.lastMove.from, view.lastMove.to]) : new Set<number>();
  const objects: TableObject[] = view.cells.flatMap((p, i) => (p ? [{ id: `dame-${i}-${p.seat}${p.king ? 'k' : ''}`, shape: 'checker' as const, model: p.king ? 'checkers.dame' : 'checkers.stein', color: p.seat === 0 ? ('light' as const) : ('dark' as const), ...(p.seat === 1 ? { rim: true } : {}), ...(p.king ? { crowned: true } : {}), spot: { zone: 'brett', at: at(i) }, ...(last.has(i) ? { mark: 'last' as const } : {}) }] : []));
  // Geschlagene Steine ordentlich in 2 Reihen à 6 Steinen auf den seitlichen Ablagebrettern neben dem Spielfeld.
  const start = view.variant === 'international' ? 20 : 12;
  for (const owner of [0, 1] as const) {
    const lost = Math.min(12, Math.max(0, start - view.cells.filter((p) => p?.seat === owner).length));
    if (lost === 0) continue;
    const sign = owner === 0 ? -1 : 1;
    const cols = [0.284, 0.322];
    for (let col = 0; col < 2; col++) {
      const countInCol = Math.min(6, Math.max(0, lost - col * 6));
      if (countInCol === 0) continue;
      const id = `geschlagen-${owner}-${col}`;
      // 6 Steine mit ROW_STEP=0.042 → 0,21 m lang, zentriert auf z ∈ [-0.105, +0.105] (mitten auf dem 0,42 m-Brett).
      zones.push({
        kind: 'supply',
        id,
        owner,
        at: [sign * cols[col]!, -0.105],
        style: 'row',
        piece: { shape: 'checker', model: 'checkers.stein', color: owner === 0 ? 'light' : 'dark', ...(owner === 1 ? { rim: true } : {}) },
      });
      for (let k = 0; k < countInCol; k++) {
        objects.push({
          id: `${id}-${k}`,
          shape: 'checker',
          model: 'checkers.stein',
          color: owner === 0 ? 'light' : 'dark',
          ...(owner === 1 ? { rim: true } : {}),
          spot: { zone: id, at: k },
        });
      }
    }
  }
  const routes: Route[] = [];
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  if (seat !== null)
    moves.forEach((m, i) => {
      if (m.type === 'move') routes.push({ path: [{ zone: 'brett', at: at(m.from) }, { zone: 'brett', at: at(m.to) }], move: i, label: describeMove(view, m) });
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
