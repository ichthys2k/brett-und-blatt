import 'fake-indexeddb/auto';
import { BUILDING, TERRAIN_PLANT } from '@brett-und-blatt/fabrik';
import type { DigWork } from '@brett-und-blatt/graben';
import { SLOPE, DEPOSITS, DIG_VERSIONS, digPlace, freshDigSite, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FactorySaver, openSession } from '../src/console/fabrikGelaende/persist';
import { HANG } from '@brett-und-blatt/fabrik-gelaende/hill';
import { DigSaver, type SaveState } from '../src/console/graben/digSaver';
import { deviceStore, openPart, type WorksitePart, type WorksitePort } from '../src/lib/worksiteHub';

const welt = holeSpielWelt();
const place = digPlace(welt);
let n = 0;
let id = '';

beforeEach(() => {
  vi.stubGlobal('navigator', {});
  id = `werkort-${n++}`;
});
afterEach(() => vi.unstubAllGlobals());

const port = (part: WorksitePart): Promise<WorksitePort> => openPart(part, id, () => deviceStore(id, DIG_VERSIONS));

async function openDig() {
  let work: DigWork | null = null;
  const states: SaveState[] = [];
  const saver = new DigSaver({ id, world: DIG_VERSIONS, place, fresh: () => freshDigSite(welt, id), open: () => port('dig') }, (w) => void (work = w), (s) => states.push(s));
  await saver.open();
  return { saver, states, work: work! as DigWork };
}

async function openFactory() {
  const store = await port('factory');
  const session = openSession(await store.load(), store.alone, place, Date.now());
  const troubles: unknown[] = [];
  const saver = new FactorySaver(store, session.worksite, session.stored, (t) => troubles.push(t));
  return { store, session, saver, troubles };
}

const start = DEPOSITS.start;
const dig = (work: DigWork, dz = 0) => {
  const feet = { x: start.x, z: start.z + dz };
  for (let k = 0; k < 40; k++) work.step(0.05, { dig: true, dump: null, aim: { x: feet.x, z: feet.z - 2 }, feet });
};
const house = { art: 'haus', type: BUILDING.store, feld: 76 * HANG.side + 46, ware: -1 } as const;
const houses = (works: { hills: readonly { site: { buildings: ReadonlyMap<number, unknown> } }[] }) => works.hills[0]!.site.buildings.size;
const stored = async () => {
  const read = await deviceStore(id, DIG_VERSIONS).load();
  if (!read.ok || !read.worksite) throw new Error('kein Stand');
  return read.worksite;
};

describe('Graben und Fabrik an einem Werkort', () => {
  it.each(['Graben zuerst', 'Fabrik zuerst'])('%s: beide Teile überstehen das Neuladen', async (order) => {
    const digFirst = order === 'Graben zuerst';
    const early = digFirst ? await openDig() : null;
    const factory = await openFactory();
    const digger = early ?? (await openDig());
    const before = houses(factory.session.works);
    expect(factory.session.works.build(0, house)).toBeNull();

    const digPart = () => {
      dig(digger.work);
      digger.saver.save();
    };
    if (digFirst) digPart();
    await factory.saver.save(factory.session.works, 1, Date.now());
    if (!digFirst) digPart();
    expect(digger.work.bag.materials.length).toBeGreaterThan(0);
    // Danach sichert die Fabrik noch einmal: Sie kennt das Graben nur von früher und darf nichts davon zurückdrehen.
    await factory.saver.save(factory.session.works, 1, Date.now());
    await digger.saver.leave();
    factory.store.release();

    const whole = await stored();
    expect(whole.id).toBe(id);
    expect(whole.bag).toEqual(digger.work.bag);
    expect(whole.pits.map((p) => p.region.id)).toEqual([...DEPOSITS.sites.map((s) => s.id), 'fabrik-hang', 'fabrik-tal']);
    expect(whole.plants.map((p) => p.id)).toEqual([TERRAIN_PLANT]);
    expect([...digger.states, ...factory.troubles].filter((s) => s !== 'ok' && s !== null)).toEqual([]);

    const again = await openDig();
    const plant = await openFactory();
    expect(again.work.bag).toEqual(digger.work.bag);
    expect(plant.session.stored).toBe(true);
    expect(houses(plant.session.works)).toBe(before + 1);
    await again.saver.leave();
    plant.store.release();
  });

  it('das Graben sieht die Gebiete der Fabrik nicht', async () => {
    const factory = await openFactory();
    await factory.saver.save(factory.session.works, 1, Date.now());
    const digger = await openDig();
    expect(digger.work.snapshot().pits.map((p) => p.region.id)).toEqual(DEPOSITS.sites.map((s) => s.id));
    await digger.saver.leave();
    factory.store.release();
  });

  it('Neu anfangen beim Graben lässt die Fabrik stehen', async () => {
    const digger = await openDig();
    const factory = await openFactory();
    dig(digger.work);
    digger.saver.save();
    await factory.saver.save(factory.session.works, 1, Date.now());
    digger.saver.restart();
    await digger.saver.leave();
    factory.store.release();
    const whole = await stored();
    expect(whole.bag.materials).toEqual([]);
    expect(whole.plants).toHaveLength(1);
  });

  it('ein beschädigter Stand bleibt liegen, beide Teile sichern nicht', async () => {
    const store = await port('dig');
    await store.load();
    await store.save(freshDigSite(welt, id, SLOPE));
    store.release();
    await new Promise((done) => setTimeout(done, 20));
    const future = deviceStore(id, { ...DIG_VERSIONS, ground: DIG_VERSIONS.ground - 1 });
    const digger = await openPart('dig', id, () => future);
    expect(await digger.load()).toMatchObject({ ok: false });
    expect(await digger.save(freshDigSite(welt, id))).toBe('foreign');
    digger.release();
    expect((await stored()).pits.map((p) => p.region.id)).toEqual(SLOPE.sites.map((s) => s.id));
  });
});
