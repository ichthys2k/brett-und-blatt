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

/** `board`: auf die Aufzugplattform treten, `lift`: mit ihr nach oben fahren (nur aufwärts). */
export type NavKind = 'walk' | 'climb' | 'board' | 'lift';

export interface NavEdge {
  a: string;
  b: string;
  kind: NavKind;
  /** Kennung der Tür (`map.doors`) bzw. `ausgang` für das Ausgangstor. */
  door?: string;
  /** Nur von `a` nach `b`. */
  oneWay?: true;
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

/*
 * Schule: Treppen und Leitern sind `climb`. Am Gittertor hängen `gtN` und `gtS` nur an ihrer Platte (`gtP1`, `gtP2`): Jeder
 * Weg durch das Tor führt also zuerst über den Zeitschalter. `liA` steht vor dem Aufzug, `liB`/`liT` auf der Plattform.
 */
const SCHULE_BASE = graph(
  {
    // Vorderer Pausenhof (Start)
    pW: [-15, 0, -1.6], pMW: [-8, 0, 2], pM: [-4, 0, 1], pO: [9, 0, 2], pOO: [16.5, 0, 0.5], pF: [9, 0, 8],
    // Leiter über die Hofmauer, hinterer Hof, Tor
    lzN: [9, 0, 10.05], lzNo: [9, 3.35, 10.05], lzSo: [9, 3.35, 12.15], lzS: [9, 0, 12.15],
    sO: [9, 0, 14], sM: [0, 0, 16], sW: [-10, 0, 15.5], ex: [0, 0, 22.3], ausgang: [0, 0, 27],
    // Fahrradschuppen (Winde) und Kletterturm (Winde)
    fE: [-12.5, 0, 18], fahrrad: [-18, 0, 18], bZu: [20, 0, 12.8], bF: [19, 0, 16], bO: [19, 3.5, 16], bD: [17.5, 3.4, 16], turm: [16, 3.4, 16],
    // Westseite und Feuerleiter aufs Dach
    wS: [-22, 0, -1.6], wF: [-22, 0, -6], wD: [-22, 0, -11], fireB: [-20.7, 0, -6], fireT: [-20.7, 8.1, -6], roofW: [-18, 8, -6], dach: [-14, 8, -12],
    // Flur, Eingang, Klassenraum A und Kohlenschacht in den Heizungskeller
    hallO: [-4, 0, -4], cW: [-18, 0, -11], cA: [-12, 0, -11], cM: [-4, 0, -11], cT: [4, 0, -11], cE: [6.5, 0, -11],
    kaIn: [-12, 0, -14], kaW: [-19.1, 0, -16], kTop: [-19.1, 0, -18.3], kbT: [-17.95, 0.2, -18.3], kbB: [-17.95, -3.6, -18.3], keller: [-10, -3.6, -18.5],
    // Gittertor mit Platten, Stromschalter, Aufzug
    gtP1: [-7.5, 0, 8.5], gtN: [0, 0, 9.4], gtS: [0, 0, 12.8], gtP2: [6, 0, 13.5], strom: [-6.8, 0, -7.4],
    liA: [6.4, 0, -18.6], liB: [6.4, 0.2, -20.4], liT: [6.4, 8, -20.4], liR: [6.4, 8, -18],
    // Treppenhaus, Hinterhof, Balkonleiter zum Musikraum
    th1: [4, 0, -13.8], th0: [1.2, 0, -13.8], th2: [5.4, 0, -16], th3: [5.4, 0, -18.8], thB: [3.6, 0, -20.5], bE: [3.6, 0, -25],
    bM: [-15, 0, -25], bW: [-22, 0, -25], muB: [-15, 0, -22.7], muT: [-15, 4.1, -22.7], muI: [-15, 4, -20.5],
    stO: [1.2, 4, -18.6], o1: [1.2, 4, -20.5], o2: [4, 4, -20.5], o3: [4, 4, -15], oT: [4, 4, -11], oM: [-4, 4, -11], oA: [-12, 4, -11], oD: [-12, 4, -15], musik: [-15, 4, -17],
    // Gasse und Turnhalle
    al: [9, 0, -11], alS: [9, 0, 0], gW: [11.5, 0, -11], g2: [16.5, 0, -10], gS: [16.5, 0, -4],
    glB: [22, 0, -16.35], glT: [22, 3.7, -16.35], gl: [22, 3.6, -18.5], empore: [15, 3.6, -19.5],
  },
  [
    'pW pMW pM pO pOO', 'pO pF lzN', 'pM pF', 'lzS sO sM ex', 'sM sW fE fahrrad', 'sO bZu bF', 'bD turm',
    'pW wS wF wD', 'wF fireB', 'roofW dach',
    'wD cW cA cM cT cE al', 'pM hallO cM', 'cA kaIn kaW kTop', 'kbB keller',
    'cT th1 th0', 'th1 th2 th3 thB bE', 'bE bM bW', 'bM muB', 'muI musik',
    'stO o1 o2 o3 oT oM oA oD musik',
    'al alS pO', 'al gW g2 gS pOO', 'g2 glB', 'gl empore',
    'bW wD',
    'pMW gtP1 pM', 'gtP1 gtN', 'gtS gtP2 sO', 'gtP2 sM', 'hallO strom', 'th2 liA', 'liR dach',
  ],
  ['lzN lzNo lzSo lzS', 'bF bO bD', 'fireB fireT roofW', 'kTop kbT kbB', 'muB muT muI', 'th0 stO', 'glB glT gl'],
  [['ex ausgang', 'ausgang'], ['gtN gtS', 'gittertor']],
);

const SCHULE_NAV: NavGraph = {
  nodes: SCHULE_BASE.nodes,
  edges: [
    ...SCHULE_BASE.edges,
    { a: 'liA', b: 'liB', kind: 'board' },
    { a: 'liB', b: 'liT', kind: 'lift', oneWay: true },
    { a: 'liT', b: 'liR', kind: 'climb', oneWay: true },
  ],
};

const GRAPHS: Record<string, NavGraph> = { burg: BURG_NAV, schule: SCHULE_NAV, testkarte: TEST_NAV };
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
      if (!edge.oneWay) links.get(edge.b)!.push({ to: edge.a, cost, edge });
    }
    linkCache.set(nav, links);
  }
  return links;
}

/** Alle Kanten, die von `id` weggehen. */
export const neighbours = (nav: NavGraph, id: string): readonly { to: string; edge: NavEdge }[] => linksOf(nav).get(id) ?? [];

export const edgeBetween = (nav: NavGraph, a: string, b: string): NavEdge | undefined => linksOf(nav).get(a)?.find((l) => l.to === b)?.edge;

/** Gewicht eines Schritts als Faktor auf seine Länge; null: gerade nicht benutzbar. */
export type NavWeight = (from: string, to: string, edge: NavEdge) => number | null;

/** Kürzester Weg von `from` nach `to` als Knotenfolge ohne den Start; null ohne Verbindung. Das Netz ist klein. */
export function route(nav: NavGraph, from: string, to: string, weight: NavWeight = () => 1): string[] | null {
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
      const factor = weight(at, link.to, link.edge);
      if (factor === null) continue;
      const d = dist.get(at)! + link.cost * factor;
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
