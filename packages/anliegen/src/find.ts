/** Sucht in der Welt einen Platz, der zum Auftrag passt: überall grabbar und etwa so geneigt, wie der Auftrag es braucht. */
import type { Cm } from '@brett-und-blatt/gelaende';
import { pointsOf, toWorld, type Spot } from './place';
import type { Job } from './types';

export interface Land {
  ground(i: number, j: number): Cm;
  /** Darf hier gegraben werden (kein Bau, kein Weg, kein Wasser)? */
  mayChange(i: number, j: number): boolean;
}

/**
 * Wie schlecht der Platz passt, 0 = genau; `null` = gar nicht. Gemessen wird in Zentimetern je Schritt: falsches Gefälle, Gefälle
 * quer dazu und Buckel gegenüber einer glatten Schräge.
 */
export function misfit(job: Pick<Job, 'size' | 'fall'>, spot: Spot, land: Land): number | null {
  const [width, height] = job.size;
  const points = pointsOf([[0, 0], [width - 1, height - 1]]);
  const mx = (width - 1) / 2;
  const my = (height - 1) / 2;
  let [sum, sx, sy, xx, yy] = [0, 0, 0, 0, 0];
  const cms: number[] = [];
  for (const [x, y] of points) {
    const { i, j } = toWorld(spot, [x, y]);
    if (!land.mayChange(i, j)) return null;
    const h = land.ground(i, j);
    cms.push(h);
    sum += h;
    sx += h * (x - mx);
    sy += h * (y - my);
    xx += (x - mx) ** 2;
    yy += (y - my) ** 2;
  }
  const mean = sum / points.length;
  const across = sx / xx;
  const along = sy / yy;
  const bumps = points.reduce((total, [x, y], n) => total + Math.abs(cms[n]! - mean - across * (x - mx) - along * (y - my)), 0) / points.length;
  return Math.abs(-along - job.fall) + Math.abs(across) + bumps / 4;
}

/** Der am besten passende Platz unter den Ecken `corners`, oder `null`, wenn keiner höchstens `limit` abweicht. */
export function findSpot(job: Pick<Job, 'size' | 'fall'>, land: Land, corners: Iterable<{ i: number; j: number }>, limit = 6 + job.fall * 0.4): Spot | null {
  let best: Spot | null = null;
  let least = limit;
  for (const { i, j } of corners) {
    for (const turn of [0, 1, 2, 3] as const) {
      const spot = { i, j, turn };
      const off = misfit(job, spot, land);
      if (off === null || off > least) continue;
      least = off;
      best = spot;
    }
  }
  return best;
}
