import { useSyncExternalStore } from 'react';

/*
 * Meldung „Speicher voll“ (WEB-K-4): Schlägt `localStorage.setItem` fehl (Quota, Privatmodus), geht der neue Stand verloren – es gibt
 * keinen Zwischenspeicher im Arbeitsspeicher (Bibliothek, Lernbuch und Notizen halten den Stand seit #1935 bis zum Neuladen im Speicher). Die Stores melden das hier, der Meldungsstapel der Konsole (`console/Notices.tsx`)
 * zeigt es an, damit Bibliothek, Lernbuch und Notizen nicht lautlos verschwinden.
 */
let failed = false;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  if (failed === next) return;
  failed = next;
  for (const listener of listeners) listener();
}

/** Ein Schreibvorgang in den Gerätespeicher ist gescheitert. */
export function reportStorageFull(): void {
  set(true);
}

/** Die Person hat die Meldung geschlossen. */
export function dismissStorageFull(): void {
  set(false);
}

export const storageFullNow = (): boolean => failed;

export function useStorageFull(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => failed,
    () => false,
  );
}
