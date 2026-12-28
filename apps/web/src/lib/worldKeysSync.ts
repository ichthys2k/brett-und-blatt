import { addToPassBlock } from '@brett-und-blatt/ui/sync';
import { passBook } from './passes';
import { passServer } from './playerPass';
import { storage } from './storage';
import { loadWorldKeys, mergeWorldKeys, sameWorldKeys, sanitizeWorldKeys, saveWorldKeys, type WorldKeys } from './worldKeys';

/**
 * Gleicht nur die Welt-Schlüssel sofort ab (vor dem Ansehen oder Löschen der Plätze), damit auch die eines anderen Geräts
 * dabei sind. Ohne Pass, als Gast oder ohne Netz bleibt es bei denen dieses Geräts.
 */
export async function pullWorldKeys(): Promise<boolean> {
  const passKey = storage.loadPassKey();
  if (!passKey || !passServer() || passBook.activeIsGuest()) return false;
  const active = passBook.activeId();
  try {
    await addToPassBlock<WorldKeys>(
      passKey,
      {
        name: 'welten',
        value: loadWorldKeys(),
        sanitize: sanitizeWorldKeys,
        merge: (remote, local) => {
          const merged = mergeWorldKeys(remote, local);
          if (passBook.activeId() === active) saveWorldKeys(merged);
          return merged;
        },
        same: sameWorldKeys,
      },
      passServer,
    );
    return true;
  } catch {
    // Der nächste Abgleich versucht es wieder.
    return false;
  }
}
