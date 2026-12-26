/**
 * Tischbeschreibung (Tisch-Baukasten S10, #973): das Raster aus Gangteilen (Gerade, Kurve, Abzweig als Zeichen, Rübe 🥕,
 * Maulwurf 🐭), die Hasen als Figuren, das Freiteil neben dem Brett. Ein Zug hat zwei Schritte: erst eine Schiebestelle am
 * Rand antippen (bei mehreren Drehungen folgt die Wahl als Knopf), dann das Ziel des Hasen antippen.
 */
import { routeActions, type PieceLook, type Route, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import { pushGeometry, tileMask, type MoleMove, type MoleState, type Tile } from './rules';

const GLYPH: Record<number, string> = { 1: '╵', 2: '╶', 4: '╷', 8: '╴', 3: '└', 6: '┌', 12: '┐', 9: '┘', 5: '│', 10: '─', 7: '├', 14: '┬', 13: '┤', 11: '┴', 15: '┼' };
const SEAT: PieceLook['color'][] = ['red', 'blue', 'yellow', 'green'];
const label = (t: Tile) => `${GLYPH[tileMask(t)] ?? '?'}${t.turnip ? '🥕' : ''}${t.mole ? '🐭' : ''}`;

export function table(view: MoleState, moves: readonly MoleMove[], seat: number | null): TableSpec {
  const n = view.size;
  const c = Math.min(0.07, 0.46 / n);
  const zones: Zone[] = [{ kind: 'grid', id: 'brett', cols: n, rows: n, cell: c, plate: [n * c + 0.03, n * c + 0.03], color: '#3f2a18', finish: {} }];
  // Letzter Schub: das eingeschobene Gangteil am Eingang der Reihe.
  const entry = view.lastPush ? pushGeometry(n, view.lastPush.side, view.lastPush.index).entry : null;
  const last = entry ? entry[0] * n + entry[1] : null;
  const objects: TableObject[] = view.cells.map((t, i) => ({ kind: 'tile', id: `gang-${t.id}`, spot: { zone: 'brett', at: i }, label: label(t), background: t.mole ? '#b8a890' : '#efe3c8', ...(last === i ? { mark: 'last' as const } : {}) }));
  view.cells.forEach((t, i) => {
    if (t.mole) objects.push({ id: `maulwurf-${t.id}`, shape: 'peg', model: 'mole-tunnels.maulwurf', color: 'grey', spot: { zone: 'brett', at: i } });
  });
  view.hares.forEach(([row, col], s) => objects.push({ id: `hase-${s}`, shape: 'peg', model: 'turnip-patch.hase', color: SEAT[s % SEAT.length]!, spot: { zone: 'brett', at: row * n + col } }));
  // Freiteil neben dem Brett.
  zones.push({ kind: 'points', id: 'frei', points: [[(n / 2 + 0.9) * c, 0]], lines: [], plate: [0, 0], cell: c });
  objects.push({ kind: 'tile', id: `frei-${view.spare.id}`, spot: { zone: 'frei', at: 0 }, label: label(view.spare), background: '#d8c8a0' });
  // Schiebestellen am Rand: nur die, an denen gerade geschoben werden darf.
  const pushes = [...new Map(moves.flatMap((m) => (m.type === 'push' ? [[`${m.side}:${m.index}`, m] as const] : []))).values()];
  const off = (n / 2 + 0.55) * c;
  const pos = (m: { side: string; index: number }): [number, number] => {
    const k = (m.index - (n - 1) / 2) * c;
    return m.side === 'top' ? [k, -off] : m.side === 'bottom' ? [k, off] : m.side === 'left' ? [-off, k] : [off, k];
  };
  zones.push({ kind: 'points', id: 'schub', points: pushes.map(pos), lines: [], plate: [0, 0], cell: c });
  const pushSpot = new Map(pushes.map((m, i) => [`${m.side}:${m.index}`, i] as const));
  const routes: Route[] = [];
  moves.forEach((m, i) => {
    if (m.type === 'push') routes.push({ path: [{ zone: 'schub', at: pushSpot.get(`${m.side}:${m.index}`)! }], move: i, label: describeMove(view, m) });
    else routes.push({ path: [{ zone: 'brett', at: m.to[0] * n + m.to[1] }], move: i, label: describeMove(view, m) });
  });
  const { actions, choices } = seat === null ? { actions: [], choices: null } : routeActions(routes, 'tap');
  if (choices) zones.push(choices);
  return { zones, objects, actions, hint: view.phase === 'push' ? 'Erst ein Gangteil einschieben' : 'Jetzt mit dem Hasen laufen', seating: { count: view.hares.length, me: seat } };
}
