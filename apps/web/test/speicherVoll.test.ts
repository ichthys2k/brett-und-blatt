import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyCollection } from '@brett-und-blatt/engine';
import { saveCollection } from '../src/lib/library';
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
});
