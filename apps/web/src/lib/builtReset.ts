/*
 * Einmal je Gerät: alles Gebaute der offenen Welt löschen (`BUILT_RESET`). Läuft beim Start, bevor irgendetwas die Ablage
 * öffnet. Die Kennungen des Passes (`brett-und-blatt:werkort`) bleiben; Echazwerk, Klötzchenland, Aufträge und Lernstände auch.
 */
import { BUILT_RESET } from '@brett-und-blatt/werkort';
import { OLD_WORKSITE_DBS } from './worksiteStore';

export const BUILT_RESET_KEY = 'brett-und-blatt:baureset';

/** Gleise, Planungen, Starthilfe und Zuwachsen neben einer Fabrik, die Probewiese und die eigene Baustelle des Welt-Editors. */
const PREFIXES = ['bahn:', 'bahnplan:', 'starthilfe-fabrik:', 'fabrik:gruen:'];
const KEYS = ['fabrik', 'graben-farm', 'graben-saat', 'graben-tiere', 'anliegen-ersatz', 'weltbau:2:mutschelbach'];
const APP = 'brett-und-blatt:';
/** Beiseite gelegte Stände anderer Pässe: `brett-und-blatt:pass:<Kennung>:<Schlüssel ohne Vorsilbe davor>`. */
const STASHED = /^brett-und-blatt:pass:[^:]+:/;

export function isBuiltKey(key: string): boolean {
  const plain = key.replace(STASHED, '');
  if (!plain.startsWith(APP)) return false;
  const name = plain.slice(APP.length);
  return KEYS.includes(name) || PREFIXES.some((prefix) => name.startsWith(prefix));
}

/**
 * Die alten Datenbanken werden bei jedem Start zum Löschen angemeldet; hält ein altes Fenster eine offen, geschieht es später.
 * Das ist ungefährlich, weil der neue Stand in einer anderen liegt (`WORKSITE_DB`). So genügt die Marke sofort, und nie wird
 * etwas Neugebautes noch einmal gelöscht.
 */
export function resetBuilt(
  store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'length' | 'key'>,
  deleteDb: (name: string) => void,
): void {
  for (const name of OLD_WORKSITE_DBS) deleteDb(name);
  if (Number(store.getItem(BUILT_RESET_KEY) ?? 0) >= BUILT_RESET) return;
  const keys = Array.from({ length: store.length }, (_, i) => store.key(i)!);
  for (const key of keys) if (isBuiltKey(key)) store.removeItem(key);
  store.setItem(BUILT_RESET_KEY, String(BUILT_RESET));
}

/** Im Browser; ohne Speicher gibt es nichts zu löschen. */
export function runBuiltReset(): void {
  try {
    resetBuilt(window.localStorage, (name) => void indexedDB.deleteDatabase(name));
  } catch {
    /* Kein Speicher, kein Stand. */
  }
}
