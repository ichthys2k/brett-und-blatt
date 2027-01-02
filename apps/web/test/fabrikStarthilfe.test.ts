/* Die Starthilfe der Fabrik: Schritte aus den eigenen Handgriffen, allein und zu zweit in der Gruppe. */
import { BUILDING, WARE } from '@brett-und-blatt/fabrik';
import { starteAnlieferung } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { beltEdit, planBelt, plotAfter, shortestPath } from '@brett-und-blatt/fabrik/plan';
import { LiveDigWork, type LiveClock } from '@brett-und-blatt/graben';
import { loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { DEPOSITS, DIG_VERSIONS, digPlace, freshDigSite, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARRY_LINE, DONE_LINE, OPEN_LINE, STEPS, carrying, complete, currentStep, goalMet, loadGuide, openSites, saveGuide, stepFor, stepsBuilt, stepsOf, type GuideState } from '../src/console/fabrikGelaende/guide';
import { HANG, Hill, TAL } from '@brett-und-blatt/fabrik-gelaende/hill';
import { Runner } from '../src/console/fabrikGelaende/runner';
import { Works, exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';
import { GroupRunner, noMoves } from '../src/console/gruppen/groupRunner';
import { GroupSite, loadShared, withFactory, type GroupCommand } from '../src/console/gruppen/groupSite';

const welt = holeSpielWelt();
const place = digPlace(welt, DEPOSITS);
const START = 1_800_000_000_000;

/** Die Bahn, wie die Hand sie ziehen würde. */
function beltZug(hill: Hill, from: number, to: number) {
  const plot = hill.plot(false);
  const plan = planBelt(plot, {
    allowed: () => true,
    build: (parts) => {
      const after = plotAfter(plot, beltEdit(plot, parts));
      return typeof after === 'string' ? null : after;
    },
  }, shortestPath(plot, from, to)!);
  if (!plan.belt || plan.reason) throw new Error(plan.reason ?? 'keine Bahn');
  return { art: 'bahn', teile: plan.belt } as const;
}

/** Ein Durchgang durch alle Schritte; `dx` rückt die Häuser zur Seite, `deliver` stellt die Züge zu. */
function play(runner: Runner, dx: number, deliver: () => void = () => undefined): GuideState {
  let state: GuideState = { done: [], hidden: false };
  runner.onOwn = (move) => {
    state = complete(state, stepsOf(move, runner.works));
  };
  const at = (x: number, y: number) => y * HANG.side + x;
  const house = (area: 0 | 1, type: number, x: number, y: number) => {
    runner.build(area, { art: 'haus', type, feld: y * (area === 0 ? HANG.side : TAL.side) + x, ware: -1 });
    deliver();
    expect(runner.message).toBeNull();
  };
  const expectStep = (id: string | undefined) => expect(currentStep(state)?.id).toBe(id);
  expectStep('wood');
  house(0, BUILDING.quarry, 46 + dx, 40);
  expectStep('store');
  house(0, BUILDING['stack-yard'], 50 + dx, 64);
  expectStep('belt');
  runner.build(0, beltZug(runner.works.hills[0]!, at(46 + dx, 40), at(50 + dx, 64)));
  deliver();
  expectStep('mason');
  // Weit weg von jedem Stapelplatz zählt er nicht.
  house(0, BUILDING.stonemason, 90 + dx, 90);
  expectStep('mason');
  house(0, BUILDING.stonemason, 53 + dx, 64);
  expectStep('valley');
  house(1, BUILDING['stack-yard'], 22 + dx, 14);
  expectStep('line');
  const stores = runner.works.stores();
  runner.saveLine({ from: stores.find((s) => s.ref.area === 0)!.ref, to: stores.find((s) => s.ref.area === 1)!.ref, ware: 0, vehicle: 'donkey', count: 2, partial: false });
  deliver();
  expectStep(undefined);
  return state;
}

describe('Starthilfe der Fabrik', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('hat kurze Sätze ohne Tasten', () => {
    for (const line of [OPEN_LINE, DONE_LINE, CARRY_LINE, ...STEPS.map((s) => s.line)]) expect(line.length).toBeLessThanOrEqual(90);
  });

  it('verlangt ohne Baukosten kein Holz', () => {
    const fresh: GuideState = { done: [], hidden: false };
    expect(stepFor(fresh, null)?.id).toBe('quarry');
    expect(stepFor(fresh, { count: () => 0, take: () => 0 })?.id).toBe('wood');
  });

  it('führt allein durch alle Schritte', () => {
    play(new Runner(new Works(new Hill(place), place)), 0);
  });

  it('bietet für die Beispielfabrik kein „Weiter“ an', () => {
    const works = exampleWorks(place);
    // Ohne Baukosten gilt das Holz als erledigt, darum ohne diesen Schritt.
    for (const { id } of STEPS.slice(1)) expect(goalMet(id, works), id).toBe(false);
  });

  it('führt in der Gruppe auch die zweite Person durch alle Schritte, obwohl alles schon steht', () => {
    const first = saveWorksite(withFactory(freshDigSite(welt, 'starthilfe-probe', DEPOSITS), place, DIG_VERSIONS, START));
    const read = loadWorksite(first, DIG_VERSIONS);
    if (!read.ok) throw new Error(read.reason);
    const line: { who: string; c: GroupCommand }[] = [];
    const [anna, ben] = ['0000000a', '0000000b'].map((you) => {
      const send = (c: GroupCommand) => void line.push({ who: you, c });
      const clock: LiveClock = { ms: START };
      const site = new GroupSite(new LiveDigWork(read.worksite, place, clock, you, send), loadShared(read.worksite, place, DIG_VERSIONS, START), you, place, DIG_VERSIONS, send);
      const runner = new GroupRunner(site, noMoves());
      site.onFactory = (news) => runner.receive(news);
      return { site, runner };
    });
    const deliver = () => {
      for (const { who, c } of line.splice(0)) for (const d of [anna!, ben!]) d.site.act(who, c);
    };
    // Um Material geht es hier nicht: Beide Baulager sind voll.
    for (const d of [anna!, ben!]) for (const { site } of d.runner.works.hills) site.stock.fill(500);
    const heard = vi.fn();
    ben!.runner.onOwn = heard;
    play(anna!.runner, 0, deliver);
    // Was Anna baut, zählt für Ben nicht; sein „Weiter“ steht aber überall bereit.
    expect(heard).not.toHaveBeenCalled();
    for (const { id } of STEPS) expect(goalMet(id, ben!.runner.works)).toBe(true);
    play(ben!.runner, 8, deliver);
  });

  it('zählt mit Anlieferung ein Haus erst, wenn es steht', () => {
    const works = new Works(new Hill(place), place);
    starteAnlieferung(works);
    const runner = new Runner(works);
    runner.purse = { count: () => 0, take: () => 0 };
    const { site } = works.hills[0]!;
    const heard: string[] = [];
    runner.onOwn = (move) => heard.push(...stepsOf(move, works));
    const quarry = () => runner.build(0, { art: 'haus', type: BUILDING.quarry, feld: 40 * HANG.side + 46, ware: -1 });
    const run = (seconds: number) => {
      for (let n = 0; n < seconds * 4; n++) runner.frame(0.25, []);
    };

    // Ohne Holz kommt nichts: Mats bleibt beim Satz zum Schritt.
    expect(quarry()).toBe(true);
    const before = openSites(works);
    expect(before).toHaveLength(1);
    expect(heard).toEqual([]);
    expect(carrying('wood', works)).toBe(false);
    expect(goalMet('quarry', works)).toBe(false);

    site.stock[WARE.wood] = 100;
    expect(carrying('wood', works)).toBe(true);
    expect(carrying('quarry', works)).toBe(true);
    expect(carrying('store', works)).toBe(false);
    expect(stepsBuilt(before, works)).toEqual([]);

    run(60);
    expect(works.hills[0]!.baustellen).toEqual([]);
    expect(carrying('wood', works)).toBe(false);
    expect(stepsBuilt(before, works)).toEqual(['wood', 'quarry']);
  });

  it('zählt eine abgebrochene Baustelle nicht', () => {
    const works = new Works(new Hill(place), place);
    starteAnlieferung(works);
    const runner = new Runner(works);
    runner.purse = { count: () => 0, take: () => 0 };
    runner.build(0, { art: 'haus', type: BUILDING.quarry, feld: 40 * HANG.side + 46, ware: -1 });
    const before = openSites(works);
    runner.cancel(0, works.hills[0]!.baustellen[0]!.id);
    expect(stepsBuilt(before, works)).toEqual([]);
  });

  it('merkt sich je Stand, was erledigt ist', () => {
    const box = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) });
    saveGuide('a', { done: ['quarry'], hidden: true });
    // Wer vor den Baukosten schon einen Steinbruch hatte, überspringt den Holz-Satz.
    expect(loadGuide('a')).toEqual({ done: ['wood', 'quarry'], hidden: true });
    expect(loadGuide('b')).toEqual({ done: [], hidden: false });
    box.set('brett-und-blatt:starthilfe-fabrik:c', '{kaputt');
    expect(loadGuide('c')).toEqual({ done: [], hidden: false });
  });
});
