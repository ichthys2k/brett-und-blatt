/**
 * Tischbeschreibung (Tisch-Baukasten S3c, #966): rundes Brett mit der Laufstrecke, den Häusern außen und den
 * Zielen innen, Figuren in den Spielerfarben, der Würfel in der Mitte, der Becher zum Würfeln. Ziehen = eigene
 * leuchtende Figur antippen (das Ziel ergibt sich aus der Augenzahl). Die eigene Startecke liegt vorn.
 */
import { isChargeMove, type PieceLook, type TableAction, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import { PIECES_PER_PLAYER, colorIndex, startTrackIndex, trackLengthOf, type LudoMove, type LudoView } from './rules';

const R = 0.2;
const COLORS: PieceLook['color'][] = ['yellow', 'green', 'red', 'blue', 'purple', 'teal'];
const CSS = ['#e0b000', '#2e7d32', '#c62828', '#1e5bb8', '#7b2fa8', '#0d8478'];

export function table(view: LudoView, moves: readonly LudoMove[], seat: number | null): TableSpec {
  const board = view.board ?? 'classic';
  const length = trackLengthOf(board);
  const me = seat ?? 0;
  const angle = (abs: number) => (2 * Math.PI * (abs - startTrackIndex(me, view.seats, board))) / length;
  const point = (r: number, a: number): [number, number] => [Math.sin(a) * r, Math.cos(a) * r];
  // Punkte: Strecke (0 … length−1), dann je Platz 4 Häuser, dann je Platz 4 Ziele.
  const homeAt = (s: number, k: number) => length + s * PIECES_PER_PLAYER + k;
  const goalAt = (s: number, k: number) => length + view.seats * PIECES_PER_PLAYER + s * PIECES_PER_PLAYER + k;
  const points: [number, number][] = [];
  const spots: ({ color: string; ring?: boolean } | null)[] = [];
  const startOf = new Map(Array.from({ length: view.seats }, (_, s) => [startTrackIndex(s, view.seats, board), s]));
  for (let abs = 0; abs < length; abs++) {
    points.push(point(R, angle(abs)));
    const owner = startOf.get(abs);
    spots.push({ color: owner === undefined ? '#d9c7a2' : CSS[colorIndex(owner, view.seats)]! });
  }
  for (let s = 0; s < view.seats; s++)
    for (let k = 0; k < PIECES_PER_PLAYER; k++) {
      const start = startTrackIndex(s, view.seats, board);
      points.push(point(R + 0.045 + Math.floor(k / 2) * 0.03, angle(start) - 0.14 + (k % 2) * 0.07));
      spots.push({ color: CSS[colorIndex(s, view.seats)]! });
    }
  for (let s = 0; s < view.seats; s++)
    for (let k = 0; k < PIECES_PER_PLAYER; k++) {
      points.push(point(R - 0.03 * (k + 1), angle(startTrackIndex(s, view.seats, board) - 1)));
      spots.push({ color: CSS[colorIndex(s, view.seats)]!, ring: true });
    }
  const zones: Zone[] = [{ kind: 'points', id: 'brett', points, lines: [], plate: [0.62, 0.62], shape: 'round', color: '#efe3c8', spots, cell: 0.03, finish: {
    rose: true,
    track: R,
    patches: Array.from({ length: view.seats }, (_, s) => ({ at: point(R + 0.06, angle(startTrackIndex(s, view.seats, board)) - 0.105), radius: 0.036, color: CSS[colorIndex(s, view.seats)]! })),
  } }];
  const where = (s: number, k: number): number => {
    const p = view.pieces[s]![k]!;
    if (p.area === 'track') return (startTrackIndex(s, view.seats, board) + p.index) % length;
    if (p.area === 'goal') return goalAt(s, p.index);
    return homeAt(s, k);
  };
  const objects: TableObject[] = view.pieces.flatMap((pieces, s) => pieces.map((_, k) => ({ id: `ludo-${s}-${k}`, shape: 'peg' as const, turned: 'gloss' as const, color: COLORS[colorIndex(s, view.seats)] ?? 'grey', spot: { zone: 'brett', at: where(s, k) } })));
  // Beim letzten Fehlversuch (z. B. 3. Wurf ohne 6) setzt rules.ts `dice` schon auf null und merkt den Wurf
  // in `lastRoll` – den 3D-Würfel trotzdem zeigen und neu rollen lassen (#1476).
  const shownDice = view.dice ?? view.lastRoll?.dice ?? null;
  if (shownDice !== null) {
    const tick =
      view.dice !== null
        ? `${view.turn}-${view.rollsLeft}-${view.dice}-${view.history.length}`
        : `last-${view.turn}-${view.lastRoll?.seat}-${view.lastRoll?.dice}-${view.history.length}`;
    zones.push({ kind: 'dice', id: 'wuerfel', at: [0, 0], values: [shownDice], size: 0.035, tick });
  }
  zones.push({ kind: 'cup', id: 'becher', at: [0.36, 0.14] });
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  /** Zielpunkt eines Zugs (für Greifen und Ziehen im 3D-Modus, #1458). */
  const targetAt = (s: number, k: number): number | null => {
    const dice = view.dice;
    if (dice === null) return null;
    const p = view.pieces[s]?.[k];
    if (!p) return null;
    if (p.area === 'home') return startTrackIndex(s, view.seats, board);
    if (p.area === 'track') {
      const next = p.index + dice;
      if (next < length) return (startTrackIndex(s, view.seats, board) + next) % length;
      const g = next - length;
      return g < PIECES_PER_PLAYER ? goalAt(s, g) : null;
    }
    const g = p.index + dice;
    return g < PIECES_PER_PLAYER ? goalAt(s, g) : null;
  };
  if (seat !== null)
    moves.forEach((m, i) => {
      // Aufgaben brauchen ihr eigenes Fenster; das gibt es nur in der 2D-Ansicht.
      if (isChargeMove(m)) return;
      if (m.type === 'roll') actions.push({ kind: 'roll', path: [{ zone: 'becher', at: 0 }], move: i });
      else if (m.type === 'move') {
        const from = { zone: 'brett', at: where(seat, m.pieceIndex) };
        const toAt = targetAt(seat, m.pieceIndex);
        if (toAt !== null) actions.push({ kind: 'move', path: [from, { zone: 'brett', at: toAt }], move: i });
        else actions.push({ kind: 'tap', path: [from], move: i });
      } else {
        actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
        buttons.push(describeMove(view, m));
      }
    });
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  return { zones, objects, actions };
}
