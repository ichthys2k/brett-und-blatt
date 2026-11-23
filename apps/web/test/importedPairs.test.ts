import { addDeck, addNote, emptyCollection, emptyLearnBook, learnCards, rowIdOf, STOCK_BASIC_ID, type AnkiCollection, type ApkgCard } from '@brett-und-blatt/engine';
import { importedDeckName } from '@brett-und-blatt/ui';
import { describe, expect, it, vi } from 'vitest';

/** Importierte Anki-Pakete in der Paketauswahl der Paar-Spiele (#581). */

const T0 = Date.UTC(2026, 10, 20, 9);
const crt = Math.floor(Date.UTC(2026, 10, 1) / 1000);

function latein(): { collection: AnkiCollection; cards: ApkgCard[] } {
  let col = emptyCollection();
  const nomen = addDeck(col, 'Latein::Nomen', T0);
  col = nomen.col;
  for (let i = 0; i < 8; i++) col = addNote(col, { notetypeId: STOCK_BASIC_ID, deckId: nomen.deck.id, fields: [`nomen${i}`, `Wort ${i}`] }, T0 + i).col;
  // Eine Karte ist gelernt und seit gestern fällig.
  const cards = learnCards(col, emptyLearnBook(crt));
  const today = Math.floor((T0 / 1000 - crt) / 86400);
  cards[3] = { ...cards[3]!, type: 2, queue: 2, due: today - 1, ivl: 4, reps: 3 };
  return { collection: col, cards };
}

const stored = latein();
vi.mock('../src/lib/learnStore', () => ({ localMidnight: () => crt }));
vi.mock('../src/lib/ankiStore', () => ({
  listPacksLight: async () => [{ id: 'pkg1', name: 'Latein alt', importedAt: T0, collection: stored.collection, cards: stored.cards, revlog: [], conf: {}, dconf: {}, warnings: [], mediaBytes: 0, crt }],
}));

describe('Paketauswahl mit importierten Anki-Paketen (#581)', () => {
  it('zeigt jedes importierte Paket mit seinen Stapeln und dem Lernstand des Pakets', async () => {
    const { loadImportedPairs } = await import('../src/lib/importedPairs');
    const list = await loadImportedPairs(() => T0);
    expect(list).toHaveLength(1);
    const [pkg] = list;
    expect(pkg!.name).toBe('Latein alt');
    expect(pkg!.decks.map((d) => [d.name, d.rows.length])).toEqual([['Latein::Nomen', 8]]);
    const ids = pkg!.decks[0]!.rows.map((r) => r.id);
    expect([...pkg!.due(ids)]).toEqual([rowIdOf(stored.collection.notes[3]!.id)]);
  });
  it('benennt den Stapel im Spiel mit dem Paketnamen davor, wie „Paare übernehmen“', () => {
    expect(importedDeckName('Latein alt', 'Latein::Nomen')).toBe('Latein alt: Latein::Nomen');
    expect(importedDeckName('Latein', 'Latein::Nomen')).toBe('Latein::Nomen');
  });
});

