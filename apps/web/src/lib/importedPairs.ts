import { dueRowIdsOfCards, packsOf, reconcileCards } from '@brett-und-blatt/engine';
import { setImportedPairsSource, type ImportedPairs } from '@brett-und-blatt/ui';
import { localMidnight } from './learnStore';

/*
 * Importierte Anki-Pakete in der Paketauswahl von Paare finden, Schwarzer Peter und Bingo (#581): Bisher sah man dort nur, was per
 * „Paare übernehmen“ nach „Eigene Paare“ kopiert war, und „Fällige Karten bevorzugen“ las nur den Lernstand der eigenen Sammlung.
 * Jetzt steht jedes importierte Paket mit seinen Stapeln zur Wahl, fällig ist, was im Lernstand des Pakets fällig ist.
 */

/** Die importierten Pakete als Paar-Quellen (der Speicher wird erst bei Bedarf geladen). */
export async function loadImportedPairs(now = () => Date.now()): Promise<ImportedPairs[]> {
  const { listPacksLight } = await import('./ankiStore');
  const stored = await listPacksLight();
  return stored.map((pack) => {
    // Ohne gespeicherten Tag 0 (Pakete von vor der Lernfunktion) gilt wie im Karteikasten die heutige Mitternacht.
    const crt = pack.crt ?? localMidnight();
    const cards = reconcileCards(pack.collection, pack.cards);
    return { id: pack.id, name: pack.name, decks: packsOf(pack.collection), due: (rowIds) => dueRowIdsOfCards(cards, crt, rowIds, now()) };
  });
}

if (typeof indexedDB !== 'undefined') setImportedPairsSource(() => loadImportedPairs());
