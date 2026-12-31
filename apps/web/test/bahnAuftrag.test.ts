/* Erdbau der Bahn als Geländeauftrag (Paket B5): Arbeiter machen den Boden fertig, dann liegt das Gleis. Alte Strecken bleiben. */
import { surveyTrack, type Track } from '@brett-und-blatt/bahn';
import { BUILDING } from '@brett-und-blatt/fabrik';
import { starteAnlieferung } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { Erdarbeit } from '@brett-und-blatt/fabrik-gelaende/erdarbeit';
import { HANG, exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';
import { ORDER_TOLERANCE, flat, type LiveField } from '@brett-und-blatt/gelaende';
import { DigWork, RAIL_KEEPS, deedHint } from '@brett-und-blatt/graben';
import { fingerprint, loadWorksite, saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, freshDigSite, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RailEarth, layPlan, layReady, refOf } from '../src/console/bahn/railEarth';
import { EARTH_LINES } from '../src/console/bahn/railGuide';
import { asRailPlan, earthwork, planRail, survey, type Peg, type Rail } from '../src/console/bahn/railModel';
import { createRailStore } from '../src/console/bahn/railStore';
import { composeGround } from '../src/console/fabrikGelaende/ground';
import { Runner } from '../src/console/fabrikGelaende/runner';

const welt = holeSpielWelt();
const place = { ...digPlace(welt), land: { world: DIG_VERSIONS } };
const peg = (x: number, z: number, extra: Partial<Peg> = {}): Peg => ({ x, z, up: 0, build: 'earth', rack: true, ...extra });
const PEGS = [peg(729, 962), peg(731, 858)];
const IDLE = { dig: false, dump: null, aim: null, feet: { x: 0, z: 0 } };

function setup(worksite: Worksite = freshDigSite(welt, 'probe'), planned = true) {
  const works = exampleWorks(digPlace(welt));
  works.build(0, { art: 'haus', type: BUILDING['stack-yard'], feld: 4 * HANG.side + 20, ware: -1 });
  starteAnlieferung(works);
  const work = new DigWork(worksite, place);
  work.grounds = works.hills.flatMap((hill) => hill.orderGround ?? []);
  works.erdarbeit = new Erdarbeit(works, work);
  const runner = new Runner(works);
  const earth = new RailEarth(works, work, planned);
  const store = createRailStore('test', () => works, false, undefined, () => earth);
  const run = (seconds: number): void => {
    for (let s = 0; s < seconds; s++) {
      for (let n = 0; n < 4; n++) runner.frame(0.25, []);
      for (let n = 0; n < 20; n++) work.step(0.05, IDLE);
      layReady(runner, store, earth);
      earth.sync(store.get().rails, true);
    }
  };
  /** Liefert, was den Dämmen fehlt: ein Loch neben der Strecke. */
  const pit = () => work.giveOrder(flat({ i0: 330, j0: 455, i1: 350, j1: 475 }, Math.min(...[330, 350].flatMap((i) => [455, 475].map((j) => work.cm(i, j)))) - 100).map((p) => {
    const edge = Math.min(p.i - 330, 350 - p.i, p.j - 455, 475 - p.j);
    return { ...p, cm: Math.max(work.cm(p.i, p.j) - edge * 60, p.cm) };
  }));
  return { works, work, runner, earth, store, run, pit };
}

/** Größter Unterschied zweier Höhenfelder rund um die Strecke. */
function most(a: LiveField, b: LiveField): number {
  let n = 0;
  for (let j = 400; j < 510; j++) for (let i = 330; i < 400; i++) n = Math.max(n, Math.abs(a.cm(i, j) - b.cm(i, j)));
  return n;
}

const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
});
afterEach(() => void vi.unstubAllGlobals());

function planned(s: ReturnType<typeof setup>, pegs = PEGS): Track {
  const plan = planRail(s.works, pegs, { earth: s.earth });
  expect(plan.problems).toEqual([]);
  const draft = asRailPlan(s.works, plan)!;
  expect(s.earth.start(draft.track)).toBeNull();
  s.store.savePlan(draft);
  return draft.track;
}

describe('Erdbau der Bahn als Geländeauftrag', () => {
  it('die Kennung hängt nur an der Strecke und passt ins Speicherformat', () => {
    const track: Track = { format: 1, kind: 'rail', points: [{ x: 1, z: 2, y: 3, build: 'earth' }, { x: 5_000, z: 2, y: 3 }] };
    expect(refOf(track)).toBe('gleis-adbef8e62580950f');
    expect(refOf(JSON.parse(JSON.stringify(track)) as Track)).toBe(refOf(track));
    expect(refOf({ ...track, points: [{ ...track.points[0]!, y: 4 }, track.points[1]!] })).not.toBe(refOf(track));
  });

  it('Strecken ohne Auftrag bleiben genau, wie sie sind, auch neben dem Graben', () => {
    const s = setup();
    const { track } = planRail(s.works, PEGS);
    const rail: Rail = { track, from: { area: 0, id: 7 }, to: { area: 1, id: 1 }, line: { area: 0, id: 1 } };
    const before = earthwork(s.works.field, [survey(s.works, track)]);
    // Festgehalten vor diesem Paket: Die Höhen alter Strecken dürfen sich nie ändern.
    expect(fingerprint({ targets: JSON.stringify(survey(s.works, track).targets) })).toBe('606739c9-f727f515');
    s.earth.sync([rail], true);
    expect(most(s.earth.shown, before)).toBe(0);
    expect(most(s.earth.shown, s.works.field)).toBeGreaterThan(20);
    // Ein laufender Auftrag anderswo und ein neuer Abgleich ändern nichts daran.
    const { shown } = s.earth;
    s.pit();
    s.earth.sync([rail], true);
    expect(s.earth.shown).toBe(shown);
    // Auch unter ihnen gräbt niemand mehr ein Loch, das man nicht sähe.
    expect(s.work.railAt(365, 455)).toBe(true);
    expect(s.work.railbed.size).toBe(0);
  });

  it('erst der Boden, dann das Gleis; danach zeigt die Welt den echten Boden', () => {
    const s = setup();
    const { works, work, store, earth, run } = s;
    const track = planned(s);
    expect(store.get().rails).toEqual([]);
    expect(most(work, composeGround(work, works.field))).toBe(0);
    // Hier gibt es fast nur Damm: Ist der eigene Aushub verbaut, sagt Mats, was fehlt, statt still zu warten.
    run(200);
    expect(earth.stateOf(track)).toMatchObject({ done: false, why: EARTH_LINES.missing });
    expect(earth.line(store.get().plans)).toBe(EARTH_LINES.missing);
    expect(s.pit()).not.toBeNull();
    run(60);
    const half = earth.stateOf(track)!;
    expect(half.why).toBeNull();
    expect(half.level).toBeLessThan(half.points);
    expect(earth.line(store.get().plans)).toBe(EARTH_LINES.working);
    expect(store.get().rails).toEqual([]);

    // Mitten im Bau gesichert und geladen: derselbe Auftrag, dieselbe Planung.
    const saved = loadWorksite(saveWorksite(work.snapshot()), DIG_VERSIONS);
    if (!saved.ok) throw new Error(saved.reason);
    expect(saved.worksite.orders).toEqual(work.orders);
    expect(saved.worksite.orders[0]).toMatchObject({ origin: 'rail', ref: refOf(track) });

    const goal = surveyTrack(track, { ...earth.site, field: earth.shown });
    for (let n = 0; n < 400 && store.get().rails.length === 0; n++) {
      run(10);
      if (earth.finished(track) && store.get().rails.length === 0) break;
    }
    expect(earth.finished(track)).toBe(true);
    // Mehrere Waren am Start: Dann fragt das Bedienfeld.
    if (store.get().rails.length === 0) {
      const wares = works.waresAt(earth.endsOf(store.get().plans[0]!)!.from);
      expect(wares.length).toBeGreaterThan(1);
      expect(earth.line(store.get().plans)).toBe(EARTH_LINES.choose);
      expect(layPlan(s.runner, store, earth, 0, wares[0]!)).toBe(true);
    }
    expect(store.get().plans).toEqual([]);
    expect(store.get().rails[0]!.track).toEqual(track);
    expect(Object.keys(store.get().rails[0]!).sort()).toEqual(['from', 'line', 'to', 'track']);
    earth.sync(store.get().rails, true);
    expect(most(earth.shown, composeGround(work, works.field))).toBe(0);
    // Gleis und Boden liegen höchstens 5 cm auseinander.
    for (const t of goal.targets) expect(Math.abs(earth.shown.cm(t.i, t.j) - t.cm)).toBeLessThanOrEqual(ORDER_TOLERANCE);

    // Der Auftrag lässt sich nicht abbrechen, und niemand gräbt unter dem Gleis, auch die Fabrik nicht.
    const order = work.orders.find((o) => o.origin === 'rail')!;
    work.cancelOrder(order.id);
    expect(work.orders).toContain(order);
    const dug = work.step(0.05, { ...IDLE, dig: true, aim: { x: 730, z: 910 }, feet: { x: 731, z: 910 } });
    expect(dug).toEqual([{ kind: 'refused', reason: 'rail' }]);
    expect(deedHint(dug[0]!)).toBe(RAIL_KEEPS);
    expect(work.orderIssues([{ i: 365, j: 455, cm: 0 }])).toContainEqual({ kind: 'blocked', i: 365, j: 455, reason: 'rail' });
    const hang = works.hills[0]!;
    const under = order.targets.find(({ i, j }) => i > hang.area.origin.i + 2 && j < hang.area.origin.j + 2 && j >= hang.area.origin.j)!;
    expect(hang.level(((under.j - hang.area.origin.j) * 2) * hang.area.side + (under.i - hang.area.origin.i) * 2)).toContain('Hier liegt dein Gleis');

    // Nach dem Laden bleibt die Sperre, noch bevor jemand die Gleise kennt.
    const again = loadWorksite(saveWorksite(work.snapshot()), DIG_VERSIONS);
    if (!again.ok) throw new Error(again.reason);
    const later = new DigWork(again.worksite as Worksite, place);
    later.cancelOrder(order.id);
    expect(later.orders.some((o) => o.id === order.id)).toBe(true);

    // Abgerissen: Der Auftrag geht mit, der Boden bleibt, und man darf wieder graben.
    const heights = goal.targets.map(({ i, j }) => work.cm(i, j));
    store.remove(0);
    earth.sync(store.get().rails, true);
    expect(work.orders.some((o) => o.origin === 'rail')).toBe(false);
    expect(goal.targets.map(({ i, j }) => work.cm(i, j))).toEqual(heights);
    expect(work.railAt(365, 455)).toBe(false);
  }, 60_000);

  it('eine Stützmauer lässt sich bauen und hält', () => {
    const s = setup();
    const track = planned(s, [peg(729, 962, { build: 'wall', up: 0 }), peg(730, 910, { up: 2.5, build: 'wall' }), peg(731, 858)]);
    expect(s.work.orders[0]!.walled.length).toBeGreaterThan(0);
    s.pit();
    // Ohne auf die Arbeiter zu warten.
    for (let n = 0; n < 20_000 && !s.earth.finished(track); n++) {
      s.work.workOrder();
      s.work.step(0.05, IDLE);
    }
    expect(s.earth.stateOf(track)).toMatchObject({ why: null, done: true });
    const crown = surveyTrack(track, { field: s.works.field }).walled;
    const heights = crown.map(({ i, j }) => s.work.cm(i, j));
    for (let n = 0; n < 100; n++) s.work.step(0.2, IDLE);
    expect(s.work.sliding).toBe(0);
    expect(crown.map(({ i, j }) => s.work.cm(i, j))).toEqual(heights);
  }, 60_000);

  it('Verwerfen zieht den Auftrag zurück, und zwei gleiche Strecken gibt es nicht', () => {
    const s = setup();
    const track = planned(s);
    expect(s.earth.taken(track, s.store.get().plans)).toBe(true);
    s.earth.drop(track);
    s.store.dropPlan(0);
    expect(s.work.orders).toEqual([]);
    expect(s.earth.taken(track, s.store.get().plans)).toBe(false);
  });

  it('ohne Geländeaufträge oder Arbeiter wird gebaut wie bisher', () => {
    expect(setup(undefined, false).earth.ordering).toBe(false);
    const s = setup();
    expect(s.earth.ordering).toBe(true);
    s.works.fuhrwerk = null;
    expect(s.earth.ordering).toBe(false);
  });
});
