import { describe, expect, it } from 'vitest';
import { BUILT_RESET_KEY, isBuiltKey, resetBuilt } from '../src/lib/builtReset';
import { OLD_WORKSITE_DBS, WORKSITE_DB } from '../src/lib/worksiteStore';

function storage(entries: Record<string, string>) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const built = ['brett-und-blatt:fabrik', 'brett-und-blatt:pass:p1:brett-und-blatt:fabrik', 'brett-und-blatt:bahn:solo', 'brett-und-blatt:fabrik:gruen:hang:abc', 'brett-und-blatt:weltbau:2:mutschelbach'];
const kept = [
  'brett-und-blatt:werkort',
  'brett-und-blatt:pass:p1:brett-und-blatt:werkort',
  'brett-und-blatt:stadtauftraege',
  'brett-und-blatt:weltbau:vorlagen',
  'brett-und-blatt:hof',
  'brett-und-blatt:welt:kloetzchenland',
  'brett-und-blatt:lernbuch',
];

describe('Gebautes neu beginnen', () => {
  it('trifft nur Gebautes', () => {
    expect(built.filter((k) => !isBuiltKey(k))).toEqual([]);
    expect(kept.filter(isBuiltKey)).toEqual([]);
  });

  it('löscht einmal; die alten Ablagen meldet jeder Start, die neue nie', () => {
    const store = storage(Object.fromEntries([...built, ...kept].map((k) => [k, 'x'])));
    const dropped: string[] = [];
    resetBuilt(store, (name) => dropped.push(name));
    expect([...store.map.keys()].sort()).toEqual([...kept, BUILT_RESET_KEY].sort());
    expect(dropped).toEqual(OLD_WORKSITE_DBS);
    store.setItem('brett-und-blatt:fabrik', 'neu');
    resetBuilt(store, (name) => dropped.push(name));
    expect(store.getItem('brett-und-blatt:fabrik')).toBe('neu');
    expect(dropped).not.toContain(WORKSITE_DB);
  });
});
