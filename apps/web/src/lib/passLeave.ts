/*
 * Meldung „der aktive Pass hat gewechselt“ innerhalb dieses Fensters, kurz bevor es neu lädt. Dienste mit laufender Verbindung
 * (die Party) hängen sich hier ein; `playerPass.ts` meldet den Wechsel. Ein eigenes Modul, damit kein Importkreis entsteht.
 * Unter den gewohnten Schlüsseln liegen dann schon die Daten des neuen Passes.
 */

/** `gone`: Der vorige Pass bleibt nicht auf dem Gerät (Gast oder entfernt). */
type Listener = (gone: boolean) => void;
const listeners = new Set<Listener>();

export function onPassLeft(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function announcePassLeft(gone: boolean): void {
  for (const listener of listeners) {
    try {
      listener(gone);
    } catch (error) {
      console.warn('Pass: Beim Wechsel ließ sich eine Verbindung nicht schließen.', error);
    }
  }
}
