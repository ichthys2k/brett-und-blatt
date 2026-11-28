import { beforeEach, describe, expect, it } from 'vitest';
import { CLASSES_KEY, addClassMaibaumSign, classMaibaumTrees, pendingMaibaumSigns, setClassMaibaum, settleMaibaumSign } from '../src/lib/classFlags';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  };
}

describe('Klassen-Maibaum auf dem Gerät (#987)', () => {
  beforeEach(() => {
    const storage = memoryStorage();
    (globalThis as { window?: unknown }).window = { localStorage: storage, addEventListener: () => {}, removeEventListener: () => {} };
    storage.setItem(CLASSES_KEY, JSON.stringify([{ code: 'KLASSE-A' }, { code: 'KLASSE-B' }, { code: 'ALT', removed: true }]));
  });

  it('merkt Schilder für alle Klassen des Passes, aber nicht für entfernte', () => {
    addClassMaibaumSign(0);
    addClassMaibaumSign(4);
    addClassMaibaumSign(4);
    expect(pendingMaibaumSigns()).toEqual({ 'KLASSE-A': 0b010001, 'KLASSE-B': 0b010001 });
  });

  it('ungültige Zunft-Nummern werden ignoriert', () => {
    for (const bad of [-1, 6, 2.5, Number.NaN]) addClassMaibaumSign(bad);
    expect(pendingMaibaumSigns()).toEqual({});
  });

  it('ein gesendetes Schild verschwindet aus der Warteschlange', () => {
    addClassMaibaumSign(1);
    addClassMaibaumSign(2);
    settleMaibaumSign('KLASSE-A', 1);
    expect(pendingMaibaumSigns()).toEqual({ 'KLASSE-A': 0b000100, 'KLASSE-B': 0b000110 });
    settleMaibaumSign('KLASSE-A', 2);
    expect(pendingMaibaumSigns()).toEqual({ 'KLASSE-B': 0b000110 });
  });

  it('zeigt den Baum der Klassen, wie der Server ihn meldet', () => {
    setClassMaibaum('KLASSE-A', { year: 2027, mask: 0b000111, hangers: [{ guild: 1, name: 'Anna', avatar: '🦊' }] });
    setClassMaibaum('ALT', { year: 2027, mask: 0b000001 });
    expect(classMaibaumTrees()).toEqual([{ code: 'KLASSE-A', year: 2027, mask: 0b000111, hangers: [{ guild: 1, name: 'Anna', avatar: '🦊' }] }]);
    setClassMaibaum('KLASSE-A', null);
    expect(classMaibaumTrees()).toEqual([]);
  });
});
