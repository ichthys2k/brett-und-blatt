/**
 * Tischbeschreibung (Tisch-Baukasten S10, #973): ein Berg mit der Spirale aus 26 Feldern, Klappen über den Löchern
 * (offen nach Stellung der Drehscheibe), oben die Riesenrübe, die sich mitdreht; im Maulwurfspiel Erdhügel und Zaunpfähle.
 * Hüpfen = den Hasen antippen (stehen mehrere auf einem Feld, folgt die Wahl als Knopf); Karte ziehen ist ein Knopf.
 */
import { moveButtons, routeActions, type HillSpec, type PieceLook, type Route, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { FIELD_POINTS, HILL_CENTER, HOLE_FIELDS } from './board';
import { describeMove } from './describe';
import { FENCE_POSTS, MEADOW, OUT, TURNIP, hillField, holesOpen, type TurnipMove, type TurnipState } from './rules';

const SEAT: PieceLook['color'][] = ['red', 'blue', 'yellow', 'green'];
/** Meter je Bildpunkt des Spielbretts; die Hügelmitte des Bretts ist die Mitte des Bergs. */
const S = 0.00105;
const at = (p: { x: number; y: number }): [number, number] => [(p.x - HILL_CENTER.x) * S, (p.y - HILL_CENTER.y) * S];
/** Wiese vorn am Fuß, Rübe auf der Kuppe; die Hasen stehen vor ihr. */
const MEADOW_AT: [number, number] = [0, 0.4];
/** Startplätze auf der Wiese: je Platz eine Gruppe links und rechts vom Weg, je Hase ein eigener Fleck. */
const startAt = (seat: number, hare: number): [number, number] => {
  const w = Math.PI / 2 + [0.36, -0.36, 0.84, -0.84][seat % 4]! + (hare - 1) * 0.15;
  const r = 0.405 - (hare % 2) * 0.022;
  return [Math.cos(w) * r, Math.sin(w) * r];
};
const TURNIP_AT: [number, number] = [0, -0.03];
const GOAL_AT: [number, number] = [0, 0.065];

export function table(view: TurnipState, moves: readonly TurnipMove[], seat: number | null): TableSpec {
  // Punkte: 0 = Anfang des Wegs, 1 … 26 = Felder, 27 = Rübe, ab 28 die Startplätze der Hasen.
  const points: [number, number][] = [MEADOW_AT, ...FIELD_POINTS.map(at), GOAL_AT, ...view.hares.flatMap((hares, s) => hares.map((_, h) => startAt(s, h)))];
  const perSeat = view.hares[0]?.length ?? 0;
  const open = holesOpen(view);
  const mole = view.variant === 'mole';
  const hill: HillSpec = {
    foot: 0.365,
    top: 0.09,
    height: 0.19,
    path: points.slice(0, TURNIP + 1).map((_, i) => i),
    doors: mole ? [] : HOLE_FIELDS.map((f) => ({ at: f, open: open.includes(f) })),
    mounds: mole ? [{ at: hillField(view), size: 1 }, { at: hillField(view, 1), size: 0.5 }] : [],
    posts: mole ? FENCE_POSTS.filter((p) => p !== MEADOW) : [],
    turnip: { at: TURNIP_AT, turned: view.turned },
  };
  const zones: Zone[] = [{ kind: 'points', id: 'acker', points, lines: [], plate: [0.9, 0.9], shape: 'round', cell: 0.04, hill }];
  const spotOf = (field: number, s: number, h: number) => (field === MEADOW ? TURNIP + 1 + s * perSeat + h : field);
  const objects: TableObject[] = view.hares.flatMap((hares, s) => hares.flatMap((f, h) => (f === OUT ? [] : [{ id: `hase-${s}-${h}`, shape: 'peg' as const, model: 'turnip-patch.hase', color: SEAT[s % SEAT.length]!, owner: s, spot: { zone: 'acker', at: spotOf(f, s, h) } }])));
  const routes: Route[] = [];
  if (seat !== null) moves.forEach((m, i) => m.type === 'hop' && routes.push({ path: [{ zone: 'acker', at: spotOf(view.hares[seat]![m.hare]!, seat, m.hare) }], move: i, label: describeMove(view, m) }));
  const { actions, choices } = routeActions(routes, 'tap');
  if (choices) zones.push(choices);
  const { zone, actions: buttonActions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m), { skip: (m) => m.type === 'hop' });
  if (zone) zones.push(zone);
  return { zones, objects, actions: [...actions, ...buttonActions], hint: view.card ? `Gezogen: ${view.card}` : view.variant === 'mole' ? 'Maulwurf-Hügel wandert' : 'Drehrübe dreht sich' };
}
