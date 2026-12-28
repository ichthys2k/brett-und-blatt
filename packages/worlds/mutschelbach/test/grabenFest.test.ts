import { changeMaterial, changeWare } from '@brett-und-blatt/werkort';
import { WARE } from '@brett-und-blatt/fabrik';
import { CELL_M } from '@brett-und-blatt/gelaende';
import { DigWork, centreOf, type Spot } from '@brett-und-blatt/graben';
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { beforeEach, describe, expect, it } from 'vitest';
import { TerrainSource, withTerrain } from '../src/abbau';
import { treePlace } from '../src/forst';
import { digPlace, freshDigSite, treesOf } from '../src/graben';
import { DEPOSITS } from '../src/grabgebiete';
import { digSolids } from '../src/grabenFest';
import { ABSCHNITT, weltAbschnitte } from '../src/physik';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const { start: DIG_START, boulders: BOULDERS } = DEPOSITS;
const DT = 1 / 60;

let work: DigWork;
let now: number;
let feet: Spot;
let sections: ReturnType<typeof weltAbschnitte>;
let relief: typeof welt.relief;

beforeEach(() => {
  now = Date.now();
  const site = freshDigSite(welt, 'test');
  work = new DigWork({ ...site, bag: changeWare(changeMaterial(site.bag, 2, 0), WARE.wood, 8) }, { ...digPlace(welt), clock: () => now });
  const source = new TerrainSource();
  relief = withTerrain(welt.relief, source);
  source.set(work);
  feet = { x: DIG_START.x, z: DIG_START.z };
  sections = weltAbschnitte({ relief, blocker: [] }, undefined, undefined, [], digSolids(() => work, () => feet, relief.y, ABSCHNITT));
});

const grown = () => treesOf(work).find((t) => t.stage === 3)!;

/** Läuft von einer Stelle geradeaus auf ein Ziel zu und meldet den kleinsten Abstand dorthin. */
async function walk(from: Spot, to: Spot, seconds: number, during?: (t: number) => void) {
  const sim = await WorldPhysicsSimulation.create({ spawn: [from.x, relief.y(from.x, from.z) + 0.1, from.z], colliders: [], sections, character: { walkSpeed: 5.5, sprintSpeed: 9.5 } });
  let closest = Infinity;
  let s = sim.getState();
  for (let t = 0; t < seconds; t += DT) {
    const [dx, dz] = [to.x - s.pos[0], to.z - s.pos[2]];
    const d = Math.hypot(dx, dz);
    feet = { x: s.pos[0], z: s.pos[2] };
    during?.(t);
    s = sim.step({ moveX: d > 0.05 ? dx / d : 0, moveZ: d > 0.05 ? dz / d : 0, jumpHeld: false, jumpPressed: false, sprintHeld: false }, DT).state;
    if (s.pos[1] < relief.y(s.pos[0], s.pos[2]) + 0.6) closest = Math.min(closest, Math.hypot(to.x - s.pos[0], to.z - s.pos[2]));
  }
  sim.dispose();
  return { closest, pos: s.pos };
}

describe('Feste Dinge im Grabungsgebiet', () => {
  it('hält die Figur an Bäumen auf, bis der Baum gefällt ist', async () => {
    const tree = grown();
    const at = treePlace(tree);
    const from = { x: at.x + 1.6, z: at.z };
    expect((await walk(from, at, 1.5)).closest).toBeGreaterThan(0.4);
    const spot = { x: tree.i * CELL_M, z: tree.j * CELL_M };
    for (let k = 0; k < 40 && work.forest!.at(tree.i, tree.j, work.forestNow)?.stage === 3; k += 1) work.step(0.25, { dig: true, dump: null, aim: spot, feet: { x: spot.x + 3, z: spot.z }, tree });
    expect((await walk(from, at, 1.5)).closest).toBeLessThan(0.2);
  });

  it('hält sie an Felsen und der Werkbank auf; nach dem Wegräumen ist der Weg frei', async () => {
    const big = BOULDERS.filter((b) => b.r > 0.9)[0]!;
    const rock = { x: big.i * CELL_M, z: big.j * CELL_M };
    expect((await walk({ x: rock.x - 1.9, z: rock.z }, rock, 1.5)).closest).toBeGreaterThan(0.5);
    const start = { x: DIG_START.x, z: DIG_START.z };
    expect(work.build('bench', start, 0)).toMatchObject({ kind: 'built' });
    const bench = centreOf(work.stations[0]!);
    expect((await walk(start, bench, 2)).closest).toBeGreaterThan(0.6);
    feet = start;
    work.clear(work.stations[0]!);
    expect((await walk(start, bench, 2)).closest).toBeLessThan(0.3);
  });

  it('schließt niemanden ein: Was an der Figur neu entsteht, wartet, bis sie weg ist', () => {
    const [ix, iz] = [Math.floor(DIG_START.x / ABSCHNITT), Math.floor(DIG_START.z / ABSCHNITT)];
    const benches = () => sections.live!.at(ix, iz).filter((c) => c.id!.startsWith('graben-bench'));
    sections.live!.at(ix, iz);
    const start = { x: DIG_START.x, z: DIG_START.z };
    work.build('bench', start, 0);
    feet = centreOf(work.stations[0]!);
    expect(benches()).toHaveLength(0);
    const before = sections.live!.revision(ix, iz);
    feet = start;
    expect(sections.live!.revision(ix, iz)).not.toBe(before);
    expect(benches()).toHaveLength(1);
    // Wer danach hinaufspringt, steht darauf; sie verschwindet nicht unter den Füßen.
    feet = centreOf(work.stations[0]!);
    expect(benches()).toHaveLength(1);
  });

  it('meldet Änderungen nur im betroffenen Abschnitt und lässt Unverändertes stehen', () => {
    const [ix, iz] = [Math.floor(DIG_START.x / ABSCHNITT), Math.floor(DIG_START.z / ABSCHNITT)];
    const first = sections.live!.at(ix, iz);
    const [here, beside] = [sections.live!.revision(ix, iz), sections.live!.revision(ix + 1, iz)];
    work.build('bench', { x: DIG_START.x, z: DIG_START.z }, 0);
    expect(sections.live!.revision(ix, iz)).not.toBe(here);
    expect(sections.live!.revision(ix + 1, iz)).toBe(beside);
    const second = sections.live!.at(ix, iz);
    expect(second.filter((c) => !first.includes(c)).map((c) => c.id!.split('-')[1])).toEqual(['bench']);
  });
});
