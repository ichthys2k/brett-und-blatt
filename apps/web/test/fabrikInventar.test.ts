/* Inventar I4: welches Lager in Reichweite ist und was aus dem Verschieben im Fenster wird. */
import { BUILDING, WARE, WARES, changeStock } from '@brett-und-blatt/fabrik';
import { lagerOrt } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { NO_PURSE, lacking, type Purse } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { citySite } from '@brett-und-blatt/fabrik-gelaende/cityDevice';
import type { SiteCommand } from '@brett-und-blatt/fabrik-gelaende/shared/site';
import { firstCity } from '@brett-und-blatt/fabrik-gelaende/stadt';
import { exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';
import { CELL_M } from '@brett-und-blatt/gelaende';
import { DIG_ITEMS } from '@brett-und-blatt/graben';
import { bulkIntents, slotContainer } from '@brett-und-blatt/hud/light';
import { EMPTY_GEAR, loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { DEPOSITS, DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import {
  FULL_BAG, STORE_CONTAINER, YARD, YARD_ONLY, YARD_OUT, awayFrom, bagCounts, bagOf, lookOnly, partText, stepsFor, storeBefore, storeCounts, storeSlots, sumOf, wishOf,
} from '../src/console/fabrikGelaende/inventory';
import { Runner } from '../src/console/fabrikGelaende/runner';
import { GroupRunner, noMoves } from '../src/console/gruppen/groupRunner';

const works = () => exampleWorks(digPlace(holeSpielWelt(), DEPOSITS));

function bag(goods: Record<string, number>, size = 20): Purse {
  const have: Record<string, number> = { ...goods };
  return {
    count: (key) => have[key] ?? 0,
    take: (key, n) => { const t = Math.min(n, have[key] ?? 0); have[key] = (have[key] ?? 0) - t; return t; },
    give: (key, n) => { const g = Math.max(0, Math.min(n, size - sumOf(have))); have[key] = (have[key] ?? 0) + g; return g; },
  };
}

/** Der Stapelplatz am Talplatz, 2 × 2 Felder. */
function tal() {
  const w = works();
  const hill = w.hills[1]!;
  const store = [...hill.site.buildings.values()].find((b) => b.type.id === BUILDING['stack-yard'])!;
  const { corner, side } = hill.area;
  return { w, hill, store, left: corner.x + (store.at % side), top: corner.z + Math.floor(store.at / side) };
}

describe('Lager öffnen (Inventar I4)', () => {
  it('misst den Abstand ab dem Rand des Lagers und lässt nur bis 8 m umräumen', () => {
    const { w, store, left, top } = tal();
    const at = (m: number) => ({ x: left - m, z: top + 1 });
    expect(awayFrom(w, 1, store.id, { x: left + 1, z: top + 1 })).toBe(0);
    expect(awayFrom(w, 1, store.id, at(5))).toBe(5);
    expect(awayFrom(w, 1, 99_999, at(5))).toBeNull();
    const purse = bag({});
    expect(lookOnly(w, 1, store.id, purse, at(8), null)).toBeNull();
    expect(lookOnly(w, 1, store.id, purse, at(8.1), null)).toContain('8 Meter');
    expect(lookOnly(w, 1, store.id, purse, null, null)).toContain('8 Meter');
    expect(lookOnly(w, 1, store.id, null, at(1), null)).toContain('keinen Beutel');
    expect(lookOnly(w, 1, store.id, NO_PURSE, at(1), null)).toContain('geladen');
    expect(lookOnly(w, 1, store.id, purse, at(1), 'gesperrt')).toBe('gesperrt');
    expect(lookOnly(w, 1, store.id, { ...purse, mine: () => false }, at(1), null)).toContain('jemand anders');
  });

  it('nimmt mit „Benutzen“ das Lager, vor dem man steht, und das Baulager nur, wo Bauen etwas kostet', () => {
    const { w, hill, store, left, top } = tal();
    expect(storeBefore(w, { x: left - 1, z: top + 1 }, true)).toEqual({ area: 1, id: store.id });
    expect(storeBefore(w, { x: left - 1000, z: top }, true)).toBeNull();
    const { i, j } = lagerOrt(hill.area);
    hill.site.buildings.delete(store.id);
    expect(storeBefore(w, { x: i * CELL_M, z: j * CELL_M }, true)).toEqual({ area: 1, id: YARD });
    expect(storeBefore(w, { x: i * CELL_M, z: j * CELL_M }, false)).toBeNull();
  });

  it('hat für jede Ware einen Gegenstand und zeigt genau den Inhalt', () => {
    expect(DIG_ITEMS.map((d) => d.id).filter((id) => !WARES.some((w) => w.key === id))).toEqual([]);
    const { hill, store } = tal();
    store.input[WARE.wood] = 23;
    store.input[WARE.limestone] = 4;
    const counts = storeCounts(hill.site, store.id, null);
    const slots = storeSlots([], counts, 100);
    expect(slots.length).toBe(18);
    expect(slots.filter((s) => s?.item === 'wood').map((s) => s!.count)).toEqual([10, 10, 3]);
    expect(slots.reduce((n, s) => n + (s?.count ?? 0), 0)).toBe(27);
    // Kommt etwas dazu, bleibt liegen, was schon lag.
    const next = storeSlots(slots, { ...counts, grain: 5 }, 100);
    expect(slots.every((s, i) => s === null || JSON.stringify(next[i]) === JSON.stringify(s))).toBe(true);
    // Viele kleine Stapel: Solange etwas hineinpasst, ist ein Platz frei.
    const many = Object.fromEntries(WARES.slice(0, 18).map((w) => [w.key, 1]));
    expect(storeSlots([], many, 100)).toContain(null);
  });

  it('macht aus „Alles nehmen“ je Ware einen Zug, höchstens so viel, wie der Beutel fasst', () => {
    const chest = slotContainer(STORE_CONTAINER, storeSlots([], { wood: 35, brick: 12 }, 100));
    const purse = bag({ grain: 4 });
    const own = bagOf(bagCounts(purse));
    const wishes = bulkIntents('takeAll', own, chest, DIG_ITEMS).map((i) => wishOf(i, own, chest)!);
    const { steps, why } = stepsFor(wishes, 7, purse);
    expect(steps.length).toBeLessThanOrEqual(2);
    expect(steps.reduce((n, s) => n + s.n, 0)).toBe(16);
    expect(new Set(steps.map((s) => s.ware)).size).toBe(steps.length);
    expect(why === FULL_BAG || steps.length === 2).toBe(true);
    expect(stepsFor([{ out: true, item: 'wood', n: 1 }], 7, bag({ wood: 20 }))).toEqual({ steps: [], why: FULL_BAG });
  });

  it('übersetzt Verschieben nur, wenn es den Behälter wechselt', () => {
    const chest = slotContainer(STORE_CONTAINER, storeSlots([], { wood: 5 }, 100));
    const own = bagOf({ brick: 3 });
    const [b, s] = [{ container: own.id, index: 0 }, { container: chest.id, index: 0 }];
    expect(wishOf({ type: 'move', from: b, to: s, count: 2 }, own, chest)).toEqual({ out: false, item: 'brick', n: 2 });
    expect(wishOf({ type: 'quick', from: s }, own, chest)).toEqual({ out: true, item: 'wood', n: 5 });
    expect(wishOf({ type: 'move', from: s, to: { container: chest.id, index: 4 } }, own, chest)).toBeNull();
    expect(wishOf({ type: 'quick', from: { container: own.id, index: 9 } }, own, chest)).toBeNull();
  });

  it('lässt aus dem Baulager nichts heraus und nur Baumaterial hinein', () => {
    const purse = bag({ wood: 3, mutschel: 2 });
    expect(stepsFor([{ out: true, item: 'wood', n: 1 }], YARD, purse)).toEqual({ steps: [], why: YARD_OUT });
    expect(stepsFor([{ out: false, item: 'mutschel', n: 1 }], YARD, purse)).toEqual({ steps: [], why: YARD_ONLY });
    expect(stepsFor([{ out: false, item: 'wood', n: 2 }], YARD, purse).steps).toEqual([{ out: false, ware: WARE.wood, n: 2, asked: 2 }]);
  });

  it('sagt, wenn nur ein Teil passte', () => {
    const step = { out: true, ware: WARE.wood, n: 10, asked: 10 };
    expect(partText(step, 10)).toBeNull();
    expect(partText(step, 3)).toBe('Nur 3 von 10 Holz passten in deinen Beutel.');
    expect(partText({ ...step, out: false }, 1)).toBe('Nur 1 von 10 Holz passte ins Lager.');
  });

  it('bezahlt ein Haus mit dem, was man aus dem Lager geholt hat', () => {
    const { w, hill, store } = tal();
    const runner = new Runner(w);
    runner.purse = bag({});
    store.input.fill(0);
    store.input[WARE.wood] = 12;
    changeStock(hill.site, WARE.wood, -hill.site.stock[WARE.wood]!);
    const { steps } = stepsFor([{ out: true, item: 'wood', n: 12 }], store.id, runner.purse);
    for (const s of steps) expect(runner.fetch(1, { id: store.id, ware: s.ware, n: s.n })).toBe(true);
    expect([runner.purse.count('wood'), store.input[WARE.wood]]).toEqual([12, 0]);
    expect(lacking(hill.site, runner.purse, { houses: [[BUILDING['stack-yard'], 1]], belts: 0 })).toBeNull();
    const free = [...Array(hill.area.side ** 2).keys()].find((cell) => typeof hill.foresee(BUILDING['stack-yard'], cell, -1) !== 'string')!;
    expect(runner.build(1, { art: 'haus', type: BUILDING['stack-yard'], feld: free, ware: -1 })).toBe(true);
    expect(runner.purse.count('wood')).toBe(2);
  });

  it('räumt in der öffentlichen Stadt nur im eigenen Lager um und baut danach aus dem Beutel', () => {
    const empty = firstCity('stadt');
    const wood = { materials: [], wares: [[WARE.wood, 20]] as const };
    const loaded = loadWorksite(saveWorksite({ ...empty, hands: ['0000000a', '0000000b'].map((member) => ({ member, bag: wood, gear: EMPTY_GEAR })) }), DIG_VERSIONS);
    if (!loaded.ok) throw new Error(loaded.reason);
    const reel: SiteCommand[] = [];
    const site = citySite(loaded.worksite, '0000000a', { seq: 0, tick: 0, ms: empty.plants[0]!.computedUntil! }, (c) => void reel.push(c), true);
    const runner = new GroupRunner(site, noMoves(), site.purse());
    site.onFactory = (news) => runner.receive(news);
    const deliver = () => { for (const c of reel.splice(0)) site.act('0000000a', c); };
    const hill = runner.works.hills[0]!;
    const { side } = hill.area;
    const yard = (at: number) => ({ k: 'house', area: 0, type: BUILDING['stack-yard'], at, ware: -1 }) as const;
    const spots = [...Array(side ** 2).keys()].filter((c) => typeof hill.foresee(BUILDING['stack-yard'], c, -1) !== 'string');
    const spot = (n: number) => spots.find((c) => Math.floor(c / side) >= n * 20 && c % side > 10)!;
    const stores = () => [...hill.site.buildings.values()].filter((b) => b.type.kind === 'store');

    site.act('0000000b', { k: 'factory', move: yard(spot(0)) });
    const foreign = stores()[0]!;
    runner.build(0, { art: 'haus', type: BUILDING['stack-yard'], feld: spot(1), ware: -1 });
    deliver();
    const own = stores().find((b) => b.id !== foreign.id)!;
    const feet = { x: hill.area.corner.x + (own.at % side), z: hill.area.corner.z + Math.floor(own.at / side) };
    expect(runner.purse!.count('wood')).toBe(10);
    expect(lookOnly(runner.works, 0, own.id, runner.purse, feet, null)).toBeNull();
    expect(lookOnly(runner.works, 0, foreign.id, runner.purse, feet, null)).toContain('jemand anders');

    const move = (out: boolean) => {
      const { steps } = stepsFor([{ out, item: 'wood', n: 10 }], own.id, runner.purse!);
      for (const s of steps) (out ? runner.fetch(0, { id: own.id, ware: s.ware, n: s.n }) : runner.stow(0, { id: own.id, ware: s.ware, n: s.n }));
      deliver();
    };
    move(false);
    expect([runner.purse!.count('wood'), own.input[WARE.wood]]).toEqual([0, 10]);
    move(true);
    expect([runner.purse!.count('wood'), own.input[WARE.wood]]).toEqual([10, 0]);
    runner.stow(0, { id: foreign.id, ware: WARE.wood, n: 1 });
    deliver();
    expect(runner.message?.text).toContain('jemand anders');
    runner.build(0, { art: 'haus', type: BUILDING['stack-yard'], feld: spot(2), ware: -1 });
    deliver();
    expect([stores().length, runner.purse!.count('wood')]).toEqual([3, 0]);
  });
});
