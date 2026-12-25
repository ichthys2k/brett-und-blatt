/**
 * Nachschlagen in Verzeichnissen, deren Schlüssel von außen kommen (Kennungen, Codes):
 * Es zählen nur eigene Einträge des Verzeichnisses.
 */

/** Der eigene Eintrag unter `key`, sonst `undefined`. */
export const ownEntry = <T>(record: Readonly<Record<string, T>> | undefined | null, key: unknown): T | undefined =>
  record && typeof key === 'string' && Object.hasOwn(record, key) ? record[key] : undefined;

/** Ob `key` als Schlüssel eines solchen Verzeichnisses taugt (kein Name, den jedes Objekt schon mitbringt). */
export const plainKey = (key: string): boolean => !(key in Object.prototype);
