/* Arbeiter an Geländeaufträgen (P9): Baustellen zuerst, nichts geht verloren, nichts davon wird gesichert. */
import { BUILDING, WARE, changeStock } from '@brett-und-blatt/fabrik';
import { ORDER_TOLERANCE, TILE_CELLS, UNITS_PER_WARE, flat, toCm, type HeightField, type OrderPoint, type Strata } from '@brett-und-blatt/gelaende';
import { DigWork, type WorkPlace } from '@brett-und-blatt/graben';
import { createWorksite, loadWorksite, saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { anlieferungEntries, lagerOrt, laufe, setzeBaustelle, starteAnlieferung } from '../src/baustellen';
import { Erdarbeit } from '../src/erdarbeit';
import { stelleEin } from '../src/fuhren';
import { Hill, TAL_REGION } from '../src/hill';
import { restoreWorks, storeWorks } from '../src/save';
import { Works } from '../src/works';

const WORLD = { ground: 1, strata: 1 };
const LEVEL = toCm(20);
const strata: Strata = { version: 1, bands: () => [{ material: 1, bottom: -5000 }] };
const base: HeightField = { cm: () => LEVEL, surface: () => null, revision: () => 0 };
const ground = { base, strata };
const place: WorkPlace = { base, strata, land: { world: WORLD }, clock: () => 0 };
const IDLE = { dig: false, dump: null, aim: null, feet: { x: 0, z: 0 } };
const EMPTY = { count: () => 0, take: () => 0 };
/** Westrand des Talplatzes und eine Zeile mitten darin. */
const WEST = TAL_REGION.tx * TILE_CELLS;
const ROW = TAL_REGION.tz * TILE_CELLS + 16;

const rect = (i0: number, i1: number, up: number): OrderPoint[] => flat({ i0, j0: ROW, i1, j1: ROW + 2 }, LEVEL + up);
const PIT = rect(WEST - 20, WEST - 16, -100);
const DAM = rect(WEST - 10, WEST - 6, 100);

function setup(worksite: Worksite = createWorksite('probe'), works = new Works(new Hill(ground), ground), delivery = true) {
  if (delivery) starteAnlieferung(works);
  const work = new DigWork(worksite, place);
  work.grounds = works.hills.flatMap((hill) => hill.orderGround ?? []);
  const erde = (works.erdarbeit = new Erdarbeit(works, work));
  const { site } = works.hills[0]!;
  /** Wie im Spiel: Takt für Takt das Graben, jede Sekunde Baustellen, dann Erdarbeit. */
  const run = (seconds: number, each: () => void = () => {}): void => {
    for (let s = 0; s < seconds; s++) {
      if (delivery) laufe(works, site.tick + 20);
      else works.run(site.tick + 20);
      works.erdarbeit?.schritt(site.tick);
      for (let n = 0; n < 20; n++) work.step(0.05, IDLE);
      each();
    }
  };
  const open = (): number => work.orders.filter((o) => !o.done).length;
  /** Boden und Haufen gegenüber dem unberührten Stand. */
  const balance = (): number => {
    let sum = work.soil.reduce((n, h) => n + h[3], 0);
    for (let j = ROW - 40; j < ROW + 40; j++) for (let i = WEST - 60; i < WEST + 30; i++) sum += work.cm(i, j) - LEVEL;
    return sum;
  };
  return { works, work, erde, run, open, balance };
}

const busy = (erde: Erdarbeit): number => erde.arbeiter.filter(({ id, fuhre }) => fuhre && erde.draussen(id)).length;

describe('Arbeiter an Geländeaufträgen', () => {
  it('graben ab, tragen vom Haufen und schütten auf; Boden und Haufen bleiben in jeder Sekunde gleich viel', () => {
    const { works, work, erde, run, open, balance } = setup();
    const home = lagerOrt(works.hills[1]!.area);
    expect(work.giveOrder(PIT)).not.toBeNull();
    expect(work.giveOrder(DAM)).not.toBeNull();
    const start = balance();
    const seen = { heap: false, load: false, donkeyDigs: false };
    for (let n = 0; n < 200 && open() > 0; n++) run(5, () => {
      expect(balance()).toBe(start);
      seen.heap ||= work.soil.length > 0;
      for (const { id, stufe, fuhre } of erde.arbeiter) {
        seen.load ||= erde.traegt(id) !== null;
        seen.donkeyDigs ||= stufe !== 1 && fuhre?.phase === 'arbeiten' && (fuhre.zu.i !== home.i || fuhre.zu.j !== home.j);
      }
    });
    expect(work.orders.map((o) => o.done)).toEqual([true, true]);
    expect(seen).toEqual({ heap: true, load: true, donkeyDigs: false });
    // Danach gehen alle heim, und die Aushilfen sind weg.
    run(120);
    expect(erde.arbeiter).toEqual([]);
  });

  it('ändert nichts am Fuhrwerk: gesichert wird dasselbe wie ohne Erdarbeit', () => {
    const [with_, without] = [setup(), setup()];
    without.works.erdarbeit = null;
    for (const { works, work, run } of [with_, without]) {
      work.giveOrder(PIT);
      work.giveOrder(DAM);
      run(40);
      const tal = works.hills[1]!;
      changeStock(tal.site, WARE.wood, 50);
      expect(setzeBaustelle(works, tal, { type: BUILDING.sawmill, at: 30 * tal.area.side + 30, ware: -1 }, EMPTY, '')).toBeNull();
      run(7);
    }
    expect([with_.work.soil.length > 0, without.work.soil.length]).toEqual([true, 0]);
    expect(anlieferungEntries(with_.works)).toEqual(anlieferungEntries(without.works));
    expect(anlieferungEntries(with_.works).fuhren).not.toContain('arbeiten');
    without.run(60);
    with_.run(60);
    expect(with_.works.hills[1]!.site.buildings.size).toBe(1);
    expect(anlieferungEntries(with_.works)).toEqual(anlieferungEntries(without.works));
  });

  it('lässt die Erdarbeit liegen, sobald eine Baustelle jemanden braucht', () => {
    const { works, work, erde, run, balance } = setup();
    const tal = works.hills[1]!;
    for (const stufe of [1, 1, 3, 3] as const) stelleEin(works.fuhrwerk!, stufe, lagerOrt(tal.area));
    work.giveOrder(PIT);
    work.giveOrder(DAM);
    run(20);
    expect(busy(erde)).toBeGreaterThan(1);
    // Es gibt schon Arbeiter: keine Aushilfen.
    expect(erde.arbeiter).toHaveLength(4);
    const start = balance();
    changeStock(tal.site, WARE.wood, 50);
    setzeBaustelle(works, tal, { type: BUILDING.sawmill, at: 30 * tal.area.side + 30, ware: -1 }, EMPTY, '');
    run(1);
    const carrying = works.fuhrwerk!.arbeiter.filter((a) => a.fuhre);
    expect(carrying.length).toBeGreaterThan(0);
    for (const { id, fuhre } of carrying) {
      expect(erde.draussen(id)).toBe(false);
      expect(erde.arbeiter.find((a) => a.id === id)!.fuhre).toBe(fuhre);
    }
    expect(balance()).toBe(start);
  });

  it('kommt nach dem Laden mitten im Auftrag ans Ziel, auch auf dem Bauplatz, und nichts fehlt', () => {
    const first = setup();
    first.work.giveOrder(PIT);
    // Der Damm reicht über die Naht auf den Platz.
    expect(first.work.giveOrder(rect(WEST - 2, WEST + 2, 100))).not.toBeNull();
    const start = first.balance();
    let trips = 0;
    while (trips++ < 300 && !(first.work.soil.length > 0 && first.erde.arbeiter.some(({ id }) => first.erde.traegt(id) !== null))) first.run(1);
    first.run(20);
    const dug = saveWorksite(first.work.snapshot());
    const read = loadWorksite(dug, WORLD);
    if (!read.ok) throw new Error(read.reason);
    // Laden und gleich wieder sichern ergibt Zeichen für Zeichen dasselbe.
    expect(saveWorksite(new DigWork(read.worksite as Worksite, place).snapshot())).toEqual(dug);
    const stored = storeWorks(createWorksite('probe'), first.works, WORLD, 0);
    if (!stored.ok) throw new Error(stored.reason);
    const back = restoreWorks(stored.worksite, ground, WORLD);
    if (!back.ok) throw new Error(back.reason);
    const again = setup(read.worksite as Worksite, back.works);
    expect(again.balance()).toBe(start);
    for (let n = 0; n < 200 && again.open() > 0; n++) again.run(5);
    expect(again.open()).toBe(0);
    expect(again.balance()).toBe(start);
  });

  it('kommen auch ohne Anlieferung, als Aushilfen vom Bauplatz', () => {
    const { works, work, erde, run, open, balance } = setup(undefined, undefined, false);
    for (const targets of [PIT, DAM]) expect(work.giveOrder(targets)).not.toBeNull();
    const start = balance();
    const order = work.orders[0]!.id;
    expect(erde.reicht(WEST - 20, ROW)).toBe(true);
    let dran = 0;
    // Auch ohne Fuhrwerk gibt es Figuren mit Wegen zum Zeichnen.
    let walking = false;
    for (let s = 0; s < 900 && open() > 0; s++) run(1, () => {
      dran = Math.max(dran, erde.dran(order));
      walking ||= erde.arbeiter.some(({ fuhre }) => fuhre !== null);
    });
    expect(walking).toBe(true);
    expect(open()).toBe(0);
    expect(balance()).toBe(start);
    expect(dran).toBeGreaterThan(0);
    expect(works.fuhrwerk).toBeFalsy();
  });

  it('ruht bei Pause, ohne Ziel für die Erde und außer Reichweite', () => {
    const { work, erde, run, balance } = setup();
    const start = work.giveOrder(PIT)!;
    const before = balance();
    run(30);
    expect([balance(), work.soil.length, busy(erde), work.orderState(start.id)]).toEqual([before, 0, 0, 'no-destination']);
    const dam = work.giveOrder(DAM)!;
    work.changeOrder(dam.id, { paused: true });
    work.changeOrder(start.id, { paused: true });
    run(30);
    expect([work.soil.length, busy(erde)]).toEqual([0, 0]);

    const far = setup();
    expect(far.work.giveOrder(rect(WEST - 420, WEST - 416, -100))).not.toBeNull();
    expect(far.work.giveOrder(rect(WEST - 410, WEST - 406, 100))).not.toBeNull();
    far.run(60);
    expect([far.work.soil.length, far.erde.arbeiter.length]).toEqual([0, 0]);
  });
});

describe('Aushub, den keine Aufschüttung braucht', () => {
  const schicht = (material: 2 | 4): Strata => ({ version: 1, bands: () => [{ material, bottom: -5000 }] });

  function grube(strataHier: Strata, baue?: (works: Works) => void) {
    const dort = { base, strata: strataHier };
    const works = new Works(new Hill(dort), dort);
    // Ohne Anlieferung steht das Haus sofort.
    baue?.(works);
    starteAnlieferung(works);
    const work = new DigWork(createWorksite('probe'), { ...place, strata: strataHier });
    work.grounds = works.hills.flatMap((hill) => hill.orderGround ?? []);
    const erde = (works.erdarbeit = new Erdarbeit(works, work));
    const run = (seconds: number): void => {
      for (let s = 0; s < seconds; s++) {
        laufe(works, works.hills[0]!.site.tick + 20);
        erde.schritt(works.hills[0]!.site.tick);
        for (let n = 0; n < 20; n++) work.step(0.05, IDLE);
      }
    };
    const lager = (ware: number): number => works.hills.reduce((n, { site }) => n + (site.stock[ware] ?? 0)
      + [...site.buildings.values()].reduce((m, b) => m + (b.type.kind === 'store' ? (b.input[ware] ?? 0) : 0), 0), 0);
    return { work, run, lager };
  }

  /** Was der Aushub an Einheiten ergab, steckt ganz im Lager oder (unter einer Ware) noch im Haufen. */
  function traegtEin(material: 2 | 4, ware: number, baue?: (works: Works) => void): void {
    const { work, run, lager } = grube(schicht(material), baue);
    const vorher = lager(ware);
    expect(work.giveOrder(PIT)).not.toBeNull();
    run(900);
    expect(work.orders.map((o) => o.done)).toEqual([true]);
    const rest = work.soil.reduce((n, h) => n + h[3], 0);
    expect(rest).toBeLessThan(UNITS_PER_WARE);
    const geholt = (lager(ware) - vorher) * UNITS_PER_WARE + rest;
    // Die Wände rutschen nach: Aus der Grube kommt mindestens, was die Sollpunkte tiefer liegen.
    expect(geholt).toBeGreaterThanOrEqual(PIT.length * (100 - ORDER_TOLERANCE));
  }

  it('wird als Baustoff ins Baulager getragen', () => traegtEin(4, WARE.limestone));

  it('kommt ins Lagerhaus, wenn sich damit nicht bauen lässt', () => traegtEin(2, WARE.clay, (works) => {
    // Auf dem Talplatz: Bis dorthin kommt, wer an der Grube arbeitet.
    const { side } = works.hills[1]!.area;
    expect(works.build(1, { art: 'haus', type: BUILDING.store, feld: 30 * side + 30, ware: -1 })).toBeNull();
  }));

  it('bleibt ohne Lager im Boden', () => {
    const { work, run } = grube(schicht(2));
    const order = work.giveOrder(PIT)!;
    run(60);
    expect(work.soil).toEqual([]);
    expect(work.orderState(order.id)).toBe('no-destination');
  });

  it('bleibt bei Erde aus: sie ist keine Ware', () => {
    const { work, run } = grube(strata);
    const order = work.giveOrder(PIT)!;
    run(60);
    expect(work.soil).toEqual([]);
    expect(work.orderState(order.id)).toBe('no-destination');
  });
});
