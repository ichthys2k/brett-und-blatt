/* Welcher Platz zuletzt offen war, nur auf diesem Gerät. Bauansicht und Fußweg zeigen denselben. */
import { PLAETZE, type Speicherplatz } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';

const SCHLUESSEL = 'brett-und-blatt:echazwerk-platz';

export function gemerkterPlatz(): Speicherplatz {
  try {
    const wert = localStorage.getItem(SCHLUESSEL);
    return PLAETZE.find((p) => p === wert) ?? 'echazwerk';
  } catch {
    return 'echazwerk';
  }
}

export function merkePlatz(platz: Speicherplatz): void {
  try {
    localStorage.setItem(SCHLUESSEL, platz);
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
}
