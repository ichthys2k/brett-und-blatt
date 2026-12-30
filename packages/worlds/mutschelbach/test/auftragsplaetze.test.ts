/** Die festen Plätze der ersten Aufträge: frei, getrennt, am Anfang offen und mit dem echten Gestein zu schaffen. */
import { describe, expect, it } from 'vitest';
import { JOBS, checkJob, needText, pointsOf, toWorld } from '@brett-und-blatt/anliegen';
import { TrialSite, solveJob } from '@brett-und-blatt/anliegen/testing';
import { CELL_M, editable } from '@brett-und-blatt/gelaende';
import { DigWork, giverSpot, jobPoints, needsFactory } from '@brett-und-blatt/graben';
import { digPlace, freshDigSite } from '../src/graben';
import { DEPOSITS } from '../src/grabgebiete';
import { TUEFTEL_PLAETZE } from '../src/tueftelOrte';
import { bodenschatzAn } from '../src/vorkommen';
import { holeSpielWelt } from '../src/welt';

const welt = holeSpielWelt();
const place = digPlace(welt);
const site = freshDigSite(welt, 'probe');
const rocks = new Set([...DEPOSITS.boulders, ...DEPOSITS.claySpots].map(({ i, j }) => `${i},${j}`));

describe('Plätze der ersten Aufträge', () => {
  it('hat jeden Auftrag nur einmal', () => {
    expect(new Set(DEPOSITS.jobs.map(({ job }) => job.id)).size).toBe(DEPOSITS.jobs.length);
    const all = DEPOSITS.jobs.flatMap(jobPoints).map(({ i, j }) => `${i},${j}`);
    expect(new Set(all).size).toBe(all.length);
  });

  it('hat für alle 42 Aufträge einen Platz, auf dem keine Rätseltafel steht', () => {
    expect(DEPOSITS.jobs.map(({ job }) => job.id).sort()).toEqual(JOBS.map((j) => j.id).sort());
    const points = new Set(DEPOSITS.jobs.flatMap(jobPoints).map(({ i, j }) => `${i},${j}`));
    expect(Object.entries(TUEFTEL_PLAETZE).filter(([, [x, z]]) => points.has(`${Math.round(x / CELL_M)},${Math.round(z / CELL_M)}`))).toEqual([]);
  });

  it('zeigt Aufträge mit Fabrikwaren nur, wo es eine Fabrik gibt', () => {
    const work = new DigWork(site, place);
    expect(DEPOSITS.jobs.filter(needsFactory).map(({ job }) => job.id)).toEqual(['shady-bench', 'wash-place', 'ditch-bridge', 'sheep-wash', 'woodpecker-grove', 'news-hill', 'rubble-hill', 'tanner-water', 'clear-water', 'bell-pit', 'sun-dial', 'pancake-feast', 'handcart-ramp', 'two-gutters', 'school-yard', 'guild-feast', 'inn-cellar', 'glass-garden', 'three-steps', 'engine-water', 'railway-feast', 'lookout-path', 'reading-garden', 'engine-shed', 'platform', 'jester-hill', 'fire-pond', 'crane-base', 'smoke-house']);
    expect(work.jobSites).toEqual(DEPOSITS.jobs.filter((at) => !needsFactory(at)));
    work.factory = true;
    expect(work.jobSites).toEqual(DEPOSITS.jobs);
  });

  for (const at of DEPOSITS.jobs) {
    it(at.job.title, () => {
      const pit = site.pits.find(({ region }) => jobPoints(at).every(({ i, j }) => editable(region, i, j)))!;
      expect(pit, 'liegt nicht ganz in einem Gebiet').toBeDefined();
      for (const { i, j } of jobPoints(at)) {
        expect(place.mayChange!(i, j) && !rocks.has(`${i},${j}`) && !bodenschatzAn(i * CELL_M, j * CELL_M) && DEPOSITS.tree(i, j) === null, `${i},${j}`).toBe(true);
      }
      const { x, z } = giverSpot(at);
      expect(welt.kollision.blocked(x, z, 0.6)).toBe(false);
      const work = new DigWork(site, place);
      expect(work.checkSite(at).done).toBe(false);
      const trial = new TrialSite(pit.region, pit.ground, DEPOSITS.strata, (i, j) => !place.mayChange!(i, j));
      const state = solveJob(at.job, trial, at.at);
      expect(state.needs.filter((n) => !n.done).map((n) => `${needText(n.need)}: ${n.have} von ${n.want}`)).toEqual([]);
      expect(checkJob(at.job, at.at, trial.scene).done).toBe(true);
      // Marken und Zeichnung rechnen mit denselben Punkten.
      expect(pointsOf([[0, 0], [at.job.size[0] - 1, at.job.size[1] - 1]]).map((p) => toWorld(at.at, p))).toEqual(jobPoints(at));
    });
  }
});
