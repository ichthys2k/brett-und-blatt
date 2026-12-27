import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORLD_MORE_KEY, WORLD_SECRET_KEY, loadWorldKeys, mergeWorldKeys, sanitizeWorldKeys, saveWorldKeys } from '../src/lib/worldKeys';

const a = 'a'.repeat(32);
const b = 'b'.repeat(32);
const c = 'c'.repeat(32);

describe('Schlüssel der Welt-Plätze', () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('ein Gerät ohne Schlüssel übernimmt den des Passes', () => {
    saveWorldKeys({ keys: [b] });
    expect(store.get(WORLD_SECRET_KEY)).toBe(b);
    expect(store.has(WORLD_MORE_KEY)).toBe(false);
  });

  it('zwei getrennt entstandene Schlüssel bleiben beide, überall mit demselben Hauptschlüssel', () => {
    for (const [own, other] of [[a, b], [b, a]] as const) {
      store = new Map([[WORLD_SECRET_KEY, own]]);
      saveWorldKeys({ keys: [other] });
      expect(store.get(WORLD_SECRET_KEY)).toBe(a);
      expect(loadWorldKeys().keys).toEqual([a, b]);
    }
  });

  it('nichts fällt weg, auch nicht durch einen leeren oder kaputten Stand', () => {
    saveWorldKeys({ keys: [c, b] });
    saveWorldKeys({ keys: [] });
    saveWorldKeys({ keys: ['kaputt', 7] });
    saveWorldKeys(null);
    expect(loadWorldKeys().keys).toEqual([b, c]);
    expect(mergeWorldKeys({ keys: [c] }, loadWorldKeys()).keys).toEqual([b, c]);
    expect(sanitizeWorldKeys({ keys: [a, a, 'x'] }).keys).toEqual([a]);
  });

  it('bei vollem Speicher geht kein Schlüssel verloren', () => {
    store.set(WORLD_SECRET_KEY, b);
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          if (k === WORLD_SECRET_KEY) throw new Error('voll');
          store.set(k, v);
        },
      },
    });
    expect(() => saveWorldKeys({ keys: [a] })).toThrow();
    expect(loadWorldKeys().keys).toEqual([a, b]);
  });
});
