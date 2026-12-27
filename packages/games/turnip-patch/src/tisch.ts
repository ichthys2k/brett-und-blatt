/**
 * Tischbeschreibung (Tisch-Baukasten S10, #973): der Hügel mit der Spirale aus 26 Feldern, die Hasen als Figuren (Wiese unten,
 * Rübe in der Mitte). Hüpfen = den Hasen antippen (stehen mehrere auf einem Feld, folgt die Wahl als Knopf); Karte ziehen ist ein
 * Knopf. Löcher der Drehrübe sind dunkel, die Fläche des Hügels grün.
 */
import { moveButtons, routeActions, type PieceLook, type Route, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { FIELD_POINTS, HILL_CENTER, MEADOW_CENTER, HOLE_FIELDS } from './board';
import { describeMove } from './describe';
import { MEADOW, OUT, TURNIP, type TurnipMove, type TurnipState } from './rules';

const SEAT: PieceLook['color'][] = ['red', 'blue', 'yellow', 'green'];
const S = 0.0009;
const at = (p: { x: number; y: number }): [number, number] => [(p.x - HILL_CENTER.x) * S, (p.y - 450) * S];

export function table(view: TurnipState, moves: readonly TurnipMove[], seat: number | null): TableSpec {
  // Punkte: 0 = Wiese, 1 … 26 = Felder, 27 = Rübe.
  const points: [number, number][] = [at(MEADOW_CENTER), ...FIELD_POINTS.map(at), at(HILL_CENTER)];
  const holes = new Set<number>(HOLE_FIELDS);
  const spots = points.map((_, i) => (i === 0 ? { color: '#8fbf5a' } : i === TURNIP ? { color: '#c9a227' } : holes.has(i) ? { color: '#2b1b10' } : { color: '#d9c7a2' }));
  const zones: Zone[] = [{ kind: 'points', id: 'acker', points, lines: [], plate: [0.8, 0.8], shape: 'round', color: '#6b8f3a', spots, cell: 0.04, finish: { felt: true } }];
  const spotOf = (field: number) => (field === MEADOW ? 0 : field === TURNIP ? 27 : field);
  const objects: TableObject[] = view.hares.flatMap((hares, s) => hares.flatMap((f, h) => (f === OUT ? [] : [{ id: `hase-${s}-${h}`, shape: 'peg' as const, model: 'turnip-patch.hase', color: SEAT[s % SEAT.length]!, owner: s, spot: { zone: 'acker', at: spotOf(f) } }])));
  const routes: Route[] = [];
  if (seat !== null) moves.forEach((m, i) => m.type === 'hop' && routes.push({ path: [{ zone: 'acker', at: spotOf(view.hares[seat]![m.hare]!) }], move: i, label: describeMove(view, m) }));
  const { actions, choices } = routeActions(routes, 'tap');
  if (choices) zones.push(choices);
  const { zone, actions: buttonActions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m), { skip: (m) => m.type === 'hop' });
  if (zone) zones.push(zone);
  return { zones, objects, actions: [...actions, ...buttonActions], hint: view.card ? `Gezogen: ${view.card}` : view.variant === 'mole' ? 'Maulwurf-Hügel wandert' : 'Drehrübe dreht sich' };
}
