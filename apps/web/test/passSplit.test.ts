import { describe, expect, it } from 'vitest';
import { createPassBook, type Store } from '../src/lib/passes';

/* Verschmolzene Pässe trennen: eigene Kennung für die zweite Person, nichts geht verloren. */

function memory(): Store & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k), keys: () => [...data.keys()] };
}

const FUSED = '"' + 'f'.repeat(32) + '"';
const NEW = 'n'.repeat(32);
const ANNA = { name: 'Anna', avatar: '🦊', hasCode: true };

/** Der nachgestellte Fall: Ein alter Tab hat Annas Kennung und Rettungscode in Bens Pass geschrieben; Ben heißt dort wieder Ben. */
function fused() {
  const store = memory();
  store.set('brett-und-blatt:profil', '{"name":"Anna","avatar":"🦊"}');
  store.set('brett-und-blatt:geraet', FUSED);
  store.set('brett-und-blatt:farbensortierer:sicherung', '{"code":"A"}');
  store.set('brett-und-blatt:partiebuch', 'annas');
  const book = createPassBook(store);
  const anna = book.touch(ANNA)!;
  const ben = book.createNew(ANNA)!;
  store.set('brett-und-blatt:profil', '{"name":"Ben","avatar":"🐸"}');
  store.set('brett-und-blatt:geraet', FUSED);
  store.set('brett-und-blatt:farbensortierer:sicherung', '{"code":"A"}');
  store.set('brett-und-blatt:partiebuch', 'bens');
  book.touch({ name: 'Ben', avatar: '🐸', hasCode: true });
  return { store, book, anna, ben };
}
const values = (store: { data: Map<string, string> }) => [...store.data.values()];

describe('Zwei Einträge mit derselben Kennung', () => {
  it('werden erkannt', () => {
    const { book, anna, ben } = fused();
    expect(book.sharingIdentity().map((e) => e.id)).toEqual([anna, ben]);
  });

  it('die aktive zweite Person bekommt eine eigene Kennung, ihre Stände bleiben, nichts verschwindet', () => {
    const { store, book, anna, ben } = fused();
    expect(book.separate(ben, 'Ben', NEW)).toBe(true);
    const next = book.activeId()!;
    expect(next).not.toBe(ben);
    expect(store.get('brett-und-blatt:geraet')).toBe(JSON.stringify(NEW));
    expect(store.get('brett-und-blatt:farbensortierer:sicherung')).toBeNull();
    expect(store.get('brett-und-blatt:partiebuch')).toBe('bens');
    expect(store.get(`brett-und-blatt:vor-trennung:${next}`)).toContain('sicherung');
    expect(store.get(`brett-und-blatt:pass:${anna}:brett-und-blatt:geraet`)).toBe(FUSED);
    expect(book.sharingIdentity()).toEqual([]);
  });

  it('auch ein beiseite liegender Eintrag lässt sich trennen', () => {
    const { store, book, anna } = fused();
    expect(book.separate(anna, 'Anna', NEW)).toBe(true);
    const next = book.list().find((e) => e.name === 'Anna')!.id;
    expect(store.get(`brett-und-blatt:pass:${next}:brett-und-blatt:geraet`)).toBe(JSON.stringify(NEW));
    expect(store.get(`brett-und-blatt:pass:${next}:brett-und-blatt:partiebuch`)).toBe('annas');
    expect(store.get('brett-und-blatt:geraet')).toBe(FUSED);
    expect(store.keys().some((k) => k.startsWith(`brett-und-blatt:pass:${anna}:`))).toBe(false);
  });

  it('ohne doppelte Kennung wird nichts getrennt', () => {
    const { store, book, ben } = fused();
    store.set('brett-und-blatt:geraet', '"' + 'x'.repeat(32) + '"');
    const before = values(store);
    expect(book.separate(ben, 'Ben', NEW)).toBe(false);
    expect(values(store)).toEqual(before);
  });
});

describe('Zwei Personen in einem einzigen Pass', () => {
  it('der bisherige bleibt unverändert, daneben entsteht einer mit eigener Kennung und kopierten Ständen', () => {
    const { store, book, ben } = fused();
    const before = new Map(store.data);
    const id = book.copyBeside({ name: 'Ben', avatar: '🐸', hasCode: true }, 'Cem', NEW)!;
    for (const [key, value] of before) if (key !== 'brett-und-blatt:paesse') expect(store.get(key)).toBe(value);
    expect(store.get(`brett-und-blatt:pass:${id}:brett-und-blatt:geraet`)).toBe(JSON.stringify(NEW));
    expect(store.get(`brett-und-blatt:pass:${id}:brett-und-blatt:partiebuch`)).toBe('bens');
    expect(store.get(`brett-und-blatt:pass:${id}:brett-und-blatt:farbensortierer:sicherung`)).toBeNull();
    expect(book.activeId()).toBe(ben);
  });
});
