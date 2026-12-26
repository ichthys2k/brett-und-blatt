/**
 * Tischbeschreibung (Tisch-Baukasten S10, #973): 8 × 8 Felder, jeder Spieler mit acht Türmen in den acht Farben (Platz 0
 * als Türme, Platz 1 als Läufer). Ziehen = Turm greifen und aufs Ziel setzen; der Hinweis nennt die Farbe, die gezogen
 * werden muss. Aussetzen ist ein Knopf. Das Brett ist für Platz 1 gedreht.
 */
import type { PieceLook, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import { routeActions, moveButtons, type Route } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import { COLOR_NAMES, SIZE, type DragonTowersMove, type DragonTowersState } from './rules';

const COLOR: PieceLook['color'][] = ['orange', 'blue', 'purple', 'light', 'yellow', 'red', 'green', 'grey'];

export function table(view: DragonTowersState, moves: readonly DragonTowersMove[], seat: number | null): TableSpec {
  const flip = seat === 1;
  const at = (i: number) => (flip ? SIZE * SIZE - 1 - i : i);
  const zones: Zone[] = [{ kind: 'grid', id: 'brett', ...(flip ? { shared: { at: Array.from({ length: SIZE * SIZE }, (_, i) => SIZE * SIZE - 1 - i) } } : {}), cols: SIZE, rows: SIZE, cell: 0.05, plate: [SIZE * 0.05 + 0.04, SIZE * 0.05 + 0.04], color: '#3f2a18', checkered: ['#d9b98a', '#7a5130'], finish: {} }];
  const objects: TableObject[] = view.towers.flatMap((t, i) => (t ? [{ id: `turm-${i}-${t.seat}${t.color}`, shape: t.seat === 0 ? ('rook' as const) : ('bishop' as const), model: 'dragon-towers.turm', ...(t.seat === 1 ? { crowned: true } : {}), color: COLOR[t.color] ?? 'grey', spot: { zone: 'brett', at: at(i) }, ...(view.lastMove?.to === i ? { mark: 'last' as const } : {}) }] : []));
  const routes: Route[] = [];
  moves.forEach((m, i) => m.type === 'move' && routes.push({ path: [{ zone: 'brett', at: at(m.from) }, { zone: 'brett', at: at(m.to) }], move: i, label: describeMove(view, m) }));
  const { actions, choices } = seat === null ? { actions: [], choices: null } : routeActions(routes);
  if (choices) zones.push(choices);
  const { zone, actions: buttonActions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m), { skip: (m) => m.type === 'move' });
  if (zone) zones.push(zone);
  return { zones, objects, actions: [...actions, ...buttonActions], hint: view.required === null ? 'Freier erster Zug' : `Zu ziehen: Turm ${COLOR_NAMES[view.required]}` };
}
