/**
 * Tischbeschreibung (Tisch-Baukasten S3b, #966): Sechseckbrett mit 121 Mulden im Stern, Murmeln je Platz in
 * eigener Farbe; der Stern ist so gedreht, dass die eigene Zacke vorn liegt. Ziehen = Murmel greifen und in eine
 * leuchtende Mulde setzen (Sprungketten sind ein Zug). Passen: Knopf.
 */
import type { PieceLook, TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { ChineseCheckersMove, ChineseCheckersState } from './rules';

const D = 0.027;
const COLORS: PieceLook['color'][] = ['red', 'blue', 'yellow', 'green', 'purple', 'orange'];

/** Die Löcher des Sterns in derselben Reihenfolge wie im Spiel: zeilenweise von oben. */
const STAR: { q: number; r: number }[] = (() => {
  const cells: { q: number; r: number }[] = [];
  for (let r = -8; r <= 8; r++)
    for (let q = -8; q <= 8; q++) {
      const s = -q - r;
      if ((q >= -4 && r >= -4 && s >= -4) || (q <= 4 && r <= 4 && s <= 4)) cells.push({ q, r });
    }
  return cells;
})();

export function table(view: ChineseCheckersState, moves: readonly ChineseCheckersMove[], seat: number | null): TableSpec {
  // Zacke 3 liegt unten; jede weitere Zacke ist 60° weiter im Uhrzeigersinn – gedreht, bis die eigene vorn ist.
  const arm = view.homes[seat ?? 0] ?? 3;
  const turn = ((arm - 3) * Math.PI) / 3;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const points = STAR.map(({ q, r }): [number, number] => {
    const x = (q + r / 2) * D;
    const z = r * D * 0.866;
    return [x * c + z * s, -x * s + z * c];
  });
  const zones: Zone[] = [{ kind: 'points', id: 'stern', points, lines: [], plate: [0.56, 0.56], shape: 'hex', holes: true, cell: D, finish: {} }];
  const lastAt = view.lastMove?.path.at(-1);
  const objects: TableObject[] = view.board.flatMap((owner, i) => (owner === null || owner === undefined ? [] : [{ id: `halma-${i}-${owner}`, shape: 'marble' as const, turned: 'gloss' as const, color: view.out[owner] ? ('grey' as const) : (COLORS[owner] ?? 'grey'), spot: { zone: 'stern', at: i }, ...(lastAt === i ? { mark: 'last' as const } : {}) }]));
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  if (seat !== null)
    moves.forEach((m, i) => {
      if (m.type === 'move') actions.push({ kind: 'move', path: [{ zone: 'stern', at: m.from }, { zone: 'stern', at: m.to }], move: i });
      else {
        actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
        buttons.push(describeMove(view, m));
      }
    });
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  return { zones, objects, actions };
}
