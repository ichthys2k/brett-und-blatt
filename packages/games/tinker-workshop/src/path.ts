/**
 * Vom Fingerweg zum Bauzug, ohne Oberfläche. Ein Weg ist die Folge der überstrichenen Felder samt
 * Anfang und Ende, auch wenn dort ein Gebäude oder eine Bahn liegt. `planBelt` macht daraus einen Zug
 * mit Brücken, Weiche und Zusammenführung oder sagt, warum es nicht geht.
 */
import { BUILDING, BUILDINGS, laneDir, neighbour, opposite, type BuildingKey, type BuildingNode, type Dir, type Site } from '@brett-und-blatt/fabrik';
import { HEIGHT, puzzleOf, WIDTH } from './puzzles';
import { createRunSite, tryMove, type BuildMove, type MoveCell, type MoveRouter, type TinkerState } from './rules';

export interface BeltPlan {
  /** Zug für den gültigen Teil des Wegs, null wenn es nichts zu bauen gibt. */
  move: Extract<BuildMove, { type: 'belt' }> | null;
  /** So viele Felder des Wegs sind gültig. */
  valid: number;
  /** Warum der Rest nicht geht, null wenn der ganze Weg passt. */
  reason: string | null;
}

const next = (cell: number, dir: number): number => neighbour(cell, dir, WIDTH, HEIGHT);
const dirBetween = (from: number, to: number): Dir | -1 => ([0, 1, 2, 3] as const).find((dir) => next(from, dir) === to) ?? -1;
const ownerOf = (site: Site, cell: number): BuildingNode | undefined => site.buildings.get(site.owner[cell]!);

/** Spur, aus der diese gespeist wird, oder das Gebäude, dazu die Richtung, in der die Ware hereinkommt. */
export function feedOf(site: Site, lane: number): { lane: number; building: number; dir: Dir } | null {
  const strand = site.laneStrand[lane];
  if (!strand) return null;
  const index = strand.lanes.indexOf(lane);
  const before = strand.from?.kind === 'joint' ? strand.from.ins[0]?.lanes.at(-1) : undefined;
  const from = index > 0 ? strand.lanes[index - 1] : before;
  if (from !== undefined) return { lane: from, building: 0, dir: laneDir(site.lanes[from]!) };
  if (strand.from?.kind !== 'building') return null;
  // Die Anschlussstelle nennt die Seite des Gebäudes, dort geht die Ware hinaus.
  return { lane: -1, building: (strand.from as BuildingNode).id, dir: (strand.fromPort >> 3) as Dir };
}

/** Führt die Spur ins Leere? */
function isLooseEnd(site: Site, lane: number): boolean {
  const strand = site.laneStrand[lane]!;
  return strand.to === null && strand.lanes.at(-1) === lane;
}

/** Lässt sich die Bahn auf `cell` in Richtung `dir` überbrücken? Unter einer Brücke geht es nur geradeaus. */
function canBridge(site: Site, cell: number, dir: Dir): boolean {
  const ground = site.lanes[cell * 2]!;
  if (!ground || site.lanes[cell * 2 + 1] || laneDir(ground) % 2 === dir % 2) return false;
  const feed = feedOf(site, cell * 2);
  return !feed || feed.dir % 2 !== dir % 2;
}

type Strict = { move: NonNullable<BeltPlan['move']> } | { failedAt: number; reason: string } | null;

/** Prüft den ganzen Weg. `null`: Er ist noch zu kurz, um etwas zu sagen. */
function planWhole(state: TinkerState, site: Site, path: readonly number[]): Strict {
  const { parts } = puzzleOf(state.puzzle);
  const fail = (failedAt: number, reason: string): Strict => ({ failedAt, reason });
  let first = 0;
  while (first + 1 < path.length && site.owner[path[first]!] && site.owner[path[first]!] === site.owner[path[first + 1]!]) first++;
  const start = path[first]!;
  const startBuilding = ownerOf(site, start);
  const routers: MoveRouter[] = [];
  const cells: MoveCell[] = [];
  const startLane = site.lanes[start * 2]!;
  if (site.blocked[start]) return fail(0, 'Hier kann nichts gebaut werden.');
  if (startBuilding?.type.kind === 'target') return fail(0, 'Ein Ziel gibt nichts ab. Fang bei einer Quelle oder Werkstatt an.');
  if (site.lanes[start * 2 + 1]) return fail(0, 'Auf einer Brücke kann keine Bahn anfangen.');
  if (startLane && !isLooseEnd(site, start * 2)) {
    if (!parts.includes('splitter')) return fail(0, 'Mitten auf einer Bahn geht es nur mit einer Weiche weiter. Die gibt es hier nicht.');
    routers.push({ at: start, part: 'splitter' });
  }
  if (first + 1 >= path.length) return null;

  const startDir = dirBetween(start, path[first + 1]!);
  if (startDir < 0) return fail(first + 1, 'Hier geht es nicht weiter.');
  if (!startBuilding && routers.length === 0) cells.push({ at: start, dir: startDir as Dir });
  let endBuilding: BuildingNode | undefined;
  let joined = -1;
  for (let i = first + 1; i < path.length; i++) {
    const cell = path[i]!;
    const dir = dirBetween(path[i - 1]!, cell);
    if (dir === -1) return fail(i, 'Hier geht es nicht weiter.');
    const onward = i + 1 < path.length ? dirBetween(cell, path[i + 1]!) : dir;
    const building = ownerOf(site, cell);
    if (building) {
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
        if (!parts.includes('merger')) return fail(i, 'Auf einer Bahn endet man nur mit einer Zusammenführung. Die gibt es hier nicht.');
        routers.push({ at: cell, part: 'merger' });
      } else joined = cell * 2;
      break;
    }
    cells.push({ at: cell, dir: (onward < 0 ? dir : onward) as Dir });
  }
  if (cells.length === 0) return fail(path.length - 1, 'Dazwischen muss mindestens ein Feld frei sein.');

  const move: NonNullable<BeltPlan['move']> = { type: 'belt', cells, ...(routers.length > 0 ? { routers } : {}) };
  const after = tryMove(state, 0, move);
  if (!after) return fail(path.length - 1, 'Das geht hier nicht.');

  // Hängt am Ende wirklich alles so zusammen, wie der Weg es zeigt?
  const built = createRunSite(after.state);
  for (const { at, part } of routers) {
    const { ins, outs } = ownerOf(built, at)!;
    if (ins.length < (part === 'merger' ? 2 : 1) || outs.length < (part === 'splitter' ? 2 : 1)) {
      return fail(part === 'splitter' ? 0 : path.length - 1, `Eine ${part === 'splitter' ? 'Weiche' : 'Zusammenführung'} braucht davor und danach ein Stück Bahn.`);
    }
  }
  const lanes = cells.map((c) => c.at * 2 + (c.bridge ? 1 : 0));
  if (joined >= 0) lanes.push(joined);
  const firstFeed = feedOf(built, lanes[0]!);
  const wrongStart = startBuilding && firstFeed?.building !== startBuilding.id;
  const loose = wrongStart ? 0 : lanes.findIndex((lane, i) => i > 0 && feedOf(built, lane)?.lane !== lanes[i - 1]);
  if (wrongStart || loose > 0) return fail(first + 1 + Math.max(0, loose), 'Hier hängt schon etwas anderes dran. Geh ein Feld weiter außen herum.');
  if (endBuilding && !ownerOf(built, endBuilding.at)!.ins.some((s) => s.lanes.at(-1) === lanes.at(-1))) return fail(path.length - 1, 'Das geht hier nicht.');
  return { move };
}

/** Der Zug zum Weg. Geht nicht alles, bleibt der gültige Teil samt Grund. */
export function planBelt(state: TinkerState, path: readonly number[]): BeltPlan {
  const site = createRunSite(state);
  const whole = planWhole(state, site, path);
  if (!whole) return { move: null, valid: path.length, reason: null };
  if ('move' in whole) return { move: whole.move, valid: path.length, reason: null };
  for (let end = Math.min(whole.failedAt, path.length - 1); end > 0; end--) {
    const last = path[end - 1]!;
    // Der gekürzte Weg soll nicht unversehens in eine Bahn münden, die er nur überqueren wollte.
    if (end > 1 && site.lanes[last * 2]) continue;
    const part = planWhole(state, site, path.slice(0, end));
    if (!part) return { move: null, valid: end, reason: whole.reason };
    if ('move' in part) return { move: part.move, valid: end, reason: whole.reason };
  }
  return { move: null, valid: 0, reason: whole.reason };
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
export function dragPath(path: readonly number[], x: number, y: number): readonly number[] {
  const px = Math.min(WIDTH - 0.01, Math.max(0, x));
  const py = Math.min(HEIGHT - 0.01, Math.max(0, y));
  for (let steps = 0; steps < WIDTH * HEIGHT; steps++) {
    const last = path[path.length - 1]!;
    const dir = path.length > 1 ? dirBetween(path[path.length - 2]!, last) : -1;
    const dx = px - (last % WIDTH) - 0.5;
    const dy = py - Math.floor(last / WIDTH) - 0.5;
    const goX = Math.abs(dx) > (dir >= 0 && dir % 2 === 1 ? 0.8 : 0.5);
    const goY = Math.abs(dy) > (dir >= 0 && dir % 2 === 0 ? 0.8 : 0.5);
    if (!goX && !goY) break;
    const alongX = goX && (!goY || Math.abs(dx) >= Math.abs(dy));
    path = extendPath(path, next(last, alongX ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3));
  }
  return path;
}

/** Kürzester freier Weg zwischen zwei Feldern, bei Gleichstand mit wenigen Brücken und Kurven. */
export function shortestPath(state: TinkerState, from: number, to: number): number[] | null {
  const site = createRunSite(state);
  const same = (a: number, b: number): boolean => a === b || (site.owner[a] !== 0 && site.owner[a] === site.owner[b]);
  if (same(from, to)) return null;
  interface Step { cell: number; dir: number; cost: number; back: Step | null }
  const open: Step[] = [];
  for (let cell = 0; cell < WIDTH * HEIGHT; cell++) if (same(cell, from)) open.push({ cell, dir: -1, cost: 0, back: null });
  const done = new Set<number>();
  while (open.length > 0) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (open[i]!.cost < open[best]!.cost) best = i;
    const step = open.splice(best, 1)[0]!;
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
      const cell = next(step.cell, dir);
      if (cell < 0 || same(cell, from) || (step.dir >= 0 && dir === opposite(step.dir)) || (overBridge && dir !== step.dir)) continue;
      const bridge = canBridge(site, cell, dir);
      const free = !site.owner[cell] && !site.blocked[cell] && !site.lanes[cell * 2] && !site.lanes[cell * 2 + 1];
      if (!same(cell, to) && !free && !bridge) continue;
      // Eine Überquerung belegt kein neues Feld, kostet hier aber etwas, damit sie nicht grundlos entsteht.
      open.push({ cell, dir, cost: step.cost + 10 + (step.dir >= 0 && dir !== step.dir ? 1 : 0) + (free ? 0 : 3), back: step });
    }
  }
  return null;
}

/** Zug, der ein Teil so setzt, dass es das angetippte Feld bedeckt, oder null. */
export function placeAt(state: TinkerState, part: BuildingKey, cell: number, filter?: number): Extract<BuildMove, { type: 'place' }> | null {
  const { width, height } = BUILDINGS[BUILDING[part]]!;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((cell % WIDTH) < x || Math.floor(cell / WIDTH) < y) continue;
      const move = { type: 'place', part, at: cell - y * WIDTH - x, ...(filter === undefined ? {} : { filter }) } as const;
      if (tryMove(state, 0, move)) return move;
    }
  }
  return null;
}
