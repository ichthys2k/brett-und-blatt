import { describe, expect, it } from 'vitest';
import { ACTIVE_PASS_KEY, createPassBook, PassStorageError, type Store } from '../src/lib/passes';

/** Speicher mit begrenztem Platz: Schreiben über die Grenze hinaus bleibt wie im Browser still ohne Wirkung. */
function limited(initial: Record<string, string> = {}): Store & { data: Map<string, string>; limit: number; used(): number } {
  const data = new Map(Object.entries(initial));
  const used = () => [...data].reduce((sum, [k, v]) => sum + k.length + v.length, 0);
  const store = {
    data,
    limit: Number.POSITIVE_INFINITY,
    used,
    get: (k: string) => data.get(k) ?? null,
    set: (k: string, v: string) => {
      const after = used() - (data.has(k) ? k.length + data.get(k)!.length : 0) + k.length + v.length;
      if (after <= store.limit) data.set(k, v);
    },
    remove: (k: string) => void data.delete(k),
    keys: () => [...data.keys()],
  };
  return store;
}

const MIA = { name: 'Mia', avatar: '🦊', hasCode: true };
const LENA = { name: 'Lena', avatar: '🐸', hasCode: false };
const BIG = 'x'.repeat(4000);

/** Zwei Pässe; Mia ist aktiv und hat ein großes Partiebuch, Lena liegt beiseite. */
function twoPasses() {
  const store = limited({
    'brett-und-blatt:profil': JSON.stringify({ name: 'Mia', avatar: '🦊' }),
    'brett-und-blatt:geraet': '"token-mia"',
    'brett-und-blatt:lieblingsspiele': '["chess"]',
    'brett-und-blatt:partiebuch': BIG,
    'brett-und-blatt:ton': '{"lautstaerke":0.5}',
  });
  const book = createPassBook(store);
  const mia = book.touch(MIA)!;
  const lena = book.createNew(MIA)!;
  store.set('brett-und-blatt:profil', JSON.stringify({ name: 'Lena', avatar: '🐸' }));
  store.set('brett-und-blatt:bibliothek', BIG);
  expect(book.switchTo(mia, LENA)).toBe(true);
  return { store, book, mia, lena };
}

const snapshot = (store: { data: Map<string, string> }) => Object.fromEntries([...store.data].filter(([k]) => k !== 'brett-und-blatt:paesse').sort());

describe('Passwechsel bei knappem Gerätespeicher', () => {
  it('reicht der Platz nicht fürs Beiseiteräumen, bricht der Wechsel ab und alles bleibt, wie es war', () => {
    const { store, book, mia, lena } = twoPasses();
    const before = snapshot(store);
    store.limit = store.used() + 500;
    expect(() => book.switchTo(lena, MIA)).toThrow(PassStorageError);
    expect(book.activeId()).toBe(mia);
    expect(snapshot(store)).toEqual(before);
    expect(store.get('brett-und-blatt:partiebuch')).toBe(BIG);
    expect(store.get(`brett-und-blatt:pass:${lena}:brett-und-blatt:bibliothek`)).toBe(BIG);
  });

  it('reicht der Platz erst beim Hervorholen nicht, wandert auch das schon Beiseitegeräumte zurück', () => {
    const { store, book, mia, lena } = twoPasses();
    // Mias Daten sind klein, Lenas Ablage ist groß: Das Beiseiteräumen gelingt, das Hervorholen nicht.
    store.set('brett-und-blatt:partiebuch', '{"klein":1}');
    const before = snapshot(store);
    store.limit = store.used() + 500;
    expect(() => book.switchTo(lena, MIA)).toThrow(PassStorageError);
    expect(book.activeId()).toBe(mia);
    expect(store.get(ACTIVE_PASS_KEY)).toBe(mia);
    expect(snapshot(store)).toEqual(before);
  });

  it('nach dem Platzschaffen gelingt derselbe Wechsel hin und zurück ohne Verlust', () => {
    const { store, book, mia, lena } = twoPasses();
    store.limit = store.used() + 500;
    expect(() => book.switchTo(lena, MIA)).toThrow(PassStorageError);
    store.limit = Number.POSITIVE_INFINITY;
    expect(book.switchTo(lena, MIA)).toBe(true);
    expect(store.get('brett-und-blatt:bibliothek')).toBe(BIG);
    expect(book.switchTo(mia, LENA)).toBe(true);
    expect(store.get('brett-und-blatt:partiebuch')).toBe(BIG);
    expect(store.get('brett-und-blatt:geraet')).toBe('"token-mia"');
  });

  it('ein neuer Pass wird bei vollem Speicher nicht angelegt, der bisherige bleibt aktiv und vollständig', () => {
    const { store, book, mia } = twoPasses();
    const before = snapshot(store);
    const count = book.list().length;
    store.limit = store.used() + 500;
    expect(() => book.createNew(MIA)).toThrow(PassStorageError);
    expect(book.activeId()).toBe(mia);
    expect(book.list()).toHaveLength(count);
    expect(snapshot(store)).toEqual(before);
  });

  it('ist gar kein Platz mehr, geht beim Versuch nichts verloren', () => {
    const { store, book, mia, lena } = twoPasses();
    const before = snapshot(store);
    store.limit = store.used();
    expect(() => book.switchTo(lena, MIA)).toThrow(PassStorageError);
    expect(() => book.createNew(MIA)).toThrow(PassStorageError);
    expect(book.activeId()).toBe(mia);
    expect(snapshot(store)).toEqual(before);
  });

  it('beim Entfernen des aktiven Passes bleibt der nächste unversehrt beiseite, wenn er sich nicht hervorholen lässt', () => {
    const { store, book, mia, lena } = twoPasses();
    store.set('brett-und-blatt:partiebuch', '{"klein":1}');
    store.limit = store.used() - 3000;
    book.remove(mia);
    expect(book.activeId()).toBeNull();
    expect(store.get(`brett-und-blatt:pass:${lena}:brett-und-blatt:bibliothek`)).toBe(BIG);
    store.limit = Number.POSITIVE_INFINITY;
    expect(book.switchTo(lena, { name: '', avatar: '', hasCode: false })).toBe(true);
    expect(store.get('brett-und-blatt:bibliothek')).toBe(BIG);
  });
});
