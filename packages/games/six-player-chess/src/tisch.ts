/**
 * Tischbeschreibung (Tisch-Baukasten #966): das Sternbrett aus 235 Sechsecken auf einer Sechseckplatte,
 * Figuren in den sechs Platzfarben; wie in 2D ist das Brett so gedreht, dass die eigene Armee vorn liegt.
 * Ziehen = Figur greifen und aufs Ziel setzen (Umwandlung immer zur Dame, also ohne Wahl).
 */
import { routeActions, type PieceLook, type Route, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { CELLS, ROTATED, SEATS } from './board';
import { describeMove } from './describe';
import type { PieceType, SixChessMove, SixChessState } from './rules';

/** Abstand benachbarter Feldmitten (m). */
export const CELL = 0.03;
const SHAPES: Record<PieceType, PieceLook['shape']> = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
const COLORS: PieceLook['color'][] = ['red', 'blue', 'green', 'yellow', 'purple', 'turquoise'];
/** Drei Holztöne (wie in 2D); die Startarme sind in der Farbe ihres Platzes getönt. */
const SHADES = ['#f0dec0', '#dcc29b', '#c3a174'];
const ARM_TINTS = ['#c8432f', '#2f68c4', '#3c8c4f', '#e3ab28', '#8b3fc0', '#139488'];

/** Mischt zwei Farben `#rrggbb`; `share` ist der Anteil der zweiten. */
function mix(a: string, b: string, share: number): string {
  const part = (i: number) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - share) + parseInt(b.slice(i, i + 2), 16) * share);
  return `#${[1, 3, 5].map((i) => part(i).toString(16).padStart(2, '0')).join('')}`;
}

/** Feldmitten auf dem Tisch [x, z], +z zum eigenen Platz. */
const POINTS: [number, number][] = CELLS.map(({ q, r }) => [(q + r / 2) * CELL, ((r * Math.sqrt(3)) / 2) * CELL]);
const FIELDS = CELLS.map((c) => {
  const shade = SHADES[(((c.q - c.r) % 3) + 3) % 3]!;
  return { color: c.arm < 0 ? shade : mix(shade, ARM_TINTS[c.arm]!, 0.28), hex: CELL / Math.sqrt(3) - 0.0006 };
});
/** Durchmesser der Sechseckplatte: alle Felder liegen mit Rand darauf. */
export const PLATE = 0.68;

export function table(view: SixChessState, moves: readonly SixChessMove[], seat: number | null): TableSpec {
  const rotation = (((1 - (seat ?? 0)) % SEATS) + SEATS) % SEATS;
  // Feld i liegt am Tisch an der Stelle des gedrehten Felds; die Stellen der Zone bleiben die Feldnummern.
  const points = CELLS.map((_, i) => POINTS[ROTATED[rotation]![i]!]!);
  const zones: Zone[] = [{ kind: 'points', id: 'brett', points, lines: [], plate: [PLATE, PLATE], shape: 'hex', color: '#3f2a18', spots: FIELDS, cell: CELL }];
  const last = view.lastMove ? new Set([view.lastMove.f, view.lastMove.to]) : new Set<number>();
  const objects: TableObject[] = view.board.flatMap((p, i) =>
    p ? [{ id: `sechs-${i}-${p.s}${p.t}`, shape: SHAPES[p.t], color: COLORS[p.s]!, spot: { zone: 'brett', at: i }, ...(last.has(i) ? { mark: 'last' as const } : {}) }] : [],
  );
  const routes: Route[] = [];
  if (seat !== null)
    moves.forEach((m, i) => {
      if (m.t === 'm') routes.push({ path: [{ zone: 'brett', at: m.f }, { zone: 'brett', at: m.to }], move: i, label: describeMove(view, m) });
    });
  const { actions, choices } = routeActions(routes);
  if (choices) zones.push(choices);
  return { zones, objects, actions };
}
