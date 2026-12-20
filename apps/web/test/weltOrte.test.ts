import { beforeEach, describe, expect, it } from 'vitest';
import { loadWorldInventory, setInventoryWritable } from '@brett-und-blatt/hud/store';
import { TRUHE_KEY, brezelNehmen, loadTruheGeholt, saveTruheGeholt, truheZustand, weltOrtAuskunft } from '../src/lib/weltOrte';

function memory(): Storage {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as Storage;
}

describe('Rätsel-Truhe und Mutschelstand in Klötzchenland', () => {
  beforeEach(() => {
    const store = memory();
    Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true });
    Object.defineProperty(globalThis, 'window', { value: Object.assign(new EventTarget(), { localStorage: store }), configurable: true });
    setInventoryWritable(() => true);
  });

  it('leitet den Zustand der Truhe aus Kette und Merker ab', () => {
    expect(truheZustand(false, false)).toBe('zu');
    expect(truheZustand(false, true)).toBe('zu');
    expect(truheZustand(true, false)).toBe('offen');
    expect(truheZustand(true, true)).toBe('leer');
  });

  it('gibt Auskunft mit passenden Knöpfen und kennt keine anderen Orte', () => {
    expect(weltOrtAuskunft('truhe', 'zu')!.actions.map((a) => a.id)).toEqual(['raetsel']);
    expect(weltOrtAuskunft('truhe', 'offen')!.actions.map((a) => a.id)).toEqual(['nehmen', 'raetsel']);
    expect(weltOrtAuskunft('truhe', 'leer')!.actions.map((a) => a.id)).toEqual(['raetsel']);
    expect(weltOrtAuskunft('brezelstand', 'zu')!.actions.map((a) => a.id)).toEqual(['kasse']);
    expect(weltOrtAuskunft('rathaus', 'zu')).toBeNull();
  });

  it('merkt sich die genommene Mutschel und legt sie ins Inventar', () => {
    expect(loadTruheGeholt()).toBe(false);
    expect(brezelNehmen()).toBe('genommen');
    expect(loadTruheGeholt()).toBe(true);
    expect(loadWorldInventory('kloetzchenland', ['brezel']).brezel).toBe(1);
    saveTruheGeholt();
    expect(globalThis.localStorage.getItem(TRUHE_KEY)).toBe('1');
  });

  it('gibt einem Gast nichts mit', () => {
    setInventoryWritable(() => false);
    expect(brezelNehmen()).toBe('gast');
    expect(loadTruheGeholt()).toBe(false);
  });
});
