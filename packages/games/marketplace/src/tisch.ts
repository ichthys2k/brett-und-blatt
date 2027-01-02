/**
 * Tischbeschreibung (Tisch-Baukasten S10, #973): der Ring aus 36 Feldern (Betriebe in der Farbe ihrer Besitzer), die
 * Spielfiguren darauf, Kassenstand und Meldung auf dem Schild. Bauen, Verkaufen, Verpfänden und andere Züge an einem Feld
 * heißen das Feld antippen (bei mehreren Möglichkeiten folgt die Wahl als Knopf); Würfeln, Kaufen, Bieten, Angebote und
 * alles Übrige sind Knöpfe mit Zugtext (mehr als acht blättern).
 */
import { isChargeMove, moveButtons, routeActions, type PieceLook, type Route, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { FIELD_COUNT, FIELD_ICONS, FIELD_NAMES, GUILDS, NEWS_TEXT, guildOf } from './board';
import { describeMove } from './describe';
import type { MarketMove, MarketView } from './rules';

const SEAT: PieceLook['color'][] = ['red', 'blue', 'yellow', 'green', 'purple', 'orange'];
const CSS = ['#a32a1c', '#1e5bb8', '#d9a400', '#2e7d32', '#7b2fa8', '#d9731a'];

export function table(view: MarketView, moves: readonly MarketMove[], seat: number | null): TableSpec {
  const points: [number, number][] = Array.from({ length: FIELD_COUNT }, (_, i): [number, number] => [Math.sin((2 * Math.PI * i) / FIELD_COUNT) * 0.33, -Math.cos((2 * Math.PI * i) / FIELD_COUNT) * 0.33]);
  const spots = view.owner.map((o, i) => ({ color: o >= 0 ? CSS[o % CSS.length]! : '#d9c7a2', ring: view.mortgaged[i] }));
  const zones: Zone[] = [{ kind: 'points', id: 'ring', points, lines: [], plate: [0.76, 0.76], shape: 'round', color: '#efe3c8', spots, cell: 0.052, finish: {} }];
  const objects: TableObject[] = view.players.flatMap((p, s) => (p.gone ? [] : [{ id: `figur-${s}`, shape: 'peg' as const, color: SEAT[s % SEAT.length]!, spot: { zone: 'ring', at: p.pos } }]));
  // Jedes Feld zeigt sein Zeichen in der Zunftfarbe; der Rand gehört dem Besitzer.
  for (let i = 0; i < FIELD_COUNT; i++) {
    const guild = guildOf(i);
    const o = view.owner[i]!;
    objects.push({
      kind: 'tile',
      id: `feld-${i}`,
      spot: { zone: 'ring', at: i },
      label: FIELD_ICONS[i]!,
      description: FIELD_NAMES[i]!,
      background: guild === null || guild < 0 ? '#fbf5e6' : GUILDS[guild]!.color,
      color: guild === null || guild < 0 ? '#1d1510' : GUILDS[guild]!.ink,
      ...(o >= 0 ? { ring: CSS[o % CSS.length]! } : {}),
    });
  }
  const news = view.news ? NEWS_TEXT[view.news] : null;
  zones.push({ kind: 'sign', id: 'kasse', lines: [...(news ? [news.title, news.text] : [`Runde ${view.round}`]), view.players.map((p, s) => `Platz ${s + 1}: ${p.cash} Taler`).join(' · ')], at: [0, -0.5] });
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
