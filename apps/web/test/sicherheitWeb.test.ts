import { describe, expect, it } from 'vitest';
import { sanitizeArchiveShares } from '../src/lib/archiveShare';
import { emptyBook, mergeBooks, sanitizeBook } from '../src/lib/partiebuch';
import { parseRoute } from '../src/lib/router';
import { roomCodeFromInput } from '../src/lib/roomCodeInput';

describe('Prototype Pollution und kaputte Adressen (WEB-S-1, S-2, S-11)', () => {
  it('Partiebuch: __proto__ als Geräte- oder Spielkennung verschmutzt nichts', () => {
    const evil = JSON.parse('{"counts":{"__proto__":{"draft":{"solo/-":{"played":1}}},"geraet-1":{"__proto__":{"solo/-":{"played":1}},"tic-tac-toe":{"solo/-":{"played":2}}}}}');
    const book = sanitizeBook(evil);
    expect(({} as Record<string, unknown>).draft).toBeUndefined();
    expect(Object.keys(book.counts)).toEqual(['geraet-1']);
    expect(Object.keys(book.counts['geraet-1']!)).toEqual(['tic-tac-toe']);
    const merged = mergeBooks(emptyBook(), book);
    expect(Object.keys(merged.counts)).toEqual(['geraet-1']);
  });
  it('Paketfreigaben: __proto__ wird verworfen', () => {
    const shares = sanitizeArchiveShares(JSON.parse('{"__proto__":{"key":"x","secret":"y"}}'));
    expect(Object.keys(shares)).toEqual([]);
    expect((shares as Record<string, unknown>).secret).toBeUndefined();
  });
  it('parseRoute wirft bei kaputten Prozentfolgen nicht', () => {
    expect(parseRoute('#/raum/%E0')).toMatchObject({ name: 'room', code: '%E0' });
    expect(parseRoute('#/turnier/%E0')).toMatchObject({ name: 'tournament' });
    expect(roomCodeFromInput('https://x/#/raum/%E0')).toBeNull();
  });
});
