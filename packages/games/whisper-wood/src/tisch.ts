/**
 * Tischbeschreibung (Tisch-Baukasten S10, #973): das Wegenetz mit Dorf, Schloss, Kreuzungen und den 13 Bäumen (Plättchen mit
 * dem, was man dort gesehen hat), die Hasen als Figuren. Ziehen, zaubern und melden heißt das Ziel antippen; führen mehrere
 * Züge dorthin (Würfel, Zauber, Meldung), folgt die Wahl als Knopf. Würfeln, Weiter und Warten sind Knöpfe.
 */
import { signImageLines, moveButtons, routeActions, type PieceLook, type Route, type TableObject, type TableSpec, type Zone, tableQuestion } from '@brett-und-blatt/engine';
import { CASTLE, NODES } from './board';
import { describeMove } from './describe';
import { HIDDEN, itemClue, itemLabel, type WoodMove, type WoodState } from './rules';

const SEAT: PieceLook['color'][] = ['red', 'blue', 'yellow', 'green', 'purple', 'orange'];
const S = 0.0005;

export function table(view: WoodState, moves: readonly WoodMove[], seat: number | null): TableSpec {
  const points: [number, number][] = NODES.map((n) => [(n.x - 500) * S, (n.y - 700) * S]);
  const spots = NODES.map((n) => ({ color: n.kind === 'village' ? '#8fbf5a' : n.kind === 'castle' ? '#c9a227' : n.kind === 'junction' ? '#d9c7a2' : '#b9a98a' }));
  const zones: Zone[] = [{ kind: 'points', id: 'wald', points, lines: [], plate: [0.62, 0.8], color: '#3f5f2a', spots, cell: 0.05, finish: { felt: true } }];
  const objects: TableObject[] = [];
  const nodeOfTree = (tree: number) => NODES.findIndex((n) => n.tree === tree);
  view.trees.forEach((item, tree) => {
    const node = nodeOfTree(tree);
    if (node < 0) return;
    const known = item ?? view.known[seat ?? 0]?.[tree] ?? null;
    objects.push({ kind: 'tile', id: `baum-${tree}-${view.found[tree] ? 'g' : 'v'}`, spot: { zone: 'wald', at: node }, label: known ? itemLabel(view, known) : '🌳', background: view.found[tree] ? '#d8e8c0' : '#9fc07a', color: '#1d1510' });
  });
  view.pos.forEach((node, s) => objects.push({ id: `hase-${s}`, shape: 'peg', color: SEAT[s % SEAT.length]!, spot: { zone: 'wald', at: node } }));
  const wish = view.wishes[0];
  zones.push({ kind: 'sign', id: 'wunsch', lines: [wish && wish !== HIDDEN ? `Gesucht: ${itemClue(view, wish)}` : 'Wunschkarte', ...signImageLines(wish && wish !== HIDDEN ? view.ownItems?.[wish]?.clueImage : undefined), view.dice ? `Würfel: ${view.dice.join(' und ')}` : ''].filter(Boolean), at: [0, -0.46] });
  const routes: Route[] = [];
  const target = (m: WoodMove): number | null => (m.type === 'step' ? m.to : m.type === 'guess' ? nodeOfTree(m.tree) : m.type === 'magic' ? (m.kind === 'castle' ? CASTLE : m.kind === 'tree' ? nodeOfTree(m.tree) : null) : null);
  moves.forEach((m, i) => {
    const node = target(m);
    if (node !== null && node >= 0) routes.push({ path: [{ zone: 'wald', at: node }], move: i, label: describeMove(view, m) });
  });
  const routed = new Set(routes.map((r) => r.move));
  const { actions, choices } = seat === null ? { actions: [], choices: null } : routeActions(routes, 'tap');
  if (choices) zones.push(choices);
  const { zone, actions: buttonActions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m), { skip: (_m, i) => routed.has(i) });
  if (zone) zones.push(zone);
  return { zones, objects, actions: [...actions, ...buttonActions], ...tableQuestion('', { image: wish && wish !== HIDDEN ? view.ownItems?.[wish]?.clueImage : undefined }), hint: `Runde ${view.round} · Karten bis zum Sieg: ${view.target}` };
}
