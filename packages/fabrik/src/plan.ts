/**
 * Vom Weg eines Fingers zur Änderung am Bau, ohne Oberfläche; gemeinsam für Tüftelwerkstatt und
 * Echazwerk. Ein Weg ist die Folge der überstrichenen Felder samt Anfang und Ende, auch wenn dort ein
 * Gebäude oder eine Bahn liegt. `planBelt` macht daraus Bahn, Brücken, Weiche und Zusammenführung
 * oder sagt, warum es nicht geht. Liest nur den Bau, nie Stränge und Waren.
 */
import { BUILDING, BUILDINGS, RECIPES, WARE } from './catalog';
import { checkEdit } from './commands';
import { foldRecipe } from './fold';
import { isDrive } from './power';
import type { Edit, Plot, Refusal } from './commands';
import { canClimb, heightOf, levelOf, withHeights } from './heights';
import { laneDir, laneTier, laneValue, neighbour, opposite } from './grid';
import type { BuildingNode } from './site';
import { buildingAhead, feeder, footprint, nextLane } from './topology';
import type { Ground } from './topology';
import type { CellKey, Dir, LaneKey, Tier } from './types';

export type { Plot } from './commands';

export interface PlanCell {
  at: CellKey;
  dir: Dir;
  /** Obere Bahn einer Brücke. */
  bridge?: true;
}
/** Weiche oder Zusammenführung, die ein liegendes Bahnfeld ersetzt. */
export interface PlanRouter {
  at: CellKey;
  part: 'splitter' | 'merger';
}
export interface BeltParts {
  cells: PlanCell[];
  routers: PlanRouter[];
}
export interface BeltPlan {
  /** Bau für den gültigen Teil des Wegs, null wenn es nichts zu bauen gibt. */
  belt: BeltParts | null;
  /** So viele Felder des Wegs sind gültig. */
  valid: number;
  /** Warum der Rest nicht geht, null wenn der ganze Weg passt. */
  reason: string | null;
}

/** Der Bau, auf dem geplant wird. */
export type PlanGround = Omit<Ground, 'buildings'> & Pick<Plot, 'blocked' | 'buildings'>;
export interface PlanRules {
  /** Gibt es das Teil hier? */
  allowed: (part: PlanRouter['part']) => boolean;
  /** Der Bau danach, null wenn er nicht erlaubt ist. */
  build: (belt: BeltParts) => PlanGround | null;
}

type Placed = Pick<BuildingNode, 'id' | 'type' | 'at' | 'recipe'>;
const ownerOf = (site: PlanGround, cell: number): Placed | undefined => site.buildings.get(site.owner[cell]!);
const dirBetween = (from: number, to: number, width: number, height: number): Dir | -1 =>
  ([0, 1, 2, 3] as const).find((dir) => neighbour(from, dir, width, height) === to) ?? -1;

/** Spur, aus der diese gespeist wird, oder das Gebäude, dazu die Richtung, in der die Ware hereinkommt. */
export function feedOf(site: Ground, lane: LaneKey): { lane: LaneKey; building: number; dir: Dir } | null {
  if (!site.lanes[lane]) return null;
  const from = feeder(site, lane);
  return from.lane >= 0 || from.building ? { lane: from.lane, building: from.building, dir: from.side as Dir } : null;
}

/** Gebäude, in das die Spur führt, oder 0. */
function leadsInto(site: Ground, lane: LaneKey): number {
  return nextLane(site, lane) >= 0 ? 0 : buildingAhead(site, lane);
}

/** Ist es von einem Feld des Wegs zum nächsten zu steil? Am Gebäude zählt die Höhe, auf der es steht. */
function tooSteep(site: Ground, from: number, to: number): boolean {
  if (!site.heights) return false;
  const level = (cell: number): number => {
    const b = site.buildings.get(site.owner[cell]!);
    return b ? levelOf(site, b.at, b.type) : heightOf(site, cell);
  };
  return !canClimb(level(from), level(to));
}
const noBelt = (kind: string): string => {
  if (kind === 'fence') return 'An Zaun und Acker schließt keine Bahn an.';
  return kind === 'channel' || kind === 'pond' ? 'Am Wasser schließt keine Bahn an.' : 'An Rad und Welle schließt keine Bahn an.';
};
const STEEP = 'Hier ist es zu steil für eine Bahn. Geh in Bögen oder ebne den Hang.';

/** Führt die Spur ins Leere? */
export const isLooseEnd = (site: Ground, lane: LaneKey): boolean => nextLane(site, lane) < 0 && !leadsInto(site, lane);

/** Bahnen, die in das Feld eines Gebäudes hinein- und aus ihm herausführen. */
function portsAt(site: Ground, cell: number): { ins: number; outs: number } {
  const id = site.owner[cell]!;
  let [ins, outs] = [0, 0];
  for (const dir of [0, 1, 2, 3]) {
    const near = neighbour(cell, dir, site.width, site.height);
    if (near < 0) continue;
    for (const lane of [near * 2, near * 2 + 1]) {
      if (!site.lanes[lane]) continue;
      if (laneDir(site.lanes[lane]!) === opposite(dir) && leadsInto(site, lane) === id) ins++;
      const feed = feedOf(site, lane);
      if (feed?.building === id && feed.dir === dir) outs++;
    }
  }
  return { ins, outs };
}

/** Lässt sich die Bahn auf `cell` in Richtung `dir` überbrücken? Unter einer Brücke geht es nur geradeaus. */
function canBridge(site: Ground, cell: number, dir: Dir): boolean {
  const ground = site.lanes[cell * 2]!;
  if (!ground || site.lanes[cell * 2 + 1] || laneDir(ground) % 2 === dir % 2) return false;
  const feed = feedOf(site, cell * 2);
  return !feed || feed.dir % 2 !== dir % 2;
}

type Strict = { belt: BeltParts } | { failedAt: number; reason: string } | null;

/** Prüft den ganzen Weg. `null`: Er ist noch zu kurz, um etwas zu sagen. */
function planWhole(site: PlanGround, rules: PlanRules, path: readonly number[]): Strict {
  const between = (from: number, to: number): Dir | -1 => dirBetween(from, to, site.width, site.height);
  const fail = (failedAt: number, reason: string): Strict => ({ failedAt, reason });
  let first = 0;
  while (first + 1 < path.length && site.owner[path[first]!] && site.owner[path[first]!] === site.owner[path[first + 1]!]) first++;
  const start = path[first]!;
  const startBuilding = ownerOf(site, start);
  const routers: PlanRouter[] = [];
  const cells: PlanCell[] = [];
  const startLane = site.lanes[start * 2]!;
  if (site.blocked[start]) return fail(0, 'Hier kann nichts gebaut werden.');
  if (startBuilding?.type.kind === 'target') return fail(0, 'Ein Ziel gibt nichts ab. Fang bei einer Quelle oder Werkstatt an.');
  if (startBuilding?.type.kind === 'tip') return fail(0, 'Eine Kippe gibt nichts ab. Fang bei einer Quelle an.');
  if (startBuilding && isDrive(startBuilding.type.kind)) return fail(0, noBelt(startBuilding.type.kind));
  if (site.lanes[start * 2 + 1]) return fail(0, 'Auf einer Brücke kann keine Bahn anfangen.');
  if (startLane && !isLooseEnd(site, start * 2)) {
    if (!rules.allowed('splitter')) return fail(0, 'Mitten auf einer Bahn geht es nur mit einer Weiche weiter. Die gibt es hier nicht.');
    routers.push({ at: start, part: 'splitter' });
  }
  if (first + 1 >= path.length) return null;

  const startDir = between(start, path[first + 1]!);
  if (startDir < 0) return fail(first + 1, 'Hier geht es nicht weiter.');
  if (!startBuilding && routers.length === 0) cells.push({ at: start, dir: startDir as Dir });
  let endBuilding: Placed | undefined;
  let joined = -1;
  for (let i = first + 1; i < path.length; i++) {
    const cell = path[i]!;
    const dir = between(path[i - 1]!, cell);
    if (dir === -1) return fail(i, 'Hier geht es nicht weiter.');
    if (tooSteep(site, path[i - 1]!, cell)) return fail(i, STEEP);
    const onward = i + 1 < path.length ? between(cell, path[i + 1]!) : dir;
    const building = ownerOf(site, cell);
    if (building) {
      if (isDrive(building.type.kind)) return fail(i, noBelt(building.type.kind));
      if (building.type.kind === 'scoop') return fail(i, 'Ein Erdlader nimmt nichts an. Erde kommt über eine Kippe auf die Halde.');
      if (building === startBuilding) return fail(i, 'Die Bahn endet da, wo sie anfängt.');
      if (building.type.kind === 'machine' && building.recipe!.inputs.length === 0) return fail(i, 'Eine Quelle nimmt nichts an.');
      const leaves = path.findIndex((other, j) => j > i && site.owner[other] !== building.id);
      if (leaves >= 0) return fail(leaves, 'Am Gebäude ist die Bahn zu Ende.');
      endBuilding = building;
      break;
    }
    if (site.blocked[cell]) return fail(i, 'Hier kann nichts gebaut werden.');
    if (site.lanes[cell * 2] || site.lanes[cell * 2 + 1]) {
      if (i + 1 < path.length) {
        if (onward !== dir || !canBridge(site, cell, dir)) return fail(i, 'Eine Brücke geht nur gerade über eine gerade Bahn.');
        cells.push({ at: cell, dir, bridge: true });
        continue;
      }
      if (site.lanes[cell * 2 + 1]) return fail(i, 'Auf einer Brücke kann keine Bahn enden.');
      if (feedOf(site, cell * 2) || laneDir(site.lanes[cell * 2]!) === opposite(dir)) {
        if (!rules.allowed('merger')) return fail(i, 'Auf einer Bahn endet man nur mit einer Zusammenführung. Die gibt es hier nicht.');
        routers.push({ at: cell, part: 'merger' });
      } else joined = cell * 2;
      break;
    }
    cells.push({ at: cell, dir: (onward < 0 ? dir : onward) as Dir });
  }
  if (cells.length === 0) return fail(path.length - 1, 'Dazwischen muss mindestens ein Feld frei sein.');

  const belt: BeltParts = { cells, routers };
  const built = rules.build(belt);
  if (!built) return fail(path.length - 1, 'Das geht hier nicht.');

  // Hängt am Ende wirklich alles so zusammen, wie der Weg es zeigt?
  for (const { at, part } of routers) {
    const { ins, outs } = portsAt(built, at);
    if (ins < (part === 'merger' ? 2 : 1) || outs < (part === 'splitter' ? 2 : 1)) {
      return fail(part === 'splitter' ? 0 : path.length - 1, `Eine ${part === 'splitter' ? 'Weiche' : 'Zusammenführung'} braucht davor und danach ein Stück Bahn.`);
    }
  }
  const lanes = cells.map((c) => c.at * 2 + (c.bridge ? 1 : 0));
  if (joined >= 0) lanes.push(joined);
  const wrongStart = startBuilding && feedOf(built, lanes[0]!)?.building !== startBuilding.id;
  const loose = wrongStart ? 0 : lanes.findIndex((lane, i) => i > 0 && feedOf(built, lane)?.lane !== lanes[i - 1]);
  if (wrongStart || loose > 0) return fail(first + 1 + Math.max(0, loose), 'Hier hängt schon etwas anderes dran. Geh ein Feld weiter außen herum.');
  if (endBuilding && leadsInto(built, lanes.at(-1)!) !== endBuilding.id) return fail(path.length - 1, 'Das geht hier nicht.');
  return { belt };
}

/** Der Bau zum Weg. Geht nicht alles, bleibt der gültige Teil samt Grund. */
export function planBelt(site: PlanGround, rules: PlanRules, path: readonly number[]): BeltPlan {
  const whole = planWhole(site, rules, path);
  if (!whole) return { belt: null, valid: path.length, reason: null };
  if ('belt' in whole) return { belt: whole.belt, valid: path.length, reason: null };
  for (let end = Math.min(whole.failedAt, path.length - 1); end > 0; end--) {
    const last = path[end - 1]!;
    // Der gekürzte Weg soll nicht unversehens in eine Bahn münden, die er nur überqueren wollte.
    if (end > 1 && site.lanes[last * 2]) continue;
    const part = planWhole(site, rules, path.slice(0, end));
    if (!part) return { belt: null, valid: end, reason: whole.reason };
    if ('belt' in part) return { belt: part.belt, valid: end, reason: whole.reason };
  }
  return { belt: null, valid: 0, reason: whole.reason };
}

/** Nimmt ein Nachbarfeld dazu. Liegt es schon auf dem Weg, wird bis dorthin zurückgenommen. */
export function extendPath(path: readonly number[], cell: number): number[] {
  const index = path.indexOf(cell);
  return index >= 0 ? path.slice(0, index + 1) : [...path, cell];
}

/**
 * Führt den Weg dem Finger nach. `x` und `y` stehen in Feldern. Geradeaus zählt ein Feld ab seinem Rand,
 * eine neue Richtung erst deutlich dahinter, damit ein zittriger Finger keine Zacken macht.
 */
export function dragPath(path: readonly number[], x: number, y: number, width: number, height: number): readonly number[] {
  const px = Math.min(width - 0.01, Math.max(0, x));
  const py = Math.min(height - 0.01, Math.max(0, y));
  for (let steps = 0; steps < width * height; steps++) {
    const last = path[path.length - 1]!;
    const dir = path.length > 1 ? dirBetween(path[path.length - 2]!, last, width, height) : -1;
    const dx = px - (last % width) - 0.5;
    const dy = py - Math.floor(last / width) - 0.5;
    const goX = Math.abs(dx) > (dir >= 0 && dir % 2 === 1 ? 0.8 : 0.5);
    const goY = Math.abs(dy) > (dir >= 0 && dir % 2 === 0 ? 0.8 : 0.5);
    if (!goX && !goY) break;
    const alongX = goX && (!goY || Math.abs(dx) >= Math.abs(dy));
    path = extendPath(path, neighbour(last, alongX ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3, width, height));
  }
  return path;
}

/** Kürzester freier Weg zwischen zwei Feldern, bei Gleichstand mit wenigen Brücken und Kurven. */
export function shortestPath(site: PlanGround, from: number, to: number): number[] | null {
  const { width, height } = site;
  const same = (a: number, b: number): boolean => a === b || (site.owner[a] !== 0 && site.owner[a] === site.owner[b]);
  if (same(from, to)) return null;
  interface Step { cell: number; dir: number; back: Step | null }
  // Je Kosten eine Schlange. Jeder Schritt kostet mindestens 10, die laufende wächst also nie.
  const open: Step[][] = [[]];
  for (let cell = 0; cell < width * height; cell++) if (same(cell, from)) open[0]!.push({ cell, dir: -1, back: null });
  const done = new Set<number>();
  for (let cost = 0; cost < open.length; cost++) {
    for (const step of open[cost] ?? []) {
      if (step.back && same(step.cell, to)) {
        const path: number[] = [];
        for (let s: Step | null = step; s; s = s.back) path.unshift(s.cell);
        return path;
      }
      const key = step.cell * 5 + step.dir + 1;
      if (done.has(key)) continue;
      done.add(key);
      const overBridge = step.back !== null && site.lanes[step.cell * 2] !== 0;
      for (const dir of [0, 1, 2, 3] as const) {
        const cell = neighbour(step.cell, dir, width, height);
        if (cell < 0 || same(cell, from) || (step.dir >= 0 && dir === opposite(step.dir)) || (overBridge && dir !== step.dir)) continue;
        const free = !site.owner[cell] && !site.blocked[cell] && !site.lanes[cell * 2] && !site.lanes[cell * 2 + 1];
        if (!free && !same(cell, to) && !canBridge(site, cell, dir)) continue;
        if (tooSteep(site, step.cell, cell)) continue;
        // Eine Überquerung belegt kein neues Feld, kostet hier aber etwas, damit sie nicht grundlos entsteht.
        const next = cost + 10 + (step.dir >= 0 && dir !== step.dir ? 1 : 0) + (free ? 0 : 3);
        (open[next] ??= []).push({ cell, dir, back: step });
      }
    }
    open[cost] = [];
  }
  return null;
}

/** Sagt, was zwischen zwei Feldern ohne freien Weg liegt: das erste Hindernis auf der geraden Strecke. */
export function wayBlocked(site: PlanGround & { buildings: ReadonlyMap<number, { type: { name: string } }> }, from: number, to: number): string {
  const { width } = site;
  let [x, y] = [from % width, Math.floor(from / width)];
  const [tx, ty] = [to % width, Math.floor(to / width)];
  let last = from;
  while (x !== tx || y !== ty) {
    if (x !== tx && (y === ty || Math.abs(tx - x) >= Math.abs(ty - y))) x += Math.sign(tx - x);
    else y += Math.sign(ty - y);
    const cell = y * width + x;
    const owner = site.owner[cell]!;
    if (owner && owner !== site.owner[from] && owner !== site.owner[to]) return `Im Weg: ${site.buildings.get(owner)?.type.name ?? 'ein Bau'}.`;
    if (!owner && site.blocked[cell]) return 'Im Weg: Wasser, Fels oder eine Halde.';
    if (!owner && (site.lanes[cell * 2] || site.lanes[cell * 2 + 1])) return 'Im Weg: eine Bahn, die man nur gerade überqueren kann.';
    if (tooSteep(site, last, cell)) return 'Dazwischen ist es zu steil: „Ebnen“ hilft.';
    last = cell;
  }
  return 'Rundherum ist alles zugebaut oder zu steil.';
}

// ---------------------------------------------------------------- Welche Waren kommen an?

/** Gebäude, wie sie der Plan kennt; nur ein wirklich stehendes hat Inhalt und einen Träger mit Nachbarn. */
type Source = Plot['buildings'] extends ReadonlyMap<number, infer B> ? B & Partial<Pick<BuildingNode, 'input' | 'near'>> : never;

/**
 * Alle Waren, die auf Bahnen beim Gebäude `id` ankommen können: rückwärts bis zu den Quellen und Werkstätten. Ein Lager ohne
 * Sortierung gibt auch her, was schon darin liegt und was sein Träger holt. Nur Zahlen und der Bau, darum auf jedem Gerät gleich.
 */
export function waresInto(plot: Plot, id: number): number[] {
  const seenLanes = new Map<LaneKey, Set<number>>();
  const seenStores = new Set<number>();
  const into = (b: Source): LaneKey[] => footprint(plot, b.at, b.type)!.flatMap((cell) => [0, 1, 2, 3].flatMap((dir) => {
    const near = neighbour(cell, dir, plot.width, plot.height);
    return near < 0 ? [] : [near * 2, near * 2 + 1].filter((lane) => plot.lanes[lane] && laneDir(plot.lanes[lane]!) === opposite(dir) && leadsInto(plot, lane) === b.id);
  }));
  const on = (lane: LaneKey): Set<number> => {
    const known = seenLanes.get(lane);
    if (known) return known;
    const wares = new Set<number>();
    seenLanes.set(lane, wares);
    const feed = feedOf(plot, lane);
    if (!feed) return wares;
    for (const ware of feed.lane >= 0 ? on(feed.lane) : from(plot.buildings.get(feed.building)! as Source, feed.dir)) wares.add(ware);
    return wares;
  };
  /** Was das Gebäude auf seiner Seite `side` abgibt. */
  const from = (b: Source, side: Dir): Iterable<number> => {
    const { filter = -1 } = b;
    const all = (): number[] => into(b).flatMap((lane) => [...on(lane)]);
    switch (b.type.kind) {
      case 'machine': return b.recipe?.outputs.map(([ware]) => ware) ?? [];
      case 'scoop': return [WARE.soil];
      case 'yard': return filter >= 0 ? [filter] : [];
      case 'store': {
        if (filter >= 0) return [filter];
        if (seenStores.has(b.id)) return [];
        seenStores.add(b.id);
        return [...(b.input ?? []).flatMap((n, ware) => (n > 0 ? [ware] : [])), ...(b.near ?? []).flatMap((m) => m.recipe!.outputs.map(([ware]) => ware)), ...all()];
      }
      case 'router': return all();
      // Die gewählte Ware fährt geradeaus, alles andere biegt ab.
      case 'sorter': return into(b).flatMap((lane) => [...on(lane)].filter((ware) => filter < 0 || (ware === filter) === (laneDir(plot.lanes[lane]!) === side)));
      default: return [];
    }
  };
  const b = plot.buildings.get(id) as Source | undefined;
  return b ? [...new Set(into(b).flatMap((lane) => [...on(lane)]))].sort((x, y) => x - y) : [];
}

// ---------------------------------------------------------------- Änderungen am Ort

const routerEdit = (plot: Plot, routers: readonly { at: number; part: 'splitter' | 'merger' | 'sorter'; filter?: number }[], lanes: [LaneKey, number][]): Edit => ({
  lanes: [...lanes, ...routers.filter((r) => plot.lanes[r.at * 2]).map((r): [LaneKey, number] => [r.at * 2, 0])],
  addBuildings: routers.map((r, i) => ({ id: plot.nextBuilding + i, type: BUILDING[r.part], at: r.at, recipe: -1, filter: r.filter ?? -1 })),
});

/** Bahn samt Weichen und Zusammenführungen als eine Änderung. */
export const beltEdit = (plot: Plot, { cells, routers }: BeltParts, tier: Tier = 1): Edit =>
  routerEdit(plot, routers, cells.map((c) => [c.at * 2 + (c.bridge ? 1 : 0), laneValue(c.dir, tier)]));

/** Die ganze Bahn durch dieses Feld, von Gebäude zu Gebäude; auf einer Kreuzung die obere. */
export function beltRun(plot: Plot, cell: CellKey): LaneKey[] {
  const start = plot.lanes[cell * 2 + 1] ? cell * 2 + 1 : cell * 2;
  if (!plot.lanes[start]) return [];
  const run = new Set<LaneKey>([start]);
  for (let lane = nextLane(plot, start); lane >= 0 && !run.has(lane); lane = nextLane(plot, lane)) run.add(lane);
  for (let { lane } = feeder(plot, start); lane >= 0 && !run.has(lane); { lane } = feeder(plot, lane)) run.add(lane);
  return [...run];
}

/** Macht die Bahn durch `cell` schnell, eine schnelle wieder einfach. */
export function tierEdit(plot: Plot, cell: CellKey): Edit {
  const run = beltRun(plot, cell);
  const tier: Tier = run.every((lane) => laneTier(plot.lanes[lane]!) === 2) ? 1 : 2;
  return { lanes: run.map((lane) => [lane, laneValue(laneDir(plot.lanes[lane]!), tier)]) };
}

/**
 * Setzt ein Gebäude so, dass es `cell` bedeckt. Weichen ersetzen dabei ein Bahnfeld. Passt es
 * nirgends, bleibt es mit der Ecke auf `cell` und nennt den Grund.
 */
export function placeEdit(plot: Plot, type: number, cell: CellKey, recipe: number, filter = -1): { at: CellKey; edit: Edit | null; reason: Refusal | null } {
  const { width, height, kind, key } = BUILDINGS[type]!;
  const onBelt = (kind === 'router' || kind === 'sorter') && plot.lanes[cell * 2] && !plot.lanes[cell * 2 + 1];
  let reason: Refusal | null = null;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (cell % plot.width < x || Math.floor(cell / plot.width) < y) continue;
      const at = cell - y * plot.width - x;
      const edit = onBelt
        ? routerEdit(plot, [{ at, part: key as 'splitter' | 'merger' | 'sorter', filter }], [])
        : { addBuildings: [{ id: plot.nextBuilding, type, at, recipe, filter }] };
      const why = checkEdit(plot, edit);
      if (!why) return { at, edit, reason: null };
      reason ??= why;
    }
  }
  return { at: cell, edit: null, reason };
}

/** Der Bau nach der Änderung, nur zum Nachsehen: Felder und Gebäude stimmen, die Zähler nicht. Sonst der Grund. */
export function plotAfter(plot: Plot, edit: Edit): Plot | Refusal {
  const reason = checkEdit(plot, edit);
  if (reason) return reason;
  const lanes = plot.lanes.slice();
  const owner = plot.owner.slice();
  const buildings = new Map(plot.buildings);
  for (const id of edit.removeBuildings ?? []) {
    const b = buildings.get(id)!;
    for (const cell of footprint(plot, b.at, b.type)!) owner[cell] = 0;
    buildings.delete(id);
  }
  for (const [lane, value] of edit.lanes ?? []) lanes[lane] = value;
  const heights = edit.heights?.length ? withHeights(plot, edit.heights) : plot.heights;
  for (const b of edit.addBuildings ?? []) {
    const type = BUILDINGS[b.type]!;
    for (const cell of footprint(plot, b.at, type)!) owner[cell] = b.id;
    buildings.set(b.id, { id: b.id, type, at: b.at, recipe: b.fold ? foldRecipe(b.fold) : (RECIPES[b.recipe] ?? null), fold: b.fold ?? null, herd: b.herd ?? 0, filter: b.filter });
  }
  return { ...plot, heights, lanes, owner, buildings };
}
