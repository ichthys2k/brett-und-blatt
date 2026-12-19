import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadAllClassEntries, loadClasses, MAX_CLASSES } from '../src/lib/classes';
import { keepDamagedText, parseStored } from '../src/lib/damagedBackup';

/** Unlesbarer Speicher wird einmal gesichert, bevor er überschrieben wird (WEB-K-5); Klassenliste mit einheitlicher Grenze (WEB-K-8). */
describe('damagedBackup', () => {
  const data = new Map<string, string>();
  beforeEach(() => {
    data.clear();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('window', {
      localStorage: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) },
    });
  });

  it('hebt den Rohtext einmal auf und überschreibt die Sicherung nicht', () => {
    expect(() => parseStored('k', '{kaputt')).toThrow();
    expect(data.get('k:kaputt')).toBe('{kaputt');
    keepDamagedText('k', 'zweiter Versuch');
    expect(data.get('k:kaputt')).toBe('{kaputt');
    expect(parseStored('k', '{"a":1}')).toEqual({ a: 1 });
    expect(parseStored('k', null)).toBeNull();
  });

  it('die Klassenliste sichert unlesbaren Text und liefert leer', () => {
    data.set('brett-und-blatt:klassen', '[{');
    const key = [...data.keys()][0]!;
    expect(loadAllClassEntries()).toEqual([]);
    expect(data.get(`${key}:kaputt`)).toBe('[{');
  });

  it('zeigt so viele Klassen, wie gemerkt werden', () => {
    const list = Array.from({ length: 40 }, (_, i) => ({ code: `c${i}`, name: `Klasse ${i}`, at: i }));
    const key = 'brett-und-blatt:klassen';
    data.set(key, JSON.stringify(list));
    expect(MAX_CLASSES).toBe(50);
    expect(loadClasses()).toHaveLength(40);
  });
});
