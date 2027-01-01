/* Eigene Bahn an der Fabrik (#2577, D7): abstecken, vermessen, Gelände darüberlegen, Zug als Linie. */
import { digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { BUILDING } from '@brett-und-blatt/fabrik';
import { locate } from '@brett-und-blatt/gelaende';
import { describe, expect, it, vi } from 'vitest';
import { offerAt } from '../src/console/fabrikGelaende/Found';
import { PANEL_LINES, arrowsAt, canEase, dockAt, ease, needOf, panelLine } from '../src/console/bahn/railGuide';
import { preview } from '../src/console/bahn/railAim';
import { solve } from '../src/console/bahn/railSuggest';
import { createRailStore, type Seek } from '../src/console/bahn/railStore';
import { TRAIN, asRailPlan, earthwork, endNear, planRail, railPlanName, readRailPlans, readRails, trainTravel, type Peg } from '../src/console/bahn/railModel';
import { HANG, exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';

const works = exampleWorks(digPlace(holeSpielWelt()));
// Ein Stapelplatz am Nordrand des Hangs; das Gleis endet jeweils neben dem Lager, nicht in den Häusern.
works.build(0, { art: 'haus', type: BUILDING['stack-yard'], feld: 4 * HANG.side + 20, ware: -1 });
const peg = (x: number, z: number, rack = true): Peg => ({ x, z, up: 0, build: 'earth', rack });
const START = [729, 962] as const;
const END = [731, 858] as const;

describe('Bahn an der Fabrik', () => {
  const stores = works.stores();
  const hang = stores.find((s) => s.ref.area === 0 && s.name.endsWith('Stapelplatz 1'))!.ref;
  const tal = stores.find((s) => s.ref.area === 1)!.ref;

  it('zwischen zwei Lagern auf zwei Plätzen gibt es eine baubare Strecke, und ein Zug fährt sie', () => {
    const plan = planRail(works, [peg(...START), peg(...END)]);
    expect(plan.problems).toEqual([]);
    const travel = trainTravel(plan.survey.line!);
    const line = works.saveRail(hang, tal, works.waresAt(hang)[0]!, travel);
    expect(typeof line).not.toBe('string');
    const route = works.hills[0]!.site.routes.get((line as { id: number }).id)!;
    expect(route.vehicle).toBe(TRAIN);
    const rail = { track: plan.track, from: hang, to: tal, line };
    expect(readRails(JSON.stringify([rail]))).toEqual([rail]);
    expect(readRails('Unsinn')).toEqual([]);
  });

  it('meldet, was fehlt', () => {
    expect(planRail(works, [peg(800, 920)]).problems[0]).toContain('erste Punkt');
    expect(planRail(works, [peg(...START, false), peg(...END, false)]).problems.join(' ')).toContain('zu steil');
  });

  it('legt Damm und Einschnitt nur darüber', () => {
    const plan = planRail(works, [peg(...START), peg(...END)]);
    const t = plan.survey.targets[0]!;
    const field = earthwork(works.field, [plan.survey]);
    expect(field.cm(t.i, t.j)).toBe(t.cm);
    expect(field.covers(locate(t.i, t.j).tx, locate(t.i, t.j).tz)).toBe(true);
    expect(earthwork(works.field, [])).toBe(works.field);
  });

  it('Mats sagt, was fehlt, und führt beim Abstecken', () => {
    expect(needOf(works, 0)).toBe('rail');
    expect(needOf(works, 1)).toBe('running');
    expect(panelLine(works, planRail(works, []), [])).toBe(PANEL_LINES.start);
    expect(arrowsAt(works, planRail(works, [])).length).toBeGreaterThan(0);

    const flat = [peg(...START, false), peg(...END, false)];
    const steep = planRail(works, flat);
    expect(panelLine(works, steep, flat)).toBe(PANEL_LINES.steep);
    expect(canEase(steep, flat)).toBe(true);
    const eased = ease(works, flat);
    const plan = planRail(works, eased);
    expect(plan.problems).toEqual([]);
    expect(panelLine(works, plan, eased)).toBe(PANEL_LINES.ready);
    expect(arrowsAt(works, plan)).toEqual([]);
  });

  it('ein Antippen auf die beiden Lager genügt, dann Zahnrad und bauen', () => {
    const lagers = arrowsAt(works, planRail(works, []));
    const from = works.centre(lagers.find((r) => r.area === 0)!);
    const to = works.centre(lagers.find((r) => r.area === 1)!);
    const first = dockAt(works, [], from.x, from.z)!;
    const start = [{ ...first, up: 0, build: 'earth' as const }];
    const last = dockAt(works, start, to.x, to.z + 5)!;
    const pegs = ease(works, [...start, { ...last, up: 0, build: 'earth' as const }]);
    expect(planRail(works, pegs).problems).toEqual([]);
    expect(dockAt(works, start, 800, 920)).toBeNull();
  });

  it('führt auch auf einen selbst angelegten Platz', () => {
    const own = exampleWorks(digPlace(holeSpielWelt()));
    const offer = offerAt(own, { tx: 13, tz: 15 }, false);
    if ('reason' in offer) throw new Error(offer.reason);
    expect(own.found(offer.move, '')).toBe(null);
    const plot = own.hills.length - 1;
    for (let cell = 0; cell < own.hills[plot]!.area.side ** 2; cell++) {
      if (own.build(plot, { art: 'haus', type: BUILDING['stack-yard'], feld: cell, ware: -1 }) === null) break;
    }
    expect(needOf(own, 0)).toBe('rail');
    expect(arrowsAt(own, planRail(own, [])).some((r) => r.area === plot)).toBe(own.waresAt(own.stores().find((x) => x.ref.area === plot)!.ref).length > 0);
    const hang = own.centre(arrowsAt(own, planRail(own, [])).find((r) => r.area === 0)!);
    const start = [{ ...dockAt(own, [], hang.x, hang.z)!, up: 0, build: 'earth' as const }];
    expect(arrowsAt(own, planRail(own, start)).some((r) => r.area === plot)).toBe(true);
  });

  it('zwei Antipper, „Weg vorschlagen“, „Gleis bauen“: der Zug fährt', () => {
    const own = exampleWorks(digPlace(holeSpielWelt()));
    own.build(0, { art: 'haus', type: BUILDING['stack-yard'], feld: 4 * HANG.side + 20, ware: -1 });
    const now: Seek = (job, done) => (done(solve(job)), () => {});
    const store = createRailStore('test', () => own, true, now);
    store.open();
    for (const area of [0, 1]) {
      const at = own.centre(arrowsAt(own, planRail(own, store.get().pegs)).find((r) => r.area === area)!);
      store.tap(at.x, at.z);
    }
    store.suggest();
    const { pegs, seek, radius, grade } = store.get();
    expect(seek).toBeNull();
    expect(pegs.length).toBeGreaterThan(2);
    expect(store.get().chosen).toBe(pegs.length - 1);
    const plan = planRail(own, pegs, { radius, grade });
    expect(plan.problems).toEqual([]);
    const [from, to] = [plan.from!, plan.to!];
    expect(own.addRail(from, to, own.waresAt(from)[0]!, trainTravel(plan.survey.line!), plan.track)).toBeNull();
    expect(own.hills[0]!.site.routes.get(own.rails[0]!.line.id)!.vehicle).toBe(TRAIN);
  });

  it('ein Vorschlag, der nichts findet oder zu spät kommt, lässt die Pflöcke stehen', () => {
    let answer: Parameters<Seek>[1] | null = null;
    let stopped = 0;
    const later: Seek = (_, done) => {
      answer = done;
      return () => void stopped++;
    };
    const store = createRailStore('test', () => works, true, later);
    store.open();
    store.tap(...START);
    store.tap(...END);
    const pegs = store.get().pegs;
    store.suggest();
    expect(panelLine(works, planRail(works, pegs), pegs, store.get().seek)).toBe(PANEL_LINES.seeking);
    answer!(null);
    expect(store.get().seek).toBe('none');
    expect(store.get().pegs).toBe(pegs);
    store.suggest();
    store.removePeg(1);
    expect(stopped).toBe(1);
    expect(store.get().seek).toBeNull();
  });

  it('die Strecke folgt dem Zeiger und sagt, ob der Boden passt', () => {
    const start = [peg(...START)];
    expect(preview(works, [], peg(...END))).toBeNull();
    expect(preview(works, start, peg(...END))).toMatchObject({ fits: true, line: expect.stringContaining('bis zum Lager, passt') });
    expect(preview(works, [peg(...START, false)], peg(...END, false))).toMatchObject({ fits: false, line: expect.stringContaining('zu steil') });
    // Unterwegs fehlt nur das Ende; führt die Strecke schon von Lager zu Lager, hängt nichts mehr am Zeiger.
    expect(preview(works, start, peg(729, 912))).toMatchObject({ fits: true });
    expect(preview(works, [peg(...START), peg(...END)], peg(729, 912))).toBeNull();
    const store = createRailStore('zeiger', () => works, true);
    store.open();
    store.tap(...START);
    store.aim.set({ x: END[0] + 0.2, z: END[1] - 0.3 });
    expect(store.aim.get()).toEqual({ x: END[0], z: END[1] });
    const pegs = store.get().pegs;
    expect(preview(works, pegs, store.pegAt(...END))?.plan.to).not.toBeNull();
    store.tap(...END);
    expect(store.aim.get()).toBeNull();
    expect(store.get().pegs).toHaveLength(2);
  });

  it('passt der zweite Tipp am Lager nicht, wird still ein Weg gesucht', () => {
    const answers: Parameters<Seek>[1][] = [];
    const store = createRailStore('suche', () => works, true, (_, done) => {
      answers.push(done);
      return () => undefined;
    });
    store.open();
    store.tap(...START);
    expect(answers).toHaveLength(0);
    store.tap(...END);
    // Am Start ohne Zahnstange ist die gerade Strecke zu steil.
    expect(answers).toHaveLength(1);
    const pegs = store.get().pegs;
    answers[0]!(null);
    expect(store.get()).toMatchObject({ seek: null, pegs });
  });

  it('der gewählte Halbmesser ändert den Verlauf', () => {
    const bent = [peg(...START), peg(760, 910), peg(...END)];
    const tight = planRail(works, bent);
    const wide = planRail(works, bent, { radius: 60 });
    expect(tight.track.points[1]!.radius).toBe(4_000);
    expect(wide.track.points[1]!.radius).toBe(6_000);
    expect(wide.survey.line!.length).toBeLessThan(tight.survey.line!.length);
  });

  it('die gewählte Steigung meldet strenger, ohne die Strecke zu ändern', () => {
    // Auf 100 m steigt das Gleis um 2,5 %: unter 4 und 3 %, über 2 %.
    const flat = [peg(...START, false), peg(729, 862, false)];
    const up = (works.heightAt(729, 962) + 2.5) - works.heightAt(729, 862);
    const pegs = [flat[0]!, { ...flat[1]!, up }];
    const grades = (grade?: number) => planRail(works, pegs, grade === undefined ? {} : { grade }).survey.issues.filter((i) => i.kind === 'grade');
    expect(grades()).toEqual([]);
    expect(grades(30)).toEqual([]);
    expect(grades(20)).toEqual([{ kind: 'grade', leg: 0, grade: 25, max: 20 }]);
    expect(planRail(works, pegs, { grade: 20 }).problems.join(' ')).toContain('höchstens 2 %');
    expect(planRail(works, pegs, { grade: 20 }).track).toEqual(planRail(works, pegs).track);
    // Die Zahnstange behält ihre eigene Grenze.
    expect(planRail(works, pegs.map((p) => ({ ...p, rack: true })), { grade: 20 }).survey.issues.filter((i) => i.kind === 'grade')).toEqual([]);
  });

  it('Pflöcke rasten an den Enden vorhandener Strecken ein, samt Höhe', () => {
    const built = planRail(works, [peg(...START), { ...peg(...END), up: 1.5 }]).track;
    const rail = { track: built, from: hang, to: tal, line: { area: 0, id: 1 } };
    expect(endNear(works, [rail], 800, 920)).toBeNull();
    const store = createRailStore('test', () => works, true);
    store.sync([rail]);
    store.open();
    store.tap(END[0] + 5, END[1]);
    store.tap(START[0], START[1] + 6);
    const again = planRail(works, store.get().pegs).track.points;
    expect(again.map(({ x, z, y }) => ({ x, z, y }))).toEqual([built.points[1], built.points[0]].map((p) => ({ x: p!.x, z: p!.z, y: p!.y })));
    // Ein zweiter Tipp auf dasselbe Ende wählt den Pflock, statt einen daraufzusetzen.
    store.tap(END[0] - 5, END[1]);
    expect(store.get().pegs).toHaveLength(2);
    expect(store.get().chosen).toBe(0);
  });

  it('eine Planung übersteht das Neuladen, ohne Linie; alte Strecken laden unverändert', () => {
    const old = JSON.stringify([{ track: planRail(works, [peg(...START), peg(...END)]).track, from: hang, to: tal, line: { area: 0, id: 1 } }]);
    const data = new Map([['brett-und-blatt:bahn:test', old]]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
    const routes = () => works.hills.map((h) => h.site.routes.size);
    const before = routes();

    const store = createRailStore('test', () => works);
    expect(store.get().rails).toEqual(JSON.parse(old));
    // Mit Zahnstange, Bogen und Höhe, damit beim Ändern nichts davon verloren geht.
    const drafted = planRail(works, [peg(...START), { ...peg(760, 910), up: 1.5 }, peg(...END)], { radius: 60 });
    const draft = asRailPlan(works, drafted)!;
    expect(asRailPlan(works, planRail(works, [peg(...START)]))).toBeNull();
    store.open();
    store.savePlan(draft);
    expect(store.get().pegs).toEqual([]);

    const again = createRailStore('test', () => works);
    expect(again.get().plans).toEqual([draft]);
    expect(again.get().rails).toEqual(JSON.parse(old));
    expect(data.get('brett-und-blatt:bahn:test')).toBe(old);
    expect(routes()).toEqual(before);
    expect(railPlanName(works, draft)).toBe(`${works.storeName(hang)} → ${works.storeName(tal)}`);
    expect(railPlanName(works, { ...draft, to: { site: -5, id: 1 } })).toContain('(Platz entfernt)');
    expect(createRailStore('test', () => works, true).get().plans).toEqual([]);

    again.open();
    again.editPlan(0);
    const { pegs, radius, editing } = again.get();
    expect([radius, editing]).toEqual([60, 0]);
    expect(planRail(works, pegs, { radius }).track).toEqual(draft.track);
    again.savePlan(draft);
    expect(again.get().plans).toEqual([draft]);
    again.editPlan(0);
    again.add({ track: draft.track, from: hang, to: tal, line: { area: 0, id: 2 } }, 0);
    expect(again.get().plans).toEqual([]);
    expect(again.get().rails).toHaveLength(2);
    again.savePlan(draft);
    again.dropPlan(0);
    expect(createRailStore('test', () => works).get().plans).toEqual([]);
    expect(readRailPlans('Unsinn')).toEqual([]);
    vi.unstubAllGlobals();
  });
});
