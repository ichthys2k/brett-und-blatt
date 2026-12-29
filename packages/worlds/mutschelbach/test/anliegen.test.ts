/** Gibt es für die Aufträge der Leute in der Welt überhaupt Plätze, und gehen sie dort mit dem echten Gestein auf? */
import { describe, expect, it } from 'vitest';
import { JOBS, findSpot, needText, pointsOf, toWorld } from '@brett-und-blatt/anliegen';
import { TrialSite, solveJob } from '@brett-und-blatt/anliegen/testing';
import { CELL_M, TILE_CELLS, freezeGround, type Region } from '@brett-und-blatt/gelaende';
import { HOME_STRATA, digRefusal } from '../src/abbau';
import { baueBiome } from '../src/biome';
import { BIOME } from '../src/biome/index';
import { Kollision } from '../src/kollision';
import { bodenschatzAn } from '../src/vorkommen';
import { holeSpielWelt } from '../src/welt';

const welt = holeSpielWelt();
/** 640 × 768 m östlich der Stadt, mit dem Startgebiet darin. */
const REGION: Region = { id: 'heimat', layer: 'group', owner: 'probe', tx: 1, tz: -9, tw: 10, th: 12 };
const ground = freezeGround(REGION, welt.relief.y);
const refusal = digRefusal(welt.relief, [welt.kollision, new Kollision(baueBiome(welt, BIOME).blocker)]);
const asked = new Map<string, boolean>();
const mayChange = (i: number, j: number): boolean => {
  const a = i - REGION.tx * TILE_CELLS;
  const b = j - REGION.tz * TILE_CELLS;
  if (a < 1 || b < 1 || a >= ground.width - 1 || b >= ground.height - 1) return false;
  const key = `${i},${j}`;
  let free = asked.get(key);
  if (free === undefined) asked.set(key, (free = refusal(i, j) === null));
  return free;
};
const land = { mayChange, ground: (i: number, j: number) => ground.cm[(j - REGION.tz * TILE_CELLS) * ground.width + i - REGION.tx * TILE_CELLS]! };
const corners = Array.from({ length: (ground.width / 8) * (ground.height / 8) }, (_, n) => ({
  i: REGION.tx * TILE_CELLS + (n % (ground.width / 8)) * 8,
  j: REGION.tz * TILE_CELLS + Math.floor(n / (ground.width / 8)) * 8,
}));

/** Kein Platz doppelt, und keiner auf den Rohstofflagern: Dort wird später gegraben. */
const used = new Set<string>();
const open = { ...land, mayChange: (i: number, j: number) => !used.has(`${i},${j}`) && mayChange(i, j) && !bodenschatzAn(i * CELL_M, j * CELL_M) };

describe('Plätze für die Aufträge der Leute östlich der Stadt', () => {
  for (const job of JOBS) {
    it(job.title, () => {
      const spot = findSpot(job, open, corners);
      expect(spot, 'kein passender Platz').not.toBeNull();
      for (const p of pointsOf([[0, 0], [job.size[0] - 1, job.size[1] - 1]])) {
        const { i, j } = toWorld(spot!, p);
        used.add(`${i},${j}`);
      }
      const trial = new TrialSite(REGION, ground, HOME_STRATA, (i, j) => !mayChange(i, j));
      const state = solveJob(job, trial, spot!);
      expect(state.needs.filter((n) => !n.done).map((n) => `${needText(n.need)}: ${n.have} von ${n.want}`)).toEqual([]);
    });
  }
});
