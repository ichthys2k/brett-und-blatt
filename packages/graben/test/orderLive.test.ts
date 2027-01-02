import { MATERIALS, toCm, type FirmBand, type HeightField, type Strata } from '@brett-und-blatt/gelaende';
import { Journal, createWorksite, openPit } from '@brett-und-blatt/werkort';
import { LEAD } from '@brett-und-blatt/werkort/live';
import { describe, expect, it } from 'vitest';
import { DigCity, LiveDigWork, isDigCommand, type DigCommand, type WorkPlace } from '../src';

const [SOIL] = MATERIALS.map((m) => m.id) as [number];
const strata: Strata = { version: 1, bands: (): FirmBand[] => [{ material: SOIL, bottom: -5000 }] };
const base: HeightField = { cm: () => toCm(10), surface: () => null, revision: () => 0 };
const place: WorkPlace = { base, strata };
const site = () => {
  const region = { id: 'mitte', layer: 'group', owner: 'stadt', tx: 0, tz: 0, tw: 1, th: 1 } as const;
  return { ...createWorksite('stadt'), pits: [openPit(region, { width: 32, height: 32, cm: new Int16Array(1024).fill(toCm(10)) }, { ground: 1, strata: 1 })] };
};
const shape = (i: number): DigCommand => ({ k: 'order', shape: { kind: 'flat', a: { i, j: 4 }, b: { i: i + 1, j: 5 }, step: -2 } });
const [ANNA, BEN] = ['0000000a', '0000000b'];

const work = (rule: 'none' | 'all' | 'own', me = ANNA) => {
  const sent: DigCommand[] = [];
  const live = new LiveDigWork(site(), place, { ms: 0 }, me, (c) => sent.push(c));
  live.orderRule = rule;
  return { live, sent };
};

describe('Geländeaufträge in der gemeinsamen Stadt', () => {
  it('schickt nur die Form ab und legt den Auftrag erst aus der Reihe an', () => {
    const { live, sent } = work('all');
    expect(live.givePlan({ kind: 'flat', a: { i: 4, j: 4 }, b: { i: 6, j: 6 }, step: -2 })).toBe(true);
    expect(live.orders).toEqual([]);
    expect(isDigCommand(sent[0])).toBe(true);
    live.apply(ANNA, sent[0]!);
    expect(live.orders[0]).toMatchObject({ by: ANNA, done: false });
    // Außerhalb der erschlossenen Gebiete geht in der Stadt nichts auf.
    expect(live.givePlan({ kind: 'flat', a: { i: 100, j: 100 }, b: { i: 102, j: 102 }, step: -2 })).toBe(false);
  });

  it('lässt öffentlich nur die eigene Person ran und höchstens vier offene je Person zu', () => {
    const { live } = work('own');
    for (const i of [2, 6, 10, 14, 18]) live.apply(ANNA, shape(i));
    expect(live.orders).toHaveLength(4);
    const { id } = live.orders[0]!;
    live.apply(BEN, { k: 'orderCancel', id });
    live.apply(BEN, { k: 'orderChange', id, paused: true });
    expect(live.orders[0]).toMatchObject({ id, paused: false });
    live.apply(ANNA, { k: 'orderCancel', id });
    expect(live.orders).toHaveLength(3);
    live.forget(ANNA);
    expect(live.orders).toEqual([]);
  });

  it('lässt in der Klasse alle ran, löscht beim Verlassen nur die Kennung und nimmt in Gruppen nichts an', () => {
    const { live } = work('all');
    live.apply(ANNA, shape(2));
    live.apply(BEN, { k: 'orderChange', id: live.orders[0]!.id, prio: 2 });
    expect(live.orders[0]!.prio).toBe(2);
    live.forget(ANNA);
    expect(live.orders[0]!.by).toBe('');
    const group = work('none').live;
    group.apply(ANNA, shape(2));
    expect(group.orders).toEqual([]);
  });

  it('schreibt Anlegen ins Protokoll und bricht beim Zurücknehmen ab', () => {
    const journal = new Journal();
    const city = new DigCity(site(), place, { seq: 0, ms: 0, tick: 0 }, journal);
    city.work.orderRule = 'own';
    city.act(ANNA, shape(2));
    const key = `auftrag:${city.work.orders[0]!.id}`;
    expect(city.valueOf(key)).toBe('da');
    const { commands, stuck } = city.restore([[key, 'da', null]]);
    expect({ commands, stuck }).toEqual({ commands: [{ k: 'orderCancel', id: city.work.orders[0]!.id }], stuck: 0 });
    city.act(LEAD, commands[0]!);
    expect(city.work.orders).toEqual([]);
    expect(city.valueOf(key)).toBeNull();
  });

  it('lässt die Arbeiter der Stadt abtragen und aufschütten, auf jedem Gerät gleich und unter der Kennung am Auftrag', () => {
    const journal = new Journal();
    const city = new DigCity(site(), place, { seq: 0, ms: 0, tick: 0 }, journal);
    const device = work('all', BEN).live;
    city.work.orderRule = 'all';
    const dam: DigCommand = { k: 'order', shape: { kind: 'flat', a: { i: 10, j: 4 }, b: { i: 11, j: 5 }, step: 2 } };
    for (const c of [shape(4), dam]) {
      city.act(ANNA, c);
      device.apply(ANNA, c);
    }
    journal.take(0);
    let most = 0;
    for (let tick = 1; tick <= 6000; tick++) {
      city.tick(tick * 50);
      device.liveTick(tick * 50);
      most = Math.max(most, device.crew.length);
      expect(device.crew).toEqual(city.work.crew);
    }
    expect(city.work.orders.map((o) => o.done)).toEqual([true, true]);
    expect(city.work.cm(4, 4)).toBeLessThan(toCm(10));
    expect(device.snapshot()).toEqual(city.work.snapshot());
    const noted = journal.take(6000 * 50);
    expect(noted.length).toBeGreaterThan(0);
    expect([...new Set(noted.map((entry) => entry.who))]).toEqual([ANNA]);
    // Wo sie zupacken, ist zu sehen; ist alles fertig, steht niemand mehr draußen.
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(4);
    expect(device.crew).toEqual([]);
  });

  it('arbeitet in Gruppen und an angehaltenen Aufträgen nicht', () => {
    const { live } = work('all');
    live.apply(ANNA, shape(4));
    live.apply(ANNA, { k: 'orderChange', id: live.orders[0]!.id, paused: true });
    for (let tick = 1; tick <= 100; tick++) live.liveTick(tick * 50);
    expect(live.cm(4, 4)).toBe(toCm(10));
  });

  it('setzt an einen Auftrag nur so viele Arbeiter, wie er haben darf', () => {
    const dug = (workers?: number): number => {
      const { live } = work('all');
      live.apply(ANNA, shape(4));
      live.apply(ANNA, { k: 'order', shape: { kind: 'flat', a: { i: 10, j: 4 }, b: { i: 13, j: 7 }, step: 2 } });
      if (workers !== undefined) live.apply(ANNA, { k: 'orderChange', id: live.orders[0]!.id, workers });
      expect(live.orders[0]!.workers).toBe(workers);
      for (let tick = 1; tick <= 20; tick++) live.liveTick(tick * 50);
      return live.soil.reduce((n, h) => n + h[3], 0);
    };
    expect(dug(1)).toBeLessThan(dug());
  });
});

