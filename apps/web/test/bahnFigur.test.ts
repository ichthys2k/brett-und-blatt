/* Gleise aus der Figurensicht (#2577, Figurensicht Paket 6): Das Fadenkreuz setzt dieselben Punkte wie das Antippen von oben. */
import { digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { BUILDING } from '@brett-und-blatt/fabrik';
import { heightAt } from '@brett-und-blatt/gelaende';
import { HANG, exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';
import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { preview, type Point } from '../src/console/bahn/railAim';
import { RAIL_REACH, railTarget } from '../src/console/bahn/railFigur';
import { arrowsAt } from '../src/console/bahn/railGuide';
import { planRail } from '../src/console/bahn/railModel';
import { createRailStore, type Seek } from '../src/console/bahn/railStore';
import { solve } from '../src/console/bahn/railSuggest';

const works = exampleWorks(digPlace(holeSpielWelt()));
works.build(0, { art: 'haus', type: BUILDING['stack-yard'], feld: 4 * HANG.side + 20, ware: -1 });
const now: Seek = (job, done) => (done(solve(job)), () => {});
const open = () => {
  const store = createRailStore('figur', () => works, true, now);
  store.open();
  return store;
};
const arrows = (store: ReturnType<typeof open>) => arrowsAt(works, planRail(works, store.get().pegs)).map((ref) => works.centre(ref));
/** Blick aus Augenhöhe bei `feet` auf die Stelle `to`, `up` Meter über dem Boden. */
const look = (feet: Point, to: Point, up = 0, marked: readonly Point[] = []) => {
  const eye = new Vector3(feet.x, heightAt(works.field, feet.x, feet.z) + 1.7, feet.z);
  const dir = new Vector3(to.x, heightAt(works.field, to.x, to.z) + up, to.z).sub(eye).normalize();
  return railTarget(works, works.field, marked, eye, dir, feet);
};
const near = (p: Point, d: number): Point => ({ x: p.x - d * 0.6, z: p.z + d * 0.8 });

describe('Gleise aus der Figurensicht', () => {
  it('trifft den Boden, den Pfeil über dem Lager und nichts, was zu weit weg ist', () => {
    const [arrow] = arrows(open());
    const feet = near(arrow!, 40);
    expect(look(feet, arrow!, 9)).not.toEqual(arrow);
    expect(look(feet, arrow!, 9, [arrow!])).toEqual(arrow);
    const ground = look(feet, near(arrow!, 32)) as Point;
    expect(Math.hypot(ground.x - near(arrow!, 32).x, ground.z - near(arrow!, 32).z)).toBeLessThan(1);
    const eye = new Vector3(feet.x, heightAt(works.field, feet.x, feet.z) + 60, feet.z);
    const far = { x: feet.x, z: feet.z - RAIL_REACH - 20 };
    expect(railTarget(works, works.field, [far], eye, new Vector3(far.x, heightAt(works.field, far.x, far.z) + 9, far.z).sub(eye).normalize(), feet)).toBe('far');
    expect(look(feet, arrow!, 500)).toBeNull();
  });

  it('abgesteckt mit der Figur und von oben entsteht dieselbe Strecke', () => {
    const [above, figur] = [open(), open()];
    figur.view(true);
    for (const area of [0, 1]) {
      const at = works.centre(arrowsAt(works, planRail(works, above.get().pegs)).find((r) => r.area === area)!);
      above.tap(at.x, at.z);
      const spot = look(near(at, 50), at, 9, arrows(figur)) as Point;
      figur.sight.set(spot, { first: true, far: false });
      figur.tapHere();
    }
    expect(above.get().pegs.length).toBeGreaterThan(1);
    expect(figur.get().pegs).toEqual(above.get().pegs);
    const [a, b] = [above, figur].map((s) => planRail(works, s.get().pegs, { radius: s.get().radius, grade: s.get().grade }));
    expect(a!.problems).toEqual([]);
    expect(b!.track).toEqual(a!.track);
  });

  it('ohne Ziel setzt „Punkt hier setzen“ nichts, und der Wechsel der Ansicht behält die Punkte', () => {
    const store = open();
    store.view(true);
    store.sight.set(null, { first: false, far: true });
    store.tapHere();
    expect(store.get().pegs).toEqual([]);
    const [arrow] = arrows(store);
    store.sight.set(arrow!, { first: false, far: false });
    store.tapHere();
    store.look(0, 0);
    const { pegs } = store.get();
    store.view(false);
    expect(store.get()).toMatchObject({ figur: false, pegs, camera: null });
    store.close();
    store.open();
    expect(store.get().figur).toBe(false);
  });

  it('meldet der Oberfläche nur, was sich ändert, und nennt das Fadenkreuz', () => {
    const store = open();
    const told = vi.fn();
    store.sight.subscribe(told);
    store.sight.set({ x: 1, z: 1 }, { first: true, far: false });
    store.sight.set({ x: 2, z: 2 }, { first: true, far: false });
    expect(told).toHaveBeenCalledTimes(1);
    expect(store.sight.at()).toEqual({ x: 2, z: 2 });
    const [arrow] = arrows(store);
    store.tap(arrow!.x, arrow!.z);
    const peg = store.get().pegs[0]!;
    expect(preview(works, [peg], { ...peg, x: peg.x + 30 }, { figur: true })?.line).toMatch(/^Am Fadenkreuz: /);
  });
});
