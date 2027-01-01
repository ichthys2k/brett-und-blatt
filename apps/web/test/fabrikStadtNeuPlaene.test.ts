/*
 * Gleise und Großprojekte in der neuen Stadt (`stadt=neu`): Neue führen nicht hinein, die Marienkirche geht weiter, und was
 * schon steht, bleibt. Der Schalter gilt ab dem Laden, darum steht er vor allen Importen.
 */
import { WARE, type WareKey } from '@brett-und-blatt/fabrik';
import { areaAt } from '@brett-und-blatt/fabrik-gelaende/area';
import { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { cellsAt, progressOf, newProject, PROJECT_IDS } from '@brett-und-blatt/fabrik-gelaende/projects';
import { CITY_CLOSED, CITY_NO_RAIL, cityPlot, cityPoint, cityTrack } from '@brett-und-blatt/fabrik-gelaende/stadtSperre';
import { refOf } from '@brett-und-blatt/fabrik-gelaende/railPlans';
import { previewPlot } from '@brett-und-blatt/fabrik-gelaende/shared/tools';
import { Works, exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';
import { KIRCHPLATZ, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { cityPlace } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { describe, expect, it, vi } from 'vitest';
import { cityRail, planRail, suggestJob } from '../src/console/bahn/railModel';
import { closeCity } from '../src/console/fabrikGelaende/citySperre';
import { churchProgress, churchSolids } from '../src/console/fabrikGelaende/cityChurch';
import type { GroupRunner } from '../src/console/gruppen/groupRunner';
import { placeFor } from '../src/console/fabrikGelaende/projectSite';
import { Runner } from '../src/console/fabrikGelaende/runner';

vi.hoisted(() => {
  (globalThis as { location?: unknown }).location = { hash: '#/welt/mutschelbach?allein=1&stadt=neu&fabrik=1&grossprojekt=1' };
});

/** Wie weit die Baufelder eines Projekts in die Stadt reichen. */
const inCity = (hill: Hill): number => cellsAt(hill, hill.project!.kind, hill.project!.place!).filter((cell) => {
  const { side, corner } = hill.area;
  return cityPoint(corner.x + (cell % side) + 0.5, corner.z + Math.floor(cell / side) + 0.5);
}).length;

const deliver = (hill: Hill, goods: Partial<Record<WareKey, number>>): void =>
  Object.entries(goods).forEach(([key, n]) => { hill.site.stock[WARE[key as WareKey]]! += n; });

/** Ein Stand mit einem Bauplatz in der Stadt, wie er ohne den Schalter entsteht (an der Sperre der Hand vorbei). */
function cityWorks(): { runner: Runner; area: number } {
  const ground = cityPlace();
  const runner = new Runner(new Works(new Hill(ground), ground));
  for (const [tx, tz] of [[1, -1], [1, 0], [-2, 0], [-2, -1], [0, 1], [1, 1]] as const) {
    const region = areaAt(tx, tz);
    if (!region.buildable || region.existing !== null || !cityPlot(tx, tz)) continue;
    const preview = previewPlot(runner.works, tx, tz);
    if (typeof preview === 'string') continue;
    expect(Runner.prototype.found.call(runner, preview.move)).toBe(true);
    return { runner, area: runner.works.hills.length - 1 };
  }
  throw new Error('Kein Platz in der Stadt gefunden.');
}

const welt = holeSpielWelt();
const outside = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);

describe('Gleise', () => {
  const track = (a: [number, number], b: [number, number]) => ({ format: 1 as const, kind: 'rail' as const, points: [a, b].map(([x, z]) => ({ x: x * 100, z: z * 100, y: 0 })) });

  it('führen nicht durch die Stadt, auch nicht zwischen zwei Punkten davor', () => {
    expect(cityTrack(track([-300, 0], [300, 0]))).toBe(true);
    expect(cityTrack(track([-300, -300], [300, -300]))).toBe(false);
  });

  it('bekommen beim Abstecken die Meldung, außerhalb nicht', () => {
    const { works } = cityWorks().runner;
    const peg = (x: number, z: number) => ({ x, z, up: 0, build: 'earth' as const });
    expect(planRail(works, [peg(-20, 0), peg(20, 0)]).problems[0]).toBe(CITY_NO_RAIL);
    const far = exampleWorks(outside);
    const [a, b] = far.stores().map((s) => far.centre(s.ref));
    expect(planRail(far, [peg(a!.x, a!.z), peg(b!.x, b!.z)]).problems).not.toContain(CITY_NO_RAIL);
    expect(cityRail(works, track([-300, -300], [-200, -300]))).toBeNull();
    // Der Vorschlag sieht die Stadt als gesperrt.
    const job = suggestJob(works, peg(-150, 0), peg(150, 0), { radius: 40, grade: 40 });
    expect(job.tabu.some((t) => t === 1)).toBe(true);
  });
});

describe('Gleisplanung der gemeinsamen Stadt', () => {
  it('plant und baut nichts durch die Stadt, außerhalb schon', () => {
    const { runner } = cityWorks();
    const sent: string[] = [];
    const track = (z: number) => ({ format: 1 as const, kind: 'rail' as const, points: [-300, 300].map((x) => ({ x: x * 100, z: z * 100, y: 0 })) });
    const plan = (z: number) => ({ from: { site: 1, id: 1 }, to: { site: 2, id: 1 }, track: track(z), owner: null as never });
    Object.assign(runner, { planRail: () => (sent.push('plan'), true), buildPlan: () => (sent.push('build'), true) });
    closeCity(runner, () => false, true);
    const group = runner as unknown as GroupRunner;
    runner.works.plans = [plan(0), plan(-300)];
    expect(group.planRail({ from: { area: 0, id: 1 }, to: { area: 1, id: 1 }, track: track(0) })).toBe(false);
    expect(group.buildPlan(refOf(plan(0)), 0)).toBe(false);
    expect(sent).toEqual([]);
    expect(group.planRail({ from: { area: 0, id: 1 }, to: { area: 1, id: 1 }, track: track(-300) })).toBe(true);
    expect(group.buildPlan(refOf(plan(-300)), 0)).toBe(true);
    expect(sent).toEqual(['plan', 'build']);
  });
});

describe('Großprojekte', () => {
  it('beginnen außerhalb der Stadt wie bisher, und die Kirche wächst auf dem Kirchplatz', () => {
    for (const kind of ['church', 'wall'] as const) {
      const runner = new Runner(exampleWorks(outside));
      expect(runner.startProject(0, kind), kind).toBe(true);
    }
    const runner = new Runner(exampleWorks(outside));
    const hill = runner.works.hills[0]!;
    expect(runner.startProject(0, 'church')).toBe(true);
    deliver(hill, { ashlar: 60, gravel: 40 });
    expect(runner.bringToProject(0)).toBe(true);
    expect(progressOf(hill.project!, hill.site.delivered).section).toBe(1);
    expect(churchProgress(runner.works.hills)?.section).toBe(1);
    const [body] = churchSolids(runner.works.hills);
    expect(Math.hypot(body!.position[0] - KIRCHPLATZ.x, body!.position[2] - KIRCHPLATZ.z)).toBeLessThan(3);
    expect(cityPoint(KIRCHPLATZ.x, KIRCHPLATZ.z)).toBe(true);
  });

  it('außer der Kirche nicht in der Stadt; begonnene bleiben', () => {
    const { runner, area } = cityWorks();
    const hill = runner.works.hills[area]!;
    for (const kind of PROJECT_IDS.filter((id) => id !== 'church')) {
      if (runner.startProject(area, kind)) {
        expect(inCity(hill), kind).toBe(0);
        runner.dropProject(area);
      } else expect(runner.message?.text, kind).toBe(CITY_CLOSED);
    }
    // Die Kirche beginnt auch hier, und ihre Züge gehen durch.
    expect(runner.startProject(area, 'church')).toBe(true);
    deliver(hill, { ashlar: 60, gravel: 40 });
    expect(runner.bringToProject(area)).toBe(true);
    expect(churchProgress(runner.works.hills)?.section).toBe(1);
    // Ein früher begonnenes Projekt in der Stadt bleibt, wo es ist.
    const place = { ...hill.project!.place! };
    hill.project = { ...newProject('wall', place, hill.site.delivered) };
    runner.frame(1, []);
    expect(hill.project.place).toEqual(place);
    expect(placeFor(hill, 'wall')).not.toBeNull();
  });
});
