import { heightAt } from '@brett-und-blatt/gelaende';
import { DigWork, GUIDE_LINES, UPGRADES, guideStep, nextGoal, upgradeState, waresOf } from '@brett-und-blatt/graben';
import { loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { TerrainSource, withTerrain } from '../src/abbau';
import { WASSER_Y } from '../src/geo/hoehe';
import { BOULDERS, DIG_START, DIG_VERSIONS, ORE_ROCKS, digPlace, freshDigSite, guideTarget, nearDigSite, treesAround, withGrove } from '../src/graben';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const place = digPlace(welt);
const start = () => new DigWork(freshDigSite(welt, 'test'), place);
const feet = { x: DIG_START.x, z: DIG_START.z };
const aim = { x: feet.x, z: feet.z - 3 };

function dig(work: DigWork, strokes: number): void {
  for (let k = 0; k < strokes; k += 1) work.step(0.25, { dig: true, dump: null, aim, feet });
}

describe('Grabungsgebiet am Hang', () => {
  it('ist an der Startstelle frei, der Modus endet kurz hinter dem Rand', () => {
    expect(place.mayChange!(Math.round(aim.x / 2), Math.round(aim.z / 2))).toBe(true);
    expect(nearDigSite(feet.x, feet.z)).toBe(true);
    expect(nearDigSite(feet.x + 60, feet.z)).toBe(false);
    expect(nearDigSite(0, 0)).toBe(false);
  });

  it('lässt sich fast überall graben', () => {
    let free = 0;
    for (let i = 33; i < 63; i += 1) for (let j = -287; j < -257; j += 1) if (place.mayChange!(i, j)) free += 1;
    expect(free).toBeGreaterThan(800);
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
    expect(relief.y(aim.x, aim.z)).toBeGreaterThan(WASSER_Y + 5);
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

  it('hat ein Wäldchen im Westen und Kalkstein in der felsigen Ecke, die Startstelle bleibt frei', () => {
    const work = start();
    const trees = work.forest!.trees(1, -9, 0);
    expect(trees.length).toBeGreaterThan(20);
    expect(trees.length).toBeLessThan(60);
    expect(new Set(trees.map((t) => t.species))).toEqual(new Set([1, 2]));
    expect(treesAround(work, welt.relief.y, feet, 7)).toEqual([]);
    expect(BOULDERS.filter(({ i, j }) => place.mayChange!(i, j)).length).toBeGreaterThan(10);
    const { i, j } = BOULDERS.find((b) => place.mayChange!(b.i, b.j))!;
    const rock = { x: i * 2, z: j * 2 };
    for (let k = 0; k < 40; k += 1) work.step(0.25, { dig: true, dump: null, aim: rock, feet: { x: rock.x - 4, z: rock.z } });
    expect(waresOf(work.bag, 'limestone')).toBeGreaterThanOrEqual(2);
  });

  it('trägt an der Startstelle vom ersten Baum bis zur Eisenhacke, ohne dass je etwas feststeckt', () => {
    let now = 1_800_000_000_000;
    const work = new DigWork(freshDigSite(welt, 'test'), { ...place, clock: () => now });
    const HOW: [RegExp, () => void][] = [
      [/fälle einen Baum/, () => {
        const tree = work.forest!.trees(1, -9, work.forestNow).find((t) => t.stage === 3)!;
        const at = { x: tree.i * 2, z: tree.j * 2 };
        for (let k = 0; k < 16; k += 1) work.step(0.25, { dig: true, dump: null, aim: at, feet: { x: at.x + 3, z: at.z }, tree });
      }],
      [/an den Felsen/, () => digAt(BOULDERS.find((b) => place.mayChange!(b.i, b.j))!)],
      [/an der Erzader/, () => digAt(ORE_ROCKS[0]!)],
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
    const digAt = ({ i, j }: { i: number; j: number }) => {
      const at = { x: i * 2, z: j * 2 };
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
        if (target) expect(nearDigSite(target.x, target.z), step).toBe(true);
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
  });

  it('ergänzt einem Stand ohne Wald das Wäldchen, aber nicht über Gruben', () => {
    const fresh = freshDigSite(welt, 'test');
    const tree = new DigWork(fresh, place).forest!.trees(1, -9, 0)[0]!;
    const work = new DigWork({ ...fresh, groves: [] }, place);
    const at = { x: tree.i * 2, z: tree.j * 2 };
    for (let k = 0; k < 4; k += 1) work.step(0.25, { dig: true, dump: null, aim: at, feet: { x: at.x + 4, z: at.z } });
    const again = new DigWork(withGrove(welt, work.snapshot()), place);
    expect(again.forest!.at(tree.i, tree.j, 0)).toBeNull();
    expect(again.forest!.trees(1, -9, 0).length).toBeGreaterThan(15);
    expect(again.bag).toEqual(work.bag);
  });
});
