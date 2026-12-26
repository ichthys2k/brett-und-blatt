/**
 * Wegpunktnetz der Bots: reine Daten je Karte. Jede Kante ist eine gerade Strecke, die frei von Wänden ist (Prüfung:
 * `test/nav.test.ts`). `climb` sind Leitern, Kanten zum Hochziehen und das Übersteigen einer Kante; `door` ist eine Kante
 * durch eine Tür, die nur offen benutzbar ist. Abkürzungen der Parkour-Bewegung nutzen die Bots nicht.
 *
 * `schneegestoeber/nav` passt hier nicht: Das ist ein Höhenraster im Gelände, ohne Stockwerke, Leitern und Türen.
 */
import { distance, segmentHitsBox } from './geometry';
import type { FzBox, FzMap } from './map';
import type { Vec3 } from './types';

export type NavKind = 'walk' | 'climb';

export interface NavEdge {
  a: string;
  b: string;
  kind: NavKind;
  /** Kennung der Tür (`map.doors`) bzw. `ausgang` für das Ausgangstor. */
  door?: string;
}

export interface NavGraph {
  nodes: Record<string, Vec3>;
  edges: readonly NavEdge[];
}

/** Halbe Breite einer Figur beim Prüfen der Kanten (m). */
export const NAV_RADIUS = 0.25;
/** Geprüfte Höhen über dem Fußpunkt. */
const HEIGHTS = [0.2, 0.9, 1.5] as const;

/** Passt eine Figur in gerader Linie von `a` nach `b`, ohne eine Wand zu schneiden? */
export function walkClear(a: Vec3, b: Vec3, boxes: readonly FzBox[]): boolean {
  return boxes.every((box) => {
    const wide = { ...box, w: box.w + 2 * NAV_RADIUS, d: box.d + 2 * NAV_RADIUS };
    return HEIGHTS.every((h) => !segmentHitsBox([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], wide));
  });
}

/** Liegt unter dem Punkt (höchstens `drop` tiefer) eine Oberkante? */
export const supported = (p: Vec3, boxes: readonly FzBox[], drop = 0.5): boolean =>
  boxes.some((b) => Math.abs(p[0] - b.x) <= b.w / 2 && Math.abs(p[2] - b.z) <= b.d / 2 && b.y + b.h <= p[1] + 0.05 && b.y + b.h >= p[1] - drop);

/** Netz aus benannten Punkten und Ketten: `'a b c'` sind Laufkanten, `climb`/`door` werden je Kette gesetzt. */
function graph(nodes: Record<string, Vec3>, walk: readonly string[], climb: readonly string[] = [], doors: readonly [string, string][] = []): NavGraph {
  const chain = (kind: NavKind, door?: string) => (line: string): NavEdge[] => {
    const ids = line.split(' ');
    return ids.slice(1).map((b, i) => ({ a: ids[i]!, b, kind, ...(door ? { door } : {}) }));
  };
  return { nodes, edges: [...walk.flatMap(chain('walk')), ...climb.flatMap(chain('climb')), ...doors.flatMap(([line, door]) => chain('walk', door)(line))] };
}

const BURG_NAV = graph(
  {
    // Vorburg
    vW: [-12.2, 0, 12.5], vM: [0, 0, 8.5], vO: [8.5, 0, 8.5], vSW: [-5, 0, 14], vS: [0, 0, 15.6], vSO: [8.5, 0, 12.5], vPforte: [-14.5, 0, 15.5],
    // Tor und Brücke
    tor: [0, 0, 18.6], ausgang: [0, 0, 21.5],
    // Zwingermauer: Fallgatter und Leiter
    zS: [0, 0, 7], zN: [0, 0, 4.2],
    lzS: [8.5, 0, 6.65], lzSo: [8.5, 4.1, 6.65], lzNo: [8.5, 4.1, 4.55], lzN: [8.5, 0, 4.55],
    // Hof
    hM: [0, 0, 2], hW: [-5, 0, 2], hN: [-1, 0, -8], hNW: [-10, 0, -10], hNO: [8, 0, -10], hP: [0, 0, -14], hPW: [-6, 0, -14.5], hPO: [7.5, 0, -14],
    // Winde an der Felsnase
    fW: [-12, 0, -16], fN: [-14.5, 0, -27],
    // Bastion
    bF: [12.25, 0, 15], bO: [12.25, 2.8, 15], bD: [13.6, 2.8, 15], bW: [14.8, 2.8, 15], bZu: [10, 0, 12.5],
    // Turm
    tH: [-10.5, 0, 2], tF: [-10.5, 0, 0.65], t1o: [-10.5, 3.85, 0.65], t1: [-10.5, 3.8, -0.45],
    t1O: [-8, 3.8, -0.5], t1m: [-7.8, 3.8, -3], t1N: [-8, 3.8, -5.55], t2F: [-10.5, 3.8, -5.6], t2o: [-10.5, 7.65, -5.6], t2: [-10.5, 7.6, -4.6],
    t2O: [-8.9, 7.6, -4.55], t3F: [-8.9, 7.6, -3], t3o: [-8.9, 11.45, -3], turm: [-10.5, 11.4, -3],
    // Kapellendach
    kW: [8, 0, -10], kF: [12, 0, -8.85], kO: [12, 4.45, -8.85], kD: [12, 4.4, -7.6], kapelle: [11, 4.4, -6],
    // Saal, Dach, Altan
    sT: [0, 0, -15], sM: [0, 0, -18], sF: [6.95, 0, -18], sO: [6.95, 5.05, -18], sD: [5, 5, -18], d1: [5, 5, -21], d2: [3, 5, -27], d3: [0, 5, -28], altan: [0, 5, -30.6],
    // Graben, Längsgang, Keller, Quergang
    gH: [-14.5, 0.2, 18.45], gF: [-14.5, -4, 18.45], gW: [-14.5, -4, 21.5], gM: [-2, -4, 19.2], gE: [0, -4, 19],
    gang: [0, -4, 14], gK: [0, -4, 5.5], keller1: [-3, -4, 5.5], keller: [-8.5, -4, 7.5],
    q0: [0, -4, -6.5], qW: [-14, -4, -6.5], qO: [14, -4, -6.5],
  },
  [
    'vW vSW vS vM vO vSO vS', 'vSW vM', 'vPforte vSW', 'vW vPforte',
    'vM zS', 'vO lzS', 'vSO bZu bF', 'vO bZu',
    'bD bW',
    'zN hM', 'lzN hM', 'hM hW', 'hW tH', 'hM hN hP', 'hN hNW', 'hN hNO', 'hM hNO', 'hNW hPW hP', 'hNO hPO hP', 'tH tF',
    'hNW fW fN',
    'hNO kW kF', 'kD kapelle',
    't1 t1O t1m t1N t2F', 't2 t2O t3F',
    'hP sT sM sF', 'sD d1 d2 d3 altan',
    'gF gW gM gE gang gK keller1 keller', 'gK q0 qW', 'q0 qO',
  ],
  [
    'lzS lzSo lzNo lzN', 'bF bO bD',
    'tF t1o t1', 't2F t2o t2', 't3F t3o turm',
    'kF kO kD', 'sF sO sD',
    'vPforte gH gF',
  ],
  [['zS zN', 'zeittor'], ['vS tor', 'ausgang'], ['tor ausgang', 'ausgang']],
);

const TEST_NAV = graph(
  {
    sW: [-10, 0, 6], sM: [0, 0, 6], sO: [10, 0, 6], sOO: [16, 0, 11],
    tS: [10, 0, 2], tN: [10, 0, -2],
    nO: [10, 0, -3], nM: [0, 0, -3], nW: [-10, 0, -3], eule: [-16, 0, -11], ausgang: [0, 0, -14],
    pF: [10.3, 0, -9], pO: [10.3, 3.1, -9], pD: [11.8, 3.1, -9], turm: [14, 3, -9],
  },
  ['sW sM sO sOO', 'sO tS', 'tN nO nM nW eule', 'nM ausgang', 'eule ausgang', 'nO pF'],
  ['pF pO pD turm'],
  [['tS tN', 'zeittor']],
);

const GRAPHS: Record<string, NavGraph> = { burg: BURG_NAV, testkarte: TEST_NAV };
export const navOf = (map: FzMap): NavGraph => GRAPHS[map.id] ?? BURG_NAV;

interface Link {
  to: string;
  cost: number;
  edge: NavEdge;
}

const linkCache = new WeakMap<NavGraph, Map<string, Link[]>>();

function linksOf(nav: NavGraph): Map<string, Link[]> {
  let links = linkCache.get(nav);
  if (!links) {
    links = new Map(Object.keys(nav.nodes).map((id) => [id, []]));
    for (const edge of nav.edges) {
      // Klettern dauert länger; das Zeittor kann gerade zu sein.
      const cost = distance(nav.nodes[edge.a]!, nav.nodes[edge.b]!) * (edge.kind === 'climb' ? 1.8 : 1) + (edge.door && edge.door !== 'ausgang' ? 6 : 0);
      links.get(edge.a)!.push({ to: edge.b, cost, edge });
      links.get(edge.b)!.push({ to: edge.a, cost, edge });
    }
    linkCache.set(nav, links);
  }
  return links;
}

export const edgeBetween = (nav: NavGraph, a: string, b: string): NavEdge | undefined => linksOf(nav).get(a)?.find((l) => l.to === b)?.edge;

/** Kürzester Weg von `from` nach `to` als Knotenfolge ohne den Start; null ohne Verbindung. Das Netz ist klein. */
export function route(nav: NavGraph, from: string, to: string): string[] | null {
  const links = linksOf(nav);
  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, string>();
  const open = new Set([from]);
  while (open.size) {
    let at = '';
    for (const id of open) if (!at || dist.get(id)! < dist.get(at)!) at = id;
    open.delete(at);
    if (at === to) break;
    for (const link of links.get(at) ?? []) {
      const d = dist.get(at)! + link.cost;
      if (d >= (dist.get(link.to) ?? Infinity)) continue;
      dist.set(link.to, d);
      prev.set(link.to, at);
      open.add(link.to);
    }
  }
  if (!dist.has(to)) return null;
  const path: string[] = [];
  for (let id = to; id !== from; id = prev.get(id)!) path.unshift(id);
  return path;
}

/** Nächster Knoten zu einem Punkt, Höhenunterschiede zählen mehrfach (anderes Stockwerk). */
export function nearestNode(nav: NavGraph, pos: Vec3, usable: (p: Vec3) => boolean = () => true): string {
  let best = '';
  let score = Infinity;
  for (const [id, p] of Object.entries(nav.nodes)) {
    const d = Math.hypot(p[0] - pos[0], p[2] - pos[2]) + 4 * Math.abs(p[1] - pos[1]);
    if (d < score && usable(p)) [best, score] = [id, d];
  }
  return best || nearestNode(nav, pos);
}
