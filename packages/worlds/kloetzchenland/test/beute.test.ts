import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadWorldInventory, saveWorldInventory, setInventoryWritable } from '@brett-und-blatt/hud/store';
import { BEUTE_KEY, BEUTE_MAX, BeuteZettel, EigeneBeute, beuteEnabled, parseBeute } from '../src/beute';
import { fundTonleiter } from '../src/ui/beuteBridge';
import { groundModel } from '../src/bodenmodelle';
import { ITEM_KEYS, collectDrops, countOf, createKreislaufState, type Drop, type ItemKey } from '../src/kreislauf';
import { WORLD_ID, loadKreislaufWithInventory, saveKreislaufWithInventory } from '../src/inventar';
import { KLOETZCHEN_STORAGE_KEY } from '../src/storage';

const data = new Map<string, string>();
let full = false;
const localStorage = {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (full) throw new Error('voll');
    data.set(k, v);
  },
  removeItem: (k: string) => void data.delete(k),
};

/** Ein Fenster mit eigenem Zustand auf dem gemeinsamen Speicher. */
function open(visit: string) {
  let state = loadKreislaufWithInventory();
  const book = (drops: Drop[]) => {
    const next = collectDrops({ ...state, beutel: loadWorldInventory(WORLD_ID, ITEM_KEYS) }, drops);
    saveKreislaufWithInventory({ ...state, beutel: loadWorldInventory(WORLD_ID, ITEM_KEYS) }, next);
    state = next;
  };
  const zettel = new BeuteZettel();
  const rest = zettel.take(null, book);
  return { own: new EigeneBeute(visit, zettel, book), rest, count: (k: ItemKey) => countOf(state.beutel, k) };
}
const stored = (k: ItemKey) => loadWorldInventory(WORLD_ID, ITEM_KEYS)[k] ?? 0;
const at = [0.5, 1, 0.5] as const;

beforeEach(() => {
  data.clear();
  full = false;
  setInventoryWritable(() => true);
  (globalThis as Record<string, unknown>).window = Object.assign(new EventTarget(), { localStorage });
});
afterEach(() => {
  delete (globalThis as Record<string, unknown>).window;
});

describe('Beute allein', () => {
  it('liegt erst am Boden und kommt beim Aufheben genau einmal in den Beutel', () => {
    const a = open('a');
    const id = a.own.spawn([{ item: 'holz', count: 1 }], at, 1000).appear![0]!.id;
    expect(stored('holz')).toBe(0);
    expect(a.own.pickup(id, 'op-1', 1100).message.result).toMatchObject({ ok: false, why: 'locked' });
    expect(a.own.pickup(id, 'op-2', 1600).drops).toEqual([{ item: 'holz', count: 1 }]);
    expect(a.own.pickup(id, 'op-2', 1700).drops).toEqual([]);
    expect(a.own.pickup(id, 'op-3', 1700).drops).toEqual([]);
    expect(stored('holz')).toBe(1);
    expect(data.has(BEUTE_KEY)).toBe(false);
  });

  it('verfällt nie, auch nicht nach Tagen', () => {
    const a = open('a');
    const id = a.own.spawn([{ item: 'erz', count: 2 }], at, 0).appear![0]!.id;
    expect(a.own.pickup(id, 'op-1', 1e10).drops).toEqual([{ item: 'erz', count: 2 }]);
  });

  it('beim Verlassen kommt der Rest in den Beutel, doppeltes Verlassen bucht nichts', () => {
    const a = open('a');
    a.own.spawn([{ item: 'laub', count: 1 }, { item: 'zweig', count: 1 }], at, 0);
    a.own.spawn([{ item: 'laub', count: 1 }], at, 10);
    expect(a.own.collectAll(20).message.gone).toHaveLength(2);
    expect(a.own.collectAll(30).drops).toEqual([]);
    expect([stored('laub'), stored('zweig')]).toEqual([2, 1]);
  });

  it('nach einem Absturz ohne Verlassen kommt alles beim nächsten Betreten in den Beutel, einmal', () => {
    open('a').own.spawn([{ item: 'stein', count: 3 }], at, 0);
    expect(stored('stein')).toBe(0);
    expect(open('b').rest).toEqual([{ item: 'stein', count: 3 }]);
    expect(open('c').rest).toEqual([]);
    expect(stored('stein')).toBe(3);
  });

  it('zwei Fenster: was das zweite mitnimmt, hebt das erste nicht noch einmal auf', () => {
    const a = open('a');
    const id = a.own.spawn([{ item: 'holz', count: 2 }], at, 0).appear![0]!.id;
    open('b');
    // Neues verschmilzt mit dem schon geholten Stapel: gebucht wird nur das Neue.
    a.own.spawn([{ item: 'holz', count: 1 }], at, 100);
    expect(a.own.pickup(id, 'op-1', 1000).drops).toEqual([{ item: 'holz', count: 1 }]);
    a.own.spawn([{ item: 'erde', count: 1 }], at, 1100);
    open('c');
    expect(a.own.sync(1200).gone).toHaveLength(1);
    a.own.collectAll(1300);
    expect([stored('holz'), stored('erde')]).toEqual([3, 1]);
  });

  it('über der Höchstzahl wandern die ältesten in den Beutel', () => {
    const a = open('a');
    for (let i = 0; i < BEUTE_MAX + 5; i += 1) a.own.spawn([{ item: 'sand', count: 1 }], [i * 3, 1, 0], i);
    expect(stored('sand')).toBe(5);
    a.own.collectAll(1e4);
    expect(stored('sand')).toBe(BEUTE_MAX + 5);
  });

  it('Gast und voller Speicher: kein Eintrag, aber nichts verloren', () => {
    setInventoryWritable(() => false);
    const got: Drop[] = [];
    const g = new EigeneBeute('g', new BeuteZettel(), (d) => got.push(...d));
    g.spawn([{ item: 'holz', count: 1 }], at, 0);
    expect(data.size).toBe(0);
    setInventoryWritable(() => true);
    full = true;
    g.spawn([{ item: 'holz', count: 1 }], at, 0);
    g.collectAll(10);
    expect(got.reduce((n, d) => n + d.count, 0)).toBe(2);
  });

  it('alte Stände bleiben zeichengleich, der Bestand im Beutel unverändert', () => {
    const world = '{"v":1,"rev":7,"seed":"alt","allowGuestsBuild":true,"deltas":[[0,0,0,5,3]]}';
    data.set(KLOETZCHEN_STORAGE_KEY, world);
    saveWorldInventory(WORLD_ID, {}, { planken: 9, 'axt-stein': 1 });
    const a = open('a');
    a.own.spawn([{ item: 'holz', count: 1 }], at, 0);
    a.own.collectAll(10);
    expect(data.get(KLOETZCHEN_STORAGE_KEY)).toBe(world);
    expect([stored('planken'), stored('axt-stein'), stored('holz')]).toEqual([9, 1, 1]);
  });

  it('kaputter Zettel schreibt nichts gut', () => {
    expect(parseBeute('{')).toEqual({});
    expect(parseBeute('{"a":["gold",5],"b":["holz",-1],"c":["holz",1.5],"d":["holz",2],"e":7}')).toEqual({ d: { item: 'holz', count: 2 } });
  });

  it('Schalter: an, außer mit `?beute=0` oder gespeichert 0', () => {
    const loc = (hash: string) => ({ search: '', hash });
    expect([beuteEnabled(loc('')), beuteEnabled(loc('#/welt/x?beute=0')), beuteEnabled(loc(''), '0'), beuteEnabled(loc('#/w?beute=1'), '0')]).toEqual([true, false, false, true]);
  });
});

describe('Modelle am Boden', () => {
  it('jede Art hat ein kleines Modell um den Ursprung; Blöcke tragen Kacheln', () => {
    for (const key of ITEM_KEYS) {
      const model = groundModel(key);
      expect(model.length, key).toBeGreaterThan(0);
      expect(model.length, key).toBeLessThanOrEqual(8);
      for (const p of model) {
        for (let i = 0; i < 3; i += 1) {
          expect(Math.abs(p.pos[i]!) + p.size[i]! / 2, key).toBeLessThanOrEqual(0.32);
          expect(p.size[i], key).toBeGreaterThan(0);
        }
      }
    }
    expect(groundModel('holz')[0]!.side).toBeDefined();
    expect(groundModel('gras')[0]!.side).not.toEqual(groundModel('gras')[0]!.top);
    expect(groundModel('treppe-planken')).toHaveLength(2);
    expect(groundModel('unbekannt')).toHaveLength(1);
    expect(createKreislaufState().beutel).toEqual({});
  });
});

describe('Tonleiter beim Aufsammeln', () => {
  it('steigt bei Funden in rascher Folge und beginnt nach einer Pause unten', () => {
    const hoehe = fundTonleiter();
    expect(hoehe(0)).toBe(1);
    expect(hoehe(200)).toBeCloseTo(2 ** (1 / 12));
    expect(hoehe(400)).toBeCloseTo(2 ** (2 / 12));
    expect(hoehe(5000)).toBe(1);
    for (let i = 1; i < 30; i += 1) hoehe(5000 + i * 100);
    expect(hoehe(8000)).toBeCloseTo(2 ** (9 / 12));
  });
});
