/**
 * Testspieler für Anliegen: gräbt und schüttet mit denselben Befehlen und demselben Rutschen wie die Welt, bis alles stimmt. Damit
 * ist für jeden Auftrag und jeden Platz belegt, dass er geht. Er schaufelt schlicht drauflos; Kinder kommen oft mit weniger aus.
 */
import { DigSite, TILE_CELLS, freezeGround, type Cm, type FrozenGround, type HeightField, type Region, type SpeciesId, type Strata } from '@brett-und-blatt/gelaende';
import type { WareKey } from '@brett-und-blatt/fabrik';
import { checkJob, checkNeed, materialId, plotOf, spillLevel, type JobState, type Plot } from '../check';
import { pointsOf, toWorld, type Scene, type Spot } from '../place';
import type { Job, MaterialKey, Need, Point } from '../types';

/** Gebiet mit eigenem Gelände, Wald und Lieferstand. */
export class TrialSite {
  readonly site: DigSite;
  readonly trees = new Map<string, SpeciesId>();
  readonly brought: Partial<Record<WareKey, number>> = {};
  /** Bewegte Einheiten, Graben und Schütten zusammen; 25 sind eine Ware. */
  moved = 0;
  private seq = 0;

  constructor(readonly region: Region, private readonly frozen: FrozenGround, strata: Strata, holds?: (i: number, j: number) => boolean) {
    this.site = new DigSite(region, frozen, strata, undefined, holds);
  }

  get scene(): Scene {
    return {
      field: this.site as HeightField,
      ground: (i, j) => this.frozen.cm[(j - this.region.tz * TILE_CELLS) * this.frozen.width + i - this.region.tx * TILE_CELLS]!,
      tree: (i, j) => {
        const species = this.trees.get(`${i},${j}`);
        return species ? { species, stage: 1 } : null;
      },
      brought: this.brought,
    };
  }

  dig(spot: Spot, p: Point, units: number): void {
    this.change(spot, p, units, null);
  }

  dump(spot: Spot, p: Point, units: number, material: MaterialKey): void {
    this.change(spot, p, units, materialId(material));
  }

  /** Bringt den Punkt auf die Höhe `to`. */
  level(spot: Spot, p: Point, to: Cm, material: MaterialKey = 'soil'): void {
    const { i, j } = toWorld(spot, p);
    const h = this.site.cm(i, j);
    if (h > to) this.dig(spot, p, h - to);
    else this.dump(spot, p, to - h, material);
  }

  private change(spot: Spot, p: Point, units: number, material: number | null): void {
    const { i, j } = toWorld(spot, p);
    for (let left = Math.round(units); left > 0; left -= 1000) {
      const command = { tick: 0, seq: this.seq++, region: this.region.id, i, j, units: Math.min(1000, left) };
      const done = this.site.apply(material === null ? { ...command, kind: 'dig' } : { ...command, kind: 'dump', material });
      this.moved += done.reduce((sum, [, n]) => sum + n, 0);
    }
  }
}

const REGION: Region = { id: 'probe', layer: 'group', owner: 'probe', tx: 0, tz: 0, tw: 2, th: 2 };
/** Wie daheim: 40 cm Erde, darunter Lehm, darunter Kalk. */
const STRATA: Strata = { version: 1, bands: (_i, _j, ground) => [{ material: 1, bottom: ground - 40 }, { material: 2, bottom: ground - 200 }, { material: 4, bottom: -5000 }] };
export const TRIAL_SPOT: Spot = { i: 20, j: 20, turn: 0 };

/** Übungsplatz, der genau so stark fällt wie im Auftrag angegeben, mit kleinen Unebenheiten. */
export function trialFor(job: Pick<Job, 'fall'>): TrialSite {
  const ground = freezeGround(REGION, (x, z) => 60 - (job.fall * z) / 200 + 0.03 * Math.sin(x * 0.7) * Math.cos(z * 0.5));
  return new TrialSite(REGION, ground, STRATA);
}

/** Spielt den Auftrag durch. Höchstens `rounds` Durchgänge, weil ein Handgriff einen anderen wieder stören kann. */
export function solveJob(job: Job, trial: TrialSite, spot: Spot, rounds = 12): JobState {
  for (let round = 0; round < rounds; round++) {
    for (const need of job.needs) {
      for (let turn = 0; turn < 12; turn++) {
        const plot = plotOf(job, spot, trial.scene);
        if (checkNeed(need, plot).done) break;
        work(need, plot, trial, spot, turn);
        trial.site.settle();
      }
    }
    const state = checkJob(job, spot, trial.scene);
    if (state.done) return state;
  }
  return checkJob(job, spot, trial.scene);
}

function work(need: Need, plot: Plot, trial: TrialSite, spot: Spot, turn: number): void {
  switch (need.kind) {
    case 'flat': {
      const points = pointsOf(need.area);
      const mean = Math.round(points.reduce((sum, p) => sum + plot.cm(p), 0) / points.length);
      for (const p of points) trial.level(spot, p, mean);
      return;
    }
    case 'pit':
      // Etwas tiefer als verlangt, damit noch ein Belag hineinpasst.
      for (const p of middle(need.area, need.cells)) trial.level(spot, p, Math.min(plot.cm(p), plot.ground(p) - need.depth - 15));
      return;
    case 'mound':
      for (const p of middle(need.area, need.cells)) trial.level(spot, p, Math.max(plot.cm(p), plot.ground(p) + need.height + 10 + turn * 10), 'clay');
      return;
    case 'flow': {
      const path = staircase(need.from, need.to);
      const own = new Set(path.map(String));
      let at = Infinity;
      for (const p of path) {
        const banks = path.at(-1) === p ? [] : around(p).filter((q) => plot.inside(q) && !own.has(String(q))).map((q) => plot.cm(q) - 5);
        at = Math.min(at, plot.cm(p), plot.ground(p) - need.depth, ...banks);
        trial.level(spot, p, at);
      }
      return;
    }
    case 'pool': {
      const disc = closest(need.at, need.cells, plot);
      const inside = new Set(disc.map(String));
      const rim = disc.flatMap(around).filter((p) => plot.inside(p) && !inside.has(String(p)));
      const lining = need.lining ? 10 : 0;
      const target = Math.min(spillLevel(plot, need.at), ...rim.map((p) => plot.cm(p))) - need.depth - 5 - turn * 5;
      if (spillLevel(plot, need.at) - Math.max(...disc.map((p) => plot.cm(p))) < need.depth) for (const p of disc) trial.level(spot, p, Math.min(plot.cm(p), target - lining));
      trial.site.settle();
      if (need.lining) {
        const spill = spillLevel(plot, need.at);
        for (const p of closest(need.at, plot.width * plot.height, plot)) {
          if (plot.cm(p) < spill + 5 && plot.material(p) !== materialId(need.lining) && Math.hypot(p[0] - need.at[0], p[1] - need.at[1]) < 8) trial.dump(spot, p, 5, need.lining);
        }
      }
      return;
    }
    case 'way': {
      const path = staircase(need.from, need.to);
      const a = plot.ground(need.from);
      const b = plot.ground(need.to);
      path.forEach((p, n) => trial.level(spot, p, Math.round(a + ((b - a) * n) / (path.length - 1))));
      return;
    }
    case 'cover':
      for (const p of pointsOf(need.area)) if (plot.material(p) !== materialId(need.material)) trial.dump(spot, p, 8, need.material);
      return;
    case 'trees': {
      const id: SpeciesId = need.species === 'spruce' ? 2 : 1;
      let left = need.count;
      for (const p of pointsOf(need.area)) {
        const { i, j } = toWorld(spot, p);
        if (left > 0 && i % 2 === 0 && j % 2 === 0) {
          trial.trees.set(`${i},${j}`, id);
          left--;
        }
      }
      return;
    }
    case 'goods':
      Object.assign(trial.brought, need.goods);
  }
}

const around = ([x, y]: Point): Point[] => [[x + 1, y], [x, y + 1], [x - 1, y], [x, y - 1]];

const closest = (at: Point, count: number, plot: Pick<Plot, 'width' | 'height'>): Point[] =>
  pointsOf([[0, 0], [plot.width - 1, plot.height - 1]])
    .sort((p, q) => Math.hypot(p[0] - at[0], p[1] - at[1]) - Math.hypot(q[0] - at[0], q[1] - at[1]))
    .slice(0, count);

function middle([[x0, y0], [x1, y1]]: Extract<Need, { area: unknown }>['area'], count: number): Point[] {
  const far = (p: Point) => Math.hypot(p[0] - (x0 + x1) / 2, p[1] - (y0 + y1) / 2);
  return pointsOf([[x0, y0], [x1, y1]]).sort((p, q) => far(p) - far(q)).slice(0, count);
}

/** Gerader Weg in Rasterschritten ohne Schräge, damit überall ein Ufer daneben passt. */
function staircase(from: Point, to: Point): Point[] {
  const out: Point[] = [from];
  let [x, y] = from;
  const dx = Math.abs(to[0] - x);
  const dy = Math.abs(to[1] - y);
  for (let a = 0, b = 0; a < dx || b < dy;) {
    if (b >= dy || (a < dx && (a + 1) * dy <= (b + 1) * dx)) { x += Math.sign(to[0] - x); a++; } else { y += Math.sign(to[1] - y); b++; }
    out.push([x, y]);
  }
  return out;
}

