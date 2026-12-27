/**
 * Tischbeschreibung (Tisch-Baukasten S10, #973): der Ring aus 36 Feldern (Betriebe in der Farbe ihrer Besitzer), die
 * Spielfiguren darauf, Kassenstand und Meldung auf dem Schild. Bauen, Verkaufen, Verpfänden und andere Züge an einem Feld
 * heißen das Feld antippen (bei mehreren Möglichkeiten folgt die Wahl als Knopf); Würfeln, Kaufen, Bieten, Angebote und
 * alles Übrige sind Knöpfe mit Zugtext (mehr als acht blättern).
 */
import { isChargeMove, moveButtons, routeActions, type PieceLook, type Route, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { FIELD_COUNT } from './board';
import { describeMove } from './describe';
import type { MarketMove, MarketView } from './rules';

const SEAT: PieceLook['color'][] = ['red', 'blue', 'yellow', 'green', 'purple', 'orange'];
const CSS = ['#a32a1c', '#1e5bb8', '#d9a400', '#2e7d32', '#7b2fa8', '#d9731a'];

export function table(view: MarketView, moves: readonly MarketMove[], seat: number | null): TableSpec {
  const points: [number, number][] = Array.from({ length: FIELD_COUNT }, (_, i): [number, number] => [Math.sin((2 * Math.PI * i) / FIELD_COUNT) * 0.3, -Math.cos((2 * Math.PI * i) / FIELD_COUNT) * 0.3]);
  const spots = view.owner.map((o, i) => ({ color: o >= 0 ? CSS[o % CSS.length]! : '#d9c7a2', ring: view.mortgaged[i] }));
  const zones: Zone[] = [{ kind: 'points', id: 'ring', points, lines: [], plate: [0.78, 0.78], shape: 'round', color: '#efe3c8', spots, cell: 0.04, finish: {} }];
  const objects: TableObject[] = view.players.flatMap((p, s) => (p.gone ? [] : [{ id: `figur-${s}`, shape: 'peg' as const, color: SEAT[s % SEAT.length]!, spot: { zone: 'ring', at: p.pos } }]));
  zones.push({ kind: 'sign', id: 'kasse', lines: [view.players.map((p, s) => `P${s + 1} ${p.cash}`).join(' · '), view.news ? `Meldung: ${view.news}` : `Runde ${view.round}`], at: [0, -0.5] });
  const routes: Route[] = [];
  moves.forEach((m, i) => {
    const field = (m as { field?: number | null }).field;
    if (typeof field === 'number' && field >= 0 && field < FIELD_COUNT) routes.push({ path: [{ zone: 'ring', at: field }], move: i, label: describeMove(view, m) });
  });
  const routed = new Set(routes.map((r) => r.move));
  const { actions, choices } = seat === null ? { actions: [], choices: null } : routeActions(routes, 'tap');
  if (choices) zones.push(choices);
  const { zone, actions: buttonActions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m), { skip: (m, i) => routed.has(i) || isChargeMove(m) });
  // Aufgaben brauchen ihr eigenes Fenster; das gibt es nur in der 2D-Ansicht.
  if (zone) zones.push(zone);
  return { zones, objects, actions: [...actions, ...buttonActions], hint: `Runde ${view.round}` };
}
