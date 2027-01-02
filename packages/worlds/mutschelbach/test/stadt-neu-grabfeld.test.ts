/** Neue Stadt (`stadt=neu`): Das Grabfeld weicht ihrem Boden, und offene Aufträge liegen östlich vor der Mauer. */
import { describe, expect, it } from 'vitest';
import { checkJob, needText } from '@brett-und-blatt/anliegen';
import { TrialSite, solveJob } from '@brett-und-blatt/anliegen/testing';
import { CELL_M, editable, toCm, type LiveField } from '@brett-und-blatt/gelaende';
import { DigWork, giverSpot, jobPoints, type JobSite } from '@brett-und-blatt/graben';
import { withTerrain, TerrainSource } from '../src/abbau';
import { digPlace, freshDigSite } from '../src/graben';
import { DEPOSITS } from '../src/grabgebiete';
import { stadtFlaeche } from '../src/stadtNeu/an';
import { ERSATZPLAETZE, auftragsPlaetze } from '../src/stadtNeu/anliegen';
import { ohneGrabfeld, sicht } from '../src/stadtNeu/grabfeld';
import { abstandMauer } from '../src/stadtNeu/plan';
import { mitNeuerStadt } from '../src/stadtNeu/viertel';
import { cityPlace, freshCity } from '../src/stadtBoden';
import { traufWald } from '../src/trauf';
import { TUEFTEL_PLAETZE } from '../src/tueftelOrte';
import { bodenschatzAn } from '../src/vorkommen';
import { holeSpielWelt } from '../src/welt';

const welt = holeSpielWelt();
const neu = mitNeuerStadt(welt, true);
const place = digPlace(welt);
const site = freshDigSite(welt, 'probe');
const rocks = new Set([...DEPOSITS.boulders, ...DEPOSITS.oreRocks, ...DEPOSITS.claySpots].map(({ i, j }) => `${i},${j}`));
/* Der Hangwald, wie ihn schöne und schlichte Geräte zeichnen. */
const kronen = [...traufWald(6.2), ...traufWald(8.2)];
const imWald = (x: number, z: number): boolean => kronen.some((k) => Math.hypot(k.x - x, k.z - z) < k.r + 0.5);
const oldSite = (id: string): JobSite => DEPOSITS.jobs.find((s) => s.job.id === id)!;

describe('Grabfeld in der neuen Stadt', () => {
  /* Ein Feld, das überall einen Meter tief ausgehoben ist. */
  const dug: LiveField = {
    covers: () => true,
    cm: (i, j) => toCm(welt.relief.y(i * CELL_M, j * CELL_M)) - 100,
    surface: () => ({ material: 2, loose: false }),
    revision: () => 1,
  };
  const shown = ohneGrabfeld(dug, neu.relief.y, welt.relief.y);
  const source = new TerrainSource();
  source.set(shown);
  const relief = withTerrain(neu.relief, source);

  it('zeigt in der Stadt den neuen Boden ohne Gegrabenes', () => {
    for (const [x, z] of [[70.5, -63.5], [76, -74], [96, -68], [100.7, -20.3]] as const) {
      expect(relief.y(x, z)).toBe(neu.relief.y(x, z));
      expect(relief.abbau!.stoff(x, z)).toBeNull();
    }
  });

  it('behält außerhalb die Grube, im Auslauf auf dem neuen Boden', () => {
    for (const [x, z] of [[116, -80], [200, -80]] as const) {
      expect(stadtFlaeche(x, z, 1)).toBe(false);
      expect(relief.y(x, z)).toBeCloseTo(neu.relief.y(x, z) - 1, 1);
      expect(relief.abbau!.stoff(x, z)).not.toBeNull();
    }
  });

  it('lässt den Stand selbst, wie er ist, auch in der Sicht fürs Zeichnen', () => {
    // Feste Uhr: Der Wald im Stand zählt sonst nach der Wanduhr weiter, unter Last um einen Schritt.
    const still = { ...place, clock: () => 0 };
    const work = new DigWork(site, still);
    const view = sicht(work, ohneGrabfeld(work, neu.relief.y, welt.relief.y));
    expect(view.cm(38, -34)).toBe(toCm(neu.relief.y(76, -68)));
    expect(work.cm(38, -34)).toBe(place.base.cm(38, -34));
    expect(view.jobSites).toEqual(work.jobSites);
    expect(work.snapshot()).toEqual(new DigWork(site, still).snapshot());
  });
});

describe('Aufträge, die in der neuen Stadt lägen', () => {
  it('liegen ohne den Schalter, wo sie lagen', () => {
    expect(auftragsPlaetze(site, place, [], false)).toEqual({ place, gemerkt: [] });
  });

  it('ziehen um, solange niemand angefangen hat, und bleiben danach dort', () => {
    const first = auftragsPlaetze(site, place, [], true);
    expect([...first.gemerkt].sort()).toEqual(ERSATZPLAETZE.map((s) => s.job.id).sort());
    for (const other of ERSATZPLAETZE) expect(first.place.jobs).toContain(other);
    const begun = { ...site, jobs: [{ id: 'sun-dial', done: false, brought: [] }] };
    expect(auftragsPlaetze(begun, place, first.gemerkt, true).gemerkt).toContain('sun-dial');
  });

  it('bleiben am alten Platz, wenn dort schon angefangen wurde', () => {
    for (const done of [false, true]) {
      const begun = { ...site, jobs: [{ id: 'sun-dial', done, brought: [] }] };
      const { place: kept, gemerkt } = auftragsPlaetze(begun, place, [], true);
      expect(kept.jobs).toContain(oldSite('sun-dial'));
      expect([...gemerkt].sort()).toEqual(ERSATZPLAETZE.map((s) => s.job.id).filter((id) => id !== 'sun-dial').sort());
    }
    const { i, j } = jobPoints(oldSite('pancake-feast'))[5]!;
    const dugAt = { ...site, pits: site.pits.map((pit) => (editable(pit.region, i, j) ? { ...pit, columns: new Map([[(j - pit.region.tz * 32) * pit.ground.width + i - pit.region.tx * 32, { top: pit.ground.cm[(j - pit.region.tz * 32) * pit.ground.width + i - pit.region.tx * 32]! - 100, loose: [] }]]) } : pit)) };
    expect(new DigWork(dugAt as typeof site, place).cm(i, j)).not.toBe(place.base.cm(i, j));
    expect(auftragsPlaetze(dugAt as typeof site, place, [], true).gemerkt).not.toContain('pancake-feast');
  });

  it('hat für jeden Auftrag, der in die neue Stadt reicht, einen Ersatzplatz', () => {
    const inside = DEPOSITS.jobs.filter((at) => [giverSpot(at), ...jobPoints(at).map(({ i, j }) => ({ x: i * CELL_M, z: j * CELL_M }))].some(({ x, z }) => stadtFlaeche(x, z, 1)));
    expect(ERSATZPLAETZE.map((s) => s.job.id).sort()).toEqual(inside.map((s) => s.job.id).sort());
  });

  for (const at of ERSATZPLAETZE) {
    it(`${at.job.title}: der Ersatzplatz liegt frei vor der Mauer und geht auf`, () => {
      const others = new Set([...DEPOSITS.jobs, ...ERSATZPLAETZE.filter((s) => s !== at)].flatMap(jobPoints).map(({ i, j }) => `${i},${j}`));
      for (const [x, z] of Object.values(TUEFTEL_PLAETZE)) others.add(`${Math.round(x / CELL_M)},${Math.round(z / CELL_M)}`);
      const pit = site.pits.find(({ region }) => jobPoints(at).every(({ i, j }) => editable(region, i, j)))!;
      expect(pit, 'liegt nicht ganz in einem Gebiet').toBeDefined();
      for (const { i, j } of jobPoints(at)) {
        const [x, z] = [i * CELL_M, j * CELL_M];
        expect(abstandMauer(x, z) > 9 && !stadtFlaeche(x, z), `${i},${j} vor der Mauer`).toBe(true);
        expect(place.mayChange!(i, j) && !neu.kollision.blocked(x, z, 1) && !rocks.has(`${i},${j}`) && !others.has(`${i},${j}`) && !bodenschatzAn(x, z) && DEPOSITS.tree(i, j) === null, `${i},${j}`).toBe(true);
        expect(imWald(x, z), `${i},${j} unter Bäumen`).toBe(false);
      }
      const { x, z } = giverSpot(at);
      expect(welt.kollision.blocked(x, z, 0.6) || neu.kollision.blocked(x, z, 0.6) || stadtFlaeche(x, z) || imWald(x, z)).toBe(false);
      expect(new DigWork(site, place).checkSite(at).done).toBe(false);
      const trial = new TrialSite(pit.region, pit.ground, DEPOSITS.strata, (i, j) => !place.mayChange!(i, j) || stadtFlaeche(i * CELL_M, j * CELL_M, 1));
      const state = solveJob(at.job, trial, at.at);
      expect(state.needs.filter((n) => !n.done).map((n) => `${needText(n.need)}: ${n.have} von ${n.want}`)).toEqual([]);
      expect(checkJob(at.job, at.at, trial.scene).done).toBe(true);
    });
  }
});

describe('Aufträge in gemeinsamen Städten', () => {
  const shared = cityPlace();
  const city = freshCity('stadt');

  it('kennt am Server und auf den Geräten beide Plätze, und am zweiten lässt sich graben', () => {
    expect(shared.jobsElsewhere).toBe(ERSATZPLAETZE);
    for (const { i, j } of ERSATZPLAETZE.flatMap(jobPoints)) expect(shared.mayChange!(i, j), `${i},${j}`).toBe(true);
  });

  it('zeigt die zweiten Plätze nur mit dem Schalter', () => {
    const ids = (work: DigWork) => work.jobSites.map(({ at }) => at);
    expect(ids(new DigWork(city, shared))).toEqual(ids(new DigWork(city, { ...shared, jobsElsewhere: [] })));
    const neuSites = new DigWork(city, { ...shared, showElsewhere: true }).jobSites;
    expect(neuSites.find(({ job }) => job.id === 'sand-box')).toEqual(ERSATZPLAETZE.find((s) => s.job.id === 'sand-box'));
    expect(neuSites.find(({ job }) => job.id === 'first-hut')).toEqual(oldSite('first-hut'));
  });

  it('wird auch am zweiten Platz fertig, auf jedem Gerät gleich', () => {
    const other = ERSATZPLAETZE.find((s) => s.job.id === 'sand-box')!;
    const index = city.pits.findIndex(({ region }) => jobPoints(other).every(({ i, j }) => editable(region, i, j)));
    const pit = city.pits[index]!;
    const trial = new TrialSite(pit.region, pit.ground, DEPOSITS.strata, (i, j) => !shared.mayChange!(i, j));
    solveJob(other.job, trial, other.at);
    const built = { ...city, pits: city.pits.map((p, n) => (n === index ? { ...p, columns: trial.site.state().columns } : p)) };
    for (const showElsewhere of [false, true]) {
      expect(new DigWork(built, { ...shared, showElsewhere }).finish(oldSite('sand-box'))).toMatchObject({ kind: 'helped', job: 'sand-box' });
    }
    expect(new DigWork(built, { ...shared, jobsElsewhere: [] }).finish(oldSite('sand-box'))).toBeNull();
    expect(new DigWork(city, shared).finish(oldSite('sand-box'))).toBeNull();
  });
});
