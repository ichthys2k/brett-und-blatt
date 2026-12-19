import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyCollection } from '@brett-und-blatt/engine';
import { loadCollection, saveCollection } from '../src/lib/library';
import { dismissStorageFull, storageFullNow } from '../src/lib/storageFull';

describe('Speicher voll (WEB-K-4)', () => {
  afterEach(() => {
    dismissStorageFull();
    vi.unstubAllGlobals();
  });
  it('melden, wenn die Bibliothek nicht gespeichert werden kann', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => null,
        setItem: () => {
          throw new DOMException('voll', 'QuotaExceededError');
        },
        removeItem: () => undefined,
      },
      setTimeout,
      clearTimeout,
    });
    expect(storageFullNow()).toBe(false);
    saveCollection(emptyCollection());
    expect(storageFullNow()).toBe(true);
    dismissStorageFull();
    expect(storageFullNow()).toBe(false);
  });
  it('der nicht gespeicherte Stand bleibt bis zum Neuladen sichtbar (#1935)', () => {
    let full = true;
    const data = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => {
          if (full) throw new DOMException('voll', 'QuotaExceededError');
          data.set(k, v);
        },
        removeItem: () => undefined,
      },
      setTimeout,
      clearTimeout,
    });
    const grave = { kind: 'note' as const, key: 'a', at: Date.now() };
    const col = { ...emptyCollection(), graves: [grave] };
    saveCollection(col);
    expect(loadCollection().graves).toHaveLength(1);
    full = false;
    saveCollection({ ...emptyCollection(), graves: [grave, { ...grave, key: 'b' }] });
    expect(loadCollection().graves).toHaveLength(2);
  });
});
