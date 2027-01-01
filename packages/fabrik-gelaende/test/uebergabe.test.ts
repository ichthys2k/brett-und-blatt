/* Bänder über den Rand (E4): Bauen, „Zurück“, Abreißen, eine Ware je Band, Neuladen, Nachholen, gemeinsame Stadt mit Protokoll. */
import { BUILDING, RECIPES, WARE, VEHICLE_LOADS, defaultRecipe, factoryFingerprint, isBand, loadFactory, type BuildingKey } from '@brett-und-blatt/fabrik';
import { createWorksite, loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { LEAD } from '@brett-und-blatt/werkort/live';
import { DIG_VERSIONS, cityPlace } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { starteAnlieferung } from '../src/baustellen';
import { Hill } from '../src/hill';
import { plantSitesFrom } from '../src/plots';
import { restoreWorks, storeWorks, withoutPlot } from '../src/save';
import { NOT_YOURS } from '../src/shared/city';
import { stored } from '../src/shared/cost';
import { applyMove, factoryChecksum, type SharedFactory } from '../src/shared/factory';
import { isFactoryMove, type FactoryMove, type UndoMove } from '../src/shared/moves';
import { crossMove, foundingMove, lineMove } from '../src/shared/tools';
import { MAX_BANDS, ONE_WARE, bandsOf, beyond, crossingTo, handoverText, opposite, planCrossing, weave, type Crossing } from '../src/uebergabe';
import { Verlauf } from '../src/verlauf';
import { Works } from '../src/works';
import { ANNA, BEN, Town } from './town';
import * as stadt from '../src/stadt';

/** Der Notschalter, hier umlegbar; ohne Umlegen steht er wie im Programm. */
const edge = vi.hoisted(() => ({ off: false }));
vi.mock('../src/edgeBands', async (original) => {
  const real = await original<typeof import('../src/edgeBands')>();
  return { get NEW_EDGE_BANDS() { return !edge.off && real.NEW_EDGE_BANDS; } };
});

const ground = cityPlace();
const NOW = 1_800_000_000_000;
const WEST: [number, number] = [13, 15];
const FREE = { count: () => 1_000_000, take: (_: string, n: number) => n };

/** Zwei Plätze nebeneinander neben dem Hang: Nummer 2 im Westen, Nummer 3 im Osten. */
function pair(): Works {
  const works = new Works(new Hill(ground), ground);
  for (const [tx, tz] of [WEST, [WEST[0] + 1, WEST[1]]] as const) {
    const move = foundingMove(works, tx, tz);
    if (typeof move === 'string') throw new Error(move);
    expect(works.found(move)).toBeNull();
  }
  return works;
}
interface Laid { crossing: Crossing; source: number; goal: number }
/** Sucht eine Stelle, an der ein Haus am Ostrand, eines drüben und ein Band dazwischen gehen, und baut die Häuser mit `build`. */
function houses(works: Works, build: (area: number, type: BuildingKey, at: number) => unknown, source: BuildingKey = 'woodlot', goal: BuildingKey = 'sawmill', from = 3): Laid {
  const [a, b] = [works.hills[2]!, works.hills[3]!];
  for (let y = from; y < 50; y += 3) for (const x of [44, 46, 48]) for (const dx of [5, 8]) {
    const [s, g] = [y * 56 + x, y * 56 + dx];
    if ([a.foresee(BUILDING[source], s), b.foresee(BUILDING[goal], g)].some((p, n) => typeof p === 'string' || p.at !== [s, g][n])) continue;
    // Erst auf einer Kopie, damit kein Versuch stehen bleibt.
    const copy = reload(works);
    for (const [area, type, at] of [[2, source, s], [3, goal, g]] as const) copy.build(area, { art: 'haus', type: BUILDING[type], feld: at, ware: -1 });
    const { site } = copy.hills[2]!;
    const start = site.buildings.get(site.owner[s]!);
    // Ein leeres Lager gäbe noch keine Ware her.
    if (start?.type.kind === 'store') start.input[WARE.wood] = 1;
    const crossing = crossingTo(copy.hills[2]!, copy.hills[3]!, [s + 1], g);
    if (typeof crossing === 'string') continue;
    build(2, source, s);
    build(3, goal, g);
    return { crossing, source: s, goal: g };
  }
  throw new Error('keine Stelle gefunden');
}
const alone = (works: Works) => (area: number, type: BuildingKey, at: number) => {
  const reason = works.build(area, { art: 'haus', type: BUILDING[type], feld: at, ware: -1 });
  if (reason) throw new Error(reason);
};
const save = (works: Works) => {
  const r = storeWorks(createWorksite('probe'), works, DIG_VERSIONS, NOW);
  if (!r.ok) throw new Error(r.reason);
  const read = loadWorksite(saveWorksite(r.worksite), DIG_VERSIONS);
  if (!read.ok) throw new Error(read.reason);
  return read.worksite;
};
function reload(works: Works, later?: number): Works {
  const r = restoreWorks(save(works), ground, DIG_VERSIONS, later);
  if (!r.ok) throw new Error(r.reason);
  return r.works;
}
const made = (works: Works, area = 3) => works.hills[area]!.site.produced[WARE.board]!;
const handovers = (works: Works) => works.hills.map(({ site }) => [...site.buildings.values()].filter((b) => b.type.key.startsWith('handover')).length);
const print = (works: Works) => works.hills.map(({ site }) => JSON.stringify([[...site.lanes], [...site.buildings.values()].map((b) => [b.id, b.type.key, b.at, b.filter])]));

describe('Bauen und Liefern', () => {
  it('bringt Holz vom einen Platz ins Sägewerk auf dem nächsten, das Erste nach höchstens 60 Sekunden', () => {
    const works = pair();
    const { crossing } = houses(works, alone(works));
    expect(works.cross(2, crossing)).toBeNull();
    expect(handovers(works)).toEqual([0, 0, 1, 1]);
    const [band] = bandsOf(works.hills);
    expect(band).toMatchObject({ area: 2, to: { area: 3 }, route: { ware: WARE.wood, vehicles: 12, partial: true } });
    expect(VEHICLE_LOADS[band!.route.vehicle! - 1]!.key).toBe('belt');
    // Keine Linie, die man einstellt, und kein Lager, aus dem man nimmt.
    expect([works.lines(), works.stores()]).toEqual([[], []]);
    expect(stored(works.hills[2]!.site).stores).toBe(0);
    const start = works.hills[0]!.site.tick;
    while (made(works) === 0 && works.hills[0]!.site.tick < start + 3000) works.run(works.hills[0]!.site.tick + 20, Infinity);
    const seconds = (works.hills[0]!.site.tick - start) / 20;
    expect(seconds).toBeGreaterThan(40);
    expect(seconds).toBeLessThan(70);
    expect(handoverText(works.hills, 2, band!.from.at)).toMatch(/Holz auf dem Band über den Rand.*knapp eine Minute/);
  });

  it('läuft nach dem Neuladen gleich weiter und holt beim Laden genau nach', () => {
    const works = pair();
    const { crossing } = houses(works, alone(works));
    works.cross(2, crossing);
    works.run(works.hills[0]!.site.tick + 1337, Infinity);
    const [again, away] = [reload(works), reload(works, NOW + 20 * 60_000)];
    expect(bandsOf(again.hills)).toHaveLength(1);
    for (const w of [works, again]) w.run(w.hills[0]!.site.tick + 20 * 60 * 20, Infinity);
    expect(factoryFingerprint(again.factory)).toBe(factoryFingerprint(works.factory));
    expect(factoryFingerprint(away.factory)).toBe(factoryFingerprint(works.factory));
    // Ohne Bahn weg ist das Sägewerk danach voll.
    expect(made(works)).toBeGreaterThan(2);
    // Auch der Server kennt die Plätze beim Nachholen.
    const { saved } = save(works).plants[0]!;
    expect(loadFactory(plantSitesFrom('albtrauf', saved)!, saved).ok).toBe(true);
  });

  it('setzt ein Band fort, das schon am Rand endet, und lässt drüben auch nur die Ankunft stehen', () => {
    const works = pair();
    const { crossing } = houses(works, alone(works));
    const hill = works.hills[2]!;
    const edge = crossing.from + [...crossing.way].reduce((n, d) => n + [1, 56, -1, -56][Number(d)]!, 0);
    expect(hill.connect(crossing.from, edge)).toBeNull();
    works.run(works.hills[0]!.site.tick + 20, Infinity);
    expect(works.cross(2, { from: edge, way: '', on: '' })).toBeNull();
    expect(handovers(works)).toEqual([0, 0, 1, 1]);
    expect([hill.site.lanes[edge * 2], opposite(works.hills, 2, edge)]).toEqual([0, { area: 3, cell: edge - 55 }]);
  });
});

describe('„Zurück“ und Abreißen', () => {
  it('nimmt beide Übergaben, alle Bahnen und die Linie zurück und bringt sie mit „Vor“ wieder', () => {
    const works = pair();
    const { crossing } = houses(works, alone(works));
    const before = print(works);
    works.cross(2, crossing);
    const after = print(works);
    works.run(works.hills[0]!.site.tick + 1000, Infinity);
    expect(works.undo()).toBeNull();
    expect([print(works), bandsOf(works.hills)]).toEqual([before, []]);
    expect(works.redo()).toBeNull();
    expect([print(works), bandsOf(works.hills).length]).toEqual([after, 1]);
    works.run(works.hills[0]!.site.tick + 3000, Infinity);
    expect(made(works)).toBeGreaterThan(0);
  });

  it.each([2, 3])('reißt mit einer Übergabe (Platz %i) auch die andere ab, und unterwegs geht nichts verloren', (area) => {
    const works = pair();
    const { crossing } = houses(works, alone(works));
    works.cross(2, crossing);
    works.run(works.hills[0]!.site.tick + 1900, Infinity);
    const [band] = bandsOf(works.hills);
    const at = area === 2 ? band!.from.at : band!.to.b.at;
    const wood = () => works.factory.sites.reduce((n, s) => n + s.stock[WARE.wood]! + [...s.waiting, ...s.inbox].reduce((m, t) => m + t.load, 0)
      + [...s.buildings.values()].reduce((m, b) => m + (b.type.kind === 'store' ? b.input[WARE.wood]! : 0), 0), 0);
    const before = wood();
    expect(before).toBeGreaterThan(0);
    expect(works.build(area, { art: 'abreissen', felder: [at] })).toBeNull();
    expect([handovers(works), bandsOf(works.hills), wood()]).toEqual([[0, 0, 0, 0], [], before]);
    expect(works.undo()).toBeNull();
    expect([handovers(works), bandsOf(works.hills).length]).toEqual([[0, 0, 1, 1], 1]);
  });

  it('geht mit Anlieferung genauso zurück und vor', () => {
    const works = pair();
    const { crossing } = houses(works, alone(works));
    starteAnlieferung(works);
    const verlauf = new Verlauf(works);
    const before = print(works);
    expect(verlauf.quere(2, crossing)).toBeNull();
    const after = print(works);
    expect([verlauf.undo(FREE), print(works), bandsOf(works.hills).length]).toEqual([null, before, 0]);
    expect([verlauf.redo(FREE), print(works), bandsOf(works.hills).length]).toEqual([null, after, 1]);
    const [band] = bandsOf(works.hills);
    expect(verlauf.baue(3, { art: 'abreissen', felder: [band!.to.b.at] }, FREE)).toBeNull();
    expect(handovers(works)).toEqual([0, 0, 0, 0]);
    expect([verlauf.undo(FREE), print(works), bandsOf(works.hills).length]).toEqual([null, after, 1]);
  });

  it('endet mit dem Platz drüben; die übrige Übergabe sagt, was fehlt', () => {
    const works = pair();
    const { crossing } = houses(works, alone(works));
    works.cross(2, crossing);
    works.run(works.hills[0]!.site.tick + 1500, Infinity);
    const bare = withoutPlot(save(works), works.hills[3]!.site.id, ground, DIG_VERSIONS)!;
    const r = restoreWorks(bare, ground, DIG_VERSIONS);
    if (!r.ok) throw new Error(r.reason);
    expect([r.works.hills.length, bandsOf(r.works.hills), [...r.works.hills[2]!.site.routes.values()].filter(isBand)]).toEqual([3, [], []]);
    const left = [...r.works.hills[2]!.site.buildings.values()].find((b) => b.type.key === 'handover-out')!;
    expect(handoverText(r.works.hills, 2, left.at)).toMatch(/fehlt das andere Ende/);
    r.works.run(r.works.hills[0]!.site.tick + 400, Infinity);
  });
});

describe('Eine Ware je Band', () => {
  it('nennt beide Waren, wenn zwei ankämen, und baut nichts', () => {
    const works = pair();
    const { crossing, source } = houses(works, alone(works), 'stack-yard', 'stack-yard');
    const store = [...works.hills[2]!.site.buildings.values()].find((b) => b.at === source)!;
    expect(works.cross(2, crossing)).toMatch(/noch keine Ware/);
    store.input[WARE.wood] = 5;
    store.input[WARE.limestone] = 5;
    const before = print(works);
    expect(works.cross(2, crossing)).toMatch(new RegExp(`${ONE_WARE} Hier kämen Holz und Kalkstein an`));
    expect(print(works)).toEqual(before);
    store.input[WARE.limestone] = 0;
    expect(works.cross(2, crossing)).toBeNull();
  });

  it('lehnt eine Bahn ab, die später eine zweite Ware dazubringt', () => {
    const works = pair();
    const { crossing, source } = houses(works, alone(works), 'woodlot', 'stack-yard', 9);
    works.cross(2, crossing);
    const hill = works.hills[2]!;
    const belt = bandsOf(works.hills)[0]!.from.at;
    const ok = (key: BuildingKey) => {
      for (let cell = 0; cell < 56 * 50; cell++) {
        if (Math.abs(Math.floor(cell / 56) - Math.floor(source / 56)) > 8 || cell % 56 < 20) continue;
        const place = hill.foresee(BUILDING[key], cell);
        if (typeof place === 'string' || place.at !== cell) continue;
        if (works.build(2, { art: 'haus', type: BUILDING[key], feld: cell, ware: -1 })) continue;
        // Auf die laufende Bahn kurz vor dem Rand.
        const reason = hill.connect(cell, belt - 2) ?? 'gebaut';
        if (reason.startsWith(ONE_WARE) || reason === 'gebaut') return reason;
        works.undo();
      }
      return 'kein Weg';
    };
    expect(ok('well')).toMatch(/Dieses trägt Holz\. Zieh für Wasser ein eigenes daneben/);
  });

  it('sagt beim Ansehen, welche Ware vor der Übergabe festhängt', () => {
    const works = pair();
    const { crossing, source } = houses(works, alone(works));
    works.cross(2, crossing);
    const [band] = bandsOf(works.hills);
    const { site } = works.hills[2]!;
    // Von Hand: Das Haus wird gegen eine Quelle mit anderer Ware getauscht, an der Bahn ändert sich nichts.
    expect(works.build(2, { art: 'abreissen', felder: [source] })).toBeNull();
    expect(works.build(2, { art: 'haus', type: BUILDING.field, feld: source, ware: -1 })).toBeNull();
    works.run(site.tick + 2000, Infinity);
    expect(handoverText(works.hills, 2, band!.from.at)).toMatch(/Hier wartet Korn\..*Dieses trägt Holz/);
  });
});

describe('Was nicht geht', () => {
  it('nennt Ecke, leeren Anfang, besetztes Feld und fehlenden Platz', () => {
    const works = pair();
    const { crossing } = houses(works, alone(works));
    const [west, east] = [works.hills[2]!, works.hills[3]!];
    expect([beyond(west.area, 55), beyond(west.area, 56 * 20 + 20)]).toEqual([null, null]);
    expect(planCrossing(west, east, { from: 54, way: '0', on: '' })).toMatch(/Ecke/);
    expect(planCrossing(west, east, { from: 56 * 20 + 55, way: '', on: '' })).toMatch(/Stück vor dem Rand/);
    // Nach Norden liegt kein Platz.
    expect(works.cross(2, { from: 56 + 20, way: '3', on: '' })).toMatch(/kein Bauplatz/);
    expect(works.cross(2, crossing)).toBeNull();
    expect(works.cross(2, crossing)).toMatch(/schon ein Band/);
  });

  it('nimmt Übergaben nicht als Lager: keine Linie, keine Sortierung, kein Umräumen', () => {
    const works = pair();
    const { crossing } = houses(works, alone(works));
    works.cross(2, crossing);
    const { from, to } = bandsOf(works.hills)[0]!;
    const [a, b] = [{ area: 2, id: from.id }, { area: 3, id: to.b.id }];
    expect(lineMove(works, { from: a, to: b, ware: WARE.wood, vehicle: 'donkey', count: 1, partial: true })).toBe('Wähle ein Lager als Start.');
    expect(works.sort(a, WARE.limestone)).not.toBeNull();
    const f: SharedFactory = { works, ms: NOW };
    for (const move of [
      { k: 'set', area: 2, id: from.id, ware: WARE.limestone }, { k: 'fetch', area: 2, id: from.id, ware: WARE.wood, n: 1 },
      { k: 'stow', area: 2, id: from.id, ware: WARE.wood, n: 1 }, { k: 'house', area: 2, type: BUILDING['handover-out'], at: 100, ware: WARE.wood },
    ]) expect(applyMove(f, move, { ...FREE, give: (_: string, n: number) => n }).ok, JSON.stringify(move)).toBe(false);
    expect(bandsOf(works.hills)).toHaveLength(1);
  });

  it('weist Züge mit falscher Form ab', () => {
    const good = { k: 'cross', area: 2, from: 5, way: '00', on: '' };
    expect(isFactoryMove(good)).toBe(true);
    for (const bad of [{ area: 99 }, { from: -1 }, { way: '4' }, { on: 7 }, { on: '0'.repeat(700) }]) expect(isFactoryMove({ ...good, ...bad })).toBe(false);
    const undo = { k: 'undo', area: 2, lanes: [], gone: [1], back: [] };
    const part = { area: 3, lanes: [], gone: [], back: [[1, BUILDING['handover-in'], 5, -1, 2, []]] };
    expect(isFactoryMove({ ...undo, over: [part] })).toBe(true);
    // Häuser, die etwas kosten, kämen sonst unbezahlt zurück.
    expect(isFactoryMove({ ...undo, over: [{ ...part, back: [[1, BUILDING.sawmill, 5, defaultRecipe(BUILDING.sawmill), -1, []]] }] })).toBe(false);
    expect(RECIPES[defaultRecipe(BUILDING.sawmill)]!.inputs[0]![0]).toBe(WARE.wood);
  });
});

function town(own: boolean) {
  const t = new Town(own, 200);
  for (const [tx, tz] of [WEST, [WEST[0] + 1, WEST[1]]] as const) expect(t.do(ANNA, foundingMove(t.works, tx, tz, true) as FactoryMove)).toBeNull();
  const laid = houses(t.works, (area, type, at) => {
    expect(t.do(ANNA, { k: 'house', area, type: BUILDING[type], at, ware: -1 })).toBeNull();
  }, 'stack-yard', 'stack-yard');
  // Im Startlager liegt Holz, auf Gerät und Server gleich.
  for (const works of [(t.server as unknown as { works: Works }).works, t.works]) {
    const { site } = works.hills[2]!;
    site.buildings.get(site.owner[laid.source]!)!.input[WARE.wood] = 60;
  }
  return { t, laid };
}
const arrived = (t: Town, goal: number) => { const { site } = t.works.hills[3]!; return site.buildings.get(site.owner[goal]!)!.input[WARE.wood]!; };

describe('Notschalter aus', () => {
  const OFF = /gerade abgeschaltet/;
  afterEach(() => {
    edge.off = false;
  });

  it('steht im Programm auf an', async () => {
    expect((await vi.importActual<typeof import('../src/edgeBands')>('../src/edgeBands')).NEW_EDGE_BANDS).toBe(true);
  });

  it('lässt allein kein neues Band entstehen, mit und ohne Anlieferung', () => {
    const works = pair();
    const { crossing } = houses(works, alone(works));
    const before = print(works);
    edge.off = true;
    expect(works.cross(2, crossing)).toMatch(OFF);
    expect(new Verlauf(works).quere(2, crossing)).toMatch(OFF);
    expect(crossMove(works, 2, crossing)).toMatch(OFF);
    expect([print(works), bandsOf(works.hills)]).toEqual([before, []]);
  });

  it('lädt ein gebautes Band, rechnet es weiter und lässt es entfernen', () => {
    const built = pair();
    const { crossing } = houses(built, alone(built));
    expect(built.cross(2, crossing)).toBeNull();
    edge.off = true;
    const works = reload(built);
    expect(bandsOf(works.hills)).toHaveLength(1);
    works.run(works.hills[0]!.site.tick + 20 * 60 * 5, Infinity);
    expect(made(works)).toBeGreaterThan(0);
    const { from } = bandsOf(works.hills)[0]!;
    expect(works.build(2, { art: 'abreissen', felder: [from.at] })).toBeNull();
    expect([handovers(works), bandsOf(works.hills)]).toEqual([[0, 0, 0, 0], []]);
    // „Zurück“ stellt nur wieder her, was schon gebaut war.
    expect(works.undo()).toBeNull();
    expect(bandsOf(works.hills)).toHaveLength(1);
  });

  it.each([false, true])('lehnt den Zug am Server ab und lässt gebaute Bänder abreißen (öffentlich: %s)', (own) => {
    const { t, laid } = town(own);
    const move: FactoryMove = { k: 'cross', area: 2, ...laid.crossing };
    const before = print(t.works);
    edge.off = true;
    // So schickt es ein Gerät, das den Schalter nicht kennt.
    expect(t.do(ANNA, move)).toMatch(OFF);
    expect([print(t.works), bandsOf(t.works.hills)]).toEqual([before, []]);
    t.expectSame();
    edge.off = false;
    expect(t.do(ANNA, move)).toBeNull();
    edge.off = true;
    t.run(75);
    expect(arrived(t, laid.goal)).toBeGreaterThan(0);
    expect(t.do(ANNA, { k: 'demolish', area: 3, cells: [bandsOf(t.works.hills)[0]!.to.b.at] })).toBeNull();
    expect([handovers(t.works), bandsOf(t.works.hills)]).toEqual([[0, 0, 0, 0], []]);
    t.expectSame();
  });
});

describe('Gemeinsame Stadt', () => {
  it.each([false, true])('baut, liefert und nimmt zurück, auf Server, Gerät und nach spätem Dazukommen gleich (öffentlich: %s)', (own) => {
    const { t, laid } = town(own);
    const before = print(t.works);
    let undo: UndoMove | null = null;
    t.device.onFactory = ({ result }) => { t.reason = result.ok ? null : result.reason; if (result.ok && result.undo) undo = result.undo; };
    const move = crossMove(t.works, 2, laid.crossing) as FactoryMove;
    expect(t.do(ANNA, move)).toBeNull();
    t.expectSame();
    t.run(75);
    expect(arrived(t, laid.goal)).toBeGreaterThan(0);
    t.expectSame();
    const late = t.open(t.text);
    expect(factoryChecksum(late.factory!)).toBe(factoryChecksum(t.device.factory!));
    const back = undo!;
    if (own) expect(t.do(BEN, back)).toBe(NOT_YOURS);
    expect(t.do(ANNA, back)).toBeNull();
    expect([print(t.works), bandsOf(t.works.hills)]).toEqual([before, []]);
    t.expectSame();
    // „Vor“ ist die Rücknahme der Rücknahme.
    expect(t.do(ANNA, undo!)).toBeNull();
    expect(bandsOf(t.works.hills)).toHaveLength(1);
    t.expectSame();
  });

  it.each([false, true])('reißt beide Enden ab und lässt die Leitung alles zurücknehmen und wiederholen (öffentlich: %s)', (own) => {
    const { t, laid } = town(own);
    expect(t.do(ANNA, crossMove(t.works, 2, laid.crossing) as FactoryMove)).toBeNull();
    const built = print(t.works);
    t.run(5);
    const [band] = bandsOf(t.works.hills);
    const demolish: FactoryMove = { k: 'demolish', area: 3, cells: [band!.to.b.at] };
    if (own) expect(t.do(BEN, demolish)).toBe(NOT_YOURS);
    const who = own ? ANNA : BEN;
    const rows = t.journal.take(t.now).length;
    expect(t.do(who, demolish)).toBeNull();
    expect(handovers(t.works)).toEqual([0, 0, 0, 0]);
    t.expectSame();
    if (!own) {
      // Zwei Stellen: die Übergabe hier und die drüben.
      expect(t.revert(BEN)).toEqual({ places: 2, kept: 0 });
      expect([print(t.works), bandsOf(t.works.hills).length]).toEqual([built, 1]);
      t.expectSame();
      t.run(60);
      expect(arrived(t, laid.goal)).toBeGreaterThan(0);
    }
    expect(rows).toBeGreaterThan(0);
    // In der Klasse hat die Leitung dort zuletzt gearbeitet; ihre Rücknahme lässt sich selbst zurücknehmen.
    t.revert(own ? ANNA : LEAD);
    expect([handovers(t.works), bandsOf(t.works.hills)]).toEqual([[0, 0, 0, 0], []]);
    t.expectSame();
    if (own) expect(JSON.stringify(t.text)).toContain(ANNA);
    else expect(JSON.stringify(Object.entries(t.text).filter(([key]) => key.startsWith('fabrik:')))).not.toContain(ANNA);
  });

  it('zählt Übergaben zu dem, der sie gebaut hat, und eine Stadt ohne Bänder bleibt ohne', () => {
    const { t, laid } = town(true);
    expect(bandsOf(t.works.hills)).toEqual([]);
    weave(t.works);
    expect(t.works.hills.flatMap(({ site }) => [...site.routes.values()])).toEqual([]);
    t.do(ANNA, crossMove(t.works, 2, laid.crossing) as FactoryMove);
    const { from, to } = bandsOf(t.works.hills)[0]!;
    const { builders } = t.works;
    expect([builders.house(t.works.hills[2]!.site.id, from.id), builders.house(t.works.hills[3]!.site.id, to.b.id)]).toEqual([ANNA, ANNA]);
    expect(stadt.cityPlots(t.text)).toHaveLength(2);
    expect(MAX_BANDS).toBeGreaterThan(40);
  });
});
