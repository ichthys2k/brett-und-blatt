import { INVENTORY_KEY, loadInventoryBook, setInventoryWritable } from '@brett-und-blatt/hud/store';
import { inventoryBalance } from '@brett-und-blatt/hud/light';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { collectDrops, KREISLAUF_STORAGE_KEY, parseKreislauf } from '../src/kreislauf';
import { DEFAULT_LEISTE, LEISTE_ITEMS, assignLeiste, clearLeiste, swapLeiste, loadKreislaufWithInventory, onBeutelChange, parseLeiste, saveKreislaufWithInventory } from '../src/inventar';

/** Kleines Fenster mit Speicher und Ereignissen, damit der Browser-Speicher in Node läuft. */
function fakeWindow() {
  const data = new Map<string, string>();
  const listeners = new Map<string, Set<() => void>>();
  return {
    data,
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    },
    addEventListener: (type: string, fn: () => void) => void (listeners.get(type) ?? listeners.set(type, new Set()).get(type)!).add(fn),
    removeEventListener: (type: string, fn: () => void) => void listeners.get(type)?.delete(fn),
    dispatchEvent: (event: { type: string }) => {
      for (const fn of listeners.get(event.type) ?? []) fn();
      return true;
    },
  };
}

const g = globalThis as unknown as { window?: ReturnType<typeof fakeWindow> };
let win: ReturnType<typeof fakeWindow>;

beforeEach(() => {
  win = fakeWindow();
  g.window = win;
  setInventoryWritable(() => true);
});
afterEach(() => {
  delete g.window;
});

describe('Beutel im Pass-Block „inventar“ (#1803)', () => {
  it('übernimmt einen alten Beutel (v: 1) einmal und behält die Zielzähler', () => {
    win.data.set(KREISLAUF_STORAGE_KEY, JSON.stringify({ v: 1, beutel: { holz: 4, fachwerk: 2 }, gesammelt: { holz: 9 }, gebastelt: {}, gesetzt: {} }));
    const s = loadKreislaufWithInventory();
    expect(s.beutel).toEqual({ holz: 4, fachwerk: 2 });
    expect(s.gesammelt).toEqual({ holz: 9 });
    expect(parseKreislauf(win.data.get(KREISLAUF_STORAGE_KEY)).beutel).toEqual({});
    expect(parseKreislauf(win.data.get(KREISLAUF_STORAGE_KEY)).gesammelt).toEqual({ holz: 9 });
    expect(win.data.has(INVENTORY_KEY)).toBe(true);
    // Zweites Laden übernimmt nichts doppelt.
    expect(loadKreislaufWithInventory().beutel).toEqual({ holz: 4, fachwerk: 2 });
  });

  it('schreibt Änderungen als Unterschied ins Inventarbuch und meldet sie', () => {
    const s0 = loadKreislaufWithInventory();
    let heard: unknown = null;
    const stop = onBeutelChange((b) => (heard = b));
    const s1 = collectDrops(s0, [{ item: 'holz', count: 3 }]);
    saveKreislaufWithInventory(s0, s1);
    stop();
    expect(heard).toEqual({ holz: 3 });
    expect(inventoryBalance(loadInventoryBook(), 'kloetzchenland', ['holz'])).toEqual({ holz: 3 });
    expect(loadKreislaufWithInventory().gesammelt).toEqual({ holz: 3 });
  });

  it('ein Gast zeichnet nichts auf und übernimmt keinen alten Beutel', () => {
    setInventoryWritable(() => false);
    win.data.set(KREISLAUF_STORAGE_KEY, JSON.stringify({ v: 1, beutel: { holz: 2 }, gesammelt: {}, gebastelt: {}, gesetzt: {} }));
    const s0 = loadKreislaufWithInventory();
    expect(s0.beutel).toEqual({ holz: 2 });
    saveKreislaufWithInventory(s0, collectDrops(s0, [{ item: 'holz', count: 1 }]));
    expect(win.data.has(INVENTORY_KEY)).toBe(false);
    expect(parseKreislauf(win.data.get(KREISLAUF_STORAGE_KEY)).beutel).toEqual({ holz: 2 });
  });
});

describe('Schnellleiste (#1804 H1)', () => {
  it('Grundbelegung hat neun verschiedene setzbare Gegenstände', () => {
    expect(DEFAULT_LEISTE).toHaveLength(9);
    expect(new Set(DEFAULT_LEISTE).size).toBe(9);
    for (const item of DEFAULT_LEISTE) expect(LEISTE_ITEMS).toContain(item);
  });

  it('parseLeiste nimmt nur vollständige, gültige Belegungen ohne Doppelte', () => {
    const own = assignLeiste(DEFAULT_LEISTE, 0, DEFAULT_LEISTE[4]!);
    expect(parseLeiste(JSON.stringify(own))).toEqual(own);
    expect(parseLeiste(null)).toEqual([...DEFAULT_LEISTE]);
    expect(parseLeiste('kaputt')).toEqual([...DEFAULT_LEISTE]);
    expect(parseLeiste(JSON.stringify(DEFAULT_LEISTE.slice(1)))).toEqual([...DEFAULT_LEISTE]);
    expect(parseLeiste(JSON.stringify([...DEFAULT_LEISTE.slice(1), DEFAULT_LEISTE[1]]))).toEqual([...DEFAULT_LEISTE]);
    expect(parseLeiste(JSON.stringify([...DEFAULT_LEISTE.slice(1), 'drache']))).toEqual([...DEFAULT_LEISTE]);
  });

  it('swapLeiste und clearLeiste: tauschen, leeren, leere Plätze bleiben gespeichert', () => {
    const cleared = clearLeiste(DEFAULT_LEISTE, 1);
    expect(cleared[1]).toBeNull();
    expect(cleared).toHaveLength(DEFAULT_LEISTE.length);
    expect(parseLeiste(JSON.stringify(clearLeiste(cleared, 2)))).toEqual(clearLeiste(cleared, 2));
    const moved = swapLeiste(cleared, 0, 1);
    expect(moved[0]).toBeNull();
    expect(moved[1]).toBe(DEFAULT_LEISTE[0]);
    expect(swapLeiste(DEFAULT_LEISTE, 0, 9)).toEqual([...DEFAULT_LEISTE]);
  });

  it('assignLeiste tauscht statt zu verdoppeln und ignoriert ungültige Plätze', () => {
    const a = DEFAULT_LEISTE[0]!;
    const b = DEFAULT_LEISTE[3]!;
    const swapped = assignLeiste(DEFAULT_LEISTE, 0, b);
    expect(swapped[0]).toBe(b);
    expect(swapped[3]).toBe(a);
    expect(new Set(swapped).size).toBe(9);
    const extra = LEISTE_ITEMS.find((i) => !DEFAULT_LEISTE.includes(i));
    if (extra) {
      const replaced = assignLeiste(DEFAULT_LEISTE, 2, extra);
      expect(replaced[2]).toBe(extra);
      expect(replaced).not.toContain(DEFAULT_LEISTE[2]);
    }
    expect(assignLeiste(DEFAULT_LEISTE, 9, b)).toEqual([...DEFAULT_LEISTE]);
  });
});
