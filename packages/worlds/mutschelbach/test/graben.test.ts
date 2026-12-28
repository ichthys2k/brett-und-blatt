import { checkRegion, heightAt } from '@brett-und-blatt/gelaende';
import { DigWork, GUIDE_LINES, UPGRADES, guideStep, nextGoal, upgradeState, waresOf } from '@brett-und-blatt/graben';
import { loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { TerrainSource, withTerrain } from '../src/abbau';
import { SHARED_MINE_REGIONS } from '../src/abbauberge';
import { WASSER_Y } from '../src/geo/hoehe';
import { BOULDERS, DIG_START, DIG_VERSIONS, ORE_ROCKS, digPlace, digSiteAt, freshDigSite, guideSite, guideTarget, nearDigSite, treesAround, treesOf } from '../src/graben';
import { VORKOMMEN, bodenschatzAn, vorkommenRadius } from '../src/vorkommen';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const place = digPlace(welt);
const start = () => new DigWork(freshDigSite(welt, 'test'), place);
const feet = { x: DIG_START.x, z: DIG_START.z };
const aim = { x: feet.x, z: feet.z - 3 };

function dig(work: DigWork, strokes: number): void {
  for (let k = 0; k < strokes; k += 1) work.step(0.25, { dig: true, dump: null, aim, feet });
}

describe('Grabgebiete auf den Lagern', () => {
  it('ist an der Startstelle frei, der Modus endet kurz hinter dem Rand', () => {
    expect(place.mayChange!(Math.round(aim.x / 2), Math.round(aim.z / 2))).toBe(true);
    expect(nearDigSite(feet.x, feet.z)).toBe(true);
    expect(digSiteAt(feet.x, feet.z)).toBe('kalk-lehm');
    expect(digSiteAt(494, 226)).toBe('erz');
    expect(nearDigSite(330, feet.z)).toBe(false);
    expect(nearDigSite(0, 0)).toBe(false);
  });

  it('umfassen die ganzen Lager und lassen gemeinsame Berge frei', () => {
    for (const id of ['kalk-start', 'lehm-start', 'erz-start']) {
      const v = VORKOMMEN.find((l) => l.id === id)!;
      const r = vorkommenRadius(v);
      for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) expect(digSiteAt(v.x + a!, v.z + b!), id).toBe(id === 'erz-start' ? 'erz' : 'kalk-lehm');
    }
    const [home, ore] = freshDigSite(welt, 'test').pits;
    expect(checkRegion(SHARED_MINE_REGIONS, home!.region)).toBeNull();
    expect(checkRegion([...SHARED_MINE_REGIONS, home!.region], ore!.region)).toBeNull();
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

  it('trägt an der Startstelle vom ersten Baum bis zur Eisenhacke, ohne dass je etwas feststeckt', () => {
    let now = 1_800_000_000_000;
    const work = new DigWork(freshDigSite(welt, 'test'), { ...place, clock: () => now });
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
      // Erde und Schiefer braucht man nicht, sie machen nur den Beutel voll.
      for (const id of [1, 5]) for (let k = 0; k < 20; k += 1) work.step(0.25, { dig: false, dump: id, aim: { x: at.x + 10, z: at.z + 14 }, feet: { x: at.x + 6, z: at.z + 14 } });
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
        if (target) expect(digSiteAt(target.x, target.z), step).toBe(guideSite(step));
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
});
