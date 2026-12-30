import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { loadFactory } from '@brett-und-blatt/fabrik';
import { changedEntries, createWorksite, loadWorksite, saveWorksite, changeMaterial, type Worksite } from '@brett-und-blatt/werkort';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DATENBANK, ladeStand, schreibeStand } from '../src/console/echazwerk/speicher';
import { alteStaende, regelnFuer, uebernimm } from '../src/console/echazwerk/uebernahme';
import { createPassBook } from '../src/lib/passes';
import { MINE_OWNER_PURGE_KEY, WORKSITE_DB, WORKSITE_KEY, WORKSITE_PURGE_KEY, WORKSITE_STORE, WorksiteStore, dropMineOwner, mineOwner, mineOwnerHere, cityKey, cityKeyHere, dropCityKey, MINE_PURGE_KEY, runWorksitePurge, worksiteId, type WorksiteCodec } from '../src/lib/worksiteStore';

const WORLD = { ground: 1, strata: 1 };
const codec: WorksiteCodec = { save: saveWorksite, load: (saved) => loadWorksite(saved, WORLD), changes: changedEntries };
const memory = (start: Record<string, string> = {}) => {
  const data = new Map(Object.entries(start));
  return { get: (k: string) => data.get(k) ?? null, set: (k: string, v: string) => void data.set(k, v), remove: (k: string) => void data.delete(k), keys: () => [...data.keys()] };
};
const dug = (worksite: Worksite, units: number): Worksite => ({ ...worksite, bag: changeMaterial(worksite.bag, 1, units) });
const earth = async (id: string): Promise<unknown> => {
  const r = await new WorksiteStore(id, codec).load();
  return r.ok ? r.worksite?.bag.materials : r.reason;
};

/** Roher Zugriff, wie ihn eine fremde App-Fassung hätte. */
async function raw(id: string, change?: [key: string, text: string]): Promise<Record<string, string>> {
  const db = await new Promise<IDBDatabase>((resolve) => {
    const r = indexedDB.open(WORKSITE_DB);
    r.onsuccess = () => resolve(r.result);
  });
  const tx = db.transaction(WORKSITE_STORE, 'readwrite');
  const store = tx.objectStore(WORKSITE_STORE);
  if (change) store.put(change[1], [id, change[0]]);
  const range = IDBKeyRange.bound([id], [id, []]);
  const keys = store.getAllKeys(range);
  const texts = store.getAll(range);
  await new Promise<void>((resolve) => (tx.oncomplete = () => resolve()));
  db.close();
  return Object.fromEntries(keys.result.map((k, n) => [(k as string[])[1]!, texts.result[n] as string]));
}

describe('Ablage des Werkorts', () => {
  afterEach(() => vi.restoreAllMocks());

  it('übersteht das Neuladen, auch bei schnell aufeinander folgenden Sicherungen', async () => {
    const store = new WorksiteStore('a', codec);
    expect(await store.load()).toEqual({ ok: true, worksite: null });
    const start = createWorksite('a');
    expect(await Promise.all([store.save(dug(start, 5)), store.save(dug(start, 9))])).toEqual(['saved', 'saved']);
    const r = await new WorksiteStore('a', codec).load();
    expect(r).toEqual({ ok: true, worksite: { ...dug(start, 9), revision: 2 } });
  });

  it('lässt ein zweites Fenster nichts überschreiben', async () => {
    const [one, two] = [new WorksiteStore('b', codec), new WorksiteStore('b', codec)];
    await one.load();
    await two.load();
    expect(await one.save(dug(createWorksite('b'), 5))).toBe('saved');
    expect(await two.save(dug(createWorksite('b'), 70))).toBe('foreign');
    expect(await two.save(dug(createWorksite('b'), 70))).toBe('foreign');
    expect(await earth('b')).toEqual([[1, 5]]);
    await two.load();
    expect(await two.save(dug(createWorksite('b'), 6))).toBe('saved');
    expect(await one.save(dug(createWorksite('b'), 7))).toBe('foreign');
  });

  it('schreibt nie über einen neueren oder kaputten Stand und nie ohne vorheriges Lesen', async () => {
    const store = new WorksiteStore('c', codec);
    expect(await store.save(createWorksite('c'))).toBe('foreign');
    await store.load();
    await store.save(createWorksite('c'));
    for (const [text, reason] of [['{"format":99}', 'newer'], ['{', 'broken']] as const) {
      const before = await raw('c', ['kopf', text]);
      const next = new WorksiteStore('c', codec);
      expect(await next.load()).toEqual({ ok: false, reason });
      expect(await next.save(createWorksite('c'))).toBe('foreign');
      expect(await raw('c')).toEqual(before);
    }
  });

  it('behält bei vollem Speicher den vorigen Satz ganz und speichert später weiter', async () => {
    const store = new WorksiteStore('d', codec);
    await store.load();
    await store.save(dug(createWorksite('d'), 5));
    const before = await raw('d');
    const put = IDBObjectStore.prototype.put;
    let calls = 0;
    const full = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      // Der erste Eintrag geht noch hinein, der zweite nicht mehr.
      if (++calls > 1) throw new DOMException('voll', 'QuotaExceededError');
      return put.apply(this, args);
    });
    expect(await store.save(dug(createWorksite('d'), 8))).toBe('full');
    expect(calls).toBe(2);
    full.mockRestore();
    expect(await raw('d')).toEqual(before);
    expect(await store.save(dug(createWorksite('d'), 8))).toBe('saved');
    expect(await earth('d')).toEqual([[1, 8]]);
  });

  it('gehört zum Pass und verschwindet mit ihm, der Werkort des anderen bleibt', async () => {
    const storage = memory({ 'brett-und-blatt:name': 'Mia' });
    const book = createPassBook(storage);
    const mia = book.touch({ name: 'Mia', avatar: '', hasCode: false })!;
    storage.set(WORKSITE_KEY, '{"id":"von-mia"}');
    const lena = book.createNew({ name: 'Mia', avatar: '', hasCode: false })!;
    expect(storage.get(WORKSITE_KEY)).toBeNull();
    storage.set(WORKSITE_KEY, '{"id":"von-lena"}');
    for (const id of ['von-mia', 'von-lena']) {
      const store = new WorksiteStore(id, codec);
      await store.load();
      await store.save(createWorksite(id));
    }
    book.remove(mia);
    await runWorksitePurge(storage);
    expect(storage.get(WORKSITE_PURGE_KEY)).toBe('[]');
    expect(await raw('von-mia')).toEqual({});
    expect(Object.keys(await raw('von-lena')).length).toBeGreaterThan(0);
    book.remove(lena);
    expect(storage.get(WORKSITE_PURGE_KEY)).toBe('["von-lena"]');
  });

  it('führt am gemeinsamen Berg eine eigene Kennung, die nach „Neu anfangen“ wechselt und mit dem Pass verschwindet', () => {
    const storage = memory({ 'brett-und-blatt:name': 'Mia' });
    vi.stubGlobal('window', { localStorage: { getItem: storage.get, setItem: storage.set } });
    const book = createPassBook(storage);
    const mia = book.touch({ name: 'Mia', avatar: '', hasCode: false })!;
    const id = worksiteId();
    expect(mineOwnerHere()).toBeNull();
    const first = mineOwner()!;
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect([mineOwner(), mineOwnerHere(), worksiteId()]).toEqual([first, first, id]);
    dropMineOwner();
    expect(mineOwnerHere()).toBeNull();
    const second = mineOwner()!;
    expect(second).not.toBe(first);
    expect(worksiteId()).toBe(id);
    book.createNew({ name: 'Mia', avatar: '', hasCode: false });
    expect(mineOwnerHere()).toBeNull();
    book.remove(mia);
    expect(storage.get(MINE_OWNER_PURGE_KEY)).toBe(JSON.stringify([second]));
    expect(storage.get(WORKSITE_PURGE_KEY)).toBe(JSON.stringify([id]));
  });

  it('führt in der öffentlichen Stadt einen eigenen Schlüssel, der „Neu anfangen“ übersteht und mit dem Pass verschwindet', () => {
    const storage = memory({ 'brett-und-blatt:name': 'Mia' });
    vi.stubGlobal('window', { localStorage: { getItem: storage.get, setItem: storage.set } });
    const book = createPassBook(storage);
    const mia = book.touch({ name: 'Mia', avatar: '', hasCode: false })!;
    expect(cityKeyHere()).toBeNull();
    const key = cityKey()!;
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    const berg = mineOwner();
    dropMineOwner();
    expect([cityKey(), mineOwnerHere()]).toEqual([key, null]);
    dropCityKey();
    const next = cityKey()!;
    expect(next).not.toBe(key);
    expect(berg).toBeTruthy();
    book.createNew({ name: 'Lena', avatar: '', hasCode: false });
    expect(cityKeyHere()).toBeNull();
    book.remove(mia);
    expect(storage.get(MINE_PURGE_KEY)).toBe(JSON.stringify([`stadt:${next}`]));
    vi.unstubAllGlobals();
  });

  it('vergibt die Kennung einmal', () => {
    const storage = memory();
    vi.stubGlobal('window', { localStorage: { getItem: storage.get, setItem: storage.set } });
    const id = worksiteId();
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(worksiteId()).toBe(id);
    vi.unstubAllGlobals();
  });
});

describe('Alte Echazwerk-Stände übernehmen', () => {
  const fixture = (n: number): Record<string, string> => {
    const { stand } = JSON.parse(readFileSync(new URL(`./fixtures/echazwerk-stufe${n}.json`, import.meta.url), 'utf8')) as { stand: Record<string, string> };
    return { ...stand, zeit: '1798000000000' };
  };

  it.each([1, 3, 4, 5, 6])('Stufe %i kommt als Kopie an, der alte Platz bleibt Zeichen für Zeichen gleich', async (n) => {
    await schreibeStand(DATENBANK.stufe, fixture(n));
    const before = await ladeStand(DATENBANK.stufe);
    const r = await uebernimm(createWorksite(`s${n}`), 'stufe', 7);
    if (!r.ok) throw new Error(r.reason);
    const store = new WorksiteStore(`s${n}`, codec);
    await store.load();
    expect(await store.save(r.worksite)).toBe('saved');
    expect(await ladeStand(DATENBANK.stufe)).toEqual(before);
    const loaded = await new WorksiteStore(`s${n}`, codec).load();
    const plant = loaded.ok ? loaded.worksite!.plants[0]! : null;
    expect(plant!.origin).toEqual({ adoptedAt: 7, level: before!.stufe });
    expect({ ...plant!.saved, stufe: plant!.origin!.level, zeit: String(plant!.computedUntil) }).toEqual(before);
    expect(loadFactory(regelnFuer('stufe', plant!.origin!.level!), plant!.saved)).toMatchObject({ ok: true, emptied: [] });
  });

  it('nennt nur benutzte Plätze und legt für die übrigen keine Datenbank an', async () => {
    expect((await alteStaende()).map((s) => [s.platz, s.stufe])).toEqual([['stufe', 6]]);
    expect(await uebernimm(createWorksite('leer'), 'platz3', 7)).toEqual({ ok: false, reason: 'leer' });
    expect((await indexedDB.databases()).map((d) => d.name).filter((name) => name?.includes('platz'))).toEqual([]);
  });
});
