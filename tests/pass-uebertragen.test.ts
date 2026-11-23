import { describe, expect, it } from 'vitest';
import { createPassBook, type Store } from '../apps/web/src/lib/passes';

function memory(initial: Record<string, string> = {}): Store & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return { data, get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k), keys: () => [...data.keys()] };
}

/** Ein Familiengerät mit Mama (aktiv) und Lena (beiseite gelegt). */
function family() {
  const store = memory({
    'brett-und-blatt:profil': JSON.stringify({ name: 'Mama', avatar: '🐻' }),
    'brett-und-blatt:geraet': '"token-mama"',
    'brett-und-blatt:partiebuch': '{"buch":"mama"}',
    'brett-und-blatt:ton': '{"lautstaerke":0.5}',
  });
  const book = createPassBook(store);
  const mama = book.touch({ name: 'Mama', avatar: '🐻', hasCode: true })!;
  const lena = book.createNew({ name: 'Mama', avatar: '🐻', hasCode: true })!;
  store.set('brett-und-blatt:profil', JSON.stringify({ name: 'Lena', avatar: '🦊' }));
  store.set('brett-und-blatt:geraet', '"token-lena"');
  store.set('brett-und-blatt:partiebuch', '{"buch":"lena"}');
  book.touch({ name: 'Lena', avatar: '🦊', hasCode: false });
  book.switchTo(mama, { name: 'Lena', avatar: '🦊', hasCode: false });
  return { store, book, mama, lena };
}

describe('Pässe übertragen (#732)', () => {
  it('exportiert aktive und beiseite gelegte Pässe mit allen Pass-Werten, ohne Gerätewerte', () => {
    const { book, mama, lena } = family();
    const outMama = book.exportPass(mama)!;
    expect(outMama.entry).toMatchObject({ name: 'Mama', avatar: '🐻' });
    expect(outMama.data['brett-und-blatt:partiebuch']).toBe('{"buch":"mama"}');
    expect(outMama.data['brett-und-blatt:ton']).toBeUndefined();
    const outLena = book.exportPass(lena)!;
    expect(outLena.data['brett-und-blatt:geraet']).toBe('"token-lena"');
    expect(outLena.data['brett-und-blatt:partiebuch']).toBe('{"buch":"lena"}');
  });

  it('ein leeres Gerät übernimmt den ersten Pass als aktiv, weitere liegen beiseite', () => {
    const { book } = family();
    const target = memory({ 'brett-und-blatt:geraet': '"frisch"', 'brett-und-blatt:ton': '{"x":1}' });
    const other = createPassBook(target);
    const first = other.importPass(book.exportPass(book.list()[0]!.id)!)!;
    expect(first).toMatchObject({ existed: false, activated: true });
    expect(target.get('brett-und-blatt:geraet')).toBe('"token-mama"');
    expect(target.get('brett-und-blatt:ton')).toBe('{"x":1}');
    const second = other.importPass(book.exportPass(book.list()[1]!.id)!)!;
    expect(second).toMatchObject({ existed: false, activated: false });
    expect(other.list().map((e) => e.name)).toEqual(['Mama', 'Lena']);
    // Wechsel zu Lena holt ihre Werte hervor.
    other.switchTo(second.id, { name: 'Mama', avatar: '🐻', hasCode: true });
    expect(target.get('brett-und-blatt:partiebuch')).toBe('{"buch":"lena"}');
  });

  it('dieselbe Person wird erkannt: nur fehlende Werte kommen dazu', () => {
    const { book, mama } = family();
    const out = book.exportPass(mama)!;
    out.data['brett-und-blatt:passschluessel'] = '"schluessel"';
    out.data['brett-und-blatt:partiebuch'] = '{"buch":"anders"}';
    const result = book.importPass(out)!;
    expect(result).toMatchObject({ id: mama, existed: true });
    expect(book.list()).toHaveLength(2);
    expect(book.exportPass(mama)!.data['brett-und-blatt:partiebuch']).toBe('{"buch":"mama"}');
    expect(book.exportPass(mama)!.data['brett-und-blatt:passschluessel']).toBe('"schluessel"');
  });

  it('verwirft fremde Schlüssel im Übertragenen', () => {
    const target = memory();
    const book = createPassBook(target);
    book.importPass({ entry: { name: 'X', avatar: '🐸', hasCode: false }, data: { 'brett-und-blatt:geraet': '"t"', 'brett-und-blatt:paesse': '[]', boese: '1' } });
    expect(target.get('boese')).toBeNull();
    expect(book.list()).toHaveLength(1);
  });

  it('Gäste werden nicht übertragen', () => {
    const store = memory();
    const book = createPassBook(store);
    const guest = book.createNew({ name: '', avatar: '', hasCode: false }, { guest: true })!;
    expect(book.exportPass(guest)).toBeNull();
  });
});
