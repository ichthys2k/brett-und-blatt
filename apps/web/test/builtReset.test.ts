import { describe, expect, it } from 'vitest';
import { BUILT_RESET_KEY, isBuiltKey, resetBuilt } from '../src/lib/builtReset';
import { WORKSITE_DB } from '../src/lib/worksiteStore';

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

  it('löscht einmal und merkt es sich erst, wenn die Ablage weg ist', () => {
    const store = storage(Object.fromEntries([...built, ...kept].map((k) => [k, 'x'])));
    const dropped: string[] = [];
    let done: () => void = () => undefined;
    const drop = (name: string, after: () => void) => {
      dropped.push(name);
      done = after;
    };
    resetBuilt(store, drop);
    expect([...store.map.keys()].sort()).toEqual([...kept].sort());
    expect(dropped).toEqual([WORKSITE_DB]);
    // Noch nicht gemeldet: Beim nächsten Start wird es wieder versucht.
    resetBuilt(store, drop);
    expect(dropped).toHaveLength(2);
    done();
    expect(store.getItem(BUILT_RESET_KEY)).not.toBeNull();
    store.setItem('brett-und-blatt:fabrik', 'neu');
    resetBuilt(store, drop);
    expect(dropped).toHaveLength(2);
    expect(store.getItem('brett-und-blatt:fabrik')).toBe('neu');
  });
});
