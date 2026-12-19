/*
 * Beschädigter Speicher (WEB-K-5): Lässt sich ein gespeicherter Text nicht lesen, behandeln die Stores ihn als „leer“, und der nächste
 * Schreibvorgang überschriebe ihn. Vorher wird der Rohtext einmal unter `<Schlüssel>:kaputt` aufgehoben, damit er sich von Hand retten lässt.
 */
export const DAMAGED_SUFFIX = ':kaputt';

/** Hebt den unlesbaren Rohtext einmal auf (ein vorhandenes Stück wird nicht überschrieben). Wirft nie. */
export function keepDamagedText(key: string, raw: string | null, store?: { get(key: string): string | null; set(key: string, value: string): void }): void {
  if (!raw) return;
  try {
    const target = `${key}${DAMAGED_SUFFIX}`;
    const get = store ? (k: string) => store.get(k) : (k: string) => window.localStorage.getItem(k);
    const set = store ? (k: string, v: string) => store.set(k, v) : (k: string, v: string) => window.localStorage.setItem(k, v);
    if (get(target) !== null) return;
    set(target, raw);
    console.warn(`Gespeicherter Stand „${key}“ ist unlesbar; der Text liegt unter „${target}“.`);
  } catch {
    // ohne Speicher gibt es auch keine Sicherung
  }
}

/** `JSON.parse` des Speicherwerts; bei einem Fehler wird der Rohtext gesichert und der Fehler weitergereicht. */
export function parseStored(key: string, raw: string | null, store?: Parameters<typeof keepDamagedText>[2]): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch (error) {
    keepDamagedText(key, raw, store);
    throw error;
  }
}
