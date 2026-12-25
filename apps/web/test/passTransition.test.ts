import { describe, expect, it } from 'vitest';
import { createPassBook, DEVICE_ONLY_KEYS, LATE_SCOPED_KEYS, PassStorageError, type Store } from '../src/lib/passes';
import { applyItems, collectItems, mergeItems, sanitizeItems, syncedNames, type Items } from '../src/lib/settingsBlock';

/*
 * Übergang vom 25.12.2026: `LATE_SCOPED_KEYS` lagen vorher einmal je Gerät. Die Ablagen hier haben das alte Format (Passliste ohne
 * `scope`, die Schlüssel nur unter ihrem Gerätenamen).
 */

const MIA = 'aaaaaaaaaaaa';
const LENA = 'bbbbbbbbbbbb';
const GUEST = 'cccccccccccc';
const info = { mia: { name: 'Mia', avatar: '🦊', hasCode: true }, lena: { name: 'Lena', avatar: '🐸', hasCode: true }, guest: { name: 'Gast', avatar: '👤', hasCode: false } };
const KNOWN = 'brett-und-blatt:einstellungen-staende';
const stash = (id: string, key: string) => `brett-und-blatt:pass:${id}:${key}`;
const known = (values: Record<string, string>) => JSON.stringify(Object.fromEntries(Object.entries(values).map(([name, v]) => [name, { v, t: 1000 }])));

function memory(initial: Record<string, string>) {
  const data = new Map(Object.entries(initial));
  const box = { limit: Number.POSITIVE_INFINITY };
  const used = () => [...data].reduce((sum, [k, v]) => sum + k.length + v.length, 0);
  const store: Store = {
    get: (k) => data.get(k) ?? null,
    set: (k, v) => {
      if (used() - (data.has(k) ? k.length + data.get(k)!.length : 0) + k.length + v.length <= box.limit) data.set(k, v);
    },
    remove: (k) => void data.delete(k),
    keys: () => [...data.keys()],
  };
  return { data, store, box, used, book: createPassBook(store) };
}

/** Was je Schlüssel auf dem Gerät liegt. */
const LATE: Record<string, string> = Object.fromEntries(LATE_SCOPED_KEYS.map((key) => [key, `wert:${key}`]));
LATE['brett-und-blatt:rahmen'] = 'gold';
LATE['brett-und-blatt:figuren'] = '{"chess":"wood"}';
LATE['brett-und-blatt:kulissen'] = '{"chess":"markt"}';

/** Altes Format: Mia ist aktiv, Lena liegt beiseite; Lena hatte zuletzt den Rahmen „silber“ abgeglichen. */
const oldDevice = (more: Record<string, string> = {}) =>
  memory({
    'brett-und-blatt:paesse': JSON.stringify([
      { id: MIA, name: 'Mia', avatar: '🦊', hasCode: true, usedAt: 200 },
      { id: LENA, name: 'Lena', avatar: '🐸', hasCode: true, usedAt: 100 },
    ]),
    'brett-und-blatt:pass-aktiv': MIA,
    'brett-und-blatt:profil': '"mia"',
    'brett-und-blatt:partiebuch': '"buch-mia"',
    [KNOWN]: known({ rahmen: 'gold', figuren: '{"chess":"wood"}' }),
    'brett-und-blatt:ton': '"laut"',
    [stash(LENA, 'brett-und-blatt:profil')]: '"lena"',
    [stash(LENA, 'brett-und-blatt:partiebuch')]: '"buch-lena"',
    [stash(LENA, KNOWN)]: known({ rahmen: 'silber', figuren: '{"chess":"metal"}' }),
    ...LATE,
    ...more,
  });

const collect = (store: Store) => collectItems(store.get, syncedNames(store.keys()), sanitizeItems({ items: JSON.parse(store.get(KNOWN) ?? 'null') }), 5000);

describe('Übergang eines Geräts mit zwei Pässen im alten Format', () => {
  it('der aktive Pass merkt nichts', () => {
    const { data, book } = oldDevice();
    const before = new Map(data);
    book.touch(info.mia);
    for (const [key, value] of before) if (key !== 'brett-und-blatt:paesse') expect(data.get(key), key).toBe(value);
  });

  it('nach dem Wechsel sieht der andere Pass nichts vom vorigen, zurück ist alles wieder da, auch nach mehreren Runden', () => {
    const { data, store, book } = oldDevice();
    for (let round = 0; round < 2; round++) {
      expect(book.switchTo(LENA, info.mia)).toBe(true);
      expect(store.get('brett-und-blatt:partiebuch')).toBe('"buch-lena"');
      expect(store.get('brett-und-blatt:rahmen')).toBe('silber');
      expect(store.get('brett-und-blatt:figuren')).toBe('{"chess":"metal"}');
      for (const key of LATE_SCOPED_KEYS) if (!['brett-und-blatt:rahmen', 'brett-und-blatt:figuren'].includes(key)) expect(store.get(key), key).toBeNull();
      expect(store.get('brett-und-blatt:ton')).toBe('"laut"');
      expect(book.switchTo(MIA, info.lena)).toBe(true);
      for (const [key, value] of Object.entries(LATE)) expect(store.get(key), key).toBe(value);
      expect(store.get('brett-und-blatt:partiebuch')).toBe('"buch-mia"');
    }
    // Nichts liegt doppelt: Jeder Wert von Mia steht genau einmal im Speicher.
    for (const key of LATE_SCOPED_KEYS) expect([...data.keys()].filter((k) => k === stash(MIA, key)), key).toEqual([]);
    expect([...data.values()].filter((v) => v === LATE['brett-und-blatt:aufgaben-zaehler'])).toHaveLength(1);
  });

  it('der Abgleich des anderen Passes meldet keine Löschung und lässt seine Sicherung stehen', () => {
    const { store, book } = oldDevice();
    book.switchTo(LENA, info.mia);
    const local = collect(store);
    expect(Object.values(local).filter((item) => item.v === null)).toEqual([]);
    // Auf einem anderen Gerät hat Lena inzwischen einen neuen Rahmen gewählt: Er gewinnt.
    const remote: Items = { rahmen: { v: 'bronze', t: 3000 }, figuren: { v: '{"chess":"metal"}', t: 1000 }, kulissen: { v: 'x', t: 2000 } };
    const merged = mergeItems(remote, local);
    expect(merged).toEqual(remote);
    applyItems(merged, store.get, (k, v) => (v === null ? store.remove(k) : store.set(k, v)));
    expect(store.get('brett-und-blatt:rahmen')).toBe('bronze');
  });

  it('ohne die Übernahme wäre genau das eine Löschung gewesen (Gegenprobe)', () => {
    const { store } = memory({ [KNOWN]: known({ rahmen: 'silber' }) });
    expect(collect(store).rahmen).toEqual({ v: null, t: 5000 });
  });

  it('ein nach dem Übergang bewusst abgelegter Rahmen kommt nicht zurück und reist als Löschung', () => {
    const { store, book } = oldDevice();
    book.switchTo(LENA, info.mia);
    store.remove('brett-und-blatt:rahmen');
    book.switchTo(MIA, info.lena);
    book.switchTo(LENA, info.mia);
    expect(store.get('brett-und-blatt:rahmen')).toBeNull();
    expect(collect(store).rahmen).toEqual({ v: null, t: 5000 });
  });

  it('ein neuer Pass beginnt leer', () => {
    const { store, book } = oldDevice();
    book.createNew(info.mia);
    for (const key of LATE_SCOPED_KEYS) expect(store.get(key), key).toBeNull();
    expect(collect(store)).toEqual({});
    book.switchTo(MIA, info.lena);
    for (const [key, value] of Object.entries(LATE)) expect(store.get(key), key).toBe(value);
  });

  it('wird der aktive Pass entfernt, kommt der andere mit seinen eigenen Werten hervor', () => {
    const { store, book } = oldDevice();
    book.remove(MIA);
    expect(book.activeId()).toBe(LENA);
    expect(store.get('brett-und-blatt:rahmen')).toBe('silber');
    expect(store.get('brett-und-blatt:party')).toBeNull();
    expect(Object.values(collect(store)).filter((item) => item.v === null)).toEqual([]);
  });

  it('reicht der Speicher nicht, bleibt alles, wie es war, und später klappt es', () => {
    const { store, book, box, used } = oldDevice({ 'brett-und-blatt:partiebuch': 'x'.repeat(3000) });
    box.limit = used();
    expect(() => book.switchTo(LENA, info.mia)).toThrow(PassStorageError);
    expect(book.activeId()).toBe(MIA);
    for (const [key, value] of Object.entries(LATE)) expect(store.get(key), key).toBe(value);
    box.limit = Number.POSITIVE_INFINITY;
    book.switchTo(LENA, info.mia);
    expect(store.get('brett-und-blatt:rahmen')).toBe('silber');
    book.switchTo(MIA, info.lena);
    for (const [key, value] of Object.entries(LATE)) expect(store.get(key), key).toBe(value);
  });
});

describe('Übergang, während ein Gast spielt', () => {
  const guestDevice = () =>
    memory({
      'brett-und-blatt:paesse': JSON.stringify([
        { id: LENA, name: 'Lena', avatar: '🐸', hasCode: true, usedAt: 100 },
        { id: MIA, name: 'Mia', avatar: '🦊', hasCode: true, usedAt: 200 },
        { id: GUEST, name: 'Gast', avatar: '👤', hasCode: false, guest: true, usedAt: 300 },
      ]),
      'brett-und-blatt:pass-aktiv': GUEST,
      [stash(MIA, 'brett-und-blatt:profil')]: '"mia"',
      [stash(LENA, 'brett-und-blatt:profil')]: '"lena"',
      ...LATE,
    });

  it('die Werte gehen an den zuletzt benutzten Pass statt mit dem Gast zu verschwinden; die Party bleibt beim Gast', () => {
    const { store, book } = guestDevice();
    book.switchTo(LENA, info.guest);
    for (const key of LATE_SCOPED_KEYS) expect(store.get(key), key).toBeNull();
    book.switchTo(MIA, info.lena);
    for (const [key, value] of Object.entries(LATE)) expect(store.get(key), key).toBe(key.includes(':party') ? null : value);
  });

  it('passen sie nicht in die Ablage, verlässt der Gast das Gerät nicht', () => {
    const { store, book, box, used } = guestDevice();
    box.limit = used();
    expect(() => book.switchTo(LENA, info.guest)).toThrow(PassStorageError);
    expect(book.activeId()).toBe(GUEST);
    for (const [key, value] of Object.entries(LATE)) expect(store.get(key) ?? store.get(stash(MIA, key)), key).toBe(value);
  });
});

describe('Pass auf ein anderes Gerät schicken', () => {
  it('nimmt Rahmen und Figuren mit, aber weder Party noch Klassendaten', () => {
    const { book } = oldDevice();
    const data = book.exportPass(MIA)!.data;
    expect(data['brett-und-blatt:rahmen']).toBe('gold');
    for (const key of LATE_SCOPED_KEYS) expect(key in data, key).toBe(!DEVICE_ONLY_KEYS.includes(key));
    expect(DEVICE_ONLY_KEYS).toEqual(expect.arrayContaining(['brett-und-blatt:party', 'brett-und-blatt:party-schluessel', 'brett-und-blatt:aufgaben-zaehler', 'brett-und-blatt:klassenfaellig']));
  });

  it('von einem Gerät mit älterer Fassung: fehlende Werte kommen aus dem letzten Abgleich', () => {
    const { store, book } = memory({});
    book.importPass({ entry: { name: 'Lena', avatar: '🐸', hasCode: true }, data: { 'brett-und-blatt:geraet': '"token"', [KNOWN]: known({ rahmen: 'silber' }) } });
    expect(store.get('brett-und-blatt:rahmen')).toBe('silber');
    expect(collect(store).rahmen).toEqual({ v: 'silber', t: 1000 });
  });
});
