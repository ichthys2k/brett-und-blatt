/* Baukosten im Gelände: Preise, der Weg von null aus und das Spiel allein. */
import { BUILDING, BUILDINGS, RECIPES, WARE, WARES } from '@brett-und-blatt/fabrik';
import { DigWork } from '@brett-und-blatt/graben';
import { EMPTY_BAG, EMPTY_GEAR } from '@brett-und-blatt/werkort';
import { DEPOSITS, digPlace, freshDigSite, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { HANG, Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { Runner } from '../src/console/fabrikGelaende/runner';
import { goodsText, priceOf } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { HOUSES, Works } from '@brett-und-blatt/fabrik-gelaende/works';

const welt = holeSpielWelt();
const place = digPlace(welt, DEPOSITS);
const cell = (x: number, y: number): number => y * HANG.side + x;
const haus = (type: number, x: number, y: number) => ({ art: 'haus', type, feld: cell(x, y), ware: -1 }) as const;

/** Allein mit so viel Holz im Beutel. */
function alone(wood: number) {
  const site = freshDigSite(welt, 'kosten-probe', DEPOSITS);
  const work = new DigWork({ ...site, bag: { ...EMPTY_BAG, wares: wood > 0 ? [[WARE.wood, wood]] : [] }, gear: EMPTY_GEAR }, place);
  const runner = new Runner(new Works(new Hill(place), place));
  runner.purse = { count: (key) => work.goods(key), take: (key, n) => work.takeGoods(key, n) };
  return { work, runner, site: runner.works.hills[0]!.site };
}

describe('Baukosten im Gelände', () => {
  it('lassen sich von null aus alle bezahlen, nur mit Holz und Kalkstein von Hand', () => {
    const have = new Set<number>([WARE.wood, WARE.limestone]);
    const built = new Set<number>();
    for (let grew = true; grew;) {
      grew = false;
      for (const type of HOUSES) {
        if (!built.has(type) && priceOf(type).every(([ware]) => have.has(ware))) {
          built.add(type);
          grew = true;
        }
        if (!built.has(type)) continue;
        // Bei jedem Durchgang neu: Die Zutaten eines Rezepts können erst nach dem Haus dazukommen.
        for (const r of RECIPES) {
          if (r.building !== type || !r.inputs.every(([ware]) => have.has(ware))) continue;
          for (const [ware] of r.outputs) if (!have.has(ware)) { have.add(ware); grew = true; }
        }
      }
    }
    expect(HOUSES.filter((type) => !built.has(type)).map((type) => BUILDINGS[type]!.name)).toEqual([]);
  });

  it('der Einstieg passt je Haus in einen Beutel', () => {
    for (const type of [BUILDING.quarry, BUILDING['stack-yard'], BUILDING.stonemason, BUILDING.sawmill]) {
      expect(priceOf(type).reduce((n, [, each]) => n + each, 0), BUILDINGS[type]!.name).toBeLessThanOrEqual(20);
    }
    expect(goodsText(priceOf(BUILDING.quarry))).toBe(`20 ${WARES[WARE.wood]!.name}`);
  });

  it('zahlt allein aus dem Beutel, gibt beim Zurücknehmen alles zurück und zahlt bei „Vor“ wieder', () => {
    const { work, runner, site } = alone(20);
    expect(runner.build(0, haus(BUILDING.quarry, 46, 40))).toBe(true);
    expect([work.goods('wood'), site.stock[WARE.wood]]).toEqual([0, 0]);
    expect(runner.build(0, haus(BUILDING['stack-yard'], 50, 64))).toBe(false);
    expect(runner.message?.text).toBe('Es fehlen noch 10 Holz.');
    runner.undo();
    expect([site.buildings.size, site.stock[WARE.wood]]).toEqual([0, 20]);
    runner.redo();
    expect([site.buildings.size, site.stock[WARE.wood]]).toEqual([1, 0]);
    // Was schon verbaut ist, holt „Vor“ nicht umsonst zurück.
    runner.undo();
    site.stock[WARE.wood] = 5;
    runner.redo();
    expect([site.buildings.size, runner.message?.text]).toEqual([0, 'Es fehlen noch 15 Holz.']);
  });

  it('legt den Beutel im Baulager ab und bleibt ohne Beutel kostenlos', () => {
    const { work, runner, site } = alone(12);
    expect(runner.unload(0)).toBe(true);
    expect([work.goods('wood'), site.stock[WARE.wood]]).toEqual([0, 12]);
    expect(runner.unload(0)).toBe(false);
    runner.purse = null;
    expect(runner.build(0, haus(BUILDING.quarry, 46, 40))).toBe(true);
    expect(site.stock[WARE.wood]).toBe(12);
  });

  it('gibt für Aufträge aus dem Baulager, nie mehr als da ist', () => {
    const { runner, site } = alone(0);
    site.stock[WARE.wood] = 7;
    expect(runner.stored('wood')).toBe(7);
    expect(runner.withdraw('wood', 5)).toBe(5);
    expect(runner.withdraw('wood', 5)).toBe(2);
    expect([runner.stored('wood'), site.stock[WARE.wood], runner.changes > 0]).toEqual([0, 0, true]);
  });
});
