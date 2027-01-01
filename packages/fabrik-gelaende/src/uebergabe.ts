/*
 * Bänder über den Rand eines Bauplatzes (#2577, Plan `docs/plaene/fabrik/grundriss.md`, E4). Zwei Plätze sind im Rechenkern zwei
 * getrennte Raster, dazwischen liegt ein Streifen von 8 m. Ein Band hinüber besteht aus drei Dingen: am Rand ein Abgang
 * (`handover-out`), genau gegenüber eine Ankunft (`handover-in`) und dazwischen eine Linie mit dem Fahrzeug „Band“.
 *
 * Gemerkt werden nur die beiden Übergaben; sie sind auf eine Ware eingestellt. Die Linie folgt daraus (`weave`): Stehen sich zwei
 * passende gegenüber, gibt es sie, fehlt eine, endet sie. So stimmt sie nach „Zurück“, nach der Rücknahme der Leitung und nach
 * dem Laden von selbst. Rein, ohne React, three und DOM; nur ganze Zahlen, damit alle Geräte dasselbe bauen.
 */
import {
  BUILDING, MAX_RISE, WARES, applyFactoryCommand, bandSpec, checkEdit, heightOf, isBand, isHandover, neighbour,
  type BuildingNode, type Dir, type Edit, type Plot, type Route,
} from '@brett-und-blatt/fabrik';
import { beltEdit, isLooseEnd, planBelt, plotAfter, shortestPath, waresInto } from '@brett-und-blatt/fabrik/plan';
import { CELL_M, TILE_CELLS } from '@brett-und-blatt/gelaende';
import { GRUENDE } from './echazwerk/zug';
import { NEW_EDGE_BANDS } from './edgeBands';
import type { Area, Hill } from './hill';

const [OUT, IN] = [BUILDING['handover-out'], BUILDING['handover-in']];
/** Breite des Streifens zwischen zwei Bauflächen in Feldern: auf jeder Seite zwei Geländepunkte. */
export const GAP = 4 * CELL_M;
/** So viele Bänder über Ränder trägt ein Spielstand. Startwert: Jedes hält bis zu zwölf Fahrten im Stand. */
export const MAX_BANDS = 48;

export const ONE_WARE = 'Über den Rand geht auf einem Band erst eine Ware.';
const NO_WARE = 'Hier kommt noch keine Ware an. Fang das Band bei einer Quelle oder Werkstatt an. Ein leeres Lager stellst du zuerst auf eine Ware ein.';
const CORNER = 'An der Ecke geht es nicht hinüber. Geh ein Feld von ihr weg.';
const TAKEN_THERE = 'Drüben ist an dieser Stelle kein Platz. Versuch es ein Stück weiter.';
const NO_PLOT = 'Hier liegt drüben kein Bauplatz.';
const SWITCHED_OFF = 'Neue Bänder über den Rand sind gerade abgeschaltet.';
const TOO_MANY = `Mehr als ${MAX_BANDS} Bänder über Ränder gehen nicht.`;
const TOO_STEEP = 'Zwischen den beiden Plätzen ist es hier zu steil für ein Band.';
export const START_EARLIER = 'Fang das Band ein Stück vor dem Rand an.';
const NO_WAY = 'Da führt kein freier Weg hin.';

type Places = readonly { readonly area: Area; readonly site: Hill['site'] }[];

/** Zeigt ein Randfeld nach draußen? -1 mitten auf dem Platz und an den Ecken. */
function facing({ side }: Area, cell: number): Dir | -1 {
  const [x, y] = [cell % side, Math.floor(cell / side)];
  const dirs = ([x === side - 1, y === side - 1, x === 0, y === 0] as const).flatMap((at, dir) => (at ? [dir as Dir] : []));
  return dirs.length === 1 ? dirs[0]! : -1;
}

const STEP = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

/** Die Stelle genau gegenüber, in Metern der Welt (linke obere Ecke des Felds); `null` mitten auf dem Platz und an den Ecken. */
export function beyond(area: Area, cell: number): { x: number; z: number } | null {
  const dir = facing(area, cell);
  if (dir < 0) return null;
  const [dx, dz] = STEP[dir as Dir];
  return { x: area.corner.x + (cell % area.side) + dx * (GAP + 1), z: area.corner.z + Math.floor(cell / area.side) + dz * (GAP + 1) };
}

/** Feld dieser Stelle auf dem Platz, -1 daneben. */
export function cellAt({ corner, side }: Pick<Area, 'corner' | 'side'>, { x, z }: { x: number; z: number }): number {
  const [a, b] = [Math.floor(x - corner.x), Math.floor(z - corner.z)];
  return a < 0 || b < 0 || a >= side || b >= side ? -1 : b * side + a;
}

/** Platz und Feld genau gegenüber, falls dort schon ein Platz ist. */
export function opposite(hills: Places, area: number, cell: number): { area: number; cell: number } | null {
  const spot = beyond(hills[area]!.area, cell);
  if (!spot) return null;
  for (const [n, hill] of hills.entries()) {
    const there = n === area ? -1 : cellAt(hill.area, spot);
    if (there >= 0) return { area: n, cell: there };
  }
  return null;
}

/** Kachel einer Stelle, und ob dort gebaut würde (nicht auf dem Streifen ringsum). */
export function tileAt(x: number, z: number): { tx: number; tz: number; inside: boolean } {
  const size = TILE_CELLS * CELL_M;
  const [tx, tz] = [Math.floor(x / size), Math.floor(z / size)];
  const [a, b] = [x - tx * size, z - tz * size];
  return { tx, tz, inside: Math.min(a, b) >= GAP / 2 && Math.max(a, b) < size - GAP / 2 };
}

// ---------------------------------------------------------------- Planen

/** Ein Band hinüber: in `from` der Weg bis zum Randfeld, drüben (`on`) der Weg von der Ankunft weiter. Ziffern wie im Zug `belt`. */
export interface Crossing {
  from: number;
  way: string;
  on: string;
}
export interface CrossingPlan {
  ware: number;
  /** Änderung am Platz, von dem das Band kommt, und am anderen. */
  out: Edit;
  in: Edit;
  /** Felder des Bands auf beiden Plätzen, die Übergaben eingeschlossen. */
  cells: { out: number[]; in: number[] };
}

/** Die Felder eines Wegs; `null`, wenn er hinausführt oder sich kreuzt. */
function walk(plot: Plot, from: number, way: string): number[] | null {
  const path = [from];
  for (const step of way) path.push(neighbour(path.at(-1)!, Number(step), plot.width, plot.height));
  return path.some((cell) => cell < 0) || new Set(path).size < path.length ? null : path;
}
export const wayOf = (path: readonly number[], side: number): string =>
  path.slice(1).map((cell, i) => ({ 1: 0, [side]: 1, [-1]: 2, [-side]: 3 })[cell - path[i]!]).join('');

const names = (wares: readonly number[]): string => {
  const list = wares.map((ware) => WARES[ware]!.name);
  return list.length > 1 ? `${list.slice(0, -1).join(', ')} und ${list.at(-1)!}` : list.join('');
};

/** Setzt die Übergabe auf das Feld und zieht das Band von dort oder dorthin. */
function withHandover(hill: Hill, type: number, path: readonly number[], at: number): { edit: Edit; after: Plot } | string {
  const trouble = hill.beltTrouble(path.filter((cell) => !hill.site.owner[cell]));
  if (trouble) return trouble;
  const plot = hill.plot(false);
  const end: Edit = { lanes: plot.lanes[at * 2] ? [[at * 2, 0]] : [], addBuildings: [{ id: plot.nextBuilding, type, at, recipe: -1, filter: -1 }] };
  const placed = plotAfter(plot, end);
  if (typeof placed === 'string') return GRUENDE[placed];
  if (path.length === 1) return { edit: end, after: placed };
  const ground: Plot = { ...placed, nextBuilding: placed.nextBuilding + 1 };
  const plan = planBelt(ground, {
    allowed: () => true,
    build: (parts) => {
      const next = plotAfter(ground, beltEdit(ground, parts));
      return typeof next === 'string' ? null : next;
    },
  }, path);
  if (!plan.belt || plan.reason) return plan.reason ?? GRUENDE.unknown;
  const belt = beltEdit(ground, plan.belt);
  const edit: Edit = { lanes: [...end.lanes!, ...belt.lanes!], addBuildings: [...end.addBuildings!, ...belt.addBuildings!] };
  const after = plotAfter(plot, edit);
  return typeof after === 'string' ? GRUENDE[after] : { edit, after };
}

const sorted = (edit: Edit, ware: number): Edit =>
  ({ ...edit, addBuildings: edit.addBuildings!.map((b) => (isHandover({ id: b.type }) ? { ...b, filter: ware } : b)) });

/** Plant das Band auf beiden Plätzen, wie sie jetzt sind, oder nennt den Grund. Ändert nichts. */
export function planCrossing(from: Hill, to: Hill, { from: start, way, on }: Crossing): CrossingPlan | string {
  const plot = from.plot(false);
  const path = walk(plot, start, way);
  if (!path) return GRUENDE.unknown;
  const edge = path.at(-1)!;
  const spot = beyond(from.area, edge);
  if (!spot) return CORNER;
  const owner = plot.buildings.get(plot.owner[edge]!);
  if (owner) return isHandover(owner.type) ? 'Hier führt schon ein Band hinüber. Zieh das neue ein Feld daneben.' : 'Lass am Rand ein Feld frei, dort geht das Band hinüber.';
  const lane = edge * 2;
  if (plot.lanes[lane + 1] || (plot.lanes[lane] && !isLooseEnd(plot, lane))) return 'Am Rand liegt schon eine Bahn. Zieh das Band daneben hinüber.';
  if (path.length === 1 && !plot.lanes[lane]) return START_EARLIER;

  const there = to.plot(false);
  const entry = cellAt(to.area, spot);
  if (entry < 0) return NO_PLOT;
  if (there.owner[entry] || there.lanes[entry * 2] || there.lanes[entry * 2 + 1] || there.blocked[entry]) return TAKEN_THERE;
  const onward = walk(there, entry, on);
  if (!onward) return GRUENDE.unknown;
  // Auf jedem Meter darf ein Band höchstens so viel steigen wie eine Bahn von Feld zu Feld.
  if (Math.abs(heightOf(from.site, edge) - heightOf(to.site, entry)) > MAX_RISE * (GAP + 1)) return TOO_STEEP;

  const near = withHandover(from, OUT, path, edge);
  if (typeof near === 'string') return near;
  const wares = waresInto(near.after, near.after.owner[edge]!);
  if (wares.length === 0) return NO_WARE;
  if (wares.length > 1) return `${ONE_WARE} Hier kämen ${names(wares)} an. Trenn sie vorher, etwa mit einer Sortierweiche, und zieh für jede ein eigenes Band hinüber.`;
  const ware = wares[0]!;
  const far = withHandover(to, IN, onward, entry);
  if (typeof far === 'string') return far;
  const [out, into] = [sorted(near.edit, ware), sorted(far.edit, ware)];
  const mixed = mixedBy(from, out) ?? mixedBy(to, into);
  return mixed ?? { ware, out, in: into, cells: { out: path, in: onward } };
}

/** Brächte dieser Umbau eine zweite Ware auf ein Band, das über den Rand geht? Dann der Grund. */
export function mixedBy(hill: Hill, edit: Edit): string | null {
  const plot = hill.plot(false);
  const outs = [...plot.buildings.values(), ...(edit.addBuildings ?? []).map((b) => ({ ...b, type: { id: b.type } }))].filter((b) => b.type.id === OUT);
  if (outs.length === 0) return null;
  const after = plotAfter(plot, edit);
  if (typeof after === 'string') return null;
  for (const { id, filter = -1 } of outs as { id: number; filter?: number }[]) {
    const before = plot.buildings.has(id) ? waresInto(plot, id) : [];
    const wrong = waresInto(after, id).filter((ware) => ware !== filter && !before.includes(ware));
    if (wrong.length > 0) return `${ONE_WARE} Dieses trägt ${WARES[filter]?.name ?? 'schon etwas anderes'}. Zieh für ${names(wrong)} ein eigenes daneben.`;
  }
  return null;
}

/**
 * Sucht den Weg hinüber: von `path` (dem gezogenen Weg, oder nur seinem Anfang) bis zum Feld `goal` drüben. Gezogenes, das schon
 * gegenüber endet, bleibt, wie es ist. Nur für das Gerät, das baut.
 */
export function crossingTo(from: Hill, to: Hill, path: readonly number[], goal: number): Crossing | string {
  const start = path[0]!;
  const { side, corner } = from.area;
  const meets = (cell: number): number => {
    const spot = beyond(from.area, cell);
    return spot ? cellAt(to.area, spot) : -1;
  };
  const edges: number[] = [];
  if (meets(path.at(-1)!) >= 0) edges.push(path.at(-1)!);
  else {
    // Geradeaus vom Start aus oder auf der Höhe des Ziels; so knickt das Band höchstens auf einer Seite ab.
    const [x, y] = [start % side, Math.floor(start / side)];
    const [gx, gy] = [to.area.corner.x - corner.x + (goal % to.area.side), to.area.corner.z - corner.z + Math.floor(goal / to.area.side)];
    const inside = (n: number): number => Math.min(side - 2, Math.max(1, n));
    for (const a of [y, gy].map(inside)) edges.push(a * side + side - 1, a * side);
    for (const a of [x, gx].map(inside)) edges.push((side - 1) * side + a, a);
  }
  const [plotA, plotB] = [from.plot(false), to.plot(false)];
  let reason: string | null = null;
  for (const edge of edges) {
    const entry = meets(edge);
    if (entry < 0) continue;
    const near = edge === path.at(-1) ? path : shortestPath(plotA, start, edge);
    const far = entry === goal ? [entry] : shortestPath(plotB, entry, goal);
    if (!near || !far) {
      reason ??= NO_WAY;
      continue;
    }
    const crossing = { from: near[0]!, way: wayOf(near, side), on: wayOf(far, to.area.side) };
    const plan = planCrossing(from, to, crossing);
    if (typeof plan !== 'string') return crossing;
    reason ??= plan;
  }
  return reason ?? CORNER;
}

// ---------------------------------------------------------------- Die Linien dazu

const partnerOf = (hills: Places, area: number, b: Pick<BuildingNode, 'type' | 'at' | 'filter'>): { area: number; b: BuildingNode } | null => {
  const there = opposite(hills, area, b.at);
  const other = there && hills[there.area]!.site.buildings.get(hills[there.area]!.site.owner[there.cell]!);
  return there && other && other.type.id === (b.type.id === OUT ? IN : OUT) && other.filter === b.filter ? { area: there.area, b: other } : null;
};

/** Bringt die Linien in Einklang mit den Übergaben. Nach jedem Umbau, auf allen Geräten an derselben Stelle der Reihe. */
export function weave({ hills }: { hills: readonly Hill[] }): void {
  const factory = hills[0]!.ort.factory;
  hills.forEach(({ site }, area) => {
    const outs = [...site.buildings.values()].filter((b) => b.type.id === OUT).sort((a, b) => a.id - b.id);
    const bands = [...site.routes.values()].filter((route) => isBand(route) && !route.closed);
    if (outs.length + bands.length === 0) return;
    const kept = new Set<number>();
    for (const route of bands) {
      const from = outs.find((b) => b.id === route.from);
      const to = from && partnerOf(hills, area, from);
      const fits = to && hills[to.area]!.site.id === route.to && to.b.id === route.stop && from.filter === route.ware && !kept.has(from.id);
      if (fits) kept.add(from.id);
      else applyFactoryCommand(factory, { site: site.id, command: { kind: 'unroute', id: route.id } });
    }
    for (const from of outs) {
      const to = kept.has(from.id) ? null : partnerOf(hills, area, from);
      if (to) applyFactoryCommand(factory, { site: site.id, command: { kind: 'route', route: bandSpec({ to: hills[to.area]!.site.id, ware: from.filter, from: from.id, stop: to.b.id }) } });
    }
  });
}

/** Die anderen Enden der Bänder, die auf diesen Feldern beginnen oder ankommen: Wer eines abreißt, nimmt beide weg. */
export function otherEnds(hills: Places, area: number, cells: readonly number[]): Map<number, number[]> {
  const { site } = hills[area]!;
  const ends = new Map<number, number[]>();
  for (const id of new Set(cells.map((cell) => site.owner[cell]!))) {
    const b = site.buildings.get(id);
    const other = b && isHandover(b.type) ? partnerOf(hills, area, b) : null;
    if (other) ends.set(other.area, [...(ends.get(other.area) ?? []), other.b.at]);
  }
  return ends;
}

/** Ein Teil eines Umbaus über mehrere Plätze. */
export interface Part {
  area: number;
  edit: Edit;
}

/** Der Umbau zum Zug: erst alles prüfen, dann ist jeder Teil für sich anwendbar. */
export function crossingParts(hills: readonly Hill[], area: number, crossing: Crossing): Part[] | string {
  if (!NEW_EDGE_BANDS) return SWITCHED_OFF;
  const hill = hills[area]!;
  const path = walk(hill.plot(false), crossing.from, crossing.way);
  if (!path) return GRUENDE.unknown;
  if (!beyond(hill.area, path.at(-1)!)) return CORNER;
  const there = opposite(hills, area, path.at(-1)!);
  if (!there) return NO_PLOT;
  if (bandsOf(hills).length >= MAX_BANDS) return TOO_MANY;
  const plan = planCrossing(hill, hills[there.area]!, crossing);
  return typeof plan === 'string' ? plan : [{ area, edit: plan.out }, { area: there.area, edit: plan.in }];
}

/** Wendet alle Teile an oder keinen. */
export function applyParts(hills: readonly Hill[], parts: readonly Part[]): string | null {
  for (const { area, edit } of parts) {
    const trouble = checkEdit(hills[area]!.plot(false), edit);
    if (trouble) return GRUENDE[trouble];
  }
  for (const { area, edit } of parts) {
    const reason = hills[area]!.change(edit);
    if (reason) return reason;
  }
  return null;
}

// ---------------------------------------------------------------- Ansehen

/** Ein Band über den Rand, wie es die Bühne zeichnet. */
export interface Band {
  area: number;
  route: Route;
  from: BuildingNode;
  to: { area: number; b: BuildingNode };
}

export function bandsOf(hills: readonly Hill[]): Band[] {
  return hills.flatMap(({ site }, area) => [...site.routes.values()].flatMap((route) => {
    const from = isBand(route) && !route.closed ? site.buildings.get(route.from!) : undefined;
    const to = from && partnerOf(hills, area, from);
    return to ? [{ area, route, from, to }] : [];
  }));
}

/** Ware, die vor dem Abgang wartet und dort nicht hinüberdarf, sonst -1. */
export const stuckWare = ({ ins, filter }: Pick<BuildingNode, 'ins' | 'filter'>): number =>
  ins.flatMap((s) => (s.count > 0 && s.ware[s.head] !== filter ? [s.ware[s.head]!] : []))[0] ?? -1;

/** Staut es sich drüben? */
export const jammed = (hills: readonly Hill[], { area, route, to }: Band): boolean =>
  hills[to.area]!.site.waiting.some((m) => m.owner === hills[area]!.site.id && m.route === route.id);

/** Was man beim Ansehen einer Übergabe liest; `null`, wenn dort keine ist. */
export function handoverText(hills: readonly Hill[], area: number, cell: number): string | null {
  const { site } = hills[area]!;
  const b = site.buildings.get(site.owner[cell]!);
  if (!b || !isHandover(b.type)) return null;
  const ware = WARES[b.filter]?.name ?? 'Ware';
  const other = partnerOf(hills, area, b);
  if (!other) return `Hier ging ein Band mit ${ware} über den Rand, aber drüben fehlt das andere Ende. Reiß es ab und zieh das Band neu.`;
  const wrong = b.type.id === OUT ? stuckWare(b) : -1;
  if (wrong >= 0) return `Hier wartet ${WARES[wrong]!.name}. ${ONE_WARE} Dieses trägt ${ware}. Trenn die Waren vorher oder zieh für ${WARES[wrong]!.name} ein eigenes daneben.`;
  const band = bandsOf(hills).find(({ from, to }) => from === b || to.b === b);
  if (band && jammed(hills, band)) return `Das Band mit ${ware} staut sich: Drüben ist kein Platz mehr. Führ die Bahn dort weiter.`;
  return `Hier geht ${ware} auf dem Band über den Rand. Nach dem Bauen dauert es knapp eine Minute, bis drüben das Erste ankommt.`;
}
