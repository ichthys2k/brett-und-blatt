import { checkRegion, heightAt } from '@brett-und-blatt/gelaende';
import { DigWork, GUIDE_LINES, UPGRADES, guideStep, nextGoal, upgradeState, waresOf } from '@brett-und-blatt/graben';
import { loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { TerrainSource, withTerrain } from '../src/abbau';
import { SHARED_MINE_REGIONS } from '../src/abbauberge';
import { WASSER_Y } from '../src/geo/hoehe';
import { DIG_VERSIONS, digPlace, freshDigSite, guideTarget, treesAround, treesOf, withArea } from '../src/graben';
import { DEPOSITS, SLOPE, areaOf, digSiteAt, guideSite } from '../src/grabgebiete';
import { VORKOMMEN, bodenschatzAn, vorkommenRadius } from '../src/vorkommen';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const place = digPlace(welt);
const { start: DIG_START, boulders: BOULDERS, oreRocks: ORE_ROCKS } = DEPOSITS;
const start = () => new DigWork(freshDigSite(welt, 'test'), place);
const feet = { x: DIG_START.x, z: DIG_START.z };
const aim = { x: feet.x, z: feet.z - 3 };

function dig(work: DigWork, strokes: number): void {
  for (let k = 0; k < strokes; k += 1) work.step(0.25, { dig: true, dump: null, aim, feet });
}

describe('Grabgebiete auf den Lagern', () => {
  it('ist an der Startstelle frei, der Modus endet kurz hinter dem Rand', () => {
    expect(place.mayChange!(Math.round(aim.x / 2), Math.round(aim.z / 2))).toBe(true);
    expect(areaOf(start())).toBe(DEPOSITS);
    expect(digSiteAt(DEPOSITS, feet.x, feet.z)).toBe('kalk-lehm');
    expect(digSiteAt(DEPOSITS, 494, 226)).toBe('erz');
    expect(digSiteAt(DEPOSITS, 330, feet.z)).toBeNull();
    expect(digSiteAt(DEPOSITS, 0, 0)).toBeNull();
  });

  it('umfassen die ganzen Lager und lassen gemeinsame Berge frei', () => {
    for (const [id, site] of [['kalk-start', 'kalk-lehm'], ['lehm-start', 'kalk-lehm'], ['erz-start', 'erz'], ['sand-start', 'sand']] as const) {
      const v = VORKOMMEN.find((l) => l.id === id)!;
      const r = vorkommenRadius(v);
      for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) expect(digSiteAt(DEPOSITS, v.x + a!, v.z + b!), id).toBe(site);
    }
    const regions = freshDigSite(welt, 'test').pits.map((p) => p.region);
    expect(regions.map((r) => r.id)).toEqual(DEPOSITS.sites.map((s) => s.id));
    regions.forEach((r, n) => expect(checkRegion([...SHARED_MINE_REGIONS, ...regions.slice(0, n)], r), r.id).toBeNull());
  });

  it('ergänzt älteren Ständen neue Gebiete und lässt alles Gegrabene, wie es ist', () => {
    const fresh = freshDigSite(welt, 'test');
    const work = new DigWork({ ...fresh, pits: fresh.pits.slice(0, 2) }, place);
    dig(work, 12);
    const before = work.snapshot();
    const after = withArea(welt, before, DEPOSITS);
    expect(after.pits.map((p) => p.region.id)).toEqual(['kalk-lehm', 'erz', 'sand', 'steilhang', 'werkfeld']);
    expect(after.pits.slice(0, 2)).toEqual(before.pits);
    expect({ ...after, pits: null }).toEqual({ ...before, pits: null });
    expect(withArea(welt, after, DEPOSITS)).toBe(after);
    expect(loadWorksite(saveWorksite(after), DIG_VERSIONS).ok).toBe(true);
  });

  it('zeigt mit jedem Felsen und Erzbrocken auf eine Stelle, an der man wirklich darauf stößt', () => {
    for (const [rocks, material] of [[BOULDERS, 4], [ORE_ROCKS, 6]] as const) {
      expect(rocks.length).toBeGreaterThan(5);
      for (const { i, j } of rocks) {
        expect(place.mayChange!(i, j), `${i},${j}`).toBe(true);
        expect(bodenschatzAn(i * 2, j * 2)!.stoff).toBe(material);
      }
    }
  });

  it('ändert ohne Stich keine Höhe am Rasterpunkt und zeigt danach die Grube', () => {
    const source = new TerrainSource();
    const relief = withTerrain(welt.relief, source);
    const work = start();
    source.set(work);
    const before = relief.y(aim.x, aim.z);
    expect(before).toBeCloseTo(welt.relief.y(aim.x, aim.z), 0);
    dig(work, 24);
    expect(relief.y(aim.x, aim.z)).toBeLessThan(before - 0.2);
    expect(relief.y(aim.x, aim.z)).toBeGreaterThan(WASSER_Y + 3);
    source.set(null);
    expect(relief.y(aim.x, aim.z)).toBe(welt.relief.y(aim.x, aim.z));
  });

  it('verliert beim Neuladen weder Boden noch Beutel', () => {
    const work = start();
    dig(work, 24);
    const read = loadWorksite(saveWorksite(work.snapshot()), DIG_VERSIONS);
    if (!read.ok) throw new Error(read.reason);
    const again = new DigWork(read.worksite, place);
    expect(again.bag.materials.length).toBeGreaterThan(0);
    expect(again.bag).toEqual(work.bag);
    for (let x = aim.x - 6; x <= aim.x + 6; x += 2) expect(heightAt(again, x, aim.z)).toBe(heightAt(work, x, aim.z));
  });

  it('hat ein Wäldchen und Kalkstein unter den Felsen, die Startstelle bleibt frei', () => {
    const work = start();
    const trees = treesOf(work);
    expect(trees.length).toBeGreaterThan(20);
    expect(trees.length).toBeLessThan(60);
    expect(new Set(trees.map((t) => t.species))).toEqual(new Set([1, 2]));
    expect(treesAround(work, welt.relief.y, feet, 7)).toEqual([]);
    const { i, j } = BOULDERS[0]!;
    const rock = { x: i * 2, z: j * 2 };
    for (let k = 0; k < 40; k += 1) work.step(0.25, { dig: true, dump: null, aim: rock, feet: { x: rock.x - 4, z: rock.z } });
    expect(waresOf(work.bag, 'limestone')).toBeGreaterThanOrEqual(2);
  });

  it.each([['auf den Lagern', DEPOSITS], ['im früheren Gebiet am Hang', SLOPE]])('trägt %s vom ersten Baum bis zur Eisenhacke, ohne dass je etwas feststeckt', (_, area) => {
    const feet = area.start;
    let now = 1_800_000_000_000;
    const work = new DigWork(freshDigSite(welt, 'test', area), { ...digPlace(welt, area), clock: () => now });
    expect(areaOf(work)).toBe(area);
    const HOW: [RegExp, () => void][] = [
      [/fälle einen Baum/, () => {
        const tree = treesOf(work).find((t) => t.stage === 3)!;
        const at = { x: tree.i * 2, z: tree.j * 2 };
        for (let k = 0; k < 16; k += 1) work.step(0.25, { dig: true, dump: null, aim: at, feet: { x: at.x + 3, z: at.z }, tree });
      }],
      [/an den Felsen|nach Lehm|nach Bohnerz/, () => digAt(guideTarget(nextGoal(work.bag, work.gear, work.stations, work.now)!.step, work, feet)!)],
      [/Werkstatt/, () => {
        const deed = work.gear.tools.axe === 0 ? work.craft(UPGRADES[0]!, feet) : work.build(work.stations.length === 0 ? 'bench' : 'oven', feet, work.stations.length === 0 ? 0.6 : -0.6);
        expect(deed!.kind).toMatch(/crafted|built/);
      }],
      [/zur Werkbank/, () => {
        const next = UPGRADES.find((u) => work.gear.tools[u.tool] < u.tier && upgradeState(u, work.bag, work.gear, true) === 'ready')!;
        expect(work.craft(next, feet)).toMatchObject({ kind: 'crafted' });
      }],
      [/fülle den Ofen/, () => expect(work.stoke(work.near('oven', feet)!)).toMatchObject({ kind: 'stoked' })],
      [/der Ofen schmilzt/, () => (now += 10_000)],
      [/leere den Ofen/, () => expect(work.unload(work.near('oven', feet)!)).toMatchObject({ kind: 'smelted' })],
    ];
    const digAt = (at: { x: number; z: number }) => {
      for (let k = 0; k < 8; k += 1) work.step(0.25, { dig: true, dump: null, aim: at, feet: { x: at.x, z: at.z + 4 } });
      // Erde und Schiefer braucht man nicht, nach dem Ofen auch keinen Lehm; sie machen nur den Beutel voll.
      for (const id of work.stations.some((s) => s.kind === 'oven') ? [1, 2, 5] : [1, 5]) for (let k = 0; k < 20; k += 1) work.step(0.25, { dig: false, dump: id, aim: { x: at.x + 10, z: at.z + 14 }, feet: { x: at.x + 6, z: at.z + 14 } });
    };
    const seen: string[] = [];
    const steps: string[] = [];
    for (let k = 0; k < 120; k += 1) {
      const goal = nextGoal(work.bag, work.gear, work.stations, work.now);
      if (!goal) break;
      const step = guideStep(work.bag, work.gear, work.stations, work.now);
      if (!steps.includes(step)) {
        steps.push(step);
        const target = guideTarget(step, work, feet);
        // Zum Sammeln, zur Werkbank und zum Ofen zeigt eine Fahne, sonst liegt es an der Figur selbst.
        expect(target !== null, step).toBe(/:(wood|limestone|clay|bog-iron|stoke|take)$|^(hoe|iron):make$/.test(step));
        if (target) expect(digSiteAt(area, target.x, target.z), step).toBe(guideSite(area, step));
      }
      if (seen.at(-1) !== goal.title) seen.push(goal.title);
      HOW.find(([pattern]) => pattern.test(goal.title))![1]();
      work.step(0.05, { dig: false, dump: null, aim: null, feet });
    }
    expect(work.gear.tools, seen.join(' → ')).toEqual({ axe: 2, hoe: 2 });
    // Mats hat zu jedem Handgriff etwas zu sagen, außer beim Warten.
    expect(steps[0]).toBe('dig');
    expect(steps.at(-1)).toBe('done');
    expect(steps.filter((s) => !GUIDE_LINES[s])).toEqual(['iron:wait']);
    expect(steps).toContain('iron:bog-iron');
  });

  it('lässt einen Stand der ersten Probe, wie er war, und gräbt dort weiter', () => {
    const slope = digPlace(welt, SLOPE);
    const work = new DigWork(freshDigSite(welt, 'graben-probe-welt', SLOPE), slope);
    const spot = { x: SLOPE.oreRocks[0]!.i * 2, z: SLOPE.oreRocks[0]!.j * 2 };
    const strokes = (at: DigWork, n: number) => {
      for (let k = 0; k < n; k += 1) at.step(0.25, { dig: true, dump: null, aim: spot, feet: { x: spot.x, z: spot.z + 4 } });
    };
    strokes(work, 20);
    // So lag er vor der neuen Landschaft auf dem Gerät: mit früheren Fassungen von Höhen und Gestein.
    const saved = Object.fromEntries(Object.entries(saveWorksite(work.snapshot())).map(([key, text]) => [key, key.endsWith('kopf') ? text.replace(/"ground":\d+,"strata":\d+/, '"ground":4,"strata":2') : text]));
    expect(JSON.stringify(saved)).toContain('\\"strata\\":2');
    const read = loadWorksite(saved, DIG_VERSIONS);
    if (!read.ok) throw new Error(read.reason);
    expect(withArea(welt, read.worksite, SLOPE)).toBe(read.worksite);
    const again = new DigWork(read.worksite, slope);
    expect(areaOf(again)).toBe(SLOPE);
    expect(again.bag).toEqual(work.bag);
    expect(heightAt(again, spot.x, spot.z)).toBe(heightAt(work, spot.x, spot.z));
    strokes(again, 8);
    expect(heightAt(again, spot.x, spot.z)).toBeLessThan(heightAt(work, spot.x, spot.z));
  });

  it('öffnet Stände von vor den tieferen Lagern: Loch, Beutel und Loses bleiben, darunter liegt jetzt mehr Kalk', () => {
    const v = VORKOMMEN.find((l) => l.id === 'kalk-start')!;
    const spot = { x: v.x, z: v.z };
    const strokes = (at: DigWork, n: number) => {
      for (let k = 0; k < n; k += 1) at.step(0.25, { dig: true, dump: null, aim: spot, feet: { x: spot.x, z: spot.z + 4 } });
    };
    const work = start();
    strokes(work, 16);
    const saved = Object.fromEntries(Object.entries(saveWorksite(work.snapshot())).map(([key, text]) => [key, text.replaceAll(`"strata":${DIG_VERSIONS.strata}`, '"strata":4')]));
    expect(JSON.stringify(saved)).toContain('\\"strata\\":4');
    const read = loadWorksite(saved, DIG_VERSIONS);
    if (!read.ok) throw new Error(read.reason);
    const again = new DigWork(withArea(welt, read.worksite, DEPOSITS), place);
    expect(again.bag).toEqual(work.bag);
    expect(again.pitStates().map((p) => p.columns)).toEqual(work.pitStates().map((p) => p.columns));
    const [i, j] = [Math.round(v.x / 2), Math.round(v.z / 2)];
    const ground = place.base.cm(i, j);
    // 4,40 m tief war früher schon der Stein unter dem Lager.
    expect(DEPOSITS.strata.bands(i, j, ground).find((b) => ground - 440 > b.bottom)!.material).toBe(4);
  });

  it('ergänzt den ersten Ständen ohne Wald das Wäldchen, aber nicht über Gruben', () => {
    const slope = digPlace(welt, SLOPE);
    const fresh = freshDigSite(welt, 'test', SLOPE);
    const tree = treesOf(new DigWork(fresh, slope))[0]!;
    const work = new DigWork({ ...fresh, groves: [] }, slope);
    const at = { x: tree.i * 2, z: tree.j * 2 };
    for (let k = 0; k < 4; k += 1) work.step(0.25, { dig: true, dump: null, aim: at, feet: { x: at.x + 4, z: at.z } });
    const again = new DigWork(withArea(welt, work.snapshot(), SLOPE), slope);
    expect(again.forest!.at(tree.i, tree.j, 0)).toBeNull();
    expect(treesOf(again).length).toBeGreaterThan(15);
    expect(again.bag).toEqual(work.bag);
  });
});
