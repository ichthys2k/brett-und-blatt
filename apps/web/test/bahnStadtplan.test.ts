/* Geplante Gleise der gemeinsamen Stadt an der Bedienung (B8): zwei Geräte und der Server rechnen dieselbe Reihe. */
import { BUILDING, WARE } from '@brett-und-blatt/fabrik';
import { citySite } from '@brett-und-blatt/fabrik-gelaende/cityDevice';
import type { FactoryCity } from '@brett-und-blatt/fabrik-gelaende/cityWorld';
import { HANG } from '@brett-und-blatt/fabrik-gelaende/hill';
import { MAX_PLANS_EACH, refOf } from '@brett-und-blatt/fabrik-gelaende/railPlans';
import type { SiteCommand } from '@brett-und-blatt/fabrik-gelaende/shared/site';
import { buildCity, firstCity } from '@brett-und-blatt/fabrik-gelaende/stadt';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { EMPTY_GEAR, Journal, loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cityLine, loadOf, plansFull } from '../src/console/bahn/CityPlans';
import { GOODS_LINES } from '../src/console/bahn/railGuide';
import { asRailPlan, planRail, type Peg } from '../src/console/bahn/railModel';
import { createRailStore } from '../src/console/bahn/railStore';
import { GroupRunner, noMoves } from '../src/console/gruppen/groupRunner';

const [ANNA, BEN] = ['0000000a', '0000000b'] as const;
const refs = (works: Works): string[] => works.plans.map(refOf);

function city(own: boolean, delivery: boolean) {
  const base = firstCity('stadt', delivery);
  const bag = { materials: [], wares: [[WARE.wood, 40]] as const };
  const entries = saveWorksite({ ...base, hands: [ANNA, BEN].map((member) => ({ member, bag, gear: EMPTY_GEAR })) });
  let now = base.plants[0]!.computedUntil!;
  const point = { seq: 0, tick: 0, ms: now };
  const server = buildCity(entries, point, new Journal(), own, true, true) as unknown as FactoryCity;
  const reel: [string, SiteCommand][] = [];
  const devices = [ANNA, BEN].map((who) => {
    const read = loadWorksite(entries, DIG_VERSIONS);
    if (!read.ok) throw new Error(read.reason);
    const site = citySite(read.worksite, who, point, (c) => void reel.push([who, c]), own);
    const moves = noMoves();
    const runner = new GroupRunner(site, moves, site.purse());
    site.onFactory = (news) => runner.receive(news);
    const store = createRailStore('stadt', () => runner.works, true);
    runner.subscribe(() => store.sync(runner.works.rails, runner.works.plans));
    return { who, site, runner, store, moves };
  });
  /** Bis nichts mehr unterwegs ist: Auf eine Antwort hin schickt ein Gerät manchmal gleich den nächsten Zug. */
  const deliver = () => {
    while (reel.length > 0) {
      const [who, c] = JSON.parse(JSON.stringify(reel.shift()!)) as [string, SiteCommand];
      const what = server.accepts(who, c) ? server.stamped(who, c) : null;
      server.act(who, what);
      for (const d of devices) d.site.act(who, what);
      run(0.1);
    }
  };
  const run = (seconds: number) => {
    for (let k = 0; k < seconds * 20; k++) {
      now += 50;
      server.tick(now);
      for (const d of devices) d.site.tick(now);
    }
    for (const d of devices) d.runner.frame(0.05, []);
  };
  const [anna, ben] = devices as [(typeof devices)[0], (typeof devices)[0]];
  anna.runner.build(0, { art: 'haus', type: BUILDING['stack-yard'], feld: 40 * HANG.side + 40, ware: -1 });
  anna.runner.build(1, { art: 'haus', type: BUILDING['stack-yard'], feld: 20 * 56 + 20, ware: -1 });
  deliver();
  run(2);
  const every = (change: (works: Works) => void) => [(server as unknown as { works: Works }).works, ...devices.map((d) => d.runner.works)].forEach(change);
  every((works) => { [...works.hills[0]!.site.buildings.values()][0]!.input[WARE.limestone!] = 5; });
  return { anna, ben, deliver, run, every };
}

/** Von Annas Lager am Hang zu dem im Tal. */
function track(works: Works, shift = 0) {
  const pegs = works.stores().map(({ ref }): Peg => ({ x: works.centre(ref).x + shift, z: works.centre(ref).z, up: 0, build: 'earth', rack: true }));
  const plan = planRail(works, pegs);
  expect(plan.problems).toEqual([]);
  expect(asRailPlan(works, plan)).not.toBeNull();
  return { from: plan.from!, to: plan.to!, track: plan.track };
}

afterEach(() => void vi.unstubAllGlobals());

describe('Gleise in der Stadt planen', () => {
  it('„Gleis bauen“ plant und bestellt; alle sehen denselben Baufortschritt, bis das Gleis liegt', () => {
    const written: string[] = [];
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: (key: string) => void written.push(key) });
    const { anna, ben, deliver, run, every } = city(false, true);
    anna.runner.planRail(track(anna.runner.works), undefined, (ref) => void anna.runner.buildPlan(ref, WARE.limestone!));
    deliver();
    expect(anna.runner.message).toBeNull();
    // Der Server hat den Preis eingesetzt; das Gerät erkennt seinen Zug trotzdem wieder.
    expect(anna.moves.sent).toEqual([]);
    expect([anna, ben].map(({ store }) => store.get().plans.length)).toEqual([1, 1]);
    expect(cityLine(ben.runner)).toBe(GOODS_LINES.missing);
    every((works) => { for (const key of ['rail', 'sleeper', 'gravel', 'iron-gear'] as const) works.hills[0]!.site.stock[WARE[key]!] = 200; });
    run(30);
    const [a, b] = [anna, ben].map(({ runner: { works } }) => loadOf(works, works.plans[0]!)) as [string, string];
    expect(a).toMatch(/ von /);
    expect(b).toBe(a);
    expect(cityLine(ben.runner)).toBe(GOODS_LINES.working);
    run(600);
    expect([anna, ben].map(({ store }) => [store.get().plans.length, store.get().rails.length])).toEqual([[0, 1], [0, 1]]);
    // Die Planungen einer Stadt gehören nicht aufs Gerät.
    expect(written).toEqual([]);
  }, 60_000);

  it('öffentlich zeigt nur die eigene Planung Knöpfe, und Ändern ersetzt sie', () => {
    const { anna, ben, deliver } = city(true, false);
    for (let n = 0; n < MAX_PLANS_EACH; n++) anna.runner.planRail(track(anna.runner.works, n / 2));
    deliver();
    const [first] = anna.runner.works.plans;
    expect([anna.runner.isOwnPlan(first!), ben.runner.isOwnPlan(first!)]).toEqual([true, false]);
    expect([plansFull(anna.runner), plansFull(anna.runner, first), plansFull(ben.runner)]).toEqual([true, false, false]);
    anna.store.editPlan(1);
    anna.runner.planRail(track(anna.runner.works, 2), first, anna.store.drafted);
    deliver();
    expect(anna.runner.works.plans).toHaveLength(MAX_PLANS_EACH);
    expect(anna.store.get()).toMatchObject({ editing: -1, pegs: [] });
    ben.runner.planRail(track(ben.runner.works, 3));
    deliver();
    expect(ben.runner.message?.text).toContain('jemand anders');
  });

  it('verfolgt beim Ändern dieselbe Planung, auch wenn jemand eine andere verwirft', () => {
    const { anna, ben, deliver } = city(false, false);
    for (const n of [0, 1, 2]) anna.runner.planRail(track(anna.runner.works, n));
    deliver();
    anna.store.editPlan(2);
    const old = anna.store.get().plans[2];
    ben.runner.dropPlan(refs(ben.runner.works)[0]!);
    deliver();
    expect(anna.store.get().editing).toBe(1);
    expect(anna.store.get().plans[1]).toBe(old);
    ben.runner.dropPlan(refs(ben.runner.works)[1]!);
    deliver();
    expect(anna.store.get().editing).toBe(-1);
  });
});
