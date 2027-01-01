/* Jeder Pass hat seine eigene Fabrik (#2577); die alte des Geräts bleibt liegen, bis ein Pass sie nimmt. */
import 'fake-indexeddb/auto';
import { changedEntries, createWorksite, loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';
import { describe, expect, it, vi } from 'vitest';
import { FactorySaver } from '../src/console/fabrikGelaende/persist';
import { findFactory, hasOldFactory, restartWarning } from '../src/console/fabrikGelaende/soloFactory';
import { FACTORY_KEY, OLD_FACTORY, removeBeside } from '../src/lib/factoryStore';
import { setGrowOwner } from '../src/lib/growStore';
import { createPassBook } from '../src/lib/passes';
import { WORKSITE_PURGE_KEY, WorksiteStore, hasWorksite, purgeWorksite, runWorksitePurge } from '../src/lib/worksiteStore';

const mia = { name: 'Mia', avatar: '', hasCode: false };
const ben = { name: 'Ben', avatar: '', hasCode: false };
const RAILS = 'brett-und-blatt:bahn:';
const PLANS = 'brett-und-blatt:bahnplan:';
const GROWN = 'brett-und-blatt:fabrik:gruen:fabrik-hang';

/** `saves`: Kennungen, unter denen schon ein Stand liegt. */
function device(saves: string[] = []) {
  const data = new Map<string, string>();
  const store = { get: (k: string) => data.get(k) ?? null, set: (k: string, v: string) => void data.set(k, v), remove: (k: string) => void data.delete(k), keys: () => [...data.keys()] };
  const book = createPassBook(store);
  const stored = new Set(saves);
  const ask = vi.fn(async (_name: string) => false);
  const open = () => findFactory(book, { getItem: store.get, setItem: store.set }, async (id) => stored.has(id), ask);
  return { data, store, book, stored, ask, open };
}

describe('Welche Fabrik ein Pass öffnet', () => {
  it('ohne Pass die alte des Geräts; der erste Pass nimmt sie mit, der nächste beginnt neu', async () => {
    for (const saves of [[], [OLD_FACTORY]]) {
      const { book, store, open, ask, stored } = device(saves);
      expect(await open()).toBe(OLD_FACTORY);
      stored.add(OLD_FACTORY);
      const first = book.touch(mia)!;
      expect(await open()).toBe(OLD_FACTORY);
      const second = book.createNew(mia)!;
      const own = await open();
      expect(own).not.toBe(OLD_FACTORY);
      expect(await open()).toBe(own);
      book.switchTo(first, ben);
      expect(await open()).toBe(OLD_FACTORY);
      book.switchTo(second, mia);
      expect(await open()).toBe(own);
      expect(ask).not.toHaveBeenCalled();
      expect(store.get(WORKSITE_PURGE_KEY)).toBeNull();
    }
  });

  it('gibt dem einzigen Pass die vorhandene Fabrik ohne Frage', async () => {
    const { book, open, ask } = device([OLD_FACTORY]);
    book.touch(mia);
    expect(await open()).toBe(OLD_FACTORY);
    expect(ask).not.toHaveBeenCalled();
  });

  it('fragt bei mehreren Pässen; ein Nein lässt sie liegen, ein Ja beendet das Fragen für alle', async () => {
    const { book, open, ask, stored } = device([OLD_FACTORY]);
    const first = book.touch(mia)!;
    const second = book.createNew(mia)!;
    book.touch(ben);
    const own = await open();
    expect(own).not.toBe(OLD_FACTORY);
    expect(ask).toHaveBeenLastCalledWith('Ben');
    // Noch nichts gebaut: Das Nein war vielleicht ein Versehen.
    expect(await open()).toBe(own);
    expect(ask).toHaveBeenCalledTimes(2);
    stored.add(own);
    expect(await open()).toBe(own);
    expect(ask).toHaveBeenCalledTimes(2);

    book.switchTo(first, ben);
    ask.mockResolvedValueOnce(true);
    expect(await open()).toBe(OLD_FACTORY);
    expect(ask).toHaveBeenLastCalledWith('Mia');
    book.switchTo(second, mia);
    stored.delete(own);
    expect(await open()).toBe(own);
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it('gibt sie nie einem Gast', async () => {
    const { book, open, ask, store } = device([OLD_FACTORY]);
    const first = book.touch(mia)!;
    book.createNew(mia, { guest: true });
    const guest = await open();
    expect(guest).not.toBe(OLD_FACTORY);
    expect(ask).not.toHaveBeenCalled();
    book.switchTo(first, ben);
    expect(JSON.parse(store.get(WORKSITE_PURGE_KEY)!)).toEqual([guest]);
    expect(await open()).toBe(OLD_FACTORY);
  });

  it('löscht mit einem Pass nur dessen eigene Fabrik; die alte wird wieder frei', async () => {
    const { book, open, store, ask, stored, data } = device([OLD_FACTORY]);
    const first = book.touch(mia)!;
    await open();
    data.set(`${RAILS}solo`, 'alt');
    const second = book.createNew(mia)!;
    const own = await open();
    stored.add(own);
    data.set(`${RAILS}${own}`, 'neu').set(`${GROWN}:${own}`, 'neu').set(GROWN, 'alt');
    book.touch(ben);
    book.remove(first);
    expect(store.get(WORKSITE_PURGE_KEY)).toBeNull();
    expect(data.get(`${RAILS}solo`)).toBe('alt');
    expect(await open()).toBe(own);
    book.remove(second);
    expect(JSON.parse(store.get(WORKSITE_PURGE_KEY)!)).toEqual([own]);
    expect([data.has(`${RAILS}${own}`), data.has(`${GROWN}:${own}`), data.get(GROWN), data.get(`${RAILS}solo`)]).toEqual([false, false, 'alt', 'alt']);
    expect(await open()).toBe(OLD_FACTORY);
    expect(ask).not.toHaveBeenCalled();
  });

  it('verlässt das Gerät nicht mit dem Pass und wird beim Aufteilen nicht mitkopiert', async () => {
    const { book, open, store } = device([OLD_FACTORY]);
    const first = book.touch(mia)!;
    await open();
    expect(Object.keys(book.exportPass(first)!.data)).not.toContain(FACTORY_KEY);
    const copy = book.copyBeside(mia, 'Ben', 'neu')!;
    expect(book.readStored(copy, FACTORY_KEY)).toBeNull();
    expect(store.get(FACTORY_KEY)).toContain(OLD_FACTORY);
  });

  it('vergibt nichts, wenn sich die Kennung nicht merken lässt', async () => {
    const { book } = device();
    book.touch(mia);
    await expect(findFactory(book, { getItem: () => null, setItem: () => undefined }, async () => true, async () => true)).rejects.toThrow();
  });
});

describe('Eingang ins Fabrikspiel', () => {
  const old = (d: ReturnType<typeof device>) => hasOldFactory(d.book, { getItem: d.store.get }, async (id) => d.stored.has(id));

  it('fragt nur, wenn eine bisherige Fabrik daliegt, und vergibt dabei nichts', async () => {
    const empty = device();
    expect(await old(empty)).toBe(false);
    const alt = device([OLD_FACTORY]);
    alt.book.touch(mia);
    expect(await old(alt)).toBe(true);
    expect(alt.store.get(FACTORY_KEY)).toBeNull();
    const own = device(['meine']);
    own.store.set(FACTORY_KEY, JSON.stringify({ id: 'meine' }));
    expect(await old(own)).toBe(true);
  });

  it('zählt die alte des Geräts nicht, wenn sie schon einem anderen Pass gehört', async () => {
    const d = device([OLD_FACTORY]);
    d.book.touch(mia);
    await d.open();
    d.book.createNew(ben);
    expect(await old(d)).toBe(false);
  });
});

describe('Neu anfangen', () => {
  const codec = { save: saveWorksite, load: (saved: Parameters<typeof loadWorksite>[0]) => loadWorksite(saved, DIG_VERSIONS), changes: changedEntries };

  it('löscht genau eine Fabrik, danach wird nichts mehr geschrieben', async () => {
    const welt = holeSpielWelt();
    const works = exampleWorks(digPlace(welt));
    const savers = await Promise.all([OLD_FACTORY, 'zweite', 'graben'].map(async (id) => {
      const store = new WorksiteStore(id, codec);
      await store.load();
      const saver = new FactorySaver(store, createWorksite(id), false, () => undefined);
      await saver.save(works, 1, 1000);
      return saver;
    }));
    expect(await savers[1]!.clear(async () => false)).toBe(false);
    await savers[1]!.save(works, 2, 2000);
    expect(await hasWorksite('zweite')).toBe(true);
    void savers[1]!.save(works, 3, 3000);
    expect(await savers[1]!.clear(() => purgeWorksite('zweite'))).toBe(true);
    await savers[1]!.save(works, 4, 4000);
    expect(await Promise.all([OLD_FACTORY, 'zweite', 'graben'].map(hasWorksite))).toEqual([true, false, true]);
    // Der nächste Start räumt nichts Weiteres weg.
    await runWorksitePurge({ get: () => null, set: () => undefined });
    expect(await hasWorksite(OLD_FACTORY)).toBe(true);
  });

  it('nimmt Gleise, Starthilfe und Merker nur dieser Fabrik mit', () => {
    const all = ['solo', 'zweite', 'gruppe'].flatMap((s) => [`${RAILS}${s}`, `${PLANS}${s}`, `brett-und-blatt:starthilfe-fabrik:${s}`]).concat(GROWN, `${GROWN}:zweite`);
    const after = (id: string) => {
      const left = new Set(all);
      removeBeside({ remove: (k) => void left.delete(k), keys: () => [...left] }, id);
      return all.filter((k) => !left.has(k));
    };
    expect(after('zweite')).toEqual([`${RAILS}zweite`, `${PLANS}zweite`, 'brett-und-blatt:starthilfe-fabrik:zweite', `${GROWN}:zweite`]);
    expect(after(OLD_FACTORY)).toEqual([`${RAILS}solo`, `${PLANS}solo`, 'brett-und-blatt:starthilfe-fabrik:solo', GROWN]);
  });

  it('merkt das Zuwachsen je Fabrik', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
    const ground = digPlace(holeSpielWelt());
    const run = (id?: string) => {
      setGrowOwner(id);
      const works = exampleWorks(ground);
      setGrowOwner();
      expect(works.hills[0]!.level(20 * works.hills[0]!.area.side + 20)).toBeNull();
      works.run(works.hills[0]!.site.tick + 200);
      return [...data.keys()];
    };
    expect(run('zweite').every((k) => k.endsWith(':zweite'))).toBe(true);
    expect(run()).toContain(GROWN);
    vi.unstubAllGlobals();
  });

  it('sagt vorher, was verloren geht', () => {
    expect(restartWarning(1234, 1, 2)).toMatch(/dann weg \(1\.234 Bauteile, 1 Linie, 2 eigene Bauplätze\).*Gleise.*nicht zurücknehmen.*anderer Pässe bleiben/);
    expect(restartWarning(0, 0, 0)).toMatch(/dann weg: Häuser/);
  });
});
