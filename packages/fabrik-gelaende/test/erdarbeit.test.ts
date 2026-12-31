/* Arbeiter an Geländeaufträgen (P9): Baustellen zuerst, nichts geht verloren, nichts davon wird gesichert. */
import { BUILDING, WARE, changeStock } from '@brett-und-blatt/fabrik';
import { TILE_CELLS, flat, toCm, type HeightField, type OrderPoint, type Strata } from '@brett-und-blatt/gelaende';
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

function setup(worksite: Worksite = createWorksite('probe'), works = new Works(new Hill(ground), ground)) {
  starteAnlieferung(works);
  const work = new DigWork(worksite, place);
  work.grounds = works.hills.flatMap((hill) => hill.orderGround ?? []);
  const erde = (works.erdarbeit = new Erdarbeit(works, work));
  const { site } = works.hills[0]!;
  /** Wie im Spiel: Takt für Takt das Graben, jede Sekunde Baustellen, dann Erdarbeit. */
  const run = (seconds: number, each: () => void = () => {}): void => {
    for (let s = 0; s < seconds; s++) {
      laufe(works, site.tick + 20);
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
