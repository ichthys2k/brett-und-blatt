/**
 * Prüft ein Anliegen am Gelände. Jeder Punkt der Liste bekommt einen Stand (`have` von `want`) und die Stellen, an denen es noch
 * fehlt; damit kann die Welt zeigen, wo es noch klemmt. Nichts hier merkt sich etwas: Was schon stimmt, zählt sofort.
 */
import type { WareKey } from '@brett-und-blatt/fabrik';
import { MATERIALS, SPECIES, diagonalStep, type Cm, type MaterialId } from '@brett-und-blatt/gelaende';
import { pointsOf, toWorld, type Scene, type Spot } from './place';
import type { Job, MaterialKey, Need, Point } from './types';

export interface Mark {
  at: Point;
  /** Was dort hilft. */
  fix: 'lower' | 'raise' | 'cover' | 'plant';
}

export interface NeedState {
  need: Need;
  done: boolean;
  /** Stand und Ziel in derselben Einheit: Punkte, Bäume, Waren oder Schritte vom Anfang bis zum Ende. */
  have: number;
  want: number;
  marks: readonly Mark[];
}

export interface JobState { done: boolean; needs: readonly NeedState[] }

const SOIL: MaterialId = 1;
export const materialId = (key: MaterialKey): MaterialId => MATERIALS.find((m) => m.key === key)!.id;

/** Der Platz mit fertig umgerechneten Punkten. */
export interface Plot {
  width: number;
  height: number;
  inside(p: Point): boolean;
  cm(p: Point): Cm;
  ground(p: Point): Cm;
  /** Oberster Stoff. Unberührter Boden zählt als Erde, dort wächst Gras. */
  material(p: Point): MaterialId;
  scene: Scene;
  spot: Spot;
}

export function plotOf(job: Pick<Job, 'size'>, spot: Spot, scene: Scene): Plot {
  const [width, height] = job.size;
  const at = <T>(p: Point, read: (i: number, j: number) => T): T => {
    const { i, j } = toWorld(spot, p);
    return read(i, j);
  };
  return {
    width, height, scene, spot,
    inside: ([x, y]) => x >= 0 && y >= 0 && x < width && y < height,
    cm: (p) => at(p, (i, j) => scene.field.cm(i, j)),
    ground: (p) => at(p, (i, j) => scene.ground(i, j)),
    material: (p) => at(p, (i, j) => scene.field.surface(i, j)?.material ?? SOIL),
  };
}

export function checkJob(job: Job, spot: Spot, scene: Scene): JobState {
  const plot = plotOf(job, spot, scene);
  const needs = job.needs.map((need) => checkNeed(need, plot, coverOn(job, need)));
  return { done: needs.every((n) => n.done), needs };
}

/*
 * Erst die Höhe, dann der Belag: Was danach als Schicht daraufkommt, soll das geschaffte Ebnen oder die Grube nicht wieder
 * zunichtemachen. Ein frisch belegter Punkt darf darum um die Schichtdicke höher liegen.
 */
const LAYER_CM = 60;
/** So tief bleibt eine belegte Grube mindestens. */
const LINED_PIT_CM = 10;

/** Der Belag, der auf derselben Fläche noch kommt. */
export function coverOn(job: Pick<Job, 'needs'>, need: Need): MaterialKey | undefined {
  if (need.kind !== 'flat' && need.kind !== 'pit') return undefined;
  const area = JSON.stringify(need.area);
  return job.needs.flatMap((n) => (n.kind === 'cover' && JSON.stringify(n.area) === area ? [n.material] : []))[0];
}

/** Liegt hier schon etwas vom Belag geschüttet? */
function layered(plot: Plot, p: Point, cover: MaterialKey | undefined): boolean {
  if (!cover) return false;
  const { i, j } = toWorld(plot.spot, p);
  const top = plot.scene.field.surface(i, j);
  return top?.loose === true && top.material === materialId(cover);
}

export function checkNeed(need: Need, plot: Plot, cover?: MaterialKey): NeedState {
  switch (need.kind) {
    case 'flat': return flat(need, plot, cover);
    case 'pit': return dent(need, plot, pointsOf(need.area), need.cells, (p) => plot.ground(p) - plot.cm(p) - (layered(plot, p, cover) ? Math.max(LINED_PIT_CM, need.depth - LAYER_CM) : need.depth), 'lower');
    case 'mound': return dent(need, plot, pointsOf(need.area), need.cells, (p) => plot.cm(p) - plot.ground(p) - need.height, 'raise');
    case 'flow': return flow(need, plot);
    case 'pool': return pool(need, plot);
    case 'way': return way(need, plot);
    case 'cover': {
      const points = pointsOf(need.area);
      const id = materialId(need.material);
      const bare = points.filter((p) => plot.material(p) !== id);
      return state(need, points.length - bare.length, points.length, bare.map((at) => ({ at, fix: 'cover' })));
    }
    case 'trees': {
      const { scene, spot } = plot;
      let count = 0;
      for (const p of pointsOf(need.area)) {
        const { i, j } = toWorld(spot, p);
        const tree = scene.tree(i, j);
        if (tree && tree.stage > 0 && (!need.species || SPECIES[tree.species].key === need.species)) count++;
      }
      const [[x0, y0], [x1, y1]] = need.area;
      return state(need, Math.min(count, need.count), need.count, count < need.count ? [{ at: [(x0 + x1) >> 1, (y0 + y1) >> 1], fix: 'plant' }] : []);
    }
    case 'goods': {
      let have = 0;
      let want = 0;
      for (const [ware, count] of Object.entries(need.goods) as [WareKey, number][]) {
        want += count;
        have += Math.min(count, plot.scene.brought[ware] ?? 0);
      }
      return state(need, have, want, []);
    }
  }
}

const state = (need: Need, have: number, want: number, marks: readonly Mark[]): NeedState => ({ need, done: have >= want, have, want, marks });
const same = (a: Point, b: Point): boolean => a[0] === b[0] && a[1] === b[1];
const STRAIGHT = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
const AROUND = [...STRAIGHT, [1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
const indexOf = (plot: Plot, [x, y]: Point): number => y * plot.width + x;

/**
 * Die Höhe ist frei: Gesucht ist die, bei der schon die meisten Punkte passen. So zählt jeder Handgriff, egal ob jemand den Hang
 * abträgt oder auffüllt.
 */
function flat(need: Extract<Need, { kind: 'flat' }>, plot: Plot, cover: MaterialKey | undefined): NeedState {
  const points = pointsOf(need.area).map((at) => ({ at, h: plot.cm(at), room: need.slack + (layered(plot, at, cover) ? LAYER_CM : 0) }));
  const fits = (low: number) => points.filter(({ h, room }) => h >= low && h <= low + room).length;
  const lows = [...points.map(({ h }) => h), ...points.filter(({ room }) => room > need.slack).map(({ h, room }) => h - room)].sort((a, b) => a - b);
  let low = lows[0]!;
  let best = 0;
  for (const candidate of lows) {
    const count = fits(candidate);
    if (count > best) {
      best = count;
      low = candidate;
    }
  }
  const marks: Mark[] = [];
  for (const { at, h, room } of points) {
    if (h < low) marks.push({ at, fix: 'raise' });
    else if (h > low + room) marks.push({ at, fix: 'lower' });
  }
  return state(need, best, points.length, marks);
}

/** Größtes zusammenhängendes Stück aus Punkten, an denen `over` nicht negativ ist. */
function dent(need: Need, plot: Plot, points: readonly Point[], cells: number, over: (p: Point) => number, fix: 'lower' | 'raise'): NeedState {
  const good = new Map(points.filter((p) => over(p) >= 0).map((p) => [indexOf(plot, p), p]));
  let best = 0;
  while (good.size) {
    const [[first, start]] = good as unknown as [[number, Point]];
    good.delete(first);
    const stack = [start];
    let size = 0;
    for (let p = stack.pop(); p; p = stack.pop()) {
      size++;
      for (const [dx, dy] of STRAIGHT) {
        const next: Point = [p[0] + dx, p[1] + dy];
        if (plot.inside(next) && good.delete(indexOf(plot, next))) stack.push(next);
      }
    }
    best = Math.max(best, size);
  }
  return state(need, Math.min(best, cells), cells, best >= cells ? [] : points.filter((p) => over(p) < 0).map((at) => ({ at, fix })));
}

/** Alle Punkte, zu denen man von `from` aus kommt, und woher; am Ziel ist Schluss, es steht dann zuletzt. */
function walk(plot: Plot, from: Point, to: Point, around: readonly (readonly [number, number])[], step: (a: Point, b: Point) => boolean): { at: Point; back: number }[] {
  const seen = new Set([indexOf(plot, from)]);
  const list = [{ at: from, back: -1 }];
  for (let n = 0; n < list.length; n += 1) {
    const { at } = list[n]!;
    if (same(at, to)) return list.slice(0, n + 1);
    for (const [dx, dy] of around) {
      const next: Point = [at[0] + dx, at[1] + dy];
      if (!plot.inside(next) || seen.has(indexOf(plot, next)) || !step(at, next)) continue;
      seen.add(indexOf(plot, next));
      list.push({ at: next, back: n });
    }
  }
  return list;
}

/** Geht von `from` aus, soweit `step` es erlaubt. Der Stand ist, wie weit man dem Ziel schon näher gekommen ist. */
function reach(need: Need, plot: Plot, from: Point, to: Point, around: readonly (readonly [number, number])[], start: boolean, step: (a: Point, b: Point) => boolean, fix: 'lower' | 'raise'): NeedState {
  const away = ([x, y]: Point) => Math.abs(x - to[0]) + Math.abs(y - to[1]);
  const want = away(from) + 1;
  if (!start) return state(need, 0, want, [{ at: from, fix }]);
  const steps = walk(plot, from, to, around, step);
  if (same(steps.at(-1)!.at, to)) return state(need, want, want, []);
  const nearest = steps.reduce((best, { at }) => (away(at) < away(best) ? at : best), from);
  return state(need, Math.max(0, Math.min(want - 1, want - away(nearest))), want, [{ at: nearest, fix }]);
}

type Flow = Extract<Need, { kind: 'flow' }>;

/** Woran das Wasser hängt: noch nicht tief genug, bergauf, aus einem zu tiefen Loch nicht heraus oder ein zu niedriger Rand. */
export type FlowStop = 'shallow' | 'uphill' | 'pit' | 'bank';

/** Wie die Rinne gerade steht: wo schon Wasser hinkommt, wie es weitergehen kann und was als Nächstes fehlt. */
export interface FlowGuide {
  readonly state: NeedState;
  /** Von der roten Fahne bis zum letzten Punkt, den das Wasser erreicht. */
  readonly wet: readonly Point[];
  /** Vorschlag von dort zur blauen Fahne; leer, wenn die Rinne fertig ist. */
  readonly ahead: readonly Point[];
  readonly stop: FlowStop | null;
}

/** So viel tiefer als nötig darf die Sohle sein, bevor Zuschütten leichter ist, als alles Folgende so tief zu graben. */
const PIT_CM = 40;

/** Gerade Treppe aus Nachbarpunkten, ohne den Anfang. */
function stairs(from: Point, to: Point): Point[] {
  const out: Point[] = [];
  let [x, y] = from;
  while (x !== to[0] || y !== to[1]) {
    if (Math.abs(to[0] - x) > Math.abs(to[1] - y)) x += Math.sign(to[0] - x);
    else y += Math.sign(to[1] - y);
    out.push([x, y]);
  }
  return out;
}

export function flowGuide(need: Flow, plot: Plot): FlowGuide {
  const deep = (p: Point) => plot.inside(p) && plot.ground(p) - plot.cm(p) >= need.depth;
  // Am Ziel darf es hinauslaufen, sonst müssen die Ufer höher sein als der Grund.
  const lowBank = ([x, y]: Point): Point | undefined => STRAIGHT.map(([dx, dy]): Point => [x + dx, y + dy])
    .find((bank) => plot.inside(bank) && !deep(bank) && plot.cm(bank) <= plot.cm([x, y]));
  const holds = (p: Point) => deep(p) && (same(p, need.to) || !lowBank(p));
  const away = ([x, y]: Point) => Math.abs(x - need.to[0]) + Math.abs(y - need.to[1]);
  const want = away(need.from) + 1;
  const start = holds(need.from);
  const steps = start ? walk(plot, need.from, need.to, STRAIGHT, (a, b) => holds(b) && plot.cm(b) <= plot.cm(a)) : [];
  const done = steps.length > 0 && same(steps.at(-1)!.at, need.to);
  let end = done ? steps.length - 1 : 0;
  for (let n = 1; !done && n < steps.length; n++) if (away(steps[n]!.at) < away(steps[end]!.at)) end = n;
  const wet: Point[] = [];
  for (let n = steps.length ? end : -1; n >= 0; n = steps[n]!.back) wet.unshift(steps[n]!.at);
  if (done) return { state: state(need, want, want, []), wet, ahead: [], stop: null };

  const last = wet.at(-1);
  const ahead = last ? stairs(last, need.to) : [need.from, ...stairs(need.from, need.to)];
  const next = ahead[0]!;
  let stop: FlowStop;
  let mark: Mark;
  if (last && plot.ground(next) - need.depth - plot.cm(last) > PIT_CM) [stop, mark] = ['pit', { at: last, fix: 'raise' }];
  else if (!deep(next)) [stop, mark] = ['shallow', { at: next, fix: 'lower' }];
  else if (last && plot.cm(next) > plot.cm(last)) [stop, mark] = ['uphill', { at: next, fix: 'lower' }];
  else {
    const bank = lowBank(next);
    [stop, mark] = bank ? ['bank', { at: bank, fix: 'raise' }] : ['shallow', { at: next, fix: 'lower' }];
  }
  const have = last ? Math.max(0, Math.min(want - 1, want - away(last))) : 0;
  return { state: state(need, have, want, [mark]), wet, ahead, stop };
}

const flow = (need: Flow, plot: Plot): NeedState => flowGuide(need, plot).state;

type Way = Extract<Need, { kind: 'way' }>;

function wayRules(need: Way, plot: Plot): { start: boolean; step: (a: Point, b: Point) => boolean } {
  // Anfang und Ende gehören zur Umgebung: Man baut den Weg, nicht das Ziel tiefer.
  const kept = (p: Point) => Math.abs(plot.cm(p) - plot.ground(p)) <= need.step;
  const slope = diagonalStep(need.step);
  return {
    start: kept(need.from),
    step: (a, b) => Math.abs(plot.cm(a) - plot.cm(b)) <= (a[0] === b[0] || a[1] === b[1] ? need.step : slope) && (!same(b, need.to) || kept(b)),
  };
}

function way(need: Way, plot: Plot): NeedState {
  const { start, step } = wayRules(need, plot);
  return reach(need, plot, need.from, need.to, AROUND, start, step, 'raise');
}

/** Der kürzeste befahrbare Weg des Platzes vom Anfang zum Ziel, zum Zeichnen; leer, solange es keinen gibt. */
export function wayOn(job: Pick<Job, 'size' | 'needs'>, spot: Spot, scene: Scene): Point[] {
  const need = job.needs.find((n) => n.kind === 'way');
  if (!need) return [];
  const plot = plotOf(job, spot, scene);
  const { start, step } = wayRules(need, plot);
  const steps = start ? walk(plot, need.from, need.to, AROUND, step) : [];
  if (steps.length === 0 || !same(steps.at(-1)!.at, need.to)) return [];
  const route: Point[] = [];
  for (let n = steps.length - 1; n >= 0; n = steps[n]!.back) route.unshift(steps[n]!.at);
  return route;
}

/** Höhe, ab der Wasser vom Punkt `at` aus über den Rand des Platzes liefe. */
export function spillLevel(plot: Plot, at: Point): Cm {
  const level = new Map([[indexOf(plot, at), plot.cm(at)]]);
  const open: [Point, Cm][] = [[at, plot.cm(at)]];
  const closed = new Set<number>();
  while (open.length) {
    let k = 0;
    for (let n = 1; n < open.length; n++) if (open[n]![1] < open[k]![1]) k = n;
    const [[p, h]] = open.splice(k, 1) as [[Point, Cm]];
    if (closed.has(indexOf(plot, p))) continue;
    closed.add(indexOf(plot, p));
    if (p[0] === 0 || p[1] === 0 || p[0] === plot.width - 1 || p[1] === plot.height - 1) return h;
    for (const [dx, dy] of AROUND) {
      const next: Point = [p[0] + dx, p[1] + dy];
      const through = Math.max(h, plot.cm(next));
      if (through >= (level.get(indexOf(plot, next)) ?? Infinity)) continue;
      level.set(indexOf(plot, next), through);
      open.push([next, through]);
    }
  }
  return plot.cm(at);
}

/** Punkte unter Wasser um `at`, wenn der Platz bis zum Überlaufen voll ist. */
function filled(plot: Plot, at: Point): { spill: Cm; wet: Point[] } {
  const spill = spillLevel(plot, at);
  const wet: Point[] = [];
  const seen = new Set([indexOf(plot, at)]);
  const stack: Point[] = plot.cm(at) < spill ? [at] : [];
  for (let p = stack.pop(); p; p = stack.pop()) {
    wet.push(p);
    for (const [dx, dy] of STRAIGHT) {
      const next: Point = [p[0] + dx, p[1] + dy];
      if (!plot.inside(next) || seen.has(indexOf(plot, next)) || plot.cm(next) >= spill) continue;
      seen.add(indexOf(plot, next));
      stack.push(next);
    }
  }
  return { spill, wet };
}

/** Wo auf dem Platz Wasser steht oder läuft und wie hoch, zum Zeichnen: in Teichen am Überlauf, in Rinnen `FLOW_CM` über dem Grund. */
export function waterOn(job: Pick<Job, 'size' | 'needs'>, spot: Spot, scene: Scene): { at: Point; cm: Cm }[] {
  const plot = plotOf(job, spot, scene);
  return job.needs.flatMap((need) => {
    if (need.kind === 'pool') {
      const { spill, wet } = filled(plot, need.at);
      return wet.map((at) => ({ at, cm: spill - POOL_FREE_CM }));
    }
    if (need.kind !== 'flow') return [];
    return pointsOf([[0, 0], [plot.width - 1, plot.height - 1]]).filter((p) => plot.ground(p) - plot.cm(p) >= need.depth).map((at) => ({ at, cm: plot.cm(at) + FLOW_CM }));
  });
}
const FLOW_CM = 15;
/** So viel Rand bleibt über dem Wasser sichtbar. */
const POOL_FREE_CM = 10;

function pool(need: Extract<Need, { kind: 'pool' }>, plot: Plot): NeedState {
  const { spill, wet } = filled(plot, need.at);
  const deep = wet.filter((p) => spill - plot.cm(p) >= need.depth).length;
  const lining = need.lining ? materialId(need.lining) : null;
  const bare = lining === null ? [] : wet.filter((p) => plot.material(p) !== lining);
  const want = need.cells + (lining === null ? 0 : 1);
  const marks: Mark[] = deep < need.cells ? [{ at: need.at, fix: 'lower' }] : bare.map((at) => ({ at, fix: 'cover' }));
  return state(need, Math.min(deep, need.cells) + (lining !== null && deep >= need.cells && !bare.length ? 1 : 0), want, marks);
}
