import { withoutScheduling } from '@brett-und-blatt/engine';
import type { SchoolLibraryPack } from '@brett-und-blatt/online';
import { exportApkg, importApkg } from './ankiPackage';
import { loadPack, savePack as saveApkgPack } from './ankiStore';
import { fetchArchive, publishArchive } from './archiveShare';
import { classAct } from './classes';

/*
 * Paket-Bibliothek der Schule (#1056, Vorhaben #1051). Eingestellt wird ein eigenes Anki-Paket: wie beim Klassenpaket ohne
 * Lernstand, mit Medien, verschlüsselt in R2; die Schule speichert den Linkschlüssel und gibt ihn nur ihren Lehrkräften.
 */

/** Teilt ein eigenes Paket und gibt Linkschlüssel und Kartenzahl zurück (für die Aktion `libraryAdd`). */
export async function shareForLibrary(localId: string): Promise<{ key: string; cards: number } | { error: string }> {
  const stored = await loadPack(localId);
  if (!stored) return { error: 'Das Paket gibt es nicht mehr.' };
  const bytes = await exportApkg({ collection: stored.pack.collection, media: stored.media, conf: stored.pack.conf, dconf: stored.pack.dconf }, { scheduling: false, media: true });
  const cards = stored.pack.collection.notes.length;
  const link = await publishArchive(localId, bytes, { name: stored.pack.name, notes: cards });
  const key = /[?&]k=([A-Za-z0-9_-]{43})/.exec(link)?.[1];
  return key ? { key, cards } : { error: 'Das Paket ließ sich nicht teilen.' };
}

/** Holt ein Paket der Bibliothek in die eigenen Pakete (der Lernstand beginnt neu). */
export async function adoptLibraryPack(pack: Pick<SchoolLibraryPack, 'name' | 'key'>): Promise<{ id: string } | { error: string }> {
  const bytes = await fetchArchive(pack.key);
  if (bytes === 'missing') return { error: 'Das Paket gibt es nicht mehr – vielleicht wurde das Teilen beendet.' };
  if (bytes === 'error') return { error: 'Das Paket ließ sich nicht laden. Bitte später noch einmal versuchen.' };
  try {
    return { id: await saveApkgPack(pack.name, withoutScheduling(await importApkg(bytes))) };
  } catch {
    return { error: 'Das Paket konnte nicht geöffnet werden.' };
  }
}

/** Legt ein Paket der Bibliothek direkt in eine eigene Klasse (dieselbe Aktion wie bei eigenen Paketen). */
export async function libraryPackToClass(classCode: string, pack: Pick<SchoolLibraryPack, 'name' | 'key'>): Promise<{ ok: true } | { error: string }> {
  const reply = await classAct(classCode, 'addPack', { name: pack.name, key: pack.key });
  return reply.ok ? { ok: true } : { error: reply.error };
}
