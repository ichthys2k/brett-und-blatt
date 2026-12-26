import { passBook } from './passes';
import { removePass } from './playerPass';

/*
 * Pass von diesem Gerät entfernen, samt den Dateien in IndexedDB (#2574): Die Anki-Datenbank wird gleich gelöscht; Karten- und
 * Tafel-Dateien merkt `passBook.remove` vor, sie verschwinden beim nächsten Start.
 */

export const ankiDbName = (passId: string | null): string => `brett-und-blatt-anki-${passId ?? 'standard'}`;

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve();
    try {
      const request = indexedDB.deleteDatabase(name);
      // Hält ein anderer Reiter die Datenbank offen, löscht der Browser sie, sobald er sie schließt.
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function removePassCompletely(id: string): Promise<void> {
  await deleteDatabase(ankiDbName(id));
  removePass(id);
}
